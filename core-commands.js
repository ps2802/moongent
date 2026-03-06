// Core command handlers for Moongate Telegram Bot
// Works with manual polling - registers handlers to be called from the polling loop

const { executeJupiterSwap } = require('./jupiter-swap');

// Command registry
const commandHandlers = {};

function registerCoreCommands(deps) {
  const { getPortfolio, searchToken, getTokenInfo, executeSwap, sendMessage, sessions, getSession, logQA } = deps;

  // Helper to escape markdown
  function escapeMD(text) {
    return text.replace(/[_*\[\]()~`>#+=|{}.!-]/g, '\\$&');
  }

  // Register balance handler
  commandHandlers['balance'] = async (chatId, userId, text) => {
    logQA('balance', 'START');
    await sendMessage(chatId, '📊 Fetching portfolio...');
    
    try {
      const result = await getPortfolio();
      if (!result.success) {
        logQA('balance', 'FAIL', null, result.error);
        return await sendMessage(chatId, '❌ Error: ' + result.error);
      }
      
      const data = result.data;
      const sol = data.solanaBalance;
      const tokens = data.tokens || [];
      const total = data.portfolio?.totalValue || 0;
      
      let msg = '💰 Portfolio\n\n';
      msg += `SOL: ${parseFloat(sol.balance).toFixed(4)} ($${sol.usdValue.toFixed(2)})\n`;
      msg += `Tokens: ${tokens.length}\n`;
      msg += `Total: $${total.toFixed(2)}`;
      
      logQA('balance', 'PASS');
      await sendMessage(chatId, msg, null);
    } catch (e) {
      console.error('Balance error:', e);
      await sendMessage(chatId, '❌ Error fetching balance');
    }
  };

  // Register token handler
  commandHandlers['token'] = async (chatId, userId, text) => {
    // Extract symbol from: token SYMBOL, /token SYMBOL, check SYMBOL
    const match = text.match(/^(?:token|check)\s+(\w+)$/i) || text.match(/^\/token\s+(\w+)$/i);
    if (!match) {
      return await sendMessage(chatId, '❌ Usage: token SYMBOL');
    }
    
    const symbol = match[1].toUpperCase();
    logQA(`token ${symbol}`, 'START');
    await sendMessage(chatId, `🔍 Analyzing ${symbol}...`);
    
    try {
      const search = await searchToken(symbol);
      if (!search.success || !search.data?.results?.length) {
        logQA(`token ${symbol}`, 'FAIL', null, 'Token not found');
        return await sendMessage(chatId, `❌ Token ${symbol} not found`);
      }
      
      const token = search.data.results[0];
      const mint = token.mint || token.address;
      
      const info = await getTokenInfo(mint);
      if (!info.success) {
        logQA(`token ${symbol}`, 'FAIL', null, 'Analysis failed');
        return await sendMessage(chatId, `❌ Could not analyze ${symbol}`);
      }
      
      const i = info.data;
      
      // TRACKR format
      let msg = `${i.symbol} — ${i.name}\n`;
      msg += `Price: $${i.price?.toFixed(6) || 'N/A'}\n`;
      msg += `Market Cap: $${((i.marketCap || 0) / 1e6).toFixed(2)}M\n`;
      msg += `Liquidity: $${((i.liquidity || 0) / 1e3).toFixed(1)}k\n`;
      msg += `24h Volume: $${((i.volume24h || 0) / 1e3).toFixed(1)}k\n`;
      msg += `Holders: ${i.holders || 'N/A'}\n`;
      msg += `\n🛡️ Safety: ${i.safetyRating || 'Unknown'}`;
      
      logQA(`token ${symbol}`, 'PASS');
      await sendMessage(chatId, msg, null);
    } catch (e) {
      console.error('Token error:', e);
      await sendMessage(chatId, `❌ Error analyzing ${symbol}`);
    }
  };

  // Parse natural language swap commands
  function parseSwapCommand(text) {
    const patterns = [
      { regex: /^swap\s+(\d+(?:\.\d+)?)\s+(\w+)\s+(?:to|->|for)\s+(\w+)$/i, type: 'swap' },
      { regex: /^swap\s+(\d+(?:\.\d+)?)\s+(\w+)\s+(\w+)$/i, type: 'swap' },
      { regex: /^\/swap\s+(\d+(?:\.\d+)?)\s+(\w+)\s+(?:to|->|for)?\s*(\w+)$/i, type: 'swap' },
      { regex: /^buy\s+(\d+(?:\.\d+)?)\s+(\w+)\s+(?:worth\s+)?(?:of\s+)?(\w+)$/i, type: 'buy' },
      { regex: /^sell\s+(\d+(?:\.\d+)?)\s+(\w+)\s+(?:for)\s+(\w+)$/i, type: 'sell' }
    ];
    
    for (const p of patterns) {
      const match = text.match(p.regex);
      if (match) {
        const amount = parseFloat(match[1]);
        return { amount, from: match[2].toUpperCase(), to: match[3].toUpperCase() };
      }
    }
    return null;
  }

  // Register swap handler
  commandHandlers['swap'] = async (chatId, userId, text) => {
    const swapCmd = parseSwapCommand(text);
    if (!swapCmd) {
      return await sendMessage(chatId, '❌ Usage: swap AMOUNT FROM to TO (e.g., swap 5 USDC to BONK)');
    }
    
    const { amount, from, to } = swapCmd;
    
    // $200 max limit
    if (amount > 200) {
      return await sendMessage(chatId, '❌ Max $200 per swap');
    }
    if (amount <= 0) {
      return await sendMessage(chatId, '❌ Amount must be > 0');
    }
    
    logQA(`swap ${amount} ${from} -> ${to}`, 'START');
    
    try {
      const [fromSearch, toSearch] = await Promise.all([
        searchToken(from),
        searchToken(to)
      ]);
      
      if (!fromSearch.success || !fromSearch.data?.results?.length) {
        return await sendMessage(chatId, `❌ Token ${from} not found`);
      }
      if (!toSearch.success || !toSearch.data?.results?.length) {
        return await sendMessage(chatId, `❌ Token ${to} not found`);
      }
      
      const fromToken = fromSearch.data.results[0];
      const toToken = toSearch.data.results[0];
      
      // Store in session
      const session = getSession(userId);
      session.pendingSwap = {
        amount,
        fromSymbol: from,
        toSymbol: to,
        fromMint: fromToken.mint || fromToken.address,
        toMint: toToken.mint || toToken.address,
        fromDecimals: fromToken.decimals || 9,
        toDecimals: toToken.decimals || 9,
        timestamp: Date.now()
      };
      
      const msg = `🔄 Swap Preview\n\n${amount} ${from} → ${to}\n\nConfirm to execute?`;
      const buttons = {
        inline_keyboard: [[
          { text: '✅ Confirm', callback_data: 'swap_confirm' },
          { text: '❌ Cancel', callback_data: 'swap_cancel' }
        ]]
      };
      
      await sendMessage(chatId, msg, null, buttons);
    } catch (e) {
      console.error('Swap preview error:', e);
      await sendMessage(chatId, '❌ Error preparing swap');
    }
  };

  // Register swap execute handler for confirm button
  commandHandlers['swap_confirm'] = async (chatId, userId) => {
    const session = getSession(userId);
    
    if (!session.pendingSwap) {
      return await sendMessage(chatId, '❌ No pending swap');
    }
    
    const swap = session.pendingSwap;
    
    // Check expiry (60 seconds)
    if (Date.now() - swap.timestamp > 60000) {
      session.pendingSwap = null;
      logQA('swap', 'FAIL', null, 'Expired');
      return await sendMessage(chatId, '❌ Swap expired');
    }
    
    await sendMessage(chatId, '🔄 Executing swap...');
    
    try {
      const result = await executeSwap({
        inputMint: swap.fromMint,
        inputDecimals: swap.fromDecimals,
        inputSymbol: swap.fromSymbol,
        outputMint: swap.toMint,
        outputDecimals: swap.toDecimals,
        outputSymbol: swap.toSymbol,
        inputAmount: swap.amount
      });
      
      if (result.success) {
        // Extract signature from MCP response
        let sig = result.data?.signature;
        if (!sig && result.data?.content?.[0]?.text) {
          try {
            const parsed = JSON.parse(result.data.content[0].text);
            sig = parsed.signature;
          } catch (e) {
            console.log('Parse error:', e.message);
          }
        }
        
        if (sig) {
          logQA(`swap ${swap.amount} ${swap.fromSymbol} -> ${swap.toSymbol}`, 'PASS', sig);
          await sendMessage(chatId, `✅ Swap Complete!\n\nTx: ${sig}\n\nView on Solscan: https://solscan.io/tx/${sig}`);
        } else {
          logQA('swap', 'FAIL', null, 'No signature');
          await sendMessage(chatId, '⚠️ Swap executed but signature not found. Check Solscan.');
        }
      } else {
        logQA('swap', 'FAIL', null, result.error);
        await sendMessage(chatId, '❌ Swap failed: ' + (result.error || 'Unknown error'));
      }
    } catch (e) {
      console.error('Swap execution error:', e);
      logQA('swap', 'FAIL', null, e.message);
      await sendMessage(chatId, '❌ Error executing swap');
    }
    
    session.pendingSwap = null;
  };

  // Register cancel handler
  commandHandlers['swap_cancel'] = async (chatId, userId) => {
    const session = getSession(userId);
    if (session) session.pendingSwap = null;
    await sendMessage(chatId, '❌ Swap cancelled');
  };

  return commandHandlers;
}

// Parse buy command with TP/SL
// Examples:
//   buy bonk → { symbol: 'BONK', amount: null, tp: 20, sl: 10 }
//   buy bonk +30% -15% → { symbol: 'BONK', amount: null, tp: 30, sl: 15 }
//   buy 10 bonk +20% -5% → { symbol: 'BONK', amount: 10, tp: 20, sl: 5 }
function parseBuyCommand(text) {
  // Pattern: buy [amount] symbol [+tp%] [-sl%]
  // Amount is optional, defaults to null (will ask user)
  // TP defaults to 20%, SL defaults to 10%
  
  const patterns = [
    // buy 10 bonk +20% -5%
    { regex: /^buy\s+(\d+(?:\.\d+)?)\s+(\w+)\s*([+-]\d+%)?\s*([+-]\d+%)?$/i },
    // buy bonk +20% -5% (no amount)
    { regex: /^buy\s+(\w+)\s*([+-]\d+%)?\s*([+-]\d+%)?$/i }
  ];
  
  // Try pattern with amount first
  let match = text.match(patterns[0].regex);
  if (match) {
    const amount = parseFloat(match[1]);
    const symbol = match[2].toUpperCase();
    const tpMatch = match.find(m => m && m.startsWith('+'));
    const slMatch = match.find(m => m && m.startsWith('-'));
    const tp = tpMatch ? parseInt(tpMatch) : 20;
    const sl = slMatch ? parseInt(slMatch.replace('-', '')) : 10;
    return { symbol, amount, tp, sl };
  }
  
  // Try pattern without amount
  match = text.match(patterns[1].regex);
  if (match) {
    const symbol = match[1].toUpperCase();
    const tpMatch = match.find(m => m && m.startsWith('+'));
    const slMatch = match.find(m => m && m.startsWith('-'));
    const tp = tpMatch ? parseInt(tpMatch) : 20;
    const sl = slMatch ? parseInt(slMatch.replace('-', '')) : 10;
    return { symbol, amount: null, tp, sl };
  }
  
  return null;
}

// Create buy handlers that accept deps
function createBuyHandlers(deps) {
  const { searchToken, getTokenInfo, sendMessage, getSession, addPosition, fetchPrice, getPositionBySymbol, checkSwapRequirements } = deps;
  
  return {
    // Buy with TP/SL handler
    buy_with_tp_sl: async (chatId, userId, text) => {
      const parsed = parseBuyCommand(text);
      if (!parsed) {
        return await sendMessage(chatId, '❌ Usage: buy TOKEN [+TP%] [-SL%] or buy AMOUNT TOKEN [+TP%] [-SL%]');
      }
      
      const { symbol, amount, tp, sl } = parsed;
      
      // Check if position already exists
      const existing = getPositionBySymbol(symbol);
      if (existing) {
        return await sendMessage(chatId, `❌ You already have an active ${symbol} position. Use /positions to see it.`);
      }
      
      await sendMessage(chatId, `🔍 Analyzing ${symbol}...`);
      
      try {
        // Search for token
        const search = await searchToken(symbol);
        const session = getSession(userId);
        
        if (!search.success || !search.data?.results?.length) {
          session.awaitingBuyAmount = false;
          return await sendMessage(chatId, `❌ Token ${symbol} not found`);
        }
        
        const token = search.data.results[0];
        
        // CRITICAL: Check for low liquidity warning
        if (token.lowLiquidityWarning) {
          session.awaitingBuyAmount = false;
          return await sendMessage(chatId, 
            `🚨 SUSPICIOUS TOKEN DETECTED\n\n` +
            `${symbol} found with only $${token.liquidity.toFixed(2)} liquidity.\n\n` +
            `This is likely a fake/scam token.\n` +
            `Real ${symbol} should have millions in liquidity.\n\n` +
            `❌ Trade cancelled for your safety.`
          );
        }
        
        const mint = token.mint || token.address;
        const decimals = token.decimals || 9;
        
        // Use DexScreener aggregated data
        const liquidity = token.liquidity || 0;
        const marketCap = token.marketCap || 0;
        
        // Get current price
        const currentPrice = await fetchPrice(mint);
        if (!currentPrice) {
          session.awaitingBuyAmount = false;
          return await sendMessage(chatId, `❌ Could not fetch price for ${symbol}`);
        }
        
        // Get TRACKR data
        const info = await getTokenInfo(mint);
        
        // Extract real TRACKR data
        const trackrRisk = info.data?.trackrRisk || {};
        const overallRisk = trackrRisk.overallRisk || 'Unknown';
        const safetyIndicators = info.data?.safetyIndicators || trackrRisk.safetyIndicators || [];
        const riskIndicators = info.data?.safetyWarnings || trackrRisk.riskIndicators || [];
        const holdersCount = info.data?.holdersCount || 0;
        const trackrLiquidity = info.data?.liquidity || liquidity;
        
        // Map overallRisk to display
        let riskDisplay;
        if (overallRisk === 'LOW') {
          riskDisplay = '✅ Low Risk';
        } else if (overallRisk === 'MEDIUM') {
          riskDisplay = '⚠️ Medium Risk';
        } else if (overallRisk === 'HIGH') {
          riskDisplay = '🚨 High Risk';
        } else {
          riskDisplay = `❓ ${overallRisk}`;
        }
        
        // Calculate TP/SL prices
        const tpPrice = currentPrice * (1 + tp / 100);
        const slPrice = currentPrice * (1 - sl / 100);
        
        // Get wallet balances for preview
        let balanceInfo = null;
        try {
          const { checkSwapRequirements } = deps;
          if (checkSwapRequirements) {
            balanceInfo = await checkSwapRequirements(amount || 0);
            console.log(`[BUY] Balance check:`, JSON.stringify(balanceInfo));
          }
        } catch (e) {
          console.log(`[BUY] Balance check failed:`, e.message);
        }
        
        // Store in session for later
        session.pendingBuy = {
          symbol,
          mint,
          decimals,
          tp,
          sl,
          tpPrice,
          slPrice,
          entryPrice: currentPrice,
          presetAmount: amount,
          safety: riskDisplay,
          overallRisk,
          safetyIndicators,
          riskIndicators,
          holdersCount,
          liquidity: trackrLiquidity,
          marketCap
        };
        
        // Show preview card with REAL TRACKR data
        let msg = `🪙 ${symbol} — $${currentPrice.toFixed(10)}\n`;
        msg += `🛡️ TRACKR: ${riskDisplay}\n`;
        msg += `💧 Liquidity: $${(trackrLiquidity / 1e6).toFixed(2)}M | MCap: $${(marketCap / 1e6).toFixed(2)}M\n`;
        msg += `👥 Holders: ${holdersCount.toLocaleString()}\n`;
        
        // Show actual safety indicators from TRACKR
        if (safetyIndicators.length > 0) {
          msg += `\n✅ Safety Indicators:\n`;
          safetyIndicators.slice(0, 4).forEach(indicator => {
            msg += `  • ${indicator}\n`;
          });
        }
        
        // Show risk indicators if any
        if (riskIndicators.length > 0) {
          msg += `\n⚠️ Risk Indicators:\n`;
          riskIndicators.forEach(risk => {
            msg += `  • ${risk}\n`;
          });
          msg += `\n`;
        }
        
        msg += `📈 Take Profit: +${tp}% → $${tpPrice.toFixed(10)}\n`;
        msg += `📉 Stop Loss: -${sl}% → $${slPrice.toFixed(10)}\n\n`;
        
        // Show balances if available
        if (balanceInfo && balanceInfo.balances) {
          const { usdc, sol } = balanceInfo.balances;
          msg += `💰 Your USDC: ${usdc.balance.toFixed(2)}\n`;
          msg += `⛽ SOL (gas): ${sol.balance.toFixed(4)}\n\n`;
        }
        
        if (amount) {
          // Check if we have enough USDC
          if (balanceInfo && !balanceInfo.canSwap && balanceInfo.balances) {
            const usdcBalance = balanceInfo.balances.usdc.balance;
            if (usdcBalance < amount) {
              msg += `❌ INSUFFICIENT USDC\n`;
              msg += `You have: ${usdcBalance.toFixed(2)} USDC\n`;
              msg += `Need: ${amount} USDC\n\n`;
              msg += `Trade cancelled.`;
              session.awaitingBuyAmount = false;
              await sendMessage(chatId, msg);
              return;
            }
          }
          
          msg += `Preset amount: ${amount} USDC\n`;
          msg += `Press Confirm to execute or type a different amount:`;
          session.awaitingBuyConfirm = true;
          
          const buttons = {
            inline_keyboard: [[
              { text: `✅ Buy ${amount} USDC`, callback_data: 'buy_confirm' },
              { text: '❌ Cancel', callback_data: 'buy_cancel' }
            ]]
          };
          await sendMessage(chatId, msg, null, buttons);
        } else {
          msg += `How much USDC to spend?\n(Type "cancel" to abort)`;
          session.awaitingBuyAmount = true;
          session.awaitingSince = Date.now();
          await sendMessage(chatId, msg);
        }
        
      } catch (e) {
        console.error('Buy command error:', e);
        const session = getSession(userId);
        session.awaitingBuyAmount = false;
        session.pendingBuy = null;
        await sendMessage(chatId, `❌ Error analyzing ${symbol}. Trade cancelled.`);
      }
    },
    
    // Handle buy amount input
    handle_buy_amount: async (chatId, userId, text) => {
      const session = getSession(userId);
      if (!session.awaitingBuyAmount || !session.pendingBuy) {
        return false; // Not in buy flow
      }
      
      const amount = parseFloat(text);
      if (!amount || amount <= 0) {
        return await sendMessage(chatId, '❌ Invalid amount. Enter a number greater than 0.');
      }
      if (amount > 200) {
        return await sendMessage(chatId, '❌ Max $200 per trade.');
      }
      
      session.pendingBuy.amount = amount;
      session.awaitingBuyAmount = false;
      session.awaitingBuyConfirm = true;
      
      const { symbol, entryPrice } = session.pendingBuy;
      const estimatedTokens = amount / entryPrice;
      
      let msg = `🔄 Swap Preview\n\n`;
      msg += `${amount} USDC → ~${estimatedTokens.toFixed(4)} ${symbol}\n`;
      msg += `Entry: $${entryPrice.toFixed(10)}\n\n`;
      msg += `Confirm to execute?`;
      
      const buttons = {
        inline_keyboard: [[
          { text: '✅ Confirm', callback_data: 'buy_confirm' },
          { text: '❌ Cancel', callback_data: 'buy_cancel' }
        ]]
      };
      await sendMessage(chatId, msg, null, buttons);
    },
    
    // Execute buy and start monitoring
    execute_buy: async (chatId, userId, deps) => {
      const session = getSession(userId);
      if (!session.pendingBuy) {
        return await sendMessage(chatId, '❌ No pending buy');
      }
      
      const { symbol, mint, decimals, amount, tp, sl, tpPrice, slPrice, entryPrice } = session.pendingBuy;
      
      await sendMessage(chatId, `🔄 Executing buy via Jupiter...`);
      
      console.log(`[BUY] Mint: ${mint}, Symbol: ${symbol}, Amount: ${amount} USDC`);
      
      try {
        // Get wallet info for signing
        const { getWalletPortfolio } = deps;
        const walletInfo = await getWalletPortfolio();
        
        if (!walletInfo.success) {
          return await sendMessage(chatId, '❌ Could not get wallet info');
        }
        
        const userPublicKey = walletInfo.data?.publicKey;
        
        // Use direct Jupiter swap
        const result = await executeJupiterSwap({
          inputMint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
          outputMint: mint,
          amount: amount,
          inputDecimals: 6,
          slippageBps: 100,
          userPublicKey: userPublicKey
        });
        
        console.log(`[SWAP RESULT]:`, JSON.stringify(result, null, 2));
        
        if (!result.success) {
          console.log(`[SWAP FAILED] ${symbol}:`, result.error);
          return await sendMessage(chatId, `❌ Buy failed: ${result.error}`);
        }
        
        const sig = result.signature;
        console.log(`[SWAP] ${symbol} swap signature: ${sig}`);
        
        // Transaction already confirmed by Jupiter swap function
        if (sig) {
          // Calculate token amount received (approximate)
          const tokenAmount = amount / entryPrice;
          
          while (retries > 0 && !confirmed) {
            try {
              // Check signature status via Solana RPC
              const response = await axios.post('https://api.mainnet-beta.solana.com', {
                jsonrpc: '2.0',
                id: 1,
                method: 'getSignatureStatuses',
                params: [[sig], { searchTransactionHistory: true }]
              }, { timeout: 5000 });
              
              const status = response.data?.result?.value?.[0];
              
              if (status) {
                if (status.err) {
                  // Transaction failed
                  console.log(`[SWAP] Transaction failed: ${JSON.stringify(status.err)}`);
                  await sendMessage(chatId, `❌ Transaction failed on-chain. Check Solscan for details.\n\nhttps://solscan.io/tx/${sig}`);
                  session.pendingBuy = null;
                  session.awaitingBuyConfirm = false;
                  return;
                }
                
                if (status.confirmationStatus === 'confirmed' || status.confirmationStatus === 'finalized') {
                  confirmed = true;
                  console.log(`[SWAP] Transaction confirmed: ${sig}`);
                  break;
                }
              }
            } catch (e) {
              console.log(`[SWAP] Polling error: ${e.message}`);
            }
            
            retries--;
            if (!confirmed) {
              await new Promise(r => setTimeout(r, 2000));
            }
          }
          
          if (!confirmed) {
            console.log(`[SWAP] Transaction not confirmed after 60s: ${sig}`);
            await sendMessage(chatId, `⚠️ Transaction submitted but not confirmed within 60 seconds.\nCheck manually: https://solscan.io/tx/${sig}`);
            // Continue anyway - it might still land
          }
        } else {
          console.log('[SWAP] No signature found in response');
          await sendMessage(chatId, '⚠️ No transaction signature received. The swap may not have executed.');
          session.pendingBuy = null;
          session.awaitingBuyConfirm = false;
          return;
        }
        
        // Calculate token amount received (approximate)
        const tokenAmount = amount / entryPrice;
        
        // Add to positions
        const position = {
          symbol,
          mint,
          decimals,
          usdcAmount: amount,
          tokenAmount,
          entryPrice,
          takeProfit: tp,
          stopLoss: sl,
          tpPrice,
          slPrice,
          signature: sig
        };
        
        const added = addPosition(position);
        if (!added.success) {
          await sendMessage(chatId, `⚠️ Bought but couldn't save position: ${added.error}\n\nTx: https://solscan.io/tx/${sig}`);
        } else {
          await sendMessage(chatId, 
            `✅ BOUGHT ${symbol}!\n\n` +
            `Spent: ${amount} USDC\n` +
            `Got: ~${tokenAmount.toFixed(4)} ${symbol}\n` +
            `Entry: $${entryPrice.toFixed(10)}\n\n` +
            `📈 TP: +${tp}% at $${tpPrice.toFixed(10)}\n` +
            `📉 SL: -${sl}% at $${slPrice.toFixed(10)}\n\n` +
            `Monitoring active. I'll sell when target hit.\n\n` +
            `Tx: https://solscan.io/tx/${sig}`
          );
        }
        
      } catch (e) {
        console.error('Execute buy error:', e);
        await sendMessage(chatId, '❌ Error executing buy');
      }
      
      // Clear session
      session.pendingBuy = null;
      session.awaitingBuyAmount = false;
      session.awaitingBuyConfirm = false;
    },
    
    // Cancel buy
    cancel_buy: async (chatId, userId) => {
      const session = getSession(userId);
      session.pendingBuy = null;
      session.awaitingBuyAmount = false;
      session.awaitingBuyConfirm = false;
      await sendMessage(chatId, '❌ Buy cancelled');
    }
  };
}

// Route a command text to the appropriate handler
async function routeCommand(text, chatId, userId, handlers, sessions, getSession) {
  text = text.trim();
  
  // Amount input after trending selection - CHECK THIS FIRST
  const session = sessions?.[userId];
  if (text.match(/^\d+(\.\d+)?$/) && session?.awaitingAmount && handlers['amount_input']) {
    await handlers['amount_input'](chatId, userId, text);
    return true;
  }
  
  // Check for exact matches
  if (text === 'balance' || text === '/balance') {
    await handlers['balance'](chatId, userId, text);
    return true;
  }
  
  // Token commands
  if (text.match(/^token\s+\w+$/i) || text.match(/^\/token\s+\w+$/i) || text.match(/^check\s+\w+$/i)) {
    await handlers['token'](chatId, userId, text);
    return true;
  }
  
  // Buy with TP/SL command (check before generic swap)
  if (text.match(/^buy\s+\w+/i) && handlers['buy_with_tp_sl']) {
    await handlers['buy_with_tp_sl'](chatId, userId, text);
    return true;
  }
  
  // Close position command
  if (text.match(/^(?:sell|close)\s+\w+/i) && handlers['close_position']) {
    await handlers['close_position'](chatId, userId, text);
    return true;
  }
  
  // Show positions command
  if (text === '/positions' && handlers['show_positions']) {
    await handlers['show_positions'](chatId, userId);
    return true;
  }
  
  // Swap commands (natural language)
  if (text.match(/^swap\s+/i) || text.match(/^\/swap\s+/i) || text.match(/^buy\s+/i) || text.match(/^sell\s+/i)) {
    await handlers['swap'](chatId, userId, text);
    return true;
  }
  
  // Number replies for trending
  if (text.match(/^[123]$/) && handlers['trending_select']) {
    await handlers['trending_select'](chatId, userId, text);
    return true;
  }
  
  return false; // No handler found
}

module.exports = { registerCoreCommands, routeCommand, createBuyHandlers, parseBuyCommand };

require('dotenv').config();
process.env.MOONGATE_TOKEN = process.env.MOONGATE_JWT;

const axios = require('axios');
const { getPortfolio, getWalletPortfolio, searchToken, getTokenInfo, executeSwap } = require('./moongate');
const fs = require('fs');

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const USER_ID = parseInt(process.env.ALLOWED_TELEGRAM_USER_ID);
const API = `https://api.telegram.org/bot${TOKEN}`;

let offset = 0;
let qaMode = false;
let qaResults = [];

// Session storage
const sessions = {};

function getSession(userId) {
  if (!sessions[userId]) sessions[userId] = {};
  return sessions[userId];
}

async function sendMessage(chatId, text, parseMode = null, buttons = null) {
  const params = { chat_id: chatId, text, parse_mode: parseMode };
  if (buttons) params.reply_markup = JSON.stringify(buttons);
  try {
    await axios.post(`${API}/sendMessage`, params);
  } catch (e) {
    console.error('Send error:', e.message);
  }
}

// ==================== COMMANDS ====================

async function handleBalance(chatId, userId) {
  logQA('balance', 'START');
  await sendMessage(chatId, '📊 Fetching portfolio...');
  
  const result = await getPortfolio();
  if (!result.success) {
    logQA('balance', 'FAIL', null, result.error);
    return sendMessage(chatId, '❌ Error: ' + result.error);
  }
  
  const data = result.data;
  const msg = `💰 *Portfolio*\n\nSOL: ${data.solanaBalance?.balance?.substring(0, 6) || '0'} ($${data.solanaBalance?.usdValue?.toFixed(2) || 0})\nTokens: ${data.tokens?.length || 0}\nTotal: $${data.portfolio?.totalValue?.toFixed(2) || 0}`;
  
  logQA('balance', 'PASS');
  await sendMessage(chatId, msg, 'Markdown');
}

async function handleToken(chatId, symbol) {
  logQA(`token ${symbol}`, 'START');
  await sendMessage(chatId, `🔍 Analyzing ${symbol}...`);
  
  const search = await searchToken(symbol);
  if (!search.success || !search.data?.results?.length) {
    logQA(`token ${symbol}`, 'FAIL', null, 'Token not found');
async function handleSwapExecute(chatId, userId) {
  const session = getSession(userId);
  const swap = session.pendingSwap;
  
  if (!swap) {
    return sendMessage(chatId, '❌ No pending swap');
  }
  
  if (Date.now() - swap.timestamp > 60000) {
    session.pendingSwap = null;
    logQA('swap', 'FAIL', null, 'Expired');
    return sendMessage(chatId, '❌ Swap expired');
  }
  
  await sendMessage(chatId, '🔄 Executing swap...');
  
  try {
    const fromMint = swap.fromSymbol === 'USDC' ? 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' : 'So11111111111111111111111111111111111111112';
    const toMint = swap.toSymbol === 'USDC' ? 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' : 'So11111111111111111111111111111111111111112';
    
    const result = await executeSwap({
      inputMint: fromMint,
      inputDecimals: swap.fromSymbol === 'USDC' ? 6 : 9,
      inputSymbol: swap.fromSymbol,
      outputMint: toMint,
      outputDecimals: swap.toSymbol === 'USDC' ? 6 : 9,
      outputSymbol: swap.toSymbol,
      inputAmount: swap.amount
    });
    
    if (result.success) {
      // FIX: Extract signature from MCP response format
      let sig = null;
      
      // Try direct access first
      if (result.data?.signature) {
        sig = result.data.signature;
      }
      // Try parsing from content array
      else if (result.data?.content?.[0]?.text) {
        try {
          const parsed = JSON.parse(result.data.content[0].text);
          sig = parsed.signature;
        } catch (e) {
          console.log('Parse error:', e.message);
        }
      }
      
      if (sig) {
        logQA(`swap ${swap.amount} ${swap.fromSymbol} -> ${swap.toSymbol}`, 'PASS', sig);
        await sendMessage(chatId, `✅ *Swap Complete!*\n\nTx: \`${sig}\`\n\n[View on Solscan](https://solscan.io/tx/${sig})`, 'Markdown');
      } else {
        console.log('Full result:', JSON.stringify(result, null, 2));
        logQA('swap', 'FAIL', null, 'No signature');
        await sendMessage(chatId, '⚠️ Swap executed but signature not found. Check Solscan for recent transactions.');
      }
    } else {
      logQA('swap', 'FAIL', null, result.error);
      await sendMessage(chatId, '❌ Swap failed: ' + result.error);
    }
  } catch (e) {
    logQA('swap', 'FAIL', null, e.message);
    await sendMessage(chatId, '❌ Error: ' + e.message);
  }
  
  session.pendingSwap = null;
}      outputSymbol: swap.toSymbol,
      inputAmount: swap.amount
    });
    
    if (result.success) {
      // Extract signature from MCP response format
      let sig = result.data.signature;
      if (!sig && result.data.content) {
        try {
          const parsed = JSON.parse(result.data.content[0]?.text);
          sig = parsed.signature;
        } catch (e) {
          console.log('Failed to parse signature from content:', e.message);
        }
      }
      
      if (sig) {
        logQA(`swap ${swap.amount} ${swap.fromSymbol} -> ${swap.toSymbol}`, 'PASS', sig);
        await sendMessage(chatId, `✅ *Swap Complete!*\n\nTx: \`${sig}\`\n\n[View on Solscan](https://solscan.io/tx/${sig})`, 'Markdown');
      } else {
        logQA('swap', 'FAIL', null, 'No signature in response');
        await sendMessage(chatId, '⚠️ Swap may have completed but signature not found. Check your wallet.');
      }
    } else {
      logQA('swap', 'FAIL', null, result.error);
      await sendMessage(chatId, '❌ Swap failed: ' + result.error);
    }
  } catch (e) {
    logQA('swap', 'FAIL', null, e.message);
    await sendMessage(chatId, '❌ Error: ' + e.message);
  }
  
  session.pendingSwap = null;
}

async function handleTrending(chatId, userId) {
  logQA('trending', 'START');
  await sendMessage(chatId, '🔥 Fetching trending...');
  
  try {
    const res = await axios.get('https://api.dexscreener.com/token-boosts/top/v1', { timeout: 10000 });
    const tokens = res.data?.filter(t => t.chainId === 'solana').slice(0, 3);
    
    if (!tokens?.length) {
      logQA('trending', 'FAIL', null, 'No tokens');
      return sendMessage(chatId, '❌ No trending tokens');
    }
    
    // Fetch detailed info for each token
    const enrichedTokens = [];
    for (const t of tokens) {
      try {
        const priceRes = await axios.get(`https://api.dexscreener.com/latest/dex/tokens/${t.tokenAddress}`, { timeout: 5000 });
        const pair = priceRes.data?.pairs?.find(p => p.chainId === 'solana');
        enrichedTokens.push({
          address: t.tokenAddress,
          symbol: pair?.baseToken?.symbol || t.tokenAddress.slice(0, 8),
          name: pair?.baseToken?.name || 'Unknown',
          priceChange: pair?.priceChange?.h24 || 0,
          marketCap: pair?.marketCap || 0,
          volume24h: pair?.volume?.h24 || 0
        });
      } catch (e) {
        enrichedTokens.push({
          address: t.tokenAddress,
          symbol: t.tokenAddress.slice(0, 8),
          name: 'Unknown',
          priceChange: 0,
          marketCap: 0,
          volume24h: 0
        });
      }
    }
    
    // Store in session
    const session = getSession(userId);
    session.trendingTokens = enrichedTokens;
    
    let msg = '🔥 *Top 3 Trending (24h)*\n\n';
    enrichedTokens.forEach((t, i) => {
      const change = t.priceChange;
      const emoji = change >= 0 ? '🟢' : '🔴';
      msg += `${i+1}. *${t.symbol}* — ${t.name?.substring(0, 20)}\n`;
      msg += `   ${emoji} ${change >= 0 ? '+' : ''}${change.toFixed(1)}% 24h\n`;
      msg += `   👥 MC: $${((t.marketCap || 0) / 1e6).toFixed(2)}M\n`;
      msg += `   💧 Vol: $${((t.volume24h || 0) / 1e6).toFixed(1)}M\n\n`;
    });
    msg += 'Reply *1*, *2*, or *3* to buy that token';
    
    logQA('trending', 'PASS');
    await sendMessage(chatId, msg, 'Markdown');
  } catch (e) {
    logQA('trending', 'FAIL', null, e.message);
    await sendMessage(chatId, '❌ Error');
  }
}

function logQA(command, result, signature = null, error = null) {
  const entry = { command, result, signature, error, timestamp: new Date().toISOString() };
  qaResults.push(entry);
  console.log(`QA: ${command} | ${result}${signature ? ' | ' + signature : ''}${error ? ' | ERROR: ' + error : ''}`);
}

async function generateQAReport(chatId) {
  let msg = '*📊 QA REPORT*\n\n';
  msg += '| Command | Result | Sig | Error |\n';
  msg += '|---------|--------|-----|-------|\n';
  
  qaResults.forEach(r => {
    const sig = r.signature ? r.signature.substring(0, 8) + '...' : '-';
    const err = r.error ? r.error.substring(0, 20) : '-';
    msg += `| ${r.command} | ${r.result} | ${sig} | ${err} |\n`;
  });
  
  await sendMessage(chatId, msg, 'Markdown');
  
  // Save to file
  fs.writeFileSync('qa-report.json', JSON.stringify(qaResults, null, 2));
}

// ==================== POLLING ====================

async function poll() {
  console.log('🌙 QA Bot Started');
  
  while (true) {
    try {
      const { data } = await axios.get(`${API}/getUpdates`, {
        params: { offset, timeout: 30 },
        timeout: 35000
      });
      
      if (data.result?.length > 0) {
        for (const update of data.result) {
          offset = update.update_id + 1;
          const msg = update.message;
          const cb = update.callback_query;
          
          if (cb) {
            // Handle buttons
            const userId = cb.from.id;
            const chatId = cb.message.chat.id;
            
            if (cb.data === 'swap_confirm') {
              await handleSwapExecute(chatId, userId);
            } else if (cb.data === 'swap_cancel') {
              getSession(userId).pendingSwap = null;
              await sendMessage(chatId, '❌ Cancelled');
            }
            
            // Answer callback
            axios.post(`${API}/answerCallbackQuery`, { callback_query_id: cb.id });
            continue;
          }
          
          if (!msg || msg.from?.id !== USER_ID) continue;
          
          const text = msg.text;
          console.log('Received:', text);
          
          // Parse commands
          if (text === '/balance') {
            await handleBalance(msg.chat.id, msg.from.id);
          } else if (text.startsWith('/token ')) {
            const symbol = text.split(' ')[1]?.toUpperCase();
            if (symbol) await handleToken(msg.chat.id, symbol);
          } else if (text.startsWith('/swap ')) {
            // Parse: /swap 0.1 USDC SOL
            const parts = text.split(' ');
            if (parts.length >= 4) {
              const amount = parseFloat(parts[1]);
              const from = parts[2].toUpperCase();
              const to = parts[4]?.toUpperCase() || parts[3]?.toUpperCase();
              await handleSwapPreview(msg.chat.id, msg.from.id, amount, from, to);
            }
          } else if (text === '/trending') {
            await handleTrending(msg.chat.id, msg.from.id);
          } else if (/^[123]$/.test(text)) {
            // Handle trending selection
            const session = getSession(msg.from.id);
            if (session.trendingTokens) {
              const idx = parseInt(text) - 1;
              const token = session.trendingTokens[idx];
              if (token) {
                session.selectedToken = token;
                session.awaitingAmount = true;
                await sendMessage(msg.chat.id, 
                  `📊 *${token.symbol}* — ${token.name?.substring(0, 20)}\n` +
                  `Price change: ${token.priceChange >= 0 ? '+' : ''}${token.priceChange.toFixed(1)}%\n\n` +
                  `💰 *How much USDC do you want to buy?*\n` +
                  `Reply with amount (e.g., 5, 10, 20)`,
                  'Markdown'
                );
              }
            }
          } else if (/^\d+(\.\d+)?$/.test(text) && getSession(msg.from.id).awaitingAmount) {
            // Handle amount input for buy
            const session = getSession(msg.from.id);
            const amount = parseFloat(text);
            const token = session.selectedToken;
            
            if (amount > 0 && amount <= 200 && token) {
              session.awaitingAmount = false;
              await handleSwapPreview(msg.chat.id, msg.from.id, amount, 'USDC', token.symbol);
            } else if (amount > 200) {
              await sendMessage(msg.chat.id, '❌ Max $200 per swap');
            } else {
              await sendMessage(msg.chat.id, '❌ Invalid amount');
            }
          } else if (text === '/qareport') {
            await generateQAReport(msg.chat.id);
          } else if (text === '/start') {
            await sendMessage(msg.chat.id, 
              '🌙 *QA Bot*\n\nCommands:\n' +
              '/balance - Check portfolio\n' +
              '/token SYMBOL - Analyze token\n' +
              '/swap AMT FROM -> TO - Swap\n' +
              '/trending - Top tokens\n' +
              '/qareport - Generate report',
              'Markdown'
            );
          }
        }
      }
    } catch (e) {
      console.error('Poll error:', e.message);
    }
    
    await new Promise(r => setTimeout(r, 100));
  }
}

poll();

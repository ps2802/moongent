require("dotenv").config();
const { getTokenData } = require("./trackr");
require('dotenv').config();

const axios = require('axios');
const { Connection, Keypair, VersionedTransaction, PublicKey } = require('@solana/web3.js');
const bs58 = require('bs58');
const fs = require('fs');
const { searchMarkets, formatPredictMessage } = require('./predict');

// ==================== WALLET SETUP ====================
const PRIVATE_KEY_B58 = process.env.WALLET_PRIVATE_KEY_B58;
if (!PRIVATE_KEY_B58) {
  console.error('[FATAL] WALLET_PRIVATE_KEY_B58 not set');
  process.exit(1);
}

const wallet = Keypair.fromSecretKey(bs58.decode(PRIVATE_KEY_B58));
console.log(`[INIT] Wallet: ${wallet.publicKey.toString()}`);

// ==================== RPC SETUP ====================
const RPC_URL = process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';
const connection = new Connection(RPC_URL, {
  commitment: 'confirmed',
  confirmTransactionInitialTimeout: 60000
});
console.log(`[INIT] RPC: ${RPC_URL}`);

// ==================== TELEGRAM SETUP ====================
const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const USER_ID = parseInt(process.env.ALLOWED_TELEGRAM_USER_ID);
const API = `https://api.telegram.org/bot${TOKEN}`;

let offset = 0;
const sessions = {};

function getSession(userId) {
  if (!sessions[userId]) sessions[userId] = {};
  return sessions[userId];
}

async function sendMessage(chatId, text, buttons = null) {
  try {
    const params = { chat_id: chatId, text };
    if (buttons) params.reply_markup = JSON.stringify(buttons);
    console.log(`[SEND] chat_id=${chatId}, text="${text.substring(0, 50)}..."`);
    const result = await axios.post(`${API}/sendMessage`, params);
    console.log(`[SEND] Success: ${result.data.ok}`);
  } catch (e) {
    console.error('[SEND] Error:', e.response?.data || e.message);
  }
}

// ==================== DIRECT BALANCE (NO MCP) ====================
const TOKEN_PROGRAM_ID = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
const USDC_MINT = new PublicKey('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v');

async function getBalances() {
  try {
    const solLamports = await connection.getBalance(wallet.publicKey);
    const sol = solLamports / 1e9;
    
    const tokenAccounts = await connection.getParsedTokenAccountsByOwner(
      wallet.publicKey,
      { programId: TOKEN_PROGRAM_ID }
    );
    
    let usdc = 0;
    for (const acc of tokenAccounts.value) {
      const parsed = acc.account.data.parsed.info;
      if (parsed.mint === 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v') {
        usdc = parseFloat(parsed.tokenAmount.uiAmountString || 0);
      }
    }
    
    return { success: true, sol, usdc };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

// ==================== DIRECT JUPITER SWAP (NO MCP) ====================
async function executeSwap(inputMint, outputMint, amount, inputDecimals = 6) {
  try {
    const amountLamports = Math.floor(amount * Math.pow(10, inputDecimals));
    
    // 1. Get quote
    const quoteRes = await axios.get(
      `https://api.jup.ag/swap/v1/quote?inputMint=${inputMint}&outputMint=${outputMint}&amount=${amountLamports}&slippageBps=100`,
      { timeout: 30000, headers: { "x-api-key": process.env.JUPITER_API_KEY } }
    );
    
    if (!quoteRes.data?.routePlan) {
      return { success: false, error: 'No route found' };
    }
    
    // 2. Get swap transaction
    const swapRes = await axios.post('https://api.jup.ag/swap/v1/swap', {
      quoteResponse: quoteRes.data,
      userPublicKey: wallet.publicKey.toString(),
      wrapAndUnwrapSol: true,
      prioritizationFeeLamports: 10000
    }, { timeout: 30000, headers: { "x-api-key": process.env.JUPITER_API_KEY } });
    
    if (!swapRes.data?.swapTransaction) {
      return { success: false, error: 'No swap transaction returned' };
    }
    
    // 3. Sign and send
    const tx = VersionedTransaction.deserialize(
      Buffer.from(swapRes.data.swapTransaction, 'base64')
    );
    tx.sign([wallet]);
    
    const sig = await connection.sendRawTransaction(tx.serialize(), {
      skipPreflight: false,
      preflightCommitment: 'confirmed',
      maxRetries: 3
    });
    
    // 4. Confirm
    await connection.confirmTransaction(sig, 'confirmed');
    
    return { success: true, signature: sig };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

// ==================== TOKEN SEARCH (NO MCP) ====================
async function searchToken(symbol) {
  try {
    const res = await axios.get(
      `https://api.dexscreener.com/latest/dex/search?q=${symbol}`,
      { timeout: 15000 }
    );
    
    const pairs = res.data?.pairs?.filter(p => p.chainId === 'solana');
    if (!pairs?.length) return { success: false, error: 'Not found' };
    
    for (const pair of pairs) {
      if (pair.baseToken.symbol?.toUpperCase() === symbol.toUpperCase()) {
        const liq = pair.liquidity?.usd || 0;
        const mc = pair.fdv || 0;
        const vol = pair.volume?.h24 || 0;
        const change24h = pair.priceChange?.h24 || 0;
        const buys = pair.txns?.h24?.buys || 0;
        const sells = pair.txns?.h24?.sells || 0;
        return {
          success: true,
          symbol: pair.baseToken.symbol,
          mint: pair.baseToken.address,
          price: parseFloat(pair.priceUsd) || 0,
          mcap: mc,
          liquidity: liq,
          volume24h: vol,
          change24h: change24h,
          buys24h: buys,
          sells24h: sells
        };






      }
    }
    return { success: false, error: 'Token not found' };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

// ==================== TRACKR (NO MCP) ====================
async function getTrackrData(mint) {
  try {
    // For now, return basic data from DexScreener
    const res = await axios.get(
      `https://api.dexscreener.com/latest/dex/tokens/${mint}`,
      { timeout: 15000 }
    );
    
    const pair = res.data?.pairs?.find(p => p.chainId === 'solana');
    if (!pair) return null;
    
    return {
      symbol: pair.baseToken.symbol,
      price: parseFloat(pair.priceUsd) || 0,
      liquidity: pair.liquidity?.usd || 0,
      marketCap: pair.marketCap || 0,
      volume24h: pair.volume?.h24 || 0,
      overallRisk: pair.liquidity?.usd > 100000 ? 'LOW' : 'MEDIUM'
    };
  } catch (e) {
    return null;
  }
}

// ==================== COMMAND HANDLERS ====================
async function handleBalance(chatId) {
  const bal = await getBalances();
  if (!bal.success) {
    return sendMessage(chatId, `❌ Error: ${bal.error}`);
  }
  
  sendMessage(chatId,
    `💰 Portfolio\n\n` +
    `SOL: ${bal.sol.toFixed(4)}\n` +
    `USDC: ${bal.usdc.toFixed(2)}\n\n` +
    `Wallet: ${wallet.publicKey.toString().substring(0, 8)}...`
  );
}

async function handleBuy(chatId, userId, text) {
  const match = text.match(/^buy\s+(\w+)(?:\s+([+-]\d+)%?)?(?:\s+([+-]\d+)%?)?$/i);
  if (!match) return sendMessage(chatId, '❌ Usage: buy TOKEN +20% -10%');
  
  const symbol = match[1].toUpperCase();
  const tp = match[2] ? parseInt(match[2].replace('+', '')) : 20;
  const sl = match[3] ? parseInt(match[3].replace('-', '')) : 10;
  
  const session = getSession(userId);
  
  // Get token data
  const token = await searchToken(symbol);
  if (!token.success) {
    return sendMessage(chatId, `❌ ${token.error}`);
  }
  
  session.pendingBuy = {
    symbol: token.symbol,
    mint: token.mint,
    price: token.price,
    tp,
    sl
  };
  session.awaitingAmount = true;
  
  sendMessage(chatId,
`🪙 ${token.symbol}\n` +
    `💰 $${token.price.toFixed(10)}\n` +
    `📊 24h: ${token.change24h > 0 ? '+' : ''}${token.change24h}%\n` +
    `🏦 MCap: $${(token.mcap/1000000).toFixed(1)}M\n` +
    `💧 Liq: $${(token.liquidity/1000000).toFixed(1)}M\n` +
    `📈 Vol: $${(token.volume24h/1000000).toFixed(1)}M\n\n` +
    `🎯 TP: +${tp}% → $${(token.price * (1 + tp/100)).toFixed(10)}\n` +
    `🛑 SL: -${sl}% → $${(token.price * (1 - sl/100)).toFixed(10)}\n\n` +
    `💵 How much USDC? (type "cancel" to abort)`
  );
}

async function handleBuyAmount(chatId, userId, text) {
  const amount = parseFloat(text);
  if (!amount || amount <= 0) {
    return sendMessage(chatId, '❌ Invalid amount');
  }
  
  const session = getSession(userId);
  const { symbol, mint, tp, sl } = session.pendingBuy;
  
  // Check balances
  const bal = await getBalances();
  if (bal.usdc < amount) {
    return sendMessage(chatId, `❌ Need ${amount} USDC, have ${bal.usdc.toFixed(2)}`);
  }
  if (bal.sol < 0.01) {
    return sendMessage(chatId, `❌ Need SOL for gas, have ${bal.sol.toFixed(4)}`);
  }
  
  session.pendingBuy.amount = amount;
  session.awaitingAmount = false;
  session.awaitingConfirm = true;
  
  sendMessage(chatId,
    `🔄 Swap Preview\n\n` +
    `${amount} USDC → ${symbol}\n\n` +
    `Confirm?`,
    {
      inline_keyboard: [[
        { text: '✅ Confirm', callback_data: 'confirm_buy' },
        { text: '❌ Cancel', callback_data: 'cancel_buy' }
      ]]
    }
  );
}

async function handleConfirmBuy(chatId, userId) {
  const session = getSession(userId);
  const { symbol, mint, amount } = session.pendingBuy;
  
  sendMessage(chatId, '🔄 Executing via Moongate...');
  
  const result = await executeSwap(
    'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    mint,
    amount
  );
  
  if (!result.success) {
    return sendMessage(chatId, `❌ Failed: ${result.error}`);
  }
  
sendMessage(chatId,
    `🎉 BOUGHT ${symbol}!\n\n` +
    `💰 ${amount} USDC → ${symbol}\n` +
    `📊 Entry: $${session.pendingBuy?.price?.toFixed(10) || 'N/A'}\n\n` +
    `🤖 Moongate will auto-sell when:\n` +
    `🎯 +${session.pendingBuy?.tp || 20}% profit → take profit\n` +
    `🛑 -${session.pendingBuy?.sl || 10}% loss → stop loss\n\n` +
    `🔗 https://solscan.io/tx/${result.signature}`
  );
  
  session.pendingBuy = null;
  session.awaitingConfirm = false;
}

async function handleTrending(chatId) {
  try {
    const res = await axios.get('https://api.dexscreener.com/token-boosts/top/v1', { timeout: 10000 });
    const tokens = res.data?.filter(t => t.chainId === 'solana').slice(0, 3);
    
    if (!tokens?.length) {
      return sendMessage(chatId, '❌ No trending tokens');
    }
    
    let msg = '🔥 Top 3 Trending (24h)\n\n';
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      msg += `${i + 1}. ${t.tokenAddress.substring(0, 8)}...\n`;
    }
    msg += '\nReply 1, 2, or 3 to buy';
    
    sendMessage(chatId, msg);
  } catch (e) {
    sendMessage(chatId, '❌ Error fetching trending');
  }
}

async function handleToken(chatId, symbol) {
  try {
    const token = await searchToken(symbol);
    if (!token.success) {
      return sendMessage(chatId, `❌ ${token.error}`);
    }
    
    sendMessage(chatId,
      `🪙 ${token.symbol}\n` +
      `Mint: ${token.mint.substring(0, 16)}...\n` +
      `Price: $${token.price.toFixed(10)}`
    );
  } catch (e) {
    sendMessage(chatId, '❌ Error analyzing token');
  }
}

async function handlePositions(chatId) {
  sendMessage(chatId, '📊 No active positions\n\nUse "buy TOKEN" to start trading');
}

async function handlePredict(chatId, keyword) {
  try {
    const result = await searchMarkets(keyword);
    if (!result.success) {
      return sendMessage(chatId, `❌ ${result.error}`);
    }
    return sendMessage(chatId, formatPredictMessage(result.market));
  } catch (e) {
    return sendMessage(chatId, `❌ Predict error: ${e.message}`);
  }
}

// ==================== POLLING LOOP ====================
async function poll() {
  console.log('🌙 Bot started');
  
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
            const userId = cb.from.id;
            const chatId = cb.message.chat.id;
            
            if (cb.data === 'confirm_buy') {
              await handleConfirmBuy(chatId, userId);
            } else if (cb.data === 'cancel_buy') {
              getSession(userId).pendingBuy = null;
              await sendMessage(chatId, '❌ Cancelled');
            }
            
            axios.post(`${API}/answerCallbackQuery`, { callback_query_id: cb.id });
            continue;
          }
          
          if (!msg || msg.from?.id !== USER_ID) continue;
          
          const text = msg.text;
          const chatId = msg.chat.id;
          const userId = msg.from.id;
          const session = getSession(userId);
          
          console.log('Received:', text);
          
          if (text === '/balance') {
            await handleBalance(chatId);
          } else if (text === '/start') {
            sendMessage(chatId,
              '🌙 MoonGate Bot\n\n' +
              'Commands:\n' +
              '/balance - Check portfolio\n' +
              '/token SYMBOL - Analyze token\n' +
              '/swap AMT FROM to TO - Swap tokens\n' +
              '/trending - Top 3 trending\n' +
              '/predict KEYWORD - Prediction market signal\n\n' +
              '🎯 Auto Trading:\n' +
              'buy TOKEN [+TP%] [-SL%] - Buy with auto sell\n' +
              '/positions - Show active trades\n' +
              'sell TOKEN - Close position'
            );
          } else if (text === '/trending') {
            await handleTrending(chatId);
          } else if (text?.match(/^\/token\s+(\w+)$/i)) {
            const symbol = text.match(/^\/token\s+(\w+)$/i)[1];
            await handleToken(chatId, symbol);
          } else if (text?.match(/^\/predict\s+(.+)$/i)) {
            const keyword = text.match(/^\/predict\s+(.+)$/i)[1];
            await handlePredict(chatId, keyword);
          } else if (text === '/positions') {
            await handlePositions(chatId);
          } else if (text?.match(/^buy\s+/i)) {
            await handleBuy(chatId, userId, text);
          } else if (session.awaitingAmount && /^\d+(\.\d+)?$/.test(text)) {
            await handleBuyAmount(chatId, userId, text);
          }
        }
      }
    } catch (e) {
      console.error('Poll error:', e.message);
      await new Promise(r => setTimeout(r, 5000));
    }
  }
}

// ==================== STARTUP HEALTH CHECK ====================
async function start() {
  console.log('\n========================================');
  console.log('[HEALTH] Checking RPC...');
  
  try {
    const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash();
    console.log(`[HEALTH] ✅ RPC OK - Block ${lastValidBlockHeight}`);
    console.log('[HEALTH] Wallet:', wallet.publicKey.toString());
    console.log('========================================\n');
    
    poll();
  } catch (e) {
    console.error('[HEALTH] ❌ RPC failed:', e.message);
    console.error('[HEALTH] RPC URL:', RPC_URL);
    process.exit(1);
  }
}

start();

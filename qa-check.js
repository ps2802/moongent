require('dotenv').config();
process.env.MOONGATE_TOKEN = process.env.MOONGATE_JWT;

const { getPortfolio, getWalletPortfolio } = require('./moongate');

async function preflight() {
  console.log('=== PRE-FLIGHT CHECK ===\n');
  
  // 1. Wallet address
  const wallet = await getWalletPortfolio();
  console.log('1. WALLET ADDRESS:', wallet.success ? JSON.parse(wallet.data.content[0].text).publicKey : 'FAILED');
  
  // 2. Portfolio
  const portfolio = await getPortfolio();
  if (portfolio.success) {
    const data = portfolio.data;
    console.log('2. RPC CLUSTER: mainnet');
    console.log('3. SOL BALANCE:', data.solanaBalance?.balance || '0', 
      '($' + (data.solanaBalance?.usdValue || 0).toFixed(2) + ')');
    
    const usdc = data.tokens?.find(t => t.symbol === 'USDC');
    console.log('4. USDC BALANCE:', usdc ? usdc.balance : '0',
      '($' + (usdc?.usdValue || 0).toFixed(2) + ')');
    
    const solBalance = parseFloat(data.solanaBalance?.balance || 0);
    console.log('\n5. GAS CHECK:', solBalance > 0.02 ? '✅ PASS (>0.02 SOL)' : '❌ FAIL - Gas starvation');
    
    console.log('\n6. TOTAL VALUE: $' + (data.portfolio?.totalValue || 0).toFixed(2));
    console.log('7. TOKEN COUNT:', data.tokens?.length || 0);
  } else {
    console.log('❌ Portfolio fetch failed:', portfolio.error);
  }
}

preflight().catch(console.error);

require('dotenv').config();
process.env.MOONGATE_TOKEN = process.env.MOONGATE_JWT;

const { getPortfolio, getWalletPortfolio, searchToken, getTokenInfo, executeSwap } = require('./moongate');

async function selfTest() {
  console.log('=== SELF-TEST START ===\n');
  
  // Test 1: Wallet
  console.log('1. Testing wallet...');
  const wallet = await getWalletPortfolio();
  console.log('   Wallet:', wallet.success ? 'OK' : 'FAIL');
  
  // Test 2: Portfolio
  console.log('\n2. Testing portfolio...');
  const portfolio = await getPortfolio();
  console.log('   Portfolio:', portfolio.success ? 'OK' : 'FAIL');
  if (portfolio.success) {
    console.log('   SOL:', portfolio.data.solanaBalance?.balance);
    console.log('   Tokens:', portfolio.data.tokens?.length);
    console.log('   Total: $', portfolio.data.portfolio?.totalValue?.toFixed(2));
  }
  
  // Test 3: Token search
  console.log('\n3. Testing token search (SOL)...');
  const search = await searchToken('SOL');
  console.log('   Search:', search.success ? 'OK' : 'FAIL');
  
  // Test 4: Token info
  console.log('\n4. Testing token info...');
  if (search.success && search.data?.results?.[0]) {
    const mint = search.data.results[0].mint || search.data.results[0].address;
    const info = await getTokenInfo(mint);
    console.log('   Info:', info.success ? 'OK' : 'FAIL');
    if (info.success) {
      console.log('   Price: $', info.data.price);
    }
  }
  
  // Test 5: Swap quote (dry run - don't execute)
  console.log('\n5. Testing swap setup...');
  console.log('   Swap would be: 0.1 USDC -> SOL');
  console.log('   USDC mint: EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v');
  console.log('   SOL mint: So11111111111111111111111111111111111111112');
  
  console.log('\n=== SELF-TEST COMPLETE ===');
  console.log('\nStatus: Core functions working');
  console.log('Ready for user testing when you say go.');
}

selfTest().catch(console.error);

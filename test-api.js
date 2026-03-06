#!/usr/bin/env node
/**
 * Quick test script for Moongate API endpoints
 * Run after setting MOONGATE_JWT in .env
 */

require('dotenv').config();
const { getWalletPortfolio, searchToken, getTokenInfo } = require('./moongate');

async function test() {
  console.log('🧪 Testing Moongate API endpoints...\n');
  
  // Check JWT
  if (!process.env.MOONGATE_JWT) {
    console.error('❌ MOONGATE_JWT not set in .env');
    process.exit(1);
  }
  console.log('✅ JWT configured');
  
  // Test 1: Get wallet address (via portfolio call)
  console.log('\n📊 Test 1: Get Wallet Portfolio...');
  const balance = await getWalletPortfolio();
  if (balance.success) {
    console.log('✅ Balance fetch successful');
    console.log('Response keys:', Object.keys(balance.data).join(', '));
    const tokens = balance.data.tokens || balance.data.tokenList || [];
    console.log(`Found ${tokens.length} tokens`);
  } else {
    console.log('❌ Balance fetch failed:');
    console.log('  Status:', balance.status);
    console.log('  Error:', balance.error);
  }
  
  // Test 2: Search token
  console.log('\n🔍 Test 2: Search Token (SOL)...');
  const search = await searchToken('SOL');
  if (search.success) {
    console.log('✅ Search successful');
    const tokens = search.data?.data?.tokens || [];
    console.log(`Found ${tokens.length} results`);
    if (tokens.length > 0) {
      console.log('First result:', tokens[0].symbol || tokens[0].Symbol, '-', tokens[0].name || tokens[0].Name);
    }
  } else {
    console.log('❌ Search failed:');
    console.log('  Status:', search.status);
    console.log('  Error:', search.error);
  }
  
  // Test 3: Token info
  if (search.success && search.data?.data?.tokens?.length > 0) {
    const firstMint = search.data.data.tokens[0].address || search.data.data.tokens[0].mint;
    console.log(`\n📋 Test 3: Get Token Info (${firstMint})...`);
    const info = await getTokenInfo(firstMint);
    if (info.success) {
      console.log('✅ Token info successful');
      console.log('Keys:', Object.keys(info.data).slice(0, 10).join(', '), '...');
    } else {
      console.log('❌ Token info failed:');
      console.log('  Status:', info.status);
      console.log('  Error:', info.error);
    }
  }
  
  console.log('\n✅ Tests complete');
  console.log('Check moongate_audit.log for detailed API logs');
}

test().catch(console.error);

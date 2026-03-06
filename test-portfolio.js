require('dotenv').config();
const { getPortfolio } = require('./moongate');

async function test() {
  console.log('Testing portfolio fetch...');
  const result = await getPortfolio();
  
  if (!result.success) {
    console.log('Error:', result.error);
    return;
  }
  
  console.log('Raw response keys:', Object.keys(result.data));
  console.log('Tokens array:', JSON.stringify(result.data.tokens, null, 2)?.substring(0, 500));
  console.log('Token count:', result.data.tokens?.length);
  
  if (result.data.tokens?.length > 0) {
    console.log('First token:', JSON.stringify(result.data.tokens[0], null, 2));
  }
}

test().catch(console.error);

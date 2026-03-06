require('dotenv').config();
const { getPortfolio } = require('./moongate');

async function test() {
  const result = await getPortfolio();
  
  if (!result.success) {
    console.log('Error:', result.error);
    return;
  }
  
  console.log('Full data structure:');
  console.log(JSON.stringify(result.data, null, 2).substring(0, 1000));
}

test().catch(console.error);

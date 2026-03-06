const axios = require('axios');
const https = require('https');

console.log('Testing Node network...');

// Test 1: Axios
axios.get('https://api.telegram.org/bot8778429896:AAHrawpN3xvMeT8N7QgtGIIMxwHaSNz5CAs/getMe', { timeout: 5000 })
  .then(r => console.log('✅ Axios works:', r.data.ok))
  .catch(e => console.error('❌ Axios failed:', e.message));

// Test 2: Native https
https.get('https://api.telegram.org/bot8778429896:AAHrawpN3xvMeT8N7QgtGIIMxwHaSNz5CAs/getMe', (res) => {
  console.log('✅ Native https status:', res.statusCode);
}).on('error', e => console.error('❌ Native https failed:', e.message));

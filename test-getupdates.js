const axios = require('axios');

console.log('Testing getUpdates...');

axios.get('https://api.telegram.org/bot8778429896:AAHrawpN3xvMeT8N7QgtGIIMxwHaSNz5CAs/getUpdates', {
  params: { limit: 1 },
  timeout: 5000
})
.then(r => console.log('✅ getUpdates works:', r.data.ok, 'updates:', r.data.result?.length))
.catch(e => console.error('❌ getUpdates failed:', e.message));

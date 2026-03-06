require('dotenv').config();
const axios = require('axios');

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const API = `https://api.telegram.org/bot${TOKEN}`;

console.log('Testing getUpdates with short timeout...');

axios.get(`${API}/getUpdates`, { params: { limit: 10 }, timeout: 5000 })
  .then(r => {
    console.log('✅ Success:', r.data.ok);
    console.log('Updates:', r.data.result?.length);
    process.exit(0);
  })
  .catch(e => {
    console.error('❌ Failed:', e.message);
    process.exit(1);
  });

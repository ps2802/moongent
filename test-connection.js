const axios = require('axios');
const TOKEN = '8778429896:AAHrawpN3xvMeT8N7QgtGIIMxwHaSNz5CAs';

async function test() {
  console.log('Testing Telegram connection...');
  try {
    const me = await axios.get(`https://api.telegram.org/bot${TOKEN}/getMe`, { timeout: 10000 });
    console.log('getMe:', me.data.ok ? 'OK' : 'FAIL');
    
    console.log('Testing getUpdates...');
    const updates = await axios.get(`https://api.telegram.org/bot${TOKEN}/getUpdates?limit=1`, { timeout: 10000 });
    console.log('getUpdates:', updates.data.ok ? 'OK' : 'FAIL', 'count:', updates.data.result?.length);
    
    // Send a test message
    console.log('Sending test message...');
    await axios.post(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
      chat_id: '5788081138',
      text: 'Test message from debug script'
    });
    console.log('Message sent!');
  } catch (e) {
    console.error('Error:', e.message);
  }
}

test();

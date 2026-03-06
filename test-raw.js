require('dotenv').config();
const axios = require('axios');

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const API = `https://api.telegram.org/bot${TOKEN}`;

async function poll() {
  let offset = 0;
  console.log('Starting raw polling...');
  
  while (true) {
    try {
      const { data } = await axios.get(`${API}/getUpdates`, {
        params: { offset, timeout: 5 },
        timeout: 10000
      });
      
      if (data.result && data.result.length > 0) {
        console.log('Got updates:', data.result.length);
        for (const update of data.result) {
          console.log('Update:', update.message?.text, 'from:', update.message?.from?.id);
          offset = update.update_id + 1;
          
          if (update.message?.text === '/start') {
            await axios.post(`${API}/sendMessage`, {
              chat_id: update.message.chat.id,
              text: '✅ Raw polling works!'
            });
          }
        }
      }
    } catch (err) {
      console.error('Poll error:', err.message);
    }
  }
}

poll();

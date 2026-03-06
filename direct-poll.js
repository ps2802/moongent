require('dotenv').config();
const axios = require('axios');

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const API = `https://api.telegram.org/bot${TOKEN}`;

let offset = 0;

async function poll() {
  console.log('Direct polling started...');
  while (true) {
    try {
      const { data } = await axios.get(`${API}/getUpdates`, {
        params: { offset, timeout: 10 },
        timeout: 15000
      });
      
      if (data.result?.length > 0) {
        console.log('Got', data.result.length, 'updates');
        for (const update of data.result) {
          console.log('Update:', update.message?.text);
          offset = update.update_id + 1;
          
          if (update.message?.text === '/balance') {
            await axios.post(`${API}/sendMessage`, {
              chat_id: update.message.chat.id,
              text: '💨 Balance works via direct poll!'
            });
          }
        }
      }
    } catch (e) {
      console.error('Poll error:', e.message);
      await new Promise(r => setTimeout(r, 5000));
    }
  }
}

poll();

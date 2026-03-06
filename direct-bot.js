require('dotenv').config();
const axios = require('axios');
const { getPortfolio } = require('./moongate');

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const USER_ID = parseInt(process.env.ALLOWED_TELEGRAM_USER_ID);
const API = `https://api.telegram.org/bot${TOKEN}`;

let offset = 0;
console.log('Bot starting... USER_ID:', USER_ID);

async function poll() {
  console.log('Entering poll loop...');
  
  while (true) {
    try {
      console.log('Polling getUpdates with offset:', offset);
      const { data } = await axios.get(`${API}/getUpdates`, {
        params: { offset, timeout: 10 },
        timeout: 15000
      });
      
      console.log('getUpdates response:', data.ok, 'results:', data.result?.length);
      
      if (data.result?.length > 0) {
        for (const update of data.result) {
          offset = update.update_id + 1;
          console.log('Processing update from:', update.message?.from?.id, 'text:', update.message?.text);
          
          if (update.message?.from?.id !== USER_ID) {
            console.log('Ignoring - wrong user');
            continue;
          }
          
          const text = update.message.text;
          console.log('Received command:', text);
          
          if (text === '/balance') {
            console.log('Handling balance...');
            const result = await getPortfolio();
            console.log('Portfolio:', result.success, result.data?.tokens?.length);
            
            await axios.post(`${API}/sendMessage`, {
              chat_id: update.message.chat.id,
              text: `Found ${result.data?.tokens?.length || 0} tokens`
            });
          }
        }
      }
    } catch (e) {
      console.error('Poll error:', e.message);
    }
    
    await new Promise(r => setTimeout(r, 1000));
  }
}

poll();

// Patched launcher — bypasses Telegraf's hanging bot.launch()
const http = require('https');

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
let offset = 0;

async function getUpdates() {
  return new Promise((resolve, reject) => {
    const url = `https://api.telegram.org/bot${TOKEN}/getUpdates?offset=${offset}&timeout=30`;
    http.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch(e) { reject(e); }
      });
    }).on('error', reject);
  });
}

async function poll() {
  while (true) {
    try {
      const resp = await getUpdates();
      if (resp.ok && resp.result.length > 0) {
        for (const update of resp.result) {
          offset = update.update_id + 1;
          try {
            await bot.handleUpdate(update);
          } catch(e) {
            console.error('Update error:', e.message);
          }
        }
      }
    } catch(e) {
      console.error('Poll error:', e.message);
      await new Promise(r => setTimeout(r, 3000));
    }
  }
}

console.log('✅ Bot running with manual polling.');
poll();

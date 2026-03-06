require('dotenv').config();
console.log('Token:', process.env.TELEGRAM_BOT_TOKEN?.substring(0, 15));

const { Telegraf } = require('telegraf');
const bot = new Telegraf(process.env.TELEGRAM_BOT_TOKEN);

bot.command('balance', (ctx) => {
  console.log('BALANCE COMMAND RECEIVED');
  ctx.reply('Balance works! 💨');
});

console.log('Starting with explicit config...');
bot.launch({
  polling: { 
    timeout: 30,
    limit: 100,
    retryAfter: 1
  }
}).then(() => {
  console.log('✅ Bot running!');
}).catch(e => {
  console.error('Launch error:', e.message);
});

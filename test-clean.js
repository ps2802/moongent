require('dotenv').config();
const { Telegraf } = require('telegraf');

const bot = new Telegraf(process.env.TELEGRAM_BOT_TOKEN);

bot.start((ctx) => {
  console.log('GOT START FROM', ctx.from.id);
  ctx.reply('✅ Bot is working!');
});

console.log('Launching with dropPendingUpdates...');
bot.launch({
  dropPendingUpdates: true,
  polling: { timeout: 5 }
}).then(() => {
  console.log('✅ Bot is polling!');
}).catch(err => {
  console.error('❌ Launch error:', err.message);
});

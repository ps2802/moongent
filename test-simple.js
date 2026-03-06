process.env.TELEGRAM_BOT_TOKEN = '8778429896:AAHrawpN3xvMeT8N7QgtGIIMxwHaSNz5CAs';
process.env.ALLOWED_TELEGRAM_USER_ID = '5788081138';

const { Telegraf } = require('telegraf');
const bot = new Telegraf(process.env.TELEGRAM_BOT_TOKEN);

bot.on('message', (ctx) => {
  console.log('Got:', ctx.message.text);
  ctx.reply('Echo: ' + ctx.message.text);
});

console.log('Launching...');
bot.launch()
  .then(() => console.log('✅ LAUNCHED'))
  .catch(e => console.error('❌', e.message));

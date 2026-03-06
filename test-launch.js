require('dotenv').config();
console.log('Token:', process.env.TELEGRAM_BOT_TOKEN?.substring(0, 15) + '...');

const { Telegraf } = require('telegraf');
const bot = new Telegraf(process.env.TELEGRAM_BOT_TOKEN);

bot.command('test', (ctx) => ctx.reply('OK'));

console.log('Launching...');
bot.launch()
  .then(() => console.log('Launched!'))
  .catch(e => console.error('Error:', e.message));

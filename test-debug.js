require('dotenv').config();
const { Telegraf } = require('telegraf');

const bot = new Telegraf(process.env.TELEGRAM_BOT_TOKEN);

bot.start((ctx) => ctx.reply('Working!'));
bot.on('text', (ctx) => ctx.reply('Echo: ' + ctx.message.text));

console.log('Starting bot...');

// Use webhook instead of polling to test
bot.telegram.getMe().then(botInfo => {
  console.log('Bot info:', botInfo.username);
}).catch(err => {
  console.error('getMe failed:', err.message);
});

bot.launch({
  polling: { timeout: 5 }
}).then(() => {
  console.log('Bot is polling successfully');
}).catch(err => {
  console.error('Launch error:', err.message);
});

setTimeout(() => {
  console.log('Still running after 10 seconds');
}, 10000);

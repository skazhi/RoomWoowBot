import 'dotenv/config';
import { Bot, InlineKeyboard } from 'grammy';

const BOT_TOKEN = process.env.BOT_TOKEN;
if (!BOT_TOKEN) {
  throw new Error('BOT_TOKEN environment variable is required');
}

const APP_URL = process.env.APP_URL;
if (!APP_URL) {
  throw new Error('APP_URL environment variable is required (your Vercel deployment URL)');
}

const bot = new Bot(BOT_TOKEN);

bot.on('pre_checkout_query', async (ctx) => {
  await ctx.answerPreCheckoutQuery(true);
});

bot.on('message:successful_payment', async (ctx) => {
  await ctx.reply('Оплата прошла! Генерация запущена ✨');
});

bot.command('start', async (ctx) => {
  const keyboard = new InlineKeyboard().webApp('Open RoomStyle AI', APP_URL);

  await ctx.reply(
    'Welcome to RoomStyle AI!\n\n' +
      'Upload a photo of your room, choose a design style, and AI will redesign it for you.\n\n' +
      'Tap the button below to get started:',
    { reply_markup: keyboard },
  );
});

bot.start({
  onStart: (botInfo) => {
    console.log(`Bot @${botInfo.username} started`);
  },
});

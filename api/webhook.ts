import type { VercelRequest, VercelResponse } from '@vercel/node';
import { put } from '@vercel/blob';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(200).send('OK');
  }

  const botToken = process.env.BOT_TOKEN;
  if (!botToken) {
    return res.status(500).json({ error: 'BOT_TOKEN not configured' });
  }

  const webhookSecret = process.env.WEBHOOK_SECRET;
  if (webhookSecret) {
    const headerSecret = req.headers['x-telegram-bot-api-secret-token'];
    if (headerSecret !== webhookSecret) {
      return res.status(403).json({ error: 'Forbidden' });
    }
  }

  const update = req.body;

  if (update.message?.text === '/start') {
    const welcomeCaption = '👋 Привет! Я помогу преобразить твой интерьер с помощью AI.\n\n🎨 Как это работает:\n1. Загрузи фото комнаты\n2. Выбери стиль дизайна\n3. Получи готовый результат за секунды\n\n⬇️ Жми кнопку и начинай!';
    const replyMarkup = JSON.stringify({
      inline_keyboard: [[
        { text: '🚀 Открыть приложение', web_app: { url: process.env.APP_URL || '' } },
      ]],
    });

    const welcomeVideoUrl = process.env.WELCOME_VIDEO_URL;
    if (welcomeVideoUrl) {
      await fetch(`https://api.telegram.org/bot${botToken}/sendVideo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: update.message.chat.id,
          video: welcomeVideoUrl,
          caption: welcomeCaption,
          parse_mode: 'HTML',
          reply_markup: replyMarkup,
        }),
      });
    } else {
      await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: update.message.chat.id,
          text: welcomeCaption,
          parse_mode: 'HTML',
          reply_markup: replyMarkup,
        }),
      });
    }
  }

  if (update.pre_checkout_query) {
    await fetch(`https://api.telegram.org/bot${botToken}/answerPreCheckoutQuery`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pre_checkout_query_id: update.pre_checkout_query.id,
        ok: true,
      }),
    });
  }

  if (update.message?.successful_payment) {
    const payment = update.message.successful_payment;
    const chargeId = payment.telegram_payment_charge_id;
    try {
      const payload = JSON.parse(payment.invoice_payload);
      const paymentId = payload.paymentId;
      if (paymentId && chargeId) {
        await put(`charges/${paymentId}.json`, JSON.stringify({ chargeId, userId: update.message.from.id, timestamp: Date.now() }), {
          access: 'public',
          contentType: 'application/json',
        });
      }
    } catch (err) {
      console.error('Failed to store chargeId:', err);
    }
  }

  return res.status(200).send('OK');
}

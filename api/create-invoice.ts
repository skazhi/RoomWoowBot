import type { VercelRequest, VercelResponse } from '@vercel/node';
import { randomUUID, createHmac } from 'node:crypto';

const ALLOWED_ORIGINS = [process.env.APP_URL || '', 'http://localhost:5173'];

function setCors(req: VercelRequest, res: VercelResponse): void {
  const origin = req.headers.origin;
  const allowed = typeof origin === 'string' && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  res.setHeader('Access-Control-Allow-Origin', allowed);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Vary', 'Origin');
}

function validateInitData(initData: string, botToken: string): { userId: number } | null {
  if (!initData || !botToken) return null;
  try {
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    if (!hash) return null;
    params.delete('hash');
    const entries = Array.from(params.entries());
    entries.sort((a, b) => a[0].localeCompare(b[0]));
    const dataCheckString = entries.map(([k, v]) => `${k}=${v}`).join('\n');
    const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest();
    const calculatedHash = createHmac('sha256', secretKey).update(dataCheckString).digest('hex');
    if (calculatedHash !== hash) return null;
    const userParam = params.get('user');
    if (!userParam) return null;
    const user = JSON.parse(userParam);
    if (typeof user.id !== 'number') return null;
    return { userId: user.id };
  } catch {
    return null;
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(req, res);

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' });
  }

  const botToken = process.env.BOT_TOKEN;
  if (!botToken) {
    return res.status(500).json({ success: false, error: 'Server configuration error', code: 'CONFIG_ERROR' });
  }

  try {
    const { stars, initData, model } = req.body as { stars: number; initData: string; model: string };

    if (!stars || !initData || !model) {
      return res.status(400).json({ success: false, error: 'Missing required fields: stars, initData, model', code: 'VALIDATION_ERROR' });
    }

    const validated = validateInitData(initData, botToken);
    if (!validated) {
      return res.status(403).json({ success: false, error: 'Invalid initData', code: 'AUTH_ERROR' });
    }

    const { userId } = validated;
    const paymentId = randomUUID();
    const title = model === 'nano-banana-pro' ? 'Премиум дизайн' : 'Турбо дизайн';

    const response = await fetch(`https://api.telegram.org/bot${botToken}/createInvoiceLink`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        description: 'AI редизайн интерьера',
        payload: JSON.stringify({ userId, model, paymentId }),
        provider_token: '',
        currency: 'XTR',
        prices: [{ label: 'Генерация', amount: stars }],
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`Telegram createInvoiceLink error: status=${response.status}, body=${errorText}`);
      return res.status(502).json({ success: false, error: 'Не удалось создать счёт. Попробуйте ещё раз.', code: 'TELEGRAM_API_ERROR' });
    }

    const data = await response.json();

    if (!data.ok || !data.result) {
      console.error(`Telegram createInvoiceLink unexpected response: ${JSON.stringify(data)}`);
      return res.status(502).json({ success: false, error: 'Не удалось создать счёт. Попробуйте ещё раз.', code: 'TELEGRAM_API_ERROR' });
    }

    return res.status(200).json({ success: true, data: { invoiceUrl: data.result, paymentId } });
  } catch (error) {
    console.error('Create invoice internal error:', error);
    return res.status(500).json({ success: false, error: 'Не удалось создать счёт. Попробуйте ещё раз.', code: 'INTERNAL_ERROR' });
  }
}

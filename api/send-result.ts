import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createHmac } from 'node:crypto';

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

function isAllowedImageUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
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
    const { initData, imageUrl, styleName } = req.body as { initData: string; imageUrl: string; styleName: string };

    if (!initData || !imageUrl) {
      return res.status(400).json({ success: false, error: 'Missing required fields: initData, imageUrl', code: 'VALIDATION_ERROR' });
    }

    const validated = validateInitData(initData, botToken);
    if (!validated) {
      return res.status(403).json({ success: false, error: 'Invalid initData', code: 'AUTH_ERROR' });
    }

    if (!isAllowedImageUrl(imageUrl)) {
      return res.status(400).json({ success: false, error: 'Invalid image URL', code: 'VALIDATION_ERROR' });
    }

    const caption = (styleName || '🎨 Ваш дизайн').slice(0, 200);

    await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: validated.userId,
        photo: imageUrl,
        caption,
      }),
    });

    return res.status(200).json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error('Send result error:', message);
    return res.status(500).json({ success: false, error: 'Не удалось отправить результат', code: 'INTERNAL_ERROR' });
  }
}

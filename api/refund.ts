import type { VercelRequest, VercelResponse } from '@vercel/node';
import { list, del } from '@vercel/blob';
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

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function findChargeBlob(paymentId: string, maxAttempts = 3): Promise<{ chargeId: string; blobUrl: string } | null> {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const { blobs } = await list({ prefix: `charges/${paymentId}` });
    if (blobs.length > 0) {
      const blob = blobs[0];
      const response = await fetch(blob.url);
      const data = await response.json();
      return { chargeId: data.chargeId, blobUrl: blob.url };
    }
    if (attempt < maxAttempts) {
      await sleep(3000);
    }
  }
  return null;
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
    const { initData, paymentId } = req.body as { initData: string; paymentId: string };

    if (!initData || !paymentId) {
      return res.status(400).json({ success: false, error: 'Missing required fields', code: 'VALIDATION_ERROR' });
    }

    const validated = validateInitData(initData, botToken);
    if (!validated) {
      return res.status(403).json({ success: false, error: 'Invalid initData', code: 'AUTH_ERROR' });
    }

    const { userId } = validated;

    const result = await findChargeBlob(paymentId);
    if (!result) {
      console.error(`Refund failed: chargeId not found for paymentId=${paymentId}, userId=${userId}`);
      return res.status(404).json({ success: false, error: 'Платёж не найден. Напишите в поддержку бота', code: 'CHARGE_NOT_FOUND' });
    }

    const { chargeId, blobUrl } = result;

    const refundResponse = await fetch(`https://api.telegram.org/bot${botToken}/refundStarPayment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_id: userId,
        telegram_payment_charge_id: chargeId,
      }),
    });

    const refundData = await refundResponse.json();

    if (!refundData.ok) {
      const alreadyRefunded = refundData.description?.includes('CHARGE_ALREADY_REFUNDED');
      if (alreadyRefunded) {
        await del(blobUrl).catch(() => {});
        return res.status(200).json({ success: true, alreadyRefunded: true });
      }
      console.error(`Refund API error: paymentId=${paymentId}, chargeId=${chargeId}, response=${JSON.stringify(refundData)}`);
      return res.status(502).json({ success: false, error: 'Не удалось вернуть средства. Напишите в поддержку бота', code: 'REFUND_FAILED' });
    }

    await del(blobUrl).catch((err) => {
      console.error(`Failed to delete blob after refund: paymentId=${paymentId}`, err);
    });

    return res.status(200).json({ success: true });
  } catch (error) {
    console.error('Refund internal error:', error);
    return res.status(500).json({ success: false, error: 'Не удалось вернуть средства. Напишите в поддержку бота', code: 'INTERNAL_ERROR' });
  }
}

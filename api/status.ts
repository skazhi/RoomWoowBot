import type { VercelRequest, VercelResponse } from '@vercel/node';
import { list, del } from '@vercel/blob';

const KIE_QUERY_URL = 'https://api.kie.ai/api/v1/jobs/recordInfo';

const ALLOWED_ORIGINS = [process.env.APP_URL || '', 'http://localhost:5173'];

function setCors(req: VercelRequest, res: VercelResponse): void {
  const origin = req.headers.origin;
  const allowed = typeof origin === 'string' && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  res.setHeader('Access-Control-Allow-Origin', allowed);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Vary', 'Origin');
}

function extractImageUrl(data: Record<string, unknown>): string | null {
  const resultJson = data.resultJson;
  if (typeof resultJson === 'string') {
    try {
      const parsed = JSON.parse(resultJson);
      if (Array.isArray(parsed.resultUrls) && parsed.resultUrls.length > 0) {
        return parsed.resultUrls[0];
      }
      if (Array.isArray(parsed.images) && parsed.images.length > 0) {
        return parsed.images[0];
      }
    } catch {
      // ignore parse error
    }
  }
  return null;
}

async function cleanupUploadedBlob(taskId: string): Promise<void> {
  try {
    const { blobs } = await list({ prefix: `uploads/${taskId}` });
    if (blobs.length === 0) return;

    const metaBlob = blobs[0];
    const metaResponse = await fetch(metaBlob.url);
    const meta = await metaResponse.json();

    if (meta.blobUrl) {
      await del(meta.blobUrl).catch(() => {});
    }
    await del(metaBlob.url).catch(() => {});
  } catch {
    // Cleanup errors are non-critical — don't affect status response
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(req, res);

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' });
  }

  const apiToken = process.env.KIE_API_TOKEN;
  if (!apiToken) {
    return res.status(500).json({ success: false, error: 'Ошибка конфигурации сервера', code: 'CONFIG_ERROR' });
  }

  const taskId = req.query.taskId;
  if (!taskId || typeof taskId !== 'string') {
    return res.status(400).json({ success: false, error: 'Missing taskId parameter', code: 'VALIDATION_ERROR' });
  }

  try {
    const url = `${KIE_QUERY_URL}?taskId=${encodeURIComponent(taskId)}`;
    const kieResponse = await fetch(url, {
      headers: {
        Authorization: `Bearer ${apiToken}`,
      },
    });

    if (!kieResponse.ok) {
      const errorText = await kieResponse.text();
      console.error(`Status API error: status=${kieResponse.status}, body=${errorText}`);
      return res.status(502).json({ success: false, error: 'Ошибка проверки статуса', code: 'GENERATION_ERROR' });
    }

    const kieData = await kieResponse.json();
    const taskData = kieData.data ?? {};

    const state = taskData.state ?? 'unknown';

    let status: string;
    if (state === 'success') {
      status = 'success';
    } else if (state === 'fail') {
      status = 'fail';
    } else {
      status = 'processing';
    }

    let imageUrl: string | null = null;
    if (status === 'success') {
      imageUrl = extractImageUrl(taskData);
    }

    let errorMessage: string | null = null;
    if (status === 'fail') {
      const rawError = taskData.failMsg || taskData.failCode || 'unknown';
      console.error(`Generation failed: taskId=${taskId}, error=${rawError}`);
      errorMessage = 'Генерация не удалась';
    }

    // Cleanup uploaded photo blob on terminal states
    if (status === 'success' || status === 'fail') {
      cleanupUploadedBlob(taskId).catch(() => {});
    }

    return res.status(200).json({
      success: true,
      data: { status, imageUrl, error: errorMessage },
    });
  } catch (error) {
    console.error('Status check internal error:', error);
    return res.status(500).json({ success: false, error: 'Ошибка проверки статуса', code: 'INTERNAL_ERROR' });
  }
}

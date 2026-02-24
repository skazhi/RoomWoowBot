interface CreateInvoiceResponse {
  success: boolean;
  data?: { invoiceUrl: string; paymentId: string };
  error?: string;
}

interface RefundResponse {
  success: boolean;
  error?: string;
}

interface StartGenerationResponse {
  success: boolean;
  data?: { taskId: string };
  error?: string;
}

interface CheckStatusResponse {
  success: boolean;
  data?: { status: string; imageUrl: string | null; error: string | null };
  error?: string;
}

const TARGET_WIDTH = 768;
const TARGET_HEIGHT = 1024;
const JPEG_QUALITY = 0.85;

function compressAndCrop(file: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const { naturalWidth: w, naturalHeight: h } = img;

      // Calculate crop area for 3:4 ratio (center crop)
      const targetRatio = 3 / 4;
      const srcRatio = w / h;

      let sx = 0, sy = 0, sw = w, sh = h;
      if (srcRatio > targetRatio) {
        // Image is wider — crop sides
        sw = Math.round(h * targetRatio);
        sx = Math.round((w - sw) / 2);
      } else if (srcRatio < targetRatio) {
        // Image is taller — crop top/bottom
        sh = Math.round(w / targetRatio);
        sy = Math.round((h - sh) / 2);
      }

      const canvas = document.createElement('canvas');
      canvas.width = TARGET_WIDTH;
      canvas.height = TARGET_HEIGHT;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas not supported'));
        return;
      }
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, TARGET_WIDTH, TARGET_HEIGHT);
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Compression failed'));
        },
        'image/jpeg',
        JPEG_QUALITY,
      );
    };
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = URL.createObjectURL(file);
  });
}

export async function createInvoice(stars: number, initData: string, model: string): Promise<{ invoiceUrl: string; paymentId: string }> {
  const response = await fetch('/api/create-invoice', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ stars, initData, model }),
  });

  if (!response.ok) {
    throw new Error('Не удалось создать счёт');
  }

  const data: CreateInvoiceResponse = await response.json();

  if (!data.success || !data.data?.invoiceUrl || !data.data?.paymentId) {
    throw new Error(data.error ?? 'Не удалось создать счёт');
  }

  return { invoiceUrl: data.data.invoiceUrl, paymentId: data.data.paymentId };
}

export async function requestRefund(initData: string, paymentId: string): Promise<boolean> {
  try {
    const response = await fetch('/api/refund', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ initData, paymentId }),
    });

    const data: RefundResponse = await response.json();
    return data.success;
  } catch {
    return false;
  }
}

export async function startGeneration(
  photo: File,
  style: string,
  model: string,
  initData: string,
): Promise<string> {
  const compressed = await compressAndCrop(photo);

  const formData = new FormData();
  formData.append('image', compressed, 'photo.jpg');
  formData.append('style', style);
  formData.append('model', model);
  formData.append('initData', initData);

  const response = await fetch('/api/generate', {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const text = await response.text().catch(() => 'Unknown error');
    throw new Error(`Server error ${response.status}: ${text}`);
  }

  const data: StartGenerationResponse = await response.json();

  if (!data.success || !data.data?.taskId) {
    throw new Error(data.error ?? 'Failed to start generation');
  }

  return data.data.taskId;
}

export async function sendResult(initData: string, imageUrl: string, styleName: string): Promise<void> {
  await fetch('/api/send-result', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ initData, imageUrl, styleName }),
  }).catch(() => {
    // non-critical — don't block the UI if sending to bot fails
  });
}

export async function checkStatus(taskId: string): Promise<{
  status: string;
  imageUrl: string | null;
  error: string | null;
}> {
  const response = await fetch(`/api/status?taskId=${encodeURIComponent(taskId)}`);

  if (!response.ok) {
    const text = await response.text().catch(() => 'Unknown error');
    throw new Error(`Status check failed (${response.status}): ${text}`);
  }

  const data: CheckStatusResponse = await response.json();

  if (!data.success || !data.data) {
    throw new Error(data.error ?? 'Failed to check status');
  }

  return data.data;
}

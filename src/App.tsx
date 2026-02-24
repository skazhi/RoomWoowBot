import { useState, useCallback } from 'react';
import type { AppScreen } from './types';
import { useTelegram } from './hooks/useTelegram';
import { startGeneration, createInvoice, sendResult, requestRefund } from './api/generate';
import { AI_MODELS } from './config/models';
import { DESIGN_STYLES } from './config/styles';
import { PhotoUpload } from './components/PhotoUpload';
import { StyleSelector } from './components/StyleSelector';
import { ModelSelector } from './components/ModelSelector';
import { Processing } from './components/Processing';
import { Result } from './components/Result';

function getInitData(): string {
  return window.Telegram?.WebApp.initData ?? '';
}

export function App() {
  const { haptic, hapticNotification } = useTelegram();

  const [screen, setScreen] = useState<AppScreen>('main');
  const [photo, setPhoto] = useState<File | null>(null);
  const [style, setStyle] = useState('modern');
  const [model, setModel] = useState('nano-banana-pro');
  const [taskId, setTaskId] = useState<string | null>(null);
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const [generatedUrl, setGeneratedUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const doGeneration = useCallback(async (pId: string) => {
    if (!photo) return;
    const initData = getInitData();
    try {
      const id = await startGeneration(photo, style, model, initData);
      setTaskId(id);
      setScreen('processing');
    } catch {
      // Generation start failed after payment — refund
      if (initData && pId) {
        const refunded = await requestRefund(initData, pId);
        if (refunded) {
          setError('Не удалось начать генерацию. Средства возвращены.');
        } else {
          setError('Не удалось начать генерацию. Напишите в поддержку бота');
        }
      } else {
        setError('Не удалось начать генерацию.');
      }
      hapticNotification('error');
    } finally {
      setIsSubmitting(false);
    }
  }, [photo, style, model, hapticNotification]);

  const handleGenerate = useCallback(async () => {
    if (!photo) return;
    setError(null);
    setIsSubmitting(true);
    haptic('medium');

    try {
      const initData = getInitData();
      const modelConfig = AI_MODELS.find((m) => m.id === model);
      const stars = modelConfig?.stars ?? 20;

      const { invoiceUrl, paymentId: pId } = await createInvoice(stars, initData, model);
      setPaymentId(pId);

      window.Telegram?.WebApp.openInvoice(invoiceUrl, (status) => {
        if (status === 'paid') {
          doGeneration(pId);
        } else {
          setIsSubmitting(false);
          if (status === 'failed') {
            setError('Оплата не прошла. Попробуйте ещё раз.');
            hapticNotification('error');
          }
        }
      });
    } catch {
      setError('Не удалось создать счёт. Попробуйте ещё раз.');
      hapticNotification('error');
      setIsSubmitting(false);
    }
  }, [photo, model, haptic, hapticNotification, doGeneration]);

  const handleComplete = useCallback(
    (imageUrl: string) => {
      setGeneratedUrl(imageUrl);
      setScreen('result');
      hapticNotification('success');

      const initData = getInitData();
      const styleConfig = DESIGN_STYLES.find((s) => s.id === style);
      const caption = styleConfig ? `${styleConfig.emoji} ${styleConfig.nameRu}` : style;
      if (initData) {
        sendResult(initData, imageUrl, caption);
      }
    },
    [hapticNotification, style],
  );

  const handleError = useCallback(
    async (errorMsg: string) => {
      setScreen('main');
      hapticNotification('error');

      const initData = getInitData();
      if (initData && paymentId) {
        const refunded = await requestRefund(initData, paymentId);
        if (refunded) {
          setError('Генерация не удалась. Средства возвращены.');
        } else {
          setError('Генерация не удалась. Напишите в поддержку бота');
        }
      } else {
        setError(errorMsg);
      }
    },
    [hapticNotification, paymentId],
  );

  const handleNewGeneration = useCallback(() => {
    setScreen('main');
    setTaskId(null);
    setPaymentId(null);
    setGeneratedUrl(null);
    setError(null);
  }, []);

  if (screen === 'processing' && taskId) {
    return (
      <div className="min-h-screen bg-bg-primary text-white">
        <Processing taskId={taskId} onComplete={handleComplete} onError={handleError} />
      </div>
    );
  }

  if (screen === 'result' && generatedUrl && photo) {
    return (
      <div className="min-h-screen bg-bg-primary text-white">
        <div className="pt-4">
          <h1 className="text-xl font-bold text-center mb-4">Ваш дизайн</h1>
          <Result
            originalPhoto={photo}
            generatedUrl={generatedUrl}
            onNewGeneration={handleNewGeneration}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-bg-primary text-white">
      <div className="px-4 py-6 flex flex-col gap-5">
        <div>
          <div className="flex items-center gap-3">
            <img src="/logo.jpg" alt="Комната" className="w-10 h-10 rounded-xl object-cover" />
            <h1 className="text-2xl font-bold tracking-wide uppercase">Комната</h1>
          </div>
          <p className="text-sm text-gray-500 mt-1">Редизайн интерьера с помощью ИИ</p>
        </div>

        <section>
          <h2 className="text-sm font-semibold text-gray-400 mb-2 uppercase tracking-wide">Фото</h2>
          <PhotoUpload photo={photo} onPhotoChange={setPhoto} />
        </section>

        <section>
          <h2 className="text-sm font-semibold text-gray-400 mb-2 uppercase tracking-wide">Стиль</h2>
          <StyleSelector selected={style} onSelect={setStyle} />
        </section>

        <section>
          <h2 className="text-sm font-semibold text-gray-400 mb-2 uppercase tracking-wide">AI Модель</h2>
          <ModelSelector selected={model} onSelect={setModel} />
        </section>

        {error && (
          <div className="p-3 rounded-xl bg-red-900/30 border border-red-800 text-red-300 text-sm">
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={!photo || isSubmitting}
          onClick={handleGenerate}
          className="w-full py-4 rounded-xl bg-accent text-black font-bold text-base disabled:opacity-40 disabled:cursor-not-allowed active:opacity-80 transition-opacity"
        >
          {isSubmitting ? 'Запуск...' : `Сгенерировать дизайн · ${AI_MODELS.find((m) => m.id === model)?.stars ?? ''} ⭐`}
        </button>
      </div>
    </div>
  );
}

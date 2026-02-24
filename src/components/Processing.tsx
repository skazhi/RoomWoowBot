import { useEffect, useRef, useState } from 'react';
import { checkStatus } from '../api/generate';

interface ProcessingProps {
  taskId: string;
  onComplete: (imageUrl: string) => void;
  onError: (error: string) => void;
}

const POLL_INTERVAL = 3000;
const MAX_POLLS = 40;

export function Processing({ taskId, onComplete, onError }: ProcessingProps) {
  const [status, setStatus] = useState('waiting');
  const [dots, setDots] = useState('');
  const pollCount = useRef(0);

  useEffect(() => {
    const dotsInterval = setInterval(() => {
      setDots((d) => (d.length >= 3 ? '' : d + '.'));
    }, 500);
    return () => clearInterval(dotsInterval);
  }, []);

  useEffect(() => {
    let active = true;
    let retries = 0;

    const poll = async () => {
      if (!active) return;
      pollCount.current++;

      if (pollCount.current > MAX_POLLS) {
        onError('Превышено время ожидания. Попробуйте ещё раз.');
        return;
      }

      try {
        const result = await checkStatus(taskId);
        if (!active) return;
        retries = 0;

        setStatus(result.status);

        if (result.status === 'success' && result.imageUrl) {
          onComplete(result.imageUrl);
          return;
        }

        if (result.status === 'fail') {
          onError('Генерация не удалась. Попробуйте ещё раз.');
          return;
        }

        setTimeout(poll, POLL_INTERVAL);
      } catch {
        if (!active) return;
        retries++;
        if (retries >= 3) {
          onError('Ошибка соединения. Попробуйте ещё раз.');
        } else {
          setTimeout(poll, POLL_INTERVAL);
        }
      }
    };

    poll();
    return () => { active = false; };
  }, [taskId, onComplete, onError]);

  const statusText = status === 'processing' ? 'Создаём дизайн' : 'Подготовка';

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] gap-6 px-4">
      <div className="relative w-20 h-20">
        <div className="absolute inset-0 rounded-full border-4 border-gray-700" />
        <div className="absolute inset-0 rounded-full border-4 border-accent border-t-transparent animate-spin" />
      </div>
      <div className="text-center">
        <p className="text-lg font-medium text-white">{statusText}{dots}</p>
        <p className="mt-2 text-sm text-gray-500">Это может занять до 30 секунд</p>
      </div>
    </div>
  );
}

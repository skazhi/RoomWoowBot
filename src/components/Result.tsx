import { useState } from 'react';

interface ResultProps {
  originalPhoto: File;
  generatedUrl: string;
  onNewGeneration: () => void;
}

export function Result({ originalPhoto, generatedUrl, onNewGeneration }: ResultProps) {
  const [showOriginal, setShowOriginal] = useState(false);
  const originalUrl = URL.createObjectURL(originalPhoto);

  const handleSave = () => {
    const fileName = `roomstyle-${Date.now()}.jpg`;
    const webApp = window.Telegram?.WebApp;

    if (webApp?.downloadFile) {
      webApp.downloadFile({ url: generatedUrl, file_name: fileName });
    } else {
      // Fallback for non-Telegram browsers
      window.open(generatedUrl, '_blank');
    }
  };

  return (
    <div className="flex flex-col gap-4 px-4 pb-6">
      <div className="relative rounded-2xl overflow-hidden">
        <img
          src={showOriginal ? originalUrl : generatedUrl}
          alt={showOriginal ? 'Оригинал' : 'Результат'}
          className="w-full object-cover"
          style={{ aspectRatio: '3/4' }}
        />
        <div className="absolute bottom-3 left-3 right-3 flex gap-2">
          <button
            type="button"
            onClick={() => setShowOriginal(false)}
            className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${
              !showOriginal ? 'bg-accent text-black' : 'bg-black/50 text-white'
            }`}
          >
            Результат
          </button>
          <button
            type="button"
            onClick={() => setShowOriginal(true)}
            className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${
              showOriginal ? 'bg-accent text-black' : 'bg-black/50 text-white'
            }`}
          >
            Оригинал
          </button>
        </div>
      </div>

      <div className="flex gap-3">
        <button
          type="button"
          onClick={handleSave}
          className="flex-1 py-3.5 rounded-xl bg-accent text-black font-semibold text-sm active:opacity-80 transition-opacity"
        >
          Сохранить
        </button>
        <button
          type="button"
          onClick={onNewGeneration}
          className="flex-1 py-3.5 rounded-xl bg-bg-card text-gray-300 font-semibold text-sm active:bg-bg-card-hover transition-colors"
        >
          Ещё раз
        </button>
      </div>
    </div>
  );
}

import { useRef, useState, useCallback } from 'react';

interface PhotoUploadProps {
  photo: File | null;
  onPhotoChange: (file: File | null) => void;
}

export function PhotoUpload({ photo, onPhotoChange }: PhotoUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);

  const handleFile = useCallback(
    (file: File | null) => {
      if (file) {
        const url = URL.createObjectURL(file);
        setPreview(url);
        onPhotoChange(file);
      } else {
        setPreview(null);
        onPhotoChange(null);
      }
    },
    [onPhotoChange],
  );

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0] ?? null;
      handleFile(file);
    },
    [handleFile],
  );

  const handleRemove = useCallback(() => {
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null);
    onPhotoChange(null);
    if (inputRef.current) inputRef.current.value = '';
  }, [preview, onPhotoChange]);

  if (photo && preview) {
    return (
      <div className="relative rounded-2xl overflow-hidden" style={{ aspectRatio: '3/4' }}>
        <img src={preview} alt="Загруженное фото" className="w-full h-full object-cover" />
        <button
          type="button"
          onClick={handleRemove}
          className="absolute top-2 right-2 w-8 h-8 bg-black/60 rounded-full flex items-center justify-center text-white text-sm"
        >
          ✕
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => inputRef.current?.click()}
      className="w-full border-2 border-dashed border-gray-600 rounded-2xl flex flex-col items-center justify-center gap-2 text-gray-400 active:border-accent transition-colors"
      style={{ aspectRatio: '3/4' }}
    >
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M12 5v14M5 12h14" strokeLinecap="round" />
      </svg>
      <span className="text-sm">Загрузите фото комнаты</span>
      <span className="text-xs text-gray-500">JPG, PNG до 10 МБ</span>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={handleInputChange}
      />
    </button>
  );
}

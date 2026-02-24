import type { DesignStyle } from '../types';
import { DESIGN_STYLES } from '../config/styles';

interface StyleGridProps {
  selected: string;
  onSelect: (styleId: string) => void;
  onClose: () => void;
}

export function StyleGrid({ selected, onSelect, onClose }: StyleGridProps) {
  return (
    <div className="fixed inset-0 z-50 bg-bg-primary flex flex-col">
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800">
        <h2 className="text-lg font-semibold text-white">Выберите стиль</h2>
        <button
          type="button"
          onClick={onClose}
          className="w-8 h-8 flex items-center justify-center text-gray-400 text-xl"
        >
          ✕
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-4">
        <div className="grid grid-cols-3 gap-2">
          {DESIGN_STYLES.map((style) => (
            <StyleGridItem
              key={style.id}
              style={style}
              isSelected={selected === style.id}
              onSelect={onSelect}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function StyleGridItem({
  style,
  isSelected,
  onSelect,
}: {
  style: DesignStyle;
  isSelected: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(style.id)}
      className={`p-3 rounded-xl text-center transition-all ${
        isSelected
          ? 'bg-accent/20 border-2 border-accent'
          : 'bg-bg-card border-2 border-transparent active:bg-bg-card-hover'
      }`}
    >
      <span className="block text-2xl">{style.emoji}</span>
      <span className="block mt-1 text-xs font-medium text-gray-200">{style.nameRu}</span>
      <span className="block mt-0.5 text-[10px] text-gray-500">{style.description}</span>
    </button>
  );
}

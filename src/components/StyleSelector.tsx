import { useState } from 'react';
import type { DesignStyle } from '../types';
import { DESIGN_STYLES } from '../config/styles';
import { StyleGrid } from './StyleGrid';

interface StyleSelectorProps {
  selected: string;
  onSelect: (styleId: string) => void;
}

const PREVIEW_COUNT = 6;

export function StyleSelector({ selected, onSelect }: StyleSelectorProps) {
  const [showAll, setShowAll] = useState(false);
  const previewStyles = DESIGN_STYLES.slice(0, PREVIEW_COUNT);

  return (
    <>
      <div className="grid grid-cols-3 gap-2">
        {previewStyles.map((style) => (
          <StyleCard key={style.id} style={style} isSelected={selected === style.id} onSelect={onSelect} />
        ))}
      </div>
      <button
        type="button"
        onClick={() => setShowAll(true)}
        className="w-full mt-2 py-2.5 rounded-xl bg-bg-card text-gray-300 text-sm font-medium active:bg-bg-card-hover transition-colors"
      >
        Все стили ({DESIGN_STYLES.length})
      </button>
      {showAll && (
        <StyleGrid
          selected={selected}
          onSelect={(id) => {
            onSelect(id);
            setShowAll(false);
          }}
          onClose={() => setShowAll(false)}
        />
      )}
    </>
  );
}

function StyleCard({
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
    </button>
  );
}

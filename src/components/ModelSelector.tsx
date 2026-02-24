import { AI_MODELS } from '../config/models';

interface ModelSelectorProps {
  selected: string;
  onSelect: (modelId: string) => void;
}

export function ModelSelector({ selected, onSelect }: ModelSelectorProps) {
  return (
    <div className="flex gap-2">
      {AI_MODELS.map((model) => (
        <button
          key={model.id}
          type="button"
          onClick={() => onSelect(model.id)}
          className={`flex-1 p-3 rounded-xl text-left transition-all ${
            selected === model.id
              ? 'bg-accent/20 border-2 border-accent'
              : 'bg-bg-card border-2 border-transparent active:bg-bg-card-hover'
          }`}
        >
          <span className="block text-sm font-semibold text-gray-200">{model.name}</span>
          <span className="block mt-0.5 text-xs text-gray-500">{model.description}</span>
          <span className="block mt-1 text-[10px] text-gray-600">{model.stars} ⭐</span>
        </button>
      ))}
    </div>
  );
}

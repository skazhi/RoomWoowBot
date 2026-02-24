import type { RoomType, RoomTypeOption } from '../types';

const ROOM_TYPES: RoomTypeOption[] = [
  { id: 'living', label: 'Гостиная', emoji: '🛋️' },
  { id: 'bedroom', label: 'Спальня', emoji: '🛏️' },
  { id: 'kitchen', label: 'Кухня', emoji: '🍳' },
  { id: 'bathroom', label: 'Ванная', emoji: '🚿' },
];

interface RoomTypeSelectorProps {
  selected: RoomType;
  onSelect: (type: RoomType) => void;
}

export function RoomTypeSelector({ selected, onSelect }: RoomTypeSelectorProps) {
  return (
    <div className="flex gap-2">
      {ROOM_TYPES.map((room) => (
        <button
          key={room.id}
          type="button"
          onClick={() => onSelect(room.id)}
          className={`flex-1 py-2.5 rounded-xl text-center text-sm font-medium transition-all ${
            selected === room.id
              ? 'bg-accent text-black'
              : 'bg-bg-card text-gray-300 active:bg-bg-card-hover'
          }`}
        >
          <span className="block text-lg">{room.emoji}</span>
          <span className="block mt-0.5">{room.label}</span>
        </button>
      ))}
    </div>
  );
}

export interface DesignStyle {
  id: string;
  name: string;
  nameRu: string;
  description: string;
  emoji: string;
}

export type RoomType = 'living' | 'bedroom' | 'kitchen' | 'bathroom';

export interface RoomTypeOption {
  id: RoomType;
  label: string;
  emoji: string;
}

export interface AIModel {
  id: string;
  name: string;
  description: string;
  stars: number;
}

export type AppScreen = 'main' | 'processing' | 'result';

export interface GenerationResult {
  taskId: string;
  imageUrl: string | null;
  status: 'waiting' | 'processing' | 'success' | 'fail';
  error: string | null;
}

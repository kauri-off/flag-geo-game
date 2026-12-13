import type { SizeBucket } from '../data/countries';

export interface DifficultyFilter {
  continents: string[];
  size: SizeBucket | 'all';
  scope: 'all' | 'un';
}

export const DEFAULT_DIFFICULTY: DifficultyFilter = {
  continents: [],
  size: 'all',
  scope: 'all',
};

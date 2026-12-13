import { countries, sizeBucket } from '../data/countries';
import { mapIds } from '../map/world';
import type { DifficultyFilter } from './difficulty';

export function buildPool({ continents, size, scope }: DifficultyFilter) {
  return countries.filter(c =>
    mapIds.has(c.id) &&
    (!continents.length || continents.includes(c.continent)) &&
    (size === 'all' || sizeBucket(c.area) === size) &&
    (scope === 'all' || c.unMember)
  );
}

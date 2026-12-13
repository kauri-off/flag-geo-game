import { describe, it, expect } from 'vitest';
import { buildPool } from './pool';
import { shuffle } from './deck';
import { sizeBucket } from '../data/countries';
import { DEFAULT_DIFFICULTY } from './difficulty';

describe('buildPool', () => {
  it('returns the whole on-map pool for the default filter', () => {
    expect(buildPool(DEFAULT_DIFFICULTY).length).toBeGreaterThan(150);
  });

  it('restricts by continent', () => {
    const pool = buildPool({ ...DEFAULT_DIFFICULTY, continents: ['Europe'] });
    expect(pool.length).toBeGreaterThan(0);
    expect(pool.every((c) => c.continent === 'Europe')).toBe(true);
  });

  it('restricts by size bucket', () => {
    const pool = buildPool({ ...DEFAULT_DIFFICULTY, size: 'large' });
    expect(pool.length).toBeGreaterThan(0);
    expect(pool.every((c) => sizeBucket(c.area) === 'large')).toBe(true);
  });

  it('the UN scope is a strict subset of all countries', () => {
    const all = buildPool(DEFAULT_DIFFICULTY);
    const un = buildPool({ ...DEFAULT_DIFFICULTY, scope: 'un' });
    expect(un.length).toBeGreaterThan(0);
    expect(un.length).toBeLessThan(all.length);
    expect(un.every((c) => c.unMember)).toBe(true);
  });
});

describe('shuffle', () => {
  it('handles empty and singleton decks', () => {
    expect(shuffle([])).toEqual([]);
    expect(shuffle(['a'], 'a')).toEqual(['a']);
  });

  it('uses the entire pool without mutating it or repeating across refills', () => {
    const pool = Object.freeze(['a', 'b', 'c']);
    for (const previous of pool) {
      const deck = shuffle(pool, previous, () => 0.99);
      expect(deck[0]).not.toBe(previous);
      expect(deck.sort()).toEqual(pool);
    }
  });
});

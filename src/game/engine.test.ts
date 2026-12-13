import { describe, expect, it } from 'vitest';
import { elapsedMs, start, step, type Rules } from './engine';

const rules: Rules = { pool: ['250'], timeLimitSec: 10, rounds: null, attempts: 1 };
const play = (options: Partial<Rules> = {}) => step(start({ ...rules, ...options })!, { type: 'resume' }, 100);
const pick = (id: string, immediate = true) => ({ type: 'pick' as const, id, immediate });

describe('match', () => {
  it('handles empty pools without a phantom round', () => {
    expect(start({ ...rules, pool: [] })).toBeNull();
  });

  it('requires a valid selection and records the last pick only once', () => {
    const initial = play();
    expect(step(initial, { type: 'confirm' }, 101)).toBe(initial);
    expect(step(initial, pick('unknown'), 102)).toBe(initial);
    const wrong = step(initial, pick('392', false), 201);
    const chosen = step(wrong, pick('250', false), 301);
    expect(chosen.round.result).toBeNull();
    const answered = step(chosen, { type: 'confirm' }, 801);
    expect(answered.round.result).toMatchObject({ correct: true, timeMs: 701 });
    expect(step(answered, pick('840'), 910)).toBe(answered);
    expect(step(answered, { type: 'expire' }, 12000)).toBe(answered);
    expect(answered.stats.rounds).toBe(1);
    expect(answered.results).toHaveLength(0);
  });

  it('accepts a perceptual twin even outside the pool', () => {
    const game = play({ pool: ['492'] });
    expect(step(game, pick('360'), 300).round.result?.correct).toBe(true);
  });

  it('resumes with exactly the remaining time and ignores input while paused', () => {
    const paused = step(play(), { type: 'pause' }, 3100);
    expect(elapsedMs(paused.round, 30000)).toBe(3000);
    expect(step(paused, pick('250'), 40000)).toBe(paused);
    const resumed = step(paused, { type: 'resume' }, 50000);
    expect(step(resumed, { type: 'expire' }, 56999)).toBe(resumed);
    const late = step(resumed, pick('250'), 57000);
    expect(late.round.result).toMatchObject({ correct: false, timedOut: true, timeMs: 10000 });
    expect(late.round.selection).toBeNull();
  });

  it('locks the pending selection at the deadline even if the callback is delayed', () => {
    const pending = step(play({ rounds: 1 }), pick('250', false), 1500);
    const end = step(pending, pick('840'), 40000);
    expect(end.round.result).toMatchObject({ correct: true, timedOut: true, points: 100, timeMs: 10000 });
  });

  it('keeps the original clock across attempts and ignores repeated misses', () => {
    const game = play({ rounds: 1, attempts: 3 });
    const retry = step(game, pick('840'), 600);
    expect(retry.stats.rounds).toBe(0);
    expect(retry.round.remaining).toBe(2);
    expect(step(retry, pick('840'), 1200)).toBe(retry);
    const final = step(step(retry, pick('392'), 3200), pick('250'), 6600);
    expect(final.round.wrong).toEqual(['840', '392']);
    expect(final.score).toBe(550);
    expect(final.results).toHaveLength(1);
    const done = step(final, { type: 'next' }, 7200);
    expect(done.finished).toBe(true);
    expect(step(done, { type: 'next' }, 8000)).toBe(done);
  });

  it('has a fresh deck per match and never repeats at refill', () => {
    const game = play({ pool: ['250', '840'], timeLimitSec: 0 });
    const skipped = step(game, { type: 'skip' }, 105000);
    expect(skipped.round.result?.timedOut).toBe(false);
    const second = step(skipped, { type: 'next' }, 106000);
    expect(second.deck[0]).not.toBe(game.deck[0]);
    const answered = step(second, pick(second.deck[0]), 108000);
    const third = step(answered, { type: 'next' }, 109000);
    expect(third.deck[0]).not.toBe(second.deck[0]);
    expect(game.deck).toHaveLength(2);
    expect(third.stats).toEqual({ rounds: 2, correct: 1, accuracy: 0.5, avgTimeMs: 2000, bestTimeMs: 2000 });
    expect(step(third, { type: 'resetStats' }, 110000).stats).toEqual(game.stats);
  });
});

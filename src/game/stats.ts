import type { Stats } from './types';

export function statsFromRounds(rounds: { correct: boolean; timeMs: number }[]): Stats {
  let correct = 0, total = 0, best = Infinity;
  for (const round of rounds) {
    if (!round.correct) continue;
    correct++;
    total += round.timeMs;
    best = Math.min(best, round.timeMs);
  }
  return {
    rounds: rounds.length,
    correct,
    accuracy: rounds.length ? correct / rounds.length : 0,
    avgTimeMs: correct ? total / correct : null,
    bestTimeMs: correct ? best : null,
  };
}

export function formatTime(ms: number | null): string {
  if (ms == null) return '—';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

export function formatAccuracy(acc: number): string {
  return `${Math.round(acc * 100)}%`;
}

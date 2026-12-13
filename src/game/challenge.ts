import { DEFAULT_DIFFICULTY, type DifficultyFilter } from './difficulty';
import { statsFromRounds } from './stats';
import type { Stats } from './types';

export interface ChallengeConfig {
  rounds: number;
  timeLimitSec: number;
  attempts: number;
  difficulty: DifficultyFilter;
}

export interface ChallengeRoundResult {
  targetId: string;
  correct: boolean;
  timedOut: boolean;
  timeMs: number;
  points: number;
}

export interface ChallengeState {
  config: ChallengeConfig;
  results: ChallengeRoundResult[];
  score: number;
}

export const PERFECT_SEC = 3;
export const MAX_POINTS = 1000;
export const MIN_POINTS = 100;
const NO_LIMIT_REF_SEC = 15;

export function roundPoints(correct: boolean, timeMs: number, timeLimitSec: number): number {
  if (!correct) return 0;
  const seconds = timeMs / 1000;
  if (seconds <= PERFECT_SEC) return MAX_POINTS;
  const limit = timeLimitSec > 0 ? timeLimitSec : NO_LIMIT_REF_SEC;
  if (seconds >= limit) return MIN_POINTS;
  const frac = (seconds - PERFECT_SEC) / (limit - PERFECT_SEC);
  return Math.round(MAX_POINTS - frac * (MAX_POINTS - MIN_POINTS));
}

export interface ChallengeAnalysis extends Stats {
  perfect: number;
  timedOut: number;
  score: number;
  maxScore: number;
}

export function analyzeChallenge(state: ChallengeState): ChallengeAnalysis {
  const { results } = state;
  return {
    ...statsFromRounds(results),
    perfect: results.filter(r => r.correct && r.timeMs <= PERFECT_SEC * 1000).length,
    timedOut: results.filter((r) => r.timedOut).length,
    score: state.score,
    maxScore: results.length * MAX_POINTS,
  };
}

export const DEFAULT_CHALLENGE: ChallengeConfig = {
  rounds: 20,
  timeLimitSec: 10,
  attempts: 1,
  difficulty: DEFAULT_DIFFICULTY,
};

export const ROUND_PRESETS = [10, 20, 50, 100] as const;

export const ATTEMPT_PRESETS = [1, 2, 3] as const;

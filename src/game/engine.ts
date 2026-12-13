import { countryById } from '../data/countries';
import { sameFlag } from './flagTwins';
import { shuffle } from './deck';
import { roundPoints, type ChallengeRoundResult } from './challenge';
import type { Stats } from './types';

export interface Rules {
  pool: readonly string[];
  rounds: number | null;
  attempts: number;
  timeLimitSec: number;
}

export interface RoundView {
  number: number;
  flag: string;
  selection: string | null;
  wrong: string[];
  remaining: number;
  started: number | null;
  elapsed: number;
  limit: number;
  result: ChallengeRoundResult | null;
}

export interface Match {
  rules: Rules;
  deck: string[];
  round: RoundView;
  stats: Stats;
  score: number;
  results: ChallengeRoundResult[];
  finished: boolean;
}

export type Command =
  | { type: 'pick'; id: string; immediate: boolean }
  | { type: 'pause' | 'resume' | 'expire' | 'confirm' | 'skip' | 'next' | 'resetStats' };

const emptyStats: Stats = { rounds: 0, correct: 0, bestTimeMs: null, avgTimeMs: null, accuracy: 0 };

function question(rules: Rules, target: string, number: number, started: number | null): RoundView {
  return {
    number, flag: countryById.get(target)!.alpha2, started, elapsed: 0,
    limit: rules.timeLimitSec * 1000, selection: null, wrong: [], remaining: rules.attempts, result: null,
  };
}

export function start(rules: Rules, random = Math.random): Match | null {
  if (!rules.pool.length) return null;
  const deck = shuffle(rules.pool, undefined, random);
  return {
    rules, deck, round: question(rules, deck[0], 1, null),
    stats: emptyStats, score: 0, results: [], finished: false,
  };
}

export function elapsedMs(round: RoundView, now: number) {
  return round.elapsed + (round.started === null ? 0 : Math.max(0, now - round.started));
}

function record(stats: Stats, correct: boolean, time: number): Stats {
  const count = stats.correct + Number(correct);
  const rounds = stats.rounds + 1;
  return {
    rounds, correct: count, accuracy: count / rounds,
    avgTimeMs: correct ? ((stats.avgTimeMs ?? 0) * stats.correct + time) / count : stats.avgTimeMs,
    bestTimeMs: correct ? Math.min(time, stats.bestTimeMs ?? Infinity) : stats.bestTimeMs,
  };
}

function answer(game: Match, selection: string | null, timeMs: number, timedOut = false): Match {
  const { round, rules, deck, stats } = game;
  const targetId = deck[0];
  const correct = selection !== null && sameFlag(selection, targetId);
  if (!correct && selection && !timedOut && round.remaining > 1) {
    return { ...game, round: {
      ...round, selection: null, remaining: round.remaining - 1, wrong: [...round.wrong, selection],
    } };
  }
  const points = rules.rounds ? roundPoints(correct, timeMs, rules.timeLimitSec) : 0;
  const result = { targetId, correct, timedOut, timeMs, points };
  return {
    ...game,
    stats: record(stats, correct, timeMs),
    score: game.score + points,
    results: rules.rounds ? [...game.results, result] : game.results,
    round: { ...round, selection, started: null, elapsed: timeMs, result },
  };
}

export function step(game: Match, command: Command, now: number, random = Math.random): Match {
  const { round, rules } = game;
  if (game.finished) return game;
  if (command.type === 'resetStats' && !rules.rounds) return { ...game, stats: emptyStats };
  if (round.result) {
    if (command.type !== 'next') return game;
    if (round.number === rules.rounds) return { ...game, finished: true };
    const deck = game.deck.length > 1 ? game.deck.slice(1) : shuffle(rules.pool, game.deck[0], random);
    return { ...game, deck, round: question(rules, deck[0], round.number + 1, now) };
  }
  if (round.started === null) {
    return command.type === 'resume' ? { ...game, round: { ...round, started: now } } : game;
  }
  const time = elapsedMs(round, now);
  if (round.limit && time >= round.limit) return answer(game, round.selection, round.limit, true);
  switch (command.type) {
    case 'pause':
      return { ...game, round: { ...round, started: null, elapsed: time } };
    case 'pick':
      if (!countryById.has(command.id) || round.wrong.includes(command.id)) return game;
      return command.immediate
        ? answer(game, command.id, time)
        : { ...game, round: { ...round, selection: command.id } };
    case 'confirm':
      return round.selection ? answer(game, round.selection, time) : game;
    case 'skip':
      return answer(game, null, time);
    default:
      return game;
  }
}

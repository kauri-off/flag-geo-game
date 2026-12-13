import { CONTINENTS } from '../data/countries';
import { DEFAULT_CHALLENGE, type ChallengeConfig } from '../game/challenge';
import type { DifficultyFilter } from '../game/difficulty';
import type { RoundRecord } from '../game/types';
import type { Language } from '../i18n';

export interface Settings {
  language: Language;
  showLabels: boolean;
  showPickedFlag: boolean;
  soundOn: boolean;
  volume: number;
  answerSeconds: number;
  oceanSnapRadius: number;
  confirmMode: 'click' | 'spacebar';
  resetViewEachRound: boolean;
  difficulty: DifficultyFilter;
  lastChallenge: ChallengeConfig;
}

function read(key: string) {
  try {
    return JSON.parse(localStorage.getItem('flag-geo-' + key) ?? 'null')?.state;
  } catch {
    return null;
  }
}

export function save(key: 'settings' | 'history', state: Settings | { rounds: RoundRecord[] }) {
  try {
    localStorage.setItem('flag-geo-' + key, JSON.stringify({ state, version: 1 }));
    return true;
  } catch {
    return false;
  }
}

function bounded(value: number, fallback: number, max: number, min = 0) {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback;
}

function difficulty(value?: DifficultyFilter): DifficultyFilter {
  return {
    scope: value?.scope === 'un' ? 'un' : 'all',
    size: value && ['small', 'medium', 'large'].includes(value.size) ? value.size : 'all',
    continents: CONTINENTS.filter(c => Array.isArray(value?.continents) && value.continents.includes(c)),
  };
}

export function loadSettings(): Settings {
  const s = read('settings') ?? {};
  const run = s.lastChallenge ?? DEFAULT_CHALLENGE;
  const lang = s.language ?? navigator.language;
  return {
    language: String(lang).startsWith('ru') ? 'ru' : 'en',
    showLabels: s.showLabels === true,
    showPickedFlag: s.showPickedFlag === true,
    soundOn: s.soundOn !== false,
    resetViewEachRound: s.resetViewEachRound === true,
    confirmMode: s.confirmMode === 'spacebar' ? 'spacebar' : 'click',
    volume: bounded(s.volume, 80, 100),
    answerSeconds: bounded(s.answerSeconds, 0, 60),
    oceanSnapRadius: bounded(s.oceanSnapRadius, 25, 60),
    difficulty: difficulty(s.difficulty),
    lastChallenge: {
      rounds: bounded(run.rounds, 20, 500, 1),
      attempts: bounded(run.attempts, 1, 3, 1),
      timeLimitSec: bounded(run.timeLimitSec, 10, 60),
      difficulty: difficulty(run.difficulty),
    },
  };
}

export function loadHistory(): RoundRecord[] {
  const rounds = read('history')?.rounds;
  return Array.isArray(rounds) ? rounds.filter(r =>
    r && typeof r.targetId === 'string' && typeof r.flagAlpha2 === 'string' &&
    Number.isFinite(r.timeMs) && Number.isFinite(new Date(r.date).getTime())
  ).slice(0, 1000) : [];
}

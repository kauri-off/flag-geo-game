import { useLayoutEffect, useSyncExternalStore } from 'react';
import { elapsedMs, start, step, type Command, type Match, type RoundView } from '../game/engine';
import { buildPool } from '../game/pool';
import { play } from '../game/sound';
import type { ChallengeConfig } from '../game/challenge';
import type { RoundRecord } from '../game/types';
import { countryName } from '../i18n';
import type { Settings } from './storage';

function record(round: RoundView, challenge: boolean): RoundRecord {
  const { targetId, correct, timeMs, timedOut } = round.result!;
  const date = Date.now();
  return {
    id: date + '-' + Math.random().toString(36).slice(2),
    date, correct, timeMs, timedOut, targetId, mode: 'flag-to-map',
    kind: challenge ? 'challenge' : 'practice',
    flagAlpha2: round.flag, targetName: countryName(targetId, 'en'),
    guessId: round.selection, guessName: round.selection && countryName(round.selection, 'en'),
  };
}

export class LocalGame {
  private state: Match | null = null;
  private listeners = new Set<() => void>();

  constructor(private settings: Settings, private onResult: (entry: RoundRecord) => void, config?: ChallengeConfig) {
    this.restart(config);
  }

  update(settings: Settings) {
    const previous = this.settings;
    this.settings = settings;
    if (this.state?.rules.rounds) return;
    if (settings.difficulty !== previous.difficulty) this.restart();
    else if (this.state && previous.answerSeconds !== settings.answerSeconds) {
      this.publish({
        ...this.state,
        rules: { ...this.state.rules, timeLimitSec: settings.answerSeconds },
        round: { ...this.state.round, limit: settings.answerSeconds * 1000 },
      });
    }
  }

  private restart(config?: ChallengeConfig) {
    const state = start({
      pool: buildPool(config?.difficulty ?? this.settings.difficulty).map(c => c.id),
      timeLimitSec: config?.timeLimitSec ?? this.settings.answerSeconds,
      rounds: config?.rounds ?? null,
      attempts: config?.attempts ?? 1,
    });
    if (state && this.state) state.stats = this.state.stats;
    this.publish(state);
  }

  private publish(state: Match | null) {
    this.state = state;
    this.listeners.forEach(listener => listener());
  }

  snapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  send = (command: Command) => {
    const old = this.state;
    if (!old) return;
    const next = step(old, command, performance.now());
    if (next === old) return;
    this.publish(next);
    const { round } = next;
    const volume = this.settings.soundOn ? this.settings.volume : 0;
    if (round.result && !old.round.result) {
      this.onResult(record(round, !!next.rules.rounds));
      play(round.result.correct ? 'correct' : 'wrong', volume);
    } else if (round.wrong.length > old.round.wrong.length) play('wrong', volume);
    else if (round.selection !== old.round.selection && round.selection) play('pick', volume);
  };
}

export function useMatch(game: LocalGame, active: boolean) {
  const match = useSyncExternalStore(game.subscribe, game.snapshot);
  const { started, limit, elapsed } = match?.round ?? {};
  const available = !!match;
  useLayoutEffect(() => {
    if (!active || !available) return;
    const sync = () => game.send({ type: document.hidden ? 'pause' : 'resume' });
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => {
      document.removeEventListener('visibilitychange', sync);
      game.send({ type: 'pause' });
    };
  }, [game, active, available]);
  useLayoutEffect(() => {
    if (!active || !limit || started == null) return;
    const round = game.snapshot()!.round;
    let timer: number;
    function tick() {
      const remaining = round.limit - elapsedMs(round, performance.now());
      if (remaining > 0) timer = window.setTimeout(tick, Math.ceil(remaining));
      else game.send({ type: 'expire' });
    }
    tick();
    return () => clearTimeout(timer);
  }, [game, active, started, limit, elapsed]);
  return match;
}

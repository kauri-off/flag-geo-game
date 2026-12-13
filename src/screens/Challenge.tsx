import { useState } from 'react';
import { ArrowRight, RotateCcw, Trophy } from 'lucide-react';
import { analyzeChallenge, ATTEMPT_PRESETS, ROUND_PRESETS, type ChallengeConfig, type ChallengeState } from '../game/challenge';
import { copy, type Localized } from '../i18n/ui';
import { buildPool } from '../game/pool';
import { Choices, Filters, Slider } from '../components/Options';
import { Metrics } from '../components/Board';

export function Setup({ lang, initial, start }: Localized & { initial: ChallengeConfig; start: (config: ChallengeConfig) => void }) {
  const t = copy[lang];
  const [config, set] = useState(initial);
  const [rounds, setRounds] = useState(String(initial.rounds));
  const valid = Number.isInteger(+rounds) && +rounds > 0 && +rounds <= 500 && buildPool(config.difficulty).length;
  return <main className="page">
    <h1><Trophy/>{t.challenge}</h1>
    <div className="setup card">
      <div className="options">
        <fieldset><legend>{t.rounds}</legend>
          <div className="inline">
            <Choices items={ROUND_PRESETS} value={+rounds} onChange={n => setRounds(String(n))}/>
            <input aria-label={t.rounds} type="number" min={1} max={500} value={rounds} onChange={e => setRounds(e.target.value)}/>
          </div>
        </fieldset>
        <Slider label={t.limit} value={config.timeLimitSec} zero={t.unlimited} unit={' ' + t.seconds}
          change={timeLimitSec => set({ ...config, timeLimitSec })}/>
        <fieldset><legend>{t.attempts}</legend>
          <Choices items={ATTEMPT_PRESETS} value={config.attempts} onChange={attempts => set({ ...config, attempts })}/>
        </fieldset>
        <p>{t.scoring}</p>
      </div>
      <Filters lang={lang} value={config.difficulty} change={difficulty => set({ ...config, difficulty })}/>
      <button className="primary" disabled={!valid} onClick={() => start({ ...config, rounds: +rounds })}>{t.start}<ArrowRight/></button>
    </div>
  </main>;
}

export function Results({ lang, run, replay, quit }: Localized & {run: ChallengeState; replay: () => void; quit: () => void}) {
  const t = copy[lang];
  const stats = analyzeChallenge(run);
  return <main className="page results card">
    <Trophy size={44}/>
    <h1>{t.finished}</h1>
    <strong>{stats.score} <small>/ {stats.maxScore}</small></strong>
    <Metrics lang={lang} stats={stats}/>
    <div className="summary">{t.perfect} · {stats.perfect}<span>{t.timeouts} · {stats.timedOut}</span></div>
    <button className="primary" onClick={replay}><RotateCcw/>{t.replay}</button>
    <button className="secondary" onClick={quit}>{t.configure}</button>
  </main>;
}

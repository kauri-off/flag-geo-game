import { useEffect, useState } from 'react';
import { ArrowRight, BarChart3, Check, CircleCheck, CircleX, Clock3, Crosshair, Flag, Infinity as Infinite, MapPin, RotateCcw, SkipForward, Target, Timer, Trophy, Zap } from 'lucide-react';
import 'flag-icons/css/flag-icons.min.css';
import { elapsedMs, type RoundView } from '../game/engine';
import { formatAccuracy } from '../game/stats';
import type { Stats } from '../game/types';
import { countryName, duration, type Language } from '../i18n';
import { copy, type Localized } from '../i18n/ui';
import { countryById } from '../data/countries';
import { WorldMap } from './WorldMap';
import type { Settings } from '../store/storage';

export function Metrics({ stats, lang }: {stats: Stats} & Localized) {
  const t = copy[lang];
  return <dl className="metrics">
    <div><dt><CircleCheck/>{t.hits}</dt><dd>{stats.correct} <span>/ {stats.rounds}</span></dd></div>
    <div><dt><Target/>{t.accuracy}</dt><dd>{formatAccuracy(stats.accuracy)}</dd></div>
    <div><dt><Clock3/>{t.average}</dt><dd>{duration(stats.avgTimeMs, lang)}</dd></div>
    <div><dt><Zap/>{t.best}</dt><dd>{duration(stats.bestTimeMs, lang)}</dd></div>
  </dl>;
}

function Stamp({ round, locate, lang }: {round: RoundView; locate: () => void} & Localized) {
  const t = copy[lang];
  return <div className="art" key={round.number}>
    <button className="stamp" disabled={!round.result} onClick={locate} aria-label={round.result ? t.locate : t.flag}>
      <span className={'fi fi-' + round.flag.toLowerCase()} role="img" aria-label={t.flag}/>
    </button>
    <svg className="postmark" viewBox="0 0 124 78" aria-hidden="true">
      <g stroke="currentColor" fill="none" strokeWidth="1.6">
        <circle cx="87" cy="39" r="32"/><circle cx="87" cy="39" r="27"/>
        <circle cx="87" cy="39" r="21" strokeDasharray="1 3"/>
        {[25,32,39,46,53].map(y => <path key={y} d={`M2 ${y}q9 -5 19 0t19 0t18 0`}/>)}
      </g>
      <path fill="currentColor" transform="translate(87 39) rotate(33)" d="M-1 -14Q0 -18 2 -14L3 -5 15 3V6L3 2 2 10 6 13V15L0 14 -6 15V13L-2 10 -2 2 -15 6V3L-2 -5Z"/>
    </svg>
  </div>;
}

function Countdown({ round, lang }: {round: RoundView; lang: Language}) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (!round.limit || round.started === null) return;
    const id = setInterval(() => setNow(performance.now()), 70);
    return () => clearInterval(id);
  }, [round.limit, round.started]);
  if (!round.limit) return <span className="timer" title={copy[lang].unlimited}><Infinite size={22}/></span>;
  const left = Math.max(0, round.limit - elapsedMs(round, now));
  return <span className={'timer' + (left <= 3000 ? ' urgent' : '')}>
    <Timer size={17}/>{(left / 1000).toFixed(1)} {copy[lang].seconds}
    <i style={{transform: `scaleX(${left / round.limit})`}}/>
  </span>;
}

interface Props {
  round: RoundView;
  stats: Stats;
  total: number | null;
  score: number;
  attempts: number;
  settings: Settings;
  region: string;
  onPick: (id: string) => void;
  onConfirm: () => void;
  onNext: () => void;
  onSkip: () => void;
  onReset: () => void;
  onFilters?: () => void;
  onLabels: () => void;
  onQuit: () => void;
}

export function Board({ round, total, score, stats, settings, attempts, region, onPick, onConfirm, onNext, onSkip, onReset, onQuit, onLabels, onFilters }: Props) {
  const { language: lang, confirmMode } = settings;
  const t = copy[lang];
  const [locate, setLocate] = useState(0);
  const focus = () => setLocate(n => n + 1);
  const { result, selection } = round;
  const picked = selection ? countryName(selection, lang) : '';
  const manual = confirmMode === 'spacebar';
  const guessed = selection && countryById.get(selection);
  const message = result?.correct ? t.correct : result?.timedOut ? t.expired : selection ? t.wrong : t.skipped;
  useEffect(() => {
    function releasePointerFocus(e: MouseEvent) {
      if (e.detail && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
    }
    function key(e: KeyboardEvent) {
      if (e.code !== 'Space' || document.querySelector('dialog[open]') || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.target instanceof HTMLElement && e.target.matches('input,select,textarea,button:focus-visible')) return;
      e.preventDefault();
      if (e.repeat) return;
      if (result) onNext();
      else if (manual && selection) onConfirm();
    }
    window.addEventListener('click', releasePointerFocus);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('click', releasePointerFocus);
      window.removeEventListener('keydown', key);
    };
  }, [manual, selection, result, onNext, onConfirm]);

  return <main className="board">
    <section className="card prompt">
      <div className="roundline">
        <span className="badge"><Flag size={15} fill="currentColor"/>{t.round} {round.number}{total && ' / ' + total}</span>
        <Countdown round={round} lang={lang}/>
      </div>
      <Stamp round={round} locate={focus} lang={lang}/>
      <div className="answer" aria-live="polite">
        {result ? <>
          <div className={result.correct ? 'status good' : 'status bad'}>
            {result.correct ? <Check size={18}/> : <CircleX size={16}/>}{message} · {duration(result.timeMs, lang)}
            {total && result.points > 0 ? ' +' + result.points : ''}
          </div>
          <button className="country" title={t.locate} onClick={focus}><MapPin size={19}/>{countryName(result.targetId, lang)}</button>
          {guessed && selection !== result.targetId && <p>{t.picked} {settings.showPickedFlag &&
            <span className={'fi fi-' + guessed.alpha2.toLowerCase()}/>} {picked}</p>}
        </> : <>
          <h1>{round.wrong.length ? t.tryAgain : t.question}</h1>
          <p>{picked || t.hint}</p>
        </>}
      </div>
      <div className="actions">
        {result ? <button className="primary" onClick={onNext}>{total === round.number ? t.results : t.next}<ArrowRight/></button> :
          manual && selection ? <button className="primary" onClick={onConfirm}><Check/>{t.confirm}</button> :
          <button className="secondary skip" onClick={onSkip}><SkipForward size={17}/>{t.skip}</button>}
      </div>
    </section>
    <section className="card session">
      <div className="section-title">
        <h2>{total ? <Trophy/> : <BarChart3/>}{total ? t.challenge : t.session}</h2>
        {!total && <button className="icon" title={t.reset} aria-label={t.reset} onClick={onReset}><RotateCcw size={17}/></button>}
      </div>
      {total ? <>
        <dl className="metrics">
          <div><dt><Trophy/>{t.score}</dt><dd>{score}</dd></div>
          <div><dt><Crosshair/>{t.attempts}</dt><dd>{round.remaining} / {attempts}</dd></div>
        </dl>
        <button className="secondary quit" onClick={onQuit}>{t.quit}</button>
      </> : <Metrics stats={stats} lang={lang}/>}
    </section>
    <WorldMap round={round} lang={lang} snap={settings.oceanSnapRadius} reset={settings.resetViewEachRound}
      labels={settings.showLabels} region={region} locate={locate} onPick={onPick} onNext={onNext} onConfirm={onConfirm} onLabels={onLabels} onFilters={onFilters}/>
  </main>;
}

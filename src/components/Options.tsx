import { useEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { CONTINENTS } from '../data/countries';
import { DEFAULT_DIFFICULTY, type DifficultyFilter } from '../game/difficulty';
import { buildPool } from '../game/pool';
import { play } from '../game/sound';
import { copy, type Localized } from '../i18n/ui';
import type { Settings } from '../store/storage';

export function Modal({ title, children, close, done = close, disabled, lang }: Localized & {
  title: string; children: ReactNode; close: () => void; done?: () => void; disabled?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = ref.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return <dialog aria-label={title} ref={ref} onCancel={close} onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <div>
      <div className="section-title"><h2>{title}</h2><button className="icon" onClick={close} aria-label={copy[lang].close}><X/></button></div>
      {children}
      <button className="primary" disabled={disabled} onClick={done}>{copy[lang].done}</button>
    </div>
  </dialog>;
}

export function Choices<T extends string | number>({ items, value, label, onChange }: {
  items: readonly T[]; value: T; label?: (item: T) => string; onChange: (item: T) => void;
}) {
  return <div className="choices">{items.map(item => <button key={item} aria-pressed={item === value}
    onClick={() => onChange(item)}>{label ? label(item) : item}</button>)}</div>;
}

export function Slider({ label, value, max = 60, unit = '', zero, change }: {
  label: string; value: number; max?: number; unit?: string; zero?: string; change: (n: number) => void;
}) {
  return <label className="slider">
    <span>{label}<b>{!value && zero ? zero : value + unit}</b></span>
    <input type="range" min="0" max={max} value={value} onChange={e => change(e.target.valueAsNumber)}/>
  </label>;
}

export function Filters({ value, change, lang }: Localized & {value: DifficultyFilter; change: (f: DifficultyFilter) => void}) {
  const t = copy[lang];
  const { continents } = value;
  const count = buildPool(value).length;
  return <div className="options">
    <fieldset><legend>{t.scope}</legend>
      <Choices items={['all', 'un'] as const} value={value.scope} label={k => k === 'all' ? t.territories : t.un}
        onChange={scope => change({ ...value, scope })}/>
    </fieldset>
    <fieldset><legend>{t.region}</legend>
      <div className="choices">
        <button aria-pressed={!continents.length} onClick={() => change({ ...value, continents: [] })}>{t.all}</button>
        {CONTINENTS.map(c => {
          const selected = continents.includes(c);
          return <button key={c} aria-pressed={selected} onClick={() => change({
            ...value, continents: selected ? continents.filter(x => x !== c) : [...continents, c],
          })}>{t[c as keyof typeof t] ?? c}</button>;
        })}
      </div>
    </fieldset>
    <fieldset><legend>{t.size}</legend>
      <Choices items={['all','small','medium','large'] as const} value={value.size} label={k => t[k]}
        onChange={size => change({ ...value, size })}/>
      <p>{t.thresholds}</p>
    </fieldset>
    <div className="summary">
      <b className={!count ? 'bad' : ''}>{count ? t.pool + ' · ' + count : t.empty}</b>
      <button onClick={() => change(DEFAULT_DIFFICULTY)}>{t.world}</button>
    </div>
  </div>;
}

export function FilterDialog({ value, change, close, lang }: Localized & {
  value: DifficultyFilter; change: (filter: DifficultyFilter) => void; close: () => void;
}) {
  const [draft, setDraft] = useState(value);
  return <Modal title={copy[lang].filters} lang={lang} close={close} disabled={!buildPool(draft).length}
    done={() => { change(draft); close(); }}>
    <Filters value={draft} change={setDraft} lang={lang}/>
  </Modal>;
}

export function Preferences({ value: s, change }: {value: Settings; change: (patch: Partial<Settings>) => void}) {
  const t = copy[s.language];
  const toggle = (key: 'showLabels' | 'showPickedFlag' | 'resetViewEachRound' | 'soundOn', label: string) =>
    <label className="toggle">{label}<input type="checkbox" checked={s[key]} onChange={() => change({ [key]: !s[key] })}/></label>;
  return <div className="options">
    <fieldset><legend>{t.control}</legend>
      <Choices items={['click','spacebar'] as const} label={k => t[k]} value={s.confirmMode} onChange={confirmMode => change({ confirmMode })}/>
    </fieldset>
    <Slider label={t.limit} value={s.answerSeconds} unit={' ' + t.seconds} zero={t.unlimited} change={answerSeconds => change({ answerSeconds })}/>
    {toggle('showLabels', t.labels)}
    {toggle('showPickedFlag', t.compare)}
    {toggle('resetViewEachRound', t.center)}
    <div>
      <Slider label={t.snap} value={s.oceanSnapRadius} zero={t.off} change={oceanSnapRadius => change({ oceanSnapRadius })}/>
      <p>{t.snapHint}</p>
    </div>
    {toggle('soundOn', t.sound)}
    {s.soundOn && <Slider label={t.volume} value={s.volume} max={100} unit="%" change={volume => { change({ volume }); play('pick', volume); }}/>}
  </div>;
}

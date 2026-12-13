import { useState } from 'react';
import { Check, History as HistoryIcon, Trash2, X } from 'lucide-react';
import { Choices } from '../components/Options';
import { Metrics } from '../components/Board';
import { countryName, duration } from '../i18n';
import { copy, type Localized } from '../i18n/ui';
import { statsFromRounds } from '../game/stats';
import type { RoundRecord } from '../game/types';

function weakFlags(rounds: RoundRecord[]) {
  const groups = new Map<string, RoundRecord[]>();
  for (const r of rounds) {
    if (!groups.has(r.targetId)) groups.set(r.targetId, []);
    groups.get(r.targetId)!.push(r);
  }
  return [...groups.values()].filter(group => group.length >= 3)
    .map(group => ({ flag: group[0], ...statsFromRounds(group) }))
    .filter(group => group.accuracy < 1)
    .sort((a, b) => a.accuracy - b.accuracy || b.rounds - a.rounds)
    .slice(0, 10);
}

export function History({ lang, rounds, clear }: Localized & {rounds: RoundRecord[]; clear: () => void}) {
  const t = copy[lang];
  const [filter, set] = useState<'all' | 'practice' | 'challenge'>('all');
  const [limit, setLimit] = useState(50);
  const filtered = rounds.filter(r => filter === 'all' || (r.kind ?? 'practice') === filter);
  const weak = weakFlags(filtered);
  const date = new Intl.DateTimeFormat(lang === 'ru' ? 'ru' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' });
  return <main className="page history">
    <div className="section-title">
      <h1><HistoryIcon/>{t.history}</h1>
      {!!rounds.length && <button className="erase" onClick={() => { if (window.confirm(t.sure)) clear(); }}><Trash2 size={16}/>{t.clear}</button>}
    </div>
    <Choices items={['all', 'practice', 'challenge'] as const} value={filter} label={k => t[k]} onChange={k => { set(k); setLimit(50); }}/>
    <div className="card">
      <Metrics stats={statsFromRounds(filtered)} lang={lang}/>
      {weak.length > 0 && <section className="weak">
        <h2>{t.review}</h2>
        {weak.map(({flag, correct, rounds}) => <span key={flag.targetId}>
          <span className={'fi fi-' + flag.flagAlpha2.toLowerCase()}/>{countryName(flag.targetId, lang)} {correct}/{rounds}
        </span>)}
      </section>}
      {!filtered.length ? <div className="empty">{t.noHistory}</div> : <div className="scroll">
        <table>
          <thead><tr><th>{t.flag}</th><th>{t.answer}</th><th>{t.picked}</th><th>{t.time}</th><th>{t.date}</th></tr></thead>
          <tbody>{filtered.slice(0, limit).map(r => <tr key={r.id}>
            <td><span className={'fi fi-' + r.flagAlpha2.toLowerCase()}/></td>
            <td>{countryName(r.targetId, lang, r.targetName)}</td>
            <td>{r.correct ? <Check className="good"/> : <X className="bad"/>}
              {r.guessId ? countryName(r.guessId, lang, r.guessName ?? undefined) : r.timedOut ? t.expired : '—'}</td>
            <td>{duration(r.timeMs, lang)}</td><td>{date.format(r.date)}</td>
          </tr>)}</tbody>
        </table>
      </div>}
      {filtered.length > limit && <button className="secondary" onClick={() => setLimit(limit + 50)}>{t.more}</button>}
    </div>
  </main>;
}

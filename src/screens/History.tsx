import { memo, useMemo, useState } from 'react';
import { Check, History as HistoryIcon, Trash2, X } from 'lucide-react';
import { Choices } from '../components/Options';
import { CountryFlag } from '../components/CountryFlag';
import { Metrics } from '../components/Board';
import { countryName, duration } from '../i18n';
import { copy, type Localized } from '../i18n/ui';
import { statsFromRounds } from '../game/stats';
import type { RoundRecord } from '../game/types';

const pageSize = 50;

function weakFlags(rounds: RoundRecord[]) {
  const groups = new Map<string, { flag: RoundRecord; rounds: number; correct: number }>();
  for (const r of rounds) {
    const group = groups.get(r.targetId) ?? { flag: r, rounds: 0, correct: 0 };
    group.rounds++;
    if (r.correct) group.correct++;
    groups.set(r.targetId, group);
  }
  return [...groups.values()].filter(g => g.rounds >= 3 && g.correct < g.rounds)
    .sort((a, b) => a.correct / a.rounds - b.correct / b.rounds || b.rounds - a.rounds)
    .slice(0, 10);
}

const Rows = memo(function Rows({ lang, date, rounds, offset }: Localized & {
  date: Intl.DateTimeFormat; rounds: RoundRecord[]; offset: number;
}) {
  return rounds.slice(offset, offset + pageSize).map(r => <tr key={r.id}>
    <td><CountryFlag code={r.flagAlpha2}/></td>
    <td>{countryName(r.targetId, lang, r.targetName)}</td>
    <td>{r.correct ? <Check className="good"/> : <X className="bad"/>}
      {r.guessId ? countryName(r.guessId, lang, r.guessName ?? undefined) : r.timedOut ? copy[lang].expired : '—'}</td>
    <td>{duration(r.timeMs, lang)}</td><td>{date.format(r.date)}</td>
  </tr>);
});

export function History({ lang, rounds, clear }: Localized & {rounds: RoundRecord[]; clear: () => void}) {
  const t = copy[lang];
  const [filter, set] = useState<'all' | 'practice' | 'challenge'>('all');
  const [pages, setPages] = useState(1);
  const { filtered, weak, stats } = useMemo(() => {
    const filtered = filter === 'all' ? rounds : rounds.filter(r => (r.kind ?? 'practice') === filter);
    return { filtered, weak: weakFlags(filtered), stats: statsFromRounds(filtered) };
  }, [rounds, filter]);
  const date = useMemo(() => new Intl.DateTimeFormat(lang === 'ru' ? 'ru' : 'en-GB',
    { dateStyle: 'short', timeStyle: 'short' }), [lang]);
  return <main className="page history">
    <div className="section-title">
      <h1><HistoryIcon/>{t.history}</h1>
      {!!rounds.length && <button className="erase" onClick={() => { if (window.confirm(t.sure)) clear(); }}><Trash2 size={16}/>{t.clear}</button>}
    </div>
    <Choices items={['all', 'practice', 'challenge'] as const} value={filter} label={k => t[k]} onChange={k => { set(k); setPages(1); }}/>
    <div className="card">
      <Metrics stats={stats} lang={lang}/>
      {weak.length > 0 && <section className="weak">
        <h2>{t.review}</h2>
        {weak.map(({flag, correct, rounds}) => <span key={flag.targetId}>
          <CountryFlag code={flag.flagAlpha2}/>{countryName(flag.targetId, lang)} {correct}/{rounds}
        </span>)}
      </section>}
      {!filtered.length ? <div className="empty">{t.noHistory}</div> : <div className="scroll">
        <table>
          <thead><tr><th>{t.flag}</th><th>{t.answer}</th><th>{t.picked}</th><th>{t.time}</th><th>{t.date}</th></tr></thead>
          <tbody>{Array.from({ length: pages }, (_, i) =>
            <Rows key={i} lang={lang} date={date} rounds={filtered} offset={i * pageSize}/>)}</tbody>
        </table>
      </div>}
      {filtered.length > pages * pageSize && <button className="secondary" onClick={() => setPages(pages + 1)}>{t.more}</button>}
    </div>
  </main>;
}

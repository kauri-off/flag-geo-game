import { useEffect, useState } from 'react';
import { Globe, History as Clock, Languages, Settings2, Trophy, Volume2, VolumeX } from 'lucide-react';
import { Board } from './components/Board';
import { FilterDialog, Modal, Preferences } from './components/Options';
import { Results, Setup } from './screens/Challenge';
import { History } from './screens/History';
import { LocalGame, useMatch } from './store/local';
import { loadHistory, loadSettings, save, type Settings } from './store/storage';
import { copy } from './i18n/ui';
import { play } from './game/sound';
import type { ChallengeConfig } from './game/challenge';
import type { RoundRecord } from './game/types';

const pages = { practice: Globe, challenge: Trophy, history: Clock };
type Page = keyof typeof pages;

export default function App() {
  const [page, navigate] = useState<Page>('practice');
  const [modal, open] = useState<'settings' | 'filters' | null>(null);
  const [settings, setSettings] = useState(loadSettings);
  const [history, setHistory] = useState(loadHistory);
  const [error, setError] = useState(false);
  const [practice] = useState(() => new LocalGame(settings, add));
  const [challenge, setChallenge] = useState<LocalGame | null>(null);
  const game = page === 'challenge' && challenge ? challenge : practice;
  const active = page === 'practice' || (page === 'challenge' && !!challenge);
  const state = useMatch(game, active && !modal);
  const { language: lang, soundOn, difficulty } = settings;
  const t = copy[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = 'Flag Geo · ' + t[page];
  }, [lang, page, t]);

  useEffect(() => {
    if (!save('history', { rounds: history })) setError(true);
  }, [history]);

  function add(record: RoundRecord) {
    setHistory(items => [record, ...items].slice(0, 1000));
  }

  function change(patch: Partial<Settings>) {
    const next = { ...settings, ...patch };
    setSettings(next);
    practice.update(next);
    challenge?.update(next);
    if (!save('settings', next)) setError(true);
  }

  function start(config: ChallengeConfig) {
    change({ lastChallenge: config });
    setChallenge(new LocalGame(settings, add, config));
    window.scrollTo(0, 0);
  }

  const region = difficulty.continents.length === 1 ? t[difficulty.continents[0] as keyof typeof t] :
    difficulty.size !== 'all' || difficulty.continents.length || difficulty.scope === 'un' ? t.filtered : t.world;

  function content() {
    if (page === 'history') return <History lang={lang} rounds={history} clear={() => setHistory([])}/>;
    if (page === 'challenge' && !challenge) return <Setup lang={lang} initial={settings.lastChallenge} start={start}/>;
    if (!state) return <main className="page card empty">
      <h2>{t.empty}</h2><button className="primary" onClick={() => page === 'practice' ? open('filters') : setChallenge(null)}>{t.filters}</button>
    </main>;
    if (state.finished) return <Results run={{ ...state, config: settings.lastChallenge }} lang={lang}
      quit={() => setChallenge(null)} replay={() => start(settings.lastChallenge)}/>;
    return <Board key={page} round={state.round} stats={state.stats} total={state.rules.rounds}
      attempts={state.rules.attempts} score={state.score} settings={settings} region={region}
      onPick={id => game.send({ type: 'pick', id, immediate: settings.confirmMode === 'click' })}
      onConfirm={() => game.send({ type: 'confirm' })} onNext={() => game.send({ type: 'next' })}
      onSkip={() => game.send({ type: 'skip' })} onReset={() => game.send({ type: 'resetStats' })}
      onLabels={() => change({ showLabels: !settings.showLabels })}
      onQuit={() => { if (window.confirm(t.quit + '?')) setChallenge(null); }}
      onFilters={page === 'practice' ? () => open('filters') : undefined}/>;
  }

  return <>
    <header>
      <div className="bar">
        <button className="logo" onClick={() => navigate('practice')}>
          <img alt="" src={import.meta.env.BASE_URL + 'flag.svg'}/>Flag<span>Geo</span>
        </button>
        <nav>
          {(Object.keys(pages) as Page[]).map(key => {
            const Icon = pages[key];
            return <button key={key} aria-current={page === key ? 'page' : undefined} onClick={() => navigate(key)}>
              <Icon/>{t[key]}
            </button>;
          })}
        </nav>
        <div className="tools">
          <button className="icon" title={t.sound} aria-label={t.sound} aria-pressed={soundOn}
            onClick={() => { change({ soundOn: !soundOn }); if (!soundOn) play('pick', settings.volume); }}>
            {soundOn ? <Volume2/> : <VolumeX/>}
          </button>
          <button className="icon" title={t.settings} aria-label={t.settings} onClick={() => open('settings')}><Settings2/></button>
          <i/>
          <button title={t.language} aria-label={t.language} onClick={() => change({ language: lang === 'ru' ? 'en' : 'ru' })}>
            <Languages size={18}/>{lang.toUpperCase()}
          </button>
        </div>
      </div>
    </header>
    {error && <div role="alert">{t.unavailable}</div>}
    {content()}
    {modal === 'settings' && <Modal lang={lang} title={t.settings} close={() => open(null)}>
      <Preferences value={settings} change={change}/>
    </Modal>}
    {modal === 'filters' && <FilterDialog lang={lang} value={difficulty} close={() => open(null)}
      change={difficulty => change({ difficulty })}/>}
  </>;
}

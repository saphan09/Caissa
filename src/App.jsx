import { useEffect, useState, lazy, Suspense } from 'react';
import { useRoute, Toasts, ConfirmHost } from './components/ui.jsx';
import { settings, progress, useStore, streakDays } from './lib/store.js';
import Home from './pages/Home.jsx';

const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const TrainingHub = lazy(() => import('./pages/TrainingHub.jsx'));
const Play = lazy(() => import('./pages/Play.jsx'));
const Games = lazy(() => import('./pages/Games.jsx'));
const ImportPage = lazy(() => import('./pages/Import.jsx'));
const GameAnalysis = lazy(() => import('./pages/GameAnalysis.jsx'));
const AnalysisBoard = lazy(() => import('./pages/AnalysisBoard.jsx'));
const Academy = lazy(() => import('./pages/Academy.jsx'));
const Course = lazy(() => import('./pages/Course.jsx'));
const Trainer = lazy(() => import('./pages/Trainer.jsx'));
const Tactics = lazy(() => import('./pages/Tactics.jsx'));
const Coach = lazy(() => import('./pages/Coach.jsx'));
const Customizer = lazy(() => import('./pages/Customizer.jsx'));
const SettingsPage = lazy(() => import('./pages/Settings.jsx'));

/** The five tabs of the bottom bar. `match` decides which tab lights up for a route. */
export const TABS = [
  { id: 'home', to: '/', icon: '🏠', label: 'Start', match: (p) => p === '/' },
  { id: 'training', to: '/training', icon: '🎯', label: 'Training', match: (p) => p === '/analyse' || /^\/(training|taktik|akademie|trainer|editor)/.test(p) },
  { id: 'coach', to: '/coach', icon: '🎓', label: 'Coach', match: (p) => p.startsWith('/coach') },
  { id: 'games', to: '/partien', icon: '🗂️', label: 'Partien', match: (p) => p.startsWith('/partien') || p.startsWith('/import') || /^\/analyse\/./.test(p) },
  { id: 'play', to: '/spielen', icon: '♟️', label: 'Spielen', match: (p) => p.startsWith('/spielen') },
];

const TITLES = {
  training: 'Training', coach: 'Coach', spielen: 'Spielen', partien: 'Meine Partien', import: 'Partien importieren',
  analyse: 'Analyse', editor: 'Stellung aufbauen', akademie: 'Eröffnungsakademie', trainer: 'Eröffnungstrainer',
  taktik: 'Taktiktraining', design: 'Design & Themes', einstellungen: 'Einstellungen',
};
/** Routes that sit "inside" a tab and get a back arrow in the header */
const isSubPage = (p) => p.length > 1 || ['import', 'analyse', 'editor', 'akademie', 'trainer', 'taktik', 'design', 'einstellungen'].includes(p[0]);

export default function App() {
  const route = useRoute();
  const s = useStore(settings);
  const [menu, setMenu] = useState(false);

  useEffect(() => { document.documentElement.dataset.theme = s.uiTheme; }, [s.uiTheme]);
  useEffect(() => { setMenu(false); window.scrollTo(0, 0); }, [route.path]);

  const p = route.parts;
  let page;
  switch (p[0]) {
    case undefined: page = <Home />; break;
    case 'training': page = <TrainingHub />; break;
    case 'coach': page = <CoachSection sub={p[1]} />; break;
    case 'statistik': page = <CoachSection />; break;
    case 'spielen': page = <Play />; break;
    case 'partien': page = <Games />; break;
    case 'import': page = <ImportPage />; break;
    case 'analyse': page = p[1] ? <GameAnalysis id={decodeURIComponent(p[1])} /> : <AnalysisBoard query={route.query} />; break;
    case 'editor': page = <AnalysisBoard query={route.query} editor />; break;
    case 'akademie': page = p[1] ? <Course id={p[1]} step={p[2]} /> : <Academy />; break;
    case 'trainer': page = <Trainer courseId={p[1]} />; break;
    case 'taktik': page = <Tactics theme={route.query.get('thema')} startMode={route.query.get('modus')} />; break;
    case 'design': page = <Customizer />; break;
    case 'einstellungen': page = <SettingsPage />; break;
    default: page = <div className="empty"><div className="big">♟</div>Seite nicht gefunden. <a href="#/">Zur Startseite</a></div>;
  }
  const isDark = s.uiTheme !== 'ivory';
  const toggleTheme = () => settings.set(isDark ? { uiTheme: 'ivory', lastDarkTheme: s.uiTheme } : { uiTheme: s.lastDarkTheme || 'graphite' });
  const home = route.path === '/';

  return (
    <div className="app">
      <header className="topbar">
        {home ? <StatsBar /> : (
          <div className="topbar-left">
            {isSubPage(p) && <button className="icon-btn" onClick={() => (history.length > 1 ? history.back() : (window.location.hash = '#/'))} aria-label="Zurück">‹</button>}
            <div className="topbar-title">{TITLES[p[0]] || 'CAISSA'}</div>
          </div>
        )}
        <div className="topbar-right">
          <button className="icon-btn" onClick={toggleTheme} aria-label={isDark ? 'Heller Modus' : 'Dunkler Modus'} title={isDark ? 'Heller Modus' : 'Dunkler Modus'}>{isDark ? '☀' : '☾'}</button>
          <button className="avatar-btn" onClick={() => setMenu(true)} aria-label="Profil und Einstellungen">♛</button>
        </div>
      </header>

      <main className="content" key={route.path}>
        <Suspense fallback={<div className="empty">Lädt …</div>}>{page}</Suspense>
      </main>

      <nav className="tabbar" aria-label="Hauptnavigation">
        {TABS.map((t) => {
          const on = t.match(route.path);
          return (
            <a key={t.id} href={'#' + t.to} className={`tab-item ${on ? 'active' : ''}`} aria-current={on ? 'page' : undefined}>
              <span className="tab-icon" aria-hidden="true">{t.icon}</span>
              <span className="tab-label">{t.label}</span>
            </a>
          );
        })}
      </nav>

      {menu && <ProfileSheet onClose={() => setMenu(false)} name={s.displayName} />}
      <Toasts />
      <ConfirmHost />
    </div>
  );
}

/** Header on the start page: Elo, streak, tactic rating */
function StatsBar() {
  const prog = useStore(progress);
  const streak = streakDays(prog.activity);
  return (
    <div className="statsbar">
      <a href="#/coach" className="stat-chip" title="Taktik-Rating"><span className="dot" />{Math.round(prog.tactics.rating)}</a>
      <a href="#/training" className="stat-chip" title="Serie in Tagen">🔥 {streak}</a>
      <a href="#/taktik" className="stat-chip" title="Gelöste Aufgaben">🧩 {prog.tactics.solved}</a>
    </div>
  );
}

function ProfileSheet({ onClose, name }) {
  return (
    <div className="sheet-back" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Profil">
        <div className="sheet-grip" />
        <div className="row" style={{ gap: 12, marginBottom: 12 }}>
          <div className="avatar-btn big">♛</div>
          <div><div style={{ fontWeight: 700, fontSize: 18 }}>{name}</div><div className="small muted">CAISSA · Daten bleiben auf diesem Gerät</div></div>
        </div>
        <div className="stack" style={{ gap: 10 }}>
          <a className="tile row-tile" href="#/design"><span className="tile-emoji sm">🎨</span><div><strong>Design & Themes</strong><div className="small muted">Brett, Figuren, Farben</div></div></a>
          <a className="tile row-tile" href="#/einstellungen"><span className="tile-emoji sm">⚙️</span><div><strong>Einstellungen</strong><div className="small muted">Name, Chess.com, Daten sichern</div></div></a>
          <a className="tile row-tile" href="#/import"><span className="tile-emoji sm">📥</span><div><strong>Partien importieren</strong><div className="small muted">Chess.com oder PGN</div></div></a>
        </div>
        <div className="small faint" style={{ marginTop: 14 }}>Engine: Stockfish 19 (lokal im Browser)</div>
      </div>
    </div>
  );
}

/** Coach tab: pill switcher between the statistics overview and the personal trainer */
function CoachSection({ sub }) {
  const plan = sub === 'plan';
  return (
    <div className="stack-16">
      <div className="pill-row">
        <a href="#/coach" className={`pill ${!plan ? 'active' : ''}`}><span>📊</span>Übersicht</a>
        <a href="#/coach/plan" className={`pill ${plan ? 'active' : ''}`}><span>🎓</span>Trainingsplan</a>
        <a href="#/partien" className="pill"><span>🗂️</span>Partien</a>
      </div>
      {plan ? <Coach /> : <Dashboard />}
    </div>
  );
}

import { useEffect, useState, lazy, Suspense } from 'react';
import { useRoute, Toasts, ConfirmHost } from './components/ui.jsx';
import { settings, useStore } from './lib/store.js';
import Dashboard from './pages/Dashboard.jsx';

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

const NAV = [
  { section: 'Übersicht' },
  { to: '/', icon: '◈', label: 'Dashboard' },
  { to: '/coach', icon: '♚', label: 'Mein Trainer' },
  { section: 'Spielen & Analysieren' },
  { to: '/spielen', icon: '♞', label: 'Spielen' },
  { to: '/partien', icon: '☰', label: 'Meine Partien' },
  { to: '/import', icon: '⇪', label: 'Import' },
  { to: '/analyse', icon: '⌕', label: 'Analysebrett' },
  { section: 'Lernen' },
  { to: '/akademie', icon: '♗', label: 'Eröffnungsakademie' },
  { to: '/trainer', icon: '↻', label: 'Eröffnungstrainer' },
  { to: '/taktik', icon: '⚡', label: 'Taktiktraining' },
  { section: 'Persönlich' },
  { to: '/design', icon: '◐', label: 'Design & Themes' },
  { to: '/einstellungen', icon: '⚙', label: 'Einstellungen' },
];

const TITLES = { '': 'Dashboard', coach: 'Mein persönlicher Trainer', spielen: 'Spielen', partien: 'Meine Partien', import: 'Partien importieren', analyse: 'Analyse', akademie: 'Eröffnungsakademie', trainer: 'Eröffnungstrainer', taktik: 'Taktiktraining', design: 'Design & Themes', einstellungen: 'Einstellungen' };

export default function App() {
  const route = useRoute();
  const s = useStore(settings);
  const [open, setOpen] = useState(false);

  useEffect(() => { document.documentElement.dataset.theme = s.uiTheme; }, [s.uiTheme]);
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [route.path]);

  const p = route.parts;
  let page;
  switch (p[0]) {
    case undefined: page = <Dashboard />; break;
    case 'coach': page = <Coach />; break;
    case 'spielen': page = <Play />; break;
    case 'partien': page = <Games />; break;
    case 'import': page = <ImportPage />; break;
    case 'analyse': page = p[1] ? <GameAnalysis id={decodeURIComponent(p[1])} /> : <AnalysisBoard query={route.query} />; break;
    case 'editor': page = <AnalysisBoard query={route.query} editor />; break;
    case 'akademie': page = p[1] ? <Course id={p[1]} step={p[2]} /> : <Academy />; break;
    case 'trainer': page = <Trainer courseId={p[1]} />; break;
    case 'taktik': page = <Tactics theme={route.query.get('thema')} />; break;
    case 'design': page = <Customizer />; break;
    case 'einstellungen': page = <SettingsPage />; break;
    default: page = <div className="empty"><div className="big">♟</div>Seite nicht gefunden. <a href="#/">Zum Dashboard</a></div>;
  }
  const active = (to) => (to === '/' ? route.path === '/' : to === '/analyse' ? route.path === '/analyse' || route.path.startsWith('/editor') : to === '/partien' ? route.path.startsWith('/partien') || /^\/analyse\/./.test(route.path) : route.path.startsWith(to));
  const isDark = s.uiTheme !== 'ivory';

  return (
    <div className="app">
      {open && <div className="sidebar-scrim" onClick={() => setOpen(false)} />}
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <a href="#/" className="logo" style={{ textDecoration: 'none' }}>
          <div className="logo-mark">♛</div>
          <div>
            <div className="logo-text">CAISSA</div>
            <div className="logo-sub">Premium Chess</div>
          </div>
        </a>
        {NAV.map((n, i) => (n.section ? <div key={i} className="nav-section">{n.section}</div> : (
          <a key={n.to} href={'#' + n.to} className={`nav-link ${active(n.to) ? 'active' : ''}`}>
            <span className="nav-icon">{n.icon}</span>{n.label}
          </a>
        )))}
        <div className="sidebar-foot">Engine: Stockfish 19 (lokal im Browser)<br />Daten bleiben auf diesem Gerät.</div>
      </aside>
      <main className="main">
        <div className="topbar">
          <button className="btn icon ghost burger" onClick={() => setOpen(true)} aria-label="Menü">☰</button>
          <div className="topbar-title">{TITLES[p[0] || ''] || 'CAISSA'}</div>
          <button
            className="btn sm ghost"
            title={isDark ? 'Heller Modus' : 'Dunkler Modus'}
            onClick={() => settings.set(isDark ? { uiTheme: 'ivory', lastDarkTheme: s.uiTheme } : { uiTheme: s.lastDarkTheme || 'midnight' })}
          >
            {isDark ? '☀ Hell' : '☾ Dunkel'}
          </button>
        </div>
        <div className="content" key={route.path}>
          <Suspense fallback={<div className="empty">Lädt …</div>}>{page}</Suspense>
        </div>
      </main>
      <Toasts />
      <ConfirmHost />
    </div>
  );
}

import { useEffect, useState, lazy, Suspense } from 'react';
import { ChevronLeft, House, Puzzle, TrendingUp, LayoutList, Swords, Sun, Moon, CircleUser, Palette, Settings, Download } from 'lucide-react';
import { useRoute, Toasts, ConfirmHost } from './components/ui.jsx';
import { useDocked, Empty } from './components/layout.jsx';
import { settings, useStore } from './lib/store.js';
import Home from './pages/Home.jsx';

const TrainingHub = lazy(() => import('./pages/TrainingHub.jsx'));
const Endgames = lazy(() => import('./pages/Endgames.jsx'));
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
  { to: '/', icon: House, label: 'Start', match: (p) => p === '/' },
  { to: '/training', icon: Puzzle, label: 'Training', match: (p) => p === '/analyse' || /^\/(training|taktik|akademie|trainer|editor|endspiele)/.test(p) },
  { to: '/coach', icon: TrendingUp, label: 'Coach', match: (p) => /^\/(coach|statistik)/.test(p) },
  { to: '/partien', icon: LayoutList, label: 'Partien', match: (p) => /^\/(partien|import|analyse\/.)/.test(p) },
  { to: '/spielen', icon: Swords, label: 'Spielen', match: (p) => p.startsWith('/spielen') },
];

/** Pages below a tab: title in the header and where the back arrow leads if there is no history */
const SUB = {
  import: ['Partien holen', '/partien'], analyse: ['Analyse', '/training'], editor: ['Stellung aufbauen', '/training'],
  akademie: ['Eröffnungen', '/training'], trainer: ['Eröffnungstrainer', '/training'], taktik: ['Taktik', '/training'],
  endspiele: ['Endspiele', '/training'], design: ['Design', '/'], einstellungen: ['Einstellungen', '/'],
};

export default function App() {
  const route = useRoute();
  const s = useStore(settings);
  const docked = useDocked();
  const [menu, setMenu] = useState(false);

  useEffect(() => { document.documentElement.dataset.theme = s.uiTheme; }, [s.uiTheme]);
  useEffect(() => { setMenu(false); window.scrollTo(0, 0); }, [route.path]);

  const p = route.parts;
  let page;
  switch (p[0]) {
    case undefined: page = <Home />; break;
    case 'training': page = <TrainingHub />; break;
    case 'endspiele': page = <Endgames />; break;
    case 'coach': page = <Coach tab={p[1]} />; break;
    case 'statistik': page = <Coach />; break;
    case 'spielen': page = <Play />; break;
    case 'partien': page = <Games />; break;
    case 'import': page = <ImportPage />; break;
    case 'analyse': page = p[1] ? <GameAnalysis id={decodeURIComponent(p[1])} startPly={+route.query.get('zug') || 0} /> : <AnalysisBoard query={route.query} />; break;
    case 'editor': page = <AnalysisBoard query={route.query} editor />; break;
    case 'akademie': page = p[1] ? <Course id={p[1]} step={p[2]} /> : <Academy />; break;
    case 'trainer': page = <Trainer courseId={p[1]} />; break;
    case 'taktik': page = <Tactics key={route.query.toString()} theme={route.query.get('thema')} startMode={route.query.get('modus')} puzzleId={route.query.get('aufgabe')} />; break;
    case 'design': page = <Customizer />; break;
    case 'einstellungen': page = <SettingsPage />; break;
    default: page = <Empty title="Diese Seite gibt es nicht"><a href="#/">Zur Startseite</a></Empty>;
  }
  const isDark = s.uiTheme !== 'ivory';
  const toggleTheme = () => settings.set(isDark ? { uiTheme: 'ivory', lastDarkTheme: s.uiTheme } : { uiTheme: s.lastDarkTheme || 'club' });
  const sub = SUB[p[0]];
  const goBack = () => { if (history.length > 1) history.back(); else window.location.hash = '#' + (sub?.[1] || '/'); };

  return (
    <div className={`app ${docked ? 'is-docked' : ''}`}>
      <header className="topbar">
        {sub || docked
          ? <button className="back-btn" onClick={goBack}><ChevronLeft size={24} aria-hidden="true" /><span>{sub?.[0] || 'Partie'}</span></button>
          : <a className="brand" href="#/">CAISSA</a>}
        <div className="topbar-right">
          <button className="icon-btn" onClick={toggleTheme} aria-label={isDark ? 'Heller Modus' : 'Dunkler Modus'}>{isDark ? <Sun size={21} /> : <Moon size={21} />}</button>
          <button className="icon-btn" onClick={() => setMenu(true)} aria-label="Profil und Einstellungen"><CircleUser size={23} /></button>
        </div>
      </header>

      <main className="content" key={route.path}>
        <Suspense fallback={<div className="loading">Lädt …</div>}>{page}</Suspense>
      </main>

      <nav className="tabbar" aria-label="Hauptnavigation">
        {TABS.map(({ to, icon: Icon, label, match }) => {
          const on = match(route.path);
          return (
            <a key={to} href={'#' + to} className={`tab-item ${on ? 'active' : ''}`} aria-current={on ? 'page' : undefined}>
              <Icon size={23} strokeWidth={on ? 2.3 : 1.9} aria-hidden="true" /><span>{label}</span>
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

function ProfileSheet({ onClose, name }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  const items = [
    ['#/design', Palette, 'Design', 'Brett, Figuren und Farben'],
    ['#/einstellungen', Settings, 'Einstellungen', 'Name, Tagesziel, Daten sichern'],
    ['#/import', Download, 'Partien holen', 'Von Chess.com oder als PGN'],
  ];
  return (
    <div className="sheet-back" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Profil">
        <h2>{name}</h2>
        <p className="muted">Deine Daten liegen nur auf diesem Gerät.</p>
        {items.map(([href, Icon, title, text]) => (
          <a key={href} className="link-row" href={href}>
            <Icon size={24} aria-hidden="true" />
            <span className="link-row-main"><strong>{title}</strong><span className="link-row-text">{text}</span></span>
          </a>
        ))}
        <button className="btn wide" onClick={onClose}>Schließen</button>
      </div>
    </div>
  );
}

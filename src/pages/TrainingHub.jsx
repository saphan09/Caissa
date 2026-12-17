import { progress, useStore } from '../lib/store.js';
import { COURSES, STEP_KEYS, courseLines } from '../data/openings/index.js';
import { dueCount } from '../lib/srs.js';
import { ENDGAMES } from '../data/endgames.js';

const DAY = 86400000;
function since(t) {
  if (!t) return null;
  const d = Math.floor((Date.now() - t) / DAY);
  return d <= 0 ? 'Heute trainiert' : d === 1 ? 'Gestern trainiert' : `Vor ${d} Tagen trainiert`;
}

/** Training tab: all practice modes as cards, grouped like a menu. */
export default function TrainingHub() {
  const prog = useStore(progress);
  const t = prog.tactics;
  const today = prog.activity[new Date().toISOString().slice(0, 10)] || 0;
  const goal = prog.dailyGoal || 5;
  const lastTactic = t.history.at(-1)?.t;
  const started = COURSES.filter((c) => Object.keys(prog.openings[c.id]?.steps || {}).length).length;
  const finished = COURSES.filter((c) => STEP_KEYS.every((k) => prog.openings[c.id]?.steps?.[k])).length;
  const trainerEntries = Object.values(prog.trainer);
  const lastTrainer = Math.max(0, ...trainerEntries.map((e) => e.last || 0));
  const due = dueCount(COURSES.flatMap((c) => courseLines(c).map((l) => l.key)));
  const egPlayed = prog.playHistory.filter((h) => h.endgame);
  const lastEg = egPlayed.at(-1)?.t;

  return (
    <div className="stack-24">
      <a className="tile row-tile wide" href="#/analyse">
        <span className="tile-emoji">♟️</span>
        <div><div className="tile-title">Analysebrett</div><div className="tile-sub">Stellung frei analysieren oder mit Stockfish prüfen.</div></div>
      </a>

      <Section icon="🧩" title="Taktik" />
      <div className="tile-grid">
        <Tile icon="📅" title="Tagesziel" sub={`${goal} Aufgaben jeden Tag`} status={today >= goal ? { ok: true, text: 'Heute geschafft' } : { text: `${Math.min(today, goal)} / ${goal} heute` }} href="#/taktik" />
        <Tile icon="🎯" title="Taktiktraining" sub="Aufgaben auf deinem Niveau" status={lastTactic ? { ok: true, text: `Rating ${Math.round(t.rating)}` } : null} href="#/taktik" />
        <Tile icon="⏱️" title="Puzzle-Rush" sub="3 Minuten, 3 Leben" status={null} href="#/taktik?modus=rush" />
        <Tile icon="🛡️" title="Verteidigung" sub="Drohungen rechtzeitig sehen" status={null} href="#/taktik?thema=defense" />
      </div>

      <Section icon="📖" title="Eröffnungen" />
      <div className="tile-grid">
        <Tile icon="🏛️" title="Eröffnungsakademie" sub="10 Eröffnungen, Schritt für Schritt" status={started ? { ok: true, text: `${finished} / ${COURSES.length} fertig` } : null} href="#/akademie" />
        <Tile icon="🔁" title="Eröffnungstrainer" sub="Varianten auswendig spielen" status={lastTrainer ? { ok: true, text: since(lastTrainer) } : null} badge={due && trainerEntries.length ? `${due} fällig` : null} href="#/trainer" />
      </div>

      <Section icon="👑" title="Endspiele" />
      <div className="tile-grid">
        <Tile icon="🏁" title="Endspiel-Übungen" sub={`${ENDGAMES.length} Grundstellungen gegen Stockfish`} status={lastEg ? { ok: true, text: since(lastEg) } : null} href="#/spielen?endspiel=kq-k" />
        <Tile icon="♜" title="Turmendspiele" sub="Lucena und Philidor" status={null} href="#/spielen?endspiel=lucena" />
      </div>

      <Section icon="🔧" title="Werkzeuge" />
      <div className="tile-grid">
        <Tile icon="🧱" title="Stellung aufbauen" sub="Editor mit FEN und Validierung" status={null} hideStatus href="#/editor" />
        <Tile icon="📥" title="Partien importieren" sub="Chess.com oder PGN" status={null} hideStatus href="#/import" />
      </div>
    </div>
  );
}

function Section({ icon, title }) {
  return <div className="section-title"><span aria-hidden="true">{icon}</span>{title}</div>;
}

function Tile({ icon, title, sub, status, href, badge, hideStatus }) {
  return (
    <a className="tile card-tile" href={href}>
      {badge && <span className="tile-badge">{badge}</span>}
      <span className="tile-emoji">{icon}</span>
      <div className="tile-title">{title}</div>
      <div className="tile-sub">{sub}</div>
      {!hideStatus && (
        <div className={`tile-status ${status?.ok ? 'ok' : ''}`}>
          <span className="status-dot">{status?.ok ? '✓' : ''}</span>{status ? status.text : 'Nicht begonnen'}
        </div>
      )}
    </a>
  );
}

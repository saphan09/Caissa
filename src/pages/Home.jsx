import { useMemo } from 'react';
import { Chess } from 'chess.js';
import { useGames } from '../lib/useGames.js';
import { computeStats, recommendations, myColorOf } from '../lib/coach.js';
import { progress, settings, currentGame, useStore, streakDays, dayKey, tacticsToday } from '../lib/store.js';
import { COURSES, STEP_KEYS, STEP_LABELS, courseLines } from '../data/openings/index.js';
import { dueCount } from '../lib/srs.js';
import { fmtSan } from '../lib/notation.js';
import { uciToObj } from '../lib/chessutil.js';
import { pickPuzzle } from '../lib/puzzles.js';
import { MiniBoard } from '../components/ui.jsx';
import { Section, LinkRow, PieceTile } from '../components/layout.jsx';

/** Start: one live puzzle to begin with, then what the coach noticed, the week, and what is open today. */
export default function Home() {
  const games = useGames();
  const prog = useStore(progress);
  const s = useStore(settings);
  const running = useStore(currentGame, (x) => x.game);
  const st = useMemo(() => computeStats(games || []), [games, s.myNames, s.chesscomUser]);
  const recs = useMemo(() => recommendations(st, prog.tactics), [st, prog.tactics]);

  const due = dueCount(COURSES.flatMap((c) => courseLines(c).map((l) => l.key)));
  const unanalysed = (games || []).filter((g) => !g.analysis).length;
  const last = COURSES.map((c) => ({ c, o: prog.openings[c.id] })).filter((x) => x.o?.lastVisited).sort((a, b) => b.o.lastVisited - a.o.lastVisited)[0];
  const nextStep = last && STEP_KEYS.find((k) => !last.o.steps?.[k]);

  return (
    <div className="home">
      <PuzzleHero tactics={prog.tactics} goal={prog.dailyGoal || 5} />
      <div className="home-side">
        {running && (
          <div className="rows"><LinkRow piece={running.cfg.color === 'w' ? 'wK' : 'bK'} title="Laufende Partie fortsetzen" text={`Gegen Stockfish Stufe ${running.cfg.level}, ${Math.ceil(running.sans.length / 2)}. Zug`} href="#/spielen" /></div>
        )}
        {games && <CoachNote games={games} rec={recs[0]} />}
        <Week activity={prog.activity} goal={prog.dailyGoal || 5} />
        <Section title="Als Nächstes">
          <div className="rows">
            {due > 0 && <LinkRow piece="wB" title="Eröffnungen wiederholen" text={`${due} ${due === 1 ? 'Variante ist' : 'Varianten sind'} heute fällig`} href="#/trainer" />}
            {nextStep
              ? <LinkRow piece="wP" title={last.c.name} text={`Weiter mit: ${STEP_LABELS[nextStep]}`} href={`#/akademie/${last.c.id}/${nextStep}`} progress={(Object.keys(last.o.steps || {}).length / STEP_KEYS.length) * 100} />
              : <LinkRow piece="wP" title="Eine Eröffnung lernen" text="10 Kurse, Zug für Zug am Brett" href="#/akademie" />}
            {unanalysed > 0
              ? <LinkRow piece="bR" title="Partien auswerten" text={`${unanalysed} ${unanalysed === 1 ? 'Partie ist' : 'Partien sind'} noch nicht analysiert`} href="#/partien" />
              : <LinkRow piece="bR" title={games?.length ? 'Neue Partien holen' : 'Deine Partien holen'} text="Von Chess.com oder als PGN" href="#/import" />}
            <LinkRow piece="bQ" title="Gegen Stockfish spielen" text="10 Stufen, mit oder ohne Uhr" href="#/spielen" />
          </div>
        </Section>
      </div>
    </div>
  );
}

function PuzzleHero({ tactics, goal }) {
  // keep the same puzzle until it has been played, then offer the next one
  const puzzle = useMemo(() => pickPuzzle(tactics.rating, null, tactics.seen, null, 1), [tactics.rating, tactics.seen]);
  const pos = useMemo(() => new Chess(puzzle.fen).move(uciToObj(puzzle.moves[0])).after, [puzzle]);
  const side = pos.split(' ')[1];
  const done = tacticsToday(tactics);
  return (
    <a className="puzzle-hero" href={`#/taktik?aufgabe=${puzzle.id}`}>
      <MiniBoard fen={pos} orientation={side === 'w' ? 'white' : 'black'} />
      <div>
        <h1>{side === 'w' ? 'Weiß' : 'Schwarz'} am Zug. Findest du den besten Zug?</h1>
        <p>{done >= goal ? `Tagesziel geschafft: ${done} Aufgaben heute` : `${done} von ${goal} Aufgaben heute`} · dein Rating {Math.round(tactics.rating)}</p>
        <div className="goal-dots" aria-hidden="true">{Array.from({ length: Math.min(goal, 15) }, (_, i) => <span key={i} className={i < (done / goal) * Math.min(goal, 15) ? 'on' : ''} />)}</div>
      </div>
      <span className="btn primary big">Aufgabe lösen</span>
    </a>
  );
}

function CoachNote({ games, rec }) {
  const g = games.find((x) => x.analysis && myColorOf(x));
  if (!g) {
    return rec ? <Section title="Dein Coach"><div className="rows"><LinkRow piece={rec.piece} title={rec.title} text={rec.text} href={rec.href} /></div></Section> : null;
  }
  const col = myColorOf(g);
  const opp = col === 'w' ? g.black : g.white;
  const mine = g.analysis.moves.filter((m) => m.color === col);
  const star = mine.find((m) => m.cls === 'brilliant') || mine.find((m) => m.cls === 'great');
  const worst = mine.filter((m) => m.cls === 'blunder' || m.cls === 'mistake').sort((a, b) => b.loss - a.loss)[0];
  const key = worst || star;
  const no = (m) => Math.floor(m.ply / 2) + 1;
  const acc = Math.round(g.analysis.summary[col].accuracy);
  const text = worst
    ? `Im ${no(worst)}. Zug war ${fmtSan(worst.san)} ein ${worst.cls === 'blunder' ? 'grober ' : ''}Fehler. Findest du den besseren Zug?`
    : star ? `Dein ${no(star)}. Zug ${fmtSan(star.san)} war ${star.cls === 'brilliant' ? 'brillant' : 'großartig'}.` : `Sauber gespielt, mit ${acc} % Genauigkeit.`;
  return (
    <Section title="Dein Coach" action="Auswertung" href="#/coach">
      <a className="board-card" href={`#/analyse/${encodeURIComponent(g.id)}${key ? `?zug=${key.ply + 1}` : ''}`}>
        <MiniBoard fen={key ? key.fenBefore : g.analysis.moves.at(-1).fenBefore} orientation={col === 'w' ? 'white' : 'black'} />
        <div><h3>Letzte Partie gegen {opp}</h3><p>{text}</p></div>
      </a>
    </Section>
  );
}

function Week({ activity, goal }) {
  const now = new Date();
  const streak = streakDays(activity);
  const days = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((name, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7) + i);
    const n = activity[dayKey(d)] || 0;
    return { name, d, n, today: dayKey(d) === dayKey(now), future: d > now };
  });
  return (
    <section className="section">
      <div className="section-head"><h2>Diese Woche</h2><span className="muted small">{streak ? `${streak} ${streak === 1 ? 'Tag' : 'Tage'} in Folge` : 'Heute neu starten'}</span></div>
      <div className="week">
        {days.map((x) => (
          <div key={x.name} className={`day ${x.n >= goal ? 'full' : x.n ? 'done' : ''} ${x.today ? 'today' : ''} ${x.future ? 'future' : ''}`} title={`${x.n} Übungen und Partien`}>
            <span>{x.name}</span><span className="day-sq">{x.d.getDate()}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

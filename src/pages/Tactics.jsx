import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import Board from '../components/Board.jsx';
import { LineChart, HBars, toast } from '../components/ui.jsx';
import { progress, useStore, bumpActivity } from '../lib/store.js';
import { uciToObj, THEME_DE } from '../lib/chessutil.js';
import { fmtSan, fmtLine } from '../lib/notation.js';
import { soundForMove, playSound } from '../lib/sound.js';
import { navigate } from '../components/ui.jsx';
import PUZZLES from '../data/puzzles.json';

export const TACTIC_THEMES = ['fork', 'pin', 'skewer', 'doubleAttack', 'discoveredAttack', 'mate', 'sacrifice', 'intermezzo', 'defense', 'hangingPiece', 'advantage'];

function themeCount(t) { return PUZZLES.filter((p) => p.themes.includes(t)).length; }

export function pickPuzzle(rating, theme, seen = {}, exclude) {
  let pool = theme ? PUZZLES.filter((p) => p.themes.includes(theme)) : PUZZLES;
  if (!pool.length) pool = PUZZLES;
  const fresh = pool.filter((p) => !seen[p.id] && p.id !== exclude);
  const candidates = (fresh.length ? fresh : pool.filter((p) => p.id !== exclude)).slice();
  candidates.sort((a, b) => Math.abs(a.rating - rating) - Math.abs(b.rating - rating));
  const top = candidates.slice(0, 8);
  return top[Math.floor(Math.random() * top.length)] || PUZZLES[0];
}

function updateRating(t, puzzle, ok) {
  const n = t.solved + t.failed;
  const k = n < 15 ? 48 : n < 50 ? 32 : 20;
  const exp = 1 / (1 + 10 ** ((puzzle.rating - t.rating) / 400));
  return Math.max(400, Math.min(3000, t.rating + k * ((ok ? 1 : 0) - exp)));
}

export default function Tactics({ theme: themeParam, startMode }) {
  const prog = useStore(progress);
  const t = prog.tactics;
  const [theme, setTheme] = useState(themeParam || null);
  const [mode, setMode] = useState(startMode === 'rush' ? 'rush' : 'adaptive'); // adaptive | rush
  const [puzzle, setPuzzle] = useState(() => (startMode === 'rush' ? pickPuzzle(800, null, {}) : pickPuzzle(t.rating, themeParam, t.seen)));
  const [rush, setRush] = useState(() => (startMode === 'rush' ? { score: 0, lives: 3, end: Date.now() + 180000 } : null)); // {score, lives, end}

  useEffect(() => { if (themeParam) { setTheme(themeParam); setPuzzle(pickPuzzle(t.rating, themeParam, t.seen)); } }, [themeParam]);

  const recent = t.history.slice(-10);
  const today = prog.activity[new Date().toISOString().slice(0, 10)] || 0;
  const themeStats = Object.entries(t.themeStats).map(([k, v]) => ({ label: THEME_DE[k] || k, value: Math.round((v.ok / v.n) * 100), n: v.n })).filter((x) => x.n >= 2).sort((a, b) => a.value - b.value);

  function next(excludeId) {
    const r = rush ? 800 + rush.score * 90 : progress.get().tactics.rating;
    setPuzzle(pickPuzzle(r, theme, progress.get().tactics.seen, excludeId));
  }

  function onResult(ok, timeMs, firstTry) {
    if (!firstTry) return;
    progress.set((s) => {
      const tt = s.tactics;
      const rating = rush ? tt.rating : updateRating(tt, puzzle, ok);
      const ts = { ...tt.themeStats };
      for (const th of puzzle.themes) { const v = ts[th] || { n: 0, ok: 0 }; ts[th] = { n: v.n + 1, ok: v.ok + (ok ? 1 : 0) }; }
      const streak = ok ? tt.streak + 1 : 0;
      return {
        tactics: {
          ...tt,
          rating,
          solved: tt.solved + (ok ? 1 : 0),
          failed: tt.failed + (ok ? 0 : 1),
          streak,
          bestStreak: Math.max(tt.bestStreak, streak),
          history: [...tt.history, { t: Date.now(), id: puzzle.id, ok, rating: Math.round(rating), time: timeMs, pr: puzzle.rating }].slice(-300),
          themeStats: ts,
          seen: { ...tt.seen, [puzzle.id]: Date.now() },
        },
      };
    });
    bumpActivity(1);
    if (rush) {
      setRush((r) => ({ ...r, score: r.score + (ok ? 1 : 0), lives: r.lives - (ok ? 0 : 1) }));
    }
  }

  const rushOver = rush && (rush.lives <= 0 || Date.now() > rush.end);

  return (
    <div className="board-layout">
      <div className="board-col">
        {rushOver ? (
          <div className="card empty" style={{ width: 'min(720px, 100%)' }}>
            <div className="big">⚡</div>
            <h2>Puzzle Rush beendet: {rush.score} gelöst</h2>
            <div className="row" style={{ justifyContent: 'center' }}>
              <button className="btn primary" onClick={() => { setRush({ score: 0, lives: 3, end: Date.now() + 180000 }); next(); }}>↻ Noch einmal</button>
              <button className="btn" onClick={() => { setRush(null); setMode('adaptive'); next(); }}>Zurück zum Training</button>
            </div>
          </div>
        ) : (
          <PuzzleBoard key={puzzle.id + (rush ? rush.score + rush.lives : '')} puzzle={puzzle} onResult={onResult} onNext={() => next(puzzle.id)} rush={!!rush} />
        )}
      </div>
      <div className="stack-16">
        <div className="card stack">
          <div className="row between">
            <h3 style={{ margin: 0 }}>Taktiktraining</h3>
            <div className="tabs">
              <button className={`tab ${mode === 'adaptive' ? 'active' : ''}`} onClick={() => { setMode('adaptive'); setRush(null); }}>Adaptiv</button>
              <button className={`tab ${mode === 'rush' ? 'active' : ''}`} onClick={() => { setMode('rush'); setRush({ score: 0, lives: 3, end: Date.now() + 180000 }); setTheme(null); setPuzzle(pickPuzzle(800, null, {})); }}>Rush 3 min</button>
            </div>
          </div>
          {rush ? <RushBar rush={rush} /> : (
            <div className="grid g3" style={{ gap: 12 }}>
              <div className="stat"><div className="stat-value gold">{Math.round(t.rating)}</div><div className="stat-label">Taktik-Rating</div></div>
              <div className="stat"><div className="stat-value">{Math.min(today, prog.dailyGoal)}/{prog.dailyGoal}</div><div className="stat-label">Tagesziel</div></div>
              <div className="stat"><div className="stat-value">{t.streak}</div><div className="stat-label">Serie</div></div>
            </div>
          )}
        </div>
        {!rush && (
          <div className="card stack">
            <strong className="small">Taktikmotiv wählen</strong>
            <div className="row">
              <button className={`btn sm ${!theme ? 'active' : ''}`} onClick={() => { setTheme(null); navigate('/taktik'); }}>Gemischt</button>
              {TACTIC_THEMES.map((th) => {
                const n = themeCount(th);
                return <button key={th} disabled={!n} className={`btn sm ${theme === th ? 'active' : ''}`} onClick={() => { setTheme(th); setPuzzle(pickPuzzle(t.rating, th, t.seen)); }}>{THEME_DE[th]} <span className="faint tiny">{n}</span></button>;
              })}
            </div>
            <div className="tiny faint">{PUZZLES.length} Aufgaben, mit Stockfish erzeugt und auf eindeutige Lösungen geprüft. Die Schwierigkeit passt sich deinem Rating an.</div>
          </div>
        )}
        <div className="card stack">
          <strong className="small">Genauigkeit der letzten 10 Aufgaben</strong>
          <div className="row" style={{ gap: 4 }}>
            {recent.map((h, i) => <div key={i} title={`${h.ok ? 'gelöst' : 'verfehlt'} · ${Math.round(h.time / 1000)} s`} style={{ flex: 1, height: 28, borderRadius: 6, background: h.ok ? 'var(--good)' : 'var(--bad)', opacity: 0.85 }} />)}
            {!recent.length && <span className="small muted">Noch keine Aufgaben gelöst.</span>}
          </div>
          {t.history.length > 1 && <LineChart points={t.history.slice(-40).map((h) => ({ y: h.rating }))} height={100} color="var(--cyan)" />}
        </div>
        {themeStats.length > 0 && (
          <div className="card stack">
            <strong className="small">Erfolgsquote nach Motiv</strong>
            <HBars items={themeStats.slice(0, 6)} max={100} format={(v) => `${v}%`} color="var(--gold)" />
          </div>
        )}
      </div>
    </div>
  );
}

function RushBar({ rush }) {
  const [, force] = useState(0);
  useEffect(() => { const i = setInterval(() => force((x) => x + 1), 250); return () => clearInterval(i); }, []);
  const left = Math.max(0, rush.end - Date.now());
  return (
    <div className="row between">
      <div className="stat"><div className="stat-value gold">{rush.score}</div><div className="stat-label">gelöst</div></div>
      <div className="stat"><div className="stat-value">{'❤'.repeat(Math.max(0, rush.lives))}{'♡'.repeat(Math.max(0, 3 - rush.lives))}</div><div className="stat-label">Leben</div></div>
      <div className="stat"><div className="stat-value mono">{Math.floor(left / 60000)}:{String(Math.floor((left % 60000) / 1000)).padStart(2, '0')}</div><div className="stat-label">Zeit</div></div>
    </div>
  );
}

function PuzzleBoard({ puzzle, onResult, onNext, rush }) {
  const [step, setStep] = useState(0); // number of moves of puzzle.moves already played
  const [status, setStatus] = useState('intro'); // intro | play | wrong | solved | failed
  const [firstTry, setFirstTry] = useState(true);
  const [hint, setHint] = useState(0);
  const start = useRef(Date.now());
  const reported = useRef(false);

  const c = new Chess(puzzle.fen);
  const played = [];
  for (let i = 0; i < step; i++) played.push(c.move(uciToObj(puzzle.moves[i])));
  const fen = c.fen();
  const player = new Chess(puzzle.fen).turn() === 'w' ? 'b' : 'w';
  const orientation = player === 'w' ? 'white' : 'black';
  const last = step ? [played[step - 1].from, played[step - 1].to] : undefined;

  useEffect(() => {
    const t = setTimeout(() => { soundForMove(new Chess(puzzle.fen).move(uciToObj(puzzle.moves[0]))); setStep(1); setStatus('play'); start.current = Date.now(); }, 700);
    return () => clearTimeout(t);
  }, [puzzle]);

  function report(ok) {
    if (reported.current) return;
    reported.current = true;
    onResult(ok, Date.now() - start.current, true);
  }

  function onMove(m) {
    if (status !== 'play' && status !== 'wrong') return false;
    const expected = puzzle.moves[step];
    const uci = m.from + m.to + (m.promotion || '');
    const cc = new Chess(fen);
    cc.move(m);
    const isMate = cc.isCheckmate();
    if (uci === expected || (isMate && step === puzzle.moves.length - 1)) {
      soundForMove(m);
      const ns = step + 1;
      if (ns >= puzzle.moves.length) {
        setStep(ns);
        setStatus('solved');
        playSound('success');
        if (firstTry) report(true);
        if (rush) setTimeout(onNext, 700);
        return true;
      }
      setStep(ns);
      setStatus('play');
      setTimeout(() => {
        const reply = new Chess(cc.fen()).move(uciToObj(puzzle.moves[ns]));
        soundForMove(reply);
        setStep(ns + 1);
      }, 450);
      return true;
    }
    playSound('error');
    if (firstTry) { report(false); setFirstTry(false); }
    if (rush) { setStatus('failed'); setTimeout(onNext, 900); return false; }
    setStatus('wrong');
    return false;
  }

  function showSolution() {
    if (firstTry) { report(false); setFirstTry(false); }
    setStatus('failed');
    let s = step;
    const iv = setInterval(() => {
      if (s >= puzzle.moves.length) { clearInterval(iv); return; }
      s++;
      setStep(s);
    }, 700);
  }

  const expected = puzzle.moves[step];
  const shapes = [];
  if (status === 'play' || status === 'wrong') {
    if (hint >= 1 && expected) shapes.push({ orig: expected.slice(0, 2), brush: 'yellow' });
    if (hint >= 2 && expected) shapes.push({ orig: expected.slice(0, 2), dest: expected.slice(2, 4), brush: 'green' });
  }
  const solutionSan = (() => { const cc = new Chess(puzzle.fen); return puzzle.moves.map((u) => cc.move(uciToObj(u)).san); })();
  const mateTheme = puzzle.themes.find((x) => /^mateIn\d/.test(x));
  const task = mateTheme ? `${player === 'w' ? 'Weiß' : 'Schwarz'} am Zug – Matt in ${mateTheme.slice(-1)}` : puzzle.themes.includes('defense') ? `${player === 'w' ? 'Weiß' : 'Schwarz'} am Zug – finde die einzige Verteidigung` : `${player === 'w' ? 'Weiß' : 'Schwarz'} am Zug – finde den besten Zug`;

  return (
    <>
      <div className="player-bar" style={{ justifyContent: 'space-between' }}>
        <strong>{task}</strong>
        <span className="badge">Aufgabe {puzzle.id} · {puzzle.rating}</span>
      </div>
      <Board fen={fen} orientation={orientation} lastMove={last} onMove={onMove} movable={status === 'play' || status === 'wrong' ? orientation : 'none'} shapes={shapes} />
      <div className="card tight stack">
        {status === 'intro' && <div className="small muted">Der Gegner zieht …</div>}
        {status === 'play' && <div className="small">Dein Zug. {step > 1 ? 'Richtig – weiter so!' : ''}</div>}
        {status === 'wrong' && <div className="notice bad small">Das ist nicht der beste Zug. Versuche es erneut (das Rating ist bereits gewertet).</div>}
        {status === 'solved' && (
          <div className="notice good small">
            <strong>Gelöst! </strong>{firstTry ? '' : '(nicht im ersten Versuch) '}Lösung: {fmtLine(solutionSan.slice(1), plyOf(puzzle.fen) + 1)}
            <div className="tiny" style={{ marginTop: 4 }}>Motiv: {puzzle.themes.map((x) => THEME_DE[x] || x).join(', ')}</div>
          </div>
        )}
        {status === 'failed' && <div className="notice bad small">Lösung: {fmtLine(solutionSan.slice(1), plyOf(puzzle.fen) + 1)} · Motiv: {puzzle.themes.map((x) => THEME_DE[x] || x).join(', ')}</div>}
        {!rush && (
          <div className="row">
            {(status === 'play' || status === 'wrong') && <button className="btn sm" onClick={() => { setHint(hint + 1); if (firstTry && hint >= 1) { report(false); setFirstTry(false); } }}>💡 Tipp {hint >= 1 ? '(Pfeil)' : ''}</button>}
            {(status === 'play' || status === 'wrong') && <button className="btn sm" onClick={showSolution}>Lösung zeigen</button>}
            {(status === 'solved' || status === 'failed') && <button className="btn sm primary" onClick={onNext}>Nächste Aufgabe →</button>}
            {(status === 'solved' || status === 'failed') && <button className="btn sm" onClick={() => navigate(`/analyse?fen=${encodeURIComponent(new Chess(puzzle.fen).move(uciToObj(puzzle.moves[0])).after)}`)}>⌕ Analysieren</button>}
          </div>
        )}
      </div>
    </>
  );
}

function plyOf(fen) { const p = fen.split(' '); return (+p[5] - 1) * 2 + (p[1] === 'b' ? 1 : 0); }

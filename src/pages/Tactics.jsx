import { useEffect, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { Lightbulb, Eye, ArrowRight, Heart, Search, RotateCcw } from 'lucide-react';
import Board from '../components/Board.jsx';
import { LineChart, HBars, navigate } from '../components/ui.jsx';
import { Stage, Segments, Section, Figure, Empty } from '../components/layout.jsx';
import { progress, useStore, bumpActivity, tacticsToday } from '../lib/store.js';
import { uciToObj, THEME_DE } from '../lib/chessutil.js';
import { fmtLine } from '../lib/notation.js';
import { soundForMove, playSound } from '../lib/sound.js';
import { pickPuzzle, nextRating, puzzleById, themeCount, TACTIC_THEMES, PUZZLE_COUNT } from '../lib/puzzles.js';

const RUSH_MS = 180000;
const newRush = () => ({ score: 0, lives: 3, end: Date.now() + RUSH_MS });

export default function Tactics({ theme: themeParam, startMode, puzzleId }) {
  const prog = useStore(progress);
  const t = prog.tactics;
  const [theme, setTheme] = useState(themeParam || null);
  const [rush, setRush] = useState(() => (startMode === 'rush' ? newRush() : null)); // {score, lives, end}
  const [puzzle, setPuzzle] = useState(() => (startMode === 'rush' ? pickPuzzle(800, null) : puzzleById(puzzleId) || pickPuzzle(t.rating, themeParam, t.seen)));
  const [round, setRound] = useState(0); // new key per puzzle, so a result never restarts the board
  const [timeUp, setTimeUp] = useState(false);

  useEffect(() => { if (themeParam && themeParam !== theme) choose(themeParam); }, [themeParam]);
  useEffect(() => {
    setTimeUp(false);
    if (!rush) return undefined;
    const id = setTimeout(() => setTimeUp(true), rush.end - Date.now());
    return () => clearTimeout(id);
  }, [rush?.end]);

  function show(p) { setPuzzle(p); setRound((r) => r + 1); }
  function next() {
    const score = rushRef.current ? 800 + rushRef.current.score * 90 : null;
    const now = progress.get().tactics;
    show(pickPuzzle(score ?? now.rating, rushRef.current ? null : theme, now.seen, puzzle.id));
  }
  function choose(th) { setTheme(th); show(pickPuzzle(t.rating, th, t.seen, puzzle.id)); }
  function startRush() { setTheme(null); setRush(newRush()); show(pickPuzzle(800, null, {}, puzzle.id)); }
  const rushRef = useRef(rush);
  rushRef.current = rush;

  function onResult(ok, timeMs) {
    progress.set((s) => {
      const tt = s.tactics;
      const rating = rush ? tt.rating : nextRating(tt, puzzle, ok);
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
    if (rush) setRush((r) => r && { ...r, score: r.score + (ok ? 1 : 0), lives: r.lives - (ok ? 0 : 1) });
  }

  if (rush && (rush.lives <= 0 || timeUp)) {
    return (
      <Empty piece="wN" title={`${rush.score} ${rush.score === 1 ? 'Aufgabe' : 'Aufgaben'} im Rush gelöst`}>
        <p>{rush.lives <= 0 ? 'Drei Fehler, die Runde ist vorbei.' : 'Die drei Minuten sind um.'}</p>
        <div className="row" style={{ justifyContent: 'center', marginTop: 18 }}>
          <button className="btn primary" onClick={startRush}><RotateCcw size={18} /> Noch einmal</button>
          <button className="btn" onClick={() => { setRush(null); rushRef.current = null; next(); }}>Zum normalen Training</button>
        </div>
      </Empty>
    );
  }

  const today = tacticsToday(t);
  const recent = t.history.slice(-10);
  const themeStats = Object.entries(t.themeStats).filter(([k, v]) => TACTIC_THEMES.includes(k) && v.n >= 2).map(([k, v]) => ({ label: THEME_DE[k] || k, value: Math.round((v.ok / v.n) * 100) })).sort((a, b) => a.value - b.value);

  return (
    <PuzzleBoard key={round} puzzle={puzzle} onResult={onResult} onNext={next} rush={rush}>
      <Segments label="Modus" items={[['normal', 'Training'], ['rush', 'Rush 3 min']]} value={rush ? 'rush' : 'normal'} onChange={(m) => { if (m === 'rush') { if (!rush) startRush(); } else if (rush) { setRush(null); rushRef.current = null; next(); } }} />
      {!rush && (
        <>
          <div className="card"><div className="figures">
            <Figure value={Math.round(t.rating)} label="Rating" />
            <Figure value={`${today}/${prog.dailyGoal}`} label="Heute" />
            <Figure value={t.streak} label="Serie" />
          </div></div>
          <Section title="Motiv">
            <div className="motifs">
              <button className={`motif ${!theme ? 'active' : ''}`} onClick={() => choose(null)}><strong>Gemischt</strong><span>{PUZZLE_COUNT} Aufgaben</span></button>
              {TACTIC_THEMES.filter(themeCount).map((th) => (
                <button key={th} className={`motif ${theme === th ? 'active' : ''}`} onClick={() => choose(th)}><strong>{THEME_DE[th]}</strong><span>{themeCount(th)} Aufgaben</span></button>
              ))}
            </div>
          </Section>
          {recent.length > 0 && (
            <Section title="Dein Verlauf">
              <div className="card stack">
                <div className="muted small">Letzte {recent.length} Aufgaben: {recent.filter((h) => h.ok).length} auf Anhieb gelöst</div>
                <div className="bar3">{recent.map((h, i) => <div key={i} style={{ flex: 1, background: h.ok ? 'var(--good)' : 'var(--bad)' }} />)}</div>
                {t.history.length > 1 && <LineChart points={t.history.slice(-40).map((h) => ({ y: h.rating }))} height={170} yLabel="Taktik-Rating" />}
              </div>
            </Section>
          )}
          {themeStats.length > 0 && <Section title="Erfolgsquote nach Motiv"><div className="card"><HBars items={themeStats.slice(0, 6)} max={100} format={(v) => `${v} %`} /></div></Section>}
        </>
      )}
    </PuzzleBoard>
  );
}

function RushBar({ rush }) {
  const [, force] = useState(0);
  useEffect(() => { const i = setInterval(() => force((x) => x + 1), 250); return () => clearInterval(i); }, []);
  const left = Math.max(0, rush.end - Date.now());
  return (
    <div className="player-bar">
      <strong>{rush.score} gelöst</strong>
      <span className="row" style={{ gap: 3 }} aria-label={`${rush.lives} Leben`}>{[0, 1, 2].map((i) => <Heart key={i} size={18} fill={i < rush.lives ? 'var(--bad)' : 'none'} color="var(--bad)" />)}</span>
      <span className={`clock ${left < 20000 ? 'low' : ''}`}>{Math.floor(left / 60000)}:{String(Math.floor((left % 60000) / 1000)).padStart(2, '0')}</span>
    </div>
  );
}

function PuzzleBoard({ puzzle, onResult, onNext, rush, children }) {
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
    onResult(ok, Date.now() - start.current);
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
    setHint(0);
    let s = step;
    const iv = setInterval(() => {
      if (s >= puzzle.moves.length) { clearInterval(iv); return; }
      s++;
      setStep(s);
    }, 700);
  }

  const expected = puzzle.moves[step];
  const active = status === 'play' || status === 'wrong';
  const over = status === 'solved' || status === 'failed';
  const shapes = [];
  if (active && expected) {
    if (hint === 1) shapes.push({ orig: expected.slice(0, 2), brush: 'yellow' });
    if (hint >= 2) shapes.push({ orig: expected.slice(0, 2), dest: expected.slice(2, 4), brush: 'green' });
  }
  const solutionSan = (() => { const cc = new Chess(puzzle.fen); return puzzle.moves.map((u) => cc.move(uciToObj(u)).san); })();
  const solution = fmtLine(solutionSan.slice(1), plyOf(puzzle.fen) + 1);
  const motifs = puzzle.themes.filter((x) => THEME_DE[x]).map((x) => THEME_DE[x]).join(', ');
  const mateTheme = puzzle.themes.find((x) => /^mateIn\d/.test(x));
  const who = player === 'w' ? 'Weiß' : 'Schwarz';
  const task = mateTheme ? `${who} setzt matt in ${mateTheme.slice(-1)}` : puzzle.themes.includes('defense') ? `${who} am Zug: nur ein Zug hält` : `${who} am Zug: finde den besten Zug`;
  const say = {
    intro: ['var(--text-3)', '…', 'Der Gegner zieht'],
    play: step > 1 ? ['#5a9a45', '✓', 'Richtig. Wie geht es weiter?'] : ['#8a6200', who[0], task],
    wrong: ['#c8483a', '✕', 'Nicht der beste Zug. Versuch es noch einmal.'],
    solved: ['#5a9a45', '✓', firstTry ? 'Gelöst!' : 'Gelöst, aber nicht im ersten Versuch'],
    failed: ['#c8483a', '✕', rush ? 'Leider falsch' : 'So wäre es gegangen'],
  }[status];

  return (
    <Stage
      dock
      bars={rush ? 104 : 60}
      board={<>
        {rush && <RushBar rush={rush} />}
        <div className="verdict" role="status"><span className="verdict-icon" style={{ background: say[0] }}>{say[1]}</span><strong>{say[2]}</strong><span className="verdict-eval" title="Schwierigkeit">{puzzle.rating}</span></div>
        <Board fen={fen} orientation={orientation} lastMove={last} onMove={onMove} movable={active ? orientation : 'none'} shapes={shapes} />
      </>}
      controls={rush ? null : over ? (
        <>
          <button className="btn" onClick={() => navigate(`/analyse?fen=${encodeURIComponent(new Chess(puzzle.fen).move(uciToObj(puzzle.moves[0])).after)}`)}><Search size={19} /> Analysieren</button>
          <button className="btn primary" onClick={onNext}>Nächste Aufgabe <ArrowRight size={20} /></button>
        </>
      ) : (
        <>
          <button className="btn" disabled={!active || hint >= 2} onClick={() => { setHint(hint + 1); if (firstTry && hint >= 1) { report(false); setFirstTry(false); } }}><Lightbulb size={19} /> {hint ? 'Zug zeigen' : 'Tipp'}</button>
          <button className="btn" disabled={!active} onClick={showSolution}><Eye size={19} /> Lösung zeigen</button>
        </>
      )}
    >
      {over && !rush && <div className={`notice ${status === 'solved' ? 'good' : 'bad'}`}><strong>Lösung: {solution}</strong>{motifs && <div>Motiv: {motifs}</div>}</div>}
      {children}
    </Stage>
  );
}

function plyOf(fen) { const p = fen.split(' '); return (+p[5] - 1) * 2 + (p[1] === 'b' ? 1 : 0); }

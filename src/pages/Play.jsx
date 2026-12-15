import { useEffect, useRef, useState } from 'react';
import { Chess, validateFen } from 'chess.js';
import Board from '../components/Board.jsx';
import { EvalBar, MoveList, navigate, toast } from '../components/ui.jsx';
import { Engine } from '../lib/engine.js';
import { START_FEN, uciToObj, VALUES } from '../lib/chessutil.js';
import { soundForMove, playSound } from '../lib/sound.js';
import { saveGames, gameKey } from '../lib/db.js';
import { enqueue } from '../lib/analysisQueue.js';
import { settings, progress, useStore, bumpActivity } from '../lib/store.js';
import { ENDGAMES, endgameById } from '../data/endgames.js';

export const LEVELS = [
  { n: 1, elo: 600, skill: 0, depth: 1, time: 50 },
  { n: 2, elo: 900, skill: 2, depth: 2, time: 80 },
  { n: 3, elo: 1100, skill: 4, depth: 4, time: 100 },
  { n: 4, elo: 1300, skill: 6, depth: 5, time: 150 },
  { n: 5, elo: 1500, skill: 8, depth: 6, time: 200 },
  { n: 6, elo: 1700, skill: 10, depth: 8, time: 300 },
  { n: 7, elo: 1900, skill: 13, depth: 10, time: 400 },
  { n: 8, elo: 2100, skill: 16, depth: 12, time: 600 },
  { n: 9, elo: 2400, skill: 18, depth: 15, time: 900 },
  { n: 10, elo: 2800, skill: 20, depth: 20, time: 1500 },
];
const TCS = [
  { id: '60+0', label: 'Bullet 1+0' }, { id: '180+2', label: 'Blitz 3+2' }, { id: '300+0', label: 'Blitz 5+0' },
  { id: '600+0', label: 'Rapid 10+0' }, { id: '900+10', label: 'Rapid 15+10' }, { id: '1800+0', label: 'Klassisch 30+0' }, { id: 'none', label: 'Ohne Uhr' },
];

export default function Play() {
  const params = new URLSearchParams(window.location.hash.split('?')[1] || '');
  const eg = params.get('endspiel') ? endgameById(params.get('endspiel')) : null;
  const qFen = params.get('fen');
  const [setup, setSetup] = useState({
    level: +(localStorage.getItem('caissa:level') || 5),
    tc: params.get('tc')?.replace(' ', '+') || (eg || qFen ? 'none' : '600+0'),
    color: eg ? eg.color : 'w',
    fen: eg ? eg.fen : qFen && validateFen(qFen).ok ? qFen : START_FEN,
    endgame: eg?.id || null,
  });
  const [game, setGame] = useState(null);
  if (!game) return <Setup setup={setup} setSetup={setSetup} onStart={(s) => { localStorage.setItem('caissa:level', s.level); setGame({ ...s, key: Date.now() }); }} />;
  return <Game key={game.key} cfg={game} onNew={() => setGame(null)} onRematch={() => setGame({ ...game, color: game.color === 'w' ? 'b' : 'w', key: Date.now() })} />;
}

function Setup({ setup, setSetup, onStart }) {
  const eg = setup.endgame ? endgameById(setup.endgame) : null;
  return (
    <div className="grid g2" style={{ alignItems: 'start' }}>
      <div className="card stack-16">
        <h2>Partie gegen Stockfish</h2>
        <label className="field">Spielstärke: Stufe {setup.level} (ca. {LEVELS[setup.level - 1].elo} Elo)
          <input type="range" min="1" max="10" value={setup.level} onChange={(e) => setSetup({ ...setup, level: +e.target.value })} />
        </label>
        <div className="field"><span>Bedenkzeit</span>
          <div className="row">
            {TCS.map((t) => <button key={t.id} className={`btn sm ${setup.tc === t.id ? 'active' : ''}`} onClick={() => setSetup({ ...setup, tc: t.id })}>{t.label}</button>)}
          </div>
        </div>
        <div className="field"><span>Deine Farbe</span>
          <div className="row">
            <button className={`btn ${setup.color === 'w' ? 'active' : ''}`} onClick={() => setSetup({ ...setup, color: 'w' })}>♔ Weiß</button>
            <button className={`btn ${setup.color === 'b' ? 'active' : ''}`} onClick={() => setSetup({ ...setup, color: 'b' })}>♚ Schwarz</button>
            <button className="btn" onClick={() => setSetup({ ...setup, color: Math.random() < 0.5 ? 'w' : 'b' })}>🎲 Zufall</button>
          </div>
        </div>
        {setup.fen !== START_FEN && (
          <div className="notice gold small">
            {eg ? <><strong>Endspiel-Übung: {eg.name}</strong><br />{eg.goal}<br /><span className="muted">Tipp: {eg.tip}</span></> : 'Die Partie startet aus einer eigenen Stellung.'}
            <div><button className="btn sm ghost" onClick={() => setSetup({ ...setup, fen: START_FEN, endgame: null })}>Normale Grundstellung</button></div>
          </div>
        )}
        <button className="btn primary" style={{ padding: 14, fontSize: 16 }} onClick={() => onStart(setup)}>♞ Partie starten</button>
      </div>
      <div className="card stack-16">
        <h3>Endspiel-Grundstellungen üben</h3>
        <p className="small muted">Spiele die wichtigsten Endspiele gegen die volle Engine-Stärke. Ideal, wenn dein Trainer Endspiel-Schwächen erkannt hat.</p>
        <div className="stack">
          {ENDGAMES.map((e) => (
            <div key={e.id} className={`list-item clickable ${setup.endgame === e.id ? 'active' : ''}`} style={{ borderColor: setup.endgame === e.id ? 'var(--gold)' : undefined }} onClick={() => setSetup({ ...setup, fen: e.fen, color: e.color, endgame: e.id, tc: 'none', level: 10 })}>
              <div className="avatar">♔</div>
              <div className="stack" style={{ gap: 0 }}><strong className="small">{e.name}</strong><span className="tiny faint">{e.type} · {e.goal}</span></div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function fmtClock(ms) {
  if (ms == null) return '∞';
  const s = Math.max(0, ms) / 1000;
  if (s < 20) return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

function Game({ cfg, onNew, onRematch }) {
  const s = useStore(settings);
  const lvl = LEVELS[cfg.level - 1];
  const [base, inc] = cfg.tc === 'none' ? [null, 0] : cfg.tc.split('+').map(Number);
  const engine = useRef(null);
  const [moves, setMoves] = useState([]); // move objects
  const [view, setView] = useState(null); // ply being viewed (null = live)
  const [clock, setClock] = useState({ w: base ? base * 1000 : null, b: base ? base * 1000 : null });
  const [over, setOver] = useState(null); // {result, reason}
  const [thinking, setThinking] = useState(false);
  const [showEval, setShowEval] = useState(false);
  const [evalNow, setEvalNow] = useState(null);
  const [orientation, setOrientation] = useState(cfg.color === 'w' ? 'white' : 'black');
  const [savedId, setSavedId] = useState(null);
  const lastTick = useRef(Date.now());

  const chess = new Chess(cfg.fen);
  const fens = [chess.fen()];
  for (const m of moves) { chess.move(m.san); fens.push(chess.fen()); }
  const fen = fens[fens.length - 1];
  const turn = chess.turn();
  const myTurn = turn === cfg.color && !over;

  useEffect(() => {
    engine.current = new Engine();
    engine.current.init().then(() => engine.current.newGame()).catch(() => toast('Stockfish konnte nicht geladen werden', 'bad'));
    return () => engine.current?.terminate();
  }, []);

  // game end detection
  useEffect(() => {
    if (over) return;
    if (chess.isCheckmate()) finish(turn === 'w' ? '0-1' : '1-0', 'Schachmatt');
    else if (chess.isStalemate()) finish('1/2-1/2', 'Patt');
    else if (chess.isThreefoldRepetition()) finish('1/2-1/2', 'Dreifache Stellungswiederholung');
    else if (chess.isInsufficientMaterial()) finish('1/2-1/2', 'Ungenügendes Material');
    else if (chess.isDraw()) finish('1/2-1/2', '50-Züge-Regel');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moves.length]);

  // clock
  useEffect(() => {
    if (base == null || over || moves.length === 0) { lastTick.current = Date.now(); return undefined; }
    const t = setInterval(() => {
      const now = Date.now();
      const dt = now - lastTick.current;
      lastTick.current = now;
      setClock((c) => {
        const v = c[turn] - dt;
        if (v <= 0) { finish(turn === 'w' ? '0-1' : '1-0', 'Zeit überschritten'); return { ...c, [turn]: 0 }; }
        return { ...c, [turn]: v };
      });
    }, 100);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn, over, moves.length]);

  // engine move
  useEffect(() => {
    if (over || turn === cfg.color || !engine.current) return undefined;
    let alive = true;
    setThinking(true);
    const start = Date.now();
    const movetime = base ? Math.min(lvl.time * 2, Math.max(50, clock[turn] / 40)) : lvl.time;
    engine.current.analyse(fen, { depth: lvl.depth, movetime: lvl.n >= 7 ? movetime : undefined, skill: lvl.skill }).then((r) => {
      if (!alive || !r.bestmove) return;
      const wait = Math.max(0, 350 - (Date.now() - start));
      setTimeout(() => {
        if (!alive) return;
        const c = new Chess(fen);
        let m;
        try { m = c.move(uciToObj(r.bestmove)); } catch { return; }
        soundForMove(m);
        applyMove(m);
        setThinking(false);
      }, wait);
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen, over]);

  // optional live eval (separate short search on the same engine after its move)
  useEffect(() => {
    if (!showEval || thinking || !engine.current) return;
    engine.current.analyse(fen, { depth: 12, exclusive: false }).then((r) => r.lines[0] && setEvalNow(r.lines[0].eval));
  }, [fen, showEval, thinking]);

  function applyMove(m) {
    lastTick.current = Date.now();
    setMoves((ms) => [...ms, m]);
    if (base != null && moves.length > 0) setClock((c) => ({ ...c, [m.color]: c[m.color] + inc * 1000 }));
    setView(null);
  }

  function onMove(m) {
    if (!myTurn || view != null) return false;
    soundForMove(m);
    applyMove(m);
    return true;
  }

  function finish(result, reason) {
    setOver((o) => o || { result, reason });
    playSound('end');
  }

  useEffect(() => {
    if (!over || savedId) return;
    const myName = s.displayName || 'Ich';
    const g = {
      source: 'play',
      white: cfg.color === 'w' ? myName : `Stockfish Stufe ${cfg.level}`,
      black: cfg.color === 'b' ? myName : `Stockfish Stufe ${cfg.level}`,
      whiteElo: cfg.color === 'w' ? null : lvl.elo,
      blackElo: cfg.color === 'b' ? null : lvl.elo,
      result: over.result,
      termination: over.reason,
      date: new Date().toISOString().slice(0, 10).replace(/-/g, '.'),
      endTime: Date.now(),
      startFen: cfg.fen,
      sans: moves.map((m) => m.san),
      clocks: [],
      myColor: cfg.color,
      timeControl: cfg.tc === 'none' ? '-' : cfg.tc,
      timeClass: cfg.tc === 'none' ? 'unbekannt' : undefined,
      event: cfg.endgame ? `Endspiel-Übung: ${endgameById(cfg.endgame)?.name}` : 'CAISSA Trainingspartie',
    };
    if (!g.sans.length) return;
    g.id = gameKey(g) + ':' + Date.now();
    saveGames([g]).then(() => setSavedId(g.id));
    const me = cfg.color;
    const score = over.result === '1/2-1/2' ? 0.5 : (over.result === '1-0') === (me === 'w') ? 1 : 0;
    progress.set((p) => ({ playHistory: [...p.playHistory, { t: Date.now(), level: cfg.level, score, endgame: cfg.endgame }].slice(-200) }));
    bumpActivity(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over]);

  function takeback() {
    if (thinking || over) return;
    // remove engine reply + my move
    const n = turn === cfg.color ? 2 : 1;
    engine.current?.stop();
    setMoves((ms) => ms.slice(0, Math.max(0, ms.length - n)));
  }

  function offerDraw() {
    if (!engine.current || over) return;
    engine.current.analyse(fen, { depth: 12, exclusive: false }).then((r) => {
      const ev = r.lines[0]?.eval;
      const engSide = cfg.color === 'w' ? -1 : 1;
      const forEngine = ev ? (ev.mate != null ? Math.sign(ev.mate) * 1000 : ev.cp) * engSide : 0;
      if (moves.length >= 30 && forEngine < 30) { finish('1/2-1/2', 'Remis vereinbart'); toast('Stockfish nimmt das Remisangebot an.', 'good'); }
      else toast('Stockfish lehnt das Remis ab.', 'bad');
    });
  }

  const viewFen = view != null ? fens[view] : fen;
  const lastIdx = view != null ? view : moves.length;
  const lastMove = lastIdx ? [moves[lastIdx - 1].from, moves[lastIdx - 1].to] : undefined;
  const captured = capturedPieces(fen);
  const top = orientation === 'white' ? 'b' : 'w';
  const bottom = top === 'w' ? 'b' : 'w';
  const name = (c) => (c === cfg.color ? s.displayName : `Stockfish · Stufe ${cfg.level}`);
  const myResultText = over ? (over.result === '1/2-1/2' ? 'Remis' : ((over.result === '1-0') === (cfg.color === 'w') ? 'Du hast gewonnen!' : 'Stockfish gewinnt')) : '';

  return (
    <div className="board-layout">
      <div className="board-col">
        <Bar color={top} name={name(top)} clock={clock[top]} active={turn === top && !over && moves.length > 0} captured={captured[top]} thinking={thinking && top !== cfg.color} />
        <div className="board-and-eval">
          {showEval && <EvalBar ev={evalNow} orientation={orientation} />}
          <Board fen={viewFen} orientation={orientation} lastMove={lastMove} onMove={onMove} movable={view != null || over ? 'none' : cfg.color === 'w' ? 'white' : 'black'} />
        </div>
        <Bar color={bottom} name={name(bottom)} clock={clock[bottom]} active={turn === bottom && !over && moves.length > 0} captured={captured[bottom]} />
      </div>
      <div className="stack-16">
        <div className="card stack">
          <div className="row between">
            <h3 style={{ margin: 0 }}>{cfg.endgame ? endgameById(cfg.endgame)?.name : 'Partie gegen Stockfish'}</h3>
            <span className="badge gold">≈ {lvl.elo} Elo</span>
          </div>
          {cfg.endgame && <div className="small muted">{endgameById(cfg.endgame)?.goal}</div>}
          {over ? (
            <div className="notice gold stack" style={{ gap: 6 }}>
              <strong style={{ fontSize: 18 }}>{myResultText}</strong>
              <span className="small">{over.reason} · {over.result}</span>
              <div className="row">
                {savedId && <button className="btn sm primary" onClick={() => { enqueue([savedId]); navigate(`/analyse/${encodeURIComponent(savedId)}`); }}>⌕ Partie analysieren</button>}
                <button className="btn sm" onClick={onRematch}>↻ Revanche (Farben tauschen)</button>
                <button className="btn sm" onClick={onNew}>Neue Partie</button>
              </div>
            </div>
          ) : (
            <div className="small muted">{thinking ? 'Stockfish denkt nach …' : myTurn ? 'Du bist am Zug.' : ''}</div>
          )}
          <MoveList sans={moves.map((m) => m.san)} current={view ?? moves.length} onSelect={(i) => setView(i === moves.length ? null : i)} startPly={(+cfg.fen.split(' ')[5] - 1) * 2 + (cfg.fen.split(' ')[1] === 'b' ? 1 : 0)} />
          {view != null && <button className="btn sm" onClick={() => setView(null)}>Zur aktuellen Stellung</button>}
          <div className="row">
            <button className="btn sm" disabled={!!over || thinking || !moves.length} onClick={takeback}>↶ Zug zurück</button>
            <button className="btn sm" disabled={!!over} onClick={offerDraw}>½ Remis anbieten</button>
            <button className="btn sm danger" disabled={!!over || !moves.length} onClick={() => finish(cfg.color === 'w' ? '0-1' : '1-0', 'Aufgegeben')}>⚑ Aufgeben</button>
            <button className="btn sm" onClick={() => setOrientation(orientation === 'white' ? 'black' : 'white')}>⇅ Drehen</button>
            <button className={`btn sm ${showEval ? 'active' : ''}`} onClick={() => setShowEval(!showEval)}>± Bewertung</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Bar({ color, name, clock, active, captured, thinking }) {
  const low = clock != null && clock < 20000;
  return (
    <div className="player-bar">
      <div className="avatar">{color === 'w' ? '♔' : '♚'}</div>
      <div className="stack" style={{ gap: 0 }}>
        <strong className="small">{name}{thinking ? ' …' : ''}</strong>
        <span className="captured">{captured.list}{captured.adv > 0 ? <span className="tiny faint" style={{ letterSpacing: 0 }}> +{captured.adv}</span> : null}</span>
      </div>
      <div className={`clock ${active ? 'running' : ''} ${low ? 'low' : ''}`}>{fmtClock(clock)}</div>
    </div>
  );
}

function capturedPieces(fen) {
  const start = { p: 8, n: 2, b: 2, r: 2, q: 1 };
  const cnt = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
  for (const ch of fen.split(' ')[0]) {
    if (/[pnbrq]/.test(ch)) cnt.b[ch]++;
    else if (/[PNBRQ]/.test(ch)) cnt.w[ch.toLowerCase()]++;
  }
  const sym = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛' };
  const symW = { p: '♙', n: '♘', b: '♗', r: '♖', q: '♕' };
  const mat = (c) => Object.entries(cnt[c]).reduce((a, [k, v]) => a + VALUES[k] * v, 0);
  const res = {};
  for (const c of ['w', 'b']) {
    const o = c === 'w' ? 'b' : 'w';
    let list = '';
    for (const k of ['q', 'r', 'b', 'n', 'p']) list += (o === 'b' ? sym : symW)[k].repeat(Math.max(0, start[k] - cnt[o][k]));
    res[c] = { list, adv: mat(c) - mat(o) };
  }
  return res;
}

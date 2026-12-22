import { useEffect, useRef, useState } from 'react';
import { Chess, validateFen } from 'chess.js';
import { Undo2, Handshake, Flag, FlipVertical2, Gauge, Shuffle, Search } from 'lucide-react';
import Board from '../components/Board.jsx';
import { EvalBar, MoveList, MoveStrip, MiniBoard, navigate, toast, askConfirm } from '../components/ui.jsx';
import { Stage, Section, LinkRow, PageHead } from '../components/layout.jsx';
import { Engine } from '../lib/engine.js';
import { START_FEN, uciToObj, VALUES } from '../lib/chessutil.js';
import { soundForMove, playSound } from '../lib/sound.js';
import { saveGames, gameKey } from '../lib/db.js';
import { enqueue } from '../lib/analysisQueue.js';
import { settings, progress, currentGame, useStore, bumpActivity, dayKey } from '../lib/store.js';
import { endgameById, endgameSolved } from '../data/endgames.js';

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

const LEVEL_NAMES = ['Anfänger', 'Einsteiger', 'Hobbyspieler', 'Hobbyspieler', 'Vereinsspieler', 'Vereinsspieler', 'Starker Vereinsspieler', 'Experte', 'Meister', 'Großmeister'];

export default function Play() {
  const params = new URLSearchParams(window.location.hash.split('?')[1] || '');
  const eg = params.get('endspiel') ? endgameById(params.get('endspiel')) : null;
  const qFen = params.get('fen');
  const custom = eg || (qFen && validateFen(qFen).ok);
  const saved = currentGame.get().game;
  const [setup, setSetup] = useState({
    level: eg ? 10 : +(localStorage.getItem('caissa:level') || 5),
    tc: params.get('tc')?.replace(' ', '+') || (custom ? 'none' : '600+0'),
    color: eg ? eg.color : 'w', // w | b | random
    fen: eg ? eg.fen : custom ? qFen : START_FEN,
    endgame: eg?.id || null,
  });
  // coming back to "Spielen" picks up the unfinished game right where it stopped
  const [game, setGame] = useState(() => (saved && !custom ? { ...saved.cfg, resume: saved, key: 1 } : null));

  async function start(cfg) {
    if (currentGame.get().game && !(await askConfirm('Du hast noch eine laufende Partie. Neue Partie beginnen und die alte verwerfen?', 'Neue Partie'))) return;
    currentGame.set({ game: null });
    if (!cfg.endgame) localStorage.setItem('caissa:level', cfg.level);
    setGame({ ...cfg, color: cfg.color === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : cfg.color, resume: null, key: Date.now() });
  }
  if (!game) return <Setup setup={setup} setSetup={setSetup} onStart={() => start(setup)} />;
  return <Game key={game.key} cfg={game} onNew={() => { currentGame.set({ game: null }); setGame(null); }} onRematch={() => start({ ...game, color: game.endgame ? game.color : game.color === 'w' ? 'b' : 'w' })} />;
}

function Setup({ setup, setSetup, onStart }) {
  const eg = setup.endgame ? endgameById(setup.endgame) : null;
  const set = (patch) => setSetup({ ...setup, ...patch });
  const own = setup.fen !== START_FEN;
  return (
    <div className="stack-24">
      <PageHead title={eg ? eg.name : 'Gegen Stockfish spielen'} text={eg ? eg.goal : own ? 'Die Partie beginnt aus deiner eigenen Stellung.' : null} />
      <div className="grid g2">
        <div className="stack-24">
          {own && (
            <div className="stack">
              <div style={{ maxWidth: 340 }}><MiniBoard fen={setup.fen} orientation={setup.color === 'b' ? 'black' : 'white'} /></div>
              {eg && <div className="notice"><strong>Tipp:</strong> {eg.tip}</div>}
            </div>
          )}
          {!eg && (
            <Section title="Stärke">
              <div className="card stack">
                <div className="row between"><strong>Stufe {setup.level}: {LEVEL_NAMES[setup.level - 1]}</strong><span className="muted">etwa {LEVELS[setup.level - 1].elo} Elo</span></div>
                <input type="range" aria-label="Spielstärke" min="1" max="10" value={setup.level} onChange={(e) => set({ level: +e.target.value })} />
              </div>
            </Section>
          )}
          {!eg && (
            <Section title="Deine Farbe">
              <div className="choices">
                {[['w', 'Weiß'], ['b', 'Schwarz'], ['random', 'Zufall']].map(([k, l]) => (
                  <button key={k} className={`choice ${setup.color === k ? 'active' : ''}`} aria-pressed={setup.color === k} onClick={() => set({ color: k })}>{k === 'random' ? <Shuffle size={17} /> : <span className={`player-dot ${k}`} />}{l}</button>
                ))}
              </div>
            </Section>
          )}
        </div>
        <div className="stack-24">
          <Section title="Bedenkzeit">
            <div className="choices">
              {TCS.map((t) => { const [kind, time] = t.id === 'none' ? ['Ohne Uhr', ''] : t.label.split(' '); return <button key={t.id} className={`choice ${setup.tc === t.id ? 'active' : ''}`} aria-pressed={setup.tc === t.id} onClick={() => set({ tc: t.id })}><span>{time || kind}{time && <small>{kind}</small>}</span></button>; })}
            </div>
          </Section>
          <button className="btn primary big wide" onClick={onStart}>Partie starten</button>
          <div className="rows">
            {own ? <button className="link-row" onClick={() => setSetup({ ...setup, fen: START_FEN, endgame: null, tc: '600+0', level: +(localStorage.getItem('caissa:level') || 5) })}><span className="link-row-main"><strong>Stattdessen eine normale Partie spielen</strong></span></button> : null}
            <LinkRow piece="wK" title="Endspiele üben" text="Grundstellungen gegen Stockfish" href="#/endspiele" />
          </div>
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
  const [moves, setMoves] = useState(() => { const c = new Chess(cfg.fen); return (cfg.resume?.sans || []).map((san) => c.move(san)); }); // move objects
  const [view, setView] = useState(null); // ply being viewed (null = live)
  const [clock, setClock] = useState(cfg.resume?.clock || { w: base ? base * 1000 : null, b: base ? base * 1000 : null });
  const [over, setOver] = useState(null); // {result, reason}
  const [thinking, setThinking] = useState(false);
  const [showEval, setShowEval] = useState(false);
  const [evalNow, setEvalNow] = useState(null);
  const [orientation, setOrientation] = useState(cfg.color === 'w' ? 'white' : 'black');
  const [savedId, setSavedId] = useState(null);
  const lastTick = useRef(Date.now());
  const clockRef = useRef(clock);
  clockRef.current = clock;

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

  // keep the unfinished game on this device: after every move and when the page is left
  useEffect(() => {
    const store = () => {
      const { resume, key, ...plain } = cfg;
      currentGame.set({ game: over || !moves.length ? null : { cfg: plain, sans: moves.map((m) => m.san), clock: clockRef.current } });
    };
    store();
    window.addEventListener('pagehide', store);
    return () => { window.removeEventListener('pagehide', store); if (!over && moves.length) store(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moves, over]);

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
      date: dayKey().replace(/-/g, '.'),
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
  const name = (c) => (c === cfg.color ? s.displayName : `Stockfish, Stufe ${cfg.level}`);
  const eg = cfg.endgame ? endgameById(cfg.endgame) : null;
  const score = over ? (over.result === '1/2-1/2' ? 0.5 : (over.result === '1-0') === (cfg.color === 'w') ? 1 : 0) : null;
  const headline = !over ? '' : eg && endgameSolved(eg.id, score) ? 'Geschafft!' : score === 1 ? 'Du hast gewonnen!' : score === 0.5 ? 'Remis' : 'Stockfish gewinnt';
  const sans = moves.map((m) => m.san);
  const select = (i) => setView(i === moves.length ? null : i);
  const bar = (c) => <Bar color={c} name={name(c)} clock={clock[c]} active={turn === c && !over && moves.length > 0} captured={captured[c]} />;

  return (
    <Stage
      dock
      bars={88}
      board={<>
        {bar(top)}
        <div className="board-and-eval">
          {showEval && <EvalBar ev={evalNow} orientation={orientation} />}
          <Board fen={viewFen} orientation={orientation} lastMove={lastMove} onMove={onMove} movable={view != null || over ? 'none' : cfg.color === 'w' ? 'white' : 'black'} />
        </div>
        {bar(bottom)}
      </>}
      controls={over ? (
        <>
          <button className="btn" onClick={onNew}>Neue Partie</button>
          {savedId
            ? <button className="btn primary" onClick={() => { enqueue([savedId]); navigate(`/analyse/${encodeURIComponent(savedId)}`); }}><Search size={19} /> Analysieren</button>
            : <button className="btn primary" onClick={onRematch}>Noch einmal</button>}
        </>
      ) : (
        <>
          <button className="btn" aria-label="Zug zurücknehmen" title="Zug zurücknehmen" disabled={thinking || !moves.length} onClick={takeback}><Undo2 size={21} /></button>
          <button className="btn" aria-label="Brett drehen" title="Brett drehen" onClick={() => setOrientation(orientation === 'white' ? 'black' : 'white')}><FlipVertical2 size={21} /></button>
          <button className={`btn ${showEval ? 'active' : ''}`} aria-label="Bewertung anzeigen" title="Bewertung anzeigen" aria-pressed={showEval} onClick={() => setShowEval(!showEval)}><Gauge size={21} /></button>
          <button className="btn" aria-label="Remis anbieten" title="Remis anbieten" onClick={offerDraw}><Handshake size={21} /></button>
          <button className="btn danger" aria-label="Aufgeben" title="Aufgeben" disabled={!moves.length} onClick={async () => { if (await askConfirm('Partie aufgeben?', 'Aufgeben')) finish(cfg.color === 'w' ? '0-1' : '1-0', 'Aufgegeben'); }}><Flag size={21} /></button>
        </>
      )}
    >
      {over ? (
        <div className="notice gold stack">
          <h2>{headline}</h2>
          <span>{over.reason}, {over.result.replace('1/2-1/2', '½:½').replace('-', ':')}</span>
          <div><button className="btn sm" onClick={onRematch}>{eg ? 'Noch einmal versuchen' : 'Revanche mit vertauschten Farben'}</button></div>
        </div>
      ) : (
        <div className="stage-title">
          <h2>{eg ? eg.name : myTurn ? 'Du bist am Zug' : 'Stockfish denkt nach …'}</h2>
          <p>{eg ? eg.goal : `Stufe ${cfg.level}, etwa ${lvl.elo} Elo`}</p>
        </div>
      )}
      {sans.length > 0 && <div className="only-stacked"><MoveStrip sans={sans} current={view ?? sans.length} onSelect={select} /></div>}
      {view != null && <button className="btn sm" onClick={() => setView(null)}>Zur aktuellen Stellung</button>}
      {sans.length > 0 && <div className="only-wide"><MoveList sans={sans} current={view ?? sans.length} onSelect={select} startPly={(+cfg.fen.split(' ')[5] - 1) * 2 + (cfg.fen.split(' ')[1] === 'b' ? 1 : 0)} /></div>}
    </Stage>
  );
}

function Bar({ color, name, clock, active, captured }) {
  return (
    <div className="player-bar">
      <span className={`player-dot ${color}`} />
      <strong>{name}</strong>
      <span className="captured">{captured.list}</span>
      {captured.adv > 0 && <span className="muted">+{captured.adv}</span>}
      {clock != null && <div className={`clock ${active ? 'running' : ''} ${clock < 20000 ? 'low' : ''}`}>{fmtClock(clock)}</div>}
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

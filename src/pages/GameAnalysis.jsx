import { useEffect, useMemo, useState, useCallback } from 'react';
import { Chess } from 'chess.js';
import Board from '../components/Board.jsx';
import EnginePanel from '../components/EnginePanel.jsx';
import { ArrowRight, ChevronLeft, ChevronFirst, ChevronLast, FlipVertical2, Star, Share, Trash2, MoveUpRight, Search, Undo2, Play } from 'lucide-react';
import { EvalBar, MoveList, MoveStrip, ClsIcon, Donut, toast, navigate, askConfirm } from '../components/ui.jsx';
import { Stage, Segments, Empty } from '../components/layout.jsx';
import { getGame, onGamesChange, updateGame, deleteGame } from '../lib/db.js';
import { enqueue } from '../lib/analysisQueue.js';
import { useQueue } from './Games.jsx';
import { CLASSES, ERROR_CLASSES } from '../lib/analysis.js';
import { fmtEval, fmtSan, fmtLine } from '../lib/notation.js';
import { uciToObj, uciLineToSan, winPct, PHASE_DE, THEME_DE, START_FEN } from '../lib/chessutil.js';
import { myColorOf, openingName } from '../lib/coach.js';
import { exportPgn, downloadText } from '../lib/pgn.js';
import { soundForMove, playSound } from '../lib/sound.js';
import { STRATEGIC_DE, cleanText } from '../lib/explain.js';
import { settings, useStore } from '../lib/store.js';
import { courseById } from '../data/openings/index.js';

export default function GameAnalysis({ id, startPly = 0 }) {
  const [game, setGame] = useState(undefined);
  const [ply, setPly] = useState(startPly);
  const [orientation, setOrientation] = useState(null);
  const [variation, setVariation] = useState(null); // {basePly, fens:[], sans:[], idx}
  const [tab, setTab] = useState('report');
  const [liveLines, setLiveLines] = useState([]);
  const [retry, setRetry] = useState(null); // {ply, fen, tries, solved}
  const [showBest, setShowBest] = useState(true);
  const q = useQueue();
  useStore(settings, (s) => s.notation);

  useEffect(() => {
    let alive = true;
    const load = () => getGame(id).then((g) => alive && setGame(g || null));
    load();
    const off = onGamesChange(load);
    return () => { alive = false; off(); };
  }, [id]);

  const data = useMemo(() => {
    if (!game) return null;
    const c = new Chess(game.startFen || START_FEN);
    const fens = [c.fen()];
    const moves = [];
    for (const s of game.sans) { moves.push(c.move(s)); fens.push(c.fen()); }
    return { fens, moves };
  }, [game]);

  const myColor = game ? myColorOf(game) : null;
  const orient = orientation || (myColor === 'b' ? 'black' : 'white');
  const an = game?.analysis;
  const total = game?.sans.length || 0;

  const go = useCallback((p) => {
    setVariation(null);
    setRetry(null);
    setPly((cur) => {
      const n = Math.max(0, Math.min(total, typeof p === 'function' ? p(cur) : p));
      if (n === cur + 1 && data) soundForMove(data.moves[cur]);
      return n;
    });
  }, [total, data]);

  useEffect(() => {
    const k = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); if (variation) stepVariation(-1); else go((x) => x - 1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); if (variation) stepVariation(1); else go((x) => x + 1); }
      if (e.key === 'ArrowUp' || e.key === 'Home') { e.preventDefault(); go(0); }
      if (e.key === 'ArrowDown' || e.key === 'End') { e.preventDefault(); go(total); }
      if (e.key === 'f') setOrientation(orient === 'white' ? 'black' : 'white');
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  if (game === undefined) return <div className="loading">Lädt …</div>;
  if (game === null) return <Empty title="Diese Partie gibt es nicht mehr"><a href="#/partien">Zu deinen Partien</a></Empty>;

  const isRunning = q.running?.id === game.id;
  const isQueued = q.queued.includes(game.id);

  // current position
  let fen;
  let lastMove;
  if (retry) { fen = retry.fen; lastMove = undefined; }
  else if (variation) { fen = variation.fens[variation.idx]; lastMove = variation.last[variation.idx]; }
  else { const at = Math.min(ply, total); fen = data.fens[at]; lastMove = at ? [data.moves[at - 1].from, data.moves[at - 1].to] : undefined; }
  const cur = !variation && !retry && ply > 0 && an ? an.moves[Math.min(ply, total) - 1] : null;
  const curEval = retry ? null : variation ? liveLines[0]?.eval : an ? (ply === 0 ? an.moves[0]?.evalBefore : evalAfterMove(an.moves[Math.min(ply, total) - 1])) : liveLines[0]?.eval;

  // chess.com-style symbol on the destination square + tinted from/to squares
  const look = cur ? moveLook(cur) : null;
  const badge = look ? { square: cur.uci.slice(2, 4), color: look.color, text: look.text, title: look.label } : null;
  const tint = look ? { [cur.uci.slice(0, 2)]: `cls-${look.key}`, [cur.uci.slice(2, 4)]: `cls-${look.key}` } : undefined;

  // arrows
  const shapes = [];
  if (cur && showBest && cur.bestUci && cur.cls !== 'best' && cur.cls !== 'book' && cur.uci !== cur.bestUci) {
    shapes.push({ orig: cur.bestUci.slice(0, 2), dest: cur.bestUci.slice(2, 4), brush: 'green' });
  }
  if (cur && ERROR_CLASSES.includes(cur.cls)) shapes.push({ orig: cur.uci.slice(0, 2), dest: cur.uci.slice(2, 4), brush: 'red' });
  if (showBest && liveLines[0]?.pv?.[0] && !retry) shapes.push({ orig: liveLines[0].pv[0].slice(0, 2), dest: liveLines[0].pv[0].slice(2, 4), brush: 'blue' });

  function startVariationFrom(baseFen, basePly, ucisOrMove) {
    const c = new Chess(baseFen);
    const fens = [c.fen()];
    const sans = [];
    const last = [undefined];
    for (const u of ucisOrMove) {
      try { const m = c.move(typeof u === 'string' && /^[a-h][1-8][a-h][1-8]/.test(u) ? uciToObj(u) : u); sans.push(m.san); fens.push(c.fen()); last.push([m.from, m.to]); } catch { break; }
    }
    return { basePly, baseFen, fens, sans, last, idx: 1 };
  }

  function onBoardMove(m) {
    if (retry) {
      const best = an.moves[retry.ply].bestUci;
      const alt = an.moves[retry.ply].altLines || [];
      const uci = m.from + m.to + (m.promotion || '');
      const ok = uci === best || alt.some((l) => l.pv[0] === uci && Math.abs(winPct(l.eval) - winPct(alt[0].eval)) < 4);
      if (ok) { playSound('success'); toast('Richtig! Das ist ein starker Zug.', 'good'); setRetry({ ...retry, solved: true, fen: new Chess(retry.fen).move(m).after || retry.fen }); }
      else { playSound('error'); setRetry({ ...retry, tries: retry.tries + 1 }); toast('Nicht ganz – versuche es noch einmal.', 'bad'); }
      return false;
    }
    soundForMove(m);
    if (variation) {
      const base = variation.fens.slice(0, variation.idx + 1);
      const c = new Chess(base.at(-1));
      const mv = c.move(m);
      setVariation({ ...variation, fens: [...base, c.fen()], sans: [...variation.sans.slice(0, variation.idx), mv.san], last: [...variation.last.slice(0, variation.idx + 1), [mv.from, mv.to]], idx: variation.idx + 1 });
      return true;
    }
    // same as game move? just advance
    if (ply < total && data.moves[ply].san === m.san) { setPly(ply + 1); return true; }
    setVariation(startVariationFrom(fen, ply, [m]));
    return true;
  }

  function stepVariation(d) {
    setVariation((v) => {
      if (!v) return v;
      const idx = v.idx + d;
      if (idx < 0) return null;
      return { ...v, idx: Math.min(v.fens.length - 1, idx) };
    });
  }

  function playLine(pv) {
    setRetry(null);
    setVariation(startVariationFrom(fen, variation ? variation.basePly : ply, pv.slice(0, 12)));
  }

  const timelineData = an ? an.moves.map((m) => ({ w: winPct(evalAfterMove(m)), cls: m.cls, color: m.color })) : null;
  const top = orient === 'white' ? 'b' : 'w';
  const bottom = top === 'w' ? 'b' : 'w';
  const date = game.endTime ? new Date(game.endTime).toLocaleDateString('de-DE') : (game.date || '').split('.').reverse().join('.');
  const err = cur && ERROR_CLASSES.includes(cur.cls);
  // the buttons sit below the board, so on phones bring the board back into view
  const showBoard = () => { if (window.matchMedia('(max-width: 899px)').matches) window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const startRetry = () => { showBoard(); setRetry({ ply: ply - 1, fen: cur.fenBefore, tries: 0 }); };
  const playBest = () => { showBoard(); setVariation(startVariationFrom(cur.fenBefore, ply - 1, cur.bestPv.slice(0, 10))); };
  const bar = (c) => <PlayerBar name={c === 'w' ? game.white : game.black} elo={c === 'w' ? game.whiteElo : game.blackElo} acc={an?.summary[c].accuracy} color={c} />;
  const status = retry ? { icon: '?', color: '#8a6200', text: retry.solved ? `Richtig, ${fmtSan(an.moves[retry.ply].bestSan)} ist der beste Zug` : 'Finde den besseren Zug' }
    : variation ? { icon: '↳', color: '#4a7f9f', text: 'Du siehst eine Variante' }
      : cur ? null
        : { icon: ply ? Math.ceil(ply / 2) : <Play size={16} fill="currentColor" />, color: '#6b6257', text: ply ? `${fmtSan(game.sans[ply - 1])} wurde gespielt` : an ? 'Geh die Partie Zug für Zug durch' : isRunning ? `Stockfish rechnet: Zug ${q.running.done} von ${q.running.total}` : 'Noch nicht analysiert' };

  return (
    <Stage
      dock
      bars={136}
      board={<>
        {status ? (
          <div className="verdict" role="status"><span className="verdict-icon" style={{ background: status.color }}>{status.icon}</span><strong>{status.text}</strong>{curEval && <span className="verdict-eval">{fmtEval(curEval)}</span>}</div>
        ) : <Verdict m={cur} />}
        {bar(top)}
        <div className="board-and-eval">
          <EvalBar ev={curEval} orientation={orient} />
          <Board fen={fen} orientation={orient} lastMove={lastMove} onMove={onBoardMove} shapes={shapes} movable="turn" badge={badge} highlights={tint} />
        </div>
        {bar(bottom)}
      </>}
      controls={retry ? (
        <>
          {!retry.solved && <button className="btn" disabled={retry.hint} onClick={() => setRetry({ ...retry, hint: true })}>Tipp</button>}
          <button className={`btn ${retry.solved ? 'primary' : ''}`} onClick={() => setRetry(null)}>{retry.solved ? 'Weiter' : 'Abbrechen'}</button>
        </>
      ) : variation ? (
        <>
          <button className="btn" aria-label="Zurück zur Partie" style={{ flexGrow: 1.6, whiteSpace: 'nowrap' }} onClick={() => setVariation(null)}><Undo2 size={20} /> Partie</button>
          <button className="btn" aria-label="Zug zurück" onClick={() => stepVariation(-1)}><ChevronLeft size={24} /></button>
          <button className="btn primary" disabled={variation.idx >= variation.fens.length - 1} onClick={() => stepVariation(1)}>Weiter <ArrowRight size={20} /></button>
        </>
      ) : (
        <>
          <button className="btn" aria-label="Zum Anfang" title="Zum Anfang (↑)" disabled={!ply} onClick={() => go(0)}><ChevronFirst size={23} /></button>
          <button className="btn" aria-label="Zug zurück" title="Zug zurück (←)" disabled={!ply} onClick={() => go(ply - 1)}><ChevronLeft size={24} /></button>
          <button className="btn" aria-label="Zum Ende" title="Zum Ende (↓)" disabled={ply >= total} onClick={() => go(total)}><ChevronLast size={23} /></button>
          <button className="btn" aria-label="Brett drehen" title="Brett drehen (F)" onClick={() => setOrientation(orient === 'white' ? 'black' : 'white')}><FlipVertical2 size={21} /></button>
          <button className="btn primary" disabled={ply >= total} onClick={() => go(ply + 1)}>Weiter <ArrowRight size={20} /></button>
        </>
      )}
    >
      {!variation && !retry && <div className="only-stacked"><MoveStrip sans={game.sans} current={ply} onSelect={go} classes={an?.moves.map((m) => m.cls)} /></div>}

      {!an && (
        <div className="card stack">
          {isRunning || isQueued ? (
            <>
              <h3>{isRunning ? 'Stockfish analysiert deine Partie' : 'Die Partie wartet auf Stockfish'}</h3>
              <div className="progress"><div style={{ width: isRunning ? `${(q.running.done / q.running.total) * 100}%` : 0 }} /></div>
            </>
          ) : (
            <>
              <h3>Lass Stockfish die Partie ansehen</h3>
              <p className="muted small">Du bekommst zu jedem Zug eine Bewertung und zu jedem Fehler eine Erklärung.</p>
              <button className="btn primary" onClick={() => enqueue([game.id])}>Partie analysieren</button>
            </>
          )}
        </div>
      )}

      {!myColor && (
        <label className="field">Welche Seite hast du gespielt?
          <select className="input" value="" onChange={(e) => updateGame(game.id, { myColor: e.target.value })}>
            <option value="">Bitte wählen</option><option value="w">Weiß ({game.white})</option><option value="b">Schwarz ({game.black})</option>
          </select>
        </label>
      )}

      {variation && (
        <div className="notice info stack">
          <strong>Variante abseits der Partie</strong>
          <div className="line-moves">{variation.sans.map((s, i) => (
            <span key={i} className="clickable" style={{ textDecoration: i + 1 === variation.idx ? 'underline 3px' : undefined, textUnderlineOffset: 5 }} onClick={() => setVariation({ ...variation, idx: i + 1 })}>{fmtLine([s], ((+variation.baseFen.split(' ')[5] - 1) * 2 + (variation.baseFen.split(' ')[1] === 'b' ? 1 : 0)) + i)}</span>
          ))}</div>
        </div>
      )}

      {retry && !retry.solved && (
        <div className="notice gold">
          In der Partie kam {fmtSan(an.moves[retry.ply].san)}. Zieh auf dem Brett, was du stattdessen spielen würdest.
          {retry.hint && <strong> Tipp: Zieh die Figur auf {an.moves[retry.ply].bestUci.slice(0, 2)}.</strong>}
        </div>
      )}

      {cur && <MoveCard m={cur} />}
      {err && (
        <div className="row">
          <button className="btn" style={{ flex: 1 }} onClick={startRetry}><Search size={18} /> Selbst finden</button>
          <button className="btn" style={{ flex: 1 }} onClick={playBest}><Star size={18} /> Besten Zug zeigen</button>
        </div>
      )}

      <Segments label="Ansicht" items={[['report', 'Bericht'], ['moves', 'Züge'], ['mistakes', 'Fehler'], ['engine', 'Engine']]} value={tab} onChange={setTab} />
      {tab === 'report' && (an ? <Report an={an} game={game} myColor={myColor} onJump={go} ply={ply} timeline={<Timeline data={timelineData} ply={ply} onSelect={go} />} /> : <MoveList sans={game.sans} current={ply} onSelect={go} />)}
      {tab === 'moves' && <MoveList sans={game.sans} current={ply} onSelect={go} classes={an?.moves.map((m) => m.cls)} />}
      {tab === 'mistakes' && <MistakeList an={an} myColor={myColor} onJump={go} />}
      {(tab === 'engine' || variation) && <EnginePanel fen={fen} onLines={setLiveLines} onPlayLine={playLine} />}

      <div className="card stack">
        <div><strong>{openingName(game)}</strong><div className="muted small">{[date, game.result.replace('1/2-1/2', '½:½').replace('-', ':')].filter(Boolean).join(', ')}{game.url && <> · <a href={game.url} target="_blank" rel="noreferrer">auf Chess.com ansehen</a></>}</div></div>
        <div className="row">
          <button className="btn sm" aria-pressed={showBest} onClick={() => setShowBest(!showBest)}><MoveUpRight size={17} /> Pfeile {showBest ? 'aus' : 'an'}</button>
          <button className="btn sm" onClick={() => navigate(`/analyse?fen=${encodeURIComponent(fen)}`)}><Search size={17} /> Aufs Analysebrett</button>
          <button className="btn sm" onClick={() => downloadText(`${game.white}-${game.black}.pgn`.replace(/\s+/g, '_'), exportPgn(game))}><Share size={17} /> Als PGN</button>
          <button className="btn sm danger" onClick={async () => { if (await askConfirm('Partie löschen? Das lässt sich nicht rückgängig machen.', 'Löschen')) { await deleteGame(game.id); navigate('/partien'); } }}><Trash2 size={17} /> Löschen</button>
        </div>
      </div>
    </Stage>
  );
}

function PlayerBar({ name, elo, acc, color }) {
  return (
    <div className="player-bar">
      <span className={`player-dot ${color}`} />
      <strong>{name}</strong>{elo ? <span className="muted">{elo}</span> : null}
      {acc != null && <span className="player-end">{acc.toFixed(1).replace('.', ',')} %</span>}
    </div>
  );
}

// Checkmate is stored as mate in 0, so the winner is whoever made the move
const isMate = (m) => m.evalAfter.mate === 0;
const evalAfterMove = (m) => (isMate(m) ? { mate: m.color === 'w' ? 1 : -1 } : m.evalAfter);

// How a move is presented (symbol, colour, sentence) – mirrors the chess.com game review wording.
const PHRASE = {
  brilliant: 'ist brillant',
  great: 'ist großartig',
  best: 'ist der beste Zug',
  excellent: 'ist exzellent',
  good: 'ist gut',
  book: 'ist ein Theoriezug',
  inaccuracy: 'ist eine Ungenauigkeit',
  mistake: 'ist ein Fehler',
  blunder: 'ist ein grober Fehler',
};
const BADGE_TEXT = { brilliant: '!!', great: '!', best: '★', excellent: '✓', good: '✓', book: 'B', inaccuracy: '?!', mistake: '?', blunder: '??' };
export function moveLook(m) {
  if (m.missedWin) return { key: 'miss', text: '✕', color: 'var(--miss)', label: 'Verpasste Gelegenheit', phrase: 'ist eine verpasste Gelegenheit' };
  const c = CLASSES[m.cls];
  return { key: m.cls, text: BADGE_TEXT[m.cls], color: c.color, label: c.label, phrase: PHRASE[m.cls] };
}

const VERDICT_BG = { brilliant: '#159a8b', great: '#2f82b5', best: '#4f9440', excellent: '#5f9a2e', good: '#76866a', book: '#94724e', inaccuracy: '#b98a10', mistake: '#cf7710', blunder: '#cc3f33', miss: '#c24c83' };
function Verdict({ m }) {
  const look = moveLook(m);
  return (
    <div className="verdict" role="status">
      <span className="verdict-icon" style={{ background: VERDICT_BG[look.key] }}>{look.text}</span>
      <strong>{fmtSan(m.san)} {look.phrase}</strong>
      <span className="verdict-eval">{isMate(m) ? 'Matt' : fmtEval(m.evalAfter)}</span>
    </div>
  );
}

function MoveCard({ m }) {
  const err = ERROR_CLASSES.includes(m.cls);
  const tags = [
    m.missedWin && ['bad', 'Verpasster Gewinn'],
    ...(m.missedMotifs || []).map((t) => ['warn', `Übersehen: ${THEME_DE[t] || t}`]),
    ...(m.allowedMotifs || []).map((t) => ['bad', `Zugelassen: ${THEME_DE[t] || t}`]),
    ...(m.tags || []).filter((t) => STRATEGIC_DE[t]).map((t) => ['', STRATEGIC_DE[t]]),
    err && m.category && ['teal', m.category === 'tactical' ? 'Taktischer Fehler' : 'Strategischer Fehler'],
  ].filter(Boolean);
  return (
    <div className="card stack">
      <p>{cleanText(m.explanation)}</p>
      {tags.length > 0 && <div className="row" style={{ gap: 6 }}>{tags.map(([k, l]) => <span key={l} className={`badge ${k}`}>{l}</span>)}</div>}
      <div className="hr" style={{ margin: 0 }} />
      <div className="small muted">
        <strong>Stockfish:</strong> {fmtEval(m.evalBefore)} vor dem Zug{isMate(m) ? ', danach matt' : `, ${fmtEval(m.evalAfter)} danach`}. Gewinnchance für {m.color === 'w' ? 'Weiß' : 'Schwarz'} {Math.round(m.winBefore)} % → {Math.round(m.winAfter)} %.
        {m.bestSan && m.bestUci !== m.uci && <div style={{ marginTop: 4 }}>Am besten war {fmtLine(uciLineToSan(m.fenBefore, m.bestPv, 8), m.ply)}</div>}
      </div>
    </div>
  );
}

function Report({ an, game, myColor, onJump, ply, timeline }) {
  // jump to the next move of this kind (cycles through them on repeated taps)
  const jumpTo = (pred, color) => {
    const list = an.moves.filter((m) => m.color === color && pred(m));
    if (!list.length) return;
    const next = list.find((m) => m.ply + 1 > ply) || list[0];
    onJump(next.ply + 1);
    if (window.matchMedia('(max-width: 899px)').matches) window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const Cell = ({ n, color, pred, tint }) => (
    <td className="mono" style={{ textAlign: 'center', color: tint }}>
      {n > 0 ? <button className="count-btn" style={{ color: tint }} onClick={() => jumpTo(pred, color)} title="Zum Zug springen (mehrmals tippen für den nächsten)">{n}</button> : n}
    </td>
  );
  const rows = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'blunder'];
  const sw = an.summary.w;
  const sb = an.summary.b;
  const firstError = (col) => an.moves.find((m) => m.color === col && ['mistake', 'blunder'].includes(m.cls));
  const course = game.analysis?.courseId && courseById(game.analysis.courseId);
  const turning = myColor && firstError(myColor);
  return (
    <div className="card stack-16">
      <div className="row" style={{ justifyContent: 'space-around' }}>
        <Donut value={sw.accuracy} label={game.white} sub="Genauigkeit Weiß" color="var(--gold)" />
        <Donut value={sb.accuracy} label={game.black} sub="Genauigkeit Schwarz" color="var(--cyan)" />
      </div>
      <div>{timeline}<div className="tiny faint" style={{ marginTop: 6 }}>Verlauf der Partie. Tippe auf eine Stelle, um dorthin zu springen.</div></div>
      {turning && <button className="notice gold" style={{ border: 0, textAlign: 'left', cursor: 'pointer' }} onClick={() => onJump(turning.ply + 1)}><strong>Dein Wendepunkt:</strong> Zug {Math.floor(turning.ply / 2) + 1}, {fmtSan(turning.san)}. Hier ansehen</button>}
      {myColor && !turning && <div className="notice good">Du hast in dieser Partie keinen Fehler gemacht.</div>}
      <table className="table">
        <thead><tr><th>Züge</th><th style={{ textAlign: 'center' }}>Weiß</th><th style={{ textAlign: 'center' }}>Schwarz</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r}>
              <td><span className="row" style={{ gap: 9, flexWrap: 'nowrap' }}><ClsIcon cls={r} size={20} /> {CLASSES[r].label}</span></td>
              <Cell n={sw.counts[r]} color="w" pred={(m) => m.cls === r} tint={CLASSES[r].color} />
              <Cell n={sb.counts[r]} color="b" pred={(m) => m.cls === r} tint={CLASSES[r].color} />
            </tr>
          ))}
          <tr>
            <td><span className="row" style={{ gap: 9, flexWrap: 'nowrap' }}><span className="cls-icon" style={{ background: 'var(--miss)', width: 20, height: 20, fontSize: 11 }}>✕</span> Verpasste Gewinne</span></td>
            <Cell n={sw.missedWins} color="w" pred={(m) => m.missedWin} tint="var(--miss)" />
            <Cell n={sb.missedWins} color="b" pred={(m) => m.missedWin} tint="var(--miss)" />
          </tr>
        </tbody>
      </table>
      <div className="tiny faint">Tippe auf eine Zahl, um zu diesem Zug zu springen. Mehrmals tippen zeigt den nächsten.</div>
      <table className="table">
        <thead><tr><th>Genauigkeit</th><th style={{ textAlign: 'center' }}>Weiß</th><th style={{ textAlign: 'center' }}>Schwarz</th></tr></thead>
        <tbody>
          {['opening', 'middlegame', 'endgame'].map((ph) => (
            <tr key={ph}><td>{PHASE_DE[ph]}</td>{[sw, sb].map((x, i) => <td key={i} style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>{x.byPhase[ph] ? `${Math.round(x.byPhase[ph].accuracy)} %` : '–'}</td>)}</tr>
          ))}
          <tr><td>Verlust pro Zug</td><td style={{ textAlign: 'center' }}>{sw.acpl}</td><td style={{ textAlign: 'center' }}>{sb.acpl}</td></tr>
        </tbody>
      </table>
      {course && <a className="btn" href={`#/akademie/${course.id}`}>{course.name} lernen</a>}
    </div>
  );
}

function MistakeList({ an, myColor, onJump }) {
  if (!an) return <div className="empty small">Die Fehler siehst du nach der Analyse.</div>;
  const list = an.moves.filter((m) => ERROR_CLASSES.includes(m.cls) && (!myColor || m.color === myColor));
  if (!list.length) return <div className="notice good">Keine Ungenauigkeiten oder Fehler{myColor ? ' von dir' : ''}.</div>;
  return (
    <div className="rows">
      {list.map((m) => (
        <button key={m.ply} type="button" className="link-row" style={{ alignItems: 'flex-start' }} onClick={() => onJump(m.ply + 1)}>
          <ClsIcon cls={m.cls} size={26} />
          <span className="link-row-main">
            <strong>{Math.floor(m.ply / 2) + 1}{m.color === 'w' ? '.' : '…'} {fmtSan(m.san)}, besser {fmtSan(m.bestSan)}</strong>
            <span className="link-row-text">{cleanText(m.explanation)}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

function Timeline({ data, ply, onSelect }) {
  const W = 600;
  const H = 70;
  const n = data.length;
  const x = (i) => (n <= 1 ? 0 : (i / (n - 1)) * W);
  const y = (w) => H - (w / 100) * H;
  const pts = [`0,${y(50)}`, ...data.map((d, i) => `${x(i).toFixed(1)},${y(d.w).toFixed(1)}`)];
  return (
    <svg className="timeline" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Verlauf der Bewertung"
      onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); onSelect(Math.round(((e.clientX - r.left) / r.width) * (n - 1)) + 1); }}>
      <path d={`M0,${H} L${pts.join(' L')} L${W},${H} Z`} fill="#f6f3ec" />
      <line x1="0" x2={W} y1={H / 2} y2={H / 2} stroke="#8b8375" strokeDasharray="4 4" />
      {data.map((d, i) => (ERROR_CLASSES.includes(d.cls) || d.cls === 'brilliant' || d.cls === 'great') && (
        <ellipse key={i} cx={x(i)} cy={y(d.w)} rx="6" ry="5" fill={CLASSES[d.cls].color} stroke="#26231f" strokeWidth="1.5" />
      ))}
      {ply > 0 && <line x1={x(ply - 1)} x2={x(ply - 1)} y1="0" y2={H} stroke="#d08a00" strokeWidth="3" />}
    </svg>
  );
}

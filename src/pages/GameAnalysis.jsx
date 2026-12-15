import { useEffect, useMemo, useState, useCallback } from 'react';
import { Chess } from 'chess.js';
import Board from '../components/Board.jsx';
import EnginePanel from '../components/EnginePanel.jsx';
import { EvalBar, MoveList, ClsIcon, Donut, toast, navigate, askConfirm } from '../components/ui.jsx';
import { getGame, onGamesChange, updateGame, deleteGame } from '../lib/db.js';
import { enqueue } from '../lib/analysisQueue.js';
import { useQueue } from './Games.jsx';
import { CLASSES, ERROR_CLASSES } from '../lib/analysis.js';
import { fmtEval, fmtSan, fmtLine } from '../lib/notation.js';
import { uciToObj, uciLineToSan, winPct, PHASE_DE, THEME_DE, START_FEN } from '../lib/chessutil.js';
import { myColorOf, openingName } from '../lib/coach.js';
import { exportPgn, downloadText } from '../lib/pgn.js';
import { soundForMove, playSound } from '../lib/sound.js';
import { STRATEGIC_DE } from '../lib/explain.js';
import { settings, useStore } from '../lib/store.js';
import { courseById } from '../data/openings/index.js';

export default function GameAnalysis({ id }) {
  const [game, setGame] = useState(undefined);
  const [ply, setPly] = useState(0);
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

  if (game === undefined) return <div className="empty">Lädt …</div>;
  if (game === null) return <div className="empty"><div className="big">♟</div>Partie nicht gefunden. <a href="#/partien">Zurück zur Liste</a></div>;

  const isRunning = q.running?.id === game.id;
  const isQueued = q.queued.includes(game.id);

  // current position
  let fen;
  let lastMove;
  if (retry) { fen = retry.fen; lastMove = undefined; }
  else if (variation) { fen = variation.fens[variation.idx]; lastMove = variation.last[variation.idx]; }
  else { fen = data.fens[ply]; lastMove = ply ? [data.moves[ply - 1].from, data.moves[ply - 1].to] : undefined; }
  const cur = !variation && !retry && ply > 0 && an ? an.moves[ply - 1] : null;
  const curEval = retry ? null : variation ? liveLines[0]?.eval : an ? (ply === 0 ? an.moves[0]?.evalBefore : an.moves[ply - 1]?.evalAfter) : liveLines[0]?.eval;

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

  const timelineData = an ? an.moves.map((m) => ({ w: winPct(m.evalAfter.matedSide ? { mate: m.evalAfter.matedSide === 'w' ? -1 : 1 } : m.evalAfter), cls: m.cls, color: m.color })) : null;

  return (
    <div className="stack-16">
      <div className="row between">
        <div className="stack" style={{ gap: 2 }}>
          <h2 style={{ margin: 0 }}>{game.white} <span className="faint">({game.whiteElo || '–'})</span> – {game.black} <span className="faint">({game.blackElo || '–'})</span></h2>
          <div className="small muted">{openingName(game)} · {game.result} · {game.endTime ? new Date(game.endTime).toLocaleDateString('de-DE') : game.date} {game.url && <> · <a href={game.url} target="_blank" rel="noreferrer">auf Chess.com</a></>}</div>
        </div>
        <div className="row">
          {!myColor && (
            <select className="input" style={{ width: 200 }} value="" onChange={(e) => updateGame(game.id, { myColor: e.target.value })}>
              <option value="">Ich war … (zuordnen)</option><option value="w">Weiß ({game.white})</option><option value="b">Schwarz ({game.black})</option>
            </select>
          )}
          <button className="btn sm" onClick={() => downloadText(`${game.white}-${game.black}.pgn`.replace(/\s+/g, '_'), exportPgn(game))}>⇩ PGN</button>
          <button className="btn sm" onClick={() => navigate(`/analyse?fen=${encodeURIComponent(fen)}`)}>Analysebrett</button>
          <button className="btn sm ghost danger" onClick={async () => { if (await askConfirm('Partie löschen?', 'Löschen')) { await deleteGame(game.id); navigate('/partien'); } }}>Löschen</button>
        </div>
      </div>

      <div className="board-layout">
        <div className="board-col">
          {cur && <Verdict m={cur} className="show-sm" />}
          <PlayerBar name={orient === 'white' ? game.black : game.white} elo={orient === 'white' ? game.blackElo : game.whiteElo} acc={an?.summary[orient === 'white' ? 'b' : 'w'].accuracy} color={orient === 'white' ? 'b' : 'w'} />
          <div className="board-and-eval">
            <EvalBar ev={curEval} orientation={orient} />
            <Board fen={fen} orientation={orient} lastMove={lastMove} onMove={onBoardMove} shapes={shapes} movable="turn" badge={badge} highlights={tint} />
          </div>
          <PlayerBar name={orient === 'white' ? game.white : game.black} elo={orient === 'white' ? game.whiteElo : game.blackElo} acc={an?.summary[orient === 'white' ? 'w' : 'b'].accuracy} color={orient === 'white' ? 'w' : 'b'} />
          <div className="row" style={{ justifyContent: 'center' }}>
            <button className="btn" onClick={() => go(0)} title="Anfang (↑)">⏮</button>
            <button className="btn" onClick={() => (variation ? stepVariation(-1) : go(ply - 1))} title="Zurück (←)">◀</button>
            <button className="btn" onClick={() => (variation ? stepVariation(1) : go(ply + 1))} title="Vor (→)">▶</button>
            <button className="btn" onClick={() => go(total)} title="Ende (↓)">⏭</button>
            <button className="btn" onClick={() => setOrientation(orient === 'white' ? 'black' : 'white')} title="Brett drehen (F)">⇅</button>
            <button className={`btn ${showBest ? 'active' : ''}`} onClick={() => setShowBest(!showBest)} title="Pfeile für beste Züge">➚ Pfeile</button>
          </div>
          {timelineData && <Timeline data={timelineData} ply={ply} onSelect={go} />}
        </div>

        <div className="stack-16">
          {!an && (
            <div className="card stack">
              <h3>Partie noch nicht analysiert</h3>
              {isRunning ? (
                <>
                  <div className="small muted">Stockfish analysiert Zug {q.running.done} von {q.running.total} …</div>
                  <div className="progress"><div style={{ width: `${(q.running.done / q.running.total) * 100}%` }} /></div>
                </>
              ) : isQueued ? <div className="small muted">In der Warteschlange …</div> : (
                <button className="btn primary" onClick={() => enqueue([game.id])}>▶ Mit Stockfish analysieren (Tiefe {settings.get().analysisDepth})</button>
              )}
              <div className="tiny faint">Die Analyse läuft lokal in deinem Browser. Die Tiefe stellst du in den Einstellungen oder im Engine-Panel ein.</div>
            </div>
          )}

          {variation && (
            <div className="notice info stack" style={{ gap: 6 }}>
              <div className="row between"><strong className="small">Variante (abweichend von der Partie)</strong><button className="btn sm" onClick={() => setVariation(null)}>↩ Zurück zur Partie</button></div>
              <div className="mono small">{variation.sans.map((s, i) => (
                <span key={i} className="clickable" style={{ marginRight: 6, color: i + 1 === variation.idx ? 'var(--gold-2)' : undefined }} onClick={() => setVariation({ ...variation, idx: i + 1 })}>{fmtLine([s], ((+variation.baseFen.split(' ')[5] - 1) * 2 + (variation.baseFen.split(' ')[1] === 'b' ? 1 : 0)) + i)}</span>
              ))}</div>
            </div>
          )}

          {retry && (
            <div className={`notice ${retry.solved ? 'good' : 'gold'} stack`} style={{ gap: 6 }}>
              <strong>{retry.solved ? 'Gelöst! ✓' : 'Finde den besseren Zug'}</strong>
              <div className="small">{retry.solved ? `Die Engine empfiehlt ${fmtSan(an.moves[retry.ply].bestSan)}.` : `In der Partie wurde ${fmtSan(an.moves[retry.ply].san)} gespielt. Ziehe auf dem Brett. ${retry.tries ? `Versuche: ${retry.tries}` : ''}`}</div>
              <div className="row">
                {!retry.solved && retry.tries >= 2 && <button className="btn sm" onClick={() => setRetry({ ...retry, hint: true })}>Tipp</button>}
                <button className="btn sm" onClick={() => setRetry(null)}>Fertig</button>
              </div>
              {retry.hint && !retry.solved && <div className="small muted">Tipp: Die richtige Figur steht auf {an.moves[retry.ply].bestUci.slice(0, 2)}.</div>}
            </div>
          )}

          {cur && <MoveCard m={cur} onRetry={() => setRetry({ ply: ply - 1, fen: cur.fenBefore, tries: 0 })} onPlayBest={() => setVariation(startVariationFrom(cur.fenBefore, ply - 1, cur.bestPv.slice(0, 10)))} />}

          <div className="tabs">
            <button className={`tab ${tab === 'report' ? 'active' : ''}`} onClick={() => setTab('report')}>Bericht</button>
            <button className={`tab ${tab === 'moves' ? 'active' : ''}`} onClick={() => setTab('moves')}>Züge</button>
            <button className={`tab ${tab === 'mistakes' ? 'active' : ''}`} onClick={() => setTab('mistakes')}>Fehler</button>
          </div>
          {tab === 'report' && (an ? <Report an={an} game={game} myColor={myColor} onJump={go} ply={ply} /> : <MoveList sans={game.sans} current={ply} onSelect={go} />)}
          {tab === 'moves' && <MoveList sans={game.sans} current={ply} onSelect={go} classes={an?.moves.map((m) => m.cls)} />}
          {tab === 'mistakes' && <MistakeList an={an} myColor={myColor} onJump={go} />}

          <EnginePanel fen={fen} onLines={setLiveLines} onPlayLine={playLine} />
        </div>
      </div>
    </div>
  );
}

function PlayerBar({ name, elo, acc, color }) {
  return (
    <div className="player-bar">
      <div className="avatar">{color === 'w' ? '♔' : '♚'}</div>
      <div className="stack" style={{ gap: 0 }}>
        <strong>{name}</strong>
        <span className="tiny faint mono">{elo || ''}</span>
      </div>
      {acc != null && <span className="badge gold" style={{ marginLeft: 'auto' }}>Genauigkeit {acc.toFixed(1)}%</span>}
    </div>
  );
}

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

function Verdict({ m, className = '' }) {
  const look = moveLook(m);
  const num = Math.floor(m.ply / 2) + 1;
  return (
    <div className={`move-verdict ${className}`} style={{ borderColor: look.color }}>
      <span className="move-verdict-icon" style={{ background: look.color }}>{look.text}</span>
      <strong className="move-verdict-text">{num}{m.color === 'w' ? '.' : '…'} {fmtSan(m.san)} {look.phrase}</strong>
      <span className="move-verdict-eval mono">{fmtEval(m.evalAfter)}</span>
    </div>
  );
}

function MoveCard({ m, onRetry, onPlayBest }) {
  const c = CLASSES[m.cls];
  const err = ERROR_CLASSES.includes(m.cls);
  return (
    <div className="stack" style={{ gap: 12 }}>
      <Verdict m={m} className="hide-sm" />
      <div className="card tight explain stack" style={{ gap: 8 }}>
        <div className="row between">
          <div className="small" style={{ fontWeight: 600, color: 'var(--teal)' }}>Trainer-Erklärung · <span style={{ color: c.color }}>{c.label}</span></div>
          <span className="badge">{PHASE_DE[m.phase]}</span>
        </div>
        <p className="small" style={{ margin: 0 }}>{m.explanation}</p>
        {(m.missedMotifs?.length > 0 || m.allowedMotifs?.length > 0 || m.tags?.length > 0 || m.missedWin) && (
          <div className="row small" style={{ gap: 6 }}>
            {m.missedWin && <span className="badge" style={{ color: 'var(--miss)' }}>Verpasster Gewinn</span>}
            {m.missedMotifs?.map((t) => <span key={'m' + t} className="badge warn">übersehen: {THEME_DE[t] || t}</span>)}
            {m.allowedMotifs?.map((t) => <span key={'a' + t} className="badge bad">zugelassen: {THEME_DE[t] || t}</span>)}
            {m.tags?.filter((t) => STRATEGIC_DE[t]).map((t) => <span key={'t' + t} className="badge">{STRATEGIC_DE[t]}</span>)}
            {m.category && err && <span className="badge teal">{m.category === 'tactical' ? 'taktischer Fehler' : 'strategischer Fehler'}</span>}
          </div>
        )}
        {err && (
          <div className="row">
            <button className="btn sm primary" onClick={onRetry}>🎯 Selbst finden</button>
            <button className="btn sm" onClick={onPlayBest}>▶ Engine-Variante nachspielen</button>
          </div>
        )}
      </div>
      <div className="card tight engine-box stack" style={{ gap: 6 }}>
        <div className="small" style={{ fontWeight: 600, color: 'var(--cyan)' }}>Engine-Bewertung dieses Zuges</div>
        <div className="row small mono" style={{ gap: 16 }}>
          <span>vorher {fmtEval(m.evalBefore)}</span>
          <span>nachher {fmtEval(m.evalAfter)}</span>
          <span>Gewinnchance {m.color === 'w' ? 'Weiß' : 'Schwarz'}: {Math.round(m.winBefore)}% → {Math.round(m.winAfter)}%</span>
        </div>
        {m.bestSan && m.bestUci !== m.uci && <div className="small">Bester Zug: <strong className="mono">{fmtSan(m.bestSan)}</strong> · <span className="mono muted">{fmtLine(uciLineToSan(m.fenBefore, m.bestPv, 8), m.ply)}</span></div>}
        {m.bestUci === m.uci && <div className="small muted">Der gespielte Zug ist der Engine-Zug.</div>}
      </div>
    </div>
  );
}

function Report({ an, game, myColor, onJump, ply }) {
  // jump to the next move of this kind (cycles through them on repeated taps)
  const jumpTo = (pred, color) => {
    const list = an.moves.filter((m) => m.color === color && pred(m));
    if (!list.length) return;
    const next = list.find((m) => m.ply + 1 > ply) || list[0];
    onJump(next.ply + 1);
    if (window.matchMedia('(max-width: 900px)').matches) document.querySelector('.board-col')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const Cell = ({ n, color, pred, tint }) => (
    <td className="mono" style={{ textAlign: 'center', color: tint }}>
      {n > 0 ? <button className="count-btn" style={{ color: tint }} onClick={() => jumpTo(pred, color)} title="Zum Zug springen (mehrmals tippen für den nächsten)">{n}</button> : n}
    </td>
  );
  const opening = an.opening || openingName(game);
  const rows = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'blunder'];
  const sw = an.summary.w;
  const sb = an.summary.b;
  const firstError = (col) => an.moves.find((m) => m.color === col && ['mistake', 'blunder'].includes(m.cls));
  return (
    <div className="card stack-16">
      <div className="row" style={{ justifyContent: 'space-around' }}>
        <Donut value={sw.accuracy} label={`${game.white}`} sub="Weiß" color="var(--gold)" />
        <Donut value={sb.accuracy} label={`${game.black}`} sub="Schwarz" color="var(--cyan)" />
      </div>
      <div className="tiny faint">Tippe auf eine Zahl, um zu diesem Zug zu springen. Mehrmals tippen zeigt den nächsten.</div>
      <table className="table">
        <thead><tr><th>Klassifizierung</th><th style={{ textAlign: 'center' }}>Weiß</th><th style={{ textAlign: 'center' }}>Schwarz</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r}>
              <td><span className="row" style={{ gap: 8 }}><ClsIcon cls={r} size={18} /> {CLASSES[r].label}</span></td>
              <Cell n={sw.counts[r]} color="w" pred={(m) => m.cls === r} tint={CLASSES[r].color} />
              <Cell n={sb.counts[r]} color="b" pred={(m) => m.cls === r} tint={CLASSES[r].color} />
            </tr>
          ))}
          <tr>
            <td><span className="row" style={{ gap: 8 }}><span className="cls-icon" style={{ background: 'var(--miss)' }}>✕</span> Verpasste Gewinne</span></td>
            <Cell n={sw.missedWins} color="w" pred={(m) => m.missedWin} tint="var(--miss)" />
            <Cell n={sb.missedWins} color="b" pred={(m) => m.missedWin} tint="var(--miss)" />
          </tr>
          <tr><td>Ø Centipawn-Verlust</td><td className="mono" style={{ textAlign: 'center' }}>{sw.acpl}</td><td className="mono" style={{ textAlign: 'center' }}>{sb.acpl}</td></tr>
        </tbody>
      </table>
      <div>
        <div className="small" style={{ fontWeight: 600, marginBottom: 8 }}>Genauigkeit nach Spielphase</div>
        <table className="table">
          <tbody>
            {['opening', 'middlegame', 'endgame'].map((ph) => (
              <tr key={ph}>
                <td>{PHASE_DE[ph]}</td>
                <td className="mono">{sw.byPhase[ph] ? `${sw.byPhase[ph].accuracy.toFixed(0)}% (${sw.byPhase[ph].errors} F.)` : '–'}</td>
                <td className="mono">{sb.byPhase[ph] ? `${sb.byPhase[ph].accuracy.toFixed(0)}% (${sb.byPhase[ph].errors} F.)` : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="notice small">
        <strong>Eröffnung:</strong> {opening}
        {(() => { const id = game.analysis?.courseId; return id && courseById(id) ? <> · <a href={`#/akademie/${id}`}>in der Akademie lernen</a></> : null; })()}
      </div>
      {myColor && (() => {
        const fe = firstError(myColor);
        return fe ? (
          <div className="notice gold small clickable" onClick={() => onJump(fe.ply + 1)}>
            <strong>Wendepunkt für dich:</strong> Zug {Math.floor(fe.ply / 2) + 1} ({fmtSan(fe.san)}) – {CLASSES[fe.cls].label}. Klicke, um dorthin zu springen.
          </div>
        ) : <div className="notice good small">Kein Fehler oder grober Fehler von dir in dieser Partie – stark gespielt!</div>;
      })()}
    </div>
  );
}

function MistakeList({ an, myColor, onJump }) {
  if (!an) return <div className="card empty small">Erst nach der Analyse verfügbar.</div>;
  const list = an.moves.filter((m) => ERROR_CLASSES.includes(m.cls) && (!myColor || m.color === myColor));
  return (
    <div className="card stack" style={{ maxHeight: 480, overflowY: 'auto' }}>
      {!list.length && <div className="empty small">Keine Ungenauigkeiten oder Fehler {myColor ? 'von dir' : ''} – hervorragend!</div>}
      {list.map((m) => (
        <div key={m.ply} className="list-item clickable" style={{ alignItems: 'flex-start' }} onClick={() => onJump(m.ply + 1)}>
          <ClsIcon cls={m.cls} size={22} />
          <div className="stack" style={{ gap: 2 }}>
            <strong className="small">{Math.floor(m.ply / 2) + 1}{m.color === 'w' ? '.' : '…'} {fmtSan(m.san)} <span className="faint">(besser {fmtSan(m.bestSan)})</span> · {PHASE_DE[m.phase]}</strong>
            <span className="tiny muted">{m.explanation}</span>
          </div>
        </div>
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
  const area = `M0,${H} L${pts.join(' L')} L${W},${H} Z`;
  return (
    <div className="card tight" style={{ padding: 8 }}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 70, display: 'block', cursor: 'pointer', borderRadius: 8, background: '#2b2b2b' }}
        onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); const i = Math.round(((e.clientX - r.left) / r.width) * (n - 1)); onSelect(i + 1); }}>
        <path d={area} fill="#f2f2f2" opacity="0.92" />
        <line x1="0" x2={W} y1={H / 2} y2={H / 2} stroke="#888" strokeDasharray="4 4" strokeWidth="1" />
        {data.map((d, i) => (ERROR_CLASSES.includes(d.cls) || d.cls === 'brilliant' || d.cls === 'great') && (
          <circle key={i} cx={x(i)} cy={y(d.w)} r="4" fill={CLASSES[d.cls].color} stroke="#000" strokeWidth="1" />
        ))}
        {ply > 0 && <line x1={x(ply - 1)} x2={x(ply - 1)} y1="0" y2={H} stroke="var(--gold)" strokeWidth="2" />}
      </svg>
      <div className="row between tiny faint" style={{ marginTop: 4 }}><span>Zugqualitäts-Zeitleiste – klicken zum Springen</span><span>{n} Halbzüge</span></div>
    </div>
  );
}

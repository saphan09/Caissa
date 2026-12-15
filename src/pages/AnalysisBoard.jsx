import { useEffect, useState } from 'react';
import { Chess, validateFen } from 'chess.js';
import Board, { pieceUrl } from '../components/Board.jsx';
import EnginePanel from '../components/EnginePanel.jsx';
import { EvalBar, MoveList, navigate, toast } from '../components/ui.jsx';
import { START_FEN, uciToObj } from '../lib/chessutil.js';
import { describeMove } from '../lib/explain.js';
import { soundForMove } from '../lib/sound.js';
import { parseGame, downloadText } from '../lib/pgn.js';
import { saveGames, gameKey } from '../lib/db.js';
import { settings, useStore } from '../lib/store.js';

export default function AnalysisBoard({ query, editor = false }) {
  const initial = query?.get('fen') || START_FEN;
  const [mode, setMode] = useState(editor ? 'edit' : 'analyse');
  const [startFen, setStartFen] = useState(initial);
  const [line, setLine] = useState([]); // move objects
  const [idx, setIdx] = useState(0);
  const [orientation, setOrientation] = useState('white');
  const [lines, setLines] = useState([]);
  const [fenInput, setFenInput] = useState('');
  const [pgnInput, setPgnInput] = useState('');
  useStore(settings, (s) => s.notation);

  useEffect(() => { if (editor) setMode('edit'); }, [editor]);

  const fens = [startFen];
  {
    const c = new Chess(startFen);
    for (const m of line) { c.move(m.san); fens.push(c.fen()); }
  }
  const fen = fens[idx];
  const last = idx ? [line[idx - 1].from, line[idx - 1].to] : undefined;

  useEffect(() => {
    const k = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) || mode !== 'analyse') return;
      if (e.key === 'ArrowLeft') setIdx((i) => Math.max(0, i - 1));
      if (e.key === 'ArrowRight') setIdx((i) => Math.min(line.length, i + 1));
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [line.length, mode]);

  function onMove(m) {
    soundForMove(m);
    if (idx < line.length && line[idx].san === m.san) { setIdx(idx + 1); return true; }
    setLine([...line.slice(0, idx), m]);
    setIdx(idx + 1);
    return true;
  }
  function playPv(pv) {
    const c = new Chess(fen);
    const add = [];
    for (const u of pv.slice(0, 10)) { try { add.push(c.move(uciToObj(u))); } catch { break; } }
    setLine([...line.slice(0, idx), ...add]);
    setIdx(idx + 1);
  }
  function loadFen(f) {
    const v = validateFen(f.trim());
    if (!v.ok) { toast(`Ungültige FEN: ${v.error}`, 'bad'); return; }
    setStartFen(f.trim()); setLine([]); setIdx(0); setMode('analyse');
  }
  function loadPgn() {
    try {
      const g = parseGame(pgnInput);
      const c = new Chess(g.startFen);
      const mv = g.sans.map((s) => c.move(s));
      setStartFen(g.startFen); setLine(mv); setIdx(0); setMode('analyse');
    } catch (e) { toast(`PGN konnte nicht gelesen werden: ${e.message}`, 'bad'); }
  }
  async function saveAsGame() {
    if (!line.length) return;
    const g = { source: 'analysis', white: 'Analyse', black: 'Analyse', result: '*', date: new Date().toISOString().slice(0, 10).replace(/-/g, '.'), startFen, sans: line.map((m) => m.san), clocks: [], timeClass: 'unbekannt' };
    g.id = gameKey(g);
    await saveGames([g]);
    navigate(`/analyse/${encodeURIComponent(g.id)}`);
  }
  function exportLine() {
    const c = new Chess(startFen);
    if (startFen !== START_FEN) { c.setHeader('SetUp', '1'); c.setHeader('FEN', startFen); }
    line.forEach((m) => c.move(m.san));
    downloadText('caissa-analyse.pgn', c.pgn());
  }

  if (mode === 'edit') return <Editor startFen={fen} onDone={(f) => loadFen(f)} onCancel={() => setMode('analyse')} />;

  const bestHint = lines[0]?.pv?.[0];
  return (
    <div className="board-layout">
      <div className="board-col">
        <div className="board-and-eval">
          <EvalBar ev={lines[0]?.eval} orientation={orientation} />
          <Board fen={fen} orientation={orientation} lastMove={last} onMove={onMove} shapes={bestHint ? [{ orig: bestHint.slice(0, 2), dest: bestHint.slice(2, 4), brush: 'blue' }] : []} />
        </div>
        <div className="row" style={{ justifyContent: 'center' }}>
          <button className="btn" onClick={() => setIdx(0)}>⏮</button>
          <button className="btn" onClick={() => setIdx(Math.max(0, idx - 1))}>◀</button>
          <button className="btn" onClick={() => setIdx(Math.min(line.length, idx + 1))}>▶</button>
          <button className="btn" onClick={() => setIdx(line.length)}>⏭</button>
          <button className="btn" onClick={() => setOrientation(orientation === 'white' ? 'black' : 'white')}>⇅ Drehen</button>
          <button className="btn" onClick={() => setMode('edit')}>✎ Stellung aufbauen</button>
        </div>
      </div>
      <div className="stack-16">
        <div className="card stack">
          <div className="row between"><h3 style={{ margin: 0 }}>Analysebrett</h3><span className="badge">{new Chess(fen).turn() === 'w' ? 'Weiß am Zug' : 'Schwarz am Zug'}</span></div>
          <p className="small muted" style={{ margin: 0 }}>Ziehe Figuren frei, probiere Varianten aus oder klicke eine Engine-Variante an, um sie nachzuspielen. Rechtsklick zieht Pfeile und Kreise.</p>
          {line.length > 0 && <MoveList sans={line.map((m) => m.san)} current={idx} onSelect={setIdx} startPly={plyOf(startFen)} />}
          {idx > 0 && <div className="notice small explain"><strong style={{ color: 'var(--teal)' }}>Erklärung: </strong>{describeMove(fens[idx - 1], line[idx - 1].san)}.</div>}
          <div className="row">
            <button className="btn sm" onClick={() => { setLine([]); setIdx(0); setStartFen(START_FEN); }}>Grundstellung</button>
            <button className="btn sm" disabled={!line.length} onClick={() => { setLine(line.slice(0, idx)); }}>Ab hier löschen</button>
            <button className="btn sm" disabled={!line.length} onClick={exportLine}>⇩ PGN</button>
            <button className="btn sm" disabled={!line.length} onClick={saveAsGame}>Als Partie analysieren</button>
            <button className="btn sm primary" onClick={() => navigate(`/spielen?fen=${encodeURIComponent(fen)}`)}>♞ Gegen Stockfish weiterspielen</button>
          </div>
        </div>
        <EnginePanel fen={fen} onLines={setLines} onPlayLine={playPv} />
        <div className="card stack">
          <label className="field">FEN laden
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <input className="input mono" value={fenInput} onChange={(e) => setFenInput(e.target.value)} placeholder={fen} />
              <button className="btn" onClick={() => loadFen(fenInput || fen)}>Laden</button>
            </div>
          </label>
          <div className="row small"><span className="faint">Aktuelle FEN:</span><code className="mono tiny" style={{ wordBreak: 'break-all' }}>{fen}</code><button className="btn sm ghost" onClick={() => navigator.clipboard?.writeText(fen).then(() => toast('FEN kopiert'))}>⧉</button></div>
          <label className="field">PGN laden
            <textarea className="input" style={{ minHeight: 80 }} value={pgnInput} onChange={(e) => setPgnInput(e.target.value)} placeholder="1. e4 e5 2. Nf3 ..." />
          </label>
          <button className="btn sm" disabled={!pgnInput.trim()} onClick={loadPgn}>PGN laden</button>
        </div>
      </div>
    </div>
  );
}

function plyOf(fen) { const p = fen.split(' '); return (+p[5] - 1) * 2 + (p[1] === 'b' ? 1 : 0); }

const PALETTE = ['K', 'Q', 'R', 'B', 'N', 'P', 'k', 'q', 'r', 'b', 'n', 'p'];

function Editor({ startFen, onDone, onCancel }) {
  const s = useStore(settings);
  const parts = startFen.split(' ');
  const [placement, setPlacement] = useState(parts[0]);
  const [turn, setTurn] = useState(parts[1] || 'w');
  const [castle, setCastle] = useState(parts[2] || '-');
  const [tool, setTool] = useState(null);
  const [orientation, setOrientation] = useState('white');
  const fen = `${placement} ${turn} ${castle || '-'} - 0 1`;
  const valid = validateFen(fen);

  function setSquare(sq, piece) {
    const grid = placementToGrid(placement);
    const f = sq.charCodeAt(0) - 97;
    const r = 8 - +sq[1];
    grid[r][f] = piece;
    setPlacement(gridToPlacement(grid));
  }
  function toggleCastle(ch) {
    let c = castle === '-' ? '' : castle;
    c = c.includes(ch) ? c.replace(ch, '') : 'KQkq'.split('').filter((x) => x === ch || c.includes(x)).join('');
    setCastle(c || '-');
  }

  return (
    <div className="board-layout">
      <div className="board-col">
        <Board fen={fen} orientation={orientation} editor onEditorChange={(f) => setPlacement(f.split(' ')[0])} onSquareClick={(sq) => tool && setSquare(sq, tool === 'x' ? null : tool)} />
      </div>
      <div className="stack-16">
        <div className="card stack-16">
          <h3>Stellung aufbauen</h3>
          <p className="small muted" style={{ margin: 0 }}>Wähle eine Figur und klicke auf ein Feld, um sie zu setzen. Figuren lassen sich frei verschieben; vom Brett gezogene Figuren werden entfernt.</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 6 }}>
            {PALETTE.map((p) => (
              <button key={p} className={`btn ${tool === p ? 'active' : ''}`} style={{ padding: 4, height: 52 }} onClick={() => setTool(tool === p ? null : p)} title={p}>
                <img src={pieceUrl(s.pieces, p === p.toUpperCase() ? 'w' : 'b', p.toLowerCase())} alt={p} style={{ width: 40, height: 40 }} />
              </button>
            ))}
          </div>
          <div className="row">
            <button className={`btn sm ${tool === 'x' ? 'active' : ''}`} onClick={() => setTool(tool === 'x' ? null : 'x')}>🗑 Entfernen</button>
            <button className="btn sm" onClick={() => { setPlacement('8/8/8/8/8/8/8/8'); setCastle('-'); }}>Leeres Brett</button>
            <button className="btn sm" onClick={() => { setPlacement(START_FEN.split(' ')[0]); setCastle('KQkq'); setTurn('w'); }}>Grundstellung</button>
            <button className="btn sm" onClick={() => setOrientation(orientation === 'white' ? 'black' : 'white')}>⇅</button>
          </div>
          <div className="row">
            <span className="small">Am Zug:</span>
            <button className={`btn sm ${turn === 'w' ? 'active' : ''}`} onClick={() => setTurn('w')}>Weiß</button>
            <button className={`btn sm ${turn === 'b' ? 'active' : ''}`} onClick={() => setTurn('b')}>Schwarz</button>
          </div>
          <div className="row small">
            <span>Rochade:</span>
            {[['K', 'Weiß 0-0'], ['Q', 'Weiß 0-0-0'], ['k', 'Schwarz 0-0'], ['q', 'Schwarz 0-0-0']].map(([c, l]) => (
              <label key={c} className="row" style={{ gap: 4 }}><input type="checkbox" checked={castle.includes(c)} onChange={() => toggleCastle(c)} />{l}</label>
            ))}
          </div>
          <code className="mono tiny" style={{ wordBreak: 'break-all' }}>{fen}</code>
          {!valid.ok && <div className="notice bad small">Stellung ungültig: {translateFenError(valid.error)}</div>}
          <div className="row">
            <button className="btn primary" disabled={!valid.ok} onClick={() => onDone(fen)}>⌕ Stellung analysieren</button>
            <button className="btn" disabled={!valid.ok} onClick={() => navigate(`/spielen?fen=${encodeURIComponent(fen)}`)}>♞ Gegen Stockfish spielen</button>
            <button className="btn ghost" onClick={onCancel}>Abbrechen</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function translateFenError(e = '') {
  if (/king/i.test(e)) return 'Jede Seite braucht genau einen König.';
  if (/pawn/i.test(e)) return 'Bauern dürfen nicht auf der ersten oder achten Reihe stehen.';
  if (/castl/i.test(e)) return 'Rochaderechte passen nicht zur Stellung von König/Turm.';
  return e;
}

function placementToGrid(p) {
  return p.split('/').map((row) => {
    const out = [];
    for (const ch of row) { if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) out.push(null); else out.push(ch); }
    return out;
  });
}
function gridToPlacement(g) {
  return g.map((row) => {
    let s = '';
    let n = 0;
    for (const c of row) { if (!c) n++; else { if (n) { s += n; n = 0; } s += c; } }
    if (n) s += n;
    return s;
  }).join('/');
}

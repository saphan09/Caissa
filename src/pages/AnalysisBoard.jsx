import { useEffect, useState } from 'react';
import { Chess, validateFen } from 'chess.js';
import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, FlipVertical2, Copy, Eraser } from 'lucide-react';
import Board from '../components/Board.jsx';
import { pieceUrl } from '../data/looks.js';
import { Stage, Section } from '../components/layout.jsx';
import EnginePanel from '../components/EnginePanel.jsx';
import { EvalBar, MoveList, MoveStrip, navigate, toast } from '../components/ui.jsx';
import { START_FEN, uciToObj } from '../lib/chessutil.js';
import { describeMove } from '../lib/explain.js';
import { soundForMove } from '../lib/sound.js';
import { parseGame, downloadText } from '../lib/pgn.js';
import { saveGames, gameKey } from '../lib/db.js';
import { settings, useStore, dayKey } from '../lib/store.js';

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
    const g = { source: 'analysis', white: 'Analyse', black: 'Analyse', result: '*', date: dayKey().replace(/-/g, '.'), startFen, sans: line.map((m) => m.san), clocks: [], timeClass: 'unbekannt' };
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
  const flip = () => setOrientation(orientation === 'white' ? 'black' : 'white');
  return (
    <Stage
      dock
      board={
        <div className="board-and-eval">
          <EvalBar ev={lines[0]?.eval} orientation={orientation} />
          <Board fen={fen} orientation={orientation} lastMove={last} onMove={onMove} shapes={bestHint ? [{ orig: bestHint.slice(0, 2), dest: bestHint.slice(2, 4), brush: 'blue' }] : []} />
        </div>
      }
      controls={<>
        <button className="btn" aria-label="Zum Anfang" disabled={!idx} onClick={() => setIdx(0)}><ChevronFirst size={23} /></button>
        <button className="btn" aria-label="Zug zurück" disabled={!idx} onClick={() => setIdx(Math.max(0, idx - 1))}><ChevronLeft size={24} /></button>
        <button className="btn" aria-label="Zug vor" disabled={idx >= line.length} onClick={() => setIdx(Math.min(line.length, idx + 1))}><ChevronRight size={24} /></button>
        <button className="btn" aria-label="Zum Ende" disabled={idx >= line.length} onClick={() => setIdx(line.length)}><ChevronLast size={23} /></button>
        <button className="btn" aria-label="Brett drehen" onClick={flip}><FlipVertical2 size={21} /></button>
      </>}
    >
      <div className="stage-title"><h2>{new Chess(fen).turn() === 'w' ? 'Weiß am Zug' : 'Schwarz am Zug'}</h2><p>Zieh Figuren auf dem Brett oder tippe eine Variante von Stockfish an.</p></div>
      {line.length > 0 && <div className="only-stacked"><MoveStrip sans={line.map((m) => m.san)} current={idx} onSelect={setIdx} /></div>}
      {idx > 0 && <div className="notice">{describeMove(fens[idx - 1], line[idx - 1].san)}.</div>}
      <EnginePanel fen={fen} onLines={setLines} onPlayLine={playPv} />
      {line.length > 0 && <div className="only-wide"><MoveList sans={line.map((m) => m.san)} current={idx} onSelect={setIdx} startPly={plyOf(startFen)} /></div>}
      <div className="row">
        <button className="btn sm" onClick={() => setMode('edit')}>Stellung aufbauen</button>
        <button className="btn sm" onClick={() => navigate(`/spielen?fen=${encodeURIComponent(fen)}`)}>Gegen Stockfish weiterspielen</button>
        <button className="btn sm" onClick={() => { setLine([]); setIdx(0); setStartFen(START_FEN); }}>Grundstellung</button>
        {line.length > 0 && <>
          <button className="btn sm" disabled={idx >= line.length} onClick={() => setLine(line.slice(0, idx))}>Züge ab hier löschen</button>
          <button className="btn sm" onClick={saveAsGame}>Als Partie speichern</button>
          <button className="btn sm" onClick={exportLine}>Als PGN</button>
        </>}
      </div>
      <Section title="Stellung oder Partie laden">
        <div className="card stack-16">
          <label className="field">FEN
            <span className="row" style={{ flexWrap: 'nowrap' }}>
              <input className="input" value={fenInput} onChange={(e) => setFenInput(e.target.value)} placeholder={fen} />
              <button className="btn" disabled={!fenInput.trim()} onClick={() => loadFen(fenInput)}>Laden</button>
            </span>
          </label>
          <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => navigator.clipboard?.writeText(fen).then(() => toast('FEN kopiert'))}><Copy size={16} /> Aktuelle FEN kopieren</button>
          <label className="field">PGN
            <textarea className="input" style={{ minHeight: 90 }} value={pgnInput} onChange={(e) => setPgnInput(e.target.value)} placeholder="1. e4 e5 2. Nf3 ..." />
          </label>
          <button className="btn" disabled={!pgnInput.trim()} onClick={loadPgn}>PGN laden</button>
        </div>
      </Section>
    </Stage>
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
    <Stage
      dock
      board={<Board fen={fen} orientation={orientation} editor onEditorChange={(f) => setPlacement(f.split(' ')[0])} onSquareClick={(sq) => tool && setSquare(sq, tool === 'x' ? null : tool)} />}
      controls={<>
        <button className="btn" onClick={onCancel}>Abbrechen</button>
        <button className="btn primary" disabled={!valid.ok} onClick={() => onDone(fen)}>Stellung analysieren</button>
      </>}
    >
      <div className="palette">
        {PALETTE.map((p) => (
          <button key={p} type="button" className={tool === p ? 'active' : ''} aria-pressed={tool === p} onClick={() => setTool(tool === p ? null : p)} title={p}>
            <img src={pieceUrl(s.pieces, p === p.toUpperCase() ? 'w' : 'b', p.toLowerCase())} alt={p} />
          </button>
        ))}
      </div>
      <p className="muted small">Wähle eine Figur und tippe auf ein Feld. Figuren lassen sich auch verschieben oder vom Brett ziehen.</p>
      {!valid.ok && <div className="notice bad">{translateFenError(valid.error)}</div>}
      <div className="row">
        <button className={`btn sm ${tool === 'x' ? 'active' : ''}`} onClick={() => setTool(tool === 'x' ? null : 'x')}><Eraser size={17} /> Entfernen</button>
        <button className="btn sm" onClick={() => { setPlacement('8/8/8/8/8/8/8/8'); setCastle('-'); }}>Leeres Brett</button>
        <button className="btn sm" onClick={() => { setPlacement(START_FEN.split(' ')[0]); setCastle('KQkq'); setTurn('w'); }}>Grundstellung</button>
        <button className="btn sm" aria-label="Brett drehen" onClick={() => setOrientation(orientation === 'white' ? 'black' : 'white')}><FlipVertical2 size={17} /></button>
      </div>
      <Section title="Am Zug">
        <div className="choices">
          {[['w', 'Weiß'], ['b', 'Schwarz']].map(([k, l]) => <button key={k} className={`choice ${turn === k ? 'active' : ''}`} onClick={() => setTurn(k)}><span className={`player-dot ${k}`} />{l}</button>)}
        </div>
      </Section>
      <Section title="Rochade noch erlaubt">
        <div className="card tight grid" style={{ gridTemplateColumns: '1fr 1fr', gap: '0 12px' }}>
          {[['K', 'Weiß kurz'], ['Q', 'Weiß lang'], ['k', 'Schwarz kurz'], ['q', 'Schwarz lang']].map(([c, l]) => (
            <label key={c} className="check"><input type="checkbox" checked={castle.includes(c)} onChange={() => toggleCastle(c)} />{l}</label>
          ))}
        </div>
      </Section>
      <button className="btn" disabled={!valid.ok} onClick={() => navigate(`/spielen?fen=${encodeURIComponent(fen)}`)}>Gegen Stockfish spielen</button>
      <code className="mono tiny muted" style={{ wordBreak: 'break-all' }}>{fen}</code>
    </Stage>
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

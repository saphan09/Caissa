// Live Stockfish panel: multi-PV lines, depth control; lines can be played out on the board.
import { useEffect, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { liveEngine } from '../lib/engine.js';
import { fmtEval, fmtLine } from '../lib/notation.js';
import { uciLineToSan } from '../lib/chessutil.js';
import { settings, useStore } from '../lib/store.js';

export default function EnginePanel({ fen, onLines, onPlayLine, enabled = true, compact = false }) {
  const s = useStore(settings);
  const [on, setOn] = useState(enabled);
  const [lines, setLines] = useState([]);
  const [depth, setDepth] = useState(0);
  const [nps, setNps] = useState(0);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState(null);
  const linesRef = useRef(onLines);
  linesRef.current = onLines;

  useEffect(() => () => linesRef.current?.([]), []);

  useEffect(() => {
    if (!on || !fen) { setLines([]); linesRef.current?.([]); return undefined; }
    let alive = true;
    const ch = new Chess(fen);
    if (ch.isGameOver()) {
      setLines([]); setDepth(0); linesRef.current?.([]);
      return undefined;
    }
    setRunning(true);
    const eng = liveEngine();
    const t = setTimeout(() => {
      eng.analyse(fen, {
        depth: s.analysisDepth + 4,
        multipv: s.engineLines,
        onInfo: (ls, d) => {
          if (!alive) return;
          setLines(ls);
          setDepth(d);
          setNps(ls[0]?.nps || 0);
          linesRef.current?.(ls);
        },
      }).then(() => alive && setRunning(false)).catch((e) => { setError(String(e.message || e)); setRunning(false); });
    }, 60);
    return () => { alive = false; clearTimeout(t); eng.stop(); };
  }, [fen, on, s.analysisDepth, s.engineLines]);

  const ply = (() => { const p = fen.split(' '); return (+p[5] - 1) * 2 + (p[1] === 'b' ? 1 : 0); })();

  return (
    <div className="card stack">
      <div className="row between">
        <div><h3>Stockfish 19</h3>{on && <div className="muted small">Tiefe {depth}{running ? ', rechnet …' : ''}{nps && !compact ? `, ${Math.round(nps / 1000)} Tsd. Stellungen/s` : ''}</div>}</div>
        <button type="button" className={`switch ${on ? 'on' : ''}`} onClick={() => setOn(!on)} aria-pressed={on} aria-label="Engine an oder aus" />
      </div>
      {error && <div className="notice bad">Stockfish konnte nicht starten: {error}</div>}
      {on && (
        <div className="engine-lines">
          {lines.map((l, i) => (
            <button key={i} type="button" className="engine-line" onClick={() => onPlayLine?.(l.pv)} title="Variante auf dem Brett nachspielen">
              <span className={`score ${(l.eval.mate != null ? l.eval.mate > 0 : l.eval.cp >= 0) ? 'w' : 'b'}`}>{fmtEval(l.eval)}</span>
              <span className="pv">{fmtLine(uciLineToSan(fen, l.pv, compact ? 6 : 12), ply)}</span>
            </button>
          ))}
          {!lines.length && <div className="muted small">{new Chess(fen).isGameOver() ? 'Die Partie ist hier zu Ende.' : 'Rechnet …'}</div>}
        </div>
      )}
      {!compact && on && (
        <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <label className="field">Tiefe
            <select className="input" value={s.analysisDepth} onChange={(e) => settings.set({ analysisDepth: +e.target.value })}>
              {[...new Set([8, 10, 12, 14, 16, 18, 20, 22, s.analysisDepth])].sort((a, b) => a - b).map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
          <label className="field">Varianten
            <select className="input" value={s.engineLines} onChange={(e) => settings.set({ engineLines: +e.target.value })}>
              {[1, 2, 3, 4, 5].map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
        </div>
      )}
    </div>
  );
}

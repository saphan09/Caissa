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
    <div className="card tight engine-box stack" style={{ gap: 10 }}>
      <div className="row between">
        <div className="row" style={{ gap: 8 }}>
          <strong className="small">Engine-Bewertung</strong>
          <span className="badge teal">Stockfish 19</span>
        </div>
        <div className="row" style={{ gap: 8 }}>
          {on && <span className="tiny faint mono">Tiefe {depth}{running ? '…' : ''}{nps ? ` · ${Math.round(nps / 1000)}k kN/s`.replace('k kN', ' kN') : ''}</span>}
          <button className={`switch ${on ? 'on' : ''}`} onClick={() => setOn(!on)} aria-label="Engine an/aus" />
        </div>
      </div>
      {error && <div className="notice bad small">Engine-Fehler: {error}</div>}
      {on && (
        <div className="engine-lines">
          {lines.map((l, i) => {
            const sans = uciLineToSan(fen, l.pv, compact ? 6 : 12);
            const pos = (l.eval.mate != null ? l.eval.mate > 0 : l.eval.cp >= 0);
            return (
              <div key={i} className="engine-line" onClick={() => onPlayLine?.(l.pv)} title="Variante auf dem Brett nachspielen">
                <span className={`score ${pos ? 'w' : 'b'}`}>{fmtEval(l.eval)}</span>
                <span className="pv">{fmtLine(sans, ply)}</span>
              </div>
            );
          })}
          {!lines.length && <div className="small faint">{new Chess(fen).isGameOver() ? 'Partie beendet.' : 'Berechne …'}</div>}
        </div>
      )}
      {!compact && on && (
        <div className="row small" style={{ gap: 12 }}>
          <label className="row" style={{ gap: 6 }}>Tiefe
            <select className="input" style={{ width: 80, padding: '4px 8px' }} value={s.analysisDepth} onChange={(e) => settings.set({ analysisDepth: +e.target.value })}>
              {[8, 10, 12, 14, 16, 18, 20, 22].map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
          <label className="row" style={{ gap: 6 }}>Varianten
            <select className="input" style={{ width: 70, padding: '4px 8px' }} value={s.engineLines} onChange={(e) => settings.set({ engineLines: +e.target.value })}>
              {[1, 2, 3, 4, 5].map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
          <span className="faint tiny">Live-Analyse rechnet bis Tiefe {s.analysisDepth + 4}</span>
        </div>
      )}
    </div>
  );
}

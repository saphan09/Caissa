// Small shared UI components
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { winPct, evalScore } from '../lib/chessutil.js';
import { fmtEval, fmtSan } from '../lib/notation.js';
import { CLASSES } from '../lib/analysis.js';
import { boardById, pieceUrl } from '../data/looks.js';
import { settings, useStore } from '../lib/store.js';

/* ---------- router ---------- */
function getHash() { return window.location.hash.replace(/^#/, '') || '/'; }
export function useRoute() {
  const h = useSyncExternalStore((cb) => { window.addEventListener('hashchange', cb); return () => window.removeEventListener('hashchange', cb); }, getHash);
  const [path, query = ''] = h.split('?');
  return { path, parts: path.split('/').filter(Boolean), query: new URLSearchParams(query) };
}
export const navigate = (to) => { window.location.hash = to; };

/* ---------- toasts ---------- */
const toastSubs = new Set();
let toasts = [];
export function toast(text, kind = 'info') {
  const id = Math.random();
  toasts = [...toasts, { id, text, kind }];
  toastSubs.forEach((f) => f());
  setTimeout(() => { toasts = toasts.filter((t) => t.id !== id); toastSubs.forEach((f) => f()); }, 3800);
}
export function Toasts() {
  const list = useSyncExternalStore((cb) => { toastSubs.add(cb); return () => toastSubs.delete(cb); }, () => toasts);
  return (
    <div className="toast-wrap">
      {list.map((t) => (
        <div key={t.id} className={`toast notice ${t.kind}`}>{t.text}</div>
      ))}
    </div>
  );
}

/* ---------- eval bar ---------- */
/** Vertical next to the board; on phones CSS lays the same bar flat above it. */
export function EvalBar({ ev, orientation = 'white' }) {
  const w = ev ? winPct(ev) : 50;
  const flipped = orientation === 'black';
  const whiteAhead = evalScore(ev) >= 0;
  return (
    <div className={`eval-bar ${flipped ? 'flipped' : ''} ${whiteAhead ? 'white-ahead' : 'black-ahead'}`} style={{ '--w': `${w}%` }} title={`Bewertung ${fmtEval(ev)}`}>
      <div className="white-part" />
      <div className="eval-text">{ev ? (ev.mate != null ? `M${Math.abs(ev.mate)}` : Math.abs(ev.cp / 100).toFixed(1).replace('.', ',')) : ''}</div>
    </div>
  );
}

/* ---------- classification icon ---------- */
export function ClsIcon({ cls, size = 18 }) {
  const c = CLASSES[cls];
  if (!c) return null;
  return (
    <span className="cls-icon" title={c.label} style={{ background: c.color, width: size, height: size, fontSize: size * 0.55 }}>
      {c.short === '👍' ? '✓' : c.short === '📖' ? 'B' : c.short}
    </span>
  );
}

/* ---------- move list ---------- */
export function MoveList({ sans, current, onSelect, classes, startPly = 0 }) {
  useStore(settings, (s) => s.notation);
  const rows = [];
  const offset = startPly % 2;
  const total = sans.length + offset;
  for (let i = 0; i < total; i += 2) {
    rows.push(i);
  }
  const boxRef = useRef(null);
  // Keep the current move visible by scrolling only the move list itself,
  // never the page (scrollIntoView would jump the whole page down on phones).
  useEffect(() => {
    const box = boxRef.current;
    const el = box?.querySelector('.mv.current');
    if (!box || !el) return;
    const b = box.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (r.top < b.top) box.scrollTop += r.top - b.top - 4;
    else if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom + 4;
  }, [current, sans.length]);
  return (
    <div className="moves" ref={boxRef}>
      {rows.map((r) => {
        const num = Math.floor((startPly - offset + r) / 2) + 1;
        const a = r - offset;
        const b = r + 1 - offset;
        return [
          <div key={'n' + r} className="num">{num}.</div>,
          cell(a),
          cell(b),
        ];
      })}
    </div>
  );
  function cell(i) {
    if (i < 0 || i >= sans.length) return <div key={'e' + i} className="mv" />;
    return (
      <button type="button" key={'m' + i} className={`mv ${current === i + 1 ? 'current' : ''}`} onClick={() => onSelect?.(i + 1)}>
        {classes?.[i] && <ClsIcon cls={classes[i]} size={16} />}
        {fmtSan(sans[i])}
      </button>
    );
  }
}

/** One scrolling line of moves for phones: tap a move to jump there */
export function MoveStrip({ sans, current, onSelect, classes }) {
  useStore(settings, (s) => s.notation);
  const box = useRef(null);
  useEffect(() => {
    const b = box.current;
    const el = b?.querySelector('.current');
    if (b) b.scrollTo({ left: el ? el.offsetLeft - (b.clientWidth - el.offsetWidth) / 2 : 0, behavior: 'smooth' });
  }, [current, sans.length]);
  return (
    <div className="move-strip" ref={box}>
      {sans.map((s, i) => (
        <button key={i} type="button" className={current === i + 1 ? 'current' : ''} onClick={() => onSelect(i + 1)}>
          {i % 2 === 0 && <span className="faint">{i / 2 + 1}.</span>}
          {classes?.[i] && ['brilliant', 'great', 'inaccuracy', 'mistake', 'blunder'].includes(classes[i]) && <ClsIcon cls={classes[i]} size={15} />}
          {fmtSan(s)}
        </button>
      ))}
    </div>
  );
}

/* ---------- mini board (static, image based, in the user's own board and pieces) ---------- */
export function MiniBoard({ fen, orientation = 'white' }) {
  const s = useStore(settings);
  const { light, dark } = boardById(s.board);
  const cells = [];
  fen.split(' ')[0].split('/').forEach((row, r) => {
    let f = 0;
    for (const ch of row) {
      const n = /\d/.test(ch) ? +ch : 1;
      for (let k = 0; k < n; k++) cells.push({ r, f: f++, p: n === 1 && !/\d/.test(ch) ? ch : null });
    }
  });
  if (orientation === 'black') cells.reverse();
  return (
    <div className="mini-board" aria-hidden="true">
      {cells.map((c, i) => (
        <div key={i} style={{ background: (c.r + c.f) % 2 === 0 ? light : dark }}>
          {c.p && <img alt="" loading="lazy" src={pieceUrl(s.pieces, c.p === c.p.toUpperCase() ? 'w' : 'b', c.p.toLowerCase())} />}
        </div>
      ))}
    </div>
  );
}

/* ---------- charts (SVG) ---------- */
export function LineChart({ points, height = 160, color = 'var(--gold)', yLabel = '', fill = true, formatY = (v) => Math.round(v) }) {
  if (!points.length) return <div className="empty small">Noch keine Daten</div>;
  const W = 600;
  const H = height;
  const pad = { l: 40, r: 10, t: 10, b: 22 };
  const ys = points.map((p) => p.y);
  let min = Math.min(...ys);
  let max = Math.max(...ys);
  if (min === max) { min -= 10; max += 10; }
  const span = max - min;
  min -= span * 0.1; max += span * 0.1;
  const x = (i) => pad.l + (points.length === 1 ? (W - pad.l - pad.r) / 2 : (i / (points.length - 1)) * (W - pad.l - pad.r));
  const y = (v) => pad.t + (1 - (v - min) / (max - min)) * (H - pad.t - pad.b);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.y).toFixed(1)}`).join(' ');
  const area = `${d} L${x(points.length - 1)},${H - pad.b} L${x(0)},${H - pad.b} Z`;
  const ticks = [min + (max - min) * 0.1, (min + max) / 2, max - (max - min) * 0.1];
  const gid = 'g' + Math.round(Math.random() * 1e6);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label={yLabel}>
      <defs>
        <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.35" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {ticks.map((t, i) => (
        <g key={i}>
          <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="var(--line-soft)" strokeDasharray="3 4" />
          <text x={pad.l - 6} y={y(t) + 4} fontSize="11" textAnchor="end" fill="var(--text-3)">{formatY(t)}</text>
        </g>
      ))}
      {fill && <path d={area} fill={`url(#${gid})`} />}
      <path d={d} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {points.map((p, i) => (
        <circle key={i} cx={x(i)} cy={y(p.y)} r={points.length > 40 ? 0 : 3.5} fill="var(--card)" stroke={color} strokeWidth="2">
          <title>{p.label ? `${p.label}: ${formatY(p.y)}` : formatY(p.y)}</title>
        </circle>
      ))}
      {points.length > 1 && points[0].label && (
        <>
          <text x={x(0)} y={H - 6} fontSize="11" fill="var(--text-3)">{points[0].label}</text>
          <text x={x(points.length - 1)} y={H - 6} fontSize="11" fill="var(--text-3)" textAnchor="end">{points[points.length - 1].label}</text>
        </>
      )}
    </svg>
  );
}

export function Donut({ value, size = 104, color = 'var(--gold)', label, sub }) {
  const r = 42;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value || 0));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
      <svg width={size} height={size} viewBox="0 0 100 100">
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--bg-2)" strokeWidth="8" />
        <circle cx="50" cy="50" r={r} fill="none" stroke={color} strokeWidth="8" strokeLinecap={v ? 'round' : 'butt'} strokeDasharray={`${(v / 100) * c} ${c}`} transform="rotate(-90 50 50)" style={{ transition: 'stroke-dasharray 0.8s ease' }} />
        <text x="50" y="55" textAnchor="middle" fontSize="18" fontWeight="700" fill="var(--text)">{value == null ? '–' : v.toFixed(1).replace('.', ',')}</text>
      </svg>
      {label && <div className="small" style={{ fontWeight: 600 }}>{label}</div>}
      {sub && <div className="tiny faint">{sub}</div>}
    </div>
  );
}

export function HBars({ items, max, color = 'var(--teal)', format = (v) => v }) {
  const m = max ?? Math.max(1, ...items.map((i) => i.value));
  if (!items.length) return <div className="empty small">Noch keine Daten</div>;
  return (
    <div className="stack">
      {items.map((it) => (
        <div key={it.label} className="stack" style={{ gap: 4 }}>
          <div className="row between small"><span>{it.label}</span><span className="mono muted">{format(it.value)}</span></div>
          <div className="progress"><div style={{ width: `${(it.value / m) * 100}%`, background: it.color || color }} /></div>
        </div>
      ))}
    </div>
  );
}

export function Modal({ children, onClose }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>
  );
}

export function Switch({ on, onChange, label }) {
  return <button type="button" aria-label={label} className={`switch ${on ? 'on' : ''}`} onClick={() => onChange(!on)} />;
}

export function useAsync(fn, deps) {
  const [state, setState] = useState({ loading: true, data: null, error: null });
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true }));
    fn().then((data) => alive && setState({ loading: false, data, error: null })).catch((error) => alive && setState({ loading: false, data: null, error }));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}

export function Progress({ value }) {
  return <div className="progress"><div style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div>;
}

/* ---------- confirm dialog (window.confirm is blocked in sandboxed frames) ---------- */
const confirmSubs = new Set();
let confirmState = null;
export function askConfirm(text, okLabel = 'Ja, fortfahren') {
  return new Promise((resolve) => {
    confirmState = { text, okLabel, resolve };
    confirmSubs.forEach((f) => f());
  });
}
export function ConfirmHost() {
  const st = useSyncExternalStore((cb) => { confirmSubs.add(cb); return () => confirmSubs.delete(cb); }, () => confirmState);
  if (!st) return null;
  const close = (v) => { confirmState = null; confirmSubs.forEach((f) => f()); st.resolve(v); };
  return (
    <Modal onClose={() => close(false)}>
      <p className="modal-text">{st.text}</p>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" onClick={() => close(false)}>Abbrechen</button>
        <button className="btn primary" onClick={() => close(true)}>{st.okLabel}</button>
      </div>
    </Modal>
  );
}

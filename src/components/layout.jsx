// Page building blocks: board stage (fits board + panel on one screen), piece tiles, headings, lists.
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { ChevronRight } from 'lucide-react';
import { settings, useStore } from '../lib/store.js';
import { boardById, pieceUrl } from '../data/looks.js';

/* While a board with its own bottom controls is open, phones hide the tab bar and dock the controls there. */
let docked = 0;
const dockSubs = new Set();
const setDocked = (d) => { docked += d; dockSubs.forEach((f) => f()); };
export const useDocked = () => useSyncExternalStore((cb) => { dockSubs.add(cb); return () => dockSubs.delete(cb); }, () => docked > 0);

/**
 * Board on the left, panel on the right, controls below the panel. On narrow screens everything stacks.
 * `bars` = height in px of anything above/below the board inside `board` (player bars), so the board still fits.
 */
export function Stage({ board, controls, children, bars = 0, dock = false }) {
  useEffect(() => {
    if (!dock) return undefined;
    setDocked(1);
    return () => setDocked(-1);
  }, [dock]);
  return (
    <div className={`stage ${dock ? 'stage-dock' : ''}`} style={{ '--bars': `${bars}px` }}>
      <div className="stage-board board-col">{board}</div>
      {controls && <div className="stage-controls">{controls}</div>}
      <div className="stage-panel">{children}</div>
    </div>
  );
}

/** A square of the user's own board with one of their own pieces on it. `piece` like "wN". */
export function PieceTile({ piece = 'wN', size = 48, dark }) {
  const s = useStore(settings);
  const b = boardById(s.board);
  const onDark = dark ?? piece[0] === 'w';
  return (
    <span className="piece-tile" aria-hidden="true" style={{ width: size, height: size, background: onDark ? b.dark : b.light }}>
      <img src={pieceUrl(s.pieces, piece[0], piece[1])} alt="" />
    </span>
  );
}

export function PageHead({ title, text, children }) {
  return (
    <div className="page-head">
      <div><h1>{title}</h1>{text && <p>{text}</p>}</div>
      {children && <div className="page-head-actions">{children}</div>}
    </div>
  );
}

export function Section({ title, action, href, children, className = '' }) {
  return (
    <section className={`section ${className}`}>
      <div className="section-head"><h2>{title}</h2>{action && <a href={href}>{action}</a>}</div>
      {children}
    </section>
  );
}

/** List row that leads somewhere: piece, title, text, optional progress and trailing note */
export function LinkRow({ piece, title, text, href, note, progress, children }) {
  return (
    <a className="link-row" href={href}>
      {piece && <PieceTile piece={piece} />}
      <span className="link-row-main">
        <strong>{title}</strong>
        {text && <span className="link-row-text">{text}</span>}
        {progress != null && <span className="meter"><span style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} /></span>}
        {children}
      </span>
      {note && <span className="link-row-note">{note}</span>}
      <ChevronRight className="link-row-go" size={18} aria-hidden="true" />
    </a>
  );
}

/** Segmented control. items: [[value, label], …]; pass `hrefs` to navigate instead of setting state. */
export function Segments({ items, value, onChange, hrefs, label }) {
  const box = useRef(null);
  useEffect(() => {
    const b = box.current;
    const el = b?.querySelector('.active');
    if (el) b.scrollLeft = el.offsetLeft - (b.clientWidth - el.offsetWidth) / 2;
  }, [value]);
  return (
    <div className="tabs" aria-label={label} ref={box}>
      {items.map(([k, l]) => (hrefs
        ? <a key={k} href={hrefs[k]} className={`tab ${value === k ? 'active' : ''}`} aria-current={value === k ? 'page' : undefined}>{l}</a>
        : <button key={k} type="button" aria-pressed={value === k} className={`tab ${value === k ? 'active' : ''}`} onClick={() => onChange(k)}>{l}</button>))}
    </div>
  );
}

export function Figure({ value, label, tone }) {
  return <div className="figure"><span className="figure-value" style={tone ? { color: tone } : undefined}>{value}</span><span className="figure-label">{label}</span></div>;
}

export function Empty({ piece = 'bN', title, children }) {
  return <div className="empty"><PieceTile piece={piece} size={64} /><strong>{title}</strong>{children && <div>{children}</div>}</div>;
}

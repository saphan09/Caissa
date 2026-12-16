// Interactive chessboard: chessground (GPL-3.0) rendering + chess.js rules
import { useEffect, useRef, useState } from 'react';
import { Chessground } from 'chessground';
import { Chess } from 'chess.js';
import { settings, useStore } from '../lib/store.js';

export function legalDests(chess) {
  const dests = new Map();
  for (const m of chess.moves({ verbose: true })) {
    if (!dests.has(m.from)) dests.set(m.from, []);
    dests.get(m.from).push(m.to);
  }
  return dests;
}

const colorName = (c) => (c === 'w' ? 'white' : 'black');

export const PIECE_SET_IS_PHOTO = (p) => ['wood', 'marble', 'goldsilver', 'collector', 'minimal'].includes(p);

/**
 * Props:
 *  fen, orientation ('white'|'black'), lastMove [from,to], onMove(moveObj) -> return false to reject
 *  movable: 'white'|'black'|'both'|'none' (default: side to move)
 *  shapes: autoShapes [{orig,dest,brush}], highlights: {square: 'hint-good'}
 *  size: 'normal'|'small'|'mini', editor: bool (free mode) with onEditorChange(fen)
 *  badge: {square, color, text, title} draws a classification symbol on the square's top-right corner
 */
export default function Board({
  fen,
  orientation = 'white',
  lastMove,
  onMove,
  movable = 'turn',
  shapes = [],
  highlights,
  size = 'normal',
  editor = false,
  onEditorChange,
  viewOnly = false,
  drawable = true,
  onUserShapes,
  onSquareClick,
  badge, // {square:'e4', color:'#ef4444', text:'??', title:'Grober Fehler'} – chess.com-style move symbol
}) {
  const el = useRef(null);
  const cg = useRef(null);
  const s = useStore(settings);
  const [promo, setPromo] = useState(null); // {from,to,color}
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;
  const editorRef = useRef(onEditorChange);
  editorRef.current = onEditorChange;
  const userShapesRef = useRef(onUserShapes);
  userShapesRef.current = onUserShapes;
  const sqRef = useRef(onSquareClick);
  sqRef.current = onSquareClick;

  // compute chess state
  let chess = null;
  try { chess = new Chess(fen, { skipValidation: editor }); } catch { chess = null; }

  function config() {
    const turn = chess ? colorName(chess.turn()) : 'white';
    let movColor;
    if (editor) movColor = 'both';
    else if (viewOnly || movable === 'none') movColor = undefined;
    else if (movable === 'turn' || movable === 'both') movColor = turn;
    else movColor = movable === turn ? turn : undefined;
    return {
      fen,
      orientation,
      turnColor: turn,
      viewOnly,
      lastMove,
      check: chess && !editor && chess.inCheck() ? turn : false,
      coordinates: s.coords !== 'none',
      coordinatesOnSquares: false,
      animation: { enabled: s.animation > 0, duration: s.animation },
      highlight: { lastMove: true, check: true, custom: highlights ? new Map(Object.entries(highlights)) : undefined },
      movable: editor
        ? { free: true, color: 'both', showDests: false }
        : {
            free: false,
            color: movColor,
            dests: chess && movColor ? legalDests(chess) : new Map(),
            showDests: s.showLegal,
          },
      premovable: { enabled: false },
      draggable: { enabled: !viewOnly, showGhost: true, deleteOnDropOff: editor },
      selectable: { enabled: !viewOnly },
      drawable: {
        enabled: drawable,
        visible: true,
        autoShapes: shapes,
        brushes: {
          green: { key: 'g', color: '#22c55e', opacity: 0.85, lineWidth: 10 },
          red: { key: 'r', color: '#ef4444', opacity: 0.85, lineWidth: 10 },
          blue: { key: 'b', color: '#38bdf8', opacity: 0.85, lineWidth: 10 },
          yellow: { key: 'y', color: '#e6c258', opacity: 0.85, lineWidth: 10 },
          paleBlue: { key: 'pb', color: '#38bdf8', opacity: 0.45, lineWidth: 15 },
          paleGreen: { key: 'pg', color: '#22c55e', opacity: 0.45, lineWidth: 15 },
          paleGrey: { key: 'pgr', color: '#9ca3af', opacity: 0.4, lineWidth: 15 },
          paleRed: { key: 'pr', color: '#ef4444', opacity: 0.4, lineWidth: 15 },
        },
        onChange: (sh) => userShapesRef.current && userShapesRef.current(sh),
      },
      events: {
        move: (orig, dest) => {
          if (editor) return;
          const c = new Chess(fen);
          const piece = c.get(orig);
          if (piece && piece.type === 'p' && (dest[1] === '8' || dest[1] === '1')) {
            setPromo({ from: orig, to: dest, color: piece.color });
            return;
          }
          tryMove({ from: orig, to: dest });
        },
        select: (key) => sqRef.current && sqRef.current(key),
        change: () => {
          if (editor && cg.current && editorRef.current) editorRef.current(cg.current.getFen());
        },
      },
    };
  }

  function tryMove(m) {
    let res = null;
    try { res = new Chess(fen).move(m); } catch { res = null; }
    const ok = res && onMoveRef.current ? onMoveRef.current(res) : false;
    if (ok === false || !res) cg.current?.set(config()); // snap back
  }

  useEffect(() => {
    cg.current = Chessground(el.current, config());
    return () => cg.current?.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!cg.current) return;
    cg.current.set(config());
    cg.current.setAutoShapes(shapes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen, orientation, JSON.stringify(lastMove), JSON.stringify(shapes), JSON.stringify(highlights), movable, viewOnly, s.coords, s.animation, s.showLegal, editor]);

  // keep board size correct when the container resizes
  useEffect(() => {
    const ro = new ResizeObserver(() => cg.current?.redrawAll());
    ro.observe(el.current);
    return () => ro.disconnect();
  }, []);

  const photo = PIECE_SET_IS_PHOTO(s.pieces);
  const frameCls = { midnight: 'frame-midnight', marble: 'frame-marble', lightwood: 'frame-light', minimal: 'frame-light', neon: 'frame-neon', mahogany: 'frame-mahogany' }[s.board] || '';
  const sizeCls = size === 'small' ? 'small' : size === 'mini' ? 'mini' : '';

  return (
    <div className={`board-shell ${sizeCls} board-${s.board} pieces-${s.pieces} ${photo ? 'photo-set' : ''} ${photo && s.pieceShadow ? 'pieces-3d' : 'pieces-flat'} coords-${s.coords === 'none' ? 'none' : 'outside'}`}>
      <div className={`board-frame ${frameCls} ${size === 'mini' ? 'flat' : ''}`}>
        <div className="board-square">
          <div ref={el} />
          {badge && badge.square && (() => {
            const f = badge.square.charCodeAt(0) - 97;
            const r = +badge.square[1] - 1;
            const col = orientation === 'white' ? f : 7 - f;
            const row = orientation === 'white' ? 7 - r : r;
            return (
              <span
                key={badge.square + badge.text}
                className="move-badge"
                title={badge.title}
                style={{ left: `${((col + 1) / 8) * 100}%`, top: `${(row / 8) * 100}%`, background: badge.color }}
              >{badge.text}</span>
            );
          })()}
          {promo && (
            <div className="promo" onClick={() => { setPromo(null); cg.current?.set(config()); }}>
              <div className="promo-box" onClick={(e) => e.stopPropagation()}>
                {['q', 'r', 'b', 'n'].map((p) => (
                  <button
                    key={p}
                    title={{ q: 'Dame', r: 'Turm', b: 'Läufer', n: 'Springer' }[p]}
                    style={pieceStyle(s.pieces, promo.color, p)}
                    onClick={() => { const m = { ...promo, promotion: p }; setPromo(null); tryMove(m); }}
                  >
                    {PIECE_SET_IS_PHOTO(s.pieces) ? '' : { q: '♛', r: '♜', b: '♝', n: '♞' }[p]}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function pieceUrl(set, color, type) {
  const s = PIECE_SET_IS_PHOTO(set) ? set : 'marble';
  return `./assets/pieces/${s}-${color}${type.toUpperCase()}.webp`;
}
function pieceStyle(set, color, type) {
  return PIECE_SET_IS_PHOTO(set) ? { backgroundImage: `url(${pieceUrl(set, color, type)})` } : {};
}

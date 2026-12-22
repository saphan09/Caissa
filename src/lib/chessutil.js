// Chess helpers shared by analysis, coach and trainers.
import { Chess } from 'chess.js';

export const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
export const opp = (c) => (c === 'w' ? 'b' : 'w');
const sq = (f, r) => 'abcdefgh'[f] + (r + 1);
const fr = (s) => [s.charCodeAt(0) - 97, +s[1] - 1];
const DIRS = { r: [[1, 0], [-1, 0], [0, 1], [0, -1]], b: [[1, 1], [1, -1], [-1, 1], [-1, -1]] };
DIRS.q = [...DIRS.r, ...DIRS.b];

export const uciToObj = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined });
export const moveToUci = (m) => m.from + m.to + (m.promotion || '');

/** Convert a UCI line to SAN list from fen; stops at first illegal move */
export function uciLineToSan(fen, ucis, max = 99) {
  const c = new Chess(fen);
  const out = [];
  for (const u of ucis.slice(0, max)) {
    try { out.push(c.move(uciToObj(u)).san); } catch { break; }
  }
  return out;
}

/** Centipawn-ish score for sorting, from White's perspective */
export function evalScore(ev) {
  if (!ev) return 0;
  if (ev.mate != null) return ev.mate > 0 ? 100000 - ev.mate * 100 : -100000 - ev.mate * 100;
  return ev.cp;
}

/** Win probability (0..100) for White, Lichess formula */
export function winPct(ev) {
  if (!ev) return 50;
  if (ev.mate != null) return ev.mate > 0 ? 100 : 0;
  const cp = Math.max(-1000, Math.min(1000, ev.cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

export function moveAccuracy(winBefore, winAfter) {
  // both from mover's perspective
  const diff = Math.max(0, winBefore - winAfter);
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * diff) - 3.1669 + 1));
}

export function material(chess, color) {
  let s = 0;
  for (const row of chess.board()) for (const p of row) if (p && p.type !== 'k') s += p.color === color ? VALUES[p.type] : -VALUES[p.type];
  return s;
}

export function nonPawnMaterial(chess) {
  let n = 0;
  for (const row of chess.board()) for (const p of row) if (p && p.type !== 'k' && p.type !== 'p') n += VALUES[p.type];
  return n;
}

export function gamePhase(chess, ply) {
  const npm = nonPawnMaterial(chess);
  if (npm <= 26) return 'endgame';
  if (ply < 24) {
    // still opening if several minor pieces are on their home squares
    let home = 0;
    const homes = { w: ['b1', 'g1', 'c1', 'f1'], b: ['b8', 'g8', 'c8', 'f8'] };
    for (const c of ['w', 'b']) for (const s of homes[c]) { const p = chess.get(s); if (p && p.color === c && (p.type === 'n' || p.type === 'b')) home++; }
    if (home >= 2 || ply < 16) return 'opening';
  }
  return 'middlegame';
}
export const PHASE_DE = { opening: 'Eröffnung', middlegame: 'Mittelspiel', endgame: 'Endspiel' };

export function endgameType(chess) {
  const cnt = { w: {}, b: {} };
  for (const row of chess.board()) for (const p of row) if (p && p.type !== 'k') cnt[p.color][p.type] = (cnt[p.color][p.type] || 0) + 1;
  const has = (t) => (cnt.w[t] || 0) + (cnt.b[t] || 0);
  if (has('q')) return has('r') || has('b') || has('n') ? 'Damenendspiel (mit Figuren)' : 'Damenendspiel';
  if (has('r')) return has('b') || has('n') ? 'Turm-Leichtfiguren-Endspiel' : 'Turmendspiel';
  if (has('b') && has('n')) return 'Läufer-gegen-Springer-Endspiel';
  if (has('b')) return 'Läuferendspiel';
  if (has('n')) return 'Springerendspiel';
  return 'Bauernendspiel';
}

function attacksFrom(chess, from) {
  const p = chess.get(from);
  if (!p) return [];
  const res = [];
  for (const row of chess.board()) for (const t of row) if (t && t.color !== p.color && chess.attackers(t.square, p.color).includes(from)) res.push(t);
  return res;
}

function rayThemes(chess, from) {
  const p = chess.get(from);
  if (!p || !DIRS[p.type]) return [];
  const out = [];
  const [f0, r0] = fr(from);
  for (const [df, dr] of DIRS[p.type]) {
    let f = f0 + df, r = r0 + dr, first = null;
    while (f >= 0 && f < 8 && r >= 0 && r < 8) {
      const found = chess.get(sq(f, r));
      if (found) {
        const t = { ...found, square: sq(f, r) };
        if (t.color === p.color) break;
        if (!first) first = t;
        else {
          if (VALUES[t.type] > VALUES[first.type] && VALUES[first.type] < VALUES[p.type] + 1 && t.type !== 'p') out.push({ theme: 'pin', a: first, b: t });
          else if (VALUES[first.type] > VALUES[t.type] && (first.type === 'k' || first.type === 'q') && t.type !== 'p') out.push({ theme: 'skewer', a: first, b: t });
          break;
        }
      }
      f += df; r += dr;
    }
  }
  return out;
}

/**
 * Detect tactical motifs of a move (SAN or obj) played in `fen`, optionally followed by `cont` (uci continuation).
 * Returns { themes:Set, detail:{...} }
 */
export function detectMotifs(fen, move, cont = [], mateIn = null) {
  const ch = new Chess(fen);
  const player = ch.turn();
  const before = new Chess(fen);
  const mat0 = material(ch, player);
  let m1;
  try { m1 = ch.move(move); } catch { return { themes: new Set(), detail: {} }; }
  const themes = new Set();
  const detail = { move: m1 };
  if (ch.isCheckmate()) { themes.add('mate'); mateIn = 1; }
  if (mateIn) themes.add('mate');
  const att = attacksFrom(ch, m1.to).filter((t) => t.type === 'k' || VALUES[t.type] > VALUES[m1.piece] || ch.attackers(t.square, opp(player)).length === 0);
  const attVal = att.filter((t) => t.type !== 'p');
  if (attVal.length >= 2) {
    themes.add(m1.piece === 'n' || m1.piece === 'p' ? 'fork' : 'doubleAttack');
    detail.targets = attVal;
  }
  for (const r of rayThemes(ch, m1.to)) { themes.add(r.theme); detail[r.theme] = r; }
  for (const row of ch.board()) for (const p of row) {
    if (!p || p.color !== player || p.square === m1.to || !DIRS[p.type]) continue;
    const now = attacksFrom(ch, p.square).filter((t) => t.type !== 'p');
    const was = new Set(attacksFrom(before, p.square).map((t) => t.square));
    const fresh = now.filter((t) => !was.has(t.square) && (t.type === 'k' || VALUES[t.type] >= 5));
    if (fresh.length) { themes.add('discoveredAttack'); detail.discovered = { by: p, target: fresh[0] }; }
  }
  // sacrifice: material dips during continuation
  if (cont.length) {
    const c2 = new Chess(ch.fen());
    let minMat = material(c2, player);
    cont.forEach((u, i) => {
      try { c2.move(uciToObj(u)); } catch { /* ignore */ }
      if (i % 2 === 0) minMat = Math.min(minMat, material(c2, player));
    });
    if (minMat <= mat0 - 2) themes.add('sacrifice');
  } else {
    // static: moved piece en prise to cheaper attacker and not a capture of equal value
    const attackers = ch.attackers(m1.to, opp(player)).map((s) => ch.get(s));
    const cheapest = Math.min(...attackers.map((p) => VALUES[p.type]), 99);
    const gain = m1.captured ? VALUES[m1.captured] : 0;
    if (cheapest < VALUES[m1.piece] && VALUES[m1.piece] - gain >= 2 && m1.piece !== 'k') themes.add('sacrifice');
  }
  if (m1.san.includes('+')) themes.add('check');
  if (m1.captured) themes.add('capture');
  return { themes, detail };
}

export const THEME_DE = {
  fork: 'Gabel',
  doubleAttack: 'Doppelangriff',
  pin: 'Fesselung',
  skewer: 'Spieß',
  discoveredAttack: 'Abzugsangriff',
  mate: 'Mattkombination',
  sacrifice: 'Opferkombination',
  intermezzo: 'Zwischenzug',
  defense: 'Verteidigung',
  hangingPiece: 'Hängende Figur',
  advantage: 'Vorteil ausbauen',
  quietMove: 'Stiller Zug',
  mateIn1: 'Matt in 1',
  mateIn2: 'Matt in 2',
  mateIn3: 'Matt in 3',
  mateIn4: 'Matt in 4',
  mateIn5: 'Matt in 5',
};

/** Lightweight PGN-free game record helpers */
export function replay(startFen, sans) {
  const c = new Chess(startFen);
  const fens = [c.fen()];
  const moves = [];
  for (const s of sans) {
    const m = c.move(s);
    moves.push(m);
    fens.push(c.fen());
  }
  return { fens, moves };
}

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

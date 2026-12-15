// Generates verified tactics puzzles with Stockfish (build-time tool).
// Usage: node tools/gen-puzzles.mjs <out.jsonl> <count> <seed>
import { Chess } from 'chess.js';
import fs from 'node:fs';
import { Engine, scoreOf } from './uci.mjs';

const [out, countArg, seedArg] = process.argv.slice(2);
const target = +countArg || 50;
let seed = +seedArg || 1;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const V = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const opp = (c) => (c === 'w' ? 'b' : 'w');
const sq = (f, r) => 'abcdefgh'[f] + (r + 1);
const fr = (s) => [s.charCodeAt(0) - 97, +s[1] - 1];
const DIRS = { r: [[1,0],[-1,0],[0,1],[0,-1]], b: [[1,1],[1,-1],[-1,1],[-1,-1]] };
DIRS.q = [...DIRS.r, ...DIRS.b];

function material(ch, color) {
  let s = 0;
  for (const row of ch.board()) for (const p of row) if (p && p.type !== 'k') s += p.color === color ? V[p.type] : -V[p.type];
  return s;
}
function attacksFrom(ch, from) { // squares of enemy pieces attacked by piece on `from`
  const p = ch.get(from); const res = []; if (!p) return res;
  for (const row of ch.board()) for (const t of row) if (t && t.color !== p.color) {
    if (ch.attackers(t.square, p.color).includes(from)) res.push(t);
  }
  return res;
}
function rayThemes(ch, from) { // pin / skewer created by slider on `from`
  const p = ch.get(from); if (!p || !DIRS[p.type]) return [];
  const out = []; const [f0, r0] = fr(from);
  for (const [df, dr] of DIRS[p.type]) {
    let f = f0 + df, r = r0 + dr, first = null;
    while (f >= 0 && f < 8 && r >= 0 && r < 8) {
      const t = ch.get(sq(f, r));
      if (t) {
        if (t.color === p.color) break;
        if (!first) first = t;
        else {
          if (V[t.type] > V[first.type] && V[first.type] < V[p.type] + 1 && t.type !== 'p') out.push('pin');
          else if (V[first.type] > V[t.type] && (first.type === 'k' || first.type === 'q') && t.type !== 'p') out.push('skewer');
          break;
        }
      }
      f += df; r += dr;
    }
  }
  return out;
}
function themesFor(startFen, moves, mateIn) {
  // moves[0] = opponent blunder, moves[1] = first player move, ...
  const ch = new Chess(startFen);
  const blunder = ch.move(moves[0]);
  const player = ch.turn();
  const themes = new Set();
  const mat0 = material(ch, player);
  const before = new Chess(ch.fen());
  const m1 = ch.move(moves[1]);
  if (mateIn) { themes.add('mate'); themes.add('mateIn' + mateIn); }
  const att = attacksFrom(ch, m1.to).filter((t) => t.type === 'k' || V[t.type] > V[m1.piece] || ch.attackers(t.square, opp(player)).length === 0);
  const attVal = att.filter((t) => t.type !== 'p');
  if (attVal.length >= 2) themes.add(m1.piece === 'n' || m1.piece === 'p' ? 'fork' : 'doubleAttack');
  for (const t of rayThemes(ch, m1.to)) themes.add(t);
  // discovered attack
  for (const row of ch.board()) for (const p of row) {
    if (!p || p.color !== player || p.square === m1.to || !DIRS[p.type]) continue;
    const now = attacksFrom(ch, p.square).filter((t) => t.type !== 'p');
    const was = new Set(attacksFrom(before, p.square).map((t) => t.square));
    if (now.some((t) => !was.has(t.square) && (t.type === 'k' || V[t.type] >= 5))) themes.add('discoveredAttack');
  }
  // sacrifice: material dips below start during the line
  let minMat = mat0; let i = 2;
  const ch2 = new Chess(ch.fen());
  for (; i < moves.length; i++) { ch2.move(moves[i]); if (i % 2 === 0) minMat = Math.min(minMat, material(ch2, player)); }
  if (minMat <= mat0 - 2) themes.add('sacrifice');
  if (!m1.captured && !m1.san.includes('+') && !mateIn) themes.add('quietMove');
  // intermezzo
  if (blunder.captured && moves.length >= 4) {
    const t = new Chess(startFen); t.move(moves[0]); const a = t.move(moves[1]);
    if (a.to !== blunder.to) { t.move(moves[2]); const b = t.move(moves[3]); if (b.to === blunder.to && (a.san.includes('+') || a.captured)) themes.add('intermezzo'); }
  }
  if (themes.size === 0 || (themes.size === 1 && themes.has('quietMove'))) themes.add(m1.captured && moves.length === 2 ? 'hangingPiece' : 'advantage');
  return [...themes];
}
function phase(fen) {
  const ch = new Chess(fen); let n = 0;
  for (const row of ch.board()) for (const p of row) if (p && p.type !== 'k' && p.type !== 'p') n += V[p.type];
  return ch.moveNumber() <= 12 ? 'opening' : n <= 26 ? 'endgame' : 'middlegame';
}

const e = new Engine(); await e.init();
const found = []; const seen = new Set();
const uci2obj = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });

async function extractLine(fenAfterBlunder, first) {
  // returns list of uci moves (player first) while best move is unique
  const ch = new Chess(fenAfterBlunder); const line = []; let info = first; let mateIn = null;
  for (let k = 0; k < 4; k++) {
    const [b, s] = info;
    const sb = scoreOf(b); const ss = s ? scoreOf(s) : -99999;
    const unique = b.mate != null && b.mate > 0 ? (s == null || s.mate == null || s.mate <= 0 || s.mate > b.mate + 1) && ss < 99000 : sb - ss >= 220;
    if (!unique) break;
    if (k === 0 && b.mate != null && b.mate > 0) mateIn = b.mate;
    ch.move(uci2obj(b.pv[0])); line.push(b.pv[0]);
    if (ch.isCheckmate()) return { line, mateIn };
    if (ch.isGameOver()) break;
    if (!mateIn && k >= 1 && sb < 600) break; // short lines for normal tactics
    const r = await e.analyse(ch.fen(), { depth: 12, multipv: 1 });
    ch.move(uci2obj(r[0].pv[0])); line.push(r[0].pv[0]);
    if (ch.isGameOver()) { line.pop(); break; }
    info = await e.analyse(ch.fen(), { depth: 14, multipv: 2 });
    if (!mateIn && k >= 1) break;
  }
  if (mateIn && !(line.length >= 1)) return null;
  if (mateIn) { // mate must be completed
    const t = new Chess(fenAfterBlunder); for (const u of line) t.move(uci2obj(u)); if (!t.isCheckmate()) mateIn = null;
  }
  // trim to end on player move
  if (line.length % 2 === 0) line.pop();
  return line.length ? { line, mateIn } : null;
}

async function playGame() {
  const ch = new Chess(); let prevForMover = 0;
  for (let ply = 0; ply < 140 && !ch.isGameOver(); ply++) {
    const fenBefore = ch.fen();
    let mv;
    const r = ply < 8 ? null : await e.analyse(fenBefore, { depth: 6, multipv: 3 });
    if (ply < 8) { const ms = ch.moves({ verbose: true }); const ana = await e.analyse(fenBefore, { depth: 6, multipv: 4 }); mv = ana[Math.floor(rnd() * ana.length)].pv[0]; }
    else {
      const x = rnd();
      if (x < 0.3) { const wide = await e.analyse(fenBefore, { depth: 4, multipv: 8 }); mv = wide[Math.min(wide.length - 1, 1 + Math.floor(rnd() * (wide.length - 1)))].pv[0]; }
      else if (x < 0.4 && r.length > 1) mv = r[1 + Math.floor(rnd() * (r.length - 1))].pv[0];
      else mv = r[0].pv[0];
    }
    ch.move(uci2obj(mv));
    if (ch.isGameOver()) break;
    if (ply < 14) continue;
    const quick = await e.analyse(ch.fen(), { depth: 9, multipv: 1 });
    const qbest = scoreOf(quick[0]);
    const evMover = prevForMover;
    prevForMover = qbest;
    if (!(qbest >= 230 && evMover > -150 && evMover < 400)) continue;
    // cheap theme pre-filter on the first solution move
    const pre = themesFor(fenBefore, [mv, quick[0].pv[0]], quick[0].mate && quick[0].mate > 0 ? quick[0].mate : null);
    const tactical = pre.some((t) => ['fork', 'pin', 'skewer', 'doubleAttack', 'discoveredAttack', 'mate', 'sacrifice', 'intermezzo', 'quietMove'].includes(t));
    if (!tactical && rnd() > 0.1) continue;
    const a = await e.analyse(ch.fen(), { depth: 14, multipv: 2 });
    const best = scoreOf(a[0]);
    if (best >= 250) {
      const res = await extractLine(ch.fen(), a);
      if (res) {
        const moves = [mv, ...res.line];
        const key = fenBefore.split(' ').slice(0, 2).join(' ');
        const themes0 = themesFor(fenBefore, moves, res.mateIn);
        const good = themes0.some((t) => ['fork', 'pin', 'skewer', 'doubleAttack', 'discoveredAttack', 'mate', 'sacrifice', 'intermezzo'].includes(t));
        if (!seen.has(key) && (good || rnd() < 0.15)) {
          seen.add(key);
          const themes = themes0;
          const t = new Chess(fenBefore); t.move(uci2obj(mv)); const quiet = !t.move(uci2obj(res.line[0])).captured;
          const pm = Math.ceil(res.line.length / 2);
          let rating = 700 + 260 * (pm - 1) + (quiet ? 220 : 0) + (themes.includes('sacrifice') ? 250 : 0) + (themes.includes('discoveredAttack') || themes.includes('intermezzo') ? 120 : 0) + Math.floor(rnd() * 200);
          if (res.mateIn === 1) rating -= 200;
          found.push({ id: 'C' + seedArg + '-' + found.length, fen: fenBefore, moves: moves.map(String), rating, themes, phase: phase(ch.fen()) });
          fs.appendFileSync(out, JSON.stringify(found.at(-1)) + '\n');
          console.log(found.length, themes.join(','), rating);
        }
      }
    }
    continue;
  }
}
while (found.length < target) await playGame();
e.quit(); process.exit(0);

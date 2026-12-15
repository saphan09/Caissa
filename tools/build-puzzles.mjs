// Merge generated JSONL puzzle files into src/data/puzzles.json (dedupe, balance themes, validate with chess.js)
import fs from 'node:fs';
import { Chess } from 'chess.js';
const files = process.argv.slice(2);
const seen = new Set();
const out = [];
const caps = { defense: 30, hangingPiece: 45, advantage: 25 };
const capCount = {};
for (const f of files) for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
  if (!line.trim()) continue;
  const p = JSON.parse(line);
  const key = p.fen.split(' ').slice(0, 2).join(' ');
  if (seen.has(key)) continue;
  const main = p.themes.find((t) => !['quietMove', 'mateIn1', 'mateIn2', 'mateIn3', 'mateIn4', 'mateIn5'].includes(t));
  if (caps[main] != null && !p.themes.some((t) => ['fork', 'pin', 'skewer', 'doubleAttack', 'discoveredAttack', 'mate', 'sacrifice', 'intermezzo'].includes(t))) {
    capCount[main] = (capCount[main] || 0) + 1;
    if (capCount[main] > caps[main]) continue;
  }
  // validate
  const c = new Chess(p.fen);
  try { for (const u of p.moves) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { continue; }
  seen.add(key);
  out.push({ id: 'P' + out.length.toString(36).toUpperCase().padStart(3, '0'), fen: p.fen, moves: p.moves, rating: Math.round(p.rating), themes: p.themes, phase: p.phase });
}
fs.writeFileSync('src/data/puzzles.json', JSON.stringify(out));
const cnt = {};
out.forEach((p) => p.themes.forEach((t) => (cnt[t] = (cnt[t] || 0) + 1)));
console.log(out.length, 'puzzles', cnt);

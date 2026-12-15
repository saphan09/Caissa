import { Chess } from 'chess.js';
import { Engine } from './uci.mjs';
const e = new Engine(); await e.init();
for (const line of process.argv.slice(2)) {
  const ch = new Chess(); let ok = true;
  for (const s of line.split(' ')) { try { ch.move(s); } catch { console.log('ILLEGAL', s, 'in', line); ok = false; break; } }
  if (!ok) continue;
  const r = await e.analyse(ch.fen(), { depth: 16, multipv: 3 }); const sign = ch.turn() === 'w' ? 1 : -1;
  const fmt = (x) => (x.mate != null ? 'M' + x.mate * sign : (x.cp * sign / 100).toFixed(2));
  const sans = r.map((x) => { const c = new Chess(ch.fen()); const m = c.move({ from: x.pv[0].slice(0, 2), to: x.pv[0].slice(2, 4), promotion: x.pv[0][4] }); return m.san + ' ' + fmt(x); });
  console.log(line.slice(-40).padStart(40), '|', sans.join(' | '));
}
e.quit();

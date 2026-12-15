import { Chess } from 'chess.js';
import { Engine } from './uci.mjs';
import { COURSES } from '../src/data/openings/index.js';
const e = new Engine(); await e.init();
for (const c of COURSES) for (const m of c.mistakes) {
  const ch = new Chess(); for (const [s] of m.moves) ch.move(s);
  let txt;
  if (ch.isCheckmate()) txt = 'MATE';
  else { const r = await e.analyse(ch.fen(), { depth: 16 }); const x = r[0]; const sign = ch.turn() === 'w' ? 1 : -1; txt = x.mate != null ? 'M' + x.mate * sign : (x.cp * sign / 100).toFixed(2); }
  console.log(c.id.padEnd(12), txt.padStart(7), '(white persp) ', m.title);
}
e.quit();

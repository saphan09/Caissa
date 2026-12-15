// Minimal UCI wrapper around the stockfish.js Node build (used by build-time tools only)
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const enginePath = require('stockfish').findEngine('lite-single');

export class Engine {
  constructor() {
    this.p = spawn(process.execPath, [enginePath], { stdio: 'pipe' });
    this.buf = '';
    this.listeners = [];
    this.p.stdout.on('data', (d) => {
      this.buf += d.toString();
      let i;
      while ((i = this.buf.indexOf('\n')) >= 0) {
        const line = this.buf.slice(0, i).trim();
        this.buf = this.buf.slice(i + 1);
        for (const l of [...this.listeners]) l(line);
      }
    });
  }
  send(c) { this.p.stdin.write(c + '\n'); }
  waitFor(pred) {
    return new Promise((res) => {
      const lines = [];
      const l = (line) => { lines.push(line); if (pred(line)) { this.listeners = this.listeners.filter((x) => x !== l); res(lines); } };
      this.listeners.push(l);
    });
  }
  async init() { this.send('uci'); await this.waitFor((l) => l === 'uciok'); this.send('isready'); await this.waitFor((l) => l === 'readyok'); }
  async analyse(fen, { depth = 12, multipv = 1 } = {}) {
    this.send(`setoption name MultiPV value ${multipv}`);
    this.send(`position fen ${fen}`);
    this.send(`go depth ${depth}`);
    const lines = await this.waitFor((l) => l.startsWith('bestmove'));
    const pvs = [];
    for (const l of lines) {
      if (!l.startsWith('info') || !l.includes(' pv ')) continue;
      const m = l.match(/multipv (\d+)/); const k = m ? +m[1] : 1;
      const sc = l.match(/score (cp|mate) (-?\d+)/);
      const pv = l.split(' pv ')[1].split(' ');
      const d = +(l.match(/ depth (\d+)/) || [0, 0])[1];
      if (!sc) continue;
      pvs[k - 1] = { depth: d, cp: sc[1] === 'cp' ? +sc[2] : null, mate: sc[1] === 'mate' ? +sc[2] : null, pv };
    }
    return pvs.filter(Boolean);
  }
  quit() { this.send('quit'); this.p.kill(); }
}
export const scoreOf = (x) => (x.mate != null ? (x.mate > 0 ? 100000 - x.mate * 100 : -100000 - x.mate * 100) : x.cp);

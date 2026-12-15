// Stockfish 19 (lite, single-threaded WASM, GPL-3.0) running in a Web Worker.
// Evaluations are normalised to White's perspective: { cp } or { mate }.

const ENGINE_FILE = 'engine/stockfish-19-lite-single.js';

export class Engine {
  constructor() {
    this.worker = null;
    this.ready = null;
    this.current = null; // running job
    this.queue = [];
    this.listeners = new Set();
  }

  init() {
    if (this.ready) return this.ready;
    this.ready = new Promise((resolve, reject) => {
      try {
        this.worker = new Worker(new URL(ENGINE_FILE, document.baseURI));
      } catch (e) {
        reject(e);
        return;
      }
      this.worker.onerror = (e) => reject(e);
      this.worker.onmessage = (e) => this._line(String(e.data));
      const waitOk = (l) => {
        if (l === 'readyok') { this.listeners.delete(waitOk); resolve(); }
      };
      this.listeners.add(waitOk);
      this.send('uci');
      this.send('setoption name Hash value 32');
      this.send('isready');
    });
    return this.ready;
  }

  send(cmd) { this.worker?.postMessage(cmd); }

  _line(line) {
    for (const l of [...this.listeners]) l(line);
    const job = this.current;
    if (!job) return;
    if (line.startsWith('info') && line.includes(' pv ')) {
      const info = parseInfo(line, job.whiteToMove);
      if (info) {
        job.lines[info.multipv - 1] = info;
        if (!job.stopping) job.onInfo?.(job.lines.filter(Boolean), info.depth);
      }
    } else if (line.startsWith('bestmove')) {
      const best = line.split(' ')[1];
      const res = { bestmove: best === '(none)' ? null : best, lines: job.lines.filter(Boolean) };
      this.current = null;
      job.resolve(res);
      this._next();
    }
  }

  _next() {
    if (this.current || !this.queue.length) return;
    const job = this.queue.shift();
    this.current = job;
    this.send(`setoption name MultiPV value ${job.multipv}`);
    if (job.skill != null) this.send(`setoption name Skill Level value ${job.skill}`);
    else this.send('setoption name Skill Level value 20');
    this.send(`position fen ${job.fen}`);
    const lim = job.movetime ? `movetime ${job.movetime}` : `depth ${job.depth}`;
    this.send(`go ${lim}`);
  }

  /** Analyse a position. Returns {bestmove, lines:[{multipv,depth,eval,pv:[uci]}]} */
  async analyse(fen, { depth = 14, multipv = 1, movetime, onInfo, skill, exclusive = true } = {}) {
    await this.init();
    if (exclusive) this.stop();
    return new Promise((resolve) => {
      const whiteToMove = fen.split(' ')[1] !== 'b';
      this.queue.push({ fen, depth, multipv, movetime, onInfo, resolve, lines: [], whiteToMove, skill });
      this._next();
    });
  }

  /** Stop the running search and drop queued ones (their promises resolve with partial results). */
  stop() {
    for (const j of this.queue) j.resolve({ bestmove: null, lines: [], cancelled: true });
    this.queue = [];
    if (this.current) {
      this.current.stopping = true;
      this.send('stop');
    }
  }

  newGame() { this.send('ucinewgame'); }

  terminate() { this.worker?.terminate(); this.worker = null; this.ready = null; }
}

export function parseInfo(line, whiteToMove) {
  const sc = line.match(/score (cp|mate) (-?\d+)/);
  if (!sc) return null;
  const sign = whiteToMove ? 1 : -1;
  const ev = sc[1] === 'cp' ? { cp: +sc[2] * sign } : { mate: +sc[2] * sign };
  const mp = line.match(/ multipv (\d+)/);
  const d = line.match(/ depth (\d+)/);
  const nodes = line.match(/ nodes (\d+)/);
  const nps = line.match(/ nps (\d+)/);
  return {
    multipv: mp ? +mp[1] : 1,
    depth: d ? +d[1] : 0,
    eval: ev,
    pv: line.split(' pv ')[1].trim().split(' '),
    nodes: nodes ? +nodes[1] : 0,
    nps: nps ? +nps[1] : 0,
  };
}

// Shared instances: one for interactive analysis/play, one for background game analysis
let live, batch;
export const liveEngine = () => (live ||= new Engine());
export const batchEngine = () => (batch ||= new Engine());

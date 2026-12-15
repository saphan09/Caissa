// Background queue that analyses games one after another with the batch engine.
import { batchEngine } from './engine.js';
import { analyseGame } from './analysis.js';
import { getGame, updateGame } from './db.js';
import { settings, bumpActivity } from './store.js';

let queue = [];
let running = null; // { id, done, total }
const subs = new Set();
const notify = () => { snapshot = { running, queued: queue.map((q) => q.id) }; subs.forEach((f) => f()); };

export function subscribeQueue(f) { subs.add(f); return () => subs.delete(f); }
let snapshot = { running, queued: [] };
export function queueState() { return snapshot; }

export function enqueue(ids, { force = false } = {}) {
  for (const id of ids) if (!queue.some((q) => q.id === id) && running?.id !== id) queue.push({ id, force });
  notify();
  pump();
}

export function cancelAll() {
  queue = [];
  notify();
}

async function pump() {
  if (running || !queue.length) return;
  const { id, force } = queue.shift();
  const game = await getGame(id);
  if (!game || (game.analysis && !force)) { pump(); return; }
  running = { id, done: 0, total: game.sans.length + 1 };
  notify();
  try {
    const res = await analyseGame(game, batchEngine(), {
      depth: settings.get().analysisDepth,
      onProgress: (d, t) => { running = { id, done: d, total: t }; notify(); },
    });
    await updateGame(id, { analysis: res });
    bumpActivity(1);
  } catch (e) {
    console.error('Analyse fehlgeschlagen', e);
  }
  running = null;
  notify();
  pump();
}

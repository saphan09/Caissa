// Game storage in IndexedDB (idb-keyval, Apache-2.0)
import { createStore as idbStore, get, set, del, values, clear } from 'idb-keyval';

const store = typeof indexedDB !== 'undefined' ? idbStore('caissa-db', 'games') : null;
const subs = new Set();
let cache = null;

function notify() { subs.forEach((f) => f()); }
export function onGamesChange(f) { subs.add(f); return () => subs.delete(f); }

export async function allGames() {
  if (!store) return [];
  if (!cache) cache = await values(store);
  return [...cache].sort((a, b) => (b.endTime || 0) - (a.endTime || 0) || (b.importedAt || 0) - (a.importedAt || 0));
}

export async function getGame(id) {
  if (!store) return null;
  return get(id, store);
}

export function gameKey(g) {
  if (g.url) return 'u:' + g.url;
  const sig = [g.white, g.black, g.date, g.result, g.sans.slice(0, 40).join(' ')].join('|');
  let h = 0;
  for (let i = 0; i < sig.length; i++) h = (h * 31 + sig.charCodeAt(i)) | 0;
  return 'g:' + (h >>> 0).toString(36) + ':' + g.sans.length;
}

/** Save games; skips duplicates. Returns number of new games. */
export async function saveGames(games) {
  await allGames();
  const existing = new Set(cache.map((g) => g.id));
  let added = 0;
  for (const g of games) {
    const id = g.id || gameKey(g);
    if (existing.has(id)) continue;
    const rec = { ...g, id, importedAt: Date.now() + added };
    await set(id, rec, store);
    cache.push(rec);
    existing.add(id);
    added++;
  }
  notify();
  return added;
}

export async function updateGame(id, patch) {
  const g = await getGame(id);
  if (!g) return null;
  const rec = { ...g, ...patch };
  await set(id, rec, store);
  if (cache) cache = cache.map((x) => (x.id === id ? rec : x));
  notify();
  return rec;
}

export async function deleteGame(id) {
  await del(id, store);
  if (cache) cache = cache.filter((g) => g.id !== id);
  notify();
}

export async function clearGames() {
  await clear(store);
  cache = [];
  notify();
}

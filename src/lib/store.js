// Tiny persistent stores (localStorage) with React bindings.
import { useSyncExternalStore } from 'react';

const PREFIX = 'caissa:';

export function createStore(key, defaults) {
  const read = () => {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      return raw ? { ...defaults, ...JSON.parse(raw) } : null;
    } catch {
      return null;
    }
  };
  let state = read() || { ...defaults };
  const subs = new Set();
  const notify = () => subs.forEach((f) => f());
  const store = {
    get: () => state,
    set(patch) {
      // Start from what is stored right now: another open CAISSA tab may have saved newer
      // values, and writing our older copy back would silently undo them.
      const base = read() || state;
      state = { ...base, ...(typeof patch === 'function' ? patch(base) : patch) };
      try { localStorage.setItem(PREFIX + key, JSON.stringify(state)); } catch { /* quota or private mode */ }
      notify();
    },
    reset() { state = { ...defaults }; store.set({}); },
    subscribe(f) { subs.add(f); return () => subs.delete(f); },
  };
  // keep every open tab in sync
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (e) => {
      if (e.key !== PREFIX + key) return;
      const next = read();
      if (next) { state = next; notify(); }
    });
  }
  return store;
}

/** Ask the browser to keep CAISSA's data even when storage gets tight (Safari/Chrome may otherwise evict it). */
export function requestPersistentStorage() {
  try { navigator.storage?.persist?.(); } catch { /* not supported */ }
}

export function useStore(store, selector = (s) => s) {
  return useSyncExternalStore(store.subscribe, () => selector(store.get()));
}

export const settings = createStore('settings', {
  uiTheme: 'graphite',
  lastDarkTheme: 'graphite',
  board: 'wood',
  pieces: 'wood',
  pieceShadow: false,
  coords: 'outside',
  animation: 220,
  sound: true,
  showLegal: true,
  notation: 'de', // de | en
  myNames: [], // player names used to identify "me" in imported games
  chesscomUser: '',
  analysisDepth: 14,
  engineLines: 3,
  displayName: 'Schachfreund',
});

export const progress = createStore('progress', {
  openings: {}, // id -> { steps: {stepKey:true}, quiz: score, lastVisited }
  trainer: {}, // lineKey -> { box, due, correct, wrong, last }
  tactics: { rating: 1200, rd: 350, solved: 0, failed: 0, streak: 0, bestStreak: 0, history: [], themeStats: {}, seen: {} },
  activity: {}, // 'YYYY-MM-DD' -> count
  dailyGoal: 5,
  playHistory: [], // games vs engine
});

export function bumpActivity(n = 1) {
  const d = new Date().toISOString().slice(0, 10);
  progress.set((s) => ({ activity: { ...s.activity, [d]: (s.activity[d] || 0) + n } }));
}

export function streakDays(activity) {
  let n = 0;
  const d = new Date();
  // today may be empty – then count from yesterday
  if (!activity[d.toISOString().slice(0, 10)]) d.setDate(d.getDate() - 1);
  while (activity[d.toISOString().slice(0, 10)]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

/** Saved board/piece/theme combinations ("Meine Designs") */
export const designs = createStore('designs', { list: [] });
// One-time move to labels outside the board, so letters never sit inside the pieces.
// Users can still pick „Innen“ afterwards; this only runs once per device.
if (!settings.get().coordsV2) settings.set({ coords: settings.get().coords === 'none' ? 'none' : 'outside', coordsV2: true });

export const DESIGN_KEYS = ['board', 'pieces', 'uiTheme', 'lastDarkTheme', 'coords', 'pieceShadow'];

// One-time switch to the new app look (bottom tab bar, graphite cards). Light mode stays light;
// every other theme can still be picked again under Design.
if (!settings.get().layoutV3) {
  const cur = settings.get();
  settings.set(cur.uiTheme === 'ivory' ? { lastDarkTheme: 'graphite', layoutV3: true } : { uiTheme: 'graphite', lastDarkTheme: 'graphite', layoutV3: true });
}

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
  uiTheme: 'club',
  lastDarkTheme: 'club',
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

/** Calendar day in the user's own time zone (not UTC, which would book late evenings on the wrong day) */
export function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Tactics puzzles tried today – the daily goal counts only these, not games or lessons */
export function tacticsToday(tactics) {
  const today = dayKey();
  return tactics.history.filter((h) => dayKey(new Date(h.t)) === today).length;
}

export function bumpActivity(n = 1) {
  const d = dayKey();
  progress.set((s) => ({ activity: { ...s.activity, [d]: (s.activity[d] || 0) + n } }));
}

export function streakDays(activity) {
  let n = 0;
  const d = new Date();
  // today may be empty – then count from yesterday
  if (!activity[dayKey(d)]) d.setDate(d.getDate() - 1);
  while (activity[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

/** Saved board/piece/theme combinations ("Meine Designs") */
export const designs = createStore('designs', { list: [] });
// One-time move to labels outside the board, so letters never sit inside the pieces.
// Users can still pick „Innen“ afterwards; this only runs once per device.
if (!settings.get().coordsV2) settings.set({ coords: settings.get().coords === 'none' ? 'none' : 'outside', coordsV2: true });

export const DESIGN_KEYS = ['board', 'pieces', 'uiTheme', 'lastDarkTheme', 'coords', 'pieceShadow'];

// One-time switch to the rebuilt look. It only replaces the previous default ("Graphit"): light mode stays
// light, a theme the user picked stays picked, and Graphit itself is still available under Design.
if (!settings.get().layoutV4) {
  const cur = settings.get();
  const oldDefault = (t) => t === 'graphite' || (!cur.layoutV3 && t !== 'ivory');
  settings.set({
    uiTheme: oldDefault(cur.uiTheme) ? 'club' : cur.uiTheme,
    lastDarkTheme: oldDefault(cur.lastDarkTheme) ? 'club' : cur.lastDarkTheme,
    layoutV3: true,
    layoutV4: true,
  });
}

/** The unfinished game against Stockfish, so closing the app or changing tabs does not lose it */
export const currentGame = createStore('laufend', { game: null });

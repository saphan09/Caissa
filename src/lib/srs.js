// Spaced repetition (Leitner boxes) for opening lines and puzzles
import { progress } from './store.js';

export const INTERVALS = [0, 1, 2, 4, 8, 16, 32]; // days per box
const DAY = 86400000;

export function getEntry(key) {
  return progress.get().trainer[key] || null;
}

export function isDue(entry, now = Date.now()) {
  if (!entry) return true;
  return entry.due <= now;
}

export function review(key, success) {
  const cur = getEntry(key) || { box: 0, correct: 0, wrong: 0 };
  const box = success ? Math.min(INTERVALS.length - 1, cur.box + 1) : 1;
  const next = {
    box,
    correct: cur.correct + (success ? 1 : 0),
    wrong: cur.wrong + (success ? 0 : 1),
    last: Date.now(),
    due: Date.now() + INTERVALS[box] * DAY - 3600000,
  };
  progress.set((s) => ({ trainer: { ...s.trainer, [key]: next } }));
  return next;
}

export function mastery(entry) {
  if (!entry) return 0;
  return Math.round((entry.box / (INTERVALS.length - 1)) * 100);
}

export function dueCount(keys) {
  const now = Date.now();
  return keys.filter((k) => { const e = getEntry(k); return e && e.due <= now; }).length;
}

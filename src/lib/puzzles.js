// Puzzle selection and rating
import PUZZLES from '../data/puzzles.json';

export const TACTIC_THEMES = ['fork', 'pin', 'skewer', 'doubleAttack', 'discoveredAttack', 'mate', 'sacrifice', 'intermezzo', 'defense', 'hangingPiece', 'advantage'];
export const PUZZLE_COUNT = PUZZLES.length;
export const themeCount = (t) => PUZZLES.filter((p) => p.themes.includes(t)).length;
export const puzzleById = (id) => PUZZLES.find((p) => p.id === id) || null;

/** One of the `among` unseen puzzles closest to the rating (all puzzles again once everything was seen) */
export function pickPuzzle(rating, theme, seen = {}, exclude, among = 8) {
  let pool = theme ? PUZZLES.filter((p) => p.themes.includes(theme)) : PUZZLES;
  if (!pool.length) pool = PUZZLES;
  const others = pool.filter((p) => p.id !== exclude);
  const fresh = others.filter((p) => !seen[p.id]);
  const list = (fresh.length ? fresh : others).slice().sort((a, b) => Math.abs(a.rating - rating) - Math.abs(b.rating - rating)).slice(0, among);
  return list[Math.floor(Math.random() * list.length)] || PUZZLES[0];
}

/** Elo step; new players move faster */
export function nextRating(t, puzzle, ok) {
  const n = t.solved + t.failed;
  const k = n < 15 ? 48 : n < 50 ? 32 : 20;
  const exp = 1 / (1 + 10 ** ((puzzle.rating - t.rating) / 400));
  return Math.max(400, Math.min(3000, t.rating + k * ((ok ? 1 : 0) - exp)));
}

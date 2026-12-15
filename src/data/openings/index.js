// Opening registry, book detection and helpers. New openings: add a course object and list it in COURSES.
import { Chess } from 'chess.js';
import { italian, spanish } from './e4-white.js';
import { sicilian, french, carokann, scandinavian } from './e4-black.js';
import { qgd, london, kid, english } from './d4-flank.js';

export const COURSES = [italian, spanish, sicilian, french, carokann, qgd, london, kid, english, scandinavian];
export const courseById = (id) => COURSES.find((c) => c.id === id);

export const STEP_KEYS = ['intro', 'moves', 'development', 'plans', 'mistakes', 'variations', 'middlegame', 'exercises', 'quiz'];
export const STEP_LABELS = {
  intro: 'Einführung & Grundidee',
  moves: 'Eröffnungszüge lernen',
  development: 'Figurenentwicklung verstehen',
  plans: 'Strategische Pläne',
  mistakes: 'Typische Fehler',
  variations: 'Wichtige Varianten',
  middlegame: 'Typische Mittelspielstellungen',
  exercises: 'Übungen',
  quiz: 'Wissen überprüfen',
};

export const CATEGORY_LABEL = { e4: '1.e4', d4: '1.d4', flank: 'Flankeneröffnungen', gambit: 'Gambits' };

/** All lines of a course: [{key, name, moves:[[san,comment]]}] */
export function courseLines(course) {
  return [{ key: course.id + ':main', id: 'main', name: course.main.name, moves: course.main.moves }, ...course.variations.map((v) => ({ key: course.id + ':' + v.id, id: v.id, name: v.name, moves: v.moves }))];
}

export function lineById(course, id) {
  if (!id || id === 'main') return courseLines(course)[0];
  return courseLines(course).find((l) => l.id === id) || courseLines(course)[0];
}

/** Position (FEN) after `ply` half-moves of a line */
export function fenAt(moves, ply) {
  const c = new Chess();
  for (let i = 0; i < Math.min(ply, moves.length); i++) c.move(moves[i][0]);
  return c.fen();
}

export function lastMoveAt(moves, ply) {
  if (!ply) return undefined;
  const c = new Chess();
  let m;
  for (let i = 0; i < Math.min(ply, moves.length); i++) m = c.move(moves[i][0]);
  return m ? [m.from, m.to] : undefined;
}

// Extra opening names for detection of games outside the academy (SAN prefixes)
const NAMED = [
  ['Italienische Partie', 'e4 e5 Nf3 Nc6 Bc4'],
  ['Zweispringerspiel im Nachzuge', 'e4 e5 Nf3 Nc6 Bc4 Nf6'],
  ['Evans-Gambit', 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4'],
  ['Spanische Partie', 'e4 e5 Nf3 Nc6 Bb5'],
  ['Spanisch – Berliner Verteidigung', 'e4 e5 Nf3 Nc6 Bb5 Nf6'],
  ['Spanisch – Abtauschvariante', 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6'],
  ['Schottische Partie', 'e4 e5 Nf3 Nc6 d4'],
  ['Vierspringerspiel', 'e4 e5 Nf3 Nc6 Nc3 Nf6'],
  ['Russische Verteidigung (Petrow)', 'e4 e5 Nf3 Nf6'],
  ['Philidor-Verteidigung', 'e4 e5 Nf3 d6'],
  ['Königsgambit', 'e4 e5 f4'],
  ['Wiener Partie', 'e4 e5 Nc3'],
  ['Läuferspiel', 'e4 e5 Bc4'],
  ['Mittelgambit', 'e4 e5 d4 exd4'],
  ['Ponziani-Eröffnung', 'e4 e5 Nf3 Nc6 c3'],
  ['Ungarische Verteidigung', 'e4 e5 Nf3 Nc6 Bc4 Be7'],
  ['Sizilianische Verteidigung', 'e4 c5'],
  ['Sizilianisch – Alapin', 'e4 c5 c3'],
  ['Sizilianisch – Najdorf', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6'],
  ['Sizilianisch – Drachen', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6'],
  ['Sizilianisch – Geschlossen', 'e4 c5 Nc3'],
  ['Sizilianisch – Smith-Morra-Gambit', 'e4 c5 d4 cxd4 c3'],
  ['Sizilianisch – Rossolimo', 'e4 c5 Nf3 Nc6 Bb5'],
  ['Sizilianisch – Moskauer Variante', 'e4 c5 Nf3 d6 Bb5+'],
  ['Französische Verteidigung', 'e4 e6'],
  ['Französisch – Vorstoß', 'e4 e6 d4 d5 e5'],
  ['Französisch – Winawer', 'e4 e6 d4 d5 Nc3 Bb4'],
  ['Französisch – Tarrasch', 'e4 e6 d4 d5 Nd2'],
  ['Französisch – Abtausch', 'e4 e6 d4 d5 exd5'],
  ['Caro-Kann-Verteidigung', 'e4 c6'],
  ['Caro-Kann – Vorstoß', 'e4 c6 d4 d5 e5'],
  ['Caro-Kann – Abtausch', 'e4 c6 d4 d5 exd5'],
  ['Skandinavische Verteidigung', 'e4 d5'],
  ['Pirc-Verteidigung', 'e4 d6 d4 Nf6'],
  ['Moderne Verteidigung', 'e4 g6'],
  ['Aljechin-Verteidigung', 'e4 Nf6'],
  ['Nimzowitsch-Verteidigung', 'e4 Nc6'],
  ['Owen-Verteidigung', 'e4 b6'],
  ['Damengambit', 'd4 d5 c4'],
  ['Angenommenes Damengambit', 'd4 d5 c4 dxc4'],
  ['Abgelehntes Damengambit', 'd4 d5 c4 e6'],
  ['Slawische Verteidigung', 'd4 d5 c4 c6'],
  ['Albins Gegengambit', 'd4 d5 c4 e5'],
  ['Londoner System', 'd4 d5 Bf4'],
  ['Londoner System', 'd4 Nf6 Bf4'],
  ['Londoner System', 'd4 d5 Nf3 Nf6 Bf4'],
  ['Colle-System', 'd4 d5 Nf3 Nf6 e3'],
  ['Trompowsky-Angriff', 'd4 Nf6 Bg5'],
  ['Königsindische Verteidigung', 'd4 Nf6 c4 g6'],
  ['Grünfeld-Indische Verteidigung', 'd4 Nf6 c4 g6 Nc3 d5'],
  ['Nimzoindische Verteidigung', 'd4 Nf6 c4 e6 Nc3 Bb4'],
  ['Damenindische Verteidigung', 'd4 Nf6 c4 e6 Nf3 b6'],
  ['Katalanische Eröffnung', 'd4 Nf6 c4 e6 g3'],
  ['Benoni-Verteidigung', 'd4 Nf6 c4 c5 d5'],
  ['Wolga-Gambit', 'd4 Nf6 c4 c5 d5 b5'],
  ['Holländische Verteidigung', 'd4 f5'],
  ['Englische Eröffnung', 'c4'],
  ['Englisch – Symmetrisch', 'c4 c5'],
  ['Englisch – Umgekehrter Sizilianer', 'c4 e5'],
  ['Réti-Eröffnung', 'Nf3 d5 c4'],
  ['Königsindischer Angriff', 'Nf3 d5 g3'],
  ['Bird-Eröffnung', 'f4'],
  ['Larsen-Eröffnung', 'b3'],
];

let BOOK = null;
let LINES = null;
function build() {
  if (BOOK) return;
  BOOK = new Set();
  LINES = [];
  const key = (fen) => fen.split(' ').slice(0, 3).join(' ');
  for (const course of COURSES) {
    for (const line of courseLines(course)) {
      const c = new Chess();
      for (const [san] of line.moves) { c.move(san); BOOK.add(key(c.fen())); }
      LINES.push({ name: `${course.name}${line.id === 'main' ? '' : ' – ' + line.name}`, sans: line.moves.map((m) => m[0]), courseId: course.id });
    }
    for (const m of course.mistakes) {
      // only the moves before the marked error belong to theory – we add the first 6 plies
      const c = new Chess();
      m.moves.slice(0, 6).forEach(([san]) => { c.move(san); BOOK.add(key(c.fen())); });
    }
  }
  for (const [name, seq] of NAMED) {
    const c = new Chess();
    const sans = seq.split(' ');
    sans.forEach((s) => { c.move(s); BOOK.add(key(c.fen())); });
    LINES.push({ name, sans, courseId: null });
  }
}

export function isBookPosition(fen) {
  build();
  return BOOK.has(fen.split(' ').slice(0, 3).join(' '));
}

/** Longest-prefix opening detection. Returns {name, courseId, plies} or null */
export function detectOpening(sans) {
  build();
  let best = null;
  for (const l of LINES) {
    let n = 0;
    while (n < l.sans.length && n < sans.length && l.sans[n] === sans[n]) n++;
    const full = n === l.sans.length;
    // a named line must match completely; a course line may match partially (>= 4 plies)
    if ((full || (l.courseId && n >= 6)) && (!best || n > best.plies)) best = { name: l.name, courseId: l.courseId, plies: n };
  }
  if (best && !best.courseId) {
    // map name to a course if it belongs to one
    const map = { Italienisch: 'italian', Zweispringer: 'italian', Evans: 'italian', Spanisch: 'spanish', Sizilianisch: 'sicilian', Französisch: 'french', 'Caro-Kann': 'carokann', Damengambit: 'qgd', Slawisch: 'qgd', Londoner: 'london', Königsindische: 'kid', Englisch: 'english', Skandinavisch: 'scandinavian' };
    for (const [k, v] of Object.entries(map)) if (best.name.includes(k)) best.courseId = v;
  }
  return best;
}

/** Exercises for step 8: positions from the course lines where the learner is to move */
export function courseExercises(course, max = 12) {
  const out = [];
  for (const line of courseLines(course)) {
    const c = new Chess();
    line.moves.forEach(([san, comment], i) => {
      const toMove = c.turn();
      if (toMove === course.side && i >= 2 && comment) out.push({ fen: c.fen(), san, comment, line: line.name, ply: i });
      c.move(san);
    });
  }
  // spread: take every k-th
  const step = Math.max(1, Math.floor(out.length / max));
  return out.filter((_, i) => i % step === 0).slice(0, max);
}

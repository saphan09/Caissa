import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { COURSES, courseLines, fenAt, courseExercises, detectOpening, isBookPosition } from '../src/data/openings/index.js';

describe('opening courses', () => {
  it('has the 10 required openings', () => {
    expect(COURSES.map((c) => c.id)).toEqual(['italian', 'spanish', 'sicilian', 'french', 'carokann', 'qgd', 'london', 'kid', 'english', 'scandinavian']);
  });
  for (const course of COURSES) {
    describe(course.name, () => {
      it('all lines are legal', () => {
        for (const l of [...courseLines(course), ...course.mistakes.map((m) => ({ name: m.title, moves: m.moves }))]) {
          const c = new Chess();
          for (const [san] of l.moves) {
            try { c.move(san); } catch (e) { throw new Error(`${course.id} / ${l.name}: illegal ${san} at ${c.fen()}`); }
          }
        }
      });
      it('plies referenced in plans/middlegame exist', () => {
        const lines = courseLines(course);
        for (const p of [...course.plans, ...course.middlegame, course.development]) {
          const l = lines.find((x) => x.id === (p.line || 'main'));
          expect(l, `${course.id} line ${p.line}`).toBeTruthy();
          expect(p.ply, `${course.id} ${p.title} ply`).toBeLessThanOrEqual(l.moves.length);
          const fen = fenAt(l.moves, p.ply);
          const c = new Chess(fen);
          for (const [from, to] of p.arrows || []) expect(/^[a-h][1-8]$/.test(from) && /^[a-h][1-8]$/.test(to)).toBe(true);
          expect(c.fen()).toBeTruthy();
        }
      });
      it('quiz answers valid & exercises exist', () => {
        for (const q of course.quiz) expect(q.answer).toBeLessThan(q.options.length);
        expect(courseExercises(course).length).toBeGreaterThan(3);
      });
    });
  }
  it('detects openings', () => {
    expect(detectOpening('e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6'.split(' ')).courseId).toBe('spanish');
    expect(detectOpening('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5'.split(' ')).name).toMatch(/Najdorf|Sizil/);
    expect(detectOpening('d4 d5 Bf4 Nf6'.split(' ')).courseId).toBe('london');
    const c = new Chess(); c.move('e4'); c.move('e5');
    expect(isBookPosition(c.fen())).toBe(true);
  });
});

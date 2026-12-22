import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { BOARDS, PIECES, UI_THEMES, boardById, pieceUrl } from '../src/data/looks.js';
import { pickPuzzle, puzzleById, themeCount, nextRating, TACTIC_THEMES, PUZZLE_COUNT } from '../src/lib/puzzles.js';
import { ENDGAMES, endgameSolved } from '../src/data/endgames.js';
import { dayKey } from '../src/lib/store.js';
import { cleanText } from '../src/lib/explain.js';

describe('Bretter und Figuren', () => {
  it('behält alle Bretter und hat zu jedem Set alle Bilder', () => {
    expect(BOARDS).toHaveLength(17);
    for (const b of BOARDS) if (b.img) expect(existsSync(`public/assets/${b.img}`), b.id).toBe(true);
    for (const p of PIECES) for (const c of 'wb') for (const t of 'kqrbnp') expect(existsSync(`public/${pieceUrl(p.id, c, t).replace(/^\.?\//, '')}`), p.id + c + t).toBe(true);
    expect(new Set([...BOARDS.map((b) => b.id)]).size).toBe(17);
    expect(boardById('gibt-es-nicht')).toBeTruthy();
    expect(UI_THEMES.map((t) => t.id)).toEqual(expect.arrayContaining(['ivory', 'graphite', 'midnight', 'obsidian', 'emerald', 'neon']));
  });
});

describe('Aufgaben und Endspiele', () => {
  it('findet zu jedem Motiv eine Aufgabe', () => {
    expect(PUZZLE_COUNT).toBe(214);
    for (const t of TACTIC_THEMES) {
      expect(themeCount(t)).toBeGreaterThan(0);
      const p = pickPuzzle(1200, t, []);
      expect(puzzleById(p.id)).toBe(p);
    }
  });
  it('Rating steigt bei Erfolg und fällt bei Fehler', () => {
    const t = { rating: 1200, solved: 5, failed: 5 };
    expect(nextRating(t, { rating: 1200 }, true)).toBeGreaterThan(1200);
    expect(nextRating(t, { rating: 1200 }, false)).toBeLessThan(1200);
  });
  it('wertet Endspiele nur mit dem verlangten Ergebnis als geschafft', () => {
    for (const e of ENDGAMES) { expect(endgameSolved(e.id, 1)).toBe(true); expect(endgameSolved(e.id, 0)).toBe(false); }
  });
});

describe('Hilfen', () => {
  it('dayKey nimmt den Tag der Ortszeit', () => expect(dayKey(new Date(2026, 0, 5, 23, 50))).toBe('2026-01-05'));
  it('repariert alte Analysetexte', () => expect(cleanText('Lxf6 hätte den Bauern auf undefined gegen den Turm gefesselt.')).toBe('Lxf6 hätte den Bauern gegen den Turm gefesselt.'));
});

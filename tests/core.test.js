import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { splitPgn, parsePgnText, exportPgn, timeClassFrom } from '../src/lib/pgn.js';
import { classifyGame, summarise } from '../src/lib/analysis.js';
import { detectMotifs, winPct, uciLineToSan } from '../src/lib/chessutil.js';
import { describeMove } from '../src/lib/explain.js';
import { ENDGAMES } from '../src/data/endgames.js';
import PUZZLES from '../src/data/puzzles.json';

const PGN = `[Event "Live Chess"]
[Site "Chess.com"]
[Date "2026.11.02"]
[White "alice"]
[Black "bob"]
[Result "1-0"]
[WhiteElo "1500"]
[BlackElo "1480"]
[TimeControl "600"]
[ECO "C50"]

1. e4 {[%clk 0:09:58.1]} e5 {[%clk 0:09:57.0]} 2. Nf3 {[%clk 0:09:55]} Nc6 3. Bc4 (3. Bb5 a6) Bc5 4. c3 Nf6 1-0

[Event "Second"]
[White "bob"]
[Black "alice"]
[Result "0-1"]

1. d4 d5 2. c4 e6 0-1`;

describe('pgn', () => {
  it('splits and parses multiple games incl. variations and clocks', () => {
    expect(splitPgn(PGN).length).toBe(2);
    const { games, errors } = parsePgnText(PGN);
    expect(errors).toEqual([]);
    expect(games[0].sans.slice(0, 3)).toEqual(['e4', 'e5', 'Nf3']);
    expect(games[0].clocks.length).toBe(3);
    expect(games[0].whiteElo).toBe(1500);
    expect(games[0].timeClass).toBe('rapid');
    expect(games[1].sans.length).toBe(4);
  });
  it('exports a re-importable PGN', () => {
    const g = parsePgnText(PGN).games[0];
    const out = exportPgn(g);
    const back = parsePgnText(out).games[0];
    expect(back.sans).toEqual(g.sans);
  });
  it('time classes', () => {
    expect(timeClassFrom('60')).toBe('bullet');
    expect(timeClassFrom('180+2')).toBe('blitz');
    expect(timeClassFrom('1/86400')).toBe('daily');
  });
});

describe('analysis classification', () => {
  it('classifies a blunder and explains it', () => {
    // 1.e4 e5 2.Qh5 Nc6 3.Bc4 Nf6?? 4.Qxf7#
    const game = { sans: ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7#'] };
    const e = (cp, pv) => ({ lines: [{ eval: { cp }, pv }] });
    const posInfo = [
      e(30, ['e2e4']), e(30, ['e7e5']), e(25, ['d1h5']), e(0, ['b8c6']), e(0, ['f1c4']),
      { lines: [{ eval: { cp: 50 }, pv: ['g7g6', 'h5f3'] }, { eval: { cp: 60 }, pv: ['d8e7'] }] },
      { lines: [{ eval: { mate: 1 }, pv: ['h5f7'] }] },
      { lines: [] },
    ];
    const res = classifyGame(game, posInfo);
    const nf6 = res.moves[5];
    expect(nf6.cls).toBe('blunder');
    expect(nf6.explanation).toMatch(/Matt/);
    expect(res.moves[6].cls === 'best' || res.moves[6].cls === 'great' || res.moves[6].cls === 'brilliant').toBe(true);
    expect(res.summary.b.counts.blunder).toBe(1);
    expect(res.summary.w.accuracy).toBeGreaterThan(res.summary.b.accuracy);
  });
});

describe('motifs & helpers', () => {
  it('detects a knight fork', () => {
    // white knight to c7 forks king e8 and rook a8
    const fen = 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1';
    const { themes } = detectMotifs(fen, 'Nc7+');
    expect(themes.has('fork')).toBe(true);
  });
  it('detects a pin', () => {
    const fen = '4k3/8/2n5/8/8/8/8/4KB2 w - - 0 1';
    const { themes } = detectMotifs(fen, 'Bb5');
    expect(themes.has('pin')).toBe(true);
  });
  it('win% is symmetric', () => {
    expect(Math.round(winPct({ cp: 0 }))).toBe(50);
    expect(winPct({ cp: 300 }) + winPct({ cp: -300 })).toBeCloseTo(100, 5);
  });
  it('describes moves in German', () => {
    expect(describeMove('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'Nf3')).toMatch(/Sf3 entwickelt den Springer/);
    expect(uciLineToSan('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', ['e2e4', 'e7e5'])).toEqual(['e4', 'e5']);
  });
});

describe('data', () => {
  it('endgame positions are legal', () => {
    for (const e of ENDGAMES) expect(() => new Chess(e.fen)).not.toThrow();
  });
  it('puzzles are legal and well-formed', () => {
    expect(PUZZLES.length).toBeGreaterThan(50);
    for (const p of PUZZLES) {
      const c = new Chess(p.fen);
      for (const u of p.moves) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      expect(p.moves.length % 2).toBe(0);
    }
  });
});

import { isNetworkError, monthlyPgnUrls } from '../src/lib/chesscom.js';
describe('chess.com fallback helpers', () => {
  it('recognises blocked connections in all browsers', () => {
    expect(isNetworkError(new TypeError('Load failed'))).toBe(true);
    expect(isNetworkError(new TypeError('Failed to fetch'))).toBe(true);
    expect(isNetworkError(new Error('Benutzer nicht gefunden.'))).toBe(false);
  });
  it('builds monthly PGN links across year boundaries', () => {
    const l = monthlyPgnUrls('Hikaru', 3, new Date(2026, 0, 15));
    expect(l.map((x) => x.url.slice(-11))).toEqual(['2026/01/pgn', '2025/12/pgn', '2025/11/pgn']);
    expect(l[0].url).toContain('/player/hikaru/');
  });
});

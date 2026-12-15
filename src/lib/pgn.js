// PGN import/export
import { Chess } from 'chess.js';
import { START_FEN } from './chessutil.js';

/** Split a multi-game PGN text into individual game strings */
export function splitPgn(text) {
  const norm = text.replace(/\r\n?/g, '\n').replace(/^﻿/, '').trim();
  if (!norm) return [];
  const lines = norm.split('\n');
  const games = [];
  let cur = [];
  let seenMoves = false;
  for (const line of lines) {
    const t = line.trim();
    if (t.startsWith('[') && seenMoves) {
      games.push(cur.join('\n'));
      cur = [];
      seenMoves = false;
    }
    if (t && !t.startsWith('[')) seenMoves = true;
    cur.push(line);
  }
  if (cur.join('').trim()) games.push(cur.join('\n'));
  return games;
}

function parseClocks(pgn) {
  const out = [];
  const re = /%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)/g;
  let m;
  while ((m = re.exec(pgn))) out.push(+m[1] * 3600 + +m[2] * 60 + +m[3]);
  return out;
}

/** Parse one PGN string into a CAISSA game record (without id). Throws on invalid PGN. */
export function parseGame(pgn, extra = {}) {
  const c = new Chess();
  // chess.js does not accept some exotic tokens; strip variations defensively if parse fails
  try {
    c.loadPgn(pgn);
  } catch (e) {
    const stripped = stripVariations(pgn);
    c.loadPgn(stripped);
  }
  const h = c.getHeaders();
  const history = c.history();
  const startFen = h.FEN || h.SetUp === '1' && h.FEN || START_FEN;
  if (!history.length) throw new Error('Partie enthält keine Züge');
  const tc = h.TimeControl || '';
  return {
    source: 'pgn',
    white: h.White || 'Weiß',
    black: h.Black || 'Schwarz',
    whiteElo: +h.WhiteElo || null,
    blackElo: +h.BlackElo || null,
    result: h.Result || '*',
    date: (h.UTCDate || h.Date || '').replace(/\?/g, '').replace(/\.+$/, ''),
    event: h.Event || '',
    site: h.Site || '',
    eco: h.ECO || '',
    opening: h.Opening || openingFromEcoUrl(h.ECOUrl) || '',
    timeControl: tc,
    timeClass: timeClassFrom(tc),
    termination: h.Termination || '',
    startFen,
    sans: history,
    clocks: parseClocks(pgn),
    pgn,
    ...extra,
  };
}

function openingFromEcoUrl(u) {
  if (!u) return '';
  const slug = u.split('/openings/')[1];
  return slug ? decodeURIComponent(slug).replace(/-/g, ' ').replace(/\.\.\./g, '…') : '';
}

export function timeClassFrom(tc) {
  if (!tc || tc === '-') return 'unbekannt';
  if (tc.includes('/')) return 'daily';
  const [base, inc] = tc.split('+').map(Number);
  const total = (base || 0) + 40 * (inc || 0);
  if (total < 180) return 'bullet';
  if (total < 600) return 'blitz';
  if (total < 3600) return 'rapid';
  return 'classical';
}

export function stripVariations(pgn) {
  let out = '';
  let depth = 0;
  for (const ch of pgn) {
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (depth === 0) out += ch;
  }
  return out;
}

/** Parse a whole PGN text. Returns { games, errors } */
export function parsePgnText(text, extra) {
  const games = [];
  const errors = [];
  splitPgn(text).forEach((g, i) => {
    try { games.push(parseGame(g, extra)); } catch (e) { errors.push(`Partie ${i + 1}: ${e.message}`); }
  });
  return { games, errors };
}

/** Export a game record (optionally with analysis annotations) as PGN */
export function exportPgn(game, { annotate = true } = {}) {
  const c = new Chess(game.startFen || START_FEN);
  const headers = {
    Event: game.event || (game.source === 'play' ? 'CAISSA Trainingspartie' : 'CAISSA Import'),
    Site: game.site || 'CAISSA',
    Date: game.date || new Date().toISOString().slice(0, 10).replace(/-/g, '.'),
    White: game.white,
    Black: game.black,
    Result: game.result || '*',
  };
  if (game.whiteElo) headers.WhiteElo = String(game.whiteElo);
  if (game.blackElo) headers.BlackElo = String(game.blackElo);
  if (game.eco) headers.ECO = game.eco;
  if (game.opening) headers.Opening = game.opening;
  if (game.timeControl) headers.TimeControl = game.timeControl;
  if (game.startFen && game.startFen !== START_FEN) { headers.SetUp = '1'; headers.FEN = game.startFen; }
  for (const [k, v] of Object.entries(headers)) c.setHeader(k, v);
  const an = annotate && game.analysis ? game.analysis.moves : null;
  game.sans.forEach((s, i) => {
    c.move(s);
    const a = an?.[i];
    if (a) {
      const parts = [];
      if (a.cls && !['best', 'book', 'excellent', 'good'].includes(a.cls)) parts.push(CLASS_LABEL_PGN[a.cls]);
      parts.push(`[%eval ${a.evalAfter?.mate != null ? '#' + a.evalAfter.mate : (a.evalAfter?.cp / 100).toFixed(2)}]`);
      if (a.bestSan && a.cls && ['inaccuracy', 'mistake', 'blunder', 'miss'].includes(a.cls)) parts.push(`Besser war ${a.bestSan}`);
      c.setComment(parts.join(' '));
    }
  });
  return c.pgn({ maxWidth: 80 }) + (headers.Result && !c.pgn().trim().endsWith(headers.Result) ? ' ' + headers.Result : '');
}

const CLASS_LABEL_PGN = {
  brilliant: 'Brillant (!!)',
  great: 'Großartiger Zug (!)',
  inaccuracy: 'Ungenauigkeit (?!)',
  mistake: 'Fehler (?)',
  blunder: 'Grober Fehler (??)',
  miss: 'Verpasster Gewinn',
};

export function downloadText(filename, text, mime = 'application/x-chess-pgn') {
  const blob = new Blob([text], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

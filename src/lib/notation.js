// Display helpers for move notation and evaluations
import { settings } from './store.js';

const DE = { N: 'S', B: 'L', R: 'T', Q: 'D', K: 'K' };
const FIG_W = { N: '♘', B: '♗', R: '♖', Q: '♕', K: '♔' };

export function fmtSan(san, mode = settings.get().notation) {
  if (!san) return '';
  if (mode === 'en') return san;
  if (mode === 'fig') return san.replace(/[NBRQK]/g, (c) => FIG_W[c]);
  return san.replace(/[NBRQK]/g, (c) => DE[c]).replace(/=([SLTD])/, '=$1');
}

export function fmtLine(sans, startPly = 0) {
  // startPly: ply index of first move (0 = white's first move)
  const out = [];
  sans.forEach((s, i) => {
    const ply = startPly + i;
    const num = Math.floor(ply / 2) + 1;
    if (ply % 2 === 0) out.push(`${num}.${fmtSan(s)}`);
    else if (i === 0) out.push(`${num}…${fmtSan(s)}`);
    else out.push(fmtSan(s));
  });
  return out.join(' ');
}

/** eval object: { cp } or { mate } from White's perspective */
export function fmtEval(ev) {
  if (!ev) return '–';
  if (ev.mate != null) return (ev.mate > 0 ? '+M' : '−M') + Math.abs(ev.mate);
  const v = ev.cp / 100;
  return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(2);
}

export const PIECE_NAMES = { p: 'Bauer', n: 'Springer', b: 'Läufer', r: 'Turm', q: 'Dame', k: 'König' };
export const PIECE_ART = { p: 'den Bauern', n: 'den Springer', b: 'den Läufer', r: 'den Turm', q: 'die Dame', k: 'den König' };
export const PIECE_ART_DAT = { p: 'dem Bauern', n: 'dem Springer', b: 'dem Läufer', r: 'dem Turm', q: 'der Dame', k: 'dem König' };

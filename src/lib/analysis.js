// Full game analysis: Stockfish evaluation of every position + move classification + explanations.
import { Chess } from 'chess.js';
import { winPct, moveAccuracy, uciToObj, moveToUci, gamePhase, detectMotifs, endgameType, START_FEN } from './chessutil.js';
import { explainMistake, explainGoodMove } from './explain.js';
import { isBookPosition, detectOpening } from '../data/openings/index.js';

export const CLASSES = {
  brilliant: { label: 'Brillant', short: '!!', color: 'var(--brilliant)' },
  great: { label: 'Starker Zug', short: '!', color: 'var(--great)' },
  best: { label: 'Bester Zug', short: '★', color: 'var(--best)' },
  excellent: { label: 'Exzellent', short: '👍', color: 'var(--excellent)' },
  good: { label: 'Gut', short: '✓', color: 'var(--goodmove)' },
  book: { label: 'Theorie', short: '📖', color: 'var(--book)' },
  inaccuracy: { label: 'Ungenauigkeit', short: '?!', color: 'var(--inaccuracy)' },
  mistake: { label: 'Fehler', short: '?', color: 'var(--mistake)' },
  blunder: { label: 'Grober Fehler', short: '??', color: 'var(--blunder)' },
};
export const ERROR_CLASSES = ['inaccuracy', 'mistake', 'blunder'];

/** Evaluate a terminal position without the engine */
function terminalEval(chess) {
  if (chess.isCheckmate()) return { mate: chess.turn() === 'w' ? -0 : 0, mated: chess.turn() };
  if (chess.isDraw() || chess.isStalemate()) return { cp: 0 };
  return null;
}

/**
 * Classify moves given engine results for every position.
 * posInfo[i] = { lines: [{eval, pv}] } for position before move i (i = 0..n), eval White-persp.
 */
export function classifyGame(game, posInfo) {
  const start = game.startFen || START_FEN;
  const c = new Chess(start);
  const fens = [c.fen()];
  const played = [];
  for (const s of game.sans) { played.push(c.move(s)); fens.push(c.fen()); }
  const evals = posInfo.map((p, i) => {
    const t = terminalEval(new Chess(fens[i]));
    if (t?.mated) return { mate: 0, matedSide: t.mated };
    if (t) return t;
    return p?.lines?.[0]?.eval || { cp: 0 };
  });
  const wp = (ev, color) => {
    if (ev.matedSide) return ev.matedSide === color ? 0 : 100;
    const w = winPct(ev);
    return color === 'w' ? w : 100 - w;
  };

  let bookOpen = true;
  const moves = played.map((m, i) => {
    const color = m.color;
    const info = posInfo[i] || { lines: [] };
    const bestLine = info.lines[0];
    const second = info.lines[1];
    const bestUci = bestLine?.pv?.[0];
    const playedUci = moveToUci(m);
    const isBest = bestUci === playedUci;
    const evalBefore = evals[i];
    const evalAfter = isBest && !evals[i + 1].matedSide ? (evals[i + 1].mate != null || Math.abs((evals[i + 1].cp ?? 0) - (evalBefore.cp ?? 0)) < 200 ? evals[i + 1] : evalBefore) : evals[i + 1];
    const winBefore = wp(evalBefore, color);
    const winAfter = isBest ? Math.max(wp(evals[i + 1], color), winBefore - 1) : wp(evals[i + 1], color);
    const loss = isBest ? 0 : Math.max(0, winBefore - winAfter);
    const chess = new Chess(fens[i]);
    const phase = gamePhase(chess, i);
    let bestSan = null;
    try { bestSan = bestUci ? new Chess(fens[i]).move(uciToObj(bestUci)).san : null; } catch { /* */ }

    let cls;
    const inBook = bookOpen && i < 30 && isBookPosition(fens[i + 1]);
    if (!inBook) bookOpen = false;
    if (inBook && loss < 8) cls = 'book';
    else if (isBest) {
      const secondLoss = second ? Math.max(0, winBefore - wp(second.eval, color)) : 0;
      const { themes } = detectMotifs(fens[i], m.san);
      if (themes.has('sacrifice') && winAfter >= 50 && winBefore < 97 && !m.san.includes('=')) cls = 'brilliant';
      else if (secondLoss >= 18 && winBefore < 92 && winAfter > 20) cls = 'great';
      else cls = 'best';
    } else if (loss < 3) cls = 'excellent';
    else if (loss < 8) cls = 'good';
    else if (loss < 16) cls = 'inaccuracy';
    else if (loss < 28) cls = 'mistake';
    else cls = 'blunder';

    const missedWin = ERROR_CLASSES.includes(cls) && winBefore >= 75 && winAfter < 60;
    const rec = {
      ply: i,
      san: m.san,
      uci: playedUci,
      color,
      fenBefore: fens[i],
      fenAfter: fens[i + 1],
      evalBefore,
      evalAfter: evals[i + 1].matedSide ? { mate: 0 } : evals[i + 1],
      bestUci,
      bestSan,
      bestPv: bestLine?.pv?.slice(0, 10) || [],
      altLines: info.lines.slice(0, 3).map((l) => ({ eval: l.eval, pv: l.pv.slice(0, 10) })),
      winBefore,
      winAfter,
      loss,
      accuracy: moveAccuracy(winBefore, winAfter),
      cls,
      phase,
      missedWin,
    };
    if (ERROR_CLASSES.includes(cls)) {
      const reply = posInfo[i + 1]?.lines?.[0]?.pv || [];
      const ex = explainMistake({
        fenBefore: fens[i], fenAfter: fens[i + 1], played: m, bestUci, bestPv: bestLine?.pv || [], bestEval: bestLine?.eval,
        replyPv: reply, evalAfter: evals[i + 1], cls, phase, ply: i, winBefore, winAfter, missedWin,
      });
      Object.assign(rec, { explanation: ex.text, tags: ex.tags, missedMotifs: ex.missedMotifs, allowedMotifs: ex.allowedMotifs, category: ex.category });
    } else {
      rec.explanation = explainGoodMove(fens[i], m, cls);
    }
    if (phase === 'endgame') rec.endgameType = endgameType(chess);
    return rec;
  });

  const summary = summarise(moves);
  const det = detectOpening(game.sans);
  const opening = game.opening || det?.name || '';
  return { moves, summary, opening, courseId: det?.courseId || null, version: 2 };
}

export function summarise(moves) {
  const out = {};
  for (const col of ['w', 'b']) {
    const ms = moves.filter((m) => m.color === col);
    const counts = {};
    for (const k of Object.keys(CLASSES)) counts[k] = 0;
    ms.forEach((m) => counts[m.cls]++);
    const acc = ms.map((m) => m.accuracy);
    const arith = acc.reduce((a, b) => a + b, 0) / (acc.length || 1);
    const harm = acc.length ? acc.length / acc.reduce((a, b) => a + 1 / Math.max(b, 5), 0) : 0;
    const byPhase = {};
    for (const ph of ['opening', 'middlegame', 'endgame']) {
      const p = ms.filter((m) => m.phase === ph);
      byPhase[ph] = p.length ? { accuracy: p.reduce((a, m) => a + m.accuracy, 0) / p.length, moves: p.length, errors: p.filter((m) => ERROR_CLASSES.includes(m.cls)).length } : null;
    }
    out[col] = {
      accuracy: Math.round(((arith + harm) / 2) * 10) / 10,
      counts,
      byPhase,
      missedWins: ms.filter((m) => m.missedWin).length,
      acpl: Math.round(ms.reduce((a, m) => a + Math.min(1000, Math.max(0, cpLoss(m))), 0) / (ms.length || 1)),
    };
  }
  return out;
}

function cpLoss(m) {
  const s = (e) => (e.mate != null ? (e.mate > 0 ? 1000 : e.mate < 0 ? -1000 : 0) : e.cp);
  const d = s(m.evalBefore) - s(m.evalAfter);
  return m.color === 'w' ? d : -d;
}

/**
 * Run engine analysis on a game. engine: Engine instance. onProgress(done,total)
 * Returns analysis object (see classifyGame).
 */
export async function analyseGame(game, engine, { depth = 14, onProgress, signal } = {}) {
  const start = game.startFen || START_FEN;
  const c = new Chess(start);
  const fens = [c.fen()];
  for (const s of game.sans) { c.move(s); fens.push(c.fen()); }
  const posInfo = [];
  await engine.init();
  engine.newGame();
  for (let i = 0; i < fens.length; i++) {
    if (signal?.aborted) throw new Error('abgebrochen');
    const ch = new Chess(fens[i]);
    if (ch.isGameOver()) { posInfo.push({ lines: [] }); continue; }
    const r = await engine.analyse(fens[i], { depth, multipv: 2, exclusive: false });
    posInfo.push({ lines: r.lines });
    onProgress?.(i + 1, fens.length);
  }
  const res = classifyGame(game, posInfo);
  res.depth = depth;
  res.analysedAt = Date.now();
  return res;
}

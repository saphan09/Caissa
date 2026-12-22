// Pedagogical explanations (rule-based, German). Separate from the raw engine evaluation.
import { Chess } from 'chess.js';
import { fmtSan, PIECE_NAMES, PIECE_ART } from './notation.js';
import { VALUES, opp, uciToObj, material, detectMotifs, THEME_DE } from './chessutil.js';

const fileOf = (s) => s[0];
const rankOf = (s) => +s[1];

function pawnFiles(ch, color) {
  const files = {};
  for (const row of ch.board()) for (const p of row) if (p && p.type === 'p' && p.color === color) files[fileOf(p.square)] = (files[fileOf(p.square)] || 0) + 1;
  return files;
}
function doubled(files) { return Object.values(files).filter((n) => n > 1).length; }
function isolated(files) {
  const F = 'abcdefgh';
  return Object.keys(files).filter((f) => { const i = F.indexOf(f); return !files[F[i - 1]] && !files[F[i + 1]]; }).length;
}
function isOpenFile(ch, file) {
  for (let r = 1; r <= 8; r++) { const p = ch.get(file + r); if (p && p.type === 'p') return false; }
  return true;
}
function isPassed(ch, sq, color) {
  const F = 'abcdefgh';
  const fi = F.indexOf(sq[0]);
  const r = rankOf(sq);
  for (const df of [-1, 0, 1]) {
    const f = F[fi + df];
    if (!f) continue;
    for (let rr = 1; rr <= 8; rr++) {
      if (color === 'w' ? rr <= r : rr >= r) continue;
      const p = ch.get(f + rr);
      if (p && p.type === 'p' && p.color !== color) return false;
    }
  }
  return true;
}
function kingSquare(ch, color) {
  for (const row of ch.board()) for (const p of row) if (p && p.type === 'k' && p.color === color) return p.square;
  return null;
}

/** Short German description of what a move does. */
export function describeMove(fen, mv) {
  const ch = new Chess(fen);
  let m;
  try { m = typeof mv === 'string' && /^[a-h][1-8][a-h][1-8]/.test(mv) ? ch.move(uciToObj(mv)) : ch.move(mv); } catch { return ''; }
  const san = fmtSan(m.san);
  const parts = [];
  if (m.san.startsWith('O-O')) return `${san} bringt den König durch die Rochade in Sicherheit und aktiviert den Turm`;
  if (ch.isCheckmate()) return `${san} setzt matt`;
  if (m.captured) parts.push(`schlägt ${PIECE_ART[m.captured]} auf ${m.to}`);
  if (m.promotion) parts.push(`verwandelt den Bauern in eine ${PIECE_NAMES[m.promotion]}`);
  if (m.san.includes('+')) parts.push('gibt Schach');
  if (!parts.length) {
    const homeRank = m.color === 'w' ? '1' : '8';
    if ((m.piece === 'n' || m.piece === 'b') && m.from[1] === homeRank) parts.push(`entwickelt ${PIECE_ART[m.piece]}`);
    else if (m.piece === 'r' && isOpenFile(ch, m.to[0])) parts.push(`besetzt mit dem Turm die offene ${m.to[0]}-Linie`);
    else if (m.piece === 'p' && ['d', 'e', 'c', 'f'].includes(m.to[0]) && Math.abs(rankOf(m.to) - rankOf(m.from)) && ch.moveNumber() < 15) parts.push('kämpft um das Zentrum und gewinnt Raum');
    else if (m.piece === 'p' && isPassed(ch, m.to, m.color)) parts.push('schiebt den Freibauern vor');
    else if (m.piece === 'k') parts.push('aktiviert den König');
    else if (['d4', 'd5', 'e4', 'e5', 'c4', 'c5', 'f4', 'f5'].includes(m.to) && m.piece !== 'p') parts.push(`zentralisiert ${PIECE_ART[m.piece]}`);
    else parts.push(`verbessert ${PIECE_ART[m.piece]}`);
  }
  // follow-up threats
  const motifs = detectMotifs(fen, m.san);
  const th = [...motifs.themes].filter((t) => ['fork', 'doubleAttack', 'pin', 'skewer', 'discoveredAttack'].includes(t));
  if (th.length) parts.push(`und erzeugt ${articleTheme(th[0])}`);
  return `${san} ${parts.join(', ')}`;
}

function articleTheme(t) {
  return { fork: 'eine Gabel', doubleAttack: 'einen Doppelangriff', pin: 'eine Fesselung', skewer: 'einen Spieß', discoveredAttack: 'einen Abzugsangriff' }[t] || THEME_DE[t];
}

function motifSentence(fen, uci, cont, mateIn) {
  const { themes, detail } = detectMotifs(fen, uciToObj(uci), cont, mateIn);
  const m = detail.move;
  if (!m) return { themes, text: '' };
  const san = fmtSan(m.san);
  if (themes.has('mate') && mateIn) return { themes, text: `Mit ${san} gab es ein forciertes Matt in ${mateIn}.` };
  if (themes.has('fork') || themes.has('doubleAttack')) {
    const t = (detail.targets || []).map((x) => `${PIECE_NAMES[x.type]} ${x.square}`).join(' und ');
    return { themes, text: `${san} hätte ${themes.has('fork') ? 'eine Gabel' : 'einen Doppelangriff'} gegen ${t} ergeben.` };
  }
  if (themes.has('pin')) return { themes, text: `${san} hätte ${PIECE_ART[detail.pin.a.type]} auf ${detail.pin.a.square} gegen ${PIECE_ART[detail.pin.b.type]} gefesselt.` };
  if (themes.has('skewer')) return { themes, text: `${san} hätte einen Spieß ermöglicht: ${PIECE_NAMES[detail.skewer.a.type]} muss weichen, dahinter fällt ${PIECE_NAMES[detail.skewer.b.type]}.` };
  if (themes.has('discoveredAttack')) return { themes, text: `${san} hätte einen Abzugsangriff ausgelöst: Die ${PIECE_NAMES[detail.discovered.by.type]} greift plötzlich ${PIECE_ART[detail.discovered.target.type]} an.` };
  if (themes.has('sacrifice')) return { themes, text: `${san} war ein starkes Opfer, das sich durch die Folgezüge auszahlt.` };
  return { themes, text: '' };
}

const TACTIC_KEYS = ['fork', 'doubleAttack', 'pin', 'skewer', 'discoveredAttack', 'mate', 'sacrifice'];

/**
 * Build the explanation for a non-best move.
 * ctx: { fenBefore, fenAfter, played (move obj), bestUci, bestPv, bestEval, replyPv, evalAfter, cls, phase, ply, winBefore, winAfter, missedWin }
 * Returns { text, tags:[...], missedMotifs:[...], allowedMotifs:[...], category }
 */
export function explainMistake(ctx) {
  const { fenBefore, fenAfter, played, bestUci, bestPv = [], replyPv = [], phase, ply } = ctx;
  const color = played.color;
  const tags = [];
  const lines = [];
  let category = 'strategic';
  const missedMotifs = [];
  const allowedMotifs = [];
  const bestMate = ctx.bestEval?.mate != null && (color === 'w' ? ctx.bestEval.mate > 0 : ctx.bestEval.mate < 0) ? Math.abs(ctx.bestEval.mate) : null;
  const oppMate = ctx.evalAfter?.mate != null && (color === 'w' ? ctx.evalAfter.mate < 0 : ctx.evalAfter.mate > 0) ? Math.abs(ctx.evalAfter.mate) : null;

  // 1) what does the opponent threaten now (allowed tactics / hanging material)
  if (replyPv.length) {
    const ch = new Chess(fenAfter);
    const mat0 = material(ch, color);
    const c2 = new Chess(fenAfter);
    let worst = mat0;
    replyPv.slice(0, 4).forEach((u) => { try { c2.move(uciToObj(u)); worst = Math.min(worst, material(c2, color)); } catch { /* */ } });
    const reply = (() => { try { return new Chess(fenAfter).move(uciToObj(replyPv[0])); } catch { return null; } })();
    if (oppMate) {
      lines.push(`Nach ${fmtSan(played.san)} hat dein Gegner ein forciertes Matt in ${oppMate} (beginnend mit ${fmtSan(reply?.san)}). Achte vor jedem Zug auf die Sicherheit deines Königs.`);
      tags.push('allowsMate'); allowedMotifs.push('mate'); category = 'tactical';
    } else if (mat0 - worst >= 2 && reply) {
      const m = motifSentence(fenAfter, replyPv[0], replyPv.slice(1, 6), null);
      const tactic = [...m.themes].find((t) => TACTIC_KEYS.includes(t));
      if (tactic) {
        allowedMotifs.push(tactic);
        lines.push(`Dieser Zug erlaubt dem Gegner ${articleTheme(tactic)} mit ${fmtSan(reply.san)}, wodurch du Material verlierst.`);
      } else if (reply.captured) {
        const hung = new Chess(fenAfter).get(reply.to);
        lines.push(`Nach deinem Zug ist ${PIECE_NAMES[hung?.type || reply.captured]} auf ${reply.to} ungenügend gedeckt – der Gegner schlägt mit ${fmtSan(reply.san)} und gewinnt Material.`);
        tags.push('hangingPiece');
      } else {
        lines.push(`Der Gegner antwortet mit ${fmtSan(reply.san)} und gewinnt Material.`);
      }
      category = 'tactical';
    }
  }

  // 2) what did the best move achieve (missed tactics)
  if (bestUci) {
    const ms = motifSentence(fenBefore, bestUci, bestPv.slice(1, 7), bestMate);
    const tactic = [...ms.themes].find((t) => TACTIC_KEYS.includes(t));
    const gain = (() => {
      const c2 = new Chess(fenBefore);
      const m0 = material(c2, color);
      let best = m0;
      bestPv.slice(0, 5).forEach((u, i) => { try { c2.move(uciToObj(u)); if (i % 2 === 0 || i === 4) best = Math.max(best, material(c2, color)); } catch { /* */ } });
      return best - m0;
    })();
    if (tactic && (bestMate || gain >= 2)) {
      missedMotifs.push(tactic);
      lines.push(`Übersehene Taktik: ${ms.text}`);
      category = 'tactical';
    } else if (bestMate) {
      missedMotifs.push('mate');
      lines.push(`Du hattest ein forciertes Matt in ${bestMate}: ${describeMove(fenBefore, bestUci)}.`);
      category = 'tactical';
    } else if (gain >= 2) {
      lines.push(`Möglich war Materialgewinn: ${describeMove(fenBefore, bestUci)}.`);
      tags.push('missedMaterial');
      category = 'tactical';
    }
  }

  // 3) strategic heuristics if no tactical story
  if (category === 'strategic') {
    const s = strategicReasons(fenBefore, played, bestUci, phase, ply);
    lines.push(...s.lines);
    tags.push(...s.tags);
  }

  if (ctx.missedWin) lines.push('Du standest auf Gewinn – dieser Zug hat den Großteil deines Vorteils verschenkt.');
  if (bestUci && !lines.some((l) => l.includes('Besser'))) lines.push(`Besser war ${describeMove(fenBefore, bestUci)}.`);
  return { text: lines.join(' '), tags, missedMotifs, allowedMotifs, category };
}

export const STRATEGIC_DE = {
  earlyQueen: 'Frühe Damenausflüge',
  repeatMove: 'Figur in der Eröffnung mehrfach gezogen',
  kingWalk: 'Rochaderecht verloren',
  kingShield: 'Königsstellung geschwächt',
  rimKnight: 'Springer am Rand',
  doubledPawns: 'Doppelbauern verursacht',
  isolatedPawn: 'Isolierten Bauern verursacht',
  passiveKing: 'König im Endspiel zu passiv',
  passedPawn: 'Freibauer nicht genutzt',
  openFile: 'Offene Linie nicht besetzt',
  development: 'Entwicklung vernachlässigt',
  passive: 'Passiver Zug',
  hangingPiece: 'Figur eingestellt',
  missedMaterial: 'Materialgewinn verpasst',
  allowsMate: 'Matt zugelassen',
};

function strategicReasons(fenBefore, played, bestUci, phase, ply) {
  const tags = [];
  const lines = [];
  const ch = new Chess(fenBefore);
  const color = played.color;
  const after = new Chess(fenBefore);
  after.move(played.san);
  let best = null;
  try { best = new Chess(fenBefore).move(uciToObj(bestUci)); } catch { /* */ }

  if (phase === 'opening') {
    if (played.piece === 'q' && !played.captured && ply < 14) {
      tags.push('earlyQueen');
      lines.push('Die Dame zu früh ins Spiel zu bringen kostet Zeit: Der Gegner entwickelt seine Figuren mit Tempo, indem er sie angreift.');
    }
    const homeRank = color === 'w' ? '1' : '8';
    const undeveloped = ['b', 'g', 'c', 'f'].filter((f) => { const p = ch.get(f + homeRank); return p && p.color === color && (p.type === 'n' || p.type === 'b'); }).length;
    if (played.piece !== 'p' && played.from[1] !== homeRank && played.piece !== 'k' && undeveloped >= 2 && !played.captured && !tags.length) {
      tags.push('repeatMove');
      lines.push(`In der Eröffnung sollte jede Figur möglichst nur einmal ziehen – noch ${undeveloped} Leichtfiguren stehen auf der Grundreihe.`);
    } else if (best && (best.piece === 'n' || best.piece === 'b') && best.from[1] === homeRank && !tags.length && played.piece === 'p' && !['c', 'd', 'e', 'f'].includes(played.to[0])) {
      tags.push('development');
      lines.push('Randbauernzüge in der Eröffnung bringen wenig – wichtiger sind Entwicklung, Zentrum und Königssicherheit.');
    }
  }
  if (played.piece === 'k' && !played.san.startsWith('O-O') && phase !== 'endgame') {
    const rights = ch.getCastlingRights?.(color);
    if (!rights || rights.k || rights.q) {
      tags.push('kingWalk');
      lines.push('Der Königszug kostet das Rochaderecht; der König bleibt in der Mitte verwundbar.');
    }
  }
  const ks = kingSquare(ch, color);
  if (played.piece === 'p' && ks && phase !== 'endgame') {
    const kf = ks[0];
    const shieldFiles = ['g', 'h'].includes(kf) ? ['f', 'g', 'h'] : ['a', 'b', 'c'].includes(kf) ? ['a', 'b', 'c'] : [];
    if (shieldFiles.includes(played.from[0]) && !played.captured) {
      tags.push('kingShield');
      lines.push('Dieser Bauernzug schwächt die Bauernstruktur vor deinem König und öffnet Angriffslinien für den Gegner.');
    }
  }
  if (played.piece === 'n' && ['a', 'h'].includes(played.to[0]) && !played.captured) {
    tags.push('rimKnight');
    lines.push('„Ein Springer am Rand bringt Kummer und Schand“: Am Rand kontrolliert der Springer nur wenige Felder.');
  }
  const pf0 = pawnFiles(ch, color);
  const pf1 = pawnFiles(after, color);
  if (doubled(pf1) > doubled(pf0)) { tags.push('doubledPawns'); lines.push('Der Zug erzeugt Doppelbauern – eine dauerhafte Schwäche der Bauernstruktur.'); }
  if (isolated(pf1) > isolated(pf0)) { tags.push('isolatedPawn'); lines.push('Nach dem Zug hast du einen isolierten Bauern, der leicht zum Angriffsziel wird.'); }

  if (phase === 'endgame' && best) {
    if (best.piece === 'k' && played.piece !== 'k') { tags.push('passiveKing'); lines.push('Im Endspiel ist der König eine starke Figur – er gehört aktiv ins Zentrum oder vor die Bauern.'); }
    if (best.piece === 'p' && isPassed(new Chess(fenBefore), best.from, color) && played.piece !== 'p') { tags.push('passedPawn'); lines.push('„Freibauern müssen laufen“: Der Vormarsch des Freibauern war hier am stärksten.'); }
  }
  if (best && best.piece === 'r' && isOpenFile(new Chess(fenBefore), best.to[0]) && played.piece !== 'r' && !tags.length) {
    tags.push('openFile');
    lines.push(`Türme gehören auf offene Linien – die ${best.to[0]}-Linie war frei.`);
  }
  if (!tags.length && best) {
    const backwards = color === 'w' ? rankOf(played.to) < rankOf(played.from) : rankOf(played.to) > rankOf(played.from);
    if (backwards && played.piece !== 'p' && !played.captured) {
      tags.push('passive');
      lines.push('Der Rückzug ist zu passiv und gibt dem Gegner die Initiative.');
    } else {
      tags.push('passive');
      lines.push('Der Zug verbessert deine Stellung nicht genug; die Engine findet einen klar wirksameren Plan.');
    }
  }
  return { tags, lines };
}

export function explainGoodMove(fen, played, cls) {
  const d = describeMove(fen, played.san);
  if (cls === 'brilliant') return `Brillant! ${d}. Ein Opfer, das die Engine als bestes bewertet – genau so werden Partien entschieden.`;
  if (cls === 'great') return `Großartiger Zug: ${d}. Es war praktisch der einzige Zug, der die Stellung hält bzw. den Vorteil wahrt.`;
  if (cls === 'best') return `Bester Zug: ${d}.`;
  if (cls === 'book') return `Theoriezug: ${d}.`;
  if (cls === 'excellent') return `Sehr guter Zug: ${d}.`;
  return `Solider Zug: ${d}.`;
}

/** Analyses saved by older versions can contain a pin without its square. */
export const cleanText = (t) => (t || '').replaceAll(' auf undefined', '');

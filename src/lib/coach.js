// Long-term personal coach: aggregates analysed games into strengths, weaknesses and a training plan.
import { settings } from './store.js';
import { ERROR_CLASSES } from './analysis.js';
import { detectOpening, courseById } from '../data/openings/index.js';
import { THEME_DE, PHASE_DE } from './chessutil.js';
import { STRATEGIC_DE, cleanText } from './explain.js';
import { ENDGAMES } from '../data/endgames.js';

export function myColorOf(game) {
  if (game.myColor) return game.myColor;
  const names = (settings.get().myNames || []).map((n) => n.trim().toLowerCase()).filter(Boolean);
  const cc = settings.get().chesscomUser?.trim().toLowerCase();
  if (cc) names.push(cc);
  if (names.includes((game.white || '').toLowerCase())) return 'w';
  if (names.includes((game.black || '').toLowerCase())) return 'b';
  return null;
}

export function myResult(game, color = myColorOf(game)) {
  if (!color) return null;
  if (game.result === '1/2-1/2') return 'draw';
  if (game.result === '1-0') return color === 'w' ? 'win' : 'loss';
  if (game.result === '0-1') return color === 'b' ? 'win' : 'loss';
  return null;
}

export function openingName(game) {
  return game.analysis?.opening || game.opening || detectOpening(game.sans)?.name || 'Unbekannte Eröffnung';
}

function inc(obj, key, by = 1) { obj[key] = (obj[key] || 0) + by; }

/** Main aggregation */
export function computeStats(games) {
  const mine = games.map((g) => ({ g, color: myColorOf(g) })).filter((x) => x.color);
  const st = {
    total: games.length,
    analysed: games.filter((g) => g.analysis).length,
    withColor: mine.length,
    wins: 0, draws: 0, losses: 0,
    byTimeClass: {},
    ratingHistory: [],
    accuracy: null,
    phaseAccuracy: { opening: [], middlegame: [], endgame: [] },
    classCounts: {},
    missedWins: 0,
    missedMotifs: {},
    allowedMotifs: {},
    strategic: {},
    errorsByPhase: { opening: 0, middlegame: 0, endgame: 0 },
    movesByPhase: { opening: 0, middlegame: 0, endgame: 0 },
    endgames: {},
    openings: {},
    timeTrouble: { errors: 0, moves: 0 },
    accuracyTrend: [],
    examples: [], // worst moves for review
  };
  const accs = [];
  for (const { g, color } of mine) {
    const r = myResult(g, color);
    if (r === 'win') st.wins++; else if (r === 'draw') st.draws++; else if (r === 'loss') st.losses++;
    const tc = g.timeClass || 'unbekannt';
    st.byTimeClass[tc] ||= { games: 0, wins: 0, draws: 0, losses: 0 };
    st.byTimeClass[tc].games++;
    if (r) st.byTimeClass[tc][r === 'win' ? 'wins' : r === 'draw' ? 'draws' : 'losses']++;
    const elo = color === 'w' ? g.whiteElo : g.blackElo;
    const t = g.endTime || Date.parse((g.date || '').replace(/\./g, '-')) || g.importedAt;
    if (elo) st.ratingHistory.push({ t, y: elo, tc, label: new Date(t).toLocaleDateString('de-DE') });

    const on = openingName(g);
    const key = `${on}|${color}`;
    st.openings[key] ||= { name: on, color, games: 0, score: 0, accuracy: [], errors: 0, courseId: detectOpening(g.sans)?.courseId || null };
    const op = st.openings[key];
    op.games++;
    op.score += r === 'win' ? 1 : r === 'draw' ? 0.5 : 0;

    const an = g.analysis;
    if (!an) continue;
    const sum = an.summary[color];
    accs.push(sum.accuracy);
    op.accuracy.push(sum.accuracy);
    st.accuracyTrend.push({ t, y: sum.accuracy, label: new Date(t).toLocaleDateString('de-DE') });
    st.missedWins += sum.missedWins;
    for (const ph of ['opening', 'middlegame', 'endgame']) if (sum.byPhase[ph]) st.phaseAccuracy[ph].push(sum.byPhase[ph].accuracy);
    const clocks = g.clocks || [];
    an.moves.forEach((m, i) => {
      if (m.color !== color) return;
      inc(st.classCounts, m.cls);
      st.movesByPhase[m.phase]++;
      const err = ERROR_CLASSES.includes(m.cls);
      const lowClock = clocks[i] != null && clocks[i] < 30;
      if (lowClock) { st.timeTrouble.moves++; if (err) st.timeTrouble.errors++; }
      if (!err) return;
      st.errorsByPhase[m.phase]++;
      if (m.phase === 'opening') op.errors++;
      (m.missedMotifs || []).forEach((x) => inc(st.missedMotifs, x));
      (m.allowedMotifs || []).forEach((x) => inc(st.allowedMotifs, x));
      (m.tags || []).forEach((x) => inc(st.strategic, x));
      if (m.phase === 'endgame' && m.endgameType) {
        st.endgames[m.endgameType] ||= { errors: 0, loss: 0 };
        st.endgames[m.endgameType].errors++;
        st.endgames[m.endgameType].loss += m.loss;
      }
      if (m.cls !== 'inaccuracy') st.examples.push({ gameId: g.id, ply: m.ply, loss: m.loss, cls: m.cls, san: m.san, text: cleanText(m.explanation), opp: color === 'w' ? g.black : g.white });
    });
  }
  st.accuracy = accs.length ? accs.reduce((a, b) => a + b, 0) / accs.length : null;
  for (const ph of Object.keys(st.phaseAccuracy)) {
    const a = st.phaseAccuracy[ph];
    st.phaseAccuracy[ph] = a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  }
  st.ratingHistory.sort((a, b) => a.t - b.t);
  st.accuracyTrend.sort((a, b) => a.t - b.t);
  st.examples.sort((a, b) => b.loss - a.loss);
  st.openingList = Object.values(st.openings).map((o) => ({ ...o, pct: (o.score / o.games) * 100, acc: o.accuracy.length ? o.accuracy.reduce((a, b) => a + b, 0) / o.accuracy.length : null }));
  return st;
}

export function topEntries(obj, n = 5, labels = {}) {
  return Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => ({ key: k, label: labels[k] || k, value: v }));
}

const MOTIF_TO_TACTIC = { fork: 'fork', doubleAttack: 'doubleAttack', pin: 'pin', skewer: 'skewer', discoveredAttack: 'discoveredAttack', mate: 'mate', sacrifice: 'sacrifice' };

/** Personal recommendations with concrete actions */
export function recommendations(st, tactics) {
  const recs = [];
  if (!st.analysed) {
    recs.push({ prio: 10, piece: 'wP', title: 'Importiere und analysiere deine Partien', text: 'Lade deine Partien von Chess.com oder als PGN. Erst mit analysierten Partien kann ich deine typischen Fehler erkennen.', href: '#/import', action: 'Partien importieren' });
  }
  if (st.total && !st.withColor) {
    recs.push({ prio: 9, piece: 'wK', title: 'Sag mir, welche Partien deine sind', text: 'Trage in den Einstellungen deinen Spielernamen ein, damit ich deine Züge von denen deiner Gegner unterscheiden kann.', href: '#/einstellungen', action: 'Namen eintragen' });
  }
  const missed = topEntries(st.missedMotifs, 3);
  if (missed.length) {
    const m = missed[0];
    recs.push({ prio: 8, piece: 'wN', title: `Übersehene Taktik: ${THEME_DE[m.key] || m.key}`, text: `In deinen Partien hast du ${m.value}× ${THEME_DE[m.key] || m.key} übersehen. Trainiere gezielt dieses Motiv.`, href: `#/taktik?thema=${MOTIF_TO_TACTIC[m.key] || ''}`, action: 'Motiv trainieren' });
  }
  const allowed = topEntries(st.allowedMotifs, 2);
  if (allowed.length) {
    const m = allowed[0];
    recs.push({ prio: 7, piece: 'wR', title: `Gegnerische ${THEME_DE[m.key] || m.key} zugelassen`, text: `${m.value}× hat dein Gegner nach deinem Zug ${THEME_DE[m.key] || m.key} ausführen können. Frage dich vor jedem Zug: „Was droht mein Gegner?“ (Schachs, Schlagzüge, Drohungen).`, href: '#/taktik?thema=defense', action: 'Verteidigung üben' });
  }
  const ph = Object.entries(st.errorsByPhase).map(([k, v]) => ({ k, rate: st.movesByPhase[k] ? v / st.movesByPhase[k] : 0, v })).sort((a, b) => b.rate - a.rate)[0];
  if (ph && ph.v >= 2) {
    const target = ph.k === 'opening' ? { href: '#/akademie', action: 'Zur Eröffnungsakademie' } : ph.k === 'endgame' ? { href: '#/endspiele', action: 'Endspiele üben' } : { href: '#/taktik', action: 'Taktik trainieren' };
    recs.push({ prio: 6, piece: 'bB', title: `Schwächste Phase: ${PHASE_DE[ph.k]}`, text: `${Math.round(ph.rate * 100)} % deiner Züge im ${PHASE_DE[ph.k]} sind Ungenauigkeiten oder Fehler.`, ...target });
  }
  const strat = topEntries(st.strategic, 2);
  if (strat.length) {
    const s = strat[0];
    recs.push({ prio: 5, piece: 'bR', title: `Wiederkehrendes Muster: ${STRATEGIC_DE[s.key] || s.key}`, text: STRAT_ADVICE[s.key] || 'Achte in deinen nächsten Partien bewusst auf dieses Muster.', href: '#/partien', action: 'Beispiele ansehen' });
  }
  const weakOpening = (st.openingList || []).filter((o) => o.games >= 2).sort((a, b) => a.pct - b.pct)[0];
  if (weakOpening && weakOpening.pct < 50) {
    const c = weakOpening.courseId && courseById(weakOpening.courseId);
    recs.push({ prio: 6, piece: 'wB', title: `Problem-Eröffnung: ${weakOpening.name}`, text: `Mit ${weakOpening.color === 'w' ? 'Weiß' : 'Schwarz'} erzielst du hier nur ${Math.round(weakOpening.pct)} % aus ${weakOpening.games} Partien.`, href: c ? `#/akademie/${c.id}` : '#/akademie', action: c ? `${c.name} lernen` : 'Eröffnungen lernen' });
  }
  const eg = Object.entries(st.endgames).sort((a, b) => b[1].errors - a[1].errors)[0];
  if (eg) {
    const pos = ENDGAMES.find((e) => eg[0].startsWith(e.type.replace('endspiel', ''))) || ENDGAMES.find((e) => e.type === 'Turmendspiel');
    recs.push({ prio: 5, piece: 'wK', title: `Endspiel-Schwäche: ${eg[0]}`, text: `${eg[1].errors} Fehler in ${eg[0]}en. Übe die Grundstellungen gegen Stockfish.`, href: `#/spielen?endspiel=${pos?.id || 'lucena'}`, action: 'Endspiel üben' });
  }
  if (st.timeTrouble.moves >= 10 && st.timeTrouble.errors / st.timeTrouble.moves > 0.25) {
    recs.push({ prio: 6, piece: 'bQ', title: 'Fehler in Zeitnot', text: `${Math.round((st.timeTrouble.errors / st.timeTrouble.moves) * 100)} % deiner Züge mit weniger als 30 Sekunden auf der Uhr sind Fehler. Teile deine Bedenkzeit besser ein – spiele in der Eröffnung zügiger.`, href: '#/spielen', action: 'Längere Bedenkzeit spielen' });
  }
  if (st.missedWins >= 2) {
    recs.push({ prio: 6, piece: 'wQ', title: 'Gewonnene Stellungen verwerten', text: `${st.missedWins}× hast du eine Gewinnstellung aus der Hand gegeben. Vereinfache in Vorteilsstellungen (Figuren tauschen) und prüfe gegnerische Gegenchancen.`, href: '#/taktik?thema=advantage', action: 'Vorteil verwerten üben' });
  }
  if (tactics && tactics.solved + tactics.failed < 20) {
    recs.push({ prio: 4, piece: 'bN', title: 'Tägliches Taktiktraining', text: 'Taktik entscheidet die meisten Amateurpartien. 10 Minuten am Tag bringen spürbare Fortschritte.', href: '#/taktik', action: 'Aufgaben lösen' });
  }
  return recs.sort((a, b) => b.prio - a.prio);
}

const STRAT_ADVICE = {
  earlyQueen: 'Du bringst deine Dame oft zu früh ins Spiel. Entwickle zuerst Springer und Läufer – die Dame kommt später.',
  repeatMove: 'Du ziehst in der Eröffnung Figuren mehrfach. Ziel: Jede Figur einmal ziehen, dann rochieren.',
  kingWalk: 'Dein König verliert oft das Rochaderecht. Rochiere früh!',
  kingShield: 'Du schwächst häufig die Bauern vor deinem König. Ziehe diese Bauern nur mit konkretem Grund.',
  rimKnight: 'Deine Springer landen oft am Rand. Zentralisiere sie – dort kontrollieren sie doppelt so viele Felder.',
  doubledPawns: 'Du erzeugst oft Doppelbauern. Achte beim Schlagen darauf, mit welcher Figur du zurücknimmst.',
  isolatedPawn: 'Du bekommst oft isolierte Bauern. Plane deine Bauernstruktur vorausschauend.',
  passiveKing: 'Im Endspiel aktivierst du deinen König zu spät. Ab dem Endspiel gehört er ins Zentrum!',
  passedPawn: 'Du nutzt deine Freibauern zu selten. „Freibauern müssen laufen!“',
  openFile: 'Deine Türme stehen oft nicht auf offenen Linien. Suche nach halboffenen und offenen Linien.',
  development: 'Du vernachlässigst die Entwicklung. Erst Figuren raus, dann Aktionen.',
  passive: 'Viele deiner Fehler sind passive Züge. Suche aktiv nach Plänen und Angriffszielen.',
  hangingPiece: 'Du lässt oft Figuren ungedeckt. Prüfe vor jedem Zug: Ist alles gedeckt, was angegriffen werden kann?',
  missedMaterial: 'Du übersiehst Materialgewinne. Prüfe in jeder Stellung zuerst alle Schlagzüge und Schachs.',
  allowsMate: 'Du übersiehst Mattdrohungen. Kontrolliere immer die Sicherheit deines Königs.',
};

/** Weekly training plan (7 days) derived from recommendations */
export function trainingPlan(st, tactics, trainerDue) {
  const recs = recommendations(st, tactics);
  const days = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
  const tasks = [];
  const missed = topEntries(st.missedMotifs, 3);
  const tacticTheme = missed[0]?.key || null;
  const t = (title, detail, href, minutes) => ({ title, detail, href, minutes });
  const base = [
    t('Taktik-Aufwärmen', tacticTheme ? `15 Aufgaben zum Motiv ${THEME_DE[tacticTheme]}` : '15 gemischte Taktikaufgaben', `#/taktik${tacticTheme ? '?thema=' + tacticTheme : ''}`, 15),
    t('Eröffnungswiederholung', trainerDue ? `${trainerDue} fällige Varianten im Trainer` : 'Eine Variante deines Repertoires wiederholen', '#/trainer', 10),
    t('Eigene Partie analysieren', 'Analysiere deine letzte Verlustpartie und lies die Erklärungen zu jedem Fehler', '#/partien', 15),
    t('Endspieltechnik', 'Spiele eine Endspiel-Grundstellung gegen Stockfish', '#/endspiele', 10),
    t('Trainingspartie', 'Eine Partie (15+10) gegen Stockfish auf deinem Niveau, danach analysieren', '#/spielen', 30),
  ];
  for (const r of recs.slice(0, 3)) if (r.href) tasks.push(t(r.title, r.text, r.href, 15));
  return days.map((d, i) => ({
    day: d,
    tasks: [base[0], i % 2 === 0 ? base[1] : base[3], tasks[i % Math.max(1, tasks.length)] || base[2], i === 5 ? base[4] : i === 6 ? base[2] : null].filter(Boolean),
  }));
}

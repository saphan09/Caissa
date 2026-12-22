import { useMemo } from 'react';
import { useGames } from '../lib/useGames.js';
import { computeStats, recommendations, trainingPlan, topEntries } from '../lib/coach.js';
import { progress, settings, useStore } from '../lib/store.js';
import { HBars, LineChart, Donut, ClsIcon } from '../components/ui.jsx';
import { Section, Segments, LinkRow, Figure, PageHead, Empty } from '../components/layout.jsx';
import { THEME_DE, PHASE_DE } from '../lib/chessutil.js';
import { STRATEGIC_DE } from '../lib/explain.js';
import { CLASSES } from '../lib/analysis.js';
import { COURSES, STEP_KEYS, courseLines } from '../data/openings/index.js';
import { dueCount } from '../lib/srs.js';
import { fmtSan } from '../lib/notation.js';
import { GameRow, TC_DE } from './Games.jsx';

const PHASES = ['opening', 'middlegame', 'endgame'];
const PHASE_COLOR = ['var(--gold)', 'var(--cyan)', 'var(--good)'];

export default function Coach({ tab }) {
  const games = useGames();
  const prog = useStore(progress);
  const s = useStore(settings);
  const st = useMemo(() => computeStats(games || []), [games, s.myNames, s.chesscomUser]);
  if (!games) return <div className="loading">Lädt …</div>;
  const view = tab === 'plan' || tab === 'fehler' ? tab : 'stand';
  const View = { stand: Standing, fehler: Mistakes, plan: Plan }[view];
  return (
    <div className="stack-24">
      <PageHead title="Coach"><Segments label="Coach" items={[['stand', 'Dein Stand'], ['fehler', 'Deine Fehler'], ['plan', 'Wochenplan']]} value={view} hrefs={{ stand: '#/coach', fehler: '#/coach/fehler', plan: '#/coach/plan' }} /></PageHead>
      {st.total > 0 && !st.withColor && <div className="notice gold">Ich weiß noch nicht, welche Seite du gespielt hast. <a href="#/einstellungen">Trag deinen Spielernamen ein</a>, dann werte ich deine Partien aus.</div>}
      <View st={st} prog={prog} games={games} />
    </div>
  );
}

/* ---------- where you stand ---------- */
function Standing({ st, prog, games }) {
  const recs = useMemo(() => recommendations(st, prog.tactics), [st, prog.tactics]);
  const tac = prog.tactics;
  const tried = tac.solved + tac.failed;
  const pct = st.withColor ? Math.round(((st.wins + st.draws * 0.5) / st.withColor) * 100) : null;
  const lines = COURSES.map((c) => ({ c, done: STEP_KEYS.filter((k) => prog.openings[c.id]?.steps?.[k]).length })).filter((x) => x.done).sort((a, b) => b.done - a.done);
  const strengths = findStrengths(st);
  return (
    <>
      <div className="card"><div className="figures">
        <Figure value={st.ratingHistory.at(-1)?.y ?? '–'} label="Elo zuletzt" />
        <Figure value={st.accuracy == null ? '–' : `${Math.round(st.accuracy)} %`} label="Genauigkeit" />
        <Figure value={pct == null ? '–' : `${pct} %`} label="Punkte geholt" />
        <Figure value={Math.round(tac.rating)} label="Taktik-Rating" />
      </div></div>

      <div className="grid g2">
        <Section title="Daran solltest du arbeiten">
          <div className="rows">
            {recs.slice(0, 4).map((r) => <LinkRow key={r.title} piece={r.piece} title={r.title} text={r.text} href={r.href} />)}
            {!recs.length && <div className="empty small">Gerade nichts Dringendes. Analysiere weitere Partien, dann finde ich mehr.</div>}
          </div>
        </Section>
        <div className="stack-24">
          <Section title="Deine Partien" action="Alle Partien" href="#/partien">
            <div className="card stack-16">
              <WDL w={st.wins} d={st.draws} l={st.losses} />
              {Object.keys(st.byTimeClass).length > 0 && (
                <table className="table"><tbody>
                  {Object.entries(st.byTimeClass).sort((a, b) => b[1].games - a[1].games).map(([k, v]) => <tr key={k}><td>{TC_DE[k] || 'Sonstige'}</td><td className="num">{v.games} {v.games === 1 ? 'Partie' : 'Partien'}</td><td className="num">{Math.round(((v.wins + v.draws / 2) / v.games) * 100)} %</td></tr>)}
                </tbody></table>
              )}
            </div>
          </Section>
          {strengths.length > 0 && <Section title="Das kannst du gut"><div className="card prose"><ul>{strengths.map((x) => <li key={x}>{x}</li>)}</ul></div></Section>}
        </div>
      </div>

      <div className="grid g2">
        <Section title="Elo aus deinen Partien">
          <div className="card">{st.ratingHistory.length > 1 ? <LineChart points={st.ratingHistory.slice(-80)} height={220} yLabel="Elo-Verlauf" /> : <div className="empty small">Hier erscheint dein Verlauf, sobald du <a href="#/import">Partien von Chess.com holst</a>.</div>}</div>
        </Section>
        <Section title="Genauigkeit nach Phase">
          <div className="card stack-16">
            <div className="row" style={{ justifyContent: 'space-around', flexWrap: 'nowrap' }}>{PHASES.map((ph, i) => <Donut key={ph} value={st.phaseAccuracy[ph]} size={92} label={PHASE_DE[ph]} color={PHASE_COLOR[i]} />)}</div>
            {st.accuracyTrend.length > 1 && <LineChart points={st.accuracyTrend.slice(-60)} height={150} color="var(--good)" yLabel="Genauigkeit" formatY={(v) => `${Math.round(v)} %`} />}
          </div>
        </Section>
      </div>

      <div className="grid g2">
        <Section title="Taktik" action="Trainieren" href="#/taktik">
          <div className="card stack-16">
            <div className="figures">
              <Figure value={tried} label="Aufgaben" />
              <Figure value={tried ? `${Math.round((tac.solved / tried) * 100)} %` : '–'} label="gelöst" />
              <Figure value={tac.bestStreak} label="Beste Serie" />
            </div>
            {tac.history.length > 1 && <LineChart points={tac.history.slice(-40).map((h) => ({ y: h.rating }))} height={150} yLabel="Taktik-Rating" />}
          </div>
        </Section>
        <Section title="Eröffnungskurse" action="Alle Kurse" href="#/akademie">
          <div className="rows">
            {lines.slice(0, 5).map(({ c, done }) => <LinkRow key={c.id} piece={c.side === 'w' ? 'wP' : 'bP'} title={c.name} href={`#/akademie/${c.id}`} progress={(done / STEP_KEYS.length) * 100} note={`${done}/${STEP_KEYS.length}`} />)}
            {!lines.length && <LinkRow piece="wP" title="Noch kein Kurs begonnen" text="Such dir deine erste Eröffnung aus" href="#/akademie" />}
          </div>
        </Section>
      </div>

      {games.length > 0 && <Section title="Letzte Partien" action="Alle Partien" href="#/partien"><div className="rows">{games.slice(0, 5).map((g) => <GameRow key={g.id} g={g} />)}</div></Section>}
    </>
  );
}

function findStrengths(st) {
  const out = [];
  const best = PHASES.filter((p) => st.phaseAccuracy[p] != null).sort((a, b) => st.phaseAccuracy[b] - st.phaseAccuracy[a])[0];
  if (best) out.push(`Am genauesten spielst du ${best === 'opening' ? 'in der Eröffnung' : `im ${PHASE_DE[best]}`}: ${Math.round(st.phaseAccuracy[best])} %.`);
  const op = (st.openingList || []).filter((o) => o.games >= 2).sort((a, b) => b.pct - a.pct)[0];
  if (op && op.pct >= 50) out.push(`${op.name} mit ${op.color === 'w' ? 'Weiß' : 'Schwarz'} liegt dir: ${Math.round(op.pct)} % der Punkte.`);
  const stars = (st.classCounts.brilliant || 0) + (st.classCounts.great || 0);
  if (stars) out.push(`Du hast ${stars} ${stars === 1 ? 'brillanten oder großartigen Zug' : 'brillante oder großartige Züge'} gefunden.`);
  return out;
}

/* ---------- mistakes and patterns ---------- */
function Mistakes({ st }) {
  if (!st.analysed) return <Empty piece="bN" title="Noch keine Partie analysiert"><p>Sobald Stockfish deine Partien ausgewertet hat, zeige ich dir hier deine Muster.</p><div style={{ marginTop: 18 }}><a className="btn primary" href="#/partien">Zu deinen Partien</a></div></Empty>;
  const endgames = Object.entries(st.endgames).map(([k, v]) => ({ label: k, value: v.errors })).sort((a, b) => b.value - a.value).slice(0, 6);
  const openings = [...(st.openingList || [])].sort((a, b) => b.games - a.games).slice(0, 12);
  return (
    <>
      <div className="card"><div className="figures">
        {['inaccuracy', 'mistake', 'blunder'].map((c) => <Figure key={c} value={st.classCounts[c] || 0} label={{ inaccuracy: 'Ungenau', mistake: 'Fehler', blunder: 'Grobe Fehler' }[c]} />)}
        <Figure value={st.missedWins} label="Gewinn verpasst" />
      </div></div>
      <Section title="Aus diesen Fehlern lernst du am meisten">
        <div className="rows">
          {st.examples.slice(0, 8).map((e, i) => (
            <a key={i} href={`#/analyse/${encodeURIComponent(e.gameId)}?zug=${e.ply + 1}`} className="link-row" style={{ alignItems: 'flex-start' }}>
              <ClsIcon cls={e.cls} size={28} />
              <span className="link-row-main"><strong>{fmtSan(e.san)} gegen {e.opp}</strong><span className="link-row-text">{e.text}</span></span>
              <span className="link-row-note" title="Verlorene Gewinnchance">−{Math.round(e.loss)} %</span>
            </a>
          ))}
          {!st.examples.length && <div className="empty small">Keine Fehler gefunden.</div>}
        </div>
      </Section>
      <div className="grid g2">
        <Section title="Taktik, die du übersiehst"><div className="card"><HBars items={topEntries(st.missedMotifs, 6, THEME_DE)} color="var(--warn)" format={(v) => `${v}×`} /></div></Section>
        <Section title="Taktik, die du zulässt"><div className="card"><HBars items={topEntries(st.allowedMotifs, 6, THEME_DE)} color="var(--bad)" format={(v) => `${v}×`} /></div></Section>
        <Section title="Muster in deinem Spiel"><div className="card"><HBars items={topEntries(st.strategic, 8, STRATEGIC_DE)} color="var(--gold)" format={(v) => `${v}×`} /></div></Section>
        <Section title="Endspiele und Zeitnot">
          <div className="card stack-16">
            <HBars items={endgames} color="var(--cyan)" format={(v) => `${v} Fehler`} />
            {st.timeTrouble.moves > 0 && <p className="muted small">Mit weniger als 30 Sekunden auf der Uhr: {st.timeTrouble.errors} Fehler in {st.timeTrouble.moves} Zügen.</p>}
          </div>
        </Section>
      </div>
      {openings.length > 0 && (
        <Section title="Deine Eröffnungen">
          <div className="card">
            <table className="table">
              <thead><tr><th>Eröffnung</th><th className="num">Partien</th><th className="num">Punkte</th><th className="num">Genau</th></tr></thead>
              <tbody>{openings.map((o) => (
                <tr key={o.name + o.color}>
                  <td><span className={`player-dot ${o.color}`} title={o.color === 'w' ? 'Mit Weiß' : 'Mit Schwarz'} style={{ display: 'inline-block', marginRight: 8 }} />{o.courseId ? <a href={`#/akademie/${o.courseId}`}>{o.name}</a> : o.name}</td>
                  <td className="num">{o.games}</td>
                  <td className="num" style={{ color: o.pct >= 55 ? 'var(--good)' : o.pct < 45 ? 'var(--bad)' : undefined }}>{Math.round(o.pct)} %</td>
                  <td className="num">{o.acc != null ? `${Math.round(o.acc)} %` : '–'}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </Section>
      )}
    </>
  );
}

/* ---------- weekly plan ---------- */
function Plan({ st, prog }) {
  const due = dueCount(COURSES.flatMap((c) => courseLines(c).map((l) => l.key)));
  const plan = useMemo(() => trainingPlan(st, prog.tactics, due), [st, prog.tactics, due]);
  const today = (new Date().getDay() + 6) % 7;
  const piece = (t) => (t.href.includes('taktik') ? 'wN' : t.href.includes('trainer') || t.href.includes('akademie') ? 'wB' : t.href.includes('endspiel') ? 'wK' : t.href.includes('partien') ? 'bR' : 'bQ');
  const Day = ({ d, title }) => (
    <Section title={title}>
      <div className="rows">{d.tasks.map((t, k) => <LinkRow key={k} piece={piece(t)} title={t.title} text={t.detail} href={t.href} note={`${t.minutes} Min`} />)}</div>
    </Section>
  );
  const order = plan.map((_, i) => plan[(today + i) % 7]);
  return (
    <>
      <p className="muted">Der Plan richtet sich nach deinen Schwächen und passt sich an, sobald neue Partien analysiert sind.</p>
      <Day d={order[0]} title={`Heute, ${order[0].day}`} />
      <div className="plan stack-24">{order.slice(1).map((d) => <Day key={d.day} d={d} title={d.day} />)}</div>
    </>
  );
}

function WDL({ w, d, l }) {
  const t = w + d + l;
  if (!t) return <div className="muted">Noch keine Partien, die ich dir zuordnen kann.</div>;
  return (
    <div className="stack">
      <div className="bar3" aria-hidden="true">
        {w > 0 && <div style={{ flex: w, background: 'var(--good)' }} />}
        {d > 0 && <div style={{ flex: d, background: 'var(--text-3)' }} />}
        {l > 0 && <div style={{ flex: l, background: 'var(--bad)' }} />}
      </div>
      <div className="row between"><span>{w} {w === 1 ? 'Sieg' : 'Siege'}</span><span>{d} Remis</span><span>{l} {l === 1 ? 'Niederlage' : 'Niederlagen'}</span></div>
    </div>
  );
}

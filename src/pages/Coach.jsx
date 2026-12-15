import { useMemo } from 'react';
import { useGames } from '../lib/useGames.js';
import { computeStats, recommendations, trainingPlan, topEntries } from '../lib/coach.js';
import { progress, settings, useStore } from '../lib/store.js';
import { HBars, LineChart, Donut, ClsIcon } from '../components/ui.jsx';
import { THEME_DE, PHASE_DE } from '../lib/chessutil.js';
import { STRATEGIC_DE } from '../lib/explain.js';
import { CLASSES } from '../lib/analysis.js';
import { COURSES, courseLines } from '../data/openings/index.js';
import { dueCount } from '../lib/srs.js';
import { fmtSan } from '../lib/notation.js';
import { WDL } from './Dashboard.jsx';

const TC_DE = { bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapid', classical: 'Klassisch', daily: 'Täglich', unbekannt: 'Sonstige' };

export default function Coach() {
  const games = useGames();
  const prog = useStore(progress);
  const s = useStore(settings);
  const st = useMemo(() => computeStats(games || []), [games, s.myNames, s.chesscomUser]);
  const recs = useMemo(() => recommendations(st, prog.tactics), [st, prog.tactics]);
  const due = dueCount(COURSES.flatMap((c) => courseLines(c).map((l) => l.key)));
  const plan = useMemo(() => trainingPlan(st, prog.tactics, due), [st, prog.tactics, due]);
  if (!games) return <div className="empty">Lädt …</div>;
  const todayIdx = (new Date().getDay() + 6) % 7;

  const strengths = [];
  if (st.phaseAccuracy.opening != null) {
    const best = ['opening', 'middlegame', 'endgame'].filter((p) => st.phaseAccuracy[p] != null).sort((a, b) => st.phaseAccuracy[b] - st.phaseAccuracy[a])[0];
    strengths.push(`Deine stärkste Phase ist das ${PHASE_DE[best]} (Ø ${st.phaseAccuracy[best].toFixed(1)} % Genauigkeit).`);
  }
  const goodOp = (st.openingList || []).filter((o) => o.games >= 2).sort((a, b) => b.pct - a.pct)[0];
  if (goodOp && goodOp.pct >= 50) strengths.push(`Mit ${goodOp.name} (${goodOp.color === 'w' ? 'Weiß' : 'Schwarz'}) holst du ${Math.round(goodOp.pct)} % der Punkte – diese Eröffnung liegt dir.`);
  if ((st.classCounts.brilliant || 0) + (st.classCounts.great || 0) > 0) strengths.push(`${(st.classCounts.brilliant || 0) + (st.classCounts.great || 0)} brillante oder starke Züge zeigen dein taktisches Potenzial.`);

  return (
    <div className="stack-24">
      <div className="hero">
        <h1>Dein persönlicher Trainer</h1>
        <p className="muted" style={{ maxWidth: 720 }}>
          Ich werte alle analysierten Partien aus ({st.analysed} von {st.total}) und erkenne Muster: welche Fehler du häufig machst, welche Eröffnungen dir liegen und welche Motive du übersiehst. Daraus entsteht dein Trainingsplan.
        </p>
        {st.total > 0 && !st.withColor && <div className="notice gold small" style={{ marginTop: 12 }}>Ich weiß noch nicht, welche Seite du in deinen Partien spielst. <a href="#/einstellungen">Trage deinen Spielernamen ein</a>.</div>}
      </div>

      <div className="grid g2">
        <div className="card stack-16">
          <h3>Was du verbessern solltest</h3>
          {recs.map((r, i) => (
            <div key={i} className="list-item" style={{ alignItems: 'flex-start', border: '1px solid var(--line-soft)' }}>
              <div className="avatar">{r.icon}</div>
              <div className="stack" style={{ gap: 4, flex: 1 }}>
                <strong>{r.title}</strong>
                <span className="small muted">{r.text}</span>
                {r.href && <a className="btn sm" style={{ alignSelf: 'flex-start' }} href={r.href}>{r.action} →</a>}
              </div>
            </div>
          ))}
          {!recs.length && <div className="empty small">Keine dringenden Baustellen erkannt. Analysiere weitere Partien für genauere Empfehlungen.</div>}
        </div>
        <div className="card stack-16">
          <h3>Deine Stärken</h3>
          {strengths.length ? strengths.map((x) => <div key={x} className="notice good small">✓ {x}</div>) : <div className="small muted">Sobald Partien analysiert sind, zeige ich dir hier deine Stärken.</div>}
          <div className="hr" />
          <h3>Bilanz</h3>
          <WDL w={st.wins} d={st.draws} l={st.losses} />
          <div className="grid g2" style={{ gap: 12 }}>
            {Object.entries(st.byTimeClass).map(([k, v]) => (
              <div key={k} className="card tight small">
                <strong>{TC_DE[k] || k}</strong>
                <div className="mono muted">{v.games} Partien · {v.games ? Math.round(((v.wins + v.draws / 2) / v.games) * 100) : 0}%</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card stack-16">
        <div className="row between"><h3 style={{ margin: 0 }}>Dein Wochen-Trainingsplan</h3><span className="small faint">wird aus deinen Schwächen automatisch erstellt</span></div>
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
          {plan.map((d, i) => (
            <div key={d.day} className="card tight stack" style={{ borderColor: i === todayIdx ? 'var(--gold)' : undefined, boxShadow: i === todayIdx ? 'var(--glow)' : undefined }}>
              <div className="row between"><strong className="small">{d.day}</strong>{i === todayIdx && <span className="badge gold">Heute</span>}</div>
              {d.tasks.map((t, k) => (
                <a key={k} href={t.href} className="stack" style={{ gap: 2, color: 'inherit', padding: 8, borderRadius: 8, background: 'var(--bg-2)' }}>
                  <span className="small" style={{ fontWeight: 600 }}>{t.title}</span>
                  <span className="tiny faint">{t.minutes} Min · {t.detail.length > 90 ? t.detail.slice(0, 88) + '…' : t.detail}</span>
                </a>
              ))}
            </div>
          ))}
        </div>
      </div>

      <div className="grid g3">
        <div className="card stack">
          <h3>Übersehene Taktiken</h3>
          <HBars items={topEntries(st.missedMotifs, 6, THEME_DE)} color="var(--mistake)" />
          <h3 style={{ marginTop: 16 }}>Zugelassene Taktiken</h3>
          <HBars items={topEntries(st.allowedMotifs, 6, THEME_DE)} color="var(--blunder)" />
        </div>
        <div className="card stack">
          <h3>Strategische Muster</h3>
          <HBars items={topEntries(st.strategic, 8, STRATEGIC_DE)} color="var(--gold)" />
        </div>
        <div className="card stack">
          <h3>Endspiele mit Schwierigkeiten</h3>
          <HBars items={Object.entries(st.endgames).map(([k, v]) => ({ label: k, value: v.errors })).sort((a, b) => b.value - a.value).slice(0, 6)} color="var(--cyan)" format={(v) => `${v} Fehler`} />
          {st.timeTrouble.moves > 0 && <div className="notice small" style={{ marginTop: 12 }}>⏱ In Zeitnot (&lt;30 s): {st.timeTrouble.errors} Fehler bei {st.timeTrouble.moves} Zügen.</div>}
        </div>
      </div>

      <div className="grid g2">
        <div className="card stack">
          <h3>Genauigkeit über die Zeit</h3>
          {st.accuracyTrend.length ? <LineChart points={st.accuracyTrend.slice(-60)} height={180} color="var(--teal)" formatY={(v) => `${Math.round(v)}%`} /> : <div className="empty small">Noch keine analysierten Partien.</div>}
          <div className="row" style={{ justifyContent: 'space-around', marginTop: 8 }}>
            {['opening', 'middlegame', 'endgame'].map((ph) => <Donut key={ph} value={st.phaseAccuracy[ph]} size={80} label={PHASE_DE[ph]} />)}
          </div>
        </div>
        <div className="card stack">
          <h3>Eröffnungsrepertoire</h3>
          <table className="table">
            <thead><tr><th>Eröffnung</th><th>Farbe</th><th>Partien</th><th>Punkte</th><th>Genauigkeit</th></tr></thead>
            <tbody>
              {(st.openingList || []).sort((a, b) => b.games - a.games).slice(0, 10).map((o) => (
                <tr key={o.name + o.color}>
                  <td className="small">{o.courseId ? <a href={`#/akademie/${o.courseId}`}>{o.name}</a> : o.name}</td>
                  <td>{o.color === 'w' ? '♔' : '♚'}</td>
                  <td className="mono">{o.games}</td>
                  <td className="mono" style={{ color: o.pct >= 55 ? 'var(--good)' : o.pct < 45 ? 'var(--bad)' : undefined }}>{Math.round(o.pct)}%</td>
                  <td className="mono">{o.acc != null ? `${o.acc.toFixed(0)}%` : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!st.openingList?.length && <div className="empty small">Noch keine Daten.</div>}
        </div>
      </div>

      <div className="card stack">
        <h3>Deine lehrreichsten Fehler</h3>
        <p className="small muted" style={{ margin: 0 }}>Die Züge mit dem größten Verlust an Gewinnchance – klicke, um die Stellung mit Erklärung zu sehen und den richtigen Zug selbst zu finden.</p>
        {st.examples.slice(0, 8).map((e, i) => (
          <a key={i} href={`#/analyse/${encodeURIComponent(e.gameId)}`} className="list-item" style={{ color: 'inherit', alignItems: 'flex-start' }}>
            <ClsIcon cls={e.cls} size={22} />
            <div className="stack" style={{ gap: 2 }}>
              <strong className="small">{fmtSan(e.san)} gegen {e.opp} · {CLASSES[e.cls].label} (−{Math.round(e.loss)} % Gewinnchance)</strong>
              <span className="tiny muted">{e.text}</span>
            </div>
          </a>
        ))}
        {!st.examples.length && <div className="empty small">Noch keine Fehler gefunden – oder noch keine Partien analysiert.</div>}
      </div>
    </div>
  );
}

import { useMemo } from 'react';
import { useGames } from '../lib/useGames.js';
import { computeStats, recommendations, myColorOf, myResult, openingName } from '../lib/coach.js';
import { progress, settings, useStore, streakDays } from '../lib/store.js';
import { LineChart, Donut, HBars, Progress } from '../components/ui.jsx';
import { COURSES, STEP_KEYS, courseLines } from '../data/openings/index.js';
import { dueCount } from '../lib/srs.js';
import { THEME_DE, PHASE_DE } from '../lib/chessutil.js';
import { CLASSES } from '../lib/analysis.js';

export default function Dashboard() {
  const games = useGames();
  const prog = useStore(progress);
  const s = useStore(settings);
  const st = useMemo(() => computeStats(games || []), [games, s.myNames, s.chesscomUser]);
  const recs = useMemo(() => recommendations(st, prog.tactics), [st, prog.tactics]);
  const streak = streakDays(prog.activity);
  const today = prog.activity[new Date().toISOString().slice(0, 10)] || 0;
  const lastRating = st.ratingHistory.at(-1)?.y;
  const allLineKeys = COURSES.flatMap((c) => courseLines(c).map((l) => l.key));
  const due = dueCount(allLineKeys);
  const courseProgress = COURSES.map((c) => {
    const p = prog.openings[c.id]?.steps || {};
    return { c, pct: (STEP_KEYS.filter((k) => p[k]).length / STEP_KEYS.length) * 100 };
  });
  const tac = prog.tactics;
  const recent = (games || []).slice(0, 6);
  const scorePct = st.withColor ? ((st.wins + st.draws * 0.5) / st.withColor) * 100 : null;
  const openingsRanked = (st.openingList || []).filter((o) => o.games >= 1).sort((a, b) => b.pct - a.pct || b.games - a.games);

  return (
    <div className="stack-24">
      <div className="hero">
        <div className="row between" style={{ alignItems: 'flex-start', gap: 24 }}>
          <div className="stack" style={{ gap: 6 }}>
            <div className="small gold" style={{ letterSpacing: 2, textTransform: 'uppercase' }}>Willkommen zurück</div>
            <h1>{greeting()}, {s.displayName}</h1>
            <p className="muted" style={{ maxWidth: 560 }}>Dein persönlicher Schachtrainer: Analysiere deine Partien, verstehe deine Fehler und lerne Eröffnungen Schritt für Schritt.</p>
          </div>
          <div className="row" style={{ gap: 24 }}>
            <HeroStat label="Elo (zuletzt)" value={lastRating ?? '–'} />
            <HeroStat label="Taktik-Rating" value={Math.round(tac.rating)} />
            <HeroStat label="Serie" value={`${streak} ${streak === 1 ? 'Tag' : 'Tage'}`} />
          </div>
        </div>
      </div>

      <div className="grid g4">
        <QuickCard icon="♞" title="Rapid 10+0" sub="gegen Stockfish" href="#/spielen?tc=600+0" />
        <QuickCard icon="⚡" title="Blitz 3+2" sub="gegen Stockfish" href="#/spielen?tc=180+2" />
        <QuickCard icon="🧩" title="Taktik" sub={`${tac.solved} gelöst · Ziel ${Math.min(today, prog.dailyGoal)}/${prog.dailyGoal} heute`} href="#/taktik" />
        <QuickCard icon="↻" title="Wiederholen" sub={due ? `${due} Varianten fällig` : 'Eröffnungstrainer'} href="#/trainer" accent={due > 0} />
      </div>

      <div className="grid g3">
        <div className="card">
          <div className="card-title"><h3>Partien</h3><a href="#/partien" className="small">Alle ansehen →</a></div>
          <div className="row" style={{ gap: 24, justifyContent: 'space-around' }}>
            <Stat label="Importiert" value={st.total} />
            <Stat label="Analysiert" value={st.analysed} />
            <Stat label="Punkte" value={scorePct == null ? '–' : `${Math.round(scorePct)}%`} />
          </div>
          <div className="hr" />
          <WDL w={st.wins} d={st.draws} l={st.losses} />
        </div>
        <div className="card">
          <div className="card-title"><h3>Genauigkeit nach Phase</h3><span className="badge teal">Ø {st.accuracy == null ? '–' : st.accuracy.toFixed(1) + '%'}</span></div>
          <div className="row" style={{ justifyContent: 'space-around' }}>
            {['opening', 'middlegame', 'endgame'].map((ph, i) => (
              <Donut key={ph} value={st.phaseAccuracy[ph]} size={92} label={PHASE_DE[ph]} color={['var(--gold)', 'var(--cyan)', 'var(--teal)'][i]} />
            ))}
          </div>
        </div>
        <div className="card">
          <div className="card-title"><h3>Taktikleistung</h3><a href="#/taktik" className="small">Trainieren →</a></div>
          <div className="row" style={{ gap: 24, justifyContent: 'space-around' }}>
            <Stat label="Rating" value={Math.round(tac.rating)} />
            <Stat label="Quote" value={tac.solved + tac.failed ? `${Math.round((tac.solved / (tac.solved + tac.failed)) * 100)}%` : '–'} />
            <Stat label="Beste Serie" value={tac.bestStreak} />
          </div>
          <div style={{ marginTop: 12 }}>
            <LineChart points={tac.history.slice(-30).map((h, i) => ({ y: h.rating, label: i === 0 ? 'früher' : 'jetzt' }))} height={110} color="var(--cyan)" />
          </div>
        </div>
      </div>

      <div className="grid g2">
        <div className="card">
          <div className="card-title"><h3>Spielstärkeentwicklung</h3><span className="small faint">aus importierten Partien</span></div>
          {st.ratingHistory.length ? (
            <LineChart points={st.ratingHistory.slice(-80)} height={200} />
          ) : (
            <div className="empty small">Noch keine Elo-Daten. <a href="#/import">Importiere deine Chess.com-Partien</a>, um deine Entwicklung zu sehen.</div>
          )}
        </div>
        <div className="card">
          <div className="card-title"><h3>Persönliche Empfehlungen</h3><a href="#/coach" className="small">Trainingsplan →</a></div>
          <div className="stack">
            {recs.slice(0, 4).map((r, i) => (
              <a key={i} href={r.href} className="list-item" style={{ color: 'inherit', textDecoration: 'none', alignItems: 'flex-start' }}>
                <div className="avatar">{r.icon}</div>
                <div className="stack" style={{ gap: 2 }}>
                  <strong>{r.title}</strong>
                  <span className="small muted">{r.text}</span>
                </div>
              </a>
            ))}
            {!recs.length && <div className="empty small">Sehr gut – aktuell keine dringenden Baustellen. Weiter so!</div>}
          </div>
        </div>
      </div>

      <div className="grid g3">
        <div className="card">
          <div className="card-title"><h3>Häufigste Fehler</h3></div>
          <HBars items={[
            ...Object.entries(st.missedMotifs).map(([k, v]) => ({ label: `Übersehen: ${THEME_DE[k] || k}`, value: v, color: 'var(--mistake)' })),
            ...Object.entries(st.allowedMotifs).map(([k, v]) => ({ label: `Zugelassen: ${THEME_DE[k] || k}`, value: v, color: 'var(--blunder)' })),
          ].sort((a, b) => b.value - a.value).slice(0, 5)} />
          {st.analysed > 0 && (
            <div className="row small" style={{ marginTop: 16, gap: 12 }}>
              {['inaccuracy', 'mistake', 'blunder'].map((c) => <span key={c} className="badge" style={{ color: CLASSES[c].color }}>{CLASSES[c].label}: {st.classCounts[c] || 0}</span>)}
            </div>
          )}
        </div>
        <div className="card">
          <div className="card-title"><h3>Beste & schlechteste Eröffnungen</h3></div>
          {openingsRanked.length ? (
            <div className="stack">
              {openingsRanked.slice(0, 3).map((o) => <OpRow key={o.name + o.color} o={o} good />)}
              {openingsRanked.length > 3 && <div className="hr" style={{ margin: '4px 0' }} />}
              {openingsRanked.length > 3 && openingsRanked.slice(-2).reverse().map((o) => <OpRow key={'w' + o.name + o.color} o={o} />)}
            </div>
          ) : <div className="empty small">Noch keine Partien mit Spielerzuordnung.</div>}
        </div>
        <div className="card">
          <div className="card-title"><h3>Trainingsfortschritt</h3><a href="#/akademie" className="small">Akademie →</a></div>
          <div className="stack">
            {courseProgress.sort((a, b) => b.pct - a.pct).slice(0, 6).map(({ c, pct }) => (
              <a key={c.id} href={`#/akademie/${c.id}`} className="stack" style={{ gap: 4, color: 'inherit', textDecoration: 'none' }}>
                <div className="row between small"><span>{c.name}</span><span className="mono muted">{Math.round(pct)}%</span></div>
                <Progress value={pct} />
              </a>
            ))}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-title"><h3>Letzte Partien</h3><a href="#/import" className="btn sm">⇪ Importieren</a></div>
        {recent.length ? (
          <table className="table">
            <thead><tr><th>Gegner</th><th>Ergebnis</th><th className="hide-sm">Eröffnung</th><th>Genauigkeit</th><th>Elo</th><th /></tr></thead>
            <tbody>
              {recent.map((g) => {
                const col = myColorOf(g);
                const r = myResult(g, col);
                const opp = col === 'b' ? g.white : col === 'w' ? g.black : `${g.white} – ${g.black}`;
                const oppElo = col === 'b' ? g.whiteElo : g.blackElo;
                const acc = col && g.analysis ? g.analysis.summary[col].accuracy : null;
                return (
                  <tr key={g.id} className="clickable" onClick={() => (window.location.hash = `#/analyse/${encodeURIComponent(g.id)}`)}>
                    <td><strong>{opp}</strong>{oppElo ? <span className="faint mono small"> ({oppElo})</span> : null}</td>
                    <td><ResultBadge r={r} result={g.result} /></td>
                    <td className="small muted hide-sm">{openingName(g)}</td>
                    <td className="mono">{acc != null ? `${acc.toFixed(1)}%` : <span className="faint small">nicht analysiert</span>}</td>
                    <td className="mono small">{col ? (col === 'w' ? g.whiteElo : g.blackElo) || '–' : '–'}</td>
                    <td className="small"><a href={`#/analyse/${encodeURIComponent(g.id)}`}>Analyse →</a></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <div className="empty"><div className="big">♟</div>Noch keine Partien. <a href="#/import">Jetzt von Chess.com importieren</a> oder <a href="#/spielen">gegen Stockfish spielen</a>.</div>
        )}
      </div>
    </div>
  );
}

function greeting() {
  const h = new Date().getHours();
  return h < 11 ? 'Guten Morgen' : h < 18 ? 'Guten Tag' : 'Guten Abend';
}
function HeroStat({ label, value }) {
  return <div className="stat" style={{ alignItems: 'flex-end' }}><div className="stat-value gold">{value}</div><div className="stat-label">{label}</div></div>;
}
function Stat({ label, value }) {
  return <div className="stat" style={{ alignItems: 'center' }}><div className="stat-value">{value}</div><div className="stat-label">{label}</div></div>;
}
function QuickCard({ icon, title, sub, href, accent }) {
  return (
    <a href={href} className="op-card" style={{ color: 'inherit', textDecoration: 'none', flexDirection: 'row', alignItems: 'center', gap: 16, borderColor: accent ? 'var(--gold)' : undefined }}>
      <div className="logo-mark" style={{ width: 48, height: 48, fontSize: 24, flexShrink: 0 }}>{icon}</div>
      <div className="stack" style={{ gap: 2 }}><strong>{title}</strong><span className="small muted">{sub}</span></div>
    </a>
  );
}
export function WDL({ w, d, l }) {
  const t = w + d + l || 1;
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div style={{ display: 'flex', height: 12, borderRadius: 99, overflow: 'hidden', background: 'var(--bg-2)' }}>
        <div style={{ width: `${(w / t) * 100}%`, background: 'var(--good)' }} />
        <div style={{ width: `${(d / t) * 100}%`, background: 'var(--text-3)' }} />
        <div style={{ width: `${(l / t) * 100}%`, background: 'var(--bad)' }} />
      </div>
      <div className="row between small">
        <span style={{ color: 'var(--good)' }}>● Siege {w} ({Math.round((w / t) * 100)}%)</span>
        <span className="muted">● Remis {d} ({Math.round((d / t) * 100)}%)</span>
        <span style={{ color: 'var(--bad)' }}>● Niederlagen {l} ({Math.round((l / t) * 100)}%)</span>
      </div>
    </div>
  );
}
export function ResultBadge({ r, result }) {
  if (r === 'win') return <span className="badge good">Sieg</span>;
  if (r === 'loss') return <span className="badge bad">Niederlage</span>;
  if (r === 'draw') return <span className="badge">Remis</span>;
  return <span className="badge mono">{result}</span>;
}
function OpRow({ o, good }) {
  return (
    <div className="row between small" style={{ padding: '4px 0' }}>
      <span><span className={`badge ${good ? 'good' : 'bad'}`} style={{ marginRight: 8 }}>{o.color === 'w' ? '♔' : '♚'}</span>{o.name}</span>
      <span className="mono muted">{Math.round(o.pct)}% · {o.games} P.</span>
    </div>
  );
}

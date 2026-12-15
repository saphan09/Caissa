import { useState } from 'react';
import { COURSES, STEP_KEYS, CATEGORY_LABEL, courseLines, fenAt } from '../data/openings/index.js';
import { MiniBoard, Progress } from '../components/ui.jsx';
import { progress, useStore } from '../lib/store.js';
import { getEntry, isDue, mastery } from '../lib/srs.js';
import { useGames } from '../lib/useGames.js';
import { computeStats } from '../lib/coach.js';

export default function Academy() {
  const prog = useStore(progress);
  const [cat, setCat] = useState('all');
  const games = useGames();
  const st = games ? computeStats(games) : null;
  const list = COURSES.filter((c) => cat === 'all' || (cat === 'w' ? c.side === 'w' : cat === 'b' ? c.side === 'b' : c.category === cat));
  const due = COURSES.flatMap((c) => courseLines(c).map((l) => ({ c, l, e: getEntry(l.key) }))).filter((x) => x.e && isDue(x.e));
  const days = [];
  for (let i = 27; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); days.push(prog.activity[d.toISOString().slice(0, 10)] || 0); }

  return (
    <div className="side-grid-r">
      <div className="stack-24">
        <div>
          <h1>Eröffnungsakademie</h1>
          <p className="muted">Zehn Eröffnungen, jede mit neun Lernstufen: von der Grundidee über Züge, Pläne und typische Fehler bis zum Abschlusstest. Die Züge spielst du selbst auf dem Brett.</p>
        </div>
        <div className="tabs">
          {[['all', 'Alle'], ['e4', '1.e4'], ['d4', '1.d4'], ['flank', 'Flanke'], ['w', 'Mit Weiß'], ['b', 'Mit Schwarz']].map(([k, l]) => (
            <button key={k} className={`tab ${cat === k ? 'active' : ''}`} onClick={() => setCat(k)}>{l}</button>
          ))}
        </div>
        <div className="grid g3">
          {list.map((c) => {
            const steps = prog.openings[c.id]?.steps || {};
            const done = STEP_KEYS.filter((k) => steps[k]).length;
            const lines = courseLines(c);
            const m = Math.round(lines.reduce((a, l) => a + mastery(getEntry(l.key)), 0) / lines.length);
            return (
              <a key={c.id} href={`#/akademie/${c.id}`} className="op-card" style={{ color: 'inherit' }}>
                <MiniBoard fen={fenAt(c.main.moves, Math.min(c.main.moves.length, c.side === 'w' ? 5 : 6))} orientation={c.side === 'w' ? 'white' : 'black'} />
                <div className="row between">
                  <span className={`badge ${c.level === 'Meisterklasse' ? 'gold' : c.level === 'Fortgeschritten' ? 'teal' : ''}`}>{c.level}</span>
                  <span className="badge">{c.side === 'w' ? '♔ Weiß' : '♚ Schwarz'} · {CATEGORY_LABEL[c.category]}</span>
                </div>
                <div>
                  <h3 style={{ margin: 0 }}>{c.name}</h3>
                  <div className="tiny faint mono">{c.eco} · {c.lessons} Lektionen · {lines.length} Varianten</div>
                </div>
                <p className="small muted" style={{ margin: 0 }}>{c.tagline}</p>
                <div className="stack" style={{ gap: 4 }}>
                  <div className="row between tiny faint"><span>Lernfortschritt {done}/9</span><span>Trainer-Sicherheit {m}%</span></div>
                  <Progress value={(done / 9) * 100} />
                </div>
              </a>
            );
          })}
        </div>
        <div className="notice small muted">Weitere Eröffnungen lassen sich ergänzen: Jede Eröffnung ist ein eigenes Datenmodul (Züge, Erklärungen, Pläne, Fallen, Quiz) in <span className="mono">src/data/openings/</span>, das automatisch geprüft wird.</div>
      </div>

      <div className="stack-16">
        <div className="card stack">
          <h3>Tägliche Routine</h3>
          <a href="#/trainer" className="list-item" style={{ color: 'inherit' }}>
            <div className="avatar">↻</div>
            <div className="stack" style={{ gap: 0 }}><strong className="small">Wiederholungen</strong><span className="tiny faint">{due.length ? `${due.length} Varianten fällig` : 'Alles wiederholt ✓'}</span></div>
          </a>
          <a href="#/taktik" className="list-item" style={{ color: 'inherit' }}>
            <div className="avatar">🧩</div>
            <div className="stack" style={{ gap: 0 }}><strong className="small">Taktik</strong><span className="tiny faint">Tagesziel {prog.dailyGoal} Aufgaben</span></div>
          </a>
        </div>
        <div className="card stack">
          <h3>Spaced Repetition</h3>
          {due.length ? due.slice(0, 6).map(({ c, l }) => (
            <a key={l.key} href={`#/trainer/${c.id}?linie=${l.id}`} className="row between small" style={{ color: 'inherit' }}>
              <span>{c.name}: {l.name}</span><span className="badge warn">fällig</span>
            </a>
          )) : <div className="small muted">Keine fälligen Varianten. Neue Varianten kommen nach dem ersten Training automatisch in die Wiederholung.</div>}
        </div>
        <div className="card stack">
          <h3>Aktivität (28 Tage)</h3>
          <div className="heat">
            {days.map((v, i) => <div key={i} title={`${v} Aktivitäten`} style={{ background: v ? `color-mix(in srgb, var(--gold) ${Math.min(100, 25 + v * 15)}%, var(--bg-2))` : undefined }} />)}
          </div>
        </div>
        {st && st.openingList.length > 0 && (
          <div className="card stack">
            <h3>Deine Eröffnungsbilanz</h3>
            {st.openingList.sort((a, b) => b.games - a.games).slice(0, 6).map((o) => (
              <div key={o.name + o.color} className="stack" style={{ gap: 4 }}>
                <div className="row between small"><span>{o.color === 'w' ? '♔' : '♚'} {o.name}</span><span className="mono muted">{Math.round(o.pct)}%</span></div>
                <div className="progress"><div style={{ width: `${o.pct}%`, background: o.pct >= 55 ? 'var(--good)' : o.pct >= 45 ? 'var(--warn)' : 'var(--bad)' }} /></div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import LinePlayer from '../components/LinePlayer.jsx';
import { COURSES, courseById, courseLines } from '../data/openings/index.js';
import { getEntry, isDue, review, mastery, INTERVALS } from '../lib/srs.js';
import { progress, useStore, bumpActivity } from '../lib/store.js';
import { Progress, navigate, toast } from '../components/ui.jsx';

export default function Trainer({ courseId }) {
  useStore(progress, (s) => s.trainer);
  const params = new URLSearchParams(window.location.hash.split('?')[1] || '');
  const course = courseId ? courseById(courseId) : null;
  const [lineId, setLineId] = useState(params.get('linie') || null);
  const [session, setSession] = useState(null); // queue of {courseId, lineId}

  const allLines = useMemo(() => COURSES.flatMap((c) => courseLines(c).map((l) => ({ c, l }))), []);
  const due = allLines.filter(({ l }) => { const e = getEntry(l.key); return e && isDue(e); });
  const learned = allLines.filter(({ l }) => getEntry(l.key));

  if (session && session.length) {
    const { c, l } = session[0];
    return (
      <div className="stack-16">
        <div className="row between">
          <div><h2 style={{ margin: 0 }}>Wiederholung: {c.name}</h2><div className="small muted">{l.name} · noch {session.length} Varianten</div></div>
          <button className="btn" onClick={() => setSession(null)}>Beenden</button>
        </div>
        <LinePlayer key={l.key + session.length} moves={l.moves} side={c.side} mode="learn" onComplete={(errors) => {
          const e = review(l.key, errors === 0);
          bumpActivity(1);
          toast(errors === 0 ? `Sicher! Nächste Wiederholung in ${INTERVALS[e.box]} Tagen.` : 'Noch nicht sicher – die Variante kommt morgen wieder.', errors === 0 ? 'good' : 'bad');
          setTimeout(() => setSession((s) => s.slice(1)), 1800);
        }} />
      </div>
    );
  }

  if (course) {
    const lines = courseLines(course);
    const line = lines.find((l) => l.id === lineId) || null;
    return (
      <div className="stack-16">
        <div className="row between">
          <div>
            <a href="#/trainer" className="small">← Alle Eröffnungen</a>
            <h1 style={{ margin: 0 }}>Trainer: {course.name}</h1>
            <div className="small muted">Du spielst {course.side === 'w' ? 'Weiß' : 'Schwarz'}. Bei falschen Zügen bekommst du eine Erklärung und versuchst es erneut.</div>
          </div>
          <a className="btn" href={`#/akademie/${course.id}`}>♗ Zum Kurs</a>
        </div>
        <div className="grid g4">
          {lines.map((l) => {
            const e = getEntry(l.key);
            return (
              <button key={l.id} className={`swatch ${lineId === l.id ? 'active' : ''}`} style={{ padding: 12 }} onClick={() => setLineId(l.id)}>
                <div className="stack" style={{ gap: 6 }}>
                  <strong className="small">{l.name}</strong>
                  <span className="tiny faint">{l.moves.length} Halbzüge · {e ? (isDue(e) ? 'fällig' : `nächste in ${Math.max(0, Math.ceil((e.due - Date.now()) / 86400000))} T.`) : 'neu'}</span>
                  <Progress value={mastery(e)} />
                </div>
              </button>
            );
          })}
        </div>
        {line ? (
          <LinePlayer key={line.key} moves={line.moves} side={course.side} mode="learn" title={line.name} onComplete={(errors) => {
            const e = review(line.key, errors === 0);
            bumpActivity(1);
            toast(errors === 0 ? `Fehlerfrei! Wiederholung in ${INTERVALS[e.box]} Tagen.` : `${errors} Fehler – die Variante wird bald wiederholt.`, errors === 0 ? 'good' : 'bad');
          }} />
        ) : <div className="card empty small">Wähle eine Variante, um zu trainieren.</div>}
      </div>
    );
  }

  return (
    <div className="stack-24">
      <div className="row between">
        <div>
          <h1>Eröffnungstrainer</h1>
          <p className="muted">Spiele deine Varianten aus dem Gedächtnis. Was du sicher kannst, kommt seltener dran; unsichere Varianten werden häufiger wiederholt (Spaced Repetition).</p>
        </div>
        <button className="btn primary" disabled={!due.length} onClick={() => setSession(due)}>▶ {due.length} fällige wiederholen</button>
      </div>
      <div className="grid g3">
        <div className="card stat"><div className="stat-value">{learned.length}</div><div className="stat-label">Varianten im Training</div></div>
        <div className="card stat"><div className="stat-value">{due.length}</div><div className="stat-label">heute fällig</div></div>
        <div className="card stat"><div className="stat-value">{learned.filter(({ l }) => mastery(getEntry(l.key)) >= 66).length}</div><div className="stat-label">sicher beherrscht</div></div>
      </div>
      <div className="grid g2">
        {COURSES.map((c) => {
          const lines = courseLines(c);
          const m = Math.round(lines.reduce((a, l) => a + mastery(getEntry(l.key)), 0) / lines.length);
          const d = lines.filter((l) => { const e = getEntry(l.key); return e && isDue(e); }).length;
          return (
            <div key={c.id} className="card tight row clickable" style={{ gap: 16 }} onClick={() => navigate(`/trainer/${c.id}`)}>
              <div className="avatar">{c.side === 'w' ? '♔' : '♚'}</div>
              <div className="stack" style={{ gap: 4, flex: 1 }}>
                <div className="row between"><strong>{c.name}</strong>{d > 0 && <span className="badge warn">{d} fällig</span>}</div>
                <Progress value={m} />
                <span className="tiny faint">{lines.length} Varianten · Sicherheit {m}%</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

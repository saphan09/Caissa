import { useMemo, useState } from 'react';
import LinePlayer from '../components/LinePlayer.jsx';
import { COURSES, courseById, courseLines } from '../data/openings/index.js';
import { getEntry, isDue, review, mastery, INTERVALS } from '../lib/srs.js';
import { progress, useStore, bumpActivity } from '../lib/store.js';
import { toast } from '../components/ui.jsx';
import { PageHead, Section, LinkRow, Figure, PieceTile } from '../components/layout.jsx';

const avg = (lines) => Math.round(lines.reduce((a, l) => a + mastery(getEntry(l.key)), 0) / lines.length);
const learnedDue = (l) => { const e = getEntry(l.key); return e && isDue(e); };

function finish(line, errors) {
  const e = review(line.key, errors === 0);
  bumpActivity(1);
  const days = INTERVALS[e.box];
  toast(errors === 0 ? `Fehlerfrei. Nächste Wiederholung in ${days} ${days === 1 ? 'Tag' : 'Tagen'}.` : 'Noch nicht sicher. Die Variante kommt morgen wieder.', errors === 0 ? 'good' : 'bad');
}

export default function Trainer({ courseId }) {
  useStore(progress, (s) => s.trainer);
  const params = new URLSearchParams(window.location.hash.split('?')[1] || '');
  const course = courseId ? courseById(courseId) : null;
  const [lineId, setLineId] = useState(params.get('linie') || null);
  const [session, setSession] = useState(null); // queue of {c, l}

  const all = useMemo(() => COURSES.flatMap((c) => courseLines(c).map((l) => ({ c, l }))), []);
  const due = all.filter(({ l }) => learnedDue(l));
  const learned = all.filter(({ l }) => getEntry(l.key));

  if (session?.length) {
    const { c, l } = session[0];
    return (
      <div className="stack under-head">
        <div className="row between" style={{ flexWrap: 'nowrap' }}>
          <div><h2>{c.name}</h2><div className="muted small">{l.name}, noch {session.length} {session.length === 1 ? 'Variante' : 'Varianten'}</div></div>
          <button className="btn sm" onClick={() => setSession(null)}>Beenden</button>
        </div>
        <LinePlayer key={l.key + session.length} moves={l.moves} side={c.side} mode="learn" onComplete={(errors) => { finish(l, errors); setTimeout(() => setSession((s) => s && s.slice(1)), 1800); }} />
      </div>
    );
  }

  if (course) {
    const lines = courseLines(course);
    const line = lines.find((l) => l.id === lineId);
    if (line) {
      return (
        <div className="stack under-head">
          <div className="row between" style={{ flexWrap: 'nowrap' }}>
            <div><h2>{line.name}</h2><div className="muted small">{course.name}</div></div>
            <button className="btn sm" onClick={() => setLineId(null)}>Andere Variante</button>
          </div>
          <LinePlayer key={line.key} moves={line.moves} side={course.side} mode="learn" onComplete={(errors) => finish(line, errors)} />
        </div>
      );
    }
    return (
      <div className="stack-24">
        <PageHead title={course.name} text={`Du spielst ${course.side === 'w' ? 'Weiß' : 'Schwarz'}. Bei einem falschen Zug bekommst du einen Hinweis und versuchst es noch einmal.`}><a className="btn" href={`#/akademie/${course.id}`}>Zum Kurs</a></PageHead>
        <Section title="Welche Variante möchtest du üben?">
          <div className="rows">
            {lines.map((l) => {
              const e = getEntry(l.key);
              const days = e ? Math.max(1, Math.ceil((e.due - Date.now()) / 86400000)) : 0;
              return (
                <button key={l.id} type="button" className="link-row line-pick" onClick={() => setLineId(l.id)}>
                  <PieceTile piece={course.side === 'w' ? 'wP' : 'bP'} />
                  <span className="link-row-main"><strong>{l.name}</strong><span className="link-row-text">{Math.ceil(l.moves.length / 2)} Züge</span>{e && <span className="meter"><span style={{ width: `${mastery(e)}%` }} /></span>}</span>
                  <span className="link-row-note">{!e ? 'Neu' : isDue(e) ? 'Fällig' : `in ${days} ${days === 1 ? 'Tag' : 'Tagen'}`}</span>
                </button>
              );
            })}
          </div>
        </Section>
      </div>
    );
  }

  return (
    <div className="stack-24">
      <PageHead title="Eröffnungstrainer" text="Spiel deine Varianten aus dem Gedächtnis. Was sitzt, kommt seltener dran, der Rest öfter.">
        {due.length > 0 && <button className="btn primary" onClick={() => setSession(due)}>{due.length} fällige wiederholen</button>}
      </PageHead>
      {learned.length > 0 && <div className="card"><div className="figures">
        <Figure value={learned.length} label="im Training" /><Figure value={due.length} label="heute fällig" /><Figure value={learned.filter(({ l }) => mastery(getEntry(l.key)) >= 66).length} label="sitzen sicher" />
      </div></div>}
      <Section title="Eröffnung wählen">
        <div className="rows">
          {COURSES.map((c) => {
            const lines = courseLines(c);
            const m = avg(lines);
            const d = lines.filter(learnedDue).length;
            return <LinkRow key={c.id} piece={c.side === 'w' ? 'wP' : 'bP'} title={c.name} text={`${lines.length} Varianten${m ? `, ${m} % sicher` : ''}`} progress={m || null} note={d ? `${d} fällig` : null} href={`#/trainer/${c.id}`} />;
          })}
        </div>
      </Section>
    </div>
  );
}

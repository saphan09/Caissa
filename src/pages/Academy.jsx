import { useState } from 'react';
import { COURSES, STEP_KEYS, courseLines, fenAt } from '../data/openings/index.js';
import { MiniBoard } from '../components/ui.jsx';
import { PageHead, Section, Segments, LinkRow } from '../components/layout.jsx';
import { progress, useStore } from '../lib/store.js';
import { dueCount } from '../lib/srs.js';

export default function Academy() {
  const prog = useStore(progress);
  const [cat, setCat] = useState('all');
  const list = COURSES.filter((c) => cat === 'all' || c.side === cat || c.category === cat);
  const due = dueCount(COURSES.flatMap((c) => courseLines(c).map((l) => l.key)));
  const groups = [['w', 'Du spielst Weiß'], ['b', 'Du spielst Schwarz']].map(([k, l]) => [l, list.filter((c) => c.side === k)]).filter(([, l]) => l.length);
  return (
    <div className="stack-24">
      <PageHead title="Eröffnungen lernen" text="Jeder Kurs hat neun Lektionen: von der Grundidee über Züge, Pläne und Fallen bis zum Abschlusstest." />
      {due > 0 && <div className="rows"><LinkRow piece="wN" title="Erst wiederholen" text={`${due} ${due === 1 ? 'Variante ist' : 'Varianten sind'} heute fällig`} href="#/trainer" /></div>}
      <Segments label="Kurse filtern" items={[['all', 'Alle'], ['w', 'Weiß'], ['b', 'Schwarz'], ['e4', '1.e4'], ['d4', '1.d4'], ['flank', 'Flanke']]} value={cat} onChange={setCat} />
      {groups.map(([title, courses]) => (
        <Section key={title} title={title}>
          <div className="board-cards three">
            {courses.map((c) => {
              const done = STEP_KEYS.filter((k) => prog.openings[c.id]?.steps?.[k]).length;
              return (
                <a key={c.id} href={`#/akademie/${c.id}`} className="board-card">
                  <MiniBoard fen={fenAt(c.main.moves, Math.min(c.main.moves.length, c.side === 'w' ? 5 : 6))} orientation={c.side === 'w' ? 'white' : 'black'} />
                  <div>
                    <h3>{c.name}</h3>
                    <p>{c.tagline}</p>
                    {done > 0 && <span className="meter"><span style={{ width: `${(done / 9) * 100}%` }} /></span>}
                    <div className="foot"><span>{c.level}</span><span>{done === 9 ? 'Fertig' : done ? `${done} von 9` : ''}</span></div>
                  </div>
                </a>
              );
            })}
          </div>
        </Section>
      ))}
    </div>
  );
}

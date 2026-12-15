import { useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import Board from '../components/Board.jsx';
import LinePlayer from '../components/LinePlayer.jsx';
import { navigate, toast } from '../components/ui.jsx';
import { courseById, STEP_KEYS, STEP_LABELS, courseLines, lineById, fenAt, lastMoveAt, courseExercises } from '../data/openings/index.js';
import { progress, useStore, bumpActivity } from '../lib/store.js';
import { review } from '../lib/srs.js';
import { fmtSan, fmtLine } from '../lib/notation.js';
import { playSound, soundForMove } from '../lib/sound.js';

function markStep(id, key) {
  progress.set((s) => {
    const o = s.openings[id] || { steps: {} };
    if (o.steps[key]) return {};
    return { openings: { ...s.openings, [id]: { ...o, steps: { ...o.steps, [key]: true }, lastVisited: Date.now() } } };
  });
  bumpActivity(1);
}

export default function Course({ id, step }) {
  const course = courseById(id);
  const prog = useStore(progress);
  const stepKey = STEP_KEYS.includes(step) ? step : 'intro';
  useEffect(() => {
    if (course) progress.set((s) => ({ openings: { ...s.openings, [id]: { ...(s.openings[id] || { steps: {} }), lastVisited: Date.now() } } }));
  }, [id]);
  if (!course) return <div className="empty">Eröffnung nicht gefunden. <a href="#/akademie">Zur Akademie</a></div>;
  const steps = prog.openings[id]?.steps || {};
  const idx = STEP_KEYS.indexOf(stepKey);
  const go = (k) => navigate(`/akademie/${id}/${k}`);
  const next = () => { markStep(id, stepKey); if (idx < STEP_KEYS.length - 1) go(STEP_KEYS[idx + 1]); else toast('Kurs abgeschlossen! 🎉', 'good'); };

  return (
    <div className="side-grid-l">
      <div className="card tight stack sticky-side">
        <a href="#/akademie" className="small">← Akademie</a>
        <h3 style={{ margin: '8px 0 0' }}>{course.name}</h3>
        <div className="tiny faint">{course.side === 'w' ? 'Du spielst Weiß' : 'Du spielst Schwarz'} · {course.eco}</div>
        <div className="steps" style={{ marginTop: 8 }}>
          {STEP_KEYS.map((k, i) => (
            <div key={k} className={`step ${k === stepKey ? 'active' : ''} ${steps[k] ? 'done' : ''}`} onClick={() => go(k)}>
              <span className="step-num">{steps[k] ? '✓' : i + 1}</span><span className="small">{STEP_LABELS[k]}</span>
            </div>
          ))}
        </div>
        <a className="btn sm teal" href={`#/trainer/${id}`}>↻ Im Trainer üben</a>
      </div>
      <div className="stack-16" key={stepKey}>
        <div className="row between">
          <div>
            <div className="small gold" style={{ letterSpacing: 2, textTransform: 'uppercase' }}>Lektion {idx + 1} von 9</div>
            <h1 style={{ margin: 0 }}>{STEP_LABELS[stepKey]}</h1>
          </div>
          <div className="row">
            {idx > 0 && <button className="btn" onClick={() => go(STEP_KEYS[idx - 1])}>← Zurück</button>}
            {!['moves', 'exercises', 'quiz'].includes(stepKey) && <button className="btn primary" onClick={next}>{idx < 8 ? 'Verstanden – weiter →' : 'Abschließen'}</button>}
          </div>
        </div>
        <StepContent course={course} stepKey={stepKey} onDone={next} />
      </div>
    </div>
  );
}

function StepContent({ course, stepKey, onDone }) {
  const orient = course.side === 'w' ? 'white' : 'black';
  switch (stepKey) {
    case 'intro':
      return (
        <div className="board-layout">
          <div className="board-col"><Board fen={fenAt(course.main.moves, course.side === 'w' ? 5 : 6)} orientation={orient} viewOnly shapes={course.intro.arrows.map(([o, d]) => ({ orig: o, dest: d, brush: 'yellow' }))} lastMove={lastMoveAt(course.main.moves, course.side === 'w' ? 5 : 6)} /></div>
          <div className="card stack-16">
            <h2 style={{ margin: 0 }}>{course.name}</h2>
            <p className="gold small" style={{ margin: 0 }}>{course.tagline}</p>
            {course.intro.text.map((t, i) => <p key={i}>{t}</p>)}
            <div>
              <h3>Die Kernideen</h3>
              <ul className="small" style={{ margin: 0, paddingLeft: 20, lineHeight: 1.8 }}>{course.intro.ideas.map((x) => <li key={x}>{x}</li>)}</ul>
            </div>
          </div>
        </div>
      );
    case 'moves':
      return <MovesStep course={course} onDone={onDone} />;
    case 'development':
      return (
        <div className="board-layout">
          <div className="board-col"><Board fen={fenAt(course.main.moves, course.development.ply)} orientation={orient} viewOnly shapes={course.development.arrows.map(([o, d]) => ({ orig: o, dest: d, brush: 'green' }))} /></div>
          <div className="card stack-16">
            <p>{course.development.text}</p>
            <div className="stack">
              {course.development.pieces.map(([p, t]) => (
                <div key={p} className="list-item" style={{ alignItems: 'flex-start' }}><span className="badge gold mono">{p}</span><span className="small">{t}</span></div>
              ))}
            </div>
            <div className="notice small">Die grünen Pfeile zeigen die typischen Entwicklungswege der Figuren in dieser Eröffnung.</div>
          </div>
        </div>
      );
    case 'plans':
      return <PlanStep items={course.plans} course={course} />;
    case 'middlegame':
      return <PlanStep items={course.middlegame} course={course} />;
    case 'mistakes':
      return <MistakesStep course={course} />;
    case 'variations':
      return <VariationsStep course={course} />;
    case 'exercises':
      return <Exercises course={course} onDone={onDone} />;
    case 'quiz':
      return <Quiz course={course} onDone={onDone} />;
    default:
      return null;
  }
}

function MovesStep({ course, onDone }) {
  const [mode, setMode] = useState('watch');
  const line = courseLines(course)[0];
  return (
    <div className="stack-16">
      <div className="row">
        <div className="tabs">
          <button className={`tab ${mode === 'watch' ? 'active' : ''}`} onClick={() => setMode('watch')}>1. Ansehen</button>
          <button className={`tab ${mode === 'learn' ? 'active' : ''}`} onClick={() => setMode('learn')}>2. Selbst spielen</button>
        </div>
        <span className="small muted">Hauptvariante: {course.main.name} ({course.main.moves.length} Halbzüge)</span>
      </div>
      <LinePlayer moves={line.moves} side={course.side} mode={mode} title={mode === 'watch' ? 'Spiele die Züge mit „Weiter“ durch und lies die Erklärungen' : 'Spiele deine Züge selbst – der Gegner antwortet automatisch'}
        onComplete={(errors) => { review(line.key, errors === 0); if (errors <= 2) { toast('Hauptvariante gelernt!', 'good'); onDone(); } }} />
    </div>
  );
}

function PlanStep({ items, course }) {
  const [i, setI] = useState(0);
  const it = items[i];
  const line = lineById(course, it.line);
  return (
    <div className="board-layout">
      <div className="board-col"><Board fen={fenAt(line.moves, it.ply)} orientation={course.side === 'w' ? 'white' : 'black'} viewOnly shapes={(it.arrows || []).map(([o, d]) => ({ orig: o, dest: d, brush: 'yellow' }))} lastMove={lastMoveAt(line.moves, it.ply)} /></div>
      <div className="stack-16">
        <div className="tabs">{items.map((x, k) => <button key={k} className={`tab ${k === i ? 'active' : ''}`} onClick={() => setI(k)}>{k + 1}. {x.title}</button>)}</div>
        <div className="card stack">
          <h3>{it.title}</h3>
          <p>{it.text}</p>
          <div className="tiny faint mono">Stellung nach: {fmtLine(line.moves.slice(0, it.ply).map((m) => m[0]))}</div>
          <div className="row"><button className="btn sm" onClick={() => navigate(`/analyse?fen=${encodeURIComponent(fenAt(line.moves, it.ply))}`)}>⌕ Mit Stockfish untersuchen</button></div>
        </div>
      </div>
    </div>
  );
}

function MistakesStep({ course }) {
  const [i, setI] = useState(0);
  const m = course.mistakes[i];
  return (
    <div className="stack-16">
      <div className="tabs">{course.mistakes.map((x, k) => <button key={k} className={`tab ${k === i ? 'active' : ''}`} onClick={() => setI(k)}>{x.title}</button>)}</div>
      <div className="notice gold">{m.text}</div>
      <LinePlayer key={i} moves={m.moves} side={course.side} mode="watch" title={m.title} />
    </div>
  );
}

function VariationsStep({ course }) {
  const vars = course.variations;
  const [i, setI] = useState(0);
  const [mode, setMode] = useState('watch');
  const v = vars[i];
  const key = `${course.id}:${v.id}`;
  return (
    <div className="stack-16">
      <div className="row">
        <div className="tabs">{vars.map((x, k) => <button key={k} className={`tab ${k === i ? 'active' : ''}`} onClick={() => setI(k)}>{x.name}</button>)}</div>
        <div className="tabs">
          <button className={`tab ${mode === 'watch' ? 'active' : ''}`} onClick={() => setMode('watch')}>Ansehen</button>
          <button className={`tab ${mode === 'learn' ? 'active' : ''}`} onClick={() => setMode('learn')}>Selbst spielen</button>
        </div>
      </div>
      <LinePlayer key={i + mode} moves={v.moves} side={course.side} mode={mode} title={v.name} onComplete={(e) => { review(key, e === 0); toast(`Variante „${v.name}“ abgeschlossen`, 'good'); }} />
    </div>
  );
}

function Exercises({ course, onDone }) {
  const list = useMemo(() => courseExercises(course, 10), [course]);
  const [i, setI] = useState(0);
  const [state, setState] = useState(null); // 'right' | 'wrong'
  const [score, setScore] = useState(0);
  const [tries, setTries] = useState(0);
  const ex = list[i];
  if (!ex) {
    return (
      <div className="card empty">
        <div className="big">🏆</div>
        <h2>{score} von {list.length} Übungen auf Anhieb gelöst</h2>
        <div className="row" style={{ justifyContent: 'center' }}>
          <button className="btn" onClick={() => { setI(0); setScore(0); setState(null); }}>↻ Wiederholen</button>
          <button className="btn primary" onClick={onDone}>Weiter zum Abschlusstest →</button>
        </div>
      </div>
    );
  }
  const c = new Chess(ex.fen);
  const correct = c.move(ex.san);
  function onMove(m) {
    if (state === 'right') return false;
    if (m.san === ex.san) {
      soundForMove(m);
      if (tries === 0) setScore(score + 1);
      setState('right');
      setTimeout(() => { setI(i + 1); setState(null); setTries(0); }, 1600);
      return true;
    }
    playSound('error');
    setTries(tries + 1);
    setState('wrong');
    return false;
  }
  return (
    <div className="board-layout">
      <div className="board-col">
        <Board fen={ex.fen} orientation={course.side === 'w' ? 'white' : 'black'} onMove={onMove} movable={course.side === 'w' ? 'white' : 'black'} shapes={tries >= 2 ? [{ orig: correct.from, dest: correct.to, brush: 'green' }] : []} />
      </div>
      <div className="card stack-16">
        <div className="row between"><h3 style={{ margin: 0 }}>Übung {i + 1} von {list.length}</h3><span className="badge gold">{score} Punkte</span></div>
        <p className="small muted" style={{ margin: 0 }}>Aus der Variante „{ex.line}“. Welcher Zug ist hier der Theoriezug? Ziehe auf dem Brett.</p>
        {state === 'right' && <div className="notice good small">✓ Richtig: {fmtSan(ex.san)} – {ex.comment}</div>}
        {state === 'wrong' && <div className="notice bad small">Leider falsch. {tries >= 2 ? `Gesucht ist ${fmtSan(ex.san)} (siehe Pfeil). ` : 'Denk an die Grundidee der Eröffnung.'} {tries >= 1 ? `Tipp: ${ex.comment}` : ''}</div>}
        <button className="btn sm ghost" onClick={() => { setI(i + 1); setState(null); setTries(0); }}>Überspringen</button>
      </div>
    </div>
  );
}

function Quiz({ course, onDone }) {
  const [answers, setAnswers] = useState({});
  const right = course.quiz.filter((q, i) => answers[i] === q.answer).length;
  const all = Object.keys(answers).length === course.quiz.length;
  useEffect(() => {
    if (all) progress.set((s) => ({ openings: { ...s.openings, [course.id]: { ...(s.openings[course.id] || { steps: {} }), quiz: right } } }));
  }, [all]);
  return (
    <div className="stack-16" style={{ maxWidth: 820 }}>
      {course.quiz.map((q, i) => (
        <div key={i} className="card stack">
          <strong>{i + 1}. {q.q}</strong>
          <div className="grid g2" style={{ gap: 8 }}>
            {q.options.map((o, k) => {
              const chosen = answers[i] != null;
              const cls = chosen ? (k === q.answer ? 'right' : answers[i] === k ? 'wrong' : '') : '';
              return <button key={k} className={`btn quiz-opt ${cls}`} disabled={chosen} onClick={() => { setAnswers({ ...answers, [i]: k }); playSound(k === q.answer ? 'success' : 'error'); }}>{o}</button>;
            })}
          </div>
          {answers[i] != null && <div className={`small ${answers[i] === q.answer ? '' : 'muted'}`}>{answers[i] === q.answer ? '✓ Richtig. ' : '✗ Nicht ganz. '}{q.why}</div>}
        </div>
      ))}
      {all && (
        <div className={`notice ${right / course.quiz.length >= 0.7 ? 'good' : 'bad'} stack`}>
          <strong>{right} von {course.quiz.length} richtig</strong>
          {right / course.quiz.length >= 0.7 ? (
            <div className="row"><span className="small">Bestanden! Jetzt die Varianten regelmäßig im Trainer wiederholen.</span><button className="btn sm primary" onClick={() => { onDone(); navigate(`/trainer/${course.id}`); }}>Zum Trainer →</button></div>
          ) : (
            <div className="row"><span className="small">Mindestens 70 % sind nötig. Lies die Lektionen noch einmal.</span><button className="btn sm" onClick={() => setAnswers({})}>↻ Erneut versuchen</button></div>
          )}
        </div>
      )}
    </div>
  );
}

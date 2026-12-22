import { useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import Board from '../components/Board.jsx';
import LinePlayer from '../components/LinePlayer.jsx';
import { navigate, toast } from '../components/ui.jsx';
import { ChevronLeft, ArrowRight, Repeat, Search } from 'lucide-react';
import { Stage, Segments, Empty } from '../components/layout.jsx';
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
  // without a lesson in the address, continue where the learner stopped
  const stepKey = STEP_KEYS.includes(step) ? step : STEP_KEYS.find((k) => !prog.openings[id]?.steps?.[k]) || 'intro';
  useEffect(() => {
    if (course) progress.set((s) => ({ openings: { ...s.openings, [id]: { ...(s.openings[id] || { steps: {} }), lastVisited: Date.now() } } }));
  }, [id]);
  if (!course) return <Empty title="Diesen Kurs gibt es nicht"><a href="#/akademie">Zu allen Kursen</a></Empty>;
  const steps = prog.openings[id]?.steps || {};
  const idx = STEP_KEYS.indexOf(stepKey);
  const go = (k) => navigate(`/akademie/${id}/${k}`);
  const next = () => { markStep(id, stepKey); if (idx < STEP_KEYS.length - 1) go(STEP_KEYS[idx + 1]); else toast('Kurs abgeschlossen!', 'good'); };

  const last = idx === STEP_KEYS.length - 1;
  const nav = (
    <>
      <button className="btn" aria-label="Vorige Lektion" disabled={!idx} onClick={() => go(STEP_KEYS[idx - 1])}><ChevronLeft size={22} /></button>
      {stepKey === 'quiz' && !steps.quiz ? null : ['moves', 'exercises'].includes(stepKey) && !steps[stepKey]
        ? <button className="btn" onClick={() => go(STEP_KEYS[idx + 1])}>Überspringen</button>
        : <button className="btn primary" onClick={next}>{last ? 'Abschließen' : 'Nächste Lektion'} <ArrowRight size={20} /></button>}
    </>
  );
  return (
    <div className="stack">
      <div className="lesson-nav">
        <select className="input" aria-label="Lektion" value={stepKey} onChange={(e) => go(e.target.value)}>
          {STEP_KEYS.map((k, i) => <option key={k} value={k}>{i + 1}. {STEP_LABELS[k]}{steps[k] ? ' ✓' : ''}</option>)}
        </select>
        <a className="btn" href={`#/trainer/${id}`}><Repeat size={18} /> Trainer</a>
      </div>
      <div className="lesson-steps only-wide">
        {STEP_KEYS.map((k, i) => <button key={k} className={`${k === stepKey ? 'active' : ''} ${steps[k] ? 'done' : ''}`} title={STEP_LABELS[k]} aria-label={`Lektion ${i + 1}: ${STEP_LABELS[k]}`} onClick={() => go(k)}>{i + 1}</button>)}
      </div>
      <div className="lesson" key={stepKey}><StepContent course={course} stepKey={stepKey} onDone={next} nav={nav} /></div>
    </div>
  );
}

function StepContent({ course, stepKey, onDone, nav }) {
  const orient = course.side === 'w' ? 'white' : 'black';
  switch (stepKey) {
    case 'intro': {
      const ply = course.side === 'w' ? 5 : 6;
      return (
        <Stage controls={nav} board={<Board fen={fenAt(course.main.moves, ply)} orientation={orient} viewOnly shapes={course.intro.arrows.map(([o, d]) => ({ orig: o, dest: d, brush: 'yellow' }))} lastMove={lastMoveAt(course.main.moves, ply)} />}>
          <div className="stage-title"><h2>{course.name}</h2><p>{course.tagline}</p></div>
          <div className="prose">
            {course.intro.text.map((t, i) => <p key={i}>{t}</p>)}
            <h3>Die Kernideen</h3>
            <ul>{course.intro.ideas.map((x) => <li key={x}>{x}</li>)}</ul>
          </div>
        </Stage>
      );
    }
    case 'moves': return <MovesStep course={course} onDone={onDone} nav={nav} />;
    case 'development':
      return (
        <Stage controls={nav} board={<Board fen={fenAt(course.main.moves, course.development.ply)} orientation={orient} viewOnly shapes={course.development.arrows.map(([o, d]) => ({ orig: o, dest: d, brush: 'green' }))} />}>
          <div className="stage-title"><h2>{STEP_LABELS.development}</h2><p>Die Pfeile zeigen, wohin die Figuren in dieser Eröffnung gehören.</p></div>
          <p>{course.development.text}</p>
          <table className="table"><tbody>{course.development.pieces.map(([p, t]) => <tr key={p}><td style={{ whiteSpace: 'nowrap', verticalAlign: 'top' }}><strong>{p}</strong></td><td>{t}</td></tr>)}</tbody></table>
        </Stage>
      );
    case 'plans': return <PlanStep items={course.plans} course={course} nav={nav} />;
    case 'middlegame': return <PlanStep items={course.middlegame} course={course} nav={nav} />;
    case 'mistakes': return <MistakesStep course={course} nav={nav} />;
    case 'variations': return <VariationsStep course={course} nav={nav} />;
    case 'exercises': return <Exercises course={course} onDone={onDone} nav={nav} />;
    case 'quiz': return <Quiz course={course} onDone={onDone} nav={nav} />;
    default: return null;
  }
}

function MovesStep({ course, onDone, nav }) {
  const [mode, setMode] = useState('watch');
  const line = courseLines(course)[0];
  return (
    <LinePlayer key={mode} moves={line.moves} side={course.side} mode={mode} title={course.main.name} footer={nav}
      head={<Segments label="Modus" items={[['watch', '1. Ansehen'], ['learn', '2. Selbst spielen']]} value={mode} onChange={setMode} />}
      onComplete={(errors) => { review(line.key, errors === 0); if (errors <= 2) { toast('Hauptvariante gelernt!', 'good'); onDone(); } }} />
  );
}

function PlanStep({ items, course, nav }) {
  const [i, setI] = useState(0);
  const it = items[i];
  const line = lineById(course, it.line);
  const fen = fenAt(line.moves, it.ply);
  return (
    <Stage controls={nav} board={<Board fen={fen} orientation={course.side === 'w' ? 'white' : 'black'} viewOnly shapes={(it.arrows || []).map(([o, d]) => ({ orig: o, dest: d, brush: 'yellow' }))} lastMove={lastMoveAt(line.moves, it.ply)} />}>
      <Pick items={items.map((x) => x.title)} value={i} onChange={setI} />
      <p>{it.text}</p>
      <p className="muted small">Stellung nach {fmtLine(line.moves.slice(0, it.ply).map((m) => m[0]))}</p>
      <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => navigate(`/analyse?fen=${encodeURIComponent(fen)}`)}><Search size={17} /> Mit Stockfish ansehen</button>
    </Stage>
  );
}

/** Short list of topics inside a lesson */
function Pick({ items, value, onChange }) {
  return (
    <div className="stack" style={{ gap: 6 }}>
      {items.map((t, k) => <button key={k} type="button" className={`choice ${k === value ? 'active' : ''}`} style={{ justifyContent: 'flex-start', textAlign: 'left' }} aria-pressed={k === value} onClick={() => onChange(k)}>{t}</button>)}
    </div>
  );
}

function MistakesStep({ course, nav }) {
  const [i, setI] = useState(0);
  const m = course.mistakes[i];
  return <LinePlayer key={i} moves={m.moves} side={course.side} mode="watch" footer={nav} head={<><Pick items={course.mistakes.map((x) => x.title)} value={i} onChange={setI} /><div className="notice gold">{m.text}</div></>} />;
}

function VariationsStep({ course, nav }) {
  const vars = course.variations;
  const [i, setI] = useState(0);
  const [mode, setMode] = useState('watch');
  const v = vars[i];
  return (
    <LinePlayer key={i + mode} moves={v.moves} side={course.side} mode={mode} footer={nav}
      head={<><Pick items={vars.map((x) => x.name)} value={i} onChange={setI} /><Segments label="Modus" items={[['watch', 'Ansehen'], ['learn', 'Selbst spielen']]} value={mode} onChange={setMode} /></>}
      onComplete={(e) => { review(`${course.id}:${v.id}`, e === 0); toast(`${v.name} abgeschlossen`, 'good'); }} />
  );
}

function Exercises({ course, onDone, nav }) {
  const list = useMemo(() => courseExercises(course, 10), [course]);
  const [i, setI] = useState(0);
  const [state, setState] = useState(null); // 'right' | 'wrong'
  const [score, setScore] = useState(0);
  const [tries, setTries] = useState(0);
  const ex = list[i];
  if (!ex) {
    return (
      <Empty piece="wQ" title={`${score} von ${list.length} Übungen auf Anhieb gelöst`}>
        <div className="row" style={{ justifyContent: 'center' }}>
          <button className="btn" onClick={() => { setI(0); setScore(0); setState(null); }}>Wiederholen</button>
          <button className="btn primary" onClick={onDone}>Weiter zum Abschlusstest</button>
        </div>
      </Empty>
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
    <Stage controls={nav} board={<Board fen={ex.fen} orientation={course.side === 'w' ? 'white' : 'black'} onMove={onMove} movable={course.side === 'w' ? 'white' : 'black'} shapes={tries >= 2 ? [{ orig: correct.from, dest: correct.to, brush: 'green' }] : []} />}>
      <div className="stage-title"><h2>Übung {i + 1} von {list.length}</h2><p>Welcher Zug gehört hier zur Eröffnung? Zieh auf dem Brett.</p></div>
      <p className="muted small">Variante: {ex.line}. Bisher {score} auf Anhieb gelöst.</p>
      {state === 'right' && <div className="notice good"><strong>{fmtSan(ex.san)} ist richtig.</strong> {ex.comment}</div>}
      {state === 'wrong' && <div className="notice bad">{tries >= 2 ? `Gesucht ist ${fmtSan(ex.san)}, siehe Pfeil. ` : 'Das ist nicht der Zug. '}Tipp: {ex.comment}</div>}
      <button className="btn sm" style={{ alignSelf: 'flex-start' }} disabled={state === 'right'} onClick={() => { setI(i + 1); setState(null); setTries(0); }}>Nächste Übung</button>
    </Stage>
  );
}

function Quiz({ course, onDone, nav }) {
  const [answers, setAnswers] = useState({});
  const right = course.quiz.filter((q, i) => answers[i] === q.answer).length;
  const all = Object.keys(answers).length === course.quiz.length;
  useEffect(() => {
    if (all) progress.set((s) => ({ openings: { ...s.openings, [course.id]: { ...(s.openings[course.id] || { steps: {} }), quiz: right } } }));
  }, [all]);
  return (
    <div className="stack-16" style={{ maxWidth: 820, margin: '0 auto' }}>
      {course.quiz.map((q, i) => (
        <div key={i} className="card stack">
          <strong>{i + 1}. {q.q}</strong>
          <div className="grid g2" style={{ gap: 8, marginTop: 4 }}>
            {q.options.map((o, k) => {
              const chosen = answers[i] != null;
              const cls = chosen ? (k === q.answer ? 'right' : answers[i] === k ? 'wrong' : '') : '';
              return <button key={k} className={`btn quiz-opt ${cls}`} disabled={chosen} onClick={() => { setAnswers({ ...answers, [i]: k }); playSound(k === q.answer ? 'success' : 'error'); }}>{o}</button>;
            })}
          </div>
          {answers[i] != null && <div className="muted">{answers[i] === q.answer ? 'Richtig. ' : 'Nicht ganz. '}{q.why}</div>}
        </div>
      ))}
      {all && (
        <div className={`notice ${right / course.quiz.length >= 0.7 ? 'good' : 'bad'} stack`}>
          <strong>{right} von {course.quiz.length} richtig</strong>
          {right / course.quiz.length >= 0.7 ? (
            <div className="row"><span className="small">Bestanden! Jetzt die Varianten regelmäßig im Trainer wiederholen.</span><button className="btn sm primary" onClick={() => { onDone(); navigate(`/trainer/${course.id}`); }}>Zum Trainer</button></div>
          ) : (
            <div className="row"><span className="small">Mindestens 70 % sind nötig. Lies die Lektionen noch einmal.</span><button className="btn sm" onClick={() => setAnswers({})}>Noch einmal</button></div>
          )}
        </div>
      )}
      <div className="stage-controls">{nav}</div>
    </div>
  );
}

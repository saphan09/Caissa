import { useMemo } from 'react';
import { useGames } from '../lib/useGames.js';
import { computeStats, recommendations, myColorOf } from '../lib/coach.js';
import { progress, settings, useStore } from '../lib/store.js';
import { COURSES, STEP_KEYS, courseLines } from '../data/openings/index.js';
import { dueCount } from '../lib/srs.js';
import { fmtSan } from '../lib/notation.js';
import { CLASSES } from '../lib/analysis.js';

const DAY_SHORT = ['MO', 'DI', 'MI', 'DO', 'FR', 'SA', 'SO'];
const dayKey = (d) => d.toISOString().slice(0, 10);

/** Start tab: coach message, week strip, today's tasks and one big "continue" button. */
export default function Home() {
  const games = useGames();
  const prog = useStore(progress);
  const s = useStore(settings);
  const st = useMemo(() => computeStats(games || []), [games, s.myNames, s.chesscomUser]);
  const recs = useMemo(() => recommendations(st, prog.tactics), [st, prog.tactics]);
  const todayKey = dayKey(new Date());
  const today = prog.activity[todayKey] || 0;
  const goal = prog.dailyGoal || 5;
  const due = dueCount(COURSES.flatMap((c) => courseLines(c).map((l) => l.key)));
  const unanalysed = (games || []).filter((g) => !g.analysis).length;

  const lastCourse = COURSES.map((c) => ({ c, o: prog.openings[c.id] })).filter((x) => x.o?.lastVisited).sort((a, b) => b.o.lastVisited - a.o.lastVisited)[0];
  const lastCoursePct = lastCourse ? (STEP_KEYS.filter((k) => lastCourse.o.steps?.[k]).length / STEP_KEYS.length) * 100 : 0;

  const tasks = [
    { key: 'tactics', icon: '🧩', title: 'Tagesziel Taktik', sub: `${Math.min(today, goal)} von ${goal} Aufgaben heute`, value: Math.min(today, goal), max: goal, href: '#/taktik', cta: 'Taktik-Tagesziel' },
    !Object.keys(prog.trainer).length
      ? { key: 'review', icon: '📖', title: 'Eröffnungstrainer', sub: 'Spiele Varianten aus dem Gedächtnis', href: '#/trainer', cta: 'Eröffnungstrainer starten' }
      : { key: 'review', icon: '📖', title: 'Eröffnungen wiederholen', sub: due ? `${due} Varianten sind fällig` : 'Alles wiederholt – stark!', done: !due, href: '#/trainer', cta: 'Varianten wiederholen' },
    lastCourse
      ? { key: 'course', icon: '🎓', title: lastCourse.c.name, sub: 'Eröffnungskurs fortsetzen', value: lastCoursePct, max: 100, href: `#/akademie/${lastCourse.c.id}`, cta: `${lastCourse.c.name} fortsetzen` }
      : { key: 'course', icon: '🎓', title: 'Eröffnungsakademie', sub: '10 Eröffnungen Schritt für Schritt', href: '#/akademie', cta: 'Ersten Kurs starten' },
    unanalysed
      ? { key: 'analyse', icon: '🔍', title: 'Partien analysieren', sub: `${unanalysed} Partien warten auf Stockfish`, href: '#/partien', cta: 'Partien analysieren' }
      : { key: 'import', icon: '📥', title: (games || []).length ? 'Neue Partien holen' : 'Partien importieren', sub: 'Von Chess.com oder als PGN', href: '#/import', cta: 'Partien importieren' },
  ];
  const next = tasks.find((t) => !t.done && (t.max == null || t.value < t.max)) || tasks[0];

  return (
    <div className="stack-24 home">
      <CoachBubble games={games} rec={recs[0]} name={s.displayName} />
      <WeekStrip activity={prog.activity} goal={goal} />
      <div className="stack-16">
        {tasks.map((t) => <TaskCard key={t.key} t={t} />)}
      </div>
      <div className="cta-dock">
        <a className="btn-chunky" href={next.href}><span aria-hidden="true">{next.icon}</span> Weiter: {next.cta}</a>
      </div>
    </div>
  );
}

function CoachBubble({ games, rec, name }) {
  const text = useMemo(() => {
    const g = (games || []).find((x) => x.analysis && myColorOf(x));
    if (g) {
      const col = myColorOf(g);
      const opp = col === 'w' ? g.black : g.white;
      const mine = g.analysis.moves.filter((m) => m.color === col);
      const star = mine.find((m) => m.cls === 'brilliant') || mine.find((m) => m.cls === 'great');
      const errs = mine.filter((m) => m.cls === 'blunder').length;
      if (star) return `Gegen ${opp} hast du im ${Math.floor(star.ply / 2) + 1}. Zug ${fmtSan(star.san)} gefunden – ${CLASSES[star.cls].label.toLowerCase()}!${errs ? ` Dafür gab es ${errs} ${errs === 1 ? 'groben Fehler' : 'grobe Fehler'}, schau sie dir an.` : ''}`;
      if (errs) return `In deiner letzten Partie gegen ${opp} gab es ${errs} ${errs === 1 ? 'groben Fehler' : 'grobe Fehler'}. Lass uns ansehen, was du übersehen hast.`;
      return `Deine letzte Partie gegen ${opp} war sauber gespielt: ${g.analysis.summary[col].accuracy.toFixed(1)} % Genauigkeit.`;
    }
    if (rec) return `${rec.title}. ${rec.text}`;
    return `Hallo ${name}! Löse heute ein paar Aufgaben und wiederhole deine Eröffnungen.`;
  }, [games, rec, name]);
  const g = (games || []).find((x) => x.analysis && myColorOf(x));
  return (
    <div className="coach-row">
      <div className="coach-avatar" aria-hidden="true">♛</div>
      <a className="bubble" href={g ? `#/analyse/${encodeURIComponent(g.id)}` : rec?.href || '#/training'}>
        <div>{text}</div>
        <div className="bubble-link">{g ? 'Partie ansehen →' : rec?.action ? `${rec.action} →` : 'Zum Training →'}</div>
      </a>
    </div>
  );
}

function WeekStrip({ activity, goal }) {
  const now = new Date();
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const todayKey = dayKey(now);
  return (
    <div className="week">
      {DAY_SHORT.map((d, i) => {
        const date = new Date(monday);
        date.setDate(monday.getDate() + i);
        const k = dayKey(date);
        const n = activity[k] || 0;
        const isToday = k === todayKey;
        const future = date > now && !isToday;
        const filled = Math.min(3, Math.ceil((n / Math.max(1, goal)) * 3));
        return (
          <div key={d} className={`day ${isToday ? 'today' : ''} ${future ? 'future' : ''}`} title={`${n} Aktivitäten`}>
            <div className="day-name">{d}</div>
            <div className="day-num">{date.getDate()}</div>
            {!future && <div className="day-boxes">{[0, 1, 2].map((b) => <span key={b} className={b < filled ? 'on' : ''} />)}</div>}
          </div>
        );
      })}
    </div>
  );
}

function TaskCard({ t }) {
  const pct = t.max ? Math.min(100, (t.value / t.max) * 100) : null;
  const complete = t.done || (t.max != null && t.value >= t.max);
  return (
    <a className="tile task" href={t.href}>
      <span className="tile-emoji" aria-hidden="true">{t.icon}</span>
      <div className="task-body">
        <div className="task-title">{t.title}</div>
        {pct != null ? (
          <div className="task-progress"><div className="bar"><div style={{ width: `${pct}%` }} /></div><span className="mono">{t.max === 100 ? `${Math.round(pct)}%` : `${t.value}/${t.max}`}</span></div>
        ) : <div className="task-sub">{t.sub}</div>}
      </div>
      <span className={`check ${complete ? 'on' : ''}`} aria-label={complete ? 'erledigt' : 'offen'}>{complete ? '✓' : ''}</span>
    </a>
  );
}

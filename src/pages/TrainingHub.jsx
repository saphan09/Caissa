import { progress, useStore, tacticsToday } from '../lib/store.js';
import { COURSES, STEP_KEYS, courseLines } from '../data/openings/index.js';
import { dueCount } from '../lib/srs.js';
import { ENDGAMES, endgameSolved } from '../data/endgames.js';
import { TACTIC_THEMES, themeCount } from '../lib/puzzles.js';
import { THEME_DE } from '../lib/chessutil.js';
import { PageHead, Section, LinkRow, Figure } from '../components/layout.jsx';

export default function TrainingHub() {
  const prog = useStore(progress);
  const t = prog.tactics;
  const goal = prog.dailyGoal || 5;
  const today = tacticsToday(t);
  const finished = COURSES.filter((c) => STEP_KEYS.every((k) => prog.openings[c.id]?.steps?.[k])).length;
  const started = COURSES.filter((c) => Object.keys(prog.openings[c.id]?.steps || {}).length).length;
  const due = dueCount(COURSES.flatMap((c) => courseLines(c).map((l) => l.key)));
  const solvedEndgames = new Set(prog.playHistory.filter((h) => h.endgame && endgameSolved(h.endgame, h.score)).map((h) => h.endgame)).size;

  return (
    <div className="stack-24">
      <PageHead title="Training" />
      <div className="grid g2">
        <Section title="Taktik">
          <div className="card stack-16">
            <div className="figures">
              <Figure value={Math.round(t.rating)} label="Rating" />
              <Figure value={`${today}/${goal}`} label="Heute" />
              <Figure value={t.streak} label="Serie" />
            </div>
            <a className="btn primary big" href="#/taktik">Aufgaben lösen</a>
            <a className="btn" href="#/taktik?modus=rush">Rush: 3 Minuten, 3 Leben</a>
          </div>
        </Section>
        <Section title="Eröffnungen und Endspiele">
          <div className="rows">
            <LinkRow piece="wB" title="Eröffnungen lernen" text={started ? `${started} von ${COURSES.length} begonnen, ${finished} fertig` : `${COURSES.length} Kurse, Zug für Zug am Brett`} href="#/akademie" />
            <LinkRow piece="wN" title="Eröffnungstrainer" text={due ? 'Aus dem Gedächtnis wiederholen' : 'Varianten aus dem Gedächtnis spielen'} note={due ? `${due} fällig` : null} href="#/trainer" />
            <LinkRow piece="wK" title="Endspiele" text={solvedEndgames ? `${solvedEndgames} von ${ENDGAMES.length} geschafft` : `${ENDGAMES.length} Grundstellungen gegen Stockfish`} href="#/endspiele" />
          </div>
        </Section>
      </div>
      <Section title="Ein Motiv gezielt üben">
        <div className="motifs">
          {TACTIC_THEMES.filter(themeCount).map((th) => {
            const v = t.themeStats[th];
            return <a key={th} className="motif" href={`#/taktik?thema=${th}`}><strong>{THEME_DE[th]}</strong><span>{v?.n ? `${Math.round((v.ok / v.n) * 100)} % gelöst` : `${themeCount(th)} ${themeCount(th) === 1 ? 'Aufgabe' : 'Aufgaben'}`}</span></a>;
          })}
        </div>
      </Section>
      <Section title="Freies Brett">
        <div className="rows">
          <LinkRow piece="bR" title="Analysebrett" text="Züge ausprobieren, Stockfish rechnet mit" href="#/analyse" />
          <LinkRow piece="bP" title="Stellung aufbauen" text="Eigene Stellung setzen und prüfen oder ausspielen" href="#/editor" />
        </div>
      </Section>
    </div>
  );
}

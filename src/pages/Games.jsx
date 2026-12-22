import { useMemo, useState, useSyncExternalStore } from 'react';
import { Download, Share, Play } from 'lucide-react';
import { useGames } from '../lib/useGames.js';
import { myColorOf, myResult, openingName } from '../lib/coach.js';
import { enqueue, subscribeQueue, queueState, cancelAll } from '../lib/analysisQueue.js';
import { exportPgn, downloadText } from '../lib/pgn.js';
import { Progress } from '../components/ui.jsx';
import { PageHead, Empty } from '../components/layout.jsx';
import { settings, useStore, dayKey } from '../lib/store.js';

export const TC_DE = { bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapid', classical: 'Klassisch', daily: 'Täglich' };
const PAGE = 60;

export function useQueue() {
  return useSyncExternalStore(subscribeQueue, queueState);
}

const gameDate = (g) => {
  if (g.endTime) return new Date(g.endTime);
  const [y, m, d] = (g.date || '').split('.').map(Number);
  return y && m && d ? new Date(y, m - 1, d) : null;
};
function dayLabel(d) {
  if (!d) return 'Ohne Datum';
  const now = new Date();
  if (dayKey(d) === dayKey(now)) return 'Heute';
  if (dayKey(d) === dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))) return 'Gestern';
  return d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) });
}

export default function Games() {
  const games = useGames();
  const names = useStore(settings, (s) => s.myNames.join() + s.chesscomUser);
  const q = useQueue();
  const [filter, setFilter] = useState({ result: 'all', tc: 'all', text: '', analysed: 'all' });
  const [limit, setLimit] = useState(PAGE);
  const set = (patch) => { setFilter({ ...filter, ...patch }); setLimit(PAGE); };
  const list = useMemo(() => (games || []).filter((g) => {
    if (filter.result !== 'all' && myResult(g) !== filter.result) return false;
    if (filter.tc !== 'all' && g.timeClass !== filter.tc) return false;
    if (filter.analysed !== 'all' && !!g.analysis !== (filter.analysed === 'yes')) return false;
    const t = filter.text.trim().toLowerCase();
    return !t || [g.white, g.black, openingName(g), g.event].some((x) => (x || '').toLowerCase().includes(t));
  }), [games, filter, names]);

  if (!games) return <div className="loading">Lädt …</div>;
  if (!games.length) {
    return (
      <Empty piece="bR" title="Noch keine Partien">
        <p>Hol deine Partien von Chess.com. Stockfish wertet sie aus und zeigt dir, wo du besser spielen kannst.</p>
        <div className="row" style={{ justifyContent: 'center', marginTop: 18 }}><a className="btn primary" href="#/import">Partien holen</a><a className="btn" href="#/spielen">Gegen Stockfish spielen</a></div>
      </Empty>
    );
  }
  const open = list.filter((g) => !g.analysis && g.id !== q.running?.id && !q.queued.includes(g.id)).map((g) => g.id);
  const days = [];
  for (const g of list.slice(0, limit)) {
    const label = dayLabel(gameDate(g));
    if (days.at(-1)?.label !== label) days.push({ label, games: [] });
    days.at(-1).games.push(g);
  }

  return (
    <div className="stack-24">
      <PageHead title="Partien" text={`${games.length} gespeichert, ${games.filter((g) => g.analysis).length} davon analysiert`}>
        <a className="btn primary" href="#/import"><Download size={19} /> Partien holen</a>
        <button className="btn" disabled={!list.length} onClick={() => downloadText('caissa-partien.pgn', list.map((g) => exportPgn(g)).join('\n\n'))}><Share size={18} /> Als PGN</button>
      </PageHead>

      {(q.running || q.queued.length > 0) ? (
        <div className="card stack">
          <div className="row between"><strong>Stockfish analysiert{q.queued.length ? `, ${q.queued.length} ${q.queued.length === 1 ? 'Partie wartet' : 'Partien warten'}` : ' …'}</strong>{q.queued.length > 0 && <button className="btn sm" onClick={cancelAll}>Rest abbrechen</button>}</div>
          {q.running && <Progress value={(q.running.done / q.running.total) * 100} />}
        </div>
      ) : open.length > 0 && (
        <button className="btn wide" onClick={() => enqueue(open)}><Play size={18} /> {open.length === 1 ? 'Eine offene Partie' : `${open.length} offene Partien`} analysieren</button>
      )}

      <div className="filters">
        <input className="input" type="search" aria-label="Partien durchsuchen" placeholder="Gegner oder Eröffnung suchen" value={filter.text} onChange={(e) => set({ text: e.target.value })} />
        <div className="filter-row">
          <select className="input" aria-label="Ergebnis" value={filter.result} onChange={(e) => set({ result: e.target.value })}>
            <option value="all">Alle Ergebnisse</option><option value="win">Siege</option><option value="draw">Remis</option><option value="loss">Niederlagen</option>
          </select>
          <select className="input" aria-label="Bedenkzeit" value={filter.tc} onChange={(e) => set({ tc: e.target.value })}>
            <option value="all">Alle Zeiten</option>{Object.entries(TC_DE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select className="input" aria-label="Analyse" value={filter.analysed} onChange={(e) => set({ analysed: e.target.value })}>
            <option value="all">Analysiert und offen</option><option value="yes">Nur analysierte</option><option value="no">Nur offene</option>
          </select>
        </div>
      </div>

      {days.map((d, i) => (
        <section key={d.label + i}>
          <div className="day-head"><span>{d.label}</span><Tally games={d.games} /></div>
          <div className="rows">{d.games.map((g) => <GameRow key={g.id} g={g} q={q} />)}</div>
        </section>
      ))}
      {list.length > limit && <button className="btn wide" onClick={() => setLimit(limit + PAGE)}>Weitere Partien anzeigen ({list.length - limit})</button>}
      {!list.length && <Empty piece="bP" title="Keine Partie passt dazu"><button className="btn sm" onClick={() => set({ result: 'all', tc: 'all', text: '', analysed: 'all' })}>Filter zurücksetzen</button></Empty>}
    </div>
  );
}

function Tally({ games }) {
  const n = { win: 0, draw: 0, loss: 0 };
  games.forEach((g) => { const r = myResult(g); if (r) n[r]++; });
  if (games.length < 2) return null;
  return <span>{[[n.win, 'S'], [n.draw, 'R'], [n.loss, 'N']].filter(([c]) => c).map(([c, l]) => `${c} ${l}`).join(' · ')}</span>;
}

export function ResultTag({ g }) {
  const r = myResult(g);
  const text = { win: 'S', draw: 'R', loss: 'N' }[r] || (g.result === '1/2-1/2' ? '½' : g.result === '*' ? '–' : g.result?.replace('-', ':') || '–');
  const label = { win: 'Sieg', draw: 'Remis', loss: 'Niederlage' }[r] || g.result;
  return <span className={`wdl-tag ${r || ''}`} style={r ? undefined : { fontSize: 12 }} title={label} aria-label={label}>{text}</span>;
}

export function GameRow({ g, q }) {
  const col = myColorOf(g);
  const opp = col === 'w' ? g.black : col === 'b' ? g.white : `${g.white} – ${g.black}`;
  const elo = col === 'w' ? g.blackElo : col === 'b' ? g.whiteElo : null;
  const a = g.analysis?.summary;
  const n = Math.ceil((g.sans?.length || 0) / 2);
  return (
    <div className="game-row">
      <a className="game-open" href={`#/analyse/${encodeURIComponent(g.id)}`}>
        <ResultTag g={g} />
        <span className="game-main">
          <div>{col && <span className={`player-dot ${col}`} title={col === 'w' ? 'Du hattest Weiß' : 'Du hattest Schwarz'} style={{ display: 'inline-block', marginRight: 7, verticalAlign: -1 }} />}<strong>{opp}</strong>{elo ? <span className="muted"> {elo}</span> : null}</div>
          <div className="game-meta">{openingName(g)}</div>
          <div className="game-meta">{[TC_DE[g.timeClass], `${n} ${n === 1 ? 'Zug' : 'Züge'}`].filter(Boolean).join(', ')}</div>
        </span>
        {a && <span className="accuracy">{col ? `${Math.round(a[col].accuracy)} %` : `${Math.round(a.w.accuracy)} / ${Math.round(a.b.accuracy)}`}<small>Genauigkeit</small></span>}
      </a>
      {!a && (q?.running?.id === g.id ? <span className="muted small">{Math.round((q.running.done / q.running.total) * 100)} %</span>
        : q?.queued.includes(g.id) ? <span className="muted small">wartet</span>
          : <button className="btn sm" onClick={() => enqueue([g.id])}>Analysieren</button>)}
    </div>
  );
}

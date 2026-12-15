import { useMemo, useState, useSyncExternalStore } from 'react';
import { useGames } from '../lib/useGames.js';
import { myColorOf, myResult, openingName } from '../lib/coach.js';
import { deleteGame } from '../lib/db.js';
import { enqueue, subscribeQueue, queueState, cancelAll } from '../lib/analysisQueue.js';
import { exportPgn, downloadText } from '../lib/pgn.js';
import { ResultBadge } from './Dashboard.jsx';
import { Progress, toast, askConfirm } from '../components/ui.jsx';
import { settings, useStore } from '../lib/store.js';

const TC_DE = { bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapid', classical: 'Klassisch', daily: 'Täglich', unbekannt: '–' };

export function useQueue() {
  return useSyncExternalStore(subscribeQueue, queueState);
}

export default function Games() {
  const games = useGames();
  useStore(settings, (s) => s.myNames.join() + s.chesscomUser);
  const q = useQueue();
  const [filter, setFilter] = useState({ result: 'all', tc: 'all', text: '', analysed: 'all' });
  const list = useMemo(() => (games || []).filter((g) => {
    const col = myColorOf(g);
    const r = myResult(g, col);
    if (filter.result !== 'all' && r !== filter.result) return false;
    if (filter.tc !== 'all' && g.timeClass !== filter.tc) return false;
    if (filter.analysed === 'yes' && !g.analysis) return false;
    if (filter.analysed === 'no' && g.analysis) return false;
    if (filter.text) {
      const t = filter.text.toLowerCase();
      if (![g.white, g.black, openingName(g), g.event].some((x) => (x || '').toLowerCase().includes(t))) return false;
    }
    return true;
  }), [games, filter]);

  if (!games) return <div className="empty">Lädt …</div>;
  const unanalysed = list.filter((g) => !g.analysis).map((g) => g.id);

  return (
    <div className="stack-24">
      <div className="row between">
        <div>
          <h1>Meine Partien</h1>
          <p className="muted">{games.length} Partien gespeichert · {games.filter((g) => g.analysis).length} analysiert</p>
        </div>
        <div className="row">
          <a className="btn" href="#/import">⇪ Importieren</a>
          <button className="btn" disabled={!list.length} onClick={() => downloadText('caissa-partien.pgn', list.map((g) => exportPgn(g)).join('\n\n'))}>⇩ PGN exportieren</button>
          <button className="btn primary" disabled={!unanalysed.length} onClick={() => { enqueue(unanalysed); toast(`${unanalysed.length} Partien zur Analyse eingereiht`); }}>
            ▶ {unanalysed.length} analysieren
          </button>
        </div>
      </div>

      {(q.running || q.queued.length > 0) && (
        <div className="card tight stack">
          <div className="row between small">
            <span>⚙ Stockfish analysiert … {q.queued.length ? `(${q.queued.length} in der Warteschlange)` : ''}</span>
            <button className="btn sm ghost" onClick={cancelAll}>Warteschlange leeren</button>
          </div>
          {q.running && <Progress value={(q.running.done / q.running.total) * 100} />}
        </div>
      )}

      <div className="card tight row" style={{ gap: 12 }}>
        <input className="input" style={{ maxWidth: 260 }} placeholder="Suche: Gegner, Eröffnung …" value={filter.text} onChange={(e) => setFilter({ ...filter, text: e.target.value })} />
        <select className="input" style={{ maxWidth: 170 }} value={filter.result} onChange={(e) => setFilter({ ...filter, result: e.target.value })}>
          <option value="all">Alle Ergebnisse</option><option value="win">Siege</option><option value="draw">Remis</option><option value="loss">Niederlagen</option>
        </select>
        <select className="input" style={{ maxWidth: 170 }} value={filter.tc} onChange={(e) => setFilter({ ...filter, tc: e.target.value })}>
          <option value="all">Alle Bedenkzeiten</option>{Object.entries(TC_DE).filter(([k]) => k !== 'unbekannt').map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select className="input" style={{ maxWidth: 170 }} value={filter.analysed} onChange={(e) => setFilter({ ...filter, analysed: e.target.value })}>
          <option value="all">Analysiert & offen</option><option value="yes">Nur analysierte</option><option value="no">Nur offene</option>
        </select>
      </div>

      {!games.length ? (
        <div className="card empty"><div className="big">♟</div>Noch keine Partien. <a href="#/import">Jetzt importieren</a> oder <a href="#/spielen">gegen Stockfish spielen</a>.</div>
      ) : (
        <div className="card" style={{ padding: 8, overflowX: 'auto' }}>
          <table className="table">
            <thead><tr><th>Datum</th><th>Weiß</th><th>Schwarz</th><th>Ergebnis</th><th>Eröffnung</th><th>Zeit</th><th>Genauigkeit</th><th /></tr></thead>
            <tbody>
              {list.map((g) => {
                const col = myColorOf(g);
                const r = myResult(g, col);
                const isRunning = q.running?.id === g.id;
                const queued = q.queued.includes(g.id);
                return (
                  <tr key={g.id} className="clickable" onClick={() => (window.location.hash = `#/analyse/${encodeURIComponent(g.id)}`)}>
                    <td className="small mono">{g.endTime ? new Date(g.endTime).toLocaleDateString('de-DE') : g.date || '–'}</td>
                    <td style={{ fontWeight: col === 'w' ? 700 : 400 }}>{g.white} <span className="faint small mono">{g.whiteElo || ''}</span></td>
                    <td style={{ fontWeight: col === 'b' ? 700 : 400 }}>{g.black} <span className="faint small mono">{g.blackElo || ''}</span></td>
                    <td><ResultBadge r={r} result={g.result} /></td>
                    <td className="small muted" style={{ maxWidth: 240 }}>{openingName(g)}</td>
                    <td className="small">{TC_DE[g.timeClass] || g.timeClass || '–'}</td>
                    <td className="mono small">
                      {g.analysis ? (
                        <>
                          <span style={{ color: col === 'w' ? 'var(--gold-2)' : undefined }}>{g.analysis.summary.w.accuracy.toFixed(1)}</span>
                          {' / '}
                          <span style={{ color: col === 'b' ? 'var(--gold-2)' : undefined }}>{g.analysis.summary.b.accuracy.toFixed(1)}</span>
                        </>
                      ) : isRunning ? `läuft ${Math.round((q.running.done / q.running.total) * 100)}%` : queued ? 'wartet …' : <button className="btn sm" onClick={(e) => { e.stopPropagation(); enqueue([g.id]); }}>Analysieren</button>}
                    </td>
                    <td>
                      <button className="btn sm ghost danger" title="Löschen" onClick={async (e) => { e.stopPropagation(); if (await askConfirm('Partie wirklich löschen?', 'Löschen')) deleteGame(g.id); }}>✕</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!list.length && <div className="empty small">Keine Partie passt zum Filter.</div>}
        </div>
      )}
    </div>
  );
}

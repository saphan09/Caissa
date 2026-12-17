import { useMemo, useState, useSyncExternalStore } from 'react';
import { useGames } from '../lib/useGames.js';
import { myColorOf, myResult, openingName } from '../lib/coach.js';
import { deleteGame } from '../lib/db.js';
import { enqueue, subscribeQueue, queueState, cancelAll } from '../lib/analysisQueue.js';
import { exportPgn, downloadText } from '../lib/pgn.js';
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
        <p className="muted" style={{ margin: 0 }}>{games.length} Partien gespeichert · {games.filter((g) => g.analysis).length} analysiert</p>
        <div className="row">
          <a className="btn sm" href="#/import">⇪ Importieren</a>
          <button className="btn sm" disabled={!list.length} onClick={() => downloadText('caissa-partien.pgn', list.map((g) => exportPgn(g)).join('\n\n'))}>⇩ PGN</button>
          {unanalysed.length > 0 && (
            <button className="btn sm primary" onClick={() => { enqueue(unanalysed); toast(`${unanalysed.length} Partien zur Analyse eingereiht`); }}>
              ▶ {unanalysed.length} analysieren
            </button>
          )}
        </div>
      </div>

      {games.length > 0 && (
        <div className="result-strip" aria-label="Letzte 10 Ergebnisse">
          {games.slice(0, 10).reverse().map((g) => <span key={g.id} className={`res-${myResult(g, myColorOf(g)) || 'none'}`} title={`${g.white} – ${g.black} ${g.result}`} />)}
        </div>
      )}

      {(q.running || q.queued.length > 0) && (
        <div className="card tight stack">
          <div className="row between small">
            <span>⚙ Stockfish analysiert … {q.queued.length ? `(${q.queued.length} in der Warteschlange)` : ''}</span>
            <button className="btn sm ghost" onClick={cancelAll}>Warteschlange leeren</button>
          </div>
          {q.running && <Progress value={(q.running.done / q.running.total) * 100} />}
        </div>
      )}

      <div className="filters">
        <input className="input" placeholder="Suche: Gegner, Eröffnung …" value={filter.text} onChange={(e) => setFilter({ ...filter, text: e.target.value })} />
        <select className="input" value={filter.result} onChange={(e) => setFilter({ ...filter, result: e.target.value })}>
          <option value="all">Alle Ergebnisse</option><option value="win">Siege</option><option value="draw">Remis</option><option value="loss">Niederlagen</option>
        </select>
        <select className="input" value={filter.tc} onChange={(e) => setFilter({ ...filter, tc: e.target.value })}>
          <option value="all">Alle Bedenkzeiten</option>{Object.entries(TC_DE).filter(([k]) => k !== 'unbekannt').map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select className="input" value={filter.analysed} onChange={(e) => setFilter({ ...filter, analysed: e.target.value })}>
          <option value="all">Analysiert & offen</option><option value="yes">Nur analysierte</option><option value="no">Nur offene</option>
        </select>
      </div>

      {!games.length ? (
        <div className="card empty"><div className="big">♟</div>Noch keine Partien. <a href="#/import">Jetzt importieren</a> oder <a href="#/spielen">gegen Stockfish spielen</a>.</div>
      ) : (
        <div className="game-list">
          {list.map((g) => {
            const col = myColorOf(g);
            const r = myResult(g, col);
            const isRunning = q.running?.id === g.id;
            const queued = q.queued.includes(g.id);
            const opp = col === 'w' ? g.black : col === 'b' ? g.white : `${g.white} – ${g.black}`;
            const oppElo = col === 'w' ? g.blackElo : col === 'b' ? g.whiteElo : null;
            const acc = g.analysis && col ? g.analysis.summary[col].accuracy : null;
            const plies = g.analysis?.moves?.length || g.sans?.length || 0;
            return (
              <div key={g.id} className={`game-row res-${r || 'none'}`} role="link" tabIndex={0}
                onClick={() => (window.location.hash = `#/analyse/${encodeURIComponent(g.id)}`)}
                onKeyDown={(e) => { if (e.key === 'Enter') window.location.hash = `#/analyse/${encodeURIComponent(g.id)}`; }}>
                <span className="res-bar" />
                <span className="opp-avatar">{(opp || '?').trim().charAt(0).toUpperCase()}</span>
                <div className="game-main">
                  <div className="game-opp"><strong>{opp}</strong>{oppElo ? <span className="mono faint"> {oppElo}</span> : null}</div>
                  <div className="game-meta small muted">
                    <span title={col === 'w' ? 'Du hattest Weiß' : col === 'b' ? 'Du hattest Schwarz' : ''}>{col === 'w' ? '○' : col === 'b' ? '●' : '◐'}</span>
                    {TC_DE[g.timeClass] && g.timeClass !== 'unbekannt' ? <span>⏱ {TC_DE[g.timeClass]}</span> : null}
                    {plies ? <span>{Math.ceil(plies / 2)} Züge</span> : null}
                    <span className="hide-sm">· {g.endTime ? new Date(g.endTime).toLocaleDateString('de-DE') : g.date || ''}</span>
                  </div>
                  <div className="game-meta small muted game-opening">📖 {openingName(g)}</div>
                </div>
                <div className="game-side" onClick={(e) => e.stopPropagation()}>
                  {acc != null ? (
                    <a className="acc-pill mono" href={`#/analyse/${encodeURIComponent(g.id)}`} title="Deine Genauigkeit">{acc.toFixed(1)}</a>
                  ) : g.analysis ? (
                    <span className="acc-pill mono">{g.analysis.summary.w.accuracy.toFixed(0)}/{g.analysis.summary.b.accuracy.toFixed(0)}</span>
                  ) : isRunning ? <span className="small muted">läuft {Math.round((q.running.done / q.running.total) * 100)}%</span>
                    : queued ? <span className="small muted">wartet …</span>
                    : <button className="btn sm" onClick={() => enqueue([g.id])}>Analysieren</button>}
                  <button className="btn sm ghost danger" title="Löschen" aria-label="Partie löschen" onClick={async () => { if (await askConfirm('Partie wirklich löschen?', 'Löschen')) deleteGame(g.id); }}>✕</button>
                </div>
              </div>
            );
          })}
          {!list.length && <div className="empty small">Keine Partie passt zum Filter.</div>}
        </div>
      )}
    </div>
  );
}

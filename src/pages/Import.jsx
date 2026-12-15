import { useState } from 'react';
import { fetchGames, fetchProfile, isNetworkError, monthlyPgnUrls } from '../lib/chesscom.js';
import { parsePgnText } from '../lib/pgn.js';
import { saveGames, allGames } from '../lib/db.js';
import { enqueue } from '../lib/analysisQueue.js';
import { settings, useStore } from '../lib/store.js';
import { toast, navigate } from '../components/ui.jsx';

export default function ImportPage() {
  const s = useStore(settings);
  const [tab, setTab] = useState('chesscom');
  return (
    <div className="stack-24">
      <div>
        <h1>Partien importieren</h1>
        <p className="muted">Lade deine Partien von Chess.com, als PGN-Datei oder per Copy & Paste. Nach dem Import analysiert Stockfish jede Partie direkt in deinem Browser.</p>
      </div>
      <div className="tabs">
        <button className={`tab ${tab === 'chesscom' ? 'active' : ''}`} onClick={() => setTab('chesscom')}>Chess.com</button>
        <button className={`tab ${tab === 'file' ? 'active' : ''}`} onClick={() => setTab('file')}>PGN-Datei</button>
        <button className={`tab ${tab === 'paste' ? 'active' : ''}`} onClick={() => setTab('paste')}>PGN einfügen</button>
      </div>
      {tab === 'chesscom' && <ChessCom s={s} />}
      {tab === 'file' && <PgnFile />}
      {tab === 'paste' && <PgnPaste />}
      <div className="card tight small muted">
        <strong>Hinweis zur Chess.com-Schnittstelle:</strong> CAISSA nutzt die öffentliche „Published-Data API“ von Chess.com. Sie benötigt keinen API-Schlüssel und kein Passwort – es werden nur öffentlich sichtbare Partien abgerufen (Live-Partien und Täglich-Schach, monatsweise). Private Daten oder Partien von Turnieren mit Sichtsperre sind nicht abrufbar.
      </div>
    </div>
  );
}

function AfterImport({ added, total, ids, autoAnalyse }) {
  return (
    <div className="notice good">
      {added} neue Partien gespeichert{total > added ? ` (${total - added} waren bereits vorhanden)` : ''}.
      {autoAnalyse && added > 0 ? ' Die Analyse läuft im Hintergrund.' : ''}{' '}
      <a href="#/partien">Zu meinen Partien →</a>
      {ids?.length === 1 && <> · <a href={`#/analyse/${encodeURIComponent(ids[0])}`}>Partie öffnen →</a></>}
    </div>
  );
}

async function storeAndAnalyse(games, autoAnalyse, limit = 20) {
  const before = new Set((await allGames()).map((g) => g.id));
  const added = await saveGames(games);
  const now = await allGames();
  const newIds = now.filter((g) => !before.has(g.id)).map((g) => g.id);
  if (autoAnalyse) enqueue(newIds.slice(0, limit));
  return { added, total: games.length, ids: newIds };
}

function ChessCom({ s }) {
  const [user, setUser] = useState(s.chesscomUser || '');
  const [months, setMonths] = useState(3);
  const [max, setMax] = useState(100);
  const [auto, setAuto] = useState(true);
  const [busy, setBusy] = useState(false);
  const [prog, setProg] = useState(null);
  const [profile, setProfile] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [blocked, setBlocked] = useState(false);

  async function run() {
    if (!user.trim()) return;
    setBusy(true); setError(null); setResult(null); setBlocked(false);
    settings.set({ chesscomUser: user.trim() });
    try {
      const p = await fetchProfile(user);
      setProfile(p);
      settings.set({ chesscomUser: user.trim(), displayName: s.displayName === 'Schachfreund' ? p.profile.username : s.displayName });
      const games = await fetchGames(user, { months, maxGames: max, onProgress: (d, t) => setProg(`Monat ${d} von ${t} geladen …`) });
      if (!games.length) { setError('Keine Partien in diesem Zeitraum gefunden.'); }
      else {
        const r = await storeAndAnalyse(games, auto);
        setResult(r);
        toast(`${r.added} Partien importiert`, 'good');
      }
    } catch (e) {
      if (isNetworkError(e)) setBlocked(true);
      else setError(e.message);
    }
    setBusy(false); setProg(null);
  }

  return (
    <div className="grid g2">
      <div className="card stack-16">
        <h3>Chess.com-Benutzername</h3>
        <label className="field">Benutzername
          <input className="input" value={user} onChange={(e) => setUser(e.target.value)} placeholder="z. B. hikaru" onKeyDown={(e) => e.key === 'Enter' && run()} />
        </label>
        <div className="grid g2" style={{ gap: 16 }}>
          <label className="field">Zeitraum
            <select className="input" value={months} onChange={(e) => setMonths(+e.target.value)}>
              {[1, 2, 3, 6, 12, 24].map((m) => <option key={m} value={m}>Letzte {m} {m === 1 ? 'Monat' : 'Monate'}</option>)}
            </select>
          </label>
          <label className="field">Maximal
            <select className="input" value={max} onChange={(e) => setMax(+e.target.value)}>
              {[25, 50, 100, 250, 500].map((m) => <option key={m} value={m}>{m} Partien</option>)}
            </select>
          </label>
        </div>
        <label className="row small" style={{ cursor: 'pointer' }}>
          <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Neue Partien automatisch analysieren (die neuesten 20)
        </label>
        <button className="btn primary" disabled={busy || !user.trim()} onClick={run}>{busy ? 'Lade …' : 'Partien abrufen'}</button>
        {prog && <div className="small muted">{prog}</div>}
        {error && <div className="notice bad">{error}</div>}
        {result && <AfterImport {...result} autoAnalyse={auto} />}
        {blocked && <ManualChessCom user={user.trim()} months={months} auto={auto} />}
      </div>
      <div className="card stack-16">
        <h3>Profil</h3>
        {profile ? (
          <div className="stack-16">
            <div className="row" style={{ gap: 16 }}>
              {profile.profile.avatar ? <img src={profile.profile.avatar} alt="" width="56" height="56" style={{ borderRadius: 12 }} /> : <div className="avatar">♟</div>}
              <div>
                <strong style={{ fontSize: 18 }}>{profile.profile.title ? <span className="badge gold">{profile.profile.title}</span> : null} {profile.profile.username}</strong>
                <div className="small muted">{profile.profile.name || ''} {profile.profile.league ? `· Liga ${profile.profile.league}` : ''}</div>
              </div>
            </div>
            <div className="grid g2" style={{ gap: 12 }}>
              {['chess_rapid', 'chess_blitz', 'chess_bullet', 'chess_daily', 'tactics'].map((k) => {
                const v = profile.stats?.[k];
                if (!v) return null;
                const cur = v.last?.rating ?? v.highest?.rating;
                return (
                  <div key={k} className="card tight">
                    <div className="stat-label">{{ chess_rapid: 'Rapid', chess_blitz: 'Blitz', chess_bullet: 'Bullet', chess_daily: 'Täglich', tactics: 'Taktik' }[k]}</div>
                    <div className="stat-value" style={{ fontSize: 22 }}>{cur}</div>
                    {v.record && <div className="tiny faint">{v.record.win}S / {v.record.draw}R / {v.record.loss}N</div>}
                    {v.best && <div className="tiny faint">Bestwert {v.best.rating}</div>}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <p className="muted small">Nach dem Abruf siehst du hier dein Chess.com-Profil mit aktuellen Wertungszahlen. Dein Benutzername wird lokal gespeichert, damit CAISSA deine Partien deiner Farbe zuordnen kann.</p>
        )}
      </div>
    </div>
  );
}

/** Fallback when this page may not connect to chess.com (e.g. inside a sandboxed preview):
 *  the user opens the official monthly PGN download and hands the file or text back. */
function ManualChessCom({ user, months, auto }) {
  const [text, setText] = useState('');
  const [res, setRes] = useState(null);
  const [errors, setErrors] = useState([]);
  async function importText(t) {
    const { games, errors } = parsePgnText(t, { source: 'chesscom' });
    setErrors(errors);
    if (!games.length) { if (!errors.length) setErrors(['Keine gültige Partie gefunden.']); return; }
    const r = await storeAndAnalyse(games, auto);
    setRes(r);
    toast(`${r.added} Partien importiert`, 'good');
  }
  async function onFiles(files) {
    let t = '';
    for (const f of files) t += (await f.text()) + '\n\n';
    importText(t);
  }
  return (
    <div className="notice stack-16" style={{ borderColor: 'var(--gold)' }}>
      <div>
        <strong>Direkter Abruf hier nicht möglich.</strong> Diese Seite darf in der aktuellen Umgebung (z. B. der Claude-Vorschau) keine Verbindung zu chess.com aufbauen. Auf einer selbst gehosteten CAISSA-Seite klappt der Abruf mit einem Klick.
      </div>
      <div className="small">So geht es trotzdem: Öffne einen Monat unten. Chess.com liefert dann eine PGN-Datei mit allen Partien dieses Monats. Lade die Datei hier hoch oder kopiere den Text in das Feld.</div>
      <div className="row">
        {monthlyPgnUrls(user, Math.min(months, 12)).map((m) => (
          <a key={m.url} className="btn sm" href={m.url} target="_blank" rel="noopener noreferrer">⇩ {m.label}</a>
        ))}
      </div>
      <label className="btn">PGN-Datei wählen
        <input type="file" accept=".pgn,text/plain,application/x-chess-pgn" multiple hidden onChange={(e) => onFiles([...e.target.files])} />
      </label>
      <textarea className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="… oder den PGN-Text hier einfügen" style={{ minHeight: 110 }} />
      <button className="btn primary" disabled={!text.trim()} onClick={() => importText(text)}>Eingefügte Partien importieren</button>
      {errors.length > 0 && <div className="notice bad small">{errors.slice(0, 5).map((e) => <div key={e}>{e}</div>)}</div>}
      {res && <AfterImport {...res} autoAnalyse={auto} />}
    </div>
  );
}

function PgnFile() {
  const [names, setNames] = useState('');
  const [auto, setAuto] = useState(true);
  const [res, setRes] = useState(null);
  const [errors, setErrors] = useState([]);
  async function onFiles(files) {
    let text = '';
    for (const f of files) text += (await f.text()) + '\n\n';
    const { games, errors } = parsePgnText(text, { source: 'pgn' });
    setErrors(errors);
    if (games.length) {
      if (names.trim()) settings.set((s) => ({ myNames: [...new Set([...s.myNames, ...names.split(',').map((x) => x.trim()).filter(Boolean)])] }));
      const r = await storeAndAnalyse(games, auto);
      setRes(r);
      toast(`${r.added} Partien importiert`, 'good');
    }
  }
  return (
    <div className="card stack-16">
      <h3>PGN-Datei hochladen</h3>
      <label className="field">Dein Spielername in den Partien (optional, für die Zuordnung)
        <input className="input" value={names} onChange={(e) => setNames(e.target.value)} placeholder="z. B. Max Mustermann" />
      </label>
      <label
        className="card"
        style={{ borderStyle: 'dashed', textAlign: 'center', cursor: 'pointer', padding: 40 }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); onFiles([...e.dataTransfer.files]); }}
      >
        <div style={{ fontSize: 40 }}>⇪</div>
        <div>PGN-Datei hierher ziehen oder <span className="gold">auswählen</span></div>
        <div className="small faint">Mehrere Partien pro Datei werden unterstützt</div>
        <input type="file" accept=".pgn,.txt,application/x-chess-pgn" multiple hidden onChange={(e) => onFiles([...e.target.files])} />
      </label>
      <label className="row small"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Automatisch analysieren</label>
      {errors.length > 0 && <div className="notice bad small">{errors.slice(0, 5).map((e) => <div key={e}>{e}</div>)}</div>}
      {res && <AfterImport {...res} autoAnalyse={auto} />}
    </div>
  );
}

function PgnPaste() {
  const [text, setText] = useState('');
  const [color, setColor] = useState('auto');
  const [auto, setAuto] = useState(true);
  const [res, setRes] = useState(null);
  const [errors, setErrors] = useState([]);
  async function go() {
    const { games, errors } = parsePgnText(text, { source: 'pgn' });
    setErrors(errors);
    if (!games.length) { if (!errors.length) setErrors(['Keine gültige Partie gefunden.']); return; }
    if (color !== 'auto') games.forEach((g) => { g.myColor = color; });
    const r = await storeAndAnalyse(games, auto);
    setRes(r);
    if (r.ids.length === 1 && r.added === 1) navigate(`/analyse/${encodeURIComponent(r.ids[0])}`);
  }
  return (
    <div className="card stack-16">
      <h3>PGN-Text einfügen</h3>
      <textarea className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder={'[Event "Vereinsmeisterschaft"]\n[White "Ich"]\n[Black "Gegner"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 ...'} />
      <div className="row">
        <label className="field" style={{ minWidth: 220 }}>Ich habe gespielt mit
          <select className="input" value={color} onChange={(e) => setColor(e.target.value)}>
            <option value="auto">automatisch (über Spielernamen)</option>
            <option value="w">Weiß</option>
            <option value="b">Schwarz</option>
          </select>
        </label>
        <div className="spacer" />
        <label className="row small"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Analysieren</label>
        <button className="btn primary" disabled={!text.trim()} onClick={go}>Importieren</button>
      </div>
      {errors.length > 0 && <div className="notice bad small">{errors.slice(0, 5).map((e) => <div key={e}>{e}</div>)}</div>}
      {res && <AfterImport {...res} autoAnalyse={auto} />}
    </div>
  );
}

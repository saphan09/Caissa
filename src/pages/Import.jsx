import { useState } from 'react';
import { fetchGames, fetchProfile, isNetworkError, monthlyPgnUrls } from '../lib/chesscom.js';
import { parsePgnText } from '../lib/pgn.js';
import { saveGames, allGames } from '../lib/db.js';
import { enqueue } from '../lib/analysisQueue.js';
import { settings, useStore } from '../lib/store.js';
import { toast, navigate } from '../components/ui.jsx';
import { PageHead, Segments, Figure } from '../components/layout.jsx';
import { FileUp, Download } from 'lucide-react';

export default function ImportPage() {
  const s = useStore(settings);
  const [tab, setTab] = useState('chesscom');
  return (
    <div className="stack-24" style={{ maxWidth: 720, margin: '0 auto' }}>
      <PageHead title="Partien holen" text="Stockfish analysiert neue Partien danach direkt auf deinem Gerät." />
      <Segments label="Quelle" items={[['chesscom', 'Chess.com'], ['file', 'PGN-Datei'], ['paste', 'PGN-Text']]} value={tab} onChange={setTab} />
      {tab === 'chesscom' && <ChessCom s={s} />}
      {tab === 'file' && <PgnFile />}
      {tab === 'paste' && <PgnPaste />}
    </div>
  );
}

function AfterImport({ added, total, ids, autoAnalyse }) {
  return (
    <div className="notice good stack">
      <strong>{added ? `${added} neue ${added === 1 ? 'Partie' : 'Partien'} gespeichert` : 'Alles schon da, keine neuen Partien'}</strong>
      <span>{total > added && added > 0 ? `${total - added} waren schon vorhanden. ` : ''}{autoAnalyse && added > 0 ? 'Die Analyse läuft im Hintergrund.' : ''}</span>
      <a className="btn sm" style={{ alignSelf: 'flex-start' }} href={ids?.length === 1 ? `#/analyse/${encodeURIComponent(ids[0])}` : '#/partien'}>{ids?.length === 1 ? 'Partie ansehen' : 'Zu deinen Partien'}</a>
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
    <div className="stack-24">
      <div className="card stack-16">
        <label className="field">Dein Name auf Chess.com
          <input className="input" autoCapitalize="none" autoCorrect="off" spellCheck="false" value={user} onChange={(e) => setUser(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && run()} />
        </label>
        <div className="filter-row" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <label className="field">Zeitraum
            <select className="input" value={months} onChange={(e) => setMonths(+e.target.value)}>
              {[1, 2, 3, 6, 12, 24].map((m) => <option key={m} value={m}>{m === 1 ? 'Letzter Monat' : `${m} Monate`}</option>)}
            </select>
          </label>
          <label className="field">Höchstens
            <select className="input" value={max} onChange={(e) => setMax(+e.target.value)}>
              {[25, 50, 100, 250, 500].map((m) => <option key={m} value={m}>{m} Partien</option>)}
            </select>
          </label>
        </div>
        <label className="check"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Die neuesten 20 gleich analysieren</label>
        <button className="btn primary big" disabled={busy || !user.trim()} onClick={run}>{busy ? prog || 'Verbinde mit Chess.com …' : 'Partien abrufen'}</button>
        {error && <div className="notice bad">{error}</div>}
        {result && <AfterImport {...result} autoAnalyse={auto} />}
        {blocked && <ManualChessCom user={user.trim()} months={months} auto={auto} />}
        <p className="muted small">Du brauchst kein Passwort. CAISSA liest nur, was auf Chess.com öffentlich sichtbar ist.</p>
      </div>
      {profile && (
        <div className="card stack-16">
          <div className="row" style={{ gap: 14 }}>
            {profile.profile.avatar && <img src={profile.profile.avatar} alt="" width="52" height="52" style={{ borderRadius: 10 }} />}
            <div><h3>{profile.profile.title ? `${profile.profile.title} ` : ''}{profile.profile.username}</h3><div className="muted small">{[profile.profile.name, profile.profile.league && `Liga ${profile.profile.league}`].filter(Boolean).join(', ')}</div></div>
          </div>
          <div className="figures">
            {[['chess_rapid', 'Rapid'], ['chess_blitz', 'Blitz'], ['chess_bullet', 'Bullet'], ['chess_daily', 'Täglich'], ['tactics', 'Taktik']].map(([k, l]) => {
              const v = profile.stats?.[k];
              const cur = v?.last?.rating ?? v?.highest?.rating;
              return cur ? <Figure key={k} value={cur} label={v.best ? `${l}, Bestwert ${v.best.rating}` : l} /> : null;
            })}
          </div>
        </div>
      )}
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
    <div className="notice stack-16">
      <div><strong>Chess.com ist gerade nicht erreichbar.</strong> Prüfe deine Internetverbindung und versuch es noch einmal.</div>
      <div>Es geht auch von Hand: Öffne unten einen Monat, dann bekommst du von Chess.com eine PGN-Datei. Wähle sie hier aus oder füge ihren Text ein.</div>
      <div className="row">
        {monthlyPgnUrls(user, Math.min(months, 12)).map((m) => (
          <a key={m.url} className="btn sm" href={m.url} target="_blank" rel="noopener noreferrer"><Download size={16} /> {m.label}</a>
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
      <label className="field">Dein Name in den Partien, falls er dort anders lautet
        <input className="input" value={names} onChange={(e) => setNames(e.target.value)} />
      </label>
      <label
        className="drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); onFiles([...e.dataTransfer.files]); }}
      >
        <FileUp size={32} aria-hidden="true" />
        <strong>PGN-Datei auswählen</strong>
        <span className="muted small">Eine Datei darf viele Partien enthalten</span>
        <input type="file" accept=".pgn,.txt,application/x-chess-pgn" multiple hidden onChange={(e) => onFiles([...e.target.files])} />
      </label>
      <label className="check"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Gleich analysieren</label>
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
      <textarea className="input" aria-label="PGN-Text" value={text} onChange={(e) => setText(e.target.value)} placeholder={'[Event "Vereinsmeisterschaft"]\n[White "Ich"]\n[Black "Gegner"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 ...'} />
      <label className="field">Du hast gespielt mit
        <select className="input" value={color} onChange={(e) => setColor(e.target.value)}>
          <option value="auto">Am Namen erkennen</option><option value="w">Weiß</option><option value="b">Schwarz</option>
        </select>
      </label>
      <label className="check"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Gleich analysieren</label>
      <button className="btn primary big" disabled={!text.trim()} onClick={go}>Importieren</button>
      {errors.length > 0 && <div className="notice bad small">{errors.slice(0, 5).map((e) => <div key={e}>{e}</div>)}</div>}
      {res && <AfterImport {...res} autoAnalyse={auto} />}
    </div>
  );
}

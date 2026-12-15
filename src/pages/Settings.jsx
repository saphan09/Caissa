import { useState } from 'react';
import { settings, progress, designs, useStore } from '../lib/store.js';
import { allGames, clearGames, saveGames } from '../lib/db.js';
import { downloadText, exportPgn } from '../lib/pgn.js';
import { toast, askConfirm } from '../components/ui.jsx';

export default function SettingsPage() {
  const s = useStore(settings);
  const p = useStore(progress);
  const [names, setNames] = useState(s.myNames.join(', '));

  async function backup() {
    const games = await allGames();
    downloadText(`caissa-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ app: 'CAISSA', version: 1, settings: settings.get(), progress: progress.get(), designs: designs.get(), games }), 'application/json');
  }
  async function restore(file) {
    try {
      const data = JSON.parse(await file.text());
      if (data.app !== 'CAISSA') throw new Error('Keine CAISSA-Sicherung');
      settings.set(data.settings || {});
      progress.set(data.progress || {});
      if (data.designs) designs.set(data.designs);
      const n = await saveGames(data.games || []);
      toast(`Sicherung geladen (${n} Partien)`, 'good');
    } catch (e) { toast(`Fehler: ${e.message}`, 'bad'); }
  }

  return (
    <div className="grid g2" style={{ alignItems: 'start' }}>
      <div className="stack-16">
        <div className="card stack-16">
          <h3>Profil</h3>
          <label className="field">Anzeigename<input className="input" value={s.displayName} onChange={(e) => settings.set({ displayName: e.target.value })} /></label>
          <label className="field">Meine Spielernamen in PGN-Dateien (kommagetrennt)
            <input className="input" value={names} onChange={(e) => setNames(e.target.value)} onBlur={() => settings.set({ myNames: names.split(',').map((x) => x.trim()).filter(Boolean) })} placeholder="z. B. Max Mustermann, max_m" />
          </label>
          <label className="field">Chess.com-Benutzername<input className="input" value={s.chesscomUser} onChange={(e) => settings.set({ chesscomUser: e.target.value })} /></label>
          <label className="field">Taktik-Tagesziel
            <select className="input" value={p.dailyGoal} onChange={(e) => progress.set({ dailyGoal: +e.target.value })}>{[3, 5, 10, 15, 20, 30].map((n) => <option key={n} value={n}>{n} Aufgaben</option>)}</select>
          </label>
        </div>
        <div className="card stack-16">
          <h3>Engine</h3>
          <label className="field">Analysetiefe für Partieanalysen: {s.analysisDepth}
            <input type="range" min="8" max="22" value={s.analysisDepth} onChange={(e) => settings.set({ analysisDepth: +e.target.value })} />
          </label>
          <div className="small muted">Tiefe 12–14 analysiert eine Partie in ca. 1–2 Minuten, Tiefe 18+ ist genauer, aber deutlich langsamer. Die Engine läuft vollständig lokal in deinem Browser (Stockfish 19 Lite, WebAssembly).</div>
          <label className="field">Engine-Varianten im Analysebrett: {s.engineLines}
            <input type="range" min="1" max="5" value={s.engineLines} onChange={(e) => settings.set({ engineLines: +e.target.value })} />
          </label>
        </div>
      </div>
      <div className="stack-16">
        <div className="card stack-16">
          <h3>Daten & Sicherung</h3>
          <p className="small muted" style={{ margin: 0 }}>Alle Partien, Analysen und Trainingsfortschritte werden lokal in deinem Browser gespeichert (IndexedDB / localStorage). Es gibt kein Konto und keinen Server. Sichere deine Daten regelmäßig, um sie auf ein anderes Gerät zu übertragen.</p>
          <div className="row">
            <button className="btn" onClick={backup}>⇩ Sicherung herunterladen</button>
            <label className="btn">⇪ Sicherung laden<input type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files[0] && restore(e.target.files[0])} /></label>
            <button className="btn" onClick={async () => downloadText('caissa-alle-partien.pgn', (await allGames()).map((g) => exportPgn(g)).join('\n\n'))}>⇩ Alle Partien als PGN</button>
          </div>
          <div className="hr" />
          <div className="row">
            <button className="btn danger" onClick={async () => { if (await askConfirm('Alle Partien löschen? Das kann nicht rückgängig gemacht werden.', 'Alle löschen')) { await clearGames(); toast('Alle Partien gelöscht'); } }}>Alle Partien löschen</button>
            <button className="btn danger" onClick={async () => { if (await askConfirm('Trainingsfortschritt zurücksetzen?', 'Zurücksetzen')) { progress.reset(); toast('Fortschritt zurückgesetzt'); } }}>Fortschritt zurücksetzen</button>
          </div>
        </div>
        <div className="card stack">
          <h3>Über CAISSA & Lizenzen</h3>
          <div className="small muted">CAISSA ist ein eigenständiges Projekt. Verwendete Open-Source-Komponenten:</div>
          <ul className="small" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.8 }}>
            <li><strong>Stockfish 19</strong> (stockfish.js von Nathan Rugg) – GPL-3.0</li>
            <li><strong>Chessground</strong> (Lichess) – GPL-3.0 · Vektorfiguren „cburnett“ – GPL-2.0+</li>
            <li><strong>chess.js</strong> – BSD-2-Clause</li>
            <li><strong>React</strong> – MIT · <strong>idb-keyval</strong> – Apache-2.0</li>
            <li>Schriften: Inter, Playfair Display, Cinzel Decorative, JetBrains Mono – SIL Open Font License</li>
            <li>Chess.com Published-Data API – öffentliche Schnittstelle, kein Schlüssel nötig</li>
          </ul>
          <div className="tiny faint">Wegen der GPL-Komponenten steht CAISSA selbst unter GPL-3.0. Fotofiguren und Bretter stammen aus deinen eigenen Designvorlagen.</div>
        </div>
      </div>
    </div>
  );
}

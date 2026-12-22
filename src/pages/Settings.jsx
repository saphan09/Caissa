import { useState } from 'react';
import { settings, progress, designs, useStore, dayKey } from '../lib/store.js';
import { allGames, clearGames, saveGames } from '../lib/db.js';
import { downloadText, exportPgn } from '../lib/pgn.js';
import { toast, askConfirm, Switch } from '../components/ui.jsx';
import { Section, Segments } from '../components/layout.jsx';
import { Download, Upload, Share } from 'lucide-react';

export default function SettingsPage() {
  const s = useStore(settings);
  const p = useStore(progress);
  const [names, setNames] = useState(s.myNames.join(', '));

  async function backup() {
    const games = await allGames();
    downloadText(`caissa-backup-${dayKey()}.json`, JSON.stringify({ app: 'CAISSA', version: 1, settings: settings.get(), progress: progress.get(), designs: designs.get(), games }), 'application/json');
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
      <div className="stack-24">
        <Section title="Du">
          <div className="card stack-16">
            <label className="field">Dein Name in der App<input className="input" value={s.displayName} onChange={(e) => settings.set({ displayName: e.target.value })} /></label>
            <label className="field">Dein Name auf Chess.com<input className="input" autoCapitalize="none" autoCorrect="off" value={s.chesscomUser} onChange={(e) => settings.set({ chesscomUser: e.target.value })} /></label>
            <label className="field">Weitere Namen in deinen Partien, mit Komma getrennt
              <input className="input" value={names} onChange={(e) => setNames(e.target.value)} onBlur={() => settings.set({ myNames: names.split(',').map((x) => x.trim()).filter(Boolean) })} />
            </label>
            <label className="field">Tagesziel Taktik
              <select className="input" value={p.dailyGoal} onChange={(e) => progress.set({ dailyGoal: +e.target.value })}>{[3, 5, 10, 15, 20, 30].map((n) => <option key={n} value={n}>{n} Aufgaben</option>)}</select>
            </label>
          </div>
        </Section>
        <Section title="Brett">
          <div className="card">
            <div className="toggle"><span>Ton beim Ziehen</span><Switch label="Ton" on={s.sound} onChange={(v) => settings.set({ sound: v })} /></div>
            <div className="toggle"><span>Mögliche Züge anzeigen</span><Switch label="Mögliche Züge anzeigen" on={s.showLegal} onChange={(v) => settings.set({ showLegal: v })} /></div>
            <div className="toggle" style={{ flexWrap: 'wrap', padding: '10px 0' }}><span>Schreibweise der Züge</span><Segments label="Notation" items={[['de', 'Sf3'], ['en', 'Nf3'], ['fig', '♘f3']]} value={s.notation} onChange={(k) => settings.set({ notation: k })} /></div>
            <label className="field" style={{ paddingTop: 12 }}>Tempo der Figuren: {s.animation ? `${s.animation} ms` : 'ohne Animation'}<input type="range" min="0" max="500" step="20" value={s.animation} onChange={(e) => settings.set({ animation: +e.target.value })} /></label>
          </div>
        </Section>
        <Section title="Stockfish">
          <div className="card stack-16">
            <label className="field">Analysetiefe: {s.analysisDepth}
              <input type="range" min="8" max="22" value={s.analysisDepth} onChange={(e) => settings.set({ analysisDepth: +e.target.value })} />
              <span className="muted small" style={{ fontWeight: 400 }}>Mehr Tiefe ist genauer, dauert aber länger. 12 bis 14 ist ein guter Mittelwert.</span>
            </label>
            <label className="field">Varianten im Analysebrett: {s.engineLines}
              <input type="range" min="1" max="5" value={s.engineLines} onChange={(e) => settings.set({ engineLines: +e.target.value })} />
            </label>
          </div>
        </Section>
      </div>
      <div className="stack-24">
        <Section title="Deine Daten">
          <div className="card stack-16">
            <p className="muted">Partien, Analysen und Fortschritt liegen nur in diesem Browser. Mit einer Sicherung nimmst du sie auf ein anderes Gerät mit.</p>
            <button className="btn primary" onClick={backup}><Download size={19} /> Sicherung speichern</button>
            <label className="btn"><Upload size={19} /> Sicherung laden<input type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files[0] && restore(e.target.files[0])} /></label>
            <button className="btn" onClick={async () => downloadText('caissa-alle-partien.pgn', (await allGames()).map((g) => exportPgn(g)).join('\n\n'))}><Share size={18} /> Alle Partien als PGN</button>
          </div>
        </Section>
        <Section title="Zurücksetzen">
          <div className="card stack">
            <button className="btn danger" onClick={async () => { if (await askConfirm('Alle Partien löschen? Das lässt sich nicht rückgängig machen.', 'Alle löschen')) { await clearGames(); toast('Alle Partien gelöscht'); } }}>Alle Partien löschen</button>
            <button className="btn danger" onClick={async () => { if (await askConfirm('Gesamten Trainingsfortschritt zurücksetzen? Das lässt sich nicht rückgängig machen.', 'Zurücksetzen')) { progress.reset(); toast('Fortschritt zurückgesetzt'); } }}>Fortschritt zurücksetzen</button>
          </div>
        </Section>
        <Section title="Lizenzen">
          <div className="card prose small muted">
            <p>CAISSA steht wegen Stockfish und Chessground unter der GPL-3.0.</p>
            <ul>
              <li>Stockfish 19 (stockfish.js von Nathan Rugg): GPL-3.0</li>
              <li>Chessground (Lichess): GPL-3.0, Figuren „cburnett“: GPL-2.0+</li>
              <li>Maestro, Cardinal, Staunty: CC BY-NC-SA 4.0. Merida: GPL-2.0+. Chessnut: Apache-2.0</li>
              <li>chess.js: BSD-2-Clause. React: MIT. idb-keyval: Apache-2.0. Lucide-Symbole: ISC</li>
              <li>Schriften Rubik und JetBrains Mono: SIL Open Font License</li>
              <li>Fotofiguren und Holzbretter stammen aus deinen eigenen Vorlagen.</li>
            </ul>
          </div>
        </Section>
      </div>
    </div>
  );
}

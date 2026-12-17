import { useState } from 'react';
import Board, { pieceUrl } from '../components/Board.jsx';
import { Switch, toast } from '../components/ui.jsx';
import { settings, designs, DESIGN_KEYS, useStore } from '../lib/store.js';
import { soundForMove } from '../lib/sound.js';

export const BOARDS = [
  { id: 'wood', name: 'Luxury Wood', img: 'boards/wood.jpg' },
  { id: 'lightwood', name: 'Classic Tournament Wood', img: 'boards/lightwood.jpg' },
  { id: 'marble', name: 'Elegant Marble', img: 'boards/marble.jpg' },
  { id: 'midnight', name: 'Midnight', img: 'boards/midnight.jpg' },
  { id: 'minimal', name: 'Minimalist', img: 'boards/minimal.jpg' },
  { id: 'green', name: 'Grün', css: 'conic-gradient(#779556 25%, #ebecd0 0 50%, #779556 0 75%, #ebecd0 0) 0 0/50% 50%' },
  { id: 'brown', name: 'Braun klassisch', css: 'conic-gradient(#b58863 25%, #f0d9b5 0 50%, #b58863 0 75%, #f0d9b5 0) 0 0/50% 50%' },
  { id: 'mahogany', name: 'Mahagoni Turnier', img: 'boards/mahogany.jpg' },
  { id: 'ice', name: 'Eismeer', img: 'boards/ice.jpg' },
  { id: 'blue', name: 'Blaugrau', css: 'conic-gradient(#8ca2ad 25%, #dee3e6 0 50%, #8ca2ad 0 75%, #dee3e6 0) 0 0/50% 50%' },
  { id: 'night', name: 'Nachtblau', css: 'conic-gradient(#2b3443 25%, #6e7a8c 0 50%, #2b3443 0 75%, #6e7a8c 0) 0 0/50% 50%' },
  { id: 'purple', name: 'Lila', css: 'conic-gradient(#8a7cc4 25%, #efeff3 0 50%, #8a7cc4 0 75%, #efeff3 0) 0 0/50% 50%' },
  { id: 'bit8', name: '8-Bit Grün', css: 'conic-gradient(#6aa045 25%, #f3f3f3 0 50%, #6aa045 0 75%, #f3f3f3 0) 0 0/50% 50%' },
  { id: 'gold', name: 'Gold & Creme', css: 'conic-gradient(#cfa862 25%, #fbf8e6 0 50%, #cfa862 0 75%, #fbf8e6 0) 0 0/50% 50%' },
  { id: 'coral', name: 'Koralle', css: 'conic-gradient(#c0594a 25%, #f3dcc6 0 50%, #c0594a 0 75%, #f3dcc6 0) 0 0/50% 50%' },
  { id: 'tournament', name: 'Turnier Grün', css: 'conic-gradient(#769656 25%, #eeeed2 0 50%, #769656 0 75%, #eeeed2 0) 0 0/50% 50%' },
  { id: 'neon', name: 'Cyber Neon', css: 'conic-gradient(#0b0420 25%, #251255 0 50%, #0b0420 0 75%, #251255 0) 0 0/50% 50%' },
];
export const PIECES = [
  { id: 'wood', name: 'Classic Staunton (Holz)', photo: true },
  { id: 'goldsilver', name: 'Luxury Gold & Silber', photo: true },
  { id: 'marble', name: 'Elegant Marble', photo: true },
  { id: 'minimal', name: 'Modern Minimalist', photo: true },
  { id: 'collector', name: 'Premium Collector', photo: true },
  { id: 'maestro', name: 'Neo (Maestro)', svg: true },
  { id: 'merida', name: 'Merida', svg: true },
  { id: 'cardinal', name: 'Cardinal', svg: true },
  { id: 'staunty', name: 'Staunty', svg: true },
  { id: 'chessnut', name: 'Chessnut', svg: true },
  { id: 'classic', name: 'Klassisch 2D (Vektor)', photo: false },
  { id: 'cyber', name: 'Futuristic Cyber', photo: false },
];
export const UI_THEMES = [
  { id: 'graphite', name: 'Graphit (App-Look)', colors: ['#161616', '#262626', '#F5B82E', '#1FC48A'] },
  { id: 'midnight', name: 'Midnight Dark', colors: ['#0B0F17', '#1C2533', '#D4AF37', '#38BDF8'] },
  { id: 'obsidian', name: 'Eclipse Obsidian', colors: ['#050507', '#14141a', '#c9a227', '#a78bfa'] },
  { id: 'ivory', name: 'Classic Ivory (hell)', colors: ['#f6f2e9', '#ffffff', '#a8841c', '#0f8a83'] },
  { id: 'emerald', name: 'Emerald Club', colors: ['#06140f', '#102a21', '#d4af37', '#34d399'] },
  { id: 'neon', name: 'Cyberpunk Neon', colors: ['#07040f', '#160e2c', '#facc15', '#22d3ee'] },
];

const PREVIEW = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';

export default function Customizer() {
  const s = useStore(settings);
  const [fen, setFen] = useState(PREVIEW);
  return (
    <div className="board-layout">
      <div className="board-col">
        <Board fen={fen} onMove={(m) => { soundForMove(m); setFen(m.after); return true; }} movable="both" shapes={[{ orig: 'f3', dest: 'g5', brush: 'green' }]} />
        <div className="row" style={{ justifyContent: 'center' }}>
          <button className="btn sm" onClick={() => setFen(PREVIEW)}>↺ Vorschau zurücksetzen</button>
          <span className="small faint">Echtzeit-Vorschau: ziehe ruhig Figuren.</span>
        </div>
      </div>
      <div className="stack-16">
        <MyDesigns s={s} />
        <div className="card stack">
          <h3>Schachbrett</h3>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: 10 }}>
            {BOARDS.map((b) => (
              <button key={b.id} className={`swatch ${s.board === b.id ? 'active' : ''}`} onClick={() => settings.set({ board: b.id })}>
                <div style={{ aspectRatio: '1.6', background: b.img ? `url(./assets/${b.img}) center/cover` : b.css }} />
                <div className="sw-label">{b.name}</div>
              </button>
            ))}
          </div>
        </div>
        <div className="card stack">
          <h3>Figurensatz</h3>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: 10 }}>
            {PIECES.map((p) => (
              <button key={p.id} className={`swatch ${s.pieces === p.id ? 'active' : ''}`} onClick={() => settings.set({ pieces: p.id })}>
                <div style={{ display: 'flex', justifyContent: 'center', gap: 2, padding: '8px 4px', background: 'var(--card-hover)' }}>
                  {p.photo || p.svg ? ['wK', 'wN', 'bQ'].map((k) => <img key={k} src={p.svg ? `./assets/pieces-svg/${p.id}/${k}.svg` : pieceUrl(p.id, k[0], k[1].toLowerCase())} alt="" style={{ width: 30, height: 30 }} />) : <span style={{ fontSize: 26, filter: p.id === 'cyber' ? 'drop-shadow(0 0 4px #22d3ee)' : undefined }}>♔♘♛</span>}
                </div>
                <div className="sw-label">{p.name}</div>
              </button>
            ))}
          </div>
        </div>
        <div className="card stack">
          <h3>Oberfläche</h3>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 10 }}>
            {UI_THEMES.map((t) => (
              <button key={t.id} className={`swatch ${s.uiTheme === t.id ? 'active' : ''}`} onClick={() => settings.set({ uiTheme: t.id, ...(t.id !== 'ivory' ? { lastDarkTheme: t.id } : {}) })}>
                <div style={{ display: 'flex', height: 36 }}>{t.colors.map((c) => <div key={c} style={{ flex: 1, background: c }} />)}</div>
                <div className="sw-label">{t.name}</div>
              </button>
            ))}
          </div>
        </div>
        <div className="card">
          <h3>Optionen</h3>
          <div className="toggle"><span>Leichter Schatten unter den Figuren</span><Switch on={s.pieceShadow} onChange={(v) => settings.set({ pieceShadow: v })} /></div>
          <div className="toggle"><span>Koordinaten</span>
            <div className="tabs">{[['outside', 'An (auf dem Rahmen)'], ['none', 'Aus']].map(([k, l]) => <button key={k} className={`tab ${s.coords === k ? 'active' : ''}`} onClick={() => settings.set({ coords: k })}>{l}</button>)}</div>
          </div>
          <div className="toggle"><span>Sound</span><Switch on={s.sound} onChange={(v) => settings.set({ sound: v })} /></div>
          <div className="toggle"><span>Legale Züge anzeigen</span><Switch on={s.showLegal} onChange={(v) => settings.set({ showLegal: v })} /></div>
          <div className="toggle"><span>Notation</span>
            <div className="tabs">{[['de', 'Deutsch (S, L, T, D)'], ['en', 'Englisch'], ['fig', 'Figurinen']].map(([k, l]) => <button key={k} className={`tab ${s.notation === k ? 'active' : ''}`} onClick={() => settings.set({ notation: k })}>{l}</button>)}</div>
          </div>
          <div className="toggle" style={{ borderBottom: 0 }}><span>Animationsdauer: {s.animation} ms</span><input type="range" min="0" max="500" step="20" value={s.animation} style={{ maxWidth: 200 }} onChange={(e) => settings.set({ animation: +e.target.value })} /></div>
        </div>
      </div>
    </div>
  );
}

const nameOf = (list, id) => list.find((x) => x.id === id)?.name || id;

/** "Meine Designs": save the current board + pieces + surface as a named design and re-apply it later. */
function MyDesigns({ s }) {
  const d = useStore(designs);
  const [name, setName] = useState('');
  const save = () => {
    const n = name.trim() || `Design ${d.list.length + 1}`;
    const entry = { id: Date.now().toString(36), name: n };
    DESIGN_KEYS.forEach((k) => { entry[k] = s[k]; });
    designs.set({ list: [...d.list.filter((x) => x.name !== n), entry] });
    setName('');
    toast(`„${n}“ gespeichert`, 'good');
  };
  const apply = (x) => {
    const patch = {};
    DESIGN_KEYS.forEach((k) => { if (x[k] !== undefined) patch[k] = x[k]; });
    settings.set(patch);
    toast(`„${x.name}“ aktiviert`, 'good');
  };
  const isActive = (x) => DESIGN_KEYS.every((k) => x[k] === undefined || x[k] === s[k]);
  return (
    <div className="card stack">
      <div className="row between">
        <h3>Meine Designs</h3>
        <span className="tiny faint">Jede Auswahl wird sofort auf diesem Gerät gespeichert.</span>
      </div>
      <div className="row" style={{ gap: 8 }}>
        <input className="input" style={{ flex: 1, minWidth: 160 }} value={name} onChange={(e) => setName(e.target.value)} placeholder="Name, z. B. Turnier-Look" onKeyDown={(e) => e.key === 'Enter' && save()} />
        <button className="btn primary" onClick={save}>Aktuelles Design speichern</button>
      </div>
      {d.list.length === 0 ? (
        <div className="small muted">Noch keine gespeicherten Designs. Stell Brett, Figuren und Oberfläche ein und speichere die Kombination hier.</div>
      ) : (
        <div className="stack" style={{ gap: 8 }}>
          {d.list.map((x) => (
            <div key={x.id} className={`design-row ${isActive(x) ? 'active' : ''}`}>
              <div style={{ minWidth: 0 }}>
                <strong>{x.name}</strong>
                <div className="tiny faint">{nameOf(BOARDS, x.board)} · {nameOf(PIECES, x.pieces)} · {nameOf(UI_THEMES, x.uiTheme)}</div>
              </div>
              <div className="row" style={{ gap: 6 }}>
                {isActive(x) ? <span className="badge teal">aktiv</span> : <button className="btn sm" onClick={() => apply(x)}>Anwenden</button>}
                <button className="btn sm ghost danger" onClick={() => designs.set({ list: d.list.filter((y) => y.id !== x.id) })} title="Design löschen">✕</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

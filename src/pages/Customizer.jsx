import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import Board from '../components/Board.jsx';
import { BOARDS, PIECES, UI_THEMES, boardById, pieceUrl } from '../data/looks.js';
import { Stage, Segments } from '../components/layout.jsx';
import { Switch, toast, askConfirm } from '../components/ui.jsx';
import { settings, designs, DESIGN_KEYS, useStore } from '../lib/store.js';
import { soundForMove } from '../lib/sound.js';

const PREVIEW = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';

export default function Customizer() {
  const s = useStore(settings);
  const [fen, setFen] = useState(PREVIEW);
  const [tab, setTab] = useState('board');
  const cur = boardById(s.board);
  return (
    <Stage board={<Board fen={fen} onMove={(m) => { soundForMove(m); setFen(m.after); return true; }} movable="both" />}>
      <div className="design-tabs"><Segments label="Was möchtest du ändern?" items={[['board', 'Brett'], ['pieces', 'Figuren'], ['theme', 'Farben'], ['mine', 'Meine Designs']]} value={tab} onChange={setTab} /></div>
      {tab === 'board' && <>
        <div className="swatches">
          {BOARDS.map((b) => (
            <button key={b.id} className={`swatch ${s.board === b.id ? 'active' : ''}`} aria-pressed={s.board === b.id} onClick={() => settings.set({ board: b.id })}>
              <div className="sw-art" style={{ background: b.img ? `url(./assets/${b.img}) 0 0/200%` : `conic-gradient(${b.dark} 25%, ${b.light} 0 50%, ${b.dark} 0 75%, ${b.light} 0) 0 0/62px 62px` }} />
              <div className="sw-label">{b.name}</div>
            </button>
          ))}
        </div>
        <div className="card"><div className="toggle"><span>Zahlen und Buchstaben am Rand</span><Switch label="Koordinaten" on={s.coords !== 'none'} onChange={(v) => settings.set({ coords: v ? 'outside' : 'none' })} /></div></div>
      </>}
      {tab === 'pieces' && <>
        <div className="swatches">
          {PIECES.map((p) => (
            <button key={p.id} className={`swatch ${s.pieces === p.id ? 'active' : ''}`} aria-pressed={s.pieces === p.id} onClick={() => settings.set({ pieces: p.id })}>
              <div className={`sw-art ${p.kind === 'css' ? `pieces-${p.id}` : ''}`} style={{ background: `linear-gradient(90deg, ${cur.dark} 50%, ${cur.light} 0)` }}>
                {p.kind === 'css'
                  ? <div className="cg-wrap sw-css"><piece class="white knight" /><piece class="black queen" /></div>
                  : ['wN', 'bQ'].map((k) => <img key={k} src={pieceUrl(p.id, k[0], k[1])} alt="" />)}
              </div>
              <div className="sw-label">{p.name}</div>
            </button>
          ))}
        </div>
        <div className="card"><div className="toggle"><span>Leichter Schatten unter Fotofiguren</span><Switch label="Schatten" on={s.pieceShadow} onChange={(v) => settings.set({ pieceShadow: v })} /></div></div>
      </>}
      {tab === 'theme' && (
        <div className="swatches">
          {UI_THEMES.map((t) => (
            <button key={t.id} className={`swatch ${s.uiTheme === t.id ? 'active' : ''}`} aria-pressed={s.uiTheme === t.id} onClick={() => settings.set({ uiTheme: t.id, ...(t.id !== 'ivory' ? { lastDarkTheme: t.id } : {}) })}>
              <div className="sw-art" style={{ alignItems: 'stretch' }}>{t.colors.map((c) => <div key={c} style={{ flex: 1, background: c }} />)}</div>
              <div className="sw-label">{t.name}</div>
            </button>
          ))}
        </div>
      )}
      {tab === 'mine' && <MyDesigns s={s} />}
      {fen !== PREVIEW && <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setFen(PREVIEW)}>Vorschau zurücksetzen</button>}
    </Stage>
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
    <div className="stack-16">
      <p className="muted">Speichere Brett, Figuren und Farben zusammen unter einem Namen, um später dazwischen zu wechseln.</p>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <input className="input" aria-label="Name des Designs" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name, z. B. Turnier-Look" onKeyDown={(e) => e.key === 'Enter' && save()} />
        <button className="btn primary" onClick={save}>Speichern</button>
      </div>
      {d.list.map((x) => (
        <div key={x.id} className={`design-row ${isActive(x) ? 'active' : ''}`}>
          <div style={{ minWidth: 0 }}>
            <strong>{x.name}</strong>
            <div className="muted small">{nameOf(BOARDS, x.board)}, {nameOf(PIECES, x.pieces)}, {nameOf(UI_THEMES, x.uiTheme)}</div>
          </div>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            {isActive(x) ? <span className="badge gold">Aktiv</span> : <button className="btn sm" onClick={() => apply(x)}>Anwenden</button>}
            <button className="icon-btn" aria-label={`${x.name} löschen`} onClick={async () => { if (await askConfirm(`Design „${x.name}“ löschen?`, 'Löschen')) designs.set({ list: d.list.filter((y) => y.id !== x.id) }); }}><Trash2 size={19} /></button>
          </div>
        </div>
      ))}
    </div>
  );
}

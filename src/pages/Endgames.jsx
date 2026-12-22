import { Check } from 'lucide-react';
import { ENDGAMES, endgameSolved } from '../data/endgames.js';
import { progress, useStore } from '../lib/store.js';
import { MiniBoard } from '../components/ui.jsx';
import { PageHead, Section } from '../components/layout.jsx';

export default function Endgames() {
  const history = useStore(progress, (p) => p.playHistory);
  const types = [...new Set(ENDGAMES.map((e) => e.type))];
  return (
    <div className="stack-24">
      <PageHead title="Endspiele" text="Spiele die wichtigsten Grundstellungen gegen Stockfish in voller Stärke, bis du sie sicher beherrschst." />
      {types.map((type) => (
        <Section key={type} title={type}>
          <div className="board-cards three">
            {ENDGAMES.filter((e) => e.type === type).map((e) => {
              const tries = history.filter((h) => h.endgame === e.id);
              const ok = tries.some((h) => endgameSolved(e.id, h.score));
              return (
                <a key={e.id} className="board-card" href={`#/spielen?endspiel=${e.id}`}>
                  <MiniBoard fen={e.fen} orientation={e.color === 'w' ? 'white' : 'black'} />
                  <div>
                    <h3>{e.name}</h3><p>{e.goal}</p>
                    {tries.length > 0 && <div className="foot">{ok ? <span className="row good-text"><Check size={16} /> Geschafft</span> : <span>{tries.length} {tries.length === 1 ? 'Versuch' : 'Versuche'}</span>}</div>}
                  </div>
                </a>
              );
            })}
          </div>
        </Section>
      ))}
    </div>
  );
}

// Interactive line trainer: the learner plays their side's moves, the opponent's replies are played automatically.
import { useEffect, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Lightbulb, RotateCcw } from 'lucide-react';
import Board from './Board.jsx';
import { Stage } from './layout.jsx';
import { fmtSan, fmtLine } from '../lib/notation.js';
import { soundForMove, playSound } from '../lib/sound.js';
import { describeMove } from '../lib/explain.js';
import { settings, useStore } from '../lib/store.js';

export default function LinePlayer({ moves, side, mode = 'learn', onComplete, title, autoStart = true, orientation: orientProp, head, footer }) {
  useStore(settings, (s) => s.notation);
  const [ply, setPly] = useState(0);
  const [errors, setErrors] = useState(0);
  const [wrongHere, setWrongHere] = useState(0);
  const [feedback, setFeedback] = useState(null); // {kind, text}
  const [done, setDone] = useState(false);
  const completed = useRef(false);
  const orientation = orientProp || (side === 'b' ? 'black' : 'white');

  const c = new Chess();
  const hist = [];
  for (let i = 0; i < ply; i++) hist.push(c.move(moves[i][0]));
  const fen = c.fen();
  const lastMove = ply ? [hist[ply - 1].from, hist[ply - 1].to] : undefined;
  const expected = moves[ply];
  const learnerTurn = mode !== 'watch' && !done && c.turn() === side && ply < moves.length;

  // reset when the line changes
  useEffect(() => { setPly(0); setErrors(0); setWrongHere(0); setFeedback(null); setDone(false); completed.current = false; }, [moves]);

  // auto-play opponent moves (and the first moves if the learner is Black)
  useEffect(() => {
    if (mode === 'watch' || done || !autoStart) return undefined;
    if (ply >= moves.length) {
      setDone(true);
      if (!completed.current) { completed.current = true; playSound('success'); onComplete?.(errors); }
      return undefined;
    }
    if (c.turn() !== side) {
      const t = setTimeout(() => {
        const cc = new Chess(fen);
        const m = cc.move(moves[ply][0]);
        soundForMove(m);
        setPly(ply + 1);
      }, ply === 0 ? 350 : 650);
      return () => clearTimeout(t);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ply, mode, done, moves]);

  function onMove(m) {
    if (!learnerTurn) return false;
    if (m.san === expected[0]) {
      soundForMove(m);
      setFeedback({ kind: 'good', text: expected[1] ? `${fmtSan(m.san)} ist richtig. ${expected[1]}` : `${fmtSan(m.san)} ist richtig.` });
      setWrongHere(0);
      setPly(ply + 1);
      return true;
    }
    playSound('error');
    setErrors((e) => e + 1);
    const w = wrongHere + 1;
    setWrongHere(w);
    const exp = new Chess(fen).move(expected[0]);
    let hint;
    if (w === 1) hint = `${fmtSan(m.san)} ist hier nicht der Theoriezug. ${describeWrong(fen, m)} Versuch es noch einmal!`;
    else if (w === 2) hint = `Tipp: Ziehe mit ${pieceName(exp.piece)} von ${exp.from}. ${expected[1] || ''}`;
    else hint = `Der richtige Zug ist ${fmtSan(exp.san)}. ${expected[1] || describeMove(fen, exp.san)}`;
    setFeedback({ kind: 'bad', text: hint });
    return false;
  }

  const shapes = [];
  if (learnerTurn && wrongHere >= 3) {
    const exp = new Chess(fen).move(expected[0]);
    shapes.push({ orig: exp.from, dest: exp.to, brush: 'green' });
  }
  if (mode === 'watch' && ply < moves.length) {
    const nx = new Chess(fen).move(moves[ply][0]);
    shapes.push({ orig: nx.from, dest: nx.to, brush: 'paleBlue' });
  }

  const comment = ply > 0 ? moves[ply - 1][1] : null;

  const watch = mode === 'watch';
  const restart = () => { setPly(0); setErrors(0); setWrongHere(0); setDone(false); setFeedback(null); completed.current = false; };
  const forward = () => { if (ply < moves.length) { soundForMove(new Chess(fen).move(moves[ply][0])); setPly(ply + 1); } };
  const said = comment || (ply > 0 ? `${describeMove(before(moves, ply - 1), moves[ply - 1][0])}.` : 'Tippe auf „Weiter“, um die Züge durchzugehen.');

  return (
    <Stage
      bars={watch ? 56 : 0}
      board={<>
        <Board fen={fen} orientation={orientation} lastMove={lastMove} onMove={onMove} movable={learnerTurn ? (side === 'w' ? 'white' : 'black') : 'none'} shapes={shapes} />
        {watch && (
          <div className="stage-controls line-controls">
            <button className="btn" aria-label="Zum Anfang" disabled={!ply} onClick={() => setPly(0)}><ChevronFirst size={22} /></button>
            <button className="btn" aria-label="Zug zurück" disabled={!ply} onClick={() => setPly(ply - 1)}><ChevronLeft size={22} /></button>
            <button className="btn active" disabled={ply >= moves.length} onClick={forward}>Weiter <ChevronRight size={20} /></button>
            <button className="btn" aria-label="Zum Ende" disabled={ply >= moves.length} onClick={() => setPly(moves.length)}><ChevronLast size={22} /></button>
          </div>
        )}
      </>}
      controls={footer}
    >
      {watch && <div className="notice" role="status">{ply > 0 && <strong>{fmtLine([moves[ply - 1][0]], ply - 1)} </strong>}{said}</div>}
      {!watch && !done && !feedback && <div className="notice">{learnerTurn ? `Du bist mit ${side === 'w' ? 'Weiß' : 'Schwarz'} am Zug. Welcher Zug gehört hierher?` : 'Der Gegner zieht …'}</div>}
      {!watch && !done && feedback && <div className={`notice ${feedback.kind === 'good' ? 'good' : 'bad'}`} role="status">{feedback.text}</div>}
      {!watch && done && (
        <div className="notice good stack">
          <strong>Variante abgeschlossen</strong>
          <span>{errors === 0 ? 'Alles richtig.' : `${errors} Fehler. Wiederhole sie, bis sie sitzt.`}</span>
          <div><button className="btn sm" onClick={restart}><RotateCcw size={16} /> Noch einmal</button></div>
        </div>
      )}
      {!watch && !done && (
        <div className="row">
          <button className="btn sm" onClick={() => { setWrongHere(3); setErrors((e) => e + 1); }} disabled={!learnerTurn}><Lightbulb size={17} /> Zug zeigen</button>
          <button className="btn sm" onClick={restart}><RotateCcw size={16} /> Neu beginnen</button>
        </div>
      )}
      {head}
      <div className="card stack">
        {title && <h3>{title}</h3>}
        <div className="line-moves">
          {moves.map(([san], i) => (
            <span key={i} className={watch ? 'clickable' : ''} onClick={() => watch && setPly(i + 1)} style={{ color: i === ply - 1 ? 'var(--gold)' : i < ply ? undefined : 'var(--text-3)' }}>
              {i < ply || watch ? (i % 2 === 0 ? fmtLine([san], i) : fmtSan(san)) : i % 2 === 0 ? `${i / 2 + 1}. ?` : '?'}
            </span>
          ))}
        </div>
      </div>
    </Stage>
  );
}

/** Position before move number `ply` of a line */
function before(moves, ply) {
  const c = new Chess();
  for (let i = 0; i < ply; i++) c.move(moves[i][0]);
  return c.fen();
}

function pieceName(p) { return { p: 'dem Bauern', n: 'dem Springer', b: 'dem Läufer', r: 'dem Turm', q: 'der Dame', k: 'dem König' }[p]; }

function describeWrong(fen, m) {
  const c = new Chess(fen);
  c.move(m.san);
  if (m.piece === 'q' && c.moveNumber() < 6) return 'Die Dame so früh zu ziehen kostet Entwicklungszeit.';
  if (m.piece === 'k') return 'Der König gehört in der Eröffnung in Sicherheit.';
  if (m.piece === 'p' && ['a', 'h', 'b', 'g'].includes(m.from[0])) return 'Randbauernzüge helfen bei der Entwicklung kaum.';
  return '';
}

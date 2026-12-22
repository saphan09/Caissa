// Fundamental endgame positions to practise against Stockfish (Play page: #/spielen?endspiel=<id>)
export const ENDGAMES = [
  { id: 'kq-k', name: 'Dame gegen König', type: 'Mattführung', fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1', color: 'w', goal: 'Setze matt (in höchstens 10 Zügen ist es möglich).', tip: 'Drängt den König mit der Dame im Springerabstand an den Rand, hol dann den eigenen König heran. Vorsicht vor Patt!' },
  { id: 'kr-k', name: 'Turm gegen König', type: 'Mattführung', fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1', color: 'w', goal: 'Setze matt.', tip: 'Schneide den König mit dem Turm ab („Kasten“ verkleinern), König in Opposition bringen, dann Schach am Rand.' },
  { id: 'kbb-k', name: 'Zwei Läufer gegen König', type: 'Mattführung', fen: '8/8/8/4k3/8/8/8/2B1KB2 w - - 0 1', color: 'w', goal: 'Setze matt.', tip: 'Die Läufer stehen nebeneinander und bilden eine Wand; der König unterstützt.' },
  { id: 'opposition', name: 'Opposition: König und Bauer', type: 'Bauernendspiel', fen: '8/8/8/4k3/8/8/4P3/4K3 w - - 0 1', color: 'w', goal: 'Gewinne die Partie (Bauer umwandeln). Ist es überhaupt möglich?', tip: 'Der König muss vor den Bauern! Mit Opposition (Könige auf derselben Linie, ein Feld dazwischen) gewinnt man Raum.' },
  { id: 'kp-win', name: 'Schlüsselfelder', type: 'Bauernendspiel', fen: '8/8/4k3/8/4K3/4P3/8/8 w - - 0 1', color: 'w', goal: 'Gewinne – erreiche ein Schlüsselfeld vor dem Bauern.', tip: 'Die Schlüsselfelder des Bauern e3 liegen auf d5, e5, f5. Besetzt dein König eines davon, gewinnst du.' },
  { id: 'square', name: 'Quadratregel', type: 'Bauernendspiel', fen: '7k/8/8/1p6/8/6K1/8/8 w - - 0 1', color: 'w', goal: 'Halte den Bauern auf (Remis erzwingen).', tip: 'Ziehe gedanklich ein Quadrat vom Bauern bis zur Umwandlungsreihe. Kann der König hineinspringen, holt er den Bauern ein.' },
  { id: 'lucena', name: 'Lucena-Stellung', type: 'Turmendspiel', fen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1', color: 'w', goal: 'Gewinne mit dem „Brückenbau“.', tip: 'Tc1–c4 (vierte Reihe!), dann König heraus und den Turm als Brücke gegen die Schachs einsetzen.' },
  { id: 'philidor', name: 'Philidor-Stellung', type: 'Turmendspiel', fen: '3k4/R7/8/3PK3/8/8/8/7r b - - 0 1', color: 'b', goal: 'Halte remis als Verteidiger.', tip: 'Turm auf die 6. Reihe (...Th6), bis der Bauer vorrückt – dann von hinten Schach geben.' },
  { id: 'rook-pawn', name: 'Turm gegen Bauer', type: 'Turmendspiel', fen: '8/8/8/8/2k5/2p5/8/5RK1 w - - 0 1', color: 'w', goal: 'Gewinne den Bauern bzw. die Partie.', tip: 'Schneide den gegnerischen König ab und bring deinen König zum Bauern.' },
  { id: 'qp7', name: 'Dame gegen Bauer auf der 7.', type: 'Damenendspiel', fen: '8/8/8/8/8/1Q6/3pk3/7K w - - 0 1', color: 'w', goal: 'Gewinne gegen den Mittelbauern.', tip: 'Mit Schachs und Fesselungen den gegnerischen König vor den Bauern zwingen, dann einen Zug mit dem König heranholen.' },
];
export const endgameById = (id) => ENDGAMES.find((e) => e.id === id);
const DRAW_IS_SUCCESS = ['square', 'philidor'];
/** Did a result (1 win, 0.5 draw, 0 loss) reach the goal of this position? */
export const endgameSolved = (id, score) => score === 1 || (score === 0.5 && DRAW_IS_SUCCESS.includes(id));

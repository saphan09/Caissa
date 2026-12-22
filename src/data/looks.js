// Everything the app needs to draw boards and pieces outside the live board: names, colours, image paths.

const flat = (light, dark) => ({ light, dark, css: `conic-gradient(${dark} 25%, ${light} 0 50%, ${dark} 0 75%, ${light} 0) 0 0/50% 50%` });
const photo = (file, light, dark) => ({ light, dark, img: `boards/${file}.jpg` });

export const BOARDS = [
  { id: 'wood', name: 'Edelholz', ...photo('wood', '#deb98b', '#6b4632') },
  { id: 'lightwood', name: 'Turnierholz hell', ...photo('lightwood', '#eedec0', '#786946') },
  { id: 'mahogany', name: 'Mahagoni Turnier', ...photo('mahogany', '#f0e1c4', '#b0532b') },
  { id: 'marble', name: 'Marmor', ...photo('marble', '#e3e3df', '#3a3e42') },
  { id: 'midnight', name: 'Mitternacht', ...photo('midnight', '#758796', '#222b35') },
  { id: 'minimal', name: 'Minimalistisch', ...photo('minimal', '#f0ede3', '#50504c') },
  { id: 'ice', name: 'Eismeer', ...photo('ice', '#c4d6e8', '#91b2d1') },
  { id: 'green', name: 'Grün', ...flat('#ebecd0', '#779556') },
  { id: 'brown', name: 'Braun klassisch', ...flat('#f0d9b5', '#b58863') },
  { id: 'blue', name: 'Blaugrau', ...flat('#dee3e6', '#8ca2ad') },
  { id: 'night', name: 'Nachtblau', ...flat('#6e7a8c', '#2b3443') },
  { id: 'purple', name: 'Lila', ...flat('#efeff3', '#8a7cc4') },
  { id: 'bit8', name: '8-Bit Grün', ...flat('#f3f3f3', '#6aa045') },
  { id: 'gold', name: 'Gold & Creme', ...flat('#fbf8e6', '#cfa862') },
  { id: 'coral', name: 'Koralle', ...flat('#f3dcc6', '#c0594a') },
  { id: 'tournament', name: 'Turnier Grün', ...flat('#eeeed2', '#769656') },
  { id: 'neon', name: 'Cyber Neon', ...flat('#251255', '#0b0420') },
];

export const PIECES = [
  { id: 'wood', name: 'Staunton (Holz)', kind: 'photo' },
  { id: 'goldsilver', name: 'Gold & Silber', kind: 'photo' },
  { id: 'marble', name: 'Marmor', kind: 'photo' },
  { id: 'minimal', name: 'Modern', kind: 'photo' },
  { id: 'collector', name: 'Collector', kind: 'photo' },
  { id: 'maestro', name: 'Neo (Maestro)', kind: 'svg' },
  { id: 'merida', name: 'Merida', kind: 'svg' },
  { id: 'cardinal', name: 'Cardinal', kind: 'svg' },
  { id: 'staunty', name: 'Staunty', kind: 'svg' },
  { id: 'chessnut', name: 'Chessnut', kind: 'svg' },
  { id: 'classic', name: 'Klassisch 2D', kind: 'css' },
  { id: 'cyber', name: 'Futuristic Cyber', kind: 'css' },
];

export const UI_THEMES = [
  { id: 'club', name: 'Schachclub', colors: ['#1b1916', '#2b2723', '#f4b942', '#7fb069'] },
  { id: 'ivory', name: 'Elfenbein (hell)', colors: ['#f4efe4', '#ffffff', '#8a6200', '#2f7d4f'] },
  { id: 'graphite', name: 'Graphit', colors: ['#161616', '#262626', '#f5b82e', '#1fc48a'] },
  { id: 'midnight', name: 'Mitternacht', colors: ['#0b0f17', '#1c2533', '#d4af37', '#38bdf8'] },
  { id: 'obsidian', name: 'Obsidian', colors: ['#050507', '#14141a', '#c9a227', '#a78bfa'] },
  { id: 'emerald', name: 'Emerald Club', colors: ['#06140f', '#102a21', '#d4af37', '#34d399'] },
  { id: 'neon', name: 'Neon', colors: ['#07040f', '#160e2c', '#facc15', '#22d3ee'] },
];

export const boardById = (id) => BOARDS.find((b) => b.id === id) || BOARDS[0];
const kindOf = (set) => PIECES.find((p) => p.id === set)?.kind;
export const isPhotoSet = (set) => kindOf(set) === 'photo';

/** Image of one piece in the chosen set. The two CSS-only sets borrow Merida, the closest drawn set. */
export function pieceUrl(set, color, type) {
  const code = `${color}${type.toUpperCase()}`;
  if (isPhotoSet(set)) return `./assets/pieces/${set}-${code}.webp`;
  return `./assets/pieces-svg/${kindOf(set) === 'svg' ? set : 'merida'}/${code}.svg`;
}

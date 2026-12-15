import { readFileSync } from 'fs';
import { parsePgnText } from '/home/user/caissa/src/lib/pgn.js';
const { games, errors } = parsePgnText(readFileSync(process.argv[2],'utf8'), { source: 'chesscom' });
console.log('games', games.length, 'errors', errors.length, errors.slice(0,3), games[0]?.white, games[0]?.timeClass);

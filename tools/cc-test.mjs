import { fetchProfile, fetchGames } from '/home/user/caissa/src/lib/chesscom.js';
const p = await fetchProfile(process.argv[2]); console.log(p.profile.username, Object.keys(p.stats||{}));
const g = await fetchGames(process.argv[2], { months: 3, maxGames: 100, onProgress:(a,b)=>console.log('month',a,b) });
console.log('games', g.length, g[0] && [g[0].white, g[0].black, g[0].result, g[0].myColor, g[0].moves?.length ?? g[0].sans?.length]);

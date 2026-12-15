import { useEffect, useState } from 'react';
import { allGames, onGamesChange } from './db.js';

export function useGames() {
  const [games, setGames] = useState(null);
  useEffect(() => {
    let alive = true;
    const load = () => allGames().then((g) => alive && setGames(g));
    load();
    const off = onGamesChange(load);
    return () => { alive = false; off(); };
  }, []);
  return games;
}

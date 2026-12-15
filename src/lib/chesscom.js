// Chess.com Published-Data API (public, read-only, no key required)
// Docs: https://www.chess.com/news/view/published-data-api
import { parseGame } from './pgn.js';

const BASE = 'https://api.chess.com/pub';

async function getJson(url) {
  const r = await fetch(url, { headers: { Accept: 'application/json' } });
  if (r.status === 404) throw new Error('Benutzer nicht gefunden. Bitte Schreibweise prüfen.');
  if (r.status === 429) throw new Error('Chess.com begrenzt gerade die Anfragen (429). Bitte in einer Minute erneut versuchen.');
  if (!r.ok) throw new Error(`Chess.com antwortet mit Fehler ${r.status}`);
  return r.json();
}

export async function fetchProfile(user) {
  const u = encodeURIComponent(user.trim().toLowerCase());
  const [profile, stats] = await Promise.all([getJson(`${BASE}/player/${u}`), getJson(`${BASE}/player/${u}/stats`).catch(() => null)]);
  return { profile, stats };
}

export async function fetchArchives(user) {
  const u = encodeURIComponent(user.trim().toLowerCase());
  const j = await getJson(`${BASE}/player/${u}/games/archives`);
  return (j.archives || []).slice().reverse(); // newest first
}

/** Fetch games of the latest `months` archives. onProgress(done,total) */
export async function fetchGames(user, { months = 3, maxGames = 200, onProgress } = {}) {
  const archives = (await fetchArchives(user)).slice(0, months);
  const name = user.trim().toLowerCase();
  const out = [];
  let i = 0;
  for (const url of archives) {
    const j = await getJson(url);
    i++;
    onProgress?.(i, archives.length);
    const games = (j.games || []).filter((g) => g.rules === 'chess' && g.pgn).reverse();
    for (const g of games) {
      try {
        const myColor = g.white?.username?.toLowerCase() === name ? 'w' : g.black?.username?.toLowerCase() === name ? 'b' : null;
        const rec = parseGame(g.pgn, {
          source: 'chesscom',
          url: g.url,
          endTime: (g.end_time || 0) * 1000,
          timeClass: g.time_class || undefined,
          rated: g.rated,
          myColor,
          chesscomAccuracy: g.accuracies || null,
          whiteResult: g.white?.result,
          blackResult: g.black?.result,
        });
        rec.whiteElo = g.white?.rating || rec.whiteElo;
        rec.blackElo = g.black?.rating || rec.blackElo;
        out.push(rec);
      } catch { /* skip unparsable */ }
      if (out.length >= maxGames) return out;
    }
  }
  return out;
}

export const RESULT_DE = {
  win: 'Sieg', checkmated: 'Schachmatt', agreed: 'Remis vereinbart', repetition: 'Stellungswiederholung', timeout: 'Zeit überschritten',
  resigned: 'Aufgegeben', stalemate: 'Patt', lose: 'Verloren', insufficient: 'Ungenügendes Material', '50move': '50-Züge-Regel',
  abandoned: 'Abgebrochen', kingofthehill: 'King of the Hill', threecheck: 'Drei Schach', timevsinsufficient: 'Zeit vs. ungenügendes Material', bughousepartnerlose: 'Partner verloren',
};

// Browsers report a blocked or failed connection as a TypeError with different texts:
// Chrome "Failed to fetch", Safari "Load failed", Firefox "NetworkError when attempting to fetch resource."
export function isNetworkError(e) {
  return e instanceof TypeError || /failed to fetch|load failed|networkerror|network request failed/i.test(e?.message || '');
}

export function monthlyPgnUrls(user, months, now = new Date()) {
  const u = encodeURIComponent(user.toLowerCase());
  const out = [];
  for (let i = 0; i < months; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    out.push({ label: d.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' }), url: `https://api.chess.com/pub/player/${u}/games/${d.getFullYear()}/${mm}/pgn` });
  }
  return out;
}


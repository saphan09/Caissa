# CAISSA – Premium Chess (persönlicher KI-Schachtrainer)

Eigenständige Schach-Website (kein Bezug zu anderen Projekten) mit Partieanalyse durch Stockfish, Chess.com-Import, Eröffnungsakademie, Eröffnungstrainer mit Spaced Repetition, Taktiktraining, Spielen gegen die Engine und persönlichem Trainer/Dashboard. Oberfläche auf Deutsch.

## Starten

```bash
npm install
npm run dev        # Entwicklungsserver auf http://localhost:5173
npm run build      # statischer Build nach dist/
npm run preview    # Build lokal ansehen (http://localhost:4173)
npm test           # Unit-Tests (Eröffnungsdaten, PGN, Analyse, Taktik-Daten)
```

`dist/` ist eine rein statische Website und kann auf jedem Webspace/Static-Host (z. B. Netlify, GitHub Pages, eigener Server) veröffentlicht werden. Es wird kein Backend, keine Datenbank und kein API-Schlüssel benötigt.

## Technik

- React 19 + Vite, reines JavaScript (ESM)
- chess.js (Regeln, PGN), Chessground (Brett, Drag & Drop, Pfeile)
- Stockfish 19 Lite (WebAssembly, single-threaded) im Web Worker – `public/engine/`
- Speicherung lokal: IndexedDB (Partien, Analysen) und localStorage (Einstellungen, Fortschritt)
- Chess.com Published-Data API (öffentlich, ohne Schlüssel)

## Lizenzen

Wegen Stockfish und Chessground (GPL-3.0) steht das Projekt unter **GPL-3.0-or-later**. chess.js: BSD-2; React: MIT; idb-keyval: Apache-2.0; Lucide-Symbole: ISC; Schriften Rubik und JetBrains Mono: SIL OFL; Vektorfiguren cburnett: GPL-2.0+. Fotofiguren und Brettbilder wurden aus den eigenen Designvorlagen des Nutzers freigestellt.

Mehr Details: siehe `PROJECT_PROGRESS.md`.

# PROJECT_PROGRESS – CAISSA Premium Chess

> **Wichtig für die Fortsetzung:** Zuerst diese Datei lesen, dann `npm install && npm test && npm run build`. Nichts löschen oder neu anfangen – an der ersten offenen Aufgabe unten weitermachen. Funktionierende Teile nicht überschreiben.

Stand: 15.12.2026 (Sitzung 1)

## Speicherort

- Projektdateien (maßgeblich): `/mnt/project-files/caissa/` (ohne `node_modules`)
- `dist/` enthält jeweils den zuletzt getesteten statischen Build.
- Arbeitskopie während der Entwicklung: `/home/user/caissa` (wird per rsync nach `/mnt/project-files/caissa/` gespiegelt).

## Projektstruktur

```
caissa/
├─ index.html                 Einstieg (lang="de")
├─ package.json               Skripte: dev, build, preview, test, puzzles:build
├─ vite.config.js             base: './' (relative Pfade → überall hostbar)
├─ public/
│  ├─ engine/                 Stockfish 19 Lite single (js + wasm, GPL-3.0, COPYING.txt)
│  └─ assets/
│     ├─ pieces/              60 Fotofiguren (5 Sätze × 12) aus den Designvorlagen freigestellt (.webp)
│     └─ boards/              5 Brettbilder (Holz, Hellholz, Marmor, Midnight, Minimal)
├─ src/
│  ├─ main.jsx, App.jsx       Layout, untere Tab-Leiste, Hash-Router, Hell/Dunkel-Umschalter
│  ├─ styles/                 theme.css (Designsystem, 5 UI-Themen), board.css, pieces.css (generiert)
│  ├─ components/
│  │  ├─ Board.jsx            Chessground-Brett: Drag & Drop, legale Züge, Umwandlung, Pfeile, Editor-Modus
│  │  ├─ EnginePanel.jsx      Live-Stockfish mit Multi-PV, Tiefe, Varianten nachspielen
│  │  ├─ LinePlayer.jsx       Varianten lernen/ansehen/abfragen (Eröffnungen, Trainer)
│  │  ├─ layout.jsx           Bausteine: Stage (Brett + Seitenfeld auf einem Bildschirm), PieceTile, Section, LinkRow …
│  │  └─ ui.jsx               Router, Toasts, EvalBar, MoveList, MiniBoard, Charts, Modal …
│  ├─ lib/
│  │  ├─ engine.js            Stockfish-Worker-Wrapper (Queue, Multi-PV, Skill-Level), Bewertung aus Sicht Weiß
│  │  ├─ analysis.js          Partieanalyse: Klassifizierung (Brillant…Grober Fehler), Genauigkeit, Phasen
│  │  ├─ explain.js           Pädagogische Erklärungen (taktisch + strategisch, deutsch)
│  │  ├─ chessutil.js         Motiv-Erkennung (Gabel, Fesselung, Spieß, Abzug, Opfer, Matt), Gewinnchance
│  │  ├─ coach.js             Langzeit-Auswertung, Empfehlungen, Wochen-Trainingsplan
│  │  ├─ analysisQueue.js     Hintergrund-Analyse mehrerer Partien
│  │  ├─ pgn.js               PGN-Import (mehrere Partien, Varianten, %clk) und -Export (mit Annotationen)
│  │  ├─ chesscom.js          Chess.com Published-Data API (Profil, Archive, Partien)
│  │  ├─ db.js / useGames.js  IndexedDB-Speicher für Partien
│  │  ├─ store.js             Einstellungen & Fortschritt (localStorage), Aktivität/Streak
│  │  ├─ srs.js               Spaced Repetition (Leitner-Boxen)
│  │  ├─ sound.js             synthetische Brett-Sounds (WebAudio)
│  │  └─ notation.js          deutsche Notation (S, L, T, D), Figurinen, Bewertungsformat
│  ├─ data/
│  │  ├─ openings/            10 Eröffnungskurse (e4-white.js, e4-black.js, d4-flank.js) + index.js
│  │  ├─ looks.js             Bretter, Figurensätze, Farbthemen
│  │  ├─ endgames.js          10 Endspiel-Grundstellungen zum Üben gegen Stockfish
│  │  └─ puzzles.json         214 Taktikaufgaben (mit Stockfish erzeugt, Rohdaten in tools/puzzle-sources/)
│  └─ pages/                  Home, TrainingHub, Coach, Endgames, Play, Games, Import, GameAnalysis, AnalysisBoard (+Editor),
│                             Academy, Course, Trainer, Tactics, Customizer, Settings
├─ tests/                     Vitest: openings.test.js, core.test.js
└─ tools/                     Build-/QA-Werkzeuge (Node): gen-puzzles.mjs, build-puzzles.mjs, uci.mjs,
                              verify-openings.mjs, evallines.mjs, qa.mjs
```

## Fertige Funktionen (getestet)

Getestet = Unit-Tests grün **und** im echten Browser (Chrome headless, Playwright) durchgeklickt, Desktop 1440 px und Smartphone 390 px.

1. **Design & Navigation** – CAISSA-Designsystem (Obsidian Navy, Caissa-Gold, Cyan/Teal, Glassmorphism-Karten, Inter/Playfair/Cinzel/JetBrains Mono, 8-px-Raster). Sidebar-Navigation, mobile Burger-Navigation, 5 UI-Themen (Midnight, Eclipse Obsidian, Classic Ivory = hell, Emerald Club, Cyberpunk Neon), Hell/Dunkel-Schalter oben rechts, Seitenübergänge.
2. **Interaktives Brett** – Drag & Drop und Klick-Züge, legale Zielfelder, Bauernumwandlung mit Auswahl, letzte Züge/Schach markieren, Pfeile & Kreise (Rechtsklick), Brett drehen, Animationen, Sounds, Koordinaten innen/außen/aus.
3. **Figuren & Bretter** – 5 Fotofigurensätze aus den Designvorlagen (Holz/Staunton, Gold & Silber, Marmor, Minimalist, Premium Collector) mit „3D“-Darstellung (stehende Figuren mit Schatten), dazu Vektor 2D und Cyber-Neon. 7 Bretter (5 aus den Vorlagen + Turnier-Grün + Cyber Neon). Theme-Customizer mit Live-Vorschau.
4. **Stockfish 19** im Web Worker – Live-Analyse mit Multi-PV (1–5 Varianten), einstellbarer Tiefe, Engine-Varianten per Klick auf dem Brett nachspielen, Bewertungsbalken.
5. **Import** – Chess.com-Benutzername (Profil + Wertungen, Partien der letzten 1–24 Monate, max. 25–500 Partien), PGN-Datei-Upload (Drag & Drop, Mehrfachpartien), PGN-Text einfügen, Farbzuordnung, Duplikaterkennung, automatische Hintergrundanalyse.
6. **Partieanalyse** – jede Stellung mit Stockfish (Multi-PV 2), Klassifizierung: Brillant, Starker Zug, Bester Zug, Exzellent, Gut, Theorie, Ungenauigkeit, Fehler, Grober Fehler; verpasste Gewinne; Genauigkeit (Lichess-Formel) pro Spieler und Spielphase; Ø-Centipawn-Verlust; Zugqualitäts-Zeitleiste; Pfeile (bester Zug grün, Fehler rot, Engine blau). **Klar getrennt:** Box „Trainer-Erklärung“ (pädagogisch, regelbasiert) und Box „Engine-Bewertung“ (Zahlen, beste Variante). Erklärungen nennen übersehene Taktiken (Gabel, Fesselung, Spieß, Abzug, Matt, Opfer), zugelassene Taktiken, hängende Figuren, strategische Fehler (frühe Dame, Rochaderecht, Königsstellung, Randspringer, Doppel-/isolierte Bauern, passiver König im Endspiel, Freibauer, offene Linie, passive Züge). „Selbst finden“-Modus bei Fehlern, Varianten auf dem Brett ausprobieren, PGN-Export mit Annotationen.
7. **Analysebrett & Stellungseditor** – freie Analyse, FEN/PGN laden, Varianten, Erklärung des letzten Zugs, Stellung aufbauen (Palette, Seite am Zug, Rochaderechte, Validierung), „gegen Stockfish weiterspielen“, als Partie speichern.
8. **Spielen gegen Stockfish** – 10 Stufen (ca. 600–2800 Elo), Bedenkzeiten (Bullet bis Klassisch, ohne Uhr), Farbe/Zufall, Uhren mit Inkrement, Zug zurück, Remis anbieten (Engine entscheidet), Aufgeben, geschlagene Figuren, optional Bewertungsbalken; Partien werden gespeichert und können sofort analysiert werden. **Endspiel-Übungen**: 10 Grundstellungen (Dame/Turm/2 Läufer-Matt, Opposition, Schlüsselfelder, Quadratregel, Lucena, Philidor, Turm gegen Bauer, Dame gegen Bauer).
9. **Eröffnungsakademie** – 10 Eröffnungen (Italienisch, Spanisch, Sizilianisch, Französisch, Caro-Kann, Damengambit, Londoner System, Königsindisch, Englisch, Skandinavisch), je 9 Lernstufen: Einführung, Züge lernen (ansehen + selbst spielen), Figurenentwicklung, Pläne, typische Fehler/Fallen, Varianten (2–3 je Eröffnung), Mittelspielstellungen, Übungen, Quiz. Jeder Zug der Hauptvariante kommentiert. Alle Züge per Test auf Legalität geprüft; Fallen-Varianten mit Stockfish verifiziert (tools/verify-openings.mjs). Filter 1.e4/1.d4/Flanke/Weiß/Schwarz, Fortschritt pro Kurs, Aktivitäts-Heatmap.
10. **Eröffnungstrainer** – Varianten aus dem Gedächtnis spielen; bei Fehlern gestufte Hilfe (Erklärung → Figur → Pfeil), erneuter Versuch; Spaced Repetition (Leitner, 1–32 Tage), „fällige wiederholen“-Sitzung, Sicherheit pro Variante.
11. **Taktiktraining** – Aufgaben mit Motiv-Filter (Gabel, Fesselung, Spieß, Doppelangriff, Abzug, Matt, Opfer, Zwischenzug, Verteidigung, hängende Figur, Vorteil verwerten), adaptive Schwierigkeit (Elo-Rating), Tipps, Lösung zeigen, Tagesziel, Serie, Verlaufsgrafik, Erfolgsquote je Motiv, Puzzle-Rush (3 Min., 3 Leben).
12. **Dashboard** – Begrüßung, Elo zuletzt, Taktik-Rating, Serie, Schnellstart (Rapid/Blitz/Taktik/Wiederholen), Partien/Analysen, S/R/N-Quote, Genauigkeit nach Phase, Taktikleistung, Elo-Verlauf, Empfehlungen, häufigste Fehler, beste/schlechteste Eröffnungen, Trainingsfortschritt, letzte Partien.
13. **Persönlicher Trainer (Coach)** – Langzeitauswertung aller analysierten Partien: übersehene/zugelassene Motive, strategische Muster, Endspieltypen mit Fehlern, Zeitnot-Fehler, Fehler je Phase, Eröffnungsrepertoire mit Punkten/Genauigkeit, Stärken, lehrreichste Fehler, priorisierte Empfehlungen mit direkten Links und automatischer **Wochen-Trainingsplan**.
14. **Einstellungen & Daten** – Name, Spielernamen (Zuordnung), Chess.com-Name, Tagesziel, Analysetiefe, Sicherung herunterladen/laden (JSON), alle Partien als PGN, Löschen/Zurücksetzen, Lizenzübersicht.

## Bekannte Einschränkungen (ehrlich)

- **„3D-Figuren“** sind fotorealistische, aus den Vorlagen freigestellte Figuren mit stehender Darstellung und Schatten – kein echtes WebGL/Three.js-3D-Brett mit Kamerasteuerung.
- **Erklärungen** sind regelbasiert (Motiv-Erkennung + Heuristiken), nicht von einem Sprachmodell. Sie sind korrekt für die erkannten Muster, bei komplexen strategischen Fehlern aber teils allgemein („die Engine findet einen klar wirksameren Plan“).
- **Taktikaufgaben** stammen nicht aus der Lichess-Datenbank (deren Server war aus der Entwicklungsumgebung nicht erreichbar), sondern wurden mit Stockfish aus Engine-Partien erzeugt und auf eindeutige Lösungen geprüft. Die Motiv-Etiketten sind automatisch erkannt.
- **Chess.com**: Die öffentliche API liefert nur öffentliche Partien; sie konnte aus der Entwicklungsumgebung nicht live getestet werden (Netzwerk gesperrt). Der Code folgt der offiziellen API-Dokumentation; Test im Browser des Nutzers steht noch aus.
- **Daten liegen nur im Browser** (kein Konto/Server). Geräteübergreifend nur per Sicherungsdatei.
- Engine-Stärke: Stockfish **Lite** (kleines Netz, ca. 1,7 MB) für schnelles Laden – für Amateur-Analysen mehr als ausreichend.

## Änderung 15.12.2026 (Figuren wie chess.com)

- [x] Fotofiguren aus den Original-Vorlagen in voller Auflösung neu freigestellt (256 px), Skript: `tools/piece-sprites/cut-pieces.py`.
- [x] Größe wie bei chess.com: König ≈ 98 % der Feldhöhe, Dame 95 %, Läufer 91 %, Springer 87 %, Turm 81 %, Bauer 73 %; zentriert, auf der Feldunterkante.
- [x] Schatten standardmäßig aus (Einstellung `pieceShadow`, Design → „Leichter Schatten unter den Figuren“).
- [x] Mobil: Brett lief auf schmalen Bildschirmen über den Rand (Grid-Spalte `1fr` → `minmax(0,1fr)`), Tabellen scrollen horizontal.
- QA: `node tools/qa-sets.mjs` macht Brett-Screenshots verschiedener Sets.

## Änderung 15.12.2026 abends (Figuren dicker & mittig, Chess.com-Import)

- [x] Figuren nach Vergleich mit chess.com-Video neu skaliert: vertikal mittig, 70–86 % der Feldhöhe, horizontal 1,2–1,4× verbreitert („dicker“), Skript `tools/piece-sprites/cut-pieces.py`.
- [x] Chess.com-Import: Code mit echtem Konto live geprüft (100 Partien, Farbe korrekt erkannt; `NODE_USE_ENV_PROXY=1 node tools/cc-test.mjs <name>`). Ursache für „Load failed“: Die Claude-Vorschau verbietet Verbindungen zu fremden Servern.
- [x] Fallback, wenn der Abruf blockiert ist: Links auf die offiziellen Monats-PGNs + Datei-Upload/Einfügen direkt im Chess.com-Tab (`tools/qa-import.mjs` prüft das mit blockierter API: 209 Partien importiert).
- [x] Hosting auf GitHub Pages: Repo github.com/saphan09/Caissa, Live-Seite https://saphan09.github.io/Caissa/ . Jeder Push auf `main` testet, baut und veröffentlicht automatisch (`.github/workflows/pages.yml`).

## Änderung 15.12.2026, 21:45 (Partieanalyse wie chess.com Game Review)

- [x] Symbol der Zugbewertung direkt auf dem Zielfeld (!!, !, ★, ✓, B, ?!, ?, ??, ✕ für verpasste Gelegenheit) + farbig eingefärbte Von-/Nach-Felder.
- [x] Banner „24. Txd5+ ist brillant“ mit Bewertung (am Handy direkt über dem Brett).
- [x] „Starker Zug“ heißt jetzt „Großartig“.
- [x] Klassifizierungstabelle: jede Zahl ist antippbar und springt zum Zug, mehrmals tippen = nächster Zug dieser Art; auch „Verpasste Gewinne“. Am Handy scrollt die Seite zum Brett.
- QA: `node tools/qa-review.mjs <partie.pgn>` (Desktop) und `tools/qa-review-mobile.mjs`.

## Änderung 15.12.2026, 22:15 (Designs & Speichern)

- [x] 5 neue Vektor-Figurensätze in voller Feldgröße: Neo (Maestro), Merida, Cardinal, Staunty, Chessnut (offene Lizenzen von lichess, siehe LICENSE; Maestro/Cardinal/Staunty nur nicht-kommerziell).
- [x] 9 neue Bretter: Grün, Braun klassisch, Eismeer, Blaugrau, Nachtblau, Lila, 8-Bit Grün, Gold & Creme, Koralle.
- [x] Original-Artwork von chess.com wurde bewusst NICHT kopiert (urheberrechtlich geschützt); Farben/Formen sind ähnlich, aber eigene bzw. frei lizenzierte Grafiken.
- [x] Speicher-Bug behoben: Ein zweiter, älterer CAISSA-Tab konnte beim Speichern seine alten Werte zurückschreiben. Store liest jetzt vor jedem Schreiben neu und synchronisiert Tabs (`storage`-Event); dazu `navigator.storage.persist()`.
- [x] „Meine Designs“: Kombination aus Brett, Figuren, Oberfläche benennen, speichern, anwenden, löschen; im Backup enthalten.
- QA: `node tools/qa-designs.mjs`.

## Private Vorschau

- Stand 15.12.2026, 17:47 (Version 3, Figuren dicker & mittig, Import-Fallback; 20:17 Uhr): https://claude.ai/artifact/H6oYpmKuaNbqnCg7jRvYVb (privat, nur für dich sichtbar; Build aus `dist/`).
- In der Vorschau blockiert die Sandbox Netzwerkzugriffe auf api.chess.com und Datei-Downloads (PGN-Export, Backup). Selbst gehostet funktioniert beides.

## Offene Aufgaben / nächste Schritte (in dieser Reihenfolge)

1. [ ] Taktik-Datenbank vergrößern: `node tools/gen-puzzles.mjs /tmp/puz/x.jsonl 500 <seed>` (mehrere Seeds parallel) und `node tools/build-puzzles.mjs tools/puzzle-sources/*.jsonl <neue dateien…>` – die Rohdaten aller bisherigen 214 Aufgaben liegen in `tools/puzzle-sources/` und müssen immer mit angegeben werden, damit nichts verloren geht. Ziel: ≥ 500 Aufgaben, mehr Matt- und Zwischenzug-Aufgaben.
2. [ ] Chess.com-Import im echten Browser mit einem echten Konto testen (CORS, Ratenbegrenzung 429).
3. [ ] Optional: Lichess-Puzzle-Datenbank (CC0) einbinden, falls `database.lichess.org` erreichbar ist (Teilmenge nach Themen filtern).
4. [ ] Optional: Lichess-Opening-Explorer (Datenbankstatistiken je Zug) in der Partieanalyse.
5. [ ] Optional: echtes 3D-Brett (Three.js) als zusätzlicher Ansichtsmodus.
6. [ ] Optional: weitere Eröffnungen (z. B. Schottisch, Nimzoindisch, Pirc, Holländisch) – neues Modul in `src/data/openings/` anlegen und in `COURSES` eintragen; Tests laufen automatisch mit.
7. [ ] Optional: PWA/Offline-Modus (Service Worker), Export/Import über Cloud.

## Qualitätssicherung

- `npm test` → 50 Tests grün (Eröffnungsdaten legal, Pläne/Positionen gültig, PGN-Import/Export, Klassifizierung, Motiv-Erkennung, Endspiele, Taktikaufgaben legal).
- Browser-QA: `npm run build && npx vite preview --port 4173`, dann `node tools/qa.mjs` (Spielen und Fortsetzen, Kurs, Trainer, Taktik, Rush, Editor, PGN-Import mit Analyse, Koordinaten auf allen Brettern; iPhone- und iPad-Größe). Es ersetzt die früheren Skripte `tools/qa-*.mjs` und `shots.mjs`, die weiter unten noch genannt werden.

## Koordinaten am Brett (15.12.2026) – erledigt
- Fehler: Die Buchstaben a–h waren um ein Feld nach rechts verschoben (chessground-Standardlayout mit 24px Versatz), außerdem hatten alle einfarbigen Bretter (Grün, Braun, Blaugrau, Nachtblau, Lila, 8-Bit, Gold, Koralle, Turnier, Neon) vertauschte Feldfarben (a1 war hell statt dunkel).
- Neu: Koordinaten wie bei chess.com – Zahlen oben links in der a-Linie, Buchstaben unten rechts in der 1. Reihe, jeweils in der Gegenfarbe des Feldes (pro Brett eigene Farben), Größe passt sich dem Brett an. Gilt auch für gedrehtes Brett und für „Außen“.
- Feldfarben korrigiert (a1 dunkel, h1 hell), auch in den Vorschau-Kacheln unter Design.
- QA: tools/qa-coords.mjs (jede Beschriftung liegt auf ihrem Feld, alle Bretter, innen/außen), tools/qa-coords-black.mjs.

## Kein Springen beim Spielen + Koordinaten außen (15.12.2026) – erledigt
- Fehler (Video vom Nutzer): Nach jedem Zug gegen Stockfish sprang die Seite nach unten zur Zugliste. Ursache: `scrollIntoView` in MoveList (src/components/ui.jsx) scrollte die ganze Seite. Jetzt scrollt nur die Zugliste selbst. Vorher/Nachher mit tools/qa-play-scroll.mjs geprüft (alt: 37px Sprung, neu: 0px).
- Koordinaten stehen jetzt standardmäßig außerhalb des Bretts („Außen“), damit die Buchstaben nie in den Figuren stehen. Bestehende Einstellungen werden einmalig umgestellt (Flag coordsV2); „Innen“ bleibt unter Design wählbar.

## Brett „Mahagoni Turnier“ (16.12.2026) – erledigt
- Neues Brett nach Nutzer-Screenshot: helle Birke / rotbraune Maserungsfelder (public/assets/boards/mahogany.jpg, selbst erzeugt), dunkelroter Maserrahmen (burl.jpg).
- Koordinaten (a–h unten, 1–8 links) stehen bei diesem Brett immer auf dem Rahmen, in heller Schrift, mittig unter/neben jedem Feld (Innen- und Außen-Einstellung).
- Figuren wie im Bild: „Klassisch 2D (Vektor)“. QA: tools/qa-mahogany.mjs.

## Koordinaten auf dem Rahmen bei ALLEN Brettern (16.12.2026) – erledigt
- Nutzerwunsch: Zahlen/Buchstaben bei jedem Brett wie bei „Mahagoni Turnier“. Jetzt stehen a–h unten und 1–8 links immer mittig zu Feld/Reihe auf dem Rahmen (helle Schrift, auf hellen Rahmen dunkle Schrift). Der alte Modus „Innen“ ist entfernt (Einstellung: An / Aus); gespeicherte „inside“-Werte werden wie „An“ behandelt. Mini-Bretter zeigen keine Koordinaten.
- QA: tools/qa-mahogany.mjs <brett…> (Handy + Desktop, alle getesteten Bretter bestanden).

## Neues App-Layout mit unterer Tab-Leiste (17.12.2026)
- Nutzerwunsch (Screenshots einer Schach-App): Navigation und Look wie eine Handy-App. Nur Struktur und Stil nachgebaut, keine fremden Grafiken, Namen oder Maskottchen; Symbole sind System-Emojis.
- Sidebar entfernt. Feste **untere Tab-Leiste** mit 5 Tabs: Start, Training, Coach, Partien, Spielen (Desktop: schwebende Leiste unten mittig). Kopfzeile mit Zurück-Pfeil auf Unterseiten, Hell/Dunkel-Knopf und Profil-Knopf (♛) → Blatt mit Design, Einstellungen, Import.
- **Start** (`src/pages/Home.jsx`): Trainer-Sprechblase (Highlight/Fehler der letzten analysierten Partie oder wichtigste Empfehlung), Wochenleiste Mo–So mit Aktivität, Aufgabenkarten (Taktik-Tagesziel, Eröffnungstrainer, Akademie-Kurs, Partien analysieren/importieren) und großer gelber „Weiter“-Knopf über der Leiste.
- **Training** (`src/pages/TrainingHub.jsx`): Analysebrett-Karte, Kartenraster nach Bereichen (Taktik, Eröffnungen, Endspiele, Werkzeuge) mit Status „Nicht begonnen“ / „Heute trainiert“. Puzzle-Rush direkt per `#/taktik?modus=rush`.
- **Coach**: Umschalter „Übersicht“ (`#/coach`, bisheriges Dashboard mit Profilkopf) und „Trainingsplan“ (`#/coach/plan`, bisheriger Trainer).
- **Partien**: Liste statt Tabelle (Ergebnisstreifen links, Gegner-Initiale, Züge, Eröffnung, Genauigkeit), Ergebnisleiste der letzten 10 Partien.
- Neues UI-Thema **„Graphit (App-Look)“** (Anthrazit, Gelb, Grün, Karten mit fester Unterkante) als Standard; einmalige Umstellung (Flag `layoutV3`), alle alten Themen bleiben unter Design wählbar, Hell-Modus bleibt hell.
- QA: `npm test` (44 grün), `tools/qa-flows.mjs` (Theme-Knopf jetzt per aria-label), `qa-play-scroll`, `qa-designs`, `qa-analysis` grün, keine Konsolenfehler. Handy-Screenshots: `/mnt/project-files/screens/neues-layout-*.png`.

## Kompletter Neuaufbau der Oberfläche (22.12.2026)
- Nutzerwunsch: „Seite komplett neu aufbauen, Daten behalten, vieles ändern, was nicht passt“. Inhalte, Speicherformate und Berechnungen sind geblieben, alle Seiten und das Designsystem sind neu.
- **Daten:** Partien, Analysen, Fortschritt und gespeicherte Designs bleiben unverändert (mit einem Browserprofil der alten Version verglichen). Nur das Farbthema wird einmalig von „Graphit“ auf das neue „Schachclub“ gestellt (Flag `layoutV4`); alle alten Themen bleiben wählbar.
- **Look:** warmes Dunkelbraun mit Bernstein, flache Flächen, Schrift Rubik, Lucide-Symbole statt Emojis. Bilder auf den Karten sind die eigenen Figuren auf dem eigenen Brett (`PieceTile`, `MiniBoard`).
- **iPad:** `Stage` zeigt Brett und Seitenfeld nebeneinander auf einem Bildschirm, nur das Seitenfeld scrollt. Leiste unten ist fest statt schwebend und verdeckt nichts. **iPhone:** Auf Brettseiten weicht die Tab-Leiste den Bedienknöpfen.
- **Partieanalyse:** Urteil über dem Brett, Zugleiste, großer „Weiter“-Knopf, Reiter Bericht/Züge/Fehler/Engine. Fehler im Coach springen mit `?zug=` direkt zum Zug.
- **Coach:** Dashboard und Coach zusammengelegt: Dein Stand, Deine Fehler, Wochenplan. **Endspiele** haben eine eigene Seite (`#/endspiele`).
- **Behobene Fehler:** laufende Partie ging beim Verlassen der Seite verloren; Rush endete nicht von selbst; Zeit nach 23 Uhr zählte zum falschen Tag (UTC); Tagesziel zählte auch andere Aktivitäten; „auf undefined“ in Erklärungen zu Fesselungen; Bewertungskurve fiel nach einem Matt auf die falsche Seite.

// Browser check of the main flows. Start `npm run build && npx vite preview --port 4173`, then `node tools/qa.mjs`.
// Runs on iPhone and iPad size; exits with 1 when something fails.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright-core');
const URL_ = 'http://localhost:4173/#';
const boards = [...readFileSync(new URL('../src/data/looks.js', import.meta.url), 'utf8').split('PIECES')[0].matchAll(/id: '(\w+)'/g)].map((m) => m[1]);
const check = (ok, what) => { if (!ok) throw new Error(what); };

async function square(p, s) {
  await p.evaluate(() => scrollTo(0, 0));
  await p.waitForTimeout(250);
  const b = await p.evaluate(() => { const e = document.querySelector('cg-board'); const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, u: r.width / 8, black: !!e.closest('.orientation-black') }; });
  let f = s.charCodeAt(0) - 97;
  let r = 8 - +s[1];
  if (b.black) { f = 7 - f; r = 7 - r; }
  await p.mouse.click(b.x + (f + 0.5) * b.u, b.y + (r + 0.5) * b.u);
}
const move = async (p, a, b) => { await square(p, a); await square(p, b); };
const current = (p) => p.evaluate(() => JSON.parse(localStorage['caissa:laufend'] || '{}').game);

const flows = {
  async 'Spielen, verlassen, fortsetzen, aufgeben'(p) {
    await p.goto(`${URL_}/spielen`);
    await p.getByRole('button', { name: 'Partie starten' }).click();
    await move(p, 'e2', 'e4');
    await p.waitForTimeout(3000);
    check((await current(p)).sans.length === 2, 'Stockfish hat nicht geantwortet');
    check(await p.evaluate(() => scrollY) === 0, 'Seite ist gesprungen');
    await p.goto(`${URL_}/`);
    await p.getByText('Laufende Partie fortsetzen').click();
    await p.waitForTimeout(500);
    check((await current(p)).sans.length === 2, 'Partie nicht fortgesetzt');
    await p.getByRole('button', { name: 'Aufgeben' }).click();
    await p.locator('.modal, [role=dialog]').getByRole('button', { name: 'Aufgeben' }).click();
    await p.getByRole('button', { name: 'Analysieren' }).waitFor();
    check(!(await current(p)), 'beendete Partie gilt noch als laufend');
  },
  async 'Eröffnungskurs und Trainer'(p) {
    await p.goto(`${URL_}/akademie/italian/moves`);
    await p.getByRole('button', { name: 'Selbst spielen' }).click();
    await move(p, 'e2', 'e4');
    await p.getByText('e4 ist richtig').waitFor();
    await p.goto(`${URL_}/trainer/sicilian`);
    await p.locator('.line-pick').first().click();
    await p.waitForTimeout(1200);
    await move(p, 'c7', 'c5');
    await p.getByText('c5 ist richtig').waitFor();
  },
  async 'Taktik und Rush'(p) {
    await p.goto(`${URL_}/taktik`);
    await p.waitForTimeout(1200);
    await p.getByRole('button', { name: 'Lösung zeigen' }).click();
    await p.getByText('Lösung:').waitFor();
    await p.goto(`${URL_}/taktik?modus=rush`);
    await p.locator('.clock').waitFor();
  },
  async 'Stellung aufbauen und analysieren'(p) {
    await p.goto(`${URL_}/editor`);
    await p.getByRole('button', { name: 'Leeres Brett' }).click();
    for (const [k, s] of [['K', 'e1'], ['k', 'e8'], ['Q', 'd1']]) { await p.locator(`.palette [title="${k}"]`).click(); await square(p, s); }
    check((await p.locator('code').innerText()).startsWith('4k3/8/8/8/8/8/8/3QK3'), 'falsche Stellung');
    await p.getByRole('button', { name: 'Stellung analysieren' }).click();
    await p.locator('.engine-line').first().waitFor();
  },
  async 'PGN importieren und auswerten'(p) {
    await p.goto(`${URL_}/import`);
    await p.getByRole('button', { name: 'PGN-Text' }).click();
    await p.locator('textarea').fill('[White "Ich"]\n[Black "Du"]\n[Result "1-0"]\n\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0');
    await p.getByRole('button', { name: 'Importieren' }).click();
    await p.waitForURL(/analyse/);
    await p.goto(`${URL_}/partien`);
    await p.locator('.game-open .accuracy').waitFor({ timeout: 30000 });
    await p.locator('.game-open').click();
    await p.getByRole('button', { name: 'Zum Ende' }).click();
    check((await p.locator('.verdict').innerText()).includes('Matt'), 'Matt wird nicht angezeigt');
  },
  async 'Koordinaten auf jedem Brett'(p) {
    await p.goto(`${URL_}/design`);
    for (const id of boards) {
      await p.evaluate((b) => { const s = JSON.parse(localStorage['caissa:settings'] || '{}'); s.board = b; localStorage['caissa:settings'] = JSON.stringify(s); }, id);
      await p.reload();
      await p.waitForSelector('coords');
      await p.waitForTimeout(150);
      const bad = await p.evaluate(() => {
        const g = document.querySelector('cg-board').getBoundingClientRect();
        const u = g.width / 8;
        const mid = (a, b) => (a + b) / 2;
        const files = [...document.querySelectorAll('coords.files coord')].filter((c) => { const r = c.getBoundingClientRect(); return Math.abs(mid(r.left, r.right) - g.left - ('abcdefgh'.indexOf(c.textContent) + 0.5) * u) > 3 || r.top < g.bottom - 2 || r.bottom > innerHeight; });
        const ranks = [...document.querySelectorAll('coords.ranks coord')].filter((c) => { const r = c.getBoundingClientRect(); return Math.abs(mid(r.top, r.bottom) - g.top - (8.5 - c.textContent) * u) > 3 || r.right > g.left + 2 || r.left < 0; });
        return [...files, ...ranks].map((c) => c.textContent).join('');
      });
      check(!bad, `${id}: ${bad}`);
    }
  },
};

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
let failed = 0;
for (const viewport of [{ width: 375, height: 812 }, { width: 1180, height: 820 }]) {
  await Promise.all(Object.entries(flows).map(async ([name, run]) => {
    const ctx = await browser.newContext({ viewport, hasTouch: true });
    const p = await ctx.newPage();
    p.setDefaultTimeout(8000);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    try { await run(p); check(!errors.length, errors.join('; ')); console.log(`✓ ${viewport.width} ${name}`); } catch (e) { failed++; console.log(`✗ ${viewport.width} ${name}: ${e.message.split('\n')[0]}`); }
    await ctx.close();
  }));
}
await browser.close();
process.exitCode = failed ? 1 : 0;

// QA: design choices persist across reloads and are not undone by a second, older tab.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 950 } });
const logs = [];
const A = await ctx.newPage(); A.on('pageerror', (e) => logs.push(e.message));
await A.goto('http://localhost:4173/#/analyse');               // old tab stays open
const B = await ctx.newPage(); B.on('pageerror', (e) => logs.push(e.message));
await B.goto('http://localhost:4173/#/design');
await B.click('.swatch:has-text("Grün")');
await B.click('.swatch:has-text("Neo (Maestro)")');
await B.fill('input[placeholder*="Turnier-Look"]', 'Mein Grün');
await B.click('text=Aktuelles Design speichern');
await A.waitForTimeout(300);
// the old tab changes an unrelated setting – must not reset board/pieces
await A.evaluate(() => { const k = 'caissa:settings'; const s = JSON.parse(localStorage.getItem(k)); return s.board; }).then((v) => console.log('tab A sees board:', v));
await A.selectOption('select >> nth=0', { index: 0 }).catch(() => {});
await A.reload(); await A.waitForTimeout(800);
const st = await A.evaluate(() => JSON.parse(localStorage.getItem('caissa:settings')));
console.log(st.board === 'green' && st.pieces === 'maestro' ? '✓ persisted after reload + other tab' : `✗ board=${st.board} pieces=${st.pieces}`);
await A.goto('http://localhost:4173/#/design'); await A.reload(); await A.waitForTimeout(1000);
console.log('saved designs:', await A.$$eval('.design-row strong', (e) => e.map((x) => x.textContent)));
await A.screenshot({ path: '/home/user/shots/design.png' });
console.log(logs.join('\n') || 'no page errors');
await b.close();

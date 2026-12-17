// QA: drive the main interactive flows in a real browser
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1440, height: 950 } });
const errs = [];
p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push('ERR ' + m.text()); });
async function sq(square, orient = 'white') {
  const box = await p.locator('cg-board').first().boundingBox();
  const f = square.charCodeAt(0) - 97, r = +square[1] - 1;
  const s = box.width / 8;
  const x = orient === 'white' ? f : 7 - f, y = orient === 'white' ? 7 - r : r;
  return { x: box.x + s * (x + 0.5), y: box.y + s * (y + 0.5) };
}
async function move(from, to, o) { const a = await sq(from, o); const c = await sq(to, o); await p.mouse.click(a.x, a.y); await p.waitForTimeout(120); await p.mouse.click(c.x, c.y); await p.waitForTimeout(300); }
const step = async (name, fn) => { try { await fn(); console.log('✓', name); } catch (e) { console.log('✗', name, e.message.split('\n')[0]); } };

await step('play vs engine', async () => {
  await p.goto('http://localhost:4173/#/spielen');
  await p.waitForTimeout(800);
  await p.click('text=Partie starten');
  await p.waitForTimeout(800);
  await move('e2', 'e4');
  await p.waitForTimeout(2500);
  const n = await p.locator('.moves .mv:not(:empty)').count();
  if (n < 2) throw new Error('engine did not reply, moves=' + n);
  await p.screenshot({ path: '/home/user/shots/qa_play.png' });
});
await step('opening course learn mode', async () => {
  await p.goto('http://localhost:4173/#/akademie/italian/moves');
  await p.waitForTimeout(800);
  await p.click('text=2. Selbst spielen');
  await p.waitForTimeout(600);
  await move('e2', 'e4');
  await p.waitForTimeout(1200);
  await move('d2', 'd4'); // wrong on purpose (expected Nf3)
  await p.waitForTimeout(400);
  const txt = await p.locator('.notice.bad').first().textContent();
  if (!txt.includes('nicht')) throw new Error('no wrong feedback: ' + txt);
  await move('g1', 'f3');
  await p.waitForTimeout(400);
  const ok = await p.locator('.notice.good').first().textContent();
  if (!ok.includes('Sf3')) throw new Error('no good feedback: ' + ok);
  await p.screenshot({ path: '/home/user/shots/qa_course.png' });
});
await step('tactics puzzle shows & fails/solves', async () => {
  await p.goto('http://localhost:4173/#/taktik');
  await p.waitForTimeout(1500);
  await p.click('text=Lösung zeigen');
  await p.waitForTimeout(3000);
  const t = await p.locator('.notice.bad').first().textContent();
  if (!t.includes('Lösung')) throw new Error('no solution');
  await p.click('text=Nächste Aufgabe');
  await p.waitForTimeout(1200);
  await p.screenshot({ path: '/home/user/shots/qa_tactics.png' });
});
await step('editor -> analyse', async () => {
  await p.goto('http://localhost:4173/#/editor');
  await p.waitForTimeout(800);
  await p.click('text=Leeres Brett');
  await p.locator('.btn[title="K"]').click();
  const a = await sq('e1'); await p.mouse.click(a.x, a.y);
  await p.locator('.btn[title="k"]').click();
  const c = await sq('e8'); await p.mouse.click(c.x, c.y);
  await p.locator('.btn[title="Q"]').click();
  const d = await sq('d1'); await p.mouse.click(d.x, d.y);
  await p.waitForTimeout(300);
  const fen = await p.locator('code.mono').first().textContent();
  if (!fen.startsWith('4k3/8/8/8/8/8/8/3QK3')) throw new Error('fen ' + fen);
  await p.click('text=Stellung analysieren');
  await p.waitForTimeout(3000);
  const lines = await p.locator('.engine-line').count();
  if (!lines) throw new Error('no engine lines');
  await p.screenshot({ path: '/home/user/shots/qa_editor.png' });
});
await step('trainer line', async () => {
  await p.goto('http://localhost:4173/#/trainer/sicilian');
  await p.waitForTimeout(800);
  await p.locator('.swatch').first().click();
  await p.waitForTimeout(1500); // white plays e4 automatically
  await move('c7', 'c5', 'black');
  await p.waitForTimeout(400);
  const ok = await p.locator('.notice.good').first().textContent();
  if (!ok.includes('c5')) throw new Error(ok);
});
await step('light theme toggle', async () => {
  await p.goto('http://localhost:4173/#/');
  await p.waitForTimeout(500);
  await p.click('[aria-label="Heller Modus"]');
  await p.waitForTimeout(500);
  const th = await p.evaluate(() => document.documentElement.dataset.theme);
  if (th !== 'ivory') throw new Error(th);
  await p.screenshot({ path: '/home/user/shots/qa_light.png' });
  await p.click('[aria-label="Dunkler Modus"]');
});
console.log(errs.length ? errs.join('\n') : 'no console errors');
await b.close();

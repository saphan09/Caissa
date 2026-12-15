// QA (phone): making moves against Stockfish must not scroll the page; coordinates stay outside the pieces.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await (await b.newContext({ viewport: { width: 390, height: 760 }, deviceScaleFactor: 2, hasTouch: true })).newPage();
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto('http://localhost:4173/#/spielen'); await p.waitForTimeout(800);
console.log('coords setting:', await p.evaluate(() => JSON.parse(localStorage.getItem('caissa:settings')).coords));
await p.click('text=Partie starten'); await p.waitForTimeout(800); console.log('after start scrollY', await p.evaluate(() => window.scrollY)); await p.screenshot({ path: '/tmp/start.png', scale: 'css' });
async function sq(s) { const bx = await p.locator('.cg-wrap').first().boundingBox(); const f = s.charCodeAt(0) - 97, r = +s[1] - 1; return { x: bx.x + (f + 0.5) * bx.width / 8, y: bx.y + (7.5 - r) * bx.height / 8 }; }
async function move(a, c) { const A = await sq(a); await p.mouse.click(A.x, A.y); await p.waitForTimeout(150); const C = await sq(c); await p.mouse.click(C.x, C.y); }
const plan = [['e2', 'e4'], ['g1', 'f3'], ['f1', 'c4'], ['b1', 'c3'], ['d2', 'd3'], ['c1', 'e3'], ['h2', 'h3'], ['a2', 'a3'], ['b2', 'b4'], ['g2', 'g3'], ['a3', 'a4'], ['h3', 'h4'], ['c3', 'b5'], ['f3', 'g5']];
let maxJump = 0;
for (const [a, c] of plan) {
  const y0 = await p.evaluate(() => window.scrollY);
  await move(a, c); await p.waitForTimeout(2200);
  const y1 = await p.evaluate(() => window.scrollY);
  maxJump = Math.max(maxJump, Math.abs(y1 - y0));
}
console.log('final scrollY', await p.evaluate(() => [window.scrollY, ...[...document.querySelectorAll('*')].filter(e => e.scrollTop > 0).map(e => e.className + ':' + e.scrollTop)]));
const n = await p.locator('.moves .mv:not(:empty)').count();
console.log(`moves on list: ${n}, largest page jump: ${maxJump}px`, maxJump === 0 ? '✓ page stays put' : '✗ page scrolled');
await p.screenshot({ path: '/home/user/shots/play-scroll.png', scale: 'css' }); console.log(await p.evaluate(() => JSON.stringify(document.querySelector('.cg-wrap').getBoundingClientRect())));
console.log(errs.join('\n') || 'no page errors');
await b.close();

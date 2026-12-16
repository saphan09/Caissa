// QA: Mahagoni board with coordinates on the frame (outside & inside setting), phone + desktop.
import { chromium } from 'playwright-core';
const BOARDS = process.argv.slice(2).length ? process.argv.slice(2) : ['mahogany'];
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
for (const BOARD of BOARDS) for (const [name, vp] of [['phone', { width: 390, height: 760 }], ['desktop', { width: 1280, height: 900 }]]) {
  for (const coords of ['inside', 'outside']) {
    const p = await (await b.newContext({ viewport: vp, deviceScaleFactor: 2 })).newPage();
    const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto('http://localhost:4173/#/');
    await p.evaluate(([c, BOARD]) => { const k = 'caissa:settings'; const s = JSON.parse(localStorage.getItem(k) || '{}'); Object.assign(s, { board: BOARD, pieces: 'classic', coords: c, coordsV2: true }); localStorage.setItem(k, JSON.stringify(s)); }, [coords, BOARD]);
    await p.goto('http://localhost:4173/#/analyse'); await p.reload(); await p.waitForSelector('.cg-wrap coords'); await p.waitForTimeout(600);
    const bad = await p.evaluate(() => {
      const w = document.querySelector('.cg-wrap').getBoundingClientRect(); const sq = w.width / 8; const out = [];
      document.querySelectorAll('.cg-wrap coords.files coord').forEach((c, i) => { const r = c.getBoundingClientRect(); const cx = (r.left + r.right) / 2 - w.left; if (Math.abs(cx - (i + .5) * sq) > sq / 2 || r.top < w.bottom - 1) out.push('file' + i); });
      document.querySelectorAll('.cg-wrap coords.ranks coord').forEach((c, i) => { const r = c.getBoundingClientRect(); const cy = (r.top + r.bottom) / 2 - w.top; if (Math.abs(cy - (7.5 - i) * sq) > sq / 2 || r.right > w.left + 1) out.push('rank' + i); });
      return out;
    });
    console.log(BOARD, name, coords, bad.length ? '✗ ' + bad : '✓ labels on the frame, aligned', errs.join('') || '');
    await p.locator('.board-shell').first().screenshot({ path: `/home/user/shots/board-${BOARD}-${name}-${coords}.png`, scale: 'css' });
    await p.context().close();
  }
}
await b.close();

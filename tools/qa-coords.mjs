// QA: board coordinates sit on the correct squares and are readable on every board.
import { chromium } from 'playwright-core';
const boards = process.argv.slice(2).length ? process.argv.slice(2) : ['brown', 'green', 'wood', 'ice'];
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
await p.goto('http://localhost:4173/#/');
for (const board of boards) {
  for (const coords of ['inside', 'outside']) {
    await p.evaluate(([bd, c]) => { const k = 'caissa:settings'; const s = JSON.parse(localStorage.getItem(k) || '{}'); s.board = bd; s.coords = c; localStorage.setItem(k, JSON.stringify(s)); }, [board, coords]);
    await p.goto('http://localhost:4173/#/analyse'); await p.reload(); await p.waitForSelector('.cg-wrap coords', { timeout: 8000 }); await p.waitForTimeout(400);
    // check each label lies inside its square
    const res = await p.evaluate(() => {
      const wrap = document.querySelector('.cg-wrap'); const r = wrap.getBoundingClientRect(); const sq = r.width / 8; const out = [];
      const black = wrap.classList.contains('orientation-black');
      document.querySelectorAll('.cg-wrap coords.files coord').forEach((c) => { const cr = c.getBoundingClientRect(); const i = 'abcdefgh'.indexOf(c.textContent); const col = black ? 7 - i : i; const cx = (cr.left + cr.right) / 2 - r.left; if (cx < col * sq || cx > (col + 1) * sq) out.push('file ' + c.textContent); });
      document.querySelectorAll('.cg-wrap coords.ranks coord').forEach((c) => { const cr = c.getBoundingClientRect(); const n = +c.textContent; const row = black ? n - 1 : 8 - n; const cy = (cr.top + cr.bottom) / 2 - r.top; if (cy < row * sq || cy > (row + 1) * sq) out.push('rank ' + c.textContent); });
      return out;
    });
    console.log(board, coords, res.length ? '✗ ' + res.join(',') : '✓ all labels on their squares');
    await p.locator('.board-shell').first().screenshot({ path: `/home/user/shots/coords-${board}-${coords}.png` });
  }
}
await b.close();

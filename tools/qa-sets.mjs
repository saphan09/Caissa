import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const prefix = process.argv[2] || 'caissa:';
for (const [set, board, w, h] of [['collector','marble',1440,900],['goldsilver','midnight',1440,900],['marble','lightwood',390,844]]) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.goto('http://localhost:4173/');
  await p.evaluate(([k,set,board]) => localStorage.setItem(k, JSON.stringify({ pieces: set, board })), [prefix+'settings', set, board]);
  await p.goto('http://localhost:4173/#/analyse'); await p.reload(); await p.waitForTimeout(1800);
  const el = await p.$('.board-shell'); await el.screenshot({ path: `/home/user/shots/set-${set}.png` });
  await p.close();
}
await b.close();

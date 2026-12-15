// QA: coordinates with the board flipped (black at the bottom).
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
await p.goto('http://localhost:4173/#/');
await p.evaluate(() => { const k = 'caissa:settings'; const s = JSON.parse(localStorage.getItem(k) || '{}'); s.board = 'brown'; s.coords = 'inside'; localStorage.setItem(k, JSON.stringify(s)); });
await p.goto('http://localhost:4173/#/analyse'); await p.reload(); await p.waitForSelector('.cg-wrap coords');
await p.locator('button:has-text("Drehen"), button[title*="Drehen"], button:has-text("⇅")').first().click();
await p.waitForTimeout(500);
console.log(await p.evaluate(() => document.querySelector('.cg-wrap').className));
await p.locator('.board-shell').first().screenshot({ path: '/home/user/shots/coords-black.png', scale: 'css' });
await b.close();

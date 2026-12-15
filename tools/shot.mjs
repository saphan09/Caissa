// Screenshot helper for manual QA: node tools/shot.mjs <hash> <out.png> [waitMs] [width] [height]
import { chromium } from 'playwright-core';
const [hash = '/', out = '/home/user/shots/s.png', wait = '1500', w = '1440', h = '900'] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } });
const logs = [];
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(m.type() + ': ' + m.text()); });
p.on('pageerror', (e) => logs.push('PAGEERROR: ' + e.message));
await p.goto('http://localhost:4173/#' + hash);
await p.waitForTimeout(+wait);
await p.screenshot({ path: out });
console.log(logs.join('\n') || 'no console errors');
await b.close();

// Batch screenshots: node tools/shots.mjs w h hash1 hash2 ...
import { chromium } from 'playwright-core';
const [w, h, ...hashes] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } });
p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
p.on('console', (m) => { if (m.type() === 'error') console.log('ERR', m.text()); });
for (const hs of hashes) {
  await p.goto('http://localhost:4173/#' + hs);
  await p.waitForTimeout(2200);
  const name = hs.replace(/[^a-z0-9]+/gi, '_') || 'root';
  await p.screenshot({ path: `/home/user/shots/${name}_${w}.png` });
  console.log('shot', name);
}
await b.close();

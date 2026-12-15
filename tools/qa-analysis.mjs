// QA: import a PGN via the UI and wait for the Stockfish analysis
import { chromium } from 'playwright-core';
const PGN = `[Event "Test"]
[White "Ich"]
[Black "Gegner"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3# 0-1`;
const PGN2 = `[Event "Test2"]
[White "Ich"]
[Black "Gegner"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. Bc4 Bg4 4. Nc3 g6 5. Nxe5 Bxd1 6. Bxf7+ Ke7 7. Nd5# 1-0`;
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(m.type() + ': ' + m.text()); });
p.on('pageerror', (e) => logs.push('PAGEERROR: ' + e.message));
await p.goto('http://localhost:4173/#/import');
await p.waitForTimeout(800);
await p.click('text=PGN einfügen');
await p.fill('textarea', PGN2);
await p.selectOption('select', 'w');
await p.click('button:has-text("Importieren")');
await p.waitForTimeout(1500);
console.log('url', p.url());
const t0 = Date.now();
for (let i = 0; i < 90; i++) {
  if (await p.locator('text=Klassifizierung').count()) break;
  await p.waitForTimeout(1000);
}
console.log('analysis done in', (Date.now() - t0) / 1000, 's');
await p.keyboard.press('End');
await p.waitForTimeout(300);
for (let k = 0; k < 4; k++) await p.keyboard.press('ArrowLeft');
await p.waitForTimeout(2500);
await p.screenshot({ path: '/home/user/shots/analysis.png' });
console.log(logs.join('\n') || 'no console errors');
await b.close();

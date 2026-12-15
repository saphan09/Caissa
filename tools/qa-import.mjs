// QA: chess.com import when the page may not reach api.chess.com (sandboxed preview).
// usage: node tools/qa-import.mjs <user> <monthly.pgn>
import { chromium } from 'playwright-core';
import { readFileSync } from 'fs';
const [user = 'hikaru', pgnFile] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1180, height: 900 } });
const logs = []; p.on('pageerror', (e) => logs.push(e.message));
await p.route('https://api.chess.com/**', (r) => r.abort('blockedbyclient'));
await p.goto('http://localhost:4173/#/import');
await p.fill('input.input', user);
await p.click('text=Partien abrufen');
await p.waitForSelector('text=Direkter Abruf hier nicht möglich', { timeout: 10000 });
console.log('✓ fallback shown, links:', await p.$$eval('a[href*="api.chess.com"]', (a) => a.map((x) => x.href).slice(0, 2)));
if (pgnFile) {
  // simulate a paste (fill() types too slowly for a 500 KB month of games)
  await p.$eval('textarea[placeholder*="PGN-Text hier"]', (el, v) => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, readFileSync(pgnFile, 'utf8'));
  await p.click('text=Eingefügte Partien importieren');
  await p.waitForSelector('text=/Partien importiert|neu/', { timeout: 20000 });
  console.log('✓ pasted games imported');
  await p.goto('http://localhost:4173/#/partien'); await p.waitForTimeout(1500);
  console.log('rows on Meine Partien:', await p.$$eval('tr', (r) => r.length));
}
await p.screenshot({ path: '/home/user/shots/import.png' });
console.log(logs.join('\n') || 'no page errors');
await b.close();

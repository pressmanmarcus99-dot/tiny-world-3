// Threads & Treads: try clothes on, buy shoes that make you faster, and another player sees what you wear.  npm run e2e:store
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(process.env.E2E_OUT ?? join(root, 'e2e-out'));
await mkdir(outDir, { recursive: true });
const port = process.env.E2E_PORT ?? '8108';
const server = spawn(process.execPath, [join(root, 'scripts/dev.mjs')], { env: { ...process.env, PORT: port, WORLD_DATA: join(outDir, `store-${Date.now()}.json`) }, stdio: 'ignore' });
const url = `http://localhost:${port}/`;
for (let i = 0; i < 80; i++) { try { if ((await fetch(url)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 150)); }
const results = [];
const check = (n, ok, d = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  — ' + d : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const problems = [];
const open = async (ctx) => {
  const p = await ctx.newPage();
  p.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error') problems.push(`console.error: ${m.text()}`); });
  await p.goto(url + '?directdoors');
  await p.waitForFunction(() => window.__f1 && window.__f1.watch.active && window.__f1.world.phone);
  await p.evaluate(() => { window.__f1.watch.wallet.data.adFree = true; });
  return p;
};
try {
  const a = await open(await browser.newContext({ viewport: { width: 960, height: 540 } }));
  const b = await open(await browser.newContext({ viewport: { width: 960, height: 540 } }));
  const W = (p) => p.evaluate(() => window.__f1.watch.debug());
  await a.evaluate(() => window.__f1.watch.devGoto('threads'));
  await b.evaluate(() => window.__f1.watch.devGoto('threads', 6));
  await a.waitForTimeout(700);
  check('a prompt offers entry at the clothing store', /THREADS/i.test((await W(a)).prompt || ''), (await W(a)).prompt);
  await a.keyboard.press('KeyE');
  await a.waitForTimeout(400);
  check('E opens the store', (await W(a)).panel === 'store', (await W(a)).panel);
  const tabs = await a.$$eval('#w-panel button[data-panel^="tab:"]', (e) => e.map((x) => x.dataset.panel));
  check('shoe department, tops, bottoms, hats, glasses, hair and skin tabs', tabs.length === 7 && tabs.includes('tab:shoes') && tabs.includes('tab:skin'), tabs.join(','));
  const shoes = await a.$$eval('#w-panel button[data-panel^="item:"]', (e) => e.length);
  check('tons of different shoes are on the shelves', shoes >= 25, String(shoes));
  await a.evaluate(() => { window.__f1.watch.wallet.data.money = 1000; });
  await a.click('#w-panel button[data-panel="item:runner"]');
  await a.waitForTimeout(200);
  check('trying shoes on shows the price to buy and does not charge you', (await a.$('#w-panel button[data-panel="buy"]')) !== null && (await a.evaluate(() => window.__f1.watch.wallet.data.money)) === 1000);
  await a.screenshot({ path: join(outDir, 'store-tryon.png') });
  await a.click('#w-panel button[data-panel="buy"]');
  await a.waitForTimeout(200);
  const own = await a.evaluate(() => ({ money: window.__f1.watch.wallet.data.money, owned: window.__f1.watch.wallet.data.wardrobe, look: window.__f1.watch.wallet.data.look }));
  check('buying charges once and you own the shoes', own.money === 840 && own.owned.includes('shoes:runner') && /runner/.test(own.look), JSON.stringify(own));
  for (const t of ['top', 'hat', 'glasses', 'hair', 'skin', 'bottom']) { await a.click(`#w-panel button[data-panel="tab:${t}"]`); await a.waitForTimeout(80); }
  await a.click('#w-panel button[data-panel="tab:top"]');
  await a.click('#w-panel button[data-panel="item:hoodie"]');
  await a.click('#w-panel button[data-panel="buy"]');
  await a.click('#w-panel button[data-panel="colour"]');
  await a.click('#w-panel button[data-panel="tab:hat"]');
  await a.click('#w-panel button[data-panel="item:cap"]');
  await a.click('#w-panel button[data-panel="buy"]');
  await a.click('#w-panel button[data-panel="save"]');
  await a.waitForTimeout(500);
  const sp = await a.evaluate(() => window.__f1.watch.walker.speedMul);
  check('the shoes you bought make you faster', Math.abs(sp - 1.12) < 0.001, String(sp));
  await a.screenshot({ path: join(outDir, 'store-wearing.png') });
  // walk the same time in plain trainers and in runners
  await a.evaluate(() => { const w = window.__f1.watch; w.devGoto('realty', 8); w.walker.yaw = 0; });
  const x0 = await a.evaluate(() => window.__f1.watch.walker.x);
  await a.keyboard.down('KeyW'); await a.waitForTimeout(1500); await a.keyboard.up('KeyW');
  const d1 = (await a.evaluate(() => window.__f1.watch.walker.x)) - x0;
  check('you cover real ground', d1 > 2, d1.toFixed(1));
  await b.waitForFunction(() => window.__f1.world.crowd.some((p) => p.lk), null, { timeout: 8000 }).catch(() => {});
  const seen = await b.evaluate(() => window.__f1.world.crowd.find((p) => p.lk)?.lk ?? '');
  check('another player sees what you wear', /runner/.test(seen) && /hoodie/.test(seen) && /cap/.test(seen), seen);
  // reload: still wearing it
  await a.reload();
  await a.waitForFunction(() => window.__f1 && window.__f1.watch.active && window.__f1.world.phone);
  const again = await a.evaluate(() => ({ owned: window.__f1.watch.wallet.data.wardrobe.length, look: window.__f1.watch.wallet.data.look }));
  check('your wardrobe is saved', again.owned === 3 && /runner/.test(again.look), JSON.stringify(again));
  check('no page errors', problems.length === 0, problems.slice(0, 3).join(' | '));
} finally {
  await browser.close();
  server.kill();
}
process.exit(results.every(Boolean) ? 0 : 1);

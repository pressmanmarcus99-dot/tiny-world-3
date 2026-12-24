// City sightseeing: buys every kind of property, then screenshots houses, streets and districts from the pavement. npm run e2e:city
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(process.env.E2E_OUT ?? join(root, 'e2e-out'));
await mkdir(outDir, { recursive: true });
const port = process.env.E2E_PORT ?? '8112';
const server = spawn(process.execPath, [join(root, 'scripts/dev.mjs')], { env: { ...process.env, PORT: port }, stdio: 'ignore' });
const url = `http://localhost:${port}/`;
for (let i = 0; i < 80; i++) { try { if ((await fetch(url)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 120)); }
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
const sleep = (ms) => page.waitForTimeout(ms);
await page.goto(url + '?localworld');
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForFunction(() => window.__f1 && window.__f1.watch.active);
await sleep(600);
const shot = (n) => page.screenshot({ path: join(outDir, `city-${n}.png`) });
const look = (x, y, yaw) => page.evaluate(([x, y, yaw]) => { const w = window.__f1.watch; w.walker.x = x; w.walker.y = y; w.walker.yaw = yaw; }, [x, y, yaw]);
await page.evaluate(() => { const w = window.__f1.watch; w.wallet.data.money = 5e6; for (const t of ['cabin', 'loft', 'house', 'mansion', 'cabin', 'house']) w.wallet.buyProperty(t); w.publishResidence(); });
await sleep(1500);
const lots = await page.evaluate(() => window.__f1.watch.world.lots.map((l) => ({ lot: l.lot, type: l.typeId })));
console.log('lots', JSON.stringify(lots));
const spots = await page.evaluate(({ lots }) => {
  const w = window.__f1.watch;
  return lots.map((l) => { const d = window.__LOTS?.[l.lot]; return d; });
}, { lots });
for (const l of lots) {
  await page.evaluate((i) => window.__f1.watch.devGoto('lot' + i, 14), l.lot);
  await sleep(200);
  // step back from the door, away from the house, and look at it
  const info = await page.evaluate((i) => { const w = window.__f1.watch; return { x: w.walker.x, y: w.walker.y }; }, l.lot);
  await sleep(100);
  await shot(`${l.type}-${l.lot}`);
}
for (const id of ['trattoria', 'steak', 'apt1', 'stadium', 'hospital', 'cinema', 'burger']) { await page.evaluate((i) => window.__f1.watch.devGoto(i, 16), id); await sleep(250); await shot(id); }
// a wide look down some streets
await look(-20, -40, Math.PI / 2); await sleep(300); await shot('grand-north');
await look(-60, -23, 0); await sleep(300); await shot('grand-east');
await look(20, 90, -Math.PI / 2); await sleep(300); await shot('stadium-drive');
console.log(errs.length ? 'ERRORS ' + errs.join('|') : 'no page errors');
await browser.close(); server.kill();

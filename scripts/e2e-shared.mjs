// Two players on the same flight, and two in the same city plaza, see each other.  npm run e2e:shared
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(process.env.E2E_OUT ?? join(root, 'e2e-out'));
await mkdir(outDir, { recursive: true });
const port = process.env.E2E_PORT ?? '8121';
const server = spawn(process.execPath, [join(root, 'scripts/dev.mjs')], { env: { ...process.env, PORT: port }, stdio: 'ignore' });
const url = `http://localhost:${port}/`;
for (let i = 0; i < 80; i++) { try { if ((await fetch(url)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 120)); }
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const errs = [];
const open = async (n) => {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 600 } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push(n + ': ' + e.message));
  await p.goto(url);
  await p.waitForFunction(() => window.__f1 && window.__f1.watch.active);
  await p.waitForTimeout(800);
  return p;
};
const A = await open('A'), B = await open('B');
const W = (p, fn, a) => p.evaluate(fn, a);
const seen = (p) => W(p, () => window.__f1.watch.world.crowd.map((x) => ({ n: x.name, x: x.x, y: x.y, z: x.z })));
const st = (p) => W(p, () => ({ state: window.__f1.watch.state, place: window.__f1.watch.world.crowdPlace, trip: window.__f1.watch.wallet.data.travel.trip }));
for (const p of [A, B]) await W(p, () => { const w = window.__f1.watch; w.wallet.data.money = 20000; });
// board in the first part of a game hour so both get the same service
const ms = await A.evaluate(() => Date.now() % 60000);
if (ms > 15000) await A.waitForTimeout(60000 - ms + 1500);
for (const p of [A, B]) {
  await p.evaluate(() => window.__f1.watch.devGoto('airterm', 0.5));
  await p.waitForTimeout(300);
  await p.keyboard.press('KeyE');
  await p.waitForTimeout(400);
  await p.locator('.panel.center button', { hasText: 'Sunport' }).first().click();
  await p.waitForTimeout(800);
}
const a = await st(A), b = await st(B);
ok(a.state === 'away' && b.state === 'away', 'both aboard: ' + a.state + b.state);
ok(a.trip && b.trip && a.trip.depart === b.trip.depart, 'same service');
await A.waitForTimeout(1800);
await W(A, () => { const w = window.__f1.watch; w.walker.x = w.scape.start.x + 1; });
await A.waitForTimeout(1500);
const sa = await seen(A), sb = await seen(B);
ok(sa.length === 1 && sb.length === 1, `each sees the other on the plane: ${JSON.stringify(sa)} ${JSON.stringify(sb)}`);
ok(sb.length === 1 && Math.abs(sb[0].x - (await W(A, () => window.__f1.watch.walker.x))) < 0.5, 'B sees A at the right place in the cabin');
await A.screenshot({ path: join(outDir, 'shared-flight.png') });
// a city plaza
for (const p of [A, B]) await W(p, () => { const w = window.__f1.watch; const t = w.wallet.data.travel; t.trip = null; t.where = 'pinecrest'; w.enterAway(); });
await A.waitForTimeout(2000);
ok((await seen(A)).length === 1 && (await seen(B)).length === 1, 'both see each other in the Pinecrest plaza');
await W(B, () => { const w = window.__f1.watch; const t = w.wallet.data.travel; t.where = 'sunport'; w.enterAway(); });
await A.waitForTimeout(1800);
ok((await seen(A)).length === 0, 'when B goes to another city, A sees nobody');
// ---- gifts between players
const phoneB = await W(B, () => window.__f1.watch.world.phone);
await W(A, () => { const w = window.__f1.watch; w.wallet.stowShelf('hardware', { id: 'jerry', name: 'Fuel can', fill: 0, mood: 0, fx: 'fuel' }); });
const msg = await W(A, (n) => window.__f1.watch.bagApp.onGift('hardware:jerry', n), phoneB);
await A.waitForTimeout(1200);
ok(msg === 'Sending…' && !(await W(A, () => window.__f1.watch.wallet.data.bag['hardware:jerry'])), 'A hands over the fuel can: ' + msg);
ok((await W(B, () => window.__f1.watch.world.gifts.length)) === 1, 'B has a present waiting');
await W(B, () => { const w = window.__f1.watch; w.bagApp.onAccept(w.world.gifts[0].id); });
await B.waitForTimeout(1200);
ok(await W(B, () => window.__f1.watch.wallet.data.bag['hardware:jerry']?.fx === 'fuel'), 'B accepts it and it is in B\'s bag');
ok((await W(B, () => window.__f1.watch.world.gifts.length)) === 0, 'the waiting list is empty again');
await W(A, (n) => window.__f1.watch.bagApp.onGift('hardware:jerry', n), phoneB);
await A.waitForTimeout(800);
ok((await W(B, () => window.__f1.watch.world.gifts.length)) === 0, 'nothing is sent when you have nothing to give');
ok(errs.length === 0, 'no page errors ' + errs.join('|'));
console.log(`shared e2e: ${pass} pass, ${fail} fail`);
await browser.close(); server.kill();
process.exit(fail ? 1 : 0);

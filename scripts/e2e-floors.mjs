// A house with more floors: staircase between them, taller outside.  npm run e2e:floors
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(process.env.E2E_OUT ?? join(root, 'e2e-out'));
await mkdir(outDir, { recursive: true });
const port = process.env.E2E_PORT ?? '8132';
const server = spawn(process.execPath, [join(root, 'scripts/dev.mjs')], { env: { ...process.env, PORT: port }, stdio: 'ignore' });
const url = `http://localhost:${port}/`;
for (let i = 0; i < 80; i++) { try { if ((await fetch(url)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 120)); }
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
const sleep = (ms) => page.waitForTimeout(ms);
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const W = (fn, arg) => page.evaluate(fn, arg);
try {
  await page.goto(url + '?localworld');
  await page.waitForFunction(() => window.__f1 && window.__f1.watch.active);
  await sleep(800);
  await W(() => { const w = window.__f1.watch; const wl = w.wallet; wl.data.money = 1e6; const pid = wl.buyProperty('house'); wl.moveIn(pid); w.enter('home'); w.publishResidence(); });
  await sleep(1500);
  const lot0 = await W(() => window.__f1.watch.world.lots.map((l) => ({ lot: l.lot, floors: l.floors })));
  ok(lot0.length === 1 && (lot0[0].floors ?? 1) === 1, 'one floor published: ' + JSON.stringify(lot0));
  // build a floor in the editor UI
  await W(() => window.__f1.watch.ui.showEditor(true, window.__f1.watch.wallet));
  await sleep(400);
  await page.click('#w-tab-build'); await sleep(200);
  ok((await page.textContent('#w-editor')).includes('Build another floor'), 'the editor offers another floor');
  await page.click('text=/Build \\$/');
  await sleep(400);
  ok(await W(() => window.__f1.watch.wallet.floors === 2 && window.__f1.watch.wallet.level === 1), 'the floor is built and the editor switches to it');
  ok(!!(await page.$('#w-floor-1')), 'a Floor 2 tab shows in every editor tab');
  await page.screenshot({ path: join(outDir, 'floors-editor.png') });
  await W(() => { const w = window.__f1.watch; w.ui.showEditor(false, w.wallet); w.wallet.setLevel(0); });
  // walk to the stairs on the ground floor and go up
  const at = (lvl) => W((lvl) => {
    const w = window.__f1.watch; const wl = w.wallet; wl.setLevel(lvl);
    const st = wl.items.find((i) => i.kind === 'stairs'); const p = w.constructor ? null : null; return st ? { x: st.x, y: st.y, rot: st.rot } : null;
  }, lvl);
  const st0 = await at(0);
  ok(!!st0, 'ground floor has stairs');
  await W(() => { const w = window.__f1.watch; w.wallet.setLevel(0); const st = w.wallet.items.find((i) => i.kind === 'stairs'); w.walker.x = (st.x + 1) * 0.5; w.walker.y = (st.y + 2) * 0.5 + 1.3; w.walker.yaw = 0; });
  await sleep(300);
  const prompt = await W(() => window.__f1.watch.prompt);
  ok(/go upstairs/.test(prompt), 'prompt offers the stairs: ' + prompt);
  await page.keyboard.press('KeyE');
  await sleep(500);
  ok(await W(() => window.__f1.watch.wallet.level === 1), 'E takes you up a floor');
  await page.screenshot({ path: join(outDir, 'floors-upstairs.png') });
  const p2 = await W(() => window.__f1.watch.prompt);
  await W(() => { const w = window.__f1.watch; const st = w.wallet.items.find((i) => i.kind === 'stairs'); w.walker.x = (st.x + 1) * 0.5; w.walker.y = (st.y + 2) * 0.5 + 1.3; });
  await sleep(300);
  await page.keyboard.press('KeyE');
  await sleep(500);
  ok(await W(() => window.__f1.watch.wallet.level === 0), 'E on the top floor takes you back down');
  // the outside is taller
  await W(() => window.__f1.watch.publishResidence());
  await sleep(1500);
  const lot1 = await W(() => window.__f1.watch.world.lots.map((l) => ({ lot: l.lot, floors: l.floors })));
  ok(lot1[0]?.floors === 2, 'the published house has 2 floors: ' + JSON.stringify(lot1));
  await W((lot) => { const w = window.__f1.watch; w.devGoto('lot' + lot, 16); }, lot1[0].lot);
  await sleep(1200);
  await page.screenshot({ path: join(outDir, 'floors-outside.png') });
} catch (e) { ok(false, 'script ran: ' + e.stack); }
ok(errs.length === 0, 'no page errors: ' + errs.join(' | '));
console.log(`${pass} passed, ${fail} failed`);
await browser.close(); server.kill();
process.exit(fail ? 1 : 0);

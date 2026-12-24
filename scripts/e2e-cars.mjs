// Cars: dealership, used lot, driving, fuel, repairs, private sale.  npm run e2e:cars
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(process.env.E2E_OUT ?? join(root, 'e2e-out'));
await mkdir(outDir, { recursive: true });
const port = process.env.E2E_PORT ?? '8118';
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
await page.goto(url + '?localworld');
await W(() => { window.__f1.watch.wallet.data.money = 400000; });
const goto = (id, back = 0) => W(([id, back]) => window.__f1.watch.devGoto(id, back), [id, back]);
const panel = () => W(() => ({ open: window.__f1.watch.ui.panelOpen, kind: window.__f1.watch.ui.panelKind }));
const click = async (text) => { const b = page.locator('.panel.center button', { hasText: text }).first(); await b.click(); await sleep(150); };
const garage = () => W(() => window.__f1.watch.wallet.data.garage.map((c) => ({ ...c })));
const money = () => W(() => window.__f1.watch.wallet.money);

const door = async () => {
  await page.keyboard.press('KeyE'); await sleep(300);
  if (await W(() => window.__f1.watch.scape?.kind === 'shop')) {
    await W(() => { const w = window.__f1.watch; const s = w.scape.spots.find((x) => x.id === 'desk'); w.walker.x = s.x; w.walker.y = s.y; w.walker.yaw = s.yaw; });
    await page.keyboard.press('KeyE'); await sleep(300);
  }
};
// ---- new car dealership
await goto('dealer', 0.5); await sleep(300);
await door();
let p = await panel();
ok(p.open && p.kind === 'motor:dealer', 'dealership panel opens: ' + JSON.stringify(p));
let m0 = await money();
await click('Pip Hatchback'); await sleep(200);
let g = await garage();
ok(g.length === 1 && g[0].model === 'pip' && g[0].park, 'bought a Pip with a parking spot: ' + JSON.stringify(g));
ok(m0 - (await money()) === 6800, 'paid the sticker price');
ok(g[0].fuel > 5 && g[0].fuel < 15, 'delivered with a quarter tank: ' + g[0].fuel);
await page.keyboard.press('Escape'); await sleep(100);
await W(() => window.__f1.watch.ui.hidePanel());

// ---- used lot
await goto('usedlot', 0.5); await sleep(300);
await door();
p = await panel();
ok(p.open && p.kind === 'motor:used', 'used lot panel opens: ' + JSON.stringify(p));
const nUsed = await page.locator('.panel.center button', { hasText: ' mi  ·  ' }).count();
ok(nUsed >= 8, 'used lot lists its stock: ' + nUsed);
await click(' mi  ·  ');
g = await garage();
ok(g.length === 2 && g[1].from && g[1].miles > 0, 'bought a used car: ' + JSON.stringify(g[1]));
await W(() => window.__f1.watch.ui.hidePanel());
await W(() => { const w = window.__f1.watch; w.wallet.data.driving = w.wallet.data.garage[0].id; });

// ---- get in and drive
const spot = (await garage())[0].park;
await W((s) => { const w = window.__f1.watch; w.walker.x = s.x + 1.5; w.walker.y = s.y + 1.5; w.state = 'town'; }, spot);
await sleep(300);
const pr = await W(() => window.__f1.watch.prompt);
ok(/get in your Pip/.test(pr), 'prompt offers the car: ' + pr);
await page.keyboard.press('KeyE'); await sleep(200);
ok(await W(() => !!window.__f1.watch.drv), 'got in the car');
const f0 = (await garage())[0].fuel;
await page.keyboard.down('KeyW'); await sleep(2500);
const spd = await W(() => window.__f1.watch.drv?.s.v ?? -1);
ok(spd > 4, 'accelerating: ' + spd);
await page.screenshot({ path: join(outDir, 'cars-driving.png') });
await page.keyboard.up('KeyW'); await sleep(200);
await page.keyboard.down('Space'); await sleep(1800); await page.keyboard.up('Space');
const here = await W(() => { const d = window.__f1.watch.drv; return d && { x: d.s.x, y: d.s.y, v: d.s.v }; });
ok(here && Math.hypot(here.x - spot.x, here.y - spot.y) > 5, 'the car moved: ' + JSON.stringify(here));
ok(here && Math.abs(here.v) < 0.5, 'handbrake stops it');
const f1 = await W(() => window.__f1.watch.wallet.data.garage[0].fuel);
ok(f1 < f0, `fuel went down ${f0} -> ${f1}`);
// crash into the dealership wall
await W(() => { const w = window.__f1.watch; const d = w.drv; const out = 'e'; d.s.x = -126.5 - 22; d.s.y = 16; d.s.yaw = 0; d.s.v = 0; });
const c0 = await W(() => window.__f1.watch.drv.car.cond);
await page.keyboard.down('KeyW'); await sleep(7500); await page.keyboard.up('KeyW');
await page.keyboard.down('Space'); await sleep(1500); await page.keyboard.up('Space');
const c1 = await W(() => window.__f1.watch.drv.car.cond);
const hv = await W(() => window.__f1.watch.drv.s.x);
const hy = await W(() => window.__f1.watch.drv.s.y);
ok(c1 < c0 - 1, `the crash dented it ${c0} -> ${c1}`);
ok(hv < -126.5 - 1.5, 'did not drive through the building: x=' + hv);
console.log('condition', c0, '->', c1, JSON.stringify(await W(() => window.__f1.watch.drv.s)));
await page.keyboard.press('KeyE'); await sleep(300);
ok(await W(() => !window.__f1.watch.drv), 'got out');
g = await garage();
ok(g[0].park && Math.hypot(g[0].park.x - hv, g[0].park.y - hy) < 0.5, 'the car stays where you left it');

// ---- garage: fill up and repair (the car must be there)
await W(() => { const w = window.__f1.watch; w.wallet.data.garage[0].cond = 50; w.wallet.data.garage[0].fuel = 2; });
await goto('carservice', 0.5); await sleep(300);
await door();
p = await panel();
ok(p.kind === 'motor:service', 'service panel opens');
let dis = await page.locator('.panel.center button', { hasText: 'FILL UP' }).first().isDisabled();
ok(dis, 'cannot fill up when the car is far away');
await W(() => { const w = window.__f1.watch; const q = w.wallet.data.garage[0]; q.park = { x: -83.7 - 8, y: 15, yaw: 0 }; w.ui.hidePanel(); });
await page.keyboard.press('KeyE'); await sleep(300);
m0 = await money();
await click('FILL UP');
g = await garage();
ok(g[0].fuel >= 37.9, 'tank full: ' + g[0].fuel);
const mFuel = m0 - (await money());
ok(mFuel > 50 && mFuel < 100, 'paid for ~36 L: ' + mFuel);
await click('REPAIR');
g = await garage();
ok(g[0].cond === 100, 'repaired');
await page.screenshot({ path: join(outDir, 'cars-service.png') });
await W(() => window.__f1.watch.ui.hidePanel());

// ---- list privately and wait for a buyer
await goto('usedlot', 0.5); await sleep(300);
await door();
await click('LIST IT PRIVATELY');
ok(!!(await garage())[0].listing, 'listed for sale');
await W(() => window.__f1.watch.ui.hidePanel());
await W(() => { window.__f1.watch.world.clockOffset += 20 * 60000; });
await page.keyboard.press('KeyE'); await sleep(300);
m0 = await money();
await click('SOLD:');
ok((await garage()).length === 1 && (await money()) > m0 + 1000, 'private sale paid out');
await W(() => window.__f1.watch.ui.hidePanel());

// ---- trade in against a new car
await W(() => { const w = window.__f1.watch; w.wallet.data.driving = w.wallet.data.garage[0].id; const c = w.wallet.data.garage[0]; c.park = { x: -126.5 - 8, y: 14, yaw: 0 }; });
await goto('dealer', 0.5); await sleep(300);
await door();
await click('TRADE IN YOUR CAR');
const sedan = await page.locator('.panel.center button', { hasText: 'Meridian Sedan' }).first().innerText();
ok(!/14,500/.test(sedan), 'trade-in credit lowers the price: ' + sedan);
await click('Meridian Sedan');
g = await garage();
ok(g.length === 1 && g[0].model === 'meridian', 'traded the old car in: ' + g.map((c) => c.model));
ok(errs.length === 0, 'no page errors ' + errs.join('|'));
console.log(`cars e2e: ${pass} pass, ${fail} fail`);
await browser.close(); server.kill();
process.exit(fail ? 1 : 0);

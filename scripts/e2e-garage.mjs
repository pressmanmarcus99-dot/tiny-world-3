// A garage on your house: it shows outside, you open the door, drive a car into a slot (it locks and you are put out), park a second, lower the door.  npm run e2e:garage
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(process.env.E2E_OUT ?? join(root, 'e2e-out'));
await mkdir(outDir, { recursive: true });
const port = process.env.E2E_PORT ?? '8134';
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
await page.waitForFunction(() => window.__f1 && window.__f1.watch.active);
await sleep(800);
await W(() => { const w = window.__f1.watch; const wl = w.wallet; wl.data.money = 1e6; const pid = wl.buyProperty('house'); wl.moveIn(pid); w.publishResidence(); });
await sleep(1200);
const lot = await W(() => { const w = window.__f1.watch; const p = w.wallet.data.props[0]; const info = w.world.lots.find((l) => l.address === w.world.homeAddrs[p.pid]); return info ? { lot: info.lot, pid: p.pid } : null; });
ok(!!lot, 'the house has a lot: ' + JSON.stringify(lot));
// buy a garage with a pump at the realty panel
await W(() => window.__f1.watch.showPlace('realty'));
await sleep(300);
const labels = await W(() => [...document.querySelectorAll('.panel.center button')].map((b) => b.textContent));
ok(labels.some((t) => /Garage \(two cars\)/.test(t)) && labels.some((t) => /fuel pump/.test(t)), 'realty offers garages: ' + JSON.stringify(labels.filter((t) => /arage|pump/.test(t))));
const m0 = await W(() => window.__f1.watch.wallet.money);
await page.locator('.panel.center button', { hasText: 'fuel pump' }).first().click(); await sleep(400);
ok((await W(() => window.__f1.watch.wallet.data.props[0].garage)) === 2, 'garage with pump built');
ok(m0 - (await W(() => window.__f1.watch.wallet.money)) === 28000, 'paid 28,000');
await W(() => window.__f1.watch.ui.hidePanel());
await sleep(1200);
const site = await W(() => { const w = window.__f1.watch; return w.ownGarages().map((g) => ({ slots: g.site.slots, door: g.site.doorSpot, inner: g.site.inner, out: g.site.outSpot, pump: g.site.pump })); });
ok(site.length === 1, 'the garage has a site: ' + JSON.stringify(site).slice(0, 200));
const S = site[0];
// two cars, one parked outside the garage door and one in the street
const ids = await W(([S]) => { const w = window.__f1.watch; w.state === 'town' || w.openTown(); const a = w.makeTestCar('pip', 0xcc2222, { x: S.out.x, y: S.out.y, yaw: S.out.yaw }); const b = w.makeTestCar('pip', 0x2222cc, { x: S.out.x + 7, y: S.out.y, yaw: S.out.yaw }); w.wallet.cars.forEach((c) => { c.fuel = 12; }); return [a, b]; }, [S]);
await W(([S]) => { const w = window.__f1.watch; w.walker.x = S.door.x; w.walker.y = S.door.y; w.walker.yaw = S.door.yaw; }, [S]);
await sleep(300);
let pr = await W(() => window.__f1.watch.prompt);
ok(/open the garage door/.test(pr), 'prompt offers to open the door: ' + pr);
await page.screenshot({ path: join(outDir, 'garage-closed.png') });
// closed: the inside is solid
await page.keyboard.press('KeyE'); await sleep(400);
ok(await W(() => window.__f1.watch.wallet.data.props[0].garageOpen === true), 'E opens the door');
await sleep(400);
await page.screenshot({ path: join(outDir, 'garage-open.png') });
// get in the first car and drive it straight in
const driveIn = async (id, slotN) => {
  await W(([id]) => { const w = window.__f1.watch; const c = w.wallet.cars.find((x) => x.id === id); w.walker.x = c.park.x + 1.5; w.walker.y = c.park.y; w.drv = null; }, [id]);
  await sleep(200);
  await page.keyboard.press('KeyE'); await sleep(250);
  ok(await W(([id]) => window.__f1.watch.drv?.car.id === id, [id]), 'got into ' + id);
  // aim it at the slot, from the street, and let the real driving code take it there
  await W(([S, id, n]) => { const w = window.__f1.watch; const sl = S.slots[n]; const back = 7; const dx = Math.cos(sl.yaw); const dy = Math.sin(sl.yaw); w.drv.s.x = sl.x - dx * back; w.drv.s.y = sl.y - dy * back; w.drv.s.yaw = sl.yaw; w.drv.s.v = 0; }, [S, id, slotN]);
  let gas = false, brake = false;
  for (let i = 0; i < 160; i++) {
    const st = await W(([S, n]) => { const w = window.__f1.watch; const d = w.drv; if (!d) return null; const sl = S.slots[n]; return { dist: Math.hypot(d.s.x - sl.x, d.s.y - sl.y), v: d.s.v }; }, [S, slotN]);
    if (!st) break;
    const wantGas = st.dist > 1.0 && st.v < 2.4;
    const wantBrake = st.v > 3;
    if (wantGas !== gas) { gas = wantGas; await (gas ? page.keyboard.down('KeyW') : page.keyboard.up('KeyW')); }
    if (wantBrake !== brake) { brake = wantBrake; await (brake ? page.keyboard.down('Space') : page.keyboard.up('Space')); }
    await sleep(50);
  }
  await page.keyboard.up('Space');
  await page.keyboard.up('KeyW');
  await sleep(200);
};
await driveIn(ids[0], 0);
let car0 = await W(([id]) => { const c = window.__f1.watch.wallet.cars.find((x) => x.id === id); return { slot: c.slot, park: c.park, drv: !!window.__f1.watch.drv }; }, [ids[0]]);
ok(car0.slot && !car0.drv, 'car 1 locked into a slot and you were put out: ' + JSON.stringify(car0));
await page.screenshot({ path: join(outDir, 'garage-parked-one.png') });
await driveIn(ids[1], 1);
let car1 = await W(([id]) => { const c = window.__f1.watch.wallet.cars.find((x) => x.id === id); return { slot: c.slot, drv: !!window.__f1.watch.drv, fuel: c.fuel }; }, [ids[1]]);
ok(car1.slot && car1.slot.n !== car0.slot.n && !car1.drv, 'car 2 locked into the other slot: ' + JSON.stringify(car1));
await page.screenshot({ path: join(outDir, 'garage-parked-two.png') });
// the pump fills them
await sleep(12000);
const fuels = await W(() => window.__f1.watch.wallet.cars.map((c) => Math.round(c.fuel)));
ok(fuels.every((f) => f > 15), 'the pump topped them up: ' + JSON.stringify(fuels));
// lower the door: nobody can walk in, and the cars are locked away
await W(([S]) => { const w = window.__f1.watch; w.walker.x = S.door.x; w.walker.y = S.door.y; w.walker.yaw = S.door.yaw; }, [S]);
await sleep(200);
pr = await W(() => window.__f1.watch.prompt);
ok(/lower the garage door/.test(pr), 'prompt offers to lower it: ' + pr);
await page.keyboard.press('KeyE'); await sleep(300);
ok(await W(() => window.__f1.watch.wallet.data.props[0].garageOpen === false), 'door lowered');
await page.screenshot({ path: join(outDir, 'garage-lowered.png') });
// raise again, take car 1 out
await page.keyboard.press('KeyE'); await sleep(300);
await W(([S]) => { const w = window.__f1.watch; w.walker.x = S.slots[0].x + 1; w.walker.y = S.slots[0].y; }, [S]);
await sleep(200);
await page.keyboard.press('KeyE'); await sleep(300);
const out = await W(() => { const w = window.__f1.watch; return { drv: !!w.drv, slot: w.drv?.car.slot, open: w.wallet.data.props[0].garageOpen, prompt: w.prompt, at: [w.walker.x, w.walker.y], cars: w.wallet.cars.map((c) => c.park) }; });
ok(out.drv && !out.slot, 'you can get back into a parked car and drive it: ' + JSON.stringify(out));
ok(errs.length === 0, 'no page errors: ' + errs.join(' | '));
console.log(`garage e2e: ${pass} passed, ${fail} failed`);
await browser.close(); server.kill();
process.exit(fail ? 1 : 0);

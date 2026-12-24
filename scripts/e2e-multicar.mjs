// Every car you own is drivable where it is parked.  npm run e2e:multicar
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const port = process.env.E2E_PORT ?? '8133';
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
await sleep(600);
// buy two cars at the dealer, the way the game does, then walk to each in turn
await W(() => {
  const w = window.__f1.watch;
  w.wallet.data.money = 500000;
  w.devGoto('dealer', 0.5);
});
await sleep(300);
const made = await W(() => {
  const w = window.__f1.watch;
  const a = w.makeTestCar('pip', 0xcc2222, { x: 10, y: 5, yaw: 0 });
  const b = w.makeTestCar('pip', 0x2222cc, { x: 30, y: 5, yaw: 0 });
  return [a, b];
});
ok(made[0] && made[1] && made[0] !== made[1], 'two cars exist: ' + JSON.stringify(made));
for (const [i, id] of made.entries()) {
  await W(([id]) => { const w = window.__f1.watch; const c = w.wallet.cars.find((x) => x.id === id); w.walker.x = c.park.x + 2; w.walker.y = c.park.y; w.drv = null; }, [id]);
  await sleep(250);
  await page.keyboard.press('KeyE'); await sleep(250);
  const st = await W(() => { const w = window.__f1.watch; return { driving: w.drv?.car.id, current: w.wallet.data.driving }; });
  ok(st.driving === id && st.current === id, `car ${i + 1} (${id}) can be entered even though it is not the newest: ${JSON.stringify(st)}`);
  await page.keyboard.press('KeyE'); await sleep(250);
  ok(await W(() => !window.__f1.watch.drv), `car ${i + 1}: got out again`);
}
ok(errs.length === 0, 'no page errors: ' + errs.join('|'));
console.log(`multicar e2e: ${pass} passed, ${fail} failed`);
await browser.close(); server.kill();
process.exit(fail ? 1 : 0);

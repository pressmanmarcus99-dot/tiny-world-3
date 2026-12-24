// A console hooked up to a TV plays the 3D battle royale; no Fake-Bucks are won, they are bought in the phone Store.  npm run e2e:console
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(process.env.E2E_OUT ?? join(root, 'e2e-out'));
await mkdir(outDir, { recursive: true });
const port = process.env.E2E_PORT ?? '8131';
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
  // a home with a TV and, to begin with, no console
  await W(() => {
    const w = window.__f1.watch; const wl = w.wallet;
    wl.data.money = 100000; wl.data.ticket = false;
    const pid = wl.buyProperty('house') ?? wl.buyProperty('studio');
    wl.moveIn(pid);
    wl.buyFurniture('tv_hd'); wl.buyFurniture('console_s');
    wl.place('tv_hd', 2, 2, 0);
    w.openHomeForTest ? w.openHomeForTest() : null;
    w.state = 'home'; w.tvOn = true;
  });
  const chNo = await W(() => window.__f1.watch.tvChannelList());
  ok(!chNo.includes('game'), 'no Games channel without a console: ' + chNo);
  await W(() => { const w = window.__f1.watch; w.wallet.place('console_s', 2, 6, 0); });
  const chYes = await W(() => window.__f1.watch.tvChannelList());
  ok(chYes.includes('game'), 'Games channel once a console is near the TV: ' + chYes);
  // far console is not hooked up
  // switch to the channel
  await W(() => { const w = window.__f1.watch; w.tvChannelId = 'game'; w.syncConsoleTv(); });
  await sleep(400);
  ok(!!(await page.$('#w-console')), 'the console title card shows on the TV');
  ok(/Fake-Bucks/.test(await page.textContent('#w-console')), 'card mentions Fake-Bucks');
  // buy Fake-Bucks in the phone store
  await W(() => { const w = window.__f1.watch; w.storeAction('fb100'); });
  const fb = await W(() => window.__f1.watch.wallet.data.fb);
  ok(fb === 100, 'bought 100 Fake-Bucks with game cash: ' + fb);
  const cash = await W(() => window.__f1.watch.wallet.money);
  ok(cash < 100000, 'game cash was spent: ' + cash);
  // launch the game
  await page.keyboard.press('Enter');
  await page.waitForSelector('#w-console-frame', { timeout: 5000 });
  const frame = page.frames().find((f) => f.url().includes('br/index.html'));
  ok(!!frame, 'the battle royale loads in a frame');
  await frame.waitForFunction(() => window.BR && window.BR.Progress && window.BR.Progress.consoleMode, null, { timeout: 15000 });
  await sleep(1200);
  const hostFb = await frame.evaluate(() => window.BR.Progress.load().fb);
  ok(hostFb === 100, 'the game shows the balance from the host: ' + hostFb);
  const noFb = await frame.evaluate(() => { const P = window.BR.Progress; const b = P.load().fb; P.addFb(500); return P.load().fb - b; });
  ok(noFb === 0, 'winning Fake-Bucks is disabled on a console: ' + noFb);
  const summ = await frame.evaluate(() => { const P = window.BR.Progress; const r = P.endMatch({ win: true, place: 1, kills: 3, minutes: 10, teamSize: 1 }); return r.fb; });
  ok(summ === 0, 'match summary pays 0 Fake-Bucks: ' + summ);
  await page.screenshot({ path: join(outDir, 'console-lobby.png') });
  // the controller the character holds
  ok(!!(await page.$('#w-pad')), 'the controller is drawn under the screen');
  const geo = await W(() => { const a = document.querySelector('#w-console').getBoundingClientRect(); const b = document.querySelector('#w-console-pad').getBoundingClientRect(); return { sBottom: a.bottom, sTop: a.top, pTop: b.top, pH: b.height, vh: innerHeight }; });
  ok(geo.sTop < geo.vh * 0.1 && geo.sBottom <= geo.pTop + 4 && geo.pH > geo.vh * 0.25, 'screen at the top, controller below it: ' + JSON.stringify(geo));
  const padBtn = () => W(() => [...document.querySelectorAll('#w-pad [data-down="1"]')].map((g) => g.getAttribute('data-btn')));
  await frame.click('#btnPlay');
  await sleep(2500);
  await page.mouse.move(640, 200);
  await page.mouse.down(); await sleep(250);
  ok((await padBtn()).includes('ZR'), 'shooting presses ZR: ' + (await padBtn()));
  await page.mouse.up(); await sleep(250);
  ok(!(await padBtn()).includes('ZR'), 'ZR releases');
  await page.keyboard.down('Space'); await sleep(250);
  ok((await padBtn()).includes('B'), 'jumping presses B: ' + (await padBtn()));
  await page.keyboard.up('Space');
  await page.keyboard.press('KeyE'); await sleep(60);
  ok((await padBtn()).includes('Y'), 'opening a chest / interacting presses Y: ' + (await padBtn()));
  await page.keyboard.down('KeyD'); await sleep(300);
  const ls = await W(() => document.querySelector('#w-pad circle[r="25"]').getAttribute('transform'));
  ok(/translate\(1[0-9]/.test(ls ?? ''), 'D tilts the left stick right: ' + ls);
  await page.keyboard.up('KeyD');
  // touching the controller drives the game
  const spot = (x, y) => W(([x, y]) => { const r = document.querySelector('#w-pad').getBoundingClientRect(); return { x: r.left + (x / 600) * r.width, y: r.top + (y / 310) * r.height }; }, [x, y]);
  const gm = (fn) => frame.evaluate(fn);
  await gm(() => document.exitPointerLock && document.exitPointerLock()); await sleep(300); // a mouse that has grabbed the game can't also touch the pad (touch screens never lock)
  let q = await spot(448, 42); // ZR
  await page.mouse.move(q.x, q.y); await page.mouse.down(); await sleep(250);
  ok(await gm(() => window.BR.Input.mouse.left === true), 'touching ZR fires in the game');
  await page.mouse.up(); await sleep(200);
  ok(await gm(() => window.BR.Input.mouse.left === false), 'letting go of ZR stops firing');
  q = await spot(450, 168); // B
  await page.mouse.move(q.x, q.y); await page.mouse.down(); await sleep(250);
  ok(await gm(() => window.BR.Input.keys.Space === true), 'touching B jumps');
  ok((await padBtn()).includes('B'), 'the touched B is drawn pressed');
  await page.mouse.up(); await sleep(150);
  q = await spot(150, 132); // left stick: drag up = walk forward
  await page.mouse.move(q.x, q.y); await page.mouse.down(); await page.mouse.move(q.x, q.y - 40, { steps: 4 }); await sleep(250);
  ok(await gm(() => window.BR.Pad.rLS[1] < -0.8), 'dragging the left stick up walks forward: ' + (await gm(() => JSON.stringify(window.BR.Pad.rLS))));
  await page.mouse.up(); await sleep(150);
  ok(await gm(() => window.BR.Pad.rLS[1] === 0), 'letting go centres the stick');
  q = await spot(392, 196); // right stick: drag right = turn right
  const yaw0 = await gm(() => window.BR.Pad.rRS[0]);
  await page.mouse.move(q.x, q.y); await page.mouse.down(); await page.mouse.move(q.x + 40, q.y, { steps: 4 }); await sleep(250);
  ok(await gm(() => window.BR.Pad.rRS[0] > 0.8), 'dragging the right stick looks that way');
  await page.mouse.up(); await sleep(150);
  q = await spot(450, 108); // X = reload (just must not crash)
  await page.mouse.move(q.x, q.y); await page.mouse.down(); await sleep(100); await page.mouse.up();
  await page.screenshot({ path: join(outDir, 'console-controller.png') });
  await page.keyboard.press('Escape'); await sleep(300);
  // spending reports back to the host
  await frame.evaluate(() => { const P = window.BR.Progress; P.load().fb -= 40; P.save(); });
  await sleep(300);
  ok((await W(() => window.__f1.watch.wallet.data.fb)) === 60, 'spending in the game lowers the host balance');
  await frame.evaluate(() => { const P = window.BR.Progress; P.load().fb += 9999; P.save(); });
  await sleep(300);
  ok((await W(() => window.__f1.watch.wallet.data.fb)) === 60, 'the game cannot raise the balance');
  // back to the TV
  await frame.evaluate(() => window.parent.postMessage({ type: 'br-exit' }, '*'));
  await sleep(400);
  ok(!(await page.$('#w-console-frame')) && !!(await page.$('#w-console')), 'Back to the TV returns to the card');
  await W(() => { const w = window.__f1.watch; w.tvChannelId = 'news'; w.syncConsoleTv(); });
  ok(!(await page.$('#w-console')), 'changing channel hides the card');
} catch (e) { ok(false, 'script ran: ' + e.stack); }
ok(errs.length === 0, 'no page errors: ' + errs.join(' | '));
console.log(`${pass} passed, ${fail} failed`);
await browser.close(); server.kill();
process.exit(fail ? 1 : 0);

// Workplaces: walk to the Harbor Construction door, start a shift and drive the forklift.  npm run e2e:jobs
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(process.env.E2E_OUT ?? join(root, 'e2e-out'));
await mkdir(outDir, { recursive: true });
const port = process.env.E2E_PORT ?? '8107';
const server = spawn(process.execPath, [join(root, 'scripts/dev.mjs')], { env: { ...process.env, PORT: port, WORLD_DATA: join(outDir, `jobs-${Date.now()}.json`) }, stdio: 'ignore' });
const url = `http://localhost:${port}/`;
for (let i = 0; i < 80; i++) { try { if ((await fetch(url)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 150)); }
const results = [];
const check = (n, ok, d = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  — ' + d : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const problems = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  const a = await ctx.newPage();
  a.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  a.on('console', (m) => { if (m.type() === 'error') problems.push(`console.error: ${m.text()}`); });
  await a.goto(url + '?directdoors');
  await a.waitForFunction(() => window.__f1 && window.__f1.watch.active && window.__f1.world.phone);
  await a.evaluate(() => { window.__f1.watch.wallet.data.adFree = true; });
  const W = () => a.evaluate(() => window.__f1.watch.debug());
  await a.evaluate((id) => window.__f1.watch.devGoto(id), 'construction');
  await a.waitForTimeout(600);
  check('a prompt offers entry at the construction door', /Harbor Construction/.test((await W()).prompt || ''), (await W()).prompt);
  await a.keyboard.press('KeyE');
  await a.waitForTimeout(400);
  check('E opens the job panel', (await W()).panel === 'job:construction', (await W()).panel);
  check('the job panel shows your employment status and the uniform note', /interview/i.test(await a.textContent('#w-panel')) && /uniform/i.test(await a.textContent('#w-panel')));
  await a.click('#w-panel button[data-panel="start:forklift"]');
  await a.waitForFunction(() => window.__f1.watch.debug().state === 'job' && window.__f1.watch.debug().job?.phase === 'play', null, { timeout: 8000 });
  check('the server gave a shift and the forklift job started', true);
  const s0 = (await W()).job.fork;
  await a.keyboard.down('KeyW');
  await a.waitForTimeout(1500);
  await a.keyboard.up('KeyW');
  const s1 = (await W()).job.fork;
  check('W drives the forklift forward', Math.hypot(s1.x - s0.x, s1.y - s0.y) > 1, `${s1.x.toFixed(1)},${s1.y.toFixed(1)}`);
  await a.keyboard.down('KeyR');
  await a.waitForTimeout(1500);
  await a.keyboard.up('KeyR');
  const s2 = (await W()).job.fork;
  check('R raises the forks', s2.forkH > 0.5, s2.forkH.toFixed(2));
  await a.keyboard.down('KeyA');
  await a.keyboard.down('KeyW');
  await a.waitForTimeout(1600);
  await a.keyboard.up('KeyW');
  await a.keyboard.up('KeyA');
  const s3 = (await W()).job.fork;
  check('A steers left', Math.abs(s3.yaw - s2.yaw) > 0.05, `${s2.yaw.toFixed(2)} -> ${s3.yaw.toFixed(2)}`);
  await a.screenshot({ path: join(outDir, 'job-forklift.png') });
  await a.keyboard.press('Escape');
  await a.waitForTimeout(500);
  check('Esc leaves the site back to the street', (await W()).state === 'town');
  // Construction also has a tower crane: a swinging load on a cable
  await a.evaluate((id) => window.__f1.watch.devGoto(id), 'construction');
  await a.waitForTimeout(600);
  await a.keyboard.press('KeyE');
  await a.waitForTimeout(400);
  check('the crane is locked until you are a forklift Operator', (await a.locator('#w-panel button[data-panel="start:crane"]').count()) === 0 && /🔒\s+Tower crane/.test(await a.textContent('#w-panel')), (await a.textContent('#w-panel')).slice(0, 200));
  check('the panel shows the shift hours and the requirement', /shift/i.test(await a.textContent('#w-panel')) && /Needs Operator at/.test(await a.textContent('#w-panel')));
  await a.evaluate(() => { // qualified, but practise offline: the dev server would (rightly) refuse an unqualified shift
    const w = window.__f1.watch;
    w.world.career.forklift = { level: 2, xp: 500, runs: 5, best: 90, earned: 100 };
    w.world.career.baggage = { level: 2, xp: 500, runs: 5, best: 90, earned: 100 };
    Object.defineProperty(w.world, 'live', { get: () => false, configurable: true });
    w.openTown && 0;
  });
  await a.keyboard.press('Escape');
  await a.waitForTimeout(300);
  await a.keyboard.press('KeyE');
  await a.waitForTimeout(400);
  await a.click('#w-panel button[data-panel="start:crane"]');
  await a.waitForFunction(() => window.__f1.watch.debug().job?.phase === 'play', null, { timeout: 8000 });
  await a.keyboard.down('KeyW');
  await a.waitForTimeout(1500);
  await a.keyboard.up('KeyW');
  await a.keyboard.down('KeyA');
  await a.waitForTimeout(1200);
  await a.keyboard.up('KeyA');
  const crt = await a.textContent('#w-job');
  check('the crane hud shows loads and a swing reading', /Loads\s*0\/4/.test(crt) && /Swing\s*[0-9.]+ m/.test(crt), crt.slice(0, 100));
  check('the crane swing is above zero after moving', Number((crt.match(/Swing\s*([0-9.]+)/) || [])[1]) > 0.05, crt.slice(0, 100));
  await a.screenshot({ path: join(outDir, 'job-crane.png') });
  await a.keyboard.press('Escape');
  await a.waitForTimeout(500);
  // Landscaping: a second workplace with its own machine
  await a.evaluate((id) => window.__f1.watch.devGoto(id), 'landscaping');
  await a.waitForTimeout(600);
  check('the landscaping door offers entry', /Greenfield/.test((await W()).prompt || ''), (await W()).prompt);
  await a.keyboard.press('KeyE');
  await a.waitForTimeout(400);
  await a.click('#w-panel button[data-panel="start:mower"]');
  await a.waitForFunction(() => window.__f1.watch.debug().job?.phase === 'play', null, { timeout: 8000 });
  await a.keyboard.press('Space');
  await a.keyboard.down('KeyW');
  await a.waitForTimeout(2500);
  await a.keyboard.up('KeyW');
  check('the hud shows the blades on and a mown percentage', /Blades\s*ON/i.test(await a.textContent('#w-job')) && /Mowed\s*[1-9]/.test(await a.textContent('#w-job')), (await a.textContent('#w-job')).slice(0, 80));
  await a.screenshot({ path: join(outDir, 'job-mower.png') });
  await a.keyboard.press('Escape');
  await a.waitForTimeout(400);
  // Airline & airport: the baggage tug
  await a.evaluate((id) => window.__f1.watch.devGoto(id), 'airport');
  await a.waitForTimeout(600);
  check('the airport ramp door offers entry', /Airport/.test((await W()).prompt || ''), (await W()).prompt);
  await a.keyboard.press('KeyE');
  await a.waitForTimeout(400);
  await a.click('#w-panel button[data-panel="start:baggage"]');
  await a.waitForFunction(() => window.__f1.watch.debug().job?.phase === 'play', null, { timeout: 8000 });
  const b0 = (await W()).job.fork;
  await a.keyboard.down('KeyW');
  await a.waitForTimeout(1200);
  await a.keyboard.up('KeyW');
  const b1 = (await W()).job.fork;
  check('the baggage tug drives', Math.hypot(b1.x - b0.x, b1.y - b0.y) > 1);
  check('the hud shows carts and speed', /Carts\s*0\/3/.test(await a.textContent('#w-job')), (await a.textContent('#w-job')).slice(0, 80));
  await a.screenshot({ path: join(outDir, 'job-baggage.png') });
  await a.keyboard.press('Escape');
  await a.waitForTimeout(400);
  // ... and the captain's seat: full throttle down the runway, rotate, climb
  await a.evaluate((id) => window.__f1.watch.devGoto(id), 'airport');
  await a.waitForTimeout(600);
  await a.keyboard.press('KeyE');
  await a.waitForTimeout(400);
  check('the flight start is now unlocked', (await a.locator('#w-panel button[data-panel="start:flight"]').count()) === 1);
  await a.click('#w-panel button[data-panel="start:flight"]');
  await a.waitForFunction(() => window.__f1.watch.debug().job?.phase === 'play', null, { timeout: 8000 });
  await a.keyboard.down('KeyR');
  await a.waitForTimeout(2200);
  await a.keyboard.up('KeyR');
  await a.waitForTimeout(9000);
  const ft0 = await a.textContent('#w-job');
  check('the flight hud shows speed, altitude, flaps and gear', /Speed\s*\d+ kt/.test(ft0) && /Alt\s*\d+ m/.test(ft0) && /Gear\s*down/.test(ft0), ft0.slice(0, 160));
  check('accelerating down the runway', Number((ft0.match(/Speed\s*(\d+)/) || [])[1]) > 40, ft0.slice(0, 120));
  await a.keyboard.down('KeyS');
  await a.waitForTimeout(1600);
  await a.keyboard.up('KeyS');
  await a.waitForTimeout(1500);
  const ft1 = await a.textContent('#w-job');
  check('the aircraft left the ground', Number((ft1.match(/Alt\s*(\d+)/) || [])[1]) > 3, ft1.slice(0, 120));
  await a.screenshot({ path: join(outDir, 'job-flight.png') });
  await a.keyboard.press('Escape');
  await a.waitForTimeout(500);
  await a.evaluate(() => { delete window.__f1.watch.world.live; });
  // Restaurant: the kitchen on foot
  await a.evaluate((id) => window.__f1.watch.devGoto(id), 'diner');
  await a.waitForTimeout(600);
  check('the diner door offers entry', /Diner/.test((await W()).prompt || ''), (await W()).prompt);
  await a.keyboard.press('KeyE');
  await a.waitForTimeout(400);
  await a.click('#w-panel button[data-panel="start:kitchen"]');
  await a.waitForFunction(() => window.__f1.watch.debug().job?.phase === 'play', null, { timeout: 8000 });
  const k0 = (await W()).job.fork;
  await a.keyboard.down('KeyW');
  await a.waitForTimeout(700);
  await a.keyboard.up('KeyW');
  const k1 = (await W()).job.fork;
  check('the cook walks', Math.hypot(k1.x - k0.x, k1.y - k0.y) > 0.8);
  check('the hud shows the ticket list', /Tickets/.test(await a.textContent('#w-job')));
  await a.waitForTimeout(5000);
  await a.screenshot({ path: join(outDir, 'job-kitchen.png') });
  await a.keyboard.press('Escape');
  await a.waitForTimeout(400);
  // The other sixteen industries: every workplace door opens, the shift starts, the worker/vehicle moves, nothing throws
  const TASKS = { hospital: 3, school: 3, automotive: 2, electrical: 2, media: 2, entertainment: 2, hotel: 2, supermarket: 2, fire: 2, fishing: 2, police: 2, waste: 2, farming: 2, delivery: 2, transit: 2 };
  // tasks where you stand still (rhythm, torque, wiring): W does not move you
  const STANDS = new Set(['start:hospital:0', 'start:automotive:0', 'start:electrical:0', 'start:media:0', 'start:entertainment:0', 'start:fire:0', 'start:fishing:0', 'start:police:0', 'start:waste:0']);
  const NEW = new Set(['start:hospital:0', 'start:hospital:1', 'start:school:0', 'start:school:1', 'start:automotive:0', 'start:electrical:0', 'start:media:0', 'start:entertainment:0', 'start:hotel:0', 'start:supermarket:0', 'start:fire:0', 'start:fishing:0', 'start:police:0', 'start:waste:0', 'start:farming:0', 'start:delivery:0', 'start:transit:0']);
  const district = ['supermarket', 'hotel', 'hospital', 'school', 'automotive', 'electrical', 'plumbing', 'media', 'entertainment', 'delivery', 'transit', 'waste', 'fire', 'police', 'farming', 'fishing'];
  const DOORS = { automotive: 'garage', electrical: 'electric', plumbing: 'plumber', media: 'studio', entertainment: 'park', farming: 'farm', fishing: 'marina' };
  for (let i = 0; i < district.length; i++) {
    const id = district[i];
    await a.evaluate((d) => window.__f1.watch.devGoto(d), DOORS[id] ?? id);
    await a.waitForTimeout(350);
    await a.keyboard.press('KeyE');
    await a.waitForTimeout(300);
    const panel = (await W()).panel;
    if (!/^job:/.test(panel || '')) { check(`${id}: the door opens a job panel`, false, String(panel)); continue; }
    // every task the workplace offers (jobs with several tasks have one START button per task)
    const tasks = await a.evaluate((id) => [...document.querySelectorAll('#w-panel button[data-panel^="start:' + id + '"]')].map((b) => b.getAttribute('data-panel')), id);
    check(`${id}: the panel lists ${TASKS[id] ?? 1} task(s)`, tasks.length === (TASKS[id] ?? 1), JSON.stringify(tasks));
    for (let t = 0; t < tasks.length; t++) {
      if (t > 0) {
        await a.keyboard.press('Escape');
        await a.waitForTimeout(300);
        await a.evaluate((d) => window.__f1.watch.devGoto(d), DOORS[id] ?? id);
        await a.waitForTimeout(350);
        await a.keyboard.press('KeyE');
        await a.waitForTimeout(300);
      }
      const task = tasks[t];
      await a.click(`#w-panel button[data-panel="${task}"]`);
      try {
        await a.waitForFunction(() => window.__f1.watch.debug().job?.phase === 'play', null, { timeout: 8000 });
      } catch { check(`${task}: the shift starts`, false, JSON.stringify((await W()).job)); await a.keyboard.press('Escape'); continue; }
      const p0 = (await W()).job.fork;
      await a.keyboard.down('KeyW');
      await a.waitForTimeout(700);
      await a.keyboard.up('KeyW');
      const p1 = (await W()).job.fork;
      const moved = Math.hypot(p1.x - p0.x, p1.y - p0.y);
      const stands = STANDS.has(task);
      check(`${task}: the shift starts${stands ? '' : ' and W moves you'}`, stands ? true : moved > 0.5, `${moved.toFixed(1)} m`);
      if (stands) await a.keyboard.press('KeyE');
      const hud = await a.textContent('#w-job');
      check(`${task}: the hud shows the task`, (hud || '').length > 40 && !/undefined|NaN/.test(hud || ''), (hud || '').slice(0, 80));
      await a.waitForTimeout(600);
      if (NEW.has(task) || ['fire', 'fishing', 'farming'].includes(id)) await a.screenshot({ path: join(outDir, `job-${task.replace(/[:]/g, '-')}.png`) });
      if (t < tasks.length - 1) continue;
    }
    await a.keyboard.press('Escape');
    await a.waitForTimeout(300);
  }
  check('no page errors', problems.length === 0, problems.join(' | ').slice(0, 300));
} catch (e) {
  check('script ran to the end', false, String(e).slice(0, 300));
} finally {
  await browser.close();
  server.kill();
}
const pass = results.filter(Boolean).length;
console.log(`\n${pass}/${results.length} checks passed`);
process.exit(pass === results.length ? 0 : 1);

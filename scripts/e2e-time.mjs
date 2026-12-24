// The phone shows game time, and the sky follows it.  npm run e2e:time
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(process.env.E2E_OUT ?? join(root, 'e2e-out'));
await mkdir(outDir, { recursive: true });
const port = process.env.E2E_PORT ?? '8122';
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
const setHour = (h) => W((h) => { const w = window.__f1.watch; const DAY = 24 * 60000; const now = Date.now(); w.world.clockOffset = ((h * 60000 - (now % DAY)) + DAY) % DAY; }, h);
await W(() => window.__f1.watch.devGoto('station', 3));
await sleep(500);
// the phone clock is the game clock
await setHour(15.5);
await sleep(1500);
const ph = await W(() => ({ status: document.querySelector('#w-phone .p-status span')?.textContent, big: document.querySelector('#w-phone .p-clock')?.textContent, date: document.querySelector('#w-phone .p-date, #w-phone .p-clock + div')?.textContent }));
ok(/^3:3\d$/.test(ph.status ?? ''), 'status bar shows game time 3:3x: ' + JSON.stringify(ph));
ok(/pm/.test(ph.date ?? '') && /afternoon/.test(ph.date ?? ''), 'home screen date line: ' + ph.date);
await setHour(23.5);
await sleep(1500);
const ph2 = await W(() => document.querySelector('#w-phone .p-status span')?.textContent);
ok(/^11:[2-4]\d$/.test(ph2 ?? ''), 'phone follows the clock to 11:3x: ' + ph2);
// the sky and light follow it
const env = () => W(() => { const e = window.__f1.renderer.env; return { sky: [...e.skyAmbient], fog: [...e.fogColor], day: !!window.__f1.daylight }; });
await setHour(12); await sleep(800);
const noon = await env();
await page.screenshot({ path: join(outDir, 'time-noon.png') });
await setHour(21);
await W(() => window.__f1.watch.devGoto('link', 6));
await sleep(900);
await page.screenshot({ path: join(outDir, 'time-night-lamps.png') });
await setHour(0); await sleep(800);
await page.screenshot({ path: join(outDir, 'time-midnight-sky.png') });
const night = await env();
await page.screenshot({ path: join(outDir, 'time-midnight.png') });
await W(() => { const w = window.__f1.watch; w.walker.x = 0; w.walker.y = 0; w.walker.yaw = Math.PI; });
await setHour(17.7); await sleep(800);
await page.screenshot({ path: join(outDir, 'time-dusk.png') });
ok(noon.day && night.day, 'the town follows the day cycle');
ok(noon.fog[1] > 0.6 && night.fog[1] < 0.12, `fog: noon ${noon.fog[1].toFixed(2)}, midnight ${night.fog[1].toFixed(2)}`);
ok(noon.sky[2] > night.sky[2] * 2, 'ambient light drops at night');
await W(() => { const w = window.__f1.watch; w.wallet.data.travel.where = 'pinecrest'; w.enterAway(); w.walker.yaw = Math.PI / 2; });
for (const [h, n] of [[12, 'noon'], [17.8, 'dusk'], [22, 'night'], [0, 'midnight']]) {
  await setHour(h); await sleep(900);
  await page.screenshot({ path: join(outDir, `time-away-${n}.png`) });
}
ok(errs.length === 0, 'no page errors ' + errs.join('|'));
console.log(`time e2e: ${pass} pass, ${fail} fail`);
await browser.close(); server.kill();
process.exit(fail ? 1 : 0);

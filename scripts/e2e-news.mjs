// TV news channel: it is on the TV list, a studio with anchors renders, and the show changes with the game hour.  npm run e2e:news
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(process.env.E2E_OUT ?? join(root, 'e2e-out'));
await mkdir(outDir, { recursive: true });
const port = process.env.E2E_PORT ?? '8115';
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
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForFunction(() => window.__f1 && window.__f1.watch.active);
await sleep(500);
ok(await W(() => window.__f1.watch.tvChannelList().includes('news')), 'news is on the channel list');
await W(() => { const w = window.__f1.watch; w.state = 'home'; w.tvOn = true; w.tvChannelId = 'news'; w.ui.showTv(true); });
const setHour = (h) => W((h) => { const w = window.__f1.watch; const DAY = 24 * 60000; w.world.clockOffset = h * 60000 - (Date.now() % DAY); }, h);
const txt = () => W(() => document.querySelector('#w-tv .bug')?.textContent + ' | ' + document.querySelector('#w-tv .caption')?.textContent + ' | ' + document.querySelector('#w-tv .ticker')?.textContent);
for (const [h, name, show] of [[6.5, 'morning', 'MORNING'], [12.5, 'midday', 'MIDDAY'], [18.5, 'evening', 'EVENING'], [23.5, 'late', 'LATE'], [3.5, 'overnight', 'OVERNIGHT']]) {
  await setHour(h); await sleep(900);
  const t = await txt();
  ok(t.includes(show), `${name} show on air: ${t.slice(0, 80)}`);
  ok(/TICKER|MARKETS|WEATHER/.test(t.toUpperCase()), `${name} has stories`);
  await page.screenshot({ path: join(outDir, `news-${name}.png`) });
}
ok(errs.length === 0, 'no page errors ' + errs.join('|'));
console.log(`news e2e: ${pass} pass, ${fail} fail`);
await browser.close(); server.kill();
process.exit(fail ? 1 : 0);

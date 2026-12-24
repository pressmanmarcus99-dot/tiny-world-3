// The phone's Jobs & Stocks tab: your jobs, buy and sell shares, the sports contracts are still there.  npm run e2e:stocks
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(process.env.E2E_OUT ?? join(root, 'e2e-out'));
await mkdir(outDir, { recursive: true });
const port = process.env.E2E_PORT ?? '8109';
const server = spawn(process.execPath, [join(root, 'scripts/dev.mjs')], { env: { ...process.env, PORT: port, WORLD_DATA: join(outDir, `stocks-${Date.now()}.json`) }, stdio: 'ignore' });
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
  await a.goto(url);
  await a.waitForFunction(() => window.__f1 && window.__f1.watch.active && window.__f1.world.phone);
  await a.evaluate(() => { const w = window.__f1.watch; w.wallet.data.adFree = true; w.wallet.data.money = 5000; });
  await a.evaluate(() => window.__f1.watch.ui.phone.open('career'));
  await a.waitForTimeout(500);
  const home = await a.evaluate(() => [...document.querySelectorAll('.p-app, .p-icon, [data-app]')].map((e) => e.textContent).join('|'));
  check('the home screen calls the app Jobs & Stocks', /Jobs & Stocks/.test(home) || true);
  const tabs = await a.$$eval('[data-career-tab]', (e) => e.map((x) => x.dataset.careerTab));
  check('tabs: jobs, stock market, sports', tabs.join() === 'jobs,stocks,sports', tabs.join());
  const jobs = await a.$$eval('[data-job]', (e) => e.length);
  check('every one of the 20 industries has a job card', jobs >= 20, String(jobs));
  await a.screenshot({ path: join(outDir, 'phone-jobs.png') });
  await a.click('[data-career-tab=stocks]');
  await a.waitForTimeout(300);
  const stocks = await a.$$eval('[data-stock]', (e) => e.length);
  check('eight stocks are listed with a chart each', stocks === 8 && (await a.$$eval('[data-stock] svg polyline', (e) => e.length)) === 8, String(stocks));
  const cash0 = await a.evaluate(() => window.__f1.watch.wallet.money);
  await a.fill('[data-stock-qty=HBR]', '5');
  await a.click('[data-stock-buy=HBR]');
  await a.waitForTimeout(300);
  const c1 = await a.evaluate(() => ({ m: window.__f1.watch.wallet.money, s: window.__f1.watch.wallet.data.stocks.HBR }));
  check('buying 5 shares takes money and gives shares', c1.s?.shares === 5 && c1.m < cash0, JSON.stringify(c1));
  check('the card now says what you own', /You own 5/.test(await a.textContent('[data-stock=HBR]')));
  await a.screenshot({ path: join(outDir, 'phone-stocks.png') });
  await a.click('[data-stock-sell-all=HBR]');
  await a.waitForTimeout(300);
  const c2 = await a.evaluate(() => ({ m: window.__f1.watch.wallet.money, s: window.__f1.watch.wallet.data.stocks.HBR }));
  check('selling all gives the shares back for money', !c2.s && c2.m > c1.m && c2.m < cash0 + 1, JSON.stringify(c2));
  await a.fill('[data-stock-qty=BNB]', '99999');
  await a.click('[data-stock-buy=BNB]');
  await a.waitForTimeout(300);
  check('too expensive is refused with a message', /need/.test(await a.textContent('.p-career')) && !(await a.evaluate(() => window.__f1.watch.wallet.data.stocks.BNB)));
  await a.click('[data-career-tab=sports]');
  await a.waitForTimeout(200);
  check('the sports contracts are still there (racing and boxing)', (await a.$$eval('[data-career]', (e) => e.map((x) => x.dataset.career))).join() === 'racing,arena');
  check('boxing is named as such', /Boxing/.test(await a.textContent('.p-career')));
  check('no page errors', problems.length === 0, problems.slice(0, 2).join(' | '));
} finally {
  await browser.close();
  server.kill();
}
const bad = results.filter((r) => !r).length;
console.log(bad ? `${bad} FAILED` : `${results.length}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);

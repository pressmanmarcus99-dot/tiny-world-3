// Two players of the console battle royale meet in the same multiplayer lobby through the town game's server.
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
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const st = await (await fetch(url + 'mp-status')).json();
ok(st.ok === true, 'GET /mp-status reaches the battle royale host: ' + JSON.stringify(st));
const mk = async (name) => {
  const page = await browser.newPage({ viewport: { width: 1000, height: 640 } });
  await page.goto(url + 'br/index.html?console=1');
  await page.waitForFunction(() => window.BR && window.BR.App);
  await page.waitForTimeout(800);
  return page;
};
try {
  const a = await mk('A'), b = await mk('B');
  for (const p of [a, b]) ok(await p.evaluate(() => new Promise((r) => window.BR.NetClient.probe((o) => r(o)))), 'the game sees the multiplayer host');
  const join = (p, name) => p.evaluate((n) => new Promise((r) => { window.BR.NetClient.onLobby = (m) => r(true); window.BR.NetClient.connect(n, () => {}); setTimeout(() => r(false), 6000); }), name);
  const [ja, jb] = await Promise.all([join(a, 'Alice'), join(b, 'Bob')]);
  ok(ja && jb, 'both players got the lobby');
  await a.waitForTimeout(1200);
  const names = await a.evaluate(() => (window.BR.NetClient.players || []).map((p) => p.name).sort());
  ok(names.includes('Alice') && names.includes('Bob'), 'each player sees the other in the lobby: ' + names);
} catch (e) { ok(false, 'script ran: ' + e.stack); }
console.log(`${pass} passed, ${fail} failed`);
await browser.close(); server.kill();
process.exit(fail ? 1 : 0);

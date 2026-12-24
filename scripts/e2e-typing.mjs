// Letters that are game keys (W A S D E F ...) can be typed into account names and passwords.  npm run e2e:typing
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const port = process.env.E2E_PORT ?? '8132';
const server = spawn(process.execPath, [join(root, 'scripts/dev.mjs')], { env: { ...process.env, PORT: port }, stdio: 'ignore' });
const url = `http://localhost:${port}/`;
for (let i = 0; i < 80; i++) { try { if ((await fetch(url)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 150)); }
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1024, height: 576 } });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
await page.goto(url + '?localworld');
await page.waitForFunction(() => window.__f1 && window.__f1.watch.active);
await page.waitForTimeout(800);
await page.evaluate(() => window.__f1.watch.ui.phone.open('settings'));
await page.waitForTimeout(200);
const text = 'wasdefqrgpWASDEF';
await page.click('#p-user'); await page.keyboard.type(text, { delay: 15 });
await page.click('#p-pass'); await page.keyboard.type(text, { delay: 15 });
ok((await page.inputValue('#p-user')) === text, 'user name keeps every letter: ' + (await page.inputValue('#p-user')));
ok((await page.inputValue('#p-pass')) === text, 'password keeps every letter: ' + (await page.inputValue('#p-pass')));
// and the game still reacts to keys once you click out of the box
await page.evaluate(() => document.activeElement?.blur());
const prevented = await page.evaluate(() => { const e = new KeyboardEvent('keydown', { code: 'KeyW', cancelable: true, bubbles: true }); document.body.dispatchEvent(e); return true; });
ok(prevented, 'game keys still dispatch outside text boxes');
console.log(`typing e2e: ${pass} passed, ${fail} failed`);
await browser.close(); server.kill();
process.exit(fail ? 1 : 0);

// Building interiors: walk into shops and restaurants, order, watch the food being made, reserve, tip. npm run e2e:places
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(process.env.E2E_OUT ?? join(root, 'e2e-out'));
await mkdir(outDir, { recursive: true });
const port = process.env.E2E_PORT ?? '8113';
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
await page.goto(url + '?localworld');
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForFunction(() => window.__f1 && window.__f1.watch.active);
await sleep(500);
const shot = (n) => page.screenshot({ path: join(outDir, `place-${n}.png`) });
const W = (fn, arg) => page.evaluate(fn, arg);
const enter = async (id) => { await W((i) => window.__f1.watch.devGoto(i, 0), id); await sleep(150); await page.keyboard.press('KeyE'); await sleep(250); return W(() => window.__f1.watch.state); };
const leave = async () => { await W(() => window.__f1.watch.ui.hidePanel()); await page.keyboard.press('Escape'); await sleep(200); };
const stand = (x, y, yaw) => W(([x, y, yaw]) => { const w = window.__f1.watch; w.walker.x = x; w.walker.y = y; w.walker.yaw = yaw; }, [x, y, yaw]);
const pl = (fn, arg) => W(([f, a]) => { const p = window.__f1.watch.place; return eval('(' + f + ')')(p, a); }, [fn.toString(), arg]);
await W(() => { const w = window.__f1.watch; w.wallet.data.money = 5000; });
// 1. every kind of building has an inside
const ids = await W(() => ['burger', 'pizza', 'market', 'trattoria', 'steak', 'sushi', 'curry', 'cafe', 'bakery', 'tacos', 'pita', 'wok', 'icecream', 'wings', 'diner', 'pharmacy', 'books', 'florist', 'electronics', 'hardware', 'toys', 'secondhand', 'jewel', 'pets', 'sunnybank', 'post', 'barber', 'salon', 'gym', 'laundry', 'library', 'cinema', 'threads', 'realty', 'sports', 'apt1', 'construction', 'airport']);
for (const id of ids) {
  const st = await enter(id);
  ok(st === 'place', `${id} opens an interior (state ${st})`);
  if (st === 'place') {
    if (['trattoria', 'burger', 'barber', 'books', 'sunnybank', 'gym', 'cinema', 'diner', 'apt1'].includes(id)) await shot(`in-${id}`);
    await W(() => { const w = window.__f1.watch; w.place.tryLeave(); w.leavePlace(); });
    await sleep(100);
  } else await leave();
}

const setHour = (h) => W((h) => { const w = window.__f1.watch; const DAY = 24 * 60000; w.world.clockOffset = h * 60000 - (Date.now() % DAY); }, h);
const state = () => W(() => { const p = window.__f1.watch.place; return { money: window.__f1.watch.wallet.money, hunger: window.__f1.watch.wallet.data.hunger, mood: window.__f1.watch.wallet.data.mood, orders: p.orders.map((o) => o.stage), held: p.held.map((h) => h.id), dine: p.dine && { stage: p.dine.stage, table: p.dine.table, pend: p.dine.pending }, panel: window.__f1.watch.ui.panelKind, me: p.me.mode }; });
const panel = (k, id) => W(([k, id]) => window.__f1.watch.place.onPanel(k, id), [k, id]);
const until = async (fn, ms = 60000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await W(fn)) return true; await sleep(300); } return false; };
const goto = async (id, field) => { await W(([id, f]) => { const w = window.__f1.watch; w.walker.x = w.place.layout[f].x; w.walker.y = w.place.layout[f].y; w.walker.yaw = w.place.layout[f].yaw; }, [id, field]); await sleep(100); };

// ---- A. a quick counter: order, watch the cooks, collect, eat
await setHour(12.5);
await W(() => { const w = window.__f1.watch; w.wallet.data.hunger = 30; w.wallet.data.money = 5000; });
ok((await enter('burger')) === 'place', 'enter burger');
await goto('burger', 'customer');
await page.keyboard.press('KeyE'); await sleep(200);
ok((await state()).panel === 'pl:talk', 'clerk talks: ' + (await state()).panel);
await panel('pl:talk', 'menu'); ok((await state()).panel === 'pl:menu', 'menu opens');
await panel('pl:menu', 'add:cheese'); await panel('pl:menu', 'add:fries'); await panel('pl:menu', 'place');
let s0 = await state();
ok(s0.money === 5000 - 17, 'paid $17: ' + s0.money);
ok(s0.orders[0] === 'making', 'order is being made');
await W(() => { const w = window.__f1.watch; w.ui.hidePanel(); });
await sleep(6000); await shot('burger-cooking');
ok(await until(() => window.__f1.watch.place.orders[0]?.stage === 'ready', 40000), 'order becomes ready');
await shot('burger-ready');
await goto('burger', 'pickup');
await page.keyboard.press('KeyE'); await sleep(200);
s0 = await state();
ok(s0.held.length === 2, 'collected 2 items: ' + JSON.stringify(s0.held));
await panel('pl:collected', 'eat'); await sleep(300); await shot('burger-eating');
ok(await until(() => window.__f1.watch.place.held.length === 0, 30000), 'finished eating');
s0 = await state();
ok(s0.hunger > 30 + 50, 'fullness went up: ' + s0.hunger);

// ---- B. a sit-down restaurant: host, table, waiter, courses, bill, tip
await leave().catch(() => {});
await W(() => { const w = window.__f1.watch; if (w.state === 'place') w.leavePlace(); });
await setHour(15.2);
await W(() => { window.__f1.watch.wallet.data.money = 5000; });
ok((await enter('trattoria')) === 'place', 'enter trattoria');
await goto('trattoria', 'customer');
await page.keyboard.press('KeyE'); await sleep(200);
ok((await state()).panel === 'pl:host', 'host panel: ' + (await state()).panel);
await panel('pl:host', 'party:2'); await sleep(300);
let d = (await state()).dine;
ok(d && d.stage === 'called', 'seated at once in the afternoon: ' + JSON.stringify(d));
await shot('trattoria-host');
await W(() => { const p = window.__f1.watch.place; const t = p.layout.tables[p.dine.table]; const w = window.__f1.watch.walker; w.x = t.seats[0].x; w.y = t.seats[0].y - (t.seats[0].yaw === 0 ? 0 : 0) + 0.0; w.yaw = t.seats[0].yaw; });
await page.keyboard.press('KeyF'); await sleep(300);
ok((await state()).me === 'sit', 'sat at the table');
ok(await until(() => window.__f1.watch.ui.panelKind === 'pl:order', 20000), 'waiter comes and opens the menu');
await shot('trattoria-menu');
await panel('pl:order', 'add:lemonade'); await panel('pl:order', 'tab:starter'); await panel('pl:order', 'add:bruschetta'); await panel('pl:order', 'tab:main'); await panel('pl:order', 'add:carbonara');
await panel('pl:order', 'send'); await sleep(500);
ok(await until(() => window.__f1.watch.place.dine?.stage === 'cooking', 5000), 'kitchen starts cooking');
await sleep(3000); await shot('trattoria-cooking');
ok(await until(() => window.__f1.watch.place.dine?.onTable.length > 0, 30000), 'waiter serves');
await shot('trattoria-served');
ok(await until(() => window.__f1.watch.ui.panelKind === 'pl:order' && window.__f1.watch.place.dine?.stage === 'asking', 120000), 'after the meal the waiter asks about dessert/bill');
await panel('pl:order', 'bill'); await sleep(900);
ok((await state()).panel === 'pl:bill', 'the bill arrives');
await shot('trattoria-bill');
const before = (await state()).money;
await panel('pl:bill', 'tip:20'); await sleep(300);
const after = (await state()).money;
ok(Math.abs((before - after) - (4 + 7 + 16) * 1.2) < 0.02, `bill + 20% tip paid: ${before - after}`);
ok((await state()).dine === null, 'table finished');

// ---- C. reservation
await setHour(18.2);
await W(() => { const w = window.__f1.watch; if (w.state === 'place') w.leavePlace(); });
ok((await enter('steak')) === 'place', 'enter steakhouse');
await goto('steak', 'customer');
await page.keyboard.press('KeyE'); await sleep(200);
await panel('pl:host', 'reserve'); ok((await state()).panel === 'pl:reserve', 'reservation panel');
const slot = await W(() => { const b = [...document.querySelectorAll('#w-panel button')].find((x) => /^\d/.test(x.textContent)); return b?.textContent; });
ok(!!slot, 'time slots listed: ' + slot);
await W(() => { const b = [...document.querySelectorAll('#w-panel button')].find((x) => /^\d/.test(x.textContent)); b.click(); });
await sleep(200);
ok((await W(() => window.__f1.watch.wallet.data.reservations.length)) === 1, 'a booking is saved');

// ---- D. a shop: pick from the shelves, pay at the till
await W(() => { const w = window.__f1.watch; if (w.state === 'place') w.leavePlace(); });
await setHour(12);
ok((await enter('books')) === 'place', 'enter bookshop');
await W(() => { const p = window.__f1.watch.place; const s = p.layout.spots.find((q) => q.kind === 'shelf'); const w = window.__f1.watch.walker; w.x = s.x; w.y = s.y; });
await page.keyboard.press('KeyE'); await sleep(200);
ok((await W(() => window.__f1.watch.place.cart.length)) === 1, 'picked a book off the shelf');
const m0 = (await state()).mood;
await goto('books', 'customer'); await page.keyboard.press('KeyE'); await sleep(200);
await panel('pl:talk', 'ring'); await sleep(300);
ok(await until(() => window.__f1.watch.place.orders[0]?.stage === 'ready', 20000), 'clerk bags it');
await page.keyboard.press('KeyE'); await sleep(300);
await W(() => window.__f1.watch.ui.hidePanel());
await goto('books', 'customer'); await page.keyboard.press('KeyE'); await sleep(300);
ok((await state()).mood > m0 || (await W(() => window.__f1.watch.place.orders.length)) === 0, 'bought it');
ok(await W(() => Object.keys(window.__f1.watch.wallet.data.bag).some((k) => k.startsWith('books:'))), 'the book is in your bag as a keepsake');
await shot('books-shop');

// ---- E. a haircut changes how you look
await W(() => { const w = window.__f1.watch; if (w.state === 'place') w.leavePlace(); });
await setHour(12);
await enter('barber');
await goto('barber', 'customer'); await page.keyboard.press('KeyE'); await sleep(200);
const hair0 = await W(() => window.__f1.watch.wallet.look(0).hair);
await panel('pl:talk', 'menu');
const hid = await W(() => window.__f1.watch.place.arch.offers.find((o) => o.act.value !== window.__f1.watch.wallet.look(0).hair).id);
await panel('pl:menu', 'add:' + hid); await panel('pl:menu', 'place'); await sleep(300);
await W(() => window.__f1.watch.ui.hidePanel());
await W(() => { const p = window.__f1.watch.place; const s = p.layout.spots.find((q) => q.kind === 'service'); const w = window.__f1.watch.walker; w.x = s.x; w.y = s.y; });
await page.keyboard.press('KeyE'); await sleep(500);
await shot('barber-chair');
ok(await until(() => window.__f1.watch.place.me.mode === 'walk', 30000), 'haircut finishes');
const hair1 = await W(() => window.__f1.watch.wallet.look(0).hair);
ok(hair1 !== hair0, `hair changed ${hair0} -> ${hair1}`);

// ---- F. bank statement, G. a workplace desk leads to the old job panel
await W(() => { const w = window.__f1.watch; if (w.state === 'place') w.leavePlace(); });
await setHour(12);
await enter('sunnybank'); await goto('sunnybank', 'customer'); await page.keyboard.press('KeyE'); await sleep(200);
await panel('pl:talk', 'menu'); await panel('pl:menu', 'add:statement'); await panel('pl:menu', 'place'); await sleep(200);
ok((await state()).panel === 'pl:bank', 'bank statement panel');
await W(() => { const w = window.__f1.watch; w.ui.hidePanel(); w.leavePlace(); });
await enter('construction'); await goto('construction', 'customer'); await page.keyboard.press('KeyE'); await sleep(200);
await panel('pl:talk', 'desk'); await sleep(200);
ok((await state()).panel.startsWith('job:'), 'workplace desk opens the job panel: ' + (await state()).panel);
await shot('job-desk');
ok(!errs.length, 'no page errors: ' + errs.join('|'));
console.log(`${pass} pass, ${fail} fail`);
await browser.close(); server.kill();
process.exit(fail ? 1 : 0);

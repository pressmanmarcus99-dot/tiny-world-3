import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Wallet, START_MONEY, type StorageLike } from '../src/watch/save';
import { FB_PACKS, CONSOLE_REACH, hookup, hasConsoleTv } from '../src/watch/consoles';
import { furnitureDef } from '../src/watch/catalog';
import type { Placed } from '../src/watch/layout';

const mem = (): StorageLike => {
  const d = new Map<string, string>();
  return { getItem: (k) => d.get(k) ?? null, setItem: (k, v) => void d.set(k, v) };
};
const it = (id: number, kind: Placed['kind'], x: number, y: number): Placed => ({ id, kind, x, y, rot: 0 });

test('consoles are in the catalog and flagged', () => {
  assert.equal(furnitureDef('console_s')?.console, true);
  assert.equal(furnitureDef('console_x')?.console, true);
  assert.ok((furnitureDef('console_s')?.price ?? 0) > 0);
  assert.equal(furnitureDef('tv_hd')?.console, undefined);
});

test('a console is hooked up only when a TV is within reach', () => {
  const tv = it(1, 'tv_hd', 0, 0);
  assert.equal(hasConsoleTv([tv]), false, 'no console');
  assert.equal(hasConsoleTv([it(2, 'console_s', 2, 4)]), false, 'no TV');
  const near = it(2, 'console_s', 2, 4);
  const h = hookup([tv, near]);
  assert.ok(h);
  assert.equal(h.tv.id, 1);
  assert.equal(h.console.id, 2);
  const far = it(3, 'console_x', 40, 40);
  assert.equal(hasConsoleTv([tv, far]), false, `beyond ${CONSOLE_REACH} m`);
});

test('Fake-Bucks are bought with game cash and the game can only lower the balance', () => {
  const w = new Wallet(mem());
  assert.equal(w.data.fb, 0);
  assert.equal(w.buyFb('nope'), false);
  const p = FB_PACKS[0];
  assert.ok(w.buyFb(p.id));
  assert.equal(w.data.fb, p.fb);
  assert.equal(w.money, START_MONEY - p.price);
  w.reportFb(p.fb + 5000); // a hacked frame cannot mint Fake-Bucks
  assert.equal(w.data.fb, p.fb);
  w.reportFb(30);
  assert.equal(w.data.fb, 30);
  w.reportFb(-4);
  w.reportFb(NaN);
  assert.equal(w.data.fb, 30);
  const again = new Wallet((w as unknown as { store: StorageLike }).store ?? mem());
  assert.ok(again.data.fb >= 0);
});

test('you cannot buy a pack you cannot afford', () => {
  const w = new Wallet(mem());
  w.data.money = 10;
  assert.equal(w.buyFb(FB_PACKS[0].id), false);
  assert.equal(w.data.fb, 0);
});

import { cleanPad, emptyPad } from '../src/ui/controller';
test('pad state from a game frame is cleaned: only known buttons, sticks clamped', () => {
  assert.deepEqual(cleanPad(null), emptyPad());
  const p = cleanPad({ btn: ['ZR', 'ZR', 'nope', 7, 'B'], ls: [5, -9], rs: ['x', 0.5] });
  assert.deepEqual(p.btn, ['ZR', 'B']);
  assert.deepEqual(p.ls, [1, -1]);
  assert.deepEqual(p.rs, [0, 0.5]);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { modelOf, newCar } from '../src/watch/cars';
import { BUFF_MS, addBuff, cleanBuffs, drainFactor, moodFactor, sleepBonus } from '../src/watch/goods';
import { EAT_IN, MENUS, SHOPS } from '../src/watch/scape';
import { Wallet } from '../src/watch/save';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
const wallet = () => {
  const w = new Wallet(mem());
  w.data.money = 5000;
  return w;
};
const car = (w: Wallet) => {
  const c = newCar('pip', 0xff0000, 'x');
  c.fuel = 5;
  c.cond = 50;
  assert.equal(w.buyCar(c, 0), null);
  return w.car!;
};

test('a fuel can fills a third of the tank of the car you drive, and needs a car', () => {
  const w = wallet();
  w.stowShelf('hardware', { id: 'jerry', name: 'Fuel can', fill: 0, mood: 0, fx: 'fuel' });
  assert.match(w.fxBlock('hardware:jerry') ?? '', /need a car/);
  assert.equal(w.useFromBag('hardware:jerry'), null, 'it is not used up without a car');
  assert.equal(w.data.bag['hardware:jerry'].qty, 1);
  const c = car(w);
  assert.ok(w.useFromBag('hardware:jerry'));
  assert.ok(Math.abs(c.fuel - (5 + modelOf('pip')!.tank / 3)) < 0.01);
  assert.equal(w.data.bag['hardware:jerry'], undefined);
});

test('a repair kit restores 30 points and is refused on a perfect car', () => {
  const w = wallet();
  const c = car(w);
  w.stowShelf('hardware', { id: 'repair', name: 'Repair kit', fill: 0, mood: 0, fx: 'repair' });
  w.useFromBag('hardware:repair');
  assert.equal(c.cond, 80);
  c.cond = 100;
  w.stowShelf('hardware', { id: 'repair', name: 'Repair kit', fill: 0, mood: 0, fx: 'repair' });
  assert.match(w.fxBlock('hardware:repair') ?? '', /perfect/);
});

test('focus slows hunger and tiredness, cosy speeds sleep, charm boosts mood, and they run out', () => {
  const w = wallet();
  const t0 = Date.now();
  assert.equal(drainFactor(w.data.buffs, t0), 1);
  w.stowShelf('market', { id: 'tonic', name: 'Focus tonic', fill: 0, mood: 2, fx: 'focus' });
  w.stowShelf('market', { id: 'tea', name: 'Cosy tea', fill: 0, mood: 3, fx: 'cosy' });
  w.stowShelf('boutique', { id: 'perfume', name: 'Perfume', fill: 0, mood: 6, fx: 'charm' });
  for (const k of ['market:tonic', 'market:tea', 'boutique:perfume']) assert.ok(w.useFromBag(k));
  assert.equal(drainFactor(w.data.buffs, t0), 0.5);
  assert.equal(sleepBonus(w.data.buffs, t0), 0.6);
  assert.equal(moodFactor(w.data.buffs, t0), 1.5);
  assert.equal(drainFactor(w.data.buffs, t0 + BUFF_MS + 5000), 1, 'expires');
  const before = w.data.hunger;
  w.tickNeeds(60);
  const slow = before - w.data.hunger;
  const w2 = wallet();
  const b2 = w2.data.hunger;
  w2.tickNeeds(60);
  assert.ok(slow < (b2 - w2.data.hunger) * 0.6);
});

test('buffs stack up to a limit and stale ones are dropped when loading', () => {
  const b = {};
  const now = 1_000_000;
  for (let i = 0; i < 10; i++) addBuff(b, 'charm', now);
  assert.equal(b.charm, now + BUFF_MS * 4);
  assert.deepEqual(cleanBuffs({ charm: now - 1, focus: now + 5, fuel: now + 5, junk: 1 }, now), { focus: now + 5 });
});

test('keepsakes can be sold back for part of the price, once each', () => {
  const w = wallet();
  w.stowShelf('boutique', { id: 'watch', name: 'Designer watch', fill: 0, mood: 30, sell: 336 });
  const m = w.data.money;
  assert.equal(w.sellFromBag('boutique:watch'), 336);
  assert.equal(w.data.money, m + 336);
  assert.equal(w.sellFromBag('boutique:watch'), 0);
});

test('bag items with effects survive a save and load', () => {
  const store = mem();
  const w = new Wallet(store);
  w.stowShelf('hardware', { id: 'jerry', name: 'Fuel can', fill: 0, mood: 0, fx: 'fuel' });
  w.stowShelf('boutique', { id: 'watch', name: 'Designer watch', fill: 0, mood: 30, sell: 336 });
  const w2 = new Wallet(store);
  assert.equal(w2.data.bag['hardware:jerry'].fx, 'fuel');
  assert.equal(w2.data.bag['boutique:watch'].sell, 336);
});

test('every goods menu is something a shop sells; restaurants offer take-away', () => {
  for (const sh of SHOPS) assert.ok(MENUS[sh.menu], sh.id);
  for (const m of ['market', 'hardware', 'boutique']) assert.ok(MENUS[m].items.some((i) => i.fx || i.resale), m);
  for (const m of ['diner', 'cafe', 'bistro', 'fine']) assert.ok(EAT_IN.has(m));
});

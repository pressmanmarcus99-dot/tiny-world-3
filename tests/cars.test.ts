import test from 'node:test';
import assert from 'node:assert/strict';
import { CAR_MODELS, askingPrice, crash, drive, fillCost, modelOf, newCar, performance, repairCost, saleHours, saleReady, tradeInValue, usedStock, valueOf } from '../src/watch/cars';
import { newState, step } from '../src/watch/townCar';

test('a new car is worth its price; used cars are worth less and the lot asks a markup', () => {
  for (const m of CAR_MODELS) {
    const c = newCar(m.id, 0xff0000, 'c1');
    assert.equal(valueOf(c), m.price);
  }
  const c = newCar('meridian', 1, 'c1');
  c.miles = 80000;
  c.cond = 60;
  assert.ok(valueOf(c) < 14500 * 0.7);
  assert.ok(askingPrice(c) > valueOf(c));
  assert.ok(tradeInValue(c) < valueOf(c));
});

test('the used lot has a fresh deterministic stock each day, without the supercar', () => {
  const a = usedStock(5);
  assert.deepEqual(a, usedStock(5));
  assert.notDeepEqual(a.map((c) => c.id), usedStock(6).map((c) => c.id));
  for (let d = 0; d < 60; d++) for (const c of usedStock(d)) {
    assert.notEqual(c.model, 'fulmine');
    assert.ok(modelOf(c.model));
    assert.ok(c.cond >= 25 && c.cond <= 95);
    assert.ok(askingPrice(c) > 0);
  }
});

test('driving uses fuel and wear, a dry car is stuck and crashes dent it', () => {
  const c = newCar('pip', 1, 'c1');
  c.fuel = 10;
  drive(c, 1000);
  assert.ok(c.fuel < 10 && c.miles > 10 && c.cond < 100);
  assert.ok(performance(c).top > 0);
  c.fuel = 0;
  assert.equal(performance(c).top, 0);
  const d = newCar('pip', 1, 'c2');
  assert.equal(crash(d, 3), 0);
  const loss = crash(d, 20);
  assert.ok(loss > 10 && d.cond < 90);
  assert.ok(repairCost(d) > 0);
  assert.equal(repairCost(newCar('pip', 1, 'c3')), 0);
  assert.ok(fillCost(newCar('pip', 1, 'c4')).cost > 0);
});

test('private sale: fair prices sell fast, silly prices never', () => {
  const c = newCar('meridian', 1, 'c1');
  c.miles = 50000;
  c.cond = 70;
  const v = valueOf(c);
  assert.equal(saleHours(c, Math.round(v * 0.8)), 2);
  assert.ok((saleHours(c, Math.round(v * 1.2)) ?? 0) > (saleHours(c, v) ?? 99));
  assert.equal(saleHours(c, v * 2), null);
  c.listing = { ask: v, at: 0 };
  assert.equal(saleReady(c, 60_000), false);
  assert.equal(saleReady(c, 3_600_000), true);
});

test('the town car accelerates to its top speed, turns, stops and hits walls', () => {
  const s = newState(0, 0, 0);
  const perf = { top: 30, accel: 5 };
  const free = () => false;
  for (let i = 0; i < 60 * 12; i++) step(s, { throttle: 1, steer: 0, brake: false }, perf, 1 / 60, free);
  assert.ok(s.v > 26 && s.v <= 30.5, `v=${s.v}`);
  assert.ok(Math.abs(s.y) < 0.01 && s.x > 100);
  for (let i = 0; i < 60 * 3; i++) step(s, { throttle: 0, steer: 0, brake: true }, perf, 1 / 60, free);
  assert.equal(s.v, 0);
  const t = newState(0, 0, 0);
  for (let i = 0; i < 60 * 4; i++) step(t, { throttle: 1, steer: 1, brake: false }, perf, 1 / 60, free);
  assert.ok(Math.abs(t.yaw) > 0.8, 'steering turns the car');
  const w = newState(0, 0, 0);
  let lostTotal = 0;
  for (let i = 0; i < 60 * 8; i++) lostTotal += step(w, { throttle: 1, steer: 0, brake: false }, perf, 1 / 60, (x) => x > 40);
  assert.ok(lostTotal > 8 && w.x < 40, `hit the wall at speed (lost ${lostTotal}, x ${w.x})`);
  const g = newState(0, 0, 0);
  for (let i = 0; i < 60 * 3; i++) step(g, { throttle: 1, steer: 0, brake: false }, { top: 0, accel: 0 }, 1 / 60, free);
  assert.equal(g.v, 0);
});

import { carQuestion } from '../src/jobs/miniPads';
test('every showroom customer has exactly one suitable car on offer', () => {
  let s = 99;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 400; i++) {
    const q = carQuestion(r);
    assert.equal(new Set(q.options).size, 4);
    const budget = Number(q.text.match(/\$([\d,]+)/)![1].replace(/,/g, ''));
    const win = CAR_MODELS.find((m) => m.name === q.options[q.answer])!;
    assert.ok(win.price <= budget, q.text);
    const need = q.text.replace(/^Wants (.*), budget.*$/, '$1');
    const fits = (m: (typeof CAR_MODELS)[number]) => /load bed/.test(need) ? m.body === 'pickup' : /electric/.test(need) ? m.electric : /SUV/.test(need) ? m.body === 'suv' : /small/.test(need) ? m.body === 'hatch' : /sporty/.test(need) ? ['coupe', 'sports', 'super'].includes(m.body) : m.body === 'sedan' && !m.electric;
    const ok = q.options.map((n) => CAR_MODELS.find((m) => m.name === n)!).filter((m) => fits(m) && m.price <= budget);
    assert.equal(ok.length, 1, q.text + ' ' + q.options.join('|'));
  }
});

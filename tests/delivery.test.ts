import test from 'node:test';
import assert from 'node:assert/strict';
import { ARCHES } from '../src/watch/places';
import { APPROACH, costOf, courierAt, itemsOf, makeOrder, quote, restaurants, stageAt } from '../src/watch/delivery';

const home = { x: 100, y: 100 };
test('restaurants exist and orders price and stage correctly', () => {
  const rs = restaurants();
  assert.ok(rs.length > 3);
  const r = rs[0];
  const items = ARCHES[r.arch].offers.slice(0, 2);
  const o = makeOrder(1, r.bid, items, home, 20, 1000)!;
  assert.ok(o && o.pickupAt > 1000 && o.arriveAt > o.pickupAt);
  assert.equal(itemsOf(o).length, 2);
  const sub = items.reduce((s, i) => s + i.price, 0);
  assert.ok(Math.abs(costOf(o) - (sub + o.fee + o.tip)) < 0.011);
  assert.equal(stageAt(o, 1000), 'cooking');
  assert.equal(stageAt(o, o.pickupAt + 1), 'ontheway');
  assert.equal(stageAt(o, o.arriveAt), 'arrived');
  assert.equal(makeOrder(2, r.bid, [], home, 0, 0), null);
});
test('fee grows with distance; courier appears only near the door', () => {
  const items = ARCHES[restaurants()[0].arch].offers.slice(0, 1);
  assert.ok(quote({ x: 0, y: 0 }, { x: 500, y: 0 }, items).fee > quote({ x: 0, y: 0 }, { x: 10, y: 0 }, items).fee);
  const r = restaurants()[0];
  const o = makeOrder(3, r.bid, items, home, 0, 0)!;
  const door = { x: 50, y: 50 };
  assert.equal(courierAt(o, o.pickupAt, door, 's'), null);
  const c = courierAt(o, o.arriveAt - 1000, door, 's')!;
  assert.ok(c.walking && Math.hypot(c.x - door.x, c.y - door.y) < APPROACH + 0.1);
  const end = courierAt(o, o.arriveAt + 5, door, 's')!;
  assert.ok(!end.walking && Math.hypot(end.x - door.x, end.y - door.y) < 1.5);
});

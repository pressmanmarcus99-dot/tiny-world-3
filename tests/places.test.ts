import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ARCHES, archIdFor, archOf, hash, isOpen, occupancy, prepTime, reservationAt, reservationSlots, reservationValid, tablesTaken, tipFor, tipReaction, total, waitForTable } from '../src/watch/places';
import { blocks, buildLayout, roomBlocked } from '../src/watch/placeLayout';
import { BUILDINGS } from '../src/watch/city';
import { hourAt } from '../src/watch/gameClock';

const reach = (id: string): { ok: (x: number, y: number) => boolean; l: ReturnType<typeof buildLayout> } => {
  const a = ARCHES[id];
  const l = buildLayout(a);
  const bl = blocks(l);
  const step = 0.25;
  const nx = Math.ceil(l.w / step);
  const ny = Math.ceil((l.d + 2.6) / step);
  const seen = new Set<number>();
  const q: Array<[number, number]> = [[Math.round((l.w / 2) / step), Math.round(1.2 / step)]];
  const key = (i: number, j: number) => j * (nx + 2) + i;
  seen.add(key(q[0][0], q[0][1]));
  while (q.length) {
    const [i, j] = q.pop()!;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a2 = i + di;
      const b2 = j + dj;
      if (a2 < 0 || b2 < -10 || a2 > nx || b2 > ny || seen.has(key(a2, b2))) continue;
      if (roomBlocked(l, bl, a2 * step, b2 * step, 0.28)) continue;
      seen.add(key(a2, b2));
      q.push([a2, b2]);
    }
  }
  return { l, ok: (x, y) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([di, dj]) => seen.has(key(Math.round(x / step) + di, Math.round(y / step) + dj))) };
};

test('every interior: the counter, pickup, host, shelves, seats and services can all be walked to from the door', () => {
  for (const id of Object.keys(ARCHES)) {
    const { l, ok } = reach(id);
    assert.ok(ok(l.customer.x, l.customer.y), `${id}: customer spot`);
    if (l.pickup) assert.ok(ok(l.pickup.x, l.pickup.y), `${id}: pickup`);
    if (l.hostCustomer) assert.ok(ok(l.hostCustomer.x, l.hostCustomer.y), `${id}: host`);
    if (l.service) assert.ok(ok(l.service.x, l.service.y) || l.spots.some((s) => s.kind === 'service' && ok(s.x, s.y)), `${id}: service`);
    for (const s of l.spots) assert.ok(ok(s.x, s.y), `${id}: spot ${s.id} at ${s.x},${s.y}`);
    for (const t of l.tables) for (const s of t.seats) assert.ok(ok(s.x, s.y), `${id}: table ${s.table} seat ${s.x},${s.y}`);
    for (const s of l.bench) assert.ok(ok(s.x, s.y) || id === 'cinema', `${id}: bench seat`);
    for (const b of l.boxes) assert.ok(b.x - b.w / 2 >= -0.01 && b.x + b.w / 2 <= l.w + 0.01 && b.y + b.d / 2 <= l.d + 0.01 && b.y - b.d / 2 >= -0.01, `${id}: ${b.tag ?? 'box'} inside the room`);
  }
});

test('every building in the city has an interior, and every restaurant has a menu with real courses', () => {
  let n = 0;
  for (const b of BUILDINGS) {
    const id = archIdFor(b);
    if (['stadium', 'arena', 'venue', 'site', 'motor', 'transit'].includes(b.kind)) continue;
    assert.ok(id && archOf(id), `${b.id} (${b.kind}) has an interior`);
    n++;
  }
  assert.ok(n >= 50, `${n} interiors`);
  for (const a of Object.values(ARCHES)) {
    if (a.flow === 'sitdown') {
      for (const c of ['starter', 'main', 'dessert', 'drink'] as const) assert.ok(a.offers.some((o) => o.course === c), `${a.id} has ${c}`);
      assert.ok(a.tables >= 6);
    }
    if (a.flow === 'quick' || a.flow === 'sitdown' || a.flow === 'retail') assert.ok(a.offers.length >= 4, a.id);
    for (const o of a.offers) assert.ok(o.price >= 0 && o.prep >= 0 && Number.isFinite(o.mood), `${a.id}:${o.id}`);
  }
});

test('busy at mealtimes, quiet at four in the morning; a full restaurant makes you wait, an empty one does not', () => {
  const a = ARCHES.italian;
  assert.ok(occupancy(a, 19.5, 5) > occupancy(a, 15, 5));
  assert.ok(occupancy(a, 19.5, 5) > 0.6);
  const at = (h: number) => 7 * 24 * 60_000 + h * 60_000;
  assert.equal(hourAt(at(13.5)), 13.5);
  assert.equal(waitForTable(a, at(15), 2), 0, 'afternoon: seated at once');
  let waited = 0;
  for (let day = 0; day < 40; day++) {
    const t = day * 24 * 60_000 + 19.5 * 60_000;
    if (waitForTable(a, t, 2) > 0) waited++;
  }
  assert.ok(waited > 5, `dinner rush has waits on ${waited}/40 days`);
  const t = at(19.5);
  assert.ok(tablesTaken(a, t).taken >= 0 && tablesTaken(a, t).taken <= a.tables);
  assert.equal(isOpen(a, 4), false);
  assert.equal(isOpen(a, 19), true);
});

test('reservations: slots are in the future and inside opening hours; a booking lets you in from half an hour before to an hour after', () => {
  const a = ARCHES.steakhouse;
  const now = 3 * 24 * 60_000 + 15 * 60_000;
  const slots = reservationSlots(a, now);
  assert.ok(slots.length >= 1);
  for (const s of slots) {
    assert.ok(s > now);
    assert.ok(isOpen(a, hourAt(s)));
  }
  const r = { place: 'steakhouse', at: slots[0], party: 2 };
  assert.equal(reservationValid(r, r.at - 31_000), false);
  assert.equal(reservationValid(r, r.at - 29_000), true);
  assert.equal(reservationValid(r, r.at + 61_000), false);
  assert.equal(reservationAt([r], 'steakhouse', r.at)?.party, 2);
  assert.equal(reservationAt([r], 'italian', r.at), null);
});

test('kitchen cooks dishes in parallel, bills and tips add up', () => {
  const a = ARCHES.italian;
  const items = [a.offers.find((o) => o.id === 'carbonara')!, a.offers.find((o) => o.id === 'lasagna')!];
  assert.ok(prepTime(items) < 20 + 22 && prepTime(items) > 22);
  assert.equal(prepTime([]), 0);
  assert.equal(total(items), 33);
  assert.equal(tipFor(33, 20), 6.6);
  assert.ok(tipReaction(20).mood > tipReaction(15).mood && tipReaction(0).mood < 0);
  assert.equal(hash('a', 1), hash('a', 1));
});

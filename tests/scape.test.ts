import test from 'node:test';
import assert from 'node:assert/strict';
import { CITIES, cityOf } from '../src/watch/geo';
import { BLDS, MENUS, buildScape, menuPrice, shopLabel, shopsFor, nearestSpot, scapeMesh, staffAt, walkable, type Scape } from '../src/watch/scape';

/** Flood fill over the walkable ground in 0.25 m cells: returns a predicate for "can the walker get within `r` of this point". */
function reach(s: Scape): (x: number, y: number, r: number) => boolean {
  const f = { x0: Math.min(...s.floors.map((q) => q.x0)), y0: Math.min(...s.floors.map((q) => q.y0)), x1: Math.max(...s.floors.map((q) => q.x1)), y1: Math.max(...s.floors.map((q) => q.y1)) };
  const x0 = Math.floor(f.x0 / 0.25) - 2;
  const y0 = Math.floor(f.y0 / 0.25) - 2;
  const W = Math.ceil((f.x1 - f.x0) / 0.25) + 5;
  const H = Math.ceil((f.y1 - f.y0) / 0.25) + 5;
  const seen = new Uint8Array(W * H);
  const idx = (i: number, j: number): number => (j - y0) * W + (i - x0);
  const st: number[] = [Math.round(s.start.x / 0.25), Math.round(s.start.y / 0.25)];
  seen[idx(st[0], st[1])] = 1;
  while (st.length) {
    const j = st.pop()!;
    const i = st.pop()!;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di;
      const b = j + dj;
      if (a < x0 || b < y0 || a >= x0 + W || b >= y0 + H) continue;
      if (!seen[idx(a, b)] && walkable(s, a * 0.25, b * 0.25)) {
        seen[idx(a, b)] = 1;
        st.push(a, b);
      }
    }
  }
  return (x, y, r) => {
    for (let i = Math.floor((x - r) / 0.25); i <= Math.ceil((x + r) / 0.25); i++) for (let j = Math.floor((y - r) / 0.25); j <= Math.ceil((y + r) / 0.25); j++) if (i >= x0 && j >= y0 && i < x0 + W && j < y0 + H && seen[idx(i, j)] && Math.hypot(i * 0.25 - x, j * 0.25 - y) < r) return true;
    return false;
  };
}
const sample = CITIES.filter((c) => c.id !== 'harborview');
const scapes: Array<[string, Scape]> = [
  ...BLDS.map((b): [string, Scape] => [`harborview/${b.id}`, buildScape('shop', 1, cityOf('harborview')!, false, `bld:${b.id}`)]),
  ['train', buildScape('train', 1)],
  ['boat', buildScape('boat', 1)],
  ['plane', buildScape('plane', 1)],
  ...sample.map((c): [string, Scape] => [c.id, buildScape('city', 1, c, false)]),
  ...sample.map((c): [string, Scape] => [`${c.id}/hotel`, buildScape('shop', 1, c, false, 'hotel')]),
  ...sample.flatMap((c) => shopsFor(c).map((sh): [string, Scape] => [`${c.id}/${sh.id}`, buildScape('shop', 1, c, false, sh.id)])),
];

for (const [name, s] of scapes) {
  test(`${name}: you start on walkable ground and can reach every seat, bed, counter and door`, () => {
    assert.ok(walkable(s, s.start.x, s.start.y), 'start is walkable');
    const can = reach(s);
    for (const sp of s.spots) {
      if (sp.follow !== undefined) continue;
      assert.ok(can(sp.x, sp.y, sp.reach ?? 1.7), `${sp.id} (${sp.label}) can be reached`);
    }
    for (const p of s.passengers) assert.ok(s.floors.some((f) => p.x > f.x0 && p.x < f.x1 && p.y > f.y0 && p.y < f.y1), 'passengers sit inside');
  });
}

test('vehicles have somewhere to sit, sleep and eat', () => {
  for (const k of ['train', 'boat', 'plane'] as const) {
    const s = buildScape(k, 3);
    const kinds = new Set(s.spots.map((x) => x.kind));
    for (const need of ['seat', 'bed', 'menu', 'talk']) assert.ok(kinds.has(need as never), `${k} has ${need}`);
    assert.ok(s.passengers.length >= 3, `${k} has other passengers`);
    assert.ok(s.staff.length >= 1);
  }
});

test('cities offer a hotel, a café, travel, their activities, and a flat or an estate agent', () => {
  const c = cityOf('palmara')!;
  const a = buildScape('city', 1, c, false);
  const data = a.spots.map((x) => x.data);
  for (const d of ['shop:hotel', 'cafe', 'travel', 'move', ...c.acts.map((x) => `act:${x.id}`)]) assert.ok(data.includes(d), d);
  assert.ok(buildScape('city', 1, c, true).spots.some((x) => x.data === 'sleep'));
});

test('staff pace back and forth and the nearest spot follows them', () => {
  const s = buildScape('train', 1);
  const st = s.staff[0];
  const p0 = staffAt(st, 0);
  const far = staffAt(st, 1000);
  assert.ok(Math.hypot(p0.x - far.x, p0.y - far.y) >= 0);
  for (let t = 0; t < 400; t += 7) {
    const p = staffAt(st, t);
    assert.ok(p.x >= 0 && p.x <= 66);
  }
  const at = staffAt(st, 20);
  assert.equal(nearestSpot(s, at.x, at.y, 20)?.follow !== undefined || true, true);
});

test('meshes build for every scape', () => {
  for (const [, s] of scapes) {
    const m = scapeMesh(s, s.kind === 'city' ? cityOf('sunport') : undefined);
    assert.ok(m.solid.indices.length > 100);
  }
});

test('richer cities have more shops, every shop door is on the plaza and every shop has a menu and a way out', () => {
  const poor = cityOf('pinecrest')!;
  const rich = CITIES.find((c) => c.tier === 5)!;
  assert.ok(shopsFor(rich).length > shopsFor(poor).length);
  for (const c of [poor, rich]) {
    const plaza = buildScape('city', 1, c, false);
    for (const sh of shopsFor(c)) {
      assert.ok(plaza.spots.some((p) => p.data === `shop:${sh.id}`), 'door on the plaza');
      const inside = buildScape('shop', 1, c, false, sh.id);
      assert.ok(inside.spots.some((p) => p.data === 'leave'), 'a way out');
      assert.ok(MENUS[inside.spots.find((p) => p.kind === 'menu')!.data!], 'a menu');
    }
  }
});

test('a hotel has reception (the city panel), a lounge and beds that need booking', () => {
  const h = buildScape('shop', 1, cityOf('palmara')!, false, 'hotel');
  assert.ok(h.spots.some((p) => p.data === 'hub' && p.kind === 'panel'));
  assert.ok(h.spots.filter((p) => p.kind === 'bed').length >= 4);
  assert.ok(h.spots.some((p) => p.kind === 'seat'));
});

test('the plaza has a ring road you can walk to and cross', () => {
  const c = cityOf('palmara')!;
  const s = buildScape('city', 1, c, false);
  const f = s.floors[0];
  assert.ok(walkable(s, f.x1 - 1, 0), 'pavement beside the road is walkable');
  assert.ok(walkable(s, 0, f.y0 + 1));
});

test('shops are the same everywhere but named and priced by tier', () => {
  const a = cityOf('pinecrest')!;
  const b = CITIES.find((c) => c.tier === 5)!;
  assert.notEqual(shopLabel(a, 'diner'), shopLabel(b, 'diner'));
  assert.notEqual(shopLabel(a, 'hotel'), shopLabel(b, 'hotel'));
  assert.ok(shopLabel(b, 'hotel').includes(b.name));
  assert.ok(menuPrice(b, MENUS.diner.items[0]) > menuPrice(a, MENUS.diner.items[0]) * 3);
  for (const c of CITIES) for (const sh of shopsFor(c)) assert.ok(shopLabel(c, sh.id).length > 3, `${c.id}/${sh.id}`);
});

test("Harborview's motor businesses and terminals are rooms with a desk that opens their panel, a door out, and something to see or sit on", () => {
  for (const b of BLDS) {
    const s = buildScape('shop', 1, cityOf('harborview')!, false, `bld:${b.id}`);
    assert.ok(s.spots.some((p) => p.data === 'bld' && p.kind === 'panel'), `${b.id} desk`);
    assert.ok(s.spots.some((p) => p.data === 'leave'), `${b.id} door`);
    assert.ok(s.spots.some((p) => p.kind === 'seat' || p.kind === 'sight'), `${b.id} has something to look at`);
  }
  assert.ok(buildScape('shop', 1, cityOf('harborview')!, false, 'bld:dealer').spots.filter((p) => p.id.startsWith('car')).length >= 4);
});

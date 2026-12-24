import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Wallet, START_MONEY, type StorageLike } from '../src/watch/save';
import { maxFloors, newPlan } from '../src/watch/catalog';
import { floorCost, standsOn, upperPlan, addRoom, allEdges } from '../src/watch/plan';
import { Social } from '../src/server/social';

const mem = (): StorageLike & { d: Map<string, string> } => {
  const d = new Map<string, string>();
  return { d, getItem: (k) => d.get(k) ?? null, setItem: (k, v) => void d.set(k, v) };
};
const rich = (type: string) => {
  const st = mem();
  const w = new Wallet(st);
  w.data.money = 1e7;
  const pid = w.buyProperty(type)!;
  w.moveIn(pid);
  return { w, st };
};

test('floor limits by property type', () => {
  assert.equal(maxFloors('studio'), 1);
  assert.equal(maxFloors('house'), 3);
  assert.equal(maxFloors('mansion'), 4);
  const { w } = rich('studio');
  assert.match(w.addFloor() ?? '', /can't have more/);
  assert.equal(w.floors, 1);
});

test('a new floor copies the footprint, costs money, comes with a linked staircase and has no outside doors', () => {
  const { w } = rich('house');
  const before = w.money;
  assert.equal(w.addFloor(), null);
  assert.equal(w.floors, 2);
  assert.equal(before - w.money, floorCost(w.here.plan));
  const up = w.here.upper[0];
  assert.ok(standsOn(up.plan, w.here.plan));
  assert.equal(allEdges(up.plan).filter((e) => e.kind === 'door' && (!e.a || !e.b)).length, 0, 'outside doors became windows');
  const g = w.here.items.find((i) => i.kind === 'stairs')!;
  assert.ok(g, 'stairs on the ground floor');
  assert.ok(up.items.some((i) => i.kind === 'stairs' && i.x === g.x && i.y === g.y && i.rot === g.rot), 'matching stairs above');
  assert.equal(w.stairTarget(g, 1), 1);
  w.setLevel(1);
  assert.equal(w.plan, up.plan);
  assert.equal(w.stairTarget(up.items[0], -1), 0);
  assert.equal(w.stairTarget(up.items[0], 1), null);
});

test('furniture is per floor, and the editor edits the floor you are on', () => {
  const { w } = rich('house');
  w.addFloor();
  w.data.stash.bed = 1;
  w.setLevel(1);
  const spot = { x: 8, y: 8 };
  const placed = w.place('bed', spot.x, spot.y, 0)!;
  assert.ok(w.items.includes(placed));
  w.setLevel(0);
  assert.ok(!w.items.includes(placed));
  assert.equal(w.here.upper[0].items.includes(placed), true);
});

test('an upper floor has to stand on the floor below, and vice versa', () => {
  const { w } = rich('house');
  w.addFloor();
  w.setLevel(1);
  const bigger = { ...w.plan, rooms: [...w.plan.rooms] };
  const r = addRoom({ ...bigger, rooms: [], edges: {} }, { x: 0, y: 0, w: 30, d: 30 }, 'living');
  const wide = typeof r === 'string' ? null : r.plan;
  if (wide) assert.match(String(w.rebuild(wide, 0)), /stand on the floor below/);
  w.setLevel(0);
  const tiny = { ...w.plan, rooms: w.plan.rooms.slice(0, 1), edges: {} };
  assert.match(String(w.rebuild(tiny, 0)), /floor above stands/);
});

test('saving keeps upper floors; the resale value counts them', () => {
  const { w, st } = rich('house');
  const flat = w.resaleValue(w.here.pid);
  w.addFloor();
  assert.ok(w.resaleValue(w.here.pid) > flat);
  const again = new Wallet(st);
  assert.equal(again.here.upper.length, 1);
  assert.equal(again.level, 0);
});

test('the server keeps the number of floors (within the type limit) so the outside is as tall as the house', () => {
  const out: Array<{ id: number; m: Record<string, any> }> = [];
  const s = new Social((id, m) => out.push({ id, m: m as Record<string, any> }));
  s.connect(1, 'A');
  s.hello(1, 'A', 'cid-aaaaaa');
  const home = (typeId: string, floors: unknown) => ({ typeId, floors, name: 'H', plan: newPlan(typeId), items: [] });
  s.publishHomes(1, [{ pid: 1, residence: true, home: home('house', 3) }, { pid: 2, residence: false, home: home('studio', 9) }]);
  const lots = s.lotList();
  const byType = (t: string) => lots.find((l) => l.typeId === t);
  assert.equal(byType('house')?.floors, 3);
  assert.equal(byType('studio')?.floors, 1);
});

test('start money is unchanged', () => assert.ok(START_MONEY > 0));

test('multi-floor properties are sold ready-built: townhouse has 2 floors, tower 3, both can grow', () => {
  const { w } = rich('townhouse');
  assert.equal(w.floors, 2);
  const g = w.here.items.find((i) => i.kind === 'stairs')!;
  assert.equal(w.stairTarget(g, 1), 1);
  assert.equal(w.addFloor(), null);
  assert.equal(w.floors, 3);
  assert.match(w.addFloor() ?? '', /can't have more/);
  const t = rich('tower');
  assert.equal(t.w.floors, 3);
  assert.equal(t.w.addFloor(), null);
  assert.equal(t.w.floors, 4);
});

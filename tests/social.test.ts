import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Social } from '../src/server/social';
import { World } from '../src/server/world';
import { newPlan } from '../src/watch/catalog';

type Out = Array<{ id: number; m: Record<string, any> }>;
const mk = () => {
  const out: Out = [];
  return { out, s: new Social((id, m) => out.push({ id, m: m as Record<string, any> })) };
};

test('people who have not picked a name are Guest plus the end of their number, so nobody looks the same', () => {
  const { s } = mk();
  s.connect(1, 'Driver');
  s.connect(2, 'Driver');
  const a = s.hello(1, 'Driver', 'cid-aaaaaa');
  const b = s.hello(2, 'Driver', 'cid-bbbbbb');
  assert.match(a.name, /^Guest \d{4}$/);
  assert.notEqual(a.name, b.name);
  assert.equal(s.hello(1, 'Maya', 'cid-aaaaaa').name, 'Maya');
});

test('a published home can be visited by address with its rooms and furniture; bad data is refused', () => {
  const { s, out } = mk();
  s.connect(1, 'A');
  s.connect(2, 'B');
  s.hello(1, 'A', 'cid-aaaaaa');
  s.hello(2, 'B', 'cid-bbbbbb');
  const plan = JSON.parse(JSON.stringify(newPlan('flat')));
  const mine = (home: unknown) => s.publishHomes(1, [{ pid: 7, residence: true, home }, { pid: 8, residence: false, home: { typeId: 'studio', name: 'Second', plan: newPlan('studio'), items: [] } }]);
  mine({ typeId: 'flat', name: 'My flat', plan, items: [{ kind: 'sofa', x: 4, y: 4, rot: 0 }, { kind: 'ufo', x: 1, y: 1, rot: 0 }, { kind: 'bed', x: 1.5, y: 1, rot: 0 }] });
  const a = { address: (out.filter((o) => o.id === 1 && o.m.type === 'homes').at(-1)!.m.homes as Record<number, string>)[7] };
  const second = (out.filter((o) => o.id === 1 && o.m.type === 'homes').at(-1)!.m.homes as Record<number, string>)[8];
  assert.notEqual(a.address, second, 'two properties, two addresses');
  s.visit(2, second);
  assert.equal(out.filter((o) => o.id === 2 && o.m.type === 'homeInfo').at(-1)!.m.home.name, 'Second');
  s.visit(2, a.address);
  const info = out.filter((o) => o.id === 2 && o.m.type === 'homeInfo').at(-1)!.m;
  assert.equal(info.owner, 'A');
  assert.equal(info.home.plan.rooms.length, 4);
  assert.deepEqual(info.home.items.map((i: { kind: string }) => i.kind), ['sofa'], 'unknown kinds and fractional positions are dropped');
  mine({ typeId: 'x', plan: { rooms: 'nope' }, items: [] });
  s.visit(2, a.address);
  assert.equal(out.filter((o) => o.id === 2 && o.m.type === 'homeInfo').at(-1)!.m.home.name, 'My flat', 'a broken publish changes nothing');
  s.visit(2, '1 Nowhere Street');
  assert.ok(out.some((o) => o.id === 2 && o.m.type === 'visitErr'));
});

test('the world routes a home message to the right place (the plan inside it, not the whole message)', () => {
  const out: Out = [];
  const w = new World((id, m) => out.push({ id, m: m as Record<string, any> }), { botChannels: 1 });
  w.connect(1);
  w.connect(2);
  w.message(1, { type: 'hello', name: 'A', cid: 'cid-aaaaaa' });
  w.message(2, { type: 'hello', name: 'B', cid: 'cid-bbbbbb' });
  assert.equal(out.filter((o) => o.id === 1 && o.m.type === 'welcome').at(-1)!.m.address, '', 'nobody has an address before they own a home');
  w.message(1, { type: 'homes', homes: [{ pid: 3, residence: true, home: { typeId: 'studio', name: 'Studio', plan: newPlan('studio'), items: [{ kind: 'bed', x: 6, y: 6, rot: 0 }] } }] });
  const addr = out.filter((o) => o.id === 1 && o.m.type === 'homes').at(-1)!.m.address;
  assert.ok(addr, 'publishing a home gives it an address');
  w.message(2, { type: 'visit', address: addr });
  assert.equal(out.filter((o) => o.id === 2 && o.m.type === 'homeInfo').at(-1)!.m.home.items.length, 1);
});

test('people in the same place see each other; when one leaves the other is told the room is empty', () => {
  const { s, out } = mk();
  for (const [id, n] of [[1, 'A'], [2, 'B']] as const) {
    s.connect(id, n);
    s.hello(id, n, `cid-${n}${n}${n}${n}${n}${n}`);
    s.setPlace(id, 'home:1 Test Road');
    s.setPos(id, { x: id, y: 1, z: 0, yaw: 0, pose: 'stand' });
  }
  s.tick(0.2);
  assert.equal(out.filter((o) => o.id === 1 && o.m.type === 'crowd').at(-1)!.m.people[0].name, 'B');
  s.setPlace(2, 'race:w1');
  out.length = 0;
  s.tick(0.2);
  assert.deepEqual(out.filter((o) => o.id === 1 && o.m.type === 'crowd').at(-1)!.m.people, []);
  // other places are separate
  s.setPos(2, { x: 1, y: 1, z: 0, yaw: 0, pose: 'sit' });
  out.length = 0;
  s.tick(0.2);
  assert.deepEqual(out.filter((o) => o.id === 1 && o.m.type === 'crowd').at(-1)!.m.people, []);
});

test('watch-party TV: the channel is shared, watchers are counted, and it disappears when everyone stops', () => {
  const { s, out } = mk();
  for (const id of [1, 2]) {
    s.connect(id, `P${id}`);
    s.hello(id, `P${id}`, `cid-pp${id}pp${id}`);
    s.setPlace(id, 'home:9 Test Road');
  }
  s.tvMessage(1, { ch: 'w2', watching: true });
  s.tvMessage(2, { watching: true });
  let last = out.filter((o) => o.id === 1 && o.m.type === 'tv').at(-1)!.m;
  assert.equal(last.watchers, 2);
  assert.equal(last.ch, 'w2');
  s.tvMessage(2, { ch: 'w3' });
  last = out.filter((o) => o.id === 1 && o.m.type === 'tv').at(-1)!.m;
  assert.equal(last.ch, 'w3');
  s.setPlace(2, 'race:w1'); // leaving the home stops watching
  last = out.filter((o) => o.id === 1 && o.m.type === 'tv').at(-1)!.m;
  assert.equal(last.watchers, 1);
});

test('the car you drive in town is shown to others, and a malformed car code is dropped', () => {
  const { s, out } = mk();
  for (const [id, n] of [[1, 'A'], [2, 'B']] as const) {
    s.connect(id, n);
    s.hello(id, n, `cid-${n}aaaaaa`);
    s.setPlace(id, 'town');
  }
  s.setPos(1, { x: 5, y: 6, z: 0, yaw: 1, pose: 'stand', cv: 'corsa:12345' });
  s.tick(0.2);
  const seen = () => out.filter((o) => o.id === 2 && o.m.type === 'crowd').at(-1)!.m.people[0];
  assert.equal(seen().cv, 'corsa:12345');
  s.setPos(1, { x: 5, y: 6, z: 0, yaw: 1, pose: 'stand', cv: '<script>:1' });
  s.tick(0.2);
  assert.equal(seen().cv, undefined);
});

test('gifts: built from the shop catalog, delivered to the other player, accepted once, with sensible limits', () => {
  const out: Out = [];
  let t = 1_000_000;
  const s = new Social((id, m) => out.push({ id, m: m as Record<string, any> }), undefined, () => t);
  s.connect(1, 'A');
  s.connect(2, 'B');
  const a = s.hello(1, 'A', 'cid-aaaaaa');
  const b = s.hello(2, 'B', 'cid-bbbbbb');
  const last = (id: number, type: string) => [...out].reverse().find((o) => o.id === id && o.m.type === type)?.m;
  s.gift(1, { to: b.phone, shop: 'hardware', item: 'jerry' });
  assert.equal(last(1, 'giftOk')?.to, 'B');
  const waiting = last(2, 'gifts')!.gifts;
  assert.equal(waiting.length, 1);
  assert.equal(waiting[0].fx, 'fuel', 'the effect comes from the catalog');
  assert.equal(waiting[0].from, 'A');
  // invented items, stats, yourself, strangers and bots are refused
  for (const m of [{ to: b.phone, shop: 'hardware', item: 'goldbar' }, { to: a.phone, shop: 'hardware', item: 'jerry' }, { to: '+1 000 000', shop: 'hardware', item: 'jerry' }, { to: b.phone, shop: 'nope', item: 'x' }]) {
    t += 5000;
    s.gift(1, m);
    assert.equal(last(1, 'giftErr') !== undefined, true);
  }
  // one every couple of seconds
  t += 5000;
  s.gift(1, { to: b.phone, shop: 'market', item: 'tea' });
  s.gift(1, { to: b.phone, shop: 'market', item: 'tea' });
  assert.match(last(1, 'giftErr')!.error, /Slow down/);
  s.claimGift(2, { id: waiting[0].id });
  assert.equal(last(2, 'giftGot')!.gift.item, 'jerry');
  const before = out.length;
  s.claimGift(2, { id: waiting[0].id });
  assert.equal(out.slice(before).some((o) => o.m.type === 'giftGot'), false, 'a present can only be accepted once');
  // a resale price cannot exceed what the item is worth
  t += 5000;
  s.gift(1, { to: b.phone, shop: 'boutique', item: 'watch', sell: 999999 });
  assert.ok(last(2, 'gifts')!.gifts.find((g: any) => g.item === 'watch').sell <= 336);
});

test('the waiting list is capped and survives a restart', () => {
  const out: Out = [];
  let t = 1_000_000;
  let saved = '';
  const storage = { load: () => saved || null, save: (x: string) => void (saved = x) };
  const s = new Social((id, m) => out.push({ id, m: m as Record<string, any> }), storage, () => t);
  s.connect(1, 'A');
  s.connect(2, 'B');
  s.hello(1, 'A', 'cid-aaaaaa');
  const b = s.hello(2, 'B', 'cid-bbbbbb');
  for (let i = 0; i < 25; i++) {
    t += 3000;
    s.gift(1, { to: b.phone, shop: 'market', item: 'fruit' });
  }
  assert.equal(out.filter((o) => o.m.type === 'giftOk').length, 20);
  assert.match([...out].reverse().find((o) => o.m.type === 'giftErr')!.m.error, /too many/);
  s.save();
  const s2 = new Social(() => undefined, storage, () => t);
  s2.connect(5, 'B');
  const out2: Out = [];
  const s3 = new Social((id, m) => out2.push({ id, m: m as Record<string, any> }), storage, () => t);
  s3.connect(5, 'B');
  s3.hello(5, 'B', 'cid-bbbbbb');
  s3.giftsHello(5);
  assert.equal(out2.find((o) => o.m.type === 'gifts')?.m.gifts.length, 20);
});

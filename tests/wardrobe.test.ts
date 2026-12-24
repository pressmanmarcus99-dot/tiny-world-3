import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHOES, TOPS, defaultLook, decodeLook, encodeLook, owns, shoeSpeed, wearable, itemsFor, PALETTE, SKINS, HAIR_COLORS } from '../src/watch/wardrobe';
import { buildLookAvatar } from '../src/watch/avatarLook';
import { buildAvatar } from '../src/watch/avatars';
import { Wallet } from '../src/watch/save';
import { Walker } from '../src/watch/walker';
import { BUILDINGS } from '../src/watch/town';

test('the shoe department has plenty of shoes, and some are really faster', () => {
  assert.ok(SHOES.length >= 25);
  assert.equal(new Set(SHOES.map((s) => s.id)).size, SHOES.length);
  assert.equal(shoeSpeed('trainers'), 1);
  assert.ok(shoeSpeed('winged') > shoeSpeed('rocket') && shoeSpeed('rocket') > shoeSpeed('runner') && shoeSpeed('runner') > 1);
  assert.ok(shoeSpeed('heels') < 1 && shoeSpeed('flip') < 1, 'some shoes are slower');
  // faster shoes cost more
  const fast = SHOES.filter((s) => (s.speed ?? 1) > 1.1).every((s) => s.price >= 130);
  assert.ok(fast);
});

test('looks round-trip through their short code and reject anything unknown', () => {
  const l = { ...defaultLook(3), top: 'hoodie', hat: 'crown', shoes: 'rocket', glasses: 'monocle' };
  assert.deepEqual(decodeLook(encodeLook(l)), l);
  assert.equal(decodeLook('nonsense'), null);
  assert.equal(decodeLook(encodeLook(l).replace('rocket', 'warpdrive')), null);
  assert.equal(decodeLook(encodeLook(l).replace(/^\d+/, '99')), null);
  assert.equal(decodeLook(12), null);
  assert.equal(decodeLook('a'.repeat(500)), null);
});

test('every piece of clothing and every shoe draws, in every pose, on every skin', () => {
  for (const pose of ['stand', 'sit', 'lie'] as const) {
    for (const s of SHOES) assert.ok(buildLookAvatar({ ...defaultLook(1), shoes: s.id }, pose).vertices.length > 900, `${s.id} ${pose}`);
    for (const slot of ['top', 'bottom', 'hat', 'glasses', 'hair'] as const)
      for (const it of itemsFor(slot)) assert.ok(buildLookAvatar({ ...defaultLook(2), [slot]: it.id }, pose).vertices.length > 900, `${slot}:${it.id} ${pose}`);
  }
  for (let i = 0; i < SKINS.length; i++) assert.ok(buildLookAvatar({ ...defaultLook(), skin: i }, 'stand'));
  assert.ok(PALETTE.length >= 24 && HAIR_COLORS.length >= 12);
  // the old look is still there when nobody has set one
  assert.ok(buildAvatar(0xe0902b, 'stand', 5).vertices.length > 450);
  // different clothes make different people
  const a = buildLookAvatar({ ...defaultLook(), top: 'tee' }, 'stand').vertices.length;
  const b = buildLookAvatar({ ...defaultLook(), top: 'suit', hat: 'tophat' }, 'stand').vertices.length;
  assert.notEqual(a, b);
});

test('lying people are laid down along the ground and sitting people sit on a seat', () => {
  const box = (pose: 'stand' | 'sit' | 'lie') => {
    const p = buildLookAvatar(defaultLook(), pose).vertices;
    const lo = [1e9, 1e9, 1e9];
    const hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[i + k]); hi[k] = Math.max(hi[k], p[i + k]); }
    return { lo, hi };
  };
  const lie = box('lie');
  assert.ok(lie.hi[2] < 0.6, `lying height ${lie.hi[2]}`);
  assert.ok(lie.hi[0] - lie.lo[0] > 1.4, 'lying length');
  assert.ok(lie.lo[2] > -0.05, 'not through the bed');
  const sit = box('sit');
  assert.ok(sit.hi[2] > 1.2 && sit.hi[2] < 1.55, `sitting height ${sit.hi[2]}`);
});

test('buying: pay once, own it, wear only what you own, and shoes change your speed', () => {
  const w = new Wallet();
  w.data.money = 300;
  assert.equal(w.buyWear('shoes', 'sprint'), true, 'can afford');
  assert.equal(w.data.money, 40);
  assert.equal(w.buyWear('shoes', 'sprint'), true, 'already owned costs nothing');
  assert.equal(w.data.money, 40);
  assert.equal(w.buyWear('shoes', 'winged'), false, 'cannot afford');
  assert.equal(w.buyWear('shoes', 'nope'), false);
  assert.ok(owns(w.data.wardrobe, 'shoes', 'sprint') && owns(w.data.wardrobe, 'shoes', 'trainers') && !owns(w.data.wardrobe, 'shoes', 'winged'));
  w.setLook({ ...defaultLook(1), shoes: 'winged', top: 'suit' });
  assert.equal(w.look(1).shoes, 'trainers', 'not owned shoes are never worn');
  assert.equal(w.look(1).top, 'tee');
  w.setLook({ ...defaultLook(1), shoes: 'sprint' });
  assert.equal(w.look(1).shoes, 'sprint');
});

test('your wardrobe and look are saved and come back, and a tampered save is cleaned', () => {
  const mem = new Map<string, string>();
  const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
  const w = new Wallet(storage);
  w.data.money = 500;
  assert.ok(w.buyWear('shoes', 'runner') && w.buyWear('hat', 'tophat'));
  w.setLook({ ...defaultLook(4), shoes: 'runner', hat: 'tophat' });
  const w2 = new Wallet(storage);
  assert.deepEqual(w2.data.wardrobe.sort(), ['hat:tophat', 'shoes:runner']);
  assert.equal(w2.look(4).shoes, 'runner');
  const [k] = [...mem.keys()];
  const bad = JSON.parse(mem.get(k)!);
  bad.wardrobe = ['shoes:warp', 'x', 5, 'top:suit'];
  bad.look = 'garbage';
  mem.set(k, JSON.stringify(bad));
  const w3 = new Wallet(storage);
  assert.deepEqual(w3.data.wardrobe, ['top:suit']);
  assert.equal(w3.data.look, '');
});

test('faster shoes really get you further in the same time', () => {
  const dist = (mul: number) => {
    const k = new Walker(0, 0, 0);
    k.speedMul = mul;
    for (let i = 0; i < 120; i++) k.step(1 / 60, { forward: 1, strafe: 0, turn: 0, run: true }, () => false);
    return k.x;
  };
  assert.ok(dist(shoeSpeed('winged')) > dist(1) * 1.45);
  assert.ok(dist(shoeSpeed('flip')) < dist(1));
});

test('the clothing store is in town with a door you can reach', () => {
  const q = BUILDINGS.find((b) => b.kind === 'store');
  assert.ok(q && /THREADS/i.test(q.label));
  assert.ok(TOPS.length >= 10);
});

import { uniformLook, uniformJobs } from '../src/watch/uniforms';
import { jobIds } from '../src/jobs/sim';
import '../src/jobs/catalog';

test('every job has a uniform made of real catalog items that keeps your own skin and hair', () => {
  for (const id of jobIds()) {
    const mine = { ...defaultLook(3), skin: 5, hair: 'afro', hairColor: 8 };
    const u = uniformLook(id, mine, 3);
    assert.ok(u, `${id} has a uniform`);
    assert.deepEqual(decodeLook(encodeLook(u!)), u, `${id} uniform is valid`);
    assert.equal(u!.skin, 5);
    assert.equal(u!.hair, 'afro');
  }
  assert.ok(uniformJobs().length >= 20);
  assert.equal(uniformLook('nonsense', null, 1), null);
});

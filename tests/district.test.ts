import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CITIES } from '../src/watch/geo';
import { districtOf, styleOf } from '../src/watch/district';
import { buildScape, walkable, nearestSpot } from '../src/watch/scape';

const generated = CITIES.filter((c) => c.id !== 'harborview');

function reach(c: (typeof CITIES)[number]): { ok: number; bad: string[] } {
  const s = buildScape('city', 1, c, false);
  const step = 1;
  const G = Math.max(...s.floors.map((f) => f.x1));
  const n = Math.ceil((2 * G) / step) + 1;
  const seen = new Uint8Array(n * n);
  const idx = (x: number, y: number): number => Math.round((y + G) / step) * n + Math.round((x + G) / step);
  const q: Array<[number, number]> = [[s.start.x, s.start.y]];
  seen[idx(s.start.x, s.start.y)] = 1;
  while (q.length) {
    const [x, y] = q.pop()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx * step;
      const ny = y + dy * step;
      if (nx < -G || nx > G || ny < -G || ny > G || seen[idx(nx, ny)] || !walkable(s, nx, ny, 0.3)) continue;
      seen[idx(nx, ny)] = 1;
      q.push([nx, ny]);
    }
  }
  const bad: string[] = [];
  let ok = 0;
  for (const sp of s.spots) {
    if (sp.follow !== undefined || sp.kind === 'seat' || sp.kind === 'sight') continue;
    if (seen[idx(Math.round(sp.x), Math.round(sp.y))] || seen[idx(Math.round(sp.x) + 1, Math.round(sp.y))] || seen[idx(Math.round(sp.x) - 1, Math.round(sp.y))] || seen[idx(Math.round(sp.x), Math.round(sp.y) + 1)] || seen[idx(Math.round(sp.x), Math.round(sp.y) - 1)]) ok++;
    else bad.push(sp.id);
  }
  return { ok, bad };
}

test('only the two biggest tiers can be urban', () => {
    for (const c of generated) if (c.tier < 4) assert.equal(styleOf(c), 'suburban');
    assert.ok(generated.some((c) => styleOf(c) === 'urban'));
    assert.ok(generated.some((c) => c.tier >= 4 && styleOf(c) === 'suburban'));
  });
test('every city has lots, each with homes to buy, deterministic', () => {
    for (const c of generated) {
      const d = districtOf(c);
      assert.ok(d.lots.length >= 8);
      assert.deepEqual(districtOf(c), d);
      for (const l of d.lots) {
        assert.ok(l.units.length > 0);
        if (d.style === 'suburban') assert.equal(l.kind, 'house');
        else assert.equal(l.kind, 'tower');
      }
    }
  });
test('urban cities have no houses, only towers with flats, lofts and penthouses', () => {
    for (const c of generated.filter((x) => styleOf(x) === 'urban')) {
      const d = districtOf(c);
      assert.ok(d.lots.every((l) => l.kind === 'tower'));
      const types = new Set(d.lots.flatMap((l) => l.units.map((u) => u.typeId)));
      assert.deepEqual([...types].sort(), ['flat', 'loft', 'tower']);
    }
  });
test('houses do not block the avenues and every door can be walked up to', () => {
    for (const c of generated) {
      const d = districtOf(c);
      for (const l of d.lots)
        for (const r of d.roads) {
          const o = l.rect.x0 < r.x1 && l.rect.x1 > r.x0 && l.rect.y0 < r.y1 && l.rect.y1 > r.y0;
          assert.equal(o, false, `${c.id} lot ${l.id} on a road`);
        }
    }
  });
test('every door and shop in every city is reachable on foot from where you arrive', () => {
    const fails: string[] = [];
    for (const c of generated) {
      const r = reach(c);
      if (r.bad.length) fails.push(`${c.id}: ${r.bad.join(',')}`);
    }
    assert.deepEqual(fails, []);
});
test('you can use a door when standing at it', () => {
    const c = generated[5];
    const s = buildScape('city', 1, c, false);
    const sp = s.spots.find((x) => x.id === 'lot:0')!;
    assert.equal(nearestSpot(s, sp.x, sp.y, 0)?.id, 'lot:0');
  });

import { Wallet, START_MONEY, type StorageLike } from '../src/watch/save';
const mem = (): StorageLike => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
};
test('buying a home in a city: priced there, once, kept in the save', () => {
  const st = mem();
  const w = new Wallet(st);
  w.data.money = 500000;
  const c = generated.find((x) => styleOf(x) === 'urban') ?? generated[40];
  const d = districtOf(c);
  const u = d.lots[0].units[0];
  const pid = w.buyProperty(u.typeId, { id: c.id, lot: 0, unit: u.n, price: u.price, name: `Home, ${c.name}` });
  assert.ok(pid !== null);
  assert.equal(w.data.money, 500000 - u.price);
  assert.equal(w.buyProperty(u.typeId, { id: c.id, lot: 0, unit: u.n, price: u.price, name: 'again' }), null, 'the same unit cannot be bought twice');
  const w2 = new Wallet(st);
  const p = w2.data.props.find((q) => q.pid === pid)!;
  assert.deepEqual(p.city, { id: c.id, lot: 0, unit: u.n, paid: u.price });
  assert.equal(w2.resaleValue(pid!), Math.floor(u.price * 0.6));
  assert.ok(START_MONEY >= 0);
});
test('a city home costs more in a dearer city', () => {
  const cheap = generated.filter((c) => c.tier === 0).map((c) => districtOf(c).lots[0].units[0].price);
  const dear = generated.filter((c) => c.tier === 5).map((c) => districtOf(c).lots[0].units[0].price);
  assert.ok(Math.min(...dear) > Math.max(...cheap) * 0.9);
});

import { isTyping } from '../src/input/keyboard';
test('game keys leave text boxes alone', () => {
  assert.equal(isTyping({ target: { tagName: 'INPUT', type: 'password' } }), true);
  assert.equal(isTyping({ target: { tagName: 'INPUT', type: 'text' } }), true);
  assert.equal(isTyping({ target: { tagName: 'TEXTAREA' } }), true);
  assert.equal(isTyping({ target: { tagName: 'INPUT', type: 'checkbox' } }), false);
  assert.equal(isTyping({ target: { tagName: 'DIV' } }), false);
  assert.equal(isTyping({}), false);
});

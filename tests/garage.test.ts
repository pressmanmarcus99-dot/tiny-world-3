import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOTS } from '../src/watch/city';
import { PROPERTY_TYPES, newPlan } from '../src/watch/catalog';
import { GARAGE_PRICE, garageBlocks, garageSite, setGarageBlocks, slotFor, withPump } from '../src/watch/garage';

const ok = PROPERTY_TYPES.filter((t) => !['studio', 'flat'].includes(t.id));

test('a garage fits beside most houses, never on apartment lots', () => {
  for (const l of LOTS) {
    if (l.cls === 'U') assert.equal(garageSite(l, newPlan('flat')), null);
  }
  const cabin = LOTS.find((l) => l.cls === 'S')!;
  assert.ok(garageSite(cabin, newPlan('cabin')));
  assert.equal(garageSite(cabin, newPlan('house')), null, 'no room beside a big house on a small lot');
  assert.ok(ok.length > 0);
});

test('the slots are inside the garage and two cars fit side by side', () => {
  for (const l of LOTS.filter((x) => x.cls !== 'U')) for (const t of ok) {
    const s = garageSite(l, newPlan(t.id));
    if (!s) continue;
    for (const sl of s.slots) assert.ok(sl.x > s.inner.x0 + 1 && sl.x < s.inner.x1 - 1 && sl.y > s.inner.y0 + 1 && sl.y < s.inner.y1 - 1, `slot inside ${l.index}/${t.id}`);
    assert.ok(Math.hypot(s.slots[0].x - s.slots[1].x, s.slots[0].y - s.slots[1].y) >= 2.5);
  }
});

test('the door decides whether you can drive in; a lined-up slow car locks, a fast or crooked one does not', () => {
  const l = LOTS[0];
  const s = withPump(l, garageSite(l, newPlan('house'))!);
  const mid = { x: (s.inner.x0 + s.inner.x1) / 2, y: (s.inner.y0 + s.inner.y1) / 2 };
  setGarageBlocks([{ outer: s.outer, inner: s.inner, open: false }]);
  assert.equal(garageBlocks(mid.x, mid.y, 0.1), true);
  setGarageBlocks([{ outer: s.outer, inner: s.inner, open: true }]);
  assert.equal(garageBlocks(mid.x, mid.y, 0.1), false);
  assert.equal(garageBlocks(s.outer.x0 + 0.05, mid.y, 0.1), true, 'the walls still block');
  assert.equal(garageBlocks(1e6, 1e6, 0.1), null);
  setGarageBlocks([]);
  const a = s.slots[0];
  assert.equal(slotFor(s, a.x, a.y, a.yaw, 1), 0);
  assert.equal(slotFor(s, s.slots[1].x, s.slots[1].y, a.yaw, 1), 1);
  assert.equal(slotFor(s, a.x, a.y, a.yaw, 9), -1, 'too fast');
  assert.equal(slotFor(s, a.x, a.y, a.yaw + 2, 1), -1, 'crooked');
  assert.ok(s.pump);
  assert.ok(GARAGE_PRICE[2] > GARAGE_PRICE[1]);
});

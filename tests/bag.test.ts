import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ARCHES } from '../src/watch/places';
import { BAG_MAX, bagCount, cleanBag, kindOf, stow, takeOne, type Bag } from '../src/watch/bag';
import { Wallet } from '../src/watch/save';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const groceries = () => ARCHES.grocery.offers;
const keeps = () => ARCHES.books.offers;

test('food is for using, books are keepsakes', () => {
  assert.ok(groceries().some((o) => kindOf(o) === 'use'));
  assert.ok(keeps().every((o) => kindOf(o) === 'keep'));
});

test('stow stacks, takeOne removes one at a time, and the bag has a limit', () => {
  const b: Bag = {};
  const o = groceries()[0];
  stow(b, 'grocery', [o, o, o]);
  assert.equal(b[`grocery:${o.id}`].qty, 3);
  assert.equal(takeOne(b, `grocery:${o.id}`)!.name, o.name);
  assert.equal(b[`grocery:${o.id}`].qty, 2);
  takeOne(b, `grocery:${o.id}`);
  takeOne(b, `grocery:${o.id}`);
  assert.equal(b[`grocery:${o.id}`], undefined);
  assert.equal(takeOne(b, 'nope'), null);
  const lost = stow(b, 'grocery', Array.from({ length: BAG_MAX + 5 }, () => o));
  assert.equal(lost, 5);
  assert.equal(bagCount(b), BAG_MAX);
});

test('the wallet: use applies the effect once, keepsakes lift mood on purchase, saves survive a reload and junk is dropped', () => {
  const storage = mem();
  const w = new Wallet(storage);
  w.data.mood = 40;
  w.data.hunger = 20;
  const food = groceries().find((o) => o.fill > 0)!;
  w.stowGoods('grocery', [food, food]);
  assert.equal(w.data.mood, 40, 'food waits in the bag');
  const used = w.useFromBag(`grocery:${food.id}`)!;
  assert.ok(used && w.data.mood >= 40 + Math.min(used.mood, 60));
  assert.ok(w.data.hunger !== 20 || used.fill === 0);
  assert.equal(w.data.bag[`grocery:${food.id}`].qty, 1);
  const book = keeps()[0];
  const m0 = w.data.mood;
  w.stowGoods('books', [book]);
  assert.ok(w.data.mood >= m0, 'a keepsake lifts mood now');
  assert.equal(w.useFromBag(`books:${book.id}`), null, 'a keepsake is not used up');
  assert.ok(w.dropFromBag(`books:${book.id}`));
  assert.equal(w.data.bag[`books:${book.id}`], undefined);
  const again = new Wallet(storage);
  assert.equal(again.data.bag[`grocery:${food.id}`].qty, 1);
  const junk = cleanBag({ a: { name: 5 }, b: { name: 'x', qty: 1e9, kind: 'use' }, c: { name: 'ok', qty: 2, kind: 'use', mood: 9999, fill: -5 }, d: { name: 'bad kind', qty: 1, kind: 'weapon' } });
  assert.deepEqual(Object.keys(junk), ['b']);
  assert.equal(junk.b.qty, BAG_MAX);
  assert.equal(junk.c, undefined, 'the bag is full');
  const j2 = cleanBag({ c: { name: 'ok', qty: 2, kind: 'use', mood: 9999, fill: -5 } });
  assert.equal(j2.c.mood, 50);
  assert.equal(j2.c.fill, 0);
});

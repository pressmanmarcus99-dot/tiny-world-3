import test from 'node:test';
import assert from 'node:assert/strict';
import { onAir, showAt, stories, weatherAt } from '../src/watch/news';
import { DAY_MS } from '../src/watch/gameClock';
const at = (h: number) => Math.floor(h * 60000) + DAY_MS * 3;
const facts = (h: number) => ({ nowMs: at(h), movers: [{ name: 'Acme', pct: 4.2 }, { name: 'Bolt', pct: -2.1 }], busiest: { name: 'Burger Shack', pct: 0.8 }, quietest: { name: 'Sushi Bar', pct: 0.1 }, races: [{ title: 'Grand Prix', phase: 'Racing' }], online: 3 });
test('show depends on the hour', () => {
  assert.equal(showAt(6).id, 'morning');
  assert.equal(showAt(12).id, 'midday');
  assert.equal(showAt(18).id, 'evening');
  assert.equal(showAt(23).id, 'late');
  assert.equal(showAt(1).id, 'late');
  assert.equal(showAt(3).id, 'overnight');
});
test('stories use the facts and change by show', () => {
  const m = stories(facts(6)).map((s) => s.headline).join('|');
  assert.ok(m.includes('Acme up 4.2%') && m.includes('Burger Shack') && m.includes('Rush hour'));
  assert.ok(stories(facts(18)).some((s) => /Dinner/.test(s.headline)));
  assert.ok(stories(facts(23)).some((s) => /closed/.test(s.headline)));
});
test('on air rotates anchors and weather is deterministic', () => {
  const a = onAir(facts(6), 0), b = onAir(facts(6), 10);
  assert.notEqual(a.story.headline, b.story.headline);
  assert.notEqual(a.anchor, b.anchor);
  assert.deepEqual(weatherAt(at(6)), weatherAt(at(6)));
});

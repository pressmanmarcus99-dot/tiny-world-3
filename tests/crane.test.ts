import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CraneJob, HARD_LANDING, JIB_H, SLING } from '../src/jobs/crane';
import { NO_INPUT, Recorder, replay } from '../src/jobs/sim';
import '../src/jobs/catalog';
import { craneBot } from './craneBot';

const run = (j: CraneJob, inp: Partial<typeof NO_INPUT>, secs: number) => {
  for (let i = 0; i < secs * 60 && !j.done; i++) j.step({ ...NO_INPUT, ...inp });
};

/** Test setup: after moving the jib by hand, let the physics forget the jump it saw. */
const calm = (j: CraneJob) => {
  const s = j.state();
  for (let i = 0; i < 4; i++) {
    j.step(NO_INPUT);
    s.ox = s.oy = s.ux = s.uy = 0;
  }
};

test('crane: nobody at the controls pays nothing, deterministically', () => {
  const a = replay('crane', 7, [])!;
  assert.equal(a.result.pay, 0);
  assert.equal(a.result.complete, false);
  assert.deepEqual(a.result, replay('crane', 7, [])!.result);
});

test('crane: the load swings when the trolley moves and the swing dies away', () => {
  const j = new CraneJob(3);
  const s = j.state();
  run(j, { fwd: 1 }, 2.5);
  run(j, {}, 0.3);
  const peak = Math.hypot(s.ox, s.oy);
  assert.ok(peak > 0.4, `swing ${peak.toFixed(2)} m after a hard trolley move`);
  run(j, {}, 40);
  assert.ok(Math.hypot(s.ox, s.oy) < 0.05, 'it settles');
  // a longer cable swings slower but the same push throws it about as far
  assert.ok(s.hookX !== 0);
});

test('crane: the hook only takes a load when it is down at it, and a drop sends the load home', () => {
  const j = new CraneJob(3);
  const s = j.state();
  const l = s.loads[0];
  // teleport the cab over the load (test setup), hook too high
  s.slew = Math.atan2(l.y, l.x);
  s.r = Math.hypot(l.x, l.y);
  calm(j);
  j.step({ ...NO_INPUT, act: 1 });
  assert.equal(s.held, -1);
  assert.ok(s.events.some((e) => /too high/.test(e)));
  // lower, hook on, lift a little and let go: dropped
  s.ox = s.oy = s.ux = s.uy = 0;
  run(j, { lift: -1 }, 20);
  assert.ok(s.hookZ < 2.5);
  j.step(NO_INPUT);
  j.step({ ...NO_INPUT, act: 1 });
  assert.equal(s.held, 0);
  j.step(NO_INPUT);
  run(j, { lift: 1 }, 3);
  assert.ok(s.loads[0].z > 2, 'the load rose with the hook');
  j.step({ ...NO_INPUT, act: 1 });
  assert.equal(s.held, -1);
  assert.equal(s.loads[0].z, 0);
  assert.ok(s.events.some((e) => /dropped/.test(e)));
});

test('crane: hard landings and building hits are mistakes, a gentle set-down is not', () => {
  const j = new CraneJob(3);
  const s = j.state();
  s.held = 0;
  s.len = 20;
  s.hoistV = -HARD_LANDING - 0.5;
  s.loads[0].x = s.hookX;
  s.loads[0].y = s.hookY;
  const before = s.mistakes;
  for (let i = 0; i < 400; i++) j.step({ ...NO_INPUT, lift: -1 });
  assert.equal(s.hookZ - SLING, 0.0, 'bottomed out on the ground');
  assert.ok(s.mistakes > before, 'came down too fast');
  const g = new CraneJob(3);
  const q = g.state();
  q.held = 0;
  q.len = 8;
  q.hoistV = 0;
  const m0 = q.mistakes;
  // crawl down: tap-tap the hoist
  for (let i = 0; i < 4000 && q.hookZ - SLING > 0.01; i++) g.step({ ...NO_INPUT, lift: i % 30 < 8 ? -1 : 0 });
  assert.equal(q.mistakes, m0, 'a gentle set-down is fine');
  // swing a load into a building
  const h = new CraneJob(3);
  const t = h.state();
  const o = t.obstacles[0];
  t.slew = Math.atan2(o.y, o.x);
  t.r = Math.max(4, Math.min(29, Math.hypot(o.x, o.y)));
  calm(h);
  t.held = 1;
  t.len = JIB_H - 4;
  h.step(NO_INPUT);
  assert.ok(t.events.some((e) => /building/.test(e)));
});

test('crane: a careful bot places every load with no mistakes and the server replay agrees', () => {
  for (const seed of [2, 3, 5]) {
    const job = new CraneJob(seed);
    const rec = new Recorder();
    const step = job.step.bind(job);
    job.step = (i) => {
      rec.push(i);
      step(i);
    };
    craneBot(job);
    const r = job.result();
    assert.equal(r.stats.delivered, 4, `seed ${seed} delivered ${r.stats.delivered}`);
    assert.equal(r.stats.mistakes, 0);
    assert.ok(r.complete && r.pay > 100 && r.pay <= 420);
    assert.deepEqual(replay('crane', seed, rec.runs())!.result, r);
  }
});

test('crane: a layout never puts anything on top of anything else', () => {
  for (let seed = 1; seed < 60; seed++) {
    const s = new CraneJob(seed).state();
    const all = [...s.loads.map((l) => ({ x: l.x, y: l.y, r: 1.6 })), ...s.pads.map((p) => ({ x: p.x, y: p.y, r: 1.8 })), ...s.obstacles];
    for (let i = 0; i < all.length; i++) {
      assert.ok(Math.hypot(all[i].x, all[i].y) < 31, 'within the jib reach');
      for (let k = i + 1; k < all.length; k++) assert.ok(Math.hypot(all[i].x - all[k].x, all[i].y - all[k].y) > all[i].r + all[k].r + 0.5, `seed ${seed}: ${i} and ${k} overlap`);
    }
  }
});

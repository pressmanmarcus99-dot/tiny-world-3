import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FlightJob, STALL, VR, layoutFor, rwyFrame } from '../src/jobs/flight';
import { NO_INPUT, Recorder, replay, unpackInput } from '../src/jobs/sim';
import '../src/jobs/catalog';
import { flightBot } from './flightBot';

const run = (j: FlightJob, inp: Partial<typeof NO_INPUT>, secs: number) => {
  for (let i = 0; i < secs * 60 && !j.done; i++) j.step({ ...NO_INPUT, ...inp });
};

test('flight: parked with nobody at the controls pays nothing', () => {
  const r = replay('flight', 4, [])!.result;
  assert.equal(r.pay, 0);
  assert.equal(r.complete, false);
});

test('flight: the aircraft needs speed to rotate, then climbs and trades speed for height', () => {
  const j = new FlightJob(2);
  const s = j.state();
  run(j, { lift: 1 }, 2);
  run(j, { fwd: -1 }, 1); // pulling back too early does nothing
  assert.ok(s.onGround && s.z === 0);
  run(j, { lift: 1 }, 20);
  assert.ok(s.v > VR);
  run(j, { fwd: -1 }, 1.5);
  assert.ok(!s.onGround && s.z > 0, 'lifted off');
  const v0 = s.v;
  run(j, { fwd: -1, lift: 1 }, 6);
  assert.ok(s.gamma > 0.1 && s.v < v0 + 1, 'a steep climb costs speed');
});

test('flight: too slow means a stall, and banking turns the aircraft', () => {
  const j = new FlightJob(2);
  const s = j.state();
  Object.assign(s, { onGround: false, z: 500, v: 60, gamma: 0 });
  run(j, { turn: 1 }, 6);
  assert.ok(s.h > 0.2 && s.roll > 0.3, 'left bank turns left');
  s.v = STALL[0] - 6;
  s.thr = 0;
  run(j, {}, 1);
  assert.ok(s.stalled && s.events.includes('stalled'));
});

test('flight: gear up, too steep or off the runway are crashes; gear down on the runway is a landing', () => {
  const mk = (patch: object) => {
    const j = new FlightJob(2);
    const s = j.state();
    const B = s.runways[1];
    Object.assign(s, { onGround: false, x: B.x - Math.cos(B.h) * 100 + Math.cos(B.h) * 300, y: B.y - Math.sin(B.h) * 100 + Math.sin(B.h) * 300, h: B.h, z: 3, v: 40, flaps: 2, gamma: -0.03, thr: 0.4 }, patch);
    return j;
  };
  const ok = mk({});
  run(ok, {}, 6);
  assert.ok(ok.state().landed && !ok.state().end, 'a normal touchdown on runway B');
  const noGear = mk({ gear: false });
  run(noGear, {}, 6);
  assert.equal(noGear.state().end, 'crashed');
  const steep = mk({ gamma: -0.3, z: 20 });
  run(steep, {}, 6);
  assert.equal(steep.state().end, 'crashed');
  const grass = mk({ x: 700, y: 900 });
  run(grass, {}, 12);
  assert.equal(grass.state().end, 'crashed');
});

test('flight: layouts are flyable: gates are spread out and runway B is far from A', () => {
  for (let seed = 1; seed < 80; seed++) {
    const { runways, gates } = layoutFor(seed);
    assert.ok(Math.hypot(runways[1].x, runways[1].y) > 2200, 'far enough');
    assert.ok(Math.hypot(gates[0].x - gates[1].x, gates[0].y - gates[1].y) > 1500, `seed ${seed}: gates 1 and 2 are apart`);
    const f = rwyFrame(runways[1], gates[2].x, gates[2].y);
    assert.ok(Math.abs(f.along + 1300) < 1 && Math.abs(f.lat) < 1, 'the last gate is on the final approach');
  }
});

test('flight: a careful captain flies the whole route and lands, and the server replay agrees', () => {
  for (const seed of [1, 2, 3, 7, 11, 19, 33, 42]) {
    const job = new FlightJob(seed);
    const rec = new Recorder();
    const step = job.step.bind(job);
    job.step = (i) => {
      rec.push(i);
      step(i);
    };
    flightBot(job);
    const r = job.result();
    assert.ok(r.complete, `seed ${seed}: ${JSON.stringify(r)} ${job.state().events.slice(-3)}`);
    assert.equal(r.stats.mistakes, 0, `seed ${seed}`);
    assert.ok(r.pay > 250 && r.pay <= 520);
    // the bot taps keys far more often than a person, so replay the raw bytes (the wire format caps run counts)
    const again = new FlightJob(seed);
    for (const b of rec.bytes) again.step(unpackInput(b));
    assert.deepEqual(again.result(), r);
  }
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Social } from '../src/server/social';
import { ForkliftJob } from '../src/jobs/forklift';
import { Recorder } from '../src/jobs/sim';
import { DAY_MS } from '../src/watch/gameClock';
import { QUALS, SHIFT_BONUS, onShift, qualError, shiftLine, shiftMultiplier } from '../src/jobs/schedule';
import { jobIds } from '../src/jobs/sim';
import '../src/jobs/catalog';
import { driveBot } from './forkliftBot';

test('shift windows: day shifts, wrap-around nights and round-the-clock work', () => {
  assert.ok(onShift('forklift', 6) && onShift('forklift', 17.9) && !onShift('forklift', 18) && !onShift('forklift', 3));
  assert.ok(onShift('police', 23) && onShift('police', 2) && !onShift('police', 12));
  assert.ok(onShift('hospital', 0) && onShift('hospital', 13.5));
  assert.equal(shiftMultiplier('forklift', 12), SHIFT_BONUS);
  assert.equal(shiftMultiplier('forklift', 2), 1);
  assert.match(shiftLine('forklift', 12), /On shift now/);
  assert.match(shiftLine('forklift', 2), /Off shift.*06:00/);
  for (const j of jobIds()) assert.ok([true, false].includes(onShift(j, 12)), j);
});

test('qualifications point at real jobs and explain what you need', () => {
  for (const [job, q] of Object.entries(QUALS)) {
    assert.ok(jobIds().includes(job) && jobIds().includes(q.job), job);
    assert.ok(q.level >= 1 && q.level <= 4);
  }
  const none = () => 0;
  assert.match(qualError('crane', none, (j) => j, (l) => `rung${l}`)!, /rung2 at forklift/);
  assert.equal(qualError('crane', (j) => (j === 'forklift' ? 2 : 0), (j) => j, (l) => `${l}`), null);
  assert.equal(qualError('forklift', none, (j) => j, (l) => `${l}`), null);
});

const mk = (start: number) => {
  let t = start;
  const out: Array<{ id: number; m: Record<string, any> }> = [];
  const s = new Social((id, m) => out.push({ id, m: m as Record<string, any> }), undefined, () => t, () => 7.5 / 0x7fffffff);
  s.connect(1, 'A');
  s.hello(1, 'A', 'cid-aaaaaa');
  return { s, out, adv: (ms: number) => (t += ms) };
};
const last = (out: Array<{ m: Record<string, any> }>, type: string) => [...out].reverse().find((o) => o.m.type === type)?.m;
const emp = (s: Social, v: Record<string, { level: number; xp: number }>) => ((s as any).conns.get(1).account.employment = v);

test('the server refuses a crane or a flight until you are qualified, and allows it after', () => {
  const { s, out } = mk(40 * DAY_MS + 12 * 60_000);
  s.jobStart(1, 'crane');
  assert.equal(last(out, 'jobDone')!.ok, false);
  assert.match(last(out, 'jobDone')!.error, /Qualification needed.*Forklift/);
  s.jobStart(1, 'flight');
  assert.match(last(out, 'jobDone')!.error, /Qualification needed/);
  emp(s, { forklift: { level: 2, xp: 400 }, baggage: { level: 1, xp: 10 } });
  out.length = 0;
  s.jobStart(1, 'crane');
  assert.equal(last(out, 'jobGo')!.job, 'crane');
  s.jobStart(1, 'flight');
  assert.match(last(out, 'jobDone')!.error, /Qualification needed/, 'one rung at baggage is not enough for flight');
});

test('pay carries the shift premium when the shift started on shift, and not when it started off shift', () => {
  const pays: number[] = [];
  for (const hour of [12, 2]) {
    const { s, out, adv } = mk(50 * DAY_MS + hour * 60_000);
    emp(s, { forklift: { level: 2, xp: 400 } });
    s.jobStart(1, 'forklift');
    const go = last(out, 'jobGo')!;
    const job = new ForkliftJob(go.seed);
    const rec = new Recorder();
    const step = job.step.bind(job);
    job.step = (i) => (rec.push(i), step(i));
    driveBot(job);
    adv(160_000);
    s.jobFinish(1, 'forklift', rec.runs());
    const done = last(out, 'jobDone')!;
    assert.equal(done.ok, true);
    assert.equal(done.shift, hour === 12);
    pays.push(done.paid);
    assert.ok(done.result.pay > 0);
    // the base is pay × rung (1.0 at Operator), times the premium on shift
    assert.ok(done.paid >= Math.round(done.result.pay * (hour === 12 ? SHIFT_BONUS : 1)) - 1);
  }
  assert.ok(pays[0] > pays[1], 'on-shift pay is higher for the same seed');
});

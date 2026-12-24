import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../src/jobs/catalog';
import { createJob, jobVariants, replay, seedForVariant, variantOf } from '../src/jobs/sim';
import { play, aimBot, reelBot, radarBot, rhythmBot, torqueBot, padsBot, sweepBot, wireBot, type Bot } from './miniBots';

/** [job, variant index, bot, score the bot must reach] — every new hands-on task. */
const TASKS: Array<[string, number, Bot, number]> = [
  ['hospital', 0, rhythmBot, 100],
  ['hospital', 1, padsBot, 100],
  ['school', 0, padsBot, 100],
  ['school', 1, padsBot, 100],
  ['automotive', 0, torqueBot, 100],
  ['electrical', 0, wireBot, 100],
  ['media', 0, rhythmBot, 100],
  ['entertainment', 0, rhythmBot, 100],
  ['hotel', 0, sweepBot, 60],
  ['supermarket', 0, sweepBot, 60],
  ['fire', 0, aimBot, 100],
  ['fishing', 0, reelBot, 100],
  ['police', 0, radarBot, 100],
  ['waste', 0, rhythmBot, 100],
  ['farming', 0, sweepBot, 60],
  ['delivery', 0, padsBot, 100],
  ['transit', 0, padsBot, 100],
  ['carsales', 0, padsBot, 100],
  ['carsales', 1, sweepBot, 60],
];

test('a seed carries its task: the server and the player run the same one', () => {
  for (const id of ['carsales', 'hospital', 'school', 'automotive', 'electrical', 'media', 'entertainment', 'hotel', 'supermarket', 'fire', 'fishing', 'police', 'waste', 'farming', 'delivery', 'transit']) {
    const n = jobVariants(id).length;
    assert.ok(n >= 2, `${id} has at least two tasks`);
    for (let v = 0; v < n; v++) for (const r of [0, 0.31, 0.99]) assert.equal(variantOf(id, seedForVariant(id, r, v)), v);
    assert.ok(variantOf(id, seedForVariant(id, 0.5)) < n);
  }
});

for (const [id, v, bot, need] of TASKS) {
  const name = jobVariants(id)[v].name;
  test(`${id}: ${name} can be played to a pass, idling fails, and the server replay agrees`, () => {
    for (const r of [0.13, 0.62]) {
      const seed = seedForVariant(id, r, v);
      const idle = createJob(id, seed)!;
      play(idle, null);
      assert.ok(idle.done, 'an idle shift ends');
      assert.ok(idle.result().score < 60, `idle score ${idle.result().score} is below the hiring line`);
      assert.equal(idle.result().complete, false);

      const sim = createJob(id, seed)!;
      const runs = play(sim, bot);
      const res = sim.result();
      assert.ok(res.score >= need, `${id}/${name} seed ${seed}: bot scored ${res.score} (stats ${JSON.stringify(res.stats)})`);
      assert.ok(res.pay > 0);
      const rep = replay(id, seed, runs)!;
      assert.ok(rep, 'the recording is valid');
      assert.equal(rep.result.score, res.score, 'the server replay gets the same score');
      assert.equal(JSON.stringify(rep.result.stats), JSON.stringify(res.stats));
    }
  });
}

import { Social } from '../src/server/social';
test('the server gives the task the player chose and pays a hands-on shift from its own replay', () => {
  let t = 1_000_000_000;
  const out: Array<{ id: number; m: Record<string, any> }> = [];
  const s = new Social((id, m) => out.push({ id, m: m as Record<string, any> }), undefined, () => t, () => 0.37);
  s.connect(1, 'A');
  s.hello(1, 'A', 'cid-aaaaaa');
  const last = (type: string) => [...out].reverse().find((o) => o.m.type === type)?.m;
  for (const [job, v, bot] of [['hospital', 1, padsBot], ['electrical', 0, wireBot], ['automotive', 0, torqueBot]] as const) {
    s.jobStart(1, job, v);
    const go = last('jobGo')!;
    assert.equal(go.job, job);
    assert.equal(variantOf(job, go.seed), v, 'the seed runs the task that was asked for');
    const runs = play(createJob(job, go.seed)!, bot);
    t += 250_000;
    s.jobFinish(1, job, runs);
    const done = last('jobDone')!;
    assert.equal(done.ok, true, JSON.stringify(done));
    assert.ok(done.result.score >= 100, `${job} score ${done.result.score}`);
  }
  s.jobStart(1, 'hospital', 99); // nonsense falls back to a random valid task
  assert.ok(variantOf('hospital', last('jobGo')!.seed) < 3);
});

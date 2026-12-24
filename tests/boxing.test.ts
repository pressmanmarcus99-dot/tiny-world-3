import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ArenaRoom, LOBBY_SECONDS, TIERS } from '../src/arena/room';
import { COUNT_SECONDS, MAX_DOWNS, REST_SECONDS, ROUNDS, ROUND_SECONDS } from '../src/arena/boxing';

const start = (seed: number): ArenaRoom => {
  const r = new ArenaRoom('b', TIERS[0], seed);
  r.join(1, 'A', 'gloves');
  for (let t = 0; t < LOBBY_SECONDS + 1; t += 0.1) r.step(0.1);
  assert.equal(r.phase, 'fight');
  return r;
};
const idle = (r: ArenaRoom, secs: number) => {
  for (let t = 0; t < secs; t += 1 / 30) {
    const out = r.step(1 / 30);
    if (out) return out;
  }
  return null;
};

test('a knockdown starts a standing count: the downed boxer cannot be hit, everyone is frozen, then he gets up', () => {
  const r = start(3);
  const [a, b] = r.entrants.map((e) => e.fighter);
  a.health = 1;
  r.world.kill(a, b.id);
  assert.ok(!a.dead, 'down, not out');
  assert.ok(r.bout!.count > 0 && r.bout!.countId === a.id);
  assert.ok(a.downT > 0 && a.health > 10, 'health is partly restored');
  const hp = a.health;
  r.world.step(0.1, new Map()); // nothing can hurt him while he is down
  assert.equal(a.health, hp);
  const snap = r.snapshot() as { cnt: number; cid: number };
  assert.ok(snap.cnt > 0 && snap.cid === a.id);
  idle(r, COUNT_SECONDS + 0.5);
  assert.equal(r.bout!.count, 0);
  assert.equal(a.downT, 0);
  assert.ok(a.action !== 'stagger', 'he is up');
});

test('the third knockdown is a TKO and the other boxer wins', () => {
  const r = start(4);
  const [a, b] = r.entrants.map((e) => e.fighter);
  for (let i = 0; i < MAX_DOWNS - 1; i++) {
    a.health = 1;
    r.world.kill(a, b.id);
    assert.ok(!a.dead);
    idle(r, COUNT_SECONDS + 0.5);
  }
  a.health = 1;
  r.world.kill(a, b.id);
  assert.ok(a.dead, 'stopped on the third knockdown');
  const out = idle(r, 3);
  assert.ok(out, 'the bout ends');
  assert.equal(r.method, 'TKO');
});

test(`rounds: bell after ${ROUND_SECONDS}s, a ${REST_SECONDS}s rest with stamina back, and a decision after round ${ROUNDS}`, () => {
  const r = start(5);
  // stop the fighters from fighting each other so the clock decides
  for (const e of r.entrants) e.ai = null;
  const [a, b] = r.entrants.map((e) => e.fighter);
  idle(r, ROUND_SECONDS + 0.5);
  assert.ok(r.bout!.rest > 0, 'resting between rounds');
  a.stamina = 5;
  idle(r, REST_SECONDS + 0.5);
  assert.equal(r.bout!.round, 2);
  assert.ok(a.stamina > 30, 'rested');
  // give A the better round 2 and 3
  a.health = b.health;
  r.bout!.landed(a.id, 40);
  idle(r, ROUND_SECONDS + REST_SECONDS + 0.5);
  r.bout!.landed(a.id, 40);
  const out = idle(r, ROUND_SECONDS + 1);
  assert.ok(out, 'decision reached');
  assert.equal(r.method, 'decision');
  assert.equal(r.winnerPid, 1, 'A wins on the cards');
  assert.ok(r.bout!.card.get(a.id)! > r.bout!.card.get(b.id)!);
});

test('an even bout is a draw', () => {
  const r = start(6);
  for (const e of r.entrants) e.ai = null;
  const out = idle(r, 400);
  assert.ok(out);
  assert.equal(r.winnerPid, null);
});

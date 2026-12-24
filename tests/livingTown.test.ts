import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Social } from '../src/server/social';
import { ForkliftJob } from '../src/jobs/forklift';
import { Recorder } from '../src/jobs/sim';
import { cleanTown, towerFloors, businessPrice, workplace, OWNER_SHARE } from '../src/server/town';
import { newPlan } from '../src/watch/catalog';
import { driveBot } from './forkliftBot';

const mk = () => {
  let t = 1_000_000_000;
  const out: Array<{ id: number; m: Record<string, any> }> = [];
  const s = new Social((id, m) => out.push({ id, m: m as Record<string, any> }), undefined, () => t, () => 7.5 / 0x7fffffff);
  for (const [id, n] of [[1, 'Owner'], [2, 'Worker'], [3, 'Newcomer']] as const) {
    s.connect(id, n);
    s.hello(id, n, `cid-${n.toLowerCase()}1`);
  }
  const acct = (id: number) => (s as any).conns.get(id).account;
  const last = (id: number, type: string) => [...out].reverse().find((o) => o.id === id && o.m.type === type)?.m;
  return { s, out, acct, last, adv: (ms: number) => (t += ms) };
};

function play(seed: number): number[] {
  const job = new ForkliftJob(seed);
  const rec = new Recorder();
  const step = job.step.bind(job);
  job.step = (i) => {
    rec.push(i);
    step(i);
  };
  driveBot(job);
  return rec.runs();
}

function shift(h: ReturnType<typeof mk>, id: number) {
  h.s.jobStart(id, 'forklift');
  const go = h.last(id, 'jobGo')!;
  const runs = play(go.seed);
  h.adv(170_000);
  h.s.jobFinish(id, 'forklift', runs);
  return h.last(id, 'jobDone')!;
}

test('tower floors follow delivered pallets and wrap after a finished tower', () => {
  assert.equal(towerFloors(0), 0);
  assert.equal(towerFloors(4), 1);
  assert.equal(towerFloors(79), 19);
  assert.equal(towerFloors(80), 0);
});

test('buying a business: one owner per workplace, limit of three, only the owner can manage it', () => {
  const h = mk();
  h.s.bizBuy(1, 'construction');
  assert.equal(h.last(1, 'bizOk')!.b, 'construction');
  assert.equal(h.last(1, 'town')!.businesses.construction.mine, true);
  assert.equal(h.last(2, 'town')!.businesses.construction.mine, false);
  h.s.bizBuy(2, 'construction');
  assert.match(h.last(2, 'bizErr')!.error, /already has an owner/);
  assert.equal(h.last(2, 'bizErr')!.refund, businessPrice(workplace('construction')!), 'the price is refunded');
  h.s.bizSet(2, 'construction', 30, false);
  assert.match(h.last(2, 'bizErr')!.error, /not your business/);
  h.s.bizSet(1, 'construction', 20, true);
  assert.equal(h.last(1, 'town')!.businesses.construction.bonus, 20);
  h.s.bizSet(1, 'construction', 99, true);
  assert.equal(h.last(1, 'town')!.businesses.construction.bonus, 20, 'bonus must be one of the offered choices');
  h.s.bizFunds(1, 'construction', -5);
  assert.equal(h.last(1, 'town')!.businesses.construction.funds, 0);
  h.s.bizFunds(1, 'construction', 500);
  h.s.bizFunds(1, 'construction', 1.5);
  assert.equal(h.last(1, 'bizErr')!.refund, 0);
  assert.equal(h.last(1, 'town')!.businesses.construction.funds, 500);
  h.s.bizFunds(1, 'construction', -200);
  assert.equal(h.last(1, 'town')!.businesses.construction.funds, 300);
  assert.equal(h.last(1, 'payout')!.amount, 200);
});

test('a business that is not hiring turns away newcomers but keeps its workers', () => {
  const h = mk();
  h.s.bizBuy(1, 'construction');
  h.s.bizSet(1, 'construction', undefined, false);
  h.s.jobStart(3, 'forklift');
  assert.match(h.last(3, 'jobDone')!.error, /not hiring/);
  h.acct(2).employment = { forklift: { level: 1, xp: 0 } };
  h.s.jobStart(2, 'forklift');
  assert.equal(h.last(2, 'jobGo')!.job, 'forklift');
});

test('a worker shift pays the owner a share, the owner-funded bonus, and raises the tower', () => {
  const h = mk();
  h.s.bizBuy(1, 'construction');
  h.s.bizSet(1, 'construction', 30, true);
  h.s.bizFunds(1, 'construction', 5000);
  h.acct(2).employment = { forklift: { level: 2, xp: 300 } };
  const before = h.acct(1).earnings ?? 0;
  const done = shift(h, 2);
  assert.equal(done.ok, true);
  assert.ok(done.paid > 0, 'a hired worker is paid');
  const t = h.last(2, 'town')!;
  const biz = t.businesses.construction;
  assert.ok(biz.shifts >= 1);
  assert.ok((h.acct(1).earnings ?? 0) > before, 'the owner earned a share');
  assert.ok(OWNER_SHARE > 0);
  assert.ok(t.pallets >= 0 && t.floors >= 0);
  const mine = h.last(1, 'town')!.businesses.construction;
  assert.ok(mine.funds < 5000, 'the bonus came out of the owner funds');
});

test('a shift at an unowned workplace does not credit anyone else', () => {
  const h = mk();
  h.acct(2).employment = { forklift: { level: 1, xp: 0 } };
  const before = h.acct(1).earnings ?? 0;
  shift(h, 2);
  assert.equal(h.acct(1).earnings ?? 0, before);
});

test('delivery routes use real home addresses and cleanTown survives junk', () => {
  const h = mk();
  h.s.publishHomes(1, [{ pid: 3, residence: true, home: { typeId: 'house', name: 'House', plan: newPlan('house'), items: [] } }]);
  const addr = [...h.out].reverse().find((o) => o.id === 1 && o.m.type === 'homes')!.m.address as string;
  const list = h.s.deliveryAddresses(12345);
  assert.ok(list.includes(addr));
  h.s.jobStart(2, 'delivery');
  const go = h.last(2, 'jobGo')!;
  assert.ok(Array.isArray(go.addr) && go.addr.length >= 1);

  const t = cleanTown({ pallets: -5, towers: 'x', parcels: 3.7, businesses: { nowhere: { owner: 'z' }, construction: { owner: 'cid-a', bonus: 77, funds: 1e12, contract: { need: -1 } } } });
  assert.equal(t.pallets, 0);
  assert.equal(t.parcels, 3);
  assert.equal(Object.keys(t.businesses).join(), 'construction');
  assert.equal(t.businesses.construction.bonus, 0);
  assert.equal(t.businesses.construction.funds, 1_000_000);
  assert.ok(t.businesses.construction.contract.need >= 1);
});

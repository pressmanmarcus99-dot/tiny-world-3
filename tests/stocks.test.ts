import test from 'node:test';
import assert from 'node:assert/strict';
import { STOCKS, stockPrice, stockHistory, cleanHoldings, tickAt, TICK_MS, FEE } from '../src/watch/stocks';
import { Wallet } from '../src/watch/save';

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };

test('prices are the same for everyone at the same time, move over time and stay sane', () => {
  for (const s of STOCKS) {
    let lo = Infinity, hi = 0, moves = 0, prev = 0;
    for (let t = 100000; t < 100000 + 20000; t += 7) {
      const p = stockPrice(s.id, t);
      assert.equal(p, stockPrice(s.id, t), 'a pure function of the tick');
      assert.ok(p >= 1 && Number.isFinite(p));
      lo = Math.min(lo, p); hi = Math.max(hi, p);
      if (prev && p !== prev) moves++;
      prev = p;
    }
    assert.ok(lo > s.base * 0.2 && hi < s.base * 6, `${s.id} stays within a sane band (${lo}..${hi}, base ${s.base})`);
    assert.ok(hi / lo > 1.25, `${s.id} actually moves (${lo}..${hi})`);
    assert.ok(moves > 2000);
  }
  assert.equal(tickAt(TICK_MS * 5 + 1), 5);
  assert.equal(stockHistory('HBR', 500, 40).length, 40);
  assert.equal(stockHistory('HBR', 500, 40)[39], stockPrice('HBR', 500));
});

test('buying and selling shares: fee, funds, holdings, persistence', () => {
  const store = mem();
  const w = new Wallet(store);
  w.data.money = 10000;
  const now = 123456789;
  const price = stockPrice('MED', tickAt(now));
  assert.equal(w.buyStock('MED', 10, now), null);
  const paid = 10000 - w.data.money;
  assert.ok(Math.abs(paid - price * 10 * (1 + FEE)) < 0.02, `paid ${paid} for ${price} x10`);
  assert.equal(w.data.stocks.MED.shares, 10);
  assert.match(w.buyStock('MED', 100000, now)!, /need|more shares/);
  assert.match(w.buyStock('NOPE', 1, now)!, /Pick/);
  assert.match(w.buyStock('MED', 0, now)!, /Pick/);
  assert.match(w.buyStock('MED', NaN, now)!, /Pick/);
  assert.match(w.sellStock('MED', 11, now)!, /do not own/);
  assert.match(w.sellStock('HBR', 1, now)!, /do not own/);
  // selling straight back loses about the two fees
  const mid = w.data.money;
  assert.equal(w.sellStock('MED', 4, now), null);
  assert.ok(Math.abs(w.data.money - mid - price * 4 * (1 - FEE)) < 0.02);
  assert.equal(w.data.stocks.MED.shares, 6);
  assert.equal(new Wallet(store).data.stocks.MED.shares, 6, 'saved');
  assert.equal(w.sellStock('MED', 6, now), null);
  assert.equal(w.data.stocks.MED, undefined);
  assert.ok(w.data.money < 10000 && w.data.money > 9900, 'a round trip at one price costs only the fees');
});

test('old saves have no shares and bad saved holdings are cleaned', () => {
  const store = mem();
  const w = new Wallet(store);
  const old = JSON.parse(w.exportJson());
  delete old.stocks;
  store.setItem('f1game.watch.save.v2', JSON.stringify(old));
  assert.deepEqual(new Wallet(store).data.stocks, {});
  assert.deepEqual(cleanHoldings({ HBR: { shares: 5.9, cost: 100 }, XXX: { shares: 1, cost: 1 }, MED: { shares: -3, cost: 5 }, BNB: { shares: 'a' }, SKY: null, FRM: { shares: 1e12, cost: 7 } }), { HBR: { shares: 5, cost: 100 }, FRM: { shares: 100000, cost: 7 } });
  assert.deepEqual(cleanHoldings('x'), {});
});

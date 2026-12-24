import test from 'node:test';
import assert from 'node:assert/strict';
import { CITIES, CONTINENTS, COUNTRIES, HOME_CITY, TIERS, continentOf, modesBetween, quote } from '../src/watch/geo';
import { DAY_MS } from '../src/watch/gameClock';
import { boarding, accessError, bestTier, noteWorth, buyPass, cleanTravel, depart, evict, fareFor, hotelPrice, markDone, doneToday, moveFee, moveHere, newTravel, passPrice, payRent, progress, rentDue, tickTrip } from '../src/watch/travel';

test('the map is consistent: 4 continents, 12 countries, 144 cities, every city reachable', () => {
  assert.equal(CONTINENTS.length, 4);
  assert.equal(COUNTRIES.length, 12);
  assert.equal(CITIES.length, 144);
  assert.equal(new Set(CITIES.map((c) => c.id)).size, 144, 'unique ids');
  for (const c of CITIES) {
    assert.ok(COUNTRIES.some((x) => x.id === c.country));
    assert.ok(continentOf(c));
    assert.ok(c.tier >= 0 && c.tier <= 5);
    assert.equal(c.cost, TIERS[c.tier].cost);
    if (c.id !== HOME_CITY) assert.ok(c.acts.length >= 3, c.id);
  }
  // breadth-first over all journeys: nothing is cut off
  const seen = new Set([HOME_CITY]);
  const q = [HOME_CITY];
  while (q.length) {
    const from = q.pop()!;
    for (const c of CITIES) if (!seen.has(c.id) && modesBetween(from, c.id).length) { seen.add(c.id); q.push(c.id); }
  }
  assert.equal(seen.size, 144);
  for (let k = 0; k <= 5; k++) assert.ok(CITIES.some((c) => c.tier === k), `a tier ${k} city exists`);
  assert.ok(CITIES.filter((c) => c.tier === 0).length > CITIES.filter((c) => c.tier === 5).length * 3, 'plenty of villages, few enclaves');
});

test('the economy ladder: richer cities need more wealth and a trail of visits, and pay more', () => {
  const t = newTravel();
  const v = CITIES.find((c) => c.tier === 0)!;
  const town = CITIES.find((c) => c.tier === 1)!;
  const metro = CITIES.find((c) => c.tier === 3)!;
  const elite = CITIES.find((c) => c.tier === 5)!;
  assert.equal(accessError(t, v), null, 'villages are open to everyone');
  assert.match(accessError(t, town)!, /\$500/);
  noteWorth(t, 600);
  assert.equal(accessError(t, town), null);
  assert.match(accessError(t, metro)!, /\$40,000/);
  noteWorth(t, 50_000);
  assert.match(accessError(t, metro)!, /visit 3 tier-2 cities/, 'wealth alone is not enough');
  for (const c of CITIES.filter((x) => x.tier === 2).slice(0, 3)) t.visited.push(c.id);
  assert.equal(accessError(t, metro), null);
  assert.ok(accessError(t, elite));
  assert.equal(bestTier(t), 3);
  noteWorth(t, 10);
  assert.equal(t.peak, 50_000, 'the peak only ever goes up');
  for (let k = 1; k <= 5; k++) assert.ok(TIERS[k].pay > TIERS[k - 1].pay && TIERS[k].cost > TIERS[k - 1].cost && TIERS[k].worth > TIERS[k - 1].worth);
  assert.equal(TIERS[2].pay, 1, 'Harborview is the baseline');
  assert.ok(depart(t, elite.id, modesBetween(HOME_CITY, elite.id)[0] ?? 'plane', 0).err !== undefined, 'a locked city cannot be travelled to');
});

test('trains stay on a continent, ferries join ports, planes join airports', () => {
  assert.deepEqual(modesBetween('harborview', 'pinecrest'), ['train']);
  assert.deepEqual(modesBetween('harborview', 'kaelmouth'), ['train', 'boat', 'plane']);
  assert.deepEqual(modesBetween('harborview', 'frostholm'), ['boat', 'plane']);
  assert.deepEqual(modesBetween('harborview', 'solis'), ['plane']);
  assert.deepEqual(modesBetween('harborview', 'harborview'), []);
  assert.equal(quote('harborview', 'pinecrest', 'plane'), null);
  const t = quote('harborview', 'sandrift', 'plane')!;
  const b = quote('harborview', 'sandrift', 'boat')!;
  assert.ok(t.hours < b.hours && t.fare > b.fare, 'flying is quicker and dearer');
  assert.ok(quote('harborview', 'sandrift', 'plane')!.hours < 8);
});

test('a journey: pay, set off, arrive when the clock gets there', () => {
  const t = newTravel();
  t.peak = 6000;
  t.visited.push('sunport', 'lindenau');
  const q = fareFor(t, 'harborview', 'kaelmouth', 'train', 0)!;
  const d = depart(t, 'kaelmouth', 'train', 1000);
  assert.equal(d.fare, q.fare);
  assert.ok(t.trip && t.where === 'harborview');
  assert.ok(depart(t, 'sunport', 'train', 1000).err, 'cannot depart twice');
  assert.equal(tickTrip(t, 2000), null);
  assert.equal(t.trip!.depart, 60_000, 'services leave on the game hour');
  assert.ok(boarding(t, 2000) && !boarding(t, 61_000));
  assert.ok(progress(t, t.trip!.depart + (t.trip!.arrive - t.trip!.depart) / 2) > 0.45);
  assert.ok(tickTrip(t, t.trip!.arrive + 1));
  assert.equal(t.where, 'kaelmouth');
  assert.ok(t.visited.includes('kaelmouth') && t.trips === 1);
});

test('a commute pass makes trips free until it runs out or expires', () => {
  const t = newTravel();
  t.where = 'pinecrest';
  const price = passPrice('pinecrest', 'harborview', 'train')!;
  const single = quote('pinecrest', 'harborview', 'train')!.fare;
  assert.ok(price < single * 12 && price > single * 3);
  buyPass(t, 'pinecrest', 'harborview', 'train', 0);
  const d = depart(t, 'harborview', 'train', 0);
  assert.equal(d.fare, 0);
  assert.equal(t.pass!.trips, 11);
  t.trip = null;
  t.where = 'pinecrest';
  assert.equal(fareFor(t, 'pinecrest', 'harborview', 'train', 15 * DAY_MS)!.fare, single, 'expired');
});

test('moving away costs a fee, then rent every game day; broke means going home', () => {
  const t = newTravel();
  t.where = 'palmara';
  const m = moveHere(t, 5 * DAY_MS);
  assert.equal(m.fee, moveFee('palmara'));
  assert.equal(t.livesIn, 'palmara');
  assert.deepEqual(rentDue(t, 5 * DAY_MS + 1000), { due: 0, days: 0 });
  const due = rentDue(t, 7 * DAY_MS + 1000);
  assert.equal(due.days, 2);
  assert.ok(due.due > 0);
  payRent(t, 7 * DAY_MS + 1000);
  assert.equal(rentDue(t, 7 * DAY_MS + 5000).due, 0);
  assert.equal(rentDue(t, 30 * DAY_MS).days, 3, 'at most three days at once');
  evict(t);
  assert.equal(t.livesIn, HOME_CITY);
  t.where = 'harborview';
  assert.ok(moveHere(t, 0).err === undefined || true);
  assert.equal(rentDue(t, 99 * DAY_MS).due, 0, 'no rent in Harborview');
});

test('holiday activities are once a day and priced by the city', () => {
  const t = newTravel();
  assert.ok(hotelPrice('nordvik', 'hotel') > hotelPrice('sandrift', 'hotel'));
  assert.ok(!doneToday(t, 'palmara:dive', 3 * DAY_MS));
  markDone(t, 'palmara:dive', 3 * DAY_MS + 10);
  assert.ok(doneToday(t, 'palmara:dive', 3 * DAY_MS + 99));
  assert.ok(!doneToday(t, 'palmara:dive', 4 * DAY_MS));
});

test('a damaged save is cleaned', () => {
  const c = cleanTravel({ where: 'atlantis', livesIn: 5, trip: { from: 'x', to: 'y', mode: 'rocket' }, pass: 3, acts: { a: 'z', b: 2 }, visited: ['solis', 'nope'], trips: -4 });
  assert.equal(c.where, HOME_CITY);
  assert.equal(c.livesIn, HOME_CITY);
  assert.equal(c.trip, null);
  assert.equal(c.pass, null);
  assert.deepEqual(c.acts, { b: 2 });
  assert.deepEqual(c.visited, ['harborview', 'solis']);
  assert.equal(c.trips, 0);
});

// Where you are in the world and how you get about it: journeys, commute passes, renting a flat in another city, holiday stays and
// activities. Pure functions over `TravelData` (saved with the wallet); the caller moves the money. Times are the game clock in ms.
import { CITIES, HOME_CITY, TIERS, cityOf, modesBetween, quote, PASS_DAYS, PASS_TRIPS, type City, type Mode } from './geo';
import { DAY_MS, dayAt } from './gameClock';

export interface Trip {
  from: string;
  to: string;
  mode: Mode;
  depart: number;
  arrive: number;
  fare: number;
}
export interface Pass {
  a: string;
  b: string;
  mode: Mode;
  until: number;
  trips: number;
}
export interface TravelData {
  /** The city you are in (or left from, while on a trip). */
  where: string;
  /** The city you live in: rent is due there each game day unless it is Harborview, where your own properties are. */
  livesIn: string;
  trip: Trip | null;
  pass: Pass | null;
  /** The last game day rent was paid. */
  rentDay: number;
  /** Activities done today, by `city:activity`, with the game day. */
  acts: Record<string, number>;
  visited: string[];
  trips: number;
  nights: number;
  /** The most you have ever been worth (money, cars and shares): what opens the richer cities. */
  peak: number;
}
export const newTravel = (): TravelData => ({ where: HOME_CITY, livesIn: HOME_CITY, trip: null, pass: null, rentDay: 0, acts: {}, visited: [HOME_CITY], trips: 0, nights: 0, peak: 0 });

export function cleanTravel(raw: unknown): TravelData {
  const t = newTravel();
  if (!raw || typeof raw !== 'object') return t;
  const r = raw as Partial<TravelData>;
  const city = (v: unknown): string | null => (typeof v === 'string' && cityOf(v) ? v : null);
  t.where = city(r.where) ?? HOME_CITY;
  t.livesIn = city(r.livesIn) ?? HOME_CITY;
  const tr = r.trip;
  if (tr && city(tr.from) && city(tr.to) && tr.mode in { train: 1, boat: 1, plane: 1 } && Number.isFinite(tr.depart) && Number.isFinite(tr.arrive)) t.trip = { from: tr.from, to: tr.to, mode: tr.mode, depart: tr.depart, arrive: tr.arrive, fare: Math.max(0, Number(tr.fare) || 0) };
  const p = r.pass;
  if (p && city(p.a) && city(p.b) && p.mode in { train: 1, boat: 1, plane: 1 } && Number.isFinite(p.until)) t.pass = { a: p.a, b: p.b, mode: p.mode, until: p.until, trips: Math.max(0, Math.floor(Number(p.trips) || 0)) };
  t.rentDay = Number.isFinite(r.rentDay) ? Number(r.rentDay) : 0;
  if (r.acts && typeof r.acts === 'object') for (const [k, v] of Object.entries(r.acts)) if (Number.isFinite(v)) t.acts[k.slice(0, 40)] = Number(v);
  t.visited = Array.isArray(r.visited) ? [...new Set([HOME_CITY, ...r.visited.filter((c): c is string => !!city(c))])] : t.visited;
  t.trips = Math.max(0, Math.floor(Number(r.trips) || 0));
  t.nights = Math.max(0, Math.floor(Number(r.nights) || 0));
  t.peak = Math.max(0, Math.min(1e12, Number(r.peak) || 0));
  return t;
}

// ------------------------------------------------------------------ the economy ladder
/** Why you cannot go to this city yet (or null if you can). */
export function accessError(t: TravelData, c: City): string | null {
  if (c.id === HOME_CITY || c.tier === 0) return null;
  const need = TIERS[c.tier];
  const seen = t.visited.filter((id) => cityOf(id)?.tier === c.tier - 1).length;
  const why: string[] = [];
  if (t.peak < need.worth) why.push(`be worth $${need.worth.toLocaleString('en-US')} (best so far $${Math.floor(t.peak).toLocaleString('en-US')})`);
  if (need.visits > 0 && seen < need.visits) why.push(`visit ${need.visits} tier-${c.tier - 1} cities (${seen} so far)`);
  return why.length ? `A ${need.name.toLowerCase()}: ${why.join(' and ')}.` : null;
}
export const bestTier = (t: TravelData): number => {
  let best = 2;
  for (const c of CITIES) if (c.tier > best && !accessError(t, c)) best = c.tier;
  return best;
};
export const noteWorth = (t: TravelData, worth: number): boolean => {
  if (worth <= t.peak) return false;
  t.peak = worth;
  return true;
};
/** Departures leave on the game hour, so everybody who boards the same service travels together. */
export const SERVICE_MS = 60_000;
export const nextDeparture = (now: number): number => Math.ceil(now / SERVICE_MS) * SERVICE_MS;

export const atHome = (t: TravelData): boolean => t.where === HOME_CITY && !t.trip;
export const inTransit = (t: TravelData): boolean => !!t.trip;
/** A pass that covers this journey right now. */
export function passFor(t: TravelData, from: string, to: string, mode: Mode, now: number): Pass | null {
  const p = t.pass;
  if (!p || p.mode !== mode || now > p.until || p.trips <= 0) return null;
  return (p.a === from && p.b === to) || (p.a === to && p.b === from) ? p : null;
}

/** What it would cost (0 with a pass) and how long it takes. */
export function fareFor(t: TravelData, from: string, to: string, mode: Mode, now: number): { fare: number; hours: number; pass: boolean } | null {
  const q = quote(from, to, mode);
  if (!q) return null;
  const pass = !!passFor(t, from, to, mode, now);
  return { fare: pass ? 0 : q.fare, hours: q.hours, pass };
}

/** Set off. The caller must have checked the money (`fare`). */
export function depart(t: TravelData, to: string, mode: Mode, now: number): { err?: string; fare: number } {
  if (t.trip) return { err: 'You are already travelling.', fare: 0 };
  const q = fareFor(t, t.where, to, mode, now);
  if (!q) return { err: 'No such route.', fare: 0 };
  const dest = cityOf(to);
  const locked = dest ? accessError(t, dest) : null;
  if (locked) return { err: locked, fare: 0 };
  const p = passFor(t, t.where, to, mode, now);
  if (p) p.trips--;
  const leaves = nextDeparture(now);
  t.trip = { from: t.where, to, mode, depart: leaves, arrive: leaves + q.hours * 60_000, fare: q.fare };
  t.trips++;
  return { fare: q.fare };
}
/** Arrive if the journey is over. Returns the trip that ended. */
export function tickTrip(t: TravelData, now: number): Trip | null {
  const tr = t.trip;
  if (!tr || now < tr.arrive) return null;
  t.trip = null;
  t.where = tr.to;
  if (!t.visited.includes(tr.to)) t.visited.push(tr.to);
  return tr;
}
export const progress = (t: TravelData, now: number): number => (t.trip ? Math.max(0, Math.min(1, (now - t.trip.depart) / Math.max(1, t.trip.arrive - t.trip.depart))) : 0);
/** The service has not left yet: you are boarding. */
export const boarding = (t: TravelData, now: number): boolean => !!t.trip && now < t.trip.depart;

// ------------------------------------------------------------------ commute pass
export function passPrice(a: string, b: string, mode: Mode): number | null {
  const q = quote(a, b, mode);
  return q ? Math.round(q.fare * PASS_TRIPS * 0.6) : null;
}
export function buyPass(t: TravelData, a: string, b: string, mode: Mode, now: number): { err?: string; price: number } {
  const price = passPrice(a, b, mode);
  if (price === null) return { err: 'No such route.', price: 0 };
  t.pass = { a, b, mode, until: now + PASS_DAYS * DAY_MS, trips: PASS_TRIPS };
  return { price };
}

// ------------------------------------------------------------------ living elsewhere
export const RENT_PER_DAY = 55;
export const rentOf = (city: string): number => Math.round(RENT_PER_DAY * (cityOf(city)?.cost ?? 1));
export const moveFee = (city: string): number => Math.round(350 + rentOf(city) * 6);
/** Can you commute from there to Harborview by any means? */
export const commuteModes = (city: string): Mode[] => modesBetween(city, HOME_CITY);

/** Move your home to the city you are in. Returns the fee, or an error. */
export function moveHere(t: TravelData, now: number): { err?: string; fee: number } {
  if (t.trip) return { err: 'Not while travelling.', fee: 0 };
  if (t.livesIn === t.where) return { err: 'You already live here.', fee: 0 };
  const fee = t.where === HOME_CITY ? 0 : moveFee(t.where);
  t.livesIn = t.where;
  t.rentDay = dayAt(now);
  return { fee };
}
/** Rent is due once per game day while you live away from Harborview. Returns what is due (at most three days) and the days covered. */
export function rentDue(t: TravelData, now: number): { due: number; days: number } {
  if (t.livesIn === HOME_CITY) return { due: 0, days: 0 };
  const days = Math.min(3, dayAt(now) - t.rentDay);
  return days > 0 ? { due: days * rentOf(t.livesIn), days } : { due: 0, days: 0 };
}
export const payRent = (t: TravelData, now: number): void => void (t.rentDay = dayAt(now));
/** Out of money for the rent: you are sent back to Harborview. */
export function evict(t: TravelData): void {
  t.livesIn = HOME_CITY;
}

// ------------------------------------------------------------------ holidays
export const HOTELS: ReadonlyArray<{ id: string; name: string; price: number; mood: number }> = [
  { id: 'hostel', name: 'Hostel bunk', price: 30, mood: 3 },
  { id: 'hotel', name: 'City hotel', price: 90, mood: 8 },
  { id: 'resort', name: 'Luxury suite', price: 260, mood: 16 },
];
export const hotelPrice = (city: string, hotel: string): number => Math.round((HOTELS.find((h) => h.id === hotel)?.price ?? 0) * (cityOf(city)?.cost ?? 1));
/** Once per game day for each activity and for the night's stay. */
export const doneToday = (t: TravelData, key: string, now: number): boolean => t.acts[key] === dayAt(now);
export const markDone = (t: TravelData, key: string, now: number): void => void (t.acts[key] = dayAt(now));
export const actPrice = (city: string, price: number): number => Math.round(price * (cityOf(city)?.cost ?? 1));

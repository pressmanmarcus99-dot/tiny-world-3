// Delivery orders (the phone's Deliver app). You order from any restaurant that is open, the kitchen cooks it, a courier takes it to your
// front door and leaves it there (rings the bell when it arrives). Pure rules, no drawing: prices, fees, timings, where the courier is.
// Timings are real seconds: cooking = the dishes' prep time plus a little, the ride = distance at courier speed.
import { ARCHES, archIdFor, isOpen, prepTime, staffName, type Offer } from './places';
import { BUILDINGS, outYawOf, type Building } from './city';
import { hourAt } from './gameClock';

export interface Delivery {
  id: number;
  /** The building the food comes from. */
  bid: string;
  items: string[];
  fee: number;
  tip: number;
  placedAt: number;
  pickupAt: number;
  arriveAt: number;
  courier: string;
}
export type DeliveryStage = 'cooking' | 'ontheway' | 'arrived';

export const COURIER_SPEED = 12;
/** How far from your door the courier is first seen (walking up the path for the last stretch). */
export const APPROACH = 24;

export interface Restaurant {
  bid: string;
  name: string;
  arch: string;
  b: Building;
}
/** Every restaurant, takeaway and grocery that delivers. */
export function restaurants(): Restaurant[] {
  const out: Restaurant[] = [];
  for (const b of BUILDINGS) {
    const id = archIdFor(b);
    const a = id ? ARCHES[id] : null;
    if (!a || !(a.flow === 'quick' || a.flow === 'sitdown' || a.id === 'grocery')) continue;
    out.push({ bid: b.id, name: b.label, arch: a.id, b });
  }
  return out;
}

const dist = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);

export interface Quote {
  fee: number;
  prep: number;
  ride: number;
  eta: number;
}
export function quote(from: { x: number; y: number }, to: { x: number; y: number }, items: ReadonlyArray<Offer>): Quote {
  const d = dist(from, to);
  const fee = Math.round((2.5 + d * 0.012) * 4) / 4;
  const prep = Math.max(6, prepTime(items) + 4);
  const ride = Math.max(8, Math.min(45, d / COURIER_SPEED));
  return { fee, prep, ride, eta: prep + ride };
}

export const TIP_CHOICES = [0, 10, 15, 20];

export function canDeliver(bid: string, nowMs: number): boolean {
  const b = BUILDINGS.find((x) => x.id === bid);
  const id = b ? archIdFor(b) : null;
  const a = id ? ARCHES[id] : null;
  return !!a && isOpen(a, hourAt(nowMs));
}

export function stageAt(o: Delivery, now: number): DeliveryStage {
  return now < o.pickupAt ? 'cooking' : now < o.arriveAt ? 'ontheway' : 'arrived';
}

/** Build an order (does not charge). Items are offer ids of the restaurant's menu. */
export function makeOrder(id: number, bid: string, items: ReadonlyArray<Offer>, home: { x: number; y: number }, tipPct: number, now: number): Delivery | null {
  const b = BUILDINGS.find((x) => x.id === bid);
  const aid = b ? archIdFor(b) : null;
  if (!b || !aid || !items.length) return null;
  const q = quote(b.door, home, items);
  const sub = items.reduce((s, i) => s + i.price, 0);
  return { id, bid, items: items.map((i) => i.id), fee: q.fee, tip: Math.round(sub * tipPct) / 100, placedAt: now, pickupAt: now + q.prep * 1000, arriveAt: now + q.eta * 1000, courier: staffName(aid, 50 + (id % 7)) };
}

export const itemsOf = (o: Delivery): Offer[] => {
  const b = BUILDINGS.find((x) => x.id === o.bid);
  const a = b ? ARCHES[archIdFor(b) ?? ''] : null;
  return o.items.map((i) => a?.offers.find((x) => x.id === i)).filter((x): x is Offer => !!x);
};

export const costOf = (o: Delivery): number => Math.round((itemsOf(o).reduce((s, i) => s + i.price, 0) + o.fee + o.tip) * 100) / 100;

/** Where the courier is (null while the food is still cooking or the ride is still out of sight). `door` is your front door, `facing` the way the house faces. */
export function courierAt(o: Delivery, now: number, door: { x: number; y: number }, facing: 'n' | 's' | 'e' | 'w'): { x: number; y: number; yaw: number; walking: boolean } | null {
  const out = outYawOf(facing);
  const stand = { x: door.x + Math.cos(out) * 1.1, y: door.y + Math.sin(out) * 1.1 };
  if (now >= o.arriveAt) return { ...stand, yaw: out + Math.PI, walking: false };
  const lead = (APPROACH - 1.1) / 3.4;
  const t0 = o.arriveAt - lead * 1000;
  if (now < t0) return null;
  const k = (now - t0) / (lead * 1000);
  const far = { x: door.x + Math.cos(out) * APPROACH, y: door.y + Math.sin(out) * APPROACH };
  return { x: far.x + (stand.x - far.x) * k, y: far.y + (stand.y - far.y) * k, yaw: out + Math.PI, walking: true };
}

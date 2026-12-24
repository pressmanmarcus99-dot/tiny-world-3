// Cars you can own: the model catalog, what a used one is worth, fuel, wear, repairs and private sales. Pure functions, so the
// dealership panels, the town driving and the tests all agree. Money is whole dollars; fuel is litres (or kWh for the electric car).
import { dayAt } from './gameClock';

export type Body = 'hatch' | 'sedan' | 'suv' | 'pickup' | 'coupe' | 'sports' | 'super';
export interface CarModel {
  id: string;
  name: string;
  body: Body;
  /** New price. */
  price: number;
  /** Top speed in metres per second and acceleration in m/s². */
  top: number;
  accel: number;
  /** Fuel (or battery) capacity, and how much a real kilometre uses. */
  tank: number;
  burn: number;
  electric: boolean;
  blurb: string;
}
export const CAR_MODELS: ReadonlyArray<CarModel> = [
  { id: 'pip', name: 'Pip Hatchback', body: 'hatch', price: 6800, top: 30, accel: 4.2, tank: 38, burn: 0.065, electric: false, blurb: 'Small, cheap and sips fuel.' },
  { id: 'meridian', name: 'Meridian Sedan', body: 'sedan', price: 14500, top: 36, accel: 5, tank: 50, burn: 0.08, electric: false, blurb: 'The sensible family saloon.' },
  { id: 'ridgeback', name: 'Ridgeback SUV', body: 'suv', price: 26000, top: 35, accel: 4.8, tank: 70, burn: 0.115, electric: false, blurb: 'Tall, roomy and thirsty.' },
  { id: 'hauler', name: 'Hauler Pickup', body: 'pickup', price: 24000, top: 34, accel: 4.6, tank: 80, burn: 0.12, electric: false, blurb: 'A load bed for the weekend.' },
  { id: 'vista', name: 'Vista Coupe', body: 'coupe', price: 32000, top: 46, accel: 6.8, tank: 55, burn: 0.09, electric: false, blurb: 'Two doors, plenty of style.' },
  { id: 'volta', name: 'Volta EV', body: 'sedan', price: 38000, top: 44, accel: 7.4, tank: 75, burn: 0.15, electric: true, blurb: 'Electric: quiet, quick, cheap to charge.' },
  { id: 'corsa', name: 'Corsa GT', body: 'sports', price: 78000, top: 58, accel: 9.2, tank: 60, burn: 0.16, electric: false, blurb: 'A proper sports car.' },
  { id: 'fulmine', name: 'Fulmine Supercar', body: 'super', price: 240000, top: 76, accel: 12.5, tank: 70, burn: 0.22, electric: false, blurb: 'Absurd. Wonderful.' },
];
export const modelOf = (id: string): CarModel | undefined => CAR_MODELS.find((m) => m.id === id);

export const COLORS: ReadonlyArray<{ name: string; hex: number }> = [
  { name: 'Red', hex: 0xc4262e },
  { name: 'Blue', hex: 0x2a5fb0 },
  { name: 'White', hex: 0xeeeeee },
  { name: 'Black', hex: 0x22252b },
  { name: 'Silver', hex: 0xaab0b8 },
  { name: 'Green', hex: 0x2a7a4a },
  { name: 'Yellow', hex: 0xe0b020 },
  { name: 'Orange', hex: 0xe0701a },
];

export interface Car {
  id: string;
  model: string;
  color: number;
  miles: number;
  /** 0..100: how well it runs (engine, brakes, bodywork). */
  cond: number;
  fuel: number;
  plate: string;
  /** The used-lot listing it was bought from (so it is not sold twice in a day). */
  from?: string;
  /** Where it is parked in town (the garage at home when absent). */
  park?: { x: number; y: number; yaw: number };
  /** Locked into a slot of the garage on one of your houses (which property, which of its two slots, and where the car waits when it comes out). */
  slot?: { pid: number; n: number; out: { x: number; y: number; yaw: number } };
  /** Put up for sale privately: the asking price and when (the clock, in ms). */
  listing?: { ask: number; at: number };
}

export const MAX_CARS = 6;
/** The town is small, so every metre driven counts as this many real metres for fuel and wear. */
export const TOWN_SCALE = 25;
export const FUEL_PRICE = 1.9;
export const CHARGE_PRICE = 0.35;
export const LIFE_KM = 300000;
export const MARKUP = 1.12;
export const TRADE_IN = 0.72;

/** What a car is worth: new price less the miles done, less wear. */
export function valueOf(c: Pick<Car, 'model' | 'miles' | 'cond'>): number {
  const m = modelOf(c.model);
  if (!m) return 0;
  const left = Math.max(0.08, 1 - (c.miles / LIFE_KM) * 0.85);
  const k = 0.55 + 0.45 * (Math.max(0, Math.min(100, c.cond)) / 100);
  return Math.max(150, Math.round((m.price * left * k) / 10) * 10);
}
/** What the used lot asks, what a dealer gives in part exchange. */
export const askingPrice = (c: Pick<Car, 'model' | 'miles' | 'cond'>): number => Math.round((valueOf(c) * MARKUP) / 10) * 10;
export const tradeInValue = (c: Pick<Car, 'model' | 'miles' | 'cond'>): number => Math.round((valueOf(c) * TRADE_IN) / 10) * 10;

export const unitPrice = (m: CarModel): number => (m.electric ? CHARGE_PRICE : FUEL_PRICE);
/** Cost to fill the tank from where it is. */
export function fillCost(c: Car): { units: number; cost: number } {
  const m = modelOf(c.model);
  if (!m) return { units: 0, cost: 0 };
  const units = Math.max(0, m.tank - c.fuel);
  return { units, cost: Math.ceil(units * unitPrice(m)) };
}
export function repairCost(c: Car): number {
  const m = modelOf(c.model);
  if (!m) return 0;
  return Math.round((100 - c.cond) * (15 + m.price * 0.0015));
}

/** Top speed and acceleration of this car as it stands: a worn car is slower and a dry one does not move. */
export function performance(c: Car): { top: number; accel: number } {
  const m = modelOf(c.model);
  if (!m || c.fuel <= 0) return { top: 0, accel: 0 };
  const k = 0.7 + 0.3 * (c.cond / 100);
  return { top: m.top * k, accel: m.accel * k };
}

/** Drive `metres` in town: uses fuel and adds wear and miles. Returns what changed. */
export function drive(c: Car, metres: number): void {
  const m = modelOf(c.model);
  if (!m || metres <= 0) return;
  const km = (metres / 1000) * TOWN_SCALE;
  c.miles += km * 0.621;
  c.fuel = Math.max(0, c.fuel - km * m.burn);
  c.cond = Math.max(5, c.cond - km * 0.04);
}
/** A knock: speed in m/s into something solid. */
export function crash(c: Car, speed: number): number {
  const loss = speed > 4 ? Math.min(40, (speed - 4) * 1.1) : 0;
  c.cond = Math.max(5, c.cond - loss);
  return loss;
}

// ------------------------------------------------------------------ stock
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const plateOf = (r: () => number): string => `${String.fromCharCode(65 + Math.floor(r() * 26))}${String.fromCharCode(65 + Math.floor(r() * 26))}${String.fromCharCode(65 + Math.floor(r() * 26))}-${100 + Math.floor(r() * 900)}`;

/** A new car straight off the lorry. */
export function newCar(model: string, color: number, id: string, seed = 1): Car {
  const m = modelOf(model);
  return { id, model, color, miles: 0, cond: 100, fuel: m ? Math.round(m.tank * 0.25) : 0, plate: plateOf(rng(seed + 77)) };
}

export const USED_COUNT = 9;
/** The used lot's stock for a game day: the same for everybody, and a new set each day. */
export function usedStock(day: number): Car[] {
  const r = rng(day * 7919 + 13);
  const out: Car[] = [];
  for (let i = 0; i < USED_COUNT; i++) {
    const m = CAR_MODELS[Math.floor(r() * (CAR_MODELS.length - 1))]; // the supercar is never on the used lot
    const age = 1 + Math.floor(r() * 14);
    const miles = Math.round((age * 7500 * (0.5 + r() * 1.1)) / 10) * 10;
    const cond = Math.max(25, Math.min(95, Math.round(96 - age * 2.6 - r() * 18)));
    const color = COLORS[Math.floor(r() * COLORS.length)].hex;
    out.push({ id: `u${day}-${i}`, model: m.id, color, miles, cond, fuel: Math.round(m.tank * (0.15 + r() * 0.3)), plate: plateOf(r) });
  }
  return out;
}
export const usedToday = (nowMs: number): Car[] => usedStock(dayAt(nowMs));

// ------------------------------------------------------------------ private sale
/** How many game hours a car stays listed before a buyer comes, from how fair the asking price is; null = nobody will pay that. */
export function saleHours(c: Car, ask: number): number | null {
  const v = valueOf(c);
  if (v <= 0) return null;
  const ratio = ask / v;
  if (ratio > 1.3) return null;
  if (ratio <= 0.9) return 2;
  return Math.round(2 + (ratio - 0.9) * 55);
}
export function saleReady(c: Car, nowMs: number): boolean {
  if (!c.listing) return false;
  const h = saleHours(c, c.listing.ask);
  return h !== null && nowMs >= c.listing.at + h * 60_000;
}

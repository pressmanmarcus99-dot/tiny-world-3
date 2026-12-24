// Walkable places away from Harborview: the inside of a train, a ferry or an aircraft while it is underway, and the plaza of a city
// you have travelled to. A Scape is plain data (where you may walk, what is solid, what you can interact with) plus a function
// that builds its mesh, so the layout can be tested without a screen. The client that walks around in one is in watchMode.ts.
import { MeshBuilder, hex, type MeshData } from '../engine/mesh';
import type { City, Mode } from './geo';
import { districtOf } from './district';
import type { Fx } from './goods';

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export type SpotKind = 'seat' | 'bed' | 'menu' | 'talk' | 'panel' | 'sight';
export interface Spot {
  id: string;
  kind: SpotKind;
  x: number;
  y: number;
  /** Facing when you sit or lie here. */
  yaw: number;
  label: string;
  /** For `menu`: the menu id. For `panel`: what it opens. For `talk`: the staff member. For `seat`: 'dining' lets you order from the table. */
  data?: string;
  reach?: number;
  /** A moving spot follows this member of staff. */
  follow?: number;
}
export interface Person {
  x: number;
  y: number;
  yaw: number;
  color: number;
  pose: 'stand' | 'sit' | 'lie';
  id: number;
}
export interface Staff {
  /** Walks back and forth between these two points. */
  a: [number, number];
  b: [number, number];
  speed: number;
  color: number;
  id: number;
  name: string;
}
export interface Scape {
  id: string;
  title: string;
  kind: 'train' | 'boat' | 'plane' | 'city' | 'shop';
  /** Where you appear. */
  start: { x: number; y: number; yaw: number };
  /** Walkable ground, and what blocks you on it. */
  floors: Rect[];
  solids: Rect[];
  spots: Spot[];
  passengers: Person[];
  staff: Staff[];
  /** Floor height above the outside world, used to place the scenery. */
  floorZ: number;
  /** City plazas: how many leading solids belong to the plaza itself (the rest are the district's houses, towers and trees). */
  plazaSolids?: number;
}

export interface MenuItem {
  id: string;
  name: string;
  price: number;
  fill: number;
  mood: number;
  energy?: number;
  /** Always goes in the bag (shelves rather than a kitchen). */
  take?: boolean;
  /** A job beyond filling you up (goods.ts). */
  fx?: Fx;
  /** Sells back for this fraction of its price. */
  resale?: boolean;
}
/** Menus where you can choose to eat here or take it away. */
export const EAT_IN = new Set(['diner', 'cafe', 'bistro', 'fine', 'dining', 'snack', 'galley']);
export const MENUS: Record<string, { title: string; items: MenuItem[] }> = {
  market: { title: 'Corner market', items: [
    { id: 'sandwich', name: 'Fresh sandwich', price: 6, fill: 30, mood: 3, take: true },
    { id: 'fruit', name: 'Bag of fruit', price: 4, fill: 18, mood: 4, take: true },
    { id: 'snackbox', name: 'Snack box', price: 5, fill: 20, mood: 5, take: true },
    { id: 'tonic', name: 'Focus tonic (tire and hunger slower)', price: 7, fill: 0, mood: 2, take: true, fx: 'focus' },
    { id: 'tea', name: 'Cosy tea (beds rest you faster)', price: 5, fill: 0, mood: 3, take: true, fx: 'cosy' },
  ] },
  hardware: { title: 'Hardware and garage supplies', items: [
    { id: 'jerry', name: 'Fuel can (a third of a tank)', price: 18, fill: 0, mood: 0, take: true, fx: 'fuel' },
    { id: 'repair', name: 'Repair kit (+30 condition)', price: 45, fill: 0, mood: 0, take: true, fx: 'repair' },
    { id: 'tonic', name: 'Focus tonic (tire and hunger slower)', price: 7, fill: 0, mood: 0, take: true, fx: 'focus' },
  ] },
  boutique: { title: 'Boutique', items: [
    { id: 'perfume', name: 'Perfume (mood boosts bigger)', price: 110, fill: 0, mood: 6, take: true, fx: 'charm' },
    { id: 'scarf', name: 'Silk scarf (keep; sells back 70%)', price: 60, fill: 0, mood: 12, take: true, resale: true },
    { id: 'watch', name: 'Designer watch (keep; sells back 70%)', price: 480, fill: 0, mood: 30, take: true, resale: true },
    { id: 'champ', name: 'Boutique champagne bar', price: 45, fill: 3, mood: 14 },
  ] },
  diner: { title: 'Local diner', items: [
    { id: 'plate', name: 'Plate of the day', price: 10, fill: 45, mood: 5 },
    { id: 'burger', name: 'Cheeseburger and fries', price: 12, fill: 50, mood: 6 },
    { id: 'pie', name: 'Slice of pie', price: 5, fill: 12, mood: 8 },
    { id: 'coffee', name: 'Filter coffee', price: 3, fill: 2, mood: 4, energy: 4 },
  ] },
  bistro: { title: 'Bistro', items: [
    { id: 'salad', name: 'Seasonal salad', price: 14, fill: 25, mood: 6 },
    { id: 'risotto', name: 'Mushroom risotto', price: 24, fill: 50, mood: 9 },
    { id: 'fish', name: 'Catch of the day', price: 30, fill: 55, mood: 11 },
    { id: 'wine', name: 'Glass of wine', price: 11, fill: 2, mood: 9 },
    { id: 'tart', name: 'Lemon tart', price: 9, fill: 12, mood: 9 },
  ] },
  fine: { title: 'Fine dining', items: [
    { id: 'tasting', name: 'Seven-course tasting menu', price: 120, fill: 70, mood: 30 },
    { id: 'wagyu', name: 'Wagyu with truffle', price: 95, fill: 55, mood: 24 },
    { id: 'oysters', name: 'Oysters and champagne', price: 70, fill: 15, mood: 20 },
    { id: 'souffle', name: 'Chocolate soufflé', price: 28, fill: 12, mood: 14 },
  ] },
  dining: { title: 'Dining car', items: [
    { id: 'soup', name: 'Soup of the day with bread', price: 9, fill: 24, mood: 4 },
    { id: 'steak', name: 'Steak and chips', price: 24, fill: 52, mood: 9 },
    { id: 'pasta', name: 'Rail-line pasta', price: 15, fill: 40, mood: 6 },
    { id: 'tea', name: 'Pot of tea', price: 4, fill: 3, mood: 5, energy: 3 },
    { id: 'cake', name: 'Slice of cake', price: 6, fill: 10, mood: 8 },
  ] },
  snack: { title: 'Snack bar', items: [
    { id: 'chowder', name: 'Fish chowder', price: 11, fill: 30, mood: 5 },
    { id: 'burger', name: 'Deck burger', price: 12, fill: 40, mood: 6 },
    { id: 'coffee', name: 'Coffee', price: 3, fill: 2, mood: 4, energy: 4 },
    { id: 'ice', name: 'Ice cream', price: 4, fill: 6, mood: 8 },
  ] },
  galley: { title: 'Cabin service', items: [
    { id: 'meal', name: 'Hot meal tray', price: 14, fill: 45, mood: 5 },
    { id: 'snackbox', name: 'Snack box', price: 6, fill: 15, mood: 3 },
    { id: 'juice', name: 'Orange juice', price: 3, fill: 3, mood: 3 },
    { id: 'wine', name: 'Glass of wine', price: 9, fill: 2, mood: 9 },
  ] },
  cafe: { title: 'Plaza café', items: [
    { id: 'coffee', name: 'Coffee', price: 3, fill: 2, mood: 4, energy: 4 },
    { id: 'pastry', name: 'Local pastry', price: 5, fill: 14, mood: 7 },
    { id: 'plate', name: 'Dish of the day', price: 14, fill: 46, mood: 8 },
  ] },
};
export const menuPrice = (city: City | undefined, i: MenuItem): number => Math.max(1, Math.round(i.price * (city?.cost ?? 1)));

export const inRect = (r: Rect, x: number, y: number, m = 0): boolean => x > r.x0 - m && x < r.x1 + m && y > r.y0 - m && y < r.y1 + m;
/** Can a person stand here? (r is their radius.) */
export function walkable(s: Scape, x: number, y: number, r = 0.3): boolean {
  if (!s.floors.some((f) => x > f.x0 + r && x < f.x1 - r && y > f.y0 + r && y < f.y1 - r)) return false;
  return !s.solids.some((q) => inRect(q, x, y, r));
}
/** Where the staff are at a time (they pace between two points). */
export function staffAt(st: Staff, t: number): { x: number; y: number; yaw: number } {
  const len = Math.hypot(st.b[0] - st.a[0], st.b[1] - st.a[1]) || 1;
  const phase = ((t * st.speed) % (2 * len)) / len;
  const u = phase < 1 ? phase : 2 - phase;
  const dir = phase < 1 ? 1 : -1;
  const yaw = Math.atan2(st.b[1] - st.a[1], st.b[0] - st.a[0]) + (dir < 0 ? Math.PI : 0);
  return { x: st.a[0] + (st.b[0] - st.a[0]) * u, y: st.a[1] + (st.b[1] - st.a[1]) * u, yaw };
}
/** The closest spot you can use from where you stand. */
export function nearestSpot(s: Scape, x: number, y: number, t: number): Spot | null {
  let best: Spot | null = null;
  let bd = 1e9;
  for (const sp of s.spots) {
    let sx = sp.x;
    let sy = sp.y;
    if (sp.follow !== undefined && s.staff[sp.follow]) {
      const p = staffAt(s.staff[sp.follow], t);
      sx = p.x;
      sy = p.y;
    }
    const d = Math.hypot(sx - x, sy - y);
    if (d < (sp.reach ?? 1.7) && d < bd) {
      best = sp;
      bd = d;
    }
  }
  return best;
}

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
const SHIRTS = [0xd0605a, 0x5a8ad0, 0x5ac08a, 0xd0b05a, 0x9a6ad0, 0xc08a5a];

// ------------------------------------------------------------------ train
function train(seed: number): Scape {
  const r = rng(seed);
  const L = 66;
  const s: Scape = { id: 'train', title: 'On the train', kind: 'train', start: { x: 4, y: 0, yaw: 0 }, floors: [{ x0: 0, y0: -2.5, x1: L, y1: 2.5 }], solids: [], spots: [], passengers: [], staff: [], floorZ: 1.1 };
  // partitions between the three cars, each with a doorway in the middle
  for (const x of [22, 44]) s.solids.push({ x0: x - 0.15, y0: -2.5, x1: x + 0.15, y1: -0.8 }, { x0: x - 0.15, y0: 0.8, x1: x + 0.15, y1: 2.5 });
  // seating car: pairs of seats on both sides
  let n = 0;
  for (let x = 3; x < 20; x += 2.6) {
    for (const side of [-1, 1]) {
      s.solids.push({ x0: x - 0.6, y0: side > 0 ? 1.15 : -2.5, x1: x + 0.6, y1: side > 0 ? 2.5 : -1.15 });
      s.spots.push({ id: `seat${n++}`, kind: 'seat', x, y: side * 1.75, yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2, label: 'a window seat' });
      if (r() < 0.55) s.passengers.push({ x: x + 0.3, y: side * 1.75, yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2, color: SHIRTS[Math.floor(r() * SHIRTS.length)], pose: 'sit', id: 900 + n });
    }
  }
  // dining car: tables with benches either side, a bar at the far end
  for (let i = 0; i < 4; i++) {
    const x = 25 + i * 4.4;
    for (const side of [-1, 1]) {
      s.solids.push({ x0: x - 0.9, y0: side > 0 ? 1.1 : -2.5, x1: x + 0.9, y1: side > 0 ? 2.5 : -1.1 });
      s.spots.push({ id: `din${n++}`, kind: 'seat', x, y: side * 1.8, yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2, label: 'a table in the dining car', data: 'dining' });
      if (r() < 0.45) s.passengers.push({ x: x - 0.3, y: side * 1.8, yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2, color: SHIRTS[Math.floor(r() * SHIRTS.length)], pose: 'sit', id: 950 + n });
    }
  }
  s.solids.push({ x0: 40.8, y0: -1.0, x1: 42.0, y1: 1.0 });
  s.spots.push({ id: 'bar', kind: 'menu', x: 39.8, y: 0, yaw: 0, label: 'the dining car bar (order food)', data: 'dining', reach: 2.2 });
  // sleeper car: bunks along both walls
  for (let i = 0; i < 5; i++) {
    const x = 46.6 + i * 3.8;
    for (const side of [-1, 1]) {
      s.solids.push({ x0: x - 1.0, y0: side > 0 ? 1.4 : -2.5, x1: x + 1.0, y1: side > 0 ? 2.5 : -1.4 });
      s.spots.push({ id: `bunk${n++}`, kind: 'bed', x, y: side * 2.0, yaw: 0, label: 'a sleeper bunk', reach: 1.9 });
    }
  }
  s.staff.push({ a: [2, 0], b: [L - 3, 0], speed: 0.9, color: 0x2a3a6a, id: 990, name: 'the conductor' }, { a: [25, 0.2], b: [40, 0.2], speed: 0.6, color: 0xf0f0f0, id: 991, name: 'the waiter' });
  s.spots.push({ id: 'conductor', kind: 'talk', x: 0, y: 0, yaw: 0, label: 'the conductor', data: 'conductor', follow: 0, reach: 2.2 }, { id: 'waiter', kind: 'menu', x: 0, y: 0, yaw: 0, label: 'the waiter (order food)', data: 'dining', follow: 1, reach: 2.2 });
  s.spots.push({ id: 'door', kind: 'sight', x: 0.8, y: 0, yaw: 0, label: 'the window at the end of the carriage', data: 'view', reach: 1.6 });
  return s;
}

// ------------------------------------------------------------------ ferry
function boat(seed: number): Scape {
  const r = rng(seed + 7);
  const L = 46;
  const s: Scape = { id: 'boat', title: 'On the ferry', kind: 'boat', start: { x: 24, y: 0, yaw: 0 }, floors: [{ x0: 0, y0: -5, x1: L, y1: 5 }], solids: [], spots: [], passengers: [], staff: [], floorZ: 2.6 };
  // railings round the open deck, a cabin block at the stern, an enclosed lounge in the middle
  s.solids.push({ x0: 0, y0: -5, x1: L, y1: -4.8 }, { x0: 0, y0: 4.8, x1: L, y1: 5 }, { x0: L - 0.2, y0: -5, x1: L, y1: 5 });
  s.solids.push({ x0: 0, y0: -5, x1: 12, y1: -1.2 });
  let n = 0;
  for (let i = 0; i < 4; i++) {
    s.spots.push({ id: `cab${n++}`, kind: 'bed', x: 1.6 + i * 2.6, y: -2.2, yaw: Math.PI / 2, label: 'a cabin bunk', reach: 2.4 });
  }
  s.solids.push({ x0: 14, y0: -4.8, x1: 15.2, y1: -0.8 }, { x0: 14, y0: 0.8, x1: 15.2, y1: 4.8 }, { x0: 14, y0: -4.8, x1: 30, y1: -4.2 }, { x0: 14, y0: 4.2, x1: 30, y1: 4.8 }, { x0: 29.4, y0: -4.8, x1: 30.6, y1: -0.8 }, { x0: 29.4, y0: 0.8, x1: 30.6, y1: 4.8 });
  s.solids.push({ x0: 16, y0: 3.0, x1: 19.5, y1: 4.2 });
  s.spots.push({ id: 'snackbar', kind: 'menu', x: 17.8, y: 2.4, yaw: 0, label: 'the snack bar', data: 'snack', reach: 2.1 });
  for (let i = 0; i < 4; i++) {
    const x = 18.5 + i * 2.6;
    s.solids.push({ x0: x - 0.5, y0: -3.9, x1: x + 0.5, y1: -2.9 });
    s.spots.push({ id: `bench${n++}`, kind: 'seat', x, y: -3.4, yaw: Math.PI / 2, label: 'a lounge bench', data: 'snack', reach: 1.6 });
    if (r() < 0.5) s.passengers.push({ x: x + 0.1, y: -3.4, yaw: Math.PI / 2, color: SHIRTS[Math.floor(r() * SHIRTS.length)], pose: 'sit', id: 910 + n });
  }
  for (let i = 0; i < 5; i++) {
    const x = 32 + i * 2.4;
    for (const side of [-1, 1]) {
      s.solids.push({ x0: x - 0.45, y0: side > 0 ? 3.2 : -4.2, x1: x + 0.45, y1: side > 0 ? 4.2 : -3.2 });
      s.spots.push({ id: `chair${n++}`, kind: 'seat', x, y: side * 3.7, yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2, label: 'a deck chair', reach: 1.6 });
      if (r() < 0.35) s.passengers.push({ x, y: side * 3.7, yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2, color: SHIRTS[Math.floor(r() * SHIRTS.length)], pose: 'sit', id: 930 + n });
    }
  }
  s.spots.push({ id: 'bow', kind: 'sight', x: L - 2, y: 0, yaw: 0, label: 'the bow: watch the sea', data: 'view', reach: 2.4 });
  s.staff.push({ a: [16, 0], b: [40, 0], speed: 0.8, color: 0x2a3a6a, id: 992, name: 'the first mate' });
  s.spots.push({ id: 'mate', kind: 'talk', x: 0, y: 0, yaw: 0, label: 'the first mate', data: 'conductor', follow: 0, reach: 2.2 });
  return s;
}

// ------------------------------------------------------------------ aircraft
function plane(seed: number): Scape {
  const r = rng(seed + 13);
  const L = 36;
  const s: Scape = { id: 'plane', title: 'On the flight', kind: 'plane', start: { x: 14, y: 0, yaw: 0 }, floors: [{ x0: 0, y0: -2.2, x1: L, y1: 2.2 }], solids: [], spots: [], passengers: [], staff: [], floorZ: 0 };
  let n = 0;
  // the front four rows are lie-flat suites; behind them the economy rows, three seats a side
  for (let i = 0; i < 4; i++) {
    const x = 4 + i * 2.6;
    for (const side of [-1, 1]) {
      s.solids.push({ x0: x - 0.9, y0: side > 0 ? 1.0 : -2.2, x1: x + 0.9, y1: side > 0 ? 2.2 : -1.0 });
      s.spots.push({ id: `suite${n++}`, kind: 'bed', x, y: side * 1.6, yaw: 0, label: 'a lie-flat suite', reach: 1.9 });
    }
  }
  for (let i = 0; i < 9; i++) {
    const x = 16 + i * 1.7;
    for (const side of [-1, 1]) {
      s.solids.push({ x0: x - 0.4, y0: side > 0 ? 0.95 : -2.2, x1: x + 0.4, y1: side > 0 ? 2.2 : -0.95 });
      for (const row of [1.25, 1.75, 2.05]) {
        const y = side * row;
        s.spots.push({ id: `eco${n++}`, kind: 'seat', x, y, yaw: 0, label: 'an economy seat', reach: 1.5 });
        if (r() < 0.6 && row === 1.25) s.passengers.push({ x, y, yaw: 0, color: SHIRTS[Math.floor(r() * SHIRTS.length)], pose: 'sit', id: 940 + n });
      }
    }
  }
  s.solids.push({ x0: 0.2, y0: -2.2, x1: 2.2, y1: -1.2 }, { x0: 0.2, y0: 1.2, x1: 2.2, y1: 2.2 }, { x0: L - 2.6, y0: -2.2, x1: L, y1: -1.0 }, { x0: L - 2.6, y0: 1.0, x1: L, y1: 2.2 });
  s.spots.push({ id: 'galley', kind: 'menu', x: L - 3.4, y: 0, yaw: 0, label: 'the rear galley (order food and drink)', data: 'galley', reach: 2.2 });
  s.staff.push({ a: [3, 0], b: [L - 4, 0], speed: 0.7, color: 0x1a3a7a, id: 993, name: 'the flight attendant' });
  s.spots.push({ id: 'crew', kind: 'menu', x: 0, y: 0, yaw: 0, label: 'the flight attendant (order food and drink)', data: 'galley', follow: 0, reach: 2.2 }, { id: 'captain', kind: 'talk', x: 1.0, y: 0, yaw: Math.PI, label: 'the cockpit door (ask the crew)', data: 'conductor', reach: 1.8 });
  s.spots.push({ id: 'window', kind: 'sight', x: 18, y: 1.7, yaw: -Math.PI / 2, label: 'the window: the world below', data: 'view', reach: 1.2 });
  return s;
}

// ------------------------------------------------------------------ a city plaza
/** The ring road round a plaza, in metres out from the plaza edge: pavement, two lanes, pavement. */
export const ROAD = { walk: 3, lane: 8, out: 14 };
function city(c: City, lives: boolean): Scape {
  const R = 40 + 5 * c.tier;
  const E = R + ROAD.out;
  const s: Scape = { id: `city:${c.id}`, title: c.name, kind: 'city', start: { x: 0, y: -R + 14, yaw: Math.PI / 2 }, floors: [{ x0: -E, y0: -E, x1: E, y1: E }], solids: [], spots: [], passengers: [], staff: [], floorZ: 0 };
  s.solids.push({ x0: -3, y0: -3, x1: 3, y1: 3 }); // the fountain
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    s.solids.push({ x0: Math.cos(a) * 16 - 0.5, y0: Math.sin(a) * 16 - 0.5, x1: Math.cos(a) * 16 + 0.5, y1: Math.sin(a) * 16 + 0.5 });
  }
  const frontage = (id: string, label: string, x: number, y: number, w: number, kind: SpotKind, data: string, faceY: number): void => {
    s.solids.push({ x0: x - w / 2, y0: faceY > 0 ? y : y - 8, x1: x + w / 2, y1: faceY > 0 ? y + 8 : y });
    s.spots.push({ id, kind, x, y: y + (faceY > 0 ? -1.4 : 1.4), yaw: faceY > 0 ? Math.PI / 2 : -Math.PI / 2, label, data, reach: 2.2 });
  };
  // north row: services (the same set in every city); south row: what the city offers; richer cities are bigger, with more doors
  const north: Array<[string, string, SpotKind, string]> = [
    ['hotel', `${shopLabel(c, 'hotel')} (rooms and holiday stays)`, 'panel', 'shop:hotel'],
    ['cafe', 'the café', 'menu', 'cafe'],
    ['station', 'the station and port (journeys)', 'panel', 'travel'],
    ['jobs', 'the job board (work here, paid at local rates)', 'panel', 'jobs'],
    ['realty', lives ? 'your flat (sleep, free)' : 'the estate agent (move here)', 'panel', lives ? 'sleep' : 'move'],
  ];
  north.forEach((n, i) => frontage(n[0], n[1], -R + 12 + i * 14, R - 8, 9, n[2], n[3], 1));
  c.acts.forEach((a, i) => frontage(`act${a.id}`, a.name, -R + 12 + i * 14 + (i >= 2 ? 14 : 0), -R + 8, 9, 'panel', `act:${a.id}`, -1));
  shopsFor(c).forEach((sh, i) => {
    const y = -R + 12 + i * 11;
    s.solids.push({ x0: R - 8, y0: y - 4.2, x1: R, y1: y + 4.2 });
    s.spots.push({ id: `shop:${sh.id}`, kind: 'panel', x: R - 9.4, y, yaw: Math.PI, label: shopLabel(c, sh.id), data: `shop:${sh.id}`, reach: 2.2 });
  });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    s.spots.push({ id: `bench${i}`, kind: 'seat', x: Math.cos(a) * 6.5, y: Math.sin(a) * 6.5, yaw: a + Math.PI, label: 'a bench by the fountain', reach: 1.8 });
  }
  s.spots.push({ id: 'fountain', kind: 'sight', x: 0, y: -4.5, yaw: Math.PI / 2, label: 'the fountain', data: 'view', reach: 2 });
  s.staff.push({ a: [-20, -10], b: [20, -10], speed: 0.8, color: 0x3a6a4a, id: 994, name: 'a local' }, { a: [10, 20], b: [-10, 18], speed: 0.6, color: 0xc08a5a, id: 995, name: 'a stroller' });
  s.spots.push({ id: 'local', kind: 'talk', x: 0, y: 0, yaw: 0, label: 'a local', data: 'local', follow: 0, reach: 2.2 });
  // the district: avenues, lots and towers round the plaza, the same formula for every generated city
  if (c.id !== 'harborview') {
    const d = districtOf(c);
    s.plazaSolids = s.solids.length;
    s.floors.push({ x0: -d.G, y0: -d.G, x1: d.G, y1: d.G });
    for (const l of d.lots) {
      s.solids.push(l.rect);
      s.spots.push({ id: `lot:${l.id}`, kind: 'panel', x: l.door.x, y: l.door.y, yaw: l.door.yaw, label: l.kind === 'tower' ? `apartment tower ${l.id + 1} (homes for sale)` : `house ${l.id + 1} (${l.units[0].typeId} for sale or yours)`, data: `lot:${l.id}`, reach: 2.4 });
    }
    for (const f of d.filler) s.solids.push(f);
    for (const t of d.trees) s.solids.push({ x0: t.x - 0.5, y0: t.y - 0.5, x1: t.x + 0.5, y1: t.y + 0.5 });
  }
  return s;
}

/** Which shops a plaza has: richer cities add a bistro and then fine dining. */
export const SHOPS: ReadonlyArray<{ id: string; label: string; menu: string; tier: number }> = [
  { id: 'diner', label: 'the local diner', menu: 'diner', tier: 0 },
  { id: 'bakery', label: 'the bakery café', menu: 'cafe', tier: 0 },
  { id: 'market', label: 'the corner market', menu: 'market', tier: 0 },
  { id: 'hardware', label: 'the hardware store', menu: 'hardware', tier: 0 },
  { id: 'bistro', label: 'the bistro', menu: 'bistro', tier: 2 },
  { id: 'boutique', label: 'the boutique', menu: 'boutique', tier: 3 },
  { id: 'fine', label: 'the fine dining restaurant', menu: 'fine', tier: 3 },
];
const NAMES: Record<string, string[]> = {
  diner: ['roadside diner', 'corner diner', '{c} Diner', 'Metro Diner', 'the Grand Diner', 'the Gilded Diner'],
  bakery: ['village bakery', '{c} Bakery', 'Boulangerie {c}', 'Maison Doré café', 'Café Imperial', 'Salon de Thé Royale'],
  hardware: ['village hardware', '{c} Hardware', '{c} Garage Supply', 'Metro Motor & Tool', 'Atlas Auto & Hardware', 'Concours Garage Supply'],
  market: ['village store', 'corner market', '{c} Market', 'Fresh Hall', 'Gourmet Hall', 'Epicure Grocers'],
  bistro: ['', '', '{c} Bistro', 'Brasserie {c}', 'Le Grand Bistro', 'Maison Étoile'],
  fine: ['', '', '', 'The {c} Table', 'Le Palais', 'Étoile Royale'],
  boutique: ['', '', '', '{c} Boutique', 'Maison {c}', 'Atelier Rue Royale'],
  hotel: ['guesthouse', 'inn', 'hotel', 'Grand Hotel', 'Palace Hotel', 'Royal Resort'],
};
/** Same shops everywhere, named for the city and its tier: a village diner is a 'roadside diner', a capital's is 'the Grand Diner'. */
export function shopLabel(c: City, id: string): string {
  const base = (NAMES[id]?.[c.tier] ?? '').replace('{c}', c.name);
  if (id === 'hotel') return `the ${c.name} ${base}`;
  return base ? (/^[a-z]/.test(base) || base.startsWith('the ') ? `the ${c.name} ${base.replace(/^the /, '')}`.replace(`the ${c.name} ${c.name}`, `the ${c.name}`) : base) : (SHOPS.find((x) => x.id === id)?.label ?? id);
}
export const shopsFor = (c: City): typeof SHOPS[number][] => SHOPS.filter((x) => c.tier >= x.tier);

/** The inside of a plaza shop: a counter with staff, tables with seats, and the door you came in by. */
function hotel(c: City): Scape {
  const L = 22;
  const rooms = Math.min(4, 2 + Math.floor(c.tier / 2));
  const s: Scape = { id: `shop:${c.id}:hotel`, title: shopLabel(c, 'hotel'), kind: 'shop', start: { x: 2.5, y: 0, yaw: 0 }, floors: [{ x0: 0, y0: -6, x1: L, y1: 6 }], solids: [], spots: [], passengers: [], staff: [], floorZ: 0 };
  s.spots.push({ id: 'leave', kind: 'panel', x: 0.9, y: 0, yaw: Math.PI, label: 'the door (back to the plaza)', data: 'leave', reach: 1.6 });
  // lounge by the door
  for (const side of [-1, 1]) {
    s.solids.push({ x0: 3.2, y0: side > 0 ? 3.6 : -5, x1: 5.6, y1: side > 0 ? 5 : -3.6 });
    s.spots.push({ id: `sofa${side}`, kind: 'seat', x: 4.4, y: side * 3.2, yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2, label: 'a lobby sofa' });
  }
  // reception desk, with a receptionist behind it
  s.solids.push({ x0: 8, y0: -2.2, x1: 9.2, y1: 2.2 });
  s.spots.push({ id: 'reception', kind: 'panel', x: 6.8, y: 0, yaw: 0, label: 'reception (book a room, find out about the city)', data: 'hub', reach: 2.2 });
  s.staff.push({ a: [10.4, -1.6], b: [10.4, 1.6], speed: 0.5, color: 0x2a3a6a, id: 961, name: 'receptionist' });
  // rooms along the back: a bed each side per room, behind a partition
  for (let i = 0; i < rooms; i++) {
    const x = 12 + i * 2.6;
    s.solids.push({ x0: x + 1.2, y0: -6, x1: x + 1.35, y1: -3.4 }, { x0: x + 1.2, y0: 3.4, x1: x + 1.35, y1: 6 });
    for (const side of [-1, 1]) s.spots.push({ id: `room${i}${side > 0 ? 'b' : 'a'}`, kind: 'bed', x, y: side * 4.7, yaw: Math.PI / 2, label: 'a hotel bed (book at reception first)', data: 'hotelbed' });
  }
  return s;
}

/** Harborview's motor businesses and travel terminals, as rooms you walk into (their counters open the same panels as before). */
export interface Bld { id: string; title: string; L: number; desk: string; cars: number; lifts: number; benches: number; kiosk: boolean }
export const BLDS: ReadonlyArray<Bld> = [
  { id: 'dealer', title: 'Prestige Motors showroom', L: 26, desk: 'the sales desk (cars, trade-ins, work a shift)', cars: 4, lifts: 0, benches: 1, kiosk: false },
  { id: 'usedlot', title: "Honest Joe's office", L: 16, desk: "Joe's desk (used cars, sell yours)", cars: 0, lifts: 0, benches: 1, kiosk: false },
  { id: 'carservice', title: 'Quick Fix Garage', L: 22, desk: 'the service desk (fuel, repairs)', cars: 0, lifts: 2, benches: 2, kiosk: false },
  { id: 'station', title: 'Central Station concourse', L: 32, desk: 'the ticket office (journeys and passes)', cars: 0, lifts: 0, benches: 4, kiosk: true },
  { id: 'ferry', title: 'Harbor Ferry Terminal', L: 22, desk: 'the ticket booth (sailings)', cars: 0, lifts: 0, benches: 3, kiosk: true },
  { id: 'airterm', title: 'Airport terminal', L: 34, desk: 'the check-in desk (flights)', cars: 0, lifts: 0, benches: 5, kiosk: true },
];
function building(c: City, id: string): Scape {
  const d = BLDS.find((x) => x.id === id) ?? BLDS[0];
  const L = d.L;
  const r = rng([...id].reduce((h, ch) => h * 31 + ch.charCodeAt(0), 11));
  const s: Scape = { id: `shop:${c.id}:bld:${id}`, title: d.title, kind: 'shop', start: { x: 2.5, y: 0, yaw: 0 }, floors: [{ x0: 0, y0: -7, x1: L, y1: 7 }], solids: [], spots: [], passengers: [], staff: [], floorZ: 0 };
  s.spots.push({ id: 'leave', kind: 'panel', x: 0.9, y: 0, yaw: Math.PI, label: 'the door (back to the street)', data: 'leave', reach: 1.6 });
  // the counter
  s.solids.push({ x0: 7.2, y0: -2.4, x1: 8.4, y1: 2.4 });
  s.spots.push({ id: 'desk', kind: 'panel', x: 6, y: 0, yaw: 0, label: d.desk, data: 'bld', reach: 2.2 });
  s.staff.push({ a: [9.6, -1.8], b: [9.6, 1.8], speed: 0.5, color: 0x2a3a6a, id: 962, name: 'the clerk' });
  for (let i = 0; i < d.cars; i++) {
    const x = 13 + (i >> 1) * 6.5;
    const y = i % 2 ? 3.6 : -3.6;
    s.solids.push({ x0: x - 2.4, y0: y - 1.1, x1: x + 2.4, y1: y + 1.1 });
    s.spots.push({ id: `car${i}`, kind: 'sight', x, y: y > 0 ? 2.0 : -2.0, yaw: y > 0 ? Math.PI / 2 : -Math.PI / 2, label: 'a gleaming car on the showroom floor', data: 'view', reach: 1.4 });
  }
  for (let i = 0; i < d.lifts; i++) {
    const x = 13 + i * 5.5;
    s.solids.push({ x0: x - 2.2, y0: -1.4, x1: x + 2.2, y1: 1.4 });
    s.spots.push({ id: `lift${i}`, kind: 'sight', x, y: 2.6, yaw: -Math.PI / 2, label: 'a car up on the lift', data: 'view', reach: 1.5 });
  }
  let n = 0;
  for (let i = 0; i < d.benches; i++) {
    const x = 11 + i * 4;
    for (const side of [-1, 1]) {
      if (d.cars && x > 11) break;
      s.solids.push({ x0: x - 0.9, y0: side > 0 ? 5.2 : -6.4, x1: x + 0.9, y1: side > 0 ? 6.4 : -5.2 });
      s.spots.push({ id: `bench${n++}`, kind: 'seat', x, y: side * 4.6, yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2, label: 'a waiting bench' });
      if (r() < 0.5) s.passengers.push({ x, y: side * 5.2 - side * 0.3, yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2, color: SHIRTS[Math.floor(r() * SHIRTS.length)], pose: 'sit', id: 980 + n });
    }
  }
  if (d.kiosk) {
    s.solids.push({ x0: L - 2.6, y0: -2.2, x1: L - 1.4, y1: 2.2 });
    s.spots.push({ id: 'kiosk', kind: 'menu', x: L - 4, y: 0, yaw: 0, label: 'the kiosk (snacks and coffee)', data: 'cafe', reach: 2.2 });
  }
  return s;
}

function shop(c: City, which: string): Scape {
  if (which.startsWith('bld:')) return building(c, which.slice(4));
  if (which === 'hotel') return hotel(c);
  const def0 = SHOPS.find((x) => x.id === which) ?? SHOPS[0];
  const def = { ...def0, label: shopLabel(c, def0.id) };
  const L = 16 + Math.min(4, c.tier) * 2;
  const r = rng([...(c.id + which)].reduce((h, ch) => h * 31 + ch.charCodeAt(0), 3));
  const s: Scape = { id: `shop:${c.id}:${which}`, title: def.label, kind: 'shop', start: { x: 2.5, y: 0, yaw: 0 }, floors: [{ x0: 0, y0: -5, x1: L, y1: 5 }], solids: [], spots: [], passengers: [], staff: [], floorZ: 0 };
  s.spots.push({ id: 'leave', kind: 'panel', x: 0.9, y: 0, yaw: Math.PI, label: 'the door (back to the plaza)', data: 'leave', reach: 1.6 });
  s.solids.push({ x0: L - 3.4, y0: -3, x1: L - 2.2, y1: 3 });
  s.spots.push({ id: 'counter', kind: 'menu', x: L - 4.2, y: 0, yaw: 0, label: `the counter at ${def.label} (order)`, data: def.menu, reach: 2.2 });
  s.staff.push({ a: [L - 1.2, -2.2], b: [L - 1.2, 2.2], speed: 0.7, color: 0xf0f0f0, id: 960, name: 'server' });
  s.spots.push({ id: 'server', kind: 'talk', x: L - 4.2, y: 2.4, yaw: 0, label: 'the server', data: 'local', follow: 0, reach: 2.2 });
  let n = 0;
  const retail = ['market', 'hardware', 'boutique'].includes(def0.id);
  const rows = 2 + Math.min(3, c.tier);
  for (let i = 0; i < rows; i++) {
    const x = 5 + i * 2.6;
    for (const side of [-1, 1]) {
      s.solids.push({ x0: x - 0.6, y0: side > 0 ? 2.6 : -4.1, x1: x + 0.6, y1: side > 0 ? 4.1 : -2.6 });
      if (retail) {
        n++;
        if (r() < 0.5) s.passengers.push({ x: x + 0.3, y: side * 1.6, yaw: side > 0 ? Math.PI / 2 : -Math.PI / 2, color: SHIRTS[Math.floor(r() * SHIRTS.length)], pose: 'stand', id: 970 + n });
        continue;
      }
      s.spots.push({ id: `table${n++}`, kind: 'seat', x, y: side * 2.1, yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2, label: `a table at ${def.label}`, data: def.menu });
      if (r() < 0.45) s.passengers.push({ x: x - 0.1, y: side * 3.4, yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2, color: SHIRTS[Math.floor(r() * SHIRTS.length)], pose: 'sit', id: 970 + n });
    }
  }
  return s;
}

export function buildScape(kind: Mode | 'city' | 'shop', seed: number, c?: City, lives = false, which = ''): Scape {
  if (kind === 'shop' && c) return shop(c, which);
  if (kind === 'city' && c) return city(c, lives);
  if (kind === 'train') return train(seed);
  if (kind === 'boat') return boat(seed);
  return plane(seed);
}

// ------------------------------------------------------------------ meshes
const col = (n: number): ReturnType<typeof hex> => hex(n);
/** The solid part and the glass of a scape's walls, floor and furniture. */
export function scapeMesh(s: Scape, city?: City): { solid: MeshData; glass: MeshData; glow: MeshData } {
  const gl = new MeshBuilder();
  const b = new MeshBuilder();
  const g = new MeshBuilder();
  const f = s.floors[0];
  const w = f.x1 - f.x0;
  const d = f.y1 - f.y0;
  const cx = (f.x0 + f.x1) / 2;
  const cy = (f.y0 + f.y1) / 2;
  const z = s.floorZ;
  if (s.kind === 'city') {
    const dist = city && city.id !== 'harborview' ? districtOf(city) : null;
    const Gp = dist ? dist.G : (w / 2);
    b.box(0, 0, -0.1, 2 * Gp + 40, 2 * Gp + 40, 0.2, col(dist ? (city?.look === 'snow' ? 0xdfe6e8 : city?.look === 'desert' ? 0xcdb88a : 0x6f9a5a) : 0x9a968c)); // paving, or lawns round a district
    if (dist) b.box(0, 0, -0.05, w, d, 0.12, col(0x9a968c));
    const Rr = (f.x1 - f.x0) / 2 - ROAD.out;
    const mid = Rr + ROAD.walk + ROAD.lane / 2;
    for (const side of [-1, 1]) {
      const rd = (x: number, y: number, ww: number, hh: number, z: number, h: number, c: number): void => {
        b.box(x, y, z, ww, hh, h, col(c));
      };
      const full = 2 * (Rr + ROAD.walk + ROAD.lane);
      rd(side * mid, 0, 0.02, ROAD.lane, full, 0.06, 0x3a3c40);
      rd(0, side * mid, 0.02, full, ROAD.lane, 0.06, 0x3a3c40);
      for (let k = -Rr; k < Rr; k += 6) {
        rd(side * mid, k + 1.5, 0.06, 0.25, 3, 0.02, 0xe8d860);
        rd(k + 1.5, side * mid, 0.06, 3, 0.25, 0.02, 0xe8d860);
      }
      for (let k = -3; k <= 3; k++) {
        rd(side * mid + k * 1.0, 20, 0.5, 2.8, 0.06, 0.02, 0xf2f2f2); // zebra crossings
        rd(-20, side * mid + k * 1.0, 2.8, 0.5, 0.06, 0.02, 0xf2f2f2);
      }
    }
    if (dist) {
      for (const r of dist.roads) {
        b.box((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, 0.03, r.x1 - r.x0, r.y1 - r.y0, 0.08, col(0x3a3c40));
        const vert = r.y1 - r.y0 > r.x1 - r.x0;
        const len = vert ? r.y1 - r.y0 : r.x1 - r.x0;
        for (let k = 3; k < len - 3; k += 6) b.box(vert ? (r.x0 + r.x1) / 2 : r.x0 + k + 1.5, vert ? r.y0 + k + 1.5 : (r.y0 + r.y1) / 2, 0.09, vert ? 0.25 : 3, vert ? 3 : 0.25, 0.02, col(0xe8d860));
      }
      for (const l of dist.lots) {
        const q = l.rect;
        const hx = (q.x0 + q.x1) / 2;
        const hy = (q.y0 + q.y1) / 2;
        const hgt = l.kind === 'tower' ? l.storeys * 3 : l.storeys * 3;
        b.box(hx, hy, hgt / 2, q.x1 - q.x0, q.y1 - q.y0, hgt, col(l.wall));
        if (l.kind === 'house') b.box(hx, hy, hgt + 0.7, q.x1 - q.x0 + 0.8, q.y1 - q.y0 + 0.8, 1.4, col(l.roof));
        else b.box(hx, hy, hgt + 0.4, q.x1 - q.x0 + 0.4, q.y1 - q.y0 + 0.4, 0.8, col(0x555a62));
        // door, on the avenue side
        const dx = l.face === 'w' ? q.x0 - 0.1 : l.face === 'e' ? q.x1 + 0.1 : l.door.x;
        const dy = l.face === 's' ? q.y0 - 0.1 : l.face === 'n' ? q.y1 + 0.1 : l.door.y;
        const sideX = l.face === 'w' || l.face === 'e';
        b.box(dx, dy, 1.0, sideX ? 0.2 : 2.2, sideX ? 2.2 : 0.2, 2.0, col(l.kind === 'tower' ? 0x2a3a4a : 0x4a2a1a));
        // a stone path from the avenue to the door
        b.box((dx + (sideX ? (l.face === 'w' ? -2.2 : 2.2) : 0)), (dy + (sideX ? 0 : (l.face === 's' ? -2.2 : 2.2))), 0.05, sideX ? 4 : 1.8, sideX ? 1.8 : 4, 0.04, col(0xb8b0a0));
      }
      for (const f of dist.filler) b.box((f.x0 + f.x1) / 2, (f.y0 + f.y1) / 2, f.h / 2, f.x1 - f.x0, f.y1 - f.y0, f.h, col(0x8a94a2));
      for (const t of dist.trees) {
        b.box(t.x, t.y, 1.2, 0.35, 0.35, 2.4, col(0x6a4a2a));
        b.box(t.x, t.y, 3.3, 3.4, 3.4, 2.4, col(city?.look === 'snow' ? 0xe8f0f0 : city?.look === 'desert' ? 0x9a9a52 : 0x3f8a4a));
      }
      // night: lit windows on the avenue side of every building, street lamps along the avenues
      let sd = 77;
      const rr = (): number => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
      const white2: [number, number, number] = [1, 1, 1];
      for (const l of dist.lots) {
        const q = l.rect;
        const sideX = l.face === 'w' || l.face === 'e';
        const wid = sideX ? q.y1 - q.y0 : q.x1 - q.x0;
        for (let fl = 0; fl < l.storeys; fl++) for (let t = -wid / 2 + 1.6; t < wid / 2 - 1; t += 2.4) {
          if (fl === 0 && Math.abs(t) < 1.8) continue;
          if (rr() < 0.35) continue;
          const wz = 1.9 + fl * 3;
          const px = sideX ? (l.face === 'w' ? q.x0 - 0.06 : q.x1 + 0.06) : (q.x0 + q.x1) / 2 + t;
          const py = sideX ? (q.y0 + q.y1) / 2 + t : (l.face === 's' ? q.y0 - 0.06 : q.y1 + 0.06);
          gl.box(px, py, wz, sideX ? 0.06 : 1.2, sideX ? 1.2 : 0.06, 1.2, white2);
        }
        gl.box(l.door.x + (l.face === 'w' ? 1.3 : l.face === 'e' ? -1.3 : 0), l.door.y + (l.face === 's' ? 1.3 : l.face === 'n' ? -1.3 : 0), 2.3, 0.5, 0.5, 0.4, white2);
      }
      for (const r of dist.roads) {
        const vert = r.y1 - r.y0 > r.x1 - r.x0;
        const len = vert ? r.y1 - r.y0 : r.x1 - r.x0;
        for (let k = 8; k < len; k += 24) for (const sdd of [-1, 1]) {
          const lx = vert ? (r.x0 + r.x1) / 2 + sdd * 6.5 : r.x0 + k;
          const ly = vert ? r.y0 + k : (r.y0 + r.y1) / 2 + sdd * 6.5;
          b.box(lx, ly, 2.1, 0.18, 0.18, 4.2, col(0x30343b));
          gl.box(lx, ly, 4.3, 0.85, 0.85, 0.4, white2);
          gl.box(lx, ly, 0.13, 7, 7, 0.02, [0.55, 0.5, 0.32]);
        }
      }
    }
    b.box(0, 0, 0.1, 6.4, 6.4, 0.5, col(0xb8b4aa));
    b.box(0, 0, 0.45, 5, 5, 0.3, col(0x4a8ab8)); // the basin
    b.box(0, 0, 1.3, 0.5, 0.5, 2, col(0xd8d4ca));
    const tone = (i: number): number => [0xd8cdb8, 0xc08a6a, 0xa8b4bc, 0xe6dccb, 0xd0b890][i % 5];
    const nPlaza = s.plazaSolids ?? s.solids.length;
    s.solids.forEach((q, i) => {
      if (i >= nPlaza) return;
      const h = q.x1 - q.x0 > 3 ? 6 + (city?.tier ?? 0) * 3 + (i % 4) * 2 : 3.2;
      if (q.x1 - q.x0 <= 1.2) {
        b.box((q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2, 1.2, 0.35, 0.35, 2.4, col(0x6a4a2a)); // trunks
        b.box((q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2, 3.3, 3.4, 3.4, 2.4, col(city?.look === 'snow' ? 0xe8f0f0 : city?.look === 'desert' ? 0x9a9a52 : 0x3f8a4a));
      } else if (i > 0) b.box((q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2, h / 2, q.x1 - q.x0, q.y1 - q.y0, h, col(tone(i)));
    });
    for (const sp of s.spots) if ((sp.kind === 'panel' || sp.id === 'cafe') && !sp.id.startsWith('shop:') && !sp.id.startsWith('lot:')) {
      const up = sp.yaw > 0 ? 1 : -1;
      b.box(sp.x, sp.y + up * 1.4, 2.4, 3.2, 0.2, 1.0, col(sp.id === 'cafe' ? 0x8a4a2a : sp.id === 'station' ? 0x2a5a8a : sp.id === 'jobs' ? 0x8a7a2a : sp.id === 'hotel' ? 0x7a2a5a : 0x3a7a5a)); // shop signs
      b.box(sp.x, sp.y + up * 1.2, 0.9, 2.6, 0.2, 1.8, col(0x3a2a20)); // doors
    }
    for (const sp of s.spots) if (sp.id.startsWith('shop:')) {
      b.box(sp.x - 1.4, sp.y, 2.4, 0.2, 3.2, 1.0, col(0x8a3a3a));
      b.box(sp.x - 1.2, sp.y, 0.9, 0.2, 2.6, 1.8, col(0x3a2a20));
    }
    for (const sp of s.spots) if (sp.kind === 'seat') b.box(sp.x, sp.y, 0.45, 1.6, 0.5, 0.4, col(0x8a5a30));
    // night: lit windows on the plaza-facing wall of every building, lit shop signs, and lamp posts round the road with pools of light
    const white: [number, number, number] = [1, 1, 1];
    let seed = 11;
    const rnd = (): number => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    s.solids.forEach((q, i) => {
      if (i === 0 || i >= nPlaza || q.x1 - q.x0 <= 3) return;
      const h = 6 + (city?.tier ?? 0) * 3 + (i % 4) * 2;
      const bx = (q.x0 + q.x1) / 2;
      const by = (q.y0 + q.y1) / 2;
      const alongY = Math.abs(by) > Math.abs(bx); // a north or south row: windows look along y
      const fx = alongY ? 0 : -Math.sign(bx);
      const fy = alongY ? -Math.sign(by) : 0;
      const width = alongY ? q.x1 - q.x0 : q.y1 - q.y0;
      const floors = Math.max(1, Math.floor((h - 1) / 3));
      for (let fl = 0; fl < floors; fl++)
        for (let t = -width / 2 + 1.4; t < width / 2 - 1; t += 2.2) {
          if (fl === 0 && Math.abs(t) < 1.6) continue;
          if (rnd() < 0.3) continue;
          const wz = 1.9 + fl * 3;
          if (alongY) gl.box(bx + t, fy > 0 ? q.y1 + 0.06 : q.y0 - 0.06, wz, 1.2, 0.06, 1.2, white);
          else gl.box(fx > 0 ? q.x1 + 0.06 : q.x0 - 0.06, by + t, wz, 0.06, 1.2, 1.2, white);
        }
    });
    for (const sp of s.spots) if ((sp.kind === 'panel' && !sp.id.startsWith('lot:')) || sp.id.startsWith('shop:') || sp.id === 'cafe') gl.box(sp.id.startsWith('shop:') ? sp.x - 1.5 : sp.x, sp.id.startsWith('shop:') ? sp.y : sp.y + (sp.yaw > 0 ? 1.5 : -1.5), 2.4, sp.id.startsWith('shop:') ? 0.12 : 3.0, sp.id.startsWith('shop:') ? 3.0 : 0.12, 0.8, white);
    const Rr2 = (f.x1 - f.x0) / 2 - ROAD.out;
    const lampAt = (lx: number, ly: number): void => {
      b.box(lx, ly, 2.1, 0.18, 0.18, 4.2, col(0x30343b));
      b.box(lx, ly, 4.3, 0.6, 0.6, 0.3, col(0x777060));
      gl.box(lx, ly, 4.3, 0.85, 0.85, 0.4, white);
      gl.box(lx, ly, 0.03, 7, 7, 0.02, [0.55, 0.5, 0.32]);
    };
    const lampOff = Rr2 + ROAD.walk * 0.5;
    for (let k = -Rr2 + 6; k < Rr2; k += 20) for (const sd of [-1, 1]) {
      lampAt(k, sd * lampOff);
      lampAt(sd * lampOff, k + 10);
    }
    return { solid: b.build(), glass: g.build(), glow: gl.build() };
  }
  // vehicle shell: floor, low wall, window band (glass), upper strip, doors between cars
  b.box(cx, cy, z - 0.15, w, d, 0.3, col(s.kind === 'boat' ? 0x9a7a52 : s.kind === 'train' ? 0x6a5a4a : 0x7a7f88));
  b.box(cx, cy, z - 0.02, w - 0.2, d - 0.2, 0.05, col(s.kind === 'train' ? 0x8a2a2a : s.kind === 'plane' ? 0x4a5a78 : 0xb8a07a)); // carpet or deck planks
  const wall = s.kind === 'boat' ? 0.9 : 1.0;
  for (const sy of [f.y0 - 0.08, f.y1 + 0.08]) {
    b.box(cx, sy, z + wall / 2, w, 0.16, wall, col(s.kind === 'plane' ? 0xe8eaf0 : s.kind === 'train' ? 0x3a4a6a : 0xe8e8e8));
    if (s.kind !== 'boat') {
      g.box(cx, sy, z + wall + 0.55, w, 0.1, 1.1, col(0x9fc4d8));
      b.box(cx, sy, z + wall + 1.3, w, 0.16, 0.4, col(s.kind === 'plane' ? 0xe8eaf0 : 0x3a4a6a));
    } else b.box(cx, sy, z + 1.1, w, 0.08, 0.1, col(0xe8e8e8)); // railing
  }
  b.box(f.x0 - 0.08, cy, z + 0.9, 0.16, d, 1.8, col(0x3a3f4a));
  b.box(f.x1 + 0.08, cy, z + 0.9, 0.16, d, 1.8, col(0x3a3f4a));
  // furniture: every solid is a seat block, table, partition or counter
  for (const q of s.solids) {
    const qx = (q.x0 + q.x1) / 2;
    const qy = (q.y0 + q.y1) / 2;
    const sx = q.x1 - q.x0;
    const sy = q.y1 - q.y0;
    if (sy > 4.5 || sx > 20) continue; // walls and rails are drawn above
    if (sx < 0.4 && s.kind !== 'boat') b.box(qx, qy, z + 1.0, sx, sy, 2.0, col(0x4a4f5a)); // partitions
    else b.box(qx, qy, z + 0.4, sx, sy, 0.8, col(s.kind === 'plane' ? 0x3a5a8a : s.kind === 'boat' ? 0xd8d0b8 : 0x4a6a9a));
  }
  for (const sp of s.spots) {
    if (sp.kind === 'bed') {
      b.box(sp.x, sp.y, z + 0.5, 1.9, 0.9, 0.35, col(0xf0eee8));
      b.box(sp.x - 0.8, sp.y, z + 0.7, 0.4, 0.7, 0.12, col(0xffffff));
    } else if (sp.kind === 'seat') {
      b.box(sp.x, sp.y, z + 0.5, 0.7, 0.7, 0.12, col(0x8a2a2a));
      b.box(sp.x - 0.3 * Math.cos(sp.yaw), sp.y - 0.3 * Math.sin(sp.yaw), z + 0.85, 0.1 + Math.abs(Math.sin(sp.yaw)) * 0.5, 0.1 + Math.abs(Math.cos(sp.yaw)) * 0.5, 0.7, col(0x8a2a2a));
    } else if (sp.kind === 'menu' && sp.follow === undefined) b.box(sp.x + 0.9, sp.y, z + 0.55, 0.9, 1.8, 1.1, col(0x6a4a2a));
  }
  if (s.kind === 'shop') for (let x = f.x0 + 3; x < f.x1 - 1; x += 4) for (const sy of [f.y0 + 0.12, f.y1 - 0.12]) gl.box(x, sy, 2.3, 0.6, 0.1, 0.35, [1, 1, 1]); // wall lamps
  return { solid: b.build(), glass: g.build(), glow: gl.build() };
}

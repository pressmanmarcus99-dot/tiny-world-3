// The open world you start in: a city with wide curving roads, shops and restaurants, a stadium, a boxing gym, a realty office,
// workplaces, apartment blocks and two residential streets. The layout itself is in city.ts; this file has the shop menus,
// collision, doors and the strolling residents. The meshes are in townScene.ts and the input handling is in watchMode.ts.
// Coordinates are metres, x east, y north, z up.

import { garageBlocks } from './garage';
import { BUILDINGS, DOOR_REACH, LOTS, LOT_COUNT, ROADS, SIDEWALK, TOWN_BOUNDS, TOWN_SPAWN, TREES, roadAt, type Building, type BuildingKind, type Lot } from './city';
export { BUILDINGS, DOOR_REACH, LOTS, LOT_COUNT, TOWN_BOUNDS, TOWN_SPAWN, TREES };
export type { Building, BuildingKind, Lot };

/** What each shop sells and how well it pays a shift. */
export interface ShopDef {
  id: string;
  foods: string[];
  pay: number;
  blurb: string;
}
export const SHOPS: ReadonlyArray<ShopDef> = [
  { id: 'burger', foods: ['burger', 'fries', 'drink'], pay: 1, blurb: 'Fast burgers. Working the counter pays the standard rate.' },
  { id: 'pizza', foods: ['pizza', 'hotdog', 'drink'], pay: 1.25, blurb: 'Pizza by the slice. Busier counter, better tips.' },
  { id: 'market', foods: ['sandwich', 'fruit', 'drink'], pay: 0.9, blurb: 'Groceries and sandwiches. Quiet shifts.' },
];
export const shopDef = (id: string): ShopDef | undefined => SHOPS.find((s) => s.id === id);

/** Which lot each of your properties stands on. */
export function lotOf(index: number): Lot | null {
  return LOTS[index] ?? null;
}

// ------------------------------------------------------------------ collision
const BLOCKS: Array<{ x0: number; y0: number; x1: number; y1: number }> = [
  ...BUILDINGS.map((q) => ({ x0: q.x0, y0: q.y0, x1: q.x1, y1: q.y1 })),
  ...LOTS.filter((l) => l.cls !== 'U').map((l) => ({ x0: l.x0, y0: l.y0, x1: l.x1, y1: l.y1 })),
];

/** Is a person unable to stand here? (Outside the town, inside a building, a house or a tree.) */
export function townBlocked(x: number, y: number, pad = 0.3): boolean {
  const gb = garageBlocks(x, y, pad);
  if (gb !== null) return gb;
  if (x < TOWN_BOUNDS.x0 || x > TOWN_BOUNDS.x1 || y < TOWN_BOUNDS.y0 || y > TOWN_BOUNDS.y1) return true;
  for (const q of BLOCKS) if (x > q.x0 - pad && x < q.x1 + pad && y > q.y0 - pad && y < q.y1 + pad) return true;
  for (const t of TREES) if (Math.hypot(x - t.x, y - t.y) < 0.6 + pad) return true;
  return false;
}

// ------------------------------------------------------------------ what you can do where
export interface TownPoi {
  id: string;
  kind: 'building' | 'house';
  label: string;
  x: number;
  y: number;
  /** For a house: the index of the lot. */
  lot?: number;
}

/** Every door in town. The doors of lots are only included for the lots in `usedLots`. */
export function townPois(usedLots: number[]): TownPoi[] {
  const out: TownPoi[] = BUILDINGS.filter((q) => q.kind !== 'site').map((q) => ({ id: q.id, kind: 'building', label: q.label, x: q.door.x, y: q.door.y }));
  for (const i of usedLots) {
    const l = LOTS[i];
    if (l && l.cls !== 'U') out.push({ id: `lot${i}`, kind: 'house', label: 'your house', x: l.door.x, y: l.door.y, lot: i });
  }
  return out;
}

export function nearestPoi(pois: ReadonlyArray<TownPoi>, x: number, y: number): TownPoi | null {
  let best: TownPoi | null = null;
  let bd = DOOR_REACH;
  for (const p of pois) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  return best;
}

// ------------------------------------------------------------------ pedestrians
export interface Pedestrian {
  id: number;
  name: string;
  x: number;
  y: number;
  yaw: number;
  tx: number;
  ty: number;
  speed: number;
  wait: number;
  moving: boolean;
  /** Walking along a road's pavement: which road, how far along, which way, which side. */
  ri: number;
  s: number;
  dir: 1 | -1;
  side: 1 | -1;
}

const NAMES = ['Ava', 'Ben', 'Chloe', 'Dev', 'Elif', 'Finn', 'Gia', 'Hugo', 'Iris', 'Jon', 'Kira', 'Leo', 'Mia', 'Noor', 'Omar', 'Pia'];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Residents who stroll along the pavements so the city is never empty, even when you are the only real person there. */
export class Crowd {
  readonly people: Pedestrian[] = [];
  private readonly rnd: () => number;

  constructor(count = 12, seed = 7) {
    this.rnd = mulberry32(seed);
    // the long main roads get most of the walkers
    const weights = ROADS.map((r) => r.length * (r.w >= 20 ? 2 : 1));
    const total = weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < count; i++) {
      let pick = this.rnd() * total;
      let ri = 0;
      while (ri < ROADS.length - 1 && pick > weights[ri]) pick -= weights[ri++];
      const side: 1 | -1 = this.rnd() < 0.5 ? 1 : -1;
      const s = 10 + this.rnd() * (ROADS[ri].length - 20);
      const p: Pedestrian = { id: -(i + 1), name: NAMES[i % NAMES.length], x: 0, y: 0, yaw: 0, tx: 0, ty: 0, speed: 1.1 + this.rnd() * 0.9, wait: this.rnd() * 3, moving: false, ri, s, dir: this.rnd() < 0.5 ? 1 : -1, side };
      this.place(p);
      this.people.push(p);
    }
  }

  private place(p: Pedestrian): void {
    const r = ROADS[p.ri];
    const a = roadAt(r, p.s);
    const off = r.w / 2 + SIDEWALK / 2;
    p.x = a.x + a.nx * p.side * off;
    p.y = a.y + a.ny * p.side * off;
  }

  step(dt: number): void {
    for (const p of this.people) {
      if (p.wait > 0) {
        p.wait -= dt;
        p.moving = false;
        continue;
      }
      const r = ROADS[p.ri];
      const ox = p.x;
      const oy = p.y;
      p.s += p.dir * p.speed * dt;
      if (p.s < 6 || p.s > r.length - 6) {
        p.dir = p.dir === 1 ? -1 : 1;
        p.s = Math.max(6, Math.min(r.length - 6, p.s));
        p.wait = 1 + this.rnd() * 3;
      } else if (this.rnd() < dt * 0.02) p.wait = 1 + this.rnd() * 4; // stop and look at a window
      this.place(p);
      if (townBlocked(p.x, p.y, 0.1)) {
        p.x = ox;
        p.y = oy;
        p.dir = p.dir === 1 ? -1 : 1;
        continue;
      }
      const dx = p.x - ox;
      const dy = p.y - oy;
      if (dx || dy) p.yaw = Math.atan2(dy, dx);
      p.moving = true;
    }
  }
}

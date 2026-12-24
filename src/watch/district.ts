/**
 * The residential district round a city plaza: the same formula for every city (Harborview is its own handmade town).
 * Four avenues leave the plaza's ring road along the axes, an outer ring road closes them, and the avenues are lined with
 * lots. A city is either SUBURBAN (houses on lots, like Harborview's streets) or URBAN (apartment towers, no houses; only the
 * biggest cities, tier 4 and 5, can be urban). Everything is deterministic from the city id, so every player sees the same city.
 * Coordinates are the plaza scape's: metres, x east, y north, the fountain at 0,0.
 */
import { PROPERTY_TYPES } from './catalog';
import type { City } from './geo';

export type Style = 'suburban' | 'urban';
export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export interface Unit {
  /** Unique within the city. */
  n: number;
  typeId: string;
  price: number;
}
export interface DLot {
  id: number;
  kind: 'house' | 'tower';
  rect: Rect;
  /** Where you stand to use the door, and the way you face. */
  door: { x: number; y: number; yaw: number };
  /** Which side of the building the door is on (the avenue side). */
  face: 'n' | 's' | 'e' | 'w';
  /** Storeys drawn. */
  storeys: number;
  wall: number;
  roof: number;
  /** A house has one unit, a tower many. */
  units: Unit[];
}
export interface District {
  style: Style;
  /** Half-size of the plaza square (ring road included) and of the whole walkable area. */
  E: number;
  G: number;
  /** Asphalt, as rectangles (the avenues and the outer ring road). */
  roads: Rect[];
  lots: DLot[];
  /** Non-purchasable skyline towers (urban) or garden trees (suburban), as solids with a height. */
  filler: Array<Rect & { h: number }>;
  trees: Array<{ x: number; y: number }>;
}

export const AVENUE = { half: 8, asphalt: 5 }; // avenue is 16 m kerb to kerb, asphalt 10 m
const HOUSE_PITCH = 26;
const TOWER_PITCH = 36;
const LOT_DEPTH = 24;

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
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

/** Half-size of the plaza square, ring road included: the same numbers scape.ts uses. */
export const plazaHalf = (tier: number): number => 40 + 5 * tier + 14;

/** The biggest cities can be urban; everyone else is suburban. Half of the big ones, decided by the city's name. */
export function styleOf(c: Pick<City, 'id' | 'tier'>): Style {
  return c.tier >= 4 && hash(c.id + ':style') % 2 === 0 ? 'urban' : 'suburban';
}

const WEIGHTS: ReadonlyArray<ReadonlyArray<number>> = [
  [6, 2, 0, 0],
  [4, 3, 1, 0],
  [2, 4, 3, 0],
  [1, 3, 4, 1],
  [0, 2, 4, 3],
  [0, 1, 3, 6],
];
const HOUSE_TYPES = ['cabin', 'townhouse', 'house', 'mansion'];

/** What a unit costs here: the property's list price, scaled by the city's cost of living (urban homes cost a quarter more). */
export function unitPrice(typeId: string, c: Pick<City, 'cost'>, style: Style, floorBonus = 0): number {
  const base = PROPERTY_TYPES.find((t) => t.id === typeId)?.price ?? 0;
  return Math.round((base * c.cost * (style === 'urban' ? 1.25 : 1) * (1 + floorBonus)) / 10) * 10;
}

export function districtOf(c: City): District {
  const E = plazaHalf(c.tier);
  const Dd = 70 + 16 * c.tier;
  const G = E + Dd;
  const style = styleOf(c);
  const rand = rng(hash(c.id + ':district'));
  const roads: Rect[] = [];
  const lots: DLot[] = [];
  const filler: Array<Rect & { h: number }> = [];
  const trees: Array<{ x: number; y: number }> = [];
  const A = AVENUE.half;
  // avenues: along each axis from the plaza out to the ring road
  roads.push({ x0: -AVENUE.asphalt, y0: E, x1: AVENUE.asphalt, y1: G }, { x0: -AVENUE.asphalt, y0: -G, x1: AVENUE.asphalt, y1: -E });
  roads.push({ x0: E, y0: -AVENUE.asphalt, x1: G, y1: AVENUE.asphalt }, { x0: -G, y0: -AVENUE.asphalt, x1: -E, y1: AVENUE.asphalt });
  // outer ring road (asphalt band 10 m wide inside the edge)
  const rw = 10;
  roads.push({ x0: -G - 4, y0: G - rw, x1: G + 4, y1: G }, { x0: -G - 4, y0: -G, x1: G + 4, y1: -G + rw });
  roads.push({ x0: G - rw, y0: -G, x1: G, y1: G }, { x0: -G, y0: -G, x1: -G + rw, y1: G });

  const pitch = style === 'urban' ? TOWER_PITCH : HOUSE_PITCH;
  const depth = style === 'urban' ? 28 : LOT_DEPTH;
  const reach = G - rw - 6; // the lots stop before the ring road
  let id = 0;
  let unitN = 0;
  const makeLot = (face: 'n' | 's' | 'e' | 'w', along: number, side: 1 | -1): void => {
    // a lot beside the avenue: `along` metres out from the axis end, `side` is which side of the avenue
    const w = style === 'urban' ? 26 : 15;
    const d = style === 'urban' ? 26 : 13;
    const lotCentre = A + depth / 2; // across, from the axis
    const out = E + 4 + along + pitch / 2;
    let cx = 0;
    let cy = 0;
    // the building sits `lotCentre` off the axis on its side; its door faces the avenue
    const dir = face; // the arm: n = +y arm, s = -y arm, e = +x arm, w = -x arm
    if (dir === 'n' || dir === 's') {
      cx = side * lotCentre;
      cy = (dir === 'n' ? 1 : -1) * out;
    } else {
      cy = side * lotCentre;
      cx = (dir === 'e' ? 1 : -1) * out;
    }
    const alongArmY = dir === 'n' || dir === 's';
    const rect: Rect = alongArmY ? { x0: cx - d / 2 + (side > 0 ? -(depth / 2 - d / 2 - 2) : depth / 2 - d / 2 - 2), y0: cy - w / 2, x1: cx + d / 2 + (side > 0 ? -(depth / 2 - d / 2 - 2) : depth / 2 - d / 2 - 2), y1: cy + w / 2 } : { x0: cx - w / 2, y0: cy - d / 2 + (side > 0 ? -(depth / 2 - d / 2 - 2) : depth / 2 - d / 2 - 2), x1: cx + w / 2, y1: cy + d / 2 + (side > 0 ? -(depth / 2 - d / 2 - 2) : depth / 2 - d / 2 - 2) };
    // door faces the avenue axis
    let doorFace: 'n' | 's' | 'e' | 'w';
    let door: { x: number; y: number; yaw: number };
    if (alongArmY) {
      doorFace = side > 0 ? 'w' : 'e';
      door = side > 0 ? { x: rect.x0 - 1.4, y: cy, yaw: Math.PI } : { x: rect.x1 + 1.4, y: cy, yaw: 0 };
    } else {
      doorFace = side > 0 ? 's' : 'n';
      door = side > 0 ? { x: cx, y: rect.y0 - 1.4, yaw: -Math.PI / 2 } : { x: cx, y: rect.y1 + 1.4, yaw: Math.PI / 2 };
    }
    // the door spot's yaw is the direction you look at the door: into the building
    door.yaw = doorFace === 'w' ? 0 : doorFace === 'e' ? Math.PI : doorFace === 's' ? Math.PI / 2 : -Math.PI / 2;
    const units: Unit[] = [];
    let storeys = 2;
    if (style === 'urban') {
      storeys = 10 + c.tier * 2 + Math.floor(rand() * 8);
      const mix: Array<[string, number, number]> = [['flat', 8, 0], ['loft', 4, 0.15], ['tower', 2, 0.4]];
      for (const [typeId, n, bonus] of mix) for (let k = 0; k < n; k++) units.push({ n: unitN++, typeId, price: unitPrice(typeId, c, style, bonus) });
    } else {
      const wt = WEIGHTS[c.tier] ?? WEIGHTS[0];
      let roll = rand() * wt.reduce((a, b) => a + b, 0);
      let k = 0;
      while (k < wt.length - 1 && roll >= wt[k]) roll -= wt[k++];
      const typeId = HOUSE_TYPES[k];
      storeys = typeId === 'cabin' ? 1 : typeId === 'mansion' ? 3 : 2;
      units.push({ n: unitN++, typeId, price: unitPrice(typeId, c, style) });
    }
    const pal = [0xd8cdb8, 0xc08a6a, 0xa8b4bc, 0xe6dccb, 0xd0b890, 0xb8c4a8, 0xcba0a0];
    lots.push({ id: id++, kind: style === 'urban' ? 'tower' : 'house', rect, door, face: doorFace, storeys, wall: style === 'urban' ? [0x9aa4b0, 0xb0b4bc, 0x8896a8, 0xa6a39a][Math.floor(rand() * 4)] : pal[Math.floor(rand() * pal.length)], roof: [0x7a3a2a, 0x4a4a52, 0x5a3a2a, 0x3a4a3a][Math.floor(rand() * 4)], units });
  };
  for (const face of ['n', 'e', 's', 'w'] as const)
    for (const side of [1, -1] as const)
      for (let along = 0; E + 4 + along + pitch <= reach; along += pitch) makeLot(face, along, side);

  // the corners: skyline towers in an urban city, gardens in a suburban one
  const corner = (sx: 1 | -1, sy: 1 | -1): void => {
    const x0 = E + 6;
    const x1 = G - rw - 6;
    if (style === 'urban') {
      for (let x = x0; x + 30 <= x1; x += 40)
        for (let y = x0; y + 30 <= x1; y += 40) {
          const h = 40 + c.tier * 14 + Math.floor(rand() * 60);
          const r: Rect = sx > 0 ? { x0: x, y0: 0, x1: x + 30, y1: 0 } : { x0: -x - 30, y0: 0, x1: -x, y1: 0 };
          r.y0 = sy > 0 ? y : -y - 30;
          r.y1 = r.y0 + 30;
          filler.push({ ...r, h });
        }
    } else {
      for (let k = 0; k < 14; k++) trees.push({ x: sx * (x0 + 4 + rand() * (x1 - x0 - 8)), y: sy * (x0 + 4 + rand() * (x1 - x0 - 8)) });
    }
  };
  for (const sx of [1, -1] as const) for (const sy of [1, -1] as const) corner(sx, sy);
  // street trees along every avenue, between the lots
  return { style, E, G, roads, lots, filler, trees };
}

/** The lot whose door you are standing at, if any. */
export function lotAt(d: District, id: number): DLot | undefined {
  return d.lots[id];
}

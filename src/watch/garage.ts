// A garage on a house: two car slots, a door that goes up and down, optionally a fuel pump between the cars.
// Pure geometry (no GPU, no DOM) so it can be tested: where the garage stands beside the house, where its slots are, what blocks you.
import { MeshBuilder, hex, type MeshData } from '../engine/mesh';
import { mat4Multiply, mat4RotationZ, mat4Translation } from '../engine/mat4';
import type { Facing, Lot } from './city';
import { allEdges, type Plan } from './plan';

/** 0 none, 1 a garage, 2 a garage with a fuel pump. */
export type GarageKind = 0 | 1 | 2;
export const GARAGE_PRICE: Record<1 | 2, number> = { 1: 15000, 2: 28000 };
export const GARAGE_NAME: Record<1 | 2, string> = { 1: 'Garage (two cars)', 2: 'Garage with fuel pump (two cars)' };
/** Fuel from your own pump costs this share of the town pump price. */
export const PUMP_DISCOUNT = 0.8;
export const PUMP_LITRES_PER_SECOND = 1.5;

/** Outer width and depth of the garage, wall thickness, and how far it may reach into the gap between two lots. */
export const GW = 6.0;
export const GD = 6.7;
export const WALL = 0.25;
const GAP = 0.25;
const OVERHANG = 3.3;
const ROT: Record<Facing, number> = { n: 0, s: Math.PI, e: -Math.PI / 2, w: Math.PI / 2 };

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export interface Slot {
  x: number;
  y: number;
  yaw: number;
}
export interface GarageSite {
  /** Which side of the house it is on (in the lot's own frame: +1 right, -1 left). */
  side: 1 | -1;
  /** World boxes: the whole building, and the part you can drive into. */
  outer: Rect;
  inner: Rect;
  slots: [Slot, Slot];
  /** Where you stand to work the door, and where a car you take out of the garage can wait (in the street). */
  doorSpot: { x: number; y: number; yaw: number };
  outSpot: Slot;
  pump: { x: number; y: number } | null;
  /** Lot-frame centre of the garage (for the mesh). */
  local: { cx: number; cy: number };
}

/** The footprint of the house in the plan, and how it is turned so its front door faces the street (the same turn the mesh uses). */
export function houseSpan(plan: Plan): { turn: number; width: number; depth: number; cx: number; cy: number } {
  const door = allEdges(plan).find((e) => e.kind === 'door' && (!e.a || !e.b));
  let fx = 0;
  let fy = 1;
  if (door) {
    const out = door.b ? -1 : 1;
    if (door.axis === 'h') fy = out;
    else {
      fx = out;
      fy = 0;
    }
  }
  const turn = Math.PI / 2 - Math.atan2(fy, fx);
  let px0 = Infinity, py0 = Infinity, px1 = -Infinity, py1 = -Infinity;
  for (const r of plan.rooms) {
    px0 = Math.min(px0, r.x);
    py0 = Math.min(py0, r.y);
    px1 = Math.max(px1, r.x + r.w);
    py1 = Math.max(py1, r.y + r.d);
  }
  const quarter = Math.abs(Math.round(turn / (Math.PI / 2))) % 2 === 1;
  const w = px1 - px0;
  const d = py1 - py0;
  return { turn, width: quarter ? d : w, depth: quarter ? w : d, cx: (px0 + px1) / 2, cy: (py0 + py1) / 2 };
}

const lotDims = (l: Lot): { w: number; d: number } => (l.facing === 'e' || l.facing === 'w' ? { w: l.y1 - l.y0, d: l.x1 - l.x0 } : { w: l.x1 - l.x0, d: l.y1 - l.y0 });
/** Lot frame to world: x along the street frontage, +y towards the street. */
export function lotToWorld(l: Lot, x: number, y: number): { x: number; y: number } {
  const a = ROT[l.facing];
  const c = (l.x0 + l.x1) / 2;
  const e = (l.y0 + l.y1) / 2;
  return { x: c + x * Math.cos(a) - y * Math.sin(a), y: e + x * Math.sin(a) + y * Math.cos(a) };
}
const box = (l: Lot, x0: number, y0: number, x1: number, y1: number): Rect => {
  const p = lotToWorld(l, x0, y0);
  const q = lotToWorld(l, x1, y1);
  return { x0: Math.min(p.x, q.x), y0: Math.min(p.y, q.y), x1: Math.max(p.x, q.x), y1: Math.max(p.y, q.y) };
};

/** Where a garage would stand beside this house on this lot, or null if there is no room (needs about 6.3 m beside the house). */
export function garageSite(l: Lot, plan: Plan): GarageSite | null {
  if (l.cls === 'U') return null;
  const { w, d } = lotDims(l);
  const hw = houseSpan(plan).width;
  const free = (w - hw) / 2 + OVERHANG;
  if (free < GW + GAP) return null;
  const side: 1 | -1 = 1;
  const gx = side * (hw / 2 + GAP + GW / 2);
  const front = d / 2 - 0.2;
  const cy = d / 2 - GD / 2 - 0.2;
  const ix0 = gx - GW / 2 + WALL;
  const ix1 = gx + GW / 2 - WALL;
  const iy0 = d / 2 - 0.2 - GD + WALL;
  const slotY = front - 3.7;
  const half = (ix1 - ix0) / 4;
  const heading = -Math.PI / 2 + ROT[l.facing]; // into the garage: away from the street
  const sl = (lx: number): Slot => ({ ...lotToWorld(l, lx, slotY), yaw: heading });
  const door = lotToWorld(l, gx, d / 2 + 1.5);
  const out = lotToWorld(l, gx, d / 2 + 6);
  return {
    side,
    // the collision boxes reach 0.3 m past the lot edge, so there is no blocked strip between the street and the opening
    outer: box(l, gx - GW / 2, d / 2 - GD - 0.2, gx + GW / 2, d / 2 + 0.3),
    inner: box(l, ix0, iy0, ix1, d / 2 + 1.3), // (and a metre of street in front, so a car's tail is never caught on the doorstep)
    slots: [sl(gx - half), sl(gx + half)],
    doorSpot: { x: door.x, y: door.y, yaw: Math.PI / 2 + ROT[l.facing] + Math.PI },
    outSpot: { x: out.x, y: out.y, yaw: Math.PI / 2 + ROT[l.facing] },
    pump: null,
    local: { cx: gx, cy },
  };
}

/** The same site with the fuel pump placed between the two cars (only for a garage with a pump). */
export function withPump(l: Lot, s: GarageSite): GarageSite {
  const { d } = lotDims(l);
  return { ...s, pump: lotToWorld(l, s.local.cx, d / 2 - 0.2 - 3.7) };
}

const inRect = (r: Rect, x: number, y: number, pad = 0): boolean => x > r.x0 - pad && x < r.x1 + pad && y > r.y0 - pad && y < r.y1 + pad;

/** The garages standing in town, for collision: the building blocks you, its inside is open only while the door is up. */
export interface GarageBlock {
  outer: Rect;
  inner: Rect;
  open: boolean;
}
let BLOCKS: GarageBlock[] = [];
export const setGarageBlocks = (list: GarageBlock[]): void => {
  BLOCKS = list;
};
/** true = blocked, false = clear, null = not a garage's business. */
export function garageBlocks(x: number, y: number, pad: number): boolean | null {
  for (const g of BLOCKS) {
    if (g.open && inRect(g.inner, x, y, -0.02)) return false;
    if (inRect(g.outer, x, y, pad)) return true;
  }
  return null;
}

/** Which of the two slots a car is lined up with and slow enough to be parked in (or -1). */
export function slotFor(s: GarageSite, x: number, y: number, yaw: number, v: number): number {
  if (Math.abs(v) > 3.2) return -1;
  for (let i = 0; i < 2; i++) {
    const sl = s.slots[i];
    if (Math.hypot(x - sl.x, y - sl.y) > 1.3) continue;
    let da = Math.abs(((yaw - sl.yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI);
    da = Math.min(da, Math.PI);
    if (da < 0.65) return i;
  }
  return -1;
}

/** The garage walls and roof (the door is separate, since it moves). Built in the lot's frame, so it is added to the house mesh. */
export function addGarage(b: MeshBuilder, l: Lot, s: GarageSite, kind: 1 | 2): void {
  const { d } = lotDims(l);
  const c = mat4Multiply(mat4Translation((l.x0 + l.x1) / 2, (l.y0 + l.y1) / 2, 0), mat4RotationZ(ROT[l.facing]));
  b.setTransform(c);
  const gx = s.local.cx;
  const cy = s.local.cy;
  const H = 2.9;
  const wall = hex(0xd5d0c4);
  const trim = hex(0x6f6a60);
  b.box(gx, cy, 0.04, GW, GD, 0.08, hex(0x8a8880)); // floor
  b.box(gx - GW / 2 + WALL / 2, cy, H / 2, WALL, GD, H, wall); // side walls
  b.box(gx + GW / 2 - WALL / 2, cy, H / 2, WALL, GD, H, wall);
  b.box(gx, cy - GD / 2 + WALL / 2, H / 2, GW, WALL, H, wall); // back wall
  b.box(gx, cy, H + 0.12, GW + 0.5, GD + 0.5, 0.24, trim); // flat roof with an overhang
  b.box(gx, d / 2 - 0.2 - 0.15, H - 0.2, GW - 2 * WALL, 0.3, 0.4, wall); // lintel above the opening
  for (let i = 0; i < 2; i++) b.box(gx - GW / 2 + WALL + 0.6 + i * (GW - 2 * WALL - 1.2), cy - GD / 2 + WALL + 0.02, 2.0, 0.5, 0.04, 0.35, hex(0x9fc4d8)); // little back windows
  if (kind === 2) {
    // the pump between the two cars, with a hose and a sign
    const py = d / 2 - 0.2 - 3.7;
    b.box(gx, py, 0.8, 0.5, 0.5, 1.6, hex(0xc8321e));
    b.box(gx, py - 0.26, 1.25, 0.34, 0.04, 0.3, hex(0x222a30));
    b.box(gx + 0.28, py, 0.9, 0.06, 0.06, 0.9, hex(0x222222));
    b.box(gx, cy - GD / 2 + WALL + 0.05, 2.45, 2.0, 0.05, 0.4, hex(0xd8a62a));
  }
  b.setTransform(null);
}

/** The door: down it covers the opening, up it lies flat under the roof edge. */
export function garageDoorMesh(l: Lot, s: GarageSite, open: boolean): MeshData {
  const b = new MeshBuilder();
  const { d } = lotDims(l);
  const c = mat4Multiply(mat4Translation((l.x0 + l.x1) / 2, (l.y0 + l.y1) / 2, 0), mat4RotationZ(ROT[l.facing]));
  b.setTransform(c);
  const gx = s.local.cx;
  const wdt = GW - 2 * WALL;
  const y = d / 2 - 0.2 - 0.06;
  if (!open) {
    b.box(gx, y, 1.25, wdt, 0.1, 2.5, hex(0xe6e2d6));
    for (let k = 0; k < 4; k++) b.box(gx, y + 0.06, 0.45 + k * 0.62, wdt - 0.1, 0.03, 0.05, hex(0xb9b4a8)); // panel lines
    b.box(gx + wdt / 2 - 0.5, y + 0.07, 1.1, 0.25, 0.05, 0.08, hex(0x444444)); // handle
  } else {
    b.box(gx, y - 0.7, 2.55, wdt, 1.4, 0.08, hex(0xe6e2d6));
  }
  b.setTransform(null);
  return b.build();
}

// What a car looks like: a body, a cabin, wheels and lights built from boxes, shaped a little by the body style. The mesh sits at the
// origin facing +x (nose forward), so the game moves it with a yaw and a position.
import { MeshBuilder, hex, type MeshData } from '../engine/mesh';
import type { Body } from './cars';

interface Shape {
  len: number;
  wid: number;
  body: number;
  cab: number;
  cabLen: number;
  cabX: number;
  lift: number;
}
const SHAPES: Record<Body, Shape> = {
  hatch: { len: 3.7, wid: 1.7, body: 0.7, cab: 0.6, cabLen: 2.2, cabX: -0.1, lift: 0.3 },
  sedan: { len: 4.5, wid: 1.8, body: 0.7, cab: 0.55, cabLen: 2.3, cabX: -0.15, lift: 0.3 },
  suv: { len: 4.6, wid: 1.95, body: 0.95, cab: 0.7, cabLen: 3.0, cabX: -0.2, lift: 0.45 },
  pickup: { len: 5.2, wid: 1.95, body: 0.95, cab: 0.7, cabLen: 1.7, cabX: 0.6, lift: 0.45 },
  coupe: { len: 4.4, wid: 1.8, body: 0.62, cab: 0.5, cabLen: 1.9, cabX: -0.25, lift: 0.22 },
  sports: { len: 4.3, wid: 1.9, body: 0.55, cab: 0.45, cabLen: 1.7, cabX: -0.2, lift: 0.15 },
  super: { len: 4.5, wid: 2.0, body: 0.5, cab: 0.4, cabLen: 1.6, cabX: -0.3, lift: 0.12 },
};
export const carLength = (body: Body): number => SHAPES[body].len;

export function carMesh(body: Body, color: number): MeshData {
  const s = SHAPES[body];
  const b = new MeshBuilder();
  const paint = hex(color);
  const dark = hex(0x15181c);
  const glass = hex(0x6f93a8);
  b.box(0, 0, s.lift + s.body / 2 + 0.15, s.len, s.wid, s.body, paint);
  b.box(s.cabX, 0, s.lift + s.body + 0.15 + s.cab / 2, s.cabLen, s.wid - 0.2, s.cab, glass);
  b.box(s.cabX, 0, s.lift + s.body + 0.15 + s.cab + 0.04, s.cabLen + 0.1, s.wid - 0.1, 0.08, paint); // roof
  if (body === 'pickup') b.box(-s.len / 2 + 1.1, 0, s.lift + s.body + 0.3, 2.0, s.wid - 0.1, 0.3, paint); // the load bed rim
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) b.box(sx * s.len * 0.32, sy * (s.wid / 2 - 0.05), 0.33, 0.7, 0.28, 0.66, dark); // wheels
  for (const sy of [-1, 1]) {
    b.box(s.len / 2 + 0.01, sy * (s.wid / 2 - 0.3), s.lift + s.body * 0.7, 0.05, 0.35, 0.16, hex(0xfff2b0)); // headlights
    b.box(-s.len / 2 - 0.01, sy * (s.wid / 2 - 0.3), s.lift + s.body * 0.7, 0.05, 0.35, 0.16, hex(0xc4262e)); // tail lights
  }
  if (body === 'sports' || body === 'super') b.box(-s.len / 2 + 0.2, 0, s.lift + s.body + 0.45, 0.5, s.wid - 0.3, 0.07, dark); // spoiler
  return b.build();
}

// A boxer you can see: bare torso, trunks, bent knees and two arms that always end in gloves. The body is one cached mesh per
// colour; the arms are drawn each frame from the shoulder to wherever the glove is (a guard position, or the punch the
// simulation says is in flight), so the picture matches the hit detection.
import { MeshBuilder, hex, type MeshData } from '../engine/mesh';
import { bladeMatrix } from './view';
import type { Mat4 } from '../engine/mat4';

const SKIN = [0xd9a68a, 0xf0c9a8, 0xa86f4c, 0x7a4a30, 0xe6b894];
const HAIR = [0x2a1d14, 0x5a3a20, 0xc9a24a, 0x111111, 0x8a4a2a];

/** Body in avatar space: feet at z=0, facing +x, +y is the fighter's right. No arms. */
export function buildBoxerBody(trunks: number, id: number): MeshData {
  const skin = hex(SKIN[Math.abs(id) % SKIN.length]);
  const hair = hex(HAIR[Math.abs(id * 5 + 2) % HAIR.length]);
  const b = new MeshBuilder();
  const tr = hex(trunks);
  const white = hex(0xf2f2f2);
  const shoe = hex(0x16171b);
  // legs: lead (left, -y) foot forward, rear foot back, knees a little bent
  b.box(0.22, -0.16, 0.2, 0.2, 0.15, 0.4, skin); // lead shin
  b.box(0.1, -0.16, 0.55, 0.22, 0.16, 0.36, skin); // lead thigh
  b.box(-0.14, 0.16, 0.2, 0.2, 0.15, 0.4, skin); // rear shin
  b.box(-0.04, 0.16, 0.55, 0.22, 0.16, 0.36, skin); // rear thigh
  b.box(0.3, -0.16, 0.04, 0.3, 0.16, 0.08, shoe);
  b.box(-0.08, 0.16, 0.04, 0.3, 0.16, 0.08, shoe);
  // trunks with a white waistband
  b.box(0.03, 0, 0.8, 0.3, 0.46, 0.3, tr);
  b.box(0.03, 0, 0.96, 0.31, 0.47, 0.06, white);
  // torso (turned a little), neck, head
  b.box(0.06, 0, 1.25, 0.26, 0.44, 0.58, skin);
  b.box(0.1, 0, 1.2, 0.04, 0.3, 0.08, hex(0xc89480)); // belly shading
  b.box(0.12, 0, 1.6, 0.1, 0.12, 0.1, skin);
  b.box(0.16, 0, 1.74, 0.23, 0.22, 0.25, skin);
  b.box(0.15, 0, 1.87, 0.25, 0.24, 0.07, hair);
  b.box(0.29, 0, 1.69, 0.02, 0.1, 0.05, hex(0xa86a5a)); // mouth guard line
  return b.build();
}

/** A unit bone along +x (1 long, ~0.1 thick). */
export function buildBone(color: number): MeshData {
  const b = new MeshBuilder();
  b.box(0.5, 0, 0, 1, 0.1, 0.1, hex(color));
  return b.build();
}

/** A glove along +x: the fist first, a white cuff behind it. Length ~0.34. */
export function buildGlove(color: number): MeshData {
  const b = new MeshBuilder();
  b.box(0.2, 0, 0, 0.3, 0.27, 0.27, hex(color));
  b.box(0.04, 0, 0, 0.12, 0.2, 0.2, hex(0xf2f2f2));
  b.box(0.3, 0, 0.1, 0.1, 0.2, 0.06, hex(0xffffff)); // thumb highlight
  return b.build();
}

export type V = [number, number, number];

export interface BoxerFrame {
  x: number;
  y: number;
  z: number;
  yaw: number; // arena yaw: forward = (sin yaw, cos yaw)
  act: string;
  /** From the snapshot: the glove hand and tip while a punch is in flight. */
  bl: number[];
  down: boolean;
  t: number; // seconds, for the idle bob
  moving: number; // 0..1
  hurt: number; // 0..1 lean back
  blocking: boolean;
}

export interface Bone {
  a: V;
  b: V;
}
export interface ArmPose {
  upper: Bone;
  fore: Bone;
  glove: Bone; // direction the fist points: from the wrist forward
}

const add = (p: V, q: V, k = 1): V => [p[0] + q[0] * k, p[1] + q[1] * k, p[2] + q[2] * k];
const sub = (p: V, q: V): V => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const len = (p: V) => Math.hypot(p[0], p[1], p[2]);
const norm = (p: V): V => {
  const l = len(p) || 1;
  return [p[0] / l, p[1] / l, p[2] / l];
};

/** World point from a point in the fighter's frame: forward, right, up. */
export function toWorld(f: { x: number; y: number; z: number; yaw: number }, fwd: number, right: number, up: number): V {
  const fx = Math.sin(f.yaw);
  const fy = Math.cos(f.yaw);
  const rx = -Math.cos(f.yaw);
  const ry = Math.sin(f.yaw);
  return [f.x + fx * fwd + rx * right, f.y + fy * fwd + ry * right, f.z + up];
}

/** Where each arm is this frame. side: -1 = lead (left) arm, +1 = rear (right) arm. */
export function armPose(f: BoxerFrame, side: -1 | 1): ArmPose {
  const crouch = f.hurt * 0.1;
  const shoulder = toWorld(f, 0.06, side * 0.27, 1.45 - crouch);
  let hand: V;
  let outward = 0.1;
  const bl = f.bl;
  const punching = f.act === 'attack' && bl.length === 6;
  // which hand is throwing? the one on the side the glove starts from
  let punchSide: -1 | 1 = 1;
  if (punching) {
    const rx = -Math.cos(f.yaw);
    const ry = Math.sin(f.yaw);
    punchSide = (bl[0] - f.x) * rx + (bl[1] - f.y) * ry >= 0 ? 1 : -1;
  }
  if (punching && side === punchSide) {
    // the fist is at the tip of the swing; the arm reaches from the shoulder (clamped to an arm's length)
    const tip: V = [bl[3], bl[4], bl[5]];
    const d = sub(tip, shoulder);
    const L = len(d);
    const max = 0.98;
    hand = L > max ? add(shoulder, norm(d), max) : tip;
    outward = Math.max(0.02, 0.16 * (1 - L / max));
  } else if (f.blocking || f.act === 'block') {
    hand = toWorld(f, 0.3, side * 0.1, 1.66);
    outward = 0.06;
  } else if (f.act === 'stagger' && !f.down) {
    hand = toWorld(f, 0.12 - f.hurt * 0.1, side * 0.36, 1.15);
    outward = 0.15;
  } else if (f.act === 'dodge') {
    hand = toWorld(f, 0.3, side * 0.2, 1.4);
    outward = 0.12;
  } else {
    // guard: lead glove forward by the chin, rear glove tucked beside the jaw, a little bob
    const bob = Math.sin(f.t * (3 + f.moving * 5) + side) * 0.025;
    hand = side === -1 ? toWorld(f, 0.5, -0.14, 1.56 + bob) : toWorld(f, 0.32, 0.17, 1.5 - bob);
  }
  const mid: V = [(shoulder[0] + hand[0]) / 2, (shoulder[1] + hand[1]) / 2, (shoulder[2] + hand[2]) / 2];
  // elbow: out to the side and down from the middle of the arm
  const elbow = add(add(mid, toWorld({ x: 0, y: 0, z: 0, yaw: f.yaw }, 0, side * outward, 0)), [0, 0, -0.12 - outward * 0.5]);
  const dir = norm(sub(hand, elbow));
  return { upper: { a: shoulder, b: elbow }, fore: { a: elbow, b: hand }, glove: { a: add(hand, dir, -0.1), b: add(hand, dir, 0.24) } };
}

/** Matrix for a unit bone (1 long along +x) from a to b. */
export const boneMatrix = (bn: Bone): Mat4 => bladeMatrix(bn.a, bn.b);

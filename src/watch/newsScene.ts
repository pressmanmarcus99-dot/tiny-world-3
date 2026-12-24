// The news studio: a desk, two anchors, a glowing backdrop with screens. Static geometry; the anchors are drawn by the caller.
import { MeshBuilder, hex, type MeshData } from '../engine/mesh';
import type { Show } from './news';

const PALETTE: Record<Show['id'], { wall: number; glow: number; floor: number }> = {
  morning: { wall: 0x3a6fa8, glow: 0xffc86b, floor: 0x9aa4b2 },
  midday: { wall: 0x2c8c8a, glow: 0xfff2b0, floor: 0xaab2bd },
  evening: { wall: 0x5a2f6e, glow: 0xff7a59, floor: 0x7d7690 },
  late: { wall: 0x12233f, glow: 0x6fb7ff, floor: 0x4a5266 },
  overnight: { wall: 0x1a1a22, glow: 0x9aa0ff, floor: 0x3a3a46 },
};
export const ANCHOR_SPOTS: Array<{ x: number; y: number; yaw: number }> = [
  { x: -0.9, y: 2.2, yaw: -Math.PI / 2 },
  { x: 0.9, y: 2.2, yaw: -Math.PI / 2 },
];
/** The camera sits at -y looking toward +y; the desk is nearest, the anchors stand behind it facing the camera. */
export function buildStudio(show: Show['id']): MeshData {
  const p = PALETTE[show];
  const b = new MeshBuilder();
  b.box(0, 4, -0.05, 16, 14, 0.1, hex(p.floor));
  b.box(0, 7.5, 2.5, 16, 0.2, 5, hex(p.wall)); // back wall
  b.box(0, 7.3, 2.6, 9, 0.1, 2.6, hex(p.glow)); // backdrop glow panel
  b.box(0, 7.2, 2.6, 8.6, 0.08, 2.3, hex(p.wall));
  for (let i = -3; i <= 3; i++) b.box(i * 1.2, 7.15, 2.6, 0.9, 0.06, 1.9, hex(i % 2 ? p.glow : 0xffffff)); // screen strips
  b.box(-5.2, 7.1, 2.4, 1.8, 0.1, 1.2, hex(0x0b1020)); // side monitors
  b.box(5.2, 7.1, 2.4, 1.8, 0.1, 1.2, hex(0x0b1020));
  b.box(-5.2, 7.05, 2.4, 1.6, 0.06, 1.0, hex(p.glow));
  b.box(5.2, 7.05, 2.4, 1.6, 0.06, 1.0, hex(0x6fe0a0));
  // the desk
  b.box(0, 1.2, 0.55, 3.6, 0.9, 1.1, hex(0x20242c));
  b.box(0, 0.75, 0.58, 3.7, 0.12, 1.16, hex(p.glow)); // glowing front edge
  b.box(0, 1.2, 1.12, 3.8, 1.0, 0.07, hex(0xf2f2f2));
  b.box(-0.9, 1.2, 1.2, 0.5, 0.3, 0.02, hex(0x101010)); // papers / tablets
  b.box(0.9, 1.2, 1.2, 0.5, 0.3, 0.02, hex(0x101010));
  // studio lights
  for (let i = -2; i <= 2; i++) b.box(i * 2.2, 3, 4.6, 0.6, 0.6, 0.3, hex(0xfff8e0));
  return b.build();
}

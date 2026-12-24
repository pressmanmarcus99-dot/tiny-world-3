// The postcard view behind the travel panels: a simple skyline for each kind of city, and moving countryside for the journey itself.
// Built from boxes with a seeded random, so a city always looks the same.
import { MeshBuilder, hex, type MeshData } from '../engine/mesh';
import type { City } from './geo';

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
const GROUND: Record<City['look'], number> = { harbor: 0x7a8a6a, mountain: 0x5f7f55, desert: 0xd2b277, snow: 0xe6eaf0, tropic: 0x7fb069, plain: 0x7d9a62 };
const WALLS: Record<City['look'], number[]> = {
  harbor: [0xd8cdb8, 0xc08a6a, 0xa8b4bc, 0xe6dccb],
  mountain: [0x9a6a4a, 0xb08a5a, 0x8a5a3a, 0xd0b890],
  desert: [0xe6c890, 0xd8a870, 0xf0dcb0, 0xc89a60],
  snow: [0xc84a3a, 0x3a6a9a, 0xe0c060, 0xf0f0f0],
  tropic: [0xf0d070, 0x40a8a0, 0xf08a6a, 0xf4f0e0],
  plain: [0xc8a888, 0xb8b0a0, 0xd8c8a8, 0x9a8a7a],
};
const hashOf = (s: string): number => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

export function skyline(c: City, minRad = 16): MeshData {
  const r = rng(hashOf(c.id));
  const b = new MeshBuilder();
  b.box(0, 0, -0.5, 600, 600, 1, hex(GROUND[c.look]));
  if (c.coastal) b.box(0, -170, -0.35, 600, 240, 0.9, hex(c.look === 'snow' ? 0x6a8aa8 : 0x2f7fb0)); // the sea, to the south
  const pal = WALLS[c.look];
  const big = 0.6 + c.tier * 0.5;
  for (let i = 0; i < 90; i++) {
    const ang = r() * Math.PI * 2;
    const rad = minRad + r() * 95;
    const x = Math.cos(ang) * rad;
    const y = Math.sin(ang) * rad;
    if (c.coastal && y < -50) continue;
    const w = 5 + r() * 9;
    const h = (3 + r() * 14) * big * (1.4 - rad / 150);
    b.box(x, y, h / 2, w, 5 + r() * 9, h, hex(pal[Math.floor(r() * pal.length)]));
    if (c.look === 'snow') b.box(x, y, h + 0.3, w + 0.4, 5.4, 0.6, hex(0xffffff));
  }
  if (c.look === 'mountain' || c.look === 'snow') {
    for (let i = 0; i < 7; i++) {
      const x = -140 + i * 46 + r() * 20;
      for (let k = 0; k < 5; k++) b.box(x, 170 + r() * 15, 8 + k * 9, 70 - k * 13, 60 - k * 11, 18, hex(k > 2 ? 0xf2f4f8 : 0x6f7f78));
    }
  }
  if (c.look === 'tropic') for (let i = 0; i < 24; i++) {
    const x = (r() - 0.5) * 120;
    const y = -40 + r() * 50;
    b.box(x, y, 3, 0.5, 0.5, 6, hex(0x7a5a3a));
    b.box(x, y, 6.4, 5, 5, 0.7, hex(0x3f9a4a));
  }
  return b.build();
}

/** Countryside for the window of a train, a ferry or a plane: ground, posts and little hills along the route (repeats every `LOOP` m). */
export const LOOP = 120;
export function route(mode: 'train' | 'boat' | 'plane'): MeshData {
  const r = rng(mode.length * 977);
  const b = new MeshBuilder();
  const sea = mode === 'boat';
  b.box(0, 0, -0.5, LOOP * 3, 400, 1, hex(sea ? 0x2f7fb0 : mode === 'plane' ? 0x5f7f55 : 0x7d9a62));
  if (mode === 'train') {
    b.box(0, 0, 0.05, LOOP * 3, 3, 0.1, hex(0x555049));
    for (const y of [-0.7, 0.7]) b.box(0, y, 0.15, LOOP * 3, 0.1, 0.1, hex(0xaaaaaa));
  }
  for (let x = -LOOP * 1.5; x < LOOP * 1.5; x += mode === 'train' ? 12 : 40) {
    if (mode === 'train') b.box(x, 3.5, 3, 0.2, 0.2, 6, hex(0x5a5048));
    const y = (r() < 0.5 ? -1 : 1) * (12 + r() * 60);
    if (sea) b.box(x, y, 0.6, 3 + r() * 4, 2, 1.2, hex(0xe8e8f0));
    else b.box(x, y, 1.5 + r() * 3, 8 + r() * 14, 8 + r() * 14, 3 + r() * 6, hex(mode === 'plane' ? 0x6f8a62 : 0x4f7f4a));
  }
  return b.build();
}

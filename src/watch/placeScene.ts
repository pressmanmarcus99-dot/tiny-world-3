// Draws the inside of a building: the room (walls, floor, windows), its furniture and equipment from the layout, and the little props
// (plates, cups, bags) that staff carry and set down. All boxes and a few round things; the same builders dress every place in
// its own colours.
import { MeshBuilder, hex, type MeshData, type RGB } from '../engine/mesh';
import type { Arch, Prop } from './places';
import type { Box, Layout, Seat } from './placeLayout';

const shade = (c: number, k: number): RGB => {
  const r = hex(c);
  return [Math.min(1, r[0] * k), Math.min(1, r[1] * k), Math.min(1, r[2] * k)];
};
const WALL_H = 3.3;

/** The whole static room. */
export function buildRoom(a: Arch, l: Layout): MeshData {
  const b = new MeshBuilder();
  const { w, d } = l;
  const gap = 1.1;
  // floor: two-tone tiles (a quick-service or service floor) or boards
  const f0 = hex(a.floor);
  const f1 = shade(a.floor, 0.86);
  const wood = a.flow === 'sitdown' || a.id === 'books' || a.id === 'library';
  for (let j = 0; j < Math.ceil(d); j++) {
    for (let i = 0; i < Math.ceil(w); i++) {
      const sx = Math.min(1, w - i);
      const sy = Math.min(1, d - j);
      b.box(i + sx / 2, j + sy / 2, -0.025, sx, sy - (wood ? 0.02 : 0), 0.05, wood ? (j % 2 ? f0 : f1) : (i + j) % 2 ? f0 : f1);
    }
  }
  // the entry mat and the pavement just outside the door
  b.box(w / 2, 0.7, 0.012, 2.0, 1.1, 0.02, shade(a.accent, 0.7));
  b.box(w / 2, -1.5, -0.04, 8, 3, 0.06, hex(0x8a8a86));
  // walls
  const wallColor = hex(a.wall);
  const trim = shade(a.wall, 0.78);
  const T = 0.2;
  const wall = (cx: number, cy: number, sx: number, sy: number): void => {
    b.box(cx, cy, WALL_H / 2, sx, sy, WALL_H, wallColor);
  };
  wall(w / 2, d + T / 2, w + 2 * T, T); // north
  wall(-T / 2, d / 2, T, d + 2 * T); // west
  wall(w + T / 2, d / 2, T, d + 2 * T); // east
  wall((w / 2 - gap) / 2 - T / 2, -T / 2, w / 2 - gap + T, T); // south, left of the door
  wall(w - (w / 2 - gap) / 2 + T / 2, -T / 2, w / 2 - gap + T, T);
  b.box(w / 2, -T / 2, (WALL_H + 2.5) / 2, gap * 2, T, WALL_H - 2.5, wallColor); // lintel over the door
  b.box(w / 2 - gap - 0.05, -T / 2, 1.25, 0.1, T + 0.04, 2.5, hex(0x5a4a3a));
  b.box(w / 2 + gap + 0.05, -T / 2, 1.25, 0.1, T + 0.04, 2.5, hex(0x5a4a3a));
  // an accent band round the walls and skirting
  const acc = hex(a.accent);
  for (const [cx, cy, sx, sy] of [[w / 2, d - 0.01, w, 0.04], [0.01, d / 2, 0.04, d], [w - 0.01, d / 2, 0.04, d]] as Array<[number, number, number, number]>) {
    b.box(cx, cy, 1.15, sx, sy, 0.22, acc);
    b.box(cx, cy, 0.08, sx, sy + 0.02, 0.16, trim);
  }
  for (const sx of [-1, 1]) b.box(w / 2 + sx * (gap + 2.0), 0.02, 1.15, 2.4, 0.04, 0.22, acc);
  // windows beside the door: glass in the street wall
  for (const sx of [-1, 1]) {
    const x = w / 2 + sx * (gap + 2.4);
    b.box(x, 0.0, 1.7, 2.2, 0.06, 1.2, hex(0xa8d4e8));
    b.box(x, 0.02, 1.7, 0.05, 0.06, 1.2, hex(0xdddddd));
    b.box(x, 0.03, 2.35, 2.3, 0.08, 0.08, hex(0xdddddd));
    b.box(x, 0.03, 1.1, 2.3, 0.08, 0.08, hex(0xdddddd));
  }
  // ceiling lamps (no ceiling, so the camera can look down)
  for (let i = 0; i < Math.max(2, Math.floor(w / 4)); i++) for (let j = 0; j < Math.max(2, Math.floor(d / 4)); j++) {
    const x = ((i + 0.5) * w) / Math.max(2, Math.floor(w / 4));
    const y = ((j + 0.5) * d) / Math.max(2, Math.floor(d / 4));
    b.box(x, y, WALL_H - 0.12, 1.1, 0.35, 0.05, hex(0xfff6d8));
    b.box(x, y, WALL_H - 0.04, 0.04, 0.04, 0.2, hex(0x333333));
  }
  for (const bx of l.boxes) drawBox(b, a, l, bx);
  for (const t of l.tables) for (const s of t.seats) chair(b, s, 0x8a5a38);
  return b.build();
}

function chair(b: MeshBuilder, s: Seat | { x: number; y: number; yaw: number }, color: number): void {
  const c = hex(color);
  b.box(s.x, s.y, 0.43, 0.42, 0.42, 0.06, c);
  for (const [dx, dy] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) b.box(s.x + dx, s.y + dy, 0.2, 0.04, 0.04, 0.4, c);
  // the back is behind the seat, away from the table (the person faces `yaw`)
  const bx = s.x - Math.cos(s.yaw) * 0.2;
  const by = s.y - Math.sin(s.yaw) * 0.2;
  const horizontal = Math.abs(Math.cos(s.yaw)) < 0.5;
  b.box(bx, by, 0.72, horizontal ? 0.42 : 0.05, horizontal ? 0.05 : 0.42, 0.5, c);
}

function drawBox(b: MeshBuilder, a: Arch, l: Layout, bx: Box): void {
  const z = (bx.z ?? 0) + bx.h / 2;
  const col = hex(bx.color);
  const tag = bx.tag ?? '';
  const std = (): void => void b.box(bx.x, bx.y, z, bx.w, bx.d, bx.h, col);
  if (tag.startsWith('station:')) {
    std();
    const [, kind, i] = tag.split(':');
    station(b, kind, Number(i), bx);
    return;
  }
  switch (tag) {
    case 'table': {
      b.box(bx.x, bx.y, 0.74, bx.w, bx.d, 0.05, col);
      b.box(bx.x, bx.y, 0.36, 0.08, 0.08, 0.72, hex(0x555555));
      b.box(bx.x, bx.y, 0.3, 0.5, 0.5, 0.04, hex(0x555555));
      return;
    }
    case 'diningtable': {
      b.box(bx.x, bx.y, 0.74, bx.w, bx.d, 0.05, col);
      b.box(bx.x, bx.y, 0.745, bx.w + 0.08, bx.d + 0.08, 0.02, shade(a.accent, 1.0));
      b.box(bx.x, bx.y, 0.36, 0.1, 0.1, 0.72, hex(0x4a3020));
      b.box(bx.x, bx.y, 0.3, 0.6, 0.6, 0.04, hex(0x4a3020));
      b.box(bx.x, bx.y, 0.86, 0.05, 0.05, 0.18, hex(0xf8f0d0)); // candle
      return;
    }
    case 'plant': {
      b.box(bx.x, bx.y, 0.25, 0.4, 0.4, 0.5, hex(0x8a5a3a));
      b.ellipsoid([bx.x, bx.y, 0.8], 0.35, 0.35, 0.4, 8, 6, () => hex(0x3a8a3a));
      return;
    }
    case 'shelf': {
      b.box(bx.x, bx.y, bx.h / 2, bx.w, bx.d, bx.h, col);
      const lv = Math.max(3, Math.floor(bx.h / 0.45));
      const horiz = bx.w >= bx.d;
      for (let i = 1; i <= lv; i++) {
        const zz = (bx.h * i) / (lv + 1);
        b.box(bx.x, bx.y, zz, horiz ? bx.w + 0.02 : bx.w + 0.04, horiz ? bx.d + 0.04 : bx.d + 0.02, 0.04, shade(bx.color, 1.25));
        // rows of stock in the shop's colours
        const len = horiz ? bx.w : bx.d;
        for (let k = 0; k < Math.floor(len / 0.32); k++) {
          const c = [a.accent, 0xe8e0d0, 0xc87a3a, 0x4a7ab0, 0x8a4a6a][(k + i) % 5];
          const px = horiz ? bx.x - len / 2 + 0.2 + k * 0.32 : bx.x;
          const py = horiz ? bx.y : bx.y - len / 2 + 0.2 + k * 0.32;
          b.box(px, py, zz + 0.13, 0.2, 0.2, 0.2, hex(c));
        }
      }
      return;
    }
    case 'bookshelf': {
      b.box(bx.x, bx.y, bx.h / 2, bx.w, bx.d, bx.h, hex(0x5a3a22));
      const horiz = bx.w >= bx.d;
      for (let i = 0; i < 5; i++) {
        const zz = 0.2 + i * 0.38;
        const len = horiz ? bx.w : bx.d;
        for (let k = 0; k < Math.floor(len / 0.18); k++) {
          const c = [0x8a2a2a, 0x2a5a8a, 0x3a7a3a, 0xc8a050, 0x6a4a8a, 0xd8d0c0][(k * 7 + i * 3) % 6];
          b.box(horiz ? bx.x - len / 2 + 0.12 + k * 0.18 : bx.x, horiz ? bx.y : bx.y - len / 2 + 0.12 + k * 0.18, zz + 0.16, horiz ? 0.13 : bx.d * 0.7, horiz ? bx.d * 0.7 : 0.13, 0.28 + (k % 3) * 0.04, hex(c));
        }
      }
      return;
    }
    case 'goods': {
      prop(b, 'item', bx.color, bx.x, bx.y, bx.z ?? 1.0, 1.4);
      return;
    }
    case 'counter':
    case 'pass':
      std();
      b.box(bx.x, bx.y + bx.d / 2 - 0.02, bx.h * 0.5, bx.w - 0.04, 0.04, bx.h - 0.1, shade(bx.color, 1.2));
      return;
    case 'countertop':
      std();
      return;
    case 'register': {
      std();
      b.box(bx.x, bx.y, 1.25, 0.3, 0.04, 0.22, hex(0x40e090));
      return;
    }
    case 'hoststand': {
      std();
      b.box(bx.x, bx.y + 0.05, 1.12, 0.5, 0.35, 0.04, hex(0xf0e8c8));
      b.box(bx.x + 0.3, bx.y, 1.2, 0.12, 0.12, 0.3, hex(0xe0c060));
      return;
    }
    case 'bench': {
      b.box(bx.x, bx.y, 0.45 / 2, bx.w, bx.d, 0.45, col);
      b.box(bx.x - (bx.w < bx.d ? bx.w / 2 : 0), bx.y - (bx.w < bx.d ? 0 : bx.d / 2), 0.7, bx.w < bx.d ? 0.08 : bx.w, bx.w < bx.d ? bx.d : 0.08, 0.5, col);
      return;
    }
    case 'menuboard': {
      b.box(bx.x, bx.y, 2.0, bx.w, 0.06, 0.9, hex(0x1e2a26));
      for (let i = 0; i < a.offers.length; i++) {
        b.box(bx.x - bx.w / 2 + 1.4 + i * ((bx.w - 2) / Math.max(1, a.offers.length)), bx.y - 0.04, 2.15, 0.9, 0.02, 0.07, hex(0xf0f0e8));
        b.box(bx.x - bx.w / 2 + 1.4 + i * ((bx.w - 2) / Math.max(1, a.offers.length)), bx.y - 0.04, 1.9, 0.45, 0.02, 0.06, hex(a.offers[i].col));
      }
      return;
    }
    case 'logo': {
      b.box(bx.x, bx.y, 2.0, bx.w, 0.06, 0.9, col);
      b.box(bx.x, bx.y - 0.04, 2.0, bx.w * 0.4, 0.02, 0.18, hex(0xffffff));
      return;
    }
    case 'glass':
    case 'rope':
    case 'mirror':
      b.box(bx.x, bx.y, z, bx.w, bx.d, bx.h, col);
      return;
    case 'barberchair': {
      b.box(bx.x, bx.y, 0.3, 0.9, 0.9, 0.12, hex(0x202028));
      b.box(bx.x, bx.y, 0.55, 0.7, 0.7, 0.1, hex(0xb03030));
      b.box(bx.x - 0.4, bx.y, 0.95, 0.12, 0.7, 0.8, hex(0xb03030));
      b.box(bx.x, bx.y, 0.15, 0.12, 0.12, 0.3, hex(0x999999));
      return;
    }
    case 'treadmill': {
      b.box(bx.x, bx.y, 0.18, bx.w, bx.d, 0.36, hex(0x303038));
      b.box(bx.x, bx.y, 0.37, bx.w * 0.8, bx.d * 0.95, 0.02, hex(0x101014));
      b.box(bx.x, bx.y + bx.d / 2, 1.2, 0.8, 0.1, 0.6, hex(0x303038));
      b.box(bx.x, bx.y + bx.d / 2 - 0.06, 1.3, 0.5, 0.02, 0.25, hex(0x30e0a0));
      return;
    }
    case 'weightbench': {
      b.box(bx.x, bx.y, 0.25, bx.w, bx.d, 0.5, col);
      b.box(bx.x, bx.y + 0.1, 1.0, bx.w * 0.9, 0.06, 0.06, hex(0xb0b0b8));
      for (const s of [-1, 1]) b.box(bx.x + s * bx.w * 0.42, bx.y + 0.1, 1.0, 0.1, 0.34, 0.34, hex(0x222222));
      return;
    }
    case 'washer': {
      b.box(bx.x, bx.y, bx.h / 2, bx.w, bx.d, bx.h, col);
      b.box(bx.x, bx.y - bx.d / 2 - 0.015, 0.6, 0.62, 0.03, 0.62, hex(0x4a5a6a));
      b.box(bx.x, bx.y - bx.d / 2 - 0.02, 0.6, 0.5, 0.03, 0.5, hex(0xa8d4e8));
      b.box(bx.x, bx.y - bx.d / 2 - 0.02, 0.95, 0.8, 0.03, 0.1, hex(0x445566));
      return;
    }
    case 'readtable':
    case 'foldtable': {
      b.box(bx.x, bx.y, 0.74, bx.w, bx.d, 0.05, col);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) b.box(bx.x + sx * (bx.w / 2 - 0.1), bx.y + sy * (bx.d / 2 - 0.1), 0.36, 0.06, 0.06, 0.72, hex(0x4a3020));
      return;
    }
    case 'screen': {
      b.box(bx.x, bx.y, z, bx.w, bx.d, bx.h, hex(0xeeeef6));
      return;
    }
    case 'curtain':
      b.box(bx.x, bx.y, 1.3, bx.w, bx.d, 2.6, col);
      b.box(bx.x - 12.4, bx.y, 1.3, bx.w, bx.d, 2.6, col);
      return;
    case 'cinemaseat': {
      b.box(bx.x, bx.y, 0.3, bx.w, bx.d, 0.12, col);
      b.box(bx.x, bx.y + 0.4, 0.65, bx.w, 0.14, 0.7, col);
      return;
    }
    case 'advisordesk': {
      b.box(bx.x, bx.y, 0.38, bx.w, bx.d, 0.76, col);
      return;
    }
    case 'vault': {
      b.cylinderZ(bx.x, bx.y, 0, 1.3, 2.4, 14, col);
      b.cylinderZ(bx.x, bx.y - 0.05, 0.05, 1.0, 2.3, 12, hex(0xb0b0b8));
      return;
    }
    case 'pobox': {
      b.box(bx.x, bx.y, 0.9, bx.w, bx.d, 1.8, col);
      for (let i = 0; i < 12; i++) b.box(bx.x + bx.w / 2 + 0.01, bx.y - 1.7 + i * 0.3, 0.7 + (i % 3) * 0.35, 0.02, 0.24, 0.28, hex(0xd8d8dc));
      return;
    }
    case 'postbox':
      b.box(bx.x, bx.y, bx.h / 2, bx.w, bx.d, bx.h, col);
      b.box(bx.x - 0.31, bx.y, bx.h * 0.7, 0.02, 0.5, 0.06, hex(0x202020));
      return;
    case 'intercom':
      b.box(bx.x, bx.y, 1.4, bx.w, bx.d, 0.9, col);
      for (let i = 0; i < 4; i++) b.box(bx.x - 0.12, bx.y, 1.0 + i * 0.18, 0.02, 0.9, 0.08, hex(0xe0c060));
      return;
    case 'kitchenwall':
      b.box(bx.x, bx.y, WALL_H / 2, bx.w, bx.d, WALL_H, hex(0xe0d8c8));
      return;
    case 'passlamp':
      b.box(bx.x, bx.y, bx.z ?? 1.5, bx.w, 0.18, 0.05, hex(0xffe0a0));
      return;
    default:
      std();
  }
}

/** Cooking equipment drawn on top of a station bench (height 0.95). */
function station(b: MeshBuilder, kind: string, i: number, bx: Box): void {
  const x = bx.x;
  const y = bx.y;
  const top = bx.h;
  const steel = hex(0xc8ccd0);
  const dark = hex(0x2a2a2e);
  switch (kind) {
    case 'grill':
    case 'grillbar':
      b.box(x, y, top + 0.04, bx.w * 0.8, bx.d * 0.8, 0.08, dark);
      for (let k = 0; k < 5; k++) b.box(x - bx.w * 0.32 + k * bx.w * 0.16, y, top + 0.1, 0.03, bx.d * 0.75, 0.03, hex(0xe05020));
      if (kind === 'grillbar') b.cylinderZ(x, y + 0.1, top, 0.2, 0.9, 8, hex(0xb86a3a));
      b.box(x, y + bx.d / 2 + 0.02, top + 1.3, bx.w * 0.9, 0.5, 0.4, steel); // extractor hood
      return;
    case 'oven':
    case 'bakeoven':
      b.box(x, y, top + 0.7, bx.w * 0.85, bx.d * 0.9, 1.4, hex(0x8a5a3a));
      b.box(x, y - bx.d * 0.46, top + 0.55, bx.w * 0.5, 0.04, 0.5, hex(0xff9030));
      b.box(x, y - bx.d * 0.46, top + 1.2, bx.w * 0.6, 0.05, 0.1, hex(0x444444));
      return;
    case 'espresso':
      b.box(x, y, top + 0.25, 0.9, 0.55, 0.5, steel);
      b.box(x - 0.2, y - 0.3, top + 0.1, 0.08, 0.08, 0.2, dark);
      b.box(x + 0.2, y - 0.3, top + 0.1, 0.08, 0.08, 0.2, dark);
      for (let k = 0; k < 4; k++) b.box(x - 0.9 + k * 0.25, y + 0.1, top + 0.08, 0.14, 0.14, 0.16, hex(0xf0f0ee));
      return;
    case 'wok':
      for (const s of [-1, 1]) {
        b.cylinderZ(x + s * 0.6, y, top, 0.28, 0.12, 10, dark);
        b.box(x + s * 0.6, y, top + 0.02, 0.45, 0.45, 0.02, hex(0xff6020));
      }
      return;
    case 'fryer':
      for (const s of [-1, 1]) {
        b.box(x + s * 0.55, y, top + 0.08, 0.7, 0.6, 0.16, steel);
        b.box(x + s * 0.55, y, top + 0.17, 0.62, 0.52, 0.02, hex(0xe8b030));
      }
      return;
    case 'icebox':
      b.box(x, y - 0.1, top + 0.3, bx.w * 0.85, 0.7, 0.6, hex(0xd8f0f8));
      for (let k = 0; k < 5; k++) b.cylinderZ(x - 0.9 + k * 0.45, y - 0.1, top + 0.55, 0.16, 0.12, 8, hex([0xf0a0c0, 0xf0e0a0, 0xa0d0f0, 0x80d090, 0xc08060][k]));
      return;
    case 'sushi':
      b.box(x, y - 0.1, top + 0.3, bx.w * 0.85, 0.7, 0.6, hex(0xe8f4f8));
      for (let k = 0; k < 6; k++) b.box(x - 1.0 + k * 0.4, y - 0.1, top + 0.62, 0.3, 0.2, 0.08, hex([0xe88060, 0xf0f0e0, 0xd03040, 0xe0a050, 0xe88060, 0xf0f0e0][k]));
      return;
    case 'stove':
    case 'curry':
      for (let k = 0; k < 3; k++) {
        b.cylinderZ(x - 0.9 + k * 0.9, y, top, 0.26, 0.28, 10, steel);
        b.box(x - 0.9 + k * 0.9, y, top + 0.3, 0.5, 0.5, 0.02, kind === 'curry' ? hex(0xd88a2a) : hex(0xc83030));
      }
      return;
    case 'taco':
      b.box(x, y, top + 0.04, bx.w * 0.8, bx.d * 0.8, 0.08, dark);
      for (let k = 0; k < 4; k++) b.box(x - 0.9 + k * 0.6, y + 0.1, top + 0.14, 0.4, 0.3, 0.12, hex([0xe0a030, 0xc03030, 0x60a040, 0xf0e0b0][k]));
      return;
    default:
      b.box(x, y, top + 0.1, bx.w * 0.6, bx.d * 0.6, 0.2, steel);
  }
}

// ------------------------------------------------------------------ small props
export function prop(b: MeshBuilder, kind: Prop, color: number, x: number, y: number, z: number, scale = 1): void {
  const c = hex(color);
  const s = scale;
  switch (kind) {
    case 'cup':
      b.cylinderZ(x, y, z, 0.07 * s, 0.17 * s, 8, c);
      b.cylinderZ(x, y, z + 0.17 * s, 0.075 * s, 0.025 * s, 8, hex(0xf4f4f0));
      return;
    case 'plate':
      b.cylinderZ(x, y, z, 0.15 * s, 0.02 * s, 12, hex(0xf4f0e8));
      b.box(x, y, z + 0.06 * s, 0.17 * s, 0.14 * s, 0.07 * s, c);
      b.box(x + 0.03 * s, y, z + 0.11 * s, 0.1 * s, 0.1 * s, 0.04 * s, shade(color, 1.2));
      return;
    case 'bowl':
      b.cylinderZ(x, y, z, 0.13 * s, 0.09 * s, 10, hex(0xf4f0e8));
      b.cylinderZ(x, y, z + 0.08 * s, 0.115 * s, 0.02 * s, 10, c);
      return;
    case 'box':
      b.box(x, y, z + 0.06 * s, 0.22 * s, 0.18 * s, 0.12 * s, hex(0xe8e0d0));
      b.box(x, y, z + 0.13 * s, 0.2 * s, 0.16 * s, 0.03 * s, c);
      return;
    case 'cone':
      b.cone(x, y, z, 0.06 * s, 0.17 * s, 8, hex(0xe0b070));
      b.ellipsoid([x, y, z + 0.2 * s], 0.075 * s, 0.075 * s, 0.075 * s, 8, 6, () => c);
      return;
    case 'bag':
      b.box(x, y, z + 0.1 * s, 0.14 * s, 0.1 * s, 0.2 * s, hex(0xd8c8a0));
      b.box(x, y, z + 0.21 * s, 0.15 * s, 0.11 * s, 0.03 * s, c);
      return;
    case 'bread':
      b.ellipsoid([x, y, z + 0.06 * s], 0.14 * s, 0.07 * s, 0.06 * s, 8, 6, () => c);
      return;
    default:
      b.box(x, y, z + 0.1 * s, 0.2 * s, 0.14 * s, 0.2 * s, c);
      b.box(x, y, z + 0.21 * s, 0.14 * s, 0.1 * s, 0.03 * s, shade(color, 1.3));
  }
}

/** A single prop as its own mesh at the origin (the client moves it around). */
export function propMesh(kind: Prop, color: number): MeshData {
  const b = new MeshBuilder();
  prop(b, kind, color, 0, 0, 0, 1.2);
  return b.build();
}

/** A tray: the little board the cooks put a finished order on. */
export function trayMesh(): MeshData {
  const b = new MeshBuilder();
  b.box(0, 0, 0.015, 0.7, 0.45, 0.03, hex(0xc8c0b0));
  b.box(0, 0.23, 0.04, 0.7, 0.02, 0.05, hex(0x9a9288));
  return b.build();
}

/** The glowing bits that show the stoves are working (drawn only while something is being cooked). */
export function glowMesh(color: number): MeshData {
  const b = new MeshBuilder();
  b.box(0, 0, 0.05, 0.5, 0.4, 0.1, hex(color));
  return b.build();
}

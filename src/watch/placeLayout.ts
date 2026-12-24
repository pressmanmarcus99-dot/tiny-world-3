// Where everything stands inside a building. Pure geometry (no drawing): room boxes, which of them you cannot walk through, where the
// staff stand, the tables and seats, the counters you talk across. Rooms are local: x east, y north, the street door is in the middle
// of the south wall (y = 0) and you walk in facing north. placeScene.ts draws it and placeMode.ts runs it.
import type { Arch } from './places';

export interface Box {
  x: number;
  y: number;
  w: number;
  d: number;
  h: number;
  z?: number;
  color: number;
  /** Cannot be walked through (default true when taller than 0.3 m). */
  solid?: boolean;
  /** Extra drawing hints for the scene (a stove, a shelf of goods, a mirror ...). */
  tag?: string;
  /** For goods on shelves: which offer index it shows. */
  offer?: number;
}
export interface Pt {
  x: number;
  y: number;
  yaw: number;
}
export interface Seat extends Pt {
  table: number;
}
export interface Table {
  x: number;
  y: number;
  seats: Seat[];
}
export interface Spot {
  id: string;
  kind: 'counter' | 'host' | 'pickup' | 'shelf' | 'service' | 'door' | 'desk' | 'bench';
  x: number;
  y: number;
  label: string;
  /** Offer index for a shelf spot. */
  offer?: number;
}
export interface Layout {
  w: number;
  d: number;
  boxes: Box[];
  tables: Table[];
  /** The person you talk to across the counter (clerk, cashier, teller) and where you stand to talk. */
  clerk: Pt;
  customer: Pt;
  /** Quick counters: where finished orders are put and where you collect them. */
  tray?: Pt;
  pickup?: Pt;
  /** Kitchen: stations where the cooks stand, each facing its stove. */
  cooks: Pt[];
  /** Sit-down: the host's place, the pass where waiters collect dishes, and where a waiter waits. */
  host?: Pt;
  hostCustomer?: Pt;
  pass?: Pt;
  waiterIdle?: Pt;
  bench: Seat[];
  /** Services: where you sit or stand to have it done, and where the person doing it stands. */
  service?: Pt;
  servant?: Pt;
  /** Extra figures standing around (a second clerk, the advisor ...). */
  extras: Pt[];
  spots: Spot[];
  door: Pt;
}

const N = Math.PI / 2;
const S = -Math.PI / 2;
const E = 0;
const W = Math.PI;

const box = (x: number, y: number, w: number, d: number, h: number, color: number, o: Partial<Box> = {}): Box => ({ x, y, w, d, h, color, ...o });

function fourSeats(i: number, x: number, y: number, off = 0.95): Seat[] {
  return [
    { x, y: y - off, yaw: N, table: i },
    { x, y: y + off, yaw: S, table: i },
    { x: x - off, y, yaw: E, table: i },
    { x: x + off, y, yaw: W, table: i },
  ];
}

export function buildLayout(a: Arch): Layout {
  const { w, d } = a;
  const L: Layout = { w, d, boxes: [], tables: [], clerk: { x: w / 2, y: d / 2 + 1.3, yaw: S }, customer: { x: w / 2, y: d / 2 - 1.2, yaw: N }, cooks: [], bench: [], extras: [], spots: [], door: { x: w / 2, y: 0, yaw: N } };
  const wood = 0x6a4a30;
  const corner = (x: number, y: number) => L.boxes.push(box(x, y, 0.5, 0.5, 1.1, 0x3a7a3a, { tag: 'plant' }));
  const counterAt = (cy: number, x0 = 0, x1 = w): void => {
    L.boxes.push(box((x0 + x1) / 2, cy, x1 - x0, 0.9, 1.0, a.counter, { tag: 'counter' }));
    L.boxes.push(box((x0 + x1) / 2, cy, x1 - x0, 1.0, 0.06, 0xe8e4dc, { z: 1.0, solid: false, tag: 'countertop' }));
  };
  const talk = (label: string): void => {
    L.spots.push({ id: 'counter', kind: 'counter', x: L.customer.x, y: L.customer.y, label });
  };

  if (a.flow === 'quick') {
    const cy = Math.round(d * 0.52 * 10) / 10;
    counterAt(cy);
    L.customer = { x: w / 2 - 1.2, y: cy - 1.2, yaw: N };
    L.clerk = { x: w / 2 - 1.2, y: cy + 1.3, yaw: S };
    const px = Math.min(w - 2.6, w / 2 + 2.6);
    L.pickup = { x: px, y: cy - 1.2, yaw: N };
    L.tray = { x: px, y: cy, yaw: 0 };
    // the cooking line against the back wall
    for (let i = 0; i < 3; i++) {
      const x = w * (0.2 + 0.3 * i);
      L.boxes.push(box(x, d - 0.55, 2.6, 0.9, 0.95, 0x8a8f96, { tag: `station:${a.station}:${i}` }));
      L.cooks.push({ x, y: d - 1.6, yaw: N });
    }
    L.boxes.push(box(w / 2, d - 0.08, w - 1.6, 0.06, 1.0, a.accent, { z: 1.9, solid: false, tag: 'menuboard' }));
    for (let i = 0; i < a.tables; i++) {
      const left = i % 2 === 0;
      const x = left ? 1.9 : w - 1.9;
      const y = 1.9 + Math.floor(i / 2) * 1.9;
      L.tables.push({ x, y, seats: [{ x: left ? x + 0.85 : x - 0.85, y, yaw: left ? W : E, table: i }, { x: left ? x - 0.85 : x + 0.85, y, yaw: left ? E : W, table: i }] });
      L.boxes.push(box(x, y, 0.9, 0.9, 0.75, 0xe8e0d0, { tag: 'table' }));
    }
    talk(`talk to the ${a.clerkRole.toLowerCase()}`);
    L.spots.push({ id: 'pickup', kind: 'pickup', x: px, y: cy - 1.2, label: 'collect your order' });
    corner(0.5, 0.5);
    corner(w - 0.5, 0.5);
  } else if (a.flow === 'sitdown') {
    L.host = { x: 3.4, y: 3.1, yaw: S };
    L.hostCustomer = { x: 3.4, y: 1.4, yaw: N };
    L.boxes.push(box(3.4, 2.3, 1.0, 0.6, 1.05, wood, { tag: 'hoststand' }));
    L.spots.push({ id: 'host', kind: 'host', x: 3.4, y: 1.4, label: 'speak to the host' });
    L.bench = [{ x: 1.25, y: 4.6, yaw: E, table: -1 }, { x: 1.25, y: 5.6, yaw: E, table: -1 }];
    L.boxes.push(box(0.75, 5.1, 0.6, 2.1, 0.45, 0x7a3a2a, { tag: 'bench', solid: false }));
    const kitchenY = d - 3.4;
    L.boxes.push(box((4 + w) / 2 + 0.5, kitchenY, w - 4 - 1, 0.5, 1.05, a.counter, { tag: 'pass' }));
    L.boxes.push(box(1, kitchenY, 2, 0.3, 2.4, 0x888078, { tag: 'kitchenwall' }));
    L.boxes.push(box(w / 2 + 1, kitchenY + 0.1, w - 4, 0.06, 1.0, 0xffffff, { z: 1.5, solid: false, tag: 'passlamp' }));
    L.pass = { x: w / 2 + 1, y: kitchenY - 0.9, yaw: N };
    L.waiterIdle = { x: w / 2 + 1, y: kitchenY - 1.6, yaw: S };
    for (let i = 0; i < 3; i++) {
      const x = w * (0.28 + 0.26 * i);
      L.boxes.push(box(x, d - 0.55, 2.8, 0.9, 0.95, 0x8a8f96, { tag: `station:${a.station}:${i}` }));
      L.cooks.push({ x, y: d - 1.7, yaw: N });
    }
    const cols = [4.9, 7.4, 10.6, 13.1];
    const rows = [5.2, 8.0];
    let t = 0;
    for (const ry of rows) {
      for (const cx of cols) {
        if (t >= a.tables) break;
        L.tables.push({ x: cx, y: ry, seats: fourSeats(t, cx, ry) });
        L.boxes.push(box(cx, ry, 1.2, 1.2, 0.75, 0xf4f0e8, { tag: 'diningtable' }));
        t++;
      }
    }
    L.clerk = L.host;
    L.customer = L.hostCustomer;
    corner(0.5, 0.5);
    corner(w - 0.5, 0.5);
    corner(w - 0.5, 9.5);
    corner(0.5, 9.5);
  } else if (a.flow === 'retail') {
    counterAt(7.6, 7.6, w);
    L.customer = { x: 10.6, y: 6.5, yaw: N };
    L.clerk = { x: 10.6, y: 8.9, yaw: S };
    L.boxes.push(box(10.6, 7.6, 0.5, 0.4, 0.3, 0x30343a, { z: 1.06, solid: false, tag: 'register' }));
    talk(`pay at the till (${a.clerkRole.toLowerCase()})`);
    // shelves: goods on shelves are the offers
    const n = a.offers.length;
    const slots: Array<{ x: number; y: number; yaw: number }> = [];
    L.boxes.push(box(0.65, 6.0, 0.8, 7.2, 1.9, wood, { tag: 'shelf' }));
    L.boxes.push(box(4.0, d - 0.55, 7.2, 0.8, 1.9, wood, { tag: 'shelf' }));
    L.boxes.push(box(4.4, 3.6, 2.6, 1.0, 1.4, wood, { tag: 'shelf' }));
    L.boxes.push(box(4.4, 5.9, 2.6, 1.0, 1.4, wood, { tag: 'shelf' }));
    slots.push({ x: 1.7, y: 3.2, yaw: W }, { x: 1.7, y: 6.0, yaw: W }, { x: 2.5, y: 3.6, yaw: W }, { x: 4.4, y: 2.7, yaw: N }, { x: 4.4, y: 7.0, yaw: S }, { x: 6.4, y: 9.0, yaw: N }, { x: 1.7, y: 8.4, yaw: W });
    const goods = [
      { x: 0.65, y: 3.0 }, { x: 0.65, y: 4.8 }, { x: 0.65, y: 6.6 }, { x: 0.65, y: 8.2 },
      { x: 4.4, y: 3.6 }, { x: 4.4, y: 5.9 }, { x: 2.2, y: d - 0.55 }, { x: 5.8, y: d - 0.55 },
    ];
    for (let i = 0; i < n; i++) {
      const g = goods[(i * 3 + 1) % goods.length];
      const off = (i % 3) * 0.5 - 0.5;
      const gx = g.x + (g.y === d - 0.55 || g.x === 4.4 ? off : 0);
      const gy = g.y + (g.y === d - 0.55 || g.x === 4.4 ? 0 : off);
      L.boxes.push(box(gx, gy, 0.4, 0.4, 0.4, a.offers[i].col, { z: 1.0 + (i % 2) * 0.45, solid: false, tag: 'goods', offer: i }));
      const stand = slots[i % slots.length];
      L.spots.push({ id: `shelf${i}`, kind: 'shelf', x: stand.x, y: stand.y, label: `look at the ${a.offers[i].name.toLowerCase()}`, offer: i });
    }
    corner(0.5, 0.5);
    corner(w - 0.5, 0.5);
  } else if (a.flow === 'desk') {
    const cy = 5.0;
    counterAt(cy, 2.2, w - 2.2);
    L.customer = { x: w / 2, y: cy - 1.2, yaw: N };
    L.clerk = { x: w / 2, y: cy + 1.3, yaw: S };
    L.boxes.push(box(w / 2, d - 0.1, w - 3, 0.06, 1.3, a.accent, { z: 1.4, solid: false, tag: 'logo' }));
    L.boxes.push(box(1.0, 2.2, 0.9, 2.4, 0.5, 0x555a66, { tag: 'bench', solid: false }));
    L.boxes.push(box(w - 1.0, 2.2, 0.9, 2.4, 0.5, 0x555a66, { tag: 'bench', solid: false }));
    L.boxes.push(box(w - 0.2, 6.5, 0.2, 1.4, 1.2, 0x2a2a2e, { tag: 'intercom', solid: false }));
    talk(`talk to the ${a.clerkRole.toLowerCase()}`);
    corner(0.5, d - 0.7);
    corner(w - 0.5, d - 0.7);
  } else {
    // service: a reception counter by the door and the equipment of the trade
    serviceLayout(a, L, talk, corner);
  }
  L.spots.push({ id: 'door', kind: 'door', x: w / 2, y: 0.9, label: 'go outside' });
  return L;
}

function serviceLayout(a: Arch, L: Layout, talk: (l: string) => void, corner: (x: number, y: number) => void): void {
  const { w, d } = a;
  const wood = 0x6a4a30;
  const counter = (cx: number, cy: number, cw: number): void => {
    L.boxes.push(box(cx, cy, cw, 0.9, 1.0, a.counter, { tag: 'counter' }));
    L.boxes.push(box(cx, cy, cw, 1.0, 0.06, 0xe8e4dc, { z: 1.0, solid: false, tag: 'countertop' }));
  };
  switch (a.fixtures) {
    case 'tellers': {
      L.boxes.push(box(w / 2, 7.2, w - 1, 0.9, 1.1, a.counter, { tag: 'counter' }));
      for (let i = 0; i < 3; i++) L.boxes.push(box(w * (0.25 + 0.25 * i), 7.2, 1.6, 0.06, 1.0, 0x9fd0e0, { z: 1.2, solid: false, tag: 'glass' }));
      L.customer = { x: w / 2, y: 6.0, yaw: N };
      L.clerk = { x: w / 2, y: 8.3, yaw: S };
      L.extras = [{ x: w * 0.25, y: 8.3, yaw: S }, { x: w * 0.75, y: 8.3, yaw: S }, { x: 3.5, y: 10.4, yaw: S }];
      L.boxes.push(box(3.5, 11.0, 2.0, 0.9, 0.8, wood, { tag: 'advisordesk' }));
      L.boxes.push(box(w - 3.0, d - 0.3, 3.2, 0.5, 2.6, 0x8a8a90, { solid: false, tag: 'vault' }));
      L.boxes.push(box(w / 2 - 2, 1.6, 0.1, 2.4, 1.0, 0xb02020, { solid: false, tag: 'rope' }));
      talk('speak to the teller');
      break;
    }
    case 'mailboxes': {
      L.boxes.push(box(w / 2, 7.0, w - 1, 0.9, 1.1, a.counter, { tag: 'counter' }));
      L.customer = { x: w / 2 - 1.5, y: 5.9, yaw: N };
      L.clerk = { x: w / 2 - 1.5, y: 8.2, yaw: S };
      L.extras = [{ x: w / 2 + 2.5, y: 8.2, yaw: S }];
      L.boxes.push(box(0.5, 3.5, 0.5, 4.0, 1.8, 0x2a4f9a, { tag: 'pobox' }));
      L.boxes.push(box(w - 0.5, 3.5, 0.6, 1.0, 1.3, 0xc03030, { tag: 'postbox' }));
      talk('speak to the postmaster');
      break;
    }
    case 'chairs': {
      counter(w - 2.6, 2.6, 4.4);
      L.customer = { x: w - 2.6, y: 1.5, yaw: N };
      L.clerk = { x: w - 2.6, y: 3.7, yaw: S };
      for (let i = 0; i < 2; i++) {
        const y = 5.0 + i * 2.6;
        L.boxes.push(box(3.0, y, 0.9, 0.9, 0.55, 0x202028, { tag: 'barberchair' }));
        L.boxes.push(box(0.3, y, 0.1, 1.6, 1.2, 0xbfe0f0, { z: 0.9, solid: false, tag: 'mirror' }));
      }
      L.service = { x: 3.0, y: 5.0, yaw: W };
      L.servant = { x: 4.2, y: 5.0, yaw: W };
      L.extras = [{ x: 4.2, y: 7.6, yaw: W }];
      L.bench = [{ x: w - 1.3, y: 7.6, yaw: W, table: -1 }, { x: w - 1.3, y: 8.4, yaw: W, table: -1 }];
      L.boxes.push(box(w - 0.7, 8.0, 0.6, 2.0, 0.45, 0x7a3a2a, { tag: 'bench', solid: false }));
      L.spots.push({ id: 'service', kind: 'service', x: 4.2, y: 3.6, label: 'sit in the chair' });
      talk(`speak to the ${a.clerkRole.toLowerCase()}`);
      break;
    }
    case 'treadmills': {
      counter(w - 3.5, 2.6, 5.0);
      L.customer = { x: w - 3.5, y: 1.5, yaw: N };
      L.clerk = { x: w - 3.5, y: 3.7, yaw: S };
      for (let i = 0; i < 4; i++) L.boxes.push(box(3 + i * 2.6, d - 1.5, 1.0, 2.0, 0.5, 0x303038, { tag: 'treadmill' }));
      L.boxes.push(box(4, 6.2, 2.4, 0.8, 0.5, 0x303038, { tag: 'weightbench' }), box(8, 6.2, 2.4, 0.8, 0.5, 0x303038, { tag: 'weightbench' }));
      L.service = { x: 3 + 2.6, y: d - 2.2, yaw: N };
      L.spots.push({ id: 'service', kind: 'service', x: 5.6, y: d - 3.4, label: 'start your workout' });
      talk('speak to the receptionist');
      break;
    }
    case 'machines': {
      counter(w - 2.6, 2.4, 4.0);
      L.customer = { x: w - 2.6, y: 1.3, yaw: N };
      L.clerk = { x: w - 2.6, y: 3.5, yaw: S };
      for (let i = 0; i < 5; i++) L.boxes.push(box(1.6 + i * 1.7, d - 0.7, 1.3, 1.1, 1.05, 0xe8eef2, { tag: 'washer' }));
      L.boxes.push(box(4.5, 5.2, 3.0, 1.0, 0.9, 0xc8a070, { tag: 'foldtable' }));
      L.service = { x: 1.6 + 1.7 * 2, y: d - 2.0, yaw: N };
      L.spots.push({ id: 'service', kind: 'service', x: 1.6 + 1.7 * 2, y: d - 2.0, label: 'load the machine' });
      talk('speak to the attendant');
      break;
    }
    case 'books': {
      counter(3.2, 2.4, 5.4);
      L.customer = { x: 3.2, y: 1.3, yaw: N };
      L.clerk = { x: 3.2, y: 3.5, yaw: S };
      for (let r = 0; r < 3; r++) L.boxes.push(box(12 + 0, 4.6 + r * 2.6, 9.0, 0.7, 1.9, 0x5a3a22, { tag: 'bookshelf' }));
      L.boxes.push(box(w - 0.4, 9.0, 0.5, 8, 2.2, 0x5a3a22, { tag: 'bookshelf' }));
      for (let i = 0; i < 2; i++) L.boxes.push(box(4.5 + i * 3.4, 8.6, 2.2, 1.2, 0.75, 0xc8a070, { tag: 'readtable' }));
      L.service = { x: 4.5, y: 7.4, yaw: N };
      L.spots.push({ id: 'service', kind: 'service', x: 4.5, y: 7.4, label: 'sit and read' });
      talk('speak to the librarian');
      break;
    }
    case 'theatre': {
      counter(4.6, 3.0, 7.4);
      L.customer = { x: 4.6, y: 1.9, yaw: N };
      L.clerk = { x: 4.6, y: 4.1, yaw: S };
      L.boxes.push(box(w / 2, d - 0.2, 12, 0.2, 5.2, 0xe8e8f0, { z: 1.4, solid: false, tag: 'screen' }));
      L.boxes.push(box(w / 2 + 6.2, 5.6, 0.5, 0.5, 2.6, 0x442a60, { tag: 'curtain' }));
      L.boxes.push(box(w / 2, 6.0, w - 2, 0.2, 0.2, 0xe0c060, { z: 0.2, solid: false, tag: 'rope' }));
      let sn = 0;
      for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) {
        if (c === 4) continue;
        const x = 3.5 + c * 1.9 + (c > 4 ? 0.6 : 0);
        const y = 7.4 + r * 1.4;
        L.boxes.push(box(x, y, 1.0, 0.9, 0.5, 0x8a1a2a, { tag: 'cinemaseat', solid: false }));
        if (r === 2 && (c === 2 || c === 5)) L.bench.push({ x, y, yaw: N, table: -1 });
        sn++;
      }
      L.service = { x: 3.5 + 2 * 1.9, y: 7.4 + 2 * 1.4, yaw: N };
      L.spots.push({ id: 'service', kind: 'service', x: 3.5 + 2 * 1.9, y: 7.4 + 2 * 1.4, label: 'take your seat' });
      L.bench = [];
      talk('speak to the box office');
      break;
    }
    default: {
      counter(w / 2, 5.0, w - 4);
      L.customer = { x: w / 2, y: 3.8, yaw: N };
      L.clerk = { x: w / 2, y: 6.3, yaw: S };
      talk('speak to the clerk');
    }
  }
  corner(0.5, 0.5);
  corner(w - 0.5, 0.5);
}

// ------------------------------------------------------------------ collision
/** The rectangles you cannot walk through (walls are handled by `roomBlocked`). */
export function blocks(l: Layout): Array<{ x0: number; y0: number; x1: number; y1: number }> {
  return l.boxes.filter((b) => (b.solid ?? b.h > 0.3) && (b.z ?? 0) < 0.5).map((b) => ({ x0: b.x - b.w / 2, y0: b.y - b.d / 2, x1: b.x + b.w / 2, y1: b.y + b.d / 2 }));
}

/** Can a person not stand here? Outside the room (except through the street door), or in furniture. */
export function roomBlocked(l: Layout, bl: ReturnType<typeof blocks>, x: number, y: number, pad = 0.3): boolean {
  const gap = Math.abs(x - l.w / 2) < 1.1;
  if (y < -2.6 || x < pad || x > l.w - pad || y > l.d - pad) return true;
  if (y < pad && !gap) return true;
  if (y < pad && y >= -2.6 && gap) return false;
  for (const b of bl) if (x > b.x0 - pad && x < b.x1 + pad && y > b.y0 - pad && y < b.y1 + pad) return true;
  return false;
}

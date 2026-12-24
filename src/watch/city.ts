// The layout of the city: wide curving roads (not a grid), buildings that stand along them facing the street, house lots on two
// residential streets and apartment blocks. Pure data, built deterministically at load time, so the server, the browser and the
// tests all agree. Coordinates are metres, x east, y north, z up.
import type { SportId } from '../sports/league';

export type BuildingKind = 'stadium' | 'arena' | 'shop' | 'realty' | 'sports' | 'venue' | 'job' | 'store' | 'place' | 'apartments' | 'site' | 'motor' | 'transit';
export type Facing = 'n' | 's' | 'e' | 'w';

export interface Building {
  id: string;
  kind: BuildingKind;
  label: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  h: number;
  color: number;
  /** Which wall has the door (and the street): the door is 1.2 m out from the middle of that wall. */
  facing: Facing;
  sport?: SportId;
  jobs?: string[];
  /** For a `place` (restaurant, shop, bank, ...): which interior it has (see places.ts). */
  arch?: string;
  /** For apartments: how many units. */
  units?: number;
  door: { x: number; y: number };
}

/** The direction (as a yaw) that leads out of a door onto its street. */
export const outYawOf = (f: Facing): number => (f === 'n' ? Math.PI / 2 : f === 's' ? -Math.PI / 2 : f === 'e' ? 0 : Math.PI);

export const DOOR_REACH = 2.6;
export const SIDEWALK = 3.2;
export const TOWN_BOUNDS = { x0: -270, y0: -235, x1: 270, y1: 190 };

type P = [number, number];
export interface Road {
  id: string;
  name: string;
  /** Width of the tarmac in metres (the pavement is SIDEWALK on each side). */
  w: number;
  pts: P[];
  /** The smoothed centre line, a point about every 3 m, and the distance along the road of each point. */
  line: P[];
  s: number[];
  length: number;
}

function spline(pts: P[], step = 3): P[] {
  const out: P[] = [];
  const at = (i: number): P => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    const segLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const n = Math.max(2, Math.ceil(segLen / step));
    for (let k = 0; k < n; k++) {
      const u = k / n;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (-a + 3 * b - 3 * c + d) * u * u * u);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

function road(id: string, name: string, w: number, pts: P[]): Road {
  const line = spline(pts);
  const s = [0];
  for (let i = 1; i < line.length; i++) s.push(s[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  return { id, name, w, pts, line, s, length: s[s.length - 1] };
}

export const ROADS: ReadonlyArray<Road> = [
  road('grand', 'Grand Avenue', 22, [[-262, -26], [-190, -38], [-110, -22], [-30, -30], [50, -16], [130, -32], [200, -20], [262, -30]]),
  road('central', 'Central Boulevard', 22, [[-18, -226], [-30, -160], [-12, -100], [-30, -30], [-14, 30], [-30, 95], [-18, 150]]),
  road('stadium', 'Stadium Drive', 20, [[-262, 40], [-190, 78], [-110, 104], [-30, 100], [50, 112], [130, 96], [200, 74], [262, 44]]),
  road('maple', 'Maple Lane', 14, [[-262, -118], [-200, -132], [-140, -112], [-80, -128], [-24, -108]]),
  road('cedar', 'Cedar Crescent', 14, [[10, -112], [60, -128], [120, -108], [180, -126], [262, -104]]),
  road('industrial', 'Industrial Way', 18, [[-262, -208], [-180, -194], [-90, -212], [0, -198], [90, -214], [180, -196], [262, -210]]),
  road('west', 'Garden Street', 16, [[-190, -38], [-206, 10], [-196, 50]]),
  road('east', 'Market Street', 16, [[130, -32], [150, 8], [140, 52], [130, 96]]),
  road('link', 'Union Street', 16, [[-110, -22], [-96, 30], [-110, 104]]),
  road('link2', 'Station Road', 16, [[-30, -100], [-70, -150], [-90, -212]]),
  road('link3', 'Orchard Road', 16, [[50, -16], [38, -70], [60, -128]]),
  road('link4', 'Vine Street', 16, [[180, -126], [190, -160], [180, -196]]),
];

const ROAD_BY_ID = new Map(ROADS.map((r) => [r.id, r]));
export const roadById = (id: string): Road => ROAD_BY_ID.get(id) as Road;

/** The point `s` metres along a road, its unit tangent and its left-hand normal (counter-clockwise from the direction of travel). */
export function roadAt(r: Road, s: number): { x: number; y: number; tx: number; ty: number; nx: number; ny: number } {
  const L = r.length;
  const q = Math.max(0, Math.min(L, s));
  let i = 1;
  while (i < r.s.length - 1 && r.s[i] < q) i++;
  const a = r.line[i - 1];
  const b = r.line[i];
  const seg = r.s[i] - r.s[i - 1] || 1;
  const k = (q - r.s[i - 1]) / seg;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l = Math.hypot(dx, dy) || 1;
  return { x: a[0] + dx * k, y: a[1] + dy * k, tx: dx / l, ty: dy / l, nx: -dy / l, ny: dx / l };
}

/** Distance from a point to the nearest road edge (negative on the tarmac). */
export function roadEdgeDist(x: number, y: number, only?: ReadonlyArray<Road>): number {
  let best = Infinity;
  for (const r of only ?? ROADS) {
    const hw = r.w / 2;
    // quick reject using the road's bounding circle is not needed: roads are short polylines
    for (let i = 1; i < r.line.length; i++) {
      const a = r.line[i - 1];
      const b = r.line[i];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const l2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2));
      const d = Math.hypot(x - (a[0] + dx * t), y - (a[1] + dy * t)) - hw;
      if (d < best) best = d;
    }
  }
  return best;
}
export const onRoad = (x: number, y: number): boolean => roadEdgeDist(x, y) < 0;

// ------------------------------------------------------------------ placing buildings along roads
interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
const overlap = (a: Rect, b: Rect, gap: number) => !(a.x1 + gap <= b.x0 || b.x1 + gap <= a.x0 || a.y1 + gap <= b.y0 || b.y1 + gap <= a.y0);

/** Is the rectangle clear of every road and its pavement (by at least `pad`)? */
function clearOfRoads(r: Rect, pad: number): boolean {
  const xs = Math.max(2, Math.ceil((r.x1 - r.x0) / 3));
  const ys = Math.max(2, Math.ceil((r.y1 - r.y0) / 3));
  for (let i = 0; i <= xs; i++)
    for (let j = 0; j <= ys; j++) {
      const edge = i === 0 || i === xs || j === 0 || j === ys;
      if (!edge && (i % 2 || j % 2)) continue;
      const x = r.x0 + ((r.x1 - r.x0) * i) / xs;
      const y = r.y0 + ((r.y1 - r.y0) * j) / ys;
      if (roadEdgeDist(x, y) < pad) return false;
    }
  return true;
}

const taken: Rect[] = [];
const inBounds = (r: Rect) => r.x0 > TOWN_BOUNDS.x0 + 3 && r.x1 < TOWN_BOUNDS.x1 - 3 && r.y0 > TOWN_BOUNDS.y0 + 3 && r.y1 < TOWN_BOUNDS.y1 - 3;

interface Spot {
  rect: Rect;
  facing: Facing;
  s: number;
}

/** Find a spot for a w × d building beside road r (side +1 = left of the direction of travel), at or after distance s, facing the road. */
function spot(r: Road, side: 1 | -1, s0: number, w: number, d: number, setback = 1.4): Spot | null {
  for (let s = s0; s < r.length - 4; s += 2) {
    const p = roadAt(r, s);
    const nx = p.nx * side;
    const ny = p.ny * side;
    const off = r.w / 2 + SIDEWALK + setback;
    // which wall faces the road: the building sits on the side the normal points to
    const horizontal = Math.abs(ny) >= Math.abs(nx); // road runs mostly east-west: building is north or south of it
    let facing: Facing;
    let rect: Rect;
    if (horizontal) {
      const bw = w;
      const bd = d;
      const cx = p.x + nx * (off + bd / 2) * 0.35; // lean a little with the curve
      if (ny > 0) {
        facing = 's';
        const y0 = p.y + ny * off;
        rect = { x0: cx - bw / 2, y0, x1: cx + bw / 2, y1: y0 + bd };
      } else {
        facing = 'n';
        const y1 = p.y + ny * off;
        rect = { x0: cx - bw / 2, y0: y1 - bd, x1: cx + bw / 2, y1 };
      }
    } else {
      const bw = d;
      const bd = w;
      const cy = p.y + ny * (off + bw / 2) * 0.35;
      if (nx > 0) {
        facing = 'w';
        const x0 = p.x + nx * off;
        rect = { x0, y0: cy - bd / 2, x1: x0 + bw, y1: cy + bd / 2 };
      } else {
        facing = 'e';
        const x1 = p.x + nx * off;
        rect = { x0: x1 - bw, y0: cy - bd / 2, x1, y1: cy + bd / 2 };
      }
    }
    // push the building back from the street until every corner clears the pavement (the road curves under a straight-edged building)
    let placed: Rect | null = null;
    for (let extra = 0; extra <= 9; extra += 1.5) {
      const dxs = facing === 'w' ? extra : facing === 'e' ? -extra : 0;
      const dys = facing === 's' ? extra : facing === 'n' ? -extra : 0;
      const rc = { x0: rect.x0 + dxs, y0: rect.y0 + dys, x1: rect.x1 + dxs, y1: rect.y1 + dys };
      if (inBounds(rc) && clearOfRoads(rc, SIDEWALK + 0.4)) {
        placed = rc;
        break;
      }
    }
    if (!placed) continue;
    rect = placed;
    if (taken.some((t) => overlap(rect, t, 2.5))) continue;
    return { rect, facing, s };
  }
  return null;
}

const doorOf = (rc: Rect, f: Facing): { x: number; y: number } => {
  const cx = (rc.x0 + rc.x1) / 2;
  const cy = (rc.y0 + rc.y1) / 2;
  return f === 's' ? { x: cx, y: rc.y0 - 1.2 } : f === 'n' ? { x: cx, y: rc.y1 + 1.2 } : f === 'w' ? { x: rc.x0 - 1.2, y: cy } : { x: rc.x1 + 1.2, y: cy };
};

interface Item {
  id: string;
  kind: BuildingKind;
  label: string;
  w: number;
  d: number;
  h: number;
  color: number;
  sport?: SportId;
  jobs?: string[];
  arch?: string;
  units?: number;
  gap?: number;
}
const it = (id: string, kind: BuildingKind, label: string, w: number, d: number, h: number, color: number, extra: Partial<Item> = {}): Item => ({ id, kind, label, w, d, h, color, ...extra });
const job = (id: string, label: string, w: number, d: number, h: number, color: number, jobs: string[]): Item => it(id, 'job', label, w, d, h, color, { jobs });
const place = (id: string, label: string, arch: string, w: number, d: number, h: number, color: number): Item => it(id, 'place', label, w, d, h, color, { arch });

const built: Building[] = [];
function lay(roadId: string, side: 1 | -1, start: number, items: Item[], gap = 4): void {
  const r = roadById(roadId);
  let s = start;
  for (const q of items) {
    const sp = spot(r, side, s, q.w, q.d);
    if (!sp) throw new Error(`city: no room for ${q.id} on ${roadId} from s=${Math.round(s)} (placed ${built.map((b) => b.id).join(",")})`);
    taken.push(sp.rect);
    built.push({ id: q.id, kind: q.kind, label: q.label, ...sp.rect, h: q.h, color: q.color, facing: sp.facing, sport: q.sport, jobs: q.jobs, arch: q.arch, units: q.units, door: doorOf(sp.rect, sp.facing) });
    s = sp.s + (sp.facing === 's' || sp.facing === 'n' ? q.w : q.w) + (q.gap ?? gap);
  }
}

// ---- downtown: Grand Avenue, the shops and restaurants
lay('grand', 1, 24, [
  it('burger', 'shop', 'Burger Shack', 13, 11, 5, 0xd9481f),
  it('pizza', 'shop', 'Pizza Place', 13, 11, 5, 0xc9362f),
  place('trattoria', 'Trattoria Rosa', 'italian', 14, 12, 5.5, 0xb85a3a),
  it('realty', 'realty', 'Realty Office', 14, 11, 6, 0x2a5fb0),
  place('sunnybank', 'Sunny Bank', 'bank', 16, 12, 7, 0xd8d2b8),
  it('market', 'shop', 'Corner Market', 14, 11, 5, 0x2a8f4f),
  place('cafe', 'Maple Café', 'cafe', 11, 10, 4.8, 0x8a6a4a),
  place('pharmacy', 'City Pharmacy', 'pharmacy', 12, 10, 5, 0x3aa38a),
  place('books', 'Paperback Books', 'books', 12, 10, 5, 0x7a4a6a),
  place('florist', 'Petal Florist', 'florist', 10, 10, 4.6, 0xd86a9a),
  place('cinema', 'Grand Cinema', 'cinema', 20, 14, 9, 0x3a2a5a),
  place('bakery', 'Sunrise Bakery', 'bakery', 11, 10, 4.8, 0xe0b060),
  it('threads', 'store', 'THREADS & TREADS', 18, 12, 6, 0xc83a8a),
  place('sushi', 'Sakura Sushi', 'sushi', 13, 11, 5, 0xc83a4a),
  place('electronics', 'Volt Electronics', 'electronics', 14, 11, 5.6, 0x2a4a8a),
  place('hardware', 'Hammer Hardware', 'hardware', 16, 12, 5.4, 0xb06a2a),
  place('barber', 'Clip Joint Barber', 'barber', 9, 9, 4.4, 0x3a3a4a),
  place('tacos', 'La Cantina Tacos', 'tacos', 12, 10, 4.8, 0xe08a2a),
  place('toys', 'Toy Box', 'toys', 12, 10, 5, 0xe05a5a),
], 3);
lay('grand', -1, 22, [
  place('steak', 'The Steakhouse', 'steakhouse', 16, 13, 6, 0x5a2a2a),
  place('post', 'Post Office', 'post', 14, 11, 5.4, 0x2a4f9a),
  place('wok', 'Golden Wok', 'noodles', 12, 10, 4.8, 0xb83a2a),
  place('laundry', 'Sparkle Laundromat', 'laundry', 11, 10, 4.6, 0x6aa0c8),
  place('icecream', 'Frosty Scoops', 'icecream', 10, 9, 4.4, 0xf0a0c0),
  place('library', 'Public Library', 'library', 20, 14, 7, 0x8a7a5a),
  place('gym', 'FitZone Gym', 'gym', 16, 12, 5.6, 0x3a3a3a),
  place('curry', 'Curry House', 'curry', 12, 10, 4.8, 0xd8902a),
  place('salon', 'Hair & Co Salon', 'salon', 10, 9, 4.6, 0xb06ab0),
  place('pets', 'Pet Paradise', 'pets', 12, 10, 5, 0x5ab08a),
  place('wings', 'Wing Stop', 'wings', 11, 10, 4.6, 0xe0602a),
  place('secondhand', 'Second Chance Thrift', 'thrift', 14, 11, 5, 0x9a8a6a),
  place('jewel', 'Starlight Jewellers', 'jewel', 10, 9, 4.6, 0x3a2a6a),
  place('pita', 'Pita Corner', 'pita', 10, 9, 4.4, 0xc8a050),
], 3);

// ---- Central Boulevard north: apartment blocks, then the sports side
lay('central', 1, 236, [it('apt1', 'apartments', 'Parkview Apartments', 26, 16, 16, 0xc9a98a, { units: 8 }), it('apt2', 'apartments', 'Lakeside Towers', 26, 16, 22, 0xa9b4c4, { units: 8 })], 6);
lay('central', -1, 240, [it('apt3', 'apartments', 'Central Court', 26, 16, 18, 0xb8a090, { units: 8 }), it('apt4', 'apartments', 'The Elms', 26, 16, 14, 0xc4b49a, { units: 8 })], 6);

// ---- Stadium Drive: the stadium, the venues, the boxing gym and the sports centre
lay('stadium', 1, 270, [it('stadium', 'stadium', 'GRAND PRIX STADIUM', 60, 34, 16, 0x9aa0aa)], 8);
lay('stadium', -1, 60, [it('arena', 'arena', 'BOXING GYM', 32, 26, 13, 0x6b4a8a), it('pitch', 'venue', 'SOCCER STADIUM', 28, 28, 12, 0x2f6fb0, { sport: 'soccer' }), it('hoops', 'venue', 'HOOPS ARENA', 24, 22, 11, 0xb4552d, { sport: 'basketball' })], 8);
lay('stadium', -1, 330, [it('ballpark', 'venue', 'BALLPARK', 28, 28, 12, 0x8a4b2b, { sport: 'baseball' }), it('gridiron', 'venue', 'GRIDIRON FIELD', 26, 28, 12, 0x2d5a3a, { sport: 'football' }), it('sports', 'sports', 'Sports Center', 20, 13, 6, 0x1f3f6b)], 8);

// ---- Harbor Road: the construction yard, airport ramp, diner and landscaping
lay('grand', -1, 330, [job('construction', 'Harbor Construction', 20, 18, 7, 0xe0a020, ['forklift', 'crane']), it('tower', 'site', 'Harbor Tower site', 14, 12, 0.1, 0x8a8a86, { gap: 6 }), job('diner', 'Harbor Diner', 14, 12, 4.5, 0xc84a3a, ['kitchen']), job('landscaping', 'Greenfield Landscaping', 14, 14, 5, 0x3a9a4a, ['mower'])], 6);
lay('grand', 1, 325, [job('airport', 'Harbor Airport Ramp', 18, 18, 6, 0x5a86c8, ['baggage', 'flight'])], 6);

// ---- Union Street: the motor trade (arch says which: dealer, used lot or service station)
lay('link', 1, 8, [it('dealer', 'motor', 'Prestige Motors', 20, 14, 6, 0x1c2a4a, { arch: 'dealer', jobs: ['carsales'] })], 5);
lay('east', 1, 8, [it('usedlot', 'motor', "Honest Joe's Used Cars", 18, 12, 4.6, 0xb8482a, { arch: 'used' })], 5);
lay('link', -1, 8, [it('carservice', 'motor', 'Quick Fix Garage & Fuel', 16, 12, 5, 0x2a7a4a, { arch: 'service' })], 5);

// ---- the way out of town: railway station, ferry terminal and airport terminal
lay('link2', 1, 10, [it('station', 'transit', 'Central Station', 22, 14, 8, 0x8a4a3a, { arch: 'train' })], 5);
lay('east', -1, 8, [it('ferry', 'transit', 'Harbor Ferry Terminal', 18, 12, 6, 0x2a6fa8, { arch: 'boat' })], 5);
lay('west', 1, 8, [it('airterm', 'transit', 'Harborview Airport Terminal', 24, 14, 8, 0x5a6a80, { arch: 'air' })], 5);

lay('stadium', 1, 40, [it('apt5', 'apartments', 'Harbor View Flats', 26, 16, 18, 0xb4a4a0, { units: 8 })], 6);

// ---- the work district on Industrial Way
const WORK: Item[] = [
  job('supermarket', 'Fresh Mart Supermarket', 12, 11, 5, 0x3aa05a, ['supermarket']),
  job('hotel', 'Seaview Hotel & Resort', 12, 11, 9, 0xc0a070, ['hotel']),
  job('hospital', 'St. Mary Hospital', 12, 11, 8, 0xe8eef0, ['hospital']),
  job('school', 'Riverside School', 12, 11, 5, 0xc86a3a, ['school']),
  job('garage', 'Harbor Auto Garage', 12, 11, 5, 0x707880, ['automotive']),
  job('electric', 'Volt Electrical', 12, 11, 5, 0x3a6ab0, ['electrical']),
  job('plumber', 'Flow Plumbing', 12, 11, 5, 0x3a8a9a, ['plumbing']),
  job('studio', 'Harbor TV Studio', 12, 11, 7, 0x6a3fb0, ['media']),
  job('park', 'Funfair Park', 12, 11, 6, 0xd04a8a, ['entertainment']),
  job('delivery', 'SwiftPost Depot', 12, 11, 6, 0xe0a020, ['delivery']),
  job('transit', 'City Bus Depot', 12, 11, 6, 0x2f6fb0, ['transit']),
  job('waste', 'Green Cycle Depot', 12, 11, 5, 0x2f7a3a, ['waste']),
  job('fire', 'Fire Station 1', 12, 11, 7, 0xd02a2a, ['fire']),
  job('police', 'Police Station', 12, 11, 6, 0x1a2a4a, ['police']),
  job('farm', 'Meadow Farm Co-op', 12, 11, 5, 0x8a6a3a, ['farming']),
  job('marina', 'Harbor Marina', 12, 11, 5, 0x2a6fa8, ['fishing']),
];
lay('industrial', 1, 12, WORK.slice(0, 8), 5);
lay('industrial', -1, 12, WORK.slice(8), 5);

export const BUILDINGS: ReadonlyArray<Building> = built;

// ------------------------------------------------------------------ house lots
export type LotClass = 'S' | 'M' | 'L' | 'U';
export interface Lot {
  index: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** The front door: 1.2 m out from the street wall (for a flat, the building's entrance). */
  door: { x: number; y: number };
  facing: Facing;
  cls: LotClass;
  /** For a flat: which apartment building and which unit (0-based) and floor. */
  building?: string;
  unit?: number;
}
/** What fits where: small plots for cabins, medium for lofts and family houses, large for mansions; flats go in apartment blocks. */
export const LOT_FITS: Record<LotClass, string[]> = { S: ['cabin'], M: ['loft', 'house', 'cabin'], L: ['mansion', 'house', 'loft', 'cabin'], U: ['studio', 'flat'] };
export const LOT_SIZE: Record<'S' | 'M' | 'L', { w: number; d: number }> = { S: { w: 18, d: 15 }, M: { w: 26, d: 19 }, L: { w: 36, d: 26 } };

const houseLots: Lot[] = [];
function lots(roadId: string, side: 1 | -1, start: number, classes: Array<'S' | 'M' | 'L'>, gap = 4): void {
  const r = roadById(roadId);
  let s = start;
  for (const c of classes) {
    const { w, d } = LOT_SIZE[c];
    const sp = spot(r, side, s, w, d, 2);
    if (!sp) break; // the street is full: fewer lots
    taken.push(sp.rect);
    houseLots.push({ index: -1, ...sp.rect, door: doorOf(sp.rect, sp.facing), facing: sp.facing, cls: c });
    s = sp.s + w + gap;
  }
}
lots('maple', 1, 12, ['M', 'M', 'M', 'M']);
lots('maple', -1, 12, ['S', 'S', 'S', 'S', 'S', 'S']);
lots('cedar', 1, 12, ['M', 'M', 'M', 'M', 'L']);
lots('cedar', -1, 12, ['S', 'S', 'S', 'S', 'S', 'L']);
lots('central', 1, 14, ['L', 'M']);
lots('central', -1, 14, ['L', 'M']);
lots('link2', 1, 10, ['S', 'S']);
lots('link2', -1, 10, ['S', 'M']);
lots('west', 1, 10, ['S']);

const unitLots: Lot[] = [];
for (const q of built) {
  if (q.kind !== 'apartments') continue;
  for (let u = 0; u < (q.units ?? 0); u++) unitLots.push({ index: -1, x0: q.x0, y0: q.y0, x1: q.x1, y1: q.y1, door: q.door, facing: q.facing, cls: 'U', building: q.id, unit: u });
}
/** Houses first (so the numbers of the first lots are the houses), then the flats. */
export const LOTS: ReadonlyArray<Lot> = [...houseLots, ...unitLots].map((l, i) => ({ ...l, index: i }));
export const LOT_COUNT = LOTS.length;

/** Does a home of this property type fit on this lot? */
export const lotFits = (index: number, typeId: string): boolean => {
  const l = LOTS[index];
  return !!l && LOT_FITS[l.cls].includes(typeId);
};

// ------------------------------------------------------------------ the tower site, trees and the spawn point
const towerB = built.find((q) => q.id === 'tower')!;
export const TOWER_SITE = { x: (towerB.x0 + towerB.x1) / 2, y: (towerB.y0 + towerB.y1) / 2, w: 12, d: 9 };

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Street trees on the verge and some in the empty ground between blocks. Never on a road, pavement, building or lot. */
function makeTrees(): Array<{ x: number; y: number }> {
  const rnd = mulberry(11);
  const out: Array<{ x: number; y: number }> = [];
  const blocks: Rect[] = [...built, ...houseLots].map((q) => ({ x0: q.x0 - 1.5, y0: q.y0 - 1.5, x1: q.x1 + 1.5, y1: q.y1 + 1.5 }));
  const doors = [...built.map((q) => q.door), ...houseLots.map((l) => l.door)];
  const free = (x: number, y: number, pad: number) => roadEdgeDist(x, y) > pad && !doors.some((d) => Math.hypot(d.x - x, d.y - y) < 4.5) && !blocks.some((q) => x > q.x0 && x < q.x1 && y > q.y0 && y < q.y1) && x > TOWN_BOUNDS.x0 + 4 && x < TOWN_BOUNDS.x1 - 4 && y > TOWN_BOUNDS.y0 + 4 && y < TOWN_BOUNDS.y1 - 4;
  for (const r of ROADS)
    for (let s = 10 + rnd() * 10; s < r.length - 6; s += 22 + rnd() * 18) {
      const p = roadAt(r, s);
      const side = rnd() < 0.5 ? 1 : -1;
      const off = r.w / 2 + SIDEWALK + 1.0;
      const x = p.x + p.nx * side * off;
      const y = p.y + p.ny * side * off;
      if (free(x, y, SIDEWALK + 0.5) && !out.some((t) => Math.hypot(t.x - x, t.y - y) < 7)) out.push({ x, y });
    }
  for (let i = 0; i < 400 && out.length < 220; i++) {
    const x = TOWN_BOUNDS.x0 + 6 + rnd() * (TOWN_BOUNDS.x1 - TOWN_BOUNDS.x0 - 12);
    const y = TOWN_BOUNDS.y0 + 6 + rnd() * (TOWN_BOUNDS.y1 - TOWN_BOUNDS.y0 - 12);
    if (free(x, y, SIDEWALK + 3) && !out.some((t) => Math.hypot(t.x - x, t.y - y) < 9)) out.push({ x, y });
  }
  return out;
}
export const TREES: ReadonlyArray<{ x: number; y: number }> = makeTrees();

/** Where you start: on the pavement of Grand Avenue by the realty office. */
function spawn(): { x: number; y: number; yaw: number } {
  const realty = built.find((q) => q.id === 'realty')!;
  const door = realty.door;
  // the nearest point on the pavement, a little way along the road from the door
  return { x: door.x + (realty.facing === 's' ? 3 : 0), y: door.y - (realty.facing === 's' ? 0.8 : 0), yaw: Math.PI / 2 };
}
export const TOWN_SPAWN = spawn();

// Inside a building: you walk around a real room (counters, tables, shelves), talk to the people working there and get things done by
// conversation. Quick counters: order, watch the cooks make it, collect it at the pickup, eat at a table. Sit-down restaurants: the host
// gives you a table (or a wait, or you reserve), a waiter takes your order by courses, the kitchen cooks, you eat, get the bill and tip.
// Shops: pick things off the shelves and pay at the till. Services: a haircut, a workout, laundry, a film. Desks (workplaces, the
// clothes store, the estate agent ...) lead to the panels the game already had. The rules and data are in places.ts and the geometry in
// placeLayout.ts. Everything in here is client-side: nobody else sees inside the building (honest limit).
import type { Game } from '../game/game';
import type { GpuMesh } from '../engine/renderer';
import { mat4Multiply, mat4RotationZ, mat4Translation, type Mat4 } from '../engine/mat4';
import { projectPoint, type Pose } from './avatars';
import type { Walker } from './walker';
import type { Wallet } from './save';
import { HAIR_COLORS } from './wardrobe';
import { ARCHES, COURSE_NAME, COURSE_ORDER, TIPS, archIdFor, isOpen, prepTime, reservationAt, reservationSlots, staffName, tablesTaken, tipFor, tipReaction, total, waitForTable, hash, rnd, occupancy, type Arch, type Course, type Desk, type Offer, type Reservation } from './places';
import { blocks, buildLayout, roomBlocked, type Layout, type Pt, type Seat, type Spot } from './placeLayout';
import { buildRoom, propMesh, trayMesh } from './placeScene';
import { clockText, dayAt, hourAt } from './gameClock';
import { kindOf } from './bag';
import type { Building } from './city';

type PanelSpec = { id: string; title: string; lines: string[]; side?: boolean; tabs?: Array<{ id: string; label: string; on?: boolean }>; cards?: Array<{ id: string; label: string; sub?: string; on?: boolean }>; buttons: Array<{ id: string; label: string; cls?: 'go' | 'warn'; disabled?: boolean }> };

export interface PlaceCtx {
  game: Game;
  walker: Walker;
  avatarMesh(color: number, pose: Pose, id: number): GpuMesh;
  drawYou(m: Mat4, pose: Pose): void;
  wallet: Wallet;
  now(): number;
  panel(spec: PanelSpec): void;
  closePanel(): void;
  toast(text: string, ms?: number): void;
  exit(): void;
  desk(kind: Desk, buildingId: string): void;
  bank(act: 'statement' | 'advice'): string[];
  hud: HTMLElement;
  setTags(tags: Array<{ x: number; y: number; text: string }>): void;
  /** Other real players in this same shop or restaurant right now (room coordinates). */
  others(): Array<{ id: number; name: string; x: number; y: number; z: number; yaw: number; pose: Pose }>;
}

type Step = { go: { x: number; y: number } } | { wait: number } | { fn: () => void } | { face: number };
interface Npc {
  id: number;
  role: string;
  name: string;
  color: number;
  x: number;
  y: number;
  yaw: number;
  home: Pt;
  steps: Step[];
  path: Array<{ x: number; y: number }> | null;
  carry: { kind: Offer['prop']; col: number }[];
  working: number;
  say: string;
  sayT: number;
  moving: boolean;
  stride: number;
}
interface Guest {
  id: number;
  color: number;
  x: number;
  y: number;
  yaw: number;
  pose: Pose;
  state: 'enter' | 'sit' | 'leave' | 'queue';
  timer: number;
  table: number;
  path: Array<{ x: number; y: number }> | null;
  target: { x: number; y: number; yaw: number } | null;
  moving: boolean;
  stride: number;
  dish: Offer | null;
}
interface Order {
  n: number;
  items: Offer[];
  at: number;
  makeT: number;
  stage: 'making' | 'ready' | 'collected';
  carrying: boolean;
}
interface Dine {
  stage: 'party' | 'waiting' | 'called' | 'seated' | 'ordering' | 'cooking' | 'eating' | 'asking' | 'bill' | 'paid';
  party: number;
  table: number;
  seat: Seat | null;
  readyAt: number;
  ordered: Offer[];
  /** What has been ordered but not yet served, by course. */
  pending: Course[];
  cart: Offer[];
  tab: Course;
  course: Course | null;
  cookDone: number;
  eatLeft: number;
  eatTotal: number;
  waiterBusy: boolean;
  billPaid: boolean;
  firedAt: number;
  note: string;
  /** Dishes standing on the table now. */
  onTable: Offer[];
  lastCourseDone: number;
}
type Me = { mode: 'walk' } | { mode: 'sit'; seat: { x: number; y: number; yaw: number }; kind: 'eat' | 'wait' | 'chair' | 'film' | 'read' | 'free' } | { mode: 'run'; left: number } | { mode: 'laundry' };

const SPEED = 2.1;
const UNI = [0xe8e8e8, 0xd9481f, 0x2a6aa0, 0x2a8a5a];
const money = (n: number): string => `$${(Math.round(n * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0 })}`;

export class PlaceClient {
  active = false;
  arch!: Arch;
  layout!: Layout;
  bid = '';
  label = '';
  prompt = '';
  private t = 0;
  private roomMesh = new Map<string, GpuMesh>();
  private props = new Map<string, GpuMesh>();
  private tray: GpuMesh | null = null;
  private bl: ReturnType<typeof blocks> = [];
  private grid: { nx: number; ny: number; cell: number; open: boolean[] } | null = null;
  staff: Npc[] = [];
  guests: Guest[] = [];
  orders: Order[] = [];
  held: Offer[] = [];
  cart: Offer[] = [];
  private nextOrder = 1;
  me: Me = { mode: 'walk' };
  dine: Dine | null = null;
  private eatLeft = 0;
  private eatTotal = 0;
  private svc: { offer: Offer; stage: 'paid' | 'doing' | 'done'; left: number; total: number } | null = null;
  private wash: { left: number; done: boolean } | null = null;
  private hudKey = '';
  private guestClock = 0;
  private nextGuestId = 1;
  private tableState: Array<'free' | 'guests' | 'dirty' | 'yours'> = [];
  private filmT = 0;

  constructor(private readonly ctx: PlaceCtx) {
    const s = document.createElement('style');
    s.textContent = `#w-place{position:absolute;inset:0;pointer-events:none;font:600 13px/1.35 system-ui,sans-serif;color:#fff}#w-place.hidden{display:none}
#w-place .pl-top{position:absolute;left:12px;top:134px;background:#000b;border-radius:10px;padding:8px 12px;max-width:290px}#w-place .pl-top b{font-size:15px}
#w-place .pl-top .m{opacity:.72;font-weight:500}#w-place .pl-line{margin-top:5px}#w-place .pl-bar{height:6px;border-radius:3px;background:#fff3;margin-top:3px;overflow:hidden}#w-place .pl-bar i{display:block;height:100%;background:#4ad28a}`;
    document.head.append(s);
  }

  // ------------------------------------------------------------------ entering and leaving
  enter(b: Building): boolean {
    const id = archIdFor(b);
    const arch = id ? ARCHES[id] : null;
    if (!arch) return false;
    this.arch = arch;
    this.bid = b.id;
    this.label = b.label;
    if (!this.layouts.has(arch.id)) this.layouts.set(arch.id, buildLayout(arch));
    this.layout = this.layouts.get(arch.id)!;
    this.bl = blocks(this.layout);
    this.grid = null;
    this.active = true;
    this.t = 0;
    this.orders = [];
    this.held = [];
    this.cart = [];
    this.dine = null;
    this.svc = null;
    this.wash = null;
    this.me = { mode: 'walk' };
    this.eatLeft = 0;
    this.nextOrder = 1;
    this.guests = [];
    this.hudKey = '';
    const wk = this.ctx.walker;
    wk.x = this.layout.w / 2;
    wk.y = 1.4;
    wk.yaw = Math.PI / 2;
    wk.z = 0;
    this.spawnStaff();
    this.spawnGuests();
    this.ctx.hud.classList.remove('hidden');
    const h = hourAt(this.ctx.now());
    if (this.arch.flow !== 'desk' && !isOpen(this.arch, h)) this.ctx.toast(`${this.label} is closed (open ${clockText(this.arch.open[0])} to ${clockText(this.arch.open[1] % 24)}). The staff are tidying up.`, 3800);
    else this.ctx.toast(`${this.label}  ·  ${clockText(h)}`, 2200);
    return true;
  }
  private layouts = new Map<string, Layout>();

  leave(): void {
    this.active = false;
    this.ctx.hud.classList.add('hidden');
    this.ctx.setTags([]);
  }

  /** Walking out of the door. Returns false (and says why) if you have not paid yet. */
  tryLeave(): boolean {
    const d = this.dine;
    if (d && d.ordered.length && !d.billPaid) {
      this.ctx.toast('Your waiter stops you politely: you have not paid the bill yet!', 3000);
      this.ctx.walker.y = 1.2;
      if (this.me.mode === 'walk') this.billPanel();
      return false;
    }
    if (this.held.length) {
      for (const o of this.held) this.ctx.wallet.boost(o.mood, o.fill, o.energy ?? 0);
      this.ctx.toast(`You ate your ${this.held.map((o) => o.name.toLowerCase()).join(' and ')} on the way out.`, 3000);
      this.held = [];
    }
    return true;
  }

  // ------------------------------------------------------------------ staff and guests
  private npc(role: string, name: string, color: number, p: Pt): Npc {
    return { id: hash(name, role, this.arch.id) % 90000, role, name, color, x: p.x, y: p.y, yaw: p.yaw, home: { ...p }, steps: [], path: null, carry: [], working: 0, say: '', sayT: 0, moving: false, stride: 0 };
  }

  private spawnStaff(): void {
    const a = this.arch;
    const l = this.layout;
    this.staff = [];
    const col = a.uniform;
    const clerk = l.host ?? l.clerk;
    this.staff.push(this.npc(a.flow === 'sitdown' ? 'host' : a.clerkRole, staffName(a.id, 0), col, clerk));
    l.cooks.forEach((c, i) => this.staff.push(this.npc('cook', staffName(a.id, 1 + i), i === 0 && a.flow === 'sitdown' ? 0xf4f4f0 : col, c)));
    if (a.flow === 'sitdown') {
      this.staff.push(this.npc('waiter', staffName(a.id, 10), 0x202428, l.waiterIdle!));
      this.staff.push(this.npc('waiter', staffName(a.id, 11), 0x202428, { x: l.waiterIdle!.x + 3, y: l.waiterIdle!.y + 0.2, yaw: l.waiterIdle!.yaw }));
    }
    if (l.servant) this.staff.push(this.npc(a.clerkRole === 'Barber' ? 'barber' : a.clerkRole.toLowerCase(), staffName(a.id, 20), col, l.servant));
    l.extras.forEach((p, i) => this.staff.push(this.npc(i === 2 && a.fixtures === 'tellers' ? 'advisor' : a.clerkRole.toLowerCase(), staffName(a.id, 30 + i), col, p)));
    if (a.flow === 'desk' || a.flow === 'retail') {
      // a second person stocking the shelves, the way every shop seems to have one
      const s = l.spots.find((q) => q.kind === 'shelf');
      if (s && a.flow === 'retail') this.staff.push(this.npc('stock', staffName(a.id, 40), col, { x: s.x + 0.6, y: s.y + 0.2, yaw: 0 }));
    }
  }

  private spawnGuests(): void {
    const a = this.arch;
    const l = this.layout;
    const now = this.ctx.now();
    const occ = occupancy(a, hourAt(now), dayAt(now));
    this.tableState = l.tables.map(() => 'free');
    if (a.flow === 'sitdown' || a.flow === 'quick') {
      const taken = a.flow === 'sitdown' ? tablesTaken(a, now).taken : Math.round(Math.min(1, occ) * l.tables.length * 0.75);
      const order = l.tables.map((_, i) => i).sort((p, q) => hash(a.id, dayAt(now), p) - hash(a.id, dayAt(now), q));
      for (let k = 0; k < Math.min(taken, l.tables.length); k++) this.seatGuest(order[k], true);
    }
    if (a.flow === 'quick' || a.flow === 'retail' || a.flow === 'service' || a.flow === 'desk') {
      const q = a.flow === 'quick' ? Math.round(occ * 2.2) : rnd(hash(a.id, Math.floor(now / 20000))) < occ ? 1 : 0;
      for (let i = 0; i < q; i++) this.queueGuest(i);
    }
  }

  private newGuest(x: number, y: number, yaw: number): Guest {
    const id = this.nextGuestId++;
    return { id: 700 + id, color: [0x3b82c4, 0xc4453b, 0x3ba35c, 0x8e5bc4, 0xd0b43a, 0x2fa8a8, 0xc45b9a, 0x6b7280][hash(this.arch.id, id) % 8], x, y, yaw, pose: 'stand', state: 'queue', timer: 4 + rnd(id * 7) * 9, table: -1, path: null, target: null, moving: false, stride: 0, dish: null };
  }

  private seatGuest(table: number, instant: boolean): void {
    const l = this.layout;
    const t = l.tables[table];
    if (!t || this.tableState[table] === 'guests') return;
    this.tableState[table] = 'guests';
    const n = this.arch.flow === 'sitdown' ? 1 + (hash(this.arch.id, table, Math.floor(this.t / 30)) % 3) : 1;
    for (let k = 0; k < Math.min(n, t.seats.length); k++) {
      const s = t.seats[k];
      const g = this.newGuest(instant ? s.x : l.w / 2, instant ? s.y : 0.2, s.yaw);
      g.state = 'sit';
      g.pose = 'sit';
      g.table = table;
      g.timer = 25 + rnd(hash(table, k, this.guests.length)) * 50;
      const dishes = this.arch.offers.filter((o) => o.course !== 'drink');
      g.dish = dishes[hash(this.arch.id, table, k, this.nextGuestId) % Math.max(1, dishes.length)] ?? null;
      if (!instant) {
        g.state = 'enter';
        g.pose = 'stand';
        g.target = { x: s.x, y: s.y, yaw: s.yaw };
      }
      this.guests.push(g);
    }
  }

  private queueGuest(i: number): void {
    const l = this.layout;
    const g = this.newGuest(l.customer.x + (i % 2 ? 1 : -1) * (0.9 + i * 0.3), l.customer.y - 0.6 - Math.floor(i / 2) * 0.9, l.customer.yaw);
    g.state = 'queue';
    this.guests.push(g);
  }

  // ------------------------------------------------------------------ pathfinding for the staff and guests
  private gridFor(): { nx: number; ny: number; cell: number; open: boolean[] } {
    if (this.grid) return this.grid;
    const l = this.layout;
    const cell = 0.3;
    const nx = Math.ceil(l.w / cell) + 1;
    const ny = Math.ceil(l.d / cell) + 1;
    const open: boolean[] = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) open.push(!roomBlocked(l, this.bl, i * cell, j * cell, 0.2) || (j * cell < 0.5 && Math.abs(i * cell - l.w / 2) < 1.1));
    this.grid = { nx, ny, cell, open };
    return this.grid;
  }

  private findPath(from: { x: number; y: number }, to: { x: number; y: number }): Array<{ x: number; y: number }> {
    const g = this.gridFor();
    const { nx, ny, cell, open } = g;
    const cl = (v: number, n: number) => Math.max(0, Math.min(n - 1, v));
    const ci = (x: number, y: number) => cl(Math.round(y / cell), ny) * nx + cl(Math.round(x / cell), nx);
    // if a point sits on a blocked cell (a seat tucked under a table), search from the nearest open one
    const nearestOpen = (idx: number): number => {
      if (open[idx]) return idx;
      let best = idx;
      let bd = Infinity;
      const ix = idx % nx;
      const iy = Math.floor(idx / nx);
      for (let r = 1; r < 6 && bd === Infinity; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const x = ix + dx;
        const y = iy + dy;
        if (x < 0 || y < 0 || x >= nx || y >= ny || !open[y * nx + x]) continue;
        const dd = dx * dx + dy * dy;
        if (dd < bd) {
          bd = dd;
          best = y * nx + x;
        }
      }
      return best;
    };
    const s = nearestOpen(ci(from.x, from.y));
    const e = nearestOpen(ci(to.x, to.y));
    const prev = new Map<number, number>();
    const cost = new Map<number, number>([[s, 0]]);
    const openSet: Array<{ i: number; f: number }> = [{ i: s, f: 0 }];
    const hh = (i: number) => Math.hypot((i % nx) - (e % nx), Math.floor(i / nx) - Math.floor(e / nx));
    while (openSet.length) {
      let bi = 0;
      for (let k = 1; k < openSet.length; k++) if (openSet[k].f < openSet[bi].f) bi = k;
      const cur = openSet.splice(bi, 1)[0].i;
      if (cur === e) break;
      const cx = cur % nx;
      const cy = Math.floor(cur / nx);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= nx || y >= ny) continue;
        const ni = y * nx + x;
        if (!open[ni]) continue;
        if (dx && dy && (!open[cy * nx + x] || !open[y * nx + cx])) continue;
        const c = (cost.get(cur) ?? 0) + Math.hypot(dx, dy);
        if (c < (cost.get(ni) ?? Infinity)) {
          cost.set(ni, c);
          prev.set(ni, cur);
          openSet.push({ i: ni, f: c + hh(ni) });
        }
      }
    }
    const out: Array<{ x: number; y: number }> = [];
    if (e !== s && !prev.has(e)) return [{ x: to.x, y: to.y }];
    for (let c = e; c !== s; c = prev.get(c)!) out.push({ x: (c % nx) * cell, y: Math.floor(c / nx) * cell });
    out.reverse();
    // thin out straight runs
    const slim = out.filter((_, i) => i % 2 === 1 || i === out.length - 1);
    slim.push({ x: to.x, y: to.y });
    return slim;
  }

  private walk<T extends { x: number; y: number; yaw: number; moving: boolean; stride: number; path: Array<{ x: number; y: number }> | null }>(n: T, dt: number, target: { x: number; y: number }, speed = SPEED): boolean {
    if (!n.path) n.path = this.findPath(n, target);
    const p = n.path[0];
    if (!p) {
      n.path = null;
      n.moving = false;
      return true;
    }
    const dx = p.x - n.x;
    const dy = p.y - n.y;
    const dist = Math.hypot(dx, dy);
    const step = speed * dt;
    n.moving = true;
    if (dist <= step) {
      n.x = p.x;
      n.y = p.y;
      n.path.shift();
      if (!n.path.length) {
        n.path = null;
        n.moving = false;
        return true;
      }
    } else {
      n.x += (dx / dist) * step;
      n.y += (dy / dist) * step;
      n.yaw = Math.atan2(dy, dx);
      n.stride += step;
    }
    return false;
  }

  private runSteps(n: Npc, dt: number): void {
    n.working = Math.max(0, n.working - dt);
    n.sayT = Math.max(0, n.sayT - dt);
    const s = n.steps[0];
    if (!s) {
      n.moving = false;
      return;
    }
    if ('go' in s) {
      if (this.walk(n, dt, s.go)) n.steps.shift();
    } else if ('wait' in s) {
      n.moving = false;
      s.wait -= dt;
      if (s.wait <= 0) n.steps.shift();
    } else if ('face' in s) {
      n.yaw = s.face;
      n.steps.shift();
    } else {
      n.steps.shift();
      s.fn();
    }
  }

  private say(n: Npc | undefined, text: string, secs = 4): void {
    if (!n) return;
    n.say = text;
    n.sayT = secs;
  }

  private byRole(role: string, i = 0): Npc | undefined {
    return this.staff.filter((n) => n.role === role)[i];
  }
  private get clerkNpc(): Npc {
    return this.staff[0];
  }

  // ------------------------------------------------------------------ the main loop
  /** For the world server: where you are in the room and whether you are sitting. */
  get netPose(): Pose {
    return this.me.mode === 'sit' ? 'sit' : 'stand';
  }

  update(dt: number, inp: { forward: number; strafe: number; turn: number; run: boolean }, blockedUi: boolean): void {
    if (!this.active) return;
    this.t += dt;
    for (const n of this.staff) this.runSteps(n, dt);
    this.updateGuests(dt);
    this.updateOrders(dt);
    this.updateDine(dt);
    this.updateService(dt);
    this.updateEating(dt);
    const wk = this.ctx.walker;
    const l = this.layout;
    if (this.me.mode === 'walk') {
      if (!blockedUi) wk.step(dt, inp, (x, y) => roomBlocked(l, this.bl, x, y, 0.28));
      else wk.moving = false;
      if (wk.y < -0.35 && this.tryLeave()) return void this.ctx.exit();
    } else if (this.me.mode === 'sit') {
      wk.moving = false;
      if (!blockedUi && (inp.forward || inp.strafe) && this.canStand()) this.stand();
    } else if (this.me.mode === 'run') {
      this.me.left -= dt;
      wk.moving = true;
      wk.stride += dt * 3.0;
    }
    this.prompt = blockedUi ? '' : this.computePrompt();
    this.updateHud();
  }

  private canStand(): boolean {
    if (this.me.mode !== 'sit') return true;
    if (this.me.kind === 'film' || this.me.kind === 'chair' || this.me.kind === 'read') return false; // wait until it is over
    if (this.dine && ['ordering', 'cooking', 'eating', 'asking', 'bill', 'seated'].includes(this.dine.stage) && !this.dine.billPaid && this.dine.ordered.length) return false;
    return true;
  }

  private stand(): void {
    if (this.me.mode !== 'sit') return;
    const wk = this.ctx.walker;
    const s = this.me.seat;
    wk.x = s.x - Math.cos(s.yaw) * 0.55;
    wk.y = s.y - Math.sin(s.yaw) * 0.55;
    if (roomBlocked(this.layout, this.bl, wk.x, wk.y, 0.28)) {
      wk.x = s.x + Math.cos(s.yaw) * 0.65;
      wk.y = s.y + Math.sin(s.yaw) * 0.65;
    }
    this.me = { mode: 'walk' };
    this.eatLeft = 0;
    if (this.dine && this.dine.stage === 'waiting') return;
  }

  private sitAt(seat: { x: number; y: number; yaw: number }, kind: 'eat' | 'wait' | 'chair' | 'film' | 'read' | 'free'): void {
    const wk = this.ctx.walker;
    this.me = { mode: 'sit', seat, kind };
    wk.x = seat.x;
    wk.y = seat.y;
    wk.yaw = seat.yaw;
    wk.moving = false;
  }

  // ------------------------------------------------------------------ guests coming and going
  private updateGuests(dt: number): void {
    const l = this.layout;
    this.guestClock += dt;
    for (const g of [...this.guests]) {
      g.timer -= dt;
      if (g.state === 'enter') {
        if (g.target && this.walk(g, dt, g.target, 1.8)) {
          g.state = 'sit';
          g.pose = 'sit';
          g.x = g.target.x;
          g.y = g.target.y;
          g.yaw = g.target.yaw;
          g.timer = 25 + rnd(hash(g.id, 3)) * 40;
        }
      } else if (g.state === 'sit') {
        g.moving = false;
        if (g.timer <= 0 && g.table >= 0 && this.tableState[g.table] !== 'yours') {
          g.state = 'leave';
          g.pose = 'stand';
          g.dish = null;
          g.target = { x: l.w / 2, y: -0.8, yaw: 0 };
        }
      } else if (g.state === 'leave') {
        if (g.target && this.walk(g, dt, g.target, 1.9)) {
          this.guests.splice(this.guests.indexOf(g), 1);
          if (g.table >= 0 && !this.guests.some((o) => o.table === g.table && o.state !== 'leave')) this.tableState[g.table] = this.tableState[g.table] === 'yours' ? 'yours' : 'free';
        }
      } else if (g.state === 'queue') {
        g.moving = false;
        if (g.timer <= 0) {
          // served: off to a table with a bag, or out of the door
          const free = l.tables.findIndex((_, i) => this.tableState[i] === 'free');
          if (this.arch.flow === 'quick' && free >= 0 && rnd(hash(g.id, 9)) < 0.6) {
            this.guests.splice(this.guests.indexOf(g), 1);
            this.seatGuestAt(free, g);
          } else {
            g.state = 'leave';
            g.target = { x: l.w / 2, y: -0.8, yaw: 0 };
          }
        }
      }
    }
    // new arrivals follow the busy-ness of the hour
    if (this.guestClock > 6) {
      this.guestClock = 0;
      const now = this.ctx.now();
      const want = occupancy(this.arch, hourAt(now), dayAt(now));
      const open = this.arch.flow === 'desk' || isOpen(this.arch, hourAt(now));
      if (!open) return;
      if ((this.arch.flow === 'sitdown' || this.arch.flow === 'quick') && rnd(hash(this.t, 'g')) < want) {
        const free = l.tables.findIndex((_, i) => this.tableState[i] === 'free');
        if (free >= 0 && (this.arch.flow === 'quick' || !(this.dine && this.dine.stage === 'waiting'))) this.seatGuest(free, false);
      } else if (this.arch.flow !== 'sitdown' && this.guests.filter((g) => g.state === 'queue').length < 3 && rnd(hash(this.t, 'q')) < want * 0.8) {
        const g = this.newGuest(l.w / 2, 0.4, N);
        g.state = 'enter';
        g.target = { x: l.customer.x + (this.guests.length % 2 ? 1 : -1) * (0.8 + this.guests.length * 0.25), y: l.customer.y - 0.7, yaw: l.customer.yaw };
        this.guests.push(g);
        g.state = 'queue';
        g.timer = 7 + rnd(g.id) * 10;
        g.x = g.target.x;
        g.y = 0.4;
        g.path = null;
        // walk in first, then wait
        (g as Guest & { walkIn?: boolean }).walkIn = true;
      }
    }
    for (const g of this.guests) {
      const w = g as Guest & { walkIn?: boolean };
      if (w.walkIn && g.target) {
        if (this.walk(g, dt, g.target, 1.8)) w.walkIn = false;
      }
    }
  }

  private seatGuestAt(table: number, from: Guest): void {
    const t = this.layout.tables[table];
    if (!t) return;
    this.tableState[table] = 'guests';
    const s = t.seats[0];
    from.state = 'enter';
    from.target = { x: s.x, y: s.y, yaw: s.yaw };
    from.table = table;
    from.dish = this.arch.offers[hash(from.id) % this.arch.offers.length] ?? null;
    this.guests.push(from);
  }

  // ------------------------------------------------------------------ quick counters and shops: orders
  private updateOrders(dt: number): void {
    const l = this.layout;
    const a = this.arch;
    for (const o of this.orders) {
      if (o.stage !== 'making') continue;
      if (this.t - o.at < o.makeT) {
        // the cooks work: face their station and bob
        const cooks = this.staff.filter((n) => n.role === 'cook');
        o.items.forEach((_, j) => {
          const c = cooks[j % Math.max(1, cooks.length)];
          if (c) c.working = 0.3;
        });
        if (!cooks.length) this.clerkNpc.working = 0.3;
      } else if (!o.carrying) {
        o.carrying = true;
        const clerk = this.clerkNpc;
        const tray = l.tray ?? { x: l.customer.x + 0.7, y: l.customer.y + 1.2, yaw: 0 };
        const stand = { x: tray.x, y: (l.tray ? l.tray.y + 1.0 : l.clerk.y), yaw: -Math.PI / 2 };
        const station = a.flow === 'quick' || a.flow === 'sitdown' ? l.cooks[0] : null;
        const steps: Step[] = [];
        if (station) steps.push({ go: { x: station.x, y: station.y - 0.6 } }, { wait: 0.5 }, { fn: () => (clerk.carry = o.items.map((i) => ({ kind: i.prop, col: i.col }))) });
        else steps.push({ wait: 0.8 }, { fn: () => (clerk.carry = o.items.map((i) => ({ kind: i.prop, col: i.col }))) });
        steps.push({ go: { x: stand.x, y: stand.y } }, { fn: () => { clerk.carry = []; o.stage = 'ready'; this.say(clerk, `Order ${o.n}! Order ${o.n} is ready!`, 5); this.ctx.toast(`Order ${o.n} is ready at the counter.`, 3000); } }, { go: { x: l.clerk.x, y: l.clerk.y } }, { face: l.clerk.yaw });
        clerk.steps = steps;
      }
    }
    void dt;
  }

  private ticketsText(): string[] {
    return this.orders.filter((o) => o.stage !== 'collected').map((o) => `Order ${o.n}: ${o.items.map((i) => i.name).join(', ')} — ${o.stage === 'ready' ? 'READY, collect it!' : o.carrying ? 'on its way…' : `${Math.max(0, Math.ceil(o.makeT - (this.t - o.at)))} s`}`);
  }

  // ------------------------------------------------------------------ sit-down restaurants
  private freeTable(): number {
    const l = this.layout;
    let i = l.tables.findIndex((_, k) => this.tableState[k] === 'free');
    if (i < 0) i = l.tables.findIndex((_, k) => this.tableState[k] === 'dirty');
    return i;
  }

  private updateDine(dt: number): void {
    const d = this.dine;
    if (!d) return;
    const l = this.layout;
    const host = this.clerkNpc;
    const now = this.ctx.now();
    if (d.stage === 'waiting') {
      if (this.t >= d.readyAt) {
        // a table frees up: some other party stands and leaves, or one was free all along
        let ti = this.freeTable();
        if (ti < 0) {
          const g = this.guests.find((q) => q.state === 'sit' && q.table >= 0);
          if (g) {
            for (const o of this.guests) if (o.table === g.table && o.state === 'sit') {
              o.state = 'leave';
              o.pose = 'stand';
              o.dish = null;
              o.target = { x: l.w / 2, y: -0.8, yaw: 0 };
            }
            ti = g.table;
          } else ti = 0;
        }
        d.table = ti;
        this.tableState[ti] = 'yours';
        for (const o of this.guests) if (o.table === ti && o.state === 'sit') {
          o.state = 'leave';
          o.pose = 'stand';
          o.dish = null;
          o.target = { x: l.w / 2, y: -0.8, yaw: 0 };
        }
        d.stage = 'called';
        const t = l.tables[ti];
        this.say(host, `Table for ${d.party}! Right this way.`, 6);
        host.steps = [{ go: { x: t.x - 1.3, y: t.y - 0.2 } }, { face: 0 }, { wait: 40 }, { go: { x: l.host!.x, y: l.host!.y } }, { face: l.host!.yaw }];
        this.ctx.toast(`Your table is ready: follow ${host.name} (E or F at the table to sit).`, 4000);
      }
    }
    if (d.stage === 'cooking') {
      d.cookDone -= dt;
      const cooks = this.staff.filter((n) => n.role === 'cook');
      cooks.forEach((c) => (c.working = 0.3));
      if (d.cookDone <= 0) this.serve();
    }
    if (d.stage === 'eating') {
      d.eatLeft -= dt;
      if (d.eatLeft <= 0) this.finishCourse();
    }
    void now;
  }

  private hostTalk(): void {
    const h = this.clerkNpc;
    const a = this.arch;
    const now = this.ctx.now();
    if (!isOpen(a, hourAt(now))) {
      this.say(h, `We're closed. Come back at ${clockText(a.open[0])}.`);
      return this.ctx.panel({ id: 'pl:closed', title: this.label.toUpperCase(), lines: [`${h.name}: "We're closed right now. We open at ${clockText(a.open[0])}."`], buttons: [{ id: 'close', label: 'OK' }] });
    }
    const d = this.dine;
    if (d && ['waiting'].includes(d.stage)) return this.waitPanel();
    if (d && d.stage === 'called') return this.ctx.toast(`${h.name}: "Your table is ready! This way, please."`, 2500);
    const res = reservationAt(this.ctx.wallet.data.reservations, this.bid, now);
    const lines = [`${h.name} (host): "${a.greet}"`, `${a.tables - tablesTaken(a, now).taken} of ${a.tables} tables free right now.`];
    if (res) lines.push(`You have a reservation for ${res.party} at ${clockText(hourAt(res.at))}.`);
    const buttons: PanelSpec['buttons'] = [];
    for (let p = 1; p <= 4; p++) buttons.push({ id: `party:${p}`, label: res ? `Check in: table for ${p}${p === res.party ? '  (your booking)' : ''}` : `A table for ${p}`, cls: res && p === res.party ? 'go' : undefined });
    buttons.push({ id: 'reserve', label: 'Make a reservation for later' }, { id: 'chat', label: 'Chat with the host' }, { id: 'close', label: 'Never mind' });
    this.ctx.panel({ id: 'pl:host', title: this.label.toUpperCase(), lines, buttons });
  }

  private waitPanel(): void {
    const d = this.dine!;
    this.ctx.panel({ id: 'pl:wait', title: 'WAITING FOR A TABLE', lines: [`${this.clerkNpc.name}: "It will be about ${Math.max(1, Math.ceil(d.readyAt - this.t))} more minutes. Take a seat on the bench, we'll call you."`, 'In this town one real second is one minute on the clock.'], buttons: [{ id: 'wait:ok', label: 'Okay, I will wait', cls: 'go' }, { id: 'wait:leave', label: 'Cancel and leave the queue', cls: 'warn' }, { id: 'reserve', label: 'Reserve a table for later instead' }] });
  }

  private reservePanel(party: number): void {
    const a = this.arch;
    const now = this.ctx.now();
    const slots = reservationSlots(a, now);
    this.ctx.panel({ id: 'pl:reserve', title: 'RESERVE A TABLE', lines: [`${this.clerkNpc.name}: "For how many, and when?" Table for ${party}.`, 'A booking holds your table from half an hour before until an hour after.'], buttons: [...slots.map((s) => ({ id: `book:${party}:${s}`, label: `${clockText(hourAt(s))}  (in ${Math.max(1, Math.round((s - now) / 60000))} h)` })), ...[1, 2, 3, 4].filter((p) => p !== party).map((p) => ({ id: `partyres:${p}`, label: `Change to a table for ${p}` })), { id: 'close', label: 'Never mind' }] });
  }

  private sitDownRequest(party: number): void {
    const a = this.arch;
    const now = this.ctx.now();
    const res = reservationAt(this.ctx.wallet.data.reservations, this.bid, now);
    const wait = res ? 0 : waitForTable(a, now, party);
    const h = this.clerkNpc;
    const mk = (stage: Dine['stage'], readyAt: number): Dine => ({ stage, party, table: -1, seat: null, readyAt, ordered: [], pending: [], cart: [], tab: 'drink', course: null, cookDone: 0, eatLeft: 0, eatTotal: 0, waiterBusy: false, billPaid: false, firedAt: 0, note: '', onTable: [], lastCourseDone: 0 });
    if (res) {
      this.ctx.wallet.dropReservation(res.place, res.at);
      this.say(h, `Yes, of course, your booking. Right this way!`, 5);
    }
    if (wait <= 0) {
      let ti = this.freeTable();
      if (ti < 0) ti = 0;
      this.dine = mk('called', 0);
      this.dine.table = ti;
      this.tableState[ti] = 'yours';
      for (const o of this.guests) if (o.table === ti && o.state === 'sit') {
        o.state = 'leave';
        o.pose = 'stand';
        o.dish = null;
        o.target = { x: this.layout.w / 2, y: -0.8, yaw: 0 };
      }
      const t = this.layout.tables[ti];
      this.say(h, res ? 'Your table is ready, this way.' : `A table for ${party}? Of course, this way.`, 5);
      h.steps = [{ go: { x: t.x - 1.3, y: t.y - 0.2 } }, { face: 0 }, { wait: 40 }, { go: { x: this.layout.host!.x, y: this.layout.host!.y } }, { face: this.layout.host!.yaw }];
      this.ctx.closePanel();
      this.ctx.toast(`Follow ${h.name} to your table, then press E or F next to it to sit.`, 4500);
    } else {
      this.dine = mk('waiting', this.t + wait);
      this.say(h, `About ${wait} minutes. Have a seat, we'll call you.`, 6);
      this.waitPanel();
    }
  }

  private tableSeatNear(): { seat: Seat; dist: number } | null {
    const d = this.dine;
    if (!d || d.table < 0) return null;
    const t = this.layout.tables[d.table];
    const wk = this.ctx.walker;
    let best: { seat: Seat; dist: number } | null = null;
    for (const s of t.seats) {
      const dist = Math.hypot(s.x - wk.x, s.y - wk.y);
      if (!best || dist < best.dist) best = { seat: s, dist };
    }
    return best && best.dist < 2.4 ? best : null;
  }

  private sitAtTable(): void {
    const d = this.dine!;
    const n = this.tableSeatNear();
    if (!n) return;
    d.seat = n.seat;
    this.sitAt(n.seat, 'eat');
    d.stage = 'seated';
    const host = this.clerkNpc;
    if (this.layout.host) host.steps = [{ go: { x: this.layout.host.x, y: this.layout.host.y } }, { face: this.layout.host.yaw }];
    this.waiterComes();
  }

  private waiterComes(): void {
    const d = this.dine!;
    const w = this.byRole('waiter', 0)!;
    const t = this.layout.tables[d.table];
    const other = t.seats.find((s) => s !== d.seat) ?? t.seats[0];
    d.waiterBusy = true;
    w.steps = [{ go: { x: other.x + (other.x > t.x ? 0.4 : -0.4), y: other.y + (other.y > t.y ? 0.35 : -0.35) } }, { fn: () => { w.yaw = Math.atan2(t.y - w.y, t.x - w.x) + (d.seat ? 0 : 0); const me = this.ctx.walker; w.yaw = Math.atan2(me.y - w.y, me.x - w.x); } }, { fn: () => { this.say(w, `Hi, I'm ${w.name}, I'll be your server tonight. Can I start you with some drinks?`, 7); d.stage = 'ordering'; d.waiterBusy = false; this.orderPanel(); } }];
  }

  private orderPanel(): void {
    const d = this.dine!;
    const a = this.arch;
    const w = this.byRole('waiter', 0)!;
    const tabs = COURSE_ORDER.map((c) => ({ id: `tab:${c}`, label: `${COURSE_NAME[c]}${d.cart.some((o) => o.course === c) ? ' •' : ''}`, on: d.tab === c }));
    const cards = a.offers.filter((o) => o.course === d.tab).map((o) => ({ id: `add:${o.id}`, label: o.name, sub: money(o.price), on: d.cart.some((c) => c.id === o.id) }));
    const tab = total(d.ordered) + total(d.cart);
    const lines = [w.sayT > 0 && w.say ? `${w.name}: "${w.say}"` : `${w.name}: "What can I get you?"`, d.cart.length ? `Your order so far: ${d.cart.map((c) => c.name).join(', ')}.` : 'Tap a dish to add it, tap again to remove it.', `Tab so far ${money(tab)} (you pay when you ask for the bill).`];
    const ordered = d.ordered.length > 0;
    this.ctx.panel({
      id: 'pl:order',
      title: `${this.label.toUpperCase()}  ·  TABLE ${d.table + 1}`,
      lines,
      tabs,
      cards,
      buttons: [{ id: 'send', label: d.cart.length ? `Send to the kitchen  ·  ${d.cart.length} item${d.cart.length > 1 ? 's' : ''}  ·  ${money(total(d.cart))}` : 'Send to the kitchen', cls: 'go', disabled: !d.cart.length }, ...(ordered ? [{ id: 'bill', label: 'Could we have the bill, please?' }] : []), { id: 'minute', label: 'Give me a minute' }],
    });
  }

  private sendOrder(): void {
    const d = this.dine!;
    if (!d.cart.length) return;
    const w = this.ctx.wallet;
    if (w.money < total(d.ordered) + total(d.cart)) {
      this.ctx.toast('You could not pay for all that. Take something off.', 2500);
      return this.orderPanel();
    }
    const waiter = this.byRole('waiter', 0)!;
    d.ordered.push(...d.cart);
    const fresh = d.cart;
    d.cart = [];
    this.ctx.closePanel();
    this.say(waiter, 'Lovely, I will put that straight in.', 4);
    const l = this.layout;
    waiter.steps = [{ go: { x: l.pass!.x, y: l.pass!.y } }, { fn: () => this.say(waiter, 'Ticket in, chef!', 3) }, { wait: 1 }, { go: { x: l.waiterIdle!.x, y: l.waiterIdle!.y } }];
    // courses are fired in order: drinks and the first food course now, the next ones when the table has finished the one before
    const have = new Set(d.ordered.map((o) => o.course ?? 'main'));
    d.pending = COURSE_ORDER.filter((c) => have.has(c) && !d.pending.includes(c) && !this.servedCourses.has(c));
    void fresh;
    if (d.stage === 'ordering' || d.stage === 'asking') this.fire();
  }
  private servedCourses = new Set<Course>();

  /** The kitchen starts the next courses that can start. */
  private fire(): void {
    const d = this.dine!;
    if (d.stage === 'cooking' || d.stage === 'eating') return;
    // drinks always first and quickest; then the next food course in order
    const next = d.pending.find((c) => c === 'drink') ?? d.pending.find((c) => c !== 'drink');
    if (!next) {
      d.stage = 'asking';
      return;
    }
    d.course = next;
    const group = d.ordered.filter((o) => (o.course ?? 'main') === next && !d.onTable.includes(o) && !this.eaten.has(o));
    d.cookDone = Math.max(3, prepTime(group)) + (next === 'drink' ? 0 : 1.5);
    d.stage = 'cooking';
    d.firedAt = this.t;
    d.pending = d.pending.filter((c) => c !== next);
    this.servedCourses.add(next);
  }
  private eaten = new Set<Offer>();

  private serve(): void {
    const d = this.dine!;
    const course = d.course!;
    const group = d.ordered.filter((o) => (o.course ?? 'main') === course && !this.eaten.has(o) && !d.onTable.includes(o));
    const waiter = this.byRole('waiter', 0)!;
    const l = this.layout;
    const t = l.tables[d.table];
    const other = t.seats.find((s) => s !== d.seat) ?? t.seats[0];
    d.stage = 'eating';
    d.eatLeft = 999;
    d.waiterBusy = true;
    waiter.steps = [
      { go: { x: l.pass!.x, y: l.pass!.y } },
      { fn: () => (waiter.carry = group.map((o) => ({ kind: o.prop, col: o.col }))) },
      { go: { x: other.x + (other.x > t.x ? 0.4 : -0.4), y: other.y + (other.y > t.y ? 0.35 : -0.35) } },
      { fn: () => {
        waiter.carry = [];
        d.onTable.push(...group);
        this.say(waiter, course === 'drink' ? 'Your drinks. Enjoy!' : course === 'dessert' ? 'Something sweet. Enjoy!' : `${group.map((g) => g.name).join(' and ')}. Enjoy your meal!`, 5);
        d.eatTotal = Math.max(5, 4 + group.length * 2.5);
        d.eatLeft = d.eatTotal;
        d.waiterBusy = false;
      } },
      { go: { x: l.waiterIdle!.x, y: l.waiterIdle!.y } },
    ];
  }

  private finishCourse(): void {
    const d = this.dine!;
    const dishes = [...d.onTable];
    for (const o of dishes) {
      this.eaten.add(o);
      this.ctx.wallet.boost(o.mood, o.fill, o.energy ?? 0);
    }
    d.onTable = [];
    d.lastCourseDone = this.t;
    d.stage = 'seated';
    if (dishes.length) this.ctx.toast(`You finish your ${dishes.map((o) => o.name.toLowerCase()).join(' and ')}. Mood +${dishes.reduce((s, o) => s + o.mood, 0)}.`, 2500);
    const w = this.byRole('waiter', 0)!;
    if (d.pending.length) {
      d.stage = 'seated';
      this.fire();
      return;
    }
    // nothing more is coming: the waiter asks what next (dessert, another drink, the bill)
    d.stage = 'asking';
    const t = this.layout.tables[d.table];
    const other = t.seats.find((s) => s !== d.seat) ?? t.seats[0];
    const hadDessert = d.ordered.some((o) => o.course === 'dessert');
    w.steps = [{ go: { x: other.x + (other.x > t.x ? 0.4 : -0.4), y: other.y + (other.y > t.y ? 0.35 : -0.35) } }, { fn: () => { this.say(w, hadDessert ? 'Can I get you anything else, or shall I bring the bill?' : 'Was everything alright? Would you like to see the dessert menu, or shall I bring the bill?', 8); d.tab = hadDessert ? 'drink' : 'dessert'; this.orderPanel(); } }];
  }

  private billPanel(): void {
    const d = this.dine;
    if (!d) return;
    const bill = total(d.ordered);
    const w = this.byRole('waiter', 0)!;
    this.ctx.panel({
      id: 'pl:bill',
      title: 'THE BILL',
      lines: [`${w.name}: "Here you are. No rush."`, ...d.ordered.map((o) => `${o.name}   ${money(o.price)}`), `Total ${money(bill)}`, 'Tip the waiter?'],
      buttons: [...TIPS.map((p) => ({ id: `tip:${p}`, label: p === 0 ? `No tip  ·  pay ${money(bill)}` : `${p}% tip (${money(tipFor(bill, p))})  ·  pay ${money(bill + tipFor(bill, p))}`, disabled: this.ctx.wallet.money < bill + tipFor(bill, p), cls: p === 15 ? ('go' as const) : undefined })), { id: 'close', label: 'Not yet' }],
    });
  }

  private payBill(pct: number): void {
    const d = this.dine!;
    const bill = total(d.ordered);
    const tip = tipFor(bill, pct);
    const wl = this.ctx.wallet;
    if (!wl.add(-(bill + tip))) return void this.ctx.toast('Not enough money for that.', 2000);
    d.billPaid = true;
    d.stage = 'paid';
    const r = tipReaction(pct);
    const w = this.byRole('waiter', 0)!;
    this.say(w, r.line, 6);
    if (r.mood) wl.boost(r.mood);
    this.ctx.closePanel();
    this.ctx.toast(`Paid ${money(bill)}${tip ? ` + ${money(tip)} tip` : ''}.  ${w.name}: "${r.line}"`, 4500);
    if (this.tableState[d.table] === 'yours') this.tableState[d.table] = 'dirty';
    this.eaten.clear();
    this.servedCourses.clear();
    const l = this.layout;
    w.steps = [{ wait: 1.5 }, { go: { x: l.waiterIdle!.x, y: l.waiterIdle!.y } }];
    setTimeout(() => void 0, 0);
    if (this.me.mode === 'sit') this.stand();
    this.dine = null;
    window.setTimeout(() => { if (this.tableState[d.table] === 'dirty') this.tableState[d.table] = 'free'; }, 4000);
  }

  // ------------------------------------------------------------------ talking
  /** Press E: do whatever is at hand. */
  interact(): void {
    if (!this.active) return;
    const wk = this.ctx.walker;
    if (this.me.mode === 'sit') {
      if (this.dine && this.dine.stage === 'ordering') return this.orderPanel();
      if (this.dine && this.dine.stage === 'asking') return this.orderPanel();
      if (this.dine && ['seated', 'cooking', 'eating'].includes(this.dine.stage)) {
        if (this.dine.ordered.length || true) return this.orderPanelOrBill();
      }
      return;
    }
    const s = this.nearSpot();
    if (!s) {
      const n = this.tableSeatNear();
      if (n && this.dine && this.dine.stage === 'called') return this.sitAtTable();
      return;
    }
    void wk;
    switch (s.kind) {
      case 'door':
        if (this.tryLeave()) this.ctx.exit();
        return;
      case 'host':
        return this.hostTalk();
      case 'counter':
        return this.counterTalk();
      case 'pickup':
        return this.collect();
      case 'shelf':
        return this.shelf(s);
      case 'service':
        return this.startService();
      case 'desk':
        return;
      case 'bench':
        return;
    }
  }

  private orderPanelOrBill(): void {
    const d = this.dine!;
    if (d.stage === 'seated' || d.stage === 'cooking' || d.stage === 'eating') {
      d.tab = d.tab ?? 'drink';
      return this.orderPanel();
    }
  }

  private nearSpot(): Spot | null {
    const wk = this.ctx.walker;
    let best: Spot | null = null;
    let bd = 1.7;
    for (const s of this.spotsNow()) {
      const dist = Math.hypot(s.x - wk.x, s.y - wk.y);
      if (dist < bd) {
        bd = dist;
        best = s;
      }
    }
    return best;
  }

  private spotsNow(): Spot[] {
    const l = this.layout;
    const out = l.spots.filter((s) => {
      if (s.kind === 'pickup') return this.orders.some((o) => o.stage === 'ready');
      if (s.kind === 'service') return !!this.svc || this.arch.fixtures === 'books' || this.arch.fixtures === 'machines' || !!this.wash;
      if (s.kind === 'shelf') return true;
      return true;
    });
    // at retail and service counters the finished order is handed over at the till itself
    if (this.arch.flow !== 'quick' && this.orders.some((o) => o.stage === 'ready')) out.unshift({ id: 'pickup', kind: 'pickup', x: l.customer.x, y: l.customer.y, label: 'collect your order' });
    return out;
  }

  private computePrompt(): string {
    if (this.me.mode === 'sit') {
      if (this.me.kind === 'film') return 'Enjoy the film…';
      if (this.me.kind === 'chair') return 'Sit tight…';
      if (this.me.kind === 'read') return 'Reading…';
      const d = this.dine;
      if (d?.stage === 'ordering' || d?.stage === 'asking') return 'E · talk to your waiter';
      if (d && d.stage !== 'paid' && !d.billPaid) return d.ordered.length ? 'E · order more or ask for the bill' : 'E · look at the menu';
      return 'W/S · stand up';
    }
    const wk = this.ctx.walker;
    if (this.dine?.stage === 'called' && this.tableSeatNear()) return 'E · sit at your table';
    if (this.held.length && this.freeSeatNear()) return `F · sit and eat your ${this.held.map((o) => o.name.toLowerCase()).join(' and ')}`;
    const s = this.nearSpot();
    void wk;
    if (!s) return this.held.length ? 'F near a table · sit and eat' : '';
    if (s.kind === 'counter') return `E · ${s.label}`;
    if (s.kind === 'host') return this.dine?.stage === 'waiting' ? 'E · check your wait' : `E · ${s.label}`;
    return `E · ${s.label}`;
  }

  private freeSeatNear(): { x: number; y: number; yaw: number } | null {
    const wk = this.ctx.walker;
    let best: { x: number; y: number; yaw: number } | null = null;
    let bd = 2.3;
    this.layout.tables.forEach((t, i) => {
      if (this.tableState[i] !== 'free' && this.tableState[i] !== 'dirty') return;
      for (const s of t.seats) {
        const d = Math.hypot(s.x - wk.x, s.y - wk.y);
        if (d < bd) {
          bd = d;
          best = s;
        }
      }
    });
    return best;
  }

  /** Press F: sit down or stand up. */
  toggleSeat(): void {
    if (!this.active) return;
    if (this.me.mode === 'sit') {
      if (this.canStand()) this.stand();
      return;
    }
    if (this.dine?.stage === 'called') return this.sitAtTable();
    const bench = this.nearBench();
    if (bench) return void this.sitAt(bench, 'wait');
    const s = this.freeSeatNear();
    if (s) {
      this.sitAt(s, 'free');
      if (this.held.length) this.startEating();
    }
  }

  private nearBench(): Seat | null {
    const wk = this.ctx.walker;
    return this.layout.bench.find((s) => Math.hypot(s.x - wk.x, s.y - wk.y) < 1.5) ?? null;
  }

  private eatAt: { x: number; y: number } | null = null;
  private startEating(): void {
    this.eatAt = { x: this.ctx.walker.x, y: this.ctx.walker.y };
    this.eatTotal = Math.max(5, 3 + this.held.length * 2.5);
    this.eatLeft = this.eatTotal;
    this.ctx.toast('You tuck in…', 1500);
  }
  private updateEating(dt: number): void {
    if (this.eatLeft <= 0) return;
    const wk = this.ctx.walker;
    if (this.me.mode !== 'sit' && this.eatAt && Math.hypot(wk.x - this.eatAt.x, wk.y - this.eatAt.y) > 1.2) {
      this.eatLeft = 0;
      this.ctx.toast('You walk off with your food. Eat it later (F at a table) or on the way out.', 2500);
      return;
    }
    this.eatLeft -= dt;
    if (this.eatLeft <= 0) {
      const got = this.held;
      this.held = [];
      for (const o of got) this.ctx.wallet.boost(o.mood, o.fill, o.energy ?? 0);
      this.ctx.toast(`You finish your ${got.map((o) => o.name.toLowerCase()).join(' and ')}. Mood +${got.reduce((s, o) => s + o.mood, 0)}, fullness +${got.reduce((s, o) => s + o.fill, 0)}.`, 3200);
    }
  }

  // ------------------------------------------------------------------ the counter conversation
  private counterTalk(): void {
    const a = this.arch;
    const h = this.clerkNpc;
    const now = this.ctx.now();
    if (a.flow === 'desk') return this.deskTalk();
    if (!isOpen(a, hourAt(now))) {
      this.say(h, `Sorry, we're closed. We open at ${clockText(a.open[0])}.`);
      return this.ctx.panel({ id: 'pl:closed', title: this.label.toUpperCase(), lines: [`${h.name}: "Sorry, we're closed. We open again at ${clockText(a.open[0])}."`], buttons: [{ id: 'close', label: 'OK' }] });
    }
    const part = hourAt(now);
    const hello = part < 11 ? 'Good morning!' : part < 17 ? 'Good afternoon!' : 'Good evening!';
    const lines = [`${h.name} (${h.role.toLowerCase()}): "${hello} ${a.greet}"`];
    const buttons: PanelSpec['buttons'] = [];
    if (a.offers.length) {
      if (a.flow === 'quick') buttons.push({ id: 'menu', label: 'I would like to order', cls: 'go' });
      else if (a.flow === 'retail') {
        if (this.cart.length) buttons.push({ id: 'ring', label: `Ring up my basket  ·  ${this.cart.length} item${this.cart.length > 1 ? 's' : ''}  ·  ${money(total(this.cart))}`, cls: 'go' }, { id: 'clearcart', label: 'Put everything back' });
        else lines.push('Pick things off the shelves (press E next to them), then bring them here to pay.');
        buttons.push({ id: 'menu', label: 'What do you recommend?' });
      } else buttons.push({ id: 'menu', label: a.fixtures === 'tellers' ? 'What can the bank do for me?' : 'What do you offer?', cls: 'go' });
    }
    if (a.desk === 'job' || a.desk === 'shop') buttons.push({ id: 'desk', label: a.desk === 'job' ? 'I want to work here / ask about the business' : 'Ask about work here' });
    buttons.push({ id: 'chat', label: 'Make small talk' }, { id: 'close', label: 'That is all, thanks' });
    this.say(h, `${hello} ${a.greet}`, 5);
    this.ctx.panel({ id: 'pl:talk', title: this.label.toUpperCase(), lines, buttons });
  }

  private deskTalk(): void {
    const a = this.arch;
    const h = this.clerkNpc;
    const lines = [`${h.name} (${a.clerkRole.toLowerCase()}): "${a.greet}"`];
    const labels: Record<Desk, string> = { job: 'Ask about jobs here', store: 'Browse the clothes and the fitting room', realty: 'Look at properties for sale', sports: 'Sports Center: scores, table and bets', intercom: 'Use the lobby intercom', shop: 'Ask about work here' };
    this.ctx.panel({ id: 'pl:talk', title: this.label.toUpperCase(), lines, buttons: [{ id: 'desk', label: labels[a.desk!], cls: 'go' }, { id: 'chat', label: 'Make small talk' }, { id: 'close', label: 'That is all, thanks' }] });
  }

  private menuPanel(): void {
    const a = this.arch;
    const h = this.clerkNpc;
    const quick = a.flow === 'quick';
    const retail = a.flow === 'retail';
    const cards = a.offers.map((o) => ({ id: `add:${o.id}`, label: o.name, sub: `${money(o.price)}${o.fill > 0 ? ` · fills ${o.fill}%` : ''}`, on: this.cart.some((c) => c.id === o.id) }));
    const lines = [retail ? `${h.name}: "Everything is on the shelves. These are the most popular."` : `${h.name}: "What can I get you?"`, this.cart.length ? `You have: ${this.cart.map((c) => c.name).join(', ')}  =  ${money(total(this.cart))}` : quick ? 'Tap an item to add it. Tap again to take it off.' : 'Tap to add.'];
    const act = a.offers[0]?.act;
    this.ctx.panel({
      id: 'pl:menu',
      title: `${this.label.toUpperCase()}  ·  ${act ? 'SERVICES' : 'MENU'}`,
      lines,
      cards,
      buttons: [{ id: 'place', label: this.cart.length ? `${act ? 'Book' : quick ? 'Place the order' : 'Buy'}  ·  ${money(total(this.cart))}` : 'Nothing chosen yet', cls: 'go', disabled: !this.cart.length || this.ctx.wallet.money < total(this.cart) }, { id: 'clearcart', label: 'Clear' }, { id: 'close', label: 'Back' }],
    });
  }

  onPanel(kind: string, id: string): void {
    const a = this.arch;
    if (id === 'close') return this.ctx.closePanel();
    switch (kind) {
      case 'pl:host': {
        if (id.startsWith('party:')) return this.sitDownRequest(Number(id.slice(6)));
        if (id === 'reserve') return this.reservePanel(2);
        if (id === 'chat') return this.chat();
        return;
      }
      case 'pl:wait': {
        if (id === 'wait:ok') return this.ctx.closePanel();
        if (id === 'wait:leave') {
          this.dine = null;
          this.ctx.closePanel();
          return this.ctx.toast('You left the queue.', 1500);
        }
        if (id === 'reserve') return this.reservePanel(this.dine?.party ?? 2);
        return;
      }
      case 'pl:reserve': {
        if (id.startsWith('partyres:')) return this.reservePanel(Number(id.slice(9)));
        if (id.startsWith('book:')) {
          const [, p, at] = id.split(':');
          const r: Reservation = { place: this.bid, at: Number(at), party: Number(p) };
          this.ctx.wallet.addReservation(r, this.ctx.now());
          this.ctx.closePanel();
          this.say(this.clerkNpc, `Booked: a table for ${p} at ${clockText(hourAt(r.at))}. See you then!`, 6);
          this.ctx.toast(`Reserved: table for ${p} at ${clockText(hourAt(r.at))} at ${this.label}.`, 4500);
        }
        return;
      }
      case 'pl:order': {
        const d = this.dine;
        if (!d) return;
        if (id.startsWith('tab:')) {
          d.tab = id.slice(4) as Course;
          return this.orderPanel();
        }
        if (id.startsWith('add:')) {
          const o = a.offers.find((x) => x.id === id.slice(4));
          if (!o) return;
          const i = d.cart.findIndex((c) => c.id === o.id);
          if (i >= 0) d.cart.splice(i, 1);
          else d.cart.push(o);
          return this.orderPanel();
        }
        if (id === 'send') return this.sendOrder();
        if (id === 'bill') {
          this.ctx.closePanel();
          const w = this.byRole('waiter', 0)!;
          this.say(w, 'Of course, one moment.', 3);
          return void window.setTimeout(() => this.billPanel(), 400);
        }
        if (id === 'minute') {
          this.ctx.closePanel();
          return;
        }
        return;
      }
      case 'pl:bill': {
        if (id.startsWith('tip:')) this.payBill(Number(id.slice(4)));
        return;
      }
      case 'pl:talk': {
        if (id === 'menu') return this.menuPanel();
        if (id === 'chat') return this.chat();
        if (id === 'desk') {
          this.ctx.closePanel();
          return this.ctx.desk(a.desk!, this.bid);
        }
        if (id === 'ring') return this.checkout();
        if (id === 'clearcart') {
          this.cart = [];
          return this.counterTalk();
        }
        return;
      }
      case 'pl:menu': {
        if (id.startsWith('add:')) {
          const o = a.offers.find((x) => x.id === id.slice(4));
          if (!o) return;
          const i = this.cart.findIndex((c) => c.id === o.id);
          const isService = !!o.act && a.flow === 'service';
          if (i >= 0) this.cart.splice(i, 1);
          else {
            if (isService) this.cart = this.cart.filter((c) => !c.act);
            this.cart.push(o);
          }
          return this.menuPanel();
        }
        if (id === 'clearcart') {
          this.cart = [];
          return this.menuPanel();
        }
        if (id === 'place') return this.checkout();
        return;
      }
      case 'pl:bank': {
        return this.ctx.closePanel();
      }
      case 'pl:collected': {
        if (id === 'eat') {
          this.ctx.closePanel();
          const free = this.layout.tables.findIndex((_, i) => this.tableState[i] === 'free');
          if (free >= 0) {
            const s = this.layout.tables[free].seats[0];
            this.sitAt(s, 'free');
            this.startEating();
          } else {
            this.startEating();
            this.ctx.toast('Every table is taken: you eat standing at the counter, like a local.', 3000);
          }
        }
        return;
      }
    }
  }

  private chat(): void {
    const a = this.arch;
    const h = this.clerkNpc;
    const line = a.chat[hash(a.id, Math.floor(this.t / 3), this.nextOrder) % a.chat.length];
    this.say(h, line, 7);
    const now = hourAt(this.ctx.now());
    const busy = occupancy(a, now, dayAt(this.ctx.now()));
    const extra = a.flow === 'sitdown' || a.flow === 'quick' ? (busy > 0.8 ? ' We are packed right now.' : busy < 0.25 ? ' It is very quiet right now.' : '') : '';
    this.ctx.panel({ id: 'pl:talk', title: this.label.toUpperCase(), lines: [`${h.name}: "${line}${extra}"`], buttons: [{ id: a.flow === 'sitdown' ? 'close' : a.flow === 'desk' ? 'close' : 'menu', label: a.flow === 'sitdown' || a.flow === 'desk' ? 'Thanks!' : a.flow === 'quick' ? 'I would like to order' : 'Let me see what you have', cls: 'go' }, { id: 'close', label: 'Goodbye' }] });
  }

  private shelf(s: Spot): void {
    const o = this.arch.offers[s.offer ?? 0];
    if (!o) return;
    const i = this.cart.findIndex((c) => c.id === o.id);
    if (i >= 0) {
      this.cart.splice(i, 1);
      return this.ctx.toast(`You put the ${o.name.toLowerCase()} back.`, 1800);
    }
    this.cart.push(o);
    this.ctx.toast(`You pick up the ${o.name.toLowerCase()} (${money(o.price)}). Take it to the till.`, 2500);
  }

  // ------------------------------------------------------------------ paying and collecting
  private checkout(): void {
    const a = this.arch;
    const w = this.ctx.wallet;
    const cost = total(this.cart);
    if (!this.cart.length) return;
    // services: pay and then go to the chair, the treadmill, the machine
    const svc = this.cart.find((c) => c.act && !['statement', 'advice'].includes(c.act.kind));
    const info = this.cart.find((c) => c.act && ['statement', 'advice'].includes(c.act.kind));
    if (info?.act) {
      this.cart = [];
      this.ctx.panel({ id: 'pl:bank', title: info.name.toUpperCase(), lines: this.ctx.bank(info.act.kind as 'statement' | 'advice'), buttons: [{ id: 'close', label: 'Thank you' }] });
      return;
    }
    if (!w.add(-cost)) return void this.ctx.toast('You cannot afford that.', 2000);
    const h = this.clerkNpc;
    if (svc) {
      this.svc = { offer: svc, stage: 'paid', left: svc.prep, total: svc.prep };
      this.cart = this.cart.filter((c) => c !== svc);
      this.ctx.closePanel();
      const where = a.fixtures === 'chairs' ? 'Take a seat in the chair' : a.fixtures === 'treadmills' ? 'Go and start on the treadmill' : a.fixtures === 'machines' ? 'Load a machine' : a.fixtures === 'theatre' ? 'Find your seat in the theatre' : a.fixtures === 'books' ? 'Find a table' : 'Go ahead';
      this.say(h, `${where} and we'll get going.`, 6);
      this.ctx.toast(`Paid ${money(cost)}. ${where}: press E at the glowing spot.`, 3500);
      if (!this.cart.length) return;
    } else this.ctx.closePanel();
    if (!this.cart.length) return;
    // goods and food: the kitchen or the clerk makes them up
    const items = [...this.cart];
    this.cart = [];
    const o: Order = { n: this.nextOrder++, items, at: this.t, makeT: Math.max(1.5, prepTime(items)), stage: 'making', carrying: false };
    this.orders.push(o);
    this.say(h, a.flow === 'quick' ? `Coming right up! That's order ${o.n}.` : 'One moment, I will bag that up for you.', 5);
    this.ctx.toast(a.flow === 'quick' ? `Paid ${money(cost)}. Order ${o.n}: watch the cooks, or grab a table.` : `Paid ${money(cost)}.`, 3500);
  }

  private collect(): void {
    const o = this.orders.find((x) => x.stage === 'ready');
    if (!o) return this.ctx.toast('Nothing to collect yet.', 1500);
    o.stage = 'collected';
    this.orders.splice(this.orders.indexOf(o), 1);
    const a = this.arch;
    if (a.flow === 'quick' || o.items.some((i) => i.fill > 0 && i.prop !== 'item' && a.flow !== 'retail')) {
      this.held.push(...o.items);
      this.say(this.clerkNpc, 'Enjoy!', 3);
      this.ctx.panel({ id: 'pl:collected', title: 'ENJOY!', lines: [`You pick up your ${o.items.map((i) => i.name.toLowerCase()).join(' and ')}.`, 'Sit at a table to eat (F next to a free table), or just walk out and eat on the way.'], buttons: [{ id: 'eat', label: 'Take a free table and eat here', cls: 'go' }, { id: 'close', label: 'I will eat later' }] });
    } else {
      // goods go in your bag: eat or use them later from the phone (keepsakes lift your mood now)
      const lost = this.ctx.wallet.stowGoods(a.id, o.items);
      this.say(this.clerkNpc, 'Thank you! Come again.', 4);
      const keeps = o.items.filter((i) => kindOf(i) === 'keep').reduce((s, i) => s + i.mood, 0);
      this.ctx.toast(`In your bag: ${o.items.map((i) => i.name).join(', ')}.${keeps ? `  Mood +${keeps}.` : ''}${o.items.some((i) => kindOf(i) === 'use') ? '  Use them from the Bag app on your phone.' : ''}${lost ? `  Your bag is full: ${lost} left behind.` : ''}`, 4500);
    }
  }

  // ------------------------------------------------------------------ services: haircut, workout, laundry, a film, a read
  private startService(): void {
    const s = this.svc;
    const a = this.arch;
    const l = this.layout;
    if (a.fixtures === 'machines' && this.wash?.done) {
      this.ctx.wallet.boost(5);
      this.wash = null;
      return this.ctx.toast('Your clothes are warm and fresh. Mood +5.', 3000);
    }
    if (a.fixtures === 'books' && !s) {
      this.svc = { offer: a.offers[0], stage: 'paid', left: a.offers[0].prep, total: a.offers[0].prep };
    }
    const sv = this.svc;
    if (!sv || !sv.offer.act) return this.ctx.toast('Pay at the counter first.', 2000);
    if (sv.stage !== 'paid') return;
    sv.stage = 'doing';
    const act = sv.offer.act;
    const spot = l.service ?? { x: l.customer.x, y: l.customer.y, yaw: Math.PI / 2 };
    const wk = this.ctx.walker;
    switch (act.kind) {
      case 'hair':
      case 'hairColor': {
        this.sitAt({ x: spot.x, y: spot.y, yaw: spot.yaw }, 'chair');
        const b = this.staff.find((n) => n.role === 'barber' || n.role === 'stylist') ?? this.clerkNpc;
        b.steps = [{ go: { x: spot.x + 1.0, y: spot.y } }, { fn: () => (b.working = sv.left) }, { wait: sv.left }, { fn: () => this.finishService() }, { go: { x: b.home.x, y: b.home.y } }];
        this.say(b, 'Let me work some magic…', 5);
        break;
      }
      case 'workout':
        wk.x = spot.x;
        wk.y = spot.y;
        wk.yaw = Math.PI / 2;
        this.me = { mode: 'run', left: sv.left };
        break;
      case 'wash':
        this.wash = { left: sv.left, done: false };
        this.svc = null;
        wk.moving = false;
        this.ctx.toast('The machine is running. Sit at the folding table or wander, then come back.', 3500);
        return;
      case 'film':
        this.sitAt({ x: spot.x, y: spot.y, yaw: spot.yaw }, 'film');
        this.filmT = 0;
        break;
      case 'read':
        this.sitAt({ x: spot.x, y: spot.y, yaw: spot.yaw }, 'read');
        break;
      default:
        this.finishService();
    }
  }

  private updateService(dt: number): void {
    if (this.wash && !this.wash.done) {
      this.wash.left -= dt;
      if (this.wash.left <= 0) {
        this.wash.done = true;
        this.ctx.toast('Your wash is done: press E at the machine.', 3500);
      }
    }
    const s = this.svc;
    if (!s || s.stage !== 'doing') return;
    s.left -= dt;
    if (this.me.mode === 'sit' && this.me.kind === 'film') this.filmT += dt;
    if (s.left <= 0 && !(s.offer.act?.kind === 'hair' || s.offer.act?.kind === 'hairColor')) this.finishService();
  }

  private finishService(): void {
    const s = this.svc;
    if (!s || s.stage === 'done') return;
    s.stage = 'done';
    const wl = this.ctx.wallet;
    const o = s.offer;
    let msg = `Done: ${o.name}.`;
    if (o.act?.kind === 'hair') {
      wl.setLook({ ...wl.look(0), hair: o.act.value });
      msg = `All done! ${this.staff.find((n) => n.role === 'barber')?.name ?? 'The barber'} turns the chair to the mirror: a fresh ${o.name.toLowerCase()}.`;
    } else if (o.act?.kind === 'hairColor') {
      wl.setLook({ ...wl.look(0), hairColor: o.act.value });
      msg = `All done! Look at that colour: ${HAIR_COLORS[o.act.value] !== undefined ? 'suits you' : 'nice'}.`;
    } else if (o.act?.kind === 'workout') msg = 'Great session! You are tired, hungry and happy.';
    else if (o.act?.kind === 'film') msg = 'The credits roll. That was a good one.';
    else if (o.act?.kind === 'read') msg = 'You close the book, rested and calm.';
    wl.boost(o.mood, o.fill, o.energy ?? 0);
    this.ctx.toast(`${msg}  Mood ${o.mood >= 0 ? '+' : ''}${o.mood}${o.energy ? `, energy ${o.energy > 0 ? '+' : ''}${o.energy}` : ''}.`, 4500);
    this.svc = null;
    if (this.me.mode === 'run') this.me = { mode: 'walk' };
    else if (this.me.mode === 'sit') this.stand();
  }

  // ------------------------------------------------------------------ HUD
  private updateHud(): void {
    const now = this.ctx.now();
    const lines: string[] = [];
    lines.push(`<b>${this.label}</b> <span class="m">· ${clockText(hourAt(now))}${this.arch.flow !== 'desk' && !isOpen(this.arch, hourAt(now)) ? ' · CLOSED' : ''}</span>`);
    const tk = this.ticketsText();
    for (const t of tk) lines.push(`<div class="pl-line">🧾 ${t}</div>`);
    if (this.held.length) lines.push(`<div class="pl-line">🍽 You have: ${this.held.map((o) => o.name).join(', ')}</div>`);
    if (this.eatLeft > 0) lines.push(`<div class="pl-line">Eating…<div class="pl-bar"><i style="width:${Math.round((1 - this.eatLeft / Math.max(1, this.eatTotal)) * 100)}%"></i></div></div>`);
    if (this.cart.length && !this.dine) lines.push(`<div class="pl-line">🛒 Basket: ${this.cart.map((o) => o.name).join(', ')} = ${money(total(this.cart))}</div>`);
    const d = this.dine;
    if (d) {
      const w = this.byRole('waiter', 0);
      if (d.stage === 'waiting') lines.push(`<div class="pl-line">⏳ Table for ${d.party}: about ${Math.max(1, Math.ceil(d.readyAt - this.t))} min</div>`);
      else if (d.stage === 'called') lines.push(`<div class="pl-line">🪑 Your table (number ${d.table + 1}) is ready</div>`);
      else if (d.stage === 'cooking') lines.push(`<div class="pl-line">👨‍🍳 The kitchen is cooking your ${d.course}…</div>`);
      else if (d.stage === 'eating') lines.push(`<div class="pl-line">Eating your ${d.course}…<div class="pl-bar"><i style="width:${Math.round((1 - d.eatLeft / Math.max(1, d.eatTotal)) * 100)}%"></i></div></div>`);
      else if (d.stage === 'seated' || d.stage === 'asking' || d.stage === 'ordering') lines.push(`<div class="pl-line">Table ${d.table + 1} · ${w?.name ?? 'your waiter'} is looking after you · tab ${money(total(d.ordered))}</div>`);
    }
    const w = this.wash;
    if (w) lines.push(`<div class="pl-line">🧺 Washing: ${w.done ? 'done! (E at the machine)' : `${Math.ceil(w.left)} s`}</div>`);
    const s = this.svc;
    if (s?.stage === 'doing') lines.push(`<div class="pl-line">${s.offer.name}…<div class="pl-bar"><i style="width:${Math.round((1 - s.left / Math.max(1, s.total)) * 100)}%"></i></div></div>`);
    const res = this.ctx.wallet.data.reservations.filter((r) => r.place === this.bid && r.at > now - 60_000);
    for (const r of res) lines.push(`<div class="pl-line">📅 Booked: table for ${r.party} at ${clockText(hourAt(r.at))}</div>`);
    const html = lines.join('');
    if (html !== this.hudKey) {
      this.hudKey = html;
      this.ctx.hud.innerHTML = `<div class="pl-top">${html}</div>`;
    }
  }

  // ------------------------------------------------------------------ drawing
  private roomFor(): GpuMesh {
    let m = this.roomMesh.get(this.arch.id);
    if (!m) {
      m = this.ctx.game.renderer.createMesh(buildRoom(this.arch, this.layout));
      this.roomMesh.set(this.arch.id, m);
    }
    return m;
  }
  private propFor(kind: Offer['prop'], col: number): GpuMesh {
    const k = `${kind}:${col}`;
    let m = this.props.get(k);
    if (!m) {
      m = this.ctx.game.renderer.createMesh(propMesh(kind, col));
      this.props.set(k, m);
    }
    return m;
  }

  render(): void {
    if (!this.active) return;
    const g = this.ctx.game;
    const r = g.renderer;
    const wk = this.ctx.walker;
    const l = this.layout;
    const sitting = this.me.mode === 'sit';
    const bob = wk.moving ? Math.abs(Math.sin(wk.stride * 2.4)) * 0.05 : 0;
    const back = sitting ? 3.7 : 3.1;
    const cx = Math.max(0.35, Math.min(l.w - 0.35, wk.x - Math.cos(wk.yaw) * back));
    const cy = Math.max(-2.2, Math.min(l.d - 0.35, wk.y - Math.sin(wk.yaw) * back));
    const eye: [number, number, number] = [cx, cy, sitting ? 3.1 : 2.55];
    const target: [number, number, number] = [wk.x + Math.cos(wk.yaw) * 2, wk.y + Math.sin(wk.yaw) * 2, 1.0];
    g.beginView(eye, target, 64, 0.2);
    g.drawSky(eye);
    const idm = mat4Translation(0, 0, 0);
    r.draw(this.roomFor(), idm, { doubleSided: true });
    const tags: Array<{ x: number; y: number; text: string }> = [];
    const lv = g.lastView;
    const cv = r.canvas;
    const tag = (x: number, y: number, z: number, text: string) => {
      if (!lv || !cv) return;
      const pt = projectPoint(lv.view, lv.proj, [x, y, z], cv.clientWidth, cv.clientHeight);
      if (pt && pt.depth < 14) tags.push({ x: pt.x, y: pt.y, text });
    };
    const body = (x: number, y: number, yaw: number, color: number, id: number, pose: Pose, moving: boolean, stride: number, work: number, z0 = 0): void => {
      const bobz = moving ? Math.abs(Math.sin(stride * 2.6)) * 0.05 : work > 0 ? Math.abs(Math.sin(this.t * 7 + id)) * 0.035 : 0;
      const lean = work > 0 ? Math.sin(this.t * 6 + id) * 0.12 : 0;
      r.draw(this.ctx.avatarMesh(color, pose, id), mat4Multiply(mat4Translation(x, y, z0 + bobz), mat4RotationZ(yaw + lean)), { spec: 0.1 });
    };
    for (const n of this.staff) {
      body(n.x, n.y, n.yaw, n.color, n.id, 'stand', n.moving, n.stride, n.working);
      n.carry.forEach((c, i) => r.draw(this.propFor(c.kind, c.col), mat4Translation(n.x + Math.cos(n.yaw) * 0.45 + Math.sin(n.yaw) * (i - (n.carry.length - 1) / 2) * 0.25, n.y + Math.sin(n.yaw) * 0.45 - Math.cos(n.yaw) * (i - (n.carry.length - 1) / 2) * 0.25, 1.05)));
      tag(n.x, n.y, 2.05, n.sayT > 0 && n.say ? `${n.name}: ${n.say}` : `${n.name} · ${n.role}`);
    }
    for (const gst of this.guests) {
      body(gst.x, gst.y, gst.yaw, gst.color, gst.id, gst.pose, gst.moving, gst.stride, 0, gst.pose === 'sit' ? 0 : 0);
      if (gst.state === 'sit' && gst.dish && gst.table >= 0) {
        const t = l.tables[gst.table];
        r.draw(this.propFor(gst.dish.prop, gst.dish.col), mat4Translation(t.x + (gst.x - t.x) * 0.45, t.y + (gst.y - t.y) * 0.45, 0.77));
      }
    }
    // dishes on your table and the food in the cooks' hands
    const d = this.dine;
    if (d && d.table >= 0) {
      const t = l.tables[d.table];
      d.onTable.forEach((o, i) => r.draw(this.propFor(o.prop, o.col), mat4Translation(t.x + (i % 2 ? 0.25 : -0.25), t.y + (i < 2 ? 0 : 0.25) + (d.seat ? (d.seat.y > t.y ? 0.1 : -0.1) : 0), 0.77)));
      if (d.stage === 'called' || d.stage === 'waiting') tag(t.x, t.y, 1.3, d.stage === 'called' ? 'RESERVED for you' : '');
    }
    for (const o of this.orders) {
      if (o.stage === 'making') {
        const cooks = this.staff.filter((n) => n.role === 'cook');
        const p = (this.t - o.at) / o.makeT;
        if (p > 0.2) o.items.forEach((it, j) => {
          const c = cooks[j % Math.max(1, cooks.length)];
          if (!c) return;
          r.draw(this.propFor(it.prop, it.col), mat4Translation(c.x + (j % 2 ? 0.3 : -0.3), c.y + 0.55, 0.98 + 0.02 * Math.sin(this.t * 4 + j)));
        });
      } else if (o.stage === 'ready') {
        const tr = l.tray ?? { x: l.customer.x + 0.7, y: l.customer.y + 1.0, yaw: 0 };
        if (!this.tray) this.tray = r.createMesh(trayMesh());
        r.draw(this.tray, mat4Translation(tr.x, tr.y, 1.06));
        o.items.forEach((it, j) => r.draw(this.propFor(it.prop, it.col), mat4Translation(tr.x + (j - (o.items.length - 1) / 2) * 0.22, tr.y, 1.1)));
      }
    }
    if (this.wash) r.draw(this.propFor('bag', 0x80b0d8), mat4Translation(1.6 + 1.7 * 2, l.d - 1.3, 0.5 + (this.wash.done ? 0 : Math.sin(this.t * 14) * 0.02)));
    // the other real players in here with you
    for (const o of this.ctx.others()) {
      body(o.x, o.y, o.yaw, 0x808890 + (o.id % 7) * 0x080808, o.id, o.pose, false, 0, 0, o.z);
      tag(o.x, o.y, o.pose === 'sit' ? 1.7 : 2.05, o.name + (o.pose === 'sit' ? ' (sitting)' : ''));
    }
    // you
    const pose: Pose = sitting ? 'sit' : 'stand';
    const z = sitting ? 0 : bob;
    const run = this.me.mode === 'run' ? Math.abs(Math.sin(this.t * 9)) * 0.08 : 0;
    const m = mat4Multiply(mat4Translation(wk.x, wk.y, z + run), mat4RotationZ(wk.yaw));
    this.ctx.drawYou(m, pose);
    if (this.held.length && this.me.mode !== 'sit') r.draw(this.propFor(this.held[0].prop, this.held[0].col), mat4Translation(wk.x + Math.cos(wk.yaw) * 0.4, wk.y + Math.sin(wk.yaw) * 0.4, 1.0));
    if (this.held.length && this.me.mode === 'sit' && this.eatLeft > 0) this.held.forEach((o, i) => r.draw(this.propFor(o.prop, o.col), mat4Translation(wk.x + Math.cos(wk.yaw) * 0.55, wk.y + Math.sin(wk.yaw) * 0.55 + (i - 0.5) * 0.2, 0.77)));
    if (this.me.mode === 'sit' && this.me.kind === 'film') this.drawFilm(r, g);
    // spots that need you
    for (const sp of this.spotsNow()) if (sp.kind === 'service' && (this.svc?.stage === 'paid' || this.wash?.done || this.arch.fixtures === 'books')) tag(sp.x, sp.y, 1.6, '▼ here');
    if (this.orders.some((o) => o.stage === 'ready')) {
      const pk = l.pickup ?? l.customer;
      tag(pk.x, pk.y, 1.9, '▼ collect here');
    }
    this.ctx.setTags(tags);
  }

  private drawFilm(r: Game['renderer'], g: Game): void {
    void r;
    void g;
  }
}

const N = Math.PI / 2;
void UNI;

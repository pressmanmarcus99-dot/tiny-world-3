// CARRY-AND-PROCESS JOBS: a family of on-foot workplaces (supermarket, hotel, hospital, school, garage, electrician,
// plumber, TV studio, amusement park) that share one honest set of rules. You walk around a room, carry ONE thing at a
// time in your hands, take items from supply points, run them through machines or workstations (some run by
// themselves and can spoil if you leave them, some need you to work them with the tool key), combine parts on an
// assembly bench, and carry the finished product to the place that asked for it before the patience runs out.
// Everything you put down stays where you put it. What each job is, where things are and what it is called lives in
// stationJobs.ts; this file is only the rules. Pure and deterministic (see sim.ts).
import { DT, packInput, rng, registerJob, unpackInput, type JobInput, type JobResult, type JobSim } from './sim';

export interface ItemDef {
  id: string;
  name: string;
  color: number;
  /** how it is drawn */
  shape: 'box' | 'ball' | 'disc' | 'tube' | 'sheet';
  size?: number;
}
export type StationType = 'source' | 'process' | 'assemble' | 'deliver' | 'trash';
export interface StationDef {
  id: string;
  type: StationType;
  label: string;
  x: number;
  y: number;
  hx: number;
  hy: number;
  color: number;
  /** source: what it hands out */
  makes?: string;
  /** process: input item -> output item */
  map?: Record<string, string>;
  /** process: 'auto' runs by itself for `time` seconds; 'tap' needs `time` taps of the tool key */
  work?: 'auto' | 'tap';
  time?: number;
  /** process (auto): seconds after which a finished item is spoiled */
  burn?: number;
  /** assemble: the parts, and what they make together */
  recipe?: string[];
  product?: string;
}
export interface JobCfg {
  id: string;
  room: { x0: number; y0: number; x1: number; y1: number };
  start: { x: number; y: number };
  limit: number;
  /** orders: how long a customer waits, how often one arrives, how many in total, and what they may ask for */
  patience: number;
  every: [number, number];
  maxOpen: number;
  total: number;
  wants: string[];
  /** how many must be served for a perfect shift */
  goal: number;
  value: number;
  payCap: number;
  payMul: number;
  items: ItemDef[];
  stations: StationDef[];
  floor: number;
  wall: number;
  /** words for the heads-up display */
  words: { served: string; customer: string; brief: string; intro: string; done: string; again: string; wait: string };
}

export interface Held {
  id: string;
  /** process progress (seconds or taps) */
  p: number;
}
export interface StationState {
  def: StationDef;
  /** process: the item being worked; assemble: the parts laid out, or the finished product */
  slots: Held[];
}
export interface Order {
  station: string;
  item: string;
  age: number;
  done: boolean;
  failed: boolean;
}
export interface StationJobState {
  x: number;
  y: number;
  yaw: number;
  speed: number;
  held: Held | null;
  stations: StationState[];
  orders: Order[];
  served: number;
  failed: number;
  mistakes: number;
  tips: number;
  time: number;
  events: string[];
  lastMistake: number;
  nextOrderAt: number;
  cfg: JobCfg;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const RUINED = 'ruined';

export class StationJob implements JobSim<StationJobState> {
  readonly id: string;
  readonly limit: number;
  tick = 0;
  done = false;
  private s: StationJobState;
  private r: () => number;
  private prevAct = 0;
  private prevUse = 0;
  private spawned = 0;

  constructor(readonly cfg: JobCfg, seed: number) {
    this.id = cfg.id;
    this.limit = cfg.limit;
    this.r = rng(seed ^ 0x57a7);
    this.s = {
      x: cfg.start.x,
      y: cfg.start.y,
      yaw: Math.PI / 2,
      speed: 0,
      held: null,
      stations: cfg.stations.map((def) => ({ def, slots: [] })),
      orders: [],
      served: 0,
      failed: 0,
      mistakes: 0,
      tips: 0,
      time: 0,
      events: [],
      lastMistake: -99,
      nextOrderAt: 4,
      cfg,
    };
  }

  state(): StationJobState {
    return this.s;
  }

  private note(msg: string, bad = false): void {
    const s = this.s;
    if (bad) {
      s.mistakes++;
      s.lastMistake = s.time;
    }
    s.events.push(msg);
    if (s.events.length > 8) s.events.shift();
  }

  private name(id: string): string {
    return id === RUINED ? 'spoiled item' : (this.cfg.items.find((i) => i.id === id)?.name ?? id);
  }

  /** The station you are facing and standing close to. */
  private target(): StationState | null {
    const s = this.s;
    const fx = s.x + Math.cos(s.yaw) * 0.9;
    const fy = s.y + Math.sin(s.yaw) * 0.9;
    let best: StationState | null = null;
    let bd = 1.3;
    for (const t of s.stations) {
      const dx = Math.max(Math.abs(fx - t.def.x) - t.def.hx, 0);
      const dy = Math.max(Math.abs(fy - t.def.y) - t.def.hy, 0);
      const d = Math.hypot(dx, dy);
      if (d < bd) {
        bd = d;
        best = t;
      }
    }
    return best;
  }

  step(raw: JobInput): void {
    if (this.done) return;
    const inp = unpackInput(packInput(raw));
    const s = this.s;
    const cfg = this.cfg;
    this.tick++;
    s.time = this.tick * DT;

    // ---- walk
    const want = inp.fwd * 3.2;
    if (s.speed < want) s.speed = Math.min(want, s.speed + 14 * DT);
    else if (s.speed > want) s.speed = Math.max(want, s.speed - 14 * DT);
    s.yaw = wrap(s.yaw + inp.turn * 3.0 * DT);
    s.x += Math.cos(s.yaw) * s.speed * DT;
    s.y += Math.sin(s.yaw) * s.speed * DT;
    s.x = clamp(s.x, cfg.room.x0 + 0.4, cfg.room.x1 - 0.4);
    s.y = clamp(s.y, cfg.room.y0 + 0.4, cfg.room.y1 - 0.4);
    for (const t of s.stations) {
      const d0 = t.def;
      const qx = clamp(s.x, d0.x - d0.hx, d0.x + d0.hx);
      const qy = clamp(s.y, d0.y - d0.hy, d0.y + d0.hy);
      const dx = s.x - qx;
      const dy = s.y - qy;
      const d = Math.hypot(dx, dy);
      if (d < 0.4) {
        const k = d || 1e-6;
        s.x += (dx / k) * (0.4 - d) + (d === 0 ? 0.4 : 0);
        s.y += (dy / k) * (0.4 - d);
      }
    }

    // ---- machines that run by themselves
    for (const t of s.stations) {
      const d = t.def;
      if (d.type === 'process' && d.work === 'auto') {
        for (const it of t.slots) {
          it.p += DT;
          const input = it.id in (d.map ?? {});
          if (input && it.p >= (d.time ?? 5)) {
            it.id = d.map![it.id];
            // the finished item keeps counting: `p` is time since the machine started it
          }
          if (!input && d.burn && it.id !== RUINED && it.p >= d.burn) it.id = RUINED;
        }
      }
    }

    // ---- orders
    const open = s.orders.filter((o) => !o.done && !o.failed);
    if (s.time >= s.nextOrderAt && open.length < cfg.maxOpen && this.spawned < cfg.total) {
      const places = s.stations.filter((t) => t.def.type === 'deliver' && !open.some((o) => o.station === t.def.id));
      if (places.length) {
        const place = places[Math.floor(this.r() * places.length)];
        s.orders.push({ station: place.def.id, item: cfg.wants[Math.floor(this.r() * cfg.wants.length)], age: 0, done: false, failed: false });
        this.spawned++;
        s.nextOrderAt = s.time + cfg.every[0] + this.r() * (cfg.every[1] - cfg.every[0]);
      }
    }
    for (const o of s.orders) {
      if (o.done || o.failed) continue;
      o.age += DT;
      if (o.age > cfg.patience) {
        o.failed = true;
        s.failed++;
        this.note(`${cfg.words.customer} at ${s.stations.find((t) => t.def.id === o.station)?.def.label} gave up`, true);
      }
    }

    // ---- hands
    const act = inp.act > 0 && this.prevAct <= 0;
    const use = inp.lift > 0 && this.prevUse <= 0;
    this.prevAct = inp.act;
    this.prevUse = inp.lift;
    const t = this.target();
    if (use && t && t.def.type === 'process' && t.def.work === 'tap') {
      const it = t.slots[0];
      if (it && it.id in (t.def.map ?? {})) {
        it.p++;
        if (it.p >= (t.def.time ?? 3)) {
          it.id = t.def.map![it.id];
          it.p = 0;
        }
      }
    }
    if (act) this.interact(t);

    const resolved = s.orders.length >= cfg.total && s.orders.every((o) => o.done || o.failed);
    if (resolved || s.time >= cfg.limit) this.done = true;
  }

  private interact(t: StationState | null): void {
    const s = this.s;
    const h = s.held;
    if (!t) {
      if (h) {
        s.held = null;
        this.note('dropped it on the floor', true);
      }
      return;
    }
    const d = t.def;
    switch (d.type) {
      case 'source':
        if (!h) s.held = { id: d.makes!, p: 0 };
        else if (h.id === d.makes) s.held = null; // put it back
        break;
      case 'process':
        if (h && !t.slots.length) {
          if (h.id in (d.map ?? {})) {
            h.p = 0;
            t.slots.push(h);
            s.held = null;
          } else this.note(`the ${d.label} cannot take ${this.name(h.id)}`, true);
        } else if (!h && t.slots.length) {
          s.held = t.slots.pop() ?? null;
        }
        break;
      case 'assemble': {
        const prod = d.product!;
        if (!h && t.slots.length) {
          s.held = t.slots.pop() ?? null; // the product, or the last part you put down
        } else if (h) {
          if (t.slots.some((q) => q.id === prod)) this.note('take the finished one first', true);
          else if (!d.recipe!.includes(h.id)) this.note(`${this.name(h.id)} does not go in ${this.name(prod)}`, true);
          else if (t.slots.some((q) => q.id === h.id)) this.note('already have that one', true);
          else {
            t.slots.push(h);
            s.held = null;
            if (d.recipe!.every((k) => t.slots.some((q) => q.id === k))) t.slots = [{ id: prod, p: 0 }];
          }
        }
        break;
      }
      case 'trash':
        if (h) {
          if (h.id !== RUINED) this.note(`threw away ${this.name(h.id)}`);
          s.held = null;
        }
        break;
      case 'deliver':
        if (h) {
          const o = s.orders.find((q) => q.station === d.id && !q.done && !q.failed);
          s.held = null;
          if (!o) this.note(`nobody asked for that at ${d.label}`, true);
          else if (h.id === o.item) {
            o.done = true;
            s.served++;
            const tip = Math.max(0, Math.round((1 - o.age / this.cfg.patience) * 30));
            s.tips += tip;
            this.note(`${d.label}: ${this.name(h.id)} delivered${tip > 15 ? ' (quick!)' : ''}`);
          } else {
            o.age += 12;
            this.note(`wrong thing at ${d.label}: they wanted ${this.name(o.item)}`, true);
          }
        }
        break;
    }
  }

  result(): JobResult {
    const s = this.s;
    const c = this.cfg;
    const complete = s.served >= c.goal && s.failed === 0;
    const score = Math.max(0, s.served * c.value + s.tips - s.mistakes * 12 - s.failed * 20);
    return { score, pay: Math.min(c.payCap, Math.round(score * c.payMul)), stats: { served: s.served, failed: s.failed, mistakes: s.mistakes, tips: s.tips, seconds: Math.round(s.time) }, complete };
  }
}

const cfgs = new Map<string, JobCfg>();
export function defineStationJob(cfg: JobCfg): void {
  cfgs.set(cfg.id, cfg);
  registerJob(cfg.id, (seed) => new StationJob(cfg, seed));
}
export const stationCfg = (id: string): JobCfg | undefined => cfgs.get(id);
export const stationJobIds = (): string[] => [...cfgs.keys()];

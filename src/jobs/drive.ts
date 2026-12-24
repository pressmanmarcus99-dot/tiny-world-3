// DRIVE-AND-WORK JOBS: a family of vehicle workplaces (delivery van, city bus, refuse truck, fire engine, police
// patrol car, tractor, fishing boat) that share one vehicle model and one set of rules. You steer a real vehicle with
// real momentum through a map with solid buildings, rocks and trees and with moving traffic, pedestrians and boats.
// The shift is a list of stops. A stop is somewhere you must bring the vehicle (and stop, or hold the work key, or
// keep moving along a strip) before it counts. Stops can need other stops done first, can run late, and can follow a
// moving target. Hitting things, speeding and being late cost points. What each job is lives in driveJobs.ts.
// Pure and deterministic (see sim.ts).
import { DT, packInput, rng, registerJob, unpackInput, type JobInput, type JobResult, type JobSim } from './sim';

export interface Box {
  x: number;
  y: number;
  sx: number;
  sy: number;
  h: number;
  color: number;
  solid: boolean;
}
export interface Mover {
  kind: 'car' | 'ped' | 'boat' | 'suspect';
  /** a closed loop (two points = back and forth) */
  path: Array<[number, number]>;
  speed: number;
  r: number;
  color: number;
  /** where on the loop it starts, 0..1 */
  phase: number;
}
export type Deco = 'fire' | 'bin' | 'parcel' | 'pax' | 'fish' | 'field' | 'dock' | 'dump' | 'depot' | 'station';
export interface Stop {
  x: number;
  y: number;
  /** circle radius, or a rectangle when hx/hy are given */
  r: number;
  hx?: number;
  hy?: number;
  /** 'stop': come to a halt in the zone and hold the work key; 'work': hold the work key in the zone */
  kind: 'stop' | 'work';
  label: string;
  /** seconds (or metres when byDist) of work needed */
  hold: number;
  byDist?: boolean;
  /** work only counts while the vehicle is moving at least this fast / at most this fast */
  minSpeed?: number;
  maxSpeed?: number;
  /** stops (by index) that must be done first */
  req: number[];
  value: number;
  /** a deadline in seconds; late jobs are worth half, or with `strict` keep costing mistakes until done */
  due?: number;
  strict?: boolean;
  /** the zone follows this mover */
  mover?: number;
  deco?: Deco;
  color: number;
}
export interface VehicleDef {
  kind: 'van' | 'bus' | 'truck' | 'fire' | 'police' | 'tractor' | 'boat';
  accel: number;
  max: number;
  rev: number;
  brake: number;
  steerMax: number;
  wheel: number;
  /** how fast sideways motion dies away (high: tyres, low: a boat on water) */
  grip: number;
  radius: number;
  /** turning on the spot, rad/s at full lock (tractor, boat) */
  pivot: number;
  color: number;
}
export interface Layout {
  ground: number;
  roads: Array<{ x: number; y: number; sx: number; sy: number; color: number }>;
  boxes: Box[];
  movers: Mover[];
  stops: Stop[];
}
export interface DriveCfg {
  id: string;
  arena: { x0: number; y0: number; x1: number; y1: number };
  limit: number;
  start: { x: number; y: number; yaw: number };
  veh: VehicleDef;
  speedLimit?: number;
  /** points lost per mistake, pay per point and the pay cap */
  penalty: number;
  payMul: number;
  payCap: number;
  /** bonus for finishing: points per second left */
  rush: number;
  layout: (r: () => number) => Layout;
  words: { top: string; noun: string; brief: string; wait: string; done: string; again: string; help: string };
}

export interface StopState {
  def: Stop;
  x: number;
  y: number;
  prog: number;
  done: boolean;
  late: boolean;
}
export interface MoverState {
  def: Mover;
  x: number;
  y: number;
  yaw: number;
}
export interface DriveState {
  x: number;
  y: number;
  yaw: number;
  /** speed along the heading (negative reversing) */
  speed: number;
  steer: number;
  stops: StopState[];
  movers: MoverState[];
  layout: Layout;
  mistakes: number;
  score: number;
  time: number;
  events: string[];
  lastMistake: number;
  working: boolean;
  cfg: DriveCfg;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

function moverAt(m: Mover, t: number): { x: number; y: number; yaw: number } {
  const n = m.path.length;
  let total = 0;
  const lens: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = m.path[i];
    const b = m.path[(i + 1) % n];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    lens.push(l);
    total += l;
  }
  let d = (((t * m.speed + m.phase * total) % total) + total) % total;
  for (let i = 0; i < n; i++) {
    if (d <= lens[i]) {
      const a = m.path[i];
      const b = m.path[(i + 1) % n];
      const k = lens[i] ? d / lens[i] : 0;
      return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, yaw: Math.atan2(b[1] - a[1], b[0] - a[0]) };
    }
    d -= lens[i];
  }
  return { x: m.path[0][0], y: m.path[0][1], yaw: 0 };
}

export const stopActive = (s: DriveState, i: number): boolean => !s.stops[i].done && s.stops[i].def.req.every((q) => s.stops[q].done);

export function inZone(st: StopState, x: number, y: number): boolean {
  const d = st.def;
  if (d.hx !== undefined && d.hy !== undefined) return Math.abs(x - st.x) <= d.hx && Math.abs(y - st.y) <= d.hy;
  return Math.hypot(x - st.x, y - st.y) <= d.r;
}

export class DriveJob implements JobSim<DriveState> {
  readonly id: string;
  readonly limit: number;
  tick = 0;
  done = false;
  private s: DriveState;
  private vx = 0;
  private vy = 0;
  private hitCool = 0;
  private pedCool = 0;
  private speeding = 0;
  private lateAt: number[] = [];

  constructor(readonly cfg: DriveCfg, seed: number) {
    this.id = cfg.id;
    this.limit = cfg.limit;
    const layout = cfg.layout(rng(seed ^ 0xd21e));
    this.s = {
      x: cfg.start.x,
      y: cfg.start.y,
      yaw: cfg.start.yaw,
      speed: 0,
      steer: 0,
      stops: layout.stops.map((def) => ({ def, x: def.x, y: def.y, prog: 0, done: false, late: false })),
      movers: layout.movers.map((def) => ({ def, ...moverAt(def, 0) })),
      layout,
      mistakes: 0,
      score: 0,
      time: 0,
      events: [],
      lastMistake: -99,
      working: false,
      cfg,
    };
    this.lateAt = layout.stops.map(() => 0);
  }

  state(): DriveState {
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

  step(raw: JobInput): void {
    if (this.done) return;
    const inp = unpackInput(packInput(raw));
    const s = this.s;
    const v = this.cfg.veh;
    this.tick++;
    s.time = this.tick * DT;
    this.hitCool = Math.max(0, this.hitCool - DT);
    this.pedCool = Math.max(0, this.pedCool - DT);

    // ---- movers
    for (const m of s.movers) Object.assign(m, moverAt(m.def, s.time));
    for (const st of s.stops) if (st.def.mover !== undefined) {
      const m = s.movers[st.def.mover];
      st.x = m.x;
      st.y = m.y;
    }

    // ---- vehicle
    const hx = Math.cos(s.yaw);
    const hy = Math.sin(s.yaw);
    const alongOld = this.vx * hx + this.vy * hy;
    let along = alongOld;
    if (inp.fwd > 0) along += v.accel * Math.max(0, 1 - Math.max(0, along) / v.max) * DT * (along < 0 ? 2.2 : 1);
    else if (inp.fwd < 0) along -= (along > 0.4 ? v.brake : v.accel * 0.7 * Math.max(0, 1 - Math.max(0, -along) / v.rev)) * DT;
    else along -= Math.sign(along) * Math.min(Math.abs(along), (0.6 + 0.04 * Math.abs(along) * Math.abs(along)) * DT * (v.kind === 'boat' ? 0.6 : 1.4));
    along = clamp(along, -v.rev, v.max);
    const dv = along - alongOld;
    const lock = v.steerMax / (1 + Math.abs(along) * 0.05);
    s.steer += (inp.turn * lock - s.steer) * Math.min(1, 9 * DT);
    const rate = (along / v.wheel) * Math.tan(s.steer) + inp.turn * v.pivot * Math.max(0.25, 1 - Math.abs(along) / v.max);
    s.yaw = wrap(s.yaw + rate * DT);
    // The velocity does not turn with the nose: the part that is now sideways to the heading dies away at `grip`.
    const nx = Math.cos(s.yaw);
    const ny = Math.sin(s.yaw);
    const fwdNow = this.vx * nx + this.vy * ny;
    const px = this.vx - fwdNow * nx;
    const py = this.vy - fwdNow * ny;
    const k = Math.exp(-v.grip * DT);
    const a2 = clamp(fwdNow + dv, -v.rev, v.max);
    this.vx = a2 * nx + px * k;
    this.vy = a2 * ny + py * k;
    s.x += this.vx * DT;
    s.y += this.vy * DT;

    // ---- collisions with the map
    const a = this.cfg.arena;
    const R = v.radius;
    const bump = (nx: number, ny: number, what: string): void => {
      const into = -(this.vx * nx + this.vy * ny);
      if (into > 0) {
        this.vx += nx * into * 1.35;
        this.vy += ny * into * 1.35;
        if (into > 1.4 && this.hitCool <= 0) {
          this.hitCool = 1.2;
          this.note(`crashed into ${what}`, true);
        }
      }
    };
    if (s.x < a.x0 + R) { s.x = a.x0 + R; bump(1, 0, 'the edge of the map'); }
    if (s.x > a.x1 - R) { s.x = a.x1 - R; bump(-1, 0, 'the edge of the map'); }
    if (s.y < a.y0 + R) { s.y = a.y0 + R; bump(0, 1, 'the edge of the map'); }
    if (s.y > a.y1 - R) { s.y = a.y1 - R; bump(0, -1, 'the edge of the map'); }
    for (const b of s.layout.boxes) {
      if (!b.solid) continue;
      const qx = clamp(s.x, b.x - b.sx / 2, b.x + b.sx / 2);
      const qy = clamp(s.y, b.y - b.sy / 2, b.y + b.sy / 2);
      let dx = s.x - qx;
      let dy = s.y - qy;
      let d = Math.hypot(dx, dy);
      if (d < R) {
        if (d < 1e-6) {
          // centre inside the box: leave by the nearest face
          const ex = b.sx / 2 - Math.abs(s.x - b.x);
          const ey = b.sy / 2 - Math.abs(s.y - b.y);
          if (ex < ey) { dx = Math.sign(s.x - b.x) || 1; dy = 0; d = -ex; } else { dx = 0; dy = Math.sign(s.y - b.y) || 1; d = -ey; }
        } else { dx /= d; dy /= d; }
        s.x += dx * (R - d);
        s.y += dy * (R - d);
        bump(dx, dy, 'an obstacle');
      }
    }
    for (const m of s.movers) {
      const dx = s.x - m.x;
      const dy = s.y - m.y;
      const d = Math.hypot(dx, dy);
      if (d < R + m.def.r) {
        if (m.def.kind === 'ped') {
          if (this.pedCool <= 0) {
            this.pedCool = 2.5;
            this.note('hit a pedestrian!', true);
            s.mistakes += 2;
          }
        } else if (m.def.kind !== 'suspect') {
          const nx = dx / (d || 1);
          const ny = dy / (d || 1);
          s.x += nx * (R + m.def.r - d);
          s.y += ny * (R + m.def.r - d);
          bump(nx, ny, m.def.kind === 'boat' ? 'another boat' : 'traffic');
        } else if (this.hitCool <= 0) {
          this.hitCool = 1.5;
          this.note('rammed the suspect car', true);
        }
      }
    }
    along = this.vx * Math.cos(s.yaw) + this.vy * Math.sin(s.yaw);
    s.speed = along;

    // ---- speed limit
    const lim = this.cfg.speedLimit;
    if (lim && Math.abs(along) > lim * 1.12) {
      this.speeding += DT;
      if (this.speeding > 1.4) {
        this.speeding = -1.6;
        this.note(`speeding (${Math.round(Math.abs(along) * 3.6)} km/h, limit ${Math.round(lim * 3.6)})`, true);
      }
    } else this.speeding = Math.max(0, this.speeding - DT);

    // ---- stops
    const act = inp.act > 0;
    s.working = false;
    s.stops.forEach((st, i) => {
      if (st.done || !stopActive(s, i)) return;
      const d = st.def;
      if (d.due !== undefined && s.time > d.due) {
        if (d.strict && s.time - d.due - this.lateAt[i] * 12 >= 12) {
          this.lateAt[i]++;
          this.note(`${d.label}: getting worse`, true);
        }
        st.late = true;
      }
      if (!inZone(st, s.x, s.y) || !act) return;
      const sp = Math.abs(along);
      let ok = true;
      if (d.kind === 'stop') ok = sp < 0.7;
      if (d.minSpeed !== undefined && sp < d.minSpeed) ok = false;
      if (d.maxSpeed !== undefined && sp > d.maxSpeed) ok = false;
      if (!ok) return;
      s.working = true;
      st.prog += d.byDist ? sp * DT : DT;
      if (st.prog >= d.hold) {
        st.done = true;
        const gain = st.late && !d.strict ? Math.round(d.value / 2) : d.value;
        s.score += gain;
        this.note(`${d.label} ✓${st.late && !d.strict ? ' (late)' : ''}`);
      }
    });

    if (s.stops.every((q) => q.done) || s.time >= this.cfg.limit) this.done = true;
  }

  result(): JobResult {
    const s = this.s;
    const c = this.cfg;
    const complete = s.stops.every((q) => q.done);
    const left = Math.max(0, c.limit - s.time);
    const score = Math.max(0, Math.round(s.score - s.mistakes * c.penalty + (complete ? left * c.rush : 0)));
    return {
      score,
      pay: Math.min(c.payCap, Math.round(score * c.payMul)),
      stats: { done: s.stops.filter((q) => q.done).length, total: s.stops.length, mistakes: s.mistakes, seconds: Math.round(s.time) },
      complete,
    };
  }
}

const cfgs = new Map<string, DriveCfg>();
export function defineDriveJob(cfg: DriveCfg): void {
  cfgs.set(cfg.id, cfg);
  registerJob(cfg.id, (seed) => new DriveJob(cfg, seed));
}
export const driveCfg = (id: string): DriveCfg | undefined => cfgs.get(id);
export const driveJobIds = (): string[] => [...cfgs.keys()];

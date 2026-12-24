// CONSTRUCTION: tower crane operator. The cab rides the slewing jib; you slew (A/D), run the trolley out and in (W/S),
// reel the hook up and down (R/F) and hook on (Space). The load hangs from a cable, so it swings when the trolley or jib
// accelerates: a real pendulum driven by the trolley's acceleration. Lift each load clear of the half-built blocks, bring
// it over the pad of its own colour, wait for the swing to settle, lower it gently and unhook.
//
// Metres, x east, y north, z up. The mast stands at the origin. Pure and deterministic (see sim.ts).
import { DT, packInput, registerJob, rng, unpackInput, type JobInput, type JobResult, type JobSim } from './sim';

export const JIB_H = 32; // the trolley runs on the jib at this height
export const R_MIN = 3;
export const R_MAX = 30;
export const SLING = 1.5; // from the hook to the bottom of a hanging load
export const LOAD_H = 1.2;
export const PAD_R = 1.8;
export const HOOK_REACH = 1.6; // how close (in plan) the hook must be to a load to take it
export const TIME_LIMIT = 330;
export const N_LOADS = 4;
const G = 9.8;
const SWAY_DAMP = 0.45;
const SLEW_MAX = 0.2; // rad/s
const SLEW_ACC = 0.12;
const TROLLEY_MAX = 2.6;
const TROLLEY_ACC = 1.6;
const HOIST_MAX = 2.2;
const HOIST_SLOW = 1.3; // the last metres above the ground or a pad
const HOIST_ACC = 3;
export const HARD_LANDING = 0.9;

export const KIND_COLOR = [0xd0463a, 0x3a8fd8, 0xf2c230, 0x3ab05a] as const;
export interface Obstacle {
  x: number;
  y: number;
  r: number;
  h: number;
}
export interface CraneLoad {
  x: number;
  y: number;
  /** Height of the bottom above the ground. */
  z: number;
  kind: number;
  delivered: boolean;
  /** Distance from the pad centre when it was released (for the precision bonus). */
  miss: number;
  home: { x: number; y: number };
}
export interface Pad {
  x: number;
  y: number;
  kind: number;
}
export interface CraneState {
  slew: number;
  r: number;
  /** Cable length from the trolley to the hook. */
  len: number;
  /** Hook offset from the trolley in plan (the swing) and its speed. */
  ox: number;
  oy: number;
  ux: number;
  uy: number;
  hookX: number;
  hookY: number;
  hookZ: number;
  loads: CraneLoad[];
  pads: Pad[];
  obstacles: Obstacle[];
  /** Index of the load on the hook, or -1. */
  held: number;
  mistakes: number;
  time: number;
  events: string[];
  lastMistake: number;
  hoistV: number;
}

export function layoutFor(seed: number): { loads: CraneLoad[]; pads: Pad[]; obstacles: Obstacle[] } {
  const r = rng(seed ^ 0x6c33);
  const taken: Array<{ x: number; y: number; r: number }> = [{ x: 0, y: 0, r: 5 }];
  const place = (rad: number, rmin: number, rmax: number): { x: number; y: number } => {
    for (let i = 0; i < 400; i++) {
      const a = r() * Math.PI * 2;
      const d = rmin + r() * (rmax - rmin);
      const p = { x: Math.cos(a) * d, y: Math.sin(a) * d };
      if (taken.every((t) => Math.hypot(t.x - p.x, t.y - p.y) > t.r + rad + 2)) {
        taken.push({ ...p, r: rad });
        return p;
      }
    }
    const a = taken.length * 1.1;
    const p = { x: Math.cos(a) * 14, y: Math.sin(a) * 14 };
    taken.push({ ...p, r: rad });
    return p;
  };
  const obstacles: Obstacle[] = [];
  for (let i = 0; i < 2; i++) {
    const rad = 3 + r() * 1.5;
    const p = place(rad, 10, 22);
    obstacles.push({ ...p, r: rad, h: 8 + Math.floor(r() * 6) });
  }
  const loads: CraneLoad[] = [];
  const pads: Pad[] = [];
  for (let k = 0; k < N_LOADS; k++) {
    const l = place(1.6, 7, 27);
    loads.push({ ...l, z: 0, kind: k, delivered: false, miss: 0, home: { ...l } });
  }
  for (let k = 0; k < N_LOADS; k++) pads.push({ ...place(PAD_R, 7, 27), kind: k });
  return { loads, pads, obstacles };
}

export class CraneJob implements JobSim<CraneState> {
  readonly id = 'crane';
  readonly limit = TIME_LIMIT;
  tick = 0;
  done = false;
  private s: CraneState;
  private prevAct = 0;
  private slewV = 0;
  private trolleyV = 0;
  private prevVx = 0;
  private prevVy = 0;
  private prevTx = 0;
  private prevTy = 0;
  private cool = 0;
  private touching = false;

  constructor(seed: number) {
    const { loads, pads, obstacles } = layoutFor(seed);
    const slew = 0;
    const rr = 12;
    this.s = {
      slew,
      r: rr,
      len: 14,
      ox: 0,
      oy: 0,
      ux: 0,
      uy: 0,
      hookX: Math.cos(slew) * rr,
      hookY: Math.sin(slew) * rr,
      hookZ: JIB_H - 14,
      loads,
      pads,
      obstacles,
      held: -1,
      mistakes: 0,
      time: 0,
      events: [],
      lastMistake: -99,
      hoistV: 0,
    };
    this.prevTx = this.s.hookX;
    this.prevTy = this.s.hookY;
  }

  state(): CraneState {
    return this.s;
  }

  private mistake(msg: string): void {
    this.s.mistakes++;
    this.s.lastMistake = this.s.time;
    this.s.events.push(msg);
    if (this.s.events.length > 8) this.s.events.shift();
  }

  private approach(v: number, want: number, acc: number): number {
    return v < want ? Math.min(want, v + acc * DT) : Math.max(want, v - acc * DT);
  }

  private lowest(): number {
    const s = this.s;
    return s.held >= 0 ? SLING : 0.3;
  }

  step(raw: JobInput): void {
    if (this.done) return;
    const inp = unpackInput(packInput(raw));
    const s = this.s;
    this.tick++;
    s.time = this.tick * DT;
    this.cool = Math.max(0, this.cool - DT);

    // --- jib, trolley, hoist
    this.slewV = this.approach(this.slewV, inp.turn * SLEW_MAX, inp.turn === 0 ? SLEW_ACC * 1.4 : SLEW_ACC); // A (turn +1) swings the jib counter-clockwise seen from above
    s.slew += this.slewV * DT;
    this.trolleyV = this.approach(this.trolleyV, inp.fwd * TROLLEY_MAX, TROLLEY_ACC);
    s.r = Math.max(R_MIN, Math.min(R_MAX, s.r + this.trolleyV * DT));
    if (s.r === R_MIN || s.r === R_MAX) this.trolleyV = 0;
    const nearGround = s.held >= 0 ? s.hookZ - SLING < 3 : s.hookZ < 3;
    const hmax = nearGround ? HOIST_SLOW : HOIST_MAX;
    // lift +1 reels the hook up: the cable gets shorter
    s.hoistV = this.approach(s.hoistV, inp.lift * hmax, HOIST_ACC);
    s.len = Math.max(2, Math.min(JIB_H - this.lowest(), s.len - s.hoistV * DT));
    if (s.len === JIB_H - this.lowest() && s.hoistV < 0) {
      this.landed(-s.hoistV);
      s.hoistV = 0;
    } else this.touching = false;
    s.hookZ = JIB_H - s.len;

    // --- the trolley's own motion in plan, and its acceleration: that is what swings the load
    const tx = Math.cos(s.slew) * s.r;
    const ty = Math.sin(s.slew) * s.r;
    const vx = (tx - this.prevTx) / DT;
    const vy = (ty - this.prevTy) / DT;
    const ax = (vx - this.prevVx) / DT;
    const ay = (vy - this.prevVy) / DT;
    this.prevTx = tx;
    this.prevTy = ty;
    this.prevVx = vx;
    this.prevVy = vy;
    const w2 = G / Math.max(3, s.len);
    s.ux += (-w2 * s.ox - SWAY_DAMP * s.ux - ax) * DT;
    s.uy += (-w2 * s.oy - SWAY_DAMP * s.uy - ay) * DT;
    s.ox += s.ux * DT;
    s.oy += s.uy * DT;
    const lim = 0.5 * s.len;
    const od = Math.hypot(s.ox, s.oy);
    if (od > lim) {
      s.ox *= lim / od;
      s.oy *= lim / od;
    }
    s.hookX = tx + s.ox;
    s.hookY = ty + s.oy;

    // --- the load on the hook follows it
    if (s.held >= 0) {
      const l = s.loads[s.held];
      l.x = s.hookX;
      l.y = s.hookY;
      l.z = Math.max(0, s.hookZ - SLING);
      for (const o of s.obstacles) {
        if (l.z < o.h && Math.hypot(l.x - o.x, l.y - o.y) < o.r + 0.9 && this.cool <= 0) {
          this.mistake('swung the load into a building');
          this.cool = 1.5;
          s.ux *= -0.5;
          s.uy *= -0.5;
        }
      }
      if (l.z < JIB_H - 3 && Math.hypot(l.x, l.y) < 1.9 && this.cool <= 0) {
        this.mistake('hit the mast');
        this.cool = 1.5;
      }
    }

    // --- Space: hook on, or release
    if (inp.act > 0 && this.prevAct <= 0) this.hook();
    this.prevAct = inp.act;
    if (s.loads.every((l) => l.delivered) || s.time >= TIME_LIMIT) this.done = true;
  }

  private landed(speed: number): void {
    if (this.touching) return;
    this.touching = true;
    if (this.s.held >= 0 && speed > HARD_LANDING && this.cool <= 0) {
      this.mistake('set the load down hard');
      this.cool = 1;
    }
  }

  private hook(): void {
    const s = this.s;
    if (s.held >= 0) {
      const l = s.loads[s.held];
      if (l.z > 0.4) {
        this.mistake('dropped the load');
        l.x = l.home.x;
        l.y = l.home.y;
        l.z = 0;
        s.held = -1;
        return;
      }
      l.z = 0;
      const pad = s.pads.find((p) => p.kind === l.kind)!;
      const d = Math.hypot(l.x - pad.x, l.y - pad.y);
      if (d <= PAD_R) {
        l.delivered = true;
        l.miss = d;
        l.x = pad.x;
        l.y = pad.y;
      }
      s.held = -1;
      s.len = Math.min(s.len, JIB_H - 0.3);
      return;
    }
    let best = -1;
    let bd = HOOK_REACH;
    s.loads.forEach((l, i) => {
      if (l.delivered) return;
      const d = Math.hypot(l.x - s.hookX, l.y - s.hookY);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    if (best >= 0 && s.hookZ <= 2.2) {
      s.held = best;
      // taking the load: the hook must have room above the ground
      s.len = Math.min(s.len, JIB_H - SLING);
    } else if (best >= 0) this.mistake('hook was too high to catch the load');
  }

  result(): JobResult {
    const s = this.s;
    const delivered = s.loads.filter((l) => l.delivered);
    const precision = delivered.reduce((a, l) => a + Math.round((PAD_R - l.miss) * 8), 0);
    const complete = delivered.length === s.loads.length;
    const bonus = complete ? Math.round((TIME_LIMIT - s.time) * 0.5) : 0;
    const score = Math.max(0, delivered.length * 80 + precision - s.mistakes * 15 + bonus);
    return { score, pay: Math.min(420, Math.round(score * 0.55)), stats: { delivered: delivered.length, mistakes: s.mistakes, seconds: Math.round(s.time) }, complete };
  }
}

registerJob('crane', (seed) => new CraneJob(seed));

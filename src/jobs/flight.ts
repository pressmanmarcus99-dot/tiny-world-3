// AIRLINE: short-hop captain. Take off from Harbor Airport, fly the three gates to the next airport, line up on its runway
// and land. A simple but honest flight model: thrust against drag, climb costs speed, a stall when you get too slow,
// banking turns the aircraft, and the touchdown is judged on sink rate, speed, centreline, gear and bank.
//
// Metres, seconds, radians. x east, y north, heading 0 = east and counter-clockwise (like the other jobs). Pure and deterministic.
import { DT, packInput, registerJob, rng, unpackInput, type JobInput, type JobResult, type JobSim } from './sim';

export const TIME_LIMIT = 420;
export const RWY_LEN = 1100;
export const RWY_W = 40;
export const GATE_R = 260;
const G = 9.8;
const THRUST = 7.5;
export const VR = 46; // rotate
export const STALL = [42, 36, 30] as const; // by flap setting
export const FLAP_MAX = [200, 80, 72] as const; // flaps limit speed
export const GEAR_MAX = 80;
export const MAX_SINK = 4.0;
export const HARD_SINK = 2.6;

export interface Runway {
  /** The landing threshold and axis heading. */
  x: number;
  y: number;
  h: number;
}
export interface Gate {
  x: number;
  y: number;
  zMin: number;
  zMax: number;
  passed: boolean;
}
export interface FlightState {
  x: number;
  y: number;
  z: number;
  h: number;
  pitch: number;
  roll: number;
  v: number;
  gamma: number;
  thr: number;
  flaps: number;
  gear: boolean;
  onGround: boolean;
  stalled: boolean;
  runways: [Runway, Runway];
  gates: Gate[];
  mistakes: number;
  events: string[];
  lastMistake: number;
  time: number;
  /** null while flying; the outcome once the aircraft is down. */
  end: null | 'stopped' | 'crashed';
  landed: null | { sink: number; lat: number; along: number; v: number };
  fixVs: number;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Position along and across a runway, relative to its threshold and heading. */
export function rwyFrame(r: Runway, x: number, y: number): { along: number; lat: number } {
  const dx = x - r.x;
  const dy = y - r.y;
  return { along: dx * Math.cos(r.h) + dy * Math.sin(r.h), lat: -dx * Math.sin(r.h) + dy * Math.cos(r.h) };
}

export function layoutFor(seed: number): { runways: [Runway, Runway]; gates: Gate[] } {
  const r = rng(seed ^ 0xf11e);
  const A: Runway = { x: 0, y: 0, h: 0 };
  const dist = 3300 + r() * 1100;
  const a = (r() < 0.5 ? 1 : -1) * (0.7 + r() * 0.9); // to the left or right of straight on
  const fix = { x: Math.cos(a) * dist, y: Math.sin(a) * dist };
  // land roughly back across the field's direction of travel, never straight at the departure end
  const toward = Math.atan2(-fix.y, -fix.x);
  const h = wrap(toward + (r() - 0.5) * 1.2 + (r() < 0.5 ? 0.9 : -0.9));
  const B: Runway = { x: fix.x + Math.cos(h) * 1300, y: fix.y + Math.sin(h) * 1300, h };
  // the second gate sits on the extended runway axis, so the last leg is a straight line-up
  const mid = { x: fix.x - Math.cos(h) * 1800, y: fix.y - Math.sin(h) * 1800 };
  const gates: Gate[] = [
    { x: 1500, y: 0, zMin: 70, zMax: 500, passed: false },
    { x: mid.x, y: mid.y, zMin: 100, zMax: 600, passed: false },
    { x: fix.x, y: fix.y, zMin: 70, zMax: 330, passed: false },
  ];
  return { runways: [A, B], gates };
}

export class FlightJob implements JobSim<FlightState> {
  readonly id = 'flight';
  readonly limit = TIME_LIMIT;
  tick = 0;
  done = false;
  private s: FlightState;
  private prevTilt = 0;
  private prevAct = 0;
  private cool = 0;
  private offCool = 0;

  constructor(seed: number) {
    const { runways, gates } = layoutFor(seed);
    this.s = {
      x: 20,
      y: 0,
      z: 0,
      h: 0,
      pitch: 0,
      roll: 0,
      v: 0,
      gamma: 0,
      thr: 0,
      flaps: 0,
      gear: true,
      onGround: true,
      stalled: false,
      runways,
      gates,
      mistakes: 0,
      events: [],
      lastMistake: -99,
      time: 0,
      end: null,
      landed: null,
      fixVs: STALL[0],
    };
  }

  state(): FlightState {
    return this.s;
  }

  private mistake(msg: string): void {
    this.s.mistakes++;
    this.s.lastMistake = this.s.time;
    this.s.events.push(msg);
    if (this.s.events.length > 8) this.s.events.shift();
  }

  stallSpeed(): number {
    return STALL[this.s.flaps];
  }

  private onPavement(): boolean {
    const s = this.s;
    for (const [i, rw] of s.runways.entries()) {
      // runway A's threshold is at x=0 heading east; B's threshold is at (rw.x, rw.y)
      const f = rwyFrame(rw, s.x, s.y);
      if (f.along > -60 && f.along < RWY_LEN + 60 && Math.abs(f.lat) < RWY_W / 2 + 8) return true;
      void i;
    }
    return false;
  }

  step(raw: JobInput): void {
    if (this.done) return;
    const inp = unpackInput(packInput(raw));
    const s = this.s;
    this.tick++;
    s.time = this.tick * DT;
    this.cool = Math.max(0, this.cool - DT);
    this.offCool = Math.max(0, this.offCool - DT);

    // --- cockpit: throttle, flaps (tilt), gear (act)
    s.thr = Math.max(0, Math.min(1, s.thr + inp.lift * 0.5 * DT));
    if (inp.tilt !== 0 && this.prevTilt === 0) {
      const nf = Math.max(0, Math.min(2, s.flaps + (inp.tilt > 0 ? 1 : -1)));
      if (nf > s.flaps && s.v > FLAP_MAX[nf]) this.mistake('flaps extended too fast');
      else s.flaps = nf;
    }
    this.prevTilt = inp.tilt;
    if (inp.act > 0 && this.prevAct <= 0) {
      if (s.onGround && s.v > 5) this.mistake('gear cannot move on the roll');
      else if (s.onGround) s.gear = true;
      else s.gear = !s.gear;
    }
    this.prevAct = inp.act;

    // --- speed: thrust, drag, and climbing costs energy
    const drag = 0.0012 * s.v * s.v * (1 + (s.gear ? 0.35 : 0) + 0.28 * s.flaps);
    let dv = THRUST * s.thr - drag - (s.onGround ? 0 : G * Math.sin(s.gamma));
    if (s.onGround) {
      const braking = s.thr < 0.05;
      dv -= (this.onPavement() ? 0.5 : 4.2) + (braking ? 2.4 : 0);
      if (s.v < 0.4 && s.thr < 0.05 && dv < 0) dv = -s.v / DT; // come to a stop
    }
    s.v = Math.max(0, s.v + dv * DT);

    const vs = STALL[s.flaps];
    if (!s.onGround) {
      // --- the nose: W (+fwd) pushes down, S pulls up. Let go and the flight path stays where you left it.
      s.gamma -= inp.fwd * 0.11 * DT;
      s.stalled = s.v < vs;
      if (s.stalled) {
        s.gamma -= (0.5 + (vs - s.v) * 0.04) * DT;
        if (this.cool <= 0 && s.z > 3) {
          this.mistake('stalled');
          this.cool = 3;
        }
      }
      s.gamma = Math.max(-0.5, Math.min(0.3, s.gamma));
      // --- roll and heading
      const rwant = inp.turn * 0.5;
      s.roll += Math.max(-0.6 * DT, Math.min(0.6 * DT, rwant - s.roll));
      s.h = wrap(s.h + ((G * Math.tan(s.roll)) / Math.max(30, s.v)) * DT);
      if (s.v > FLAP_MAX[s.flaps] + 8 && this.cool <= 0) {
        this.mistake('overspeed with flaps out');
        this.cool = 3;
      }
      if (s.gear && s.v > GEAR_MAX + 10 && this.cool <= 0) {
        this.mistake('overspeed with the gear down');
        this.cool = 3;
      }
      s.pitch = s.gamma + 0.04;
    } else {
      // --- on the ground: steer with the nosewheel, rotate when fast enough
      s.roll = 0;
      s.h = wrap(s.h + inp.turn * 0.35 * Math.min(1, s.v / 12) * DT);
      s.gamma = 0;
      s.pitch = 0;
      if (inp.fwd < 0 && s.v >= VR - 4 * s.flaps && s.gear) {
        s.onGround = false;
        s.gamma = 0.03;
      }
      if (!this.onPavement() && s.v > 6 && this.offCool <= 0) {
        this.mistake('left the runway');
        this.offCool = 3;
      }
    }

    // --- move
    s.x += Math.cos(s.h) * s.v * Math.cos(s.gamma) * DT;
    s.y += Math.sin(s.h) * s.v * Math.cos(s.gamma) * DT;
    if (!s.onGround) {
      const vz = s.v * Math.sin(s.gamma);
      s.z += vz * DT;
      if (s.z <= 0) this.touchdown(-vz);
    }

    // --- gates
    for (const g of s.gates) {
      if (!g.passed && Math.hypot(g.x - s.x, g.y - s.y) < GATE_R && s.z >= g.zMin && s.z <= g.zMax) {
        g.passed = true;
        s.events.push('gate passed');
      }
    }
    if (s.end === 'crashed' || (s.end === 'stopped') || s.time >= TIME_LIMIT) this.done = true;
    // landed and rolled to a stop
    if (s.landed && s.onGround && s.v < 0.5 && !s.end) s.end = 'stopped';
    if (s.end) this.done = true;
  }

  private touchdown(sink: number): void {
    const s = this.s;
    s.z = 0;
    const rw = s.runways[1];
    const f = rwyFrame(rw, s.x, s.y);
    const onB = f.along > -80 && f.along < RWY_LEN + 80 && Math.abs(f.lat) < RWY_W / 2 + 10;
    const rwA = rwyFrame(s.runways[0], s.x, s.y);
    const onA = rwA.along > -80 && rwA.along < RWY_LEN + 80 && Math.abs(rwA.lat) < RWY_W / 2 + 10;
    const align = Math.abs(wrap(s.h - (onB ? rw.h : s.runways[0].h)));
    const crash = !s.gear || sink > MAX_SINK || Math.abs(s.roll) > 0.3 || align > 0.5 || s.v > STALL[s.flaps] * 1.9;
    if (crash) {
      s.end = 'crashed';
      s.events.push(!s.gear ? 'belly landing' : sink > MAX_SINK ? 'crashed on landing' : 'crashed on landing: bad angle or speed');
      this.mistake('crashed');
      return;
    }
    s.onGround = true;
    s.gamma = 0;
    s.roll = 0;
    if (!(onA || onB)) {
      s.end = 'crashed';
      s.events.push('landed off the runway');
      this.mistake('landed off the runway');
      return;
    }
    if (sink > HARD_SINK) this.mistake('hard landing');
    if (align > 0.2) this.mistake('landed crooked');
    if (onB) s.landed = { sink, lat: f.lat, along: f.along, v: s.v };
    else this.mistake('landed back on the departure runway');
  }

  result(): JobResult {
    const s = this.s;
    const gates = s.gates.filter((g) => g.passed).length;
    let score = gates * 50;
    const rwy = s.landed && s.end === 'stopped';
    if (s.landed) {
      score += 120;
      score += Math.max(0, Math.round((HARD_SINK - s.landed.sink) * 12));
      score += Math.max(0, Math.round((RWY_W / 2 - Math.abs(s.landed.lat)) * 2));
      if (s.landed.along > 0 && s.landed.along < 600) score += 30;
    }
    if (rwy) score += Math.max(0, Math.round((TIME_LIMIT - s.time) * 0.25));
    score = Math.max(0, score - s.mistakes * 20);
    const crashed = s.end === 'crashed';
    const pay = crashed ? Math.min(60, Math.round(score * 0.15)) : Math.min(520, Math.round(score * 0.9));
    return { score, pay: s.landed || gates > 0 || crashed ? pay : 0, stats: { gates, landed: s.landed ? 1 : 0, mistakes: s.mistakes, crashed: crashed ? 1 : 0, seconds: Math.round(s.time) }, complete: !!rwy && !crashed };
  }
}

registerJob('flight', (seed) => new FlightJob(seed));

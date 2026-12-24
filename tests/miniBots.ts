// Players that actually play each hands-on mini-game by pressing keys, to prove every one can be completed.
import { DT, NO_INPUT, Recorder, type JobInput, type JobSim } from '../src/jobs/sim';
import { wrapAngle } from '../src/jobs/mini';
import { padPos } from '../src/jobs/miniPads';
import { W, H } from '../src/jobs/miniWire';
import { cellCenter, COLS, ROWS } from '../src/jobs/miniAim';
import { LIMIT } from '../src/jobs/miniRadar';

type Any = any; // reaches into the sim for what a person would see on the screen

const steer = (me: { x: number; y: number; yaw: number }, tx: number, ty: number): { fwd: number; turn: number; d: number } => {
  const d = Math.hypot(tx - me.x, ty - me.y);
  const err = wrapAngle(Math.atan2(ty - me.y, tx - me.x) - me.yaw);
  return { turn: Math.abs(err) < 0.04 ? 0 : err > 0 ? 1 : -1, fwd: Math.abs(err) < 0.5 ? 1 : 0, d };
};

export type Bot = (sim: Any, tick: number) => Partial<JobInput>;

export const rhythmBot: Bot = (sim) => {
  const lanes = sim.cfg.lanes as number;
  const o: JobInput = { ...NO_INPUT };
  for (const n of sim.notes) {
    if (n.s !== 0 || Math.abs(n.t - (sim.time + DT)) > DT / 2 + 1e-9) continue;
    if (lanes === 1) o.act = 1;
    else if (lanes === 2) n.lane === 0 ? (o.act = 1) : (o.fwd = 1);
    else if (n.lane === 0) o.turn = 1;
    else if (n.lane === 3) o.turn = -1;
    else if (n.lane === 1) o.fwd = 1;
    else o.fwd = -1;
  }
  return o;
};

export const torqueBot: Bot = (sim, tick) => {
  const STAR = [0, 2, 4, 1, 3];
  if (sim.holding) return sim.gauge >= (sim.lo + sim.hi) / 2 ? {} : { act: 1 };
  const want = STAR[Math.min(4, sim.next)];
  if (sim.cursor !== want) return tick % 2 ? { turn: -1 } : {};
  return tick % 2 ? { act: 1 } : {};
};

export const padsBot: Bot = (sim) => {
  const me = sim.me;
  const want = sim.q.answer as number;
  const [px, py] = padPos(want);
  const t = Math.abs(me.x - px) > 0.6 ? { x: px, y: 0.8 } : { x: px, y: py };
  const s = steer(me, t.x, t.y);
  if (Math.abs(me.x - px) <= 0.6 && s.d < 0.25) return {};
  return { fwd: s.fwd, turn: s.turn };
};

export const sweepBot: Bot = (sim) => {
  const c = sim.cfg;
  const me = sim.me;
  const w = sim.w as number;
  const h = sim.h as number;
  const cell = (x: number, y: number): [number, number] => [Math.floor(x - c.room.x0), Math.floor(y - c.room.y0)];
  const center = (cx: number, cy: number): [number, number] => [c.room.x0 + cx + 0.5, c.room.y0 + cy + 0.5];
  const clear = (cx: number, cy: number) => {
    const [x, y] = center(cx, cy);
    return cx >= 0 && cy >= 0 && cx < w && cy < h && !c.solids.some((s: Any) => x > s.x0 - 0.6 && x < s.x1 + 0.6 && y > s.y0 - 0.6 && y < s.y1 + 0.6);
  };
  const full = c.mode === 'vacuum' && sim.bag >= 30;
  let goal: [number, number] | null = null;
  if (full) goal = cell(c.depot.x, c.depot.y);
  else {
    let bestD = 1e9;
    for (let i = 0; i < sim.dirt.length; i++) {
      if (sim.dirt[i] <= 0) continue;
      const gx = i % w;
      const gy = Math.floor(i / w);
      const [x, y] = center(gx, gy);
      const d = Math.hypot(x - me.x, y - me.y);
      if (d < bestD) {
        bestD = d;
        goal = [gx, gy];
      }
    }
  }
  if (!goal) return {};
  const [gcx, gcy] = full ? [c.depot.x, c.depot.y] : center(goal[0], goal[1]);
  const dist = Math.hypot(gcx - me.x, gcy - me.y);
  if (dist < (full ? 1.2 : 1.5)) {
    if (full) return { act: 1 };
    // mopping: put a wet-floor sign out first when there is none here
    const near = (sim.signs as Any[]).some((s) => s.until > sim.time && Math.hypot(s.x - me.x, s.y - me.y) < 2.2);
    if (c.mode === 'mop' && !near && (sim.signs as Any[]).filter((s) => s.until > sim.time).length < 2) return { lift: 1 };
    const err = Math.abs(wrapAngle(Math.atan2(gcy - me.y, gcx - me.x) - me.yaw));
    return { turn: steer(me, gcx, gcy).turn, act: err < 0.5 ? 1 : 0 };
  }
  const [sx, sy] = cell(me.x, me.y);
  const prev = new Map<number, number>([[sy * w + sx, -1]]);
  const q: Array<[number, number]> = [[sx, sy]];
  let found = -1;
  for (let i = 0; i < q.length && found < 0; i++) {
    const [x, y] = q[i];
    const [cx, cy] = center(x, y);
    if (Math.hypot(cx - gcx, cy - gcy) < 1.3) found = y * w + x;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (!clear(nx, ny) || prev.has(ny * w + nx)) continue;
      prev.set(ny * w + nx, y * w + x);
      q.push([nx, ny]);
    }
  }
  if (found < 0) return {};
  let at = found;
  let step = found;
  while (prev.get(at) !== -1 && prev.get(at) !== undefined) {
    step = at;
    at = prev.get(at)!;
  }
  const [tx, ty] = center(step % w, Math.floor(step / w));
  const s = steer(me, tx, ty);
  return { fwd: s.fwd, turn: s.turn };
};

export const wireBot: Bot = (sim, tick) => {
  const b = sim.board;
  const cur = sim.cur as [number, number];
  const en = sim.energized() as Set<number>;
  const target = (b.outlets as Array<[number, number]>).find((o) => !en.has(o[1] * W + o[0]));
  if (!target) return {};
  const atSrc = cur[0] === b.src[0] && cur[1] === b.src[1];
  if (atSrc && !sim.__draw) {
    sim.__draw = true;
    sim.__tgt = target[1] * W + target[0];
  }
  if (sim.__draw && en.has(sim.__tgt)) sim.__draw = false;
  const drawing = !!sim.__draw;
  const tgt: [number, number] = [sim.__tgt % W, Math.floor(sim.__tgt / W)];
  const hold = drawing ? 1 : 0;
  if (tick % 2) return { act: hold };
  const goal: [number, number] = drawing ? tgt : (b.src as [number, number]);
  const prev = new Map<number, number>([[cur[1] * W + cur[0], -1]]);
  const q: Array<[number, number]> = [cur];
  for (let i = 0; i < q.length; i++) {
    const [x, y] = q[i];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || b.water.has(ny * W + nx) || prev.has(ny * W + nx)) continue;
      prev.set(ny * W + nx, y * W + x);
      q.push([nx, ny]);
    }
  }
  let at = goal[1] * W + goal[0];
  let step = at;
  while (prev.get(at) !== undefined && prev.get(at) !== -1) {
    step = at;
    at = prev.get(at)!;
  }
  const dx = (step % W) - cur[0];
  const dy = Math.floor(step / W) - cur[1];
  return { turn: -dx, fwd: dy, act: hold };
};

export const aimBot: Bot = (sim) => {
  // the hottest window first
  // stay on one window until it is out, then take the hottest remaining
  let best: number = sim.__tgt ?? -1;
  if (best < 0 || sim.heat[best] <= 0) {
    best = -1;
    for (let i = 0; i < sim.heat.length; i++) if (sim.heat[i] > 0 && (best < 0 || sim.heat[i] > sim.heat[best])) best = i;
    sim.__tgt = best;
  }
  if (best < 0) return {};
  const [cx, cz] = cellCenter(best % COLS, Math.floor(best / COLS));
  void ROWS;
  const wantYaw = Math.atan2(cx, 12);
  const wantPitch = Math.atan2(cz - 1.0, 12);
  const o: Partial<JobInput> = {};
  o.turn = Math.abs(sim.yaw - wantYaw) < 0.03 ? 0 : sim.yaw > wantYaw ? 1 : -1;
  o.fwd = Math.abs(sim.pitch - wantPitch) < 0.03 ? 0 : sim.pitch < wantPitch ? 1 : -1;
  const aimed = Math.hypot(...(sim.target() as [number, number]).map((v: number, k: number) => v - (k ? cz : cx)) as [number, number]) < 0.9;
  // spray while there is water; let the tank recover when it runs out
  sim.__spray = sim.tank <= 0.02 ? false : sim.tank >= 0.4 ? true : (sim.__spray ?? true);
  o.act = aimed && sim.__spray ? 1 : 0;
  return o;
};

export const reelBot: Bot = (sim) => {
  const o: Partial<JobInput> = {};
  o.turn = Math.abs(sim.rod - sim.side) < 0.08 ? 0 : sim.rod > sim.side ? 1 : -1;
  sim.__reel = sim.tension > 0.72 ? false : sim.tension < 0.45 ? true : (sim.__reel ?? true);
  o.act = sim.__reel ? 1 : 0;
  return o;
};

export const radarBot: Bot = (sim, tick) => {
  const next = (sim.cars as Array<{ t: number; speed: number; state: number }>).find((c) => c.state === 0 && Math.abs(c.t - sim.time) <= 0.4);
  if (next && next.speed > LIMIT * 1.1 && Math.abs(next.t - sim.time) < 0.1 && tick % 1 === 0) return { act: 1 };
  return {};
};

/** Play a whole shift with a bot; returns what the server would replay. */
export function play(sim: JobSim, bot: Bot | null, maxSeconds = 400): number[] {
  const rec = new Recorder();
  let tick = 0;
  while (!sim.done && tick < maxSeconds * 60) {
    const inp: JobInput = { ...NO_INPUT, ...(bot ? bot(sim as Any, tick) : {}) };
    rec.push(inp);
    sim.step(inp);
    tick++;
  }
  return rec.runs();
}

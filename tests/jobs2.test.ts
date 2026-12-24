import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createJob as createAny, jobIds, NO_INPUT, replay, type JobInput, type JobSim } from '../src/jobs/sim';
import '../src/jobs/catalog';
import { JOB_INFO } from '../src/jobs/catalog';
import { StationJob, stationJobIds, stationCfg, type StationDef, type StationJobState } from '../src/jobs/station';
import { DriveJob, driveCfg, driveJobIds, inZone, stopActive, type DriveState } from '../src/jobs/drive';
const createJob = (id: string, seed: number): JobSim => (driveCfg(id) ? new DriveJob(driveCfg(id)!, seed) : createAny(id, seed)!);

const IDLE_STATION = stationJobIds();
const IDLE_DRIVE = driveJobIds();

test('all twenty industries have a playable job registered with a title and keys', () => {
  const industries = new Set(JOB_INFO.map((j) => j.industry));
  assert.ok(industries.size >= 20, `industries: ${[...industries].join(', ')}`);
  for (const j of JOB_INFO) {
    assert.ok(jobIds().includes(j.id), `${j.id} registered`);
    assert.ok(j.title && j.blurb && j.keys);
  }
  assert.equal(IDLE_STATION.length, 9);
  assert.equal(IDLE_DRIVE.length, 7);
});

test('every new job runs out the clock when nobody plays, deterministically, and pays nothing', () => {
  for (const id of [...IDLE_STATION, ...IDLE_DRIVE]) {
    const a = replay(id, 7, [])!;
    const b = replay(id, 7, [])!;
    assert.ok(a, id);
    assert.deepEqual(a.result, b.result, `${id} deterministic`);
    assert.equal(a.result.pay, 0, `${id} idle pay`);
    assert.equal(a.result.complete, false);
  }
});

// ------------------------------------------------------------------ carry-and-process bot (places the cook beside each station)
const press = (sim: JobSim, extra: Partial<JobInput> = {}) => {
  sim.step({ ...NO_INPUT, ...extra, act: 0 });
  sim.step({ ...NO_INPUT, ...extra, act: extra.act ?? 1 });
  sim.step(NO_INPUT);
};
function goTo(sim: StationJob, def: StationDef): void {
  const s = sim.state();
  const room = s.cfg.room;
  const spots: Array<[number, number, number]> = [
    [def.x, def.y - def.hy - 0.55, Math.PI / 2],
    [def.x, def.y + def.hy + 0.55, -Math.PI / 2],
    [def.x - def.hx - 0.55, def.y, 0],
    [def.x + def.hx + 0.55, def.y, Math.PI],
  ];
  for (const [x, y, yaw] of spots) {
    if (x < room.x0 + 0.45 || x > room.x1 - 0.45 || y < room.y0 + 0.45 || y > room.y1 - 0.45) continue;
    const clear = s.stations.every((t) => Math.hypot(Math.max(Math.abs(x - t.def.x) - t.def.hx, 0), Math.max(Math.abs(y - t.def.y) - t.def.hy, 0)) >= 0.42 || t.def === def);
    if (!clear) continue;
    s.x = x;
    s.y = y;
    s.yaw = yaw;
    s.speed = 0;
    return;
  }
  throw new Error(`no free spot at ${def.id}`);
}
function obtain(sim: StationJob, id: string): void {
  const s = sim.state();
  const defs = s.cfg.stations;
  const src = defs.find((d) => d.type === 'source' && d.makes === id);
  if (src) {
    goTo(sim, src);
    press(sim);
    assert.equal(s.held?.id, id, `took ${id}`);
    return;
  }
  const proc = defs.find((d) => d.type === 'process' && Object.values(d.map ?? {}).includes(id));
  if (proc) {
    const input = Object.keys(proc.map!).find((k) => proc.map![k] === id)!;
    obtain(sim, input);
    goTo(sim, proc);
    press(sim);
    const st = s.stations.find((t) => t.def === proc)!;
    if (proc.work === 'tap') for (let i = 0; i < (proc.time ?? 3); i++) press(sim, { lift: 1, act: 0 });
    else for (let i = 0; i < 60 * 40 && st.slots[0]?.id !== id; i++) sim.step(NO_INPUT);
    assert.equal(st.slots[0]?.id, id, `${proc.id} made ${id}`);
    goTo(sim, proc);
    press(sim);
    assert.equal(s.held?.id, id);
    return;
  }
  const asm = defs.find((d) => d.type === 'assemble' && d.product === id);
  if (asm) {
    for (const part of asm.recipe!) {
      obtain(sim, part);
      goTo(sim, asm);
      press(sim);
      assert.equal(s.held, null, `${part} placed`);
    }
    goTo(sim, asm);
    press(sim);
    assert.equal(s.held?.id, id, `took ${id} from ${asm.id}`);
    return;
  }
  throw new Error(`nothing makes ${id}`);
}
function work(sim: StationJob): StationJobState {
  const s = sim.state();
  for (let guard = 0; !sim.done && guard < 400; guard++) {
    const o = s.orders.find((q) => !q.done && !q.failed);
    if (!o) {
      for (let i = 0; i < 30 && !sim.done; i++) sim.step(NO_INPUT);
      continue;
    }
    obtain(sim, o.item);
    goTo(sim, s.cfg.stations.find((d) => d.id === o.station)!);
    press(sim);
  }
  return s;
}

for (const id of IDLE_STATION) {
  test(`${id}: every request can be made from scratch with the supplies, machines and bench, and serving them all earns a perfect shift`, () => {
    const sim = new StationJob(stationCfg(id)!, 11);
    const s = work(sim);
    const r = sim.result();
    assert.equal(s.failed, 0, 'nobody gave up');
    assert.equal(s.mistakes, 0, `mistakes: ${s.events.join(' | ')}`);
    assert.equal(s.served, stationCfg(id)!.goal);
    assert.ok(r.complete && r.pay > 100, `${id} pay ${r.pay}`);
    assert.ok(sim.tick / 60 < stationCfg(id)!.limit, 'finished inside the time limit');
  });
}

test('station rules: wrong items, spoiled items, the floor and idle customers all cost you', () => {
  const sim = new StationJob(stationCfg('hospital')!, 3);
  const s = sim.state();
  const cfg = s.cfg;
  // wrong part on the injection tray
  obtain(sim, 'bandage');
  goTo(sim, cfg.stations.find((d) => d.id === 'inj')!);
  press(sim);
  assert.equal(s.mistakes, 1);
  // a syringe left in the sterilizer too long is spoiled
  s.held = null;
  obtain(sim, 'syringe');
  const ster = cfg.stations.find((d) => d.id === 'steril')!;
  goTo(sim, ster);
  press(sim);
  for (let i = 0; i < 60 * 20; i++) sim.step(NO_INPUT);
  assert.equal(s.stations.find((t) => t.def === ster)!.slots[0].id, 'ruined');
  // dropping on the floor
  s.held = { id: 'vial', p: 0 };
  s.x = 0;
  s.y = 0;
  s.yaw = -Math.PI / 2;
  const before = s.mistakes;
  press(sim);
  assert.equal(s.mistakes, before + 1);
  // customers give up
  for (let i = 0; i < 60 * 130 && !sim.done; i++) sim.step(NO_INPUT);
  assert.ok(s.failed > 0);
});

// ------------------------------------------------------------------ drive bot (puts the vehicle in each stop and works it)
function freePoint(s: DriveState, i: number): [number, number] {
  const st = s.stops[i];
  const R = s.cfg.veh.radius + 0.3;
  const free = (x: number, y: number) =>
    x > s.cfg.arena.x0 + R && x < s.cfg.arena.x1 - R && y > s.cfg.arena.y0 + R && y < s.cfg.arena.y1 - R &&
    s.layout.boxes.every((b) => !b.solid || Math.hypot(Math.max(Math.abs(x - b.x) - b.sx / 2, 0), Math.max(Math.abs(y - b.y) - b.sy / 2, 0)) > R);
  const reach = Math.max(st.def.r - 1.5, 0);
  const cand: Array<[number, number]> = [[0, 0], [reach, 0], [-reach, 0], [0, reach], [0, -reach]];
  for (const [dx, dy] of cand) if (inZone(st, st.x + dx, st.y + dy) && free(st.x + dx, st.y + dy)) return [st.x + dx, st.y + dy];
  throw new Error(`no free point in stop ${st.def.label}`);
}
function drive(id: string, seed: number): { sim: DriveJob; s: DriveState } {
  const sim = createJob(id, seed) as DriveJob;
  const s = sim.state();
  const v = sim as unknown as { vx: number; vy: number };
  for (let guard = 0; !sim.done && guard < 60 * 240; guard++) {
    const i = s.stops.findIndex((_, k) => stopActive(s, k));
    if (i < 0) break;
    const st = s.stops[i];
    const d = st.def;
    if (d.mover !== undefined) {
      const m = s.movers[d.mover];
      s.x = m.x - Math.cos(m.yaw) * 5;
      s.y = m.y - Math.sin(m.yaw) * 5;
      s.yaw = m.yaw;
      v.vx = Math.cos(m.yaw) * 6;
      v.vy = Math.sin(m.yaw) * 6;
    } else if (d.byDist || d.minSpeed) {
      // drive along the strip / through the school
      const x0 = d.hx !== undefined ? st.x - d.hx + 1 : st.x - 2;
      if (!inZone(st, s.x, s.y) || s.x > st.x + (d.hx ?? 2) - 0.5) {
        s.x = x0;
        s.y = st.y;
      }
      s.yaw = 0;
      v.vx = d.maxSpeed ? Math.min(2, d.maxSpeed - 0.5) : 3;
      v.vy = 0;
    } else {
      const [x, y] = freePoint(s, i);
      s.x = x;
      s.y = y;
      v.vx = 0;
      v.vy = 0;
    }
    sim.step({ ...NO_INPUT, act: 1, fwd: d.byDist || d.minSpeed ? 1 : 0 });
  }
  return { sim, s };
}

for (const id of IDLE_DRIVE) {
  test(`${id}: every stop can be reached and worked, and finishing them all completes the job`, () => {
    const { sim, s } = drive(id, 5);
    const r = sim.result();
    assert.ok(s.stops.every((q) => q.done), `unfinished: ${s.stops.filter((q) => !q.done).map((q) => q.def.label).join(', ')}`);
    assert.ok(r.complete && r.pay > 100, `${id}: pay ${r.pay}, score ${r.score}, mistakes ${s.mistakes}: ${s.events.join(' | ')}`);
    assert.ok(sim.tick / 60 < s.cfg.limit);
  });
}

test('stops need their prerequisites, and layouts differ by seed', () => {
  const a = createJob('delivery', 1) as DriveJob;
  const s = a.state();
  assert.deepEqual(s.stops.map((_, i) => stopActive(s, i)), [true, false, false, false, false, false]);
  const labels = (seed: number) => (createJob('delivery', seed) as DriveJob).state().stops.map((q) => `${q.x},${q.y}`).join(';');
  assert.notEqual(labels(1), labels(2));
});

test('vehicles have weight: they accelerate, brake, crash into buildings and boats drift', () => {
  const sim = createJob('delivery', 1) as DriveJob;
  const s = sim.state();
  for (let i = 0; i < 60 * 6; i++) sim.step({ ...NO_INPUT, fwd: 1 });
  assert.ok(s.speed > 10 && s.speed <= s.cfg.veh.max + 0.01, `speed ${s.speed}`);
  const x = s.x;
  for (let i = 0; i < 20; i++) sim.step(NO_INPUT);
  assert.ok(s.x > x, 'coasts');
  // drive into the map edge at speed: a mistake
  s.y = -70;
  s.yaw = -Math.PI / 2;
  const v = sim as unknown as { vx: number; vy: number };
  v.vx = 0;
  v.vy = -10;
  s.y = -68;
  for (let i = 0; i < 30; i++) sim.step({ ...NO_INPUT, fwd: 1 });
  assert.ok(s.mistakes >= 1, 'crash counted');
  // a boat keeps sliding sideways after the helm is turned; a van does not
  const lateral = (id: string) => {
    const j = createJob(id, 2) as DriveJob;
    const js = j.state();
    for (let i = 0; i < 60 * 4; i++) j.step({ ...NO_INPUT, fwd: 1 });
    for (let i = 0; i < 30; i++) j.step({ ...NO_INPUT, turn: 1 });
    for (let i = 0; i < 20; i++) j.step(NO_INPUT);
    const jv = j as unknown as { vx: number; vy: number };
    const along = jv.vx * Math.cos(js.yaw) + jv.vy * Math.sin(js.yaw);
    return Math.hypot(jv.vx - along * Math.cos(js.yaw), jv.vy - along * Math.sin(js.yaw));
  };
  assert.ok(lateral('fishing') > lateral('delivery') + 0.3, 'boat drifts');
});

test('speeding and hitting pedestrians are mistakes; a late stop is worth half', () => {
  const sim = createJob('delivery', 9) as DriveJob;
  const s = sim.state();
  s.x = -60;
  s.y = -60;
  s.yaw = 0;
  for (let i = 0; i < 60 * 14; i++) {
    sim.step({ ...NO_INPUT, fwd: 1 });
    if (s.x > 70) s.x = -60;
  }
  assert.ok(s.events.some((e) => e.includes('speeding')), s.events.join('|'));
  const late = createJob('delivery', 9) as DriveJob;
  const ls = late.state();
  ls.stops[0].late = true;
  ls.x = ls.stops[0].x;
  ls.y = ls.stops[0].y;
  for (let i = 0; i < 60 * 2; i++) late.step({ ...NO_INPUT, act: 1 });
  assert.ok(ls.stops[0].done);
  assert.equal(ls.score, 30, 'half of 60');
});

// ------------------------------------------------------------------ real driving (no teleporting): keyboard-style input only
function steerTo(sim: DriveJob, tx: number, ty: number, o: { act?: boolean; speed?: number; reach?: number; max?: number } = {}): boolean {
  const s = sim.state();
  const want = o.speed ?? 4;
  for (let i = 0; i < 60 * (o.max ?? 40) && !sim.done; i++) {
    const dx = tx - s.x;
    const dy = ty - s.y;
    const dist = Math.hypot(dx, dy);
    if (dist < (o.reach ?? 1.5)) return true;
    let err = Math.atan2(dy, dx) - s.yaw;
    err = Math.atan2(Math.sin(err), Math.cos(err));
    const turn = err > 0.08 ? 1 : err < -0.08 ? -1 : 0;
    const v = Math.abs(err) > 1.0 ? Math.min(want, 2.2) : want;
    const fwd = s.speed < v - 0.3 ? 1 : s.speed > v + 0.5 ? -1 : 0;
    sim.step({ ...NO_INPUT, fwd, turn, act: o.act ? 1 : 0 });
  }
  return false;
}

test('real driving: a van can drive from the start to the depot and load the parcels', () => {
  const sim = createJob('delivery', 4) as DriveJob;
  const s = sim.state();
  assert.ok(steerTo(sim, s.stops[0].x, s.stops[0].y, { speed: 8, reach: 2 }), 'reached the depot');
  for (let i = 0; i < 60 * 3 && s.speed > 0.4; i++) sim.step({ ...NO_INPUT, fwd: -1 });
  for (let i = 0; i < 60 * 3 && !s.stops[0].done; i++) sim.step({ ...NO_INPUT, act: 1 });
  assert.ok(s.stops[0].done, 'loaded');
  assert.equal(s.mistakes, 0, s.events.join('|'));
});

test('real driving: a tractor can plough and harvest the whole field with keyboard-style steering, then park at the barn', () => {
  const sim = createJob('farming', 1) as DriveJob;
  const s = sim.state();
  const strips = s.stops.slice(0, 5);
  strips.forEach((st, i) => {
    const east = i % 2 === 0;
    const xs = st.x - st.def.hx! + 1.5;
    const xe = st.x + st.def.hx! - 1.5;
    const [from, to] = east ? [xs, xe] : [xe, xs];
    if (i === 0) assert.ok(steerTo(sim, from - 8, st.y, { speed: 4, reach: 1.5, max: 60 }), 'to the first row');
    else assert.ok(steerTo(sim, from, st.y, { speed: 3.2, reach: 1.0, max: 30 }), `into row ${i + 1}`);
    assert.ok(steerTo(sim, to, st.y, { act: true, speed: 4, reach: 1.2, max: 40 }), `along row ${i + 1}`);
    // the end of the strip: keep going a little so the row is finished, then line up for the next
  });
  assert.ok(strips.every((q) => q.done), `rows done: ${strips.map((q) => Math.round(q.prog)).join(',')} events ${s.events.join('|')}`);
  assert.ok(steerTo(sim, 30, 18, { speed: 5, reach: 2, max: 30 }));
  assert.ok(steerTo(sim, -56, 21, { speed: 5, reach: 2, max: 40 }));
  for (let i = 0; i < 60 * 3 && s.speed > 0.4; i++) sim.step({ ...NO_INPUT, fwd: -1 });
  for (let i = 0; i < 60 * 4 && !sim.done; i++) sim.step({ ...NO_INPUT, act: 1 });
  assert.ok(sim.done && sim.result().complete, `finished: ${s.stops.filter((q) => !q.done).map((q) => q.def.label).join(',')} ${s.events.join('|')}`);
});

// Drawing and keys for every drive-and-work job (rules: src/jobs/drive.ts, maps: driveJobs.ts).
import { MeshBuilder, hex } from '../engine/mesh';
import type { GpuMesh } from '../engine/renderer';
import { mat4Identity, mat4Multiply, mat4RotationZ, mat4Translation } from '../engine/mat4';
import type { JobInput } from '../jobs/sim';
import { driveCfg, stopActive, type DriveState, type Mover, type Stop, type VehicleDef } from '../jobs/drive';
import type { JobView, JobViewCtx } from './jobMode';

export class DriveView implements JobView {
  private world: GpuMesh | null = null;
  private parts = new Map<string, GpuMesh>();
  private cam = { yaw: 0 };
  private addr: string[] = [];

  setExtra(e: { addr?: string[] }): void {
    this.addr = e.addr ?? [];
  }

  input(d: (c: string) => boolean): JobInput {
    return {
      fwd: (d('KeyW') || d('ArrowUp') ? 1 : 0) - (d('KeyS') || d('ArrowDown') ? 1 : 0),
      turn: (d('KeyA') || d('ArrowLeft') ? 1 : 0) - (d('KeyD') || d('ArrowRight') ? 1 : 0),
      lift: 0,
      tilt: 0,
      act: d('Space') ? 1 : 0,
    };
  }

  hud(s: DriveState, limit: number) {
    const w = s.cfg.words;
    const done = s.stops.filter((q) => q.done).length;
    const next = s.stops.map((q, i) => ({ q, i })).filter((o) => stopActive(s, o.i));
    const late = (o: { q: DriveState['stops'][number] }) => (o.q.def.due !== undefined ? ` (due ${Math.max(0, Math.ceil(o.q.def.due - s.time))}s)` : '');
    const pct = (o: { q: DriveState['stops'][number] }) => (o.q.prog > 0 ? ` ${Math.min(100, Math.round((o.q.prog / o.q.def.hold) * 100))}%` : '');
    return {
      top: `<span>⏱ <b>${Math.ceil(Math.max(0, limit - s.time))}s</b></span><span>${w.top} <b>${done}/${s.stops.length}</b></span><span>Mistakes <b>${s.mistakes}</b></span><span>Speed <b>${Math.abs(s.speed * 3.6).toFixed(0)} km/h</b></span>`,
      brief: `${w.brief}${this.addr.length ? `<br>Real addresses today: ${this.addr.join(' · ')}` : ''}<br>Now: ${next.length ? next.map((o) => `${o.q.def.label.replace(/Deliver parcel (\d)/, (m, i) => (this.addr[Number(i) - 1] ? `${m} → ${this.addr[Number(i) - 1]}` : m))}${late(o)}${pct(o)}`).join(' · ') : 'all done'}`,
      help: `${w.help} · Esc leave`,
      bad: s.time - s.lastMistake < 1.5 ? s.events[s.events.length - 1] : undefined,
      wait: w.wait,
      doneTitle: (c: boolean) => (c ? w.done : 'Shift over'),
      stats: (r: { stats: Record<string, number> }) => `${w.top}: <b>${r.stats.done ?? 0}/${r.stats.total ?? 0}</b> · Mistakes: <b>${r.stats.mistakes ?? 0}</b> · Time: <b>${r.stats.seconds ?? 0}s</b>`,
      again: w.again,
    };
  }

  private part(c: JobViewCtx, key: string, f: (b: MeshBuilder) => void): GpuMesh {
    let m = this.parts.get(key);
    if (!m) {
      const b = new MeshBuilder();
      f(b);
      m = c.game.renderer.createMesh(b.build());
      this.parts.set(key, m);
    }
    return m;
  }

  private build(c: JobViewCtx, s: DriveState): void {
    const a = s.cfg.arena;
    const L = s.layout;
    const w = new MeshBuilder();
    w.box(0, 0, -0.3, 400, 400, 0.6, hex(L.ground));
    const cx = (a.x0 + a.x1) / 2;
    const cy = (a.y0 + a.y1) / 2;
    for (const rd of L.roads) {
      w.box(rd.x, rd.y, 0.02, rd.sx, rd.sy, 0.04, hex(rd.color));
      // dashes
      if (rd.sx < rd.sy) for (let y = rd.y - rd.sy / 2 + 3; y < rd.y + rd.sy / 2; y += 8) w.box(rd.x, y, 0.05, 0.25, 3, 0.02, hex(0xf4efe0));
      else for (let x = rd.x - rd.sx / 2 + 3; x < rd.x + rd.sx / 2; x += 8) w.box(x, rd.y, 0.05, 3, 0.25, 0.02, hex(0xf4efe0));
    }
    for (const b of L.boxes) {
      w.box(b.x, b.y, b.h / 2, b.sx, b.sy, b.h, hex(b.color));
      if (b.h > 3 && b.sx > 12) {
        w.box(b.x, b.y, b.h + 0.15, b.sx + 0.4, b.sy + 0.4, 0.3, hex(0x555b66));
        for (let i = -2; i <= 2; i++) w.box(b.x + i * (b.sx / 5.5), b.y - b.sy / 2 - 0.05, b.h * 0.55, 1.6, 0.08, b.h * 0.4, hex(0x335577));
      }
    }
    // edge of the map: a low fence
    const fence = hex(0x8a8a8a);
    w.box(cx, a.y0, 0.5, a.x1 - a.x0, 0.2, 1.0, fence);
    w.box(cx, a.y1, 0.5, a.x1 - a.x0, 0.2, 1.0, fence);
    w.box(a.x0, cy, 0.5, 0.2, a.y1 - a.y0, 1.0, fence);
    w.box(a.x1, cy, 0.5, 0.2, a.y1 - a.y0, 1.0, fence);
    this.world = c.game.renderer.createMesh(w.build());
  }

  private vehMesh(c: JobViewCtx, v: VehicleDef): GpuMesh {
    return this.part(c, `veh-${v.kind}`, (b) => {
      const col = hex(v.color);
      const dark = hex(0x1b1d21);
      const R = v.radius;
      if (v.kind === 'boat') {
        b.ellipsoid([0, 0, 0.5], R * 1.7, R * 0.9, 0.7, 14, 10, () => col);
        b.box(-0.4, 0, 1.4, 1.8, 1.3, 1.0, hex(0xd8dce2));
        b.box(-0.4, 0, 2.05, 2.0, 1.5, 0.12, hex(0x2f6fb0));
        b.box(1.0, 0, 1.2, 0.1, 0.1, 1.6, hex(0x555b66));
        return;
      }
      if (v.kind === 'tractor') {
        b.box(0.8, 0, 0.9, 2.2, 1.4, 1.0, col);
        b.box(-0.6, 0, 1.3, 1.4, 1.5, 1.2, hex(0x3a3d44));
        b.box(-0.6, 0, 2.0, 1.6, 1.6, 0.1, col);
        for (const sy of [-1, 1]) {
          b.box(-0.9, sy * 1.0, 0.7, 1.4, 0.5, 1.4, dark);
          b.box(1.3, sy * 0.85, 0.4, 0.8, 0.3, 0.8, dark);
        }
        b.box(-2.1, 0, 0.5, 0.5, 1.8, 0.2, hex(0x777777)); // implement
        return;
      }
      const len = v.kind === 'bus' ? 4.2 : v.kind === 'truck' || v.kind === 'fire' ? 3.4 : v.kind === 'police' ? 2.3 : 2.5;
      const wid = R * 0.95;
      b.box(0, 0, 0.8, len * 2, wid * 1.8, 1.0, col);
      if (v.kind === 'van') b.box(-0.2, 0, 1.9, len * 1.5, wid * 1.7, 1.2, col);
      if (v.kind === 'bus') {
        b.box(0, 0, 1.7, len * 2, wid * 1.8, 1.2, col);
        for (let i = -3; i <= 3; i++) b.box(i * 1.1, wid * 0.91, 1.7, 0.8, 0.05, 0.6, hex(0x9fd0f0));
        b.box(0, 0, 2.35, len * 2, wid * 1.8, 0.1, hex(0xe8e8e8));
      }
      if (v.kind === 'truck') {
        b.box(2.0, 0, 1.6, 1.4, wid * 1.7, 1.2, hex(0xe8e8e8)); // cab
        b.box(-1.0, 0, 1.9, 3.8, wid * 1.8, 1.7, hex(0x2a6a34)); // body
      }
      if (v.kind === 'fire') {
        b.box(2.0, 0, 1.6, 1.4, wid * 1.7, 1.1, col);
        b.box(-0.8, 0, 1.55, 4.0, wid * 1.5, 0.9, hex(0xe8e8e8));
        b.box(-0.8, 0, 2.2, 4.4, 0.3, 0.3, hex(0xcccccc)); // ladder
        b.box(2.6, 0, 2.3, 0.3, wid * 1.5, 0.15, hex(0x4a7aff)); // lights
      }
      if (v.kind === 'police') {
        b.box(-0.1, 0, 1.55, len * 0.9, wid * 1.6, 0.8, hex(0xf2f2f2));
        b.box(-0.1, -0.35, 2.05, 0.4, 0.5, 0.2, hex(0xe02020));
        b.box(-0.1, 0.35, 2.05, 0.4, 0.5, 0.2, hex(0x2060ff));
        b.box(0, 0, 0.95, len * 2 + 0.02, wid * 1.8 + 0.02, 0.3, hex(0xf2f2f2));
      }
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) b.box(sx * len * 0.62, sy * wid * 0.92, 0.38, 0.9, 0.3, 0.76, dark);
    });
  }

  private moverMesh(c: JobViewCtx, m: Mover): GpuMesh {
    return this.part(c, `mv-${m.kind}-${m.color}`, (b) => {
      const col = hex(m.color);
      if (m.kind === 'ped') {
        b.cylinderZ(0, 0, 0, 0.3, 1.2, 8, col);
        b.ellipsoid([0, 0, 1.5], 0.22, 0.22, 0.25, 8, 6, () => hex(0xe0b090));
      } else if (m.kind === 'boat') {
        b.ellipsoid([0, 0, 0.4], 3.0, 1.5, 0.6, 12, 8, () => col);
        b.box(-0.5, 0, 1.2, 1.6, 1.2, 0.8, hex(0xe0e0e0));
      } else {
        b.box(0, 0, 0.7, 4.0, 1.8, 0.9, col);
        b.box(-0.2, 0, 1.45, 2.2, 1.6, 0.7, hex(0x9fd0f0));
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) b.box(sx * 1.3, sy * 0.9, 0.35, 0.8, 0.25, 0.7, hex(0x1b1d21));
        if (m.kind === 'suspect') b.box(-1.6, 0, 1.3, 0.2, 1.4, 0.15, hex(0xff3030));
      }
    });
  }

  private zone(c: JobViewCtx, d: Stop, active: boolean): GpuMesh {
    return this.part(c, `zone-${d.color}-${d.r}-${d.hx ?? 0}-${d.hy ?? 0}-${active ? 1 : 0}`, (b) => {
      const col = hex(d.color);
      if (d.hx !== undefined && d.hy !== undefined) {
        b.box(0, 0, 0.09, d.hx * 2, d.hy * 2, 0.06, col);
        if (active) b.box(0, 0, 0.7, d.hx * 2, 0.12, 1.2, col);
      } else {
        b.cylinderZ(0, 0, 0.08, d.r, 0.05, 28, col);
        if (active) b.cylinderZ(0, 0, 0.1, d.r - 0.5, 0.05, 28, hex(0xffffff));
        if (active && d.r < 12) b.cylinderZ(0, 0, 0, 0.18, 7, 8, col); // beacon
      }
    });
  }

  private deco(c: JobViewCtx, st: DriveState['stops'][number], t: number): void {
    const r = c.game.renderer;
    const d = st.def;
    if (d.deco === 'fire') {
      if (st.done) return;
      const level = Math.max(1, Math.ceil((1 - st.prog / d.hold) * 4));
      const m = this.part(c, `flame${level}`, (b) => {
        for (let i = 0; i < level * 3; i++) {
          const a = i * 2.4;
          b.cone(Math.cos(a) * (3 + (i % 3) * 3), Math.sin(a) * (3 + (i % 3) * 3), 6 + level, 1.6 + level * 0.5, 3 + level * 1.5, 7, hex(i % 2 ? 0xff7a1a : 0xffc020));
        }
      });
      r.draw(m, mat4Translation(d.x, d.y, 0), { unlit: true });
    } else if (d.deco === 'fish' && !st.done) {
      const m = this.part(c, 'fish', (b) => {
        for (let i = 0; i < 9; i++) b.ellipsoid([Math.cos(i * 2.1) * 4.5, Math.sin(i * 2.1) * 4.5, 0.15], 0.7, 0.28, 0.2, 8, 6, () => hex(0xcfe8ff));
      });
      r.draw(m, mat4Multiply(mat4Translation(d.x, d.y, Math.sin(t * 3) * 0.04), mat4RotationZ(t * 0.4)), { unlit: true });
    } else if ((d.deco === 'bin' || d.deco === 'parcel' || d.deco === 'pax') && !st.done) {
      const m = this.part(c, `deco-${d.deco}-${d.color}`, (b) => {
        if (d.deco === 'bin') b.box(0, 0, 0.6, 1.0, 1.0, 1.2, hex(d.color));
        else if (d.deco === 'parcel') {
          b.box(0, 0, 1.2, 7, 6, 2.4, hex(0xd8cbb0));
          b.box(0, -3.05, 1.0, 1.2, 0.1, 2.0, hex(0x6a4a2a));
        } else {
          b.box(0, 0, 1.4, 4.2, 0.2, 0.15, hex(0x3a8fd8));
          b.box(-1.9, 0, 0.7, 0.2, 0.2, 1.4, hex(0x444444));
          b.box(1.9, 0, 0.7, 0.2, 0.2, 1.4, hex(0x444444));
          for (let i = 0; i < 3; i++) b.cylinderZ(-1 + i, 1.3, 0, 0.25, 1.4, 8, hex([0xe08a4a, 0x4a8ae0, 0x8ae04a][i]));
        }
      });
      r.draw(m, mat4Translation(d.x + (d.deco === 'parcel' ? 0 : 0), d.y + (d.deco === 'parcel' ? 8 : 4), 0), {});
    }
  }

  render(c: JobViewCtx, s: DriveState, dt: number, t: number): void {
    const g = c.game;
    const r = g.renderer;
    if (!this.world) this.build(c, s);
    let dyaw = s.yaw - this.cam.yaw;
    dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
    this.cam.yaw += dyaw * (1 - Math.pow(0.08, dt));
    const back = 9 + s.cfg.veh.radius * 2.5;
    const eye: [number, number, number] = [s.x - Math.cos(this.cam.yaw) * back, s.y - Math.sin(this.cam.yaw) * back, 7.5 + s.cfg.veh.radius];
    g.beginView(eye, [s.x + Math.cos(s.yaw) * 3, s.y + Math.sin(s.yaw) * 3, 1], 62, 0.3);
    g.drawSky(eye);
    r.draw(this.world!, mat4Identity(), { doubleSided: true });
    s.stops.forEach((st, i) => {
      if (st.done) return;
      const active = stopActive(s, i);
      r.draw(this.zone(c, st.def, active), mat4Translation(st.x, st.y, 0), { alpha: active ? 0.85 : 0.3, decal: true });
      if (active || st.def.deco === 'fire') this.deco(c, st, t);
    });
    for (const m of s.movers) r.draw(this.moverMesh(c, m.def), mat4Multiply(mat4Translation(m.x, m.y, 0), mat4RotationZ(m.def.kind === 'ped' ? 0 : m.yaw)), { spec: 0.1 });
    const base = mat4Multiply(mat4Translation(s.x, s.y, s.cfg.veh.kind === 'boat' ? Math.sin(t * 2.4) * 0.06 : 0), mat4RotationZ(s.yaw));
    r.draw(this.vehMesh(c, s.cfg.veh), base, { spec: 0.2 });
    if (s.cfg.veh.kind !== 'boat') r.draw(c.avatarMesh(0x2d6fb5, 'sit', c.avatarId()), mat4Multiply(base, mat4Translation(s.cfg.veh.kind === 'tractor' ? -0.6 : 0.5, s.cfg.veh.kind === 'tractor' ? 0 : 0.35, s.cfg.veh.kind === 'tractor' ? 1.0 : 0.9)), { spec: 0.1 });
  }
}

export const driveViewFor = (id: string): DriveView | null => (driveCfg(id) ? new DriveView() : null);

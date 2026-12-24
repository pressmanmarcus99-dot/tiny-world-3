// Drawing and keys for every carry-and-process job (rules: src/jobs/station.ts, floor plans: stationJobs.ts).
import { MeshBuilder, hex } from '../engine/mesh';
import type { GpuMesh } from '../engine/renderer';
import { mat4Identity, mat4Multiply, mat4RotationZ, mat4Translation } from '../engine/mat4';
import type { JobInput } from '../jobs/sim';
import { RUINED, stationCfg, type Held, type ItemDef, type StationJobState, type StationState } from '../jobs/station';
import type { JobView, JobViewCtx } from './jobMode';

export class StationView implements JobView {
  private world: GpuMesh | null = null;
  private parts = new Map<string, GpuMesh>();
  private cam = { yaw: Math.PI / 2 };

  constructor(readonly jobId: string) {}

  input(d: (c: string) => boolean): JobInput {
    return {
      fwd: (d('KeyW') || d('ArrowUp') ? 1 : 0) - (d('KeyS') || d('ArrowDown') ? 1 : 0),
      turn: (d('KeyA') || d('ArrowLeft') ? 1 : 0) - (d('KeyD') || d('ArrowRight') ? 1 : 0),
      lift: d('KeyF') ? 1 : 0,
      tilt: 0,
      act: d('KeyE') || d('Space') ? 1 : 0,
    };
  }

  private itemName(s: StationJobState, id: string): string {
    return id === RUINED ? 'spoiled item' : (s.cfg.items.find((i) => i.id === id)?.name ?? id);
  }

  hud(s: StationJobState, limit: number) {
    const w = s.cfg.words;
    const open = s.orders.filter((o) => !o.done && !o.failed);
    const label = (id: string) => s.stations.find((t) => t.def.id === id)?.def.label ?? id;
    return {
      top: `<span>⏱ <b>${Math.ceil(Math.max(0, limit - s.time))}s</b></span><span>${w.served} <b>${s.served}/${s.cfg.goal}</b></span><span>Mistakes <b>${s.mistakes}</b></span><span>Holding <b>${s.held ? this.itemName(s, s.held.id) : 'nothing'}</b></span>`,
      brief: `${w.brief}<br>Requests:<br>${open.length ? open.map((o) => `${label(o.station)}: ${this.itemName(s, o.item)} — ${Math.max(0, Math.ceil(s.cfg.patience - o.age))}s`).join('<br>') : 'waiting for the next request…'}`,
      help: 'W/S walk · A/D turn · E grab/put down · F use the tool (tap) · Esc leave',
      bad: s.time - s.lastMistake < 1.5 ? s.events[s.events.length - 1] : undefined,
      wait: w.wait,
      doneTitle: (c: boolean) => (c ? w.done : 'Shift over'),
      stats: (r: { stats: Record<string, number> }) => `${w.served}: <b>${r.stats.served ?? 0}</b> · Gave up: <b>${r.stats.failed ?? 0}</b> · Mistakes: <b>${r.stats.mistakes ?? 0}</b> · Tips: <b>$${r.stats.tips ?? 0}</b>`,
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

  private itemMesh(c: JobViewCtx, def: ItemDef | undefined, id: string): GpuMesh {
    const ruined = id === RUINED;
    const col = hex(ruined ? 0x1c1815 : (def?.color ?? 0xcccccc));
    const sz = def?.size ?? 0.2;
    const shape = def?.shape ?? 'box';
    return this.part(c, `item-${id}`, (b) => {
      if (shape === 'ball') b.ellipsoid([0, 0, sz], sz, sz, sz, 10, 8, () => col);
      else if (shape === 'disc') b.cylinderZ(0, 0, 0, sz, 0.06, 14, col);
      else if (shape === 'tube') b.cylinderZ(0, 0, 0, sz, 0.45, 8, col);
      else if (shape === 'sheet') b.box(0, 0, 0.02, 0.5, 0.36, 0.04, col);
      else b.box(0, 0, sz * 0.8, sz * 2.2, sz * 1.8, sz * 1.6, col);
    });
  }

  private drawItem(c: JobViewCtx, s: StationJobState, it: Held, base: ReturnType<typeof mat4Identity>, z: number): void {
    const def = s.cfg.items.find((q) => q.id === it.id);
    c.game.renderer.draw(this.itemMesh(c, def, it.id), mat4Multiply(base, mat4Translation(0, 0, z)), { spec: 0.1 });
  }

  private build(c: JobViewCtx, s: StationJobState): void {
    const r = c.game.renderer;
    const cfg = s.cfg;
    const { x0, y0, x1, y1 } = cfg.room;
    const w = new MeshBuilder();
    w.box(0, 0, -0.3, 200, 200, 0.6, hex(0x6d8f5a));
    w.box((x0 + x1) / 2, (y0 + y1) / 2, 0.02, x1 - x0, y1 - y0, 0.06, hex(cfg.floor));
    for (let x = x0; x < x1; x += 2) for (let y = y0; y < y1; y += 2) if (((x - x0) / 2 + (y - y0) / 2) % 2 === 0) w.box(x + 1, y + 1, 0.06, 2, 2, 0.02, hex(cfg.floor - 0x0a0a0a > 0 ? cfg.floor - 0x0a0a0a : cfg.floor));
    w.box((x0 + x1) / 2, y1 + 0.1, 1.6, x1 - x0, 0.2, 3.2, hex(cfg.wall));
    w.box(x0 - 0.1, (y0 + y1) / 2, 1.6, 0.2, y1 - y0, 3.2, hex(cfg.wall));
    w.box(x1 + 0.1, (y0 + y1) / 2, 1.6, 0.2, y1 - y0, 3.2, hex(cfg.wall));
    for (const t of s.stations) {
      const d = t.def;
      const col = hex(d.color);
      if (d.type === 'trash') {
        w.cylinderZ(d.x, d.y, 0, 0.45, 0.9, 12, col);
        continue;
      }
      w.box(d.x, d.y, 0.45, d.hx * 2, d.hy * 2, 0.9, col);
      w.box(d.x, d.y, 0.93, d.hx * 2 + 0.06, d.hy * 2 + 0.06, 0.05, hex(0xe4e4e4));
      if (d.type === 'source') {
        // a pile of what it hands out
        const def = cfg.items.find((q) => q.id === d.makes);
        for (let i = 0; i < 3; i++) w.box(d.x - 0.4 + i * 0.4, d.y, 1.05, 0.28, 0.28, 0.2, hex(def?.color ?? 0xcccccc));
        w.box(d.x, d.y + d.hy - 0.05, 1.5, d.hx * 2 - 0.2, 0.06, 0.5, hex(def?.color ?? 0xcccccc)); // sign
      } else if (d.type === 'process') {
        w.box(d.x, d.y + d.hy - 0.15, 1.4, d.hx * 2 - 0.2, 0.3, 0.9, hex(0x30343b)); // machine body
        w.box(d.x, d.y - 0.1, 1.0, 0.7, 0.5, 0.06, hex(d.work === 'auto' ? 0x38c070 : 0xf2c230)); // work plate
        w.box(d.x - d.hx + 0.2, d.y - d.hy + 0.1, 1.2, 0.12, 0.12, 0.12, hex(d.work === 'auto' ? 0xff4a3a : 0xf2c230)); // lamp
      } else if (d.type === 'assemble') {
        w.cylinderZ(d.x, d.y, 0.95, 0.4, 0.012, 20, hex(0xe8c040));
        w.cylinderZ(d.x, d.y, 0.96, 0.34, 0.012, 20, hex(0xe4e4e4));
        w.box(d.x, d.y + d.hy + 0.05, 2.0, d.hx * 2, 0.08, 0.6, hex(0xf2f2f2)); // sign
        for (const sx of [-1, 1]) w.box(d.x + sx * (d.hx - 0.1), d.y + d.hy + 0.05, 1.45, 0.06, 0.06, 1.0, hex(0x555b66));
      } else if (d.type === 'deliver') {
        w.box(d.x, d.y, 0.93, d.hx * 2 - 0.2, d.hy * 2 - 0.2, 0.04, hex(0xf2f2f2));
      }
    }
    this.world = r.createMesh(w.build());
  }

  render(c: JobViewCtx, s: StationJobState, dt: number, _t: number): void {
    const g = c.game;
    const r = g.renderer;
    if (!this.world) this.build(c, s);
    let dyaw = s.yaw - this.cam.yaw;
    dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
    this.cam.yaw += dyaw * (1 - Math.pow(0.1, dt));
    const eye: [number, number, number] = [s.x - Math.cos(this.cam.yaw) * 5.2, s.y - Math.sin(this.cam.yaw) * 5.2, 4.6];
    g.beginView(eye, [s.x + Math.cos(s.yaw) * 1.2, s.y + Math.sin(s.yaw) * 1.2, 0.9], 64, 0.3);
    g.drawSky(eye);
    r.draw(this.world!, mat4Identity(), { doubleSided: true });
    const cfg = s.cfg;
    for (const t of s.stations as StationState[]) {
      const d = t.def;
      if (d.type === 'source') {
        // the item it hands out floats above as a label
        const def = cfg.items.find((q) => q.id === d.makes);
        r.draw(this.itemMesh(c, def, d.makes!), mat4Translation(d.x, d.y, 1.9), { spec: 0.1, unlit: true });
      }
      if (d.type === 'assemble') {
        d.recipe!.forEach((id, i) => {
          const def = cfg.items.find((q) => q.id === id);
          const have = t.slots.some((q) => q.id === id);
          r.draw(this.itemMesh(c, def, id), mat4Translation(d.x + (i - (d.recipe!.length - 1) / 2) * 0.55, d.y + d.hy + 0.2, 2.0), { unlit: true, alpha: have ? 0.35 : 1 });
        });
      }
      t.slots.forEach((it, i) => {
        const at = mat4Translation(d.x + (t.slots.length > 1 ? (i - (t.slots.length - 1) / 2) * 0.5 : 0), d.y, 0);
        this.drawItem(c, s, it, at, 0.98);
      });
      if (d.type === 'process' && t.slots[0] && t.slots[0].id in (d.map ?? {})) {
        const f = Math.max(0, Math.min(10, Math.round((t.slots[0].p / (d.time ?? 5)) * 10)));
        const bar = this.part(c, `pbar${f}`, (b) => {
          b.box(0, 0, 0, 1.0, 0.14, 0.1, hex(0x222222));
          if (f > 0) b.box(-0.5 + (f / 10) * 0.5, 0, 0.0, 1.0 * (f / 10) - 0.04, 0.1, 0.12, hex(0x4cd964));
        });
        r.draw(bar, mat4Translation(d.x, d.y, 1.9), {});
      }
    }
    const me = mat4Multiply(mat4Translation(s.x, s.y, 0), mat4RotationZ(s.yaw));
    r.draw(c.avatarMesh(0x3a6ea8, 'stand', c.avatarId()), me, { spec: 0.1 });
    if (s.held) this.drawItem(c, s, s.held, mat4Multiply(me, mat4Translation(0.5, 0, 0)), 1.0);
    for (const o of s.orders) {
      if (o.done || o.failed) continue;
      const t = s.stations.find((q) => q.def.id === o.station)!;
      const d = t.def;
      r.draw(c.avatarMesh(0x7a5cc0, 'stand', 9000 + s.orders.indexOf(o)), mat4Multiply(mat4Translation(d.x, d.y - d.hy - 0.9, 0), mat4RotationZ(Math.PI / 2)), { spec: 0.1 });
      const f = Math.max(0, Math.min(10, Math.round((1 - o.age / cfg.patience) * 10)));
      const bar = this.part(c, `bar${f}`, (b) => {
        b.box(0, 0, 0, 1.4, 0.16, 0.12, hex(0x222222));
        if (f > 0) b.box(-0.7 + (f / 10) * 0.7, 0, 0.0, 1.4 * (f / 10) - 0.06, 0.1, 0.14, hex(f > 5 ? 0x4cd964 : f > 2 ? 0xf2c230 : 0xe0412f));
      });
      r.draw(bar, mat4Translation(d.x, d.y, 2.6), {});
      r.draw(this.itemMesh(c, cfg.items.find((q) => q.id === o.item), o.item), mat4Translation(d.x, d.y, 2.15), { unlit: true });
    }
  }
}

export const stationViewFor = (id: string): StationView | null => (stationCfg(id) ? new StationView(id) : null);

// Drawing and keys for the hands-on mini-games (rules: src/jobs/mini*.ts). They all describe their scene as a list of
// solid shapes, so one view draws every one of them.
import { MeshBuilder, hex } from '../engine/mesh';
import type { GpuMesh } from '../engine/renderer';
import { mat4Identity, mat4Multiply, mat4RotationZ, mat4Translation, type Mat4 } from '../engine/mat4';
import type { JobInput, JobResult } from '../jobs/sim';
import type { MiniState, Person } from '../jobs/mini';
import type { JobView, JobViewCtx } from './jobMode';

const scale = (x: number, y: number, z: number): Mat4 => {
  const m = mat4Identity();
  m[0] = x;
  m[5] = y;
  m[10] = z;
  return m;
};

export class MiniView implements JobView {
  private parts = new Map<string, GpuMesh>();
  private roomKey = '';
  private room: GpuMesh | null = null;

  input(d: (c: string) => boolean): JobInput {
    return {
      fwd: (d('KeyW') || d('ArrowUp') ? 1 : 0) - (d('KeyS') || d('ArrowDown') ? 1 : 0),
      turn: (d('KeyA') || d('ArrowLeft') ? 1 : 0) - (d('KeyD') || d('ArrowRight') ? 1 : 0),
      lift: d('KeyF') ? 1 : 0,
      tilt: 0,
      act: d('KeyE') || d('Space') ? 1 : 0,
    };
  }

  hud(s: MiniState) {
    return {
      center: s.center,
      top: s.top,
      brief: `${s.brief}${s.events.length ? '<br><i>' + s.events[s.events.length - 1] + '</i>' : ''}`,
      help: s.help,
      bad: s.time - s.lastMistake < 1.5 ? s.events[s.events.length - 1] : undefined,
      wait: s.wait,
      doneTitle: (c: boolean) => (c ? s.done : 'Shift over'),
      stats: (r: JobResult) => Object.entries(s.statLabels).map(([k, l]) => `${l}: <b>${r.stats[k] ?? 0}</b>`).join(' · '),
      again: s.again,
    };
  }

  private unit(c: JobViewCtx, k: string, color: number): GpuMesh {
    const key = `${k}${color}`;
    let m = this.parts.get(key);
    if (!m) {
      const b = new MeshBuilder();
      const col = hex(color);
      if (k === 'box') b.box(0, 0, 0, 1, 1, 1, col);
      else if (k === 'ball') b.ellipsoid([0, 0, 0], 0.5, 0.5, 0.5, 10, 8, () => col);
      else b.cylinderZ(0, 0, 0, 0.5, 1, 16, col).discZ(0, 0, 1, 0.5, 16, col);
      m = c.game.renderer.createMesh(b.build());
      this.parts.set(key, m);
    }
    return m;
  }

  private buildRoom(c: JobViewCtx, s: MiniState): void {
    const key = JSON.stringify(s.room);
    if (key === this.roomKey) return;
    this.roomKey = key;
    const { x0, y0, x1, y1 } = s.room;
    const w = new MeshBuilder();
    w.box(0, 0, -0.3, 300, 300, 0.6, hex(0x6d8f5a));
    w.box((x0 + x1) / 2, (y0 + y1) / 2, 0.02, x1 - x0, y1 - y0, 0.06, hex(s.room.floor));
    for (let x = x0; x < x1; x += 2) for (let y = y0; y < y1; y += 2) if (((x - x0) / 2 + (y - y0) / 2) % 2 === 0) w.box(x + 1, y + 1, 0.06, 2, 2, 0.02, hex(Math.max(0, s.room.floor - 0x0a0a0a)));
    w.box((x0 + x1) / 2, y1 + 0.1, 1.6, x1 - x0, 0.2, 3.2, hex(s.room.wall));
    w.box(x0 - 0.1, (y0 + y1) / 2, 1.6, 0.2, y1 - y0, 3.2, hex(s.room.wall));
    w.box(x1 + 0.1, (y0 + y1) / 2, 1.6, 0.2, y1 - y0, 3.2, hex(s.room.wall));
    this.room = c.game.renderer.createMesh(w.build());
  }

  private person(c: JobViewCtx, p: Person, id: number): void {
    const at = mat4Multiply(mat4Translation(p.x, p.y, p.z ?? 0), mat4RotationZ(p.yaw));
    c.game.renderer.draw(c.avatarMesh(p.color, p.pose, id), at, { spec: 0.1 });
  }

  render(c: JobViewCtx, s: MiniState, _dt: number, _t: number): void {
    const g = c.game;
    const r = g.renderer;
    this.buildRoom(c, s);
    g.beginView(s.cam.eye, s.cam.at, 62, 0.3);
    g.drawSky(s.cam.eye);
    r.draw(this.room!, mat4Identity(), { doubleSided: true });
    for (const p of s.props) {
      const base = mat4Multiply(mat4Translation(p.x, p.y, p.z), mat4RotationZ(p.rot ?? 0));
      const opts: { alpha?: number; unlit?: boolean; spec?: number; doubleSided?: boolean } = { spec: 0.1, doubleSided: p.k === 'cyl' };
      if (p.alpha !== undefined) opts.alpha = p.alpha;
      if (p.unlit) opts.unlit = true;
      r.draw(this.unit(c, p.k, p.color), mat4Multiply(base, scale(p.sx, p.sy, p.sz)), opts);
    }
    s.npcs.forEach((n, i) => this.person(c, n, 9000 + i));
    if (s.me) this.person(c, s.me, c.avatarId());
  }
}

/** A job that has a hands-on task and a counter task under the same id: draw whichever one the shift is running. */
export class SwitchView implements JobView {
  constructor(private mini: MiniView, private base: JobView) {}
  private pick(s: unknown): JobView {
    return (s as { mini?: boolean }).mini ? this.mini : this.base;
  }
  input(d: (c: string) => boolean): JobInput {
    return this.mini.input(d);
  }
  setExtra(e: { addr?: string[] }): void {
    this.base.setExtra?.(e);
  }
  render(c: JobViewCtx, s: never, dt: number, t: number): void {
    this.pick(s).render(c, s, dt, t);
  }
  hud(s: never, limit: number) {
    return this.pick(s).hud(s, limit);
  }
}

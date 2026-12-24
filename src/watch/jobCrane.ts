// Drawing and key mapping for the tower-crane job (rules and physics: src/jobs/crane.ts). You sit in the cab at the top of the mast.
import { MeshBuilder, hex } from '../engine/mesh';
import type { GpuMesh } from '../engine/renderer';
import { mat4Identity, mat4Multiply, mat4RotationZ, mat4Translation } from '../engine/mat4';
import type { JobInput } from '../jobs/sim';
import { JIB_H, KIND_COLOR, LOAD_H, N_LOADS, PAD_R, SLING, type CraneState } from '../jobs/crane';
import type { JobView, JobViewCtx } from './jobMode';

const KIND_NAME = ['red', 'blue', 'yellow', 'green'];

export class CraneView implements JobView {
  private yard: GpuMesh | null = null;
  private jib: GpuMesh | null = null;
  private trolley: GpuMesh | null = null;
  private seg: GpuMesh | null = null;
  private hook: GpuMesh | null = null;
  private loads: GpuMesh[] = [];
  private built = '';

  input(d: (c: string) => boolean): JobInput {
    return {
      fwd: (d('KeyW') || d('ArrowUp') ? 1 : 0) - (d('KeyS') || d('ArrowDown') ? 1 : 0),
      turn: (d('KeyA') || d('ArrowLeft') ? 1 : 0) - (d('KeyD') || d('ArrowRight') ? 1 : 0),
      lift: (d('KeyR') ? 1 : 0) - (d('KeyF') ? 1 : 0),
      tilt: 0,
      act: d('Space') ? 1 : 0,
    };
  }

  hud(s: CraneState, limit: number) {
    const done = s.loads.filter((l) => l.delivered).length;
    const next = s.held >= 0 ? s.loads[s.held] : s.loads.find((l) => !l.delivered);
    const sway = Math.hypot(s.ox, s.oy);
    return {
      top: `<span>⏱ <b>${Math.ceil(Math.max(0, limit - s.time))}s</b></span><span>Loads <b>${done}/${N_LOADS}</b></span><span>Mistakes <b>${s.mistakes}</b></span><span>Swing <b>${sway.toFixed(1)} m</b></span><span>Hook <b>${s.hookZ.toFixed(0)} m</b></span>`,
      brief: `Hook each coloured load and set it on the pad of the same colour (${s.loads.map((l) => `${l.delivered ? '✓' : '→'}${KIND_NAME[l.kind]}`).join(' ')}). The load swings when you start or stop: ease off and let it settle before lowering. Clear the buildings. ${next ? '' : ''}`,
      help: 'A/D slew · W/S trolley out/in · R/F hoist up/down · Space hook on / release · Esc leave',
      bad: s.time - s.lastMistake < 1.5 ? s.events[s.events.length - 1] : undefined,
      wait: 'The site foreman is marking up the loads…',
      doneTitle: (c: boolean) => (c ? 'All loads placed!' : 'Shift over'),
      stats: (r: { stats: Record<string, number> }) => `Loads placed: <b>${r.stats.delivered ?? 0}/${N_LOADS}</b> · Mistakes: <b>${r.stats.mistakes ?? 0}</b>`,
      again: 'Enter: another shift',
    };
  }

  private build(c: JobViewCtx, s: CraneState): void {
    const r = c.game.renderer;
    const w = new MeshBuilder();
    w.box(0, 0, -0.3, 200, 200, 0.6, hex(0x8a8f84));
    w.box(0, 0, 0.0, 70, 70, 0.08, hex(0xa39e8c)); // the yard
    for (let a = -35; a <= 35; a += 3.5) for (const e of [-35, 35]) {
      w.box(a, e, 0.8, 0.12, 0.12, 1.6, hex(0xe0a020));
      w.box(e, a, 0.8, 0.12, 0.12, 1.6, hex(0xe0a020));
    }
    w.cylinderZ(0, 0, 0, 2.2, 1.2, 12, hex(0x666a70)); // mast base
    w.box(0, 0, JIB_H / 2 + 0.5, 1.6, 1.6, JIB_H + 1, hex(0xe0a020)); // the mast
    for (let z = 2; z < JIB_H; z += 3) w.box(0, 0, z, 1.9, 0.12, 0.12, hex(0xb07a10));
    for (const o of s.obstacles) {
      w.cylinderZ(o.x, o.y, 0, o.r, o.h, 14, hex(0x9b9fa6));
      w.ellipsoid([o.x, o.y, o.h], o.r + 0.2, o.r + 0.2, 0.2, 14, 4, () => hex(0xe0a020));
      for (let z = 3; z < o.h; z += 3) w.cylinderZ(o.x, o.y, z, o.r + 0.08, 0.18, 14, hex(0x6e7279));
    }
    s.pads.forEach((p) => {
      w.ellipsoid([p.x, p.y, 0.05], PAD_R + 0.25, PAD_R + 0.25, 0.07, 20, 4, () => hex(0xf4efe0));
      w.ellipsoid([p.x, p.y, 0.1], PAD_R, PAD_R, 0.06, 20, 4, () => hex(KIND_COLOR[p.kind]));
    });
    this.yard = r.createMesh(w.build());
    const j = new MeshBuilder();
    j.box(13, 0, JIB_H + 0.3, 30, 0.9, 0.9, hex(0xf2c230)); // jib (along +x)
    j.box(-5, 0, JIB_H + 0.3, 8, 0.9, 0.9, hex(0xf2c230)); // counter-jib
    j.box(-8, 0, JIB_H - 0.5, 2.4, 2, 2.2, hex(0x555a60)); // counterweight
    j.box(0, 0, JIB_H + 2.4, 1.2, 1.2, 3, hex(0xf2c230)); // tower head
    j.box(-1.5, 2.6, JIB_H - 0.6, 1.6, 1.4, 1.5, hex(0xe8e8e8)); // the cab you sit in (the camera is just above its roof)
    j.box(-0.69, 2.6, JIB_H - 0.5, 0.06, 1.2, 0.8, hex(0x7ec0e8));
    j.box(-1.5, 1.5, JIB_H - 1.0, 0.3, 0.6, 0.2, hex(0x555a60)); // walkway
    this.jib = r.createMesh(j.build());
    const t = new MeshBuilder();
    t.box(0, 0, JIB_H - 0.35, 1.2, 1.3, 0.6, hex(0x333a44));
    this.trolley = r.createMesh(t.build());
    const sg = new MeshBuilder();
    sg.box(0, 0, 0, 0.07, 0.07, 1, hex(0x222222));
    this.seg = r.createMesh(sg.build());
    const h = new MeshBuilder();
    h.box(0, 0, 0, 0.5, 0.5, 0.35, hex(0xd0321f));
    h.box(0, 0, -0.35, 0.18, 0.18, 0.4, hex(0x888888));
    this.hook = r.createMesh(h.build());
    this.loads = KIND_COLOR.map((col) => {
      const b = new MeshBuilder();
      b.box(0, 0, LOAD_H / 2, 1.9, 1.9, LOAD_H, hex(col));
      b.box(0, 0, LOAD_H + 0.02, 1.95, 0.12, 0.08, hex(0x222222));
      b.box(0, 0, LOAD_H + 0.02, 0.12, 1.95, 0.08, hex(0x222222));
      return r.createMesh(b.build());
    });
    this.built = 'ok';
  }

  render(c: JobViewCtx, s: CraneState, _dt: number, _t: number): void {
    const g = c.game;
    const r = g.renderer;
    if (!this.built) this.build(c, s);
    const cs = Math.cos(s.slew);
    const sn = Math.sin(s.slew);
    // the camera rides above and behind the trolley, looking at the hook (the cab is drawn, but the best view is out on the jib)
    const eye: [number, number, number] = [cs * (s.r - 7) - sn * 4, sn * (s.r - 7) + cs * 4, JIB_H + 6.5];
    // look at the hook, but never straight down
    const look: [number, number, number] = [s.hookX, s.hookY, Math.max(s.hookZ - 1, 0)];
    g.beginView(eye, look, 68, 0.3);
    g.drawSky(eye);
    r.draw(this.yard!, mat4Identity(), { doubleSided: true });
    const slewM = mat4RotationZ(s.slew);
    r.draw(this.jib!, slewM, { doubleSided: true });
    const tx = cs * s.r;
    const ty = sn * s.r;
    r.draw(this.trolley!, mat4Multiply(slewM, mat4Translation(s.r, 0, 0)), {});
    // the cable: little pieces from the trolley down to the hook (it leans with the swing)
    const n = 14;
    for (let i = 0; i < n; i++) {
      const f0 = i / n;
      const f1 = (i + 1) / n;
      const z0 = JIB_H - 0.6 - (JIB_H - 0.6 - s.hookZ) * f0;
      const z1 = JIB_H - 0.6 - (JIB_H - 0.6 - s.hookZ) * f1;
      const x = tx + s.ox * ((f0 + f1) / 2);
      const y = ty + s.oy * ((f0 + f1) / 2);
      r.draw(this.seg!, mat4Multiply(mat4Translation(x, y, (z0 + z1) / 2), ((): Float32Array => {
        const m = mat4Identity();
        m[10] = z0 - z1 + 0.02; // stretch the unit segment along z
        return m;
      })()), {});
    }
    r.draw(this.hook!, mat4Translation(s.hookX, s.hookY, s.hookZ), { spec: 0.2 });
    if (s.held >= 0) {
      // the sling
      const l = s.loads[s.held];
      r.draw(this.seg!, mat4Multiply(mat4Translation(l.x, l.y, l.z + LOAD_H + (SLING - LOAD_H) / 2), ((): Float32Array => {
        const m = mat4Identity();
        m[10] = SLING - LOAD_H;
        return m;
      })()), {});
    }
    for (const l of s.loads) r.draw(this.loads[l.kind], mat4Translation(l.x, l.y, l.z), { spec: 0.15 });
  }
}

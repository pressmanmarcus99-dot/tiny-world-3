// Drawing and key mapping for the airline captain job (rules and physics: src/jobs/flight.ts). Chase camera behind the aircraft.
import { MeshBuilder, hex } from '../engine/mesh';
import type { GpuMesh } from '../engine/renderer';
import { mat4Identity, mat4Multiply, mat4RotationX, mat4RotationY, mat4RotationZ, mat4Translation } from '../engine/mat4';
import type { JobInput } from '../jobs/sim';
import { FLAP_MAX, GATE_R, RWY_LEN, RWY_W, STALL, type FlightState } from '../jobs/flight';
import type { JobView, JobViewCtx } from './jobMode';

const FLAP_NAME = ['up', '10°', '30°'];

export class FlightView implements JobView {
  private ground: GpuMesh | null = null;
  private runway: GpuMesh | null = null;
  private plane: GpuMesh | null = null;
  private beacon: [GpuMesh, GpuMesh] | null = null;
  private ring: [GpuMesh, GpuMesh] | null = null;
  private built = false;
  private prevTilt = 0;

  input(d: (c: string) => boolean): JobInput {
    return {
      fwd: (d('KeyW') || d('ArrowUp') ? 1 : 0) - (d('KeyS') || d('ArrowDown') ? 1 : 0),
      turn: (d('KeyA') || d('ArrowLeft') ? 1 : 0) - (d('KeyD') || d('ArrowRight') ? 1 : 0),
      lift: (d('KeyR') ? 1 : 0) - (d('KeyF') ? 1 : 0),
      tilt: (d('KeyZ') ? 1 : 0) - (d('KeyX') ? 1 : 0),
      act: d('KeyG') ? 1 : 0,
    };
  }

  hud(s: FlightState, limit: number) {
    const next = s.gates.findIndex((g) => !g.passed);
    const g = s.gates[next];
    const dist = g ? Math.hypot(g.x - s.x, g.y - s.y) : 0;
    const vs = STALL[s.flaps];
    const alt = Math.round(s.z);
    const sink = (s.v * Math.sin(s.gamma)).toFixed(1);
    return {
      top: `<span>⏱ <b>${Math.ceil(Math.max(0, limit - s.time))}s</b></span><span>Speed <b>${Math.round(s.v * 1.94)} kt</b>${s.v < vs + 4 && !s.onGround ? ' ⚠' : ''}</span><span>Alt <b>${alt} m</b></span><span>V/S <b>${sink} m/s</b></span><span>Throttle <b>${Math.round(s.thr * 100)}%</b></span><span>Flaps <b>${FLAP_NAME[s.flaps]}</b></span><span>Gear <b>${s.gear ? 'down' : 'up'}</b></span>`,
      brief: g ? `Gate ${next + 1}/3: ${Math.round(dist)} m, climb to ${g.zMin}-${g.zMax} m and fly through the beacon.` : s.landed ? 'Landed. Throttle off and brake to a stop on the runway.' : 'Line up on the runway ahead: gear down, flaps out, speed about 70 kt, a gentle 3° glide, ease off the throttle and hold the nose up a touch at the flare.',
      help: 'W/S nose down/up · A/D bank · R/F throttle · Z/X flaps · G gear · Esc leave',
      bad: s.time - s.lastMistake < 3 ? s.events[s.events.length - 1] : undefined,
      wait: 'Dispatch is filing the flight plan…',
      doneTitle: (c: boolean) => (c ? 'Welcome to your destination!' : s.end === 'crashed' ? 'Aircraft lost' : 'Flight ended'),
      stats: (r: { stats: Record<string, number> }) => `Gates: <b>${r.stats.gates ?? 0}/3</b> · Landed: <b>${r.stats.landed ? 'yes' : 'no'}</b> · Mistakes: <b>${r.stats.mistakes ?? 0}</b>`,
      again: 'Enter: another flight',
    };
  }

  private build(c: JobViewCtx, s: FlightState): void {
    const r = c.game.renderer;
    const w = new MeshBuilder();
    w.box(0, 0, -0.4, 24000, 24000, 0.8, hex(0x6d8f5a));
    for (let i = -12; i <= 12; i++) w.box(i * 700, 0, -0.35, 12, 24000, 0.1, hex(0x62834f)); // fields
    for (let i = -12; i <= 12; i++) w.box(0, i * 700 + 350, -0.34, 24000, 12, 0.1, hex(0x7a9c66));
    this.ground = r.createMesh(w.build());
    const rw = new MeshBuilder();
    // a runway in its own frame: threshold at the origin, heading +x
    rw.box(RWY_LEN / 2, 0, 0.0, RWY_LEN + 40, RWY_W + 6, 0.06, hex(0x555a60));
    rw.box(RWY_LEN / 2, 0, 0.05, RWY_LEN, RWY_W, 0.06, hex(0x3a3d42));
    for (let x = 30; x < RWY_LEN - 30; x += 50) rw.box(x, 0, 0.1, 24, 0.9, 0.04, hex(0xf2f2f2));
    for (let i = -3; i <= 3; i++) rw.box(14, i * 4.5, 0.1, 16, 1.6, 0.04, hex(0xf2f2f2));
    for (let x = 0; x <= RWY_LEN; x += 60) for (const sy of [-1, 1]) rw.box(x, sy * (RWY_W / 2 + 2), 0.3, 0.6, 0.6, 0.6, hex(0xffe9a0));
    rw.box(RWY_LEN + 10, -(RWY_W + 8), 5, 20, 14, 10, hex(0xd7dde4)); // a little terminal
    rw.box(RWY_LEN + 10, -(RWY_W + 8), 11, 8, 8, 6, hex(0x7ec0e8));
    this.runway = r.createMesh(rw.build());
    const p = new MeshBuilder();
    // airliner, nose along +x
    p.ellipsoid([0, 0, 0], 20, 2.6, 2.6, 14, 8, () => hex(0xf4f6f9));
    p.box(-1, 0, -0.3, 8, 52, 0.5, hex(0xdfe4ea)); // wings
    p.box(-17, 0, 4.5, 4.5, 0.6, 7, hex(0x2a5db0)); // tail fin
    p.box(-17, 0, 1.2, 4, 15, 0.4, hex(0xdfe4ea));
    for (const sy of [-1, 1]) p.ellipsoid([2, sy * 11, -2.2], 3.6, 1.5, 1.5, 10, 6, () => hex(0x9aa3ae));
    p.box(15, 0, 1.2, 2.6, 2.6, 0.7, hex(0x2a3a52)); // windscreen
    this.plane = r.createMesh(p.build());
    const bcol = [0xffc857, 0x6fe0a0];
    this.beacon = bcol.map((col) => {
      const b = new MeshBuilder();
      b.box(0, 0, 250, 14, 14, 500, hex(col));
      return r.createMesh(b.build());
    }) as [GpuMesh, GpuMesh];
    this.ring = bcol.map((col) => {
      const b = new MeshBuilder();
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2;
        b.box(0, Math.cos(a) * 140, Math.sin(a) * 140, 6, 26, 26, hex(col));
      }
      return r.createMesh(b.build());
    }) as [GpuMesh, GpuMesh];
    this.built = true;
    void s;
    void GATE_R;
    void FLAP_MAX;
  }

  render(c: JobViewCtx, s: FlightState, _dt: number, _t: number): void {
    const g = c.game;
    const r = g.renderer;
    if (!this.built) this.build(c, s);
    const dx = Math.cos(s.h);
    const dy = Math.sin(s.h);
    const back = s.onGround ? 24 : 34;
    const eye: [number, number, number] = [s.x - dx * back, s.y - dy * back, s.z + 9 + (s.onGround ? 0 : 2)];
    g.beginView(eye, [s.x + dx * 40, s.y + dy * 40, s.z + 3 + s.gamma * 40], 64, 0.5, -s.roll * 0.35);
    g.drawSky(eye);
    r.draw(this.ground!, mat4Translation(s.x, s.y, 0), { doubleSided: true });
    for (const rwy of s.runways) r.draw(this.runway!, mat4Multiply(mat4Translation(rwy.x, rwy.y, 0), mat4RotationZ(rwy.h)), { doubleSided: true });
    // runway A starts at the departure threshold: shift so the aircraft's start is 20 m in
    s.gates.forEach((gate, i) => {
      const prev = i === 0 ? { x: 0, y: 0 } : s.gates[i - 1];
      const a = Math.atan2(gate.y - prev.y, gate.x - prev.x);
      const k = gate.passed ? 0 : 1;
      r.draw(this.beacon![k], mat4Translation(gate.x, gate.y, 0), {});
      r.draw(this.ring![k], mat4Multiply(mat4Translation(gate.x, gate.y, (gate.zMin + gate.zMax) / 2 > 260 ? 260 : (gate.zMin + gate.zMax) / 2), mat4RotationZ(a)), { doubleSided: true });
    });
    const m = mat4Multiply(mat4Translation(s.x, s.y, s.z + 3), mat4Multiply(mat4RotationZ(s.h), mat4Multiply(mat4RotationY(-s.pitch), mat4RotationX(-s.roll))));
    r.draw(this.plane!, m, { spec: 0.25 });
    void mat4Identity;
    void this.prevTilt;
  }
}

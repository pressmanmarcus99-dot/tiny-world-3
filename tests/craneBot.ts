// A scripted crane operator for tests: it presses the same keys a person would, and waits for the load to stop swinging.
import { CraneJob, JIB_H, SLING, PAD_R } from '../src/jobs/crane';
import type { JobInput } from '../src/jobs/sim';

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const sgn = (v: number, dead: number) => (v > dead ? 1 : v < -dead ? -1 : 0);

/** Returns the number of ticks used. `careless` skips the swing settling (to prove that rushing is punished). */
export function craneBot(job: CraneJob, careless = false): number {
  let guard = 0;
  while (!job.done && guard++ < 60 * 400) {
    const s = job.state();
    const l = s.loads.find((x) => !x.delivered)!;
    const holding = s.held >= 0;
    const tgt = holding ? s.pads.find((p) => p.kind === l.kind)! : l;
    const clear = Math.max(...s.obstacles.map((o) => o.h)) + 3.5;
    const wantA = Math.atan2(tgt.y, tgt.x);
    const wantR = Math.hypot(tgt.x, tgt.y);
    const ea = wrap(wantA - s.slew);
    const er = wantR - s.r;
    const sway = Math.hypot(s.ux, s.uy) + Math.hypot(s.ox, s.oy);
    const inp: JobInput = { fwd: 0, turn: 0, lift: 0, tilt: 0, act: 0 };
    const above = Math.hypot(tgt.x - s.hookX, tgt.y - s.hookY);
    const settled = careless || sway < 0.45;
    const bottom = s.hookZ - (holding ? SLING : 0);
    if (above > (holding ? 1.0 : 0.9)) {
      // travel: climb to clearance first when carrying, then move in plan, braking early so the swing stays small
      const needUp = holding && bottom < clear;
      if (needUp) inp.lift = 1;
      else if (!holding && s.hookZ < 6) inp.lift = 1;
      if (!needUp || bottom > clear - 4) {
        const brakeA = Math.abs(ea) * s.r;
        inp.turn = Math.abs(ea) > 0.01 ? sgn(ea, 0.01) * (brakeA > 4 || careless ? 1 : brakeA > 1.2 ? 1 : 0) : 0;
        inp.fwd = Math.abs(er) > 0.15 ? sgn(er, 0.15) * (Math.abs(er) > 3 || careless ? 1 : Math.abs(er) > 1 ? 1 : 0) : 0;
        if (Math.abs(ea) * s.r < 2.5 && Math.abs(er) < 2.5) {
          // fine approach: pulse to creep
          inp.turn = Math.abs(ea) * s.r > 0.12 && s.time % 0.6 < 0.1 ? sgn(ea, 0.0) : 0;
          inp.fwd = Math.abs(er) > 0.1 && s.time % 0.6 < 0.1 ? sgn(er, 0) : 0;
        }
      }
    } else if (settled) {
      // over the target: go down, hook on or release
      const lowZ = holding ? SLING + 0.05 : 1.8;
      if (s.hookZ > lowZ + 0.15) inp.lift = bottom - 0 > 4 ? -1 : s.hoistV < -0.6 ? 0 : -1;
      else if (holding) inp.act = 1;
      else inp.act = 1;
      void PAD_R;
    }
    if (process.env.CB && job.tick % 300 === 0) console.log(job.tick, { above: above.toFixed(2), ea: ea.toFixed(3), er: er.toFixed(2), holding, tgt: [tgt.x.toFixed(1), tgt.y.toFixed(1)], hook: [s.hookX.toFixed(1), s.hookY.toFixed(1)] });
    job.step(inp);
    if (inp.act) job.step({ fwd: 0, turn: 0, lift: 0, tilt: 0, act: 0 });
  }
  return job.tick;
}
void JIB_H;

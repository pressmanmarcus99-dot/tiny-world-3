// A scripted captain for tests: it presses the same controls a person has.
import { FlightJob, RWY_LEN, rwyFrame, VR, STALL } from '../src/jobs/flight';
import type { JobInput } from '../src/jobs/sim';

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function flightBot(job: FlightJob, opt: { log?: boolean; noFlare?: boolean } = {}): void {
  const s = job.state();
  const rw = s.runways[1];
  let lastFlaps = 0;
  let phase: 'roll' | 'cruise' | 'final' | 'rollout' = 'roll';
  let guard = 0;
  // the controls are digital (key down or not), so analogue commands are pulsed like a person tapping keys
  const acc = { fwd: 0, turn: 0, lift: 0 };
  const pwm = (k: 'fwd' | 'turn' | 'lift', a: number): number => {
    acc[k] += a;
    if (acc[k] > 0.5) { acc[k] -= 1; return 1; }
    if (acc[k] < -0.5) { acc[k] += 1; return -1; }
    return 0;
  };
  while (!job.done && guard++ < 60 * 440) {
    const inp: JobInput = { fwd: 0, turn: 0, lift: 0, tilt: 0, act: 0 };
    const next = s.gates.find((g) => !g.passed);
    if (phase === 'roll') {
      inp.lift = s.thr < 1 ? 1 : 0;
      if (s.flaps < 1 && s.v < 1 && job.tick % 4 === 0 && lastFlaps === 0) {
        inp.tilt = 1;
        lastFlaps = 1;
      }
      const lat = s.y;
      inp.turn = clamp(-lat * 0.03 - s.h * 2, -1, 1);
      if (s.v >= VR - 4) inp.fwd = -1;
      if (!s.onGround) phase = 'cruise';
    }
    if (phase === 'cruise') {
      const climbing = s.z < 60;
      if (s.z > 8 && s.gear && job.tick % 5 === 0) inp.act = 1;
      // flaps up once safely fast and clear
      if (s.flaps > 0 && s.z > 70 && s.v > STALL[0] + 14 && job.tick % 8 === 0) inp.tilt = -1;
      const gate = next;
      if (gate) {
        const want = Math.atan2(gate.y - s.y, gate.x - s.x);
        const err = wrap(want - s.h);
        inp.turn = clamp(err * 3, -1, 1);
        const alt = gate === s.gates[2] ? 90 : 200;
        const dz = alt - s.z;
        // climb gently while turning so speed stays up
        const gamma = clamp(dz * 0.004, -0.09, 0.1);
        inp.fwd = clamp((s.gamma - gamma) * 30, -1, 1);
        const vt = climbing ? 60 : 58;
        inp.lift = clamp((vt - s.v) * 0.15, -1, 1);
      } else {
        phase = 'final';
      }
    }
    if (phase === 'final' || phase === 'rollout') {
      const f = rwyFrame(rw, s.x, s.y);
      const aim = 160;
      const toAim = aim - f.along;
      if (phase === 'final') {
        // configure
        if (s.flaps < 2 && s.v < 70 && job.tick % 10 === 0 && f.along > -3500) inp.tilt = 1;
        if (!s.gear && f.along > -3200 && job.tick % 10 === 0) inp.act = 1;
        // steer onto the centreline: intercept angle shrinks as we approach
        const dist = Math.max(200, -f.along);
        const icept = clamp(-f.lat / dist * 1.6, -0.5, 0.5);
        const hdg = rw.h + icept;
        inp.turn = clamp(wrap(hdg - s.h) * 3, -1, 1);
        // glidepath: 3 degrees to the aim point, descend only once roughly lined up
        const path = Math.max(0, (-f.along + aim) * Math.tan(0.052));
        let zt = Math.max(path, 0);
        let gammaT = clamp((zt - s.z) * 0.01 - 0.052, -0.1, 0.08);
        if (s.z < 14 && !opt.noFlare) gammaT = -clamp(s.z * 0.0035, 0.012, 0.05);
        inp.fwd = clamp((s.gamma - gammaT) * 30, -1, 1);
        const vt = s.flaps >= 2 ? 40 : s.flaps === 1 ? 46 : 56;
        inp.lift = clamp((vt - s.v) * 0.15, -1, 1);
        if (s.onGround) phase = 'rollout';
        void toAim;
      } else {
        inp.lift = -1;
        inp.turn = clamp(-f.lat * 0.03 + wrap(rw.h - s.h) * 2, -1, 1);
      }
    }
    job.step({ ...inp, fwd: pwm('fwd', inp.fwd), turn: pwm('turn', inp.turn), lift: pwm('lift', inp.lift) });
  }
  void RWY_LEN;
}

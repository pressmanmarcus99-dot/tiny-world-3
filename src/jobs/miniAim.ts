// Fire hose: a burning block faces you. Aim the nozzle (A/D across, W/S up and down), hold to spray, let the tank refill
// while you are not spraying. Fires spread to their neighbours and a window that burns too long is lost for good.
import { box, ball, MiniSim, type MiniState, type Prop } from './mini';
import { rng, DT, type JobInput, type JobResult } from './sim';

export const COLS = 6;
export const ROWS = 4;
const CW = 2.2;
const CH = 1.7;
const DIST = 12;
const X0 = -(COLS * CW) / 2;
export const cellCenter = (c: number, r: number): [number, number] => [X0 + (c + 0.5) * CW, 0.8 + (r + 0.5) * CH];

export class AimSim extends MiniSim {
  private r: () => number;
  heat: number[] = new Array(COLS * ROWS).fill(0);
  private lost: boolean[] = new Array(COLS * ROWS).fill(false);
  private burn: number[] = new Array(COLS * ROWS).fill(0);
  yaw = 0;
  pitch = 0.2;
  tank = 1;
  private spraying = false;
  private dry = false;
  private out = 0;
  private spreadAt = 4;
  private score = 0;
  constructor(seed: number) {
    super('fire', 100);
    this.r = rng(seed);
    for (let n = 0; n < 4; n++) this.heat[Math.floor(this.r() * this.heat.length)] = 1.5;
  }
  /** Where the jet lands on the wall. */
  target(): [number, number] {
    return [Math.tan(this.yaw) * DIST, 1.0 + Math.tan(this.pitch) * DIST];
  }
  protected update(inp: JobInput): void {
    this.yaw = Math.max(-0.6, Math.min(0.6, this.yaw - inp.turn * 0.9 * DT));
    this.pitch = Math.max(0.0, Math.min(0.6, this.pitch + inp.fwd * 0.5 * DT));
    this.spraying = inp.act > 0 && this.tank > 0 && !this.dry;
    if (this.spraying) this.tank = Math.max(0, this.tank - 0.1 * DT);
    else this.tank = Math.min(1, this.tank + 0.15 * DT);
    if (this.tank <= 0) this.dry = true;
    if (this.dry && this.tank >= 0.3) this.dry = false;
    if (this.spraying) {
      const [tx, tz] = this.target();
      for (let c = 0; c < COLS; c++)
        for (let r = 0; r < ROWS; r++) {
          const [cx, cz] = cellCenter(c, r);
          const i = r * COLS + c;
          if (Math.hypot(cx - tx, cz - tz) < 1.5 && this.heat[i] > 0) {
            this.heat[i] -= 1.6 * DT;
            if (this.heat[i] <= 0) {
              this.heat[i] = 0;
              this.burn[i] = 0;
              this.out++;
              this.score += 20;
            }
          }
        }
    }
    for (let i = 0; i < this.heat.length; i++) {
      if (this.heat[i] > 0 && !this.lost[i]) {
        this.heat[i] = Math.min(3, this.heat[i] + 0.06 * DT);
        if (this.heat[i] >= 2.9) {
          this.burn[i] += DT;
          if (this.burn[i] > 14) {
            this.lost[i] = true;
            this.heat[i] = 0;
            this.note('a window is gutted', true);
          }
        }
      }
    }
    if (this.time >= this.spreadAt) {
      this.spreadAt = this.time + 5;
      const hot: number[] = [];
      this.heat.forEach((h, i) => h >= 2 && hot.push(i));
      if (hot.length) {
        const i = hot[Math.floor(this.r() * hot.length)];
        const c = (i % COLS) + [1, -1, 0, 0][Math.floor(this.r() * 4)];
        const rr = Math.floor(i / COLS) + [0, 0, 1, -1][Math.floor(this.r() * 4)];
        const j = rr * COLS + c;
        if (c >= 0 && c < COLS && rr >= 0 && rr < ROWS && !this.lost[j] && this.heat[j] === 0) this.heat[j] = 1;
      }
    }
    if (this.heat.every((h) => h <= 0)) this.finish();
  }
  result(): JobResult {
    const lostN = this.lost.filter(Boolean).length;
    const out = this.heat.every((h) => h <= 0);
    const score = Math.max(0, this.score + (out ? 40 + Math.round(Math.max(0, this.limit - this.time)) : 0) - lostN * 25);
    return { score, pay: Math.min(400, Math.round(score * 1.0)), stats: { out: this.out, lost: lostN, seconds: Math.round(this.time) }, complete: out && lostN <= 6 };
  }
  state(): MiniState {
    const props: Prop[] = [];
    props.push(box(0, DIST, 3.7, COLS * CW + 1, 1.2, 7.4, 0x9c6b4a));
    for (let c = 0; c < COLS; c++)
      for (let r = 0; r < ROWS; r++) {
        const i = r * COLS + c;
        const [x, z] = cellCenter(c, r);
        const lost = this.lost[i];
        props.push(box(x, DIST - 0.65, z, 1.5, 0.1, 1.2, lost ? 0x1a1a1a : this.heat[i] > 0 ? 0x4a2a1a : 0x7fb5d8));
        const h = this.heat[i];
        if (h > 0) props.push(box(x, DIST - 0.8 - 0.2 * h, z - 0.2 + h * 0.15, 0.9 + h * 0.2, 0.3, 0.8 + h * 0.5, h > 2 ? 0xff4a1a : 0xff9a2a, { unlit: true, alpha: 0.9 }));
      }
    const [tx, tz] = this.target();
    if (this.spraying) for (let k = 1; k <= 8; k++) {
      const f = k / 8;
      props.push(ball(Math.tan(this.yaw) * DIST * f, DIST * f - 0.7, 1.3 + (tz - 1.3) * f + Math.sin(f * Math.PI) * 0.6, 0.14, 0xbfe6ff, { unlit: true, alpha: 0.85 }));
    }
    props.push(ball(tx, DIST - 0.9, tz, 0.15, this.spraying ? 0xffffff : 0xffe27a, { unlit: true, alpha: 0.6 }));
    props.push(box(2.2, 1.5, 0.5, 1.4, 3.2, 1, 0xd0302a));
    const burning = this.heat.filter((h) => h > 0).length;
    return {
      ...this.base(),
      kind: 'aim',
      room: { x0: -12, y0: -3, x1: 12, y1: DIST + 2, floor: 0x555a60, wall: 0x6a7078 },
      props,
      me: { x: 0, y: 0, yaw: Math.PI / 2, color: 0xd0302a, pose: 'stand' },
      npcs: [],
      cam: { eye: [-0.1, -4.2, 3.0], at: [Math.tan(this.yaw) * 4, 6, 3.0] },
      top: `<span>⏱ <b>${Math.ceil(Math.max(0, this.limit - this.time))}s</b></span><span>Fires <b>${burning}</b></span><span>Water <b>${Math.round(this.tank * 100)}%</b>${this.dry ? ' (empty!)' : ''}</span><span>Windows lost <b>${this.lost.filter(Boolean).length}</b></span>`,
      brief: 'A block is on fire. Aim the hose at the flames (A/D across, W/S up and down) and hold E or Space to spray. The tank empties while you spray and refills while you do not. Put every fire out before it gutters a window.',
      help: 'A/D aim across · W/S aim up/down · hold E/Space to spray · Esc leave',
      wait: 'The captain is pulling the engine up to the fire…',
      done: 'Fire out!',
      again: 'Enter: next call-out',
      statLabels: { out: 'Fires put out', lost: 'Windows lost' },
    };
  }
}

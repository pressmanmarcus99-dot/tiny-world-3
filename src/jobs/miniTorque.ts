// Wheel nuts: pick a nut, hold to wind up the torque wrench and let go inside the green band. Too little and the nut
// stays loose, too much and it strips (and is stuck for a while). Tighten in a star pattern, four wheels per shift.
import { box, cyl, ball, MiniSim, Edges, type MiniState, type Prop } from './mini';
import { rng, DT, type JobInput, type JobResult } from './sim';

const NUTS = 5;
const STAR = [0, 2, 4, 1, 3];
const BANDS = [0.3, 0.24, 0.2, 0.16];
const WHEELS = 4;

interface Nut {
  tight: boolean;
  stuckUntil: number;
}

export class TorqueSim extends MiniSim {
  private ed = new Edges();
  private r: () => number;
  private wheel = 0;
  private nuts: Nut[] = [];
  private cursor = 0;
  private next = 0;
  private gauge = 0;
  private holding = false;
  private lo = 0.5;
  private hi = 0.8;
  private done_ = 0;
  private stripped = 0;
  private bonus = 0;
  private pauseUntil = 0;
  private cfg = { payMul: 0.55, payCap: 380 };
  constructor(seed: number) {
    super('automotive', 200);
    this.r = rng(seed);
    this.newWheel();
  }
  private newWheel(): void {
    this.nuts = Array.from({ length: NUTS }, () => ({ tight: false, stuckUntil: 0 }));
    this.next = 0;
    this.cursor = 0;
    const w = BANDS[Math.min(this.wheel, BANDS.length - 1)];
    this.lo = 0.4 + this.r() * 0.35;
    this.hi = this.lo + w;
  }
  private rate(): number {
    return 0.5 + 0.12 * this.wheel;
  }

  protected update(inp: JobInput): void {
    if (this.time < this.pauseUntil) return;
    if (this.ed.down('a', inp.turn > 0)) this.cursor = (this.cursor + NUTS - 1) % NUTS;
    if (this.ed.down('d', inp.turn < 0)) this.cursor = (this.cursor + 1) % NUTS;
    const act = inp.act > 0;
    const nut = this.nuts[this.cursor];
    const usable = !nut.tight && this.time >= nut.stuckUntil;
    if (act && !this.holding) {
      if (usable) {
        this.holding = true;
        this.gauge = 0;
      } else this.note(nut.tight ? 'that one is already tight' : 'that nut is stuck, give it a moment', true);
    }
    if (this.holding) {
      if (act) {
        this.gauge += this.rate() * DT;
        if (this.gauge >= 1) this.release();
      } else this.release();
    } else this.ed.up('act', act);
    // keep the edge detector honest when the key is held without a nut to work on
  }

  private release(): void {
    this.holding = false;
    const g = this.gauge;
    this.gauge = 0;
    const nut = this.nuts[this.cursor];
    if (g < this.lo) return this.note('loose: wind it up more', true);
    if (g > this.hi) {
      this.stripped++;
      nut.stuckUntil = this.time + 4;
      this.mistakes++;
      this.note('over-tightened: that nut is stripped for a moment', true);
      return;
    }
    if (this.cursor !== STAR[this.next]) return this.note('wrong order: go round in a star, not a circle', true);
    nut.tight = true;
    this.next++;
    if (this.next >= NUTS) {
      this.done_++;
      this.bonus += Math.max(0, Math.round(40 - (this.time / (this.done_ + 0.0001)) / 4));
      this.note(`wheel ${this.done_} done`);
      this.wheel++;
      if (this.done_ >= WHEELS) this.finish();
      else {
        this.pauseUntil = this.time + 1.2;
        this.newWheel();
      }
    }
  }

  result(): JobResult {
    const score = Math.max(0, this.done_ * 100 + this.bonus - this.mistakes * 12);
    return { score, pay: Math.min(this.cfg.payCap, Math.round(score * this.cfg.payMul)), stats: { wheels: this.done_, stripped: this.stripped, mistakes: this.mistakes, seconds: Math.round(this.time) }, complete: this.done_ >= WHEELS };
  }

  state(): MiniState {
    const props: Prop[] = [];
    // the wheel lies flat on a stand in front of you
    props.push(cyl(0, 2.2, 0, 0.8, 0.9, 0x555b66));
    props.push(cyl(0, 2.2, 0.9, 1.5, 0.35, 0x1b1b1f));
    props.push(cyl(0, 2.2, 1.25, 1.05, 0.08, 0xaeb4bd));
    props.push(cyl(0, 2.2, 1.33, 0.32, 0.1, 0xd0d4da));
    const pos = (i: number) => [Math.cos((i / NUTS) * Math.PI * 2 + Math.PI / 2) * 0.72, 2.2 + Math.sin((i / NUTS) * Math.PI * 2 + Math.PI / 2) * 0.72] as const;
    this.nuts.forEach((n, i) => {
      const [x, y] = pos(i);
      const stuck = this.time < n.stuckUntil;
      props.push(cyl(x, y, 1.33, 0.13, 0.14, n.tight ? 0x4cd964 : stuck ? 0xe0412f : 0x8a8f99));
    });
    const [cx, cy] = pos(this.cursor);
    props.push(cyl(cx, cy, 1.5, 0.22, 0.05, 0xffe27a, { unlit: true }));
    if (this.next < NUTS) {
      const [nx, ny] = pos(STAR[this.next]);
      props.push(ball(nx, ny, 1.8, 0.07, 0x5aa9ff, { unlit: true }));
    }
    // the torque gauge: a tall bar with the green band
    props.push(box(2.6, 2.2, 1.3, 0.35, 0.3, 2.6, 0x20232b));
    props.push(box(2.6, 2.05, 0.05 + (this.lo + this.hi) / 2 * 2.5, 0.38, 0.06, (this.hi - this.lo) * 2.5, 0x3fbf5f, { unlit: true }));
    props.push(box(2.6, 2.0, 0.05 + this.gauge * 1.25, 0.28, 0.08, Math.max(0.02, this.gauge * 2.5), this.gauge > this.hi ? 0xe0412f : 0xffffff, { unlit: true }));
    props.push(box(-2.8, 2.2, 0.5, 1.2, 2, 1, 0x6a7280));
    return {
      ...this.base(),
      kind: 'torque',
      room: { x0: -6, y0: -3, x1: 6, y1: 6, floor: 0x8c8f94, wall: 0xc4c8cc },
      props,
      me: { x: -2.2, y: 0.9, yaw: 0.7, color: 0xd9822b, pose: 'stand' },
      npcs: [],
      cam: { eye: [0.3, -2.4, 4.4], at: [0.3, 2.3, 0.9] },
      top: `<span>Wheels <b>${this.done_}/${WHEELS}</b></span><span>Nut <b>${this.next}/${NUTS}</b></span><span>Mistakes <b>${this.mistakes}</b></span><span>Torque <b>${Math.round(this.gauge * 100)}%</b></span>`,
      brief: `Tighten the wheel nuts in a star pattern (the blue dot shows the next nut). A/D pick a nut, hold E or Space to wind the wrench and let go inside the <b style="color:#4cd964">green band</b>: ${Math.round(this.lo * 100)}–${Math.round(this.hi * 100)}%. Too soft stays loose, too hard strips the nut.`,
      help: 'A/D choose a nut · hold E/Space to wind up · release in the green · Esc leave',
      wait: 'The workshop foreman is bringing a car in…',
      done: 'Wheels on!',
      again: 'Enter: another car',
      statLabels: { wheels: 'Wheels done', stripped: 'Stripped nuts', mistakes: 'Mistakes' },
    };
  }
}

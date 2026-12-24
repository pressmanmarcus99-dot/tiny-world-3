// Reeling in a fish: hold to reel but never let the line tension reach the red. The fish pulls in bursts and darts
// from side to side, so keep the rod pointed where it is going, or the tension spikes.
import { box, ball, MiniSim, type MiniState, type Prop } from './mini';
import { rng, DT, type JobInput, type JobResult } from './sim';

const FISH = 4;

export class ReelSim extends MiniSim {
  private r: () => number;
  dist = 22;
  tension = 0.2;
  rod = 0; // -1..1 across
  side = 0; // where the fish is (-1..1)
  private sideTo = 0;
  private burst = 0;
  private nextBurst = 1.5;
  private caught = 0;
  private lost = 0;
  private size = 1;
  private score = 0;
  private pause = 0;
  constructor(seed: number) {
    super('fishing', 170);
    this.r = rng(seed);
    this.newFish();
  }
  private newFish(): void {
    this.dist = 12 + this.r() * 6;
    this.size = 1 + Math.floor(this.r() * 3);
    this.tension = 0.2;
    this.burst = 0;
    this.nextBurst = this.time + 1;
    this.side = this.r() * 1.4 - 0.7;
    this.sideTo = this.side;
  }
  protected update(inp: JobInput): void {
    if (this.time < this.pause) return;
    this.rod = Math.max(-1, Math.min(1, this.rod - inp.turn * 1.6 * DT));
    if (this.time >= this.nextBurst) {
      this.burst = 0.8 + this.r() * 1.2 + this.size * 0.2;
      this.nextBurst = this.time + this.burst + 1 + this.r() * 2.2;
      this.sideTo = this.r() * 1.8 - 0.9;
    }
    const pulling = this.burst > 0;
    if (pulling) this.burst -= DT;
    this.side += Math.max(-0.7, Math.min(0.7, this.sideTo - this.side)) * DT * 1.2;
    const reel = inp.act > 0;
    const off = Math.abs(this.rod - this.side) > 0.4;
    let dT = -0.35 * DT; // the line relaxes
    if (reel) dT += (0.62 + (pulling ? 0.4 : 0)) * DT;
    if (pulling) dT += (0.12 + this.size * 0.06) * DT;
    if (off) dT += 0.5 * DT;
    this.tension = Math.max(0, Math.min(1.2, this.tension + dT));
    if (reel && !pulling) this.dist -= 4 * DT;
    else if (reel) this.dist -= 1.2 * DT;
    if (pulling && !reel) this.dist += 1.0 * DT;
    if (!reel && !pulling) this.dist += 0.15 * DT;
    this.dist = Math.min(32, this.dist);
    if (this.tension >= 1) {
      this.lost++;
      this.note('the line snapped!', true);
      this.pause = this.time + 1.5;
      this.newFish();
    } else if (this.dist <= 1) {
      this.caught++;
      this.score += 60 + this.size * 25 + Math.round(Math.max(0, 0.6 - Math.abs(this.tension - 0.5)) * 20);
      this.note('landed one!');
      this.pause = this.time + 1.2;
      if (this.caught >= FISH) this.finish();
      else this.newFish();
    }
  }
  result(): JobResult {
    const score = Math.max(0, this.score - this.lost * 15);
    return { score, pay: Math.min(380, Math.round(score * 0.65)), stats: { caught: this.caught, snapped: this.lost, seconds: Math.round(this.time) }, complete: this.caught >= FISH };
  }
  state(): MiniState {
    const props: Prop[] = [];
    props.push(box(0, 25, 0.02, 40, 40, 0.06, 0x2f78b8));
    props.push(box(0, -1.5, 0.3, 6, 3, 0.6, 0x8a6a3a)); // jetty
    const fx = this.side * 6;
    const fy = this.dist;
    props.push(box(fx, fy, 0.25, 0.5 + this.size * 0.15, 1.1 + this.size * 0.3, 0.3, this.burst > 0 ? 0xff9a2a : 0xc8d0d8));
    // the line, from the rod tip to the fish
    for (let k = 0; k <= 10; k++) {
      const f = k / 10;
      props.push(ball(this.rod * 1.5 * (1 - f) + fx * f, 0.8 + (fy - 0.8) * f, 1.6 * (1 - f) + 0.3 * f, 0.05, this.tension > 0.8 ? 0xff4a3a : 0xffffff, { unlit: true }));
    }
    props.push(box(this.rod * 1.5, 0.6, 1.4, 0.1, 0.1, 1.6, 0x3a2a1a, { rot: this.rod * 0.3 }));
    // tension bar
    props.push(box(5.2, 1, 1.2, 0.4, 0.2, 2.4, 0x20232b));
    props.push(box(5.2, 0.88, 0.2 + Math.min(1, this.tension) * 1.1, 0.34, 0.1, Math.max(0.04, Math.min(1, this.tension) * 2.2), this.tension > 0.8 ? 0xe0412f : this.tension > 0.55 ? 0xf2c230 : 0x3fbf5f, { unlit: true }));
    return {
      ...this.base(),
      kind: 'reel',
      room: { x0: -20, y0: -3, x1: 20, y1: 34, floor: 0x2f78b8, wall: 0x7ab0d8 },
      props,
      me: { x: this.rod * 1.5 - 0.8, y: -1.2, yaw: Math.PI / 2, color: 0x3a6ea8, pose: 'stand', z: 0.6 },
      npcs: [],
      cam: { eye: [this.rod * 1.5, -5, 3.6], at: [this.side * 3, 12, 0.5] },
      top: `<span>Fish <b>${this.caught}/${FISH}</b></span><span>Distance <b>${Math.max(0, Math.round(this.dist))} m</b></span><span>Line <b>${Math.round(this.tension * 100)}%</b></span><span>Snapped <b>${this.lost}</b></span>`,
      brief: 'Fish on! Hold E or Space to reel in, let go when the line tension climbs towards red. Point the rod (A/D) at the fish as it darts side to side, or the line strains. When it pulls (orange), ease off.',
      help: 'hold E/Space = reel · A/D point the rod · Esc leave',
      wait: 'The skipper has found a school of fish…',
      done: 'Nice catch!',
      again: 'Enter: back on the water',
      statLabels: { caught: 'Fish landed', snapped: 'Lines snapped' },
    };
  }
}

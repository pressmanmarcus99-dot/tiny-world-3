// Speed trap: cars pass your radar gun. The display shows each car's speed as it crosses the beam; press the key only
// for the ones over the limit. Booking someone within the limit is a mistake, and so is letting a speeder go.
import { box, MiniSim, Edges, type MiniState, type Prop } from './mini';
import { rng, type JobInput, type JobResult } from './sim';

export const LIMIT = 15;
interface Car {
  t: number; // time it crosses the beam
  speed: number;
  lane: number;
  color: number;
  state: 0 | 1 | 2 | 3; // 0 pending, 1 booked right, 2 booked wrongly, 3 missed speeder
}
const BEAM = 0.45; // seconds on each side the car stays "in" the beam

export class RadarSim extends MiniSim {
  cars: Car[] = [];
  private ed = new Edges();
  private right = 0;
  private wrong = 0;
  private missed = 0;
  private spared = 0;
  private reading = '';
  constructor(seed: number) {
    super('police', 0);
    const r = rng(seed);
    let t = 3;
    for (let i = 0; i < 40; i++) {
      t += 1.5 + r() * 2.5;
      const speeding = r() < 0.45;
      const speed = speeding ? LIMIT * (1.18 + r() * 0.6) : LIMIT * (0.7 + r() * 0.4);
      this.cars.push({ t, speed, lane: r() < 0.5 ? 0 : 1, color: [0xc03a3a, 0x3a6ac0, 0xd0d0d0, 0x3ac07a, 0xc0a03a][Math.floor(r() * 5)], state: 0 });
    }
    this.limit = t + 4;
  }
  protected update(inp: JobInput): void {
    const press = this.ed.down('act', inp.act > 0);
    const inBeam = this.cars.filter((c) => c.state === 0 && Math.abs(c.t - this.time) <= BEAM);
    const cur = inBeam[0];
    this.reading = cur ? `${(cur.speed * 3.6).toFixed(0)} km/h` : '';
    if (press) {
      if (!cur) this.note('nothing in the beam', true);
      else if (cur.speed > LIMIT * 1.1) {
        cur.state = 1;
        this.right++;
        this.note('speeder booked');
      } else {
        cur.state = 2;
        this.wrong++;
        this.note('that driver was within the limit!', true);
      }
    }
    for (const c of this.cars)
      if (c.state === 0 && this.time > c.t + BEAM) {
        if (c.speed > LIMIT * 1.1) {
          c.state = 3;
          this.missed++;
          this.note('a speeder got away', true);
        } else {
          c.state = 3;
          this.spared++;
        }
      }
    if (this.time > this.cars[this.cars.length - 1].t + 1.5) this.finish();
  }
  result(): JobResult {
    const score = Math.max(0, this.right * 20 + this.spared * 5 - this.wrong * 25 - this.missed * 10 - (this.mistakes - this.wrong - this.missed) * 5);
    return { score, pay: Math.min(380, Math.round(score * 0.6)), stats: { booked: this.right, wrong: this.wrong, missed: this.missed, seconds: Math.round(this.time) }, complete: this.wrong <= 2 && this.missed <= 4 && this.right >= 10 };
  }
  state(): MiniState {
    const props: Prop[] = [];
    props.push(box(0, 2, 0.08, 60, 7, 0.06, 0x2a2d33));
    props.push(box(0, 2, 0.12, 60, 0.12, 0.02, 0xf2f2f2, { unlit: true }));
    props.push(box(0, 0.4, 0.12, 60, 0.15, 0.02, 0xf2c230));
    props.push(box(0, 3.6, 0.12, 60, 0.15, 0.02, 0xf2c230));
    // the beam
    const active = this.cars.some((c) => c.state === 0 && Math.abs(c.t - this.time) <= BEAM);
    props.push(box(0, 2, 1.0, 1.0, 7, 2, active ? 0xff3a3a : 0x4aa0ff, { unlit: true, alpha: 0.25 }));
    for (const c of this.cars) {
      const dx = (this.time - c.t) * c.speed;
      if (Math.abs(dx) > 22) continue;
      const booked = c.state === 1 || c.state === 2;
      props.push(box(dx, c.lane === 0 ? 1.2 : 2.9, 0.45, 3.6, 1.6, 0.8, booked ? 0x222222 : c.color));
      props.push(box(dx, c.lane === 0 ? 1.2 : 2.9, 1.0, 1.8, 1.4, 0.5, 0x9ec7e8));
    }
    props.push(box(0, -1.4, 0.5, 2.6, 1.3, 1.0, 0x1f3f8f));
    props.push(box(0, -1.4, 1.1, 1.8, 0.7, 0.4, 0x2a2a2a));
    return {
      ...this.base(),
      kind: 'radar',
      room: { x0: -25, y0: -4, x1: 25, y1: 8, floor: 0x5a8a4a, wall: 0x7ab0d8 },
      props,
      me: { x: -2.4, y: -1.4, yaw: Math.PI / 2, color: 0x1f3f8f, pose: 'stand' },
      npcs: [],
      cam: { eye: [-3, -9, 4], at: [0, 2.4, 0.8] },
      top: `<span>Limit <b>${Math.round(LIMIT * 3.6)} km/h</b></span><span>Booked <b>${this.right}</b></span><span>Wrongly booked <b>${this.wrong}</b></span><span>Escaped <b>${this.missed}</b></span>`,
      brief: `You are on speed-trap duty. The limit is ${Math.round(LIMIT * 3.6)} km/h. When a car crosses the beam its speed shows below; press E or Space to book it only if it is well over the limit (more than 10% over).`,
      help: 'E/Space = book the car in the beam · Esc leave',
      center: this.reading ? `📡 ${this.reading}` : '',
      wait: 'Dispatch is sending you to the speed trap…',
      done: 'Quiet roads tonight',
      again: 'Enter: another patrol',
      statLabels: { booked: 'Speeders booked', wrong: 'Wrongly booked', missed: 'Escaped' },
    };
  }
}

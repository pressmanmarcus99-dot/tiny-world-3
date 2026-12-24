// Walk-to-answer: a question appears, four coloured pads are on the floor and you walk onto the right one and stand
// there for a moment to lock it in. Used for the classroom (sums, spelling) and ward triage (which department).
import { CAR_MODELS, type CarModel } from '../watch/cars';
import { box, cyl, walkBody, MiniSim, type MiniState, type Prop, type Rect, type WalkBody } from './mini';
import { rng, DT, type JobInput, type JobResult } from './sim';

export interface Question {
  text: string;
  options: [string, string, string, string];
  answer: number;
}
export interface PadsCfg {
  id: string;
  limit: number;
  perQuestion: number;
  goal: number;
  payMul: number;
  payCap: number;
  make(r: () => number, n: number): Question;
  scenery: 'class' | 'ward' | 'depot' | 'bus' | 'showroom';
  words: { what: string; done: string; wait: string; again: string; brief: string };
  /** names of the four pads for the legend */
  pads: [string, string, string, string];
}

export const PAD_COLORS = [0xe0412f, 0x2f7fe0, 0x3fbf5f, 0xf2c230];
export const PAD_NAMES = ['Red', 'Blue', 'Green', 'Yellow'];
export const PAD_R = 1.3;
export const padPos = (i: number): [number, number] => [(i - 1.5) * 3.6, 3.6];
const ROOM: Rect = { x0: -9, y0: -5, x1: 9, y1: 7 };
const DWELL = 0.7;

export class PadsSim extends MiniSim {
  private r: () => number;
  private me: WalkBody = { x: 0, y: -3.4, yaw: Math.PI / 2, v: 0 };
  private q: Question;
  private n = 0;
  private qAge = 0;
  private dwell = 0;
  private on = -1;
  private armed = true;
  private flashUntil = 0;
  private flashPad = -1;
  private flashOk = false;
  private correct = 0;
  private wrong = 0;
  private streak = 0;
  private best = 0;
  private score = 0;
  private solids: Rect[] = [];
  constructor(private cfg: PadsCfg, seed: number) {
    super(cfg.id, cfg.limit);
    this.r = rng(seed);
    this.q = cfg.make(this.r, 0);
  }

  /** The pad under the player (or -1). */
  private padAt(): number {
    for (let i = 0; i < 4; i++) {
      const [x, y] = padPos(i);
      if (Math.hypot(this.me.x - x, this.me.y - y) < PAD_R - 0.1) return i;
    }
    return -1;
  }

  protected update(inp: JobInput): void {
    walkBody(this.me, inp, 4.6, ROOM, this.solids);
    if (this.time < this.flashUntil) return;
    this.qAge += DT;
    const p = this.padAt();
    if (p < 0) this.armed = true;
    if (p >= 0 && this.armed && p === this.on) this.dwell += DT;
    else this.dwell = 0;
    this.on = this.armed ? p : -1;
    if (this.on >= 0 && this.dwell >= DWELL) this.answer(this.on);
    else if (this.qAge >= this.cfg.perQuestion) {
      this.score = Math.max(0, this.score - 8);
      this.wrong++;
      this.streak = 0;
      this.note('too slow', true);
      this.nextQ(-1, false);
    }
  }

  private answer(p: number): void {
    const ok = p === this.q.answer;
    if (ok) {
      this.correct++;
      this.streak++;
      this.best = Math.max(this.best, this.streak);
      this.score += 30 + Math.round(20 * (1 - this.qAge / this.cfg.perQuestion)) + 5 * Math.min(this.streak, 5);
      if (this.correct >= this.cfg.goal) this.finish();
    } else {
      this.wrong++;
      this.streak = 0;
      this.score = Math.max(0, this.score - 10);
      this.note(`wrong: it was ${this.q.options[this.q.answer]}`, true);
    }
    this.nextQ(p, ok);
  }

  private nextQ(pad: number, ok: boolean): void {
    this.flashPad = pad;
    this.flashOk = ok;
    this.flashUntil = this.time + 1.1;
    this.n++;
    this.q = this.cfg.make(this.r, this.n);
    this.qAge = 0;
    this.dwell = 0;
    this.armed = false;
  }

  result(): JobResult {
    const total = this.correct + this.wrong;
    const acc = total ? this.correct / total : 0;
    const score = Math.max(0, this.score);
    return { score, pay: Math.min(this.cfg.payCap, Math.round(score * this.cfg.payMul)), stats: { correct: this.correct, wrong: this.wrong, streak: this.best, seconds: Math.round(this.time) }, complete: this.correct >= this.cfg.goal && acc >= 0.7 };
  }

  state(): MiniState {
    const c = this.cfg;
    const props: Prop[] = [];
    const npcs: MiniState['npcs'] = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = padPos(i);
      const flash = this.time < this.flashUntil && (this.flashPad === i || (!this.flashOk && i === this.q.answer && this.flashPad >= 0));
      const col = flash ? (i === this.flashPad && !this.flashOk ? 0x000000 : 0xffffff) : PAD_COLORS[i];
      const prog = this.on === i ? this.dwell / DWELL : 0;
      props.push(cyl(x, y, 0.03, PAD_R, 0.06, PAD_COLORS[i], { alpha: 0.9 }));
      if (flash) props.push(cyl(x, y, 0.1, PAD_R * 0.8, 0.04, col === 0x000000 ? 0x802020 : 0xffffff, { unlit: true }));
      if (prog > 0) props.push(cyl(x, y, 0.1, PAD_R * 0.9 * prog, 0.05, 0xffffff, { unlit: true, alpha: 0.7 }));
    }
    if (c.scenery === 'class') {
      props.push(box(0, 6.8, 1.5, 12, 0.2, 2.4, 0x23402f)); // blackboard
      props.push(box(0, 6.7, 0.35, 12.2, 0.15, 0.12, 0xb9b0a0));
      for (let i = 0; i < 6; i++) {
        const x = (i - 2.5) * 2.4;
        props.push(box(x, 0.8, 0.55, 1.2, 0.7, 0.08, 0xb98a5a));
        props.push(box(x, 0.8, 0.28, 0.1, 0.1, 0.5, 0x555b66));
        npcs.push({ x, y: 0.2, yaw: Math.PI / 2, color: [0xd0605a, 0x5a8ad0, 0x5ac08a, 0xd0b05a][i % 4], pose: 'sit', z: 0 });
      }
    } else if (c.scenery === 'depot' || c.scenery === 'bus' || c.scenery === 'showroom') {
      props.push(box(0, 6.8, 1.5, 17, 0.2, 3, c.scenery === 'depot' ? 0x8a8f99 : c.scenery === 'showroom' ? 0xb8c4d8 : 0x6a8fb8));
      for (let i = 0; i < 4; i++) props.push(box(padPos(i)[0], 6.6, 1.1, 2.2, 0.15, 2.2, PAD_COLORS[i], { alpha: 0.85 }));
      props.push(box(0, 1.4, 0.5, 3, 1.2, 1.0, c.scenery === 'depot' ? 0xb98a5a : 0x2a3a5a));
      if (c.scenery === 'bus' || c.scenery === 'showroom') npcs.push({ x: 0, y: 2.6, yaw: -Math.PI / 2, color: 0xc08a5a, pose: 'stand' });
    } else {
      props.push(box(0, 1.2, 0.5, 1.4, 2.3, 0.5, 0xdfe6ea));
      npcs.push({ x: 0, y: 1.2, yaw: Math.PI / 2, color: 0xc86a6a, pose: 'lie', z: 0.85 });
      props.push(box(0, 6.8, 1.5, 17, 0.2, 3, 0xcfe3df));
      for (let i = 0; i < 4; i++) props.push(box(padPos(i)[0], 6.6, 1.1, 2.2, 0.15, 2.2, PAD_COLORS[i], { alpha: 0.85 }));
    }
    const qtxt = this.time < this.flashUntil ? (this.flashOk ? '✔ correct' : '✘') : this.q.text;
    return {
      ...this.base(),
      kind: 'pads',
      room: { ...ROOM, floor: c.scenery === 'class' ? 0xc9b48a : c.scenery === 'ward' ? 0xdfe7e6 : c.scenery === 'depot' ? 0xb0b0a8 : c.scenery === 'showroom' ? 0xd8d4cc : 0x9aa4b0, wall: c.scenery === 'class' ? 0xe8e2d0 : c.scenery === 'ward' ? 0xeaf2f0 : 0xd8dce0 },
      props,
      me: { x: this.me.x, y: this.me.y, yaw: this.me.yaw, color: 0x3a6ea8, pose: 'stand' },
      npcs,
      cam: { eye: [this.me.x * 0.5, -8.6, 5.6], at: [this.me.x * 0.4, 2.2, 0.8] },
      top: `<span>⏱ <b>${Math.ceil(Math.max(0, this.limit - this.time))}s</b></span><span>${c.words.what} <b>${this.correct}/${c.goal}</b></span><span>Streak <b>${this.streak}</b></span><span>Mistakes <b>${this.mistakes}</b></span>`,
      brief: `${c.words.brief}<br>${[0, 1, 2, 3].map((i) => `<b style="color:#${PAD_COLORS[i].toString(16).padStart(6, '0')}">${PAD_NAMES[i]}</b> ${c.pads[i] ? c.pads[i] : this.q.options[i]}`).join(' · ')}`,
      help: 'W/S walk · A/D turn · stand on a pad for a moment to answer · Esc leave',
      center: `${qtxt}${this.time >= this.flashUntil ? `<small>${Math.max(0, Math.ceil(c.perQuestion - this.qAge))}s</small>` : ''}`,
      wait: c.words.wait,
      done: c.words.done,
      again: c.words.again,
      statLabels: { correct: 'Correct', wrong: 'Wrong', streak: 'Best streak' },
    };
  }
}

/** Question makers. */
const pick = <T,>(r: () => number, a: ReadonlyArray<T>): T => a[Math.floor(r() * a.length)];
const shuffleWith = (r: () => number, opts: string[], right: string): { options: [string, string, string, string]; answer: number } => {
  const a = [...opts];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return { options: a as [string, string, string, string], answer: a.indexOf(right) };
};
export function mathQuestion(r: () => number, n: number): Question {
  const hard = Math.min(3, Math.floor(n / 3));
  const op = pick(r, hard === 0 ? ['+', '-'] : ['+', '-', '×']);
  let a = 2 + Math.floor(r() * (8 + hard * 8));
  let b = 2 + Math.floor(r() * (8 + hard * 6));
  if (op === '-' && b > a) [a, b] = [b, a];
  if (op === '×') {
    a = 2 + Math.floor(r() * (5 + hard));
    b = 2 + Math.floor(r() * 8);
  }
  const ans = op === '+' ? a + b : op === '-' ? a - b : a * b;
  const set = new Set<number>([ans]);
  while (set.size < 4) set.add(Math.max(0, ans + pick(r, [-3, -2, -1, 1, 2, 3, 10, -10])));
  const s = shuffleWith(r, [...set].map(String), String(ans));
  return { text: `${a} ${op} ${b} = ?`, ...s };
}
const WORDS = ['table', 'garden', 'planet', 'window', 'bridge', 'pencil', 'rocket', 'forest', 'castle', 'orange', 'island', 'market', 'silver', 'winter', 'yellow', 'friend', 'school', 'bottle', 'camera', 'pirate'];
export function spellingQuestion(r: () => number): Question {
  const w = pick(r, WORDS);
  const idx = [...w].map((ch, i) => (/[aeiou]/.test(ch) ? i : -1)).filter((i) => i >= 0);
  const at = pick(r, idx);
  const right = w[at];
  const letters = ['a', 'e', 'i', 'o', 'u'].filter((l) => l !== right);
  const opts = [right, ...letters.sort(() => r() - 0.5).slice(0, 3)];
  return { text: `${w.slice(0, at)}_${w.slice(at + 1)}`, ...shuffleWith(r, opts, right) };
}
const PATIENTS: ReadonlyArray<[string, number]> = [
  ['crushing chest pain and sweating', 0],
  ['pain spreading down the left arm', 0],
  ['fell off a ladder, arm bent the wrong way', 1],
  ['twisted ankle, cannot stand on it', 1],
  ['high fever and a spreading rash', 2],
  ['coughing, fever, just back from abroad', 2],
  ['small cut on the finger', 3],
  ['grazed knee from a bike fall', 3],
  ['wasp sting, a little swelling', 3],
  ['fainting and a racing heartbeat', 0],
  ['wrist hurts after catching a fall', 1],
  ['vomiting and a fever, whole class sick', 2],
];
const STREETS: ReadonlyArray<[string, number]> = [['Harbor Street', 0], ['Quay Walk', 0], ['Maple Avenue', 1], ['Cedar Road', 1], ['Station Road', 2], ['Mill Lane', 2], ['Park Row', 3], ['Elm Court', 3]];
export const ROUTES: [string, string, string, string] = ['North route', 'East route', 'South route', 'West route'];
export function parcelQuestion(r: () => number): Question {
  const [street, ans] = pick(r, STREETS);
  return { text: `Parcel for ${1 + Math.floor(r() * 90)} ${street}`, options: ROUTES, answer: ans };
}
/** Fares: $2 a zone, children half price, seniors $1 off. */
export function fareQuestion(r: () => number, n: number): Question {
  const zones = 1 + Math.floor(r() * (2 + Math.min(3, Math.floor(n / 3))));
  const kind = pick(r, ['Adult', 'Child', 'Senior']);
  const ans = kind === 'Adult' ? zones * 2 : kind === 'Child' ? zones : Math.max(1, zones * 2 - 1);
  const set = new Set<number>([ans]);
  while (set.size < 4) set.add(Math.max(1, ans + pick(r, [-3, -2, -1, 1, 2, 3])));
  const s = shuffleWith(r, [...set].map((v) => `$${v}`), `$${ans}`);
  return { text: `${kind}, ${zones} zone${zones > 1 ? 's' : ''}`, ...s };
}
/** A customer in the showroom: what they want and what they can spend; exactly one of the four cars on offer suits them. */
type Need = { text: string; fits: (m: CarModel) => boolean };
const NEEDS: ReadonlyArray<Need> = [
  { text: 'a load bed for work', fits: (m) => m.body === 'pickup' },
  { text: 'an electric car', fits: (m) => m.electric },
  { text: 'a roomy family SUV', fits: (m) => m.body === 'suv' },
  { text: 'something small and cheap to run', fits: (m) => m.body === 'hatch' },
  { text: 'a sporty two-door', fits: (m) => m.body === 'coupe' || m.body === 'sports' || m.body === 'super' },
  { text: 'a comfortable saloon', fits: (m) => m.body === 'sedan' && !m.electric },
];
export function carQuestion(r: () => number): Question {
  for (;;) {
    const need = pick(r, NEEDS);
    const goods = CAR_MODELS.filter(need.fits);
    const win = pick(r, goods);
    const budget = Math.ceil((win.price * (1.03 + r() * 0.3)) / 500) * 500;
    const lures = CAR_MODELS.filter((m) => m.id !== win.id && !(need.fits(m) && m.price <= budget));
    if (lures.length < 3) continue;
    const opts = [win];
    while (opts.length < 4) {
      const m = pick(r, lures);
      if (!opts.includes(m)) opts.push(m);
    }
    const s = shuffleWith(r, opts.map((m) => m.name), win.name);
    return { text: `Wants ${need.text}, budget $${budget.toLocaleString('en-US')}`, ...s };
  }
}
export const WARDS: [string, string, string, string] = ['Cardiac', 'Fracture clinic', 'Isolation', 'Minor injuries'];
export function triageQuestion(r: () => number): Question {
  const [text, ans] = pick(r, PATIENTS);
  return { text: `Patient: ${text}`, options: WARDS, answer: ans };
}

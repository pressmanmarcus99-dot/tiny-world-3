// Sweeping: clean a whole room on foot. The hotel suite is vacuumed (the bag fills, the guests do not like the noise);
// the supermarket aisles are mopped (spills spread, shoppers slip, wet-floor signs keep them off).
import { box, ball, cyl, walkBody, MiniSim, Edges, type MiniState, type Person, type Prop, type Rect, type WalkBody } from './mini';
import { rng, DT, type JobInput, type JobResult } from './sim';

export interface SweepCfg {
  id: string;
  mode: 'vacuum' | 'mop';
  room: Rect;
  limit: number;
  solids: Array<Rect & { color: number; h: number }>;
  /** where the vacuum is emptied */
  depot: { x: number; y: number };
  start: { x: number; y: number };
  paths: Array<Array<[number, number]>>;
  payMul: number;
  payCap: number;
  crop?: boolean;
  floor: number;
  wall: number;
  words: { what: string; done: string; wait: string; again: string; brief: string; help: string };
}
const BAG = 36;

export class SweepSim extends MiniSim {
  private r: () => number;
  private w: number;
  private h: number;
  private dirt: number[];
  private me: WalkBody;
  private ed = new Edges();
  private bag = 0;
  private emptying = 0;
  private cleaned = 0;
  private total = 0;
  private noise = 0;
  private slips = 0;
  private guests: Array<{ x: number; y: number; at: number; wait: number; pauseUntil: number; color: number }> = [];
  private signs: Array<{ x: number; y: number; until: number }> = [];
  private nextSpill = 6;
  private spreadAt = 0;
  private working = false;
  constructor(private cfg: SweepCfg, seed: number) {
    super(cfg.id, cfg.limit);
    this.r = rng(seed);
    this.w = Math.round(cfg.room.x1 - cfg.room.x0);
    this.h = Math.round(cfg.room.y1 - cfg.room.y0);
    this.dirt = new Array(this.w * this.h).fill(0);
    this.me = { x: cfg.start.x, y: cfg.start.y, yaw: 0, v: 0 };
    cfg.paths.forEach((p, i) => this.guests.push({ x: p[0][0], y: p[0][1], at: 1, wait: 0, pauseUntil: 0, color: [0xc0805a, 0x7a5cc0, 0x5ac0a0, 0xc05a8a][i % 4] }));
    if (cfg.mode === 'vacuum') {
      let n = 0;
      while (n < 70) {
        const i = Math.floor(this.r() * this.dirt.length);
        if (this.dirt[i] || !this.free(i % this.w, Math.floor(i / this.w))) continue;
        // dust (1) and stains (3): a stain takes longer
        this.dirt[i] = this.r() < 0.25 ? 3 : 1;
        n++;
      }
      this.total = this.dirt.reduce((a, b) => a + (b > 0 ? 1 : 0), 0);
    }
  }
  private cx = (x: number): number => Math.floor(x - this.cfg.room.x0);
  private cy = (y: number): number => Math.floor(y - this.cfg.room.y0);
  private free(cx: number, cy: number): boolean {
    const x = this.cfg.room.x0 + cx + 0.5;
    const y = this.cfg.room.y0 + cy + 0.5;
    return !this.cfg.solids.some((s) => x > s.x0 - 0.2 && x < s.x1 + 0.2 && y > s.y0 - 0.2 && y < s.y1 + 0.2) && Math.hypot(x - this.cfg.depot.x, y - this.cfg.depot.y) > 1.6;
  }

  protected update(inp: JobInput): void {
    const c = this.cfg;
    walkBody(this.me, inp, inp.act > 0 ? 2.5 : 3.8, c.room, c.solids);
    const act = inp.act > 0;
    this.working = false;
    // wet-floor signs (F): two at a time, each stays 25 seconds
    if (c.mode === 'mop' && this.ed.down('sign', inp.lift > 0)) {
      this.signs = this.signs.filter((s) => s.until > this.time);
      if (this.signs.length < 2) this.signs.push({ x: this.me.x, y: this.me.y, until: this.time + 25 });
      else this.note('both wet-floor signs are out', true);
    }
    const nearDepot = Math.hypot(this.me.x - c.depot.x, this.me.y - c.depot.y) < 1.6;
    if (c.mode === 'vacuum' && act && nearDepot && this.bag > 0) {
      this.emptying += DT;
      if (this.emptying >= 1.5) {
        this.bag = 0;
        this.emptying = 0;
        this.note('bag emptied');
      }
      return this.moveGuests();
    }
    this.emptying = 0;
    if (act) {
      if (c.mode === 'vacuum' && this.bag >= BAG) {
        if (this.ed.down('full', true)) this.note('the bag is full: empty it at the cart', true);
      } else {
        const tx = this.me.x + Math.cos(this.me.yaw) * 0.8;
        const ty = this.me.y + Math.sin(this.me.yaw) * 0.8;
        for (let dx = -1; dx <= 1; dx++)
          for (let dy = -1; dy <= 1; dy++) {
            const gx = this.cx(tx) + dx;
            const gy = this.cy(ty) + dy;
            if (gx < 0 || gy < 0 || gx >= this.w || gy >= this.h) continue;
            const i = gy * this.w + gx;
            if (this.dirt[i] <= 0) continue;
            if (Math.hypot(c.room.x0 + gx + 0.5 - tx, c.room.y0 + gy + 0.5 - ty) > 0.95) continue;
            this.dirt[i] -= (c.mode === 'vacuum' ? 2.2 : 2.6) * DT;
            this.working = true;
            if (c.mode === 'vacuum') this.bag += 2.2 * DT * 0.5;
            if (this.dirt[i] <= 0) {
              this.dirt[i] = 0;
              this.cleaned++;
            }
          }
      }
    } else this.ed.down('full', false);
    if (c.mode === 'mop') this.spills();
    this.moveGuests();
    if (c.mode === 'vacuum' && this.cleaned >= this.total) this.finish();
  }

  private spills(): void {
    const c = this.cfg;
    if (this.time >= this.nextSpill) {
      this.nextSpill = this.time + 9 + this.r() * 6;
      for (let tries = 0; tries < 30; tries++) {
        const gx = Math.floor(this.r() * (this.w - 1));
        const gy = Math.floor(this.r() * (this.h - 1));
        const cells = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => [gx + a, gy + b]);
        if (!cells.every(([a, b]) => this.free(a, b))) continue;
        if (Math.hypot(c.room.x0 + gx - this.me.x, c.room.y0 + gy - this.me.y) < 2.5) continue;
        for (const [a, b] of cells) this.dirt[b * this.w + a] = 1.2;
        this.total += 4;
        break;
      }
    }
    // an old spill creeps outward
    if (this.time >= this.spreadAt) {
      this.spreadAt = this.time + 6;
      const wet: number[] = [];
      this.dirt.forEach((v, i) => v > 0 && wet.push(i));
      if (wet.length) {
        const i = wet[Math.floor(this.r() * wet.length)];
        const gx = (i % this.w) + [1, -1, 0, 0][Math.floor(this.r() * 4)];
        const gy = Math.floor(i / this.w) + [0, 0, 1, -1][Math.floor(this.r() * 4)];
        if (gx >= 0 && gy >= 0 && gx < this.w && gy < this.h && this.free(gx, gy) && this.dirt[gy * this.w + gx] <= 0 && wet.length < 30) {
          this.dirt[gy * this.w + gx] = 1.2;
          this.total++;
        }
      }
    }
  }

  private moveGuests(): void {
    const c = this.cfg;
    let loud = false;
    this.guests.forEach((g, gi) => {
      if (this.time < g.pauseUntil) return;
      const path = c.paths[gi];
      const [tx, ty] = path[g.at % path.length];
      const d = Math.hypot(tx - g.x, ty - g.y);
      if (d < 0.1) g.at++;
      else {
        const sp = c.mode === 'mop' ? 1.3 : 1.1;
        g.x += ((tx - g.x) / d) * sp * DT;
        g.y += ((ty - g.y) / d) * sp * DT;
      }
      if (c.mode === 'vacuum' && this.working && Math.hypot(g.x - this.me.x, g.y - this.me.y) < 3.5) loud = true;
      if (c.mode === 'mop') {
        const gx = this.cx(g.x);
        const gy = this.cy(g.y);
        const i = gy * this.w + gx;
        if (gx >= 0 && gy >= 0 && gx < this.w && gy < this.h && this.dirt[i] > 0 && !this.signs.some((s) => s.until > this.time && Math.hypot(s.x - g.x, s.y - g.y) < 2.2)) {
          this.dirt[i] = 0; // the shopper wipes it up with their trousers, which is no help
          this.slips++;
          g.pauseUntil = this.time + 2;
          this.note('a shopper slipped on a spill!', true);
        } else if (this.signs.some((s) => s.until > this.time && Math.hypot(s.x - g.x, s.y - g.y) < 2.2) && this.dirt[Math.max(0, i)] > 0) {
          g.pauseUntil = this.time + 0.4; // they stop and go round
          g.x += 0.05;
        }
      }
    });
    if (loud) {
      this.noise += DT;
      if (this.noise >= 2) {
        this.noise = 0;
        this.note('a guest complained about the noise', true);
      }
    } else this.noise = Math.max(0, this.noise - DT * 0.5);
  }

  result(): JobResult {
    const c = this.cfg;
    const dirtLeft = this.dirt.filter((v) => v > 0).length;
    const pct = this.total ? this.cleaned / this.total : 1;
    const base = c.mode === 'vacuum' ? this.cleaned * 4 + (dirtLeft === 0 ? 60 : 0) : this.cleaned * 6;
    const score = Math.max(0, base - this.mistakes * 12);
    const complete = c.mode === 'vacuum' ? dirtLeft === 0 : pct >= 0.85 && this.slips <= 2;
    return { score, pay: Math.min(c.payCap, Math.round(score * c.payMul)), stats: { cleaned: this.cleaned, left: dirtLeft, slips: this.slips, mistakes: this.mistakes, seconds: Math.round(this.time) }, complete };
  }

  state(): MiniState {
    const c = this.cfg;
    const props: Prop[] = [];
    for (const s of c.solids) props.push(box((s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2, s.h / 2, s.x1 - s.x0, s.y1 - s.y0, s.h, s.color));
    for (let i = 0; i < this.dirt.length; i++) {
      const v = this.dirt[i];
      if (v <= 0) continue;
      const gx = i % this.w;
      const gy = Math.floor(i / this.w);
      const x = c.room.x0 + gx + 0.5;
      const y = c.room.y0 + gy + 0.5;
      if (c.crop) props.push(ball(x, y, 0.3, v > 1.5 ? 0.3 : 0.2, v > 1.5 ? 0xe07a2a : 0xd0302a));
      else if (c.mode === 'vacuum') props.push(cyl(x, y, 0.05, v > 1.5 ? 0.38 : 0.22, 0.03, v > 1.5 ? 0x4a3322 : 0x9a8a74));
      else props.push(box(x, y, 0.05, 0.96, 0.96, 0.02, 0x5aa8e8, { alpha: 0.75 }));
    }
    props.push(box(c.depot.x, c.depot.y, 0.4, 0.9, 0.7, 0.8, c.mode === 'vacuum' ? 0x2f8f6a : 0x888888));
    for (const s of this.signs) if (s.until > this.time) props.push(box(s.x, s.y, 0.35, 0.4, 0.12, 0.7, 0xf2c230));
    const npcs: Person[] = this.guests.map((g) => ({ x: g.x, y: g.y, yaw: 0, color: g.color, pose: 'stand' }));
    const left = this.dirt.filter((v) => v > 0).length;
    const vac = c.mode === 'vacuum';
    return {
      ...this.base(),
      kind: 'sweep',
      room: { ...c.room, floor: c.floor, wall: c.wall },
      props,
      me: { x: this.me.x, y: this.me.y, yaw: this.me.yaw, color: vac ? 0x2f8f6a : 0x3a6ea8, pose: 'stand' },
      npcs,
      cam: { eye: [this.me.x - Math.cos(this.me.yaw) * 4.5, this.me.y - Math.sin(this.me.yaw) * 4.5, 5.2], at: [this.me.x + Math.cos(this.me.yaw) * 1.5, this.me.y + Math.sin(this.me.yaw) * 1.5, 0.3] },
      top: `<span>⏱ <b>${Math.ceil(Math.max(0, this.limit - this.time))}s</b></span><span>${c.words.what} <b>${vac ? `${this.total - left}/${this.total}` : this.cleaned}</b></span>${vac ? `<span>Bag <b>${Math.min(100, Math.round((this.bag / BAG) * 100))}%</b></span>` : `<span>Slips <b>${this.slips}</b></span>`}<span>Mistakes <b>${this.mistakes}</b></span>`,
      brief: c.words.brief,
      help: c.words.help,
      wait: c.words.wait,
      done: c.words.done,
      again: c.words.again,
      statLabels: vac ? { cleaned: 'Cleaned', left: 'Left', mistakes: 'Mistakes' } : { cleaned: 'Spills mopped', slips: 'Slips', mistakes: 'Mistakes' },
    };
  }
}

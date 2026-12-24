// Circuit boards: lay wire from the battery to every outlet without touching the water. Move the cursor with W/A/S/D;
// hold E or Space to lay wire as you go; walk back over your own wire to pick it up. Wire is limited.
import { box, MiniSim, type MiniState, type Prop } from './mini';
import { rng, DT, type JobInput, type JobResult } from './sim';

export const W = 9;
export const H = 6;
const BOARDS = 3;

export interface Board {
  src: [number, number];
  outlets: Array<[number, number]>;
  water: Set<number>;
  budget: number;
}
const K = (x: number, y: number): number => y * W + x;

/** Shortest wire length between two cells avoiding water, or -1. */
export function wireDist(b: { water: Set<number> }, from: [number, number], to: [number, number]): number {
  const dist = new Map<number, number>([[K(from[0], from[1]), 0]]);
  const q: Array<[number, number]> = [from];
  for (let i = 0; i < q.length; i++) {
    const [x, y] = q[i];
    if (x === to[0] && y === to[1]) return dist.get(K(x, y))!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || b.water.has(K(nx, ny)) || dist.has(K(nx, ny))) continue;
      dist.set(K(nx, ny), dist.get(K(x, y))! + 1);
      q.push([nx, ny]);
    }
  }
  return -1;
}

export function makeBoard(r: () => number, n: number): Board {
  for (;;) {
    const src: [number, number] = [0, 1 + Math.floor(r() * (H - 2))];
    const outlets: Array<[number, number]> = [];
    const want = 2 + n;
    while (outlets.length < want) {
      const o: [number, number] = [W - 4 + Math.floor(r() * 4), Math.floor(r() * H)];
      if (!outlets.some((q) => q[0] === o[0] && q[1] === o[1])) outlets.push(o);
    }
    const water = new Set<number>();
    const wn = 5 + n * 3;
    while (water.size < wn) {
      const x = Math.floor(r() * W);
      const y = Math.floor(r() * H);
      if ((x === src[0] && y === src[1]) || outlets.some((o) => o[0] === x && o[1] === y)) continue;
      water.add(K(x, y));
    }
    const ds = outlets.map((o) => wireDist({ water }, src, o));
    if (ds.some((d) => d < 0)) continue;
    // every outlet needs its own free neighbour that is reachable, which wireDist already proved
    return { src, outlets, water, budget: ds.reduce((a, b) => a + b, 0) + 4 };
  }
}

export class WireSim extends MiniSim {
  private r: () => number;
  private board: Board;
  private n = 0;
  private cur: [number, number];
  private wire = new Set<number>();
  private stroke: number[] = [];
  private held = 0;
  private origin = -1;
  private boardTime = 0;
  private boardsDone = 0;
  private shorts = 0;
  private score = 0;
  private pauseUntil = 0;
  constructor(seed: number) {
    super('electrical', 190);
    this.r = rng(seed);
    this.board = makeBoard(this.r, 0);
    this.cur = [...this.board.src];
  }

  private energized(): Set<number> {
    const e = new Set<number>([K(this.board.src[0], this.board.src[1])]);
    const q: Array<[number, number]> = [[...this.board.src]];
    const isOutlet = (x: number, y: number) => this.board.outlets.some((o) => o[0] === x && o[1] === y);
    for (let i = 0; i < q.length; i++) {
      const [x, y] = q[i];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        const k = K(nx, ny);
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || e.has(k)) continue;
        if (this.wire.has(k) || isOutlet(nx, ny)) {
          e.add(k);
          q.push([nx, ny]);
        }
      }
    }
    return e;
  }

  protected update(inp: JobInput): void {
    if (this.time < this.pauseUntil) return;
    this.boardTime += DT;
    const dx = -inp.turn;
    const dy = inp.fwd;
    const dir = dx !== 0 ? [dx, 0] : dy !== 0 ? [0, dy] : null;
    if (!dir) this.held = 0;
    else {
      if (this.held === 0 || this.held > 12) {
        if (this.held > 12) this.held = 9;
        this.moveCursor(dir[0], dir[1], inp.act > 0);
      }
      this.held++;
    }
    if (inp.act <= 0) this.stroke = [];
    const en = this.energized();
    if (this.board.outlets.every((o) => en.has(K(o[0], o[1])))) {
      this.boardsDone++;
      this.score += 100 + Math.max(0, Math.round(60 - this.boardTime));
      this.note(`board ${this.boardsDone} lit`);
      if (this.boardsDone >= BOARDS) return this.finish();
      this.n++;
      this.board = makeBoard(this.r, this.n);
      this.wire = new Set();
      this.stroke = [];
      this.cur = [...this.board.src];
      this.boardTime = 0;
      this.pauseUntil = this.time + 1.2;
    }
  }

  private moveCursor(dx: number, dy: number, draw: boolean): void {
    const nx = this.cur[0] + dx;
    const ny = this.cur[1] + dy;
    if (nx < 0 || ny < 0 || nx >= W || ny >= H) return;
    const k = K(nx, ny);
    if (draw) {
      if (this.board.water.has(k)) {
        this.shorts++;
        for (const s of this.stroke) this.wire.delete(s);
        this.stroke = [];
        this.note('short circuit! that wire is burnt', true);
        this.cur = [nx, ny];
        return;
      }
      // walking back along your own stroke picks the wire up again
      if (this.stroke.length === 0) this.origin = K(this.cur[0], this.cur[1]);
      if ((this.stroke.length >= 2 && this.stroke[this.stroke.length - 2] === k) || (this.stroke.length === 1 && this.origin === k)) {
        const gone = this.stroke.pop()!;
        this.wire.delete(gone);
      } else {
        const isEnd = this.board.outlets.some((o) => K(o[0], o[1]) === k) || K(this.board.src[0], this.board.src[1]) === k;
        if (!this.wire.has(k) && !isEnd) {
          if (this.wire.size >= this.board.budget) {
            this.note('out of wire: pick some up', true);
            return;
          }
          this.wire.add(k);
          this.stroke.push(k);
        }
      }
    }
    this.cur = [nx, ny];
  }

  result(): JobResult {
    const score = Math.max(0, this.score - this.mistakes * 10);
    return { score, pay: Math.min(400, Math.round(score * 0.55)), stats: { boards: this.boardsDone, shorts: this.shorts, mistakes: this.mistakes, seconds: Math.round(this.time) }, complete: this.boardsDone >= BOARDS };
  }

  state(): MiniState {
    const props: Prop[] = [];
    const b = this.board;
    props.push(box(W / 2, H / 2, 0.8, W + 0.6, H + 0.6, 0.18, 0x2f5a3c));
    props.push(box(W / 2, H / 2, 0.45, 0.4, 0.4, 0.9, 0x555b66));
    const en = this.energized();
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const k = K(x, y);
        const cx = x + 0.5;
        const cy = y + 0.5;
        if (b.water.has(k)) props.push(box(cx, cy, 0.93, 0.92, 0.92, 0.05, 0x2f8fe8, { unlit: true }));
        else if (this.wire.has(k)) props.push(box(cx, cy, 0.93, 0.8, 0.8, 0.1, en.has(k) ? 0xffd84a : 0xb8733a, en.has(k) ? { unlit: true } : {}));
        else props.push(box(cx, cy, 0.9, 0.9, 0.9, 0.02, 0x3a7048));
      }
    props.push(box(b.src[0] + 0.5, b.src[1] + 0.5, 1.1, 0.8, 0.8, 0.5, 0xe0412f));
    for (const o of b.outlets) props.push(box(o[0] + 0.5, o[1] + 0.5, 1.05, 0.7, 0.7, 0.4, en.has(K(o[0], o[1])) ? 0xfff2a0 : 0x888e99, en.has(K(o[0], o[1])) ? { unlit: true } : {}));
    props.push(box(this.cur[0] + 0.5, this.cur[1] + 0.5, 1.5, 0.9, 0.9, 0.5, 0xffffff, { unlit: true, alpha: 0.35 }));
    const lit = b.outlets.filter((o) => en.has(K(o[0], o[1]))).length;
    return {
      ...this.base(),
      kind: 'wire',
      room: { x0: -2, y0: -5, x1: W + 2, y1: H + 3, floor: 0x9a9d98, wall: 0xcfcfc8 },
      props,
      me: { x: 1.2, y: -0.6, yaw: Math.PI / 2, color: 0xe0b020, pose: 'stand' },
      npcs: [],
      cam: { eye: [W / 2, -3.4, 5.8], at: [W / 2, H / 2 - 0.4, 0.9] },
      top: `<span>Boards <b>${this.boardsDone}/${BOARDS}</b></span><span>Outlets lit <b>${lit}/${b.outlets.length}</b></span><span>Wire <b>${Math.max(0, b.budget - this.wire.size)}</b></span><span>Mistakes <b>${this.mistakes}</b></span>`,
      brief: 'Connect the <b style="color:#e0412f">battery</b> to every outlet. W/A/S/D move the cursor; hold E or Space to lay wire as you move; step back over your wire to pick it up. Do not cross the <b style="color:#3a8fd0">water</b> and do not run out of wire.',
      help: 'W/A/S/D cursor · hold E/Space = lay wire · Esc leave',
      wait: 'The site electrician is handing you the next board…',
      done: 'Boards live!',
      again: 'Enter: another job',
      statLabels: { boards: 'Boards lit', shorts: 'Short circuits', mistakes: 'Mistakes' },
    };
  }
}
void DT;

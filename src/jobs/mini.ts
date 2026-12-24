// Shared base for the hands-on mini-games (rhythm, torque, walk-to-answer, sweeping, wiring). Each is a pure,
// deterministic simulation like every other job; what they have in common is a list of simple solid shapes the
// renderer draws (`props`), the player and bystanders, a camera, and the text for the heads-up display.
import { DT, type JobInput, type JobResult, type JobSim } from './sim';

export interface Prop {
  k: 'box' | 'ball' | 'cyl';
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  color: number;
  rot?: number;
  unlit?: boolean;
  alpha?: number;
}
export interface Person {
  x: number;
  y: number;
  yaw: number;
  color: number;
  pose: 'stand' | 'sit' | 'lie';
  z?: number;
}
export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export interface MiniState {
  mini: true;
  kind: string;
  time: number;
  limit: number;
  mistakes: number;
  events: string[];
  lastMistake: number;
  room: Rect & { floor: number; wall: number; tile?: number };
  props: Prop[];
  /** the player (null when the game is drawn without an avatar) */
  me: Person | null;
  npcs: Person[];
  cam: { eye: [number, number, number]; at: [number, number, number] };
  top: string;
  brief: string;
  help: string;
  center?: string;
  wait: string;
  done: string;
  again: string;
  statLabels: Record<string, string>;
}

export const box = (x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number, o: Partial<Prop> = {}): Prop => ({ k: 'box', x, y, z, sx, sy, sz, color, ...o });
export const ball = (x: number, y: number, z: number, r: number, color: number, o: Partial<Prop> = {}): Prop => ({ k: 'ball', x, y, z, sx: r * 2, sy: r * 2, sz: r * 2, color, ...o });
export const cyl = (x: number, y: number, z: number, r: number, h: number, color: number, o: Partial<Prop> = {}): Prop => ({ k: 'cyl', x, y, z, sx: r * 2, sy: r * 2, sz: h, color, ...o });

export const wrapAngle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export interface WalkBody {
  x: number;
  y: number;
  yaw: number;
  v: number;
}
/** Walk like in the counter jobs, with solid rectangles and the room walls. */
export function walkBody(b: WalkBody, inp: JobInput, speed: number, room: Rect, solids: ReadonlyArray<Rect>, r = 0.35): void {
  const want = inp.fwd * (inp.fwd < 0 ? speed * 0.6 : speed);
  if (b.v < want) b.v = Math.min(want, b.v + 14 * DT);
  else if (b.v > want) b.v = Math.max(want, b.v - 14 * DT);
  b.yaw = wrapAngle(b.yaw + inp.turn * 3.0 * DT);
  const nx = b.x + Math.cos(b.yaw) * b.v * DT;
  const ny = b.y + Math.sin(b.yaw) * b.v * DT;
  const hit = (x: number, y: number) => x < room.x0 + r || x > room.x1 - r || y < room.y0 + r || y > room.y1 - r || solids.some((q) => x > q.x0 - r && x < q.x1 + r && y > q.y0 - r && y < q.y1 + r);
  if (!hit(nx, b.y)) b.x = nx;
  if (!hit(b.x, ny)) b.y = ny;
}

/** Base class: the clock, the mistakes list and the plumbing the renderer needs. */
export abstract class MiniSim implements JobSim<MiniState> {
  tick = 0;
  time = 0;
  protected finished = false;
  mistakes = 0;
  events: string[] = [];
  lastMistake = -99;
  limit: number;
  constructor(readonly id: string, limit: number) {
    this.limit = limit;
  }
  get done(): boolean {
    return this.finished;
  }
  protected finish(): void {
    this.finished = true;
  }
  step(inp: JobInput): void {
    if (this.finished) return;
    this.tick++;
    this.time += DT;
    this.update(inp);
    if (this.time >= this.limit) this.finished = true;
  }
  protected note(text: string, bad = false): void {
    this.events.push(text);
    if (this.events.length > 6) this.events.shift();
    if (bad) {
      this.mistakes++;
      this.lastMistake = this.time;
    }
  }
  protected abstract update(inp: JobInput): void;
  abstract result(): JobResult;
  abstract state(): MiniState;
  protected base(): Pick<MiniState, 'mini' | 'time' | 'limit' | 'mistakes' | 'events' | 'lastMistake'> {
    return { mini: true, time: this.time, limit: this.limit, mistakes: this.mistakes, events: this.events, lastMistake: this.lastMistake };
  }
}

/** Edge detector for the keys of a mini-game. */
export class Edges {
  private prev: Record<string, boolean> = {};
  /** true on the tick the key goes down */
  down(name: string, now: boolean): boolean {
    const r = now && !this.prev[name];
    this.prev[name] = now;
    return r;
  }
  /** true on the tick the key comes up */
  up(name: string, now: boolean): boolean {
    const r = !now && !!this.prev[name];
    this.prev[name] = now;
    return r;
  }
}

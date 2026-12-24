// Shared pieces of every job: a fixed-step, pure simulation (no DOM, no clock, no Math.random), the compact input
// recording the player's game sends to the server, and the rules for turning a finished run into money.
//
// A job is real gameplay: you drive the machine, the physics decide what happens. The server never trusts a score
// from the client. It replays the recorded inputs through the same simulation and pays from its own result.

export const DT = 1 / 60;

/** What the player is doing this tick. Every channel is -1, 0 or +1 (keyboard), which keeps recordings tiny. */
export interface JobInput {
  fwd: number;
  turn: number;
  lift: number;
  tilt: number;
  act: number;
}
export const NO_INPUT: Readonly<JobInput> = { fwd: 0, turn: 0, lift: 0, tilt: 0, act: 0 };

const trit = (v: number): number => (v > 0.3 ? 2 : v < -0.3 ? 0 : 1);
const unTrit = (t: number): number => t - 1;

/** Five channels in one byte (3^5 = 243 values). */
export function packInput(i: JobInput): number {
  return trit(i.fwd) + 3 * (trit(i.turn) + 3 * (trit(i.lift) + 3 * (trit(i.tilt) + 3 * trit(i.act))));
}
export function unpackInput(b: number): JobInput {
  let v = Math.max(0, Math.min(242, Math.floor(b) || 0));
  const fwd = unTrit(v % 3);
  v = Math.floor(v / 3);
  const turn = unTrit(v % 3);
  v = Math.floor(v / 3);
  const lift = unTrit(v % 3);
  v = Math.floor(v / 3);
  const tilt = unTrit(v % 3);
  v = Math.floor(v / 3);
  return { fwd, turn, lift, tilt, act: unTrit(v % 3) };
}

/** Run-length encoding of the per-tick bytes: [byte, count, byte, count, ...]. A whole shift is a few hundred numbers. */
export function encodeRuns(bytes: ReadonlyArray<number>): number[] {
  const out: number[] = [];
  for (const b of bytes) {
    if (out.length && out[out.length - 2] === b && out[out.length - 1] < 65535) out[out.length - 1]++;
    else out.push(b, 1);
  }
  return out;
}
export function decodeRuns(runs: unknown, maxTicks: number): number[] | null {
  if (!Array.isArray(runs) || runs.length % 2 || runs.length > 20000) return null;
  const out: number[] = [];
  for (let i = 0; i < runs.length; i += 2) {
    const b = runs[i];
    const n = runs[i + 1];
    if (!Number.isInteger(b) || b < 0 || b > 242 || !Number.isInteger(n) || n < 1 || n > 65535) return null;
    if (out.length + n > maxTicks) return null;
    for (let k = 0; k < n; k++) out.push(b);
  }
  return out;
}

/** Deterministic random numbers. */
export function rng(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface JobResult {
  /** What the run was worth in points (the rules of each job decide). */
  score: number;
  /** Money earned before the career level multiplier. */
  pay: number;
  /** Things that went well and badly, for the debrief. */
  stats: Record<string, number>;
  /** Did the player finish the objective (not just run out the clock)? */
  complete: boolean;
}

/** One playable job. `step` advances exactly 1/60 s. */
export interface JobSim<S = unknown> {
  readonly id: string;
  readonly limit: number; // seconds
  step(inp: JobInput): void;
  readonly done: boolean;
  readonly tick: number;
  result(): JobResult;
  /** For the renderer. */
  state(): S;
}

export type JobFactory = (seed: number) => JobSim;
const registry = new Map<string, JobFactory>();
export function registerJob(id: string, f: JobFactory): void {
  registry.set(id, f);
}
export const jobFactory = (id: string): JobFactory | undefined => registry.get(id);

/** A job can offer several different tasks. The server hands out a seed whose remainder picks the task, so the replay
 *  runs the same one. */
export interface JobVariant {
  name: string;
  blurb: string;
  keys: string;
  make: JobFactory;
}
const variants = new Map<string, JobVariant[]>();
export function registerVariants(id: string, list: JobVariant[]): void {
  variants.set(id, list);
  registry.set(id, (seed) => list[(seed >>> 0) % list.length].make(Math.floor((seed >>> 0) / list.length)));
}
export const jobVariants = (id: string): ReadonlyArray<JobVariant> => variants.get(id) ?? [];
/** Which task a seed runs. */
export const variantOf = (id: string, seed: number): number => {
  const n = variants.get(id)?.length ?? 0;
  return n ? (seed >>> 0) % n : 0;
};
/** A seed from a random number (0..1) that runs the chosen task (or a random one when `variant` is not given). */
export function seedForVariant(id: string, rand01: number, variant?: number): number {
  const n = variants.get(id)?.length ?? 0;
  const raw = Math.floor(rand01 * 0x7ffffff0);
  if (!n) return raw;
  const v = typeof variant === 'number' && Number.isInteger(variant) && variant >= 0 && variant < n ? variant : raw % n;
  return Math.floor(raw / n) * n + v;
}
export function createJob(id: string, seed: number): JobSim | null {
  const f = registry.get(id);
  return f ? f(seed >>> 0) : null;
}
export function jobIds(): string[] {
  return [...registry.keys()];
}

/** Replay a recording on a fresh sim: what the server does with a finished run. */
export function replay(id: string, seed: number, runs: unknown): { result: JobResult; ticks: number } | null {
  const sim = createJob(id, seed);
  if (!sim) return null;
  const bytes = decodeRuns(runs, Math.ceil(sim.limit * 60) + 60);
  if (!bytes) return null;
  for (const b of bytes) {
    if (sim.done) break;
    sim.step(unpackInput(b));
  }
  // A recording that stops early leaves the shift unfinished: the clock runs out with no one at the controls.
  while (!sim.done) sim.step(NO_INPUT);
  return { result: sim.result(), ticks: Math.min(bytes.length, sim.tick) };
}

/** Records the inputs of a run in progress. */
export class Recorder {
  readonly bytes: number[] = [];
  push(i: JobInput): void {
    this.bytes.push(packInput(i));
  }
  runs(): number[] {
    return encodeRuns(this.bytes);
  }
}

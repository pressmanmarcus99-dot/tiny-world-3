// What shop goods are for. Food and drink fill you up; the rest has a real job to do in the game:
//   fuel   - tops up the car you drive      repair - brings its condition back up
//   focus  - for 3 game hours you tire and get hungry half as fast
//   cosy   - for 3 game hours a bed rests you 60% faster
//   charm  - for 3 game hours every mood boost is half as big again
//   resale - a keepsake that keeps its value: sell it back at 70%
// Timed effects ("buffs") run on real time (a game hour is one real minute), so 3 game hours is 3 real minutes.
export type Fx = 'fuel' | 'repair' | 'focus' | 'cosy' | 'charm';
export const FX_IDS: readonly Fx[] = ['fuel', 'repair', 'focus', 'cosy', 'charm'];
export const BUFF_MS = 3 * 60_000;
export const RESALE = 0.7;

export const FX_INFO: Record<Fx, { label: string; blurb: string; timed: boolean }> = {
  fuel: { label: 'Fuel can', blurb: 'fills a third of your car\'s tank', timed: false },
  repair: { label: 'Repair kit', blurb: 'restores 30 points of your car\'s condition', timed: false },
  focus: { label: 'Focus', blurb: 'tire and hunger half as fast for 3 game hours', timed: true },
  cosy: { label: 'Cosy', blurb: 'beds rest you 60% faster for 3 game hours', timed: true },
  charm: { label: 'Charm', blurb: 'mood boosts 50% bigger for 3 game hours', timed: true },
};

export const isFx = (v: unknown): v is Fx => typeof v === 'string' && (FX_IDS as readonly string[]).includes(v);

export type Buffs = Partial<Record<Fx, number>>;
export function cleanBuffs(v: unknown, now: number): Buffs {
  const out: Buffs = {};
  if (!v || typeof v !== 'object') return out;
  for (const [k, u] of Object.entries(v as Record<string, unknown>)) if (isFx(k) && FX_INFO[k].timed && Number.isFinite(u) && Number(u) > now && Number(u) < now + BUFF_MS * 4) out[k] = Number(u);
  return out;
}
export const buffLeft = (b: Buffs, fx: Fx, now: number): number => Math.max(0, (b[fx] ?? 0) - now);
/** Start (or extend, up to 12 game hours) a timed effect. */
export function addBuff(b: Buffs, fx: Fx, now: number): void {
  b[fx] = Math.min(now + BUFF_MS * 4, Math.max(now, b[fx] ?? 0) + BUFF_MS);
}
/** Game minutes left, for display. */
export const buffMinutes = (ms: number): number => Math.ceil(ms / 1000);

/** Multipliers while effects run. */
export const drainFactor = (b: Buffs, now: number): number => (buffLeft(b, 'focus', now) > 0 ? 0.5 : 1);
export const sleepBonus = (b: Buffs, now: number): number => (buffLeft(b, 'cosy', now) > 0 ? 0.6 : 0);
export const moodFactor = (b: Buffs, now: number): number => (buffLeft(b, 'charm', now) > 0 ? 1.5 : 1);

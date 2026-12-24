// Shift schedules and qualifications. Pure data and rules, shared by the client (what the foreman's board shows) and the server
// (what it enforces and pays).
//
// - Every workplace runs its shifts in set hours of the game clock (one real minute is one game hour). Start a shift while the
//   workplace is on shift and you are paid the shift premium; outside those hours the foreman still lets you work, but without it.
// - The dangerous jobs need training: you can only start them once you hold a rung on the ladder of a job that teaches the skills.
import { hourAt } from '../watch/gameClock';

export const SHIFT_BONUS = 1.25;

/** [start, end) in game hours; if end < start the window runs past midnight. */
const WINDOWS: Record<string, [number, number]> = {
  forklift: [6, 18],
  crane: [7, 17],
  mower: [7, 15],
  flight: [5, 23],
  baggage: [4, 20],
  kitchen: [11, 23],
  delivery: [11, 22],
  supermarket: [7, 22],
  hotel: [6, 24],
  hospital: [0, 24],
  fire: [0, 24],
  police: [18, 6],
  waste: [5, 13],
  transit: [5, 24],
  media: [9, 19],
  entertainment: [17, 2],
  fishing: [4, 12],
  farming: [5, 14],
};
const DEFAULT_WINDOW: [number, number] = [8, 20];

export const windowOf = (job: string): [number, number] => WINDOWS[job] ?? DEFAULT_WINDOW;

export function onShift(job: string, hour: number): boolean {
  const [a, b] = windowOf(job);
  const h = ((hour % 24) + 24) % 24;
  if (a === b) return true;
  return a < b ? h >= a && h < b : h >= a || h < b;
}

const hh = (n: number): string => `${String(Math.floor(n % 24)).padStart(2, '0')}:00`;
/** "On shift until 18:00 (+25%)" / "Shift runs 06:00-18:00; next starts 06:00". */
export function shiftLine(job: string, hour: number): string {
  const [a, b] = windowOf(job);
  if (a === 0 && b === 24) return `Open round the clock: always on shift (+${Math.round((SHIFT_BONUS - 1) * 100)}% shift premium)`;
  const win = `${hh(a)}-${hh(b)}`;
  return onShift(job, hour) ? `On shift now (${win}): +${Math.round((SHIFT_BONUS - 1) * 100)}% shift premium` : `Off shift (${win}); starts at ${hh(a)}: no shift premium until then`;
}
export const shiftMultiplier = (job: string, hour: number): number => (onShift(job, hour) ? SHIFT_BONUS : 1);
export const hourNow = (ms: number): number => hourAt(ms);

/** What you must already be, to be allowed to start a job: a rung (1 trainee ... 4 supervisor) at a job that teaches it. */
export const QUALS: Record<string, { job: string; level: number; why: string }> = {
  crane: { job: 'forklift', level: 2, why: 'Crane operators learn the yard on a forklift first' },
  flight: { job: 'baggage', level: 2, why: 'Captains start on the ramp: know the airfield before you fly it' },
};

/** Returns a reason, or null if you may start. `levelOf` gives your rung at a job. */
export function qualError(job: string, levelOf: (job: string) => number, titleOf: (job: string) => string, rungName: (lv: number) => string): string | null {
  const q = QUALS[job];
  if (!q || levelOf(q.job) >= q.level) return null;
  return `Qualification needed: ${rungName(q.level)} at ${titleOf(q.job)}. ${q.why}.`;
}

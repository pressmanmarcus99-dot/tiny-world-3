// The town's clock. One real minute is one game hour, so a whole day takes 24 real minutes and everybody (and the server's
// restaurants, the news, the delivery couriers) agree on the hour because it only depends on the wall clock.
export const DAY_MS = 24 * 60_000;
/** Game hour 0..24 at a wall-clock time. */
export const hourAt = (nowMs: number): number => (((nowMs % DAY_MS) + DAY_MS) % DAY_MS) / 60_000;
/** Which game day (counting from the epoch). */
export const dayAt = (nowMs: number): number => Math.floor(nowMs / DAY_MS);
/** Real milliseconds until the game clock next shows `hour`. */
export const msUntilHour = (nowMs: number, hour: number): number => {
  let d = (hour - hourAt(nowMs)) * 60_000;
  if (d < 0) d += DAY_MS;
  return d;
};
export function clockText(hour: number): string {
  const h = Math.floor(hour) % 24;
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  const ap = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${ap}`;
}
export type DayPart = 'morning' | 'midday' | 'afternoon' | 'evening' | 'night';
export function dayPart(hour: number): DayPart {
  if (hour >= 5 && hour < 11) return 'morning';
  if (hour >= 11 && hour < 14.5) return 'midday';
  if (hour >= 14.5 && hour < 17.5) return 'afternoon';
  if (hour >= 17.5 && hour < 22) return 'evening';
  return 'night';
}

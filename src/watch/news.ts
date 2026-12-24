// The TV news channel. What is on depends on the game hour (morning report, midday, evening, late), and every story is built from
// what is really happening in the world right now: stock movers, the busiest restaurant, the race on the track, the weather, how many
// people are online. Pure: give it the facts, get the bulletin back.
import { clockText, dayAt, hourAt } from './gameClock';

export interface NewsFacts {
  nowMs: number;
  movers: Array<{ name: string; pct: number }>;
  busiest: { name: string; pct: number } | null;
  quietest: { name: string; pct: number } | null;
  races: Array<{ title: string; phase: string }>;
  online: number;
}
export interface Show {
  id: 'morning' | 'midday' | 'evening' | 'late' | 'overnight';
  title: string;
  anchors: [string, string];
}
export const SHOWS: Show[] = [
  { id: 'morning', title: 'Morning Report', anchors: ['Dana Reyes', 'Kofi Mensah'] },
  { id: 'midday', title: 'Midday Live', anchors: ['Priya Shah', 'Tom Lindqvist'] },
  { id: 'evening', title: 'Evening News', anchors: ['Marcus Bell', 'Ines Duarte'] },
  { id: 'late', title: 'Late Edition', anchors: ['Ines Duarte', 'Kofi Mensah'] },
  { id: 'overnight', title: 'Overnight Loop', anchors: ['Automated desk', 'Automated desk'] },
];

/** Which show is on at a game hour. */
export function showAt(hour: number): Show {
  const h = ((hour % 24) + 24) % 24;
  const id = h >= 5 && h < 9 ? 'morning' : h >= 11 && h < 14 ? 'midday' : h >= 17 && h < 20 ? 'evening' : h >= 22 || h < 2 ? 'late' : 'overnight';
  return SHOWS.find((s) => s.id === id)!;
}

const SKY = ['clear skies', 'light cloud', 'overcast', 'a passing shower', 'heavy rain', 'fog', 'bright sun', 'a strong breeze'];
const hashN = (a: number, b: number): number => {
  let h = (Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};
/** Weather is the same for everyone: it changes every three game hours. */
export function weatherAt(nowMs: number): { sky: string; temp: number } {
  const h = hourAt(nowMs);
  const block = Math.floor(h / 3);
  const d = dayAt(nowMs);
  const sky = SKY[Math.floor(hashN(d, block) * SKY.length)];
  const base = 9 + hashN(d, 99) * 12; // the day's mean
  const temp = Math.round(base + 5 * Math.sin(((h - 9) / 24) * Math.PI * 2) - (sky === 'heavy rain' ? 3 : 0));
  return { sky, temp };
}

const pct = (n: number): string => `${n >= 0 ? 'up' : 'down'} ${Math.abs(n).toFixed(1)}%`;

export interface Story {
  tag: string;
  headline: string;
  /** What the anchor says. */
  text: string;
}
/** All stories for this moment (varies with the show). */
export function stories(f: NewsFacts): Story[] {
  const show = showAt(hourAt(f.nowMs));
  const w = weatherAt(f.nowMs);
  const out: Story[] = [];
  const t = clockText(hourAt(f.nowMs));
  const top = f.movers[0];
  if (top) out.push({ tag: 'MARKETS', headline: `${top.name} ${pct(top.pct)}`, text: `On the markets, ${top.name} is ${pct(top.pct)} over the last stretch of trading${f.movers[1] ? `, with ${f.movers[1].name} ${pct(f.movers[1].pct)}` : ''}.` });
  out.push({ tag: 'WEATHER', headline: `${w.temp}°C, ${w.sky}`, text: `It is ${t}. We are looking at ${w.sky} and ${w.temp} degrees across the city.` });
  if (f.busiest) out.push({ tag: 'CITY', headline: `${f.busiest.name} packed (${Math.round(f.busiest.pct * 100)}% full)`, text: `Around town, ${f.busiest.name} is the busiest spot right now at about ${Math.round(f.busiest.pct * 100)} percent of its tables.` });
  if (f.quietest && (show.id === 'morning' || show.id === 'late')) out.push({ tag: 'CITY', headline: `${f.quietest.name} has tables free`, text: `If you want a quiet meal, ${f.quietest.name} has plenty of room.` });
  const race = f.races[0];
  if (race) out.push({ tag: 'SPORT', headline: `${race.title}: ${race.phase}`, text: `In sport, the ${race.title} is ${race.phase.toLowerCase()}. Flip to the race channels to follow it.` });
  out.push({ tag: 'PEOPLE', headline: `${f.online} ${f.online === 1 ? 'person' : 'people'} near you`, text: `${f.online} ${f.online === 1 ? 'resident is' : 'residents are'} online in the city this ${show.id === 'late' || show.id === 'overnight' ? 'late hour' : 'hour'}.` });
  if (show.id === 'morning') out.push({ tag: 'TRAVEL', headline: 'Rush hour on the main roads', text: 'Commuters, expect busy roads and full buses until nine.' });
  if (show.id === 'midday') out.push({ tag: 'FOOD', headline: 'Lunch rush at the diners', text: 'Lunch queues are building. Delivery apps are showing longer waits.' });
  if (show.id === 'evening') out.push({ tag: 'FOOD', headline: 'Dinner bookings filling', text: 'Sit-down restaurants are taking reservations for tonight. Book early.' });
  if (show.id === 'late') out.push({ tag: 'LATE', headline: 'Most shops are closed', text: 'Most shops have closed for the night. Delivery and the all-night places are still open.' });
  return out;
}

/** What is being said at `tSec` seconds into the show: the story, and who is saying it. */
export function onAir(f: NewsFacts, tSec: number): { show: Show; story: Story; anchor: string; ticker: string; idx: number } {
  const show = showAt(hourAt(f.nowMs));
  const list = stories(f);
  const idx = Math.floor(tSec / 9) % list.length;
  return { show, story: list[idx], anchor: show.anchors[idx % 2], ticker: list.map((s) => `${s.tag}: ${s.headline}`).join('   •   '), idx };
}

// Panels for travelling: the station, the ferry terminal and the airport in Harborview, and the hub you see in any other city.
// Plain data in and out like motorPanels.ts, so the tests can press the buttons.
import { CITIES, CONTINENTS, HOME_CITY, MODE_INFO, TIERS, cityOf, continentOf, countryOf, km, modesBetween, quote, type City, type Mode } from './geo';
import { HOTELS, accessError, actPrice, atHome, buyPass, commuteModes, depart, doneToday, fareFor, hotelPrice, inTransit, markDone, moveFee, moveHere, passFor, passPrice, progress, rentOf, type TravelData } from './travel';
import type { Wallet } from './save';
import { jobInfo } from '../jobs/catalog';

export interface TravelCtx {
  w: Wallet;
  now: number;
  /** Which part of the world the destination list shows ('near' or a continent id), and which page of it. */
  region?: string;
  n?: number;
}
export interface TPanel {
  id: string;
  title: string;
  lines: string[];
  buttons: Array<{ id: string; label: string; cls?: 'go' | 'warn'; disabled?: boolean }>;
}
export interface TResult {
  toast: string;
  /** The journey started: the caller should switch to the travel view. */
  departed?: boolean;
  /** Show this page of the away hub next. */
  page?: 'hub' | 'travel';
  /** The destination list changed: show the same panel again. */
  list?: { region?: string; n?: number };
}
const fmt = (n: number): string => `$${Math.floor(n).toLocaleString('en-US')}`;
const hrs = (h: number): string => (h < 1 ? `${Math.round(h * 60)} min` : `${h.toFixed(1)} h`);
const tr = (w: Wallet): TravelData => w.data.travel;
const status = (w: Wallet): string => `Balance ${fmt(w.money)}  ·  Fullness ${Math.round(w.data.hunger)}%  ·  Energy ${Math.round(w.data.energy)}%`;
const name = (c: City): string => `${c.name}, ${countryOf(c).name}`;

const PAGE = 10;
/** Destination buttons: a row of regions, then the cities of the chosen region (nearest first, open ones before locked), ten at a time. */
function routeButtons(ctx: TravelCtx, only?: Mode): TPanel['buttons'] {
  const t = tr(ctx.w);
  const here = cityOf(t.where) as City;
  const region = ctx.region ?? 'near';
  const n = ctx.n ?? 0;
  const out: TPanel['buttons'] = [{ id: 'reg:near', label: `${region === 'near' ? '◉' : '○'} Nearest` }];
  for (const k of CONTINENTS) out.push({ id: `reg:${k.id}`, label: `${region === k.id ? '◉' : '○'} ${k.name}` });
  const rows: Array<{ c: City; mode: Mode; lock: string | null }> = [];
  for (const c of CITIES) {
    if (c.id === t.where || (region !== 'near' && continentOf(c) !== region)) continue;
    for (const m of modesBetween(t.where, c.id)) {
      if (only && m !== only) continue;
      rows.push({ c, mode: m, lock: accessError(t, c) });
    }
  }
  rows.sort((a, b) => (a.lock ? 1 : 0) - (b.lock ? 1 : 0) || km(here, a.c) - km(here, b.c) || a.mode.localeCompare(b.mode));
  for (const r of rows.slice(n * PAGE, (n + 1) * PAGE)) {
    const f = fareFor(t, t.where, r.c.id, r.mode, ctx.now);
    if (!f) continue;
    const head = `${MODE_INFO[r.mode].icon} ${r.c.name}, ${countryOf(r.c).name}  ·  ${TIERS[r.c.tier].name}`;
    out.push(r.lock ? { id: `locked:${r.c.id}`, label: `🔒 ${head}  ·  ${r.lock}`, disabled: true } : { id: `go:${r.c.id}:${r.mode}`, label: `${head}  ·  ${quote(t.where, r.c.id, r.mode)?.km} km  ·  ${hrs(f.hours)}  ·  ${f.pass ? 'PASS' : fmt(f.fare)}`, cls: 'go', disabled: ctx.w.money < f.fare });
  }
  if (n > 0) out.push({ id: `pg:${n - 1}`, label: '◀ Earlier in the list' });
  if ((n + 1) * PAGE < rows.length) out.push({ id: `pg:${n + 1}`, label: `More… (${rows.length - (n + 1) * PAGE} further)` });
  return out;
}

/** A station, ferry terminal or airport in Harborview. */
export function transitPanel(arch: string, title: string, ctx: TravelCtx): TPanel {
  const mode: Mode = arch === 'train' ? 'train' : arch === 'boat' ? 'boat' : 'plane';
  const t = tr(ctx.w);
  const lines = [mode === 'train' ? 'Trains run to every city on this continent. A commute pass makes the same route cheap for two weeks.' : mode === 'boat' ? 'Ferries link the ports. Slow, cheap and scenic.' : 'Flights go to any airport in the world. Quick, but you pay for it and check in takes a while.', status(ctx.w)];
  if (t.pass) lines.push(`Your pass: ${cityOf(t.pass.a)?.name} ⇄ ${cityOf(t.pass.b)?.name} (${MODE_INFO[t.pass.mode].name}), ${t.pass.trips} trips left${ctx.now > t.pass.until ? ', expired' : ''}`);
  lines.push('Journeys take game hours: one real minute is one game hour, and you can leave the game running while you travel.');
  const passes: TPanel['buttons'] = mode === 'train' ? CITIES.filter((c) => c.id !== HOME_CITY && modesBetween(HOME_CITY, c.id).includes('train') && !accessError(t, c)).sort((a, b) => km(cityOf(HOME_CITY) as City, a) - km(cityOf(HOME_CITY) as City, b)).slice(0, 5).map((c) => ({ id: `pass:${c.id}:train`, label: `🎫 COMMUTE PASS  ·  ${c.name} ⇄ Harborview  ·  12 trips, 14 days  ·  ${fmt(passPrice(HOME_CITY, c.id, 'train') ?? 0)}`, disabled: ctx.w.money < (passPrice(HOME_CITY, c.id, 'train') ?? 0) })) : [];
  return { id: `travel:${arch}`, title: title.toUpperCase(), lines, buttons: [...routeButtons(ctx, mode), ...passes, { id: 'close', label: 'Leave' }] };
}

/** The hub for the city you are in (not Harborview), or the journey screen. */
export function awayPanel(ctx: TravelCtx, page: 'hub' | 'travel' = 'hub'): TPanel {
  const { w, now } = ctx;
  const t = tr(w);
  if (t.trip) {
    const from = cityOf(t.trip.from) as City;
    const to = cityOf(t.trip.to) as City;
    const left = Math.max(0, (t.trip.arrive - now) / 60_000);
    const pct = Math.round(progress(t, now) * 100);
    return { id: 'travel:transit', title: `${MODE_INFO[t.trip.mode].icon} ${MODE_INFO[t.trip.mode].name.toUpperCase()}  ·  ${from.name} → ${to.name}`, lines: [`${'█'.repeat(Math.floor(pct / 5))}${'░'.repeat(20 - Math.floor(pct / 5))}  ${pct}%`, `Arriving in ${hrs(left)} of game time. Your needs keep ticking: eat and rest when you get there.`, status(w)], buttons: [] };
  }
  const c = cityOf(t.where) as City;
  if (page === 'travel') return { id: 'travel:travel', title: `TRAVEL FROM ${c.name.toUpperCase()}`, lines: [status(w), 'Pick a destination and how to get there.'], buttons: [...routeButtons(ctx), { id: 'page:hub', label: 'Back' }] };
  const lives = t.livesIn === c.id;
  const buttons: TPanel['buttons'] = [];
  for (const h of HOTELS) buttons.push({ id: `night:${h.id}`, label: `STAY A NIGHT  ·  ${h.name}  ·  ${fmt(hotelPrice(c.id, h.id))}  ·  rest and a mood lift${doneToday(t, `${c.id}:night`, now) ? '  (done today)' : ''}`, disabled: w.money < hotelPrice(c.id, h.id) || doneToday(t, `${c.id}:night`, now) });
  for (const a of c.acts) buttons.push({ id: `act:${a.id}`, label: `${a.name}  ·  ${fmt(actPrice(c.id, a.price))}${doneToday(t, `${c.id}:${a.id}`, now) ? '  (done today)' : ''}`, disabled: w.money < actPrice(c.id, a.price) || doneToday(t, `${c.id}:${a.id}`, now) });
  if (lives) buttons.push({ id: 'sleep', label: 'SLEEP AT YOUR FLAT  ·  free (your rent covers it)', disabled: doneToday(t, `${c.id}:home`, now) });
  else buttons.push({ id: 'move', label: `MOVE HERE  ·  ${fmt(moveFee(c.id))} one-off, then ${fmt(rentOf(c.id))} rent per game day`, cls: 'warn', disabled: w.money < moveFee(c.id) || commuteModes(c.id).length === 0 });
  if (lives && t.livesIn !== HOME_CITY) {
    const m = commuteModes(c.id)[0];
    if (m) {
      const f = fareFor(t, c.id, HOME_CITY, m, now);
      buttons.push({ id: `go:${HOME_CITY}:${m}`, label: `COMMUTE TO HARBORVIEW (work)  ·  ${MODE_INFO[m].icon} ${hrs(f?.hours ?? 0)}  ·  ${f?.pass ? 'PASS' : fmt(f?.fare ?? 0)}`, cls: 'go', disabled: w.money < (f?.fare ?? 0) });
    }
  }
  const back = commuteModes(c.id).sort((a, b) => (quote(c.id, HOME_CITY, a)?.fare ?? 0) - (quote(c.id, HOME_CITY, b)?.fare ?? 0))[0];
  if (back && !(lives && t.livesIn !== HOME_CITY)) buttons.push({ id: `go:${HOME_CITY}:${back}`, label: `GO BACK TO HARBORVIEW  ·  ${MODE_INFO[back].icon} ${fmt(quote(c.id, HOME_CITY, back)?.fare ?? 0)}`, cls: 'go' });
  if (passFor(t, c.id, HOME_CITY, 'train', now) === null && c.id !== HOME_CITY && modesBetween(c.id, HOME_CITY).includes('train')) buttons.push({ id: `pass:${c.id}:train`, label: `🎫 COMMUTE PASS to Harborview  ·  12 trips, 14 days  ·  ${fmt(passPrice(c.id, HOME_CITY, 'train') ?? 0)}`, disabled: w.money < (passPrice(c.id, HOME_CITY, 'train') ?? 0) });
  buttons.push({ id: 'page:travel', label: 'TRAVEL ELSEWHERE…' });
  return { id: 'travel:hub', title: `${name(c).toUpperCase()}`, lines: [c.blurb, status(w), `You live in ${cityOf(t.livesIn)?.name}.${t.pass ? `  Pass: ${cityOf(t.pass.a)?.name} ⇄ ${cityOf(t.pass.b)?.name}, ${t.pass.trips} trips` : ''}`, `Been to ${t.visited.length} of ${CITIES.length} cities  ·  ${t.nights} nights away`], buttons };
}

const BOARD: Record<City['look'], string[]> = {
  harbor: ['baggage', 'fishing', 'forklift'],
  mountain: ['farming', 'mower', 'fire'],
  desert: ['farming', 'waste', 'transit'],
  snow: ['fire', 'police', 'transit'],
  tropic: ['hotel', 'entertainment', 'fishing'],
  plain: ['supermarket', 'school', 'hospital'],
};
/** The jobs on offer in a city: three local trades, and more specialised work in the richer places. */
export const boardJobs = (c: City): string[] => [...BOARD[c.look], ...(c.tier >= 3 ? ['media'] : []), ...(c.tier >= 4 ? ['flight'] : [])];

/** The jobs board in a city plaza. */
export function jobsPanel(ctx: TravelCtx): TPanel {
  const c = cityOf(ctx.w.data.travel.where) as City;
  const mul = TIERS[c.tier].pay;
  return {
    id: 'travel:jobs',
    title: `${c.name.toUpperCase()}  ·  JOBS BOARD`,
    lines: [`A ${TIERS[c.tier].name.toLowerCase()}: shifts here pay ${mul.toFixed(2)}× Harborview's rate${mul > 1 ? '' : ' (less than at home)'}. Your rank and qualifications come with you; the shift windows are the same.`, status(ctx.w)],
    buttons: [...boardJobs(c).map((j) => ({ id: `start:${j}`, label: `WORK A SHIFT  ·  ${jobInfo(j)?.title ?? j}  ·  ${jobInfo(j)?.industry ?? ''}`, cls: 'go' as const })), { id: 'close', label: 'Leave' }],
  };
}

export function travelAction(id: string, ctx: TravelCtx): TResult {
  const { w, now } = ctx;
  const t = tr(w);
  if (id.startsWith('reg:')) return { toast: '', list: { region: id.slice(4), n: 0 } };
  if (id.startsWith('pg:')) return { toast: '', list: { n: Number(id.slice(3)) || 0 } };
  if (id.startsWith('page:')) return { toast: '', page: id.slice(5) as 'hub' | 'travel' };
  if (id.startsWith('go:')) {
    const [, to, mode] = id.split(':');
    const f = fareFor(t, t.where, to, mode as Mode, now);
    if (!f) return { toast: 'No such route.' };
    if (w.money < f.fare) return { toast: 'You cannot afford the fare.' };
    const d = depart(t, to, mode as Mode, now);
    if (d.err) return { toast: d.err };
    if (d.fare) w.spend(d.fare);
    w.save();
    return { toast: `${MODE_INFO[mode as Mode].icon} Off to ${cityOf(to)?.name}${d.fare ? ` (${fmt(d.fare)})` : ' on your pass'}.`, departed: true };
  }
  if (id.startsWith('pass:')) {
    const [, other, mode] = id.split(':');
    const a = t.where === HOME_CITY ? HOME_CITY : t.where;
    const b = t.where === HOME_CITY ? other : HOME_CITY;
    const price = passPrice(a, b, mode as Mode);
    if (price === null) return { toast: 'No such route.' };
    if (!w.spend(price)) return { toast: 'You cannot afford that.' };
    buyPass(t, a, b, mode as Mode, now);
    w.save();
    return { toast: `Commute pass bought for ${fmt(price)}: 12 trips in 14 days.` };
  }
  if (inTransit(t) || atHome(t)) return { toast: '' };
  const c = cityOf(t.where) as City;
  if (id.startsWith('night:')) {
    const h = HOTELS.find((x) => x.id === id.slice(6));
    if (!h || doneToday(t, `${c.id}:night`, now)) return { toast: '' };
    const price = hotelPrice(c.id, h.id);
    if (!w.spend(price)) return { toast: 'You cannot afford that.' };
    markDone(t, `${c.id}:night`, now);
    t.nights++;
    w.boost(h.mood, 0, 100);
    return { toast: `A night at the ${h.name.toLowerCase()}: rested, and a holiday mood.` };
  }
  if (id.startsWith('act:')) {
    const a = c.acts.find((x) => x.id === id.slice(4));
    if (!a || doneToday(t, `${c.id}:${a.id}`, now)) return { toast: '' };
    const price = actPrice(c.id, a.price);
    if (!w.spend(price)) return { toast: 'You cannot afford that.' };
    markDone(t, `${c.id}:${a.id}`, now);
    w.boost(a.mood, a.fill, a.energy);
    return { toast: `${a.name}: lovely.` };
  }
  if (id === 'sleep') {
    if (doneToday(t, `${c.id}:home`, now)) return { toast: '' };
    markDone(t, `${c.id}:home`, now);
    w.boost(2, 0, 100);
    return { toast: 'You sleep well in your own bed.' };
  }
  if (id === 'move') {
    const m = moveHere(t, now);
    if (m.err) return { toast: m.err };
    if (!w.spend(m.fee)) {
      t.livesIn = HOME_CITY;
      return { toast: 'You cannot afford the move.' };
    }
    w.save();
    return { toast: `You live in ${c.name} now. Rent is ${fmt(rentOf(c.id))} per game day; commute to Harborview to work.` };
  }
  return { toast: '' };
}

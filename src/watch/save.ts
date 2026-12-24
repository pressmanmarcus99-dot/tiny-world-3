import { cleanHoldings, FEE, MAX_SHARES, stockById, stockPrice, tickAt, type Holding } from './stocks';
import { decodeLook, defaultLook, encodeLook, owns, wearable, wearItem, wearKey, type Look, type Slot } from './wardrobe';
import { CELL, FURNITURE, PROPERTY_TYPES, furnitureDef, maxFloors, newPlan, propertyType, SELL_BACK, type FurnitureKind } from './catalog';
import { canPlace, findSpot, fitToPlan, type Placed } from './layout';
import { EMOTES, WHEEL_SIZE } from '../arena/game/cosmetics';
import { PICKABLE } from '../arena/room';
import { NEEDS_START, drain, eatFood, sleep as sleepStep, type Needs } from './needs';
import { GARAGE_PRICE } from './garage';
import { floorCost, sanitizePlan, standsOn, upperPlan, type Plan } from './plan';
import { fbPack } from './consoles';
import { cleanTravel, newTravel, type TravelData } from './travel';
import { MAX_CARS, modelOf, type Car } from './cars';
import { addBuff, cleanBuffs, drainFactor, FX_INFO, moodFactor, sleepBonus, type Buffs, type Fx } from './goods';
import { cleanBag, stowGood, kindOf, stow, takeOne, type Bag, type BagItem } from './bag';
import type { Offer } from './places';
import { newCareer, saneCareer, recordEvent, sign as signCareer, buyout as buyoutCareer, buyoutCost, divisionOf, type Career, type EventResult, type Series } from './career';
import { MAX_LEGS, SPORTS, TEAMS, ROUNDS, settle, type Leg, type Slip } from '../sports/league';

export const TICKET_PRICE = 250;

/** Earth B&B listing state of a property (see bnb.ts). */
export interface BnbState {
  listed: boolean;
  /** Price per night. */
  rate: number;
  /** Money earned and not yet collected. */
  earned: number;
  /** Epoch ms of the last simulation step. */
  last: number;
  stays: number;
  /** Average guest rating 0..5 (0 = none yet). */
  rating: number;
  /** A stay in progress: epoch ms it ends, and its price. */
  guestUntil: number;
  guestPays: number;
  /** Epoch ms the next guest arrives (0 = not decided yet). */
  nextAt: number;
}

/** A floor above the ground floor. */
export interface Level {
  plan: Plan;
  items: Placed[];
}

export interface Property {
  pid: number;
  typeId: string;
  name: string;
  plan: Plan;
  items: Placed[];
  /** Floors above the ground floor (the plan/items above are the ground floor). */
  upper: Level[];
  /** Money put into building work (for the resale value). */
  spent: number;
  bnb: BnbState;
  /** A home bought in another city: which city, which lot and unit, and what it cost there (a Harborview home has none of these). */
  city?: { id: string; lot: number; unit: number; paid: number };
  /** The garage beside the house: 0 none, 1 garage, 2 garage with a fuel pump; and whether its door is up. */
  garage?: 0 | 1 | 2;
  garageOpen?: boolean;
}

export interface SaveData {
  version: 2;
  money: number;
  props: Property[];
  /** Where you live (the home others visit, and where Home mode starts). */
  residence: number;
  /** The property you are in or editing right now. */
  here: number;
  /** Furniture owned but not placed (shared between all properties). */
  stash: Partial<Record<FurnitureKind, number>>;
  nextId: number;
  nextPid: number;
  mood: number;
  /** Needs (see needs.ts). */
  hunger: number;
  energy: number;
  /** Arena: the weapon you take into a fight, the emotes you own and the ones on your wheel. */
  weapon: string;
  /** Live TV Ticket: Sports Center on every TV you own and on your phone. */
  ticket: boolean;
  /** Ad-Free Pass: no video commercials. */
  adFree: boolean;
  /** Battle royale Fake-Bucks: bought in the phone Store (never won on a console), spent inside the game. */
  fb: number;
  /** Sports Center bets (single bets and parlays), settled by the shared league clock. */
  slips: Slip[];
  nextSlip: number;
  emotes: string[];
  wheel: string[];
  /** Clothes store: items bought ('top:hoodie', 'shoes:runner'…) and the look you wear, as a look code ('' = the starter look). */
  wardrobe: string[];
  /** shares you own on the stock market */
  stocks: Record<string, Holding>;
  look: string;
  /** Table bookings at sit-down restaurants (see places.ts). */
  reservations: Array<{ place: string; at: number; party: number }>;
  /** Delivery orders paid for and not yet collected (see delivery.ts). */
  /** Goods bought in shops and not used yet. */
  bag: Bag;
  /** Timed effects from goods: real-time expiry in ms. */
  buffs: Buffs;
  /** Cars you own, and which one you drive. */
  garage: Car[];
  /** Where you are in the wider world (see travel.ts). */
  travel: TravelData;
  driving: string;
  nextCar: number;
  deliveries: Array<{ id: number; bid: string; items: string[]; fee: number; tip: number; placedAt: number; pickupAt: number; arriveAt: number; courier: string }>;
  nextDelivery: number;
  /** Racing and arena careers (teams, contracts, divisions). Older saves have none: they start as rookies. */
  career: Career;
  stats: { raceWins: number; raceEarnings: number; betWon: number; betLost: number; vendorEarned: number; shifts: number; bnbEarned: number; arenaFights: number; arenaWins: number; arenaEarned: number; sportsPlayed: number; sportsWins: number; sportsEarned: number };
}

export const START_MONEY = 300;
const KEY = 'f1game.watch.save.v2';
const KEY_V1 = 'f1game.watch.save.v1';

export interface StorageLike {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

/** Stand-in returned by `here`/`residence` while you own nothing (never saved, never entered). */
const NO_HOME: Property = { pid: 0, typeId: 'studio', name: 'No home yet', plan: newPlan('studio'), items: [], upper: [], spent: 0, bnb: { listed: false, rate: 0, earned: 0, last: 0, stays: 0, rating: 0, guestUntil: 0, guestPays: 0, nextAt: 0 } };

export function newBnb(): BnbState {
  return { listed: false, rate: 0, earned: 0, last: 0, stays: 0, rating: 0, guestUntil: 0, guestPays: 0, nextAt: 0 };
}

function saneCityHome(c: unknown): Property['city'] | null {
  const o = c as { id?: unknown; lot?: unknown; unit?: unknown; paid?: unknown } | null;
  if (!o || typeof o.id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(o.id)) return null;
  const lot = Number(o.lot);
  const unit = Number(o.unit);
  const paid = Number(o.paid);
  if (!Number.isInteger(lot) || lot < 0 || lot > 999 || !Number.isInteger(unit) || unit < 0 || unit > 99999 || !Number.isFinite(paid) || paid < 0) return null;
  return { id: o.id, lot, unit, paid: Math.floor(paid) };
}

export function makeProperty(pid: number, typeId: string): Property {
  const t = propertyType(typeId);
  return { pid, typeId: t.id, name: t.name, plan: newPlan(t.id), items: [], upper: [], spent: 0, bnb: newBnb() };
}

export function newSave(): SaveData {
  return {
    version: 2,
    money: START_MONEY,
    props: [], // nobody starts with a home: buy the first one at the realty office
    residence: 0,
    here: 0,
    stash: {},
    nextId: 1,
    nextPid: 1,
    mood: 50,
    hunger: NEEDS_START.hunger,
    energy: NEEDS_START.energy,
    weapon: 'gloves',
    ticket: false,
    adFree: false,
    fb: 0,
    slips: [],
    nextSlip: 1,
    emotes: ['wave', 'cheer'],
    wheel: ['wave', 'cheer'],
    wardrobe: [],
    stocks: {},
    look: '',
    reservations: [],
    bag: {},
    buffs: {},
    garage: [],
    travel: newTravel(),
    driving: '',
    nextCar: 1,
    deliveries: [],
    nextDelivery: 1,
    career: newCareer(),
    stats: { raceWins: 0, raceEarnings: 0, betWon: 0, betLost: 0, vendorEarned: 0, shifts: 0, bnbEarned: 0, arenaFights: 0, arenaWins: 0, arenaEarned: 0, sportsPlayed: 0, sportsWins: 0, sportsEarned: 0 },
  };
}

function saneItems(items: unknown, plan: Plan): Placed[] {
  if (!Array.isArray(items)) return [];
  const clean = (items as Placed[]).filter((i) => i && furnitureDef(i.kind) && Number.isInteger(i.x) && Number.isInteger(i.y) && [0, 1, 2, 3].includes(i.rot) && Number.isInteger(i.id));
  return fitToPlan(plan, clean).kept;
}

function saneUpper(u: unknown, ground: Plan, typeId: string): Level[] {
  if (!Array.isArray(u)) return [];
  const out: Level[] = [];
  let below = ground;
  for (const l of u.slice(0, maxFloors(typeId) - 1) as Array<{ plan?: unknown; items?: unknown }>) {
    const plan = sanitizePlan(l?.plan);
    if (!plan || !standsOn(plan, below)) break;
    out.push({ plan, items: saneItems(l.items, plan) });
    below = plan;
  }
  return out;
}

function saneBnb(b: Partial<BnbState> | undefined): BnbState {
  const base = newBnb();
  if (!b) return base;
  const n = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : d);
  return { listed: !!b.listed, rate: n(b.rate, 0), earned: Math.floor(n(b.earned, 0)), last: n(b.last, 0), stays: Math.floor(n(b.stays, 0)), rating: Math.min(5, n(b.rating, 0)), guestUntil: n(b.guestUntil, 0), guestPays: n(b.guestPays, 0), nextAt: n(b.nextAt, 0) };
}

function sane(d: unknown): SaveData | null {
  if (!d || typeof d !== 'object') return null;
  const s = d as SaveData;
  if (s.version !== 2 || !Number.isFinite(s.money) || !Array.isArray(s.props)) return null;
  const base = newSave();
  const props: Property[] = [];
  for (const p of s.props) {
    const plan = sanitizePlan(p?.plan);
    if (!plan || !Number.isInteger(p.pid)) continue;
    props.push({ pid: p.pid, typeId: propertyType(p.typeId).id, name: typeof p.name === 'string' ? p.name.slice(0, 30) : 'Home', plan, items: saneItems(p.items, plan), upper: saneUpper(p.upper, plan, propertyType(p.typeId).id), spent: Math.max(0, Math.floor(Number(p.spent) || 0)), bnb: saneBnb(p.bnb), ...(saneCityHome(p.city) ? { city: saneCityHome(p.city)! } : {}), ...(p.garage === 1 || p.garage === 2 ? { garage: p.garage as 1 | 2, garageOpen: p.garageOpen === true } : {}) });
  }
  const has = (pid: number) => props.some((p) => p.pid === pid);
  return {
    ...base,
    ...s,
    money: Math.max(0, Math.floor(s.money)),
    props,
    residence: has(s.residence) ? s.residence : (props[0]?.pid ?? 0),
    here: has(s.here) ? s.here : has(s.residence) ? s.residence : (props[0]?.pid ?? 0),
    stash: { ...(s.stash ?? {}) },
    nextPid: Math.max(s.nextPid || 1, ...props.map((p) => p.pid + 1)),
    hunger: Number.isFinite(s.hunger) ? Math.max(0, Math.min(100, s.hunger)) : base.hunger,
    energy: Number.isFinite(s.energy) ? Math.max(0, Math.min(100, s.energy)) : base.energy,
    weapon: typeof s.weapon === 'string' && PICKABLE.includes(s.weapon) ? s.weapon : base.weapon,
    ticket: s.ticket === true,
    adFree: s.adFree === true,
    fb: Math.max(0, Math.min(1e7, Math.floor(Number(s.fb) || 0))),
    slips: cleanSlips(s.slips),
    nextSlip: Math.max(1, Math.floor(Number(s.nextSlip) || 1)),
    emotes: cleanIds(s.emotes, base.emotes),
    wheel: cleanIds(s.wheel, base.wheel).slice(0, WHEEL_SIZE),
    wardrobe: cleanWardrobe((s as { wardrobe?: unknown }).wardrobe),
    stocks: cleanHoldings((s as { stocks?: unknown }).stocks),
    look: decodeLook((s as { look?: unknown }).look) ? String((s as { look?: unknown }).look) : '',
    reservations: cleanReservations((s as { reservations?: unknown }).reservations),
    bag: cleanBag((s as { bag?: unknown }).bag),
    buffs: cleanBuffs((s as { buffs?: unknown }).buffs, Date.now()),
    travel: cleanTravel((s as { travel?: unknown }).travel),
    garage: cleanGarage((s as { garage?: unknown }).garage),
    driving: typeof (s as { driving?: unknown }).driving === 'string' ? (s as { driving: string }).driving : '',
    nextCar: Math.max(1, Math.floor(Number((s as { nextCar?: unknown }).nextCar) || 1)),
    deliveries: cleanDeliveries((s as { deliveries?: unknown }).deliveries),
    nextDelivery: Math.max(1, Math.floor(Number((s as { nextDelivery?: unknown }).nextDelivery) || 1)),
    career: saneCareer((s as { career?: unknown }).career),
    stats: { ...base.stats, ...(s.stats ?? {}) },
  };
}

/** Keep only well-formed delivery orders. */
function cleanDeliveries(v: unknown): SaveData['deliveries'] {
  if (!Array.isArray(v)) return [];
  const out: SaveData['deliveries'] = [];
  for (const r of v.slice(-8)) {
    const o = r as Record<string, unknown>;
    if (!o || typeof o.bid !== 'string' || o.bid.length > 24 || !Array.isArray(o.items) || !o.items.length || o.items.length > 20 || !o.items.every((i) => typeof i === 'string' && i.length < 24)) continue;
    const n = (k: string): number => (Number.isFinite(o[k]) ? Number(o[k]) : NaN);
    if (![n('id'), n('fee'), n('tip'), n('placedAt'), n('pickupAt'), n('arriveAt')].every(Number.isFinite)) continue;
    out.push({ id: Math.floor(n('id')), bid: o.bid, items: o.items as string[], fee: Math.max(0, n('fee')), tip: Math.max(0, n('tip')), placedAt: n('placedAt'), pickupAt: n('pickupAt'), arriveAt: n('arriveAt'), courier: typeof o.courier === 'string' ? o.courier.slice(0, 16) : 'Courier' });
  }
  return out;
}

/** Keep only well-formed table bookings (and drop the ones that are long past). */
function cleanReservations(v: unknown): SaveData['reservations'] {
  if (!Array.isArray(v)) return [];
  const out: SaveData['reservations'] = [];
  for (const r of v.slice(-12)) {
    const o = r as { place?: unknown; at?: unknown; party?: unknown };
    if (typeof o?.place !== 'string' || o.place.length > 24 || !Number.isFinite(o.at) || !Number.isInteger(o.party) || (o.party as number) < 1 || (o.party as number) > 6) continue;
    out.push({ place: o.place, at: Math.floor(o.at as number), party: o.party as number });
  }
  return out;
}

/** Keep only well-formed bet slips. */
function cleanSlips(v: unknown): Slip[] {
  const out: Slip[] = [];
  if (!Array.isArray(v)) return out;
  for (const x of v.slice(-60)) {
    const sl = x as Slip;
    if (!sl || !Number.isFinite(sl.stake) || sl.stake < 1 || !Array.isArray(sl.legs) || !sl.legs.length || sl.legs.length > MAX_LEGS) continue;
    const legs: Leg[] = [];
    for (const l of sl.legs) {
      if (!SPORTS.some((q) => q.id === l?.sport) || !['home', 'away', 'draw', 'over', 'under'].includes(l.pick)) continue;
      if (![l.season, l.round, l.index].every(Number.isInteger) || l.round < 0 || l.round >= ROUNDS || l.index < 0 || l.index >= TEAMS / 2 || !(l.odds >= 1)) continue;
      legs.push({ sport: l.sport, season: l.season, round: l.round, index: l.index, pick: l.pick, odds: l.odds, line: Number(l.line) || 0 });
    }
    if (legs.length !== sl.legs.length) continue;
    out.push({ id: Math.floor(Number(sl.id) || 0), legs, stake: Math.floor(sl.stake), placed: Number(sl.placed) || 0, ...(sl.result ? { result: sl.result === 'won' ? 'won' : 'lost', payout: Math.max(0, Math.floor(Number(sl.payout) || 0)) } : {}) } as Slip);
  }
  return out;
}

/** Keep only known emote ids (always including the free ones), without repeats. */
function cleanWardrobe(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const out = new Set<string>();
  for (const k of v) {
    if (typeof k !== 'string') continue;
    const [slot, id] = k.split(':');
    if (['hair', 'top', 'bottom', 'hat', 'glasses', 'shoes'].includes(slot) && wearItem(slot as Slot, id)) out.add(k);
  }
  return [...out];
}

function cleanIds(v: unknown, free: string[]): string[] {
  const out = [...free];
  if (Array.isArray(v)) for (const id of v) if (typeof id === 'string' && EMOTES.some((e) => e.id === id) && !out.includes(id)) out.push(id);
  return out;
}

/** Read a version-1 save (one home, a flat list of furniture) and turn it into properties. */
function migrateV1(raw: string): SaveData | null {
  try {
    const o = JSON.parse(raw) as { money?: number; homeId?: string; homes?: string[]; items?: Placed[]; stash?: SaveData['stash']; nextId?: number; mood?: number; stats?: Partial<SaveData['stats']> };
    if (!Number.isFinite(o.money)) return null;
    const save = newSave();
    save.money = Math.max(0, Math.floor(o.money!));
    save.stash = { ...(o.stash ?? {}) };
    save.nextId = o.nextId ?? 1;
    save.mood = o.mood ?? 50;
    save.stats = { ...save.stats, ...(o.stats ?? {}) };
    const known = (id: unknown) => (typeof id === 'string' && PROPERTY_TYPES.some((t) => t.id === id) ? id : 'studio');
    const current = known(o.homeId);
    const owned = new Set([...(o.homes ?? ['studio']).map(known), current]);
    save.props = [];
    let pid = 1;
    for (const id of PROPERTY_TYPES.map((t) => t.id)) {
      if (!owned.has(id)) continue;
      const p = makeProperty(pid++, id);
      if (id === current) {
        // old furniture coordinates were in the old room's corner; they are kept (clipped to what fits)
        p.items = saneItems(o.items, p.plan);
        const dropped = (o.items ?? []).filter((i) => !p.items.some((k) => k.id === i.id));
        for (const d of dropped) if (furnitureDef(d.kind)) save.stash[d.kind] = (save.stash[d.kind] ?? 0) + 1;
        save.residence = save.here = p.pid;
      }
      save.props.push(p);
    }
    if (!save.props.length) return null;
    save.nextPid = pid;
    return save;
  } catch {
    return null;
  }
}

/** The player's wallet, properties and furniture. Persists to localStorage (any failure just means no saving). */
function cleanGarage(raw: unknown): Car[] {
  if (!Array.isArray(raw)) return [];
  const out: Car[] = [];
  for (const c of raw.slice(0, MAX_CARS)) {
    const r = c as Partial<Car>;
    const m = modelOf(String(r.model));
    if (!m || typeof r.id !== 'string') continue;
    const car: Car = { id: r.id, model: m.id, color: Number(r.color) || 0x888888, miles: Math.max(0, Number(r.miles) || 0), cond: Math.max(5, Math.min(100, Number(r.cond) || 100)), fuel: Math.max(0, Math.min(m.tank, Number(r.fuel) || 0)), plate: String(r.plate ?? 'AAA-000').slice(0, 8) };
    if (typeof r.from === 'string') car.from = r.from.slice(0, 16);
    const pk = r.park;
    if (pk && Number.isFinite(pk.x) && Number.isFinite(pk.y) && Number.isFinite(pk.yaw)) car.park = { x: pk.x, y: pk.y, yaw: pk.yaw };
    const sl = r.slot;
    if (sl && Number.isInteger(sl.pid) && (sl.n === 0 || sl.n === 1) && sl.out && Number.isFinite(sl.out.x) && Number.isFinite(sl.out.y) && Number.isFinite(sl.out.yaw)) car.slot = { pid: sl.pid, n: sl.n, out: { x: sl.out.x, y: sl.out.y, yaw: sl.out.yaw } };
    const li = r.listing;
    if (li && Number.isFinite(li.ask) && Number.isFinite(li.at)) car.listing = { ask: Math.max(1, Math.round(li.ask)), at: li.at };
    out.push(car);
  }
  return out;
}

export class Wallet {
  data: SaveData;

  constructor(private readonly storage: StorageLike | null = defaultStorage()) {
    let loaded: SaveData | null = null;
    try {
      const raw = storage?.getItem(KEY);
      if (raw) loaded = sane(JSON.parse(raw));
      else {
        const old = storage?.getItem(KEY_V1);
        if (old) loaded = migrateV1(old);
      }
    } catch {
      /* unreadable save: start fresh */
    }
    this.data = loaded ?? newSave();
  }

  /** Record a finished race or fight: the team pays salary and bonuses, and a higher division multiplies the prize. Returns what happened. */
  careerEvent(series: Series, place: number, field: number, basePrize: number): EventResult {
    const r = recordEvent(series, this.data.career[series], place, field, basePrize);
    const total = r.pay + r.prizeBonus;
    if (total > 0) this.add(total);
    return r;
  }
  signContract(series: Series, teamId: string): string | null {
    const e = signCareer(series, this.data.career[series], teamId);
    if (!e) this.save();
    return e;
  }
  buyOutContract(series: Series): string | null {
    const c = this.data.career[series];
    const fee = buyoutCost(c);
    if (!c.contract) return 'You have no contract.';
    if (this.money < fee) return `The buyout costs $${fee}.`;
    this.add(-fee);
    buyoutCareer(c);
    this.save();
    return null;
  }
  division(series: Series): 1 | 2 | 3 {
    return divisionOf(this.data.career[series]);
  }

  /** Called after every save (the game uses it to push the save to the server for signed-in people). */
  onSaved: () => void = () => {};

  /** The whole game as JSON, for the server copy. */
  exportJson(): string {
    return JSON.stringify(this.data);
  }

  /** Replace this game with a saved one (after signing in). Returns false, changing nothing, if the text is not a valid save. */
  importJson(text: string): boolean {
    try {
      const d = sane(JSON.parse(text));
      if (!d) return false;
      this.data = d;
      this.save();
      return true;
    } catch {
      return false;
    }
  }

  save(): void {
    try {
      this.storage?.setItem(KEY, JSON.stringify(this.data));
    } catch {
      /* storage full or blocked */
    }
    this.onSaved();
  }

  get money(): number {
    return this.data.money;
  }

  /** The property you are in right now. */
  get here(): Property {
    return this.data.props.find((p) => p.pid === this.data.here) ?? this.data.props[0] ?? NO_HOME;
  }
  get residence(): Property {
    return this.data.props.find((p) => p.pid === this.data.residence) ?? this.data.props[0] ?? NO_HOME;
  }
  /** Do you own at least one property? (Nobody starts with one.) */
  get hasHome(): boolean {
    return this.data.props.length > 0;
  }
  /** Which floor of the property you are on (0 = ground). Not saved: you start on the ground floor. */
  level = 0;
  get floors(): number {
    return 1 + this.here.upper.length;
  }
  /** The floor you are on: the property itself for the ground floor, else one of its upper floors. */
  private get cur(): { plan: Plan; items: Placed[] } {
    const h = this.here;
    return this.level > 0 && h.upper[this.level - 1] ? h.upper[this.level - 1] : h;
  }
  get plan(): Plan {
    return this.cur.plan;
  }
  get items(): Placed[] {
    return this.cur.items;
  }
  setLevel(n: number): void {
    this.level = Math.max(0, Math.min(this.floors - 1, Math.floor(n) || 0));
  }

  /** The floor a staircase here leads to: a `stairs` on the next floor up (or down) in the very same place. */
  stairTarget(it: Placed, dir: 1 | -1): number | null {
    const h = this.here;
    const at = (lv: number): Placed[] | null => (lv === 0 ? h.items : h.upper[lv - 1]?.items ?? null);
    const other = at(this.level + dir);
    if (!other) return null;
    return other.some((o) => o.kind === 'stairs' && o.x === it.x && o.y === it.y && o.rot === it.rot) ? this.level + dir : null;
  }

  /** Build another floor on top (copies the floor below, with a staircase between them). Returns an error message or null. */
  addFloor(): string | null {
    const h = this.here;
    if (this.floors >= maxFloors(h.typeId)) return `A ${propertyType(h.typeId).name.toLowerCase()} can't have more than ${maxFloors(h.typeId)} floor${maxFloors(h.typeId) === 1 ? '' : 's'}.`;
    const cost = floorCost(h.plan);
    if (cost > this.data.money) return `A new floor costs $${cost.toLocaleString('en-US')}.`;
    const err = this.stackFloor(h);
    if (err) return err;
    this.data.money -= cost;
    h.spent += cost;
    this.save();
    return null;
  }

  /** Put another floor on top of `h` (copy of the floor below plus a linked staircase). No money involved. */
  private stackFloor(h: Property): string | null {
    const top = h.upper.length === 0 ? h : h.upper[h.upper.length - 1];
    const plan = upperPlan(top.plan);
    const spot = findSpot(top.plan, top.items, 'stairs');
    if (!spot || !canPlace(plan, [], 'stairs', spot.x, spot.y, spot.rot)) return 'No room for a staircase: clear a 1 × 2 m space on the top floor first.';
    top.items.push({ id: this.data.nextId++, kind: 'stairs', x: spot.x, y: spot.y, rot: spot.rot });
    h.upper.push({ plan, items: [{ id: this.data.nextId++, kind: 'stairs', x: spot.x, y: spot.y, rot: spot.rot }] });
    return null;
  }

  canAfford(n: number): boolean {
    return this.data.money >= n;
  }

  /** Add (or take, with a negative number) money. Returns false and changes nothing if it would go below zero. */
  add(n: number): boolean {
    const m = Math.round((this.data.money + n) * 100) / 100;
    if (m < 0) return false;
    this.data.money = m;
    this.save();
    return true;
  }

  // ---------------------------------------------------------------- furniture
  buyFurniture(kind: FurnitureKind): boolean {
    const def = furnitureDef(kind);
    if (!def || !this.canAfford(def.price)) return false;
    this.data.money -= def.price;
    this.data.stash[kind] = (this.data.stash[kind] ?? 0) + 1;
    this.save();
    return true;
  }

  /** Put an owned item from the stash into the current property. The caller has already validated the position. */
  place(kind: FurnitureKind, x: number, y: number, rot: 0 | 1 | 2 | 3): Placed | null {
    const n = this.data.stash[kind] ?? 0;
    if (n <= 0) return null;
    this.data.stash[kind] = n - 1;
    const p: Placed = { id: this.data.nextId++, kind, x, y, rot };
    this.items.push(p);
    this.save();
    return p;
  }

  /** Take a placed item back into the stash. */
  store(id: number): boolean {
    const items = this.items;
    const i = items.findIndex((p) => p.id === id);
    if (i < 0) return false;
    const [p] = items.splice(i, 1);
    this.data.stash[p.kind] = (this.data.stash[p.kind] ?? 0) + 1;
    this.save();
    return true;
  }

  /** Sell a placed item for a share of its price. */
  sell(id: number): number {
    const items = this.items;
    const i = items.findIndex((p) => p.id === id);
    if (i < 0) return 0;
    const [p] = items.splice(i, 1);
    const refund = Math.floor((furnitureDef(p.kind)?.price ?? 0) * SELL_BACK);
    this.data.money += refund;
    this.save();
    return refund;
  }

  // ---------------------------------------------------------------- properties
  /** Buy a property (you can own many). Returns its id, or null if you cannot afford it. */
  buyProperty(typeId: string, at?: { id: string; lot: number; unit: number; price: number; name: string }): number | null {
    const t = PROPERTY_TYPES.find((x) => x.id === typeId);
    const price = at ? Math.max(0, Math.floor(at.price)) : t?.price ?? 0;
    if (!t || !this.canAfford(price)) return null;
    if (at && this.data.props.some((q) => q.city && q.city.id === at.id && q.city.lot === at.lot && q.city.unit === at.unit)) return null; // already yours
    this.data.money -= price;
    const p = makeProperty(this.data.nextPid++, t.id);
    if (at) {
      p.city = { id: at.id, lot: at.lot, unit: at.unit, paid: price };
      p.name = at.name.slice(0, 30);
    }
    for (let i = 1; i < (t.floors ?? 1); i++) this.stackFloor(p); // sold with its floors already built
    const first = this.data.props.length === 0;
    this.data.props.push(p);
    if (first) this.data.residence = this.data.here = p.pid;
    this.save();
    return p.pid;
  }

  /** Build a garage (kind 1) or a garage with a fuel pump (kind 2) at a property, or add the pump to its garage. Returns an error or null. */
  buildGarage(pid: number, kind: 1 | 2): string | null {
    const p = this.data.props.find((q) => q.pid === pid);
    if (!p) return 'That property is not yours.';
    if (p.city) return 'Garages are only built at your Harborview houses.';
    const have = p.garage ?? 0;
    if (have >= kind) return 'It already has that.';
    const cost = GARAGE_PRICE[kind] - (have ? GARAGE_PRICE[have] : 0);
    if (this.data.money < cost) return 'You cannot afford that.';
    this.data.money -= cost;
    p.garage = kind;
    p.garageOpen = p.garageOpen ?? false;
    this.save();
    return null;
  }

  /** Go to (edit / walk around) one of your properties. */
  goTo(pid: number): boolean {
    if (!this.data.props.some((p) => p.pid === pid)) return false;
    this.data.here = pid;
    this.level = 0;
    this.save();
    return true;
  }

  /** Make a property your residence (the home others visit). */
  moveIn(pid: number): boolean {
    const p = this.data.props.find((q) => q.pid === pid);
    if (!p) return false;
    this.data.residence = pid;
    this.data.here = pid;
    this.level = 0;
    p.bnb.listed = false; // you cannot rent out the place you live in
    this.save();
    return true;
  }

  /** What selling a property would pay: 60 % of what you put into it (price plus building work). */
  resaleValue(pid: number): number {
    const p = this.data.props.find((q) => q.pid === pid);
    if (!p) return 0;
    const all = [...p.items, ...p.upper.flatMap((l) => l.items)];
    const itemValue = all.reduce((n, i) => n + Math.floor((furnitureDef(i.kind)?.price ?? 0) * SELL_BACK), 0);
    return Math.floor(((p.city?.paid ?? propertyType(p.typeId).price) + p.spent + (p.garage ? GARAGE_PRICE[p.garage] : 0)) * SELL_BACK) + itemValue;
  }

  sellProperty(pid: number): number {
    if (this.data.props.length <= 1 || pid === this.data.residence) return 0;
    const i = this.data.props.findIndex((q) => q.pid === pid);
    if (i < 0) return 0;
    const value = this.resaleValue(pid);
    for (const c of this.data.garage) if (c.slot?.pid === pid) {
      c.park = { ...c.slot.out }; // the garage goes with the house: the car waits in the street
      delete c.slot;
    }
    this.data.props.splice(i, 1);
    if (this.data.here === pid) this.data.here = this.data.residence;
    this.data.money += value;
    this.save();
    return value;
  }

  /**
   * Apply a building change to the current property for `cost` (or `refund`). Furniture that no longer fits goes to the stash.
   * Returns the number of items moved to the stash, or a message if you cannot afford it.
   */
  rebuild(plan: Plan, cost: number, refund = 0): number | string {
    if (cost > this.data.money) return `You need $${Math.ceil(cost).toLocaleString('en-US')}.`;
    const h = this.here;
    const p = this.cur;
    if (this.level > 0) {
      const below = this.level === 1 ? h.plan : h.upper[this.level - 2].plan;
      if (!standsOn(plan, below)) return 'An upper floor has to stand on the floor below it.';
    } else if (h.upper[0] && !standsOn(h.upper[0].plan, plan)) return 'The floor above stands on these rooms: change it first.';
    this.data.money += refund - cost;
    h.spent += Math.max(0, cost - refund);
    p.plan = plan;
    const { kept, dropped } = fitToPlan(plan, p.items);
    p.items = kept;
    for (const d of dropped) this.data.stash[d.kind] = (this.data.stash[d.kind] ?? 0) + 1;
    this.save();
    return dropped.length;
  }

  /** The best TV placed in the property you are in: its tier, or -1 if there is none. */
  get tvTier(): number {
    return tvTierOf(this.items);
  }

  /** Buy the Live TV Ticket (once). */
  buyTicket(): boolean {
    if (this.data.ticket || !this.canAfford(TICKET_PRICE)) return false;
    this.data.money -= TICKET_PRICE;
    this.data.ticket = true;
    this.save();
    return true;
  }

  /** Buy the Ad-Free Pass (once). */
  buyAdFree(price: number): boolean {
    if (this.data.adFree || !this.canAfford(price)) return false;
    this.data.money -= price;
    this.data.adFree = true;
    this.save();
    return true;
  }

  /** Buy a pack of Fake-Bucks with game cash. */
  buyFb(packId: string): boolean {
    const p = fbPack(packId);
    if (!p || !this.canAfford(p.price)) return false;
    this.data.money -= p.price;
    this.data.fb += p.fb;
    this.save();
    return true;
  }

  /** The game reports its Fake-Bucks balance after you spend some. Only a lower balance is accepted: Fake-Bucks cannot be earned in play. */
  reportFb(balance: number): void {
    const n = Math.floor(Number(balance));
    if (Number.isFinite(n) && n >= 0 && n < this.data.fb) {
      this.data.fb = n;
      this.save();
    }
  }

  /** Place a bet: one leg is a single, several make a parlay. Returns an error message or null. */
  placeSlip(legs: Leg[], stake: number, now: number): string | null {
    if (!this.data.ticket) return 'You need the Live TV Ticket to bet on Sports Center.';
    if (!legs.length) return 'Pick something to bet on first.';
    if (legs.length > MAX_LEGS) return `A parlay can have at most ${MAX_LEGS} legs.`;
    stake = Math.floor(stake);
    if (!(stake >= 1)) return 'Enter a stake of at least $1.';
    if (!this.canAfford(stake)) return 'You cannot afford that stake.';
    const seen = new Set<string>();
    for (const l of legs) {
      const k = `${l.sport}:${l.season}:${l.round}:${l.index}`;
      if (seen.has(k)) return 'A parlay cannot use the same game twice.';
      seen.add(k);
    }
    this.data.money -= stake;
    this.data.slips.push({ id: this.data.nextSlip++, legs: legs.map((l) => ({ ...l })), stake, placed: now });
    if (this.data.slips.length > 60) this.data.slips.splice(0, this.data.slips.length - 60);
    this.save();
    return null;
  }

  /** Pay out or close every slip whose games have finished. Returns the money won and how many slips were settled. */
  settleSlips(now: number): { paid: number; won: number; lost: number } {
    let paid = 0;
    let won = 0;
    let lost = 0;
    this.data.slips = this.data.slips.map((sl) => {
      if (sl.result) return sl;
      const r = settle(sl, now);
      if (r.result === 'won') {
        paid += r.payout ?? 0;
        won++;
      } else if (r.result === 'lost') lost++;
      return r;
    });
    if (paid > 0) this.data.money += paid;
    if (won || lost) {
      this.data.stats.betWon += paid;
      this.save();
    }
    return { paid, won, lost };
  }

  eat(mood: number, fill = 0): void {
    this.data.mood = Math.min(100, this.data.mood + this.moodGain(mood));
    if (fill) this.data.hunger = eatFood(this.needs, fill).hunger;
    this.save();
  }

  /** Eat, drink, rest or enjoy something: mood and fullness and energy all move (each clamped to 0..100). */
  boost(mood: number, fill = 0, energy = 0): void {
    this.data.mood = Math.max(0, Math.min(100, this.data.mood + this.moodGain(mood)));
    if (fill) this.data.hunger = eatFood(this.needs, fill).hunger;
    if (energy) this.data.energy = Math.max(0, Math.min(100, this.data.energy + energy));
    this.save();
  }

  // ------------------------------------------------------------------ cars
  get cars(): Car[] {
    return this.data.garage;
  }
  /** The car you drive, if you own it. */
  get car(): Car | undefined {
    return this.data.garage.find((c) => c.id === this.data.driving);
  }
  /** Buy a car for `price`, handing in `tradeId` in part exchange for `tradeValue`. Returns an error or null. */
  buyCar(car: Car, price: number, tradeId?: string, tradeValue = 0): string | null {
    const g = this.data.garage;
    const give = tradeId ? g.findIndex((c) => c.id === tradeId) : -1;
    if (g.length - (give >= 0 ? 1 : 0) >= MAX_CARS) return `Your garage holds ${MAX_CARS} cars.`;
    const net = price - (give >= 0 ? tradeValue : 0);
    if (this.data.money < net) return 'You cannot afford that.';
    this.data.money -= net;
    if (give >= 0) {
      const gone = g.splice(give, 1)[0];
      if (this.data.driving === gone.id) this.data.driving = '';
    }
    car.id = `c${this.data.nextCar++}`;
    g.push(car);
    if (!this.data.driving) this.data.driving = car.id;
    this.save();
    return null;
  }
  /** Sell a car for `price` (to a dealer, or a private buyer). */
  sellCar(id: string, price: number): boolean {
    const g = this.data.garage;
    const i = g.findIndex((c) => c.id === id);
    if (i < 0) return false;
    g.splice(i, 1);
    this.data.money += price;
    if (this.data.driving === id) this.data.driving = g[0]?.id ?? '';
    this.save();
    return true;
  }
  /** Spend money on a car (fuel, repairs); the caller changes the car. */
  spend(n: number): boolean {
    if (this.data.money < n) return false;
    this.data.money -= n;
    this.save();
    return true;
  }

  /** Mood gains are bigger while charmed; losses are not softened. */
  private moodGain(m: number): number {
    return m > 0 ? m * moodFactor(this.data.buffs, Date.now()) : m;
  }

  /** Buy something from a shop shelf into the bag. Returns false when the bag is full. */
  stowShelf(shop: string, g: { id: string; name: string; fill: number; mood: number; energy?: number; fx?: string; sell?: number }): boolean {
    const ok = stowGood(this.data.bag, shop, g);
    this.save();
    return ok;
  }

  /** What using a bag item will do right now, or why it cannot be used (no car, say). */
  fxBlock(key: string): string | null {
    const fx = this.data.bag[key]?.fx;
    if ((fx === 'fuel' || fx === 'repair') && !this.car) return 'You need a car in your garage to use that.';
    if (fx === 'fuel' && this.car && this.car.fuel >= (modelOf(this.car.model)?.tank ?? 0) - 0.5) return 'Your tank is already full.';
    if (fx === 'repair' && this.car && this.car.cond >= 99) return 'Your car is in perfect condition.';
    return null;
  }

  /** Take one out of the bag without using it (to give away). */
  takeFromBag(key: string): BagItem | null {
    const got = takeOne(this.data.bag, key);
    if (got) this.save();
    return got;
  }
  /** Put a taken item back (a gift that could not be sent). */
  returnToBag(it: BagItem): void {
    const have = this.data.bag[it.key];
    if (have) have.qty++;
    else this.data.bag[it.key] = { ...it, qty: 1 };
    this.save();
  }

  /** Sell a keepsake back to a shop. Returns the money, or 0. */
  sellFromBag(key: string): number {
    const it = this.data.bag[key];
    if (!it?.sell) return 0;
    const got = takeOne(this.data.bag, key);
    if (!got) return 0;
    this.data.money += it.sell;
    this.save();
    return it.sell;
  }

  /** Put shop goods in the bag; keepsakes lift your mood once, now. Returns how many did not fit. */
  stowGoods(shop: string, offers: Offer[]): number {
    const lost = stow(this.data.bag, shop, offers);
    for (const o of offers) if (kindOf(o) === 'keep') this.boost(o.mood);
    this.save();
    return lost;
  }

  /** Use one thing from the bag (eat it, drink it, take it). Returns what it was, or null. */
  useFromBag(key: string): BagItem | null {
    const it = this.data.bag[key];
    if (!it || it.kind !== 'use') return null;
    if (this.fxBlock(key)) return null;
    const got = takeOne(this.data.bag, key);
    if (!got) return null;
    this.boost(got.mood, got.fill, got.energy);
    const fx = got.fx as Fx | undefined;
    const car = this.car;
    if (fx === 'fuel' && car) car.fuel = Math.min(modelOf(car.model)?.tank ?? car.fuel, car.fuel + (modelOf(car.model)?.tank ?? 0) / 3);
    else if (fx === 'repair' && car) car.cond = Math.min(100, car.cond + 30);
    else if (fx && FX_INFO[fx]?.timed) addBuff(this.data.buffs, fx, Date.now());
    this.save();
    return got;
  }

  /** Throw one away. */
  dropFromBag(key: string): boolean {
    const got = takeOne(this.data.bag, key);
    if (got) this.save();
    return !!got;
  }

  /** Pay for a delivery and keep it until you pick it up. Returns false when you cannot afford it. */
  addDelivery(o: SaveData['deliveries'][number], cost: number): boolean {
    if (!this.add(-cost)) return false;
    this.data.deliveries.push(o);
    this.data.nextDelivery = Math.max(this.data.nextDelivery, o.id + 1);
    this.save();
    return true;
  }
  takeDelivery(id: number): void {
    this.data.deliveries = this.data.deliveries.filter((d) => d.id !== id);
    this.save();
  }

  addReservation(r: { place: string; at: number; party: number }, nowMs = Date.now()): void {
    this.data.reservations = this.data.reservations.filter((x) => x.at > nowMs - 120_000 && !(x.place === r.place && x.at === r.at));
    this.data.reservations.push(r);
    this.save();
  }
  dropReservation(place: string, at: number): void {
    this.data.reservations = this.data.reservations.filter((x) => !(x.place === place && x.at === at));
    this.save();
  }

  /** Buy shares at the current price plus a 0.5% fee. Returns an error text or null. */
  buyStock(id: string, shares: number, nowMs = Date.now()): string | null {
    const def = stockById(id);
    const n = Math.floor(shares);
    if (!def || !Number.isFinite(n) || n < 1) return 'Pick a stock and a number of shares.';
    const have = this.data.stocks[id]?.shares ?? 0;
    if (have + n > MAX_SHARES) return 'That is more shares than one person may hold.';
    const cost = Math.ceil(stockPrice(id, tickAt(nowMs)) * n * (1 + FEE) * 100) / 100;
    if (this.data.money < cost) return `You need $${cost.toLocaleString('en-US')} for that.`;
    this.data.money = Math.round((this.data.money - cost) * 100) / 100;
    const h = this.data.stocks[id] ?? { shares: 0, cost: 0 };
    this.data.stocks[id] = { shares: h.shares + n, cost: Math.round((h.cost + cost) * 100) / 100 };
    this.save();
    return null;
  }

  /** Sell shares at the current price less a 0.5% fee. Returns an error text or null. */
  sellStock(id: string, shares: number, nowMs = Date.now()): string | null {
    const h = this.data.stocks[id];
    const n = Math.floor(shares);
    if (!h || !Number.isFinite(n) || n < 1 || n > h.shares) return 'You do not own that many shares.';
    const proceeds = Math.floor(stockPrice(id, tickAt(nowMs)) * n * (1 - FEE) * 100) / 100;
    this.data.money = Math.round((this.data.money + proceeds) * 100) / 100;
    const keep = h.shares - n;
    if (keep === 0) delete this.data.stocks[id];
    else this.data.stocks[id] = { shares: keep, cost: Math.round(h.cost * (keep / h.shares) * 100) / 100 };
    this.save();
    return null;
  }

  /** Buy a piece of clothing or a pair of shoes in the store (dollars). Free items need no buying. */
  buyWear(slot: Slot, id: string): boolean {
    const it = wearItem(slot, id);
    if (!it) return false;
    if (owns(this.data.wardrobe, slot, id)) return true;
    if (this.data.money < it.price) return false;
    this.data.money -= it.price;
    this.data.wardrobe.push(wearKey(slot, id));
    this.save();
    return true;
  }

  /** The look you wear: what you set, limited to things you own (the starter look when you never set one). */
  look(avatarId: number): Look {
    const l = decodeLook(this.data.look) ?? defaultLook(avatarId);
    return wearable(l, this.data.wardrobe);
  }

  setLook(l: Look): void {
    this.data.look = encodeLook(wearable(l, this.data.wardrobe));
    this.save();
  }

  /** Buy an emote (for its price in dollars); it goes on the wheel if there is room. */
  buyEmote(id: string): boolean {
    const e = EMOTES.find((x) => x.id === id);
    if (!e || this.data.emotes.includes(id) || this.data.money < e.price) return false;
    this.data.money -= e.price;
    this.data.emotes.push(id);
    if (this.data.wheel.length < WHEEL_SIZE) this.data.wheel.push(id);
    this.save();
    return true;
  }

  /** Put an owned emote on, or take it off, your wheel (it keeps at least one). */
  toggleWheel(id: string): boolean {
    if (!this.data.emotes.includes(id)) return false;
    const i = this.data.wheel.indexOf(id);
    if (i >= 0) {
      if (this.data.wheel.length <= 1) return false;
      this.data.wheel.splice(i, 1);
    } else {
      if (this.data.wheel.length >= WHEEL_SIZE) return false;
      this.data.wheel.push(id);
    }
    this.save();
    return true;
  }

  setWeapon(id: string): void {
    if (PICKABLE.includes(id)) {
      this.data.weapon = id;
      this.save();
    }
  }

  get needs(): Needs {
    return { hunger: this.data.hunger, energy: this.data.energy };
  }

  /** Time passes awake (not saved on every call: the caller saves now and then). */
  tickNeeds(dt: number): void {
    const n = drain(this.needs, dt * drainFactor(this.data.buffs, Date.now()));
    this.data.hunger = n.hunger;
    this.data.energy = n.energy;
  }

  /** Time passes asleep in a bed. */
  tickSleep(dt: number, comfort = 1): void {
    const n = sleepStep(this.needs, dt, comfort + sleepBonus(this.data.buffs, Date.now()));
    this.data.hunger = n.hunger;
    this.data.energy = n.energy;
  }
}

export function tvTierOf(items: ReadonlyArray<{ kind: string }>): number {
  let best = -1;
  for (const p of items) {
    const t = furnitureDef(p.kind)?.tv;
    if (t !== undefined && t > best) best = t;
  }
  return best;
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export { CELL, FURNITURE };

// Your bag: what you bought in shops and have not used yet. Consumables (food, drinks, medicine, a cup of coffee beans) wait in
// the bag until you use them on the phone; keepsakes (a book, a toy, a ring) are yours to keep and give a one-time lift when bought.
import { isFx } from './goods';
import type { Offer } from './places';

export interface BagItem {
  /** `${shop}:${offer}` */
  key: string;
  name: string;
  qty: number;
  mood: number;
  fill: number;
  energy: number;
  kind: 'use' | 'keep';
  shop: string;
  /** What it does besides filling you up (see goods.ts). */
  fx?: string;
  /** What a shop pays for it back (keepsakes that hold their value). */
  sell?: number;
}
export type Bag = Record<string, BagItem>;
export const BAG_MAX = 60;

export const kindOf = (o: Pick<Offer, 'fill' | 'energy'>): 'use' | 'keep' => (o.fill > 0 || (o.energy ?? 0) > 0 ? 'use' : 'keep');

export const bagCount = (b: Bag): number => Object.values(b).reduce((s, i) => s + i.qty, 0);

/** Put goods in the bag; returns how many did not fit. */
export function stow(b: Bag, shop: string, offers: Offer[]): number {
  let lost = 0;
  for (const o of offers) {
    if (bagCount(b) >= BAG_MAX) {
      lost++;
      continue;
    }
    const key = `${shop}:${o.id}`;
    const have = b[key];
    if (have) have.qty++;
    else b[key] = { key, name: o.name, qty: 1, mood: o.mood, fill: o.fill, energy: o.energy ?? 0, kind: kindOf(o), shop };
  }
  return lost;
}

/** Take one of an item out of the bag. Returns it (so its effect can be applied), or null. */
export function takeOne(b: Bag, key: string): BagItem | null {
  const it = b[key];
  if (!it || it.qty < 1) return null;
  it.qty--;
  const out = { ...it };
  if (it.qty < 1) delete b[key];
  return out;
}

/** One piece of shop goods into the bag. */
export function stowGood(b: Bag, shop: string, g: { id: string; name: string; fill: number; mood: number; energy?: number; fx?: string; sell?: number }): boolean {
  if (bagCount(b) >= BAG_MAX) return false;
  const key = `${shop}:${g.id}`;
  const have = b[key];
  if (have) have.qty++;
  else b[key] = { key, name: g.name, qty: 1, mood: g.mood, fill: g.fill, energy: g.energy ?? 0, kind: g.fill > 0 || (g.energy ?? 0) > 0 || g.fx ? 'use' : 'keep', shop, ...(g.fx ? { fx: g.fx } : {}), ...(g.sell ? { sell: g.sell } : {}) };
  return true;
}

export function cleanBag(v: unknown): Bag {
  const out: Bag = {};
  if (!v || typeof v !== 'object') return out;
  let total = 0;
  for (const [k, r] of Object.entries(v as Record<string, unknown>).slice(0, 80)) {
    const o = r as Record<string, unknown>;
    const num = (x: unknown, lo: number, hi: number): number => (Number.isFinite(x) ? Math.max(lo, Math.min(hi, Number(x))) : 0);
    if (!o || typeof o.name !== 'string' || k.length > 40 || (o.kind !== 'use' && o.kind !== 'keep')) continue;
    const qty = Math.min(Math.floor(num(o.qty, 0, 99)), BAG_MAX - total);
    if (qty < 1) continue;
    total += qty;
    out[k] = { key: k, name: o.name.slice(0, 40), qty, mood: num(o.mood, -50, 50), fill: num(o.fill, 0, 100), energy: num(o.energy, -50, 100), kind: o.kind, shop: String(o.shop ?? '').slice(0, 24), ...(isFx(o.fx) ? { fx: o.fx } : {}), ...(num(o.sell, 0, 100000) > 0 ? { sell: Math.round(num(o.sell, 0, 100000)) } : {}) };
  }
  return out;
}

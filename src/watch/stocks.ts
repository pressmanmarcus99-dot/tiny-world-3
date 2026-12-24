// The Earth B&B stock market. Prices are a pure function of the clock (a new price every 15 seconds), so every player
// sees the same market without a server: slow trends, short wobbles and the odd news shock that fades away.
export interface StockDef {
  id: string;
  name: string;
  sector: string;
  base: number;
  /** how much it swings (1 = normal) */
  vol: number;
  blurb: string;
}
export const STOCKS: ReadonlyArray<StockDef> = [
  { id: 'HBR', name: 'Harbor Builders', sector: 'Construction', base: 84, vol: 1.0, blurb: 'Builds the Harbor Tower and half the town.' },
  { id: 'SKY', name: 'Skyline Air', sector: 'Airline & airport', base: 126, vol: 1.3, blurb: 'Flights and the ramp at Harbor Airport.' },
  { id: 'BRG', name: 'Burger Shack Foods', sector: 'Restaurant', base: 38, vol: 0.8, blurb: 'Steady, hungry customers.' },
  { id: 'MED', name: 'CityCare Health', sector: 'Hospital', base: 152, vol: 0.7, blurb: 'Hospitals and clinics. Calm.' },
  { id: 'SWP', name: 'SwiftPost Logistics', sector: 'Delivery', base: 57, vol: 1.1, blurb: 'Vans, parcels and buses.' },
  { id: 'VLT', name: 'Voltline Electric', sector: 'Electrical', base: 96, vol: 1.2, blurb: 'Wire, breakers and power.' },
  { id: 'FRM', name: 'Greenfield Farms', sector: 'Farming', base: 31, vol: 1.0, blurb: 'Tractors, crops and weather luck.' },
  { id: 'BNB', name: 'Earth B&B Holdings', sector: 'Hospitality', base: 210, vol: 1.6, blurb: 'Hosts of every stay in town. Jumpy.' },
];
export const TICK_MS = 15_000;
export const FEE = 0.005;
export const MAX_SHARES = 100_000;
export const stockById = (id: string): StockDef | undefined => STOCKS.find((s) => s.id === id);
export const tickAt = (ms: number): number => Math.floor(ms / TICK_MS);

/** A well-mixed number in [0,1) from two integers. */
function noise(a: number, b: number): number {
  let h = (Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const seedOf = (id: string): number => [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7);

export function stockPrice(id: string, tick: number): number {
  const def = stockById(id);
  if (!def) return 0;
  const s = seedOf(id);
  const ph = (k: number) => noise(s, 100 + k) * Math.PI * 2;
  const market = 0.1 * Math.sin(tick / 410 + 1.3); // everything moves a little together
  const trend = 0.2 * Math.sin(tick / (260 + (s & 127)) + ph(1)) + 0.12 * Math.sin(tick / (71 + (s & 31)) + ph(2));
  const wobble = 0.03 * Math.sin(tick / 9 + ph(3)) + 0.025 * (noise(s, tick) - 0.5) * 2;
  // news: roughly one tick in forty carries a shock that fades over the next forty
  let news = 0;
  for (let k = 0; k < 40; k++) {
    const t = tick - k;
    if (noise(s ^ 0x5bd1e995, t) < 0.025) news += (noise(s ^ 0x2545f491, t) - 0.5) * 0.36 * (1 - k / 40);
  }
  const p = def.base * Math.exp(def.vol * (trend + wobble + news) + market);
  return Math.max(1, Math.round(p * 100) / 100);
}

/** The last `n` prices up to and including `tick`, oldest first. */
export function stockHistory(id: string, tick: number, n = 40): number[] {
  const out: number[] = [];
  for (let i = n - 1; i >= 0; i--) out.push(stockPrice(id, tick - i));
  return out;
}

export interface Holding {
  shares: number;
  /** what you paid in total (fees included) */
  cost: number;
}
export function cleanHoldings(v: unknown): Record<string, Holding> {
  const out: Record<string, Holding> = {};
  if (!v || typeof v !== 'object') return out;
  for (const [id, h] of Object.entries(v as Record<string, unknown>)) {
    if (!stockById(id) || !h || typeof h !== 'object') continue;
    const sh = Math.floor(Number((h as Holding).shares));
    const cost = Number((h as Holding).cost);
    if (Number.isFinite(sh) && sh > 0 && Number.isFinite(cost) && cost >= 0) out[id] = { shares: Math.min(MAX_SHARES, sh), cost: Math.round(cost * 100) / 100 };
  }
  return out;
}

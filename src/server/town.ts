// The living town's shared state (kept by the server, saved with the accounts): how tall the Harbor Tower is, how many
// parcels went to real addresses, and which workplaces are owned by players. Pure helpers; Social owns the instance.
import { BUILDINGS, type Building } from '../watch/town';

export const TOWER_FLOORS = 20;
export const PALLETS_PER_FLOOR = 4;
export const OWNER_SHARE = 0.15;
export const BONUS_CHOICES = [0, 10, 20, 30];
export const MAX_FUNDS = 1_000_000;

export interface Contract {
  /** qualifying shifts needed, how many are done, the score that qualifies, and the reward the town pays the owner */
  need: number;
  have: number;
  minScore: number;
  reward: number;
}
export interface Business {
  owner: string;
  ownerName: string;
  /** money the owner put in to pay worker bonuses */
  funds: number;
  /** extra pay for workers, in percent of their shift pay, paid from `funds` */
  bonus: number;
  hiring: boolean;
  /** lifetime profit share and shifts worked here */
  profit: number;
  shifts: number;
  contract: Contract;
  contractsDone: number;
}
export interface TownState {
  pallets: number;
  towers: number;
  parcels: number;
  businesses: Record<string, Business>;
}

export const newTown = (): TownState => ({ pallets: 0, towers: 0, parcels: 0, businesses: {} });
export const workplace = (id: string): Building | undefined => BUILDINGS.find((b) => b.id === id && b.kind === 'job');
export const workplaceFor = (job: string): Building | undefined => BUILDINGS.find((b) => b.kind === 'job' && b.jobs?.includes(job));
/** What a workplace costs to buy: bigger buildings cost more. */
export const businessPrice = (b: Building): number => Math.round((3000 + b.h * 700 + (b.x1 - b.x0) * 60) / 100) * 100;
export const newContract = (done: number): Contract => ({ need: 5, have: 0, minScore: Math.min(250, 100 + done * 15), reward: 250 + done * 50 });

/** Floors of the current tower (0..TOWER_FLOORS) for a count of delivered pallets. */
export const towerFloors = (pallets: number): number => Math.min(TOWER_FLOORS, Math.floor((pallets % (TOWER_FLOORS * PALLETS_PER_FLOOR)) / PALLETS_PER_FLOOR));

export function cleanTown(raw: unknown): TownState {
  const t = newTown();
  if (!raw || typeof raw !== 'object') return t;
  const r = raw as Partial<TownState>;
  const n = (v: unknown, hi = 1e9) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(hi, Math.floor(v))) : 0);
  t.pallets = n(r.pallets);
  t.towers = n(r.towers, 1e6);
  t.parcels = n(r.parcels);
  for (const [k, b] of Object.entries(r.businesses ?? {})) {
    if (!workplace(k) || !b || typeof b.owner !== 'string') continue;
    const done = n(b.contractsDone, 1e6);
    const c = b.contract;
    t.businesses[k] = {
      owner: b.owner,
      ownerName: typeof b.ownerName === 'string' ? b.ownerName.slice(0, 24) : 'Someone',
      funds: n(b.funds, MAX_FUNDS),
      bonus: BONUS_CHOICES.includes(b.bonus) ? b.bonus : 0,
      hiring: b.hiring !== false,
      profit: n(b.profit),
      shifts: n(b.shifts),
      contract: c && typeof c === 'object' ? { need: Math.max(1, n(c.need, 50)), have: n(c.have, 50), minScore: n(c.minScore, 1000), reward: n(c.reward, 100000) } : newContract(done),
      contractsDone: done,
    };
  }
  return t;
}

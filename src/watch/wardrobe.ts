// Clothes, hair and shoes: what exists, what it costs, how a look is written down so other players can see it, and
// what shoes do (some make you faster on foot). Pure data, shared by the game, the store and the server.

export type Slot = 'hair' | 'top' | 'bottom' | 'hat' | 'glasses' | 'shoes';
export interface WearItem {
  id: string;
  name: string;
  /** 0 means everybody has it from the start */
  price: number;
  /** shoes only: walking and running speed relative to plain trainers */
  speed?: number;
  blurb?: string;
}

export const SKINS = [0xf7d8c0, 0xf0c9a8, 0xe0ac88, 0xc68a62, 0xa86f4c, 0x8a5a3c, 0x6a4128, 0x4a2c1c];
export const HAIR_COLORS = [0x111111, 0x2a1d14, 0x5a3a20, 0x8a4a2a, 0xc9a24a, 0xe8d08a, 0xb0b0b0, 0xf2f2f2, 0xc03030, 0x3a6ad0, 0x3aa05a, 0xc45b9a];
export const PALETTE = [
  0xf2f2f2, 0x9aa0a8, 0x2a2d33, 0xc03030, 0xe8662a, 0xe8b82a, 0x7ac040, 0x2f8f4f, 0x2fa8a8, 0x3a8fd8, 0x2a4fa0, 0x6a3fb0,
  0xc45b9a, 0xf09ab8, 0x8a5a3c, 0xd8c8a0, 0x1a2a4a, 0x5a6a3a, 0xff3a8a, 0x3affc8, 0xc8ff3a, 0xff9a3a, 0xa0e8ff, 0xffd84a,
];

export const HAIR: WearItem[] = ['bald', 'buzz', 'short', 'long', 'spiky', 'bun', 'afro', 'mohawk', 'ponytail', 'bob'].map((id) => ({ id, name: id[0].toUpperCase() + id.slice(1), price: 0 }));
export const TOPS: WearItem[] = [
  { id: 'tee', name: 'T-shirt', price: 0 },
  { id: 'tank', name: 'Tank top', price: 10 },
  { id: 'vest', name: 'Waistcoat', price: 30 },
  { id: 'polo', name: 'Polo shirt', price: 25 },
  { id: 'jersey', name: 'Sports jersey', price: 35 },
  { id: 'hoodie', name: 'Hoodie', price: 45 },
  { id: 'overalls', name: 'Overalls', price: 40 },
  { id: 'labcoat', name: 'Lab coat', price: 55 },
  { id: 'jacket', name: 'Jacket', price: 80 },
  { id: 'suit', name: 'Suit jacket & tie', price: 150 },
];
export const BOTTOMS: WearItem[] = [
  { id: 'jeans', name: 'Jeans', price: 0 },
  { id: 'shorts', name: 'Shorts', price: 15 },
  { id: 'skirt', name: 'Skirt', price: 25 },
  { id: 'joggers', name: 'Joggers', price: 30 },
  { id: 'cargo', name: 'Cargo pants', price: 40 },
  { id: 'kilt', name: 'Kilt', price: 45 },
  { id: 'slacks', name: 'Suit trousers', price: 55 },
];
export const HATS: WearItem[] = [
  { id: 'none', name: 'No hat', price: 0 },
  { id: 'headband', name: 'Headband', price: 8 },
  { id: 'beanie', name: 'Beanie', price: 12 },
  { id: 'cap', name: 'Baseball cap', price: 15 },
  { id: 'sunhat', name: 'Sun hat', price: 20 },
  { id: 'chef', name: 'Chef hat', price: 25 },
  { id: 'hardhat', name: 'Hard hat', price: 35 },
  { id: 'fedora', name: 'Fedora', price: 40 },
  { id: 'helmet', name: 'Helmet', price: 60 },
  { id: 'cowboy', name: 'Cowboy hat', price: 70 },
  { id: 'tophat', name: 'Top hat', price: 90 },
  { id: 'crown', name: 'Golden crown', price: 500 },
];
export const GLASSES: WearItem[] = [
  { id: 'none', name: 'No glasses', price: 0 },
  { id: 'round', name: 'Round glasses', price: 20 },
  { id: 'shades', name: 'Sunglasses', price: 35 },
  { id: 'visor', name: 'Sports visor', price: 40 },
  { id: 'goggles', name: 'Goggles', price: 60 },
  { id: 'monocle', name: 'Monocle', price: 80 },
];
/** Shoes. `speed` multiplies how fast you walk and run in the open world; plain trainers are the baseline. */
export const SHOES: WearItem[] = [
  { id: 'trainers', name: 'Plain trainers', price: 0, speed: 1, blurb: 'What you start with.' },
  { id: 'flip', name: 'Flip-flops', price: 10, speed: 0.95, blurb: 'Comfy. Not built for hurrying.' },
  { id: 'jelly', name: 'Jelly shoes', price: 25, speed: 1.01 },
  { id: 'slides', name: 'Pool slides', price: 15, speed: 0.97 },
  { id: 'sandals', name: 'Sandals', price: 20, speed: 0.98 },
  { id: 'canvas', name: 'Canvas low-tops', price: 30, speed: 1.02 },
  { id: 'wellies', name: 'Wellington boots', price: 35, speed: 1.0 },
  { id: 'clogs', name: 'Wooden clogs', price: 40, speed: 0.99 },
  { id: 'loafers', name: 'Loafers', price: 60, speed: 1.0 },
  { id: 'boots', name: 'Work boots', price: 70, speed: 1.03 },
  { id: 'skate', name: 'Skate shoes', price: 80, speed: 1.04 },
  { id: 'heels', name: 'High heels', price: 90, speed: 0.96, blurb: 'Stylish, slow.' },
  { id: 'hiking', name: 'Hiking boots', price: 110, speed: 1.08 },
  { id: 'hightop', name: 'High-tops', price: 120, speed: 1.07 },
  { id: 'cleats', name: 'Football cleats', price: 130, speed: 1.1 },
  { id: 'cowboy', name: 'Cowboy boots', price: 140, speed: 1.0 },
  { id: 'court', name: 'Court kicks', price: 150, speed: 1.09 },
  { id: 'runner', name: 'Road runners', price: 160, speed: 1.12, blurb: 'Light and fast.' },
  { id: 'trail', name: 'Trail blazers', price: 180, speed: 1.14 },
  { id: 'sprint', name: 'Sprint spikes', price: 260, speed: 1.2, blurb: 'For people who are late.' },
  { id: 'roller', name: 'Roller skates', price: 320, speed: 1.25 },
  { id: 'neon', name: 'Neon racers', price: 400, speed: 1.18 },
  { id: 'moon', name: 'Moon boots', price: 600, speed: 1.3, blurb: 'Bouncy.' },
  { id: 'rocket', name: 'Rocket boots', price: 900, speed: 1.45, blurb: 'Not recommended near crowds.' },
  { id: 'gold', name: 'Golden trainers', price: 1000, speed: 1.35, blurb: 'Solid gold. Probably.' },
  { id: 'winged', name: 'Winged sandals', price: 1500, speed: 1.5, blurb: 'The fastest feet in town.' },
];

const ITEMS: Record<Slot, WearItem[]> = { hair: HAIR, top: TOPS, bottom: BOTTOMS, hat: HATS, glasses: GLASSES, shoes: SHOES };
export const itemsFor = (slot: Slot): WearItem[] => ITEMS[slot];
export const wearItem = (slot: Slot, id: string): WearItem | undefined => ITEMS[slot].find((i) => i.id === id);
export const shoeSpeed = (id: string): number => wearItem('shoes', id)?.speed ?? 1;
/** The key under which an owned item is saved. */
export const wearKey = (slot: Slot, id: string): string => `${slot}:${id}`;

export interface Look {
  skin: number;
  hair: string;
  hairColor: number;
  top: string;
  topColor: number;
  bottom: string;
  bottomColor: number;
  hat: string;
  hatColor: number;
  glasses: string;
  shoes: string;
  shoeColor: number;
}

export const defaultLook = (id = 0): Look => ({
  skin: Math.abs(id) % SKINS.length,
  hair: HAIR[2 + (Math.abs(id) % 4)].id,
  hairColor: Math.abs(id * 7 + 3) % HAIR_COLORS.length,
  top: 'tee',
  topColor: [9, 3, 7, 5, 11, 8, 12, 4][Math.abs(id) % 8],
  bottom: 'jeans',
  bottomColor: 16,
  hat: 'none',
  hatColor: 3,
  glasses: 'none',
  shoes: 'trainers',
  shoeColor: 0,
});

const int = (v: unknown, n: number): number | null => (typeof v === 'string' && /^\d{1,3}$/.test(v) && Number(v) < n ? Number(v) : null);
const known = (slot: Slot, v: string): string | null => (wearItem(slot, v) ? v : null);

/** A look as a short string (it travels with your position so everyone sees you in your clothes). */
export function encodeLook(l: Look): string {
  return [l.skin, l.hair, l.hairColor, l.top, l.topColor, l.bottom, l.bottomColor, l.hat, l.hatColor, l.glasses, l.shoes, l.shoeColor].join('.');
}
/** Parse and validate; anything unknown makes the whole look invalid. */
export function decodeLook(s: unknown): Look | null {
  if (typeof s !== 'string' || s.length > 120) return null;
  const p = s.split('.');
  if (p.length !== 12) return null;
  const skin = int(p[0], SKINS.length);
  const hair = known('hair', p[1]);
  const hairColor = int(p[2], HAIR_COLORS.length);
  const top = known('top', p[3]);
  const topColor = int(p[4], PALETTE.length);
  const bottom = known('bottom', p[5]);
  const bottomColor = int(p[6], PALETTE.length);
  const hat = known('hat', p[7]);
  const hatColor = int(p[8], PALETTE.length);
  const glasses = known('glasses', p[9]);
  const shoes = known('shoes', p[10]);
  const shoeColor = int(p[11], PALETTE.length);
  if (skin === null || !hair || hairColor === null || !top || topColor === null || !bottom || bottomColor === null || !hat || hatColor === null || !glasses || !shoes || shoeColor === null) return null;
  return { skin, hair, hairColor, top, topColor, bottom, bottomColor, hat, hatColor, glasses, shoes, shoeColor };
}

/** Do you own it? Free items always; others once bought. */
export const owns = (owned: ReadonlyArray<string>, slot: Slot, id: string): boolean => (wearItem(slot, id)?.price ?? 1) === 0 || owned.includes(wearKey(slot, id));

/** A look you may actually wear: anything you do not own is swapped for the free default of that slot. */
export function wearable(l: Look, owned: ReadonlyArray<string>): Look {
  const d = defaultLook();
  const pick = (slot: Slot, id: string, fallback: string) => (owns(owned, slot, id) ? id : fallback);
  return { ...l, hair: pick('hair', l.hair, d.hair), top: pick('top', l.top, 'tee'), bottom: pick('bottom', l.bottom, 'jeans'), hat: pick('hat', l.hat, 'none'), glasses: pick('glasses', l.glasses, 'none'), shoes: pick('shoes', l.shoes, 'trainers') };
}

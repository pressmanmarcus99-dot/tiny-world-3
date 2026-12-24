/**
 * Game consoles. A console is furniture; put one within CONSOLE_REACH of a TV in the same home and it is "hooked up":
 * that TV gets a Games channel that plays the 3D battle royale (public/br, built from games/br-game).
 * On a console no Fake-Bucks are won by playing; they are bought with game cash (FB_PACKS) in the phone Store.
 */
import { furnitureDef } from './catalog';
import { footprint, type Placed } from './layout';
import { CELL } from './catalog';

/** How close (metres, centre to centre) a console must be to a TV to be connected to it. */
export const CONSOLE_REACH = 4;

export interface FbPack {
  id: string;
  fb: number;
  price: number;
}
/** Fake-Bucks for sale: a bigger pack is a better deal. (The premium pass costs 950 FB in the game.) */
export const FB_PACKS: ReadonlyArray<FbPack> = [
  { id: 'fb100', fb: 100, price: 250 },
  { id: 'fb500', fb: 500, price: 1100 },
  { id: 'fb1000', fb: 1000, price: 2000 },
];
export function fbPack(id: string): FbPack | undefined {
  return FB_PACKS.find((p) => p.id === id);
}

function centre(it: Placed): { x: number; y: number } {
  const fp = footprint(it.kind, it.rot);
  return { x: (it.x + fp.w / 2) * CELL, y: (it.y + fp.d / 2) * CELL };
}

/** The console and TV that are connected, if any: the nearest TV within reach of any console. */
export function hookup(items: ReadonlyArray<Placed>): { console: Placed; tv: Placed } | null {
  let best: { console: Placed; tv: Placed } | null = null;
  let bestD = Infinity;
  for (const c of items) {
    if (!furnitureDef(c.kind)?.console) continue;
    const cp = centre(c);
    for (const t of items) {
      if (furnitureDef(t.kind)?.tv === undefined) continue;
      const tp = centre(t);
      const d = Math.hypot(cp.x - tp.x, cp.y - tp.y);
      if (d <= CONSOLE_REACH && d < bestD) {
        best = { console: c, tv: t };
        bestD = d;
      }
    }
  }
  return best;
}

export const hasConsoleTv = (items: ReadonlyArray<Placed>): boolean => hookup(items) !== null;

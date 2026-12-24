// Work clothes: on shift you wear your workplace's uniform (your own skin and hair stay yours). Pure data.
import { defaultLook, type Look } from './wardrobe';

type Parts = Partial<Pick<Look, 'top' | 'topColor' | 'bottom' | 'bottomColor' | 'hat' | 'hatColor' | 'glasses' | 'shoes' | 'shoeColor'>>;
// colour indexes: see PALETTE in wardrobe.ts (0 white, 3 red, 4 orange, 5 yellow, 7 green, 9 blue, 10 dark blue, 14 brown, 15 tan, 16 navy, 2 black, 1 grey)
const U: Record<string, Parts> = {
  forklift: { top: 'overalls', topColor: 4, bottom: 'cargo', bottomColor: 4, hat: 'hardhat', hatColor: 5, shoes: 'boots', shoeColor: 14 },
  crane: { top: 'vest', topColor: 5, bottom: 'cargo', bottomColor: 16, hat: 'hardhat', hatColor: 0, glasses: 'goggles', shoes: 'boots', shoeColor: 2 },
  mower: { top: 'tee', topColor: 7, bottom: 'shorts', bottomColor: 15, hat: 'cap', hatColor: 7, shoes: 'trainers', shoeColor: 14 },
  carsales: { top: 'suit', topColor: 16, bottom: 'slacks', bottomColor: 16, shoes: 'boots', shoeColor: 2 },
  flight: { top: 'suit', topColor: 16, bottom: 'slacks', bottomColor: 16, hat: 'cap', hatColor: 16, shoes: 'boots', shoeColor: 2 },
  baggage: { top: 'vest', topColor: 23, bottom: 'cargo', bottomColor: 16, hat: 'cap', hatColor: 16, shoes: 'boots', shoeColor: 2 },
  kitchen: { top: 'labcoat', topColor: 0, bottom: 'slacks', bottomColor: 2, hat: 'chef', hatColor: 0, shoes: 'clogs', shoeColor: 0 },
  supermarket: { top: 'polo', topColor: 7, bottom: 'slacks', bottomColor: 16, hat: 'cap', hatColor: 7 },
  hotel: { top: 'vest', topColor: 16, bottom: 'slacks', bottomColor: 16, shoes: 'loafers', shoeColor: 2 },
  hospital: { top: 'labcoat', topColor: 8, bottom: 'slacks', bottomColor: 8, shoes: 'clogs', shoeColor: 0 },
  school: { top: 'polo', topColor: 9, bottom: 'slacks', bottomColor: 15, glasses: 'round' },
  automotive: { top: 'overalls', topColor: 9, bottom: 'jeans', bottomColor: 10, hat: 'cap', hatColor: 3, shoes: 'boots', shoeColor: 2 },
  electrical: { top: 'overalls', topColor: 1, bottom: 'cargo', bottomColor: 2, hat: 'hardhat', hatColor: 0, glasses: 'goggles', shoes: 'boots', shoeColor: 14 },
  plumbing: { top: 'overalls', topColor: 10, bottom: 'jeans', bottomColor: 10, hat: 'cap', hatColor: 9, shoes: 'boots', shoeColor: 14 },
  media: { top: 'tee', topColor: 2, bottom: 'jeans', bottomColor: 2, hat: 'headband', hatColor: 3, shoes: 'skate', shoeColor: 2 },
  entertainment: { top: 'jersey', topColor: 3, bottom: 'shorts', bottomColor: 0, hat: 'cap', hatColor: 3 },
  delivery: { top: 'polo', topColor: 14, bottom: 'cargo', bottomColor: 14, hat: 'cap', hatColor: 14 },
  transit: { top: 'jacket', topColor: 9, bottom: 'slacks', bottomColor: 16, hat: 'cap', hatColor: 9, shoes: 'loafers', shoeColor: 2 },
  waste: { top: 'vest', topColor: 4, bottom: 'cargo', bottomColor: 7, hat: 'hardhat', hatColor: 4, shoes: 'boots', shoeColor: 2 },
  fire: { top: 'jacket', topColor: 5, bottom: 'cargo', bottomColor: 5, hat: 'helmet', hatColor: 3, shoes: 'boots', shoeColor: 2 },
  police: { top: 'jacket', topColor: 16, bottom: 'slacks', bottomColor: 16, hat: 'cap', hatColor: 16, shoes: 'boots', shoeColor: 2 },
  farming: { top: 'overalls', topColor: 9, bottom: 'jeans', bottomColor: 10, hat: 'cowboy', hatColor: 15, shoes: 'wellies', shoeColor: 7 },
  fishing: { top: 'hoodie', topColor: 4, bottom: 'cargo', bottomColor: 17, hat: 'beanie', hatColor: 16, shoes: 'wellies', shoeColor: 5 },
};

/** The uniform for a job on top of your own look (skin and hair), or null when the job has none. */
export function uniformLook(job: string, mine: Look | null, avatarId: number): Look | null {
  const u = U[job];
  if (!u) return null;
  const base = mine ?? defaultLook(avatarId);
  return { ...base, hat: 'none', glasses: 'none', ...u };
}
export const uniformJobs = (): string[] => Object.keys(U);

// The wider world: continents, countries and cities, how far apart they are, and what each city offers a visitor. Harborview is the
// city you play in (it has the shops, jobs and homes); the others are places to travel to, rent a flat in and take a holiday in.
// Coordinates are kilometres on a flat map.
export interface Continent {
  id: string;
  name: string;
}
export interface Country {
  id: string;
  name: string;
  continent: string;
}
export interface Activity {
  id: string;
  name: string;
  price: number;
  mood: number;
  fill: number;
  energy: number;
}
export interface City {
  id: string;
  name: string;
  country: string;
  x: number;
  y: number;
  coastal: boolean;
  airport: boolean;
  /** Economy tier 0..5: village to elite enclave (see TIERS). */
  tier: number;
  /** Cost of living and prices, from the tier (1 = a tier-2 city like Harborview). */
  cost: number;
  /** Scenery tag for the postcard view. */
  look: 'harbor' | 'mountain' | 'desert' | 'snow' | 'tropic' | 'plain';
  blurb: string;
  acts: Activity[];
}
export const HOME_CITY = 'harborview';
export const CONTINENTS: ReadonlyArray<Continent> = [
  { id: 'aurelia', name: 'Aurelia' },
  { id: 'boreas', name: 'Boreas' },
  { id: 'meridia', name: 'Meridia' },
  { id: 'oceana', name: 'Oceana' },
];
const HAND_COUNTRIES: Country[] = [
  { id: 'westland', name: 'Westland', continent: 'aurelia' },
  { id: 'eastmark', name: 'Eastmark', continent: 'aurelia' },
  { id: 'nordhaven', name: 'Nordhaven', continent: 'boreas' },
  { id: 'sandara', name: 'Sandara', continent: 'meridia' },
];
const a = (id: string, name: string, price: number, mood: number, fill = 0, energy = 0): Activity => ({ id, name, price, mood, fill, energy });
const HAND: City[] = [
  { id: 'harborview', name: 'Harborview', country: 'westland', x: 0, y: 0, coastal: true, airport: true, tier: 2, cost: 1, look: 'harbor', blurb: 'Home: the city with your house, your job and your friends.', acts: [] },
  { id: 'sunport', name: 'Sunport', country: 'westland', x: -180, y: 300, coastal: true, airport: true, tier: 1, cost: 1, look: 'harbor', blurb: 'A sunny port town of fish markets and boardwalks.', acts: [a('beach', 'Boardwalk and beach day', 25, 8), a('fish', 'Fish market lunch', 18, 4, 40), a('sail', 'Harbour sailing trip', 60, 12, 0, -8)] },
  { id: 'pinecrest', name: 'Pinecrest', country: 'westland', x: 260, y: 140, coastal: false, airport: false, tier: 0, cost: 1, look: 'mountain', blurb: 'A quiet mountain village among the pines. Cheap, calm, and only reachable by rail.', acts: [a('hike', 'Mountain hike', 0, 9, 0, -12), a('spa', 'Thermal spa', 45, 11, 0, 10), a('cabin', 'Cabin supper', 22, 5, 45)] },
  { id: 'kaelmouth', name: 'Kaelmouth', country: 'eastmark', x: 900, y: 80, coastal: true, airport: true, tier: 2, cost: 1, look: 'harbor', blurb: 'Eastmark\u2019s old trading port, all cobbles and cranes.', acts: [a('museum', 'Maritime museum', 15, 6), a('tour', 'Old town food tour', 40, 8, 55), a('night', 'Harbour nightlife', 55, 9, 0, -10)] },
  { id: 'velden', name: 'Velden', country: 'eastmark', x: 1100, y: 420, coastal: false, airport: true, tier: 3, cost: 1, look: 'plain', blurb: 'The Eastmark capital: galleries, opera and a lot of trams.', acts: [a('gallery', 'National gallery', 20, 7), a('opera', 'Opera night', 120, 14), a('cafe', 'Grand café', 28, 5, 40)] },
  { id: 'lindenau', name: 'Lindenau', country: 'eastmark', x: 1400, y: 150, coastal: true, airport: true, tier: 1, cost: 1, look: 'plain', blurb: 'Lime-tree boulevards and a beach on the Eastern Sea.', acts: [a('beach', 'Baltic-style beach day', 18, 8), a('bike', 'Bike the boulevards', 10, 6, 0, -6), a('amber', 'Amber market and pastries', 20, 5, 35)] },
  { id: 'frostholm', name: 'Frostholm', country: 'nordhaven', x: 400, y: -2600, coastal: true, airport: true, tier: 3, cost: 1, look: 'snow', blurb: 'A fjord city under the northern lights.', acts: [a('aurora', 'Northern lights cruise', 90, 15), a('sauna', 'Lakeside sauna', 30, 9, 0, 8), a('ski', 'Day on the slopes', 85, 13, 0, -14)] },
  { id: 'nordvik', name: 'Nordvik', country: 'nordhaven', x: 700, y: -2900, coastal: true, airport: true, tier: 2, cost: 1, look: 'snow', blurb: 'Fishing harbour at the top of the world.', acts: [a('whale', 'Whale watching', 80, 14), a('stew', 'Fisherman\u2019s stew', 24, 5, 50), a('ice', 'Ice-fishing day', 35, 7, 0, -6)] },
  { id: 'skarn', name: 'Skarn', country: 'nordhaven', x: 900, y: -2500, coastal: false, airport: true, tier: 1, cost: 1, look: 'snow', blurb: 'An inland mining town turned ski resort.', acts: [a('ski', 'Day on the slopes', 70, 12, 0, -14), a('mine', 'Old mine tour', 18, 6), a('hot', 'Hot chocolate and cake', 12, 4, 30)] },
  { id: 'sandrift', name: 'Sandrift', country: 'sandara', x: 3200, y: 1400, coastal: true, airport: true, tier: 1, cost: 1, look: 'desert', blurb: 'A dune-side port with spice markets.', acts: [a('bazaar', 'Spice bazaar', 15, 6, 25), a('camel', 'Dune camel ride', 45, 11, 0, -8), a('dhow', 'Sunset dhow sail', 50, 10)] },
  { id: 'palmara', name: 'Palmara', country: 'sandara', x: 3500, y: 1800, coastal: true, airport: true, tier: 2, cost: 1, look: 'tropic', blurb: 'Palm-fringed beaches and warm water.', acts: [a('dive', 'Reef dive', 95, 15, 0, -10), a('beach', 'Beach day', 15, 9), a('bbq', 'Beach barbecue', 32, 7, 55)] },
  { id: 'solis', name: 'Solis', country: 'sandara', x: 3900, y: 1500, coastal: false, airport: true, tier: 1, cost: 1, look: 'desert', blurb: 'A desert city of mosaics and rooftop gardens.', acts: [a('mosaic', 'Mosaic workshop', 25, 7), a('roof', 'Rooftop dinner', 48, 8, 50), a('dunes', 'Dune buggy', 70, 12, 0, -10)] },
];


// ------------------------------------------------------------------ economy tiers
export interface Tier {
  name: string;
  /** Prices and rents against a tier-2 city. */
  cost: number;
  /** What a shift pays there against Harborview's rate (Harborview is a tier-2 city: 1.0). */
  pay: number;
  /** To go there you must once have been worth this much (money, cars and shares), and have visited `visits` cities of the tier below. */
  worth: number;
  visits: number;
}
export const TIERS: ReadonlyArray<Tier> = [
  { name: 'Village', cost: 0.6, pay: 0.7, worth: 0, visits: 0 },
  { name: 'Town', cost: 0.8, pay: 0.85, worth: 500, visits: 0 },
  { name: 'City', cost: 1, pay: 1, worth: 5_000, visits: 2 },
  { name: 'Metropolis', cost: 1.5, pay: 1.3, worth: 40_000, visits: 3 },
  { name: 'Capital', cost: 2.4, pay: 1.7, worth: 250_000, visits: 3 },
  { name: 'Elite enclave', cost: 4, pay: 2.3, worth: 1_000_000, visits: 3 },
];
export const payMul = (tier: number): number => TIERS[Math.max(0, Math.min(5, Math.floor(tier)))].pay;

// ------------------------------------------------------------------ the generated world
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const FLAVOUR: Record<string, { start: string[]; mid: string[]; end: string[] }> = {
  aurelia: { start: ['Ash', 'Bran', 'Cal', 'Dun', 'Elm', 'Fen', 'Gar', 'Hol', 'Kir', 'Lin', 'Mor', 'Nor', 'Os', 'Pen', 'Rad', 'Stan', 'Tor', 'Wex'], mid: ['', 'e', 'a', 'en', 'ing'], end: ['ford', 'ton', 'bury', 'field', 'haven', 'wick', 'stead', 'mere', 'gate', 'dale'] },
  boreas: { start: ['Frost', 'Ska', 'Nor', 'Vik', 'Hel', 'Bjorn', 'Sol', 'Ulf', 'Tor', 'Ys', 'Kal', 'Rav'], mid: ['', 'a', 'e', 'en'], end: ['heim', 'vik', 'fjord', 'berg', 'holm', 'by', 'strand', 'nes', 'stad'] },
  meridia: { start: ['Zan', 'Sah', 'Mar', 'Qa', 'Kha', 'Tam', 'Ras', 'Nub', 'Ibi', 'Dah', 'Al', 'Sef'], mid: ['', 'a', 'i', 'ar'], end: ['ra', 'bad', 'ur', 'ya', 'mir', 'sa', 'tan', 'dar', 'ket'] },
  oceana: { start: ['Ta', 'Ko', 'Ma', 'Pe', 'Lu', 'Fa', 'Ha', 'No', 'Ra', 'Va', 'Ke', 'Mo'], mid: ['', 'ki', 'ra', 'lo', 'na'], end: ['mu', 'wai', 'pau', 'lani', 'toa', 'rea', 'kai', 'moa', 'hiki'] },
};
const COUNTRY_NAMES: Record<string, string[]> = {
  aurelia: ['Veyra'],
  boreas: ['Kalmar', 'Thule'],
  meridia: ['Zanthe', 'Ombra'],
  oceana: ['Tamari', 'Korvo', 'Pelau'],
};
const ORIGIN: Record<string, [number, number, number]> = { aurelia: [0, 0, 1500], boreas: [300, -2700, 1200], meridia: [3500, 1500, 1300], oceana: [-4500, 900, 1400] };
const LOOKS: Record<string, City['look'][]> = { aurelia: ['plain', 'harbor', 'mountain', 'plain'], boreas: ['snow', 'snow', 'mountain', 'harbor'], meridia: ['desert', 'tropic', 'desert', 'plain'], oceana: ['tropic', 'tropic', 'harbor', 'mountain'] };
const THINGS: Record<City['look'], Array<[string, number, number, number, number]>> = {
  // name, price, mood, fill, energy at a tier-2 city
  harbor: [['Harbour boat trip', 40, 9, 0, -4], ['Fish market lunch', 18, 5, 40, 0], ['Lighthouse climb', 6, 6, 0, -8], ['Waterfront walk', 0, 4, 0, -3], ['Maritime museum', 15, 6, 0, 0], ['Dockside live music', 30, 8, 0, -4]],
  mountain: [['Mountain hike', 0, 9, 0, -12], ['Cable car ride', 35, 9, 0, 0], ['Thermal spa', 45, 11, 0, 10], ['Alpine supper', 24, 6, 45, 0], ['Climbing wall', 20, 7, 0, -10], ['Viewpoint picnic', 8, 6, 20, 0]],
  desert: [['Dune ride', 55, 11, 0, -10], ['Spice bazaar', 15, 6, 25, 0], ['Rooftop dinner', 48, 8, 50, 0], ['Mosaic workshop', 25, 7, 0, 0], ['Oasis swim', 12, 7, 0, -4], ['Stargazing tour', 30, 9, 0, 0]],
  snow: [['Day on the slopes', 80, 13, 0, -14], ['Sauna and ice plunge', 30, 9, 0, 8], ['Northern lights tour', 90, 15, 0, 0], ['Hearty stew', 24, 5, 50, 0], ['Sled ride', 35, 9, 0, -6], ['Hot chocolate and cake', 12, 4, 30, 0]],
  tropic: [['Reef dive', 95, 15, 0, -10], ['Beach day', 15, 9, 0, 0], ['Beach barbecue', 32, 7, 55, 0], ['Island hop', 60, 11, 0, -6], ['Surf lesson', 40, 10, 0, -10], ['Fruit market', 10, 5, 25, 0]],
  plain: [['City gallery', 20, 7, 0, 0], ['Grand café', 28, 5, 40, 0], ['Guided walking tour', 18, 6, 0, -4], ['Theatre night', 60, 11, 0, 0], ['Bike the boulevards', 10, 6, 0, -6], ['Street food crawl', 22, 7, 45, 0]],
};
const BLURB: Record<City['look'], string[]> = {
  harbor: ['A working port with a lively waterfront.', 'Cranes, gulls and a fish market at dawn.'],
  mountain: ['A mountain town with clean air and long views.', 'Pine slopes and wood-smoke.'],
  desert: ['A sun-baked city of rooftops and bazaars.', 'Mosaics, markets and evening breezes.'],
  snow: ['A snowbound town under big skies.', 'Brightly painted houses against the snow.'],
  tropic: ['Palm trees, warm water and slow afternoons.', 'A relaxed island town.'],
  plain: ['A tidy inland city of squares and tram lines.', 'Old town, new town and a good café on every corner.'],
};
const SIZE_WORD = ['hamlet', 'small town', 'city', 'big city', 'great capital', 'glittering enclave'];

function generate(): { cities: City[]; countries: Country[] } {
  const countries: Country[] = [...HAND_COUNTRIES];
  const cities: City[] = [...HAND];
  const used = new Set(cities.map((c) => c.id));
  let cn = 0;
  for (const cont of CONTINENTS) {
    for (const name of COUNTRY_NAMES[cont.id] ?? []) countries.push({ id: name.toLowerCase(), name, continent: cont.id });
  }
  const perCont = 36;
  for (const cont of CONTINENTS) {
    const r = rng(1009 * (CONTINENTS.indexOf(cont) + 3));
    const mine = countries.filter((c) => c.continent === cont.id);
    const f = FLAVOUR[cont.id];
    const [ox, oy, spread] = ORIGIN[cont.id];
    let have = cities.filter((c) => countries.find((k) => k.id === c.country)?.continent === cont.id).length;
    while (have < perCont) {
      const country = mine[Math.floor(r() * mine.length)];
      const name = f.start[Math.floor(r() * f.start.length)] + f.mid[Math.floor(r() * f.mid.length)] + f.end[Math.floor(r() * f.end.length)];
      const id = name.toLowerCase();
      if (used.has(id)) continue;
      used.add(id);
      // a lopsided spread of economies: plenty of villages and towns, a few elite enclaves
      const roll = r();
      const tier = roll < 0.28 ? 0 : roll < 0.54 ? 1 : roll < 0.76 ? 2 : roll < 0.9 ? 3 : roll < 0.97 ? 4 : 5;
      const looks = LOOKS[cont.id];
      const look = looks[Math.floor(r() * looks.length)];
      const coastal = (look === 'harbor' || look === 'tropic') ? r() < 0.85 : r() < (tier >= 3 ? 0.4 : 0.2);
      const airport = r() < [0.1, 0.45, 0.8, 1, 1, 1][tier];
      const picks = [...THINGS[look]].sort(() => r() - 0.5).slice(0, 3 + Math.floor(tier / 2));
      const cost = TIERS[tier].cost;
      const acts: Activity[] = picks.map((p, i) => ({ id: `a${i}`, name: p[0], price: Math.round(p[1] * 10) / 10, mood: Math.round(p[2] * (1 + 0.13 * tier)), fill: p[3], energy: p[4] }));
      void cost;
      cities.push({ id, name, country: country.id, x: Math.round(ox + (r() - 0.5) * 2 * spread), y: Math.round(oy + (r() - 0.5) * 2 * spread * 0.8), coastal, airport, tier, cost: 1, look, blurb: `${BLURB[look][Math.floor(r() * 2)]} A ${SIZE_WORD[tier]} in ${country.name}.`, acts });
      have++;
      cn++;
    }
  }
  void cn;
  for (const c of cities) c.cost = TIERS[c.tier].cost;
  return { cities, countries };
}
const WORLD = generate();
export const CITIES: ReadonlyArray<City> = WORLD.cities;
export const COUNTRIES: ReadonlyArray<Country> = WORLD.countries;
const CITY_MAP = new Map(CITIES.map((c) => [c.id, c]));
export const cityOf = (id: string): City | undefined => CITY_MAP.get(id);
export const countryOf = (c: City): Country => COUNTRIES.find((x) => x.id === c.country) as Country;
export const continentOf = (c: City): string => countryOf(c).continent;
export const km = (a: City, b: City): number => Math.hypot(a.x - b.x, a.y - b.y);

export type Mode = 'train' | 'boat' | 'plane';
export const MODE_INFO: Record<Mode, { name: string; icon: string; speed: number; perKm: number; base: number; min: number; wait: number }> = {
  // speed is in km per game hour: one real minute is one game hour, so a journey is minutes of real time you can spend walking about the vehicle.
  train: { name: 'Train', icon: '🚆', speed: 300, perKm: 0.08, base: 0, min: 8, wait: 0.15 },
  boat: { name: 'Ferry', icon: '⛴️', speed: 120, perKm: 0.05, base: 0, min: 15, wait: 0.3 },
  plane: { name: 'Flight', icon: '✈️', speed: 1000, perKm: 0.12, base: 55, min: 80, wait: 1.5 },
};
/** Which ways lead from one city to another. Trains stay on a continent, ferries join ports, planes join airports. */
export function modesBetween(from: string, to: string): Mode[] {
  const a = cityOf(from);
  const b = cityOf(to);
  if (!a || !b || a.id === b.id) return [];
  const out: Mode[] = [];
  if (continentOf(a) === continentOf(b)) out.push('train');
  if (a.coastal && b.coastal) out.push('boat');
  if (a.airport && b.airport) out.push('plane');
  return out;
}
const DETOUR: Record<Mode, number> = { train: 1.15, boat: 1.25, plane: 1 };
export function quote(from: string, to: string, mode: Mode): { fare: number; hours: number; km: number } | null {
  const a = cityOf(from);
  const b = cityOf(to);
  if (!a || !b || !modesBetween(from, to).includes(mode)) return null;
  const m = MODE_INFO[mode];
  const dist = km(a, b) * DETOUR[mode];
  return { km: Math.round(dist), fare: Math.max(m.min, Math.round(m.base + dist * m.perKm)), hours: Math.round((m.wait + dist / m.speed) * 100) / 100 };
}
export const PASS_DAYS = 14;
export const PASS_TRIPS = 12;

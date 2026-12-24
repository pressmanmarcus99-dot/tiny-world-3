// The seven vehicle workplaces (rules: drive.ts). Four of them share the town grid: roads every 40 m, 12 m wide, with
// 28 m blocks between them. The farm and the sea have their own maps.
import { defineDriveJob, type Box, type DriveCfg, type Layout, type Mover, type Stop, type VehicleDef } from './drive';

export const RX = [-80, -40, 0, 40, 80];
export const RY = [-60, -20, 20, 60];
const BX = [-60, -20, 20, 60];
const BY = [-40, 0, 40];
const CITY = { x0: -92, y0: -72, x1: 92, y1: 72 };
const BLOCK_COLORS = [0xb9a58c, 0xa5b4c4, 0xc9b6a0, 0x9fb59a, 0xc4a5a5, 0xb0b0c0];

const pick = <T,>(r: () => number, arr: T[]): T => arr.splice(Math.floor(r() * arr.length), 1)[0];
const ring = (x0: number, y0: number, x1: number, y1: number): Array<[number, number]> => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

function city(r: () => number, extra: (boxes: Box[]) => void = () => undefined): { boxes: Box[]; roads: Layout['roads'] } {
  const boxes: Box[] = [];
  for (const bx of BX) for (const by of BY) boxes.push({ x: bx, y: by, sx: 28, sy: 28, h: 6 + Math.floor(r() * 14), color: BLOCK_COLORS[Math.floor(r() * BLOCK_COLORS.length)], solid: true });
  extra(boxes);
  const roads: Layout['roads'] = [];
  for (const x of RX) roads.push({ x, y: 0, sx: 12, sy: 144, color: 0x42454c });
  for (const y of RY) roads.push({ x: 0, y, sx: 184, sy: 12, color: 0x42454c });
  return { boxes, roads };
}
/** a few cars looping on the roads and people crossing at some junctions */
function traffic(r: () => number, cars: number, peds: number): Mover[] {
  const m: Mover[] = [];
  const loops = [ring(-37, -23, 37, -17), ring(-43, 17, 43, 63), ring(3, -63, 77, -17), ring(-77, -57, -3, 3)];
  for (let i = 0; i < cars; i++) m.push({ kind: 'car', path: loops[i % loops.length], speed: 6 + r() * 2, r: 1.7, color: [0xd04a3a, 0x3a7ad0, 0xe0c040, 0x4ab070][i % 4], phase: r() });
  const cross: Array<[number, number]> = [[-40, -40], [0, 20], [40, 0], [-80, 20], [0, -40]];
  for (let i = 0; i < peds; i++) {
    const [cx, cy] = cross[i % cross.length];
    m.push({ kind: 'ped', path: i % 2 ? [[cx - 5, cy + 8], [cx + 5, cy + 8]] : [[cx + 8, cy - 5], [cx + 8, cy + 5]], speed: 1.3, r: 0.4, color: 0xe08a4a, phase: r() });
  }
  return m;
}
const veh = (v: Partial<VehicleDef> & Pick<VehicleDef, 'kind' | 'color'>): VehicleDef => ({ accel: 4, max: 14, rev: 4, brake: 9, steerMax: 0.6, wheel: 3, grip: 14, radius: 1.6, pivot: 0, ...v });
const stop = (s: Partial<Stop> & Pick<Stop, 'x' | 'y' | 'label' | 'color'>): Stop => ({ r: 4, kind: 'stop', hold: 1.2, req: [], value: 100, ...s });

// ---------------------------------------------------------------------------------------------------- delivery
const delivery: DriveCfg = {
  id: 'delivery',
  arena: CITY,
  limit: 200,
  start: { x: -6, y: -60, yaw: 0 },
  veh: veh({ kind: 'van', color: 0xf2f2f2, accel: 5, max: 20, radius: 1.5 }),
  speedLimit: 14,
  penalty: 15,
  payMul: 0.55,
  payCap: 380,
  rush: 0.4,
  words: { top: 'Parcels', noun: 'parcel', wait: 'The dispatcher is loading your route…', done: 'Route complete!', again: 'Enter: another route', help: 'W/S drive · A/D steer · hold Space to hand over', brief: 'Collect the parcels at the depot (stop in the yellow zone and hold Space), then deliver to the four addresses flagged on the map in any order and come back. Speed limit 50 km/h. Late drops are worth half.' },
  layout: (r) => {
    const { boxes, roads } = city(r);
    const spots: Array<[number, number]> = [[-40, -40], [40, -40], [-80, 0], [80, 0], [-40, 40], [40, 40], [0, 40], [80, -40], [-80, 40], [0, -40]];
    const stops: Stop[] = [stop({ x: 20, y: -60, label: 'Load parcels at the depot', color: 0xf2c230, hold: 1.5, deco: 'depot', value: 60 })];
    for (let i = 0; i < 4; i++) {
      const [x, y] = pick(r, spots);
      stops.push(stop({ x, y, label: `Deliver parcel ${i + 1}`, color: 0x38c070, req: [0], deco: 'parcel', due: 150, value: 100 }));
    }
    stops.push(stop({ x: -6, y: -60, label: 'Back to the depot', color: 0xf2c230, req: [1, 2, 3, 4], value: 40, deco: 'depot' }));
    return { ground: 0x6d8f5a, roads, boxes, movers: traffic(r, 3, 3), stops };
  },
};

// ---------------------------------------------------------------------------------------------------- public transport
const transit: DriveCfg = {
  id: 'transit',
  arena: CITY,
  limit: 230,
  start: { x: -62, y: -60, yaw: 0 },
  veh: veh({ kind: 'bus', color: 0x2f6fb0, accel: 3, max: 14, wheel: 4.2, steerMax: 0.62, radius: 2.1, brake: 7, grip: 10 }),
  speedLimit: 11,
  penalty: 15,
  payMul: 0.55,
  payCap: 390,
  rush: 0.3,
  words: { top: 'Stops', noun: 'stop', wait: 'The depot controller is giving you the timetable…', done: 'On time!', again: 'Enter: another run', help: 'W/S drive · A/D steer · hold Space to open the doors', brief: 'Follow the route stop by stop. Pull in right inside the blue zone, stop, and hold Space until the doors have been open long enough for everyone to board. Each stop has a time on the timetable: later than that and the fare is halved. Bus speed limit 40 km/h; watch the pedestrians.' },
  layout: (r) => {
    const { boxes, roads } = city(r);
    const route: Array<[number, number]> = [[-40, -40], [-40, 20], [0, 20], [40, 20], [40, -40], [0, -60]];
    const stops: Stop[] = route.map(([x, y], i) => stop({ x, y, r: 4.8, label: i === route.length - 1 ? 'Terminus' : `Bus stop ${i + 1}`, color: 0x3a8fd8, hold: 3, req: i ? [i - 1] : [], due: 30 + 32 * (i + 1), value: 90, deco: i === route.length - 1 ? 'depot' : 'pax' }));
    return { ground: 0x6d8f5a, roads, boxes, movers: traffic(r, 3, 4), stops };
  },
};

// ---------------------------------------------------------------------------------------------------- waste & recycling
const waste: DriveCfg = {
  id: 'waste',
  arena: CITY,
  limit: 220,
  start: { x: 0, y: -60, yaw: 0 },
  veh: veh({ kind: 'truck', color: 0x2f7a3a, accel: 3.4, max: 13, wheel: 4, steerMax: 0.6, radius: 2, brake: 8, grip: 10 }),
  speedLimit: 10,
  penalty: 15,
  payMul: 0.55,
  payCap: 370,
  rush: 0.3,
  words: { top: 'Bins', noun: 'bin', wait: 'The depot foreman is giving you the round…', done: 'Streets clean!', again: 'Enter: another round', help: 'W/S drive · A/D steer · hold Space to lift the bin', brief: 'Empty every bin: pull up beside it and hold Space while the lift runs. Green bins are general waste and must be tipped at the landfill; blue bins are recycling and go to the recycling centre. Tip each load only once its bins are all emptied.' },
  layout: (r) => {
    const { boxes, roads } = city(r);
    const spots: Array<[number, number]> = [[-40, -40], [0, -40], [40, -40], [-40, 40], [0, 40], [40, 40]];
    const stops: Stop[] = [];
    for (let i = 0; i < 6; i++) {
      const [x, y] = pick(r, spots);
      stops.push(stop({ x, y, r: 4.2, label: i < 3 ? `General waste bin ${i + 1}` : `Recycling bin ${i - 2}`, color: i < 3 ? 0x2f9a3a : 0x2f6fd0, hold: 1.8, value: 70, deco: 'bin' }));
    }
    stops.push(stop({ x: 80, y: -60, r: 5, label: 'Tip at the landfill', color: 0x8a6a3a, req: [0, 1, 2], hold: 2, value: 80, deco: 'dump' }));
    stops.push(stop({ x: -80, y: 60, r: 5, label: 'Tip at the recycling centre', color: 0x2f9ad0, req: [3, 4, 5], hold: 2, value: 80, deco: 'dump' }));
    return { ground: 0x6d8f5a, roads, boxes, movers: traffic(r, 3, 3), stops };
  },
};

// ---------------------------------------------------------------------------------------------------- fire
const fire: DriveCfg = {
  id: 'fire',
  arena: CITY,
  limit: 200,
  start: { x: 0, y: -60, yaw: 0 },
  veh: veh({ kind: 'fire', color: 0xd02a2a, accel: 3.6, max: 15, wheel: 4.4, steerMax: 0.6, radius: 2, brake: 8, grip: 10 }),
  penalty: 15,
  payMul: 0.6,
  payCap: 400,
  rush: 0.35,
  words: { top: 'Fires', noun: 'fire', wait: 'Dispatch is sending you to the first call…', done: 'All fires out!', again: 'Enter: another call-out', help: 'W/S drive · A/D steer · hold Space to run the hose', brief: 'Three buildings are on fire. Drive to each and stop within hose range (the circle) near the burning building, then hold Space to spray until it is out. Fires get worse the longer they burn, so go fast, but you may not crash or hit pedestrians. Return to the station afterwards.' },
  layout: (r) => {
    const { boxes, roads } = city(r);
    const sites: Array<[number, number]> = [[-60, -40], [-20, -40], [20, -40], [60, -40], [-60, 0], [-20, 0], [20, 0], [60, 0], [-60, 40], [-20, 40], [20, 40], [60, 40]];
    const stops: Stop[] = [];
    for (let i = 0; i < 3; i++) {
      const [x, y] = pick(r, sites);
      stops.push(stop({ x, y, r: 18, kind: 'work', maxSpeed: 1, hold: 6, label: `Fire ${i + 1} out`, color: 0xff6a20, value: 130, due: 60 + 32 * i, strict: true, deco: 'fire' }));
    }
    stops.push(stop({ x: 0, y: -60, r: 6, label: 'Back to the station', color: 0xf2c230, req: [0, 1, 2], value: 40, deco: 'station' }));
    return { ground: 0x6d8f5a, roads, boxes, movers: traffic(r, 3, 3), stops };
  },
};

// ---------------------------------------------------------------------------------------------------- police
const police: DriveCfg = {
  id: 'police',
  arena: CITY,
  limit: 200,
  start: { x: 0, y: -60, yaw: 0 },
  veh: veh({ kind: 'police', color: 0x1a2a4a, accel: 7, max: 22, wheel: 2.9, steerMax: 0.55, radius: 1.5, brake: 12, grip: 10 }),
  penalty: 18,
  payMul: 0.6,
  payCap: 400,
  rush: 0.35,
  words: { top: 'Suspects', noun: 'suspect', wait: 'Dispatch is sending a description…', done: 'Both stopped!', again: 'Enter: another patrol', help: 'W/S drive · A/D steer · hold Space for the siren', brief: 'Two stolen cars are on the run. Chase the first one: get within 10 m and hold Space (siren) for 4 seconds to pull it over. Do not ram it or hit anything or anyone. Then the second. Report back to the station when both are stopped.' },
  layout: (r) => {
    const { boxes, roads } = city(r);
    const movers: Mover[] = [
      { kind: 'suspect', path: ring(-40, -60, 40, -20), speed: 8.5, r: 1.5, color: 0xc02020, phase: r() },
      { kind: 'suspect', path: ring(0, 20, 80, 60), speed: 9.5, r: 1.5, color: 0x202020, phase: r() },
      ...traffic(r, 2, 2),
    ];
    const stops: Stop[] = [
      stop({ x: 0, y: 0, r: 10, kind: 'work', hold: 4, label: 'Suspect 1 pulled over', color: 0x4a7aff, mover: 0, value: 150 }),
      stop({ x: 0, y: 0, r: 10, kind: 'work', hold: 4, label: 'Suspect 2 pulled over', color: 0x4a7aff, mover: 1, req: [0], value: 150 }),
      stop({ x: 0, y: -60, r: 6, label: 'Back to the station', color: 0xf2c230, req: [0, 1], value: 40, deco: 'station' }),
    ];
    return { ground: 0x6d8f5a, roads, boxes, movers, stops };
  },
};

// ---------------------------------------------------------------------------------------------------- farming
const farm: DriveCfg = {
  id: 'farming',
  arena: { x0: -70, y0: -45, x1: 70, y1: 45 },
  limit: 230,
  start: { x: -50, y: -4, yaw: 0 },
  veh: veh({ kind: 'tractor', color: 0x2f8a3a, accel: 2.2, max: 7, rev: 3, wheel: 2.6, steerMax: 0.7, radius: 1.5, brake: 6, grip: 5, pivot: 0.35 }),
  penalty: 12,
  payMul: 0.55,
  payCap: 360,
  rush: 0.3,
  words: { top: 'Rows', noun: 'row', wait: 'The farmer is hitching up the plough…', done: 'Field finished!', again: 'Enter: another day', help: 'W/S drive · A/D steer · hold Space to work the soil', brief: 'Drive the tractor along each brown strip with Space held: plough the first three strips, then harvest the last two. The work only counts while you are moving inside the strip, so stay between the edges and drive its whole length. Then park at the barn. Trees, the pond and hay bales are solid.' },
  layout: () => {
    const boxes: Box[] = [
      { x: -56, y: 32, sx: 16, sy: 10, h: 7, color: 0xa83a2a, solid: true }, // barn
      { x: 38, y: 30, sx: 20, sy: 12, h: 0.2, color: 0x3a78c0, solid: true }, // pond
      { x: 0, y: 40, sx: 130, sy: 1, h: 1.4, color: 0x8a6a3a, solid: true },
      { x: 0, y: -44, sx: 130, sy: 1, h: 1.4, color: 0x8a6a3a, solid: true },
      { x: -22, y: 25, sx: 3, sy: 3, h: 3.5, color: 0x2f6a2a, solid: true },
      { x: 12, y: 24, sx: 3, sy: 3, h: 3.5, color: 0x2f6a2a, solid: true },
      { x: -34, y: -28, sx: 2.4, sy: 2.4, h: 1.6, color: 0xd8c060, solid: true },
      { x: 30, y: -30, sx: 2.4, sy: 2.4, h: 1.6, color: 0xd8c060, solid: true },
    ];
    const strips: Stop[] = [];
    const ys = [-16, -9, -2, 5, 12];
    ys.forEach((y, i) => strips.push(stop({ x: 4, y, r: 0, hx: 31, hy: 2.7, kind: 'work', byDist: true, hold: 52, minSpeed: 0.8, label: i < 3 ? `Plough row ${i + 1}` : `Harvest row ${i - 2}`, color: i < 3 ? 0x7a5a3a : 0xd8b040, req: i < 3 ? [] : [0, 1, 2], value: 80, deco: 'field' })));
    strips.push(stop({ x: -56, y: 24, r: 6, label: 'Park at the barn', color: 0xf2c230, req: [0, 1, 2, 3, 4], value: 40, deco: 'depot' }));
    return { ground: 0x7aa84a, roads: [], boxes, movers: [], stops: strips };
  },
};

// ---------------------------------------------------------------------------------------------------- fishing & marine
const fishing: DriveCfg = {
  id: 'fishing',
  arena: { x0: -90, y0: -70, x1: 90, y1: 70 },
  limit: 230,
  start: { x: -72, y: -56, yaw: 0.6 },
  veh: veh({ kind: 'boat', color: 0xf2f2f2, accel: 3, max: 10, rev: 3, wheel: 3.2, steerMax: 0.5, radius: 1.8, brake: 3.2, grip: 0.9, pivot: 0.5 }),
  penalty: 14,
  payMul: 0.55,
  payCap: 380,
  rush: 0.3,
  words: { top: 'Catches', noun: 'catch', wait: 'The skipper is casting off…', done: 'Hold full!', again: 'Enter: another trip', help: 'W/S throttle · A/D steer · hold Space to trawl', brief: 'Boats do not stop or turn like cars: they drift. Find the fish schools (shimmering circles), enter one and trawl through it slowly (under 12 km/h) with Space held until the net is full. Avoid the rocks and other boats. Bring the catch back to the dock to land it.' },
  layout: (r) => {
    const boxes: Box[] = [
      { x: -20, y: -30, sx: 14, sy: 10, h: 2.5, color: 0x6a6a64, solid: true },
      { x: 30, y: 10, sx: 18, sy: 12, h: 3, color: 0x7a746a, solid: true },
      { x: -40, y: 30, sx: 10, sy: 14, h: 2, color: 0x66625c, solid: true },
      { x: 60, y: -40, sx: 12, sy: 12, h: 2.5, color: 0x6a6a64, solid: true },
      { x: -78, y: -62, sx: 16, sy: 4, h: 0.6, color: 0x8a6a3a, solid: false }, // dock
    ];
    const spots: Array<[number, number]> = [[-45, -5], [0, -50], [10, 40], [55, -10], [70, 40], [-65, 50], [35, -55], [-10, 5]];
    const stops: Stop[] = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = pick(r, spots);
      stops.push(stop({ x, y, r: 8, kind: 'work', maxSpeed: 3.3, minSpeed: 0.3, hold: 6, label: `Net ${i + 1} full`, color: 0xf2c230, value: 110, deco: 'fish' }));
    }
    stops.push(stop({ x: -72, y: -56, r: 7, label: 'Land the catch at the dock', color: 0x38c070, req: [0, 1, 2, 3], hold: 2, value: 60, deco: 'dock' }));
    const movers: Mover[] = [
      { kind: 'boat', path: ring(-10, -10, 40, -40), speed: 3, r: 2.6, color: 0xd04a3a, phase: r() },
      { kind: 'boat', path: ring(-60, 0, -20, 20), speed: 2.5, r: 2.6, color: 0x3a7ad0, phase: r() },
    ];
    return { ground: 0x2a6fa8, roads: [], boxes, movers, stops };
  },
};

for (const c of [delivery, transit, waste, fire, police, farm, fishing]) defineDriveJob(c);

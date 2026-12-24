// The nine carry-and-process workplaces (rules: station.ts). Each is a real floor plan with real supplies, machines
// and a bench; what you make and where it goes is different in each.
import { defineStationJob, type ItemDef, type JobCfg, type StationDef } from './station';

const N = 5.4; // back row against the north wall
const M = 1.2; // island in the middle
const D = -4.6; // the delivery row, south
const ROOM = { x0: -10, y0: -7, x1: 10, y1: 7 };
const it = (id: string, name: string, color: number, shape: ItemDef['shape'], size = 0.2): ItemDef => ({ id, name, color, shape, size });
type Extra = Partial<StationDef>;
const src = (id: string, label: string, x: number, y: number, makes: string, color: number): StationDef => ({ id, type: 'source', label, x, y, hx: 0.8, hy: 0.6, color, makes });
const proc = (id: string, label: string, x: number, y: number, map: Record<string, string>, work: 'auto' | 'tap', time: number, color: number, e: Extra = {}): StationDef => ({ id, type: 'process', label, x, y, hx: 1, hy: 0.6, color, map, work, time, ...e });
const asm = (id: string, label: string, x: number, y: number, recipe: string[], product: string, color: number): StationDef => ({ id, type: 'assemble', label, x, y, hx: 1.2, hy: 0.6, color, recipe, product });
const dlv = (id: string, label: string, x: number, y: number, color: number, hx = 1.3): StationDef => ({ id, type: 'deliver', label, x, y, hx, hy: 0.6, color });
const bin = (x: number, y: number): StationDef => ({ id: 'bin', type: 'trash', label: 'Bin', x, y, hx: 0.5, hy: 0.5, color: 0x4a5560 });

const base = { room: ROOM, start: { x: 5.6, y: -1.8 }, limit: 170 };

// ---------------------------------------------------------------------------------------------------- supermarket
const supermarket: JobCfg = {
  ...base,
  id: 'supermarket',
  patience: 80,
  every: [14, 20],
  maxOpen: 3,
  total: 7,
  goal: 7,
  value: 80,
  payCap: 340,
  payMul: 0.5,
  floor: 0xd9d9d2,
  wall: 0xe6e6dc,
  wants: ['milk_p', 'cereal_p', 'apples_p'],
  items: [it('milk', 'carton of milk', 0xf2f2f2, 'box'), it('cereal', 'cereal box', 0xe0a020, 'box'), it('apples', 'crate of apples', 0xd8322b, 'ball'), it('milk_p', 'priced milk', 0xbfe3ff, 'box'), it('cereal_p', 'priced cereal', 0xffd27a, 'box'), it('apples_p', 'priced apples', 0xff8a7a, 'ball')],
  stations: [
    src('c-milk', 'Milk crate', -8, N, 'milk', 0x6a90c0),
    src('c-cereal', 'Cereal crate', -5, N, 'cereal', 0xb0802a),
    src('c-apples', 'Apple crate', -2, N, 'apples', 0x8a3a2a),
    proc('labeler', 'Price gun', 2, N, { milk: 'milk_p', cereal: 'cereal_p', apples: 'apples_p' }, 'tap', 2, 0x3a3d44),
    bin(8, N),
    dlv('s1', 'Dairy shelf', -6, D, 0x7aa0d0),
    dlv('s2', 'Cereal aisle', 0, D, 0xd0a040),
    dlv('s3', 'Produce stand', 6, D, 0x7ab060),
  ],
  words: { served: 'Shelves stocked', customer: 'shopper', intro: 'The store manager is walking the aisles…', wait: 'The store manager is handing out the stock list…', done: 'Shelves full!', again: 'Enter: another shift', brief: 'Take stock from the crates, price it with the price gun (tap F), then carry it to the shelf that is running empty.' },
};

// ---------------------------------------------------------------------------------------------------- hotel
const hotel: JobCfg = {
  ...base,
  id: 'hotel',
  patience: 95,
  every: [16, 22],
  maxOpen: 3,
  total: 6,
  goal: 6,
  value: 90,
  payCap: 360,
  payMul: 0.55,
  floor: 0xcdb9a0,
  wall: 0xeadfce,
  wants: ['kit', 'kit', 'towel'],
  items: [it('sheets', 'dirty sheets', 0x9a948a, 'sheet'), it('clean_sheets', 'clean sheets', 0xffffff, 'sheet'), it('towel', 'towels', 0x4aa0c8, 'box'), it('soap', 'soap', 0xf2b0d0, 'box', 0.14), it('kit', 'room kit', 0x2f8f6a, 'box')],
  stations: [
    src('linen', 'Linen cart', -8, N, 'sheets', 0x8a7a68),
    proc('washer', 'Washing machine', -4, N, { sheets: 'clean_sheets' }, 'auto', 6, 0xdadde2, { burn: 24 }),
    src('towels', 'Towel shelf', 0, N, 'towel', 0x4a7a98),
    src('soap', 'Amenity tray', 3, N, 'soap', 0xc090a8),
    asm('tray', 'Room-kit trolley', 0, M, ['clean_sheets', 'towel', 'soap'], 'kit', 0x2f8f6a),
    bin(8, N),
    dlv('r1', 'Room 101', -6, D, 0xa8805a),
    dlv('r2', 'Room 102', 0, D, 0xa8805a),
    dlv('r3', 'Room 103', 6, D, 0xa8805a),
  ],
  words: { served: 'Rooms ready', customer: 'guest', intro: '', wait: 'The housekeeping manager is assigning rooms…', done: 'Every room ready!', again: 'Enter: another shift', brief: 'Wash the dirty sheets (the machine runs by itself; leave them in too long and they shrink), then load clean sheets, a towel and soap on the trolley to make a room kit. Take it to the room that called.' },
};

// ---------------------------------------------------------------------------------------------------- hospital
const hospital: JobCfg = {
  ...base,
  id: 'hospital',
  limit: 180,
  patience: 100,
  every: [18, 24],
  maxOpen: 3,
  total: 6,
  goal: 6,
  value: 100,
  payCap: 400,
  payMul: 0.6,
  floor: 0xdfe7e4,
  wall: 0xf0f4f2,
  wants: ['injection', 'dressing'],
  items: [it('vial', 'medicine vial', 0xc0e8ff, 'tube', 0.1), it('syringe', 'syringe', 0xb0b0b0, 'tube', 0.1), it('syringe_s', 'sterile syringe', 0x9fe0a0, 'tube', 0.1), it('gauze', 'gauze', 0xe8e0c8, 'sheet'), it('gauze_c', 'clean gauze', 0xffffff, 'sheet'), it('bandage', 'bandage', 0xe8c9a0, 'box', 0.14), it('injection', 'prepared injection', 0xe0412f, 'tube', 0.12), it('dressing', 'wound dressing', 0x6fd0c0, 'box')],
  stations: [
    src('meds', 'Medicine cabinet', -8.5, N, 'vial', 0x6a90c0),
    src('syr', 'Syringe drawer', -5.7, N, 'syringe', 0xa0a8b0),
    proc('steril', 'Sterilizer', -2.5, N, { syringe: 'syringe_s' }, 'auto', 5, 0xc0c8d0, { burn: 14 }),
    src('gz', 'Gauze bin', 1, N, 'gauze', 0xc8c0a0),
    proc('sink', 'Scrub sink', 4, N, { gauze: 'gauze_c' }, 'tap', 2, 0xdde4ea),
    src('band', 'Bandage rack', 7.2, N, 'bandage', 0xd0a878),
    asm('inj', 'Injection tray', -4, M, ['vial', 'syringe_s'], 'injection', 0xe0412f),
    asm('dress', 'Dressing tray', 3, M, ['gauze_c', 'bandage'], 'dressing', 0x2faea0),
    bin(9, M),
    dlv('b1', 'Bed 1', -6, D, 0x9ab8d8),
    dlv('b2', 'Bed 2', 0, D, 0x9ab8d8),
    dlv('b3', 'Bed 3', 6, D, 0x9ab8d8),
  ],
  words: { served: 'Patients treated', customer: 'patient', intro: '', wait: 'The charge nurse is handing over the ward…', done: 'Ward clear!', again: 'Enter: another shift', brief: 'Injection: sterilise a syringe (it runs by itself, do not let it overheat), put it with a vial on the injection tray. Dressing: scrub gauze at the sink (tap F), put it with a bandage on the dressing tray. Then take the result to the bed that called.' },
};

// ---------------------------------------------------------------------------------------------------- school
const school: JobCfg = {
  ...base,
  id: 'school',
  patience: 85,
  every: [14, 20],
  maxOpen: 3,
  total: 7,
  goal: 7,
  value: 80,
  payCap: 330,
  payMul: 0.5,
  floor: 0xc9b78f,
  wall: 0xe3dccb,
  wants: ['pack', 'book', 'pack'],
  items: [it('paper', 'blank paper', 0xf4f4f4, 'sheet'), it('copy', 'worksheet', 0xcfe3ff, 'sheet'), it('pencil', 'pencil', 0xe8c040, 'tube', 0.06), it('book', 'textbook', 0x3a6fb0, 'box'), it('pack', 'work pack', 0xe07a30, 'box')],
  stations: [
    src('paper', 'Paper tray', -8, N, 'paper', 0xc8c8c0),
    proc('copier', 'Photocopier', -4, N, { paper: 'copy' }, 'auto', 4, 0x9aa0a8, { burn: 12 }),
    src('pens', 'Pencil cup', 0, N, 'pencil', 0xd0b040),
    src('books', 'Book shelf', 3.5, N, 'book', 0x3a5f90),
    asm('folder', 'Folder desk', 0, M, ['copy', 'pencil'], 'pack', 0xe07a30),
    bin(8.5, N),
    dlv('d1', 'Desk 1', -7.5, D, 0xb08a58, 1.0),
    dlv('d2', 'Desk 2', -2.5, D, 0xb08a58, 1.0),
    dlv('d3', 'Desk 3', 2.5, D, 0xb08a58, 1.0),
    dlv('d4', 'Desk 4', 7.5, D, 0xb08a58, 1.0),
  ],
  words: { served: 'Pupils helped', customer: 'pupil', intro: '', wait: 'The teacher is taking the register…', done: 'Lesson delivered!', again: 'Enter: another lesson', brief: 'Print worksheets on the photocopier (it jams if you leave paper in), put a worksheet and a pencil in a folder at the folder desk to make a work pack. Hand out packs and textbooks to the desks that put a hand up.' },
};

// ---------------------------------------------------------------------------------------------------- automotive
const automotive: JobCfg = {
  ...base,
  id: 'automotive',
  patience: 90,
  every: [15, 21],
  maxOpen: 3,
  total: 7,
  goal: 7,
  value: 90,
  payCap: 360,
  payMul: 0.55,
  floor: 0x8a8d92,
  wall: 0xc9ccd2,
  wants: ['wheel', 'battery_c', 'oil'],
  items: [it('tire', 'tyre', 0x222222, 'disc', 0.35), it('wheel', 'balanced wheel', 0xb0b8c4, 'disc', 0.35), it('battery', 'flat battery', 0x3a3a3a, 'box'), it('battery_c', 'charged battery', 0x38c070, 'box'), it('oil', 'oil can', 0xe0a020, 'box')],
  stations: [
    src('tires', 'Tyre rack', -8, N, 'tire', 0x303236),
    proc('balancer', 'Wheel balancer', -4.2, N, { tire: 'wheel' }, 'tap', 3, 0xc0a030),
    src('batt', 'Battery shelf', 0, N, 'battery', 0x484c54),
    proc('charger', 'Battery charger', 4, N, { battery: 'battery_c' }, 'auto', 6, 0xd0603a, { burn: 14 }),
    src('oil', 'Oil drum', 7.5, N, 'oil', 0xc08a20),
    bin(M * 0 + 9.2, M),
    dlv('bay1', 'Bay 1', -6, D, 0x5a7aa0, 1.6),
    dlv('bay2', 'Bay 2', 0, D, 0x5a7aa0, 1.6),
    dlv('bay3', 'Bay 3', 6, D, 0x5a7aa0, 1.6),
  ],
  words: { served: 'Jobs completed', customer: 'customer', intro: '', wait: 'The service manager is booking cars in…', done: 'Workshop clear!', again: 'Enter: another shift', brief: 'Balance tyres on the wheel balancer (tap F), charge flat batteries (it runs by itself, but overcharging ruins them), fetch oil cans. Fit each part by taking it to the bay that asked.' },
};

// ---------------------------------------------------------------------------------------------------- electrical
const electrical: JobCfg = {
  ...base,
  id: 'electrical',
  patience: 95,
  every: [16, 22],
  maxOpen: 3,
  total: 6,
  goal: 6,
  value: 100,
  payCap: 380,
  payMul: 0.58,
  floor: 0xbfc3c8,
  wall: 0xdcdfe3,
  wants: ['tested', 'tested', 'fixture'],
  items: [it('wire', 'cable', 0xd05a2a, 'tube', 0.06), it('wire_s', 'stripped cable', 0xe0b060, 'tube', 0.06), it('breaker', 'breaker', 0x333a44, 'box', 0.14), it('circuit', 'wired circuit', 0x2f7fd0, 'box'), it('tested', 'tested circuit', 0x38c070, 'box'), it('fixture', 'light fixture', 0xf2e070, 'ball')],
  stations: [
    src('spool', 'Cable spool', -8, N, 'wire', 0xc05a2a),
    proc('strip', 'Wire stripper', -4, N, { wire: 'wire_s' }, 'tap', 2, 0x4a5058),
    src('brk', 'Breaker rack', 0, N, 'breaker', 0x303640),
    asm('bench', 'Wiring bench', -2, M, ['breaker', 'wire_s'], 'circuit', 0x2f7fd0),
    proc('tester', 'Circuit tester', 4, N, { circuit: 'tested' }, 'auto', 3, 0x38a060, { burn: 9 }),
    src('fix', 'Fixture bin', 7.5, N, 'fixture', 0xd0c060),
    bin(9.2, M),
    dlv('p1', 'Panel A', -6, D, 0x6a6e76),
    dlv('p2', 'Panel B', 0, D, 0x6a6e76),
    dlv('p3', 'Panel C', 6, D, 0x6a6e76),
  ],
  words: { served: 'Circuits installed', customer: 'site', intro: '', wait: 'The site foreman is handing out the job sheet…', done: 'Power on!', again: 'Enter: another shift', brief: 'Strip cable (tap F), mount a breaker with stripped cable on the wiring bench to make a circuit, then put it in the tester (leave it too long and it overloads). Install tested circuits and fixtures at the panel that called.' },
};

// ---------------------------------------------------------------------------------------------------- plumbing
const plumbing: JobCfg = {
  ...base,
  id: 'plumbing',
  patience: 95,
  every: [17, 23],
  maxOpen: 3,
  total: 6,
  goal: 6,
  value: 100,
  payCap: 380,
  payMul: 0.58,
  floor: 0x9fa7a0,
  wall: 0xd2d8d0,
  wants: ['joint_ok'],
  items: [it('pipe', 'pipe', 0xb0b8c0, 'tube', 0.07), it('pipe_c', 'cut pipe', 0xd0d8e0, 'tube', 0.07), it('fitting', 'fitting', 0xc07a30, 'box', 0.14), it('tape', 'thread tape', 0xf2f2f2, 'disc', 0.12), it('joint', 'joint', 0x8a6a4a, 'box'), it('joint_ok', 'sealed joint', 0x38c070, 'box')],
  stations: [
    src('pipes', 'Pipe rack', -8.5, N, 'pipe', 0x8a9298),
    proc('cutter', 'Pipe cutter', -5.4, N, { pipe: 'pipe_c' }, 'tap', 3, 0x586068),
    src('fit', 'Fitting bin', -2.2, N, 'fitting', 0x9a6a2a),
    src('tape', 'Tape reel', 0.9, N, 'tape', 0xd8d8d8),
    asm('vise', 'Vise bench', 0, M, ['pipe_c', 'fitting', 'tape'], 'joint', 0x8a6a4a),
    proc('press', 'Pressure tester', 4.4, N, { joint: 'joint_ok' }, 'auto', 4, 0x3a8a9a, { burn: 11 }),
    bin(8.8, N),
    dlv('f1', 'Kitchen sink', -6, D, 0x7aa8c0),
    dlv('f2', 'Bathroom basin', 0, D, 0x7aa8c0),
    dlv('f3', 'Shower', 6, D, 0x7aa8c0),
  ],
  words: { served: 'Joints fitted', customer: 'job', intro: '', wait: 'The plumbing foreman is opening the van…', done: 'No leaks!', again: 'Enter: another shift', brief: 'Cut pipe to length (tap F), make a joint on the vise bench from cut pipe, a fitting and thread tape, then pressure-test it (a joint left under pressure too long bursts). Fit sealed joints at the fixture that is leaking.' },
};

// ---------------------------------------------------------------------------------------------------- media
const media: JobCfg = {
  ...base,
  id: 'media',
  patience: 90,
  every: [15, 21],
  maxOpen: 3,
  total: 7,
  goal: 7,
  value: 85,
  payCap: 350,
  payMul: 0.52,
  floor: 0x2c2f38,
  wall: 0x3a3d48,
  wants: ['rig', 'mic', 'light'],
  items: [it('camera', 'camera', 0x333333, 'box'), it('battery', 'flat battery', 0xe0a020, 'box', 0.14), it('battery_c', 'charged battery', 0x38c070, 'box', 0.14), it('rig', 'camera rig', 0x6a3fb0, 'box'), it('mic', 'boom mic', 0x888888, 'tube', 0.07), it('light', 'studio light', 0xf2e070, 'ball')],
  stations: [
    src('cams', 'Camera case', -8, N, 'camera', 0x484c58),
    src('batt', 'Battery rack', -4, N, 'battery', 0xa07a20),
    proc('chg', 'Battery charger', 0, N, { battery: 'battery_c' }, 'auto', 5, 0xd0603a, { burn: 12 }),
    asm('rigbench', 'Rigging bench', 0, M, ['camera', 'battery_c'], 'rig', 0x6a3fb0),
    src('mics', 'Mic locker', 4, N, 'mic', 0x707880),
    src('lights', 'Lighting rack', 7.5, N, 'light', 0xc0b050),
    bin(9.2, M),
    dlv('s1', 'Set A', -6, D, 0x7a4a9a),
    dlv('s2', 'Set B', 0, D, 0x4a7a9a),
    dlv('s3', 'Set C', 6, D, 0x9a4a5a),
  ],
  words: { served: 'Sets equipped', customer: 'director', intro: '', wait: 'The floor manager is calling the crew…', done: 'We are live!', again: 'Enter: another shoot', brief: 'Charge batteries (automatic, do not overheat), build camera rigs from a camera and a charged battery on the rigging bench, and take rigs, mics and lights to the set that calls for them.' },
};

// ---------------------------------------------------------------------------------------------------- entertainment
const entertainment: JobCfg = {
  ...base,
  id: 'entertainment',
  patience: 75,
  every: [12, 18],
  maxOpen: 3,
  total: 8,
  goal: 8,
  value: 70,
  payCap: 320,
  payMul: 0.5,
  floor: 0xd8c8a0,
  wall: 0xf0a040,
  wants: ['popcup', 'soda'],
  items: [it('kernels', 'corn kernels', 0xf2d070, 'ball', 0.12), it('popcorn', 'popcorn', 0xfff4d0, 'ball', 0.2), it('cup', 'paper tub', 0xe84a4a, 'disc', 0.2), it('popcup', 'tub of popcorn', 0xe8a030, 'box'), it('cup2', 'empty cup', 0x4aa0e0, 'disc', 0.16), it('soda', 'fizzy drink', 0x7a2a1a, 'disc', 0.16)],
  stations: [
    src('kern', 'Kernel bin', -8, N, 'kernels', 0xc0a040),
    proc('popper', 'Popcorn machine', -4, N, { kernels: 'popcorn' }, 'auto', 6, 0xd04a3a, { burn: 13 }),
    src('tubs', 'Tub stack', 0, N, 'cup', 0xc04040),
    src('cups', 'Cup stack', 3.5, N, 'cup2', 0x4a80c0),
    proc('tap', 'Soda fountain', 7, N, { cup2: 'soda' }, 'tap', 2, 0x3a4a60),
    asm('fill', 'Filling counter', -1, M, ['cup', 'popcorn'], 'popcup', 0xe8a030),
    bin(9.2, M),
    dlv('w1', 'Window 1', -6, D, 0xc84a8a),
    dlv('w2', 'Window 2', 0, D, 0xc84a8a),
    dlv('w3', 'Window 3', 6, D, 0xc84a8a),
  ],
  words: { served: 'Guests served', customer: 'guest', intro: '', wait: 'The park manager is opening the gates…', done: 'Park happy!', again: 'Enter: another shift', brief: 'Pop kernels in the machine (it runs by itself; leave it too long and it burns), fill a tub with popcorn at the filling counter, pour sodas at the fountain (tap F). Serve the guests at the windows.' },
};

for (const c of [supermarket, hotel, hospital, school, automotive, electrical, plumbing, media, entertainment]) defineStationJob(c);

// Which hands-on tasks each workplace offers. Registered after the counter jobs so that the counter version of a job
// stays as one of its tasks (nothing was removed), and the new ones sit beside it.
import { jobFactory, registerVariants, type JobFactory, type JobVariant } from './sim';
import { RhythmSim, type RhythmCfg } from './miniRhythm';
import { TorqueSim } from './miniTorque';
import { PadsSim, carQuestion, mathQuestion, spellingQuestion, triageQuestion, parcelQuestion, fareQuestion, WARDS, ROUTES, type PadsCfg } from './miniPads';
import { SweepSim, type SweepCfg } from './miniSweep';
import { WireSim } from './miniWire';
import { AimSim } from './miniAim';
import { ReelSim } from './miniReel';
import { RadarSim } from './miniRadar';

const LANE4 = [0xe0412f, 0x2f7fe0, 0x3fbf5f, 0xf2c230];
const KEYS4 = ['A / W / S / D = the four lanes'];

const cpr: RhythmCfg = {
  id: 'hospital', lanes: 2, notes: 60, gap: [0.55, 0.55], speed: 6, window: 0.19, perfect: 0.08, pattern: 'steady', payMul: 0.55, payCap: 380, laneColors: [0xe0412f, 0x4aa8e8], laneKeys: ['E/Space = chest compression on the beat', 'W = rescue breath (blue marks)'], scenery: 'ward', floor: 0xdfe7e6, wall: 0xeaf2f0,
  words: { score: 'Quality', done: 'Patient stable!', wait: 'The crash team is wheeling the patient in…', again: 'Enter: another call', hit: 'Good compressions', brief: 'Cardiac arrest. Press E/Space exactly as each <b style="color:#e0412f">red</b> mark reaches the line (110 a minute), and W for each <b style="color:#4aa8e8">blue</b> breath.' },
};
const liveCut: RhythmCfg = {
  id: 'media', lanes: 4, notes: 50, gap: [0.7, 1.3], speed: 6.5, window: 0.17, perfect: 0.07, pattern: 'random', payMul: 0.55, payCap: 380, laneColors: LANE4, laneKeys: KEYS4, scenery: 'studio', floor: 0x23252d, wall: 0x14151a,
  words: { score: 'Show', done: 'Great broadcast!', wait: 'The director is counting you in…', again: 'Enter: another show', hit: 'Cues hit', brief: 'You are cutting a live show. Four cameras: A = red, W = blue, S = green, D = yellow. Press the matching key as each mark crosses the line.' },
};
const fountain: RhythmCfg = {
  id: 'entertainment', lanes: 4, notes: 50, gap: [0.6, 1.2], speed: 7, window: 0.16, perfect: 0.065, pattern: 'random', payMul: 0.55, payCap: 380, laneColors: LANE4, laneKeys: KEYS4, scenery: 'fountain', floor: 0x9aa39a, wall: 0x7ab0d8,
  words: { score: 'Show', done: 'Standing ovation!', wait: 'The park crew is warming up the pumps…', again: 'Enter: another show', hit: 'Jets fired', brief: 'Run the fountain show. Each jet fires on its key (A, W, S, D) as its mark reaches the line, in time with the music.' },
};

const classPads = (what: string, make: PadsCfg['make']): PadsCfg => ({
  id: 'school', limit: 110, perQuestion: 9, goal: 10, payMul: 0.6, payCap: 340, make, scenery: 'class', pads: ['', '', '', ''],
  words: { what, done: 'Class dismissed, top marks!', wait: 'The teacher is writing on the board…', again: 'Enter: another lesson', brief: 'Walk onto the coloured pad with the right answer and stand there to lock it in. Do not wander on by accident.' },
});
const triage: PadsCfg = {
  id: 'hospital', limit: 110, perQuestion: 10, goal: 10, payMul: 0.6, payCap: 340, make: (r) => triageQuestion(r), scenery: 'ward', pads: [...WARDS],
  words: { what: 'Patients sent on', done: 'Emergency room clear!', wait: 'The charge nurse is calling the next patient…', again: 'Enter: another night', brief: 'Wheel each patient to the right department: walk onto its coloured pad and stand there.' },
};

const showroom: PadsCfg = {
  id: 'carsales', limit: 110, perQuestion: 10, goal: 10, payMul: 0.65, payCap: 360, make: (r) => carQuestion(r), scenery: 'showroom', pads: ['', '', '', ''],
  words: { what: 'Cars sold', done: 'Showroom floor cleared!', wait: 'The sales manager is sending the first customer over…', again: 'Enter: another day on the floor', brief: 'Each customer wants one kind of car and has a budget. Stand on the pad of the one car that fits both.' },
};

const carBay: SweepCfg = {
  id: 'carsales', mode: 'vacuum', room: { x0: -9, y0: -6, x1: 9, y1: 6 }, limit: 150, payMul: 0.9, payCap: 340, floor: 0xd8d4cc, wall: 0xeae6de,
  solids: [
    { x0: -6, y0: -1.1, x1: -1.5, y1: 1.1, color: 0xc4262e, h: 1.3 },
    { x0: 2, y0: -1.1, x1: 6.5, y1: 1.1, color: 0x2a5fb0, h: 1.3 },
    { x0: -9, y0: 4.6, x1: -6, y1: 6, color: 0x555b66, h: 1.0 },
  ],
  depot: { x: -8.2, y: -5 }, start: { x: 0, y: -4 },
  paths: [[[-7.5, -3], [7.5, -3]], [[-7.5, 3], [7.5, 3]]],
  words: { what: 'Dirt cleared', done: 'Gleaming cars!', wait: 'The sales manager is wheeling the cars in…', again: 'Enter: another bay', brief: 'Vacuum the dust and wipe the smears from the showroom floor around the cars (hold E/Space).', help: 'W/S walk · A/D turn · hold E/Space' },
};

const hotelRoom: SweepCfg = {
  id: 'hotel', mode: 'vacuum', room: { x0: -9, y0: -6, x1: 9, y1: 6 }, limit: 160, payMul: 0.9, payCap: 340, floor: 0xcdb9a0, wall: 0xeadfce,
  solids: [
    { x0: -7, y0: 3.5, x1: -3, y1: 6, color: 0xf2efe6, h: 0.7 },
    { x0: 2, y0: 3.5, x1: 6, y1: 6, color: 0xf2efe6, h: 0.7 },
    { x0: -8, y0: -6, x1: -4, y1: -4.4, color: 0x7a5a8a, h: 0.8 },
    { x0: 0, y0: -1, x1: 2.5, y1: 1, color: 0x8a6a3a, h: 0.75 },
    { x0: 7, y0: -6, x1: 9, y1: -2, color: 0x6a4a2a, h: 2.0 },
  ],
  depot: { x: -8.2, y: 0.5 }, start: { x: -5, y: 0 },
  paths: [[[-2, -3], [5, -3], [5, 2.2], [-2, 2.2]], [[8, 3], [8, 0.5], [4, -2], [-5, -2.4], [-5, 1.5]]],
  words: { what: 'Dirt cleared', done: 'Spotless suite!', wait: 'The housekeeping manager is unlocking the suite…', again: 'Enter: another suite', brief: 'Vacuum every bit of dust and stain in the suite: hold E/Space while you move (you slow down). The bag fills: empty it at the green cart. Guests nearby hate the noise.', help: 'W/S walk · A/D turn · hold E/Space to vacuum · hold it at the green cart to empty the bag · Esc leave' },
};
const aisles: SweepCfg = {
  id: 'supermarket', mode: 'mop', room: { x0: -10, y0: -7, x1: 10, y1: 7 }, limit: 150, payMul: 0.8, payCap: 340, floor: 0xd9d9d2, wall: 0xe6e6dc,
  solids: [
    { x0: -7, y0: 2.5, x1: -1, y1: 3.3, color: 0x7aa0d0, h: 1.8 },
    { x0: 1, y0: 2.5, x1: 7, y1: 3.3, color: 0xd0a040, h: 1.8 },
    { x0: -7, y0: -3.3, x1: -1, y1: -2.5, color: 0x7ab060, h: 1.8 },
    { x0: 1, y0: -3.3, x1: 7, y1: -2.5, color: 0xd07a7a, h: 1.8 },
    { x0: -9.5, y0: 5, x1: -5.5, y1: 6.5, color: 0x555b66, h: 1.0 },
  ],
  depot: { x: 9, y: -6 }, start: { x: 0, y: 0 },
  paths: [[[-8, 0], [8, 0]], [[8, -5.5], [-8, -5.5]], [[-4, 5.5], [8, 5.5]]],
  words: { what: 'Spills mopped', done: 'Safe, dry floors!', wait: 'The store manager is paging a clean-up…', again: 'Enter: another shift', brief: 'Spills appear and spread. Mop them (hold E/Space) before a shopper walks into one. Tap F to put out a yellow wet-floor sign (two at a time, 25 s): shoppers stop and go round.', help: 'W/S walk · A/D turn · hold E/Space to mop · tap F wet-floor sign · Esc leave' },
};

const wrap = (id: string, rest: JobVariant[], first: { name: string; blurb: string; keys: string } = { name: 'Supply run', blurb: 'The counter job: carry, process and deliver at the workplace.', keys: 'W/S walk · A/D turn · E grab/put down · F tool' }): void => {
  const counter = jobFactory(id);
  registerVariants(id, [...rest, ...(counter ? [{ ...first, make: counter as JobFactory }] : [])]);
};
const DRIVE = { name: 'On the road', blurb: 'The driving shift: take the vehicle out and do the work at each stop.', keys: 'W/S/A/D drive · hold Space to work' };
const v = (name: string, blurb: string, keys: string, make: JobFactory): JobVariant => ({ name, blurb, keys, make });

wrap('hospital', [
  v('CPR', 'Keep the heartbeat going: compressions on the beat and a breath after every few.', 'E/Space compress · W breath', (s) => new RhythmSim(cpr, s)),
  v('Triage', 'Send each patient to the right department by walking them onto its pad.', 'W/S walk · A/D turn', (s) => new PadsSim(triage, s)),
]);
wrap('school', [
  v('Maths lesson', 'Walk onto the pad with the right answer.', 'W/S walk · A/D turn', (s) => new PadsSim(classPads('Right answers', (r, n) => mathQuestion(r, n)), s)),
  v('Spelling bee', 'Which vowel is missing? Walk onto the right pad.', 'W/S walk · A/D turn', (s) => new PadsSim(classPads('Words spelt', (r) => spellingQuestion(r)), s)),
]);
wrap('automotive', [v('Wheel nuts', 'Tighten the lug nuts with a torque wrench: hold and release in the green band, in a star pattern.', 'A/D choose · hold E/Space', (s) => new TorqueSim(s))]);
wrap('electrical', [v('Circuit boards', 'Lay wire from the battery to every outlet, around the water, with limited wire.', 'W/A/S/D cursor · hold E/Space lays wire', (s) => new WireSim(s))]);
wrap('media', [v('Live cut', 'Cut between four cameras in time with the show.', 'A/W/S/D = cameras', (s) => new RhythmSim(liveCut, s))]);
wrap('entertainment', [v('Fountain show', 'Fire the fountain jets in time with the music.', 'A/W/S/D = jets', (s) => new RhythmSim(fountain, s))]);
wrap('hotel', [v('Suite cleaning', 'Vacuum the whole suite, empty the bag, keep guests happy.', 'W/S walk · A/D turn · hold E/Space', (s) => new SweepSim(hotelRoom, s))]);
wrap('supermarket', [v('Spill patrol', 'Mop spreading spills before shoppers slip; put out wet-floor signs.', 'W/S walk · A/D turn · hold E/Space · F sign', (s) => new SweepSim(aisles, s))]);

const sorting: RhythmCfg = {
  id: 'waste', lanes: 4, notes: 50, gap: [0.6, 1.1], speed: 6, window: 0.17, perfect: 0.07, pattern: 'random', payMul: 0.55, payCap: 380, laneColors: [0x3a7ae0, 0x3fbf5f, 0xe0b030, 0x9aa0a8], laneKeys: ['A = paper (blue) · W = glass (green) · S = plastic (yellow) · D = metal (grey)'], scenery: 'plant', floor: 0x6a6e72, wall: 0x4a4e52,
  words: { score: 'Sorted', done: 'Clean sorting line!', wait: 'The plant supervisor is starting the belt…', again: 'Enter: another line', hit: 'Items sorted', brief: 'Sort the recycling on the belt. As each item reaches the line, press the key of its bin: A = paper (blue), W = glass (green), S = plastic (yellow), D = metal (grey).' },
};
const field: SweepCfg = {
  id: 'farming', mode: 'vacuum', crop: true, room: { x0: -12, y0: -8, x1: 12, y1: 8 }, limit: 170, payMul: 0.8, payCap: 340, floor: 0x7a9a4a, wall: 0x8ab070,
  solids: [
    { x0: -4, y0: -1, x1: -2, y1: 1, color: 0x2f6a2a, h: 2.6 },
    { x0: 5, y0: 3, x1: 7, y1: 5, color: 0x2f6a2a, h: 2.6 },
    { x0: 2, y0: -5, x1: 8, y1: -4.4, color: 0x8a6a3a, h: 0.9 },
  ],
  depot: { x: -11, y: 0 }, start: { x: -8, y: 0 }, paths: [],
  words: { what: 'Crops picked', done: 'Full baskets!', wait: 'The farmer is opening the gate to the field…', again: 'Enter: another field', brief: 'Pick every ripe tomato and pumpkin in the field by hand: hold E/Space while you walk over them (you slow down). The basket fills: empty it at the cart by the gate.', help: 'W/S walk · A/D turn · hold E/Space to pick · hold it at the cart to empty the basket · Esc leave' },
};
wrap('fire', [v('Hose team', 'Aim the hose at the flames, manage the water tank, save the windows.', 'W/S/A/D aim · hold E/Space', (s) => new AimSim(s))], DRIVE);
wrap('fishing', [v('Reel in', 'Land the fish: reel, ease off before the line snaps, follow its dashes with the rod.', 'hold E/Space reel · A/D rod', (s) => new ReelSim(s))], DRIVE);
wrap('police', [v('Speed trap', 'Radar duty: book only the cars well over the limit.', 'E/Space = book', (s) => new RadarSim(s))], DRIVE);
wrap('waste', [v('Sorting line', 'Sort the recycling belt into four bins on the beat.', 'A/W/S/D = bins', (s) => new RhythmSim(sorting, s))], DRIVE);
wrap('farming', [v('Hand harvest', 'Pick crops on foot, empty the basket at the cart.', 'W/S/A/D walk · hold E/Space', (s) => new SweepSim(field, s))], DRIVE);
const routing: PadsCfg = {
  id: 'delivery', limit: 110, perQuestion: 8, goal: 10, payMul: 0.6, payCap: 340, make: (r) => parcelQuestion(r), scenery: 'depot', pads: [...ROUTES],
  words: { what: 'Parcels sorted', done: 'Vans all loaded!', wait: 'The depot manager is dropping parcels on the belt…', again: 'Enter: another batch', brief: 'Sort parcels onto the right van: North = Harbor Street, Quay Walk · East = Maple Avenue, Cedar Road · South = Station Road, Mill Lane · West = Park Row, Elm Court. Walk onto the right pad and stand there.' },
};
const fares: PadsCfg = {
  id: 'transit', limit: 110, perQuestion: 9, goal: 10, payMul: 0.6, payCap: 340, make: (r, n) => fareQuestion(r, n), scenery: 'bus', pads: ['', '', '', ''],
  words: { what: 'Tickets sold', done: 'Smooth boarding!', wait: 'The first passengers are queuing at the ticket desk…', again: 'Enter: another rush', brief: 'Ticket desk. Fares: $2 per zone, children half price, seniors $1 off. Walk onto the pad with the right price and stand there.' },
};
wrap('delivery', [v('Parcel sorting', 'Sort parcels onto the right route van by street name.', 'W/S walk · A/D turn', (s) => new PadsSim(routing, s))], DRIVE);
wrap('transit', [v('Ticket desk', 'Work out the fare and walk onto the right price.', 'W/S walk · A/D turn', (s) => new PadsSim(fares, s))], DRIVE);
registerVariants('carsales', [
  v('Showroom floor', 'Match each customer to the one car that suits them and their budget.', 'W/S walk · A/D turn', (s) => new PadsSim(showroom, s)),
  v('Valeting', 'Vacuum and wipe down a showroom car before the customer arrives.', 'W/S walk · A/D turn · hold E/Space', (s) => new SweepSim(carBay, s)),
]);

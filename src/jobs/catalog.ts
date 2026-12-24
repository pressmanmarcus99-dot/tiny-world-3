// What jobs exist, which industry each belongs to and what they pay. The rules themselves are in the sims.
import './forklift';
import './crane';
import './flight';
import './mower';
import './baggage';
import './kitchen';
import './stationJobs';
import './driveJobs';
import './miniJobs';

export interface JobInfo {
  id: string;
  industry: string;
  title: string;
  blurb: string;
  keys: string;
}
export const JOB_INFO: ReadonlyArray<JobInfo> = [
  { id: 'forklift', industry: 'Construction', title: 'Forklift operator', blurb: 'Move steel, brick and lumber from the yard and the racks into the delivery bays. Damaged loads and crashes cost you.', keys: 'W/S drive · A/D steer · R lift · F lower' },
  { id: 'crane', industry: 'Construction', title: 'Tower crane operator', blurb: 'Hook steel and brick loads in the yard and set each one on the pad of its own colour. The load swings when you start and stop, so ease it down, clear the half-built blocks and never drop it.', keys: 'A/D slew · W/S trolley · R/F hoist · Space hook/release' },
  { id: 'mower', industry: 'Landscaping', title: 'Lawn mowing', blurb: 'Mow the whole lawn on a ride-on mower before time runs out, without mowing the flower beds or sprinklers or driving into the pond.', keys: 'W/S drive · A/D turn · Space blades' },
  { id: 'flight', industry: 'Airline & airport', title: 'Airline captain (short hop)', blurb: 'Take off from Harbor Airport, fly the three gates to the next airport, line up and land on its runway: gear down, flaps out, gentle touchdown, then stop. Rushing a landing costs you the aircraft.', keys: 'W/S nose down/up · A/D bank · R/F throttle · Z/X flaps · G gear' },
  { id: 'baggage', industry: 'Airline & airport', title: 'Baggage tug driver', blurb: 'Hitch baggage carts, tow them across the apron without speeding or clipping an aircraft, and park each one beside the right flight.', keys: 'W/S drive · A/D steer · Space release hitch' },
  { id: 'kitchen', industry: 'Restaurant', title: 'Line cook', blurb: 'Take buns, patties and lettuce, chop and grill them yourself, build the burger on a plate and carry it to the right table before the customer walks out.', keys: 'W/S walk · A/D turn · E grab/put down · F knife' },
  { id: 'supermarket', industry: 'Supermarket', title: 'Stock clerk', blurb: 'Take stock from the crates, price it with the price gun and shelve it where the shelf is empty.', keys: 'W/S walk · A/D turn · E grab/put down · F price gun' },
  { id: 'hotel', industry: 'Hotel & resort', title: 'Housekeeper', blurb: 'Wash the sheets, build room kits from sheets, towel and soap on the trolley and take them to the rooms that called.', keys: 'W/S walk · A/D turn · E grab/put down' },
  { id: 'hospital', industry: 'Hospital', title: 'Ward nurse', blurb: 'Sterilise syringes, scrub gauze, prepare injections and dressings on the trays and take them to the right bed in time.', keys: 'W/S walk · A/D turn · E grab/put down · F scrub' },
  { id: 'school', industry: 'School & education', title: 'Teaching assistant', blurb: 'Photocopy worksheets, make work packs with pencils and hand packs and textbooks to the pupils who need them.', keys: 'W/S walk · A/D turn · E grab/put down' },
  { id: 'automotive', industry: 'Automotive', title: 'Mechanic', blurb: 'Balance tyres, charge batteries (without overcharging them) and fetch oil to the bay that asked.', keys: 'W/S walk · A/D turn · E grab/put down · F balancer' },
  { id: 'electrical', industry: 'Electrical', title: 'Electrician', blurb: 'Strip cable, wire breakers on the bench, test the circuit (without overloading it) and install it at the right panel.', keys: 'W/S walk · A/D turn · E grab/put down · F wire stripper' },
  { id: 'plumbing', industry: 'Plumbing', title: 'Plumber', blurb: 'Cut pipe, make joints from pipe, fitting and tape, pressure-test them and fit them to the leaking fixture.', keys: 'W/S walk · A/D turn · E grab/put down · F pipe cutter' },
  { id: 'media', industry: 'Media & entertainment', title: 'Studio crew', blurb: 'Charge batteries, rig cameras and take rigs, mics and lights to the set that is calling for them.', keys: 'W/S walk · A/D turn · E grab/put down' },
  { id: 'entertainment', industry: 'Entertainment & recreation', title: 'Park concessions', blurb: 'Pop corn (without burning it), fill tubs, pour sodas and serve the guests at the windows.', keys: 'W/S walk · A/D turn · E grab/put down · F soda tap' },
  { id: 'delivery', industry: 'Delivery & logistics', title: 'Van driver', blurb: 'Load parcels at the depot, deliver them to the addresses in time and obey the speed limit.', keys: 'W/S drive · A/D steer · hold Space to load/hand over' },
  { id: 'transit', industry: 'Public transport', title: 'Bus driver', blurb: 'Run the route to the timetable, stop properly at every stop with the doors open, and mind the pedestrians.', keys: 'W/S drive · A/D steer · hold Space for doors' },
  { id: 'waste', industry: 'Waste & recycling', title: 'Refuse collector', blurb: 'Empty every bin, then tip general waste at the landfill and recycling at the recycling centre.', keys: 'W/S drive · A/D steer · hold Space to lift' },
  { id: 'fire', industry: 'Fire & rescue', title: 'Firefighter', blurb: 'Race to burning buildings, set up within hose range and put each fire out before it spreads.', keys: 'W/S drive · A/D steer · hold Space for the hose' },
  { id: 'police', industry: 'Police', title: 'Patrol officer', blurb: 'Chase down stolen cars and pull them over without ramming or hitting anyone.', keys: 'W/S drive · A/D steer · hold Space for the siren' },
  { id: 'farming', industry: 'Farming', title: 'Tractor driver', blurb: 'Plough and harvest the field row by row, staying inside the strips, then park at the barn.', keys: 'W/S drive · A/D steer · hold Space to work' },
  { id: 'carsales', industry: 'Car sales', title: 'Car salesperson', blurb: 'Match customers to the one car that fits their needs and budget, and valet the showroom cars before they arrive.', keys: 'W/S walk · A/D turn' },
  { id: 'fishing', industry: 'Fishing & marine', title: 'Boat skipper', blurb: 'Handle a drifting boat, trawl the fish schools at low speed, avoid rocks and boats and land the catch at the dock.', keys: 'W/S throttle · A/D steer · hold Space to trawl' },
];
/** The career ladder every position shares: titles per rung, what each rung pays relative to the base rate, and the
 *  experience (sum of shift scores) needed to reach it. Level 0 means "not hired yet". */
export const LEVEL_TITLES = ['Applicant', 'Trainee', 'Operator', 'Senior', 'Supervisor'];
export const LEVEL_PAY = [0, 0.8, 1, 1.3, 1.7];
export const LEVEL_XP = [0, 0, 250, 700, 1500];
export const HIRE_SCORE = 60; // the first shift at a workplace is the interview
export const PROMOTION_BONUS = 100;
export const levelFor = (xp: number): number => {
  let l = 1;
  for (let i = 2; i < LEVEL_XP.length; i++) if (xp >= LEVEL_XP[i]) l = i;
  return l;
};
export const jobInfo = (id: string): JobInfo | undefined => JOB_INFO.find((j) => j.id === id);

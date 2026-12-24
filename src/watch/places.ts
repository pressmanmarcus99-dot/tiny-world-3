// What is inside the buildings of the town. Every shop, restaurant and office is one of a few ROOM FLOWS (quick counter, sit-down
// restaurant, retail shop, service counter, front desk) dressed with its own menu, colours and staff, so the city feels big while
// the code is shared. This file is data and rules only (no drawing): menus, prep times, how busy a place is at each hour, wait times
// for a table, reservations and tips. The room layout is in placeLayout.ts and the client that runs it is in placeMode.ts.
import { HAIR, HAIR_COLORS } from './wardrobe';
import { dayAt, hourAt } from './gameClock';

export type Flow = 'quick' | 'sitdown' | 'retail' | 'service' | 'desk';
export type Course = 'drink' | 'starter' | 'main' | 'dessert';
export type Prop = 'cup' | 'plate' | 'bowl' | 'box' | 'cone' | 'bag' | 'bread' | 'item';
/** Something that really happens when a service is done. */
export type Act = { kind: 'hair'; value: string } | { kind: 'hairColor'; value: number } | { kind: 'statement' } | { kind: 'advice' } | { kind: 'workout' } | { kind: 'film' } | { kind: 'read' } | { kind: 'wash' };

export interface Offer {
  id: string;
  name: string;
  price: number;
  /** Seconds the staff need to make it (or, for a service, how long it takes). */
  prep: number;
  mood: number;
  fill: number;
  energy?: number;
  course?: Course;
  prop: Prop;
  col: number;
  blurb?: string;
  act?: Act;
}

export type Fixtures = 'none' | 'chairs' | 'treadmills' | 'machines' | 'books' | 'theatre' | 'tellers' | 'mailboxes' | 'cages' | 'desks' | 'lobby';
export type Station = 'grill' | 'oven' | 'espresso' | 'wok' | 'fryer' | 'icebox' | 'sushi' | 'stove' | 'bakeoven' | 'taco' | 'grillbar' | 'curry' | 'none';
/** What the front desk of a building leads to (the panels the game already had). */
export type Desk = 'job' | 'store' | 'realty' | 'sports' | 'intercom' | 'shop';

export interface Arch {
  id: string;
  title: string;
  flow: Flow;
  w: number;
  d: number;
  floor: number;
  wall: number;
  accent: number;
  counter: number;
  uniform: number;
  station: Station;
  fixtures: Fixtures;
  /** What the person at the counter says first. */
  greet: string;
  /** Things the staff say when you chat (a few per place). */
  chat: string[];
  offers: Offer[];
  /** Number of dining tables (sit-down) or small tables (quick). */
  tables: number;
  /** Hours (0..24) when it is at its busiest. Restaurants fill up then. */
  peaks: number[];
  /** Opening hours; outside them a place is closed (the staff say so and nobody serves you). */
  open: [number, number];
  desk?: Desk;
  /** Who works the till and what they are called in the HUD. */
  clerkRole: string;
}

const f = (id: string, name: string, price: number, prep: number, mood: number, fill: number, prop: Prop, col: number, course: Course = 'main', extra: Partial<Offer> = {}): Offer => ({ id, name, price, prep, mood, fill, prop, col, course, ...extra });

const base = (id: string, title: string, flow: Flow, w: number, d: number, c: Partial<Arch> & Pick<Arch, 'floor' | 'wall' | 'accent' | 'counter' | 'uniform' | 'offers' | 'greet'>): Arch => ({
  id,
  title,
  flow,
  w,
  d,
  station: 'none',
  fixtures: 'none',
  chat: ['Busy day, busy day. Thanks for dropping in!', 'We love regulars. See you again soon!'],
  tables: flow === 'sitdown' ? 8 : flow === 'quick' ? 4 : 0,
  peaks: [12.5, 18.5],
  open: [6, 23],
  clerkRole: flow === 'sitdown' ? 'Host' : flow === 'quick' ? 'Cashier' : 'Clerk',
  ...c,
});

export const ARCHES: Record<string, Arch> = {};
const add = (a: Arch): void => {
  ARCHES[a.id] = a;
};

// ------------------------------------------------------------------ quick counters (order, wait, collect, eat at a table)
add(base('burger', 'Burger counter', 'quick', 13, 10, { floor: 0xd8cdb8, wall: 0xe8d9b8, accent: 0xd9481f, counter: 0xb83a1a, uniform: 0xd9481f, station: 'grill', open: [7, 24], peaks: [12.5, 18.5, 21],
  greet: 'Welcome to Burger Shack! What can I get started for you?', chat: ['The grill never really cools down in here.', 'Our fries are cut by hand every morning. Honest.', 'Quiet for now. Wait until the lunch rush!'],
  offers: [f('burger', 'Pit Burger', 9, 14, 18, 34, 'box', 0xc8803a), f('cheese', 'Double Cheese', 12, 16, 22, 44, 'box', 0xe0a030), f('fries', 'Hot Fries', 5, 9, 10, 16, 'bag', 0xe8c04a, 'starter'), f('shake', 'Thick Shake', 6, 7, 12, 14, 'cup', 0xf0c0d0, 'drink'), f('drink', 'Cold Drink', 4, 3, 8, 8, 'cup', 0x4a8ad0, 'drink')] }));
add(base('pizza', 'Pizza counter', 'quick', 13, 10, { floor: 0xcfc4b0, wall: 0xf0e0c0, accent: 0xc9362f, counter: 0x9a2a24, uniform: 0xc9362f, station: 'oven',
  greet: 'Ciao! Pizza by the slice or the whole pie?', chat: ['The oven runs at 450 degrees. Mind the peel!', 'We stretch the dough by hand, the old way.', 'Try the garlic knots, they vanish fast.'],
  offers: [f('slice', 'Pizza slice', 7, 12, 14, 26, 'plate', 0xe0a040), f('hotdog', 'Grid Dog', 8, 8, 15, 28, 'bread', 0xc06030), f('knots', 'Garlic knots', 5, 8, 9, 14, 'bag', 0xd8b070, 'starter'), f('pie', 'Whole pie', 22, 24, 30, 70, 'box', 0xd89030), f('drink', 'Cold Drink', 4, 3, 8, 8, 'cup', 0x4a8ad0, 'drink')] }));
add(base('diner', 'Diner counter', 'quick', 14, 11, { floor: 0xd0d0c0, wall: 0xdcc8a8, accent: 0xc84a3a, counter: 0x4a3a30, uniform: 0xc84a3a, station: 'grill', desk: 'job', open: [5, 24],
  greet: 'Morning, hon! Sit anywhere. Coffee?', chat: ['We have fed the harbour crews since before the cranes.', 'Pie of the day is on the board.', 'The cook is fast but do not rush her.'],
  offers: [f('club', 'Club sandwich', 8, 11, 12, 30, 'plate', 0xd8b878), f('pancake', 'Pancake stack', 9, 13, 16, 32, 'plate', 0xe0b060), f('eggs', 'Eggs & toast', 8, 10, 13, 28, 'plate', 0xf0d070), f('coffee', 'Black coffee', 3, 4, 6, 3, 'cup', 0x3a2a20, 'drink'), f('pie', 'Slice of pie', 5, 5, 10, 14, 'plate', 0xc07040, 'dessert')] }));
add(base('bakery', 'Bakery', 'quick', 11, 10, { floor: 0xe0d0b0, wall: 0xf4e4c4, accent: 0xe0b060, counter: 0xa8743a, uniform: 0xf4f0e4, station: 'bakeoven', open: [5, 18], peaks: [8, 12],
  greet: 'Good day! Everything is fresh out of the oven.', chat: ['We start at three in the morning, you know.', 'The sourdough is a hundred years old. The starter, I mean.', 'Cinnamon rolls are the pride of the house.'],
  offers: [f('croissant', 'Butter croissant', 4, 5, 10, 14, 'bread', 0xd8a050), f('roll', 'Cinnamon roll', 5, 6, 13, 18, 'bread', 0xb87040), f('sourdough', 'Sourdough loaf', 7, 3, 8, 30, 'bread', 0xb08040), f('tart', 'Fruit tart', 6, 6, 14, 14, 'plate', 0xd05060, 'dessert'), f('latte', 'Latte', 4, 6, 8, 5, 'cup', 0xc0a080, 'drink')] }));
add(base('cafe', 'Café', 'quick', 11, 10, { floor: 0x9a7a58, wall: 0xe8dcc8, accent: 0x8a6a4a, counter: 0x5a4030, uniform: 0x8a6a4a, station: 'espresso', open: [6, 21], peaks: [8, 15.5],
  greet: 'Hi! What can I make you?', chat: ['Beans come in fresh from the harbour every week.', 'The oat milk is the busiest thing in the building.', 'Take the window seat if you want to watch the road.'],
  offers: [f('espresso', 'Espresso', 3, 4, 6, 1, 'cup', 0x3a2418, 'drink'), f('latte', 'Latte', 4, 7, 9, 6, 'cup', 0xc0a080, 'drink'), f('mocha', 'Mocha', 5, 8, 11, 8, 'cup', 0x6a4030, 'drink'), f('muffin', 'Blueberry muffin', 4, 3, 9, 14, 'bread', 0x6a5090, 'starter'), f('panini', 'Cheese panini', 7, 10, 12, 26, 'plate', 0xe0b860)] }));
add(base('tacos', 'Taqueria', 'quick', 12, 10, { floor: 0xc8a878, wall: 0xf0c880, accent: 0xe08a2a, counter: 0x2a8a6a, uniform: 0xe08a2a, station: 'taco', peaks: [12.5, 19, 23],
  greet: '¡Hola! Tacos? Burritos? Tell me what you want!', chat: ['The salsa verde is mine. Careful, it bites.', 'Tuesday is taco Tuesday every day here.', 'Everything is made to order. Good things take a minute.'],
  offers: [f('taco', 'Street taco', 3, 6, 9, 14, 'plate', 0xe0b050), f('tacos3', 'Taco trio', 8, 12, 17, 38, 'plate', 0xe0b050), f('burrito', 'Carne burrito', 9, 13, 16, 42, 'bread', 0xd0a860), f('nachos', 'Loaded nachos', 8, 10, 14, 30, 'bowl', 0xe0a030, 'starter'), f('horchata', 'Horchata', 3, 3, 7, 8, 'cup', 0xf0e8d0, 'drink')] }));
add(base('pita', 'Pita counter', 'quick', 10, 9, { floor: 0xc8b890, wall: 0xe8d0a0, accent: 0xc8a050, counter: 0x6a8a3a, uniform: 0xc8a050, station: 'grillbar',
  greet: 'Welcome, welcome! Pita, plate, or box?', chat: ['The meat turns on the spit all day long.', 'Garlic sauce is free, but you will smell it for hours.', 'My cousin makes the baklava. Trust me.'],
  offers: [f('gyro', 'Chicken gyro', 8, 8, 14, 32, 'bread', 0xe0c080), f('falafel', 'Falafel pita', 7, 8, 13, 28, 'bread', 0xb89050), f('hummus', 'Hummus & bread', 5, 4, 9, 16, 'bowl', 0xe8d8a8, 'starter'), f('baklava', 'Baklava', 4, 2, 11, 10, 'plate', 0xd0a040, 'dessert'), f('tea', 'Mint tea', 3, 4, 7, 3, 'cup', 0x80b060, 'drink')] }));
add(base('noodles', 'Noodle bar', 'quick', 12, 10, { floor: 0x7a3a2a, wall: 0xc84a3a, accent: 0xb83a2a, counter: 0x2a1a14, uniform: 0xb83a2a, station: 'wok', peaks: [12.5, 19.5],
  greet: 'Welcome to Golden Wok! Noodles or rice?', chat: ['Hear that? That is wok hei, the breath of the wok.', 'The chef trained for ten years. You can taste it.', 'Fried rice is quick, noodles are worth the wait.'],
  offers: [f('lomein', 'Chicken lo mein', 9, 12, 14, 36, 'box', 0xd8a050), f('friedrice', 'Egg fried rice', 7, 10, 12, 32, 'box', 0xe8d080), f('dumplings', 'Pork dumplings', 6, 9, 12, 18, 'plate', 0xe8e0c0, 'starter'), f('springroll', 'Spring rolls', 4, 7, 8, 12, 'bag', 0xd0a040, 'starter'), f('tea', 'Jasmine tea', 3, 3, 7, 3, 'cup', 0xc0b070, 'drink')] }));
add(base('icecream', 'Ice cream parlour', 'quick', 10, 9, { floor: 0xf0d8e0, wall: 0xfce8f0, accent: 0xf0a0c0, counter: 0x80c8d8, uniform: 0xf0a0c0, station: 'icebox', open: [11, 23], peaks: [15.5, 20],
  greet: 'Hi! One scoop, two, or the big sundae?', chat: ['Strawberry is homemade from the farm outside town.', 'Brain freeze is a free extra.', 'The waffle cones are baked right here.'],
  offers: [f('scoop1', 'One scoop', 3, 4, 10, 6, 'cone', 0xf0a0c0), f('scoop2', 'Two scoops', 5, 6, 14, 10, 'cone', 0xc0e0a0), f('sundae', 'Big sundae', 8, 9, 20, 16, 'bowl', 0xf0d0a0, 'dessert'), f('float', 'Root beer float', 6, 6, 13, 10, 'cup', 0x6a3a20, 'drink'), f('cone', 'Waffle cone', 2, 3, 5, 4, 'cone', 0xe0b070)] }));
add(base('wings', 'Wing shop', 'quick', 11, 10, { floor: 0x5a4a40, wall: 0xe0602a, accent: 0xe0602a, counter: 0x2a2a2a, uniform: 0xe0602a, station: 'fryer', peaks: [13, 19.5, 22],
  greet: 'Yo! Wings? How hot can you handle?', chat: ['Mild, hot or "call my mum". Choose wisely.', 'Sauce recipe is a family secret.', 'Game night is our busiest night.'],
  offers: [f('wings6', 'Six wings', 8, 12, 14, 26, 'box', 0xc86a30), f('wings12', 'Twelve wings', 14, 15, 22, 50, 'box', 0xc86a30), f('fries', 'Loaded fries', 6, 8, 11, 20, 'bag', 0xe8c04a, 'starter'), f('slaw', 'Coleslaw', 3, 2, 4, 6, 'bowl', 0xd0e0b0, 'starter'), f('soda', 'Big soda', 3, 3, 8, 8, 'cup', 0x4a8ad0, 'drink')] }));

// ------------------------------------------------------------------ sit-down restaurants (host, wait or reserve, waiter, courses, bill, tip)
add(base('italian', 'Italian restaurant', 'sitdown', 18, 14, { floor: 0x7a5a3a, wall: 0xd8b890, accent: 0xb85a3a, counter: 0x4a2a1a, uniform: 0x2a2a2a, station: 'stove', tables: 8, open: [11, 24], peaks: [12.5, 19, 20.5],
  greet: 'Buonasera! Welcome to Trattoria Rosa.', chat: ['Mamma makes the sauce. Nobody else is allowed to touch it.', 'The tiramisu is the reason people come back.', 'Friday nights we are full by seven. Reserve if you can!'],
  offers: [f('bruschetta', 'Bruschetta', 7, 8, 9, 12, 'plate', 0xd05040, 'starter'), f('soup', 'Minestrone', 7, 9, 9, 16, 'bowl', 0xc86a40, 'starter'), f('carbonara', 'Spaghetti carbonara', 16, 20, 18, 46, 'plate', 0xe8d8a0), f('lasagna', 'Lasagna', 17, 22, 19, 50, 'plate', 0xc06040), f('margherita', 'Margherita pizza', 14, 18, 16, 44, 'plate', 0xd05040), f('tiramisu', 'Tiramisu', 8, 5, 16, 14, 'plate', 0xb89070, 'dessert'), f('wine', 'House red', 7, 3, 10, 2, 'cup', 0x802040, 'drink'), f('lemonade', 'Lemonade', 4, 3, 6, 4, 'cup', 0xf0e070, 'drink')] }));
add(base('steakhouse', 'Steakhouse', 'sitdown', 18, 14, { floor: 0x3a2a24, wall: 0x6a3a30, accent: 0x8a2a2a, counter: 0x2a1a14, uniform: 0x1a1a1a, station: 'grillbar', tables: 8, open: [16, 24], peaks: [19, 20.5],
  greet: 'Good evening. Do you have a reservation?', chat: ['All our beef is aged thirty days in the back room.', 'Medium rare is the only correct answer.', 'Save room for the cheesecake.'],
  offers: [f('wedge', 'Wedge salad', 9, 6, 8, 10, 'plate', 0x80b060, 'starter'), f('shrimp', 'Shrimp cocktail', 13, 8, 12, 12, 'plate', 0xe08060, 'starter'), f('ribeye', 'Ribeye steak', 34, 26, 26, 55, 'plate', 0x8a3a2a), f('filet', 'Filet mignon', 38, 24, 28, 50, 'plate', 0x9a4a3a), f('salmon', 'Grilled salmon', 26, 20, 20, 44, 'plate', 0xe0907a), f('cheesecake', 'Cheesecake', 9, 4, 16, 14, 'plate', 0xf0e0b0, 'dessert'), f('cola', 'Cola', 3, 2, 6, 6, 'cup', 0x3a2418, 'drink'), f('wine', 'Cabernet', 12, 3, 12, 2, 'cup', 0x601030, 'drink')] }));
add(base('sushi', 'Sushi restaurant', 'sitdown', 18, 14, { floor: 0xc8b08a, wall: 0xf0e8d8, accent: 0xc83a4a, counter: 0x2a1a14, uniform: 0xf4f0e8, station: 'sushi', tables: 7, open: [11.5, 23], peaks: [12.5, 19.5],
  greet: 'Irasshaimase! Welcome to Sakura.', chat: ['The fish arrives at five every morning.', 'Try the omakase if you cannot choose.', 'Wasabi is real, not the green paste. Careful!'],
  offers: [f('edamame', 'Edamame', 5, 5, 6, 8, 'bowl', 0x80b050, 'starter'), f('miso', 'Miso soup', 4, 5, 7, 10, 'bowl', 0xd8a060, 'starter'), f('salmonroll', 'Salmon roll set', 15, 16, 17, 36, 'plate', 0xe88060), f('nigiri', 'Nigiri platter', 22, 20, 22, 42, 'plate', 0xe8d0b0), f('ramen', 'Tonkotsu ramen', 14, 17, 16, 44, 'bowl', 0xe0c080), f('mochi', 'Mochi', 6, 3, 12, 10, 'plate', 0xf0b0c0, 'dessert'), f('greentea', 'Green tea', 3, 3, 7, 2, 'cup', 0x80a050, 'drink')] }));
add(base('curry', 'Curry house', 'sitdown', 16, 13, { floor: 0x8a5a2a, wall: 0xd8902a, accent: 0xd8902a, counter: 0x3a2014, uniform: 0xf0e8d8, station: 'curry', tables: 7, open: [11, 23.5], peaks: [13, 19.5],
  greet: 'Namaste! Welcome to Curry House.', chat: ['The spice level is a negotiation. Be honest with me.', 'Naan comes straight off the tandoor wall.', 'Ask for the chef\'s special on Sundays.'],
  offers: [f('samosa', 'Samosas', 5, 7, 8, 12, 'plate', 0xd8a050, 'starter'), f('papadum', 'Papadums', 3, 3, 4, 6, 'plate', 0xe8d0a0, 'starter'), f('tikka', 'Chicken tikka masala', 15, 18, 17, 46, 'bowl', 0xc86a30), f('korma', 'Lamb korma', 17, 20, 18, 48, 'bowl', 0xd8a060), f('dal', 'Dal & rice', 11, 14, 13, 40, 'bowl', 0xd8b050), f('naan', 'Garlic naan', 4, 5, 8, 14, 'bread', 0xe0c080, 'starter'), f('kulfi', 'Mango kulfi', 6, 3, 13, 10, 'plate', 0xf0c050, 'dessert'), f('lassi', 'Mango lassi', 5, 3, 9, 8, 'cup', 0xf0b040, 'drink')] }));

// ------------------------------------------------------------------ retail (browse, then ask at the till; you are given what you buy)
const retail = (id: string, title: string, c: Parameters<typeof base>[5], extra: Partial<Arch> = {}): void => add(base(id, title, 'retail', 14, 11, { ...c, ...extra }));
retail('grocery', 'Grocery', { floor: 0xcfd0c0, wall: 0xe8efdc, accent: 0x2a8f4f, counter: 0x2a6a3a, uniform: 0x2a8f4f, greet: 'Hello! Finding everything alright?', desk: 'shop', chat: ['Fresh deliveries every morning at six.', 'The apples are from the farm up the hill.', 'Need a hand with a recipe? Just ask.'],
  offers: [f('sandwich', 'Club sandwich', 8, 3, 12, 30, 'bag', 0xd8b878), f('fruit', 'Fruit bowl', 6, 3, 9, 18, 'bowl', 0xe06040), f('drink', 'Cold Drink', 4, 1, 8, 8, 'cup', 0x4a8ad0, 'drink'), f('salad', 'Garden salad', 7, 3, 10, 20, 'bowl', 0x80b060), f('chocolate', 'Chocolate bar', 2, 1, 7, 8, 'item', 0x5a3020)] });
retail('pharmacy', 'Pharmacy', { floor: 0xe8f0ee, wall: 0xf4fbf8, accent: 0x3aa38a, counter: 0xe0e8e8, uniform: 0xf4fbf8, greet: 'Hello, how can I help you today?', chat: ['If it is more than a cold, see a doctor, love.', 'Vitamin C is by the till.', 'Sleep. Water. Repeat. That is my whole advice.'],
  offers: [f('vitamins', 'Vitamin C tablets', 7, 2, 4, 0, 'item', 0xf0a030, 'main', { energy: 8 }), f('energy', 'Energy gel', 4, 2, 5, 6, 'item', 0xd8e040, 'main', { energy: 12 }), f('sleep', 'Herbal tea for sleep', 5, 2, 8, 2, 'item', 0x80a070, 'main', { energy: 6 }), f('plasters', 'Plasters', 3, 2, 2, 0, 'item', 0xf0c0a0), f('mints', 'Fresh mints', 2, 1, 4, 2, 'item', 0xa0e0e0)] });
retail('books', 'Bookshop', { floor: 0x7a5a42, wall: 0xc8a888, accent: 0x7a4a6a, counter: 0x4a2a1a, uniform: 0x7a4a6a, greet: 'Welcome! Looking for something to get lost in?', chat: ['A good book is a day off you can carry.', 'We have a cat. She sits wherever she likes.', 'The mystery shelf is the busiest one.'],
  offers: [f('novel', 'Paperback novel', 9, 2, 14, 0, 'item', 0x7a4a6a), f('cooking', 'Cookbook', 18, 2, 11, 0, 'item', 0xc06040), f('comic', 'Comic book', 5, 1, 10, 0, 'item', 0xe0c040), f('map', 'Town map', 6, 1, 4, 0, 'item', 0xd8c080), f('magazine', 'Racing magazine', 6, 1, 8, 0, 'item', 0xc03030)] });
retail('florist', 'Florist', { floor: 0xd8d0c0, wall: 0xf8e8ee, accent: 0xd86a9a, counter: 0xf0e0d0, uniform: 0x80b060, greet: 'Hello! Flowers for someone special?', chat: ['Roses are the safe choice. Tulips are the brave one.', 'Keep them in water and out of the sun.', 'The scent in here is the best part of my job.'],
  offers: [f('roses', 'Dozen red roses', 28, 5, 20, 0, 'item', 0xc02040), f('tulips', 'Tulip bunch', 12, 3, 13, 0, 'item', 0xf080a0), f('sun', 'Sunflowers', 10, 3, 12, 0, 'item', 0xf0c020), f('plant', 'Potted plant', 14, 2, 10, 0, 'item', 0x50a050), f('card', 'Greeting card', 3, 1, 4, 0, 'item', 0xf0e0e0)] });
retail('electronics', 'Electronics shop', { floor: 0x4a4e58, wall: 0x2a3040, accent: 0x2a4a8a, counter: 0x1a1e28, uniform: 0x2a4a8a, greet: 'Hey! Looking for anything specific?', chat: ['Nothing here is waterproof. Nothing.', 'That one is on sale, between you and me.', 'Ask about the extended warranty. Or do not.'],
  offers: [f('headphones', 'Headphones', 49, 2, 16, 0, 'item', 0x2a2a2a), f('speaker', 'Pocket speaker', 35, 2, 14, 0, 'item', 0x3a6ad0), f('game', 'Video game', 40, 2, 18, 0, 'item', 0x40b040), f('cable', 'Charging cable', 8, 1, 3, 0, 'item', 0xe0e0e0), f('watch', 'Fitness band', 59, 2, 16, 0, 'item', 0xd04040, 'main', { energy: 5 })] });
retail('hardware', 'Hardware store', { floor: 0x8a8a84, wall: 0xc8b890, accent: 0xb06a2a, counter: 0x6a4a2a, uniform: 0xd08030, greet: 'Afternoon! What are you fixing?', chat: ['If it moves and should not, duct tape. If it does not and should, WD-40.', 'Measure twice, cut once.', 'The paint desk can mix any colour you can describe.'],
  offers: [f('hammer', 'Claw hammer', 14, 2, 6, 0, 'item', 0x8a8a90), f('tape', 'Duct tape', 5, 1, 3, 0, 'item', 0x909090), f('paint', 'Tin of paint', 18, 2, 8, 0, 'item', 0x50a0c0), f('bulb', 'Light bulbs', 6, 1, 2, 0, 'item', 0xf0e0a0), f('gloves', 'Work gloves', 9, 1, 5, 0, 'item', 0xd0a030)] });
retail('toys', 'Toy shop', { floor: 0xf0d870, wall: 0xf8f0d8, accent: 0xe05a5a, counter: 0x50a0d0, uniform: 0xe05a5a, greet: 'Hello there! Fancy a play?', chat: ['We have a demo car track in the back. Go on.', 'Grown-ups buy the most puzzles.', 'The robot dog is the Christmas hit again.'],
  offers: [f('puzzle', '500-piece puzzle', 15, 2, 14, 0, 'item', 0x50a0d0), f('car', 'Toy racing car', 9, 1, 12, 0, 'item', 0xd03030), f('plush', 'Plush bear', 12, 1, 12, 0, 'item', 0xc09060), f('blocks', 'Building blocks', 20, 2, 14, 0, 'item', 0xe0c030), f('yoyo', 'Yo-yo', 4, 1, 7, 0, 'item', 0x60c060)] });
retail('thrift', 'Thrift shop', { floor: 0xa89a7a, wall: 0xd8cca8, accent: 0x9a8a6a, counter: 0x6a5a3a, uniform: 0x9a8a6a, greet: 'Hi! Take your time, everything is a one-off.', chat: ['Everything here has had a first life.', 'The jackets come in on Thursdays.', 'Last month someone found a Picasso. Well, a print.'],
  offers: [f('jacket', 'Vintage jacket', 16, 2, 14, 0, 'item', 0x6a4a30), f('lamp', 'Old lamp', 9, 2, 8, 0, 'item', 0xe0c070), f('record', 'Vinyl record', 7, 1, 11, 0, 'item', 0x202020), f('mug', 'Odd mug', 2, 1, 5, 0, 'item', 0x90c0c0), f('hat', 'Straw hat', 6, 1, 7, 0, 'item', 0xe0c880)] });
retail('jewel', 'Jewellers', { floor: 0x2a2040, wall: 0x4a3a6a, accent: 0xe0c060, counter: 0x1a1428, uniform: 0x1a1a1a, greet: 'Good day. May I show you something?', chat: ['The diamond is not the expensive part. The story is.', 'Every ring is checked under the loupe.', 'Engraving takes ten minutes. Worth it.'],
  offers: [f('ring', 'Silver ring', 45, 4, 18, 0, 'item', 0xe0e0e8), f('necklace', 'Pendant necklace', 60, 4, 20, 0, 'item', 0xe0c060), f('earrings', 'Pearl earrings', 52, 4, 19, 0, 'item', 0xf0f0e8), f('cufflinks', 'Cufflinks', 30, 3, 13, 0, 'item', 0xb0b0c0), f('watch', 'Dress watch', 90, 5, 24, 0, 'item', 0xd8c070)] });
retail('pets', 'Pet shop', { floor: 0xd0e0d0, wall: 0xe8f4e8, accent: 0x5ab08a, counter: 0x80c0a0, uniform: 0x5ab08a, greet: 'Hello! Come say hi to the puppies.', chat: ['The parrot knows twelve words. Eleven are rude.', 'Dogs know when you are sad. Cats pretend not to.', 'Adoption day is the first Saturday.'],
  offers: [f('treats', 'Dog treats', 6, 1, 8, 0, 'item', 0xc08040), f('toy', 'Squeaky toy', 5, 1, 7, 0, 'item', 0xe05050), f('catnip', 'Catnip mouse', 4, 1, 6, 0, 'item', 0x70b070), f('goldfish', 'Goldfish (in a bag)', 8, 3, 12, 0, 'item', 0xf08030), f('collar', 'Collar', 10, 1, 7, 0, 'item', 0x3a6ad0)] });

// ------------------------------------------------------------------ services (you pay, then it takes a while)
add(base('bank', 'Bank', 'service', 16, 12, { floor: 0xd8d4c0, wall: 0xe8e4d0, accent: 0x2a5a3a, counter: 0x6a5a3a, uniform: 0x2a3a5a, fixtures: 'tellers', open: [9, 17], peaks: [12, 16], clerkRole: 'Teller',
  greet: 'Good day, welcome to Sunny Bank. How can I help?', chat: ['Compound interest is the eighth wonder of the world, they say.', 'The vault door is forty centimetres thick.', 'Markets are jumpy today. I never look.'],
  offers: [{ id: 'statement', name: 'Account statement', price: 0, prep: 6, mood: 0, fill: 0, prop: 'item', col: 0xf0f0e0, act: { kind: 'statement' }, blurb: 'What you have: cash, shares and property' }, { id: 'advice', name: 'Talk to the advisor', price: 0, prep: 8, mood: 1, fill: 0, prop: 'item', col: 0xf0f0e0, act: { kind: 'advice' }, blurb: 'The three biggest movers on the market now' }] }));
add(base('post', 'Post office', 'service', 14, 11, { floor: 0xc8c4b8, wall: 0xdcdcd0, accent: 0x2a4f9a, counter: 0x2a4f9a, uniform: 0x2a4f9a, fixtures: 'mailboxes', open: [8, 18], clerkRole: 'Postmaster',
  greet: 'Next, please! Stamps? Parcels?', chat: ['Last collection is at five.', 'People still send postcards. I love them for it.', 'No, I cannot weigh your cat.'],
  offers: [f('postcard', 'Postcard & stamp', 2, 4, 4, 0, 'item', 0xf0e0c0), f('letter', 'Stamp book', 6, 3, 3, 0, 'item', 0xe0c0a0), f('box', 'Parcel box', 4, 3, 2, 0, 'box', 0xc8a070)] }));
add(base('barber', 'Barber shop', 'service', 12, 10, { floor: 0x30303a, wall: 0x6a6a78, accent: 0xb03030, counter: 0x2a2a30, uniform: 0x202030, fixtures: 'chairs', open: [9, 20], clerkRole: 'Barber',
  greet: 'Take a seat. What are we doing today?', chat: ['A good cut changes the whole week.', 'Straight razor, hot towel. Old school.', 'I never gossip. Well. Almost never.'],
  offers: HAIR.slice(1).map((h) => ({ id: `hair:${h.id}`, name: `${h.name} cut`, price: 12, prep: 12, mood: 10, fill: 0, prop: 'item' as Prop, col: 0xb03030, act: { kind: 'hair' as const, value: h.id } })) }));
add(base('salon', 'Hair salon', 'service', 11, 10, { floor: 0xf0e0f0, wall: 0xe8d0e8, accent: 0xb06ab0, counter: 0xf8f0f8, uniform: 0xb06ab0, fixtures: 'chairs', open: [9, 20], clerkRole: 'Stylist',
  greet: 'Hello gorgeous! New colour or just a trim?', chat: ['Colour is confidence in a bottle.', 'Nine out of ten people say "just a trim" and then ask for blue.', 'Wash first, then we talk.'],
  offers: HAIR_COLORS.map((c, i) => ({ id: `dye:${i}`, name: `Colour ${i + 1}`, price: 14, prep: 14, mood: 11, fill: 0, prop: 'item' as Prop, col: c, act: { kind: 'hairColor' as const, value: i } })) }));
add(base('gym', 'Gym', 'service', 16, 12, { floor: 0x2a2a2e, wall: 0x4a4a52, accent: 0xe03030, counter: 0x1a1a1e, uniform: 0xe03030, fixtures: 'treadmills', open: [5, 23], peaks: [7, 18], clerkRole: 'Receptionist',
  greet: 'Welcome to FitZone. Day pass?', chat: ['Nobody regrets a workout. Ever.', 'The sauna is broken. Again.', 'Wipe the machine down, please!'],
  offers: [{ id: 'pass', name: 'Day pass: workout', price: 8, prep: 20, mood: 14, fill: -8, energy: -12, prop: 'item', col: 0xe03030, act: { kind: 'workout' }, blurb: 'Run, lift, feel great (and tired and hungry)' }, f('shake', 'Protein shake', 5, 6, 6, 12, 'cup', 0xc0a080, 'drink')] }));
add(base('laundry', 'Laundromat', 'service', 11, 10, { floor: 0xb8d0e0, wall: 0xe0f0f8, accent: 0x6aa0c8, counter: 0x80b0d0, uniform: 0x6aa0c8, fixtures: 'machines', open: [6, 23], clerkRole: 'Attendant',
  greet: 'Machines two to six are free. Quarters at the change machine.', chat: ['Socks vanish here. Nobody knows where.', 'Do not overload the dryer. Please.', 'The best conversations happen at the folding table.'],
  offers: [{ id: 'wash', name: 'Wash & dry', price: 4, prep: 22, mood: 5, fill: 0, prop: 'bag', col: 0x80b0d8, act: { kind: 'wash' }, blurb: 'Fresh clothes feel good' }, f('softener', 'Fabric softener', 2, 1, 1, 0, 'item', 0xe0f0f8)] }));
add(base('library', 'Library', 'service', 20, 14, { floor: 0x8a7a5a, wall: 0xc8b890, accent: 0x8a7a5a, counter: 0x4a3a2a, uniform: 0x6a5a3a, fixtures: 'books', open: [8, 20], clerkRole: 'Librarian',
  greet: 'Shh! Welcome to the library. Reading or borrowing?', chat: ['Quiet is a feature, not a bug.', 'The local history shelf is underrated.', 'Fines are waived for people who say sorry nicely.'],
  offers: [{ id: 'read', name: 'Read quietly for a while', price: 0, prep: 20, mood: 8, fill: 0, energy: 4, prop: 'item', col: 0x8a7a5a, act: { kind: 'read' }, blurb: 'Free. Sit with a book and rest' }] }));
add(base('cinema', 'Cinema', 'service', 20, 14, { floor: 0x3a1a2a, wall: 0x2a1a3a, accent: 0xe0c060, counter: 0x4a2a5a, uniform: 0x3a2a5a, fixtures: 'theatre', open: [11, 24], peaks: [19, 21.5], clerkRole: 'Box office',
  greet: 'Welcome to the Grand! A ticket for the next showing?', chat: ['The projector is older than I am.', 'Do not talk during the film. I will know.', 'Popcorn is the real profit.'],
  offers: [{ id: 'ticket', name: 'Ticket to the next showing', price: 11, prep: 45, mood: 18, fill: 0, energy: 3, prop: 'item', col: 0xe0c060, act: { kind: 'film' }, blurb: 'Starts on the hour' }, f('popcorn', 'Popcorn', 6, 5, 9, 12, 'bag', 0xf0e0a0, 'starter'), f('soda', 'Big soda', 4, 3, 7, 8, 'cup', 0x4a8ad0, 'drink')] }));

// ------------------------------------------------------------------ front desks of the buildings that already had panels
const desk = (id: string, title: string, d: Desk, c: Partial<Arch>): void => add(base(id, title, 'desk', 12, 9, { floor: 0xc8c4b8, wall: 0xdcdcd0, accent: 0x2a4a8a, counter: 0x4a4a52, uniform: 0x2a4a8a, offers: [], greet: 'Hello, can I help you?', desk: d, open: [0, 24], ...c }));
desk('workplace', 'Reception', 'job', { clerkRole: 'Receptionist', greet: 'Hello! Are you here for a shift, or just visiting?', chat: ['The foreman checks every shift personally.', 'Safety first, pay second. In that order.', 'Employees get a better uniform. Just saying.'] });
desk('clothes', 'Clothes store', 'store', { clerkRole: 'Shop assistant', floor: 0xe8d8e0, wall: 0xf8e8f0, accent: 0xc83a8a, uniform: 0xc83a8a, greet: 'Welcome in! Fancy a new look? The fitting room is free.', chat: ['New season just landed.', 'Black goes with everything. So I am told.', 'Try the hats. Everyone laughs, then buys one.'] });
desk('realty', 'Estate agent', 'realty', { clerkRole: 'Agent', floor: 0xd8d4c8, greet: 'Welcome! Looking to buy your first place?', chat: ['Location, location, location.', 'Everything I show you has a front door and a pitched roof.', 'Flats are cheaper, houses have gardens.'] });
desk('sportsdesk', 'Sports desk', 'sports', { clerkRole: 'Host', greet: 'Hi! Want the scores, the table, or a bet?', chat: ['The league is tight this season.', 'Never bet what you cannot afford to lose.', 'Home advantage is real. The data says so.'] });
desk('lobby', 'Apartment lobby', 'intercom', { clerkRole: 'Concierge', floor: 0xcfc6b4, wall: 0xe6dcc8, greet: 'Good day. Whose flat are you here to see?', chat: ['No parcels left at the door, please.', 'The lift is slow but it is honest.', 'Quiet hours start at ten.'] });

export const archOf = (id: string | undefined): Arch | null => (id ? ARCHES[id] ?? null : null);

/** Which interior a building has: places carry their own, the rest are looked up by what they are. */
export function archIdFor(b: { id: string; kind: string; arch?: string }): string | null {
  if (b.kind === 'place') return b.arch ? (b.arch === 'thrift' || ARCHES[b.arch] ? b.arch : null) : null;
  if (b.kind === 'shop') return b.id === 'market' ? 'grocery' : b.id;
  if (b.kind === 'job') return b.id === 'diner' ? 'diner' : 'workplace';
  if (b.kind === 'store') return 'clothes';
  if (b.kind === 'realty') return 'realty';
  if (b.kind === 'sports') return 'sportsdesk';
  if (b.kind === 'apartments') return 'lobby';
  return null;
}

// ------------------------------------------------------------------ staff
const NAMES = ['Maria', 'Tom', 'Aiko', 'Dev', 'Lena', 'Omar', 'Sofia', 'Jack', 'Priya', 'Marco', 'Chloe', 'Yusuf', 'Nina', 'Hugo', 'Ines', 'Ravi', 'Zoe', 'Karl', 'Mei', 'Leo'];
export function hash(...parts: Array<string | number>): number {
  let h = 2166136261;
  for (const p of parts) for (const ch of String(p)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h >>> 0;
}
/** The names of the people working in this place (stable: the same person is always at the same counter). */
export const staffName = (archId: string, role: number): string => NAMES[hash(archId, 'staff', role) % NAMES.length];
export const rnd = (seed: number): number => (hash(seed) % 10000) / 10000;

// ------------------------------------------------------------------ busy-ness, waits and reservations
export const isOpen = (a: Arch, hour: number): boolean => (a.open[0] <= a.open[1] ? hour >= a.open[0] && hour < a.open[1] : hour >= a.open[0] || hour < a.open[1]);

/** How full the place is at this hour (0..1): peaks at mealtimes, with some luck that depends on the day. */
export function occupancy(a: Arch, hour: number, day: number): number {
  let o = 0.12;
  for (const p of a.peaks) o += 0.8 * Math.exp(-(((hour - p) / 1.1) ** 2));
  o += (rnd(hash(a.id, day, Math.floor(hour * 2))) - 0.5) * 0.22;
  return Math.max(0.05, Math.min(1.1, o));
}
/** How many of the tables are taken right now, and how many (0..4) parties are queuing. */
export function tablesTaken(a: Arch, nowMs: number): { taken: number; queue: number } {
  const o = occupancy(a, hourAt(nowMs), dayAt(nowMs));
  const taken = Math.min(a.tables, Math.round(o * a.tables));
  const queue = o > 1 ? Math.min(4, Math.round((o - 1) * 25)) : 0;
  return { taken, queue };
}
/** Seconds (real) you would wait for a table without a reservation. 0 when one is free. Game minutes are real seconds. */
export function waitForTable(a: Arch, nowMs: number, party: number): number {
  const { taken, queue } = tablesTaken(a, nowMs);
  if (taken < a.tables && queue === 0) return 0;
  return Math.round(14 + queue * 9 + (party > 2 ? 6 : 0) + rnd(hash(a.id, Math.floor(nowMs / 20000))) * 8);
}

export interface Reservation {
  place: string;
  /** Wall-clock ms of the table time. */
  at: number;
  party: number;
}
/** Table times you can book: every half game-hour from 1 to 4 game hours from now that falls inside opening hours. */
export function reservationSlots(a: Arch, nowMs: number): number[] {
  const out: number[] = [];
  const first = Math.ceil((nowMs + 60_000) / 30_000) * 30_000;
  for (let i = 0; i < 8; i++) {
    const at = first + i * 30_000;
    if (isOpen(a, hourAt(at))) out.push(at);
  }
  return out.slice(0, 6);
}
/** Does this reservation let you in now? From half a game hour before to a game hour after. */
export const reservationValid = (r: Reservation, nowMs: number): boolean => nowMs >= r.at - 30_000 && nowMs <= r.at + 60_000;
export const reservationAt = (rs: ReadonlyArray<Reservation>, place: string, nowMs: number): Reservation | null => rs.find((r) => r.place === place && reservationValid(r, nowMs)) ?? null;

// ------------------------------------------------------------------ cooking and bills
/** How long a group of dishes takes the kitchen: the slowest, plus a little for every other one (the cooks work in parallel). */
export function prepTime(items: ReadonlyArray<Offer>): number {
  if (!items.length) return 0;
  const longest = Math.max(...items.map((i) => i.prep));
  const rest = items.reduce((s, i) => s + i.prep, 0) - longest;
  return Math.round((longest + rest * 0.25) * 10) / 10;
}
export const COURSE_ORDER: Course[] = ['drink', 'starter', 'main', 'dessert'];
export const COURSE_NAME: Record<Course, string> = { drink: 'Drinks', starter: 'Starters', main: 'Mains', dessert: 'Desserts' };
export const TIPS = [0, 10, 15, 20];
export const tipFor = (bill: number, pct: number): number => Math.round(bill * pct) / 100;
/** The waiter's reply to what you tipped. */
export function tipReaction(pct: number): { line: string; mood: number } {
  if (pct <= 0) return { line: 'Oh. Well. Thank you for coming.', mood: -2 };
  if (pct < 15) return { line: 'Thank you, we appreciate it.', mood: 0 };
  if (pct < 20) return { line: 'Thank you so much! Come again!', mood: 3 };
  return { line: 'Wow, thank you! You made my night. Come back soon!', mood: 6 };
}
export const total = (items: ReadonlyArray<Offer>): number => Math.round(items.reduce((s, i) => s + i.price, 0) * 100) / 100;

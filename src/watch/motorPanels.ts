// The panels of the three motor businesses: the new-car dealership, the used lot and the garage and fuel station. Each is a list of
// lines and buttons; `motorAction` does what a button says. Plain data in, plain data out, so they can be tested without a browser.
import { CAR_MODELS, COLORS, MAX_CARS, askingPrice, fillCost, modelOf, newCar, repairCost, saleHours, saleReady, tradeInValue, unitPrice, usedToday, valueOf, type Car } from './cars';
import type { Wallet } from './save';

export interface MotorCtx {
  w: Wallet;
  /** The game clock in ms. */
  now: number;
  /** Is this car close enough to the business to be worked on? */
  near: (c: Car) => boolean;
  /** Where a new car goes (a free spot by the door), or null. */
  spot: () => { x: number; y: number; yaw: number } | null;
  /** The dealership: trading in the car you drive against the new one. */
  trade: boolean;
}
export interface MotorPanel {
  id: string;
  title: string;
  lines: string[];
  buttons: Array<{ id: string; label: string; cls?: 'go' | 'warn'; disabled?: boolean }>;
}
export interface MotorResult {
  toast: string;
  trade?: boolean;
}
const fmt = (n: number): string => `$${Math.floor(n).toLocaleString('en-US')}`;
const nameOf = (c: Car): string => modelOf(c.model)?.name ?? c.model;
const colorName = (c: Car): string => COLORS.find((x) => x.hex === c.color)?.name ?? '';
export const describe = (c: Car): string => `${colorName(c)} ${nameOf(c)}  ·  ${Math.round(c.miles).toLocaleString('en-US')} mi  ·  condition ${Math.round(c.cond)}%`;

export function motorPanel(arch: string, title: string, ctx: MotorCtx): MotorPanel {
  const { w } = ctx;
  const cur = w.car;
  const status = `Balance ${fmt(w.money)}  ·  ${w.cars.length}/${MAX_CARS} cars${cur ? `  ·  driving ${nameOf(cur)}` : ''}`;
  const sold = w.cars.filter((c) => saleReady(c, ctx.now));
  const collect = sold.map((c) => ({ id: `collect:${c.id}`, label: `SOLD: ${nameOf(c)}  ·  collect ${fmt(c.listing?.ask ?? 0)}`, cls: 'go' as const }));
  if (arch === 'dealer') {
    const tradeOk = !!cur && ctx.near(cur);
    const credit = ctx.trade && cur ? tradeInValue(cur) : 0;
    return {
      id: 'motor:dealer',
      title: title.toUpperCase(),
      lines: ['Brand-new cars, delivered to the forecourt with a quarter tank. Trade in the car you drive for its part-exchange value.', status, cur ? `Part-exchange: ${describe(cur)}  →  ${fmt(tradeInValue(cur))}${tradeOk ? '' : '  (bring it here first)'}` : 'You have no car to trade in.'],
      buttons: [
        ...collect,
        { id: 'start:carsales', label: 'WORK A SHIFT  ·  car salesperson (showroom floor or valeting)', cls: 'go' as const },
        ...(cur ? [{ id: 'trade', label: ctx.trade ? '✓ TRADING IN YOUR CAR' : 'TRADE IN YOUR CAR', disabled: !tradeOk }] : []),
        ...CAR_MODELS.map((m) => ({ id: `new:${m.id}`, label: `${m.name}  ·  ${fmt(m.price - credit)}  ·  ${Math.round(m.top * 3.6)} km/h  ·  ${m.blurb}`, disabled: w.money < m.price - credit })),
        { id: 'close', label: 'Leave' },
      ],
    };
  }
  if (arch === 'used') {
    const stock = usedToday(ctx.now).filter((c) => !w.cars.some((x) => x.from === c.id));
    const cands = [0.9, 1.0, 1.15];
    return {
      id: 'motor:used',
      title: title.toUpperCase(),
      lines: ['Used cars, a fresh batch every day. Prices are what they are. We buy cars too, or you can list yours privately and wait for a buyer.', status],
      buttons: [
        ...collect,
        ...stock.map((c) => ({ id: `used:${c.id}`, label: `${describe(c)}  ·  ${fmt(askingPrice(c))}`, disabled: w.money < askingPrice(c) })),
        ...(cur
          ? [
              { id: 'sellnow', label: `SELL YOUR ${nameOf(cur).toUpperCase()} TO THE LOT  ·  ${fmt(tradeInValue(cur))}`, cls: 'warn' as const, disabled: !ctx.near(cur) },
              ...(cur.listing
                ? [{ id: 'unlist', label: `WITHDRAW YOUR LISTING (asking ${fmt(cur.listing.ask)})` }]
                : cands.map((k) => ({ id: `list:${k}`, label: `LIST IT PRIVATELY  ·  ask ${fmt(valueOf(cur) * k)}  ·  buyer in about ${saleHours(cur, Math.round(valueOf(cur) * k)) ?? '?'} h` }))),
            ]
          : []),
        { id: 'close', label: 'Leave' },
      ],
    };
  }
  const nearCur = !!cur && ctx.near(cur);
  const fill = cur ? fillCost(cur) : { units: 0, cost: 0 };
  const m = cur ? modelOf(cur.model) : undefined;
  return {
    id: 'motor:service',
    title: title.toUpperCase(),
    lines: ['Fuel, charging and repairs. The car has to be here: drive it onto the forecourt first.', status, cur ? `${describe(cur)}  ·  ${m?.electric ? 'charge' : 'fuel'} ${Math.round(cur.fuel)}/${m?.tank} ${m?.electric ? 'kWh' : 'L'}  ·  ${cur.plate}` : 'You have no car.'],
    buttons: [
      ...collect,
      ...(cur ? [
        { id: 'fill', label: `${m?.electric ? 'CHARGE' : 'FILL UP'}  ·  ${Math.round(fill.units)} ${m?.electric ? 'kWh' : 'L'} at $${m ? unitPrice(m).toFixed(2) : '0'}/unit  ·  ${fmt(fill.cost)}`, disabled: !nearCur || fill.units < 1 || w.money < fill.cost },
        { id: 'repair', label: `REPAIR  ·  ${Math.round(cur.cond)}% → 100%  ·  ${fmt(repairCost(cur))}`, disabled: !nearCur || repairCost(cur) <= 0 || w.money < repairCost(cur) },
      ] : []),
      ...w.cars.filter((c) => c.id !== cur?.id).map((c) => ({ id: `switch:${c.id}`, label: `DRIVE THIS ONE INSTEAD  ·  ${describe(c)}` })),
      { id: 'close', label: 'Leave' },
    ],
  };
}

export function motorAction(arch: string, id: string, ctx: MotorCtx): MotorResult {
  const { w } = ctx;
  const cur = w.car;
  if (id === 'trade') return { toast: '', trade: !ctx.trade };
  if (id.startsWith('collect:')) {
    const c = w.cars.find((x) => x.id === id.slice(8));
    if (!c || !saleReady(c, ctx.now) || !c.listing) return { toast: 'Nothing to collect.' };
    const ask = c.listing.ask;
    w.sellCar(c.id, ask);
    return { toast: `Sold your ${nameOf(c)} for ${fmt(ask)}.` };
  }
  if (id.startsWith('switch:')) {
    const c = w.cars.find((x) => x.id === id.slice(7));
    if (!c) return { toast: '' };
    w.data.driving = c.id;
    w.save();
    return { toast: `You are driving the ${nameOf(c)} now.` };
  }
  if (id === 'fill' && cur) {
    if (!ctx.near(cur)) return { toast: 'Bring the car here first.' };
    const f = fillCost(cur);
    if (!w.spend(f.cost)) return { toast: 'You cannot afford that.' };
    cur.fuel = modelOf(cur.model)?.tank ?? cur.fuel;
    w.save();
    return { toast: `Tank full for ${fmt(f.cost)}.` };
  }
  if (id === 'repair' && cur) {
    if (!ctx.near(cur)) return { toast: 'Bring the car here first.' };
    const cost = repairCost(cur);
    if (!w.spend(cost)) return { toast: 'You cannot afford that.' };
    cur.cond = 100;
    w.save();
    return { toast: `Good as new for ${fmt(cost)}.` };
  }
  if (id.startsWith('new:')) {
    const m = modelOf(id.slice(4));
    if (!m) return { toast: '' };
    const spot = ctx.spot();
    const color = COLORS[(w.data.nextCar * 3 + CAR_MODELS.indexOf(m)) % COLORS.length].hex;
    const car = newCar(m.id, color, 'tmp', w.data.nextCar);
    if (spot) car.park = spot;
    const tradeIn = ctx.trade && cur && ctx.near(cur) ? cur : null;
    const err = w.buyCar(car, m.price, tradeIn?.id, tradeIn ? tradeInValue(tradeIn) : 0);
    if (err) return { toast: err };
    w.data.driving = car.id;
    w.save();
    return { toast: `Yours: a new ${m.name}, plate ${car.plate}, waiting on the forecourt.`, trade: false };
  }
  if (id.startsWith('used:')) {
    const c = usedToday(ctx.now).find((x) => x.id === id.slice(5));
    if (!c) return { toast: 'That one has gone.' };
    const spot = ctx.spot();
    const car: Car = { ...c, from: c.id };
    if (spot) car.park = spot;
    const err = w.buyCar(car, askingPrice(c));
    if (err) return { toast: err };
    w.data.driving = car.id;
    w.save();
    return { toast: `You bought the ${nameOf(c)} (${car.plate}). Keys are in the ignition.` };
  }
  if (id === 'sellnow' && cur) {
    if (!ctx.near(cur)) return { toast: 'Bring the car here first.' };
    const v = tradeInValue(cur);
    w.sellCar(cur.id, v);
    return { toast: `The lot bought your ${nameOf(cur)} for ${fmt(v)}.` };
  }
  if (id.startsWith('list:') && cur) {
    const ask = Math.round(valueOf(cur) * Number(id.slice(5)));
    if (saleHours(cur, ask) === null) return { toast: 'Nobody will pay that.' };
    cur.listing = { ask, at: ctx.now };
    w.save();
    return { toast: `Listed for ${fmt(ask)}. Come back when a buyer has turned up.` };
  }
  if (id === 'unlist' && cur) {
    delete cur.listing;
    w.save();
    return { toast: 'Listing withdrawn.' };
  }
  return { toast: '' };
}

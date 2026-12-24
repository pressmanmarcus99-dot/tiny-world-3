import type { V3 } from '../engine/mat4';
import { daylight, lit } from './daylight';
import { mat4Identity, mat4Multiply, mat4RotationX, mat4RotationY, mat4RotationZ, mat4Translation } from '../engine/mat4';
import type { GpuMesh } from '../engine/renderer';
import type { Game } from '../game/game';
import { WatchUi, type TvViewModel } from '../ui/watchUi';
import type { ChannelView, WorldClient } from '../net/worldClient';
import type { Racer } from '../game/race';
import { buildCrewMember } from '../world/pitCrew';
import { FOODS, furnitureDef, tvTier } from './catalog';
import { blockedAt, type Placed } from './layout';
import { newPlan } from './catalog';
import type { Property } from './save';
import { onFloor, onPlot, sanitizePlan, spawnPoint, type Plan } from './plan';
import { GARAGE_NAME, GARAGE_PRICE, PUMP_DISCOUNT, PUMP_LITRES_PER_SECOND, garageDoorMesh, garageSite, setGarageBlocks, slotFor, withPump, type GarageSite } from './garage';
import { BagApp } from '../ui/bagApp';
import { BAG_MAX, bagCount, type BagItem } from './bag';
import { FX_IDS, FX_INFO, RESALE, buffLeft, isFx } from './goods';
import { DeliverApp, type DeliverModel } from '../ui/deliverApp';
import { ARCHES as PLACE_ARCHES, occupancy } from './places';
import { onAir, type NewsFacts } from './news';
import { ANCHOR_SPOTS, buildStudio } from './newsScene';
import { canDeliver, costOf, courierAt, itemsOf, makeOrder, quote as quoteDelivery, restaurants, stageAt } from './delivery';
import { clockText, dayAt, hourAt } from './gameClock';
import { avatarColor, buildAvatar, nearestSeat, projectPoint, seatsFor, standSpot, tvFacingSeat, type Pose, type Seat } from './avatars';
import type { HomeInfoMsg } from '../net/worldClient';
import { adAt } from '../ui/ads';
import { AD_COOLDOWN, AD_FREE_PRICE, AdPlayer, pickAd } from '../ui/adPlayer';
import { SportsCenter } from '../ui/sportsCenter';
import { TICKET_PRICE } from './save';
import type { AdTarget } from '../ui/ads';
import { appeal, collectBnb, listProperty, suggestedRate, tickBnb, unlistProperty } from './bnb';
import { LIVE_BLOCKERS, LIVE_BOUNDS, LIVE_POIS, LIVE_SPAWN, PLAYER_COLOR, POI_REACH, buildFurniture, buildHomeShell, buildLiveExtras, homeSpawn, liveFloor, liveFrame, liveMatrix, liveToWorld, tvPose, type Poi } from './scenes';
import { Wallet, tvTierOf } from './save';
import { FB_PACKS, fbPack, hasConsoleTv } from './consoles';
import { ConsoleGame } from './consoleGame';
import { VendorShift, ITEMS } from './vendor';
import { Walker } from './walker';
import { contactName, type CareerModel, type TakeoutOrder } from '../ui/phone';
import { ringLock, DIVISION_NAME, MIN_RATING, buyoutCost, divisionOf, offers as careerOffers, teamById } from './career';
import { CameraRig, SHOT_NAMES, TvDirector, shotView, type DirectorMode, type ShotKind } from './tvcam';
import { lerpSnapshot } from '../physics/vehicle';
import { MIN_STAKE } from './odds';
import { lotFits, outYawOf } from './city';
import { PlaceClient } from './placeMode';
import { propMesh } from './placeScene';
import { archIdFor } from './places';
import { CHARGE_PRICE, FUEL_PRICE, crash, drive as driveCar, modelOf as carModelOf, performance as carPerf, type Car } from './cars';
import { carMesh } from './carScene';
import { skyline, route as routeMesh, LOOP as ROUTE_LOOP } from './awayScene';
import { CITIES, cityOf, HOME_CITY, MODE_INFO } from './geo';
import { districtOf, styleOf } from './district';
import { CAR_MODELS, COLORS, newCar, valueOf as carValue } from './cars';
import { atHome, boarding, noteWorth, evict as evictHome, payRent, rentDue, tickTrip } from './travel';
import { awayPanel, jobsPanel, transitPanel, travelAction } from './travelPanels';
import { BLDS, EAT_IN, MENUS, ROAD, buildScape, menuPrice, nearestSpot, scapeMesh, staffAt, walkable, type Scape, type Spot } from './scape';
import { motorAction, motorPanel } from './motorPanels';
import { newState as newCarState, spawnSpot, step as stepCar, type CarState } from './townCar';
import { BUILDINGS, Crowd, LOTS, TOWN_SPAWN, nearestPoi as nearestTownPoi, shopDef, townBlocked, townPois, type TownPoi } from './town';
import { buildHouse, buildTower, buildTown, buildTownGlow } from './townScene';
import { BONUS_CHOICES, businessPrice } from '../server/town';
import { describeNeeds } from './needs';
import { VenueClient } from './venueMode';
import { SPORTS, type SportId } from '../sports/league';
import { ArenaClient } from './arenaMode';
import { EMOTES } from '../arena/game/cosmetics';
import { PICKABLE, TIERS, tierById } from '../arena/room';
import { WEAPONS } from '../arena/weapons/definitions';
import { EMOTE_EMOJI, emoteDef, emoteMotion } from './avatars';
import { uniformLook } from './uniforms';
import { HAIR_COLORS, PALETTE, SKINS, decodeLook, encodeLook, itemsFor, owns, shoeSpeed, wearable, wearItem, type Look, type Slot } from './wardrobe';
import { PROPERTY_TYPES } from './catalog';
import { JobClient } from './jobMode';
import { jobVariants } from '../jobs/sim';
import { QUALS, qualError, shiftLine } from '../jobs/schedule';
import { JOB_INFO, jobInfo, LEVEL_PAY, LEVEL_TITLES, LEVEL_XP } from '../jobs/catalog';
import { STOCKS, stockHistory, stockPrice, tickAt } from './stocks';

export type WatchState = 'off' | 'menu' | 'live' | 'home' | 'town' | 'arena' | 'venue' | 'job' | 'place' | 'away';

const fmt = (n: number) => `$${Math.floor(n).toLocaleString('en-US')}`;
const EYE = 1.6;
const TV_REACH = 2.4;

/**
 * Watch mode: a bot-only race programme you can watch live from the stands or at home on a TV, bet on, and earn money around.
 * Owns the wallet, the walker, the two scenes and the Watch UI; the Game lends it the renderer and the circuit drawing.
 */
/** The yaw that looks away from a building whose door faces `f` (x east, y north; yaw 0 faces east). */
const outYaw = outYawOf;

export class WatchMode {
  state: WatchState = 'off';
  readonly wallet: Wallet;
  readonly ui: WatchUi;
  /** The race channel the player is attending (Live) or has on the TV. */
  channelId = '';
  tvChannelId = ''; // '' = follow the live channel; 'bc' = auto-director broadcast
  bettingChannelId = '';
  readonly world: WorldClient;
  private shownFor = '';
  readonly walker = new Walker();
  /** The clothing store: the look you are trying on (null when not shopping) and the page you are on. */
  private fit: Look | null = null;
  private fitTab: Slot | 'skin' = 'shoes';
  private lookCache = new Map<string, Look | null>();
  vendor: VendorShift | null = null;
  tvOn = false;
  private focusIndex = -1; // -1: director's choice
  private viewIndex = 0;
  private voice = false;
  private keys = new Set<string>();
  private meshes: { liveExtras: GpuMesh; person: GpuMesh } | null = null;
  private bnbTimer = 0;
  private bnbKey = '';
  private sportsTv: SportsCenter | null = null;
  private sportsBox: HTMLElement | null = null;
  private sportsPhone: SportsCenter | null = null;
  private sportsTimer = 0;
  private storeMsg = '';
  private readonly adPlayer = new AdPlayer();
  private lastAdAt = -1e9;
  private lastAdId = '';
  private adCount = 0;
  private bnbListings: Array<{ address: string; owner: string; name: string; price: number; rooms: number; guests: number }> = [];
  private bnbMsg = '';
  private pendingStay: { address: string; price: number } | null = null;
  private sleepOnArrive = false;
  /** Someone else's home you are visiting (their published plan and furniture), or null at your own. */
  private visit: { address: string; owner: string; plan: Plan; items: Placed[] } | null = null;
  private pose: Pose = 'stand';
  private seat: Seat | null = null;
  private posTimer = 0;
  private avatarMeshes = new Map<string, GpuMesh>();
  private tvDirector = new TvDirector();
  private rig = new CameraRig();
  private tvKey2 = '';
  private takeout: Array<TakeoutOrder & { food: string; mood: number }> = [];
  private homeMeshes: { key: string; shell: GpuMesh; ceiling: GpuMesh } | null = null;
  private furnitureMesh: { key: string; mesh: GpuMesh } | null = null;
  private camCue = { s: -1000 };
  private lastLine = -1;
  private saveTimer = 0;
  /** Prompt text shown for the nearest interaction. */
  prompt = '';
  private savedEnv: { fog: [number, number, number]; sky: [number, number, number]; ground: [number, number, number]; density: number } | null = null;
  onExit: () => void = () => {};
  /** The stadium lobby's Race button: leave Watch mode for the race setup screen. */
  onRace: () => void = () => {};
  private npcs = new Crowd();
  private townMesh: { town: GpuMesh; houses: Map<string, GpuMesh>; glow: GpuMesh } | null = null;
  private towers = new Map<number, GpuMesh>();
  /** Where you reappear in town after leaving a building. */
  private townReturn = { ...TOWN_SPAWN };
  /** The car you are driving in town (null on foot), the meshes of cars, and the dealership's trade-in switch. */
  private drv: { s: CarState; car: Car; dist: number } | null = null;
  private carMeshes = new Map<string, GpuMesh>();
  private motorTrade = false;
  private awayPage: 'hub' | 'travel' = 'hub';
  private awayMeshes = new Map<string, GpuMesh>();
  /** The place you walk about in while away: a vehicle underway or a city plaza. */
  private scape: Scape | null = null;
  private scapeKey = '';
  private scapeMeshes = new Map<string, { solid: GpuMesh; glass: GpuMesh; glow: GpuMesh }>();
  private sPose: 'stand' | 'sit' | 'lie' = 'stand';
  private sSpot: Spot | null = null;
  private sightAt = -99;
  private awayKind = '';
  private shiftPay = 1;
  private sleepToast = false;
  private pendingAddressToast = false;
  private pushTimer = 0;
  private arena!: ArenaClient;
  private venue!: VenueClient;
  private privacy: { homes: Array<{ pid: number; privacy: string; invited: Array<{ phone: string; name: string }> }>; friends: Array<{ phone: string; name: string }> } = { homes: [], friends: [] };
  private jobs!: JobClient;
  private place!: PlaceClient;
  private deliver = new DeliverApp();
  private bagApp = new BagApp();
  private deliverTimer = 0;
  private doorbell = new Set<number>();
  /** Test hook (?directdoors): doors open the plain panels instead of walking inside, so older scripts keep working. */
  private directDoors = typeof location !== 'undefined' && /[?&]directdoors/.test(location.search);
  private arenaTier = '';
  private arenaLeft = 0;
  /** The emote you are doing (index into the emote list, 0 = none) and when it started. */
  private myEmote = { idx: 0, t: 0 };
  private crowdEmotes = new Map<number, { em: number; t: number }>();

  /** The game console's screen (the TV's Games channel). */
  private consoleGame = new ConsoleGame({
    fb: () => this.wallet.data.fb,
    onFb: (n) => this.wallet.reportFb(n),
    onLeave: () => undefined,
  });

  /** Show the console card while the TV is on the Games channel, hide it otherwise. */
  private syncConsoleTv(): void {
    const want = this.tvOn && this.tvChannelId === 'game' && this.state === 'home';
    if (want) this.consoleGame.showCard();
    else this.consoleGame.hide();
  }

  private pushFb(): void {
    this.consoleGame.pushFb();
  }

  /** The plan, furniture and TV tier of the home you are in (visiting someone, or your own). */
  private get plan(): Plan {
    return this.visit?.plan ?? this.wallet.plan;
  }
  private get items(): Placed[] {
    return this.visit?.items ?? this.wallet.items;
  }
  private get tvTierNow(): number {
    return this.visit ? tvTierOf(this.visit.items) : this.wallet.tvTier;
  }
  private get homeName(): string {
    return this.visit ? `${this.visit.owner}'s home` : this.wallet.here.name;
  }

  constructor(private readonly game: Game) {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this;
    this.world = game.world;
    this.wallet = new Wallet();
    this.ui = new WatchUi();
    const ui = this.ui;
    ui.wallet = this.wallet;
    ui.phone.setClock(() => this.clockNow());
    this.world.onBetOk = () => this.wallet.save();
    this.world.onBetErr = (stake, err) => {
      this.wallet.add(stake);
      ui.toast(err);
    };
    this.world.onSettled = (r) => {
      if (r.credit > 0) this.wallet.add(r.credit);
      for (const b of r.bets) {
        if (b.result === 'won') this.wallet.data.stats.betWon += b.payout - b.stake;
        else if (b.result === 'lost') this.wallet.data.stats.betLost += b.stake;
      }
      this.wallet.save();
      const won = r.bets.reduce((n, b) => n + (b.result === 'won' ? b.payout : 0), 0);
      ui.toast(r.winner === '' ? 'Race cancelled: stakes refunded' : won > 0 ? `Bet won! +$${won}` : `${r.winner} won. Bet lost.`);
    };
    const ph = ui.phone;
    const applyIdentity = () => {
      ph.setIdentity(this.world.phone, this.world.address, this.world.you.name);
      ph.setUser(this.world.user);
      ph.setInbox(this.world.inbox);
      this.publishResidence();
    };
    this.world.onWelcome = applyIdentity;
    ph.onExportSave = () => {
      const blob = new Blob([this.wallet.exportJson()], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `f1-game-save-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      this.ui.toast('Save file downloaded.');
    };
    ph.onImportSave = (text) => {
      this.backupSave('before-import');
      if (!this.wallet.importJson(text)) return false;
      this.reloadAfterSaveChange();
      this.ui.toast('Save loaded.', 3000);
      return true;
    };
    ph.onAuth = (op, user, pass) => {
      if (op === 'logout') {
        this.world.logout();
        ph.setUser('');
        this.ui.toast('Signed out. This browser is a guest again.');
        return;
      }
      ph.setAuthMessage('');
      if (op === 'login') this.world.login(user, pass);
      else this.world.signup(user, pass, this.wallet.exportJson());
    };
    this.world.onAuth = (a) => {
      if (!a.ok) return ph.setAuthMessage(a.error ?? 'That did not work.');
      ph.setUser(a.user ?? '');
      ph.setAuthMessage('');
      if (a.op === 'login' && a.save && (this.backupSave('before-login'), this.wallet.importJson(a.save))) {
        this.ui.toast(`Welcome back, ${a.user}! Your saved game is loaded (the game on this device was backed up first).`, 4500);
        this.reloadAfterSaveChange();
      } else this.ui.toast(a.op === 'signup' ? `Account created: ${a.user}. Your progress is now saved online.` : `Signed in as ${a.user}.`, 3500);
    };
    this.wallet.onSaved = () => {
      const key = this.wallet.data.props.map((p) => `${p.pid}:${p.bnb.listed ? p.bnb.rate : 0}:${p.pid === this.wallet.data.residence ? 1 : 0}`).join();
      if (key !== this.bnbKey) {
        const first = this.bnbKey === '';
        this.bnbKey = key;
        if (!first) this.publishResidence();
      }
      if (!this.world.user) return;
      window.clearTimeout(this.pushTimer);
      this.pushTimer = window.setTimeout(() => this.world.pushSave(this.wallet.exportJson()), 3000);
    };
    this.world.onHomes = () => {
      ph.setIdentity(this.world.phone, this.world.address, this.world.you.name);
      if (this.pendingAddressToast) {
        this.pendingAddressToast = false;
        this.ui.toast(`Your new home's address: ${this.world.homeAddrs[this.wallet.data.residence] ?? this.world.address}`, 4500);
      }
    };
    applyIdentity();
    this.world.onSms = (m) => {
      ph.addSms(m);
      if (m.from !== this.world.phone && !(ph.isOpen && ph.current === 'thread')) ui.toast(`New message from ${contactName(m.from)}: ${m.body.slice(0, 40)}`, 3500);
    };
    this.world.onSmsErr = (e) => ph.showSmsError(e);
    this.world.onGroups = (g) => ph.setGroups(g as never);
    this.world.onGroupUpdate = (g) => ph.upsertGroup(g as never);
    this.world.onGroupMsg = (gid, msg, name) => {
      ph.addGroupMsg(gid, msg);
      if (msg.from !== this.world.phone && !(ph.isOpen && ph.current === 'thread')) ui.toast(`${name} (group): ${msg.body.slice(0, 40)}`, 3000);
    };
    this.world.onGroupLeft = (gid) => ph.removeGroup(gid);
    this.world.onGroupNew = (_gid, name) => ui.toast(`You were added to a group chat: ${name}`, 5000);
    this.world.onGroupErr = (e) => ph.showSmsError(e);
    this.world.onTyping = (key, name) => ph.showTyping(key, name);
    this.world.onContact = (phone, name) => ph.setContact(phone, name);
    ph.onGroupCreate = (name, nums) => this.world.groupCreate(name, nums);
    ph.onGroupSend = (gid, body) => this.world.groupText(gid, body);
    ph.onGroupLeave = (gid) => this.world.groupLeave(gid);
    this.world.onHomeInfo = (h) => this.enterVisit(h);
    this.world.onVisitErr = (e) => ph.setMapsMessage(e);
    this.world.onDir = (homes) => ph.setDirectory(homes);
    this.world.onTv = (t) => this.onSharedTv(t);
    ph.onVisit = (address) => {
      ph.setMapsMessage('Looking up that address…');
      this.world.visit(address);
    };
    ph.onDirectory = () => this.world.directory();
    this.world.onBnb = (l) => {
      this.bnbListings = l;
      this.refreshBnb();
    };
    this.world.onRentErr = (e) => {
      this.pendingStay = null;
      this.bnbMsg = e;
      this.refreshBnb();
    };
    this.world.onRented = (m) => {
      // the server booked it: pay for the night, then arrive and go to bed
      const w = this.wallet;
      if (this.pendingStay?.address !== m.address || w.money < m.price) return;
      w.data.money -= m.price;
      w.save();
      this.pendingStay = null;
      this.sleepOnArrive = true;
      this.world.visit(m.address);
      this.ui.toast(`Booked ${m.address} for ${fmt(m.price)}.`, 3000);
    };
    this.world.onPayout = (amount, note) => {
      const n = Math.floor(amount);
      if (n < 1) return;
      this.wallet.data.money += n;
      if (!note.startsWith('Shift pay') && !/profit|funds/i.test(note)) this.wallet.data.stats.bnbEarned += n;
      this.wallet.save();
      this.world.payoutAck(n);
      this.ui.toast(`${note}: +${fmt(n)}`, 4000);
      this.refreshBnb();
    };
    ph.onBnb = (op, arg, rate) => this.bnbAction(op, arg, rate);
    ph.onPrivacy = (pid, mode) => this.world.setPrivacy(pid, mode);
    ph.onGuest = (pid, phone, add) => this.world.guest(pid, phone, add);
    this.world.onPrivacy = (m) => {
      this.privacy = m;
      this.refreshBnb();
    };
    this.world.onPrivacyErr = (e) => {
      this.bnbMsg = e;
      this.refreshBnb();
    };
    this.world.onEvicted = (address) => {
      if (this.state === 'home' && this.visit?.address === address) this.openTown();
    };
    ph.onCareer = (op, series, team) => {
      if (op === 'sign' && series && team) this.careerMsg = this.wallet.signContract(series, team) ?? 'Contract signed. Good luck!';
      if (op === 'buyout' && series) this.careerMsg = this.wallet.buyOutContract(series) ?? 'You bought out your contract.';
      if (op !== 'refresh') this.ui.phone.setCareer(this.careerModel());
      else this.ui.phone.setCareer(this.careerModel());
    };
    ph.onStock = (op, id, shares) => {
      const t = this.wallet.data.stocks[id];
      const err = op === 'buy' ? this.wallet.buyStock(id, shares, this.clockNow()) : this.wallet.sellStock(id, shares, this.clockNow());
      this.careerMsg = err ?? (op === 'buy' ? `Bought ${shares} ${id}.` : `Sold ${shares} ${id}.`);
      void t;
      this.ui.phone.setCareer(this.careerModel());
    };
    ph.onStore = (id) => this.storeAction(id);
    ph.adProvider = () => adAt(this.clockNow(), { ticket: this.wallet.data.ticket });
    this.sportsPhone = this.sportsCenter(true);
    ph.sportsHost.append(this.sportsPhone.root);
    ph.onAd = (t) => this.adClick(t);
    ph.onOpenApp = (v) => {
      if (v === 'store') this.refreshStore();
      if (v === 'sports') {
        ph.setSportsLocked(!this.wallet.data.ticket);
        this.sportsPhone?.tick(true);
        if (this.wallet.data.ticket) this.adBreak(() => undefined);
      }
      if (v === 'bnb') this.adBreak(() => undefined);
    };
    ph.onSend = (to, body) => this.world.sendText(to, body);
    ph.onOrder = (id) => this.orderTakeout(id);
    ph.deliverHost.append(this.deliver.root);
    this.deliver.onOrder = (bid, ids, tip) => this.placeDelivery(bid, ids, tip);
    ph.bagHost.append(this.bagApp.root);
    this.bagApp.onUse = (key) => {
      const block = this.wallet.fxBlock(key);
      if (block) return block;
      const it = this.wallet.useFromBag(key);
      if (it?.fx && isFx(it.fx)) return `You use ${it.name}: ${FX_INFO[it.fx].blurb}.`;
      return it ? `You use ${it.name}.  Mood ${it.mood >= 0 ? '+' : ''}${it.mood}${it.fill ? `, fullness +${it.fill}` : ''}${it.energy ? `, energy ${it.energy >= 0 ? '+' : ''}${it.energy}` : ''}.` : 'You cannot use that.';
    };
    this.bagApp.onDrop = (key) => void this.wallet.dropFromBag(key);
    this.bagApp.onGift = (key, phone) => {
      const it = this.wallet.data.bag[key];
      if (!it || !phone) return 'Type their phone number first.';
      const [shop, item] = key.split(':');
      if (this.world.status !== 'online' && this.world.status !== 'local') return 'Gifts need the online world.';
      const taken = this.wallet.takeFromBag(key);
      if (!taken) return 'You do not have that any more.';
      this.giftPending.push(taken);
      this.world.sendGift(phone, shop, item, taken.sell);
      return 'Sending…';
    };
    this.world.onGiftOk = (to, name) => {
      this.giftPending.shift();
      this.bagApp.note(`${name} is on its way to ${to}.`);
    };
    this.world.onGiftErr = (error) => {
      const back = this.giftPending.shift();
      if (back) this.wallet.returnToBag(back);
      this.bagApp.note(error);
    };
    this.world.onGifts = () => this.bagApp.setGifts(this.world.gifts.map((g) => ({ id: g.id, from: g.from, name: g.name })));
    this.bagApp.onAccept = (id) => {
      if (bagCount(this.wallet.data.bag) >= BAG_MAX) return this.bagApp.note('Your bag is full. Use or drop something first.');
      this.world.claimGift(id);
    };
    this.world.onGiftGot = (g) => {
      this.wallet.stowShelf(g.shop, { id: g.item, name: g.name, fill: g.fill, mood: g.mood, energy: g.energy, fx: g.fx, sell: g.sell });
      this.bagApp.note(`${g.from} gave you ${g.name}.`);
      this.ui.toast(`${g.from} gave you ${g.name}! It is in your bag.`, 3500);
    };
    this.bagApp.onSell = (key) => {
      const n = this.wallet.sellFromBag(key);
      return n ? `Sold for $${n}.` : 'Nobody wants that.';
    };
    this.venue = new VenueClient({ game, avatarMesh: (c, p, i) => this.avatarMesh(c, p, i), hud: ui.venueHud, now: () => this.clockNow(),
      onResult: (sport, home, away, prize) => {
        const st = this.wallet.data.stats;
        st.sportsPlayed++;
        if (home > away) st.sportsWins++;
        st.sportsEarned += prize;
        this.wallet.add(prize);
        this.wallet.save();
        ui.toast(`${home > away ? 'Victory' : home === away ? 'A tie' : 'Defeat'}: ${home}-${away}. You earn $${prize.toLocaleString('en-US')}.`, 4500);
      },
    });
    this.jobs = new JobClient({ game, avatarMesh: (c, p, i) => this.avatarMesh(c, p, i), hud: ui.jobHud, avatarId: () => this.world.you.id, begin: (job, variant) => (this.world.live ? (this.world.jobStart(job, variant, this.jobTier), true) : false), finish: (job, runs) => (this.world.live ? (this.world.jobFinish(job, runs), true) : false) });
    this.world.onJobGo = (job, seed, addr) => this.jobs.onGo(job, seed, addr);
    this.world.onJobDone = (m) => this.jobs.onDone(m as never);
    this.world.onTown = () => {
      if (this.ui.panelOpen && this.ui.panelKind.startsWith('biz:')) this.bizPanel(this.ui.panelKind.slice(4));
      else if (this.ui.panelOpen && this.ui.panelKind.startsWith('job:')) this.showPlace(this.ui.panelKind.slice(4));
    };
    this.world.onBizOk = (what, b, price) => {
      if (what === 'buy') {
        this.ui.toast(`You now own ${BUILDINGS.find((x) => x.id === b)?.label ?? 'a business'}!`, 3500);
        void price;
      }
    };
    this.world.onBizErr = (error, refund) => {
      if (refund > 0) {
        this.wallet.data.money += refund;
        this.wallet.save();
      }
      this.ui.toast(error, 3500);
    };
    this.place = new PlaceClient({
      game,
      walker: this.walker,
      avatarMesh: (c, p, i) => this.avatarMesh(c, p, i),
      drawYou: (m, pose) => {
        const me = this.world.you.id;
        game.renderer.draw(this.avatarMesh(avatarColor(me), pose, me), m, { spec: 0.1 });
      },
      get wallet() {
        return self.wallet;
      },
      now: () => this.clockNow(),
      panel: (spec) => this.ui.showPanel(spec),
      closePanel: () => this.ui.hidePanel(),
      toast: (t, ms) => this.ui.toast(t, ms),
      exit: () => this.leavePlace(),
      desk: (_kind, id) => this.showPlace(id),
      bank: (act) => this.bankLines(act),
      hud: ui.placeHud,
      setTags: (t) => ui.setTags(t),
      others: () => (this.world.crowdPlace === this.desiredPlace() ? this.world.crowd.map((p) => ({ id: p.id, name: p.name, x: p.x, y: p.y, z: p.z, yaw: p.yaw, pose: p.pose === 'sit' ? ('sit' as const) : ('stand' as const) })) : []),
    });
    this.arena = new ArenaClient({ game, world: this.world, avatarMesh: (c, p, i) => this.avatarMesh(c, p, i), hud: ui.arenaHud, setTags: (t) => ui.setTags(t) });
    this.world.onArenaJoined = (m) => {
      const t = tierById(m.tier);
      if (t && t.entry > 0) this.wallet.add(-t.entry);
      this.wallet.data.stats.arenaFights++;
      this.wallet.save();
      this.enterArena(m.tier);
    };
    this.world.onArenaResult = (m) => {
      this.arena.result = { won: m.won, prize: m.prize };
      this.arenaLeft = 6;
      {
        const r = this.wallet.careerEvent('arena', m.won ? 1 : 2, 2, m.won ? m.prize : 0);
        this.wallet.data.stats.arenaEarned += r.pay + r.prizeBonus;
        if (r.pay + r.prizeBonus > 0) ui.toast(`${r.text || 'Division bonus'}: +$${(r.pay + r.prizeBonus).toLocaleString('en-US')}${r.promoted ? `. PROMOTED: Division ${r.promoted} contracts open.` : ''}`, 5000);
        this.wallet.save();
      }
      if (m.won) {
        this.wallet.add(m.prize);
        this.wallet.data.stats.arenaWins++;
        this.wallet.data.stats.arenaEarned += m.prize;
        this.wallet.save();
        ui.toast(`Victory! You win $${m.prize.toLocaleString('en-US')}.`, 4000);
      }
    };
    ui.onEmote = (idx) => this.doEmote(idx);
    ui.onBack = () => this.openTown();
    ui.onRace = () => this.leaveToRace();
    ui.onPanel = (id) => this.panelAction(id);
    ui.onChannelPick = (id) => {
      this.channelId = id;
      this.bettingChannelId = id;
    };
    ui.betting.onChannel = (id) => (this.bettingChannelId = id);
    ui.phoneBetting.onChannel = (id) => (this.bettingChannelId = id);
    ui.onLive = () => {
      this.visit = null;
      this.enter('live');
    };
    ui.onBuyFood = (id) => this.buyFood(id);
    ui.onVendorItem = (i) => this.vendor?.add(i);
    ui.onVendorServe = () => this.serve();
    ui.onVendorClear = () => this.vendor?.clearTray();
    ui.onVendorClose = () => this.endShift();
    ui.onEditorChange = () => {
      this.furnitureMesh = null;
    };
    ui.onEditorClose = () => this.closeEditor();
    ui.onPhoneClose = () => ui.showPhone(false);
    ui.onCloseModal = () => this.closeModals();
    ui.betting.onBet = (id, stake) => this.bet(id, stake);
    ui.phoneBetting.onBet = (id, stake) => this.bet(id, stake);
    window.addEventListener('keydown', (e) => this.keydown(e));
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }

  get active(): boolean {
    return this.state !== 'off';
  }

  // ------------------------------------------------------------------ lifecycle
  open(): void {
    this.openTown();
  }

  /** The classic Watch menu (grandstand, home, takeout). The town is the front door now; tests and Esc-from-the-stands use this. */
  openMenu(): void {
    this.restoreEnv();
    this.closeModals();
    this.ui.hideAll();
    this.state = 'menu';
    this.ui.showMenu(this.wallet);
  }

  /** Walk around the open-world town (where the game starts). `at` is where you appear (default: where you last went in somewhere). */
  openTown(at: { x: number; y: number; yaw: number } = this.townReturn): void {
    this.bld = null;
    if (!atHome(this.wallet.data.travel)) return this.enterAway();
    if (this.tvOn) this.world.tvSay({ watching: false });
    this.restoreEnv();
    this.closeModals();
    this.ui.hideAll();
    this.state = 'town';
    this.visit = null;
    this.pose = 'stand';
    this.seat = null;
    this.tvOn = false;
    this.vendor = null;
    this.keys.clear();
    this.world.setSubs(new Set());
    this.game.extraScale = 1;
    this.walker.x = at.x;
    this.walker.y = at.y;
    this.walker.yaw = at.yaw;
    this.walker.z = 0;
    this.ui.showHud('TOWN', this.helpText('town'));
    this.ui.setRaceBoxVisible(false);
    this.ui.root.classList.remove('hidden');
    this.world.setPlace('town');
    void this.world.connect();
  }

  /** Leave Watch mode for the race setup screen. */
  private leaveToRace(): void {
    this.restoreEnv();
    this.closeModals();
    this.ui.hideAll();
    this.state = 'off';
    this.world.setPlace('');
    this.world.setSubs(new Set());
    this.game.extraScale = 1;
    this.onRace();
  }

  private leaveHome(): void {
    this.closeModals();
    this.visit = null;
    const back = this.cityReturn;
    this.cityReturn = null;
    this.openTown(this.townReturn);
    if (back && this.state === 'away' && this.scape) {
      this.walker.x = back.x;
      this.walker.y = back.y;
      this.walker.yaw = back.yaw;
    }
  }
  /** Where to stand again on a city's street when you leave a home you entered there. */
  private cityReturn: { x: number; y: number; yaw: number } | null = null;
  /** A house or apartment tower in a city's district: what is for sale, what is yours. */
  private lotPanel(lotId: number, sp?: Spot): void {
    const city = cityOf(this.wallet.data.travel.where);
    if (!city) return;
    const lot = districtOf(city).lots[lotId];
    if (!lot) return;
    const w = this.wallet;
    const mine = (unit: number) => w.data.props.find((q) => q.city && q.city.id === city.id && q.city.lot === lotId && q.city.unit === unit);
    const buttons: Array<{ id: string; label: string; cls?: 'go' | 'warn'; disabled?: boolean }> = [];
    const lines: string[] = [];
    if (lot.kind === 'house') {
      const u = lot.units[0];
      const t = PROPERTY_TYPES.find((x) => x.id === u.typeId)!;
      lines.push(`${t.name} on ${city.name}'s avenues: ${t.blurb}`, `Price in ${city.name}: ${fmt(u.price)}.`);
      const own = mine(u.n);
      if (own) buttons.push({ id: `go:${own.pid}`, label: `GO INSIDE  ·  your ${t.name.toLowerCase()}`, cls: 'go' });
      else buttons.push({ id: `buy:${u.n}`, label: `BUY THIS ${t.name.toUpperCase()}  ·  ${fmt(u.price)}`, disabled: w.money < u.price });
    } else {
      lines.push(`A tower of ${lot.units.length} homes in ${city.name}: flats, lofts and penthouses. Buy the next free one of the kind you want.`);
      for (const typeId of ['flat', 'loft', 'tower']) {
        const t = PROPERTY_TYPES.find((x) => x.id === typeId)!;
        const units = lot.units.filter((u) => u.typeId === typeId);
        const free = units.find((u) => !mine(u.n));
        for (const u of units) {
          const own = mine(u.n);
          if (own) buttons.push({ id: `go:${own.pid}`, label: `GO INSIDE  ·  your ${typeId === 'tower' ? 'penthouse' : typeId} (unit ${u.n % 100})`, cls: 'go' });
        }
        if (free) buttons.push({ id: `buy:${free.n}`, label: `BUY A ${typeId === 'tower' ? 'PENTHOUSE' : t.name.toUpperCase()}  ·  ${fmt(free.price)}  ·  ${units.filter((u) => !mine(u.n)).length} left`, disabled: w.money < free.price });
      }
    }
    buttons.push({ id: 'close', label: 'Leave' });
    this.lotSpot = sp ?? this.lotSpot;
    this.ui.showPanel({ id: `lot:${lotId}`, title: (sp?.label ?? 'HOMES FOR SALE').toUpperCase(), lines: [...lines, `You have ${fmt(w.money)}.`], buttons });
    this.awayKind = 'none';
  }
  private lotSpot: Spot | undefined;
  private lotDo(lotId: number, id: string): void {
    const w = this.wallet;
    const city = cityOf(w.data.travel.where);
    const lot = city ? districtOf(city).lots[lotId] : undefined;
    if (!city || !lot) return;
    if (id.startsWith('go:')) {
      const pid = Number(id.slice(3));
      if (!w.goTo(pid)) return;
      const door = lot.door;
      this.cityReturn = { x: door.x, y: door.y, yaw: door.yaw + Math.PI };
      this.ui.hidePanel();
      this.visit = null;
      this.enter('home');
      return;
    }
    if (id.startsWith('buy:')) {
      const u = lot.units.find((x) => x.n === Number(id.slice(4)));
      if (!u) return;
      const t = PROPERTY_TYPES.find((x) => x.id === u.typeId)!;
      const pid = w.buyProperty(u.typeId, { id: city.id, lot: lotId, unit: u.n, price: u.price, name: `${t.name}, ${city.name}` });
      if (pid === null) return void this.ui.toast('You cannot buy that.');
      this.publishResidence();
      this.ui.toast(`Congratulations! Your new ${t.name.toLowerCase()} in ${city.name} is yours. Press E at the door to go inside.`, 3600);
      this.lotPanel(lotId);
    }
  }

  exit(): void {
    this.restoreEnv();
    this.closeModals();
    this.ui.hideAll();
    this.state = 'off';
    this.visit = null;
    this.pose = 'stand';
    this.seat = null;
    this.world.setPlace('');
    this.tvOn = false;
    this.consoleGame.hide();
    this.vendor = null;
    this.world.setSubs(new Set());
    this.game.extraScale = 1;
    this.onExit();
  }

  // ------------------------------------------------------------------ channels
  /** Race channel ids the TV can show: every channel, plus the auto-director on a 4K TV. */
  tvChannelList(): string[] {
    const ids = this.world.list().map((v) => v.meta.id);
    if (this.tvTierNow >= 2) ids.push('bc');
    if (this.hasSportsTv()) ids.push('sports');
    if (hasConsoleTv(this.items)) ids.push('game');
    ids.push('news');
    return ids;
  }

  /** Live TV Ticket: Sports Center is a channel on every TV you own. */
  private hasSportsTv(): boolean {
    return this.wallet.data.ticket && !this.visit;
  }

  /** Server clock, so every player sees the same game at the same moment. */
  private clockNow(): number {
    return Date.now() + this.world.clockOffset;
  }

  private sportsCenter(canBet: boolean, onClose?: () => void): SportsCenter {
    return new SportsCenter({ wallet: this.wallet, now: () => this.clockNow(), canBet: () => canBet && this.wallet.data.ticket, onClose, onAd: (t) => this.adClick(t) });
  }

  /** Show or hide the full-screen Sports Center (on a TV, or in the sports bar). */
  private tvSportId: SportId = 'basketball';

  private showSports(show: boolean, viewOnly = false): void {
    if (!show) {
      if (this.venue.active && this.venue.tv) this.venue.leave();
      this.sportsBox?.remove();
      this.sportsBox = null;
      this.sportsTv = null;
      return;
    }
    if (this.sportsBox || this.adPlayer.active) return;
    if (!this.wallet.data.adFree && Date.now() - this.lastAdAt >= AD_COOLDOWN) return this.adBreak(() => this.showSports(true, viewOnly));
    const box = document.createElement('div');
    box.id = 'w-sports';
    box.style.cssText = 'position:fixed;inset:4% 8%;z-index:30;border:3px solid #000;border-radius:14px;overflow:hidden;box-shadow:0 0 0 6px #222,0 20px 60px #000c';
    this.sportsTv = this.sportsCenter(!viewOnly, viewOnly ? () => this.showSports(false) : undefined);
    box.append(this.sportsTv.root);
    document.body.append(box);
    this.sportsBox = box;
  }

  /** The TV's sports channel is the arena camera view (same as standing in the arena), with the same controls. */
  private syncSportsTv(): void {
    const want = this.tvOn && this.tvChannelId === 'sports';
    if (!want) {
      this.showSports(false);
      return;
    }
    if (this.venue.active || this.adPlayer.active) return;
    if (!this.wallet.data.adFree && Date.now() - this.lastAdAt >= AD_COOLDOWN) return this.adBreak(() => this.syncSportsTv());
    this.venue.enterTv(this.tvSportId);
  }

  /** What an ad does when you click it. */
  private adClick(t: AdTarget): void {
    const ph = this.ui.phone;
    if (t === 'bets' || t === 'bnb' || t === 'food' || t === 'store' || t === 'sports') {
      this.showSports(false);
      this.ui.showPhone(true);
      ph.show(t);
    } else if (t === 'arena') this.ui.toast('The Boxing Gym is the purple building in the west of town.', 3500);
    else this.ui.toast('The Realty Office is the blue building on Main Street, just north of the plaza.', 3500);
  }

  viewOf(id: string): ChannelView | null {
    if (id === 'bc') return this.world.bc ? (this.world.channels.get(this.world.bc.ch) ?? null) : null;
    return this.world.channels.get(id) ?? null;
  }

  /** The race being attended in person (Live) or the default for betting. */
  attended(): ChannelView | null {
    return this.world.channels.get(this.channelId) ?? null;
  }

  private defaultChannel(): string {
    const list = this.world.list();
    return (this.world.bc && this.world.channels.has(this.world.bc.ch) ? this.world.bc.ch : list[0]?.meta.id) ?? '';
  }

  /** Make the game draw this channel's mirrored race (circuit meshes, cars) and return the race. */
  private sync(view: ChannelView): void {
    const g = this.game;
    const race = view.ensureMirror((id) => g.ensureCircuit(id).track);
    const key = `${view.meta.id}:${view.meta.rn}`;
    if (g.race !== race || this.shownFor !== key) {
      g.race = race;
      g.loadCircuit(view.meta.circuit);
      this.shownFor = key;
      this.camCue.s = -1000;
      this.lastLine = -1;
    }
    g.alpha = view.prepare(performance.now());
  }

  enter(mode: 'live' | 'home'): void {
    if (!this.world.live) this.world.useLocal();
    if (!this.world.channels.has(this.channelId)) this.channelId = this.defaultChannel();
    this.bettingChannelId = this.channelId;
    if (this.tvOn) this.world.tvSay({ watching: false });
    this.state = mode;
    this.wallet.level = 0;
    this.pose = 'stand';
    this.seat = null;
    this.tvOn = false;
    this.vendor = null;
    this.keys.clear();
    this.ui.hideAll();
    this.ui.setRaceBoxVisible(true);
    this.ui.showHud(mode === 'live' ? 'LIVE · in the stands' : (this.visit ? `VISITING · ${this.homeName}` : `HOME · ${this.wallet.here.name}`), this.helpText(mode));
    this.ui.root.classList.remove('hidden');
    if (mode === 'live') {
      this.restoreEnv();
      this.walker.x = LIVE_SPAWN.x;
      this.walker.y = LIVE_SPAWN.y;
      this.walker.yaw = LIVE_SPAWN.yaw;
      this.walker.z = liveFloor(this.walker.x, this.walker.y);
    } else {
      const sp = homeSpawn(this.plan);
      this.walker.x = sp.x;
      this.walker.y = sp.y;
      this.walker.yaw = sp.yaw;
      this.walker.z = 0;
      this.setIndoorEnv();
    }
    this.world.setPlace(this.desiredPlace());
  }

  /** Which shared place the server should put you in: the stands of a race, or a home with an address you can be visited at. */
  private desiredPlace(): string {
    if (this.state === 'town') return 'town';
    if (this.state === 'away') {
      const t = this.wallet.data.travel;
      return t.trip ? `veh:${t.trip.mode}:${t.trip.from}-${t.trip.to}:${t.trip.depart}` : `city:${t.where}${this.bld ? ':bld:' + this.bld : this.shopIn ? ':' + this.shopIn : ''}`;
    }
    if (this.state === 'place') return `in:${this.place.bid}`;
    if (this.state === 'live') return `race:${this.channelId}`;
    if (this.state === 'home') {
      if (this.visit) return `home:${this.visit.address}`;
      const a = this.world.homeAddrs[this.wallet.data.here];
      if (a) return `home:${a}`;
    }
    return '';
  }

  private tickSports(): void {
    const w = this.wallet;
    if (w.data.ticket && w.data.slips.some((x) => !x.result)) {
      const r = w.settleSlips(this.clockNow());
      if (r.won) this.ui.toast(`Sports Center: you won ${fmt(r.paid)}!`, 4500);
      else if (r.lost) this.ui.toast('Sports Center: a bet did not come in.', 3000);
    }
    const watching = this.sportsBox || (this.ui.phoneOpen && this.ui.phone.current === 'sports');
    if (watching && !this.wallet.data.adFree && !this.adPlayer.active && Date.now() - this.lastAdAt > AD_COOLDOWN * 2) this.adBreak(() => undefined, true);
    this.sportsTv?.tick();
    if (this.ui.phoneOpen && this.ui.phone.current === 'home') this.ui.phone.renderAd();
    if (this.ui.phoneOpen && this.ui.phone.current === 'sports') this.sportsPhone?.tick();
  }

  private refreshStore(): void {
    this.ui.phone.setStore({ money: this.wallet.money, ticket: this.wallet.data.ticket, price: TICKET_PRICE, adFree: this.wallet.data.adFree, adFreePrice: AD_FREE_PRICE, message: this.storeMsg, fb: this.wallet.data.fb, packs: FB_PACKS });
  }

  private storeAction(id: string): void {
    this.storeMsg = '';
    if (id === 'ticket') {
      if (this.wallet.data.ticket) this.storeMsg = 'You already own the Live TV Ticket.';
      else if (!this.wallet.buyTicket()) this.storeMsg = 'Not enough money.';
      else {
        this.storeMsg = 'Live TV Ticket bought! Sports Center is now on your phone and on every TV you own (change channel with the arrow keys).';
        this.ui.toast('Live TV Ticket bought: Sports Center unlocked.', 4000);
      }
    }
    if (id === 'adfree') {
      if (this.wallet.data.adFree) this.storeMsg = 'You already have the Ad-Free Pass.';
      else if (!this.wallet.buyAdFree(AD_FREE_PRICE)) this.storeMsg = 'Not enough money.';
      else this.storeMsg = 'Ad-Free Pass bought. No more commercials.';
    }
    const pack = fbPack(id);
    if (pack) {
      if (!this.wallet.buyFb(id)) this.storeMsg = 'Not enough money.';
      else {
        this.storeMsg = `${pack.fb} Fake-Bucks added. Spend them in the Season shop on your console.`;
        this.pushFb();
      }
    }
    this.refreshStore();
  }

  /** Run `then` after a commercial break (at once when you have the Ad-Free Pass or just saw an ad). */
  private adBreak(then: () => void, force = false): void {
    const now = Date.now();
    if (this.wallet.data.adFree || this.adPlayer.active || (!force && now - this.lastAdAt < AD_COOLDOWN)) return then();
    this.keys.clear();
    const id = pickAd(this.lastAdId, this.wallet.data.ticket, this.adCount++ * 7 + Math.floor(now / 60_000));
    this.lastAdId = id;
    this.adPlayer.play(
      id,
      () => {
        if (this.wallet.data.adFree) return null;
        if (!this.wallet.buyAdFree(AD_FREE_PRICE)) return `You need $${AD_FREE_PRICE} for the Ad-Free Pass.`;
        this.ui.toast('Ad-Free Pass bought. No more commercials.', 3000);
        return null;
      },
      () => {
        this.lastAdAt = Date.now();
        then();
      },
    );
  }

  private careerMsg = '';
  private careerModel(): CareerModel {
    const d = this.wallet.data;
    const mk = (id: 'racing' | 'arena', title: string): CareerModel['series'][number] => {
      const c = d.career[id];
      const t = c.contract ? teamById(c.contract.teamId) : undefined;
      const div = divisionOf(c);
      const nextDiv = c.rating >= MIN_RATING[1] ? '' : c.rating >= MIN_RATING[2] ? `Form ${MIN_RATING[1]} unlocks Division 1 teams.` : `Form ${MIN_RATING[2]} unlocks Division 2 teams.`;
      return {
        id,
        title,
        division: DIVISION_NAME[div],
        rating: c.rating,
        events: c.events,
        wins: c.wins,
        points: c.points,
        contract: c.contract && t ? { team: t.name, color: t.color, left: c.contract.left, salary: t.salary, win: t.win, earned: c.contract.earned, buyout: buyoutCost(c) } : null,
        offers: careerOffers(id, c).map((o) => ({ id: o.id, name: o.name, color: o.color, division: DIVISION_NAME[o.division], salary: o.salary, win: o.win, length: o.length })),
        log: c.log,
        next: `${nextDiv} ${id === 'racing' ? 'Race a full race (1+ laps) to earn pay. Higher divisions mean tougher bots and bigger prizes.' : 'Every boxing match pays your salary; wins pay the bonus.'}`.trim(),
      };
    };
    const tick = tickAt(this.clockNow());
    const stocks = STOCKS.map((s) => {
      const hist = stockHistory(s.id, tick, 40);
      const price = hist[hist.length - 1];
      const h = d.stocks[s.id];
      return { id: s.id, name: s.name, sector: s.sector, blurb: s.blurb, price, change: price / hist[hist.length - 5] - 1, history: hist, shares: h?.shares ?? 0, cost: h?.cost ?? 0 };
    });
    const jobs = JOB_INFO.map((j) => {
      const c = this.world.career[j.id];
      const lvl = c?.level ?? 0;
      return { id: j.id, industry: j.industry, title: j.title, level: lvl, levelTitle: LEVEL_TITLES[lvl] ?? '', pay: LEVEL_PAY[lvl] ?? 0, xp: c?.xp ?? 0, nextXp: LEVEL_XP[lvl + 1] ?? null, runs: c?.runs ?? 0, best: c?.best ?? 0, earned: c?.earned ?? 0, status: this.careerLine(j.id) };
    });
    return { money: this.wallet.money, message: this.careerMsg, jobs, stocks, series: [mk('racing', 'Grand Prix racing'), mk('arena', 'Boxing')] };
  }

  /** Build what the Earth B&B phone app shows. */
  private refreshBnb(): void {
    const d = this.wallet.data;
    this.ui.phone.setBnb({
      money: this.wallet.money,
      message: this.bnbMsg,
      earnedTotal: d.stats.bnbEarned,
      ad: adAt(this.clockNow(), { ticket: this.wallet.data.ticket }).line,
      listings: this.bnbListings,
      privacy: Object.fromEntries(this.privacy.homes.map((h) => [h.pid, { mode: h.privacy, invited: h.invited }])),
      friends: this.privacy.friends,
      mine: d.props.map((p) => ({
        pid: p.pid,
        name: p.name,
        address: this.world.homeAddrs[p.pid] ?? '',
        residence: p.pid === d.residence,
        listed: p.bnb.listed,
        rate: p.bnb.rate,
        stays: p.bnb.stays,
        rating: p.bnb.rating,
        earned: p.bnb.earned,
        suggested: suggestedRate(p),
        missing: appeal(p).missing.join(' and '),
      })),
    });
  }

  private bnbAction(op: 'list' | 'unlist' | 'collect' | 'sleep' | 'rent' | 'refresh', arg?: number | string, rate?: number): void {
    const w = this.wallet;
    this.bnbMsg = '';
    if (op === 'refresh') this.world.bnbListings();
    else if (op === 'list' && typeof arg === 'number') {
      const err = listProperty(w, arg, rate ?? 0);
      this.bnbMsg = err ?? '';
      if (!err) this.ui.toast('Listed on Earth B&B. Other players can book it now.', 2500);
    } else if (op === 'unlist' && typeof arg === 'number') unlistProperty(w, arg);
    else if (op === 'collect') {
      const got = collectBnb(w, typeof arg === 'number' ? arg : undefined);
      if (got > 0) this.ui.toast(`Collected ${fmt(got)}`, 2500);
    } else if (op === 'sleep' && typeof arg === 'number') {
      if (!w.goTo(arg)) return;
      this.visit = null;
      this.sleepOnArrive = true;
      this.ui.showPhone(false);
      this.ui.showEditor(false, w);
      this.enter('home');
      this.goToBed();
    } else if (op === 'rent' && typeof arg === 'string') {
      const l = this.bnbListings.find((x) => x.address === arg);
      if (!l) this.bnbMsg = 'That place is no longer listed.';
      else if (w.money < l.price) this.bnbMsg = 'Not enough money for that night.';
      else {
        this.pendingStay = { address: l.address, price: l.price };
        this.world.rent(l.address);
        this.bnbMsg = 'Booking…';
      }
    }
    this.refreshBnb();
  }

  /** Lie down on a free bed in this home, if there is one. */
  private goToBed(): void {
    if (!this.sleepOnArrive) return;
    this.sleepOnArrive = false;
    if (this.state !== 'home') return;
    const taken = this.world.crowd;
    const beds = seatsFor(this.items).filter((x) => x.pose === 'lie');
    const bed = nearestSeat(beds, this.walker.x, this.walker.y, taken, 1e9);
    if (!bed) return void this.ui.toast('There is no free bed here. Add a bed in the editor (Tab), then lie down with F.', 4000);
    this.seat = bed;
    this.pose = 'lie';
    this.walker.x = bed.x;
    this.walker.y = bed.y;
    this.walker.z = bed.z;
    this.walker.yaw = bed.yaw;
    this.ui.toast('You go to bed. Zzz. Press F to wake up.', 2500);
  }

  /** Publish your residence so people can visit it by address. */
  private publishResidence(): void {
    const d = this.wallet.data;
    this.world.publishHomes(d.props.filter((p) => !p.city).map((p) => ({ pid: p.pid, residence: p.pid === d.residence, home: { typeId: p.typeId, floors: 1 + p.upper.length, ...(p.garage ? { garage: p.garage } : {}), name: p.name, plan: p.plan, items: p.items.map((i) => ({ kind: i.kind, x: i.x, y: i.y, rot: i.rot })) }, price: p.bnb.listed && p.pid !== d.residence ? p.bnb.rate : null })));
  }

  private enterVisit(h: HomeInfoMsg): void {
    const ph = this.ui.phone;
    if (h.own) {
      if (h.pid !== undefined && !this.wallet.goTo(h.pid)) this.wallet.goTo(this.wallet.data.residence);
      this.visit = null;
    } else {
      const plan = sanitizePlan(h.home.plan);
      if (!plan) {
        ph.setMapsMessage('That home could not be opened.');
        return;
      }
      const items: Placed[] = h.home.items
        .filter((i) => furnitureDef(i.kind) && Number.isInteger(i.x) && Number.isInteger(i.y))
        .map((i, n) => ({ id: n + 1, kind: i.kind as Placed['kind'], x: i.x, y: i.y, rot: (((i.rot % 4) + 4) % 4) as 0 | 1 | 2 | 3 }));
      this.visit = { address: h.address, owner: h.owner, plan, items };
    }
    ph.setMapsMessage('');
    this.ui.showPhone(false);
    this.ui.showEditor(false, this.wallet);
    this.enter('home');
    this.goToBed();
    this.ui.toast(h.own ? 'Welcome home.' : `You arrive at ${h.address}. Welcome to ${h.owner}'s home.`, 3500);
  }

  /** The TV in this home changed (someone picked a channel, or people started watching). */
  private onSharedTv(t: { place: string; ch: string; watchers: number }): void {
    if (t.place !== this.desiredPlace()) return;
    if (this.tvOn && t.ch && t.ch !== this.tvChannelId && this.tvChannelList().includes(t.ch)) {
      this.tvChannelId = t.ch;
      this.focusIndex = -1;
      this.ui.flickChannel();
    }
  }

  private helpText(mode: 'live' | 'home' | 'town'): string {
    if (mode === 'town') return 'W/S walk · A/D strafe · ←/→ turn · Shift run · E enter or use · P phone';
    return mode === 'live'
      ? 'W/S walk · A/D strafe · ←/→ turn · Shift run · F sit/stand · E interact · B bet · P phone · Esc menu'
      : 'W/S walk · A/D strafe · ←/→ turn · F sit/lie · E use TV · P phone · Tab home editor · Esc menu';
  }

  private setIndoorEnv(): void {
    const e = this.game.renderer.env;
    if (!this.savedEnv) this.savedEnv = { fog: [...e.fogColor], sky: [...e.skyAmbient], ground: [...e.groundAmbient], density: e.fogDensity };
    e.sunColor = [...this.base().sun] as V3;
    e.sunDir = [...this.base().sunDir] as V3;
    e.fogColor = [0.08, 0.09, 0.12];
    e.skyAmbient = [0.62, 0.6, 0.56];
    e.groundAmbient = [0.4, 0.37, 0.33];
    e.fogDensity = 0.004;
  }

  private baseEnv: { fog: V3; sky: V3; ground: V3; sun: V3; sunDir: V3; density: number } | null = null;
  /** The racing game's fixed daytime values (taken once, before the day and night cycle changes anything). */
  private base(): NonNullable<typeof this.baseEnv> {
    if (!this.baseEnv) {
      const e = this.game.renderer.env;
      this.baseEnv = { fog: [...e.fogColor] as V3, sky: [...e.skyAmbient] as V3, ground: [...e.groundAmbient] as V3, sun: [...e.sunColor] as V3, sunDir: [...e.sunDir] as V3, density: e.fogDensity };
    }
    return this.baseEnv;
  }
  private resetEnv(): void {
    const b = this.base();
    const e = this.game.renderer.env;
    e.fogColor = [...b.fog] as V3;
    e.skyAmbient = [...b.sky] as V3;
    e.groundAmbient = [...b.ground] as V3;
    e.sunColor = [...b.sun] as V3;
    e.sunDir = [...b.sunDir] as V3;
    e.fogDensity = b.density;
  }
  private restoreEnv(): void {
    this.savedEnv = null;
    this.resetEnv();
  }
  /** Follow the game hour: sun, moon, stars, light and fog. Rooms and cabins keep a lamp-lit floor so they never go black. */
  private applyDaylight(floor: number): void {
    this.base();
    const d = daylight(hourAt(this.clockNow()));
    const e = this.game.renderer.env;
    const l = floor > 0 ? lit(d, floor) : d;
    e.sunDir = d.lightDir;
    e.sunColor = d.sunColor;
    e.skyAmbient = l.skyAmbient;
    e.groundAmbient = l.groundAmbient;
    e.fogColor = d.fogColor;
    this.game.daylight = d;
  }

  // ------------------------------------------------------------------ economy actions
  /** Place a bet on the race channel shown in the betting panel. Money is taken now and refunded if the server refuses. */
  bet(runnerId: number, stake: number): string | null {
    const v = this.viewOf(this.bettingChannelId || this.channelId);
    if (!v) return 'No race.';
    stake = Math.floor(stake);
    if (!Number.isFinite(stake) || stake < MIN_STAKE) return `Minimum bet is $${MIN_STAKE}`;
    if (stake > this.wallet.money) return 'Not enough money';
    if (!v.open) return 'Betting is closed';
    const balance = this.wallet.money;
    this.wallet.add(-stake);
    this.world.bet(v.meta.id, runnerId, stake, balance);
    return null;
  }

  /** Order takeout on the phone: you pay now, it arrives after a short delivery and then you eat it. */
  private orderTakeout(id: string): string {
    const f = FOODS.find((x) => x.id === id);
    if (!f) return '';
    if (!this.wallet.add(-f.price)) return 'Not enough money.';
    const now = Date.now();
    const wait = 12_000 + Math.floor(Math.random() * 8000);
    this.takeout.push({ name: f.name, food: f.id, mood: f.mood, placedAt: now, readyAt: now + wait });
    return `Ordered ${f.name}. Arriving in about ${Math.round(wait / 1000)} s.`;
  }

  // ------------------------------------------------------------------ delivery (the Deliver app)
  /** Where your front door is in town, or null when you have no home yet. */
  private homeDoor(): { door: { x: number; y: number }; facing: 'n' | 's' | 'e' | 'w'; label: string } | null {
    const a = this.world.homeAddrs[this.wallet.data.residence];
    const info = a ? this.world.lots.find((l) => l.address === a) : undefined;
    const l = info ? LOTS[info.lot] : undefined;
    return info && l ? { door: l.door, facing: l.facing, label: info.address } : null;
  }

  private placeDelivery(bid: string, ids: string[], tipPct: number): string {
    const home = this.homeDoor();
    if (!home) return 'Buy a home first: the courier needs a door to knock on.';
    const r = restaurants().find((x) => x.bid === bid);
    const arch = r ? PLACE_ARCHES[r.arch] : null;
    if (!r || !arch) return 'Unknown restaurant.';
    const now = this.clockNow();
    if (!canDeliver(bid, now)) return `${r.name} is closed right now.`;
    const items = ids.map((i) => arch.offers.find((o) => o.id === i)).filter((o): o is NonNullable<typeof o> => !!o);
    if (!items.length || items.length !== ids.length || items.length > 12) return 'Nothing to order.';
    const o = makeOrder(this.wallet.data.nextDelivery, bid, items, home.door, tipPct, now);
    if (!o) return 'Could not place the order.';
    if (!this.wallet.addDelivery(o, costOf(o))) return 'Not enough money.';
    return `Ordered from ${r.name}: $${costOf(o).toFixed(2)} paid. ${o.courier} will bring it in about ${Math.round((o.arriveAt - now) / 1000)} s.`;
  }

  private deliverModel(): DeliverModel {
    const now = this.clockNow();
    const home = this.homeDoor();
    const hr = hourAt(now);
    return {
      money: this.wallet.money,
      blocked: home ? null : 'You need a home to get deliveries: buy one at the Realty Office.',
      home: home?.label ?? '',
      hour: clockText(hr),
      places: restaurants().map((r) => {
        const a = PLACE_ARCHES[r.arch];
        const q = home ? quoteDelivery(r.b.door, home.door, a.offers.slice(0, 1)) : { fee: 0, eta: 0 };
        return { bid: r.bid, name: r.name, cuisine: a.title, open: canDeliver(r.bid, now), opens: clockText(a.open[0]), fee: q.fee, eta: q.eta, offers: a.offers.map((o) => ({ id: o.id, name: o.name, price: o.price, course: o.course ?? 'main' })) };
      }),
      orders: this.wallet.data.deliveries.map((d) => {
        const st = stageAt(d, now);
        const left = st === 'cooking' ? d.pickupAt - now : d.arriveAt - now;
        return { id: d.id, name: restaurants().find((r) => r.bid === d.bid)?.name ?? d.bid, items: itemsOf(d).map((i) => i.name), stage: st, left: Math.max(0, Math.ceil(left / 1000)), pct: Math.min(1, (now - d.placedAt) / Math.max(1, d.arriveAt - d.placedAt)), courier: d.courier };
      }),
    };
  }

  private tickDeliveries(dt: number): void {
    const ds = this.wallet.data.deliveries;
    const now = this.clockNow();
    for (const d of ds) {
      if (stageAt(d, now) === 'arrived' && !this.doorbell.has(d.id)) {
        this.doorbell.add(d.id);
        const name = restaurants().find((r) => r.bid === d.bid)?.name ?? 'the restaurant';
        this.ui.toast(`🔔 Ding dong! ${d.courier} has left your ${name} order at the front door.`, 5000);
      }
    }
    this.deliverTimer += dt;
    if (this.deliverTimer > 0.5 && this.ui.phoneOpen) {
      this.deliverTimer = 0;
      this.deliver.setModel(this.deliverModel());
      this.bagApp.setRows(Object.values(this.wallet.data.bag).map((i) => ({ key: i.key, name: i.name, qty: i.qty, kind: i.kind, shop: i.shop, sell: i.sell, giftable: !!MENUS[i.key.split(':')[0]]?.items.some((x) => x.id === i.key.split(':')[1]), effect: i.fx && isFx(i.fx) ? FX_INFO[i.fx].blurb : i.kind === 'use' ? `mood ${i.mood >= 0 ? '+' : ''}${i.mood}${i.fill ? `, fullness +${i.fill}` : ''}${i.energy ? `, energy ${i.energy >= 0 ? '+' : ''}${i.energy}` : ''}` : i.sell ? `keepsake, sells back for $${i.sell}` : 'keepsake' })), BAG_MAX);
    }
  }

  /** An arrived order within reach of your front door (outside in town, or just inside at home). */
  private deliveryAtDoor(): ReturnType<WatchMode['wallet']['data']['deliveries']['find']> {
    const now = this.clockNow();
    const ready = this.wallet.data.deliveries.filter((d) => stageAt(d, now) === 'arrived');
    if (!ready.length) return undefined;
    if (this.state === 'town') {
      const h = this.homeDoor();
      return h && Math.hypot(this.walker.x - h.door.x, this.walker.y - h.door.y) < 5 ? ready[0] : undefined;
    }
    if (this.state === 'home' && !this.visit) {
      const sp = spawnPoint(this.plan);
      return Math.hypot(this.walker.x - sp.x, this.walker.y - sp.y) < 2.4 ? ready[0] : undefined;
    }
    return undefined;
  }

  private collectDelivery(): boolean {
    const d = this.deliveryAtDoor();
    if (!d) return false;
    const items = itemsOf(d);
    for (const i of items) this.wallet.boost(i.mood, i.fill, i.energy ?? 0);
    this.wallet.takeDelivery(d.id);
    this.doorbell.delete(d.id);
    this.ui.toast(`${d.courier}: "Enjoy your meal!"  You eat ${items.map((i) => i.name.toLowerCase()).join(', ')}. Mood +${items.reduce((s, i) => s + i.mood, 0)}, fullness +${items.reduce((s, i) => s + i.fill, 0)}.`, 5000);
    return true;
  }

  private tickTakeout(): void {
    const now = Date.now();
    for (const o of [...this.takeout]) {
      if (o.readyAt > now) continue;
      this.takeout.splice(this.takeout.indexOf(o), 1);
      this.wallet.eat(o.mood, FOODS.find((x) => x.id === o.food)?.fill ?? 0);
      this.ui.toast(`Your ${o.name} arrived. Mood +${o.mood}.`, 3000);
    }
    if (this.ui.phoneOpen) this.ui.phone.setTakeout(FOODS, this.wallet.money, this.takeout, now);
  }

  private buyFood(id: string): string {
    const f = FOODS.find((x) => x.id === id);
    if (!f) return '';
    if (!this.wallet.add(-f.price)) return 'Not enough money.';
    this.wallet.eat(f.mood, f.fill);
    return `You enjoy the ${f.name}. Mood +${f.mood}, fullness +${f.fill}.`;
  }

  private startShift(pay = 1): void {
    this.shiftPay = pay;
    this.vendor = new VendorShift((Date.now() & 0xffff) + 1);
    this.ui.showVendor(true);
    this.ui.renderVendor(this.vendor);
  }

  private serve(): void {
    const v = this.vendor;
    if (!v) return;
    const pay = v.serve();
    if (pay > 0) this.ui.toast(`+$${pay}`);
    else if (v.orders.length) this.ui.toast('Wrong order!');
  }

  private endShift(): void {
    const v = this.vendor;
    if (v) {
      const pay = Math.round(v.earned * this.shiftPay);
      if (pay > 0) this.wallet.add(pay);
      this.wallet.data.stats.vendorEarned += pay;
      this.wallet.data.stats.shifts++;
      this.wallet.save();
      this.ui.toast(`Shift paid: $${pay}`);
      this.shiftPay = 1;
    }
    this.vendor = null;
    this.ui.showVendor(false);
  }

  // ------------------------------------------------------------------ input
  private closeModals(): void {
    if (this.vendor && !this.vendor.done) this.endShift(); // quitting a shift early still pays what was earned
    this.ui.hidePanel();
    this.ui.showBetting(false);
    this.ui.showFood(false, this.wallet);
    this.ui.showVendor(false);
    this.ui.showPhone(false);
    if (this.ui.editorOpen) this.ui.showEditor(false, this.wallet);
    this.ui.showTv(false);
    this.showSports(false);
    this.tvOn = false;
    this.consoleGame.hide();
  }

  private closeEditor(): void {
    this.ui.showEditor(false, this.wallet);
    this.furnitureMesh = null;
    // After building or switching property the player may be standing inside a new wall or off the floor.
    this.publishResidence();
    const plan = this.plan;
    if (this.state === 'home' && (!(onFloor(plan, this.walker.x, this.walker.y) || onPlot(plan, this.walker.x, this.walker.y)) || blockedAt(plan, this.items, this.walker.x, this.walker.y, 0.28))) {
      const sp = homeSpawn(plan);
      this.walker.x = sp.x;
      this.walker.y = sp.y;
      this.walker.yaw = sp.yaw;
    }
  }

  private keydown(e: KeyboardEvent): void {
    if (!this.active || this.adPlayer.active) return;
    const t = e.target as HTMLElement | null;
    if (t && t.tagName === 'INPUT') return;
    if (this.state === 'menu') {
      if (e.code === 'Escape') this.openTown();
      return;
    }
    e.stopPropagation();
    this.keys.add(e.code);
    if (e.repeat) return;
    const ui = this.ui;
    if (ui.wheelOpen) {
      const n = /^Digit([1-6])$/.exec(e.code);
      const list = this.wheelList();
      if (n && list[Number(n[1]) - 1]) this.doEmote(list[Number(n[1]) - 1].idx);
      else if (e.code === 'Escape' || e.code === 'KeyG') ui.showWheel(null);
      return;
    }
    if (this.sportsBox && !this.tvOn) {
      if (e.code === 'Escape') this.showSports(false);
      return;
    }
    if (this.state === 'job') {
      if (e.code === 'Escape') this.leaveJob();
      else if (!e.repeat) this.jobs.onKey(e.code);
      e.preventDefault();
      return;
    }
    if (this.state === 'venue') {
      if (e.code === 'Escape') {
        if (this.venue.play) this.venue.stopPlay();
        else this.leaveVenue();
      } else if (!e.repeat) this.venue.onKey(e.code);
      e.preventDefault();
      return;
    }
    if (this.state === 'arena') {
      if (e.code === 'Escape') this.leaveArena();
      else if (e.code === 'KeyG' || e.code === 'KeyT') this.toggleWheel();
      else {
        if (e.code === 'Tab') e.preventDefault();
        this.arena.onKey(e.code);
      }
      return;
    }
    if (ui.editorOpen) {
      if (ui.editorKey(e.code)) e.preventDefault();
      return;
    }
    if (ui.phoneOpen) {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (this.tvOn) ui.showPhone(false);
        else this.closeModals();
      }
      return;
    }
    if (this.tvOn) return this.tvKey(e);
    if (ui.vendorOpen) return this.vendorKey(e);
    if (ui.bettingOpen || ui.foodOpen || ui.panelOpen) {
      if (e.code === 'Escape' || e.code === 'KeyE' || e.code === 'KeyB') this.closeModals();
      return;
    }
    switch (e.code) {
      case 'Escape':
        if (this.state === 'town') break;
        if (this.state === 'place') {
          if (this.place.tryLeave()) this.leavePlace();
          break;
        }
        if (this.state === 'home') {
          this.leaveHome();
          break;
        }
        this.restoreEnv();
        this.state = 'menu';
        this.ui.showMenu(this.wallet);
        break;
      case 'KeyE':
        this.interact();
        break;
      case 'KeyG':
        this.toggleWheel();
        break;
      case 'KeyB':
        if (this.state === 'live') ui.showBetting(true);
        break;
      case 'KeyP':
        ui.showPhone(true);
        break;
      case 'KeyF':
        if (this.state === 'place') this.place.toggleSeat();
        else if (this.state === 'away') this.standUpScape();
        else this.toggleSeat();
        break;
      case 'Tab':
        e.preventDefault();
        if (this.state === 'home') {
          if (this.visit) ui.toast(`This is ${this.visit.owner}'s home: you can only decorate your own.`);
          else ui.showEditor(true, this.wallet);
        }
        break;
    }
  }

  private vendorKey(e: KeyboardEvent): void {
    const v = this.vendor;
    if (!v) return;
    if (e.code === 'Escape') return this.closeModals();
    const n = Number(e.code.replace('Digit', ''));
    if (n >= 1 && n <= ITEMS.length) v.add(ITEMS[n - 1]);
    else if (e.code === 'Enter') this.serve();
    else if (e.code === 'Backspace') v.clearTray();
  }

  private tvKey(e: KeyboardEvent): void {
    if (this.venue.active && this.venue.tv && this.tvChannelId === 'sports') {
      const k = e.code;
      if (k === 'ArrowLeft') return void this.venue.onKey('BracketLeft');
      if (k === 'ArrowRight') return void this.venue.onKey('BracketRight');
      if (k === 'KeyC' || /^Digit[1-4]$/.test(k)) return void this.venue.onKey(k);
      if (k === 'KeyS') {
        const ids = SPORTS.map((x) => x.id);
        this.tvSportId = ids[(ids.indexOf(this.tvSportId) + 1) % ids.length];
        this.venue.enterTv(this.tvSportId);
        return;
      }
      if (k === 'KeyB') {
        if (this.sportsBox) {
          this.sportsBox.remove();
          this.sportsBox = null;
          this.sportsTv = null;
        } else this.showSports(true);
        return;
      }
    }
    const tier = tvTier(this.tvTierNow);
    const chans = this.tvChannelList();
    const at = Math.max(0, chans.indexOf(this.tvChannelId));
    const setChannel = (i: number) => {
      this.tvChannelId = chans[(i + chans.length) % chans.length];
      this.world.tvSay({ ch: this.tvChannelId });
      this.focusIndex = -1;
      this.ui.flickChannel();
      this.syncSportsTv();
      this.syncConsoleTv();
    };
    switch (e.code) {
      case 'Enter':
        if (this.tvChannelId === 'game') this.consoleGame.play();
        break;
      case 'Escape':
        this.showSports(false);
        this.consoleGame.hide();
        this.ui.showTv(false);
        this.tvOn = false;
        this.world.tvSay({ watching: false });
        break;
      case 'KeyP':
        this.ui.showPhone(true);
        break;
      case 'ArrowUp':
        setChannel(at + 1);
        break;
      case 'ArrowDown':
        setChannel(at - 1);
        break;
      case 'KeyC':
        this.viewIndex = (this.viewIndex + 1) % tier.channels.length;
        this.ui.flickChannel();
        break;
      case 'ArrowLeft':
      case 'ArrowRight': {
        const v = this.viewOf(this.tvChannelId);
        if (!v?.mirror) break;
        const st = v.mirror.standings();
        const cur = this.focusIndex < 0 ? Math.max(0, st.indexOf(v.director.current ?? st[0])) : this.focusIndex;
        this.focusIndex = (cur + (e.code === 'ArrowRight' ? 1 : st.length - 1)) % st.length;
        break;
      }
      case 'KeyV':
        this.voice = !this.voice;
        break;
      default: {
        const d = Number(e.code.replace('Digit', ''));
        if (d >= 1 && d <= chans.length) setChannel(d - 1);
      }
    }
  }

  // ------------------------------------------------------------------ interaction
  /** F: sit down on the nearest couch/chair/bed (home) or on the stands (live); F again stands up. */
  private toggleSeat(): void {
    if (this.pose !== 'stand') {
      this.standUp();
      return;
    }
    const taken = this.world.crowd;
    if (this.state === 'home') {
      const seat = nearestSeat(seatsFor(this.items), this.walker.x, this.walker.y, taken);
      if (!seat) return this.ui.toast('Walk up to a sofa, chair or bed and press F.');
      this.seat = seat;
      this.pose = seat.pose;
      this.walker.x = seat.x;
      this.walker.y = seat.y;
      this.walker.z = seat.z;
      this.walker.yaw = seat.yaw;
    } else if (this.state === 'live') {
      const y = this.walker.y;
      if (y < 1.3 || y > 20.2) return this.ui.toast('Walk onto the stand tiers to sit and watch the race.');
      this.pose = 'sit';
      this.seat = null;
      this.walker.yaw = -Math.PI / 2; // facing the track
    }
    this.ui.toast(this.pose === 'lie' ? 'You lie down. Move or press F to get up.' : 'You sit down. Move or press F to stand.', 1800);
  }

  private standUp(): void {
    const s = this.seat;
    if (s && this.state === 'home') {
      // Step out onto an open spot, never into the furniture you were sitting on.
      const spot = standSpot(this.plan, this.items, s, this.world.crowd);
      this.walker.x = spot.x;
      this.walker.y = spot.y;
      this.walker.z = 0;
    } else if (s) this.walker.z = 0;
    this.pose = 'stand';
    this.seat = null;
  }

  private nearestPoi(): Poi | null {
    let best: Poi | null = null;
    let bd = POI_REACH;
    for (const p of LIVE_POIS) {
      const d = Math.hypot(p.x - this.walker.x, p.y - this.walker.y);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  }

  /** A staircase within reach (your own home only: guests see the ground floor). */
  private stairsNear(): Placed | null {
    if (this.visit) return null;
    for (const it of this.items) {
      if (it.kind !== 'stairs') continue;
      const p = tvPose(it);
      if (Math.hypot(this.walker.x - p.x, this.walker.y - p.y) < 1.9) return it;
    }
    return null;
  }

  private stairLabel(it: Placed): string {
    const up = this.wallet.stairTarget(it, 1);
    const down = this.wallet.stairTarget(it, -1);
    if (up !== null && down !== null) return this.stairDir > 0 ? 'go up the stairs' : 'go down the stairs';
    return up !== null ? 'go upstairs' : down !== null ? 'go downstairs' : 'staircase (build a floor to use it)';
  }

  /** Last direction taken on a flight with both ways open (it alternates, so E always gets you somewhere new). */
  private stairDir: 1 | -1 = 1;

  private takeStairs(it: Placed): void {
    const up = this.wallet.stairTarget(it, 1);
    const down = this.wallet.stairTarget(it, -1);
    let to: number | null = null;
    if (up !== null && down !== null) to = this.stairDir > 0 ? up : down;
    else to = up ?? down;
    if (to === null) return this.ui.toast('These stairs do not lead anywhere yet: build a floor in the editor (Tab).');
    this.stairDir = to > this.wallet.level ? -1 : 1;
    const p = tvPose(it);
    this.wallet.setLevel(to);
    this.walker.x = p.x + p.faceX * 1.5;
    this.walker.y = p.y + p.faceY * 1.5;
    this.walker.z = 0;
    this.furnitureMesh = null;
    this.ui.showHud(`HOME · ${this.wallet.here.name} · ${to === 0 ? 'ground floor' : `floor ${to + 1}`}`, this.helpText('home'));
    this.ui.toast(to === 0 ? 'Ground floor' : `Floor ${to + 1}`, 1400);
    const plan = this.plan;
    if (!onFloor(plan, this.walker.x, this.walker.y) || blockedAt(plan, this.items, this.walker.x, this.walker.y, 0.28)) {
      const sp = homeSpawn(plan);
      this.walker.x = sp.x;
      this.walker.y = sp.y;
    }
  }

  private nearestTv() {
    for (const it of this.items) {
      const def = furnitureDef(it.kind);
      if (def?.tv === undefined) continue;
      const p = tvPose(it);
      const dx = this.walker.x - p.x;
      const dy = this.walker.y - p.y;
      const d = Math.hypot(dx, dy);
      // In front of the screen (the side it faces).
      if (d < TV_REACH && dx * p.faceX + dy * p.faceY > -0.3) return it;
    }
    return null;
  }

  private lotsInUse(): number[] {
    return this.world.lots.map((l) => l.lot);
  }

  private townPoiNear(): TownPoi | null {
    return nearestTownPoi(townPois(this.lotsInUse()), this.walker.x, this.walker.y);
  }

  /** E in town: go through the door you are standing at. */
  private interactTown(): void {
    if (this.drv) return this.exitCar();
    if (this.collectDelivery()) return;
    const p = this.townPoiNear();
    if (!p) {
      const gd = this.garageDoorNear();
      if (gd) return this.toggleGarageDoor(gd);
      const c = this.carWithin(5);
      if (c) this.enterCar(c);
      return;
    }
    if (p.kind === 'house') {
      const info = this.world.lots.find((x) => x.lot === p.lot);
      const l = LOTS[p.lot ?? -1];
      if (!info || !l) return;
      this.townReturn = { x: l.door.x, y: l.door.y, yaw: outYaw(l.facing) };
      const mine = this.wallet.data.props.find((q) => this.world.homeAddrs[q.pid] === info.address);
      if (mine) {
        this.wallet.goTo(mine.pid);
        this.visit = null;
        this.enter('home');
      } else this.world.visit(info.address);
      return;
    }
    const q = BUILDINGS.find((b) => b.id === p.id);
    if (!q) return;
    this.townReturn = { x: q.door.x, y: q.door.y, yaw: outYaw(q.facing) };
    if (q.kind === 'motor' || q.kind === 'transit') this.motorAt = q.id;
    if ((q.kind === 'motor' || q.kind === 'transit') && BLDS.some((b) => b.id === q.id) && !this.directDoors) {
      this.bld = q.id;
      this.enterAway();
      return;
    }
    if (q.kind === 'transit') {
      this.travelRegion = 'near';
      this.travelN = 0;
    }
    if (q.kind === 'stadium') {
      this.state = 'menu';
      this.world.setPlace('');
      this.ui.showMenu(this.wallet);
    } else if (q.kind === 'venue' && q.sport) this.enterVenue(q.sport);
    else if (!this.directDoors && archIdFor(q)) this.enterPlace(q);
    else this.showPlace(q.id);
  }

  /** Walk into a shop, restaurant, bank, office or apartment lobby (see placeMode.ts). */
  private enterPlace(q: (typeof BUILDINGS)[number]): void {
    this.closeModals();
    this.ui.hideAll();
    this.setIndoorEnv();
    this.state = 'place';
    this.pose = 'stand';
    this.seat = null;
    this.visit = null;
    this.keys.clear();
    this.world.setSubs(new Set());
    this.world.setPlace('');
    this.ui.setTags([]);
    this.ui.showHud(q.label.toUpperCase(), 'W/S walk · A/D strafe · ←/→ turn · E talk or use · F sit · P phone · Esc leave');
    this.ui.setRaceBoxVisible(false);
    this.ui.root.classList.remove('hidden');
    if (!this.place.enter(q)) this.openTown();
  }

  private leavePlace(): void {
    this.place.leave();
    this.restoreEnv();
    this.ui.setTags([]);
    this.openTown();
  }

  /** What the bank tells you. */
  private bankLines(act: 'statement' | 'advice'): string[] {
    const w = this.wallet;
    const tick = tickAt(this.clockNow());
    if (act === 'statement') {
      const shares = Object.entries(w.data.stocks).map(([id, h]) => ({ id, h, v: h.shares * stockPrice(id, tick) }));
      const stockValue = shares.reduce((s, x) => s + x.v, 0);
      const fmt = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
      return ['Sunny Bank: account statement', `Cash in hand: ${fmt(w.money)}`, `Shares: ${fmt(stockValue)} across ${shares.length} holding${shares.length === 1 ? '' : 's'}`, ...shares.slice(0, 5).map((x) => `  ${x.id}: ${x.h.shares} shares, worth ${fmt(x.v)} (paid ${fmt(x.h.cost)})`), `Properties owned: ${w.data.props.length}`, `Total: ${fmt(w.money + stockValue)} (properties not counted)`];
    }
    const moves = STOCKS.map((s) => ({ id: s.id, name: s.name, now: stockPrice(s.id, tick), then: stockPrice(s.id, tick - 40) })).map((m) => ({ ...m, pct: ((m.now - m.then) / m.then) * 100 })).sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct)).slice(0, 3);
    return ['The advisor looks at her screen:', ...moves.map((m) => `${m.name} (${m.id}): ${m.pct >= 0 ? 'up' : 'down'} ${Math.abs(m.pct).toFixed(1)}% over the last 40 ticks, now $${m.now.toFixed(2)}`), 'Past moves say nothing about the future. Never put in what you cannot lose.'];
  }

  /** Open the panel for a shop, the realty office, the arena or the sports center. */
  private showPlace(id: string): void {
    const q = BUILDINGS.find((b) => b.id === id);
    if (!q) return;
    const w = this.wallet;
    const fmt = (n: number) => `$${Math.floor(n).toLocaleString('en-US')}`;
    const status = `Balance ${fmt(w.money)}  ·  Fullness ${Math.round(w.data.hunger)}%  ·  Energy ${Math.round(w.data.energy)}%`;
    if (q.kind === 'shop') {
      const def = shopDef(q.id);
      if (!def) return;
      const foods = def.foods.map((f) => FOODS.find((x) => x.id === f)).filter((f): f is NonNullable<typeof f> => !!f);
      this.ui.showPanel({
        id: `shop:${q.id}`,
        title: q.label.toUpperCase(),
        lines: [def.blurb, status],
        buttons: [
          ...foods.map((f) => ({ id: `buy:${f.id}`, label: `${f.name}  ·  ${fmt(f.price)}  ·  fills ${f.fill}%`, disabled: w.money < f.price })),
          { id: 'work', label: `WORK A SHIFT  ·  serve customers for money (${def.pay}× pay)`, cls: 'go' as const },
          { id: 'close', label: 'Leave' },
        ],
      });
    } else if (q.kind === 'job') {
      const biz = this.world.town.businesses[q.id];
      const tw = this.world.town;
      this.ui.showPanel({
        id: `job:${q.id}`,
        title: q.label.toUpperCase(),
        lines: ['Real work: you operate the machine yourself. You are paid by what the foreman finds when the shift ends, less damage and mistakes. Every shift is checked by the server. You wear the workplace uniform on shift.', ...(q.jobs ?? []).map((j) => `${jobInfo(j)?.title}: ${jobInfo(j)?.blurb}  —  ${this.careerLine(j)}  ·  ${shiftLine(j, hourAt(this.clockNow()))}${QUALS[j] ? `  ·  Needs ${LEVEL_TITLES[QUALS[j].level]} at ${jobInfo(QUALS[j].job)?.title}` : ''}`), ...(q.id === 'construction' ? [`Harbor Tower (next door): floor ${tw.floors}/20 · ${tw.towers} finished. Every 4 pallets any player delivers builds one more floor, for real, for everyone.`] : []), ...(q.id === 'delivery' ? [`Parcels delivered to real homes so far: ${tw.parcels}. The route uses real addresses and their owners get a message.`] : []), ...(biz ? [biz.mine ? `You own this business.` : `Owned by ${biz.owner} · worker bonus +${biz.bonus}% · ${biz.hiring ? 'hiring' : 'not hiring new people'}`] : ['No owner yet: it can be bought.']), status],
        buttons: [
          ...(q.jobs ?? []).flatMap((j): Array<{ id: string; label: string; cls?: 'go'; disabled?: boolean }> => {
            const vs = jobVariants(j);
            const lock = this.jobLock(j);
            if (lock) return [{ id: 'close', label: `🔒  ${jobInfo(j)?.title}  —  ${lock}`, disabled: true }];
            if (!vs.length) return [{ id: `start:${j}`, label: `START  ·  ${jobInfo(j)?.title}  (${jobInfo(j)?.keys})`, cls: 'go' as const }];
            return vs.map((x, i) => ({ id: `start:${j}:${i}`, label: `START  ·  ${jobInfo(j)?.title}: ${x.name}  —  ${x.blurb}  (${x.keys})`, cls: 'go' as const }));
          }),
          ...(biz?.mine ? [{ id: 'bizmanage', label: 'MANAGE YOUR BUSINESS' }] : !biz ? [{ id: 'bizbuy', label: `BUY THIS BUSINESS  ·  ${fmt(businessPrice(q))}  ·  you earn 15% of what workers earn here and can run town contracts`, disabled: w.money < businessPrice(q) }] : []),
          { id: 'close', label: 'Leave' },
        ],
      });
    } else if (q.kind === 'store') {
      this.fit = w.look(this.world.you.id);
      this.fitTab = 'shoes';
      this.storePanel();
    } else if (q.kind === 'realty') {
      const owned = w.data.props.length;
      this.ui.showPanel({
        id: 'realty',
        title: 'REALTY OFFICE',
        lines: [owned ? `You own ${owned} propert${owned === 1 ? 'y' : 'ies'}. Each one gets its own address and a place in town: a house on Maple Lane or Cedar Crescent, or a flat in an apartment block (studios and flats).` : 'You do not own a home yet. Buy one: it gets its own address, and you can sleep, decorate and host visitors there.', status],
        buttons: [
          ...PROPERTY_TYPES.map((t) => ({ id: `buy:${t.id}`, label: `${t.name}  ·  ${fmt(t.price)}  ·  ${t.blurb}`, disabled: w.money < t.price || !this.lotFree(t.id) })),
          ...this.garageButtons(),
          { id: 'close', label: 'Leave' },
        ],
      });
    } else if (q.kind === 'apartments') {
      const used = new Map(this.world.lots.map((l) => [l.lot, l]));
      const units = LOTS.filter((l) => l.building === q.id);
      const buttons = units.map((l) => {
        const info = used.get(l.index);
        const floor = Math.floor((l.unit ?? 0) / 2) + 1;
        const tag = `Unit ${floor}${(l.unit ?? 0) % 2 ? 'B' : 'A'}`;
        if (!info) return { id: `unit:${l.index}`, label: `${tag}  ·  empty (for sale at the Realty Office)`, disabled: true };
        const mine = w.data.props.some((p) => this.world.homeAddrs[p.pid] === info.address);
        return { id: `unit:${l.index}`, label: mine ? `${tag}  ·  YOUR HOME  ·  ${info.address}` : `${tag}  ·  ${info.owner}  ·  ${info.address}  ·  buzz to visit`, cls: mine ? ('go' as const) : undefined };
      });
      this.ui.showPanel({ id: `apt:${q.id}`, title: q.label.toUpperCase(), lines: ['The lobby intercom. Flats are homes just like houses: your own opens, others let you visit if their owner allows it.', status], buttons: [...buttons, { id: 'close', label: 'Leave' }] });
    } else if (q.kind === 'motor') this.motorShow(q);
    else if (q.kind === 'transit') this.ui.showPanel(transitPanel(q.arch ?? '', q.label, this.tctx()));
    else this.placeHook(q.id, status);
  }

  // ------------------------------------------------------------------ cars
  private carNearDoor(q: (typeof BUILDINGS)[number]): (c: Car) => boolean {
    return (c) => {
      const at = this.drv?.car === c ? this.drv.s : c.park ?? null;
      return !!at && Math.hypot(at.x - q.door.x, at.y - q.door.y) < 30;
    };
  }
  private motorCtx(q: (typeof BUILDINGS)[number]): Parameters<typeof motorPanel>[2] {
    return { w: this.wallet, now: this.clockNow(), near: this.carNearDoor(q), trade: this.motorTrade, spot: () => spawnSpot(q.door, outYaw(q.facing), (x, y) => townBlocked(x, y, 0.1)) ?? { x: q.door.x + Math.cos(outYaw(q.facing)) * 6, y: q.door.y + Math.sin(outYaw(q.facing)) * 6, yaw: outYaw(q.facing) + Math.PI / 2 } };
  }
  private motorShow(q: (typeof BUILDINGS)[number]): void {
    this.ui.showPanel(motorPanel(q.arch ?? '', q.label, this.motorCtx(q)));
  }
  private motorDo(_kind: string, id: string): void {
    const b = BUILDINGS.find((x) => x.id === this.motorAt);
    if (!b) return;
    if (id.startsWith('start:')) {
      this.ui.hidePanel();
      return this.enterJob(id.slice(6));
    }
    const r = motorAction(b.arch ?? '', id, this.motorCtx(b));
    if (r.trade !== undefined) this.motorTrade = r.trade;
    if (r.toast) this.ui.toast(r.toast, 3200);
    this.motorShow(b);
  }
  private motorAt = '';
  private drvPrompt = '';

  // ------------------------------------------------------------------ travel
  private menuTake = false;
  private menuShow(menu: string): void {
    const m = MENUS[menu];
    if (!m) return;
    const t = this.wallet.data.travel;
    const city = t.trip ? undefined : cityOf(t.where);
    this.awayKind = `menu:${menu}`;
    this.ui.showPanel({
      id: 'travel:menu',
      title: m.title.toUpperCase(),
      lines: [`Balance $${Math.floor(this.wallet.money)}  ·  Fullness ${Math.round(this.wallet.data.hunger)}%  ·  Energy ${Math.round(this.wallet.data.energy)}%`, ...FX_IDS.filter((f) => FX_INFO[f].timed && buffLeft(this.wallet.data.buffs, f, Date.now()) > 0).map((f) => `${FX_INFO[f].label} active: ${Math.ceil(buffLeft(this.wallet.data.buffs, f, Date.now()) / 1000)} game minutes left (${FX_INFO[f].blurb})`)],
      buttons: [
        ...(EAT_IN.has(menu) ? [{ id: 'mode:take', label: this.menuTake ? 'Taking it away (into your bag): switch to eating here' : 'Eating here: switch to taking it away (into your bag)' }] : []),
        ...m.items.map((i) => ({ id: `buy:${menu}:${i.id}`, label: `${i.name}  ·  $${menuPrice(city, i)}${i.take || (EAT_IN.has(menu) && this.menuTake) ? '  ·  to your bag' : ''}`, disabled: this.wallet.money < menuPrice(city, i) })),
        { id: 'close', label: 'Done' },
      ],
    });
  }
  private jobsShow(): void {
    this.awayKind = 'jobs';
    this.ui.showPanel(jobsPanel(this.tctx()));
  }
  private travelDo(id: string): void {
    if (id.startsWith('start:') && this.state === 'away' && !this.bld) {
      const city = cityOf(this.wallet.data.travel.where);
      this.ui.hidePanel();
      return this.enterJob(id.slice(6), undefined, city?.tier);
    }
    if (id === 'mode:take' && this.awayKind.startsWith('menu:')) {
      this.menuTake = !this.menuTake;
      return this.menuShow(this.awayKind.slice(5));
    }
    if (id.startsWith('buy:')) {
      const [, menu, item] = id.split(':');
      const it = MENUS[menu]?.items.find((x) => x.id === item);
      const t = this.wallet.data.travel;
      if (it) {
        const price = menuPrice(t.trip ? undefined : cityOf(t.where), it);
        const bagIt = it.take || (EAT_IN.has(menu) && this.menuTake);
        if (bagIt && bagCount(this.wallet.data.bag) >= BAG_MAX) this.ui.toast('Your bag is full.');
        else if (!this.wallet.spend(price)) this.ui.toast('You cannot afford that.');
        else if (bagIt) {
          const plain = it.name.replace(/\s*\(.*\)\s*$/, '');
          this.wallet.stowShelf(menu, { id: it.id, name: plain, fill: it.fill, mood: it.mood, energy: it.energy, fx: it.fx, sell: it.resale ? Math.round(price * RESALE) : undefined });
          if (!it.fill && !it.energy && !it.fx) this.wallet.boost(it.mood);
          this.ui.toast(it.fx ? `${plain} is in your bag. Use it from the Bag app on your phone.` : it.resale ? `${plain}: yours to keep (or sell back for $${Math.round(price * RESALE)} from the Bag app).` : `${plain} is in your bag. (-$${price})`, 3000);
        } else {
          this.wallet.boost(it.mood, it.fill, it.energy ?? 0);
          this.ui.toast(`${it.name}: lovely. (-$${price})`, 2200);
        }
      }
      return this.menuShow(menu);
    }
    const r = travelAction(id, this.tctx());
    if (r.toast) this.ui.toast(r.toast, 3200);
    if (r.list) {
      if (r.list.region !== undefined) this.travelRegion = r.list.region;
      this.travelN = r.list.n ?? 0;
      if (this.state === 'away' && !this.bld) return this.awayRefresh();
      const b = BUILDINGS.find((x) => x.id === this.motorAt);
      return b ? this.showPlace(b.id) : undefined;
    }
    if (r.page) {
      this.travelRegion = 'near';
      this.travelN = 0;
      return this.awayShow(r.page);
    }
    if (r.departed) {
      this.bld = null;
      return this.enterAway();
    }
    if (this.state === 'away' && !this.bld) this.awayRefresh();
    else {
      const b = BUILDINGS.find((x) => x.id === this.motorAt);
      if (b) this.showPlace(b.id);
    }
  }
  private awayShow(page: 'hub' | 'travel' = this.awayPage): void {
    this.awayPage = page;
    this.awayKind = page;
    this.ui.showPanel(awayPanel(this.tctx(), page));
  }
  /** After an action: show the same panel again, or nothing if it was a direct action in the plaza. */
  private awayRefresh(): void {
    if (this.awayKind.startsWith('menu:')) this.menuShow(this.awayKind.slice(5));
    else if (this.awayKind === 'hub' || this.awayKind === 'travel') this.awayShow(this.awayKind);
  }
  private standUpScape(): void {
    if (this.sPose === 'stand' || !this.scape) return;
    const w = this.walker;
    this.sPose = 'stand';
    this.sSpot = null;
    // step out to the nearest walkable spot
    for (const [dx, dy] of [[0, 0], [0, 1], [0, -1], [1, 0], [-1, 0], [0, 1.6], [0, -1.6], [1.6, 0], [-1.6, 0]]) {
      if (walkable(this.scape, w.x + dx, w.y + dy)) {
        w.x += dx;
        w.y += dy;
        return;
      }
    }
  }
  private scapeInfo(spot: Spot): void {
    const t = this.wallet.data.travel;
    const now = this.clockNow();
    let lines: string[];
    if (spot.data === 'local') {
      const c = cityOf(t.where);
      lines = [c ? `"${c.blurb}"` : '', `"Try ${c?.acts[0]?.name.toLowerCase() ?? 'the café'}: everybody does."`];
    } else if (t.trip) {
      const left = Math.max(0, (t.trip.arrive - now) / 60_000);
      lines = [`"Welcome aboard. We are bound for ${cityOf(t.trip.to)?.name}, ${Math.round(((now - t.trip.depart) / (t.trip.arrive - t.trip.depart)) * 100)}% of the way there."`, `"We should arrive in about ${left < 1 ? Math.round(left * 60) + ' minutes' : left.toFixed(1) + ' hours'} of game time. Eat, sleep, enjoy the view."`];
    } else lines = ['"Safe travels!"'];
    this.ui.showPanel({ id: 'travel:info', title: spot.label.toUpperCase(), lines, buttons: [{ id: 'close', label: 'Thanks' }] });
    this.awayKind = 'none';
  }
  /** E in a vehicle or plaza: use the nearest thing. */
  private interactAway(): void {
    const sc = this.scape;
    if (!sc) return this.awayShow('hub');
    if (this.sPose !== 'stand' && this.sSpot?.data && MENUS[this.sSpot.data] && this.sSpot.kind === 'seat') return this.menuShow(this.sSpot.data);
    const now = performance.now() / 1000;
    const sp = nearestSpot(sc, this.walker.x, this.walker.y, now);
    if (!sp) return this.ui.toast('Nothing to use here. Walk up to a seat, a bed, a counter or a door and press E.', 2600);
    if (sp.kind === 'bed' && sp.data === 'hotelbed' && this.wallet.data.travel.nights <= this.nightsAtEntry) {
      return void this.ui.toast('This room is not yours yet. Book a room at reception first.', 2800);
    }
    if (sp.kind === 'seat' || sp.kind === 'bed') {
      this.sPose = sp.kind === 'bed' ? 'lie' : 'sit';
      this.sSpot = sp;
      this.walker.x = sp.x;
      this.walker.y = sp.y;
      this.walker.yaw = sp.kind === 'bed' ? (sc.kind === 'plane' || sc.kind === 'train' ? Math.PI / 2 * (sp.y > 0 ? 1 : -1) * 0 : sp.yaw) : sp.yaw;
      this.ui.toast(sp.kind === 'bed' ? 'You lie down and rest. Move or press F to get up.' : sp.data && MENUS[sp.data] ? 'You sit. Press E again to order, F to stand.' : 'You sit and watch the world go by. F to stand.', 2400);
      return;
    }
    if (sp.kind === 'menu') return this.menuShow(sp.data ?? 'cafe');
    if (sp.kind === 'talk') return this.scapeInfo(sp);
    if (sp.kind === 'sight') {
      if (now - this.sightAt < 45) return void this.ui.toast('You take in the view.', 1500);
      this.sightAt = now;
      this.wallet.boost(2, 0, 0);
      return void this.ui.toast('You stop and look. It lifts your mood a little.', 2200);
    }
    if (sp.kind === 'panel') {
      const d = sp.data ?? '';
      if (d === 'jobs') return this.jobsShow();
      if (d.startsWith('lot:')) return this.lotPanel(Number(d.slice(4)), sp);
      if (d.startsWith('shop:')) return this.setShop(d.slice(5));
      if (d === 'bld' && this.bld) return this.showPlace(this.bld);
      if (d === 'leave' && this.bld) return this.leaveBld();
      if (d === 'leave') return this.setShop(null);
      if (d === 'hub' || d === 'travel') return this.awayShow(d);
      this.awayKind = 'none';
      return this.travelDo(d);
    }
  }
  /** Walking, sitting and sleeping while away. */
  private scapeTick(dt: number, inp: { forward: number; strafe: number; turn: number; run?: boolean }, blocked: boolean): void {
    const sc = this.scape;
    if (!sc) return;
    if (this.sPose !== 'stand') {
      if (!blocked && (inp.forward || inp.strafe)) this.standUpScape();
      else if (this.sPose === 'sit' && inp.turn) this.walker.yaw += inp.turn * dt * 1.6;
      this.prompt = this.sPose === 'lie' ? `Zzz · energy ${Math.round(this.wallet.data.energy)}% · F to get up` : this.sSpot?.data && MENUS[this.sSpot.data] ? 'E · order  ·  F · stand up' : 'F · stand up';
      return;
    }
    this.walker.speedMul = 1;
    this.walker.step(dt, inp, (x, y) => !walkable(sc, x, y));
    const sp = nearestSpot(sc, this.walker.x, this.walker.y, performance.now() / 1000);
    this.prompt = sp ? `E · ${sp.kind === 'seat' ? 'sit at' : sp.kind === 'bed' ? 'lie down on' : sp.kind === 'talk' ? 'talk to' : 'use'} ${sp.label}` : '';
  }

  private giftPending: BagItem[] = [];
  /** The Harborview motor business or terminal you are walking around inside (a room, not a panel). */
  private bld: string | null = null;
  private shopIn: string | null = null;
  private nightsAtEntry = 0;
  private traffic: Array<{ u: number; model: string; color: number }> = [];
  private trafT = 0;
  /** Step into one of the plaza's shops, or back out onto the plaza at its door. */
  private setShop(id: string | null): void {
    const was = this.shopIn;
    this.shopIn = id;
    if (id === 'hotel') this.nightsAtEntry = this.wallet.data.travel.nights;
    this.scapeKey = '';
    const sc = this.scapeFor();
    if (!id && was && sc) {
      const d = sc.spots.find((x) => x.data === `shop:${was}`);
      if (d) {
        this.walker.x = d.x - 1.2;
        this.walker.y = d.y;
        this.walker.yaw = Math.PI;
      }
    }
    this.ui.toast(id ? `You step into ${sc?.title ?? 'the shop'}. Sit down, or order at the counter.` : 'Back on the plaza.', 2400);
  }
  private leaveBld(): void {
    this.bld = null;
    this.ui.hidePanel();
    this.openTown(this.townReturn ?? undefined);
  }
  private scapeFor(): Scape | null {
    const t = this.wallet.data.travel;
    if (t.trip) this.shopIn = null;
    const inner = this.bld ? `bld:${this.bld}` : this.shopIn;
    const key = t.trip ? `trip:${t.trip.depart}:${t.trip.mode}` : `city:${t.where}:${t.livesIn === t.where}:${inner ?? ''}`;
    if (this.scape && this.scapeKey === key) return this.scape;
    const city = cityOf(t.where);
    this.scapeKey = key;
    this.scape = t.trip ? buildScape(t.trip.mode, Math.floor(t.trip.depart / 1000)) : city ? (inner ? buildScape('shop', 1, city, false, inner) : buildScape('city', 1, city, t.livesIn === t.where)) : null;
    this.sPose = 'stand';
    this.sSpot = null;
    if (this.scape) {
      this.walker.x = this.scape.start.x;
      this.walker.y = this.scape.start.y;
      this.walker.yaw = this.scape.start.yaw;
    }
    return this.scape;
  }
  /** Out of Harborview: the postcard view, and the panel for the city (or the journey). */
  private enterAway(): void {
    this.closeModals();
    this.ui.hideAll();
    this.restoreEnv();
    this.state = 'away';
    this.scapeKey = '';
    this.shopIn = null;
    this.pose = 'stand';
    this.seat = null;
    this.visit = null;
    this.tvOn = false;
    this.drv = null;
    this.keys.clear();
    this.world.setSubs(new Set());
    this.world.setPlace(this.desiredPlace());
    this.game.extraScale = 1;
    const t = this.wallet.data.travel;
    this.ui.showHud(t.trip ? 'TRAVELLING' : this.bld ? (BLDS.find((b) => b.id === this.bld)?.title ?? 'INSIDE').toUpperCase() : (cityOf(t.where)?.name ?? 'AWAY').toUpperCase(), 'WASD walk · E use · F stand up · P phone');
    this.ui.setRaceBoxVisible(false);
    this.ui.root.classList.remove('hidden');
    this.awayPage = 'hub';
    this.awayKind = 'none';
    this.scapeFor();
    this.ui.toast(this.bld ? 'Walk up to the desk and press E.' : t.trip ? 'Welcome aboard. Walk about, take a seat, order a meal or find a bunk to sleep in.' : `Welcome to ${cityOf(t.where)?.name}. Walk up to the doors and signs and press E.`, 4000);
  }
  /** Journeys, rent and arrivals, once per frame. */
  private worthTimer = 0;
  private routeOff = 0;
  private routeT = 0;
  /** Money, cars and shares. */
  private netWorth(now: number): number {
    let w = this.wallet.money;
    for (const c of this.wallet.cars) w += carValue(c);
    for (const [id, h] of Object.entries(this.wallet.data.stocks)) w += h.shares * stockPrice(id, tickAt(now));
    return w;
  }
  private tickTravel(dt: number): void {
    const t = this.wallet.data.travel;
    const now = this.clockNow();
    this.worthTimer += dt;
    if (this.worthTimer > 1) {
      this.worthTimer = 0;
      if (noteWorth(t, this.netWorth(Date.now()))) this.wallet.save();
    }
    const done = tickTrip(t, now);
    if (done) {
      this.wallet.save();
      if (t.where === HOME_CITY) {
        const door = BUILDINGS.find((b) => b.id === (done.mode === 'train' ? 'station' : done.mode === 'boat' ? 'ferry' : 'airterm'));
        this.ui.toast(`Welcome back to Harborview.`, 3000);
        this.openTown(door ? { x: door.door.x + Math.cos(outYaw(door.facing)) * 1.5, y: door.door.y + Math.sin(outYaw(door.facing)) * 1.5, yaw: outYaw(door.facing) } : undefined);
      } else {
        this.ui.toast(`${MODE_INFO[done.mode].icon} Arrived in ${cityOf(t.where)?.name}.`, 3000);
        this.enterAway();
      }
    }
    const rent = rentDue(t, now);
    if (rent.days > 0) {
      if (this.wallet.spend(rent.due)) payRent(t, now);
      else {
        evictHome(t);
        this.wallet.save();
        this.ui.toast('You could not pay the rent: you have lost your flat and your home is Harborview again.', 5000);
      }
    }
    void dt; // (kept so the clock-driven checks above stay in one place)
  }

  private renderAway(): void {
    const g = this.game;
    const r = g.renderer;
    const sc = this.scapeFor();
    const t = this.wallet.data.travel;
    const now = performance.now() / 1000;
    if (!sc) return;
    const city = t.trip ? undefined : cityOf(t.where);
    let m = this.scapeMeshes.get(this.scapeKey);
    if (!m) {
      const d = scapeMesh(sc, city);
      m = { solid: r.createMesh(d.solid), glass: r.createMesh(d.glass), glow: r.createMesh(d.glow) };
      this.scapeMeshes.set(this.scapeKey, m);
    }
    const { x, y, yaw } = this.walker;
    const fz = sc.floorZ;
    // camera: behind you, pulled in until it is inside the walkable floor
    const back0 = sc.kind === 'city' ? 5 : 3.2;
    let back = back0;
    while (back > 0.6 && !sc.floors.some((f) => x - Math.cos(yaw) * back > f.x0 + 0.2 && x - Math.cos(yaw) * back < f.x1 - 0.2 && y - Math.sin(yaw) * back > f.y0 + 0.2 && y - Math.sin(yaw) * back < f.y1 - 0.2)) back -= 0.4;
    const lying = this.sPose === 'lie';
    const eye: [number, number, number] = [x - Math.cos(yaw) * back, y - Math.sin(yaw) * back, fz + (sc.kind === 'city' ? 3.2 : 2.3) + (lying ? -0.6 : 0)];
    g.beginView(eye, [x + Math.cos(yaw) * 3, y + Math.sin(yaw) * 3, fz + 1.2], 66, 0.15);
    g.drawSky(eye);
    // the world outside
    if (sc.kind === 'city' && city) {
      let bg = this.awayMeshes.get(`plaza:${city.id}`);
      if (!bg) {
        bg = r.createMesh(skyline(city, Math.max(...sc.floors.map((f) => f.x1)) + 14));
        this.awayMeshes.set(`plaza:${city.id}`, bg);
      }
      r.draw(bg, mat4Translation(0, 0, -0.65), { doubleSided: true });
      this.drawTraffic(sc, city);
    } else if (t.trip) {
      const mode = t.trip.mode;
      let rm = this.awayMeshes.get(`route:${mode}`);
      if (!rm) {
        rm = r.createMesh(routeMesh(mode));
        this.awayMeshes.set(`route:${mode}`, rm);
      }
      const speed = boarding(t, this.clockNow()) ? 0 : mode === 'plane' ? 120 : mode === 'train' ? 45 : 12;
      this.routeOff = (this.routeOff + speed * (now - this.routeT)) % ROUTE_LOOP;
      this.routeT = now;
      const off = this.routeOff;
      const cx = (sc.floors[0].x0 + sc.floors[0].x1) / 2;
      for (const k of [-1, 0, 1]) r.draw(rm, mat4Translation(cx - off + k * ROUTE_LOOP, 0, mode === 'plane' ? -90 : 0), { doubleSided: true });
    }
    r.draw(m.solid, mat4Identity(), { doubleSided: true });
    r.draw(m.glass, mat4Identity(), { alpha: 0.3, doubleSided: true });
    const dl = this.game.daylight;
    if (dl && dl.night > 0.08) r.draw(m.glow, mat4Identity(), { unlit: true, doubleSided: true, tint: [dl.night, dl.night * 0.82, dl.night * 0.45] });
    // other passengers and the staff
    for (const p of sc.passengers) r.draw(this.avatarMesh(p.color, p.pose, p.id), mat4Multiply(mat4Translation(p.x, p.y, fz), mat4RotationZ(p.yaw)), { spec: 0.1 });
    for (const st of sc.staff) {
      const a = staffAt(st, now);
      r.draw(this.avatarMesh(st.color, 'stand', st.id), mat4Multiply(mat4Translation(a.x, a.y, fz), mat4RotationZ(a.yaw)), { spec: 0.1 });
    }
    const bob = this.walker.moving ? Math.abs(Math.sin(this.walker.stride * 2.4)) * 0.05 : 0;
    const oz = this.sPose === 'lie' ? fz + 0.62 : this.sPose === 'sit' ? fz + 0.05 : fz + bob;
    r.draw(this.avatarMesh(avatarColor(this.world.you.id), this.sPose, this.world.you.id), mat4Multiply(mat4Translation(x, y, oz), mat4RotationZ(yaw)), { spec: 0.1 });
    const tags: Array<{ x: number; y: number; text: string; near: number }> = [];
    if (boarding(t, this.clockNow())) {
      const mins = Math.max(1, Math.ceil((t.trip!.depart - this.clockNow()) / 60000));
      tags.push({ x: this.game.renderer.canvas.clientWidth / 2, y: 90, text: `Boarding: departs in ${mins} game minute${mins === 1 ? '' : 's'}`, near: 1 });
    }
    this.drawCrowd(tags);
  }

  /** Cars going round the plaza's ring road. They stop for you if you step out in front of one (decoration: nothing collides). */
  private drawTraffic(sc: Scape, city: { tier: number; id: string }): void {
    const r = this.game.renderer;
    const half = (sc.floors[0].x1 - ROAD.out) + ROAD.walk + ROAD.lane / 2;
    const n = 3 + city.tier * 2;
    if (this.traffic.length !== n) {
      const ids = CAR_MODELS.map((m) => m.id);
      this.traffic = Array.from({ length: n }, (_, i) => ({ u: (i / n) * 8 * half, model: ids[(i * 5 + city.id.length) % ids.length], color: COLORS[(i * 3) % COLORS.length].hex }));
    }
    const now = performance.now() / 1000;
    const dt = Math.min(0.1, now - this.trafT);
    this.trafT = now;
    this.traffic.forEach((c, i) => {
      const ccw = i % 2 === 0;
      const h = half + (ccw ? 2 : -2);
      const P = 8 * h;
      const at = (u: number): { x: number; y: number; yaw: number } => {
        const side = Math.floor((u % P) / (2 * h)) % 4;
        const t = (u % P) % (2 * h) - h;
        return side === 0 ? { x: t, y: -h, yaw: 0 } : side === 1 ? { x: h, y: t, yaw: Math.PI / 2 } : side === 2 ? { x: -t, y: h, yaw: Math.PI } : { x: -h, y: -t, yaw: -Math.PI / 2 };
      };
      const pos = (u: number) => { const q = at(ccw ? u : P - (u % P)); return ccw ? q : { ...q, yaw: q.yaw + Math.PI }; };
      const ahead = pos(c.u + 4.5);
      const hold = Math.hypot(ahead.x - this.walker.x, ahead.y - this.walker.y) < 3.2;
      if (!hold) c.u += dt * (5 + (i % 3));
      const q = pos(c.u);
      const g = this.carMeshFor({ id: '', model: c.model, color: c.color, miles: 0, cond: 100, fuel: 0, plate: '' });
      if (g) r.draw(g, mat4Multiply(mat4Translation(q.x, q.y, 0), mat4RotationZ(q.yaw)), { spec: 0.4 });
    });
  }

  // ------------------------------------------------------------------ garages
  private siteCache = new Map<string, GarageSite | null>();
  /** Realty office: build a garage (or add a pump) at each house that has room beside it. */
  private garageButtons(): Array<{ id: string; label: string; disabled?: boolean }> {
    const w = this.wallet;
    const out: Array<{ id: string; label: string; disabled?: boolean }> = [];
    for (const p of w.data.props) {
      if (p.city) continue;
      const info = this.world.lots.find((x) => x.address === this.world.homeAddrs[p.pid]);
      const l = info ? LOTS[info.lot] : undefined;
      if (!info || !l || l.cls === 'U') continue;
      if (!garageSite(l, p.plan)) {
        out.push({ id: `nogarage:${p.pid}`, label: `${p.name}: no room beside the house for a garage (it needs about 6 m of space)`, disabled: true });
        continue;
      }
      const have = p.garage ?? 0;
      for (const k of [1, 2] as const) {
        if (have >= k) continue;
        const cost = GARAGE_PRICE[k] - (have ? GARAGE_PRICE[have as 1 | 2] : 0);
        out.push({ id: `garage:${p.pid}:${k}`, label: `${p.name}: ${have && k === 2 ? 'add a fuel pump' : GARAGE_NAME[k]}  ·  ${fmt(cost)}`, disabled: w.money < cost });
      }
    }
    return out;
  }
  /** Where the garage stands for a published lot (cached by the plan's version). */
  private siteFor(info: { lot: number; typeId: string; plan?: Plan; ver?: string; garage?: number }): GarageSite | null {
    const key = `${info.lot}:${info.ver ?? ''}:${info.garage ?? 0}`;
    if (this.siteCache.has(key)) return this.siteCache.get(key) ?? null;
    const l = LOTS[info.lot];
    let site: GarageSite | null = null;
    if (l && info.garage) {
      site = garageSite(l, info.plan ?? newPlan(info.typeId));
      if (site && info.garage === 2) site = withPump(l, site);
    }
    this.siteCache.set(key, site);
    return site;
  }
  /** Your own garages: the property, its lot and where it stands. */
  private ownGarages(): Array<{ p: Property; site: GarageSite; lot: number }> {
    const out: Array<{ p: Property; site: GarageSite; lot: number }> = [];
    for (const p of this.wallet.data.props) {
      if (!p.garage) continue;
      const info = this.world.lots.find((x) => x.address === this.world.homeAddrs[p.pid]);
      if (!info) continue;
      const site = this.siteFor({ ...info, garage: p.garage });
      if (site) out.push({ p, site, lot: info.lot });
    }
    return out;
  }
  /** Tell the collision which garages stand where and whether their doors are up. */
  private syncGarages(): void {
    const mine = new Map(this.ownGarages().map((g) => [g.lot, g.p]));
    const list = [];
    for (const info of this.world.lots) {
      if (!info.garage) continue;
      const site = this.siteFor(info);
      if (site) list.push({ outer: site.outer, inner: site.inner, open: !!mine.get(info.lot)?.garageOpen });
    }
    setGarageBlocks(list);
  }
  private garageDoorNear(): { p: Property; site: GarageSite } | null {
    for (const g of this.ownGarages()) if (Math.hypot(g.site.doorSpot.x - this.walker.x, g.site.doorSpot.y - this.walker.y) < 2.6) return g;
    return null;
  }
  private toggleGarageDoor(g: { p: Property }): void {
    g.p.garageOpen = !g.p.garageOpen;
    this.wallet.save();
    this.syncGarages();
    this.ui.toast(g.p.garageOpen ? 'The garage door rises.' : 'The garage door comes down.', 1800);
  }
  /** Driving: roll into a slot of your garage (door up, lined up, slowly) and the car locks in place and you are put out. */
  private tryGarageLock(): void {
    const d = this.drv;
    if (!d) return;
    for (const g of this.ownGarages()) {
      if (!g.p.garageOpen || d.dist < 3) continue; // you have to actually drive in, not just sit down in a car that is already in a slot
      const n = slotFor(g.site, d.s.x, d.s.y, d.s.yaw, d.s.v);
      if (n < 0) continue;
      if (this.wallet.cars.some((c) => c !== d.car && c.slot && c.slot.pid === g.p.pid && c.slot.n === n)) continue;
      const sl = g.site.slots[n];
      d.car.park = { x: sl.x, y: sl.y, yaw: sl.yaw };
      d.car.slot = { pid: g.p.pid, n, out: { ...g.site.outSpot } };
      this.drv = null;
      this.walker.x = g.site.doorSpot.x;
      this.walker.y = g.site.doorSpot.y;
      this.walker.yaw = g.site.doorSpot.yaw;
      this.wallet.save();
      this.ui.toast(`Parked in slot ${n + 1}: the ${carModelOf(d.car.model)?.name ?? 'car'} is locked in. Press E at the door to lower it${g.p.garage === 2 ? '; the pump tops it up while it waits' : ''}.`, 4200);
      return;
    }
  }
  private pumpAcc = 0;
  /** A garage pump fills the cars parked in it, at a discount on the town price (charged as it goes). */
  private pumpTick(dt: number): void {
    for (const c of this.wallet.cars) {
      const sl = c.slot;
      if (!sl || this.drv?.car === c) continue;
      const p = this.wallet.data.props.find((q) => q.pid === sl.pid);
      const m = carModelOf(c.model);
      if (!p || p.garage !== 2 || !m || c.fuel >= m.tank) continue;
      const litres = Math.min(m.tank - c.fuel, PUMP_LITRES_PER_SECOND * dt);
      const price = litres * (m.electric ? CHARGE_PRICE : FUEL_PRICE) * PUMP_DISCOUNT;
      if (this.wallet.data.money < price) continue;
      this.wallet.data.money -= price;
      c.fuel += litres;
      this.pumpAcc += price;
      if (c.fuel >= m.tank - 0.01) {
        c.fuel = m.tank;
        this.wallet.save();
        this.ui.toast(`Your garage pump filled the ${m.name}: ${fmt(Math.round(this.pumpAcc))}.`, 2800);
        this.pumpAcc = 0;
      }
    }
  }

  /** The car you drive, if it stands within reach of you on foot. */
  private carWithin(reach: number): Car | null {
    // any car you own that is parked close by (not only the last one you bought): the nearest wins
    let best: Car | null = null;
    let bd = reach;
    for (const c of this.wallet.cars) {
      if (!c.park || c.listing) continue;
      const d = Math.hypot(c.park.x - this.walker.x, c.park.y - this.walker.y);
      if (d < bd) {
        best = c;
        bd = d;
      }
    }
    return best;
  }
  private enterCar(c: Car): void {
    const m = carModelOf(c.model);
    if (c.listing) return void this.ui.toast('That car is up for sale. Withdraw the listing at a used lot first.');
    if (!m || !c.park) return;
    delete c.slot;
    this.wallet.data.driving = c.id; // the car you sit in is the one fuel, repairs and the phone talk about
    this.drv = { s: newCarState(c.park.x, c.park.y, c.park.yaw), car: c, dist: 0 };
    this.ui.toast(`You get into the ${m.name}. W/S gas and brake, A/D steer, Space handbrake, E to get out.`, 3500);
  }
  private exitCar(): void {
    const d = this.drv;
    if (!d) return;
    this.drv = null;
    d.car.park = { x: d.s.x, y: d.s.y, yaw: d.s.yaw };
    // step out on the left of the car
    const lx = d.s.x - Math.sin(d.s.yaw) * 2.2;
    const ly = d.s.y + Math.cos(d.s.yaw) * 2.2;
    const ok = !townBlocked(lx, ly);
    this.walker.x = ok ? lx : d.s.x;
    this.walker.y = ok ? ly : d.s.y;
    this.walker.yaw = d.s.yaw;
    this.wallet.save();
  }
  private driveTick(dt: number, k: Set<string>, blocked: boolean): void {
    const d = this.drv;
    if (!d) return;
    const up = k.has('KeyW') || k.has('ArrowUp');
    const down = k.has('KeyS') || k.has('ArrowDown');
    const left = k.has('KeyA') || k.has('ArrowLeft');
    const right = k.has('KeyD') || k.has('ArrowRight');
    const inp = { throttle: blocked ? 0 : (up ? 1 : 0) - (down ? 1 : 0), steer: blocked ? 0 : (left ? 1 : 0) - (right ? 1 : 0), brake: blocked || k.has('Space') };
    const px = d.s.x;
    const py = d.s.y;
    const lost = stepCar(d.s, inp, carPerf(d.car), dt, (x, y) => townBlocked(x, y, 0.1));
    driveCar(d.car, Math.hypot(d.s.x - px, d.s.y - py));
    if (lost > 4) {
      const dent = crash(d.car, lost);
      if (dent > 0) this.ui.toast(`Crunch! Condition ${Math.round(d.car.cond)}%`, 1500);
    }
    d.dist += Math.hypot(d.s.x - px, d.s.y - py);
    this.tryGarageLock();
    this.walker.x = d.s.x;
    this.walker.y = d.s.y;
    this.walker.yaw = d.s.yaw;
    this.walker.moving = false;
    const m = carModelOf(d.car.model);
    const left2 = Math.round(d.car.fuel);
    this.drvPrompt = `🚗 ${Math.round(Math.abs(d.s.v) * 3.6)} km/h  ·  ${m?.electric ? 'charge' : 'fuel'} ${left2}/${m?.tank}${d.car.fuel <= 0 ? ' (EMPTY: push on to a garage)' : ''}  ·  condition ${Math.round(d.car.cond)}%  ·  E · get out`;
    if (d.dist > 200) {
      d.dist = 0;
      this.wallet.save();
    }
  }
  /** The mesh for another player's car from its `model:colour` code. */
  private otherCarMesh(code: string): GpuMesh | null {
    const [model, color] = code.split(':');
    return this.carMeshFor({ id: '', model, color: Number(color), miles: 0, cond: 100, fuel: 0, plate: '' });
  }
  private carMeshFor(c: Car): GpuMesh | null {
    const m = carModelOf(c.model);
    if (!m) return null;
    const key = `${m.body}:${c.color}`;
    let g = this.carMeshes.get(key);
    if (!g) {
      g = this.game.renderer.createMesh(carMesh(m.body, c.color));
      this.carMeshes.set(key, g);
    }
    return g;
  }

  /** Is there an empty lot a property of this type could stand on? */
  private lotFree(typeId: string): boolean {
    const used = new Set(this.world.lots.map((l) => l.lot));
    return LOTS.some((l) => !used.has(l.index) && lotFits(l.index, typeId));
  }

  private arenaPanel(status: string): void {
    const w = this.wallet;
    const fmt = (n: number) => `$${Math.floor(n).toLocaleString('en-US')}`;
    const wp = WEAPONS[w.data.weapon];
    const census = this.world.arenaCensus;
    this.world.arenaAsk();
    const wins = w.data.stats.arenaWins;
    this.ui.showPanel({
      id: 'arena',
      title: 'BOXING  ·  LOBBY',
      lines: [
        'Pick a bout and box. Other players who pick the same ring join your lobby (up to 4); bots fill empty places. Win the fight to take the prize; every real player you beat adds 50%.',
        `${status}  ·  Fights won ${wins}/${w.data.stats.arenaFights}`,
        `Your gloves: ${wp?.name ?? w.data.weapon} (${wp?.blurb ?? ''})`,
      ],
      buttons: [
        ...TIERS.map((t) => {
          const c = census[t.id];
          const who = c ? ` · ${c.waiting} waiting, ${c.fighting} fighting` : '';
          return { id: `fight:${t.id}`, label: `${t.name}  ·  entry ${fmt(t.entry)}  ·  prize ${fmt(t.prize)}${who}`, cls: 'go' as const, disabled: w.money < t.entry || !!ringLock(w.data.career.arena.rating, t.id) };
        }),
        { id: 'loadout', label: `GLOVES  ·  ${wp?.name ?? w.data.weapon}` },
        { id: 'emotes', label: 'EMOTE SHOP  ·  buy emotes and set your wheel' },
        { id: 'controls', label: 'CONTROLS' },
        { id: 'close', label: 'Leave' },
      ],
    });
  }

  private loadoutPanel(): void {
    const w = this.wallet;
    const cur = WEAPONS[w.data.weapon];
    this.ui.showPanel({
      id: 'loadout',
      title: 'GLOVES',
      lines: [`${cur?.name ?? w.data.weapon}: ${cur?.blurb ?? ''}`, 'Pick your gloves for the next bout. Switch glove style mid-fight with 1/2/3 and X.'],
      cards: PICKABLE.map((id) => ({ id: `pick:${id}`, label: WEAPONS[id].name, sub: `${WEAPONS[id].element} · ${WEAPONS[id].grip}`, on: id === w.data.weapon })),
      buttons: [{ id: 'back', label: 'Done' }],
    });
  }

  private controlsPanel(): void {
    this.ui.showPanel({
      id: 'controls',
      title: 'BOXING CONTROLS',
      lines: [
        'WASD move · Shift sprint · Space jump · Ctrl or F crouch (duck arrows and high swings)',
        'Left mouse: jab-cross-hook combo · E: haymaker · V: uppercut',
        'Right mouse (or Q): guard. Tap it just before a punch lands to parry. Right mouse + WASD evades (roll, backflip, sidestep). C also dodges.',
        'Tab (or Z, or middle mouse): lock-on on/off · R: next target · mouse or arrow keys turn the camera when you are not locked on',
        '1 / 2 / 3 glove styles · X swap · T or G: emote wheel · Esc: leave the fight',
        'Perfect parries and perfect evades open a 2 second Perfect Window: your next attack hits for 2.5x.',
      ],
      buttons: [{ id: 'back', label: 'Back' }],
    });
  }

  // ------------------------------------------------------------------ clothing store & shoe department
  private storePanel(): void {
    const w = this.wallet;
    const fit = this.fit ?? w.look(this.world.you.id);
    const fmt = (n: number) => `$${Math.floor(n).toLocaleString('en-US')}`;
    const tab = this.fitTab;
    const tabs: Array<{ id: string; label: string; on: boolean }> = [
      { id: 'tab:shoes', label: '👟 Shoe department', on: tab === 'shoes' },
      { id: 'tab:top', label: 'Tops', on: tab === 'top' },
      { id: 'tab:bottom', label: 'Bottoms', on: tab === 'bottom' },
      { id: 'tab:hat', label: 'Hats', on: tab === 'hat' },
      { id: 'tab:glasses', label: 'Glasses', on: tab === 'glasses' },
      { id: 'tab:hair', label: 'Hair', on: tab === 'hair' },
      { id: 'tab:skin', label: 'Skin', on: tab === 'skin' },
    ];
    const speedTxt = (id: string) => {
      const sp = shoeSpeed(id);
      return sp === 1 ? 'baseline speed' : sp > 1 ? `+${Math.round((sp - 1) * 100)}% speed` : `${Math.round((sp - 1) * 100)}% speed`;
    };
    const saved = w.look(this.world.you.id);
    const lines = [`Balance ${fmt(w.money)}. You are wearing your selection right now: look around, you turn slowly so you can see it. Things you do not own are tried on for free; buying makes them yours to keep.`];
    if (tab === 'shoes') lines.push(`Shoes change how fast you walk and run in the open world. You wear: ${wearItem('shoes', saved.shoes)?.name} (${speedTxt(saved.shoes)}). Trying on: ${wearItem('shoes', fit.shoes)?.name} (${speedTxt(fit.shoes)}).`);
    const cards: Array<{ id: string; label: string; sub?: string; on?: boolean }> = [];
    if (tab === 'skin') SKINS.forEach((_, i) => cards.push({ id: `skin:${i}`, label: `Tone ${i + 1}`, on: fit.skin === i }));
    else for (const it of itemsFor(tab)) {
      const own = owns(w.data.wardrobe, tab, it.id);
      const extra = tab === 'shoes' ? ` · ${speedTxt(it.id)}` : '';
      cards.push({ id: `item:${it.id}`, label: it.name, sub: `${own ? (it.price ? 'owned' : 'free') : fmt(it.price)}${extra}`, on: (fit as unknown as Record<string, string>)[tab] === it.id });
    }
    const buttons: Array<{ id: string; label: string; cls?: 'go' | 'warn'; disabled?: boolean }> = [];
    const cur = tab === 'skin' ? null : wearItem(tab, (fit as unknown as Record<string, string>)[tab]);
    if (cur && !owns(w.data.wardrobe, tab as Slot, cur.id)) buttons.push({ id: 'buy', label: `BUY & WEAR  ${cur.name}  ·  ${fmt(cur.price)}`, cls: 'go', disabled: w.money < cur.price });
    if (tab !== 'skin' && tab !== 'glasses') buttons.push({ id: 'colour', label: 'Change colour ▸' });
    if (tab === 'glasses') buttons.push({ id: 'wear', label: 'Wear these' });
    buttons.push({ id: 'save', label: 'Wear my selection & leave', cls: 'go' }, { id: 'close', label: 'Leave (keep what I wore before)' });
    const dirty = encodeLook(fit) !== encodeLook(saved);
    if (dirty && cur && owns(w.data.wardrobe, tab as Slot, cur.id)) lines.push('Press "Wear my selection" to keep this outfit.');
    this.ui.showPanel({ id: 'store', title: 'THREADS & TREADS', lines, tabs, cards, buttons, side: true });
  }

  private fittingAction(id: string): void {
    const w = this.wallet;
    const me = this.world.you.id;
    const fit = this.fit ?? w.look(me);
    const tab = this.fitTab;
    const key = (s: Slot) => s as 'hair' | 'top' | 'bottom' | 'hat' | 'glasses' | 'shoes';
    if (id.startsWith('tab:')) {
      this.fitTab = id.slice(4) as Slot | 'skin';
      this.fit = fit;
    } else if (id.startsWith('skin:')) this.fit = { ...fit, skin: Number(id.slice(5)) };
    else if (id.startsWith('item:') && tab !== 'skin') this.fit = { ...fit, [key(tab)]: id.slice(5) };
    else if (id === 'colour') {
      const f = { ...fit };
      if (tab === 'top') f.topColor = (f.topColor + 1) % PALETTE.length;
      else if (tab === 'bottom') f.bottomColor = (f.bottomColor + 1) % PALETTE.length;
      else if (tab === 'hat') f.hatColor = (f.hatColor + 1) % PALETTE.length;
      else if (tab === 'shoes') f.shoeColor = (f.shoeColor + 1) % PALETTE.length;
      else if (tab === 'hair') f.hairColor = (f.hairColor + 1) % HAIR_COLORS.length;
      this.fit = f;
    } else if (id === 'buy' && tab !== 'skin') {
      const cur = (fit as unknown as Record<string, string>)[tab];
      if (!w.buyWear(tab, cur)) return void this.ui.toast('You cannot afford that.');
      w.setLook(fit);
      this.fit = w.look(me);
      this.ui.toast(`Bought ${wearItem(tab, cur)?.name}!`, 2500);
    } else if (id === 'save' || id === 'wear') {
      const kept = encodeLook(fit) === encodeLook(wearable(fit, w.data.wardrobe));
      if (!kept) this.ui.toast('Some of those things are not bought yet, so you are not wearing them. Use BUY & WEAR first.', 4000);
      w.setLook(fit);
      this.fit = w.look(me);
      if (id === 'save') {
        this.ui.hidePanel();
        this.fit = null;
        this.ui.toast('Looking good.', 2000);
        return;
      }
    }
    this.storePanel();
  }

  /** Why you cannot start a job yet (a missing qualification), or null. */
  private jobLock(job: string): string | null {
    return qualError(job, (j) => this.world.career[j]?.level ?? 0, (j) => jobInfo(j)?.title ?? j, (lv) => LEVEL_TITLES[lv] ?? String(lv));
  }

  /** Where you stand in a workplace: not hired, or your position, experience, pay rate and record. */
  private careerLine(job: string): string {
    const c = this.world.career[job];
    if (!c || (c.level === 0 && c.runs === 0)) return 'Not hired yet: your first shift is the interview (score 60 or more gets you the job).';
    if (c.level === 0) return `Interview not passed yet (${c.runs} shift${c.runs === 1 ? '' : 's'}, best ${c.best}). Score 60+ to get hired.`;
    const next = LEVEL_XP[c.level + 1];
    return `${LEVEL_TITLES[c.level]} · pay ×${LEVEL_PAY[c.level]} · experience ${c.xp}${next ? ` / ${next} for promotion` : ' (top rung)'} · ${c.runs} shifts · best ${c.best} · earned $${c.earned.toLocaleString('en-US')}`;
  }

  // ------------------------------------------------------------------ owning a workplace
  private bizPanel(bid: string): void {
    const q = BUILDINGS.find((b) => b.id === bid);
    const b = this.world.town.businesses[bid];
    if (!q || !b?.mine) return void this.showPlace(bid);
    const fmt = (n: number) => `$${Math.floor(n).toLocaleString('en-US')}`;
    const c = b.contract;
    this.ui.showPanel({
      id: `biz:${bid}`,
      title: `YOUR BUSINESS · ${q.label.toUpperCase()}`,
      lines: [
        `Business funds ${fmt(b.funds ?? 0)} · profit so far ${fmt(b.profit ?? 0)} (you get 15% of every worker's pay, paid out as it happens) · ${b.shifts} shifts worked here.`,
        `Worker bonus +${b.bonus}%: paid to workers on top of their pay, out of your business funds (it stops when the funds run out).`,
        c ? `Town contract: ${c.have}/${c.need} shifts scoring ${c.minScore}+ by anyone here. The town pays you ${fmt(c.reward)} when it is done (${b.contractsDone ?? 0} done so far).` : '',
        `Balance ${fmt(this.wallet.money)}`,
      ].filter(Boolean),
      buttons: [
        { id: 'bonus', label: `Change worker bonus (now +${b.bonus}%)` },
        { id: 'hiring', label: b.hiring ? 'Hiring: ON (click to stop taking new people)' : 'Hiring: OFF (click to open for new people)' },
        { id: 'dep', label: 'Put $500 into business funds', disabled: this.wallet.money < 500 },
        { id: 'wd', label: 'Take all business funds out' },
        { id: 'back', label: 'Back' },
      ],
    });
  }

  private bizAction(bid: string, id: string): void {
    const b = this.world.town.businesses[bid];
    if (id === 'back') return void this.showPlace(bid);
    if (!b?.mine) return;
    if (id === 'bonus') this.world.bizSet(bid, { bonus: BONUS_CHOICES[(BONUS_CHOICES.indexOf(b.bonus) + 1) % BONUS_CHOICES.length] });
    else if (id === 'hiring') this.world.bizSet(bid, { hiring: !b.hiring });
    else if (id === 'dep') {
      if (this.wallet.money < 500) return;
      this.wallet.data.money -= 500;
      this.wallet.save();
      this.world.bizFunds(bid, 500);
    } else if (id === 'wd') this.world.bizFunds(bid, -Math.max(1, Math.floor(b.funds ?? 0)));
    this.bizPanel(bid);
  }

  private emotePanel(): void {
    const w = this.wallet;
    const fmt = (n: number) => `$${Math.floor(n).toLocaleString('en-US')}`;
    this.ui.showPanel({
      id: 'emotes',
      title: 'EMOTE SHOP',
      lines: [`Balance ${fmt(w.money)}  ·  Wheel ${w.data.wheel.length}/6. Press G anywhere to open the wheel, then 1-6 or click.`],
      buttons: [
        ...EMOTES.map((e) => {
          const own = w.data.emotes.includes(e.id);
          const on = w.data.wheel.includes(e.id);
          return own ? { id: `wheel:${e.id}`, label: `${EMOTE_EMOJI[e.id] ?? ''} ${e.name}  ·  ${on ? 'on your wheel (click to remove)' : 'owned (click to put on the wheel)'}` } : { id: `buy:${e.id}`, label: `${EMOTE_EMOJI[e.id] ?? ''} ${e.name}  ·  buy for ${fmt(e.price)}`, disabled: w.money < e.price };
        }),
        { id: 'back', label: 'Back to the arena' },
      ],
    });
  }

  /** Sports center and other panels still to come. */
  private placeHook(id: string, status: string): void {
    if (id === 'arena') return this.arenaPanel(status);
    if (id === 'sports') {
      this.keys.clear();
      this.showSports(true, true);
      return;
    }
    this.ui.showPanel({ id, title: id.toUpperCase(), lines: ['Coming soon.', status], buttons: [{ id: 'close', label: 'Leave' }] });
  }

  private panelAction(id: string): void {
    const kind = this.ui.panelKind;
    const w = this.wallet;
    if (id === 'close') return this.ui.hidePanel();
    if (kind === 'store') return this.fittingAction(id);
    if (kind.startsWith('biz:')) return this.bizAction(kind.slice(4), id);
    if (kind.startsWith('pl:')) return this.place.onPanel(kind, id);
    if (kind.startsWith('motor:')) return this.motorDo(kind, id);
    if (kind.startsWith('lot:')) return this.lotDo(Number(kind.slice(4)), id);
    if (kind.startsWith('travel:')) return this.travelDo(id);
    if (kind.startsWith('apt:') && id.startsWith('unit:')) {
      const info = this.world.lots.find((x) => x.lot === Number(id.slice(5)));
      if (!info) return;
      this.ui.hidePanel();
      const mine = this.wallet.data.props.find((q) => this.world.homeAddrs[q.pid] === info.address);
      if (mine) {
        this.wallet.goTo(mine.pid);
        this.visit = null;
        this.enter('home');
      } else this.world.visit(info.address);
      return;
    }
    if (kind.startsWith('shop:')) {
      const shop = shopDef(kind.slice(5));
      if (id === 'work') {
        this.ui.hidePanel();
        this.startShift(shop?.pay ?? 1);
      } else if (id.startsWith('buy:')) {
        const msg = this.buyFood(id.slice(4));
        this.ui.toast(msg);
        this.showPlace(kind.slice(5));
      }
    } else if (kind.startsWith('job:')) {
      const bid = kind.slice(4);
      if (id === 'bizbuy') {
        const q = BUILDINGS.find((b) => b.id === bid);
        if (!q || w.money < businessPrice(q)) return void this.ui.toast('You cannot afford that.');
        w.data.money -= businessPrice(q);
        w.save();
        this.world.bizBuy(bid);
        this.ui.toast('Buying…', 1200);
      } else if (id === 'bizmanage') this.bizPanel(bid);
      else if (id.startsWith('start:')) {
        this.ui.hidePanel();
        const [j, vi] = id.slice(6).split(':');
        this.enterJob(j, vi === undefined ? undefined : Number(vi));
      }
    } else if (kind === 'realty' && id.startsWith('garage:')) {
      const [, pid, k] = id.split(':');
      const err = w.buildGarage(Number(pid), Number(k) as 1 | 2);
      if (err) return void this.ui.toast(err);
      this.publishResidence();
      this.siteCache.clear();
      this.ui.toast('Built! It is going up beside your house: you will see it outside.', 3500);
      this.showPlace('realty');
    } else if (kind === 'realty' && id.startsWith('buy:')) {
      const pid = w.buyProperty(id.slice(4));
      if (pid === null) return void this.ui.toast('You cannot afford that.');
      this.pendingAddressToast = true;
      this.publishResidence();
      this.ui.toast('Congratulations on your new property! Its address is being registered…', 3500);
      this.showPlace('realty');
    } else this.panelHook(kind, id);
  }

  private panelHook(kind: string, id: string): void {
    const w = this.wallet;
    if (kind === 'arena') {
      if (id.startsWith('fight:')) {
        const t = tierById(id.slice(6));
        if (!t || w.money < t.entry) return;
        const lock = ringLock(w.data.career.arena.rating, t.id);
        if (lock) {
          this.ui.toast(lock, 3000);
          return;
        }
        this.ui.hidePanel();
        this.world.arenaJoin(t.id, w.data.weapon);
        this.ui.toast('Joining the lobby…', 1500);
      } else if (id === 'loadout') this.loadoutPanel();
      else if (id === 'controls') this.controlsPanel();
      else if (id === 'emotes') this.emotePanel();
    } else if (kind === 'loadout') {
      if (id === 'back') this.showPlace('arena');
      else if (id.startsWith('pick:')) {
        w.setWeapon(id.slice(5));
        this.loadoutPanel();
      }
    } else if (kind === 'controls') {
      this.showPlace('arena');
    } else if (kind === 'emotes') {
      if (id === 'back') this.showPlace('arena');
      else if (id.startsWith('buy:')) {
        if (!w.buyEmote(id.slice(4))) this.ui.toast('You cannot afford that.');
        this.emotePanel();
      } else if (id.startsWith('wheel:')) {
        if (!w.toggleWheel(id.slice(6))) this.ui.toast('Your wheel holds 1 to 6 emotes.');
        this.emotePanel();
      }
    }
  }

  private enterArena(tier: string): void {
    this.closeModals();
    this.ui.hideAll();
    this.restoreEnv();
    this.state = 'arena';
    this.ui.setPrompt('');
    this.arenaTier = tier;
    this.arenaLeft = 0;
    this.pose = 'stand';
    this.seat = null;
    this.keys.clear();
    this.world.setSubs(new Set());
    this.world.setPlace('');
    this.arena.enter();
    this.ui.root.classList.remove('hidden');
  }

  private enterVenue(sport: SportId): void {
    this.closeModals();
    this.ui.hideAll();
    this.restoreEnv();
    this.state = 'venue';
    this.pose = 'stand';
    this.seat = null;
    this.keys.clear();
    this.world.setSubs(new Set());
    this.world.setPlace('');
    this.venue.enter(sport);
    this.ui.setWalkOverlays(false);
    this.ui.root.classList.remove('hidden');
  }

  private jobTier: number | undefined = undefined;
  private travelRegion = 'near';
  private travelN = 0;
  private tctx(): { w: Wallet; now: number; region: string; n: number } {
    return { w: this.wallet, now: this.clockNow(), region: this.travelRegion, n: this.travelN };
  }
  private enterJob(job: string, variant?: number, tier?: number): void {
    this.jobTier = tier;
    const lock = this.jobLock(job);
    if (lock) return void this.ui.toast(lock, 4000);
    this.closeModals();
    this.ui.hideAll();
    this.restoreEnv();
    this.state = 'job';
    this.pose = 'stand';
    this.seat = null;
    this.keys.clear();
    this.world.setSubs(new Set());
    this.world.setPlace('');
    this.jobs.enter(job, variant);
    this.ui.setWalkOverlays(false);
    this.ui.root.classList.remove('hidden');
  }

  private leaveJob(): void {
    this.jobs.leave();
    this.ui.setWalkOverlays(true);
    this.openTown();
  }

  private leaveVenue(): void {
    this.venue.leave();
    this.ui.setWalkOverlays(true);
    this.openTown();
  }

  /** Leave the arena room (forfeiting a fight in progress) and go back to the arena door. */
  private leaveArena(): void {
    this.world.arenaLeave();
    this.arena.leave();
    this.openTown();
  }

  // ------------------------------------------------------------------ emotes
  private wheelList(): Array<{ idx: number; name: string; emoji: string }> {
    return this.wallet.data.wheel.map((id) => ({ idx: EMOTES.findIndex((e) => e.id === id) + 1, name: EMOTES.find((e) => e.id === id)?.name ?? id, emoji: EMOTE_EMOJI[id] ?? '❔' })).filter((e) => e.idx > 0);
  }

  private toggleWheel(): void {
    if (this.ui.wheelOpen) this.ui.showWheel(null);
    else this.ui.showWheel(this.wheelList());
  }

  /** Do an emote: in the arena the server runs it; elsewhere it is shown on your avatar and sent to the people in the place. */
  private doEmote(idx: number): void {
    this.ui.showWheel(null);
    if (this.state === 'arena') return this.arena.emote(idx);
    if (this.state === 'menu' || !emoteDef(idx)) return;
    this.myEmote = { idx, t: 0 };
  }

  private myEmoteIdx(): number {
    const d = emoteDef(this.myEmote.idx);
    return d && this.myEmote.t < d.dur ? this.myEmote.idx : 0;
  }

  /** The matrix of an avatar doing an emote (lift, extra turn, lean and roll on top of `base`). */
  /** Keep a copy of the game on this device before another save replaces it (it stays in the browser's storage). */
  private backupSave(tag: string): void {
    try {
      localStorage.setItem(`f1game.watch.backup.${tag}`, this.wallet.exportJson());
    } catch {
      /* storage blocked */
    }
  }

  private reloadAfterSaveChange(): void {
    this.publishResidence();
    this.homeMeshes = null;
    this.townMesh?.houses.clear();
    this.openTown();
  }

  private emoteMatrix(base: Float32Array, idx: number, t: number): Float32Array {
    if (!idx) return base;
    const m = emoteMotion(idx, t);
    let out = mat4Multiply(mat4Translation(0, 0, m.z), base);
    if (m.yaw) out = mat4Multiply(out, mat4RotationZ(m.yaw));
    if (m.pitch) out = mat4Multiply(out, mat4RotationY(m.pitch));
    if (m.roll) out = mat4Multiply(out, mat4RotationX(m.roll));
    return out;
  }

  private interact(): void {
    if (this.state === 'town') return this.interactTown();
    if (this.state === 'away') return this.interactAway();
    if (this.state === 'place') return this.place.interact();
    if (this.state === 'live') {
      const p = this.nearestPoi();
      if (!p) return;
      if (p.kind === 'bet') this.ui.showBetting(true);
      else if (p.kind === 'food') this.ui.showFood(true, this.wallet);
      else this.startShift(1);
    } else if (this.state === 'home') {
      if (this.collectDelivery()) return;
      const stairs = this.stairsNear();
      if (stairs && !this.seat) return this.takeStairs(stairs);
      if (this.nearestTv() || (this.seat && tvFacingSeat(this.seat, this.items))) {
        this.tvOn = true;
        this.viewIndex = Math.min(this.viewIndex, tvTier(this.tvTierNow).channels.length - 1);
        this.focusIndex = -1;
        const chans = this.tvChannelList();
        if (!chans.includes(this.tvChannelId)) this.tvChannelId = chans.includes('bc') ? 'bc' : this.channelId;
        const share = this.world.tvShare;
        if (share.place === this.desiredPlace() && share.watchers > 0 && chans.includes(share.ch)) this.tvChannelId = share.ch;
        this.world.tvSay({ ch: this.tvChannelId, watching: true });
        this.ui.showTv(true);
        this.syncSportsTv();
        this.syncConsoleTv();
        this.ui.flickChannel();
      } else this.ui.toast(this.tvTierNow < 0 ? 'You need a TV: buy one in the home editor (Tab).' : 'Walk up to the TV and press E.');
    }
  }

  // ------------------------------------------------------------------ per frame
  update(dt: number): void {
    const ui = this.ui;
    this.world.tick(dt);
    if (!this.world.channels.has(this.channelId)) this.channelId = this.defaultChannel();
    if (!this.world.channels.has(this.bettingChannelId)) this.bettingChannelId = this.channelId;
    const subs = new Set<string>();
    if (this.channelId) subs.add(this.channelId);
    if (ui.bettingOpen || ui.phoneOpen) subs.add(this.bettingChannelId);
    if (this.tvOn && this.tvChannelId !== 'sports' && this.tvChannelId !== 'news' && this.tvChannelId !== 'game') subs.add(this.tvChannelId || this.channelId);
    this.world.setSubs(subs);
    if (this.state === 'menu') {
      ui.refreshMenu(this.wallet, this.world, this.channelId);
      return;
    }
    this.tickTakeout();
    this.tickDeliveries(dt);
    this.tickTravel(dt);
    // Needs: awake you get hungry and tired; asleep in a bed you recover.
    if ((this.state === 'home' && this.pose === 'lie') || (this.state === 'away' && this.sPose === 'lie')) {
      this.wallet.tickSleep(dt, 1.2);
      if (this.wallet.data.energy >= 99.5 && !this.sleepToast) {
        this.sleepToast = true;
        ui.toast('You feel fully rested.', 2500);
      }
    } else {
      this.wallet.tickNeeds(dt);
      if (this.wallet.data.energy < 95) this.sleepToast = false;
    }
    if (this.state === 'town') this.npcs.step(dt);
    this.sportsTimer += dt;
    if (this.sportsTimer > 1) {
      this.sportsTimer = 0;
      this.tickSports();
    }
    this.bnbTimer += dt;
    if (this.bnbTimer > 1) {
      this.bnbTimer = 0;
      const got = tickBnb(this.wallet);
      if (got > 0) ui.toast(`Earth B&B: a guest paid $${Math.floor(got).toLocaleString('en-US')}. Collect it in the editor (Tab → Properties).`);
    }
    this.saveTimer += dt;
    if (this.saveTimer > 5) {
      this.saveTimer = 0;
      this.wallet.save();
    }
    if (this.state === 'job') {
      this.jobs.update(dt, this.keys);
      return;
    }
    if (this.state === 'venue') {
      this.venue.update(dt, this.keys);
      return;
    }
    if (this.state === 'arena') {
      this.arena.update(dt, this.keys);
      if (this.arenaLeft > 0) {
        this.arenaLeft -= dt;
        if (this.arenaLeft <= 0) this.leaveArena();
      }
      return;
    }
    this.myEmote.t += dt;
    if (this.vendor) {
      this.vendor.tick(dt);
      ui.renderVendor(this.vendor);
    }
    const blockedUi = ui.modalOpen;
    const k = this.keys;
    const inp = {
      forward: blockedUi ? 0 : (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0),
      strafe: blockedUi ? 0 : (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0),
      turn: blockedUi ? 0 : (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0),
      run: k.has('ShiftLeft') || k.has('ShiftRight'),
    };
    // Sitting or lying: walking keys get you up; turning your head is allowed (not while lying).
    this.walker.speedMul = shoeSpeed(this.wallet.look(this.world.you.id).shoes);
    if (this.pose !== 'stand' && !blockedUi) {
      if (inp.forward || inp.strafe) this.standUp();
      else if (this.pose === 'sit' && inp.turn) this.walker.yaw += inp.turn * dt * 1.6;
      inp.forward = 0;
      inp.strafe = 0;
      inp.turn = 0;
    }
    // Arrow up/down walk, so they only walk when no TV is open (guarded by blockedUi).
    if (this.pose !== 'stand') {
      const tv = this.seat && this.state === 'home' ? tvFacingSeat(this.seat, this.items) : null;
      this.prompt = this.pose === 'lie' && this.state === 'home' ? `Zzz · energy ${Math.round(this.wallet.data.energy)}% · F to wake up` : tv ? 'E · watch TV from here  ·  F · stand up' : 'F · stand up';
    } else if (this.state === 'away') {
      this.scapeTick(dt, inp, blockedUi);
    } else if (this.state === 'town') {
      this.syncGarages();
      this.pumpTick(dt);
      if (this.drv) this.driveTick(dt, k, blockedUi);
      else this.walker.step(dt, inp, (x, y) => townBlocked(x, y));
      const p = this.townPoiNear();
      const q = p?.kind === 'building' ? BUILDINGS.find((b) => b.id === p.id) : null;
      const lotInfo = p?.kind === 'house' ? this.world.lots.find((x) => x.lot === p.lot) : undefined;
      const lotMine = lotInfo ? this.wallet.data.props.some((q) => this.world.homeAddrs[q.pid] === lotInfo.address) : false;
      const dd = this.deliveryAtDoor();
      this.prompt = dd ? `E · take your delivery from ${dd.courier}` : p ? (p.kind === 'house' ? (lotMine ? `E · go into your house (${lotInfo?.address})` : `E · visit ${lotInfo?.owner}'s house (${lotInfo?.address})`) : `E · enter ${q?.label ?? p.label}`) : '';
      if (this.drv) this.prompt = this.drvPrompt;
      else if (!p && !dd && this.garageDoorNear()) this.prompt = this.garageDoorNear()!.p.garageOpen ? 'E · lower the garage door' : 'E · open the garage door';
      else if (!p && !dd) {
        const near = this.carWithin(5);
        if (near) this.prompt = `E · get in your ${carModelOf(near.model)?.name ?? 'car'}`;
      }
    } else if (this.state === 'place') {
      this.place.update(dt, inp, blockedUi);
      this.prompt = this.place.prompt;
    } else if (this.state === 'live') {
      this.walker.step(dt, inp, (x, y) => this.liveBlocked(x, y));
      const target = liveFloor(this.walker.x, this.walker.y);
      this.walker.z += (target - this.walker.z) * Math.min(1, dt * 12);
      const p = this.nearestPoi();
      this.prompt = p ? `E · ${p.label}` : this.walker.y > 20 ? 'Walk to a stall (E)  ·  B opens the betting list' : this.walker.y > 1.3 ? 'F · sit on the stand' : '';
    } else {
      const plan = this.plan;
      const items = this.items;
      this.walker.step(dt, inp, (x, y) => blockedAt(plan, items, x, y, 0.28));
      const tv = this.nearestTv();
      const share = this.world.tvShare;
      const party = share.place === this.desiredPlace() && share.watchers > 0;
      const near = nearestSeat(seatsFor(items), this.walker.x, this.walker.y, this.world.crowd);
      const dd = this.deliveryAtDoor();
      const stp = this.stairsNear();
      this.prompt = dd ? 'E · pick up your delivery at the front door' : stp ? `E · ${this.stairLabel(stp)}` : tv ? (party ? `E · join the watch party (${share.watchers} watching)` : `E · watch TV (${tvTier(this.tvTierNow).name})`) : near ? `F · ${near.pose === 'lie' ? 'lie down' : 'sit'} (${near.label})` : '';
    }
    this.world.setPlace(this.desiredPlace());
    this.posTimer += dt;
    if (this.posTimer > 0.125 && (this.state === 'live' || this.state === 'home' || this.state === 'town' || this.state === 'place' || this.state === 'away')) {
      this.posTimer = 0;
      this.world.sendPos({ x: this.walker.x, y: this.walker.y, z: this.state === 'away' ? (this.scape?.floorZ ?? 0) : this.walker.z, yaw: this.walker.yaw, pose: this.state === 'place' ? this.place.netPose : this.state === 'away' ? this.sPose : this.pose, em: this.myEmoteIdx(), ...(this.wallet.data.look ? { lk: encodeLook(this.wallet.look(this.world.you.id)) } : {}), ...(this.drv && this.state === 'town' ? { cv: `${this.drv.car.model}:${this.drv.car.color}` } : {}) });
    }
    if (this.fit && !(this.ui.panelOpen && this.ui.panelKind === 'store')) this.fit = null; // left the store: back to what you own
    ui.setPrompt(blockedUi ? '' : this.prompt);
    const here = this.attended();
    if (here && this.state !== 'town' && this.state !== 'place') ui.updateHud(this.wallet, here);
    else ui.updateTownHud(this.wallet, describeNeeds(this.wallet.needs));
    const bv = this.viewOf(this.bettingChannelId);
    if (ui.bettingOpen) ui.betting.update(bv, this.wallet, this.world.list(), this.bettingChannelId);
    if (ui.phoneOpen) ui.phoneBetting.update(bv, this.wallet, this.world.list(), this.bettingChannelId);
    if (ui.editorOpen) {
      const bal = document.getElementById('w-ed-balance');
      if (bal) bal.textContent = `Balance $${Math.floor(this.wallet.money).toLocaleString('en-US')}  ·  ${this.wallet.here.name}`;
    }
  }

  private liveBlocked(x: number, y: number): boolean {
    if (x < LIVE_BOUNDS.x0 || x > LIVE_BOUNDS.x1 || y < LIVE_BOUNDS.y0 || y > LIVE_BOUNDS.y1) return true;
    for (const b of LIVE_BLOCKERS) if (x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1) return true;
    return false;
  }

  // ------------------------------------------------------------------ rendering
  private ensureMeshes(): { liveExtras: GpuMesh; person: GpuMesh } {
    if (!this.meshes) {
      const r = this.game.renderer;
      this.meshes = { liveExtras: r.createMesh(buildLiveExtras()), person: r.createMesh(buildCrewMember(PLAYER_COLOR)) };
    }
    return this.meshes;
  }

  render(dt: number): void {
    const g = this.game;
    if (this.state === 'town' || this.state === 'away') this.applyDaylight(this.state === 'away' ? (this.scape?.kind === 'shop' ? 0.55 : this.scape?.kind === 'city' ? 0 : 0.32) : 0);
    else if (g.daylight) {
      g.daylight = null;
      if (!this.savedEnv) this.resetEnv();
    }
    g.extraScale = this.tvOn ? tvTier(this.tvTierNow).scale : 1;
    if ((this.state === 'menu' || this.tvOn) && this.state !== 'arena') this.ui.setTags([]);
    if (this.state === 'venue' || this.state === 'job') this.ui.setTags([]);
    if (this.state === 'job') this.jobs.render(dt);
    else if (this.state === 'venue') this.venue.render(dt);
    else if (this.state === 'arena') this.arena.render();
    else if (this.state === 'place') this.place.render();
    else if (this.state === 'town') this.renderTown();
    else if (this.state === 'away') this.renderAway();
    else if (this.state === 'live' || this.state === 'menu') this.renderLive(dt);
    else if (this.tvOn) this.renderBroadcast(dt);
    else {
      this.tvKey2 = '';
      this.renderHome();
    }
  }

  private bagMesh: GpuMesh | null = null;
  private deliveryBag(): GpuMesh {
    if (!this.bagMesh) this.bagMesh = this.game.renderer.createMesh(propMesh('bag', 0xe0302a));
    return this.bagMesh;
  }

  private townMeshes(): { town: GpuMesh; houses: Map<string, GpuMesh>; glow: GpuMesh } {
    if (!this.townMesh) this.townMesh = { town: this.game.renderer.createMesh(buildTown()), houses: new Map(), glow: this.game.renderer.createMesh(buildTownGlow()) };
    return this.townMesh;
  }

  private renderTown(): void {
    const g = this.game;
    const r = g.renderer;
    const m = this.townMeshes();
    const { x, y, yaw } = this.walker;
    const bob = this.walker.moving ? Math.abs(Math.sin(this.walker.stride * 2.4)) * 0.05 : 0;
    // The camera follows behind you but never inside a wall: when something is in the way it swings round to the side or front.
    let swing = 0;
    const back = this.drv ? 9 : 4.4;
    for (const a of [0, 0.7, -0.7, 1.4, -1.4, Math.PI]) {
      swing = a;
      if (!townBlocked(x - Math.cos(yaw + a) * back, y - Math.sin(yaw + a) * back, 0.5)) break;
    }
    const eye: [number, number, number] = [x - Math.cos(yaw + swing) * back, y - Math.sin(yaw + swing) * back, this.drv ? 4.2 : 2.7];
    const target: [number, number, number] = swing === 0 ? [x + Math.cos(yaw) * 3, y + Math.sin(yaw) * 3, 1.4] : [x, y, 1.3];
    g.beginView(eye, target, 62, 0.2);
    g.drawSky(eye);
    const id = mat4Identity();
    r.draw(m.town, id, { doubleSided: true });
    const dl = g.daylight;
    if (dl && dl.night > 0.08) r.draw(m.glow, id, { unlit: true, doubleSided: true, tint: [dl.night, dl.night * 0.82, dl.night * 0.45] });
    const fl = this.world.town.floors;
    let tw = this.towers.get(fl);
    if (!tw) {
      tw = r.createMesh(buildTower(fl));
      this.towers.set(fl, tw);
    }
    r.draw(tw, id, { doubleSided: true });
    const tags: Array<{ x: number; y: number; text: string; near: number }> = [];
    const lv = g.lastView;
    const cv = r.canvas;
    const tag = (px: number, py: number, pz: number, text: string, far = 60) => {
      if (!lv || !cv) return;
      const pt = projectPoint(lv.view, lv.proj, [px, py, pz], cv.clientWidth, cv.clientHeight);
      if (pt && pt.depth < far) tags.push({ x: pt.x, y: pt.y, text, near: pt.depth });
    };
    for (const info of this.world.lots) {
      const i = info.lot;
      if (LOTS[i]?.cls === 'U') continue; // a flat is part of its apartment block
      const key = `${i}:${info.typeId}:${info.floors ?? 1}:g${info.garage ?? 0}:${info.ver ?? ''}`;
      let hm = m.houses.get(key);
      if (!hm) {
        for (const k of [...m.houses.keys()]) if (k.startsWith(`${i}:`)) m.houses.delete(k); // the plan changed: drop the old outside
        hm = r.createMesh(buildHouse(i, info.typeId, info.plan, info.floors ?? 1, (info.garage ?? 0) as 0 | 1 | 2));
        m.houses.set(key, hm);
      }
      r.draw(hm, id, { doubleSided: true });
      const l = LOTS[i];
      if (l && info.garage) {
        const site = this.siteFor(info);
        if (site) {
          const mine = this.wallet.data.props.find((q) => this.world.homeAddrs[q.pid] === info.address);
          const open = !!mine?.garageOpen;
          const dk = `door:${i}:${info.ver ?? ''}:${open}`;
          let dm = m.houses.get(dk);
          if (!dm) {
            for (const k of [...m.houses.keys()]) if (k.startsWith(`door:${i}:`) && k !== dk) m.houses.delete(k);
            dm = r.createMesh(garageDoorMesh(l, site, open));
            m.houses.set(dk, dm);
          }
          r.draw(dm, id, { doubleSided: true });
        }
      }
      if (l) tag(l.door.x, l.door.y, 5.2, `${info.address} · ${info.owner}`, 45);
    }
    for (const q of BUILDINGS) tag(q.door.x, q.door.y, q.kind === 'stadium' ? 18 : 6.2, q.label, q.kind === 'stadium' || q.kind === 'arena' ? 70 : 45);
    for (const n of this.npcs.people) {
      r.draw(this.avatarMesh(avatarColor(n.id), 'stand', n.id), mat4Multiply(mat4Translation(n.x, n.y, 0), mat4RotationZ(n.yaw)), { spec: 0.1 });
      tag(n.x, n.y, 2.0, n.name, 18);
    }
    const home = this.homeDoor();
    if (home) for (const d of this.wallet.data.deliveries) {
      const c = courierAt(d, this.clockNow(), home.door, home.facing);
      if (!c) continue;
      r.draw(this.avatarMesh(0xff5a5f, 'stand', 900 + d.id), mat4Multiply(mat4Translation(c.x, c.y, c.walking ? Math.abs(Math.sin(performance.now() / 150)) * 0.05 : 0), mat4RotationZ(c.yaw)), { spec: 0.1 });
      const food = itemsOf(d)[0];
      if (food) r.draw(this.deliveryBag(), mat4Translation(c.x + Math.cos(c.yaw) * 0.4, c.y + Math.sin(c.yaw) * 0.4, 1.0));
      tag(c.x, c.y, 2.05, `${d.courier} · delivery`, 40);
    }
    for (const c of this.wallet.cars) {
      const at = this.drv?.car === c ? { x: this.drv.s.x, y: this.drv.s.y, yaw: this.drv.s.yaw } : c.park;
      const cm = at ? this.carMeshFor(c) : null;
      if (!at || !cm) continue;
      r.draw(cm, mat4Multiply(mat4Translation(at.x, at.y, 0), mat4RotationZ(at.yaw)), { spec: 0.4 });
      if (this.drv?.car !== c) tag(at.x, at.y, 2.0, c.plate, 20);
    }
    if (this.drv) {
      this.drawCrowd(tags);
      return;
    }
    const mirror = this.fit ? performance.now() / 1000 * 1.2 : 0; // trying clothes on: turn slowly so you see yourself from every side
    r.draw(this.avatarMesh(avatarColor(this.world.you.id), 'stand', this.world.you.id), this.emoteMatrix(mat4Multiply(mat4Translation(x, y, bob), mat4RotationZ(yaw + mirror)), this.myEmoteIdx(), this.myEmote.t), { spec: 0.1 });
    this.drawCrowd(tags);
  }

  private renderLive(dt: number): void {
    const g = this.game;
    const r = g.renderer;
    const view = this.attended();
    if (view) {
      this.sync(view);
      if (view.mirror) view.director.update(view.mirror, dt);
    }
    const f = liveFrame(g.track);
    const m = this.ensureMeshes();
    const yaw = this.walker.yaw + f.heading;
    const here = liveToWorld(f, this.walker.x, this.walker.y);
    const ez = f.baseZ + this.walker.z;
    let eye: [number, number, number];
    let target: [number, number, number];
    if (this.state === 'menu') {
      const a = Date.now() / 6000;
      const c = liveToWorld(f, Math.sin(a) * 18, 14);
      eye = [c.x, c.y, f.baseZ + 6];
      const t = view?.mirror?.standings()[0];
      target = t ? [t.curr.x, t.curr.y, t.curr.z + 1] : [f.ox, f.oy, f.baseZ];
    } else {
      // Third person: behind and above the character; the track side (-y local) is where the action is.
      const back = 3.2;
      const sitting = this.pose !== 'stand';
      eye = [here.x - Math.cos(yaw) * back, here.y - Math.sin(yaw) * back, ez + (sitting ? 1.8 : 2.2)];
      target = [here.x + Math.cos(yaw) * 4, here.y + Math.sin(yaw) * 4, ez + 1.3];
    }
    g.beginView(eye, target, 62, 0.3);
    g.drawWorld(eye);
    const L = liveMatrix(f);
    r.draw(m.liveExtras, L, { doubleSided: true });
    if (this.state === 'live') {
      const bob = this.walker.moving ? Math.abs(Math.sin(this.walker.stride * 2.4)) * 0.05 : 0;
      const me = this.world.you.id;
      r.draw(this.avatarMesh(avatarColor(me), this.pose, me), this.emoteMatrix(mat4Multiply(mat4Translation(here.x, here.y, ez + (this.pose === 'stand' ? bob : 0)), mat4RotationZ(yaw)), this.myEmoteIdx(), this.myEmote.t), { spec: 0.1 });
      this.drawCrowd();
    }
  }

  private roomMeshes(): { shell: GpuMesh; ceiling: GpuMesh; furniture: GpuMesh } {
    const r = this.game.renderer;
    const plan = this.plan;
    const planKey = (this.visit ? `v:${this.visit.address}` : this.wallet.here.pid) + JSON.stringify(plan);
    if (!this.homeMeshes || this.homeMeshes.key !== planKey) {
      const hm = buildHomeShell(plan);
      this.homeMeshes = { key: planKey, shell: r.createMesh(hm.shell), ceiling: r.createMesh(hm.ceiling) };
      this.furnitureMesh = null;
    }
    const tvIsOn = this.tvOn;
    const key = JSON.stringify(this.items) + tvIsOn;
    if (!this.furnitureMesh || this.furnitureMesh.key !== key) {
      this.furnitureMesh = { key, mesh: r.createMesh(buildFurniture(this.items, tvIsOn)) };
    }
    return { shell: this.homeMeshes.shell, ceiling: this.homeMeshes.ceiling, furniture: this.furnitureMesh.mesh };
  }

  private renderHome(): void {
    const g = this.game;
    const r = g.renderer;
    const plan = this.plan;
    const W = plan.plotW;
    const D = plan.plotD;
    const m = this.roomMeshes();
    let eye: [number, number, number];
    let target: [number, number, number];
    let fov = 72;
    const editing = this.ui.editorOpen;
    if (editing) {
      eye = [W / 2, D / 2 - 0.01, Math.max(W, D) * 0.9];
      target = [W / 2, D / 2, 0];
      fov = 55;
    } else {
      const bob = this.walker.moving ? Math.sin(this.walker.stride * 2.4) * 0.03 : 0;
      const ez = this.pose === 'sit' ? this.walker.z + 1.2 : this.pose === 'lie' ? this.walker.z + 0.36 : EYE + bob;
      eye = [this.walker.x, this.walker.y, ez];
      target = [this.walker.x + Math.cos(this.walker.yaw), this.walker.y + Math.sin(this.walker.yaw), ez - (this.pose === 'lie' ? -0.12 : 0.35)];
    }
    g.beginView(eye, target, fov, 0.1);
    if (!editing) g.drawSky(eye); // the backyard has a sky; indoors the ceiling hides it
    const id = mat4Translation(0, 0, 0);
    r.draw(m.shell, id, { doubleSided: true });
    r.draw(m.furniture, id, { doubleSided: true, spec: 0.1 });
    if (!editing) {
      r.draw(m.ceiling, id, { doubleSided: true });
      this.drawCrowd();
    } else this.ui.setTags([]);
  }

  /** What a person is wearing: you (or the outfit you are trying on), or what the server says other people wear. */
  private lookFor(id: number): Look | null {
    if (id === this.world.you.id && this.state === 'job') {
      const u = uniformLook(this.jobs.currentJob, this.wallet.data.look ? this.wallet.look(id) : null, id);
      if (u) return u;
    }
    if (id === this.world.you.id) return this.fit ?? (this.wallet.data.look ? this.wallet.look(id) : null);
    const lk = this.world.crowd.find((p) => p.id === id)?.lk;
    if (!lk) return null;
    let l = this.lookCache.get(lk);
    if (l === undefined) {
      l = decodeLook(lk);
      if (this.lookCache.size > 400) this.lookCache.clear();
      this.lookCache.set(lk, l);
    }
    return l;
  }

  private avatarMesh(color: number, pose: Pose, id: number): GpuMesh {
    const look = this.lookFor(id);
    const key = look ? `L${encodeLook(look)}:${pose}` : `${color}:${pose}:${Math.abs(id) % 15}`;
    let m = this.avatarMeshes.get(key);
    if (!m) {
      m = this.game.renderer.createMesh(buildAvatar(color, pose, id, look ?? undefined));
      this.avatarMeshes.set(key, m);
    }
    return m;
  }

  /** Draw the other people in this place and put name tags above them. */
  private drawCrowd(extra: Array<{ x: number; y: number; text: string; near: number }> = []): void {
    const g = this.game;
    const r = g.renderer;
    const tags = extra;
    if (this.world.crowdPlace === this.desiredPlace()) {
      const f = this.state === 'live' ? liveFrame(g.track) : null;
      const cv = g.renderer.canvas;
      for (const p of this.world.crowd) {
        let wx = p.x;
        let wy = p.y;
        let wz = p.z;
        let yaw = p.yaw;
        if (f) {
          const w = liveToWorld(f, p.x, p.y);
          wx = w.x;
          wy = w.y;
          wz = f.baseZ + p.z;
          yaw = p.yaw + f.heading;
        }
        // Someone else's emote: start a timer when it first shows up in the crowd update.
        let et = 0;
        const em = p.em ?? 0;
        if (em) {
          const cur = this.crowdEmotes.get(p.id);
          if (!cur || cur.em !== em) this.crowdEmotes.set(p.id, { em, t: performance.now() });
          et = (performance.now() - (this.crowdEmotes.get(p.id)?.t ?? 0)) / 1000;
        } else this.crowdEmotes.delete(p.id);
        const cm = p.cv && this.state === 'town' ? this.otherCarMesh(p.cv) : null;
        if (cm) r.draw(cm, mat4Multiply(mat4Translation(wx, wy, 0), mat4RotationZ(yaw)), { spec: 0.4 });
        else r.draw(this.avatarMesh(avatarColor(p.id), p.pose, p.id), this.emoteMatrix(mat4Multiply(mat4Translation(wx, wy, wz), mat4RotationZ(yaw)), em, et), { spec: 0.1 });
        const lv = g.lastView;
        if (!lv || !cv) continue;
        const head = p.pose === 'stand' ? 2.0 : p.pose === 'sit' ? 1.65 : 0.75;
        const pt = projectPoint(lv.view, lv.proj, [wx, wy, wz + head], cv.clientWidth, cv.clientHeight);
        if (pt && pt.depth < 40) tags.push({ x: pt.x, y: pt.y, text: (emoteDef(em) ? `${EMOTE_EMOJI[emoteDef(em)!.id] ?? ''} ` : '') + p.name + (p.pose === 'sit' ? ' (sitting)' : p.pose === 'lie' ? ' (lying down)' : ''), near: pt.depth });
      }
    }
    this.ui.setTags(tags);
  }

  private pickFocus(view: ChannelView): Racer {
    const st = view.mirror!.standings();
    if (this.focusIndex >= 0 && this.focusIndex < st.length) return st[this.focusIndex];
    return view.director.current ?? st[0];
  }

  private renderBroadcast(dt: number): void {
    if (this.venue.active && this.venue.tv && this.tvChannelId === 'sports') {
      this.venue.update(dt);
      this.venue.render(dt);
      return;
    }
    if (this.tvChannelId === 'news') {
      this.renderNews();
      return;
    }
    if (this.tvChannelId === 'game') {
      this.game.beginView([0, 0, 5], [0, 10, 5], 50, 0.3);
      return;
    }
    const g = this.game;
    const tier = tvTier(this.tvTierNow);
    const isBc = this.tvChannelId === 'bc';
    const view = this.viewOf(this.tvChannelId || this.channelId);
    if (!view) {
      g.beginView([0, 0, 5], [0, 10, 5], 50, 0.3);
      return;
    }
    this.sync(view);
    const race = view.mirror!;
    const track = race.track;
    view.director.update(race, dt);
    // The auto-director channel is told which camera and car are best; other channels use the viewer's camera choice.
    let camKind: string = tier.channels[Math.min(this.viewIndex, tier.channels.length - 1)].camera;
    let focus = this.pickFocus(view);
    if (isBc && this.world.bc) {
      camKind = this.world.bc.cam;
      focus = race.racers[this.world.bc.focus] ?? focus;
    } else if (camKind === 'pit') {
      const pitting = race.standings().find((q) => q.plan.pitPhase !== 'none' && !q.retired);
      if (pitting && this.focusIndex < 0) focus = pitting;
    }
    const len = track.length;
    // Which shots may the director use? The auto-director channel is told by the server; the viewer's own channels force one.
    const mode: DirectorMode = camKind === 'main' || camKind === 'timing' ? 'free' : (camKind as ShotKind);
    const key = `${view.meta.id}:${view.meta.rn}`;
    if (this.tvKey2 !== key) {
      this.tvKey2 = key;
      this.tvDirector.reset();
      this.rig.cut();
    }
    const pose = lerpSnapshot(focus.prev, focus.curr, g.alpha);
    const car = { x: pose.x, y: pose.y, z: focus.prev.z + (focus.curr.z - focus.prev.z) * g.alpha, heading: pose.heading, s: focus.s };
    const shot = this.tvDirector.update(dt, { mode, focus: focus.id, s: focus.s, len });
    if (this.tvDirector.cut) this.rig.cut();
    this.rig.step(shotView(shot, car, track, performance.now() / 1000), dt);
    const eye = this.rig.eye;
    const target = this.rig.target;
    const fov = this.rig.fov;
    const near = this.rig.near;
    const uiKind: TvViewModel['kind'] = shot.kind === 'onboard' || shot.kind === 'nose' ? 'onboard' : shot.kind === 'heli' ? 'heli' : shot.kind === 'pit' ? 'pit' : shot.kind === 'telemetry' ? 'telemetry' : camKind === 'timing' ? 'timing' : 'main';
    g.beginView(eye, target, fov, near);
    g.drawWorld(eye);
    const lines = view.linesFor(tier.tier);
    const line = lines[lines.length - 1] ?? null;
    if (line && line.id !== this.lastLine) {
      this.lastLine = line.id;
      if (this.voice) this.speak(line.text, line.who);
    }
    const chans = this.tvChannelList();
    const vm: TvViewModel = {
      channelLabel: `CH ${Math.max(0, chans.indexOf(this.tvChannelId)) + 1}/${chans.length}  ${isBc ? 'BROADCAST · auto director' : view.meta.title}`,
      viewName: mode === 'free' ? `${tier.channels.find((c) => c.camera === camKind)?.name ?? 'WORLD FEED'} · ${SHOT_NAMES[shot.kind]}` : SHOT_NAMES[shot.kind],
      kind: uiKind,
      graphics: tier.graphics,
      crt: tier.crt,
      tierName: tier.name,
      focus,
      race,
      circuit: track.def.name,
      line,
      voice: this.voice,
    };
    this.ui.renderTv(vm, dt);
  }

  private newsMesh: { key: string; mesh: GpuMesh } | null = null;
  private newsT = 0;
  private newsFacts(): NewsFacts {
    const now = this.clockNow();
    const tick = tickAt(now);
    const movers = STOCKS.map((s) => ({ name: s.name, pct: ((stockPrice(s.id, tick) - stockPrice(s.id, tick - 40)) / stockPrice(s.id, tick - 40)) * 100 })).sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct)).slice(0, 3);
    const spots = restaurants().map((r) => ({ name: r.name, pct: occupancy(PLACE_ARCHES[r.arch], hourAt(now), dayAt(now)), open: canDeliver(r.bid, now), sit: PLACE_ARCHES[r.arch].flow === 'sitdown' })).filter((x) => x.open);
    spots.sort((a, b) => b.pct - a.pct);
    const races = this.world.list().slice(0, 1).map((v) => ({ title: v.meta.title, phase: v.mirror?.state === 'racing' ? 'Racing' : v.mirror?.state === 'finished' ? 'Finished' : 'On the grid' }));
    return { nowMs: now, movers, busiest: spots[0] ?? null, quietest: spots.length > 1 ? spots[spots.length - 1] : null, races, online: 1 + this.world.crowd.length };
  }

  /** The TV news channel: a studio with two anchors, a lower third and a ticker. What they say comes from what is happening in the world. */
  private renderNews(): void {
    const g = this.game;
    const r = g.renderer;
    this.newsT += 1 / 60;
    const facts = this.newsFacts();
    const air = onAir(facts, this.newsT);
    if (!this.newsMesh || this.newsMesh.key !== air.show.id) this.newsMesh = { key: air.show.id, mesh: r.createMesh(buildStudio(air.show.id)) };
    const push = Math.sin(this.newsT * 0.15) * 0.4;
    const eye: [number, number, number] = [0, -4.2 + push, 1.65];
    g.beginView(eye, [0, 2.5, 1.45], 52, 0.2);
    g.drawSky(eye);
    r.draw(this.newsMesh.mesh, mat4Translation(0, 0, 0), { doubleSided: true });
    ANCHOR_SPOTS.forEach((a, i) => {
      const talking = air.anchor === air.show.anchors[i] && Math.sin(this.newsT * 9) > -0.3;
      r.draw(this.avatarMesh(i ? 0xb04a6a : 0x3a5f9a, 'stand', 900 + i), mat4Multiply(mat4Translation(a.x, a.y, talking ? Math.abs(Math.sin(this.newsT * 9)) * 0.012 : 0), mat4RotationZ(a.yaw)), { spec: 0.1 });
    });
    this.ui.renderNews({ show: air.show.title, anchor: air.anchor, tag: air.story.tag, headline: air.story.headline, text: air.story.text, ticker: air.ticker, time: clockText(hourAt(facts.nowMs)), channel: `CH ${this.tvChannelList().indexOf('news') + 1}/${this.tvChannelList().length}  NEWS` });
  }

  private speak(text: string, who: string): void {
    try {
      const synth = window.speechSynthesis;
      if (!synth) return;
      const u = new SpeechSynthesisUtterance(text);
      u.pitch = who.startsWith('Maya') ? 1.3 : who.startsWith('Theo') ? 0.8 : 1;
      u.rate = 1.1;
      synth.cancel();
      synth.speak(u);
    } catch {
      /* speech is optional */
    }
  }

  /** Test hook: stand at a door in town (a building id, or `lot<N>` for a house lot). */
  /** (Tests) Put a new car in the garage list, parked at `at`; returns its id. */
  makeTestCar(model: string, color: number, at: { x: number; y: number; yaw: number }): string | null {
    const car = newCar(model, color, '', 1);
    car.park = at;
    return this.wallet.buyCar(car, 0) === null ? car.id : null;
  }
  /** (Tests) What the car you drive can do right now. */
  devPerf(): unknown {
    return this.drv ? { perf: carPerf(this.drv.car), v: this.drv.s.v, ui: this.ui.panelOpen } : null;
  }
  /** (Tests) Is a person unable to stand here? */
  townBlockedDbg(x: number, y: number): boolean {
    return townBlocked(x, y, 0.1);
  }
  /** (Tests) The cities this browser knows, with their district style. */
  devCities(): Array<{ id: string; tier: number; style: string }> {
    return CITIES.map((c) => ({ id: c.id, tier: c.tier, style: styleOf(c) }));
  }
  devGoto(id: string, back = 0): boolean {
    const q = BUILDINGS.find((b) => b.id === id);
    const lot = /^lot(\d+)$/.exec(id);
    const target = q ?? (lot ? LOTS[Number(lot[1])] : null);
    if (!target) return false;
    if (this.state !== 'town') this.openTown();
    const f = target.facing;
    const out = outYaw(f);
    // `back` metres out from the door, looking at the building
    this.walker.x = target.door.x + Math.cos(out) * back;
    this.walker.y = target.door.y + Math.sin(out) * back;
    if (back) this.walker.yaw = out + Math.PI;
    return true;
  }

  /** Debug/test hook. */
  debug() {
    const v = this.attended();
    return {
      state: this.state,
      job: this.state === 'job' ? { phase: this.jobs.phase, fork: this.jobs.snapshot() } : null,
      money: this.wallet.money,
      tvOn: this.tvOn,
      channel: this.tvChannelId,
      attended: this.channelId,
      phase: v?.ph,
      raceNo: v?.meta.rn,
      world: this.world.status,
      channels: this.world.list().map((c) => c.meta.id),
      walker: { x: this.walker.x, y: this.walker.y, yaw: this.walker.yaw },
      propertyId: this.wallet.data.here,
      props: this.wallet.data.props.length,
      rooms: this.plan.rooms.length,
      items: this.items.length,
      tvTier: this.tvTierNow,
      visiting: this.visit?.address ?? null,
      pose: this.pose,
      crowd: this.world.crowd.map((p) => ({ id: p.id, name: p.name, pose: p.pose })),
      place: this.world.place,
      tvShare: this.world.tvShare,
      prompt: this.prompt,
      arena: this.state === 'arena' ? { tier: this.arenaTier, phase: this.arena.buf.latest?.phase ?? null, fighters: this.arena.buf.latest?.fighters.length ?? 0, hp: this.arena.me(this.arena.buf.latest)?.hp ?? null, result: this.arena.result } : null,
      wheel: this.ui.wheelOpen,
      hunger: this.wallet.data.hunger,
      energy: this.wallet.data.energy,
      homeAddrs: this.world.homeAddrs,
      hasHome: this.wallet.hasHome,
      panel: this.ui.panelOpen ? this.ui.panelKind : null,
      npcs: this.npcs.people.length,
    };
  }
}


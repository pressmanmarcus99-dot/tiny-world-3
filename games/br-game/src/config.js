/* config.js - all tunable game data in one place (weapons, loot, storm, map layout, graphics) */
(function (G) {
  'use strict';
  var BR = G.BR = G.BR || {};
  var C = BR.C = {};

  C.VERSION = '0.1.0';
  C.WORLD = 1600;            // world is a WORLD x WORLD square, centred on (0,0)
  C.HALF = 800;
  C.ISLAND_R = 640;
  C.SEA_Y = 0;               // water surface
  C.FLOOR_Y = -1.4;          // walkable sea floor (players wade / swim here)
  C.TOTAL_COMBATANTS = 30;

  /* ---- Player physics ---- */
  C.P = {
    radius: 0.4, height: 1.8, crouchHeight: 1.25, slideHeight: 1.0,
    eye: 1.62, crouchEye: 1.1,
    walk: 5.8, sprint: 9.4, crouch: 2.9, swim: 3.0, aimWalk: 3.6,
    accel: 46, decel: 38, airAccel: 9, slideDecel: 5.5,
    jump: 8.2, gravity: 23, step: 0.55, maxSlope: 1.2,
    fallSafe: 14, fallDmg: 5.2,      // landing speed above fallSafe hurts
    slideSpeed: 12.5, slideMin: 4.2, slideTime: 1.1,
    glideSpeed: 21, glideSink: 8.5, freefallSink: 58, freefallDive: 78
  };

  /* ---- Rarity ---- */
  C.RARITY = [
    { name: 'Common',    color: '#b8bcc4', hex: 0xb8bcc4, dmg: 1.00, mag: 1.00 },
    { name: 'Uncommon',  color: '#5dd45d', hex: 0x5dd45d, dmg: 1.05, mag: 1.00 },
    { name: 'Rare',      color: '#4aa3ff', hex: 0x4aa3ff, dmg: 1.10, mag: 1.10 },
    { name: 'Epic',      color: '#c262ff', hex: 0xc262ff, dmg: 1.16, mag: 1.15 },
    { name: 'Legendary', color: '#ffb52e', hex: 0xffb52e, dmg: 1.22, mag: 1.20 }
  ];

  /* ---- Weapons ----
     falloff: [startDist, endDist, minMultiplier]; spreads in degrees; recoil in degrees.
     fireMode 'auto' | 'semi'. All guns are hitscan (with visual tracers). */
  C.WEAPONS = {
    ar: {
      name: 'Assault Rifle', ammo: 'medium', dmg: 30, rate: 5.5, mag: 30, reload: 2.4, range: 220,
      falloff: [70, 220, 0.62], spread: 1.1, adsMul: 0.45, moveSpread: 1.5, bloom: 0.22, maxBloom: 2.6,
      recoil: 0.62, recoilYaw: 0.3, pellets: 1, head: 2.0, mode: 'auto', equip: 0.45,
      tracer: 0xffe9a0, score: 100, vol: 1.0, sdm: 0.55
    },
    smg: {
      name: 'SMG', ammo: 'light', dmg: 17, rate: 11, mag: 32, reload: 2.0, range: 130,
      falloff: [25, 130, 0.45], spread: 1.7, adsMul: 0.55, moveSpread: 1.2, bloom: 0.14, maxBloom: 2.8,
      recoil: 0.38, recoilYaw: 0.35, pellets: 1, head: 1.8, mode: 'auto', equip: 0.3,
      tracer: 0xffd070, score: 80, vol: 0.8, sdm: 0.4
    },
    shotgun: {
      name: 'Pump Shotgun', ammo: 'shells', dmg: 11, rate: 1.05, mag: 5, reload: 4.2, range: 70,
      falloff: [9, 42, 0.12], spread: 5.2, adsMul: 0.8, moveSpread: 1.0, bloom: 0, maxBloom: 0,
      recoil: 5.5, recoilYaw: 0.4, pellets: 9, head: 1.6, mode: 'semi', equip: 0.5,
      tracer: 0xffb060, score: 90, vol: 1.3, sdm: 1.5
    },
    pistol: {
      name: 'Pistol', ammo: 'light', dmg: 25, rate: 6.5, mag: 16, reload: 1.6, range: 150,
      falloff: [40, 150, 0.55], spread: 0.9, adsMul: 0.5, moveSpread: 1.3, bloom: 0.35, maxBloom: 2.2,
      recoil: 1.0, recoilYaw: 0.25, pellets: 1, head: 2.0, mode: 'semi', equip: 0.25,
      tracer: 0xfff0b0, score: 40, vol: 0.7, sdm: 0.45
    },
    sniper: {
      name: 'Sniper Rifle', ammo: 'heavy', dmg: 96, rate: 0.75, mag: 4, reload: 3.1, range: 900,
      falloff: [900, 900, 1], spread: 2.4, adsMul: 0.0, moveSpread: 2.5, bloom: 0, maxBloom: 0,
      recoil: 3.6, recoilYaw: 0.2, pellets: 1, head: 2.4, mode: 'semi', equip: 0.6,
      tracer: 0xa0e0ff, score: 85, vol: 1.6, scope: true, sdm: 1.6
    }
  };
  C.WEAPON_ORDER = ['ar', 'smg', 'shotgun', 'pistol', 'sniper'];
  C.PICKAXE = { name: 'Pickaxe', dmg: 20, structDmg: 50, rate: 1.7, reach: 2.6 };

  C.AMMO = {
    light:  { name: 'Light Ammo',  cap: 220, color: '#ffbf4d', pickup: [24, 40] },
    medium: { name: 'Medium Ammo', cap: 200, color: '#6fd36f', pickup: [24, 36] },
    heavy:  { name: 'Heavy Ammo',  cap: 40,  color: '#e55454', pickup: [4, 8] },
    shells: { name: 'Shells',      cap: 60,  color: '#ff8a3d', pickup: [6, 10] }
  };

  /* Consumables: hp/sh = amount restored; maxHp/maxSh = cap it can heal up to; time = use duration */
  C.CONSUMABLES = {
    bandage: { name: 'Bandage',      key: 6, hp: 15, maxHp: 75,  sh: 0,  maxSh: 0,   time: 3.5, stack: 15, color: '#ffffff' },
    medkit:  { name: 'Med Kit',      key: 7, hp: 100, maxHp: 100, sh: 0, maxSh: 0,   time: 7.0, stack: 3,  color: '#ff4d4d' },
    mini:    { name: 'Mini Shield',  key: 8, hp: 0, maxHp: 0,    sh: 25, maxSh: 50,  time: 2.5, stack: 6,  color: '#59b7ff' },
    big:     { name: 'Shield Potion', key: 9, hp: 0, maxHp: 0,   sh: 50, maxSh: 100, time: 5.0, stack: 3,  color: '#3a6bff' },
    // ---- mobility items ----
    dash:    { name: 'Dash Drink',   mob: 'dash',    hp: 0, maxHp: 0, sh: 0, maxSh: 0, time: 1.2, stack: 6, charges: 6, color: '#ffd23f', dur: 25, desc: 'Multi-use bottle: each sip gives +35% speed for 25s (sips stack up to 2x). 6 charges' },
    moon:    { name: 'Moon Potion',  mob: 'moon',    hp: 0, maxHp: 0, sh: 0, maxSh: 0, time: 1.2, stack: 5, charges: 5, color: '#b48cff', dur: 20, desc: 'Multi-use flask: each dose gives low gravity, big jumps and no fall damage for 20s (doses stack up to 2x). 5 charges' },
    pad:     { name: 'Launch Pad',   mob: 'pad',     hp: 0, maxHp: 0, sh: 0, maxSh: 0, time: 0,   stack: 8, charges: 8, color: '#3ddc97', desc: 'Place a pad: step on it to be launched skyward. 8 pads per pickup' },
    webs:     { name: 'Web Gloves',      mob: 'webs',     power: 1, hp: 0, maxHp: 0, sh: 0, maxSh: 0, time: 0, stack: 40, charges: 30, color: '#b9a4ff', desc: 'Select to wield. On the ground LMB zips you up to the nearest high point; in the air LMB swings; hold RMB in a fall to web-glide with no landing damage. 30 charges' },
    gauntlet: { name: 'Despot Gauntlet', mob: 'gauntlet', power: 1, hp: 0, maxHp: 0, sh: 0, maxSh: 0, time: 0, stack: 24, charges: 24, color: '#66ff99', desc: 'Select to wield. LMB doom bolt, RMB ward (2 charges), F quake (4 charges). 24 charges' },
    rig:      { name: 'Aegis Rig',       mob: 'rig',      hp: 0, maxHp: 0, sh: 0, maxSh: 0, time: 2.5, stack: 1, charges: 1, color: '#57e6ff', desc: 'Wear it: 200 armour, jetpack (hold Space in the air) and an F repulsor blast. Lasts until the armour breaks' },
    grapple: { name: 'Grapple Hook', mob: 'grapple', hp: 0, maxHp: 0, sh: 0, maxSh: 0, time: 0,   stack: 10, charges: 10, color: '#ff7a59', desc: 'Fire at a surface and pull yourself there. 10 charges per pickup' }
  };
  C.CONSUMABLE_ORDER = ['bandage', 'medkit', 'mini', 'big', 'dash', 'moon', 'pad', 'grapple', 'webs', 'gauntlet', 'rig'];
  C.MOBILITY = { dashMul: 1.35, moonGrav: 0.38, moonJump: 1.3, padLaunch: 26, padLife: 120, padCooldown: 0.8, hookRange: 70, hookSpeed: 34, hookMaxT: 2.2 };

  /* Loot tables. Rarity weights [common, uncommon, rare, epic, legendary] by POI tier. */
  C.RARITY_WEIGHTS = {
    0: [78, 18, 4, 0, 0],
    1: [58, 28, 11, 3, 0],
    2: [38, 32, 20, 8, 2],
    3: [20, 30, 30, 15, 5]
  };
  C.CHEST_RARITY_BONUS = 1;   // chests roll one tier higher
  C.WEAPON_WEIGHTS = { ar: 28, smg: 22, shotgun: 20, pistol: 12, sniper: 8 };
  C.FLOOR_KIND_WEIGHTS = { weapon: 32, ammo: 26, bandage: 11, medkit: 4, mini: 12, big: 7, dash: 3, moon: 2, pad: 3, grapple: 2, webs: 3 };

  /* ---- Storm ---- phases: wait (zone fixed, next zone shown), then shrink. radius is target radius. */
  C.STORM = {
    startRadius: 780,
    firstDelay: 95,
    phases: [
      { wait: 0,  shrink: 70, radius: 470, dps: 1 },
      { wait: 55, shrink: 55, radius: 310, dps: 2 },
      { wait: 45, shrink: 45, radius: 195, dps: 4 },
      { wait: 35, shrink: 35, radius: 110, dps: 7 },
      { wait: 28, shrink: 28, radius: 55,  dps: 10 },
      { wait: 20, shrink: 22, radius: 22,  dps: 14 },
      { wait: 14, shrink: 18, radius: 3,   dps: 20 }
    ]
  };

  /* ---- Match flow ---- */
  C.MATCH = {
    stagingTime: 14, busAlt: 285, busSpeed: 62, stagingR: 46, glideDeployAlt: 60
  };

  /* ---- Graphics presets ---- */
  C.GFX = {
    low:    { name: 'Low',    scale: 0.7,  shadows: false, shadowRes: 0,    view: 380, treeDensity: 0.55, terrainStep: 4, splat: 1024, fx: 0.5, aa: false },
    medium: { name: 'Medium', scale: 0.9,  shadows: true,  shadowRes: 1024, view: 600, treeDensity: 0.8,  terrainStep: 3, splat: 1024, fx: 0.8, aa: false },
    high:   { name: 'High',   scale: 1.0,  shadows: true,  shadowRes: 2048, view: 900, treeDensity: 1.0,  terrainStep: 2, splat: 2048, fx: 1.0, aa: true }
  };

  /* ---- Map layout (world coords: x east, z south, y up). Map "up" on screen is -z (north). ---- */
  C.POIS = [
    { id: 'metro',  name: 'Metro Heights',    x: 0,    z: 20,   r: 128, pad: 104, kind: 'city',       tier: 3 },
    { id: 'grove',  name: 'Pleasant Grove',   x: -340, z: -225, r: 118, pad: 96,  kind: 'suburb',     tier: 2 },
    { id: 'harbor', name: 'Salt Harbor',      x: 440,  z: 320,  r: 112, pad: 88,  kind: 'docks',      tier: 2 },
    { id: 'peak',   name: 'Frost Peak Lodge', x: -110, z: -430, r: 64,  pad: 26,  kind: 'lodge',      tier: 3, auto: true },
    { id: 'depot',  name: 'Dusty Depot',      x: -430, z: 290,  r: 106, pad: 86,  kind: 'industrial', tier: 2 },
    { id: 'farms',  name: 'Greenfield Farms', x: 300,  z: -250, r: 142, pad: 108, kind: 'farm',       tier: 1 },
    { id: 'lake',   name: 'Lazy Lake',        x: -20,  z: 345,  r: 118, pad: 100, kind: 'lake',       tier: 1 },
    { id: 'fort',   name: 'Fort Crag',        x: 235,  z: -480, r: 74,  pad: 58,  kind: 'fort',       tier: 3 },
    { id: 'hollow', name: 'Pine Hollow',      x: -560, z: -20,  r: 96,  pad: 70,  kind: 'cabins',     tier: 1 },
    { id: 'shores', name: 'Sunny Shores',     x: 555,  z: 10,   r: 94,  pad: 74,  kind: 'resort',     tier: 2 }
  ];
  C.PEAKS = [
    { x: -110, z: -430, h: 62, s: 82 },
    { x: 110,  z: -540, h: 40, s: 70 },
    { x: -300, z: -380, h: 34, s: 62 },
    { x: -215, z: -500, h: 36, s: 55 },
    { x: 235,  z: -480, h: 20, s: 60 },
    { x: 470,  z: -30,  h: 20, s: 70 },
    { x: -250, z: 60,   h: 18, s: 85 },
    { x: 170,  z: 170,  h: 16, s: 80 }
  ];
  C.ROADS = [
    ['metro', 'grove'], ['metro', 'harbor'], ['metro', 'depot'], ['metro', 'lake'], ['metro', 'farms'],
    ['metro', 'shores'], ['grove', 'hollow'], ['farms', 'fort'], ['depot', 'hollow'], ['harbor', 'shores'],
    ['grove', 'peak'], ['lake', 'depot']
  ];

  C.BOT_NAMES_A = ['Neon', 'Turbo', 'Shadow', 'Pixel', 'Crimson', 'Frosty', 'Rogue', 'Cosmic', 'Toxic', 'Swift',
    'Iron', 'Lucky', 'Storm', 'Mystic', 'Rapid', 'Silent', 'Atomic', 'Golden', 'Hyper', 'Sneaky',
    'Vortex', 'Blazing', 'Cyber', 'Savage', 'Arctic', 'Dizzy', 'Jolly', 'Phantom', 'Ruby', 'Zen'];
  C.BOT_NAMES_B = ['Llama', 'Viper', 'Falcon', 'Wolf', 'Panda', 'Raider', 'Ninja', 'Gecko', 'Badger', 'Pilot',
    'Hunter', 'Cobra', 'Otter', 'Tiger', 'Knight', 'Comet', 'Bandit', 'Lynx', 'Yeti', 'Drifter',
    'Rocket', 'Biscuit', 'Walrus', 'Shark', 'Moose', 'Fox', 'Raven', 'Mantis', 'Pepper', 'Tank'];
})(typeof globalThis !== 'undefined' ? globalThis : window);

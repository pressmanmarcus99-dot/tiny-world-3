/* net.js - multiplayer wire format shared by the server (encode) and the browser client (decode).
   Pure data: no sockets here. See mp_server.js (authoritative simulation) and netclient.js (browser mirror). */
(function (G) {
  'use strict';
  var BR = G.BR, C = BR.C;
  var STATES = ['staging', 'bus', 'freefall', 'glide', 'ground', 'dead'];
  var F_ALIVE = 1, F_CROUCH = 2, F_SLIDE = 4, F_BUILD = 8, F_GROUND = 16, F_SPRINT = 32, F_SCOPED = 64, F_GLIDE = 128, F_ADS = 256;
  function r2(v) { return Math.round(v * 100) / 100; }
  function r1(v) { return Math.round(v * 10) / 10; }

  var Net = BR.Net = { STATES: STATES, PROTOCOL: 2, TICK_HZ: 60, SNAP_EVERY: 2, MAX_HUMANS: 16 };

  /* ---- fighters (everyone): compact array ---- */
  Net.packFighter = function (f) {
    var it = f.inv.current(), fl = 0;
    if (f.alive) fl |= F_ALIVE; if (f.crouching) fl |= F_CROUCH; if (f.sliding) fl |= F_SLIDE; if (f.buildMode) fl |= F_BUILD;
    if (f.onGround) fl |= F_GROUND; if (f.sprinting) fl |= F_SPRINT; if (f.scoped) fl |= F_SCOPED; if (f.glideOpen) fl |= F_GLIDE; if (f.input.ads) fl |= F_ADS;
    return [f.id, r2(f.x), r2(f.y), r2(f.z), r2(f.yaw), STATES.indexOf(f.state), fl, r1(f.vx), r1(f.vz), r2(f.speedXZ),
      it ? C.WEAPON_ORDER.indexOf(it.wtype) : -1, it ? it.rarity : 0, r2(f.input.aimPitch), r2(f.reloadT), r2(f.reloadTotal), r2(f.swingT), r2(f.deathTime), Math.ceil(f.health),
      f.hook ? [r1(f.hook.x), r1(f.hook.y), r1(f.hook.z)] : 0, r2(f.eyeY - f.y), r1(f.vy)];
  };
  Net.unpackFighter = function (f, a, withPos) {
    var fl = a[6];
    f.state = STATES[a[5]] || 'ground';
    f.alive = !!(fl & F_ALIVE); f.crouching = !!(fl & F_CROUCH); f.sliding = !!(fl & F_SLIDE); f.buildMode = !!(fl & F_BUILD);
    f.onGround = !!(fl & F_GROUND); f.sprinting = !!(fl & F_SPRINT); f.scoped = !!(fl & F_SCOPED); f.glideOpen = !!(fl & F_GLIDE);
    f.vx = a[7]; f.vz = a[8]; f.speedXZ = a[9];
    if (!f.isSelf) { f.input.aimPitch = a[12]; f.input.ads = !!(fl & F_ADS); }
    f.reloadT = a[13]; f.reloadTotal = a[14]; f.swingT = a[15]; f.deathTime = a[16]; f.health = a[17];
    f.hook = a[18] ? { x: a[18][0], y: a[18][1], z: a[18][2] } : null;
    f.eyeOff = a[19]; f.vy = a[20];
    if (!f.isSelf) {
      f.inv.slots = [a[10] >= 0 ? { kind: 'weapon', wtype: C.WEAPON_ORDER[a[10]], rarity: a[11], mag: 0 } : null, null, null, null, null, null, null, null, null];
      f.inv.cur = a[10] >= 0 ? 0 : -1;
    }
  };

  /* ---- the receiving player's private state ---- */
  Net.packSelf = function (f) {
    var inv = f.inv;
    return {
      hp: f.health, sh: f.shield, k: f.kills, fy: r2(f.floorY), dash: r1(f.dashT), moon: r1(f.moonT), mats: f.mats,
      bm: f.buildMode ? 1 : 0, bp: f.buildPiece, bmat: f.buildMat, ey: r2(f.eyeY - f.y),
      us: f.using ? { kind: f.using.kind, t: r2(f.using.t), dur: f.using.dur } : null, pl: f.placement,
      wt: f.waiting ? 1 : 0, ot: f.out ? 1 : 0, rb: r2(f.rebootT), cc: f.cards.map(function (c) { return [c.victim, c.name, r1(c.expires)]; }),
      inv: { slots: inv.slots, cur: inv.cur, ammo: inv.ammo, cons: inv.cons }, rt: r2(f.reloadT), rtt: r2(f.reloadTotal), hc: r1(f.hookCd),
      pw: f.power || '', wy: f.worthy ? 1 : 0, hm: f.hammer ? 1 : 0, ht: r2(f.hammerT), rg: f.rig ? [Math.round(f.rig.hp), f.rig.max, Math.round(f.rig.fuel)] : 0, pcd: [r1(f.pcd.l), r1(f.pcd.r), r1(f.pcd.f)], wd: r1(f.ward), sw: f.swing ? 1 : 0, sl: f.slide ? 1 : 0
    };
  };
  Net.unpackSelf = function (f, m) {
    f.health = m.hp; f.shield = m.sh; f.kills = m.k; f.floorY = m.fy; f.dashT = m.dash; f.moonT = m.moon; f.mats = m.mats;
    f.waiting = !!m.wt; f.out = !!m.ot; f.rebootT = m.rb || 0; f.cards = (m.cc || []).map(function (c) { return { victim: c[0], name: c[1], expires: c[2] }; });
    f.buildMode = !!m.bm; f.buildPiece = m.bp; f.buildMat = m.bmat; f.using = m.us; f.placement = m.pl; f.hookCd = m.hc;
    var inv = f.inv, prevCur = inv.cur;
    inv.slots = m.inv.slots; inv.cur = m.inv.cur; inv.ammo = m.inv.ammo; inv.cons = m.inv.cons;
    f.reloadT = m.rt; f.reloadTotal = m.rtt;
    if (prevCur !== inv.cur) f.equipT = 0.25;
    f.power = m.pw || null; f.worthy = !!m.wy; f.hammer = !!m.hm; f.hammerT = m.ht || 0; f.rig = m.rg ? { hp: m.rg[0], max: m.rg[1], fuel: m.rg[2] } : null; if (m.pcd) f.pcd = { l: m.pcd[0], r: m.pcd[1], f: m.pcd[2] }; f.ward = m.wd || 0; f.swing = m.sw ? (f.swing || { t: 0 }) : null; f.slide = m.sl ? (f.slide || { t: 0 }) : null;
  };

  /* ---- events: drop object references, keep primitives ---- */
  Net.cleanEvent = function (e) {
    var o = {};
    for (var k in e) { var v = e[k], t = typeof v; if (t === 'number' || t === 'string' || t === 'boolean') o[k] = v; }
    return o;
  };

  /* loot items / chests hold references to buildings (bots use them); the client only needs plain fields */
  Net.cleanItem = Net.cleanEvent;
  Net.packStorm = function (st) {
    var o = {};
    for (var k in st) { var t = typeof st[k]; if (t === 'number' || t === 'string' || t === 'boolean') o[k] = st[k]; }
    return o;
  };

  /* what the client needs to rebuild the match scene */
  Net.packStart = function (game, humanIdx) {
    var fs = [], i;
    for (i = 0; i < game.fighters.length; i++) { var f = game.fighters[i]; fs.push({ id: f.id, name: f.name, color: f.color, human: !!f.human, team: f.team }); }
    var chests = game.loot.chests, items = game.loot.items;
    return {
      t: 'start', you: humanIdx, size: game.teamSize, fighters: fs, bus: game.bus, plat: game.world.col.platform, stageProps: game.stageProps, stageId: game.stageId, stagePos: game.stagePos,
      loot: { items: items.map(Net.cleanItem), chests: chests.map(Net.cleanItem) }, state: game.state, stagingT: game.stagingT, tm: game.time
    };
  };

  /* ---- input: client -> server ---- */
  var EDGE_DEFAULTS = { jumpPressed: false, firePressed: false, reload: false, select: -9, cycle: 0, use: null, cancel: false, buildToggle: false, matCycle: 0 };
  Net.EDGE_DEFAULTS = EDGE_DEFAULTS;
  Net.packInput = function (inp, acc) {
    return {
      t: 'in', mx: r2(inp.mx), mz: r2(inp.mz), fw: inp.fwd, st: inp.strafe, sp: inp.sprint ? 1 : 0, cr: inp.crouch ? 1 : 0, jp: inp.jump ? 1 : 0, fi: inp.fire ? 1 : 0, ads: inp.ads ? 1 : 0,
      ay: r2(inp.aimYaw * 1) , ap: r2(inp.aimPitch), ox: r2(inp.ox), oy: r2(inp.oy), oz: r2(inp.oz),
      e: { j: acc.jumpPressed ? 1 : 0, f: acc.firePressed ? 1 : 0, r: acc.reload ? 1 : 0, s: acc.select, c: acc.cycle, u: acc.use, x: acc.cancel ? 1 : 0, b: acc.buildToggle ? 1 : 0, m: acc.matCycle, a: acc.ability ? 1 : 0 }
    };
  };
  Net.applyInput = function (f, m) {
    var inp = f.input, e = m.e || {};
    inp.mx = +m.mx || 0; inp.mz = +m.mz || 0; inp.fwd = +m.fw || 0; inp.strafe = +m.st || 0;
    inp.sprint = !!m.sp; inp.crouch = !!m.cr; inp.jump = !!m.jp; inp.fire = !!m.fi; inp.ads = !!m.ads;
    inp.aimYaw = +m.ay || 0; inp.aimPitch = Math.max(-1.45, Math.min(1.45, +m.ap || 0));
    inp.ox = +m.ox || 0; inp.oy = +m.oy || 0; inp.oz = +m.oz || 0;
    if (e.j) inp.jumpPressed = true; if (e.f) inp.firePressed = true; if (e.r) inp.reload = true; if (e.x) inp.cancel = true; if (e.b) inp.buildToggle = true; if (e.a) inp.ability = true;
    if (typeof e.s === 'number' && e.s !== -9) inp.select = e.s;
    if (e.c) inp.cycle = e.c; if (e.m) inp.matCycle = e.m; if (typeof e.u === 'string') inp.use = e.u;
  };
  BR.Net.r2 = r2; BR.Net.r1 = r1;
})(typeof globalThis !== 'undefined' ? globalThis : window);

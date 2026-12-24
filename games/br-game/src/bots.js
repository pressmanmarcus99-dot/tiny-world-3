/* bots.js - AI for the 29 opponents (and the optional autopilot used by headless tests).
   Bots drive a Fighter through fighter.input only. They loot, fight, take cover, heal and rotate with the storm.
   Heavy decisions happen in think() (every ~0.3s, staggered); act() is cheap and runs every update. */
(function (G) {
  'use strict';
  var BR = G.BR, U = BR.U, C = BR.C, P = C.P, Inv = BR.Inventory;
  var DEG = Math.PI / 180;

  var ARCHETYPES = [
    { id: 'rusher',   aggr: 0.92, caution: 0.15, greed: 0.45, camp: 0.05, hunt: 0.9, range: [7, 20],  pref: { shotgun: 14, smg: 10, ar: 4, pistol: 0, sniper: -10 }, drop: 'hot' },
    { id: 'sniper',   aggr: 0.45, caution: 0.75, greed: 0.6,  camp: 0.55, hunt: 0.25, range: [60, 140], pref: { sniper: 28, ar: 8, smg: -6, pistol: -10, shotgun: -14 }, drop: 'remote' },
    { id: 'looter',   aggr: 0.3,  caution: 0.55, greed: 1.0,  camp: 0.2, hunt: 0.2, range: [20, 50],  pref: { ar: 6, smg: 2, shotgun: 2, pistol: 0, sniper: 4 }, drop: 'rich' },
    { id: 'balanced', aggr: 0.6,  caution: 0.45, greed: 0.65, camp: 0.25, hunt: 0.5, range: [20, 45],  pref: { ar: 8, smg: 3, shotgun: 3, pistol: -2, sniper: 0 }, drop: 'any' },
    { id: 'survivor', aggr: 0.35, caution: 0.92, greed: 0.5,  camp: 0.45, hunt: 0.15, range: [25, 55], pref: { ar: 8, sniper: 4, smg: 0, shotgun: -4, pistol: -6 }, drop: 'remote' },
    { id: 'hunter',   aggr: 0.78, caution: 0.35, greed: 0.5,  camp: 0.1, hunt: 1.0, range: [14, 40],  pref: { ar: 10, smg: 6, shotgun: 4, pistol: -2, sniper: 2 }, drop: 'any' }
  ];

  function Bot(f, arch, skill, diff) {
    this.f = f;
    this.diff = diff === undefined ? 0.4 : diff;          // hidden lobby difficulty 0..1 (see skill.js)
    this.a = arch;
    this.skill = skill;
    this.mode = 'idle';
    this.path = null; this.pathI = 0;
    this.goal = null;
    this.target = null; this.lastSeen = null; this.seenT = -99; this.reactT = 0;
    this.thinkT = BR.rng.range(0, 0.4);
    this.strafeDir = BR.rng.chance(0.5) ? 1 : -1; this.strafeT = 0;
    this.errYaw = 0; this.errPitch = 0; this.errT = 0; this.tErrYaw = 0; this.tErrPitch = 0;
    this.burstT = 0; this.pauseT = 0; this.clickT = 0;
    this.stuckT = 0; this.chk = [f.x, f.z]; this.chkT = 0; this.unstick = 0; this.unstickAng = 0; this.stuckCount = 0;
    this.openT = 0; this.chestTarget = null; this.itemTarget = null;
    this.cover = null; this.coverT = 0;
    this.investigate = null;
    this.dropTarget = null; this.jumpS = 0.5;
    this.rally = null; this.rallyPhase = -1;
    this.stagingGoal = null; this.stagingT = 0;
    this.wanderGoal = null; this.wanderT = 0;
    this.hearT = -99; this.alertT = -99;
    this.badGoals = [];
    this.headBias = U.sat((skill - 0.55) * 0.9);
    this.turnRate = (160 + 520 * skill) * DEG;
    this.heading = 0;
    this.wantAds = false;
    this.sightRange = 85 + skill * 60 + (arch.id === 'sniper' ? 80 : 0);
  }

  /* ------------------------------------------------------------------ factory */
  Bot.create = function (f, index, count, diff) {
    var rng = BR.rng;
    if (diff === undefined) diff = 0.4;
    // skill distribution: a few easy, mostly average, some strong
    var r = (index + 0.5) / count, skill;
    if (r < 0.25) skill = rng.range(0.12, 0.3);
    else if (r < 0.65) skill = rng.range(0.3, 0.55);
    else if (r < 0.92) skill = rng.range(0.55, 0.78);
    else skill = rng.range(0.8, 0.92);
    // hidden difficulty: 0 = clumsy (about half as good as the old average bot), 0.4 ~ the original tuning, 1 = near-perfect
    skill = U.clamp(skill * (0.55 + 0.9 * diff) + 0.28 * diff * diff, 0.06, 0.985);
    var arch = ARCHETYPES[rng.int(0, ARCHETYPES.length - 1)];
    var b = new Bot(f, arch, skill, diff);
    f.ai = b;
    if (BR.BotBuild) BR.BotBuild.init(b);
    return b;
  };

  /* ------------------------------------------------------------------ helpers */
  Bot.prototype.eye = function () { return this.f.y + this.f.h * 0.88; };

  Bot.prototype.weaponScore = function (item, d, game) {
    var W = C.WEAPONS[item.wtype], f = this.f;
    var have = item.mag > 0 || f.inv.ammo[W.ammo] > 0;
    var s = Inv.score(item) + (this.a.pref[item.wtype] || 0);
    if (d !== undefined) {
      var t = item.wtype;
      if (d < 12) s *= (t === 'shotgun' ? 1.7 : t === 'smg' ? 1.35 : t === 'pistol' ? 0.9 : t === 'sniper' ? 0.35 : 1.0);
      else if (d < 40) s *= (t === 'shotgun' ? 0.35 : t === 'smg' ? 1.0 : t === 'ar' ? 1.2 : t === 'sniper' ? 0.7 : 0.75);
      else if (d < 80) s *= (t === 'shotgun' ? 0.08 : t === 'smg' ? 0.55 : t === 'ar' ? 1.2 : t === 'sniper' ? 1.2 : 0.4);
      else s *= (t === 'shotgun' ? 0.03 : t === 'smg' ? 0.3 : t === 'ar' ? 0.95 : t === 'sniper' ? 1.8 : 0.2);
    }
    return have ? s : s * 0.04;
  };

  Bot.prototype.chooseWeapon = function (d, game) {
    var f = this.f, inv = f.inv, best = -1, bs = -1;
    for (var i = 0; i < inv.slots.length; i++) {
      var it = inv.slots[i];
      if (!it || it.kind !== 'weapon') continue;
      var s = this.weaponScore(it, d, game);
      if (i === inv.cur) s *= 1.08;
      if (s > bs) { bs = s; best = i; }
    }
    if (best >= 0 && best !== inv.cur) f.input.select = best;
    return best;
  };

  Bot.prototype.hasUsableGun = function () {
    var inv = this.f.inv;
    for (var i = 0; i < inv.slots.length; i++) { var it = inv.slots[i]; if (it && it.kind === 'weapon' && (it.mag > 0 || inv.ammo[C.WEAPONS[it.wtype].ammo] > 0)) return true; }
    return false;
  };

  Bot.prototype.healthScore = function () { return this.f.health + this.f.shield * 0.8; };

  /* ------------------------------------------------------------------ drop planning */
  Bot.prototype.planDrop = function (game) {
    var rng = BR.rng, bus = game.bus, ts = game.world.landTargets, best = null, bs = -1;
    var reach = 340;
    for (var i = 0; i < ts.length; i++) {
      var t = ts[i];
      // perpendicular distance from the route
      var rx = t.x - bus.sx, rz = t.z - bus.sz;
      var along = rx * bus.dx + rz * bus.dz, perp = Math.abs(rx * -bus.dz + rz * bus.dx);
      if (along < 40 || along > bus.len - 40 || perp > reach) continue;
      var s = t.weight * 10;
      if (this.a.drop === 'hot') s *= (1 + t.tier * 0.8);
      else if (this.a.drop === 'remote') s *= (t.tier <= 1 ? 2.2 : 0.35);
      else if (this.a.drop === 'rich') s *= (1 + t.tier * 0.5);
      s *= 0.6 + rng.f() * 0.8;
      s *= 1 - perp / (reach * 1.4);
      if (s > bs) { bs = s; best = t; }
    }
    if (!best) {
      var a = rng.range(0.25, 0.75) * bus.len;
      best = { x: bus.sx + bus.dx * a + rng.range(-100, 100), z: bus.sz + bus.dz * a + rng.range(-100, 100) };
    }
    this.dropTarget = best;
    var rx2 = best.x - bus.sx, rz2 = best.z - bus.sz;
    var al = rx2 * bus.dx + rz2 * bus.dz, pp = Math.abs(rx2 * -bus.dz + rz2 * bus.dx);
    var jd = rng.range(170, 285);
    var off = Math.sqrt(Math.max(0, jd * jd - pp * pp));
    this.jumpS = U.clamp((al - off) / bus.len, 0.03, 0.97);
  };

  /* ------------------------------------------------------------------ main update */
  Bot.prototype.update = function (dt, game) {
    var f = this.f, inp = f.input;
    if (!f.alive) return;
    switch (f.state) {
      case 'staging': this.updateStaging(dt, game); return;
      case 'bus':
        if (game.bus.s >= this.jumpS) game.ejectFromBus(f);
        return;
      case 'freefall': case 'glide': this.updateAir(dt, game); return;
    }
    this.thinkT -= dt;
    if (this.thinkT <= 0) { this.think(game); this.thinkT = 0.2 + BR.rng.f() * 0.18; }
    this.act(dt, game);
    if (BR.BotBuild) BR.BotBuild.update(this, dt, game);
    f.aimMode = (this.mode === 'fight' && this.target) ? 1 : 0;
    this.updateStuck(dt, game);
  };

  Bot.prototype.updateStaging = function (dt, game) {
    var f = this.f, inp = f.input, pl = game.world.col.platform;
    this.stagingT -= dt;
    if (!this.stagingGoal || this.stagingT <= 0) {
      var a = BR.rng.f() * U.TAU, r = Math.sqrt(BR.rng.f()) * (pl.r - 4);
      this.stagingGoal = [pl.x + Math.cos(a) * r, pl.z + Math.sin(a) * r];
      this.stagingT = BR.rng.range(2, 6);
    }
    // not making progress (head-on against a tree / tent / crate)? pick a new goal and sidestep
    this.stagingChk = (this.stagingChk || 0) + dt;
    if (this.stagingChk > 0.7) {
      var mv = Math.abs(f.x - (this.stagingLX || 0)) + Math.abs(f.z - (this.stagingLZ || 0));
      if (mv < 0.5 && this.stagingGoal) { this.stagingT = 0; this.stagingSide = (BR.rng.chance(0.5) ? 1 : -1); inp.jumpPressed = true; }
      this.stagingLX = f.x; this.stagingLZ = f.z; this.stagingChk = 0;
    }
    var dx = this.stagingGoal[0] - f.x, dz = this.stagingGoal[1] - f.z, d = Math.sqrt(dx * dx + dz * dz);
    if (d > 1.5) { inp.mx = dx / d * 0.6; inp.mz = dz / d * 0.6; inp.aimYaw = Math.atan2(dx, dz); }
    else { inp.mx = 0; inp.mz = 0; if (BR.rng.chance(dt * 0.4)) inp.jumpPressed = true; }
  };

  Bot.prototype.updateAir = function (dt, game) {
    var f = this.f, inp = f.input, t = this.dropTarget;
    if (game.teamSize > 1 && !this.dropTeam) {          // squad bots land near a human teammate (once, in the air)
      this.dropTeam = 1;
      var tm = mates(game, f), hm = null, i;
      for (i = 0; i < tm.length; i++) if (tm[i].human && !tm[i].ai && tm[i].alive && (tm[i].state === 'freefall' || tm[i].state === 'glide' || tm[i].state === 'ground')) { hm = tm[i]; break; }
      if (hm && BR.rng.chance(0.85)) { t = this.dropTarget = { x: hm.x + BR.rng.range(-14, 14), z: hm.z + BR.rng.range(-14, 14) }; }
    }
    var dx = t.x - f.x, dz = t.z - f.z, d = Math.sqrt(dx * dx + dz * dz);
    var want = Math.atan2(dx, dz);
    inp.aimYaw = U.wrap(inp.aimYaw + U.wrap(want - inp.aimYaw) * Math.min(1, dt * 4));
    inp.strafe = 0;
    var alt = f.y - game.world.col.floorAt(f.x, f.z);
    if (f.state === 'freefall') {
      inp.fwd = d > 60 ? 1 : (d > 25 ? 0.3 : -0.5);
      if (alt < 230 && d < 90) inp.jumpPressed = true;    // deploy early when close to target
    } else {
      inp.fwd = d > 80 ? 1 : (d > 30 ? 0.2 : -1);
    }
  };

  /* ------------------------------------------------------------------ perception */
  Bot.prototype.hear = function (src, game) {
    if (!src || src === this.f) return;
    if (game.time - this.hearT < 0.8) return;
    this.hearT = game.time;
    var third = this.diff > 0.45 && game.aliveCount() <= 14 && this.healthScore() > 70 ? this.diff * 0.3 : 0;      // strong bots third-party other fights
    if (!this.target && BR.rng.chance(0.35 + this.a.aggr * 0.5 + third)) this.investigate = { x: src.x, z: src.z, t: game.time };
  };

  Bot.prototype.onDamaged = function (attacker, amount, game) {
    this.alertT = game.time;
    if (!attacker) return;
    if (!this.target || !this.target.alive || game.time - this.seenT > 1.5) {
      this.target = attacker;
      this.lastSeen = { x: attacker.x, z: attacker.z, t: game.time };
      this.seenT = game.time - 0.5;
      this.reactT = Math.max(this.reactT, 0.15 + (1 - this.skill) * 0.4);
    }
  };

  Bot.prototype.scan = function (game) {
    var f = this.f, col = game.world.col, fl = game.fighters, ex = f.x, ez = f.z;
    var cands = [], i, g, dx, dz, d2, maxD2 = this.sightRange * this.sightRange;
    for (i = 0; i < fl.length; i++) {
      g = fl[i];
      if (g === f || !g.alive || !g.hittable || (game.teamSize > 1 && g.team === f.team)) continue;
      dx = g.x - ex; dz = g.z - ez; d2 = dx * dx + dz * dz;
      if (d2 > maxD2) continue;
      if (d2 > 400) {   // outside 20m: field of view only
        var ang = Math.abs(U.wrap(Math.atan2(dx, dz) - f.yaw));
        if (ang > 1.9) continue;
      }
      cands.push({ g: g, d2: d2 });
    }
    if (!cands.length) return null;
    cands.sort(function (a, b) { return a.d2 - b.d2; });
    var ey = this.eye(), best = null;
    for (i = 0; i < cands.length && i < 4; i++) {
      g = cands[i].g;
      if (!col.blocked(ex, ey, ez, g.x, g.y + g.h * 0.6, g.z)) {
        // prefer the current target to avoid flip-flopping
        if (g === this.target) return g;
        if (!best) best = g;
      }
    }
    return best;
  };

  /* ------------------------------------------------------------------ decision making */
  Bot.prototype.setGoal = function (mode, x, z, path) {
    this.mode = mode;
    this.goal = { x: x, z: z };
    this.path = path || [[x, z]];
    this.pathI = 0;
  };

  Bot.prototype.needsRotate = function (game) {
    var f = this.f, st = game.storm;
    if (!st.active) return false;
    var edge = st.edgeDist(f.x, f.z);
    if (edge > -10) return true;                                 // outside or hugging the edge
    if (!st.insideNext(f.x, f.z, 12)) {
      if (st.mode === 'shrink') return true;
      var lead = 22 + 50 * (1 - this.a.greed) + this.a.caution * 25 + this.diff * 30;     // strong bots rotate early
      if (st.timer < lead) return true;
    }
    return false;
  };

  Bot.prototype.pickRally = function (game) {
    var st = game.storm, rng = BR.rng, world = game.world;
    var key = st.phase * 7 + (st.mode === 'shrink' ? 1 : 0) + Math.round(st.nr);
    if (this.rally && this.rallyKey === key) return this.rally;
    this.rallyKey = key;
    var best = null;
    for (var i = 0; i < 12; i++) {
      var a = rng.f() * U.TAU, r = Math.sqrt(rng.f()) * st.nr * (0.2 + 0.55 * (1 - this.a.camp * 0.4));
      var x = st.nx + Math.cos(a) * r, z = st.nz + Math.sin(a) * r;
      if (world.terrain.heightAt(x, z) < 0.5) continue;
      if (world.terrain.slopeAt(x, z) > 0.8) continue;
      best = [x, z];
      break;
    }
    if (!best) best = [st.nx, st.nz];
    // campers prefer a nearby building inside the next circle
    if (this.a.camp > 0.3 && rng.chance(0.6)) {
      var bs = null, bd = 1e9;
      for (i = 0; i < world.buildings.length; i++) {
        var b = world.buildings[i], d = U.dist2(b.cx, b.cz, best[0], best[1]);
        if (d < bd && d < 60 && U.dist2(b.cx, b.cz, st.nx, st.nz) < st.nr - 8) { bd = d; bs = b; }
      }
      if (bs) best = [bs.waypoints.mid[0], bs.waypoints.mid[1]];
    }
    this.rally = best;
    return best;
  };

  Bot.prototype.valueOf = function (it, game) {
    var f = this.f, inv = f.inv, a = this.a;
    if (it.kind === 'weapon') {
      var sc = Inv.score(it) + (a.pref[it.wtype] || 0);
      var W = C.WEAPONS[it.wtype];
      if (inv.firstEmpty() >= 0) {
        var v = 38 + sc / 4 + it.rarity * 7;
        if (inv.hasType(it.wtype)) { var dup = false; for (var i = 0; i < inv.slots.length; i++) if (inv.slots[i] && inv.slots[i].kind === 'weapon' && inv.slots[i].wtype === it.wtype && inv.slots[i].rarity >= it.rarity) dup = true; if (dup) v *= 0.3; }
        if (it.mag === 0 && inv.ammo[W.ammo] === 0) v *= 0.4;
        return v;
      }
      var w = inv.worstSlot(), ws = w >= 0 ? Inv.score(inv.slots[w]) + (a.pref[inv.slots[w].wtype] || 0) : 0;
      return sc > ws * 1.18 ? 24 + (sc - ws) / 5 : 0;
    }
    if (it.kind === 'ammo') {
      var need = false;
      for (var j = 0; j < inv.slots.length; j++) if (inv.slots[j] && inv.slots[j].kind === 'weapon' && C.WEAPONS[inv.slots[j].wtype].ammo === it.atype) need = true;
      if (!need) return inv.count() === 0 ? 4 : 0;
      var have = inv.ammo[it.atype], cap = C.AMMO[it.atype].cap;
      if (have >= cap * 0.9) return 0;
      return have < 40 ? 30 : (have < 90 ? 16 : 6);
    }
    if (it.kind === 'cons') {
      var K = C.CONSUMABLES[it.ckind];
      if (K.mob || !inv.canTakeCons(it.ckind)) return 0;
      var base = { bandage: 18, medkit: 26, mini: 22, big: 30 }[it.ckind];
      return base * (0.7 + a.caution * 0.6) * (inv.cons[it.ckind] > 3 ? 0.4 : 1);
    }
    return 0;
  };

  Bot.prototype.findLoot = function (game, radius) {
    var f = this.f, self = this, world = game.world, loot = game.loot, best = null, bs = 0, now = game.time;
    var greedMul = 1 + this.a.greed * 0.5;
    loot.near(f.x, f.z, radius, function (it) {
      if (Math.abs(it.y - f.y) > 8 && !it.bld) return;
      if (it.claim && it.claim.by !== f.id && now - it.claim.t < 5) return;
      if (self.badGoals.indexOf(it.id) >= 0) return;
      var v = self.valueOf(it, game);
      if (v <= 0) return;
      var d = U.dist2(f.x, f.z, it.x, it.z);
      var s = v / (d + 28) * greedMul;
      if (s > bs) { bs = s; best = it; }
    });
    var free = f.inv.firstEmpty() >= 0;
    loot.nearChests(f.x, f.z, radius * 1.15, function (c) {
      if (c.claim && c.claim.by !== f.id && now - c.claim.t < 8) return;
      if (self.badGoals.indexOf(c.id) >= 0) return;
      var v = 40 + c.tier * 4;
      if (!free) v *= 0.5;
      var d = U.dist2(f.x, f.z, c.x, c.z);
      if (c.floor > 0) v *= 0.85;
      var s = v / (d + 28) * greedMul;
      if (s > bs) { bs = s; best = c; }
    });
    return best;
  };

  Bot.prototype.startLoot = function (game, t) {
    var f = this.f, world = game.world;
    var path;
    t.claim = { by: f.id, t: game.time };
    var bld = t.building || t.bld;
    if (bld) path = world.pathInto(bld, t.floor || 0, t.x, t.z, f.x, f.y, f.z);
    else path = [[t.x, t.z]];
    this.setGoal('loot', t.x, t.z, path);
    this.itemTarget = t;
    this.openT = 0;
  };

  Bot.prototype.needLoot = function (game) {
    var inv = this.f.inv, cnt = inv.count();
    var want = 2 + (this.a.greed > 0.7 ? 1 : 0) + (game.time - game.matchStart < 120 ? 0 : 0);
    if (!this.hasUsableGun()) return 2;
    if (cnt < want) return 1;
    // low on ammo
    var cur = inv.current();
    if (cur && inv.ammo[C.WEAPONS[cur.wtype].ammo] < 30 && cur.mag < 10) return 1;
    // low healing supplies early on
    if (inv.cons.bandage + inv.cons.medkit < 1 && this.a.caution > 0.4) return 0.6;
    return 0;
  };

  Bot.prototype.think = function (game) {
    var f = this.f, inv = f.inv, st = game.storm, now = game.time, rng = BR.rng;
    var vis = this.scan(game);
    if (vis) {
      if (vis !== this.target) { this.reactT = 0.2 + (1 - this.skill) * 0.7 + rng.f() * 0.2; this.errT = 0; }
      this.target = vis;
      this.lastSeen = { x: vis.x, z: vis.z, vx: vis.vx, vz: vis.vz, t: now };
      this.seenT = now;
    } else if (this.target && (!this.target.alive || !this.target.hittable || now - this.seenT > 6 + this.a.aggr * 6)) {
      this.target = null;
    }
    var seeing = vis && this.target === vis;
    var recent = this.target && now - this.seenT < 2.5;

    // finished heal / stale cover
    if (this.mode === 'cover' && now > this.coverT && !f.using) this.mode = 'idle';

    var rotate = this.needsRotate(game);
    var edge = st.active ? st.edgeDist(f.x, f.z) : -999;
    var inStorm = edge > 0;
    var power = this.healthScore();
    var lowHp = power < 55 + this.a.caution * 35;
    var critical = power < 38;

    // 1) combat
    if (this.target && (seeing || recent)) {
      var haveGun = this.hasUsableGun();
      var d = U.dist2(f.x, f.z, this.target.x, this.target.z);
      var tpower = this.target.health + this.target.shield * 0.8;
      var advantage = power / Math.max(30, tpower) + (this.a.aggr - 0.5) * 0.7 + (this.skill - 0.4) * 0.5;
      if (!haveGun) {
        // run: find a weapon or flee
        var lt = this.findLoot(game, 70);
        if (lt && d > 8) { this.startLoot(game, lt); this.mode = 'loot'; }
        else this.fleeFrom(this.target, game);
        return;
      }
      if (inStorm && edge > 12 && d > 14) { this.mode = 'rotate'; var rp = this.pickRally(game); this.setGoal('rotate', rp[0], rp[1]); return; }
      if (BR.BotBuild && BR.BotBuild.combat(this, game, this.target, d, { lowHp: lowHp, critical: critical, advantage: advantage })) return;
      if ((critical || (lowHp && advantage < 0.9)) && this.a.caution > 0.2 + (1 - this.skill) * 0.2 && d > 6) {
        this.takeCoverFrom(this.target, game);
        return;
      }
      if (advantage < 0.45 && d > 12 && this.a.aggr < 0.8) { this.fleeFrom(this.target, game); return; }
      this.mode = 'fight';
      this.chooseWeapon(d, game);
      // reload behind cover when empty with enemy at range
      var cur = inv.current();
      if (cur && cur.mag === 0 && inv.ammo[C.WEAPONS[cur.wtype].ammo] > 0 && d > 15 && !this.cover) this.takeCoverFrom(this.target, game);
      return;
    }

    if (BR.BotBuild && BR.BotBuild.idle(this, game, rotate)) return;

    // 2) storm
    if (rotate) {
      var r = this.pickRally(game);
      if (this.mode !== 'rotate' || !this.goal || Math.abs(this.goal.x - r[0]) > 1 || Math.abs(this.goal.z - r[1]) > 1) this.setGoal('rotate', r[0], r[1]);
      if (f.using && edge > 0) f.input.cancel = true;
      return;
    }

    // 3) heal
    if (!f.using && this.tryHeal(game, false)) { this.mode = 'heal'; return; }
    if (f.using) { this.mode = 'heal'; return; }

    // 3b) team play: reboot duty, fetching cards, sticking with teammates
    if (game.teamSize > 1 && this.teamThink(game)) return;

    // 4) opportunistic hunt in the late game / for aggressive bots
    var alive = game.aliveCount();
    var huntDrive = this.a.hunt * (alive <= 14 ? 1 : 0.35) * (this.hasUsableGun() ? 1 : 0) * (power > 70 ? 1 : 0.3) * (game.time - game.matchStart > 100 ? 1 : 0.3);
    if (this.investigate && now - this.investigate.t < 10) {
      if (this.mode !== 'investigate') this.setGoal('investigate', this.investigate.x, this.investigate.z);
      return;
    } else this.investigate = null;

    // 5) loot
    var need = this.needLoot(game);
    var radius = need >= 1 ? 140 : 40;
    if (need > 0 || rng.chance(0.5)) {
      var t = this.findLoot(game, radius);
      if (t) {
        if (this.mode !== 'loot' || this.itemTarget !== t) this.startLoot(game, t);
        return;
      }
    }
    if (this.mode === 'loot' && this.itemTarget && this.goalAlive()) return;

    // 6) hunt a known enemy
    if (rng.chance(huntDrive * 0.7)) {
      var h = this.nearestEnemy(game, 260);
      if (h) { this.setGoal('hunt', h.x, h.z); return; }
    }

    // 7) head toward the safe zone / wander
    if (st.active && st.phase >= 0) {
      var rr = this.pickRally(game);
      if (U.dist2(f.x, f.z, rr[0], rr[1]) > 35) { if (this.mode !== 'rotate') this.setGoal('rotate', rr[0], rr[1]); return; }
    }
    if (this.mode !== 'wander' || !this.goal || U.dist2(f.x, f.z, this.goal.x, this.goal.z) < 4) this.pickWander(game);
  };


  /* ------------------------------------------------------------------ team play (duos / trios / squads) */
  function mates(game, f) { var t = game.teams[f.team] || [], out = [], i; for (i = 0; i < t.length; i++) if (t[i] !== f) out.push(t[i]); return out; }

  /* a teammate got hurt: look toward whoever did it when it's close enough to help */
  Bot.prototype.allyHit = function (ally, attacker, game) {
    if (this.target && this.target.alive && game.time - this.seenT < 2) return;
    if (!attacker.alive || attacker.team === this.f.team) return;
    if (U.dist2(this.f.x, this.f.z, ally.x, ally.z) > 90) return;
    this.investigate = { x: attacker.x, z: attacker.z, t: game.time };
  };

  Bot.prototype.afterReboot = function (game) {
    this.mode = 'idle'; this.target = null; this.goal = null; this.path = null; this.cover = null; this.investigate = null;
    this.itemTarget = null; this.chestTarget = null; this.thinkT = 0.3;
    if (BR.BotBuild && BR.BotBuild.init) BR.BotBuild.init(this);
  };

  /* nearest Reboot Van that is (almost) ready */
  Bot.prototype.nearestVan = function (game) {
    var vans = game.world.vans || [], f = this.f, best = null, bd = 1e9, i, d;
    for (i = 0; i < vans.length; i++) {
      d = BR.Team.d2(f.x, f.z, vans[i].x, vans[i].z) + Math.max(0, vans[i].readyAt - game.time) * 60;
      if (d < bd) { bd = d; best = vans[i]; }
    }
    return best;
  };

  /* true when team duties took over this decision */
  Bot.prototype.teamThink = function (game) {
    var f = this.f, now = game.time, R = BR.Team, i, m, c;
    // carrying a card -> bring it to a van
    if (f.cards.length) {
      var van = this.nearestVan(game);
      if (van) {
        if (this.mode !== 'reboot') this.vanId = van.id;
        var v = null; for (i = 0; i < game.world.vans.length; i++) if (game.world.vans[i].id === this.vanId) v = game.world.vans[i];
        v = v || van;
        if (BR.Team.d2(f.x, f.z, v.x, v.z) > (R.VAN_RANGE - 1.5) * (R.VAN_RANGE - 1.5)) {
          if (this.mode !== 'reboot' || !this.goal || Math.abs(this.goal.x - v.x) > 6) this.setGoal('reboot', v.x + 2, v.z + 1);
        } else if (this.mode !== 'reboot') { this.mode = 'reboot'; this.goal = null; }
        return true;
      }
    }
    // a teammate's card is lying around: the closest bot teammate goes for it
    var cards = game.cards, best = null, bd = 1e9;
    for (i = 0; i < cards.length; i++) {
      c = cards[i]; if (c.team !== f.team || !game.cardValid(c)) continue;
      var d = R.d2(f.x, f.z, c.x, c.z);
      if (d > 260 * 260) continue;
      var mine = true, ms = mates(game, f);
      for (var k = 0; k < ms.length; k++) { m = ms[k]; if (m.alive && m.state === 'ground' && (m.ai || m.human) && R.d2(m.x, m.z, c.x, c.z) < d * 0.6 && m.ai) { mine = false; break; } }
      if (mine && d < bd) { bd = d; best = c; }
    }
    if (best) { if (this.mode !== 'fetch' || !this.goal || Math.abs(this.goal.x - best.x) > 1.5 || Math.abs(this.goal.z - best.z) > 1.5) this.setGoal('fetch', best.x, best.z); return true; }
    // stay with the squad: follow the closest human teammate (or the nearest friend) when drifting apart
    var ms2 = mates(game, f), anchor = null, ad = 1e9;
    for (i = 0; i < ms2.length; i++) {
      m = ms2[i]; if (!m.alive || m.state === 'staging') continue;
      var dd = R.d2(f.x, f.z, m.x, m.z) * (m.human && !m.ai ? 0.6 : 1);
      if (dd < ad) { ad = dd; anchor = m; }
    }
    if (anchor) {
      var dist = Math.sqrt(R.d2(f.x, f.z, anchor.x, anchor.z));
      var leash = 38 + this.a.greed * 30 + (anchor.human && !anchor.ai ? 0 : 55);
      if (dist > leash) { this.setGoal('follow', anchor.x + BR.rng.range(-6, 6), anchor.z + BR.rng.range(-6, 6)); return true; }
      // close enough: mostly stay near the teammate while they're busy; idle bots loiter instead of wandering off
      if (dist < leash * 0.6 && this.mode === 'follow') { this.mode = 'idle'; }
    }
    return false;
  };

  Bot.prototype.actReboot = function (dt, game) {
    // standing at the van: hold still while the reboot bar fills
    var f = this.f, inp = f.input;
    if (this.goal) { var done = this.followPath(game, 1, true, 1.5); this.faceMove(dt); if (done) this.goal = null; return; }
    inp.mx = inp.mz = 0; inp.fwd = inp.strafe = 0; this.faceMove(dt);
    if (!f.cards.length) this.mode = 'idle';
  };

  Bot.prototype.goalAlive = function () {
    var t = this.itemTarget;
    if (!t) return false;
    if (t.kind === 'chest' || t.opened !== undefined) return !t.opened;
    return t.alive;
  };

  Bot.prototype.nearestEnemy = function (game, r) {
    var f = this.f, best = null, bd = r * r, fl = game.fighters;
    for (var i = 0; i < fl.length; i++) {
      var g = fl[i];
      if (g === f || !g.alive || !g.hittable || (game.teamSize > 1 && g.team === f.team)) continue;
      var dx = g.x - f.x, dz = g.z - f.z, d2 = dx * dx + dz * dz;
      if (d2 < bd) { bd = d2; best = g; }
    }
    return best;
  };

  Bot.prototype.pickWander = function (game) {
    var f = this.f, rng = BR.rng, st = game.storm;
    for (var i = 0; i < 8; i++) {
      var a = rng.f() * U.TAU, d = rng.range(25, 90);
      var x = f.x + Math.cos(a) * d, z = f.z + Math.sin(a) * d;
      if (game.world.terrain.heightAt(x, z) < 0.8) continue;
      if (st.active && !st.isInside(x, z, 20)) continue;
      this.setGoal('wander', x, z);
      return;
    }
    this.mode = 'idle'; this.goal = null;
  };

  Bot.prototype.tryHeal = function (game, force) {
    var f = this.f, inv = f.inv, inp = f.input;
    if (f.using) return false;
    var hp = f.health, sh = f.shield;
    var kind = null;
    if (hp < 50 && inv.cons.medkit > 0) kind = 'medkit';
    else if (hp < 70 && inv.cons.bandage > 0) kind = 'bandage';
    else if (hp < 100 && hp >= 70 && this.a.caution > 0.6 && inv.cons.bandage > 2) kind = 'bandage';
    else if (sh < 45 && inv.cons.big > 0) kind = 'big';
    else if (sh < 50 && inv.cons.mini > 0) kind = 'mini';
    else if (sh < 100 && inv.cons.big > 0 && sh <= 50) kind = 'big';
    else if (hp < 100 && hp < 90 && inv.cons.bandage > 0 && this.a.caution > 0.3) kind = 'bandage';
    if (kind && f.canUse(kind)) { inp.use = kind; return true; }
    return false;
  };

  Bot.prototype.fleeFrom = function (enemy, game) {
    var f = this.f, dx = f.x - enemy.x, dz = f.z - enemy.z, d = Math.sqrt(dx * dx + dz * dz) || 1;
    var ang = Math.atan2(dx, dz) + BR.rng.range(-0.6, 0.6);
    var tx = f.x + Math.sin(ang) * 40, tz = f.z + Math.cos(ang) * 40;
    if (game.world.terrain.heightAt(tx, tz) < 0.8) { tx = f.x + dx / d * 25; tz = f.z + dz / d * 25; }
    this.setGoal('flee', tx, tz);
  };

  Bot.prototype.takeCoverFrom = function (enemy, game) {
    var f = this.f, col = game.world.col, rng = BR.rng;
    var ex = enemy.x, ez = enemy.z, ey = enemy.y + enemy.h * 0.85;
    var best = null, bd = 1e9, tests = 0;
    var base = Math.atan2(f.x - ex, f.z - ez);
    for (var i = 0; i < 10 && tests < 9; i++) {
      var a = base + (i % 2 ? 1 : -1) * Math.floor(i / 2) * 0.55 + rng.range(-0.15, 0.15);
      var dist = rng.range(4, 12);
      var cx = f.x + Math.sin(a) * dist, cz = f.z + Math.cos(a) * dist;
      var fy = col.floorAt(cx, cz);
      if (fy < -0.5 || Math.abs(fy - f.y) > 2.5) continue;
      tests++;
      if (col.blocked(ex, ey, ez, cx, fy + 1.0, cz)) { if (dist < bd) { bd = dist; best = [cx, cz]; } }
    }
    if (best) {
      this.cover = best; this.coverT = game.time + 5 + rng.f() * 5;
      this.setGoal('cover', best[0], best[1]);
    } else this.fleeFrom(enemy, game);
  };

  /* ------------------------------------------------------------------ acting */
  Bot.prototype.steer = function (tx, tz, speedScale, sprint, game) {
    var f = this.f, inp = f.input, dx = tx - f.x, dz = tz - f.z, d = Math.sqrt(dx * dx + dz * dz);
    if (d < 0.05) { inp.mx = 0; inp.mz = 0; return d; }
    var dirx = dx / d, dirz = dz / d;
    var ter = game.world.terrain;
    // water avoidance
    var px = f.x + dirx * 5, pz = f.z + dirz * 5;
    if (ter.heightAt(px, pz) < -0.6 && ter.heightAt(f.x, f.z) > -0.6) {
      var angs = [0.9, -0.9, 1.6, -1.6], base = Math.atan2(dirx, dirz);
      for (var i = 0; i < angs.length; i++) {
        var a = base + angs[i], qx = f.x + Math.sin(a) * 5, qz = f.z + Math.cos(a) * 5;
        if (ter.heightAt(qx, qz) > -0.6) { dirx = Math.sin(a); dirz = Math.cos(a); break; }
      }
    }
    if (this.unstick > 0) {
      var ua = Math.atan2(dirx, dirz) + this.unstickAng;
      dirx = Math.sin(ua); dirz = Math.cos(ua);
      if (this.unstick < 0.5) inp.jumpPressed = true;
    }
    inp.mx = dirx * speedScale; inp.mz = dirz * speedScale;
    inp.sprint = sprint;
    this.heading = Math.atan2(dirx, dirz);
    return d;
  };

  Bot.prototype.followPath = function (game, speedScale, sprint, arrive) {
    var f = this.f, path = this.path;
    if (!path || this.pathI >= path.length) return true;
    var wp = path[this.pathI], last = this.pathI === path.length - 1;
    var d = this.steer(wp[0], wp[1], speedScale, sprint, game);
    var tol = last ? (arrive || 1.2) : 1.1;
    if (d < tol) { this.pathI++; if (this.pathI >= path.length) return true; }
    return false;
  };

  Bot.prototype.turnTo = function (inp, yaw, pitch, dt, mult) {
    var rate = this.turnRate * (mult || 1) * dt;
    var dy = U.wrap(yaw - inp.aimYaw);
    inp.aimYaw = U.wrap(inp.aimYaw + U.clamp(dy, -rate, rate));
    var dp = pitch - inp.aimPitch;
    inp.aimPitch += U.clamp(dp, -rate, rate);
  };

  Bot.prototype.act = function (dt, game) {
    var f = this.f, inp = f.input, now = game.time, rng = BR.rng;
    inp.fire = false; inp.ads = false; inp.crouch = false; inp.sprint = false; inp.mx = 0; inp.mz = 0;
    inp.ox = f.x; inp.oy = this.eye(); inp.oz = f.z;
    if (this.unstick > 0) this.unstick -= dt;
    if (f.using) { inp.crouch = this.mode === 'cover' || this.mode === 'heal'; this.turnTo(inp, f.yaw, 0, dt, 0.3); this.healAim(dt); return; }

    switch (this.mode) {
      case 'fight': this.actFight(dt, game); break;
      case 'cover': this.actCover(dt, game); break;
      case 'heal': this.actHeal(dt, game); break;
      case 'loot': this.actLoot(dt, game); break;
      case 'flee': {
        var done = this.followPath(game, 1, true);
        this.faceMove(dt);
        if (done) this.mode = 'idle';
        break;
      }
      case 'reboot': this.actReboot(dt, game); break;
      case 'rotate': case 'wander': case 'hunt': case 'investigate': case 'fetch': case 'follow': {
        var sprint = this.mode !== 'wander' || rng.f() < 0.02 ? true : false;
        var fin = this.followPath(game, 1, this.mode === 'wander' ? false : true, 2.5);
        this.faceMove(dt);
        if (fin) { this.mode = 'idle'; if (this.mode === 'investigate') this.investigate = null; }
        break;
      }
      default: this.faceMove(dt); break;
    }
    // reload when idle and low
    var cur = f.inv.current();
    if (cur && this.mode !== 'fight') {
      var W = C.WEAPONS[cur.wtype];
      if (cur.mag < Inv.magSize(cur) * 0.4 && f.inv.ammo[W.ammo] > 0 && f.reloadT <= 0) inp.reload = true;
      if (this.mode !== 'loot' && f.inv.cur !== -1 && this.thinkT < 0.05) this.chooseWeapon(60, game);
    }
    if (!cur && f.inv.count() > 0) this.chooseWeapon(40, game);
  };

  Bot.prototype.faceMove = function (dt) {
    var inp = this.f.input;
    if (Math.abs(inp.mx) + Math.abs(inp.mz) > 0.05) this.turnTo(inp, Math.atan2(inp.mx, inp.mz), 0, dt, 0.8);
  };
  Bot.prototype.healAim = function (dt) { };

  Bot.prototype.actHeal = function (dt, game) {
    var f = this.f, inp = f.input;
    inp.crouch = true;
    if (!f.using && !this.tryHeal(game, true)) this.mode = 'idle';
    this.turnTo(inp, f.yaw, 0, dt, 0.3);
  };

  Bot.prototype.actCover = function (dt, game) {
    var f = this.f, inp = f.input, now = game.time;
    var arrived = this.followPath(game, 1, true, 1.5);
    this.faceMove(dt);
    if (arrived) {
      inp.crouch = true; inp.mx = 0; inp.mz = 0; inp.sprint = false;
      var cur = f.inv.current();
      if (cur && cur.mag < Inv.magSize(cur) && f.inv.ammo[C.WEAPONS[cur.wtype].ammo] > 0) inp.reload = true;
      if (!f.using) this.tryHeal(game, true);
      // peek back out when ready
      if (!f.using && f.reloadT <= 0 && (this.healthScore() > 60 || now > this.coverT)) this.mode = 'idle';
      if (this.target && this.target.alive && now - this.seenT < 1.2 && this.healthScore() > 45) this.mode = 'fight';
    }
  };

  Bot.prototype.actLoot = function (dt, game) {
    var f = this.f, inp = f.input, t = this.itemTarget, loot = game.loot;
    if (!t || !this.goalAlive()) { this.mode = 'idle'; this.itemTarget = null; this.thinkT = 0; return; }
    var isChest = t.opened !== undefined;
    var fin = this.followPath(game, 1, !this.f.inv.current() || true, isChest ? 1.6 : 1.2);
    this.faceMove(dt);
    var dd = U.dist2(f.x, f.z, t.x, t.z);
    if (dd < (isChest ? 2.0 : 1.5) && Math.abs(f.y - t.y) < 2.2) {
      inp.mx = 0; inp.mz = 0; inp.sprint = false;
      if (isChest) {
        this.openT += dt;
        if (this.openT > 0.7) { loot.openChest(t, f); this.itemTarget = null; this.mode = 'idle'; this.thinkT = 0.05; }
      } else {
        if (t.kind === 'weapon') loot.pickupWeapon(f, t);
        else loot.pickupAuto(f, t);
        this.itemTarget = null; this.mode = 'idle'; this.thinkT = 0.05;
        this.chooseWeapon(60, game);
      }
    } else if (fin) {
      // reached end of path but not close enough: re-path directly
      this.path = [[t.x, t.z]]; this.pathI = 0;
      this.stuckCount++;
      if (this.stuckCount > 4) { this.badGoals.push(t.id); this.itemTarget = null; this.mode = 'idle'; this.stuckCount = 0; }
    }
  };

  Bot.prototype.actFight = function (dt, game) {
    var f = this.f, inp = f.input, now = game.time, rng = BR.rng, tg = this.target, sk = this.skill;
    if (!tg || !tg.alive) { this.mode = 'idle'; return; }
    var visible = now - this.seenT < 0.45;
    var ls = this.lastSeen || { x: tg.x, z: tg.z };
    var px = visible ? tg.x : ls.x, pz = visible ? tg.z : ls.z;
    var dx = px - f.x, dz = pz - f.z, d = Math.sqrt(dx * dx + dz * dz) || 0.01;
    var cur = f.inv.current();
    var W = cur ? C.WEAPONS[cur.wtype] : null;

    // lost sight: pursue or give up
    if (!visible) {
      if (this.a.aggr > 0.45 && this.healthScore() > 50) {
        var fin = d < 3;
        if (!fin) { this.steer(px, pz, 1, true, game); this.faceMove(dt); }
        else { this.turnTo(inp, f.yaw + 1.2, 0, dt, 0.6); }
        if (now - this.seenT > 5 + this.a.aggr * 6) { this.target = null; this.mode = 'idle'; }
        return;
      }
      this.target = null; this.mode = 'idle'; return;
    }

    // preferred range
    var pr = this.a.range, pref = (pr[0] + pr[1]) / 2;
    if (W) {
      var t = cur.wtype;
      if (t === 'shotgun') pref = 9; else if (t === 'smg') pref = Math.min(pref, 22); else if (t === 'sniper') pref = Math.max(pref, 70);
      else if (t === 'pistol') pref = Math.min(pref, 28); else if (t === 'ar') pref = U.clamp(pref, 22, 48);
    }
    // movement
    this.strafeT -= dt;
    if (this.strafeT <= 0) { this.strafeDir = rng.chance(0.5) ? 1 : -1; this.strafeT = rng.range(0.7, 2.2) * (0.6 + sk) * (1 - 0.4 * this.diff); }
    var fx = dx / d, fz = dz / d, rx = fz, rz = -fx;
    var mvx = 0, mvz = 0, sprint = false;
    if (d > pref * 1.45 && d > 12) { mvx = fx; mvz = fz; sprint = d > 40; }
    else if (d < pref * 0.55 && (!cur || cur.wtype !== 'shotgun') && d < 18) { mvx = -fx * 0.8 + rx * this.strafeDir * 0.5; mvz = -fz * 0.8 + rz * this.strafeDir * 0.5; }
    else if (cur && cur.wtype === 'shotgun' && d > 5) { mvx = fx * 0.7 + rx * this.strafeDir * 0.6; mvz = fz * 0.7 + rz * this.strafeDir * 0.6; sprint = d > 14; }
    else { var st = sk > 0.25 ? 1 : 0.4; mvx = rx * this.strafeDir * st + fx * 0.12; mvz = rz * this.strafeDir * st + fz * 0.12; }
    var campy = cur && cur.wtype === 'sniper' && d > 45;
    if (campy) { mvx = 0; mvz = 0; inp.crouch = sk > 0.4; }
    if (this.unstick > 0) { var ua = Math.atan2(mvx, mvz) + this.unstickAng; var ml = Math.sqrt(mvx * mvx + mvz * mvz); mvx = Math.sin(ua) * ml; mvz = Math.cos(ua) * ml; inp.jumpPressed = inp.jumpPressed || this.unstick < 0.5; }
    inp.mx = mvx; inp.mz = mvz; inp.sprint = sprint && !inp.ads;
    if (!campy && sk > 0.45 && d > 25 && d < 70 && rng.f() < dt * 0.25 && !sprint) inp.crouch = true;
    if (sk > 0.35 && now - f.lastDamageT < 1.0 && f.onGround && rng.f() < dt * 0.8) inp.jumpPressed = true;
    if (this.diff > 0.7 && d < 14 && f.onGround && rng.f() < dt * 0.9) inp.crouch = true;       // crouch-peek / shrink the hitbox at close range

    // aim error
    this.errT -= dt;
    if (this.errT <= 0) {
      this.errT = rng.range(0.3, 0.6);
      var sig = ((1 - sk) * 3.4 + 0.35 + Math.sqrt(tg.vx * tg.vx + tg.vz * tg.vz) * 0.1 + d * 0.01 * (1 - sk * 0.7)) * DEG;
      this.tErrYaw = rng.gauss() * sig; this.tErrPitch = rng.gauss() * sig * 0.7;
      this.headAim = rng.chance(this.headBias * 0.5);
    }
    var ek = Math.min(1, dt * 6);
    this.errYaw += (this.tErrYaw - this.errYaw) * ek; this.errPitch += (this.tErrPitch - this.errPitch) * ek;
    var ty = tg.y + (this.headAim ? tg.h - 0.3 : tg.h * 0.6), eyeY = this.eye();
    var wantYaw = Math.atan2(dx, dz) + this.errYaw;
    var hd = Math.sqrt(dx * dx + dz * dz);
    var wantPitch = Math.atan2(ty - eyeY, hd) + this.errPitch - f.kickPitch * 0.5;
    this.turnTo(inp, wantYaw, wantPitch, dt, 1);
    var aimErr = Math.abs(U.wrap(wantYaw - inp.aimYaw)) + Math.abs(wantPitch - inp.aimPitch);

    // scope / ads
    if (W) {
      inp.ads = (W.scope && d > 30) || (!W.scope && sk > 0.4 && d > 28 && cur.wtype !== 'shotgun');
    }
    // firing
    this.reactT -= dt;
    if (!W) {
      if (d < 2.4 && this.reactT <= 0) inp.fire = true;
      else { inp.mx = fx; inp.mz = fz; inp.sprint = true; }
      return;
    }
    var empty = cur.mag <= 0;
    if (empty) {
      if (f.inv.ammo[W.ammo] > 0) inp.reload = true;
      else { var ns = this.chooseWeapon(d, game); if (ns < 0 || ns === f.inv.cur) { this.mode = 'idle'; } }
      return;
    }
    var maxRange = Math.min(W.range * 0.9, cur.wtype === 'shotgun' ? 32 : 500);
    var tol = (2.4 + 20 / (d + 6)) * DEG * (1.3 - sk * 0.5);
    if (this.reactT <= 0 && d < maxRange && aimErr < tol && (!W.scope || f.scoped || f.equipT <= 0 && f.input.ads && now - this.seenT < 0.45)) {
      if (W.mode === 'auto') {
        if (this.pauseT > 0) this.pauseT -= dt;
        else {
          inp.fire = true;
          this.burstT -= dt;
          if (this.burstT <= 0) { this.pauseT = rng.range(0.12, 0.5) * (1.4 - sk); this.burstT = rng.range(0.5, 1.6) * (0.5 + sk); }
        }
      } else {
        this.clickT -= dt;
        if (this.clickT <= 0 && f.fireCd <= 0) {
          inp.fire = true; inp.firePressed = true;
          this.clickT = (1 / W.rate) * (1.05 + (1 - sk) * 0.9) + rng.range(0, 0.15);
        }
      }
    }
  };

  /* ------------------------------------------------------------------ stuck handling */
  Bot.prototype.updateStuck = function (dt, game) {
    var f = this.f, inp = f.input;
    this.chkT += dt;
    if (this.chkT < 0.6) return;
    var moved = U.dist2(f.x, f.z, this.chk[0], this.chk[1]);
    var trying = (Math.abs(inp.mx) + Math.abs(inp.mz) > 0.3) && !f.using && f.state === 'ground';
    if (trying && moved < 0.5 && this.unstick <= 0) {
      this.stuckCount++;
      this.unstick = 0.9; this.unstickAng = (BR.rng.chance(0.5) ? 1 : -1) * BR.rng.range(1.0, 2.2);
      if (this.stuckCount >= 4 && this.itemTarget) { this.badGoals.push(this.itemTarget.id); this.itemTarget = null; this.mode = 'idle'; this.stuckCount = 0; }
      else if (this.stuckCount >= 5) { this.mode = 'idle'; this.goal = null; this.stuckCount = 0; this.pickWander(game); }
    } else if (moved > 2) this.stuckCount = Math.max(0, this.stuckCount - 1);
    this.chk = [f.x, f.z]; this.chkT = 0;
    if (this.badGoals.length > 12) this.badGoals.shift();
  };

  BR.Bot = Bot;
  BR.ARCHETYPES = ARCHETYPES;
})(typeof globalThis !== 'undefined' ? globalThis : window);

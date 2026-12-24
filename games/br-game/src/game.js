/* game.js - match orchestration (pure simulation, no rendering): staging -> bus -> drop -> storm -> winner */
(function (G) {
  'use strict';
  var BR = G.BR, U = BR.U, C = BR.C, M = C.MATCH;

  var COLORS = [0xe0533d, 0x3d8fe0, 0x4cc26a, 0xe0b53d, 0xa24de0, 0x3dd5d0, 0xe06fb0, 0x8fa0a8, 0xf08a3d, 0x6a7fe0, 0x9bd64a, 0xd04a4a];

  function Game(opts) {
    this.opts = opts || {};
    this.world = null;
    this.loot = new BR.Loot(this);
    this.storm = null;
    this.fighters = [];
    this.player = null; this.humans = [];
    this.events = [];
    this.time = 0; this.tick = 0;
    this.state = 'lobby';       // lobby | staging | bus | playing | finished
    this.matchStart = 0; this.stagingT = 0;
    this.bus = null;
    this.result = null;
    this.killfeed = [];
    this.spectate = null;
    this.stats = { botKills: 0, stormDeaths: 0, fallDeaths: 0, playerKills: 0 };
    this.teamSize = 1; this.teams = []; this.cards = []; this.cardSeq = 0;
  }

  Game.prototype.setWorld = function (world) {
    this.world = world;
    this.storm = new BR.Storm(world);
    var self = this;
    world.hooks.structureAdded = function (s) { if (self.onStructureAdded) self.onStructureAdded(s); };
    world.hooks.structureRemoved = function (s) { if (self.onStructureRemoved) self.onStructureRemoved(s); };
  };

  Game.prototype.aliveCount = function () {
    var n = 0;
    for (var i = 0; i < this.fighters.length; i++) if (this.fighters[i].alive) n++;
    return n;
  };

  /* Reset every destructible structure so a fresh match starts with an intact island */
  Game.prototype._resetWorld = function () {
    var w = this.world;
    if (BR.Build) BR.Build.clearAll(w);
    for (var i = 0; i < w.structures.length; i++) {
      var s = w.structures[i];
      if (s.dead) {
        s.dead = false; s.hp = s.maxHp;
        if (s.round) s.collider = w.col.addCyl(s.x, s.z, Math.max(s.sx, s.sz) / 2, s.y, s.y + s.sy, 'struct', s);
        else s.collider = w.col.addBox(s.x - s.sx / 2, s.y, s.z - s.sz / 2, s.x + s.sx / 2, s.y + s.sy, s.z + s.sz / 2, 'struct', s);
        if (this.onStructureAdded) this.onStructureAdded(s, true);
      } else s.hp = s.maxHp;
    }
  };

  Game.prototype._clearStage = function () {
    if (this.stageCols && this.world) for (var i = 0; i < this.stageCols.length; i++) this.world.col.remove(this.stageCols[i]);
    this.stageCols = [];
  };

  /* practice island: a full set of guns with unlimited ammo (removed when the bus leaves) */
  Game.prototype._practiceLoadout = function (f) {
    var I = BR.Inventory, W = ['ar', 'shotgun', 'smg', 'pistol', 'sniper'], i;
    for (i = 0; i < W.length; i++) { var it = I.makeWeapon(W[i], 1); f.inv.slots[i] = it; it.mag = I.magSize(it); }
    f.inv.ammo = { light: 999, medium: 999, heavy: 999, shells: 999 }; f.inv.cur = 0; f.practice = true; f.health = 100; f.shield = 100;
  };
  Game.prototype._endPractice = function (f) {
    if (!f.practice) return; f.practice = false;
    for (var i = 0; i < f.inv.slots.length; i++) if (f.inv.slots[i] && f.inv.slots[i].kind === 'weapon') f.inv.slots[i] = null;
    f.inv.ammo = { light: 0, medium: 0, heavy: 0, shells: 0 }; f.inv.cur = -1; f.reloadT = 0; f.buildMode = false;
  };

  Game.prototype.newMatch = function (opts) {
    opts = opts || {};
    var rng = BR.rng, world = this.world;
    this._resetWorld();
    this.events.length = 0;
    this.killfeed.length = 0;
    this.result = null; this.spectate = null;
    this.time = 0; this.tick = 0;
    this.stats = { botKills: 0, stormDeaths: 0, fallDeaths: 0, playerKills: 0 };
    this.loot.populate(world);
    this.storm.reset();

    // bus route
    var ang = rng.f() * U.TAU, dx = Math.cos(ang), dz = Math.sin(ang), off = rng.range(-210, 210);
    var margin = C.HALF + 70;
    this.bus = {
      dx: dx, dz: dz, len: margin * 2, speed: M.busSpeed,
      sx: -dx * margin + -dz * off, sz: -dz * margin + dx * off, s: 0, x: 0, z: 0, y: M.busAlt, yaw: Math.atan2(dx, dz)
    };
    var bus = this.bus;
    bus.x = bus.sx; bus.z = bus.sz;
    // staging platform behind the start of the route
    var px = bus.sx - dx * 100, pz = bus.sz - dz * 100;
    world.col.platform = { x: px, z: pz, y: M.busAlt - 6, r: M.stagingR };
    this._clearStage();
    this.pads = []; this.padId = 0;
    this.stageProps = BR.Stage.build(rng, M.stagingR);
    this.stageId = (this.stageId || 0) + 1;
    this.stageCols = [];
    for (var si = 0; si < this.stageProps.length; si++) {
      var sp = this.stageProps[si];
      if (sp.r > 0) this.stageCols.push(world.col.addCyl(px + sp.x, pz + sp.z, sp.r, M.busAlt - 6, M.busAlt - 6 + sp.h, 'stage', sp));
    }
    this.stagePos = { x: px, z: pz, y: M.busAlt - 6 };

    // fighters
    this.fighters.length = 0;
    var size = BR.Team.clampSize(opts.teamSize), total = BR.Team.total(size), i;
    this.teamSize = size; this.cards = []; this.cardSeq = 0; this.teams = [];
    if (world.vans) for (i = 0; i < world.vans.length; i++) world.vans[i].readyAt = 0;
    var names = [];
    for (i = 0; i < C.BOT_NAMES_A.length; i++) names.push(C.BOT_NAMES_A[i] + ' ' + C.BOT_NAMES_B[(i * 7 + 3) % C.BOT_NAMES_B.length]);
    rng.shuffle(names);
    this.difficulty = opts.difficulty !== undefined ? opts.difficulty : 0.4;     // hidden bot difficulty (see skill.js)
    var humans = opts.humans || null, nh = humans ? humans.length : 1, p = null;
    this.humans = [];
    if (humans) {                                                          // multiplayer: server-side humans take the first ids, no local player
      this.player = null;
      for (i = 0; i < nh; i++) {
        var h = new BR.Fighter(i, humans[i].name || ('Player ' + (i + 1)), true);
        h.color = i === 0 ? 0xff7a2f : COLORS[(i + 3) % COLORS.length]; h.human = true; h.worthy = !!humans[i].worthy;
        this.fighters.push(h); this.humans.push(h);
      }
    } else {
      p = new BR.Fighter(0, opts.playerName || 'You', true);
      p.color = 0xff7a2f; p.human = true; p.worthy = !!opts.worthy;
      this.player = p;
      this.fighters.push(p); this.humans.push(p);
    }
    for (i = nh; i < total; i++) {
      var b = new BR.Fighter(i, names[i - nh], false);
      b.color = COLORS[i % COLORS.length];
      BR.Bot.create(b, i - nh, total - nh, this.difficulty);
      this.fighters.push(b);
    }
    if (opts.autoPlayer && p) BR.Bot.create(p, 12, total - 1);   // headless test: player is played by the AI too
    for (i = 0; i < this.fighters.length; i++) {
      var f = this.fighters[i];
      f.reset();
      var a, r, sx, sz, ok, tries = 0;
      do {                                                                 // spawn clear of every prop and of other fighters
        a = rng.f() * U.TAU; r = Math.sqrt(rng.f()) * (M.stagingR - 6); sx = Math.cos(a) * r; sz = Math.sin(a) * r; ok = true;
        for (var q = 0; q < this.stageProps.length && ok; q++) { var sp2 = this.stageProps[q], ddx = sp2.x - sx, ddz = sp2.z - sz, rad2 = sp2.rad + 1.4; if (ddx * ddx + ddz * ddz < rad2 * rad2) ok = false; }
        for (var q2 = 0; q2 < i && ok; q2++) { var o = this.fighters[q2]; if ((o.x - px - sx) * (o.x - px - sx) + (o.z - pz - sz) * (o.z - pz - sz) < 1.4) ok = false; }
      } while (!ok && ++tries < 60);
      f.x = px + sx; f.z = pz + sz; f.y = M.busAlt - 6; f.px = f.x; f.py = f.y; f.pz = f.z;
      f.floorY = f.y; f.state = 'staging'; f.hittable = true; f.onGround = true; f.yaw = bus.yaw;
      f.input.aimYaw = bus.yaw;
      f.eyeY = f.y + 1.6;
      if (f.human) this._practiceLoadout(f);
    }
    this._assignTeams(humans, nh, total, size);
    this.stagingT = opts.stagingTime !== undefined ? opts.stagingTime : M.stagingTime;
    this.state = 'staging';
  };

  /* Teams: humans that share a lobby team key are grouped (up to `size`); every team is then topped up with bots, and the rest of the
     field is bots in teams of the same size. Solo: every fighter is its own team. */
  Game.prototype._assignTeams = function (humans, nh, total, size) {
    var fl = this.fighters, teams = this.teams, i, t;
    if (size === 1) { for (i = 0; i < fl.length; i++) { fl[i].team = i; teams.push([fl[i]]); } return; }
    var tmap = {};
    for (i = 0; i < nh; i++) {
      var key = humans && humans[i].team !== undefined ? humans[i].team : 0;
      t = tmap[key];
      if (t === undefined || teams[t].length >= size) { t = teams.length; teams.push([]); tmap[key] = t; }
      teams[t].push(fl[i]);
    }
    var bi = nh;
    for (t = 0; t < teams.length; t++) while (teams[t].length < size && bi < total) teams[t].push(fl[bi++]);
    while (bi < total) { var nt = []; teams.push(nt); while (nt.length < size && bi < total) nt.push(fl[bi++]); }
    for (t = 0; t < teams.length; t++) for (i = 0; i < teams[t].length; i++) { var f = teams[t][i]; f.team = t; f.color = BR.Team.COLORS[t % BR.Team.COLORS.length]; }
  };
  Game.prototype.sameTeam = function (a, b) { return BR.Team.sameTeam(this, a, b); };
  Game.prototype.teamsAlive = function () {
    var n = 0, t, i;
    for (t = 0; t < this.teams.length; t++) for (i = 0; i < this.teams[t].length; i++) if (this.teams[t][i].alive) { n++; break; }
    return n;
  };


  Game.prototype.startBus = function () {
    this.state = 'bus';
    this.matchStart = this.time;
    this.bus.s = 0;
    for (var i = 0; i < this.fighters.length; i++) {
      var f = this.fighters[i];
      this._endPractice(f); f.health = 100; f.shield = 0; f.mantle = null;
      f.state = 'bus'; f.hittable = false; f.onGround = false; f.onPlatform = false;
      f.vx = f.vy = f.vz = 0;
      if (f.ai) f.ai.planDrop(this);
    }
    this.world.col.platform = null; this._clearStage();
    this.storm.start();
    this.events.push({ type: 'busStart' });
  };

  Game.prototype.ejectFromBus = function (f) {
    if (f.state !== 'bus') return;
    var bus = this.bus;
    f.state = 'freefall'; f.x = bus.x; f.z = bus.z; f.y = bus.y - 2; f.px = f.x; f.py = f.y; f.pz = f.z;
    f.vx = bus.dx * bus.speed * 0.5; f.vz = bus.dz * bus.speed * 0.5; f.vy = -4;
    f.onGround = false; f.hittable = false;
    if (f.isPlayer && !f.ai) f.input.aimYaw = bus.yaw;
    this.events.push({ type: 'eject', id: f.id });
  };

  Game.prototype.matchTime = function () {
    return (this.state === 'staging' || this.state === 'lobby') ? 0 : this.time - this.matchStart;
  };

  /* ---- launch pads (mobility item): placed on the ground in front of the fighter, launch anyone who steps on them ---- */
  Game.prototype.placePad = function (f) {
    var MB = BR.C.MOBILITY, a = f.yaw, x = f.x + Math.sin(a) * 2.2, z = f.z + Math.cos(a) * 2.2, col = this.world.col;
    var y = col.floorAt(x, z, f.y + 1.2);
    if (y < -50 || Math.abs(y - f.y) > 1.6) { x = f.x; z = f.z; y = f.y; }
    this.pads = this.pads || [];
    var pad = { id: ++this.padId || (this.padId = 1), x: x, y: y, z: z, owner: f.id, t: this.time, life: MB.padLife };
    this.pads.push(pad);
    this.events.push({ type: 'padPlaced', id: f.id, x: x, y: y, z: z });
    return pad;
  };
  Game.prototype.stepPads = function (dt) {
    var pads = this.pads, MB = BR.C.MOBILITY, fl = this.fighters, i, j;
    if (!pads || !pads.length) return;
    for (i = pads.length - 1; i >= 0; i--) {
      var pd = pads[i];
      if (this.time - pd.t > pd.life) { pads.splice(i, 1); continue; }
      for (j = 0; j < fl.length; j++) {
        var f = fl[j];
        if (!f.alive || (f.state !== 'ground')) continue;
        if (f.padCd > this.time) continue;
        var dx = f.x - pd.x, dz = f.z - pd.z;
        if (dx * dx + dz * dz < 1.7 * 1.7 && Math.abs(f.y - pd.y) < 1.3) {
          f.vy = MB.padLaunch; f.onGround = false; f.sliding = false; f.padCd = this.time + MB.padCooldown; f.hook = null;
          f.vx += Math.sin(f.yaw) * 4; f.vz += Math.cos(f.yaw) * 4;
          this.events.push({ type: 'padLaunch', id: f.id, x: pd.x, y: pd.y, z: pd.z });
        }
      }
    }
  };

  /* ---- player commands (inventory / interaction). Single player calls these directly, the server calls them for network clients ---- */
  Game.prototype.cmdDrop = function (f, idx) {
    if (!f || !f.alive || idx < 0 || idx >= f.inv.slots.length) return false;
    var inv = f.inv, it = inv.slots[idx]; if (!it) return false;
    var a = f.yaw + (BR.rng.f() - 0.5) * 1.2, x = f.x + Math.sin(a) * 1.6, z = f.z + Math.cos(a) * 1.6, y = f.floorY !== undefined && f.floorY > -50 ? f.floorY : f.y;
    if (it.kind === 'weapon') { this.loot.spawnWeapon(x, y, z, it.wtype, it.rarity, it.mag).holdT = this.time + 2; inv.slots[idx] = null; if (inv.cur === idx) { inv.cur = -1; f.onEquip(); } }
    else { var n = inv.cons[it.ckind]; this.loot.spawnCons(x, y, z, it.ckind, n).holdT = this.time + 2.5; inv.cons[it.ckind] = 0; inv.normalize(); if (f.using && f.using.kind === it.ckind) f.using = null; }
    return true;
  };
  Game.prototype.cmdEdit = function (f, id, mask) { return !!(f && BR.Build && BR.Build.edit(this, f, id | 0, mask | 0)); };
  Game.prototype.cmdSwap = function (f, a, b) { if (!f || !f.alive) return false; f.inv.swap(a | 0, b | 0); return true; };
  Game.prototype.cmdPickup = function (f, it) {
    if (!f || !f.alive || f.state !== 'ground' || !it || !it.alive || it.kind !== 'weapon') return false;
    if (U.dist2(f.x, f.z, it.x, it.z) > 4.5 * 4.5 || Math.abs(it.y - f.y) > 3) return false;
    return this.loot.pickupWeapon(f, it);
  };
  Game.prototype.cmdHammer = function (f) { return !!(BR.Powers && BR.Powers.callHammer(this, f)); };
  Game.prototype.cmdChest = function (f, ch) {
    if (!f || !f.alive || f.state !== 'ground' || !ch || ch.opened) return false;
    if (U.dist2(f.x, f.z, ch.x, ch.z) > 4.5 * 4.5 || Math.abs(ch.y - f.y) > 3) return false;
    return this.loot.openChest(ch, f);
  };

  Game.prototype.step = function (dt) {
    if (this.state === 'lobby') return;
    this.time += dt; this.tick++;
    var fl = this.fighters, i, f, evStart = this.events.length;
    var bots = this.state !== 'finished' || true;

    if (this.state === 'staging') {
      this.stagingT -= dt;
      if (this.stagingT <= 0) this.startBus();
    } else if (this.state === 'bus') {
      var bus = this.bus;
      bus.s += bus.speed * dt / bus.len;
      bus.x = bus.sx + bus.dx * bus.len * Math.min(1, bus.s); bus.z = bus.sz + bus.dz * bus.len * Math.min(1, bus.s);
      for (i = 0; i < fl.length; i++) {
        f = fl[i];
        if (f.state !== 'bus') continue;
        f.x = bus.x; f.z = bus.z; f.y = bus.y; f.px = f.x; f.py = f.y; f.pz = f.z; f.yaw = bus.yaw;
        if (f.input.jumpPressed && !f.ai) this.ejectFromBus(f);
        if (bus.s >= 1) this.ejectFromBus(f);
      }
      if (bus.s >= 1) this.state = 'playing';
    }
    if (this.state === 'bus' || this.state === 'playing' || this.state === 'finished') this.storm.update(dt);

    // fighters: player every tick, bots every other tick (half each) with doubled dt
    var dt2 = dt * 2, par = this.tick & 1;
    for (i = 0; i < fl.length; i++) {
      f = fl[i];
      if (!f.alive) continue;
      if (f.ai) {
        if (f.isPlayer) { f.ai.update(dt, this); f.step(dt, this); }
        else if (((i + par) & 1) === 0) { f.ai.update(dt2, this); f.step(dt2, this); }
        else if (f.state === 'bus') { /* nothing */ }
      } else f.step(dt, this);
    }

    this.stepPads(dt);
    if (BR.Build) BR.Build.update(this.world, dt);
    // storm damage + pickups
    var st = this.storm;
    if (st.active) {
      var dps = st.currentDps();
      for (i = 0; i < fl.length; i++) {
        f = fl[i];
        if (!f.alive || f.state === 'bus' || f.state === 'staging') continue;
        if (st.edgeDist(f.x, f.z) > 0) {
          f.stormDmgAcc += dps * dt;
          f.inStorm = true;
          if (f.stormDmgAcc >= 1) { var d = Math.floor(f.stormDmgAcc); f.stormDmgAcc -= d; f.takeDamage(d, null, 'storm', false, this); }
        } else f.inStorm = false;
      }
    }
    for (i = 0; i < fl.length; i++) {
      f = fl[i];
      if (f.alive && f.state === 'ground' && ((this.tick + i) % 6) === 0) this.loot.autoPickup(f);
    }
    // sound propagation for bots
    for (var e = evStart; e < this.events.length; e++) {
      var ev = this.events[e];
      if (ev.type === 'shot') {
        var src = fl[ev.id], rad = 95 * (C.WEAPONS[ev.wtype].vol || 1);
        for (i = 0; i < fl.length; i++) {
          var b = fl[i];
          if (b === src || !b.alive || !b.ai || b.state !== 'ground') continue;
          var ddx = b.x - src.x, ddz = b.z - src.z;
          if (ddx * ddx + ddz * ddz < rad * rad) b.ai.hear(src, this);
        }
      }
    }
    if (this.teamSize > 1) this.stepReboot(dt);
    this.checkEnd();
  };

  Game.prototype.onStructureDestroyed = function (s) {
    if (BR.rng.chance(0.45)) this.loot.minorDrop(s.x, s.y + 0.1, s.z);
  };

  /* result record for a human whose run is over */
  Game.prototype._humanResult = function (m, place, win) {
    var di = m.deathInfo || {};
    m.result = { win: !!win, place: place, kills: m.kills, time: this.matchTime(), killer: di.killer || null, cause: di.cause };
    if (m === this.player) this.result = m.result;
  };

  Game.prototype.onDeath = function (victim, killer, cause) {
    var team = this.teamSize > 1;
    var place = team ? this.teamsAlive() + 1 : this.aliveCount() + 1;
    victim.placement = place;
    victim.deathInfo = { killer: killer ? killer.name : null, cause: cause };
    if (cause === 'storm') this.stats.stormDeaths++;
    else if (cause === 'fall') this.stats.fallDeaths++;
    else if (killer) { this.stats.botKills++; if (killer.isPlayer) this.stats.playerKills++; }
    this.loot.dropFrom(victim);
    if (team) this._teamDeath(victim, place);
    else if (victim.human) this._humanResult(victim, place, false);
    this.events.push({
      type: 'kill', victim: victim.id, killer: killer ? killer.id : -1, victimName: victim.name,
      killerName: killer ? killer.name : (cause === 'storm' ? 'The Storm' : cause === 'fall' ? 'Gravity' : 'Unknown'),
      cause: cause, place: place, x: victim.x, y: victim.y, z: victim.z, waiting: victim.waiting ? 1 : 0
    });
    this.killfeed.push({ t: this.time, text: (killer ? killer.name : (cause === 'storm' ? 'The Storm' : 'Gravity')) + ' eliminated ' + victim.name, victimId: victim.id, killerId: killer ? killer.id : -1, cause: cause });
    if (this.killfeed.length > 8) this.killfeed.shift();
  };

  function liveHuman(f) { return f.human && !f.ai; }
  Game.prototype._teamDeath = function (victim, place) {
    var members = this.teams[victim.team] || [victim], i, alive = 0, humansAlive = 0;
    for (i = 0; i < members.length; i++) if (members[i].alive) { alive++; if (liveHuman(members[i])) humansAlive++; }
    // the dead fighter's carried cards drop where they fell
    if (victim.cards.length) { for (i = 0; i < victim.cards.length; i++) this._spawnCard(victim, victim.cards[i].victim, victim.cards[i].expires); victim.cards = []; }
    victim.rebootT = 0;
    if (alive === 0) {                                                       // the whole team is out
      var tp = this.teamsAlive() + 1, m;
      for (i = 0; i < members.length; i++) {
        m = members[i]; m.placement = tp; m.waiting = false;
        if (liveHuman(m) && !m.result) this._humanResult(m, tp, false);
      }
      this._dropTeamCards(victim.team);
      return;
    }
    victim.waiting = true; this._spawnCard(victim, victim.id, this.time + BR.Team.CARD_LIFE);       // humans and bots alike can be rebooted by any living teammate
  };
  Game.prototype._dropTeamCards = function (team) {
    for (var i = this.cards.length - 1; i >= 0; i--) if (this.cards[i].team === team) this.cards.splice(i, 1);
    for (var j = 0; j < this.teams[team].length; j++) this.teams[team][j].cards = [];
  };
  Game.prototype._spawnCard = function (at, victimId, expires) {
    var col = this.world.col, y = col.floorAt(at.x, at.z, at.y + 1.5); if (y < -50) y = at.y;
    var v = this.fighters[victimId], c = { id: ++this.cardSeq, team: v.team, victim: victimId, name: v.name, x: at.x, y: y, z: at.z, expires: expires };
    this.cards.push(c);
    this.events.push({ type: 'cardDrop', id: c.id, victim: victimId, x: c.x, y: c.y, z: c.z, team: c.team });
    return c;
  };
  Game.prototype.cardValid = function (c) { var v = this.fighters[c.victim]; return !!v && !v.alive && v.waiting && this.time <= c.expires; };

  /* cards: teammates collect them on contact; carrying one to a Reboot Van and standing there brings the player back */
  Game.prototype.stepReboot = function (dt) {
    var cards = this.cards, fl = this.fighters, vans = this.world.vans || [], t = this.time, i, j, k, R = BR.Team;
    for (i = cards.length - 1; i >= 0; i--) {
      var c = cards[i];
      if (!this.cardValid(c)) { cards.splice(i, 1); if (t > c.expires) this._expire(c.victim); continue; }
      for (j = 0; j < fl.length; j++) {
        var f = fl[j];
        if (!f.alive || f.state !== 'ground' || f.team !== c.team) continue;
        if (R.d2(f.x, f.z, c.x, c.z) < R.CARD_PICKUP * R.CARD_PICKUP && Math.abs(f.y - c.y) < 2.6) {
          f.cards.push({ victim: c.victim, name: c.name, expires: c.expires });
          cards.splice(i, 1); this.events.push({ type: 'cardPick', id: f.id, victim: c.victim, x: c.x, y: c.y, z: c.z }); break;
        }
      }
    }
    for (j = 0; j < fl.length; j++) {
      var g = fl[j];
      if (!g.alive || !g.cards.length) { g.rebootT = 0; continue; }
      for (k = g.cards.length - 1; k >= 0; k--) { var cc = g.cards[k]; if (!this.cardValid(cc)) { g.cards.splice(k, 1); if (t > cc.expires) this._expire(cc.victim); } }
      if (!g.cards.length) { g.rebootT = 0; continue; }
      var van = null;
      for (k = 0; k < vans.length; k++) { var v = vans[k]; if (R.d2(g.x, g.z, v.x, v.z) < R.VAN_RANGE * R.VAN_RANGE && Math.abs(g.y - v.y) < 4) { van = v; break; } }
      if (van && van.readyAt <= t && g.state === 'ground' && g.speedXZ < 6) {
        g.rebootT += dt;
        if (g.rebootT >= R.REBOOT_TIME) { g.rebootT = 0; this.reboot(this.fighters[g.cards[0].victim], g, van); g.cards.shift(); }
      } else g.rebootT = Math.max(0, g.rebootT - dt * 2);
    }
  };
  Game.prototype._expire = function (victimId) {
    var v = this.fighters[victimId]; if (!v || v.alive) return;
    this.events.push({ type: 'cardExpire', victim: victimId });
    if (v.waiting) { v.waiting = false; v.out = true; if (liveHuman(v) && !v.result) this._humanResult(v, this.teamsAlive(), false); }     // nobody can reboot them any more
  };

  Game.prototype.reboot = function (v, by, van) {
    var col = this.world.col, ang = Math.atan2(by.x - van.x, by.z - van.z), x = van.x + Math.sin(ang) * 5.2, z = van.z + Math.cos(ang) * 5.2;
    var y = col.floorAt(x, z, van.y + 3); if (y < -50) { x = van.x; z = van.z + 5; y = van.y; }
    van.readyAt = this.time + BR.Team.VAN_COOLDOWN;
    v.alive = true; v.waiting = false; v.out = false; v.health = 100; v.shield = 0; v.state = 'ground'; v.hittable = true; v.onGround = true;
    v.x = x; v.z = z; v.y = y; v.px = x; v.py = y; v.pz = z; v.floorY = y; v.vx = v.vy = v.vz = 0; v.yaw = ang; v.input.aimYaw = ang;
    v.mantle = null; v.using = null; v.sliding = false; v.hook = null; v.buildMode = false; v.glideOpen = false; v.reloadT = 0; v.fireCd = 0; v.lastAttacker = null; v.placement = 0; v.deathTime = 0;
    v.mats = BR.Build ? BR.Build.newMats() : v.mats; v.rebootT = 0; v.cards = [];
    if (v.ai && v.ai.afterReboot) v.ai.afterReboot(this);
    var I = BR.Inventory; v.inv.slots = [I.makeWeapon('pistol', 0), null, null, null, null, null, null, null, null]; v.inv.slots[0].mag = I.magSize(v.inv.slots[0]);
    v.inv.ammo = { light: 60, medium: 0, heavy: 0, shells: 0 }; v.inv.cons = {}; v.inv.cur = 0; if (v.inv.normalize) v.inv.normalize(); v.onEquip();
    this.events.push({ type: 'reboot', id: v.id, by: by.id, van: van.id, x: x, y: y, z: z, name: v.name });
    this.killfeed.push({ t: this.time, text: by.name + ' rebooted ' + v.name, victimId: -1, killerId: by.id, cause: 'reboot' }); if (this.killfeed.length > 8) this.killfeed.shift();
  };

  Game.prototype.checkEnd = function () {
    if (this.state === 'finished' || this.state === 'staging') return;
    var team = this.teamSize > 1, i, winner = null, winners = [];
    if (team) { if (this.teamsAlive() > 1) return; } else if (this.aliveCount() > 1) return;
    for (i = 0; i < this.fighters.length; i++) if (this.fighters[i].alive) { winner = winner || this.fighters[i]; if (team) winners.push(this.fighters[i]); }
    this.state = 'finished';
    this.winner = winner;
    var members = team && winner ? this.teams[winner.team] : (winner ? [winner] : []);
    for (i = 0; i < members.length; i++) { members[i].placement = 1; members[i].waiting = false; }
    this.winnerName = winner ? (team ? winners.map(function (w) { return w.name; }).join(' & ') : winner.name) : 'Nobody';
    for (i = 0; i < members.length; i++) if (liveHuman(members[i]) || (members[i].human && !members[i].ai)) {
      var wm = members[i]; if (!wm.result || !wm.out) { wm.result = { win: true, place: 1, kills: wm.kills, time: this.matchTime() }; if (wm === this.player) this.result = wm.result; }
    }
    if (!team && winner && winner.human) { /* result set above */ }
    else if (!this.result && this.player && !(this.player.result)) this.result = { win: false, place: 1, kills: 0, time: this.matchTime() };
    for (var hi = 0; hi < this.humans.length; hi++) { var hf = this.humans[hi]; if (!hf.result) hf.result = { win: false, place: 1, kills: hf.kills, time: this.matchTime() }; hf.result.winnerName = this.winnerName; }
    if (this.result) this.result.winnerName = this.winnerName;
    this.events.push({ type: 'matchEnd', winner: winner ? winner.id : -1, team: winner ? winner.team : -1 });
  };

  Game.prototype.nextSpectate = function (dir) {
    var alive = this.fighters.filter(function (f) { return f.alive; }), me = this.player;
    if (this.teamSize > 1 && me && !me.alive) { var mates = alive.filter(function (f) { return f.team === me.team; }); if (mates.length) alive = mates; }
    if (!alive.length) return null;
    var idx = alive.indexOf(this.spectate);
    idx = (idx + (dir || 1) + alive.length) % alive.length;
    this.spectate = alive[idx];
    return this.spectate;
  };

  BR.Game = Game;
})(typeof globalThis !== 'undefined' ? globalThis : window);

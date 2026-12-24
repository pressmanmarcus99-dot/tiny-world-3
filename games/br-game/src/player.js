/* player.js - Fighter: shared entity for the human player and every bot.
   Controllers (keyboard/mouse or bot AI) only write to fighter.input; all movement, weapons,
   healing and damage rules live here so players and bots obey identical physics. */
(function (G) {
  'use strict';
  var BR = G.BR, U = BR.U, C = BR.C, P = C.P, Inv = BR.Inventory, Combat = BR.Combat;

  function newInput() {
    // build-mode edge inputs: buildToggle (B), matCycle (T)
    return {
      buildToggle: false, matCycle: 0,
      mx: 0, mz: 0,               // desired world-space move vector (|v|<=1)
      fwd: 0, strafe: 0,          // camera-relative (used while skydiving)
      sprint: false, crouch: false, jump: false, jumpPressed: false,
      fire: false, firePressed: false, ads: false, reload: false,
      select: -9, cycle: 0, use: null, cancel: false,
      aimYaw: 0, aimPitch: 0, ox: 0, oy: 0, oz: 0
    };
  }

  function Fighter(id, name, isPlayer) {
    this.id = id; this.name = name; this.isPlayer = !!isPlayer; this.isBot = !isPlayer;
    this.inv = new Inv();
    this.input = newInput();
    this.ai = null;
    this.color = 0x3a7bd5;
    this.reset();
  }

  Fighter.prototype.reset = function () {
    this.x = 0; this.y = 0; this.z = 0; this.px = 0; this.py = 0; this.pz = 0;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.yaw = 0; this.h = P.height; this.crouching = false; this.sliding = false; this.slideT = 0;
    this.onGround = true; this.floorY = 0; this.gravityScale = 1; this.collide = true; this.onPlatform = false;
    this.swimming = false; this.speedXZ = 0; this.dashT = 0; this.moonT = 0; this.hookCd = 0; this.hook = null;
    this.mantle = null;
    this.mats = BR.Build ? BR.Build.newMats() : { wood: 0, brick: 0, metal: 0 }; this.buildMode = false; this.buildPiece = 0; this.buildMat = 0; this.buildCd = 0;
    this.health = 100; this.shield = 0; this.alive = true; this.hittable = false;
    this.state = 'staging';     // staging | bus | freefall | glide | ground | dead
    this.team = this.id; this.cards = []; this.rebootT = 0; this.waiting = false; this.out = false;
    this.kills = 0; this.damageDealt = 0; this.placement = 0; this.deathTime = 0; this.killer = null;
    this.fireCd = 0; this.reloadT = 0; this.reloadTotal = 0; this.equipT = 0; this.bloom = 0;
    this.kickPitch = 0; this.kickYaw = 0; this.lastShotT = -99; this.lastDamageT = -99; this.lastAttacker = null;
    this.using = null; this.scoped = false; this.pickupFlash = null; this.swingT = 0;
    this._fireBuf = 0; this._pc = false; this._pj = false;
    this.stormDmgAcc = 0; this.glideOpen = false; this.moveAnim = 0; this.landedT = -99; this.aimMode = 0;
    this.eyeY = this.y + P.eye;
    this.inv.slots = [null, null, null, null, null, null, null, null, null]; this.inv.cur = -1;
    this.inv.ammo = { light: 0, medium: 0, heavy: 0, shells: 0 };
    this.inv.cons = { bandage: 0, medkit: 0, mini: 0, big: 0, dash: 0, moon: 0, pad: 0, grapple: 0, webs: 0, gauntlet: 0, rig: 0 };
    if (BR.Powers) BR.Powers.reset(this);
  };

  Fighter.prototype.eyeHeight = function () { return this.crouching || this.sliding ? P.crouchEye : P.eye; };

  Fighter.prototype.onEquip = function () {
    var it = this.inv.current();
    this.reloadT = 0;
    this.equipT = it ? C.WEAPONS[it.wtype].equip : 0.25;
    this.scoped = false;
  };

  Fighter.prototype.currentWeaponDef = function () {
    var it = this.inv.current(); return it ? C.WEAPONS[it.wtype] : null;
  };

  /* ---------------------------------------------------------------- damage */
  Fighter.prototype.takeDamage = function (amount, attacker, cause, head, game, hx, hy, hz) {
    if (!this.alive || amount <= 0) return false;
    if (attacker && attacker !== this && game.teamSize > 1 && attacker.team === this.team) return false;      // no friendly fire
    if (BR.Powers && game && (this.ward > 0 || this.rig)) { amount = BR.Powers.absorb(this, amount, game); if (amount <= 0) return false; }
    var sh = Math.min(this.shield, amount);
    this.shield -= sh;
    var rest = amount - sh;
    this.health -= rest;
    if (this.state === 'staging' && this.health < 1) this.health = 1;          // practice island: damage shows, but you can't be eliminated
    this.lastDamageT = game.time;
    if (attacker && attacker !== this) {
      this.lastAttacker = attacker;
      attacker.damageDealt += amount;
      if (this.ai && this.ai.onDamaged) this.ai.onDamaged(attacker, amount, game);
      if (attacker && game && game.teamSize > 1 && game.teams[this.team]) { var tm = game.teams[this.team]; for (var ti = 0; ti < tm.length; ti++) if (tm[ti] !== this && tm[ti].ai && tm[ti].alive && tm[ti].ai.allyHit) tm[ti].ai.allyHit(this, attacker, game); }
    }
    game.events.push({
      type: 'damage', victim: this.id, attacker: attacker ? attacker.id : -1, amount: amount, head: !!head, shieldOnly: rest <= 0,
      x: hx !== undefined ? hx : this.x, y: hy !== undefined ? hy : this.y + 1.2, z: hz !== undefined ? hz : this.z,
      ax: attacker ? attacker.x : this.x, az: attacker ? attacker.z : this.z, cause: cause
    });
    if (this.health <= 0) { this.health = 0; this.die(attacker, cause, game); return true; }
    return false;
  };

  Fighter.prototype.die = function (killer, cause, game) {
    if (!this.alive) return;
    this.alive = false; this.state = 'dead'; this.hittable = false; this.using = null; this.sliding = false;
    this.deathTime = game.time; this.killer = killer || null; this.cause = cause;
    this.vx *= 0.3; this.vz *= 0.3;
    if (killer && killer !== this) killer.kills++;
    game.onDeath(this, killer, cause);
  };

  /* ---------------------------------------------------------------- main step */
  Fighter.prototype.step = function (dt, game) {
    if (!this.alive) return;
    var inp = this.input; this._dt = dt;
    this.px = this.x; this.py = this.y; this.pz = this.z;
    if (this.dashT > 0) this.dashT -= dt;
    if (this.moonT > 0) this.moonT -= dt;
    if (this.hookCd > 0) this.hookCd -= dt;
    if (BR.Powers) BR.Powers.pre(this, dt, game);
    if (this.hook) { if (this.state === 'ground') this.stepHook(dt, game); else this.hook = null; }
    if (this.state === 'staging' && game.time - this.lastDamageT > 2.5 && (this.health < 100 || this.shield < 100)) { this.health = 100; this.shield = 100; }   // infinite health on the practice island
    if (this.swing) { BR.Powers.stepSwing(this, dt, game); if (this.state === 'ground') this.stepCombat(dt, game); BR.Powers.post(this, dt, game); this.finishStep(); return; }
    if (this.mantle) { this.stepMantle(dt, game); this.finishStep(); return; }
    switch (this.state) {
      case 'bus': break;
      case 'freefall': case 'glide': this.stepAir(dt, game); break;
      default: this.stepGround(dt, game);
    }
    if (this.state === 'ground' || this.state === 'staging') this.stepCombat(dt, game);
    else { this.fireCd = Math.max(0, this.fireCd - dt); this.bloom = Math.max(0, this.bloom - dt * 2); }
    if (BR.Powers) BR.Powers.post(this, dt, game);
    this.finishStep();
  };

  Fighter.prototype.finishStep = function () {
    var inp = this.input, dt = this._dt || 1 / 60;
    // recover recoil kick (visual, consumed by camera / bot aim)
    this.kickPitch = U.damp(this.kickPitch, 0, 7, dt);
    this.kickYaw = U.damp(this.kickYaw, 0, 7, dt);
    this.eyeY = U.damp(this.eyeY, this.y + this.eyeHeight(), 18, dt);
    // clear edge-triggered inputs
    inp.jumpPressed = false; inp.firePressed = false; inp.reload = false; inp.select = -9; inp.cycle = 0; inp.use = null; inp.cancel = false; inp.buildToggle = false; inp.matCycle = 0; inp.ability = false;
  };

  /* ---------------------------------------------------------------- air (skydive + glider) */
  Fighter.prototype.stepAir = function (dt, game) {
    var inp = this.input, col = game.world.col, gliding = this.state === 'glide';
    var fwd = inp.fwd, str = inp.strafe;
    var sy = Math.sin(inp.aimYaw), cy = Math.cos(inp.aimYaw);
    var hs, vyT;
    if (!gliding) {
      hs = 12 + 24 * Math.max(fwd, 0) - 7 * Math.max(-fwd, 0);
      vyT = -P.freefallSink - (P.freefallDive - P.freefallSink) * Math.max(fwd, 0) + 14 * Math.max(-fwd, 0);
    } else {
      hs = P.glideSpeed + 7 * Math.max(fwd, 0) - 11 * Math.max(-fwd, 0);
      vyT = -P.glideSink - 2.2 * Math.max(fwd, 0) + 2.2 * Math.max(-fwd, 0);
    }
    // forward = (sin,cos), right = (-cos, sin)
    var tx = (sy * 1.0 + (-cy) * str * 0.6) * hs, tz = (cy * 1.0 + sy * str * 0.6) * hs;
    if (fwd <= 0 && Math.abs(str) < 0.05 && !gliding) { tx *= 0.3; tz *= 0.3; }
    var k = 1 - Math.exp(-3.2 * dt);
    this.vx += (tx - this.vx) * k; this.vz += (tz - this.vz) * k;
    this.vy += (vyT - this.vy) * (1 - Math.exp(-4.5 * dt));
    this.gravityScale = 0; this.collide = true;
    // glider deployment
    var ground = col.floorAt(this.x, this.z), alt = this.y - ground, safe = C.MATCH.glideDeployAlt;
    if (gliding) {
      if (inp.jumpPressed && alt > safe + 15) { this.state = 'freefall'; game.events.push({ type: 'glider', id: this.id, off: true }); }    // close the glider to dive again
    } else if (inp.jumpPressed || alt < safe) { this.state = 'glide'; game.events.push({ type: 'glider', id: this.id }); }
    var landed = col.move(this, dt);
    this.vy = Math.max(this.vy, -120);
    this.yaw = U.wrap(this.yaw + U.wrap(Math.atan2(this.vx, this.vz) - this.yaw) * Math.min(1, dt * 4));
    this.h = P.height;
    if (this.onGround) {
      this.state = 'ground'; this.gravityScale = 1; this.vx *= 0.2; this.vz *= 0.2; this.vy = 0; this.hittable = true; this.landedT = game.time;
      game.events.push({ type: 'land', id: this.id, x: this.x, y: this.y, z: this.z });
    }
  };

  /* ---------------------------------------------------------------- ground locomotion */
  /* ---------------------------------------------------------------- mantle / vault (windows, low walls, ledges) */
  Fighter.prototype.tryMantle = function (game, dirx, dirz) {
    var col = game.world.col, y = this.y, i, d, px, pz, top = -1e9, ledgeD = 0;
    for (i = 0; i < 3; i++) {                                              // find a ledge just ahead (window sills, low walls, crates, rooftops)
      d = 0.45 + i * 0.2; px = this.x + dirx * d; pz = this.z + dirz * d;
      var t = col.supportY(px, pz, 0.2, y + 1.95);
      if (t > y + 0.62 && t - y <= 1.75) { top = t; ledgeD = d; break; }
    }
    if (top < -1e8) return false;
    if (col.ceilingY(this.x + dirx * ledgeD, this.z + dirz * ledgeD, 0.22, top + 0.05, top + 0.95) < 1e8) return false;       // need crouch-height room over the ledge (a one-tile edited window is 1 m)
    var land = null, flat = null;
    for (d = ledgeD + 0.5; d <= ledgeD + 2.4; d += 0.2) {
      var lx = this.x + dirx * d, lz = this.z + dirz * d;
      var sup = Math.max(col.supportY(lx, lz, 0.28, top + 0.4), col.floorAt(lx, lz));
      if (col.ceilingY(lx, lz, 0.28, sup + 0.05, sup + P.height) < 1e8) { if (sup < top - 0.45) continue; else continue; }
      if (sup < top - 0.5 && top - sup < 3.4) { land = { x: lx, y: sup, z: lz }; break; }                 // drop on the far side: vault through
      if (!flat && Math.abs(sup - top) < 0.2 && d >= ledgeD + 0.5) flat = { x: lx, y: sup, z: lz };         // flat top: climb onto it
    }
    if (!land) land = flat;
    if (!land) return false;
    // path blocked by something tall in between? (window frame etc. is fine because we skip collision while vaulting)
    this.mantle = { t: 0, dur: 0.38 + Math.min(0.3, (top - y) * 0.2), sx: this.x, sy: y, sz: this.z, ux: this.x + dirx * (ledgeD + 0.15), uy: top, uz: this.z + dirz * (ledgeD + 0.15), ex: land.x, ey: land.y, ez: land.z };
    this.sliding = false; this.using = null; this.reloadT = 0; this.scoped = false; this.hook = null;
    game.events.push({ type: 'mantle', id: this.id, x: this.x, y: this.y, z: this.z });
    return true;
  };
  Fighter.prototype.stepMantle = function (dt, game) {
    var m = this.mantle; m.t += dt;
    var k = Math.min(1, m.t / m.dur);
    var a = k < 0.55 ? U.smooth(0, 0.55, k) : 1, b = k < 0.55 ? 0 : U.smooth(0.55, 1, k);
    // phase 1: up to the ledge, phase 2: over it and down
    if (k < 0.55) { this.x = m.sx + (m.ux - m.sx) * a * 0.6; this.z = m.sz + (m.uz - m.sz) * a * 0.6; this.y = m.sy + (m.uy - m.sy) * a; }
    else { var x1 = m.sx + (m.ux - m.sx) * 0.6, z1 = m.sz + (m.uz - m.sz) * 0.6; this.x = x1 + (m.ex - x1) * b; this.z = z1 + (m.ez - z1) * b; this.y = m.uy + (m.ey - m.uy) * b; }
    this.vx = this.vz = this.vy = 0; this.onGround = false; this.collide = false;
    this.yaw = Math.atan2(m.ex - m.sx, m.ez - m.sz);
    this.speedXZ = 2;
    if (k >= 1) { this.mantle = null; this.collide = true; this.x = m.ex; this.z = m.ez; this.y = m.ey; this.onGround = true; this.vx = this.vz = 0; }
  };

  Fighter.prototype.stepGround = function (dt, game) {
    var inp = this.input, col = game.world.col, ter = game.world.terrain;
    var staging = this.state === 'staging';
    if (inp.jumpPressed && !this.swimming && !this.mantle && !this.hook && this.state === 'ground') {
      var mx0 = inp.mx, mz0 = inp.mz, ml = Math.sqrt(mx0 * mx0 + mz0 * mz0);
      if (ml < 0.1) { mx0 = Math.sin(inp.aimYaw); mz0 = Math.cos(inp.aimYaw); ml = 1; }
      if (this.tryMantle(game, mx0 / ml, mz0 / ml)) { inp.jumpPressed = false; return; }
      // falling with nothing to grab: jump opens the glider (mid-match glider)
      if (!this.onGround && this.vy < -7 && this.y - col.floorAt(this.x, this.z) > 7) { this.state = 'glide'; this.gravityScale = 0; game.events.push({ type: 'glider', id: this.id }); inp.jumpPressed = false; return; }
    }
    this.gravityScale = this.moonT > 0 ? C.MOBILITY.moonGrav : 1; this.collide = true; this.onPlatform = staging;
    this.hittable = true;
    var mxz = Math.sqrt(inp.mx * inp.mx + inp.mz * inp.mz);
    var mx = inp.mx, mz = inp.mz;
    if (mxz > 1) { mx /= mxz; mz /= mxz; mxz = 1; }
    var speed = Math.sqrt(this.vx * this.vx + this.vz * this.vz);
    this.swimming = this.y < C.SEA_Y - 0.6 && ter.heightAt(this.x, this.z) < C.SEA_Y - 0.6;
    var crouchEdge = inp.crouch && !this._pc; this._pc = inp.crouch;

    // ---- slide ----
    if (!this.sliding && crouchEdge && this.onGround && speed > 7 && !this.swimming && !this.using) {
      this.sliding = true; this.slideT = 0;
      var nvx = this.vx / speed, nvz = this.vz / speed, s0 = Math.max(speed, P.slideSpeed);
      this.vx = nvx * s0; this.vz = nvz * s0;
      game.events.push({ type: 'slide', id: this.id });
    }
    if (this.sliding) {
      this.slideT += dt;
      var sp = Math.sqrt(this.vx * this.vx + this.vz * this.vz) || 0.001;
      var gx = (ter.heightAt(this.x + 1.2, this.z) - ter.heightAt(this.x - 1.2, this.z)) / 2.4;
      var gz = (ter.heightAt(this.x, this.z + 1.2) - ter.heightAt(this.x, this.z - 1.2)) / 2.4;
      var dec = P.slideDecel * dt;
      this.vx = this.vx / sp * Math.max(0, sp - dec) - gx * 16 * dt;
      this.vz = this.vz / sp * Math.max(0, sp - dec) - gz * 16 * dt;
      sp = Math.sqrt(this.vx * this.vx + this.vz * this.vz);
      // steer slightly
      if (mxz > 0.1) { this.vx += mx * 6 * dt; this.vz += mz * 6 * dt; }
      if (sp < P.slideMin || !inp.crouch || this.slideT > 2.6 || (!this.onGround && this.slideT > 0.25)) this.sliding = false;
      if (inp.jumpPressed && this.onGround) {
        this.sliding = false; this.vy = P.jump * 1.02; this.onGround = false;
      }
    }
    // ---- crouch / stand ----
    var wantCrouch = inp.crouch || this.sliding;
    if (!wantCrouch && this.h < P.height - 0.01) {
      var cy = col.ceilingY(this.x, this.z, P.radius, this.y + this.h - 0.05, this.y + P.height);
      if (cy < 1e8) wantCrouch = true;
    }
    this.crouching = wantCrouch && !this.sliding;
    this.h = this.sliding ? P.slideHeight : (this.crouching ? P.crouchHeight : P.height);
    if (this.swimming) this.h = P.height;

    // ---- target speed ----
    if (!this.sliding) {
      var sprint = inp.sprint && mxz > 0.2 && !inp.ads && !this.crouching && !this.using && !this.swimming && this.state === 'ground';
      var target = this.swimming ? P.swim : (this.crouching ? P.crouch : (sprint ? P.sprint : (inp.ads ? P.aimWalk : P.walk)));
      if (this.using) target = Math.min(target, P.walk * 0.7);
      if (this.dashT > 0) target *= C.MOBILITY.dashMul;
      this.sprinting = sprint;
      var dvx = mx * target - this.vx, dvz = mz * target - this.vz;
      var dl = Math.sqrt(dvx * dvx + dvz * dvz);
      var acc = this.onGround ? (mxz > 0.05 ? P.accel : P.decel) : (mxz > 0.05 ? P.airAccel : 0.6);
      var maxd = acc * dt;
      if (dl > maxd) { dvx *= maxd / dl; dvz *= maxd / dl; }
      this.vx += dvx; this.vz += dvz;
    }
    // ---- jump ----
    if (inp.jumpPressed && this.onGround && !this.swimming && !this.sliding) {
      this.vy = P.jump * (this.moonT > 0 ? C.MOBILITY.moonJump : 1); this.onGround = false;
      game.events.push({ type: 'jump', id: this.id });
    }
    if (this.swimming && inp.jump) this.vy = Math.max(this.vy, 0.5);
    // ---- integrate ----
    var wasGround = this.onGround;
    var landed = col.move(this, dt);
    if (landed > P.fallSafe && !this.swimming && !staging && !(this.moonT > 0) && !this.hook && !(this.noFallT > 0)) {
      var dmg = Math.round((landed - P.fallSafe) * P.fallDmg);
      if (dmg > 0) {
        this.takeDamage(dmg, null, 'fall', false, game);
        game.events.push({ type: 'fall', id: this.id, dmg: dmg });
      }
    } else if (landed > 5) game.events.push({ type: 'landSoft', id: this.id, x: this.x, y: this.y, z: this.z });
    this.speedXZ = Math.sqrt(this.vx * this.vx + this.vz * this.vz);
    if (this.swimming && this.y < C.SEA_Y - 0.9) this.y = Math.max(this.y, C.FLOOR_Y);
    // ---- facing ----
    var aiming = inp.ads || (game.time - this.lastShotT < 1.4) || this.aimMode;
    var wantYaw = this.yaw;
    if (aiming) wantYaw = inp.aimYaw;
    else if (this.speedXZ > 0.6) wantYaw = Math.atan2(this.vx, this.vz);
    var dy = U.wrap(wantYaw - this.yaw);
    this.yaw = U.wrap(this.yaw + dy * Math.min(1, dt * (aiming ? 18 : 12)));
    this.moveAnim += this.speedXZ * dt * 0.9;
  };

  /* ---------------------------------------------------------------- weapons / items */
  Fighter.prototype.startReload = function () {
    var it = this.inv.current();
    if (!it || this.reloadT > 0) return false;
    var W = C.WEAPONS[it.wtype];
    if (it.mag >= Inv.magSize(it) || this.inv.ammo[W.ammo] <= 0) return false;
    this.reloadT = this.reloadTotal = W.reload;
    this.scoped = false;
    return true;
  };

  Fighter.prototype.cancelUse = function () { this.using = null; };

  /* Grapple hook: raycast along the aim, then pull the fighter to the anchor point */
  Fighter.prototype.fireGrapple = function (game) {
    var inp = this.input, MB = C.MOBILITY, cp = Math.cos(inp.aimPitch), dx = Math.sin(inp.aimYaw) * cp, dy = Math.sin(inp.aimPitch), dz = Math.cos(inp.aimYaw) * cp;
    var ox = this.x, oy = this.y + this.eyeHeight(), oz = this.z;
    var h = game.world.col.raycast(ox, oy, oz, dx, dy, dz, MB.hookRange);
    if (!h) return false;
    this.hook = { x: ox + dx * h.t, y: oy + dy * h.t, z: oz + dz * h.t, t: 0 };
    this.hookCd = 0.8; this.sliding = false; this.reloadT = 0;
    game.events.push({ type: 'hook', id: this.id, x: this.hook.x, y: this.hook.y, z: this.hook.z });
    return true;
  };
  Fighter.prototype.stepHook = function (dt, game) {
    var hk = this.hook, MB = C.MOBILITY;
    hk.t += dt;
    var dx = hk.x - this.x, dy = hk.y - (this.y + 1.0), dz = hk.z - this.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    if (d < 2.2 || hk.t > MB.hookMaxT || this.input.jumpPressed || !this.alive) {
      this.hook = null;
      if (d < 2.2) { this.vy = Math.max(this.vy, hk.web ? 11 : 7); if (hk.web) { var hl = Math.sqrt(dx * dx + dz * dz) || 1; this.vx += dx / hl * 4; this.vz += dz / hl * 4; } }   // little hop at the top (web zips vault you over the ledge)
      return;
    }
    var sp = MB.hookSpeed, k = 1 - Math.exp(-9 * dt);
    this.vx += (dx / d * sp - this.vx) * k; this.vz += (dz / d * sp - this.vz) * k; this.vy += (dy / d * sp - this.vy) * k;
    this.onGround = false; this.sliding = false;
  };

  Fighter.prototype.canUse = function (kind) {
    var K = C.CONSUMABLES[kind];
    if (this.inv.cons[kind] <= 0) return false;
    if (K.mob === 'dash') return this.dashT < K.dur * 1.5;                      // another sip extends the buff (cap 2x)
    if (K.mob === 'moon') return this.moonT < K.dur * 1.5;
    if (K.mob === 'pad') return this.state === 'ground' && this.onGround;
    if (K.mob === 'grapple') return this.state === 'ground' && !(this.hookCd > 0);
    if (K.power) return true;
    if (K.mob === 'rig') return this.state === 'ground' && !this.rig;
    return (K.hp > 0 && this.health < K.maxHp) || (K.sh > 0 && this.shield < K.maxSh);
  };

  Fighter.prototype.stepCombat = function (dt, game) {
    var inp = this.input, inv = this.inv;
    this.fireCd = Math.max(0, this.fireCd - dt);
    this.equipT = Math.max(0, this.equipT - dt);
    this.swingT = Math.max(0, this.swingT - dt);
    this._fireBuf = inp.firePressed ? 0.16 : Math.max(0, this._fireBuf - dt);
    var item0 = inv.current();
    var W0 = item0 ? C.WEAPONS[item0.wtype] : null;
    this.bloom = Math.max(0, this.bloom - dt * (W0 ? W0.maxBloom * 0.9 + 0.4 : 1));

    // ---- build mode ----
    if (inp.buildToggle && this.state === 'ground') { this.buildMode = !this.buildMode; this.using = null; this.reloadT = 0; this.scoped = false; if (!this.buildMode) this.onEquip(); game.events.push({ type: 'buildMode', id: this.id, on: this.buildMode }); }
    if (this.buildMode && this.state !== 'ground') this.buildMode = false;
    if (this.buildMode) {
      this.buildCd = Math.max(0, this.buildCd - dt);
      if (inp.select >= 0 && inp.select < BR.Build.PIECES.length) this.buildPiece = inp.select;
      if (inp.matCycle) this.buildMat = (this.buildMat + 1) % BR.Build.MATS.length;
      if (inp.fire && this.buildCd <= 0 && !this.sliding) { this.buildCd = 0.14; BR.Build.place(game, this); }
      return;
    }
    if (BR.Powers && BR.Powers.combat(this, dt, game)) { this.fireCd = Math.max(this.fireCd, 0.1); return; }
    // weapon selection
    var changed = false;
    if (inp.select !== -9) {
      var sel = inp.select >= 0 ? inv.slots[inp.select] : null;
      if ((inp.select === -1 || sel) && inv.cur !== inp.select) { inv.cur = inp.select; changed = true; }       // weapons AND consumables are held; LMB uses a held consumable
    }
    if (inp.cycle) {
      var order = [-1], i;
      for (i = 0; i < inv.slots.length; i++) if (inv.slots[i]) order.push(i);
      var idx = order.indexOf(inv.cur); if (idx < 0) idx = 0;
      idx = (idx + inp.cycle + order.length) % order.length;
      if (order[idx] !== inv.cur) { inv.cur = order[idx]; changed = true; }
    }
    if (changed) { this.onEquip(); this.using = null; }

    var item = inv.current(), W = item ? C.WEAPONS[item.wtype] : null;
    this.scoped = !!(W && W.scope && inp.ads && this.reloadT <= 0 && this.equipT <= 0);

    var held = inv.cur >= 0 && inv.slots[inv.cur] && inv.slots[inv.cur].kind === 'cons' ? inv.slots[inv.cur] : null;
    if (held && inp.firePressed && !this.using && !inp.use && !C.CONSUMABLES[held.ckind].power && !this.isBot) inp.use = held.ckind;
    // consumables
    if (this.using) {
      this.using.t += dt;
      if (inp.cancel || inp.firePressed || this.sliding || this.swimming) this.using = null;
      else if (this.using.t >= this.using.dur) {
        var K = C.CONSUMABLES[this.using.kind];
        if (inv.cons[this.using.kind] > 0) {
          inv.cons[this.using.kind]--; inv.normalize();
          if (K.mob === 'rig') BR.Powers.wearRig(this, game);
          if (K.mob === 'dash') { this.dashT = Math.min(K.dur * 2, this.dashT + K.dur); game.events.push({ type: 'buff', id: this.id, kind: 'dash', left: inv.cons.dash }); }
          if (K.mob === 'moon') { this.moonT = Math.min(K.dur * 2, this.moonT + K.dur); game.events.push({ type: 'buff', id: this.id, kind: 'moon', left: inv.cons.moon }); }
          if (K.hp > 0) this.health = Math.min(Math.max(this.health, K.maxHp), this.health + K.hp);
          if (K.sh > 0) this.shield = Math.min(Math.max(this.shield, K.maxSh), this.shield + K.sh);
          game.events.push({ type: 'healed', id: this.id, kind: this.using.kind });
        }
        this.using = null;
      }
    } else if (inp.use && this.canUse(inp.use)) {
      var K2 = C.CONSUMABLES[inp.use];
      if (K2.power) { this.power = inp.use; inv.cur = inv.slotOf(inp.use); this.onEquip(); }
      else if (K2.mob === 'pad') { if (game.placePad(this)) { inv.cons.pad--; inv.normalize(); } }
      else if (K2.mob === 'grapple') { if (this.fireGrapple(game)) { inv.cons.grapple--; inv.normalize(); } }
      else { this.using = { kind: inp.use, t: 0, dur: K2.time }; this.reloadT = 0; this.scoped = false; }
    }

    // reload
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (changed || !item) this.reloadT = 0;
      else if (this.reloadT <= 0) {
        var need = Inv.magSize(item) - item.mag, take = Math.min(need, inv.ammo[W.ammo]);
        item.mag += take; inv.ammo[W.ammo] -= take;
        game.events.push({ type: 'reloaded', id: this.id });
      }
    } else if (item && !this.using && inp.reload) this.startReload();

    if (this.using) return;
    if (held) return;                                                    // a held consumable is used with LMB (above); it never swings the pickaxe

    // fire
    var wantFire = false;
    if (item) wantFire = W.mode === 'auto' ? inp.fire : this._fireBuf > 0;
    else wantFire = inp.fire;
    if (!wantFire) return;
    if (!item) {
      if (this.fireCd <= 0 && this.equipT <= 0) {
        this.fireCd = 1 / C.PICKAXE.rate; this.swingT = 0.35;
        Combat.melee(game, this);
        this.lastShotT = game.time - 0.9;
      }
      return;
    }
    if (this.equipT > 0 || this.reloadT > 0 || this.fireCd > 0) return;
    if (item.mag <= 0) { if (!this.startReload()) { /* dry */ } this._fireBuf = 0; return; }
    item.mag--;
    this.fireCd = 1 / W.rate;
    this._fireBuf = 0;
    Combat.fire(game, this, item, W);
    if (item.mag <= 0 && this.isBot) this.startReload();
  };

  Fighter.prototype.totalAmmoFor = function (item) {
    return item ? this.inv.ammo[C.WEAPONS[item.wtype].ammo] : 0;
  };

  BR.Fighter = Fighter;
  BR.newInput = newInput;
})(typeof globalThis !== 'undefined' ? globalThis : window);

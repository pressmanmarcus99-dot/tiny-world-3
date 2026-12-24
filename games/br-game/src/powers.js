/* powers.js - season power items (all original designs):
     Tempest Maul   - earned with a 3-win streak ("Worthy"). Press E to call it. LMB lightning, RMB smash, F surge.
     Web gloves     - pickup. Ground + LMB zips you up to a high point, in the air LMB swings, hold RMB to web-glide down.
     Despot Gauntlet- 1% chest find. LMB doom bolt, RMB ward, F quake. Limited charges.
     Aegis Rig      - 1% chest find. Armour, jetpack (hold Space in the air) and F repulsor blast.
   Pure simulation: everything runs on the authoritative game and reports through events. */
(function (G) {
  'use strict';
  var BR = G.BR, U = BR.U, C = BR.C, P = C.P;
  var Pw = BR.Powers = {};

  var CFG = Pw.CFG = {
    maul: { lightning: 40, chain: 22, chainN: 2, chainR: 14, cdL: 0.9, range: 75, structL: 220, smash: 55, smashR: 7, smashCd: 4, smashStruct: 450, surgeCd: 6, surgeSpeed: 38 },
    gauntlet: { bolt: 55, boltR: 4, boltCd: 0.6, struct: 300, ward: 3, wardCd: 9, wardCost: 2, quake: 40, quakeR: 10, quakeCd: 8, quakeCost: 4, range: 85 },
    rig: { hp: 200, fuel: 100, burn: 28, regen: 22, thrust: 46, vmax: 9, blast: 35, blastCd: 1.1 },
    web: { zipRange: 48, zipRise: 5, swingRange: 42, swingRise: 8, slideRange: 55, maxSwing: 7 },
    hammerFly: 1.1
  };
  Pw.NAMES = { maul: 'Tempest Maul', webs: 'Web Gloves', gauntlet: 'Despot Gauntlet', rig: 'Aegis Rig' };

  Pw.reset = function (f) {
    f.power = null; f.worthy = !!f.worthy; f.hammer = false; f.hammerT = 0; f.hammerCd = 0;
    f.rig = null; f.swing = null; f.slide = null; f.noFallT = 0; f.ward = 0; f.jet = false;
    f.pcd = { l: 0, r: 0, f: 0 }; f.webUses = 0;
  };

  function dir(f) {
    var cp = Math.cos(f.input.aimPitch);
    return [Math.sin(f.input.aimYaw) * cp, Math.sin(f.input.aimPitch), Math.cos(f.input.aimYaw) * cp];
  }
  function eye(f) { return f.y + f.eyeHeight(); }
  function fx(game, x, y, z, color, n) { game.events.push({ type: 'powerFx', x: x, y: y, z: z, color: color, n: n || 12 }); }
  function bolt(game, f, x1, y1, z1, color) { game.events.push({ type: 'tracer', x0: f.x + Math.sin(f.yaw) * 0.4, y0: eye(f) - 0.2, z0: f.z + Math.cos(f.yaw) * 0.4, x1: x1, y1: y1, z1: z1, color: color, id: f.id, long: true }); }
  function airborne(f) { if (f.state === 'glide' || f.state === 'freefall') { f.state = 'ground'; f.onGround = false; f.glideOpen = false; f.hittable = true; } }
  function charge(f, kind, n) { var inv = f.inv; n = n || 1; if (inv.cons[kind] < n) return false; inv.cons[kind] -= n; inv.normalize(); if (inv.cons[kind] <= 0) { if (f.power === kind) f.power = null; } return true; }
  function enemyOK(f, g, game) { return g !== f && g.alive && g.hittable && !(game.teamSize > 1 && g.team === f.team); }

  /* area damage to fighters (not teammates) and building pieces */
  Pw.blast = function (game, f, x, y, z, r, dmg, structDmg, cause, knock) {
    var fl = game.fighters, i, g, d, k, hits = 0;
    for (i = 0; i < fl.length; i++) {
      g = fl[i]; if (!enemyOK(f, g, game)) continue;
      d = Math.sqrt((g.x - x) * (g.x - x) + (g.y + 1 - y) * (g.y + 1 - y) + (g.z - z) * (g.z - z));
      if (d > r) continue;
      k = 1 - 0.5 * d / r;
      g.takeDamage(Math.round(dmg * k), f, cause, false, game); hits++;
      if (knock && g.alive) { var dx = g.x - x, dz = g.z - z, l = Math.sqrt(dx * dx + dz * dz) || 1; g.vx += dx / l * knock; g.vz += dz / l * knock; g.vy = Math.max(g.vy, knock * 0.5); g.onGround = false; }
    }
    if (structDmg && BR.Build) BR.Build.near(game.world, x, z, r + 2, function (p) {
      if (p.dead || !p.parts || !p.parts.length) return;
      var dd = Math.sqrt((p.x - x) * (p.x - x) + (p.z - z) * (p.z - z)); if (dd > r + 2) return;
      BR.Build.damage(game.world, p.parts[0], structDmg * (1 - 0.5 * Math.min(1, dd / (r + 2))), game.events, f.id);
    });
    return hits;
  };

  /* ---------------------------------------------------------------- worthy / hammer */
  Pw.callHammer = function (game, f) {
    if (!f.alive || !f.worthy || f.hammerCd > 0 || f.state === 'staging' || f.state === 'bus') return false;
    if (f.power === 'maul' && f.hammerT <= 0) return false;
    f.hammer = true; f.hammerT = CFG.hammerFly; f.hammerCd = 2; f.using = null;
    game.events.push({ type: 'hammerCall', id: f.id, x: f.x, y: f.y, z: f.z });
    return true;
  };

  /* ---------------------------------------------------------------- web anchors */
  function rayHit(game, ox, oy, oz, yaw, pitch, range) {
    var cp = Math.cos(pitch), dx = Math.sin(yaw) * cp, dy = Math.sin(pitch), dz = Math.cos(yaw) * cp;
    var h = game.world.col.raycast(ox, oy, oz, dx, dy, dz, range);
    return h ? { x: ox + dx * h.t, y: oy + dy * h.t, z: oz + dz * h.t, t: h.t } : null;
  }
  function findUp(game, f, range, rise, pitches, yaws, horizMin) {
    var ox = f.x, oy = eye(f), oz = f.z, best = null, bs = 1e9, i, j, h, s;
    for (i = 0; i < yaws.length; i++) for (j = 0; j < pitches.length; j++) {
      h = rayHit(game, ox, oy, oz, f.input.aimYaw + yaws[i], pitches[j], range);
      if (!h || h.y < f.y + rise) continue;
      var hd = Math.sqrt((h.x - f.x) * (h.x - f.x) + (h.z - f.z) * (h.z - f.z)); if (hd < (horizMin || 0)) continue;
      s = h.t + Math.abs(yaws[i]) * 8 + Math.abs(pitches[j] - f.input.aimPitch) * 4;       // nearest high point, leaning toward where you look
      if (s < bs) { bs = s; best = h; }
    }
    return best;
  }
  Pw.findZip = function (game, f) { return findUp(game, f, CFG.web.zipRange, CFG.web.zipRise, [0.35, 0.6, 0.85, 1.1], [0, -0.3, 0.3, -0.6, 0.6, -1, 1], 0); };
  Pw.findSwing = function (game, f) { return findUp(game, f, CFG.web.swingRange, CFG.web.swingRise, [0.55, 0.8, 1.0, 1.2], [0, -0.25, 0.25, -0.5, 0.5], 3); };
  Pw.findSides = function (game, f) {
    var out = [], side, k, h, pit = [0.45, 0.2, -0.05, -0.3];
    for (side = -1; side <= 1; side += 2) {
      h = null;
      for (k = 0; k < pit.length && !h; k++) h = rayHit(game, f.x, eye(f), f.z, f.input.aimYaw + side * 0.95, pit[k], CFG.web.slideRange);
      if (!h) return null; out.push(h);
    }
    return out;
  };

  /* ---------------------------------------------------------------- per-frame hooks */
  /* called at the top of Fighter.step (any state): timers, hammer flight, web actions, jetpack */
  Pw.pre = function (f, dt, game) {
    var inp = f.input, c = f.pcd, w;
    if (c.l > 0) c.l -= dt; if (c.r > 0) c.r -= dt; if (c.f > 0) c.f -= dt;
    if (f.hammerCd > 0) f.hammerCd -= dt;
    if (f.noFallT > 0) f.noFallT -= dt;
    if (f.ward > 0) f.ward -= dt;
    if (f.power === 'maul') f.noFallT = Math.max(f.noFallT, 0.5);

    // hammer flies to its owner
    if (f.hammerT > 0) {
      f.hammerT -= dt;
      if (f.hammerT <= 0) {
        f.power = 'maul'; f.hammerT = 0; f.using = null; f.reloadT = 0; f.scoped = false;
        game.events.push({ type: 'hammerArrive', id: f.id, x: f.x, y: f.y, z: f.z });
        Pw.blast(game, f, f.x, f.y, f.z, 5, 25, 0, 'Tempest Maul', 8);
      }
    }
    // selecting a normal weapon / pickaxe puts the power away
    if (f.power && inp.select !== -9 && inp.select !== undefined) {
      var sel = inp.select >= 0 ? f.inv.slots[inp.select] : null;
      var K = sel && sel.kind === 'cons' ? C.CONSUMABLES[sel.ckind] : null;
      if (K && K.power) { f.power = sel.ckind; f.inv.cur = inp.select; inp.select = -9; f.using = null; f.onEquip(); }
      else if (f.power !== 'rig') f.power = null;
    }
    if (f.power === 'webs' && !f.alive) f.power = null;
    if (f.power && f.power !== 'maul' && f.inv.cons[f.power] <= 0) f.power = null;

    // ---- web gloves
    if (f.power === 'webs' && f.alive && (f.state === 'ground' || f.state === 'glide' || f.state === 'freefall')) {
      w = CFG.web;
      if (f.swing) {
        if (!inp.fire || f.swing.t > w.maxSwing) Pw.endSwing(f, game, true);
      } else if (inp.firePressed && !f.hook) {
        var onG = f.state === 'ground' && f.onGround;
        var a = onG ? Pw.findZip(game, f) : Pw.findSwing(game, f);
        if (!a && onG) a = null;
        if (a && f.inv.cons.webs > 0) {
          charge(f, 'webs');
          f.webUses++; game.events.push({ type: 'web', id: f.id, x: a.x, y: a.y, z: a.z, kind: onG ? 'zip' : 'swing' });
          if (onG) { f.hook = { x: a.x, y: a.y, z: a.z, t: 0, web: true }; f.hookCd = 0.6; f.noFallT = 3.2; f.sliding = false; f.reloadT = 0; }
          else { airborne(f); f.slide = null; f.swing = { x: a.x, y: a.y, z: a.z, len: Math.max(6, a.t * 0.9), t: 0 }; f.noFallT = 4; }
        } else game.events.push({ type: 'webMiss', id: f.id });
      }
      if (!f.swing && !f.slide && inp.ads && !(f.state === 'ground' && f.onGround) && f.inv.cons.webs > 0 && !f.hook) {
        var sd = Pw.findSides(game, f);
        if (sd) { charge(f, 'webs'); airborne(f); f.slide = { a: sd[0], b: sd[1], t: 0 }; f.noFallT = 5; f.webUses++; game.events.push({ type: 'web', id: f.id, x: sd[0].x, y: sd[0].y, z: sd[0].z, x2: sd[1].x, y2: sd[1].y, z2: sd[1].z, kind: 'slide' }); }
        else if (inp.adsPressedT === undefined) game.events.push({ type: 'webMiss', id: f.id, two: 1 });
      }
    }
    if (f.slide && (!inp.ads || (f.state === 'ground' && f.onGround) || f.power !== 'webs')) { f.slide = null; game.events.push({ type: 'webOff', id: f.id }); }
    if (f.swing && f.state === 'ground' && f.onGround && f.swing.t > 0.2) Pw.endSwing(f, game, false);

    // ---- aegis rig jetpack (works while airborne, including under the glider)
    f.jet = false;
    if (f.rig && f.alive) {
      var R = CFG.rig, airb = (f.state === 'ground' && !f.onGround) || f.state === 'glide' || f.state === 'freefall';
      if (airb && inp.jump && f.rig.fuel > 0 && !f.swing) {
        if (f.state !== 'ground') airborne(f);
        f.vy = Math.min(R.vmax, f.vy + R.thrust * dt); f.rig.fuel = Math.max(0, f.rig.fuel - R.burn * dt); f.jet = true; f.noFallT = Math.max(f.noFallT, 1.5);
        f.onGround = false;
      } else if (f.state === 'ground' && f.onGround) f.rig.fuel = Math.min(R.fuel, f.rig.fuel + R.regen * dt);
    }
  };

  Pw.endSwing = function (f, game, boost) {
    if (!f.swing) return; f.swing = null;
    if (boost) { f.vx *= 1.12; f.vz *= 1.12; f.vy += 3.5; }
    f.noFallT = Math.max(f.noFallT, 2.5);
    game.events.push({ type: 'webOff', id: f.id });
  };

  /* pendulum movement replaces the normal movement step while a web is holding you */
  Pw.stepSwing = function (f, dt, game) {
    var s = f.swing, inp = f.input, col = game.world.col;
    s.t += dt;
    f.vy -= P.gravity * dt;
    f.vx += inp.mx * 9 * dt; f.vz += inp.mz * 9 * dt;
    var dx = f.x - s.x, dy = f.y + 1 - s.y, dz = f.z - s.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    if (d > s.len) {
      var rx = dx / d, ry = dy / d, rz = dz / d, vr = f.vx * rx + f.vy * ry + f.vz * rz;
      if (vr > 0) { f.vx -= vr * rx; f.vy -= vr * ry; f.vz -= vr * rz; }
      var pull = (d - s.len) * 6; f.vx -= rx * pull * dt * 6; f.vy -= ry * pull * dt * 6; f.vz -= rz * pull * dt * 6;
    }
    var sp = Math.sqrt(f.vx * f.vx + f.vy * f.vy + f.vz * f.vz); if (sp > 42) { var k = 42 / sp; f.vx *= k; f.vy *= k; f.vz *= k; }
    f.onGround = false;
    col.move(f, dt);
    dx = f.x - s.x; dy = f.y + 1 - s.y; dz = f.z - s.z; d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    if (d > s.len + 0.4) { var cc = (d - s.len - 0.4) * 0.6 / d; f.x -= dx * cc; f.y -= dy * cc; f.z -= dz * cc; }      // keep the rope from stretching
    f.speedXZ = Math.sqrt(f.vx * f.vx + f.vz * f.vz);
    if (f.speedXZ > 1) f.yaw = U.wrap(f.yaw + U.wrap(Math.atan2(f.vx, f.vz) - f.yaw) * Math.min(1, dt * 10));
    if (f.onGround) Pw.endSwing(f, game, false);
  };

  /* after the normal movement: web-glide caps the fall speed */
  Pw.post = function (f, dt, game) {
    if (f.slide) {
      f.slide.t += dt;
      var alt = f.y - game.world.col.floorAt(f.x, f.z, f.y + 1);
      var cap = alt < 14 ? -2.2 : -3.4;
      if (f.vy < cap) f.vy = cap;
      f.vx *= 1 - Math.min(1, dt * 0.6); f.vz *= 1 - Math.min(1, dt * 0.6);
    }
  };

  /* damage hook: ward bubble and rig armour. Returns the remaining damage (0 = fully absorbed). */
  Pw.absorb = function (f, amount, game) {
    if (f.ward > 0) { game.events.push({ type: 'powerFx', x: f.x, y: f.y + 1, z: f.z, color: 0x66ff99, n: 6 }); return 0; }
    if (f.rig && f.rig.hp > 0 && amount > 0) {
      var take = Math.min(f.rig.hp, amount); f.rig.hp -= take; amount -= take;
      game.events.push({ type: 'rigHit', id: f.id, hp: Math.round(f.rig.hp) });
      if (f.rig.hp <= 0) { f.rig = null; game.events.push({ type: 'rigBroken', id: f.id, x: f.x, y: f.y + 1, z: f.z }); }
    }
    return amount;
  };

  /* ---------------------------------------------------------------- combat: wielded powers and the ability key */
  /* returns true when a wielded power consumed the frame (no normal weapon fire) */
  Pw.combat = function (f, dt, game) {
    var inp = f.input, c = f.pcd, d, ox = f.x, oy = eye(f), oz = f.z, M = CFG.maul, Gn = CFG.gauntlet, Rg = CFG.rig, res, i, g, r;
    // ability key
    if (inp.ability) {
      if (f.rig && c.f <= 0 && f.power !== 'maul' && f.power !== 'gauntlet') {
        c.f = Rg.blastCd; d = dir(f);
        res = BR.Combat.trace(game, f, ox, oy, oz, d[0], d[1], d[2], 90);
        var hx = ox + d[0] * (res.kind === 'none' ? 90 : res.t), hy = oy + d[1] * (res.kind === 'none' ? 90 : res.t), hz = oz + d[2] * (res.kind === 'none' ? 90 : res.t);
        bolt(game, f, hx, hy, hz, 0x57e6ff); fx(game, hx, hy, hz, 0x57e6ff, 10);
        Pw.blast(game, f, hx, hy, hz, 2.5, Rg.blast, 80, 'Aegis Repulsor', 0);
      } else if (f.power === 'maul' && c.f <= 0) {
        c.f = M.surgeCd; d = dir(f); airborne(f); f.onGround = false;
        f.vx = d[0] * M.surgeSpeed; f.vz = d[2] * M.surgeSpeed; f.vy = 7 + Math.max(0, d[1]) * 26; f.noFallT = 3; f.sliding = false;
        game.events.push({ type: 'surge', id: f.id, x: f.x, y: f.y, z: f.z });
      } else if (f.power === 'gauntlet' && c.f <= 0 && f.inv.cons.gauntlet >= Gn.quakeCost) {
        c.f = Gn.quakeCd; charge(f, 'gauntlet', Gn.quakeCost);
        Pw.blast(game, f, f.x, f.y, f.z, Gn.quakeR, Gn.quake, 250, 'Despot Quake', 14);
        fx(game, f.x, f.y + 0.3, f.z, 0x66ff99, 30); game.events.push({ type: 'quake', id: f.id, x: f.x, y: f.y, z: f.z, r: Gn.quakeR });
      }
    }
    if (!f.power || f.power === 'rig') return false;
    if (f.hammerT > 0) return true;
    if (f.power === 'webs') return true;                       // LMB/RMB are handled in pre()
    f.using = null; f.reloadT = 0; f.scoped = false;
    if (f.power === 'maul') {
      if (inp.fire && c.l <= 0) {
        c.l = M.cdL; d = dir(f);
        res = BR.Combat.trace(game, f, ox, oy, oz, d[0], d[1], d[2], M.range);
        var tt = res.kind === 'none' ? M.range : res.t, px = ox + d[0] * tt, py = oy + d[1] * tt, pz = oz + d[2] * tt;
        bolt(game, f, px, py, pz, 0x9fe8ff); fx(game, px, py, pz, 0xbfefff, 14);
        game.events.push({ type: 'thunder', x: px, y: py, z: pz });
        if (res.fighter) {
          g = res.fighter; g.takeDamage(M.lightning, f, 'Tempest Maul', res.head, game);
          var n = 0; for (i = 0; i < game.fighters.length && n < M.chainN; i++) {
            r = game.fighters[i]; if (r === g || !enemyOK(f, r, game)) continue;
            if (Math.sqrt((r.x - g.x) * (r.x - g.x) + (r.z - g.z) * (r.z - g.z)) < M.chainR) { r.takeDamage(M.chain, f, 'Tempest Maul', false, game); bolt2(game, g, r); n++; }
          }
        } else if (res.struct) { if (res.struct.group && BR.Build) BR.Build.damage(game.world, res.struct, M.structL, game.events, f.id); else if (game.world.damageStructure) game.world.damageStructure(res.struct, M.structL, game.events, f.id); }
        else Pw.blast(game, f, px, py, pz, 3, 18, 120, 'Tempest Maul', 0);
        f.swingT = 0.25; f.lastShotT = game.time;
      }
      if (inp.ads && c.r <= 0 && !f.sliding) {
        c.r = M.smashCd; Pw.blast(game, f, f.x, f.y, f.z, M.smashR, M.smash, M.smashStruct, 'Tempest Smash', 12);
        fx(game, f.x, f.y + 0.3, f.z, 0xbfefff, 26); game.events.push({ type: 'quake', id: f.id, x: f.x, y: f.y, z: f.z, r: M.smashR });
        f.vy = Math.max(f.vy, 6); f.onGround = false; f.swingT = 0.4;
      }
    } else if (f.power === 'gauntlet') {
      if (f.inv.cons.gauntlet <= 0) { f.power = null; return false; }
      if (inp.fire && c.l <= 0) {
        c.l = Gn.boltCd; charge(f, 'gauntlet'); d = dir(f);
        res = BR.Combat.trace(game, f, ox, oy, oz, d[0], d[1], d[2], Gn.range);
        var t2 = res.kind === 'none' ? Gn.range : res.t, qx = ox + d[0] * t2, qy = oy + d[1] * t2, qz = oz + d[2] * t2;
        bolt(game, f, qx, qy, qz, 0x66ff99); fx(game, qx, qy, qz, 0x66ff99, 18);
        Pw.blast(game, f, qx, qy, qz, Gn.boltR, Gn.bolt, Gn.struct, 'Despot Gauntlet', 5);
        f.lastShotT = game.time; f.swingT = 0.2;
      }
      if (inp.ads && c.r <= 0 && f.inv.cons.gauntlet >= Gn.wardCost && f.ward <= 0) {
        c.r = Gn.wardCd; charge(f, 'gauntlet', Gn.wardCost); f.ward = Gn.ward; game.events.push({ type: 'ward', id: f.id, x: f.x, y: f.y, z: f.z, t: Gn.ward });
      }
    }
    return true;
  };
  function bolt2(game, a, b) { game.events.push({ type: 'tracer', x0: a.x, y0: a.y + 1.2, z0: a.z, x1: b.x, y1: b.y + 1.2, z1: b.z, color: 0x9fe8ff, id: -1, long: false }); }

  /* the suit is "worn" by using the item: armour + jetpack until the armour is destroyed */
  Pw.wearRig = function (f, game) {
    f.rig = { hp: CFG.rig.hp, max: CFG.rig.hp, fuel: CFG.rig.fuel };
    game.events.push({ type: 'rigOn', id: f.id, x: f.x, y: f.y, z: f.z });
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

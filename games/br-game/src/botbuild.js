/* botbuild.js - building, editing and tactical decisions for bots. Strength scales with the hidden difficulty (bot.diff, 0..1):
     >= 0.15  bots can build at all and gather materials          >= 0.45  box up to heal when hurt, ramp up to higher ground
     >= 0.20  drop a defensive wall when they are being shot      >= 0.60  edit walls (peek windows) and cut a door to leave a box
     >= 0.55  build a fort in the final circles                   >= 0.75  triple-wall shield, ramp-rush an enemy, faster build speed
   Bots do not swing a pickaxe: materials arrive as a steady trickle while they are not fighting (an abstraction of farming). */
(function (G) {
  'use strict';
  var BR = G.BR, U = BR.U;
  var BB = BR.BotBuild = {};

  BB.init = function (b) {
    var d = b.diff, f = b.f;
    b.canBuild = d >= 0.15;
    b.bq = []; b.bT = 0; b.mine = []; b.box = null; b.rampT = 0; b.rampDir = null; b.wallT = -99; b.peek = null; b.farmAcc = 0; b.fortDone = false; b.exitT = 0; b.edits = 0; b.built = 0;
    if (b.canBuild && f.mats) { f.mats.wood = Math.round(30 + 330 * d); f.mats.brick = d > 0.5 ? Math.round(150 * d) : 0; f.mats.metal = d > 0.7 ? Math.round(120 * d) : 0; }
  };

  function interval(b) { return 0.36 - 0.27 * b.diff; }            // seconds between placements (0.36 s casual .. 0.09 s pro)
  function cellOf(f) { return [Math.floor(f.x / BR.Build.GRID), Math.floor(f.z / BR.Build.GRID)]; }
  function edgeToward(dx, dz) { return Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 0) : (dz > 0 ? 3 : 2); }
  function axisDir(dx, dz) { return Math.abs(dx) > Math.abs(dz) ? [dx > 0 ? 1 : -1, 0] : [0, dz > 0 ? 1 : -1]; }
  function level(b, game) {
    var f = b.f, w = game.world, B = BR.Build, c = cellOf(f), ref = B.refNear(w, c[0] * 4 + 2, f.y, c[1] * 4 + 2);
    return { k: Math.max(0, Math.round((f.y - ref) / B.LEVEL)), ref: ref, cx: c[0], cz: c[1] };
  }
  function pickMat(b) {
    var f = b.f, order = b.diff > 0.5 ? [2, 1, 0] : [0, 1, 2], i;
    for (i = 0; i < 3; i++) if (f.mats[BR.Build.MATS[order[i]].key] >= BR.Build.COST) { f.buildMat = order[i]; return true; }
    return false;
  }
  function totalMats(f) { return f.mats.wood + f.mats.brick + f.mats.metal; }

  /* ---- queue helpers (each entry is one placement) ---- */
  BB.queueWall = function (b, game, enemy) {
    var f = b.f, L = level(b, game), dx = enemy.x - (L.cx * 4 + 2), dz = enemy.z - (L.cz * 4 + 2), e = edgeToward(dx, dz);
    b.bq.push({ kind: 'wall', edge: e, k: L.k, cx: L.cx, cz: L.cz, ref: L.ref });
    if (b.diff >= 0.75) {                                          // triple shield: the two side edges too
      var sides = e < 2 ? [2, 3] : [0, 1];
      for (var i = 0; i < 2; i++) b.bq.push({ kind: 'wall', edge: sides[i], k: L.k, cx: L.cx, cz: L.cz, ref: L.ref });
    }
    b.wallT = game.time;
  };
  BB.queueBox = function (b, game, enemy) {
    var L = level(b, game), dx = enemy ? enemy.x - (L.cx * 4 + 2) : 1, dz = enemy ? enemy.z - (L.cz * 4 + 2) : 0, e = edgeToward(dx, dz), order = [e], i;
    for (i = 0; i < 4; i++) if (i !== e) order.push(i);
    for (i = 0; i < 4; i++) b.bq.push({ kind: 'wall', edge: order[i], k: L.k, cx: L.cx, cz: L.cz, ref: L.ref });
    b.bq.push({ kind: 'floor', edge: 0, k: L.k + 1, cx: L.cx, cz: L.cz, ref: L.ref });
    b.box = { cx: L.cx, cz: L.cz, k: L.k, ref: L.ref, t: game.time, pieces: [] };
    b.wallT = game.time;
  };
  BB.queueRamps = function (b, game, enemy, n) {
    var L = level(b, game), ad = axisDir(enemy.x - b.f.x, enemy.z - b.f.z);
    for (var i = 0; i < n; i++) b.bq.push({ kind: 'ramp', cx: L.cx + ad[0] * (i + 1), cz: L.cz + ad[1] * (i + 1), k: L.k + i, dirx: ad[0], dirz: ad[1], ref: L.ref });
    b.rampDir = ad; b.rampT = 0.55 * n + 1.2;
  };

  /* ---- execute the queue ---- */
  function step(b, dt, game) {
    var f = b.f, B = BR.Build;
    b.bT -= dt;
    if (!b.bq.length || b.bT > 0 || f.state !== 'ground' || f.using) return;
    var q = b.bq.shift();
    if (!pickMat(b)) { b.bq.length = 0; return; }
    var piece = B.placeAt(game, f, q.kind, q.cx, q.cz, q.k, q.edge, q.dirx, q.dirz, q.ref);
    if (piece) { b.mine.push(piece); if (b.box) b.box.pieces.push(piece); b.built++; if (q.kind === 'wall' && !b.peek) b.lastWall = piece; }
    b.bT = interval(b) * (0.8 + BR.rng.f() * 0.5);
    if (b.mine.length > 24) b.mine.shift();
  }

  /* ---- editing: open a peek window in my wall, or a door in my box ---- */
  function editStep(b, game) {
    var f = b.f, B = BR.Build, now = game.time;
    if (b.peek && now >= b.peek.t) {
      var pc = b.peek.piece; b.peek = null;
      if (pc && !pc.dead) {
        var mask = b.diff >= 0.85 ? B.PRESETS.wall[3].mask : B.PRESETS.wall[1].mask;
        if (B.edit(game, f, pc.id, mask)) b.edits++;
      }
    }
  }
  function openDoor(b, game, towardX, towardZ) {
    var B = BR.Build, f = b.f, best = null, bs = -1e9, i;
    for (i = 0; i < b.mine.length; i++) {
      var p = b.mine[i]; if (p.dead || p.kind !== 'wall' || p.mask) continue;
      var dx = p.x - f.x, dz = p.z - f.z, dd = dx * towardX + dz * towardZ;
      if (Math.abs(dx) + Math.abs(dz) > 3.5) continue;
      if (dd > bs) { bs = dd; best = p; }
    }
    if (best && B.edit(game, f, best.id, B.PRESETS.wall[0].mask)) { b.edits++; return true; }
    return false;
  }

  /* ---- per-tick: farming, queue, edits, movement override ---- */
  BB.update = function (b, dt, game) {
    var f = b.f, inp = f.input;
    if (!b.canBuild || !f.alive || f.state !== 'ground') return;
    if (b.mode !== 'fight' && b.mode !== 'flee') {                 // passive material gathering
      b.farmAcc += dt * (1.2 + 6 * b.diff);
      if (b.farmAcc >= 10) {
        b.farmAcc -= 10;
        var key = b.diff > 0.5 && BR.rng.chance(0.4) ? (BR.rng.chance(0.5) ? 'brick' : 'metal') : 'wood';
        f.mats[key] = Math.min(b.diff > 0.5 ? 500 : 300, f.mats[key] + 10);
      }
    }
    step(b, dt, game); editStep(b, game);
    if (b.rampT > 0 && b.rampDir) {                                // climbing the ramps we just built
      b.rampT -= dt; inp.mx = b.rampDir[0]; inp.mz = b.rampDir[1]; inp.sprint = true;
      if (inp.fire === false && b.target) inp.aimYaw = inp.aimYaw;  // keep aim from the fight logic
    }
    if (b.box && (game.time - b.box.t > 45)) b.box = null;
  };

  /* ---- combat decisions. return true when the bot spent this think on a build tactic ---- */
  BB.combat = function (b, game, tg, d, s) {
    if (!b.canBuild || b.f.state !== 'ground') return false;
    var f = b.f, now = game.time, diff = b.diff, rng = BR.rng, tot = totalMats(f);
    if (b.bq.length) return false;
    var hit = now - f.lastDamageT < 1.0;
    // hurt: box up and heal behind the walls
    if (diff >= 0.45 && (s.critical || (s.lowHp && s.advantage < 0.9)) && tot >= 60 && !b.box && now - b.wallT > 6 && d > 4 && f.inv.cons && (f.inv.cons.medkit + f.inv.cons.bandage + f.inv.cons.mini + f.inv.cons.big > 0)) {
      BB.queueBox(b, game, tg); b.mode = 'heal'; b.coverT = now + 6; return true;
    }
    // higher ground: ramp up when the enemy is clearly above us
    if (diff >= 0.5 && tg.y - f.y > 2.5 && d < 40 && tot >= 40 && now - b.wallT > 5 && rng.chance(0.5)) { BB.queueRamps(b, game, tg, 2); b.wallT = now; return false; }
    // push: ramp-rush a close enemy
    if (diff >= 0.75 && d > 6 && d < 24 && tot >= 60 && now - b.wallT > 8 && s.advantage > 1.0 && rng.chance(0.25)) { BB.queueRamps(b, game, tg, 2); BB.queueWall(b, game, tg); return false; }
    // being shot: drop a wall between us
    if (diff >= 0.2 && hit && tot >= 10 && now - b.wallT > 2.5 + (1 - diff) * 3 && rng.chance(0.3 + 0.7 * diff)) {
      BB.queueWall(b, game, tg);
      if (diff >= 0.6) b.peek = { piece: null, t: now + 0.9 + rng.f() * 0.8, pending: true };
      return false;
    }
    // a pending peek window refers to the wall just placed
    if (b.peek && b.peek.pending && b.lastWall && !b.lastWall.dead && b.bq.length === 0) { b.peek.piece = b.lastWall; b.peek.pending = false; }
    return false;
  };

  /* ---- non-combat strategy: build a fort in the end game, leave a box when safe ---- */
  BB.idle = function (b, game, rotate) {
    if (!b.canBuild || b.f.state !== 'ground' || b.bq.length) return false;
    var f = b.f, now = game.time, alive = game.aliveCount(), tot = totalMats(f);
    // leave the box once nothing is around
    if (b.box && !b.target && now - b.box.t > 3 && !f.using) {
      var gx = b.goal ? b.goal.x - f.x : 1, gz = b.goal ? b.goal.z - f.z : 0, l = Math.hypot(gx, gz) || 1;
      if (b.diff >= 0.6) { if (openDoor(b, game, gx / l, gz / l)) { b.box = null; b.exitT = now; } }
      else if (now - b.box.t > 12) { b.box = null; for (var i = 0; i < b.mine.length; i++) if (!b.mine[i].dead && b.mine[i].kind === 'wall') { BR.Build.remove(game.world, b.mine[i]); } }
    }
    // end game: fortify in the final circles
    if (b.diff >= 0.55 && !b.fortDone && alive <= 8 && game.storm.active && game.storm.phase >= 3 && tot >= 100 && !rotate && !b.box) {
      b.fortDone = true; BB.queueBox(b, game, null); return true;
    }
    return false;
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

/* weapons.js - hitscan combat: spread, falloff, headshots, structures, melee. Pure simulation, emits events. */
(function (G) {
  'use strict';
  var BR = G.BR, U = BR.U, C = BR.C, Inv = BR.Inventory;
  var DEG = Math.PI / 180;

  var Combat = BR.Combat = {};

  var _res = { t: 0, kind: '', fighter: null, head: false, struct: null, nx: 0, ny: 1, nz: 0 };

  Combat.falloff = function (W, dist) {
    var f = W.falloff;
    if (dist <= f[0]) return 1;
    if (dist >= f[1]) return f[2];
    return U.lerp(1, f[2], (dist - f[0]) / (f[1] - f[0]));
  };

  function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
    var lx = cx - ox, ly = cy - oy, lz = cz - oz;
    var tca = lx * dx + ly * dy + lz * dz;
    var d2 = lx * lx + ly * ly + lz * lz - tca * tca;
    if (d2 > r * r) return -1;
    var thc = Math.sqrt(r * r - d2), t = tca - thc;
    if (t < 0) t = tca + thc;
    return t;
  }
  function rayVCyl(ox, oy, oz, dx, dy, dz, cx, cz, r, y0, y1) {
    var A = dx * dx + dz * dz;
    if (A < 1e-9) return -1;
    var ex = ox - cx, ez = oz - cz, B = 2 * (ex * dx + ez * dz), Cc = ex * ex + ez * ez - r * r;
    var disc = B * B - 4 * A * Cc;
    if (disc < 0) return -1;
    var sq = Math.sqrt(disc), t = (-B - sq) / (2 * A);
    if (t < 0) { t = (-B + sq) / (2 * A); if (t < 0) return -1; }
    var y = oy + dy * t;
    if (y >= y0 && y <= y1) return t;
    // top cap
    if (dy < 0 && oy > y1) {
      var tt = (y1 - oy) / dy, px = ox + dx * tt - cx, pz = oz + dz * tt - cz;
      if (px * px + pz * pz <= r * r) return tt;
    }
    return -1;
  }

  /* Cast a bullet ray against the world and fighters. Returns a shared result object. */
  Combat.trace = function (game, shooter, ox, oy, oz, dx, dy, dz, range) {
    var res = _res, best = range;
    res.kind = 'none'; res.fighter = null; res.head = false; res.struct = null;
    var wh = game.world.col.raycast(ox, oy, oz, dx, dy, dz, range);
    if (wh) {
      best = wh.t; res.kind = wh.kind; res.nx = wh.nx; res.ny = wh.ny; res.nz = wh.nz;
      res.struct = (wh.c && wh.c.tag === 'struct') ? wh.c.owner : null;
    }
    var fl = game.fighters;
    for (var i = 0; i < fl.length; i++) {
      var g = fl[i];
      if (g === shooter || !g.alive || !g.hittable || (game.teamSize > 1 && g.team === shooter.team)) continue;
      var cx = g.x - ox, cy = g.y + g.h * 0.5 - oy, cz = g.z - oz;
      var tc = cx * dx + cy * dy + cz * dz;
      if (tc < -1 || tc > best + 1.5) continue;
      var p2 = cx * cx + cy * cy + cz * cz - tc * tc;
      if (p2 > 6) continue;
      var th = raySphere(ox, oy, oz, dx, dy, dz, g.x, g.y + g.h - 0.26, g.z, 0.27);
      var tb = rayVCyl(ox, oy, oz, dx, dy, dz, g.x, g.z, 0.44, g.y, g.y + g.h - 0.45);
      var t = -1, head = false;
      if (th >= 0 && (tb < 0 || th <= tb + 0.02)) { t = th; head = true; }
      else if (tb >= 0) t = tb;
      if (t >= 0 && t < best) { best = t; res.kind = 'fighter'; res.fighter = g; res.head = head; res.struct = null; res.nx = -dx; res.ny = 0; res.nz = -dz; }
    }
    res.t = best;
    return res;
  };

  Combat.muzzle = function (f, out) {
    var yaw = f.input.aimYaw, s = Math.sin(yaw), c = Math.cos(yaw);
    var eyeH = f.h * 0.78;
    out[0] = f.x + s * 0.85 - c * 0.28;
    out[1] = f.y + eyeH - 0.12;
    out[2] = f.z + c * 0.85 + s * 0.28;
    return out;
  };

  var _mz = [0, 0, 0];

  Combat.spreadDeg = function (f, W) {
    var inp = f.input, sp = W.spread;
    if (W.scope && f.scoped) return 0.05;
    if (inp.ads) sp *= W.adsMul;
    if (f.crouching) sp *= 0.7;
    var spd = Math.sqrt(f.vx * f.vx + f.vz * f.vz);
    sp += W.moveSpread * U.sat(spd / C.P.sprint) * (inp.ads ? 0.5 : 1);
    if (!f.onGround) sp += W.moveSpread * 1.2;
    return sp + f.bloom;
  };

  /* shoot one trigger pull; f.input has aim angles + ray origin (ox,oy,oz) */
  Combat.fire = function (game, f, item, W) {
    var inp = f.input, ev = game.events, rng = BR.rng;
    var cp = Math.cos(inp.aimPitch), dirx = Math.sin(inp.aimYaw) * cp, diry = Math.sin(inp.aimPitch), dirz = Math.cos(inp.aimYaw) * cp;
    var ox = inp.ox, oy = inp.oy, oz = inp.oz;
    var spread = Combat.spreadDeg(f, W) * DEG;
    Combat.muzzle(f, _mz);
    var base = Inv.damage(item), totalHit = false, killed = false;
    // basis for spread
    var rx = -Math.cos(inp.aimYaw), rz = Math.sin(inp.aimYaw);          // right
    var ux = -rz * diry, uy = rz * dirx - rx * dirz, uz = rx * diry;   // up = right x forward
    var ul = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1; ux /= ul; uy /= ul; uz /= ul;
    ev.push({ type: 'shot', id: f.id, x: f.x, y: f.y + 1.3, z: f.z, wtype: item.wtype });
    var tracers = 0;
    for (var p = 0; p < W.pellets; p++) {
      var r = Math.sqrt(rng.f()) * spread, a = rng.f() * U.TAU;
      var ax = Math.cos(a) * r, ay = Math.sin(a) * r;
      var dx = dirx + rx * ax + ux * ay, dy = diry + uy * ay, dz = dirz + rz * ax + uz * ay;
      var dl = Math.sqrt(dx * dx + dy * dy + dz * dz); dx /= dl; dy /= dl; dz /= dl;
      var res = Combat.trace(game, f, ox, oy, oz, dx, dy, dz, W.range);
      var t = res.t, hx = ox + dx * t, hy = oy + dy * t, hz = oz + dz * t;
      if (res.kind === 'fighter') {
        var g = res.fighter, dist = t;
        var dmg = base * Combat.falloff(W, dist) * (res.head ? W.head : 1);
        dmg = Math.max(1, Math.round(dmg));
        var wasAlive = g.alive;
        g.takeDamage(dmg, f, W.name, res.head, game, hx, hy, hz);
        totalHit = true;
        if (wasAlive && !g.alive) killed = true;
        ev.push({ type: 'impact', x: hx, y: hy, z: hz, nx: res.nx, ny: res.ny, nz: res.nz, kind: res.head ? 'head' : 'body' });
      } else if (res.kind !== 'none') {
        if (res.struct) {
          var sd = Math.max(1, base * Combat.falloff(W, t) * (W.sdm !== undefined ? W.sdm : 0.6));     // guns are weak against builds, shotguns and snipers are not
          if (game.world.damageStructure(res.struct, sd, ev, f.id)) game.onStructureDestroyed(res.struct);
          ev.push({ type: 'impact', x: hx, y: hy, z: hz, nx: res.nx, ny: res.ny, nz: res.nz, kind: 'struct' });
        } else if (p < 3 || W.pellets === 1) ev.push({ type: 'impact', x: hx, y: hy, z: hz, nx: res.nx, ny: res.ny, nz: res.nz, kind: res.kind === 'terrain' ? 'dirt' : 'world' });
      }
      if (tracers < 4) {
        tracers++;
        ev.push({ type: 'tracer', x0: _mz[0], y0: _mz[1], z0: _mz[2], x1: hx, y1: hy, z1: hz, color: W.tracer, id: f.id, long: W.scope });
      }
    }
    if (f.isPlayer && totalHit) ev.push({ type: 'hitmark', id: f.id, kill: killed });
    // recoil / bloom
    var ads = inp.ads ? 0.75 : 1;
    f.kickPitch += W.recoil * ads * DEG * (0.85 + rng.f() * 0.3);
    f.kickYaw += (rng.f() - 0.5) * 2 * W.recoilYaw * DEG;
    f.bloom = Math.min(W.maxBloom, f.bloom + W.bloom);
    f.lastShotT = game.time;
  };

  /* pickaxe swing */
  Combat.melee = function (game, f) {
    var inp = f.input, ev = game.events, PK = C.PICKAXE;
    var cp = Math.cos(inp.aimPitch), dx = Math.sin(inp.aimYaw) * cp, dy = Math.sin(inp.aimPitch), dz = Math.cos(inp.aimYaw) * cp;
    var ox = f.x, oy = f.y + f.h * 0.75, oz = f.z;
    ev.push({ type: 'swing', id: f.id });
    var bestG = null, bt = PK.reach;
    for (var i = 0; i < game.fighters.length; i++) {
      var g = game.fighters[i];
      if (g === f || !g.alive || !g.hittable || (game.teamSize > 1 && g.team === f.team)) continue;
      var vx = g.x - ox, vz = g.z - oz, d = Math.sqrt(vx * vx + vz * vz);
      if (d > PK.reach + 0.4 || Math.abs(g.y - f.y) > 2.2) continue;
      var dot = (vx * dx + vz * dz) / (d * Math.sqrt(dx * dx + dz * dz) + 1e-6);
      if (dot < 0.55 && d > 0.9) continue;
      if (d < bt + 0.4) { bt = d; bestG = g; }
    }
    if (bestG) {
      bestG.takeDamage(PK.dmg, f, 'Pickaxe', false, game, bestG.x, bestG.y + 1.2, bestG.z);
      ev.push({ type: 'impact', x: bestG.x, y: bestG.y + 1.2, z: bestG.z, nx: 0, ny: 1, nz: 0, kind: 'body' });
      if (f.isPlayer) ev.push({ type: 'hitmark', id: f.id, kill: !bestG.alive });
      return;
    }
    var h = game.world.col.raycast(ox, oy, oz, dx, dy, dz, PK.reach);
    if (h) {
      if (BR.Build && f.mats) { var hv = BR.Build.harvest(f, h); if (hv) ev.push({ type: 'harvest', id: f.id, key: hv.key, n: hv.n, x: ox + dx * h.t, y: oy + dy * h.t, z: oz + dz * h.t }); }
      var s = h.c && h.c.tag === 'struct' ? h.c.owner : null;
      if (s && game.world.damageStructure(s, PK.structDmg, ev, f.id)) game.onStructureDestroyed(s);
      ev.push({ type: 'impact', x: ox + dx * h.t, y: oy + dy * h.t, z: oz + dz * h.t, nx: h.nx, ny: h.ny, nz: h.nz, kind: s ? 'struct' : 'world' });
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

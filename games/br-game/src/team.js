/* team.js - team modes (solo / duos / trios / squads), team colours and Reboot Vans.
   Reboot rules: when a human is eliminated while a human teammate is still alive, they drop a Reboot Card (valid for CARD_LIFE seconds).
   A living teammate collects it by walking over it and takes it to any Reboot Van; standing at the van for REBOOT_TIME seconds brings the
   player back at the van with 100 health and a basic pistol. */
(function (G) {
  'use strict';
  var BR = G.BR, U = BR.U, C = BR.C;
  var T = BR.Team = {};

  T.SIZES = [1, 2, 3, 4];
  T.NAMES = { 1: 'Solo', 2: 'Duos', 3: 'Trios', 4: 'Squads' };
  T.CARD_LIFE = 90;          // seconds a reboot card stays valid
  T.REBOOT_TIME = 4;         // seconds standing at a van
  T.VAN_COOLDOWN = 8;        // seconds before a van can reboot again
  T.VAN_RANGE = 4.6;         // metres from the van centre
  T.CARD_PICKUP = 1.9;
  T.COLORS = [0xe0533d, 0x3d8fe0, 0x4cc26a, 0xe0b53d, 0xa24de0, 0x3dd5d0, 0xe06fb0, 0xf08a3d, 0x6a7fe0, 0x9bd64a, 0xd04a4a, 0x8fa0a8, 0xb0763c, 0x2fa89a, 0xc2c24a];
  T.css = function (hex) { return '#' + ('000000' + hex.toString(16)).slice(-6); };
  T.teamCount = function (size) { return Math.ceil(C.TOTAL_COMBATANTS / size); };
  T.total = function (size) { return size > 1 ? T.teamCount(size) * size : C.TOTAL_COMBATANTS; };
  T.clampSize = function (n) { n = n | 0; return n < 1 ? 1 : (n > 4 ? 4 : n); };

  /* ---- Reboot Vans: nine spread over the island, one per map sector, on flat open ground ---- */
  function clearArea(w, x, z, r) {
    var col = w.col;
    for (var dx = -r; dx <= r; dx += 4) for (var dz = -r; dz <= r; dz += 4) {
      var i = col._ci(x + dx), j = col._ci(z + dz), a = col.cells[j * col.n + i];
      if (a && a.length) return false;
    }
    return true;
  }
  T.placeVans = function (w) {
    var rng = U.RNG((w.seed ^ 0x7ea11) >>> 0), vans = [], terrain = w.terrain, half = 540, sec = (half * 2) / 3, sx, sz, n, id = 0;
    for (sx = 0; sx < 3; sx++) for (sz = 0; sz < 3; sz++) {
      for (n = 0; n < 400; n++) {
        var x = -half + (sx + rng.f()) * sec, z = -half + (sz + rng.f()) * sec, h = terrain.heightAt(x, z);
        if (h < 3 || terrain.slopeAt(x, z) > 0.3 || terrain.padAt(x, z, 6)) continue;
        var flat = true, k;
        for (k = 0; k < 4 && flat; k++) { var ax = x + (k < 2 ? 5 : -5), az = z + (k & 1 ? 5 : -5); if (Math.abs(terrain.heightAt(ax, az) - h) > 1.4) flat = false; }
        if (!flat || !clearArea(w, x, z, 8)) continue;
        var near = false; for (k = 0; k < vans.length; k++) if (T.d2(x, z, vans[k].x, vans[k].z) < 110 * 110) near = true;
        if (near) continue;
        var alongX = rng.chance(0.5);
        vans.push({ id: id++, x: x, y: h, z: z, alongX: alongX, readyAt: 0 });
        break;
      }
    }
    vans.forEach(function (v) { buildVan(w, v); });
    return vans;
  };
  function buildVan(w, v) {                                   // boxes in local (length l, width u) coordinates, mapped to world axes
    function bx(l0, l1, u0, u1, y0, y1, color, collide) {
      var x0 = v.alongX ? v.x + l0 : v.x + u0, x1 = v.alongX ? v.x + l1 : v.x + u1, z0 = v.alongX ? v.z + u0 : v.z + l0, z1 = v.alongX ? v.z + u1 : v.z + l1;
      w.box(x0, v.y + y0, z0, x1, v.y + y1, z1, color, { collide: collide !== false, bottom: false });
    }
    var BODY = 0xe9eef2, STRIPE = 0x14c3ff, DARK = 0x23272d, GLOW = 0x7dfcff;
    bx(-3.0, 1.4, -1.15, 1.15, 0.55, 2.6, BODY);               // cargo box
    bx(1.4, 3.0, -1.1, 1.1, 0.55, 1.75, BODY);                 // cab
    bx(2.1, 2.9, -1.0, 1.0, 1.75, 2.15, 0x7fb4d6, false);      // windscreen
    bx(-3.0, 3.0, -1.18, -1.1, 1.1, 1.5, STRIPE, false); bx(-3.0, 3.0, 1.1, 1.18, 1.1, 1.5, STRIPE, false);
    [[-2.0, -1.0], [-2.0, 1.0], [1.9, -1.0], [1.9, 1.0]].forEach(function (p) { bx(p[0] - 0.5, p[0] + 0.5, p[1] - 0.2, p[1] + 0.2, 0, 1.0, DARK, false); });
    bx(-1.2, 1.2, -0.9, 0.9, 2.6, 2.9, GLOW, false);           // roof beacon
    bx(-0.12, 0.12, -0.12, 0.12, 2.9, 18, 0xdffcff, false);    // tall mast so vans can be spotted from afar
    bx(-0.45, 0.45, -0.45, 0.45, 18, 19, GLOW, false);
  }

  T.d2 = function (ax, az, bx, bz) { var dx = ax - bx, dz = az - bz; return dx * dx + dz * dz; };      // squared distance (U.dist2 returns the plain distance)
  T.sameTeam = function (game, a, b) { return !!(game.teamSize > 1 && a && b && a !== b && a.team === b.team); };
})(typeof globalThis !== 'undefined' ? globalThis : window);

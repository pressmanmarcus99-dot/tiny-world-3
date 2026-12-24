/* pois.js - layouts of each named area + scattered outposts + island generation entry point */
(function (G) {
  'use strict';
  var BR = G.BR, U = BR.U, C = BR.C, World = BR.World, PAL = BR.PAL;

  function hexs(n) { return '#' + ('000000' + n.toString(16)).slice(-6); }

  var L = {};

  L.city = function (w, P) {
    var rng = w.rng, pitch = 42, T = w.terrain;
    w.decal({ t: 'circ', x: P.x, z: P.z, r: 112, c: '#8f9296' });
    // streets
    for (var i = -2; i <= 2; i++) {
      var o = i * pitch - 0;
      w.decal({ t: 'rect', x: P.x + (i - 0) * pitch - pitch / 2 * 0, z: P.z, w: 11, d: 190, c: '#3d4045', mark: true });
      w.decal({ t: 'rect', x: P.x, z: P.z + i * pitch - pitch / 2 * 0, w: 190, d: 11, c: '#3d4045', mark: true });
    }
    for (var bx = 0; bx < 4; bx++) for (var bz = 0; bz < 4; bz++) {
      var x = P.x + (bx - 1.5) * pitch, z = P.z + (bz - 1.5) * pitch;
      var inner = (bx === 1 || bx === 2) && (bz === 1 || bz === 2);
      if (inner) continue;
      var floors = rng.chance(0.65) ? 2 : 1;
      var bw = rng.range(15, 24), bd = rng.range(floors > 1 ? 11 : 9, 17);
      var rot = w.rotToward(x, z, P.x, P.z);
      // ensure the footprint is the right way round for the facing
      var b = w.building({ x: x, z: z, w: bw, d: bd, rot: rot, floors: floors, poi: P, tier: P.tier, kind: 'city', gable: false, chests: floors > 1 ? 2 : 1, floorLoot: 2 });
      if (rng.chance(0.5)) w.crate(x + rng.range(-12, 12), z + (rot % 2 === 0 ? (rot === 0 ? 1 : -1) * (bd / 2 + 3) : 0) + rng.range(-1, 1));
    }
    // central plaza: fountain + kiosks
    var fy = T.heightAt(P.x, P.z);
    w.cyl(P.x, P.z, fy - 0.3, fy + 0.9, 5, 0x8a8f94, { sides: 16 });
    w.batch.addCyl(P.x, P.z, fy + 0.9, fy + 1.0, 4.2, 4.2, 16, 0x4a90c0, true);
    w.cyl(P.x, P.z, fy + 0.9, fy + 3.4, 0.5, 0xb8bcc0, { sides: 6, collide: false });
    for (var k = 0; k < 4; k++) {
      var a = k * Math.PI / 2 + 0.78, kx = P.x + Math.cos(a) * 17, kz = P.z + Math.sin(a) * 17;
      w.building({ x: kx, z: kz, w: 5, d: 4.5, rot: w.rotToward(kx, kz, P.x, P.z), floors: 1, poi: P, tier: P.tier, kind: 'kiosk', chests: 1, floorLoot: 0, props: 0, gable: false, wall: rng.pick([0xd8b24a, 0x4aa5b8, 0xc85a5a]), noWindows: false });
    }
    // cars in streets and crates
    for (k = 0; k < 14; k++) {
      var lane = rng.int(-2, 2) * pitch, along = rng.range(-90, 90), horiz = rng.chance(0.5);
      var cx = horiz ? P.x + along : P.x + lane + rng.range(-3, 3), cz = horiz ? P.z + lane + rng.range(-3, 3) : P.z + along;
      if (U.dist2(cx, cz, P.x, P.z) < 16) continue;
      w.car(cx, cz, horiz ? 0 : 1, rng.pick([0xb83a3a, 0x3a6ab8, 0xd8d8d8, 0x2a2a2e, 0xe0b030, 0x3a9a5a]));
    }
    for (k = 0; k < 12; k++) {
      var ax = P.x + rng.range(-95, 95), az = P.z + rng.range(-95, 95);
      if (rng.chance(0.5)) w.crate(ax, az); else w.barrel(ax, az);
    }
    for (k = 0; k < 6; k++) w.floorSpots.push({ x: P.x + rng.range(-20, 20), y: fy, z: P.z + rng.range(-20, 20), tier: 3 });
    for (k = 0; k < 3; k++) w.chestSpots.push({ x: P.x + rng.range(-40, 40), y: fy, z: P.z + rng.range(-40, 40), rot: rng.int(0, 3), tier: 3, building: null, floor: 0, kind: 'chest' });
  };

  L.suburb = function (w, P) {
    var rng = w.rng, T = w.terrain;
    w.decal({ t: 'circ', x: P.x, z: P.z, r: 100, c: '#7fb55a' });
    w.decal({ t: 'ring', x: P.x, z: P.z, r: 49, w: 8, c: '#3d4045' });
    w.decal({ t: 'circ', x: P.x, z: P.z, r: 18, c: '#5fa04a' });
    for (var i = 0; i < 13; i++) {
      var a = i / 13 * U.TAU + 0.2, r = 62;
      var x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r;
      w.building({ x: x, z: z, w: rng.range(8.5, 11), d: rng.range(7.5, 9.5), rot: w.rotToward(x, z, P.x, P.z), floors: 1, poi: P, tier: P.tier, kind: 'house', chests: 1, floorLoot: 1 });
      if (rng.chance(0.6)) w.oak(x + Math.cos(a) * 12 + rng.range(-3, 3), z + Math.sin(a) * 12 + rng.range(-3, 3), 1);
    }
    for (i = 0; i < 6; i++) {
      a = i / 6 * U.TAU + 0.5; r = 31;
      x = P.x + Math.cos(a) * r; z = P.z + Math.sin(a) * r;
      w.building({ x: x, z: z, w: rng.range(7.5, 9), d: rng.range(6.5, 8), rot: w.rotToward(x, z, P.x, P.z), floors: 1, poi: P, tier: P.tier, kind: 'house', chests: 1, floorLoot: 1 });
    }
    // park
    for (i = 0; i < 5; i++) w.oak(P.x + rng.range(-12, 12), P.z + rng.range(-12, 12), rng.range(1, 1.3));
    var py = T.heightAt(P.x, P.z);
    w.box(P.x - 1.2, py, P.z - 0.4, P.x + 1.2, py + 1.3, P.z + 0.4, 0xd05a3a);
    for (i = 0; i < 8; i++) { var cx = P.x + rng.range(-85, 85), cz = P.z + rng.range(-85, 85); if (U.dist2(cx, cz, P.x, P.z) > 20) { if (rng.chance(0.5)) w.crate(cx, cz); else w.car(cx, cz, rng.int(0, 1), rng.pick([0xb83a3a, 0x3a6ab8, 0xd8d8d8])); } }
    for (i = 0; i < 4; i++) w.floorSpots.push({ x: P.x + rng.range(-70, 70), y: py, z: P.z + rng.range(-70, 70), tier: 2 });
  };

  L.docks = function (w, P) {
    var rng = w.rng, T = w.terrain;
    w.decal({ t: 'circ', x: P.x, z: P.z, r: 92, c: '#8d9094' });
    for (var i = 0; i < 3; i++) {
      var x = P.x - 36 + i * 36, z = P.z - 42;
      w.building({ x: x, z: z, w: 24, d: 15, rot: 0, floors: 1, H: 6.2, doorW: 4.4, doorH: 4.6, poi: P, tier: P.tier, kind: 'warehouse', gable: false, highWindows: [3.8, 5.0], chests: 2, floorLoot: 3, props: 5, wall: rng.pick([0x9aa4ad, 0xa8998a, 0x7f96a8]), roof: 0x555a60 });
    }
    // container yard
    for (var row = 0; row < 3; row++) for (var col = 0; col < 6; col++) {
      if (rng.chance(0.25)) continue;
      var cx = P.x - 50 + col * 15, cz = P.z + 4 + row * 11;
      w.container(cx, cz, 0, 0);
      if (rng.chance(0.4)) w.container(cx, cz, 0, 1);
    }
    w.tank(P.x + 55, P.z - 5, 6, 8); w.tank(P.x + 55, P.z + 14, 6, 8);
    // gantry crane
    var gy = T.heightAt(P.x - 10, P.z + 58);
    w.box(P.x - 22, gy, P.z + 56, P.x - 20, gy + 20, P.z + 58, 0xd0a030);
    w.box(P.x + 20, gy, P.z + 56, P.x + 22, gy + 20, P.z + 58, 0xd0a030);
    w.box(P.x - 24, gy + 20, P.z + 55.5, P.x + 24, gy + 22, P.z + 58.5, 0xd0a030, { collide: false });
    w.building({ x: P.x + 55, z: P.z + 42, w: 12, d: 10, rot: 1, floors: 1, poi: P, tier: P.tier, kind: 'office', chests: 1, floorLoot: 1 });
    for (i = 0; i < 12; i++) { var ax = P.x + rng.range(-80, 80), az = P.z + rng.range(-70, 80); if (rng.chance(0.5)) w.crate(ax, az); else w.barrel(ax, az); }
  };

  L.lodge = function (w, P) {
    var rng = w.rng, T = w.terrain;
    w.building({ x: P.x, z: P.z, w: 20, d: 13, rot: 0, floors: 2, poi: P, tier: P.tier, kind: 'lodge', gable: false, wall: 0xd8c8b0, roof: 0xf2f4f8, chests: 2, floorLoot: 2 });
    w.building({ x: P.x + 22, z: P.z + 6, w: 7, d: 6, rot: 3, floors: 1, poi: P, tier: P.tier, kind: 'cabin', chests: 1, floorLoot: 1, roof: 0xf2f4f8, wall: 0x9a7a5a });
    for (var i = 0; i < 6; i++) w.rock(P.x + rng.range(-30, 30), P.z + rng.range(-25, 25), rng.range(1.4, 2.8));
    w.crate(P.x - 14, P.z + 12); w.crate(P.x + 13, P.z + 14);
  };

  L.industrial = function (w, P) {
    var rng = w.rng, T = w.terrain;
    w.decal({ t: 'circ', x: P.x, z: P.z, r: 90, c: '#8a7f70' });
    var spots = [[-40, -35, 0], [10, -38, 0], [-45, 22, 2], [45, 5, 1]];
    for (var i = 0; i < spots.length; i++) {
      w.building({ x: P.x + spots[i][0], z: P.z + spots[i][1], w: rng.range(20, 26), d: rng.range(13, 16), rot: spots[i][2], floors: 1, H: 6, doorW: 4.2, doorH: 4.4, poi: P, tier: P.tier, kind: 'warehouse', gable: false, highWindows: [3.6, 4.8], chests: 2, floorLoot: 3, props: 5, wall: rng.pick([0xa5a79a, 0x8d9aa5, 0xb0a590]), roof: 0x5a5f66 });
    }
    w.building({ x: P.x + 5, z: P.z + 40, w: 12, d: 10.5, rot: 0, floors: 2, poi: P, tier: P.tier, kind: 'office', gable: false, chests: 2, floorLoot: 2 });
    for (i = 0; i < 6; i++) w.tank(P.x + 28 + (i % 3) * 13, P.z - 30 + Math.floor(i / 3) * 14, 5, 9);
    w.cyl(P.x - 20, P.z + 5, T.heightAt(P.x - 20, P.z + 5) - 0.3, T.heightAt(P.x - 20, P.z + 5) + 32, 2.2, 0x9a6a50, { sides: 10, top: 1.6 });
    for (i = 0; i < 10; i++) w.container(P.x + rng.range(-70, 70), P.z + rng.range(-10, 70), rng.int(0, 1), rng.chance(0.3) ? 1 : 0);
    for (i = 0; i < 14; i++) { var ax = P.x + rng.range(-80, 80), az = P.z + rng.range(-75, 75); if (rng.chance(0.55)) w.crate(ax, az); else w.barrel(ax, az); }
  };

  L.farm = function (w, P) {
    var rng = w.rng, T = w.terrain;
    var fieldCols = ['#c9b04a', '#7aa84a', '#9a7a3a', '#a8c060', '#6a9a40'];
    for (var i = 0; i < 6; i++) {
      var a = i / 6 * U.TAU + 0.3, fx = P.x + Math.cos(a) * 78, fz = P.z + Math.sin(a) * 78;
      w.decal({ t: 'rect', x: fx, z: fz, w: 52, d: 38, c: fieldCols[i % fieldCols.length], rows: true });
    }
    w.decal({ t: 'circ', x: P.x, z: P.z, r: 40, c: '#9a8a62' });
    w.building({ x: P.x - 14, z: P.z - 6, w: 18, d: 12.5, rot: 0, floors: 1, H: 5.4, poi: P, tier: P.tier, kind: 'barn', gable: true, wall: 0xa04a3a, roof: 0x5a5f66, doorW: 4, doorH: 3.8, chests: 2, floorLoot: 3, props: 4 });
    w.building({ x: P.x + 22, z: P.z - 8, w: 15, d: 11, rot: 2, floors: 1, H: 4.8, poi: P, tier: P.tier, kind: 'barn', gable: true, wall: 0xb05a40, roof: 0x4d5560, doorW: 3.6, doorH: 3.4, chests: 1, floorLoot: 2, props: 3 });
    w.building({ x: P.x + 2, z: P.z + 24, w: 10, d: 8.5, rot: 0, floors: 1, poi: P, tier: P.tier, kind: 'farmhouse', chests: 1, floorLoot: 1 });
    w.building({ x: P.x - 30, z: P.z + 26, w: 9, d: 8, rot: 3, floors: 1, poi: P, tier: P.tier, kind: 'farmhouse', chests: 1, floorLoot: 1 });
    for (i = 0; i < 4; i++) w.silo(P.x + 10 + (i % 2) * 8, P.z - 30 - Math.floor(i / 2) * 8, 3.2, 13);
    for (i = 0; i < 18; i++) {
      var hx = P.x + rng.range(-100, 100), hz = P.z + rng.range(-100, 100), hy = T.heightAt(hx, hz);
      if (T.padAt(hx, hz, -20) === null) continue;
      w.box(hx - 0.8, hy, hz - 0.6, hx + 0.8, hy + 1.3, hz + 0.6, 0xc8b060);
    }
    for (i = 0; i < 10; i++) { var cx = P.x + rng.range(-60, 60), cz = P.z + rng.range(-60, 60); w.crate(cx, cz); }
    // tractor
    var ty = T.heightAt(P.x + 32, P.z + 18);
    w.box(P.x + 30, ty + 0.3, P.z + 16.8, P.x + 34, ty + 1.4, P.z + 19.2, 0x3a8a3a);
    w.box(P.x + 30, ty + 1.4, P.z + 17.2, P.x + 32, ty + 2.6, P.z + 18.8, 0x3a8a3a);
  };

  L.lake = function (w, P) {
    var rng = w.rng, T = w.terrain;
    for (var i = 0; i < 9; i++) {
      var a = i / 9 * U.TAU + 0.4, r = 72 + rng.range(-4, 6);
      var x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r;
      w.building({ x: x, z: z, w: rng.range(6.2, 7.5), d: rng.range(5.8, 6.8), rot: w.rotToward(x, z, P.x, P.z), floors: 1, poi: P, tier: P.tier, kind: 'cabin', wall: rng.pick([0x9a7a5a, 0xa88a68, 0x8a6a4a]), chests: 1, floorLoot: 1 });
      if (rng.chance(0.6)) w.oak(x + Math.cos(a) * 10, z + Math.sin(a) * 10, 1.1);
    }
    // pier to the south
    var py = 0.65;
    w.box(P.x - 1.3, py, P.z + 28, P.x + 1.3, py + 0.25, P.z + 62, 0x8b6a47, { bottom: true });
    for (i = 0; i < 6; i++) { w.box(P.x - 1.3, -2, P.z + 30 + i * 6, P.x - 1.0, py, P.z + 30.4 + i * 6, 0x5d4630, { collide: false }); w.box(P.x + 1.0, -2, P.z + 30 + i * 6, P.x + 1.3, py, P.z + 30.4 + i * 6, 0x5d4630, { collide: false }); }
    w.chestSpots.push({ x: P.x, y: py + 0.25, z: P.z + 34, rot: 0, tier: 1, building: null, floor: 0, kind: 'chest' });
    for (i = 0; i < 8; i++) { var ax = P.x + rng.range(-90, 90), az = P.z + rng.range(-90, 90); if (U.dist2(ax, az, P.x, P.z) > 64 && T.heightAt(ax, az) > 1) w.crate(ax, az); }
  };

  L.fort = function (w, P) {
    var rng = w.rng, T = w.terrain, y = P.baseH, S = 30, th = 1.3, Hh = 7.5, stone = 0x8c8a84;
    // flatten reference: the pad is flat at baseH
    function wall(x0, z0, x1, z1) { w.box(Math.min(x0, x1), y - 1, Math.min(z0, z1), Math.max(x0, x1), y + Hh, Math.max(z0, z1), stone); }
    var gate = 4;
    // south & north walls with gates
    wall(P.x - S, P.z + S - th, P.x - gate, P.z + S + th); wall(P.x + gate, P.z + S - th, P.x + S, P.z + S + th);
    wall(P.x - S, P.z - S - th, P.x - gate, P.z - S + th); wall(P.x + gate, P.z - S - th, P.x + S, P.z - S + th);
    // gate lintels (walkable bridge on top)
    w.box(P.x - gate, y + 5.2, P.z + S - th, P.x + gate, y + Hh, P.z + S + th, stone);
    w.box(P.x - gate, y + 5.2, P.z - S - th, P.x + gate, y + Hh, P.z - S + th, stone);
    // west & east walls
    wall(P.x - S - th, P.z - S + th, P.x - S + th, P.z + S - th); wall(P.x + S - th, P.z - S + th, P.x + S + th, P.z + S - th);
    // crenellations (render only)
    for (var k = -S; k < S; k += 3) {
      w.box(P.x + k, y + Hh, P.z + S - th, P.x + k + 1.5, y + Hh + 0.9, P.z + S - th + 0.5, stone, { collide: false });
      w.box(P.x + k, y + Hh, P.z - S + th - 0.5, P.x + k + 1.5, y + Hh + 0.9, P.z - S + th, stone, { collide: false });
    }
    // towers
    var tw = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    for (k = 0; k < 4; k++) {
      var tx = P.x + tw[k][0] * S, tz = P.z + tw[k][1] * S;
      w.box(tx - 4.5, y - 1, tz - 4.5, tx + 4.5, y + 11, tz + 4.5, 0x7c7a74);
      w.box(tx - 5, y + 11, tz - 5, tx + 5, y + 11.8, tz + 5, 0x6c6a64, { collide: false });
    }
    // stairs up the inside of the south wall (west half) and north wall (east half)
    function ramp(x0, zFace, dir, zDir) {
      var n = 27, rise = Hh / n;
      for (var s = 0; s < n; s++) {
        var xa = x0 + dir * s * 0.55, xb = x0 + dir * (s + 1) * 0.55;
        w.box(Math.min(xa, xb), y, zFace - (zDir > 0 ? 2.2 : 0) , Math.max(xa, xb), y + (s + 1) * rise, zFace + (zDir < 0 ? 2.2 : 0), 0x9a968c);
      }
    }
    ramp(P.x - 8, P.z + S - th, -1, -1);
    ramp(P.x + 8, P.z - S + th, 1, 1);
    // keep + barracks
    w.building({ x: P.x, z: P.z, w: 17, d: 13, rot: 0, floors: 2, poi: P, tier: P.tier, kind: 'keep', gable: false, wall: 0xa49e90, roof: 0x6a6258, chests: 2, floorLoot: 2 });
    w.building({ x: P.x - 20, z: P.z + 16, w: 10, d: 7.5, rot: 0, floors: 1, poi: P, tier: P.tier, kind: 'barracks', wall: 0x9a9488, chests: 1, floorLoot: 1 });
    w.building({ x: P.x + 20, z: P.z - 16, w: 10, d: 7.5, rot: 2, floors: 1, poi: P, tier: P.tier, kind: 'barracks', wall: 0x9a9488, chests: 1, floorLoot: 1 });
    for (k = 0; k < 8; k++) { var cx = P.x + rng.range(-24, 24), cz = P.z + rng.range(-24, 24); if (Math.abs(cx - P.x) > 11 || Math.abs(cz - P.z) > 9) { if (rng.chance(0.5)) w.crate(cx, cz); else w.barrel(cx, cz); } }
    w.chestSpots.push({ x: P.x + S - 3, y: y + Hh, z: P.z, rot: 0, tier: 3, building: null, floor: 0, kind: 'chest', high: true });
  };

  L.cabins = function (w, P) {
    var rng = w.rng;
    for (var i = 0; i < 7; i++) {
      var a = i / 7 * U.TAU + rng.range(-0.3, 0.3), r = rng.range(20, 62);
      var x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r;
      w.building({ x: x, z: z, w: rng.range(6, 8), d: rng.range(5.5, 7), rot: rng.int(0, 3), floors: 1, poi: P, tier: P.tier, kind: 'cabin', wall: rng.pick([0x8a6a48, 0x9a7a58, 0x7a5a3a]), roof: 0x4a3a2a, chests: 1, floorLoot: 1 });
    }
    w.cyl(P.x, P.z, w.terrain.heightAt(P.x, P.z), w.terrain.heightAt(P.x, P.z) + 0.4, 1.2, 0x555555, { sides: 8 });
    for (i = 0; i < 6; i++) w.crate(P.x + rng.range(-50, 50), P.z + rng.range(-50, 50));
  };

  L.resort = function (w, P) {
    var rng = w.rng, T = w.terrain;
    w.decal({ t: 'rect', x: P.x - 20, z: P.z + 22, w: 20, d: 11, c: '#4aa8d8' });
    w.building({ x: P.x, z: P.z - 12, w: 38, d: 12, rot: 0, floors: 2, poi: P, tier: P.tier, kind: 'hotel', gable: false, wall: 0xf0e6cf, roof: 0xd8c8a8, doorU: -6, chests: 3, floorLoot: 3, props: 5 });
    for (var i = 0; i < 6; i++) {
      var x = P.x - 36 + i * 14, z = P.z + 40;
      w.building({ x: x, z: z, w: 5, d: 4.5, rot: 0, floors: 1, poi: P, tier: P.tier, kind: 'hut', wall: rng.pick([0xe0a050, 0x50b0c0, 0xd06080]), chests: 1, floorLoot: 0, props: 0, gable: true });
    }
    for (i = 0; i < 6; i++) {
      var ux = P.x + rng.range(-40, 40), uz = P.z + rng.range(18, 50), uy = T.heightAt(ux, uz);
      w.box(ux - 0.05, uy, uz - 0.05, ux + 0.05, uy + 2.6, uz + 0.05, 0xdddddd, { collide: false });
      w.batch.addCyl(ux, uz, uy + 2.4, uy + 3.0, 1.8, 0.2, 8, rng.pick([0xe04a4a, 0x4a8ae0, 0xe0c040]), false);
    }
    for (i = 0; i < 6; i++) w.palm(P.x + rng.range(-60, 60), P.z + rng.range(25, 60), 1.1);
    for (i = 0; i < 8; i++) { var ax = P.x + rng.range(-60, 60), az = P.z + rng.range(-40, 60); w.crate(ax, az); }
  };

  /* scattered outposts on small pads */
  function scatterBuildings(w) {
    var rng = w.rng, T = w.terrain;
    for (var i = 0; i < T.scatter.length; i++) {
      var s = T.scatter[i], rot = rng.int(0, 3), b;
      var tier = U.dist2(s.x, s.z, 0, 0) < 350 ? 1 : 0;
      if (s.type === 'farmhouse') b = w.building({ x: s.x, z: s.z, y: s.h, w: 9.5, d: 8, rot: rot, floors: 1, tier: tier, kind: 'farmhouse', chests: 1, floorLoot: 1 });
      else if (s.type === 'cabin') b = w.building({ x: s.x, z: s.z, y: s.h, w: 6.5, d: 5.8, rot: rot, floors: 1, tier: tier, kind: 'cabin', wall: 0x8a6a48, roof: 0x4a3a2a, chests: 1, floorLoot: 1 });
      else if (s.type === 'shack') b = w.building({ x: s.x, z: s.z, y: s.h, w: 5, d: 4.6, rot: rot, floors: 1, tier: tier, kind: 'shack', wall: 0x7a6a58, chests: 1, floorLoot: 1, props: 1 });
      else if (s.type === 'ranger') {
        b = w.building({ x: s.x, z: s.z, y: s.h, w: 7, d: 6, rot: rot, floors: 1, tier: tier, kind: 'ranger', wall: 0x5a7a5a, chests: 1, floorLoot: 1 });
        w.box(s.x + 7, s.h, s.z + 7, s.x + 9, s.h + 9, s.z + 9, 0x6a5a4a);
        w.box(s.x + 6.2, s.h + 9, s.z + 6.2, s.x + 9.8, s.h + 9.3, s.z + 9.8, 0x6a5a4a, { collide: false });
      } else {
        for (var k = 0; k < 3; k++) w.container(s.x + (k - 1) * 8, s.z + rng.range(-3, 3), rng.int(0, 1), 0);
        w.chestSpots.push({ x: s.x, y: s.h, z: s.z + 5, rot: 0, tier: tier, building: null, floor: 0, kind: 'chest' });
        w.crate(s.x + 3, s.z - 6, s.h); w.crate(s.x - 4, s.z - 6, s.h);
      }
      for (var c = 0; c < 2; c++) w.crate(s.x + rng.range(-12, 12), s.z + rng.range(-12, 12));
    }
  }

  /* road-side props */
  function roadsideProps(w) {
    var rng = w.rng, T = w.terrain;
    for (var i = 0; i < 40; i++) {
      var road = T.roads[rng.int(0, T.roads.length - 1)];
      var p = road[rng.int(2, road.length - 3)];
      var x = p[0] + rng.range(-5, 5), z = p[1] + rng.range(-5, 5);
      if (T.padAt(x, z, 10) || T.heightAt(x, z) < 1.8) continue;
      if (rng.chance(0.4)) w.car(x, z, rng.int(0, 1), rng.pick([0xb83a3a, 0x3a6ab8, 0xd8d8d8, 0x2a2a2e]));
      else { w.crate(x, z); w.crate(x + 1.2, z + 0.3); }
    }
  }

  /* Build the whole island. Returns World. */
  World.generate = function (terrain, onProgress) {
    var w = new World(terrain, 4242);
    var pois = C.POIS;
    for (var i = 0; i < pois.length; i++) {
      var P = pois[i];
      if (onProgress) onProgress(i / pois.length, P.name);
      if (L[P.kind]) L[P.kind](w, P);
    }
    scatterBuildings(w);
    roadsideProps(w);
    w.scatterNature();
    // road decals
    for (i = 0; i < terrain.roads.length; i++) w.decal({ t: 'road', pts: terrain.roads[i] });
    // outdoor chest spots on mountain tops / forests for variety
    var rng = w.rng;
    for (i = 0; i < 26; i++) {
      var x = rng.range(-560, 560), z = rng.range(-560, 560), h = terrain.heightAt(x, z);
      if (h < 3 || terrain.padAt(x, z, 8) || terrain.slopeAt(x, z) > 0.5) continue;
      w.chestSpots.push({ x: x, y: h, z: z, rot: rng.int(0, 3), tier: 0, building: null, floor: 0, kind: 'chest' });
      w.crate(x + 2, z + 1);
    }
    for (i = 0; i < 160; i++) {
      x = rng.range(-600, 600); z = rng.range(-600, 600); h = terrain.heightAt(x, z);
      if (h < 2.4 || terrain.slopeAt(x, z) > 0.6) continue;
      w.floorSpots.push({ x: x, y: h, z: z, tier: terrain.padAt(x, z, 0) ? 1 : 0 });
    }
    w.vans = BR.Team ? BR.Team.placeVans(w) : [];                 // Reboot Vans (team modes)
    return w;
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

/* world.js - static world data: render batches (merged geometry as plain arrays), colliders, buildings,
   structures (destructible / dynamic), loot spots. No THREE dependency, so it runs headless too. */
(function (G) {
  'use strict';
  var BR = G.BR, U = BR.U, C = BR.C;

  /* ---------------- Batcher: accumulates coloured triangles per spatial chunk ---------------- */
  function Batcher(chunk) { this.chunk = chunk || 200; this.map = {}; }
  Batcher.prototype.get = function (x, z) {
    var cx = Math.floor((x + C.HALF) / this.chunk), cz = Math.floor((z + C.HALF) / this.chunk);
    var key = cx * 100 + cz;
    var b = this.map[key];
    if (!b) b = this.map[key] = { pos: [], nrm: [], col: [], cx: cx, cz: cz };
    return b;
  };
  function hexRGB(h, out) { out[0] = ((h >> 16) & 255) / 255; out[1] = ((h >> 8) & 255) / 255; out[2] = (h & 255) / 255; }
  var _c = [0, 0, 0];
  Batcher.prototype.tri = function (b, ax, ay, az, bx, by, bz, cx, cy, cz, r, g, bl) {
    var ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    var l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= l; ny /= l; nz /= l;
    b.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    b.nrm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    b.col.push(r, g, bl, r, g, bl, r, g, bl);
  };
  /* generic world-space triangle (colour as hex) */
  Batcher.prototype.addTri = function (ax, ay, az, bx, by, bz, cx, cy, cz, color) {
    hexRGB(color, _c);
    this.tri(this.get((ax + bx + cx) / 3, (az + bz + cz) / 3), ax, ay, az, bx, by, bz, cx, cy, cz, _c[0], _c[1], _c[2]);
  };
  Batcher.prototype.addQuad = function (p, q, r, s, color) {   // CCW seen from the front
    hexRGB(color, _c);
    var b = this.get((p[0] + r[0]) / 2, (p[2] + r[2]) / 2);
    this.tri(b, p[0], p[1], p[2], q[0], q[1], q[2], r[0], r[1], r[2], _c[0], _c[1], _c[2]);
    this.tri(b, p[0], p[1], p[2], r[0], r[1], r[2], s[0], s[1], s[2], _c[0], _c[1], _c[2]);
  };
  Batcher.prototype.addBox = function (x0, y0, z0, x1, y1, z1, color, bottom) {
    hexRGB(color, _c);
    var v = 0.93 + 0.14 * ((x0 * 7.13 + z0 * 3.71 + y0 * 1.3) % 1 + 1) % 1 * 0.5;   // small deterministic tint variation
    var r = Math.min(1, _c[0] * v), g = Math.min(1, _c[1] * v), bl = Math.min(1, _c[2] * v);
    var b = this.get((x0 + x1) / 2, (z0 + z1) / 2), t = this.tri.bind(this, b);
    // +y
    t(x0, y1, z0, x0, y1, z1, x1, y1, z1, r, g, bl); t(x0, y1, z0, x1, y1, z1, x1, y1, z0, r, g, bl);
    // +z
    t(x0, y0, z1, x1, y0, z1, x1, y1, z1, r, g, bl); t(x0, y0, z1, x1, y1, z1, x0, y1, z1, r, g, bl);
    // -z
    t(x1, y0, z0, x0, y0, z0, x0, y1, z0, r, g, bl); t(x1, y0, z0, x0, y1, z0, x1, y1, z0, r, g, bl);
    // +x
    t(x1, y0, z1, x1, y0, z0, x1, y1, z0, r, g, bl); t(x1, y0, z1, x1, y1, z0, x1, y1, z1, r, g, bl);
    // -x
    t(x0, y0, z0, x0, y0, z1, x0, y1, z1, r, g, bl); t(x0, y0, z0, x0, y1, z1, x0, y1, z0, r, g, bl);
    if (bottom) { t(x0, y0, z0, x1, y0, z0, x1, y0, z1, r, g, bl); t(x0, y0, z0, x1, y0, z1, x0, y0, z1, r, g, bl); }
  };
  /* vertical cylinder / cone / frustum */
  Batcher.prototype.addCyl = function (cx, cz, y0, y1, r0, r1, sides, color, cap) {
    hexRGB(color, _c);
    var b = this.get(cx, cz), R = _c[0], Gc = _c[1], Bc = _c[2];
    for (var i = 0; i < sides; i++) {
      var a0 = i / sides * U.TAU, a1 = (i + 1) / sides * U.TAU;
      var c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      var ax = cx + c0 * r0, az = cz + s0 * r0, bx = cx + c1 * r0, bz = cz + s1 * r0;
      var dx = cx + c0 * r1, dz = cz + s0 * r1, ex = cx + c1 * r1, ez = cz + s1 * r1;
      var sh = 0.9 + 0.1 * Math.cos(a0 + 0.7);
      if (r1 > 0.001) {
        this.tri(b, ax, y0, az, dx, y1, dz, ex, y1, ez, R * sh, Gc * sh, Bc * sh);
        this.tri(b, ax, y0, az, ex, y1, ez, bx, y0, bz, R * sh, Gc * sh, Bc * sh);
      } else {
        this.tri(b, ax, y0, az, cx, y1, cz, bx, y0, bz, R * sh, Gc * sh, Bc * sh);
      }
      if (cap && r1 > 0.001) this.tri(b, cx, y1, cz, ex, y1, ez, dx, y1, dz, R, Gc, Bc);
    }
  };
  /* low-poly blob (icosahedron scaled) */
  var ICO = null;
  function icoData() {
    if (ICO) return ICO;
    var t = (1 + Math.sqrt(5)) / 2, v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
    for (var i = 0; i < v.length; i++) { var l = Math.sqrt(v[i][0] * v[i][0] + v[i][1] * v[i][1] + v[i][2] * v[i][2]); v[i] = [v[i][0] / l, v[i][1] / l, v[i][2] / l]; }
    var f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    ICO = { v: v, f: f };
    return ICO;
  }
  Batcher.prototype.addBlob = function (cx, cy, cz, rx, ry, rz, color, jitter) {
    var d = icoData(), b = this.get(cx, cz);
    hexRGB(color, _c);
    for (var i = 0; i < d.f.length; i++) {
      var f = d.f[i], p = [];
      for (var k = 0; k < 3; k++) {
        var v = d.v[f[k]], j = jitter ? 1 + jitter * Math.sin(f[k] * 12.9 + cx * 0.37 + cz * 0.61) : 1;
        p.push([cx + v[0] * rx * j, cy + v[1] * ry * j, cz + v[2] * rz * j]);
      }
      var sh = 0.88 + 0.2 * ((p[0][1] + p[1][1] + p[2][1]) / 3 - cy) / (ry * 2) + 0.06;
      this.tri(b, p[0][0], p[0][1], p[0][2], p[1][0], p[1][1], p[1][2], p[2][0], p[2][1], p[2][2], _c[0] * sh, _c[1] * sh, _c[2] * sh);
    }
  };

  /* ---------------- World ---------------- */
  var PAL = {
    walls: [0xe6dcc6, 0xd8c8a6, 0xc7d4dc, 0xe0c2a6, 0xbac8a8, 0xd9d2e0, 0xf0e6d2, 0xcfd6c0],
    roofs: [0x8a3b2e, 0x4d5560, 0x6b4a35, 0x3e5a49, 0x7a4040, 0x39495e],
    concrete: 0x9ea2a6, dark: 0x4b4f55, wood: 0x8b6a47, woodDark: 0x5d4630, metal: 0x7d8791, stone: 0x8a8d8f,
    glass: 0x7fb4d6, container: [0xb5472f, 0x2f6aa5, 0x3d8a52, 0xd0a030, 0x6d6f73, 0x8a4aa0]
  };

  function World(terrain, seed) {
    this.terrain = terrain;
    this.seed = seed || 4242;
    this.rng = U.RNG(this.seed);
    this.col = new BR.CollisionWorld(terrain);
    this.batch = new Batcher(200);
    this.buildings = [];
    this.chestSpots = [];
    this.floorSpots = [];
    this.structures = [];
    this.decals = [];
    this.treeCount = 0;
    this.landTargets = [];
    this.nextStructId = 1;
    this.hooks = { structureAdded: null, structureRemoved: null };
    this.pal = PAL;
  }

  /* add a solid box: collider + render geometry. y0 may be given relative to nothing (absolute world y). */
  World.prototype.box = function (x0, y0, z0, x1, y1, z1, color, o) {
    o = o || {};
    var c = null;
    if (o.collide !== false) c = this.col.addBox(x0, y0, z0, x1, y1, z1, o.tag || 'static', o.owner);
    if (o.render !== false) {
      var gy = this.terrain.heightAt((x0 + x1) / 2, (z0 + z1) / 2);
      this.batch.addBox(x0, y0, z0, x1, y1, z1, color, o.bottom !== undefined ? o.bottom : (y0 > gy + 0.4));
    }
    return c;
  };
  World.prototype.cyl = function (x, z, y0, y1, r, color, o) {
    o = o || {};
    var c = null;
    if (o.collide !== false) c = this.col.addCyl(x, z, r, y0, y1, o.tag || 'static', o.owner);
    if (o.render !== false) this.batch.addCyl(x, z, y0, y1, r, o.top !== undefined ? o.top : r, o.sides || 10, color, true);
    return c;
  };
  World.prototype.decal = function (d) { this.decals.push(d); };

  /* ---- destructible / dynamic structures (crates, barrels; later: player-built walls) ---- */
  World.prototype.addStructure = function (spec) {
    var s = {
      id: this.nextStructId++, kind: spec.kind, x: spec.x, y: spec.y, z: spec.z,
      sx: spec.sx, sy: spec.sy, sz: spec.sz, hp: spec.hp, maxHp: spec.hp, color: spec.color,
      round: !!spec.round, dead: false, drops: spec.drops || null, collider: null, view: null, rot: spec.rot || 0
    };
    if (s.round) s.collider = this.col.addCyl(s.x, s.z, Math.max(s.sx, s.sz) / 2, s.y, s.y + s.sy, 'struct', s);
    else s.collider = this.col.addBox(s.x - s.sx / 2, s.y, s.z - s.sz / 2, s.x + s.sx / 2, s.y + s.sy, s.z + s.sz / 2, 'struct', s);
    this.structures.push(s);
    if (this.hooks.structureAdded) this.hooks.structureAdded(s);
    return s;
  };
  /* returns true if it was destroyed */
  World.prototype.damageStructure = function (s, dmg, events, by) {
    if (s.dead) return false;
    if (s.group && BR.Build) return BR.Build.damage(this, s, dmg, events, by);
    s.hp -= dmg;
    if (events) events.push({ type: 'structHit', x: s.x, y: s.y + s.sy / 2, z: s.z, id: s.id });
    if (s.hp > 0) return false;
    s.dead = true;
    this.col.remove(s.collider);
    if (this.hooks.structureRemoved) this.hooks.structureRemoved(s);
    if (events) events.push({ type: 'structDestroyed', x: s.x, y: s.y + s.sy / 2, z: s.z, s: s, color: s.color });
    return true;
  };

  /* ---- buildings ---- */
  /* spec: x,z centre; w (width along local u), d (depth along local v, door on +v); rot 0..3; floors; H floor height */
  World.prototype.building = function (spec) {
    var self = this, rng = this.rng;
    var cx = spec.x, cz = spec.z, w = spec.w, d = spec.d, rot = spec.rot | 0;
    var floors = spec.floors || 1, H = spec.H || 3.4, t = 0.3;
    var y0 = spec.y !== undefined ? spec.y : this.terrain.heightAt(cx, cz);
    var L0 = y0 + 0.12;
    var wallCol = spec.wall !== undefined ? spec.wall : rng.pick(PAL.walls);
    var roofCol = spec.roof !== undefined ? spec.roof : rng.pick(PAL.roofs);
    var trim = spec.trim !== undefined ? spec.trim : 0x6d6f72;
    var gable = spec.gable !== undefined ? spec.gable : (floors === 1);
    var doorW = spec.doorW || 1.8, doorH = spec.doorH || 2.5;
    var winY0 = spec.winY0 !== undefined ? spec.winY0 : 1.0, winY1 = spec.winY1 !== undefined ? spec.winY1 : 2.2, winW = spec.winW || 1.5;
    var doorU = spec.doorU !== undefined ? spec.doorU : (floors > 1 ? -w / 4 : 0);

    function T(lx, lz) {
      switch (rot) {
        case 0: return [cx + lx, cz + lz];
        case 1: return [cx - lz, cz + lx];
        case 2: return [cx - lx, cz - lz];
        default: return [cx + lz, cz - lx];
      }
    }
    function lbox(lx0, ya, lz0, lx1, yb, lz1, color, o) {
      if (lx1 - lx0 < 0.005 || lz1 - lz0 < 0.005 || yb - ya < 0.005) return null;
      var a = T(lx0, lz0), b = T(lx1, lz1);
      return self.box(Math.min(a[0], b[0]), ya, Math.min(a[1], b[1]), Math.max(a[0], b[0]), yb, Math.max(a[1], b[1]), color, o);
    }
    /* wall strip along local axis. axis 'u': spans u in [lo,hi], occupies v in [f0,f1]. axis 'v' swapped. */
    function strip(axis, f0, f1, lo, hi, yb, yt, openings, color) {
      var ops = openings.slice().sort(function (p, q) { return p.a - q.a; });
      var cur = lo;
      function solid(a, b) {
        if (b - a < 0.01) return;
        if (axis === 'u') lbox(a, yb, f0, b, yt, f1, color); else lbox(f0, yb, a, f1, yt, b, color);
      }
      for (var i = 0; i < ops.length; i++) {
        var o = ops[i];
        solid(cur, o.a);
        // sill + lintel
        if (o.y0 > 0.01) { if (axis === 'u') lbox(o.a, yb, f0, o.b, yb + o.y0, f1, color); else lbox(f0, yb, o.a, f1, yb + o.y0, o.b, color); }
        if (o.y1 < yt - yb - 0.01) { if (axis === 'u') lbox(o.a, yb + o.y1, f0, o.b, yt, f1, color); else lbox(f0, yb + o.y1, o.a, f1, yt, o.b, color); }
        cur = o.b;
      }
      solid(cur, hi);
    }
    function windowsFor(len, avoidA, avoidB, floorLevel) {
      var res = [], m = 1.1, n = Math.floor((len - 2 * m) / 3.4);
      for (var i = 0; i < n; i++) {
        var c = -len / 2 + m + (i + 0.5) * (len - 2 * m) / n;
        var a = c - winW / 2, b = c + winW / 2;
        if (avoidA !== undefined && b > avoidA - 0.5 && a < avoidB + 0.5) continue;
        res.push({ a: a, b: b, y0: winY0, y1: winY1 });
      }
      return res;
    }

    var b = {
      id: this.buildings.length, kind: spec.kind || 'house', cx: cx, cz: cz, y0: y0, w: w, d: d, rot: rot, floors: floors,
      poi: spec.poi || null, tier: spec.tier || 0, H: H, levels: [], chests: []
    };
    // world AABB
    var ca = T(-w / 2, -d / 2), cb = T(w / 2, d / 2);
    b.x0 = Math.min(ca[0], cb[0]); b.x1 = Math.max(ca[0], cb[0]); b.z0 = Math.min(ca[1], cb[1]); b.z1 = Math.max(ca[1], cb[1]);
    b.contains = function (x, z, m) { m = m || 0; return x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m; };

    // foundation / ground floor
    lbox(-w / 2, y0 - 2.0, -d / 2, w / 2, L0, d / 2, spec.base !== undefined ? spec.base : PAL.concrete, { bottom: false });
    for (var fl = 0; fl < floors; fl++) b.levels.push(L0 + fl * H);
    var Ltop = L0 + floors * H;

    // walls per floor
    var stairs = null;
    var uR = w / 2 - t - 0.05, uL = uR - 1.9, vFront = d / 2 - t - 1.1, nSteps = Math.round(H / 0.285), stepD = 0.55;
    var vEnd = vFront - nSteps * stepD;
    if (floors > 1) {
      if (d < 9.5 + (nSteps - 12) * 0.55) throw new Error('building too shallow for stairs');
      stairs = { uL: uL, uR: uR, vFront: vFront, vEnd: vEnd };
    }
    for (fl = 0; fl < floors; fl++) {
      var ya = b.levels[fl], yt = ya + H;
      var frontOps = [], backOps = [], leftOps = [], rightOps = [];
      if (fl === 0) frontOps.push({ a: doorU - doorW / 2, b: doorU + doorW / 2, y0: 0, y1: doorH });
      frontOps = frontOps.concat(windowsFor(w, fl === 0 ? doorU - doorW / 2 : undefined, fl === 0 ? doorU + doorW / 2 : undefined));
      backOps = windowsFor(w);
      leftOps = windowsFor(d - 2 * t);
      rightOps = windowsFor(d - 2 * t);
      if (spec.noWindows) { frontOps = frontOps.slice(0, fl === 0 ? 1 : 0); backOps = []; leftOps = []; rightOps = []; }
      if (spec.highWindows) {
        [frontOps, backOps, leftOps, rightOps].forEach(function (arr) { for (var q = 0; q < arr.length; q++) if (arr[q].y0 > 0.5) { arr[q].y0 = spec.highWindows[0]; arr[q].y1 = spec.highWindows[1]; } });
      }
      strip('u', d / 2 - t, d / 2, -w / 2, w / 2, ya, yt, frontOps, wallCol);
      strip('u', -d / 2, -d / 2 + t, -w / 2, w / 2, ya, yt, backOps, wallCol);
      // side walls: openings are in local v coordinates (centered)
      strip('v', -w / 2, -w / 2 + t, -d / 2 + t, d / 2 - t, ya, yt, leftOps, wallCol);
      strip('v', w / 2 - t, w / 2, -d / 2 + t, d / 2 - t, ya, yt, rightOps, wallCol);
      // floor trim band
      if (fl > 0) lbox(-w / 2 - 0.05, ya - 0.35, -d / 2 - 0.05, w / 2 + 0.05, ya + 0.0, d / 2 + 0.05, trim, { collide: false });
    }
    // intermediate floors (slabs, with stairwell hole)
    for (fl = 1; fl < floors; fl++) {
      var top = b.levels[fl], bot = top - 0.3, iu0 = -w / 2 + t, iu1 = w / 2 - t, iv0 = -d / 2 + t, iv1 = d / 2 - t;
      lbox(iu0, bot, iv0, stairs.uL - 0.05, top, iv1, spec.floorCol || 0xb59a78);
      lbox(stairs.uR + 0.05, bot, iv0, iu1, top, iv1, spec.floorCol || 0xb59a78);
      lbox(stairs.uL - 0.05, bot, iv0, stairs.uR + 0.05, top, stairs.vEnd, spec.floorCol || 0xb59a78);
      lbox(stairs.uL - 0.05, bot, stairs.vFront + 0.05, stairs.uR + 0.05, top, iv1, spec.floorCol || 0xb59a78);
      // stairs from level fl-1 to fl
      var lo = b.levels[fl - 1], rise = H / nSteps;
      for (var s = 0; s < nSteps; s++) {
        lbox(stairs.uL, lo, stairs.vFront - (s + 1) * stepD, stairs.uR, lo + (s + 1) * rise, stairs.vFront - s * stepD, 0xa88c66);
      }
    }
    // roof
    var oh = 0.4;
    lbox(-w / 2 - oh, Ltop - 0.3, -d / 2 - oh, w / 2 + oh, Ltop, d / 2 + oh, gable ? wallCol : roofCol);
    if (gable && !spec.flat) {
      var along = w >= d, ridgeH = Math.min(w, d) * 0.3 + 0.6;
      var hw = w / 2 + oh, hd = d / 2 + oh, yb = Ltop;
      var P = function (lx, ly, lz) { var q = T(lx, lz); return [q[0], ly, q[1]]; };
      if (along) {
        var r1 = P(-hw, yb + ridgeH, 0), r2 = P(hw, yb + ridgeH, 0);
        var a1 = P(-hw, yb, -hd), a2 = P(hw, yb, -hd), a3 = P(hw, yb, hd), a4 = P(-hw, yb, hd);
        this.batch.addQuad(a1, a2, r2, r1, roofCol);   // back slope
        this.batch.addQuad(a3, a4, r1, r2, roofCol);   // front slope
        this.batch.addTri(a4[0], a4[1], a4[2], a1[0], a1[1], a1[2], r1[0], r1[1], r1[2], wallCol);
        this.batch.addTri(a2[0], a2[1], a2[2], a3[0], a3[1], a3[2], r2[0], r2[1], r2[2], wallCol);
        // double-sided safety (underside) not needed: roof deck is solid
      } else {
        var s1 = P(0, yb + ridgeH, -hd), s2 = P(0, yb + ridgeH, hd);
        var b1 = P(-hw, yb, -hd), b2 = P(hw, yb, -hd), b3 = P(hw, yb, hd), b4 = P(-hw, yb, hd);
        this.batch.addQuad(b4, b1, s1, s2, roofCol);
        this.batch.addQuad(b2, b3, s2, s1, roofCol);
        this.batch.addTri(b1[0], b1[1], b1[2], b2[0], b2[1], b2[2], s1[0], s1[1], s1[2], wallCol);
        this.batch.addTri(b3[0], b3[1], b3[2], b4[0], b4[1], b4[2], s2[0], s2[1], s2[2], wallCol);
      }
    } else {
      // parapet
      var pH = 0.55, pt = 0.25;
      lbox(-w / 2 - oh, Ltop, d / 2 + oh - pt, w / 2 + oh, Ltop + pH, d / 2 + oh, trim);
      lbox(-w / 2 - oh, Ltop, -d / 2 - oh, w / 2 + oh, Ltop + pH, -d / 2 - oh + pt, trim);
      lbox(-w / 2 - oh, Ltop, -d / 2 - oh + pt, -w / 2 - oh + pt, Ltop + pH, d / 2 + oh - pt, trim);
      lbox(w / 2 + oh - pt, Ltop, -d / 2 - oh + pt, w / 2 + oh, Ltop + pH, d / 2 + oh - pt, trim);
      // roof details (render only)
      if (spec.rooftop !== false) {
        lbox(-w / 4 - 1, Ltop, -d / 4 - 1, -w / 4 + 1, Ltop + 1.1, -d / 4 + 1, PAL.metal, { collide: false });
      }
    }
    // door frame accents
    var dw = doorW / 2 + 0.12, du = doorU;
    lbox(du - dw, L0 + doorH, d / 2 - t - 0.05, du + dw, L0 + doorH + 0.18, d / 2 + 0.08, trim, { collide: false });

    // waypoints for bots
    var out = T(doorU, d / 2 + 1.8), din = T(doorU, d / 2 - t - 1.3);
    b.waypoints = { out: out, doorIn: din, mid: T(doorU, 0) };
    if (floors > 1) {
      var uc = (stairs.uL + stairs.uR) / 2;
      b.waypoints.stairBot = T(uc, stairs.vFront + 0.3);
      b.waypoints.stairTop = T(uc, stairs.vEnd - 0.7);
      b.waypoints.f2mid = T(-w / 4, -d / 4);
    }
    b.stairs = stairs;

    // interior furniture: keep the path from the door to the middle free
    var nProps = spec.props !== undefined ? spec.props : Math.floor(w * d / 55);
    for (fl = 0; fl < floors; fl++) {
      var placed = 0, tries = 0;
      while (placed < nProps && tries++ < 30) {
        var onWall = rng.chance(0.7);
        var pw = rng.range(0.9, 1.8), pd = rng.range(0.6, 1.1), ph = rng.pick([0.5, 0.8, 0.8, 1.0, 1.9]);
        var pu, pv;
        if (onWall) {
          if (rng.chance(0.5)) { pu = rng.chance(0.5) ? -w / 2 + t + pw / 2 + 0.05 : w / 2 - t - pw / 2 - 0.05; pv = rng.range(-d / 2 + 1.2, d / 2 - 1.5); }
          else { pv = -d / 2 + t + pd / 2 + 0.05; pu = rng.range(-w / 2 + 1.5, w / 2 - 1.5); }
        } else { pu = rng.range(-w / 2 + 2, w / 2 - 2); pv = rng.range(-d / 2 + 2, d / 2 - 2.5); }
        if (Math.abs(pu - doorU) < 1.6 + pw / 2 && pv > -1.2) continue;     // door path
        if (Math.abs(pu - doorU) < 1.0 + pw / 2 && Math.abs(pv) < 1.0 + pd / 2) continue;
        if (stairs && pu + pw / 2 > stairs.uL - 0.8) continue;
        // keep chest corner free
        if (pv < -d / 2 + 1.9 && Math.abs(Math.abs(pu) - (w / 2 - 1.3)) < 1.2) continue;
        lbox(pu - pw / 2, b.levels[fl], pv - pd / 2, pu + pw / 2, b.levels[fl] + ph, pv + pd / 2, rng.pick([PAL.wood, PAL.woodDark, 0x9c7b5a, 0x6c5a4a, 0x8a6a8a, 0x5a7a8a]));
        placed++;
      }
      // chests
      var nCh = spec.chests !== undefined ? spec.chests : (w * d > 120 ? 2 : 1);
      if (fl > 0) nCh = Math.max(1, Math.round(nCh * 0.7));
      for (var ci = 0; ci < nCh; ci++) {
        var cu = (ci === 0 ? -1 : 1) * (w / 2 - 1.3), cv = -d / 2 + t + 0.7;
        if (stairs && cu > 0 && fl === 0 && false) cu = -cu;
        var cp = T(cu, cv);
        var face = ci === 0 ? 0 : 0;
        var spot = { x: cp[0], y: b.levels[fl], z: cp[1], rot: ((rot + face) % 4), tier: b.tier, building: b, floor: fl, kind: 'chest' };
        this.chestSpots.push(spot);
        b.chests.push(spot);
        lbox(cu - 0.55, b.levels[fl], cv - 0.45, cu + 0.55, b.levels[fl] + 0.02, cv + 0.45, 0x333333, { collide: false });
      }
      // floor loot spots
      var nFl = spec.floorLoot !== undefined ? spec.floorLoot : (w * d > 100 ? 2 : 1);
      for (var fi = 0; fi < nFl; fi++) {
        var fu = rng.range(-w / 2 + 1.5, w / 2 - 1.5), fv = rng.range(-d / 2 + 1.5, d / 2 - 2.5);
        if (stairs && fu > stairs.uL - 0.8) fu = -fu;
        var fp = T(fu, fv);
        this.floorSpots.push({ x: fp[0], y: b.levels[fl], z: fp[1], tier: b.tier, building: b, floor: fl });
      }
    }
    // collision spacing for decals
    this.buildings.push(b);
    this.landTargets.push({ x: cx, z: cz, tier: b.tier, poi: b.poi, building: b, weight: 1 + b.tier + (w * d) / 200 });
    return b;
  };

  /* bot navigation: waypoint list for reaching a chest/floor spot inside a building */
  World.prototype.pathInto = function (b, floor, tx, tz, fromX, fromY, fromZ) {
    var wp = b.waypoints, path = [];
    var inside = b.contains(fromX, fromZ, -0.2);
    var curFloor = 0;
    if (inside) for (var i = b.levels.length - 1; i >= 0; i--) if (fromY >= b.levels[i] - 0.6) { curFloor = i; break; }
    if (!inside) {
      path.push(wp.out, wp.doorIn);
      curFloor = 0;
    }
    if (curFloor === 0 && floor > 0) { path.push(wp.mid, wp.stairBot, wp.stairTop, wp.f2mid); }
    else if (curFloor > 0 && floor === 0) { path.push(wp.f2mid, wp.stairTop, wp.stairBot, wp.doorIn); }
    path.push([tx, tz]);
    return path;
  };

  /* ---- misc props ---- */
  World.prototype.crate = function (x, z, y) {
    if (y === undefined) y = this.terrain.heightAt(x, z);
    var s = 0.95 + this.rng.f() * 0.25;
    return this.addStructure({ kind: 'crate', x: x, y: y, z: z, sx: s, sy: s, sz: s, hp: 45, color: 0x9a7448, drops: 'minor' });
  };
  World.prototype.barrel = function (x, z, y) {
    if (y === undefined) y = this.terrain.heightAt(x, z);
    return this.addStructure({ kind: 'barrel', x: x, y: y, z: z, sx: 0.8, sy: 1.1, sz: 0.8, hp: 35, color: this.rng.pick([0xb04a3a, 0x3a6aa0, 0x5a8a4a]), round: true, drops: 'minor' });
  };
  World.prototype.car = function (x, z, rot, color) {
    var y = this.terrain.heightAt(x, z), L = 4.4, Wd = 1.9;
    var al = rot % 2 === 0;   // along x if rot even
    var hx = al ? L / 2 : Wd / 2, hz = al ? Wd / 2 : L / 2;
    this.box(x - hx, y + 0.35, z - hz, x + hx, y + 1.15, z + hz, color);
    var cx2 = al ? 0.55 : 0, cz2 = al ? 0 : 0.55;
    this.box(x - (al ? 1.2 : 0.85) + cx2 * 0.0, y + 1.15, z - (al ? 0.85 : 1.2), x + (al ? 1.2 : 0.85), y + 1.75, z + (al ? 0.85 : 1.2), 0x9fc3d8);
    this.box(x - hx + 0.1, y + 0.1, z - hz + 0.1, x + hx - 0.1, y + 0.35, z + hz - 0.1, 0x222222, { collide: false });
  };
  World.prototype.container = function (x, z, rot, level, color) {
    var y = this.terrain.heightAt(x, z) + (level || 0) * 2.6;
    var al = rot % 2 === 0, hx = al ? 3.05 : 1.25, hz = al ? 1.25 : 3.05;
    var yb = level ? y : this.terrain.heightAt(x, z) - 0.3;
    this.box(x - hx, yb, z - hz, x + hx, y + 2.6, z + hz, color || this.rng.pick(PAL.container));
  };
  World.prototype.fence = function (x0, z0, x1, z1, h) {
    var y = Math.max(this.terrain.heightAt(x0, z0), this.terrain.heightAt(x1, z1));
    var th = 0.12;
    if (Math.abs(x1 - x0) > Math.abs(z1 - z0)) this.box(Math.min(x0, x1), y, z0 - th, Math.max(x0, x1), y + (h || 1.0), z0 + th, PAL.wood);
    else this.box(x0 - th, y, Math.min(z0, z1), x0 + th, y + (h || 1.0), Math.max(z0, z1), PAL.wood);
  };
  World.prototype.tank = function (x, z, r, h) {
    var y = this.terrain.heightAt(x, z);
    this.cyl(x, z, y - 0.3, y + h, r, 0xc9ccd0, { sides: 14 });
    this.batch.addCyl(x, z, y + h, y + h + r * 0.35, r, r * 0.55, 14, 0xb0b4b8, true);
  };
  World.prototype.silo = function (x, z, r, h) {
    var y = this.terrain.heightAt(x, z);
    this.cyl(x, z, y - 0.3, y + h, r, 0xc7c2b8, { sides: 12 });
    this.batch.addCyl(x, z, y + h, y + h + r * 0.8, r, 0.0, 12, 0x8d9096, false);
  };

  /* ---- trees & rocks ---- */
  World.prototype.pine = function (x, z, s) {
    var y = this.terrain.heightAt(x, z), b = this.batch, trunkH = 2.0 * s;
    var g = 0x2e6b3a + (((x * 31 + z * 17) | 0) & 3) * 0x020402;
    b.addCyl(x, z, y - 0.2, y + trunkH + 1, 0.32 * s, 0.22 * s, 5, 0x6b4a30, false);
    b.addCyl(x, z, y + trunkH * 0.6, y + trunkH * 0.6 + 3.2 * s, 2.0 * s, 0.9 * s, 7, g, false);
    b.addCyl(x, z, y + trunkH * 0.6 + 2.2 * s, y + trunkH * 0.6 + 5.2 * s, 1.55 * s, 0.5 * s, 7, g + 0x050a05, false);
    b.addCyl(x, z, y + trunkH * 0.6 + 4.3 * s, y + trunkH * 0.6 + 7.2 * s, 1.1 * s, 0.0, 7, g + 0x0a140a, false);
    this.col.addCyl(x, z, 0.42 * s, y - 1, y + 12 * s, 'tree');
    this.treeCount++;
  };
  World.prototype.oak = function (x, z, s) {
    var y = this.terrain.heightAt(x, z), b = this.batch;
    var g = [0x4f8f3e, 0x5a9a44, 0x437f3a][((x * 13 + z * 7) | 0) & 1 ? 0 : 2];
    b.addCyl(x, z, y - 0.2, y + 3.2 * s, 0.4 * s, 0.28 * s, 5, 0x6b4a30, false);
    b.addBlob(x, y + 4.6 * s, z, 2.5 * s, 2.0 * s, 2.5 * s, g, 0.18);
    b.addBlob(x + 0.9 * s, y + 3.9 * s, z - 0.5 * s, 1.6 * s, 1.3 * s, 1.6 * s, g + 0x0a140a, 0.2);
    this.col.addCyl(x, z, 0.45 * s, y - 1, y + 10 * s, 'tree');
    this.treeCount++;
  };
  World.prototype.palm = function (x, z, s) {
    var y = this.terrain.heightAt(x, z), b = this.batch;
    b.addCyl(x, z, y - 0.2, y + 6 * s, 0.3 * s, 0.18 * s, 5, 0x9b7b53, false);
    b.addBlob(x, y + 6.3 * s, z, 2.3 * s, 0.7 * s, 2.3 * s, 0x3f9a4a, 0.3);
    this.col.addCyl(x, z, 0.35 * s, y - 1, y + 8 * s, 'tree');
    this.treeCount++;
  };
  World.prototype.rock = function (x, z, s) {
    var y = this.terrain.heightAt(x, z);
    this.batch.addBlob(x, y + s * 0.35, z, s, s * 0.75, s * 0.9, 0x85888b + (((x * 7 + z) | 0) & 7) * 0x010101, 0.28);
    this.col.addCyl(x, z, s * 0.85, y - 1, y + s * 0.9, 'rock');
  };

  World.prototype.scatterNature = function () {
    var T = this.terrain, rng = U.RNG(this.seed + 77), step = 10;
    var count = 0;
    for (var gz = -780; gz < 780; gz += step) for (var gx = -780; gx < 780; gx += step) {
      var x = gx + rng.f() * step, z = gz + rng.f() * step;
      var h = T.heightAt(x, z);
      if (h < 1.6 || h > 66) continue;
      if (T.roadDist(x, z) < 8) continue;
      var pad = T.padAt(x, z, 4);
      if (pad && !(pad.poi && (pad.poi.kind === 'cabins'))) continue;
      var sl = T.slopeAt(x, z);
      var dens = T.forestDensity(x, z);
      var p = U.clamp((dens - 0.02) * 3.2, 0, 0.92);
      if (pad) p = 0.35;
      if (h < 3.4) p = h > 2 ? 0.08 : 0;
      if (sl > 0.75) { if (rng.chance(0.06) && h > 6) this.rock(x, z, rng.range(1.2, 3.2)); continue; }
      if (rng.chance(0.012) && sl > 0.35) { this.rock(x, z, rng.range(1.2, 3)); continue; }
      if (!rng.chance(p + 0.018)) continue;
      var nearLand = h < 5.2;
      if (nearLand && rng.chance(0.5)) this.palm(x, z, rng.range(0.9, 1.3));
      else if (h > 38 || rng.chance(0.62)) this.pine(x, z, rng.range(0.8, 1.45));
      else this.oak(x, z, rng.range(0.8, 1.3));
      count++;
    }
    // boulders in the mountains
    for (var i = 0; i < 260; i++) {
      var rx = rng.range(-500, 500), rz = rng.range(-560, 100);
      var rh = T.heightAt(rx, rz);
      if (rh > 14 && !T.padAt(rx, rz, 4) && T.roadDist(rx, rz) > 8) this.rock(rx, rz, rng.range(1.4, 4.2));
    }
    return count;
  };

  World.prototype.nearestPOI = function (x, z) {
    var best = null, bd = 1e9;
    for (var i = 0; i < C.POIS.length; i++) {
      var p = C.POIS[i], d = U.dist2(x, z, p.x, p.z);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  };
  World.prototype.poiAt = function (x, z) {
    for (var i = 0; i < C.POIS.length; i++) { var p = C.POIS[i]; if (U.dist2(x, z, p.x, p.z) < p.r) return p; }
    return null;
  };

  /* face door toward a target point: returns rot 0..3 so that local +z points at (tx,tz) */
  World.prototype.rotToward = function (x, z, tx, tz) {
    var dx = tx - x, dz = tz - z;
    if (Math.abs(dz) >= Math.abs(dx)) return dz >= 0 ? 0 : 2;
    return dx >= 0 ? 3 : 1;
  };

  BR.Batcher = Batcher;
  BR.World = World;
  BR.PAL = PAL;
})(typeof globalThis !== 'undefined' ? globalThis : window);

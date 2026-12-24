/* build.js - player building: walls, floors and ramps on a 4 m grid. Pure simulation (colliders via World.addStructure).
   Pieces are destructible structures with material-dependent health. Ramps are six stair-step boxes sharing one health pool. */
(function (G) {
  'use strict';
  var BR = G.BR, C = BR.C, U = BR.U;
  var B = BR.Build = {};
  B.GRID = 4; B.LEVEL = 3; B.THICK = 0.35; B.COST = 10; B.MAXPIECES = 700;
  B.RANGE = 14;          // how far you can aim to edit / inspect your own pieces
  B.REACH = 6;           // how far from you a new piece can be placed (aim ray cap; snapping stays inside this too)
  B.PIECES = ['wall', 'floor', 'ramp'];
  /* hp is the fully built health; a fresh piece starts at START_FRAC of it and grows to full over buildT seconds (Fortnite-style build-up) */
  B.MATS = [
    { key: 'wood', name: 'Wood', hp: 150, buildT: 4.0, color: 0xb98a56 },
    { key: 'brick', name: 'Brick', hp: 300, buildT: 5.5, color: 0xb5503c },
    { key: 'metal', name: 'Metal', hp: 500, buildT: 7.0, color: 0x9aa6b4 }
  ];
  B.START_FRAC = 0.1;
  B.KINDNAME = { wall: 'Wall', floor: 'Floor', ramp: 'Ramp' };
  B.MAT_CAP = 999;

  B.newMats = function () { return { wood: 0, brick: 0, metal: 0 }; };
  B.addMat = function (f, key, n) { f.mats[key] = Math.min(B.MAT_CAP, f.mats[key] + n); };

  /* what a pickaxe swing yields, by collider tag / owner kind */
  B.harvest = function (f, h) {
    var c = h && h.c; if (!c || !f.mats) return null;
    var key = null, n = 0;
    if (c.tag === 'tree') { key = 'wood'; n = 20; }
    else if (c.tag === 'rock') { key = 'brick'; n = 20; }
    else if (c.tag === 'stage' && c.owner) { var k = c.owner.kind; if (k === 'tree' || k === 'crate') { key = 'wood'; n = 15; } else if (k === 'rock') { key = 'brick'; n = 15; } else if (k === 'barrel' || k === 'lamp' || k === 'flag') { key = 'metal'; n = 15; } }
    else if (c.tag === 'struct' && c.owner && !c.owner.built && !(c.owner.group)) { if (c.owner.kind === 'crate') { key = 'wood'; n = 12; } else if (c.owner.kind === 'barrel') { key = 'metal'; n = 12; } }
    else if (c.tag === 'static') { key = ['brick', 'metal', 'wood'][(c.id || 0) % 3]; n = 6; }
    if (!key) return null;
    B.addMat(f, key, n);
    return { key: key, n: n };
  };

  /* ---- spatial index: pieces bucketed by 4 m cell of their centre, so support / neighbour queries stay cheap ---- */
  function cellKey(ci, cj) { return ci + ',' + cj; }
  B.index = function (world, p) {
    var g = world.pieceGrid || (world.pieceGrid = {}), k = cellKey(Math.floor(p.x / B.GRID), Math.floor(p.z / B.GRID));
    (g[k] || (g[k] = [])).push(p); p.cell = k;
  };
  B.unindex = function (world, p) {
    var g = world.pieceGrid, a = g && g[p.cell]; if (!a) return;
    var i = a.indexOf(p); if (i >= 0) { a[i] = a[a.length - 1]; a.pop(); }
  };
  /* call fn(piece) for every piece whose centre lies within r metres (square) of x,z */
  B.near = function (world, x, z, r, fn) {
    var g = world.pieceGrid; if (!g) return;
    var c0 = Math.floor((x - r) / B.GRID), c1 = Math.floor((x + r) / B.GRID), d0 = Math.floor((z - r) / B.GRID), d1 = Math.floor((z + r) / B.GRID), i, j, a, n;
    for (i = c0; i <= c1; i++) for (j = d0; j <= d1; j++) {
      a = g[cellKey(i, j)]; if (!a) continue;
      for (n = 0; n < a.length; n++) { var q = a[n]; if (Math.abs(q.x - x) <= r && Math.abs(q.z - z) <= r) fn(q); }
    }
  };
  var TOUCH = 0.3;
  function boxTouch(a, b) {            // spec boxes, with a little tolerance: pieces that meet at an edge / face count as connected
    return a.x - a.sx / 2 <= b.x + b.sx / 2 + TOUCH && b.x - b.sx / 2 <= a.x + a.sx / 2 + TOUCH &&
      a.y <= b.y + b.sy + TOUCH && b.y <= a.y + a.sy + TOUCH &&
      a.z - a.sz / 2 <= b.z + b.sz / 2 + TOUCH && b.z - b.sz / 2 <= a.z + a.sz / 2 + TOUCH;
  }
  function touchingPieces(world, spec, skip) {
    var out = [];
    B.near(world, spec.x, spec.z, B.GRID + 0.9, function (q) { if (q !== skip && !q.dead && boxTouch(spec, q.spec)) out.push(q); });
    return out;
  }

  /* ---- placement target ---- */
  var _t = { valid: false, kind: 'wall', parts: null, key: '', x: 0, y: 0, z: 0, sx: 0, sy: 0, sz: 0, ref: 0, k: 0, why: '', snapped: false };
  var _s = { valid: false, kind: 'wall', parts: null, key: '', x: 0, y: 0, z: 0, sx: 0, sy: 0, sz: 0, ref: 0, k: 0, why: '', snapped: false };
  function snapDir(yaw) { var a = Math.round(yaw / (Math.PI / 2)); a = ((a % 4) + 4) % 4; return [[0, 1], [1, 0], [0, -1], [-1, 0]][a]; }   // forward = (sin yaw, cos yaw)
  function copyT(a, b) { for (var k in a) b[k] = a[k]; return b; }

  /* fill a target for an exact grid spot. cx,cz = cell indices; edge (walls): 0 west, 1 east, 2 north(-z), 3 south(+z); k = level above ref */
  B._fill = function (t, kind, cx, cz, k, edge, dirx, dirz, ref) {
    var G4 = B.GRID, x = cx * G4 + 2, z = cz * G4 + 2, sx = G4, sy = B.LEVEL, sz = G4;
    if (kind === 'wall') {
      if (edge === 0) { x = cx * G4; sx = B.THICK; } else if (edge === 1) { x = (cx + 1) * G4; sx = B.THICK; }
      else if (edge === 2) { z = cz * G4; sz = B.THICK; } else { z = (cz + 1) * G4; sz = B.THICK; }
    } else if (kind === 'floor') sy = B.THICK;
    t.kind = kind; t.ref = ref; t.x = x; t.y = ref + k * B.LEVEL; t.z = z; t.sx = sx; t.sy = sy; t.sz = sz; t.k = k; t.dirx = dirx || 0; t.dirz = dirz || (kind === 'ramp' && !dirx ? 1 : 0);
    t.snapped = false;
    return t;
  };

  B.target = function (game, f) {
    var inp = f.input, world = game.world, col = world.col, t = _t;
    var cp = Math.cos(inp.aimPitch), dx = Math.sin(inp.aimYaw) * cp, dy = Math.sin(inp.aimPitch), dz = Math.cos(inp.aimYaw) * cp;
    var ox = isFinite(inp.ox) && inp.ox !== undefined && f.isPlayer ? inp.ox : f.x, oy = isFinite(inp.oy) && f.isPlayer ? inp.oy : f.y + 1.6, oz = isFinite(inp.oz) && f.isPlayer ? inp.oz : f.z;
    t.valid = false; t.why = ''; t.parts = null; t.snapped = false;
    var h = col.raycast(ox, oy, oz, dx, dy, dz, B.REACH), px, py, pz, ref, owner = null, tHit = h ? h.t : B.REACH;
    if (h) { px = ox + dx * h.t; py = oy + dy * h.t; pz = oz + dz * h.t; owner = h.c && h.c.tag === 'struct' ? (h.c.owner.group || h.c.owner) : null; if (!(owner && owner.built)) owner = null; }
    else { px = ox + dx * B.REACH; pz = oz + dz * B.REACH; py = oy + dy * B.REACH; }
    var ax = px, ay = py, az = pz;                                        // the aimed point (kept for snapping)
    if (owner) ref = owner.ref;
    else if (h && h.ny > 0.5) ref = py;
    else if (h) ref = Math.max(world.terrain.heightAt(px, pz), py - 1.5);
    else ref = B.refNear(world, px, py, pz);                              // open air: inherit the reference level of a nearby built piece, else terrain
    px += dx * 0.35; py += dy * 0.35; pz += dz * 0.35;                   // nudge into the aimed cell
    var kind = B.PIECES[f.buildPiece | 0], G4 = B.GRID, ci = Math.floor(px / G4), cj = Math.floor(pz / G4), fx = px / G4 - ci, fz = pz / G4 - cj;
    var rel = py - ref, k, edge = 0;
    if (kind === 'wall') {
      k = Math.max(0, Math.floor((rel + 0.4) / B.LEVEL));
      var m = Math.min(fx, 1 - fx, fz, 1 - fz);
      edge = m === fx ? 0 : (m === 1 - fx ? 1 : (m === fz ? 2 : 3));
    } else k = Math.max(0, Math.round(rel / B.LEVEL));
    var dir = kind === 'ramp' ? snapDir(inp.aimYaw) : [0, 1];
    B._fill(t, kind, ci, cj, k, edge, dir[0], dir[1], ref);
    B._finish(game, f, t);
    if (!t.valid && (t.why === 'support' || t.why === 'far')) {
      var best = B._snap(game, f, kind, dir, ox, oy, oz, dx, dy, dz, ax, ay, az);
      if (best) { copyT(best, t); t.snapped = true; }
    }
    return t;
  };

  /* Connect instead of floating: when the aimed spot is not buildable (nothing to hold it / already taken / too far), pick the buildable spot
     nearest to where you are looking that is within reach of you and touches your structure (or the ground). */
  B._snap = function (game, f, kind, dir, ox, oy, oz, dx, dy, dz, ax, ay, az) {
    var world = game.world, G4 = B.GRID, tt = _s, best = null, bs = 1e9;
    var ci0 = Math.floor(ax / G4), cj0 = Math.floor(az / G4), di, dj, e, k, reach = B.REACH + 2;
    var nE = kind === 'wall' ? 4 : 1;
    for (di = -2; di <= 2; di++) for (dj = -2; dj <= 2; dj++) {
      var ci = ci0 + di, cj = cj0 + dj, ccx = ci * G4 + 2, ccz = cj * G4 + 2;
      var hx = ccx - f.x, hz = ccz - f.z; if (hx * hx + hz * hz > (reach + 2) * (reach + 2)) continue;
      var ref = B.refNear(world, ccx, ay, ccz), kc = Math.round((ay - ref) / B.LEVEL);
      for (k = 0; k <= Math.max(1, kc + 1); k++) {                  // every level up to the aimed one: looking up from the ground still builds at ground level
        for (e = 0; e < nE; e++) {
          B._fill(tt, kind, ci, cj, k, e, dir[0], dir[1], ref);
          B._finish(game, f, tt); if (!tt.valid) continue;
          var cx = tt.x, cy = tt.y + tt.sy / 2, cz = tt.z;
          var vx = cx - ox, vy = cy - oy, vz = cz - oz, s = U.clamp(vx * dx + vy * dy + vz * dz, 0, reach);
          var rx = ox + dx * s - cx, ry = oy + dy * s - cy, rz = oz + dz * s - cz;
          var ex = cx - ax, ey = cy - ay, ez = cz - az;
          var score = Math.sqrt(rx * rx + ry * ry + rz * rz) + 0.12 * Math.sqrt(ex * ex + ey * ey + ez * ez);
          if (score < bs) { bs = score; best = copyT(tt, _t2); }
        }
      }
    }
    return best;
  };
  var _t2 = { valid: false, kind: 'wall', key: '', x: 0, y: 0, z: 0, sx: 0, sy: 0, sz: 0, ref: 0, k: 0, why: '' };

  /* key + validity for a fully specified target (t.kind/x/y/z/sx/sy/sz/k/dirx/dirz/ref already set) */
  B._finish = function (game, f, t) {
    var world = game.world, kind = t.kind, x = t.x, y0 = t.y, z = t.z, sx = t.sx, sy = t.sy, sz = t.sz, k = t.k, dir = [t.dirx, t.dirz];
    t.valid = false; t.why = '';
    t.key = kind + '|' + Math.round(x * 2) + '|' + Math.round(z * 2) + '|' + k + (kind === 'ramp' ? '|' + dir[0] + dir[1] : '');
    if (world.buildMap && world.buildMap[t.key]) { t.why = 'occupied'; return t; }
    if (kind !== 'ramp' && world.buildMap) {
      var alt = kind + '|' + Math.round(x * 2) + '|' + Math.round(z * 2) + '|' + k; if (world.buildMap[alt]) { t.why = 'occupied'; return t; }
    }
    if (kind === 'ramp' && world.buildMap) for (var r = 0; r < 4; r++) { var dd = [[0, 1], [1, 0], [0, -1], [-1, 0]][r]; if (world.buildMap['ramp|' + Math.round(x * 2) + '|' + Math.round(z * 2) + '|' + k + '|' + dd[0] + dd[1]]) { t.why = 'occupied'; return t; } }
    if ((world.buildCount | 0) >= B.MAXPIECES) { t.why = 'limit'; return t; }
    var bx0 = x - sx / 2, bx1 = x + sx / 2, bz0 = z - sz / 2, bz1 = z + sz / 2, top = y0 + sy;
    for (var i = 0; i < game.fighters.length; i++) {
      var g = game.fighters[i]; if (g === f || !g.alive || g.state === 'bus' || g.state === 'staging') continue;     // you can build around/under yourself (you get pushed out / lifted)
      var qx = U.clamp(g.x, bx0, bx1), qz = U.clamp(g.z, bz0, bz1), ddx = g.x - qx, ddz = g.z - qz;
      if (ddx * ddx + ddz * ddz < 0.45 * 0.45 && g.y < top - 0.05 && g.y + g.h > y0 + 0.05) { t.why = 'blocked'; return t; }
    }
    if (Math.sqrt((x - f.x) * (x - f.x) + (z - f.z) * (z - f.z)) > B.REACH + 3.5 || Math.abs(y0 + sy / 2 - (f.y + 1)) > B.REACH + 4) { t.why = 'far'; return t; }
    if (k > 0) {                                      // above ground level a piece must touch an existing built piece (the same contact rule the collapse check uses)
      var cand = { x: x, y: y0, z: z, sx: sx, sy: sy, sz: sz }, found = false;
      B.near(world, x, z, B.GRID + 0.9, function (q) { if (!found && !q.dead && boxTouch(cand, q.spec)) found = true; });
      if (!found) { t.why = 'support'; return t; }
    }
    t.valid = true; return t;
  };

  /* reference (level-0) height for a cell: follows nearby built pieces so stacked builds stay aligned, else terrain */
  B.refNear = function (world, x, y, z) {
    var ref = world.terrain.heightAt(x, z), bd = 1e9;
    B.near(world, x, z, 6, function (q0) { var ddx = q0.x - x, ddz = q0.z - z, dd = ddx * ddx + ddz * ddz; if (dd < bd && dd < 36 && Math.abs(q0.y - y) < 5) { bd = dd; ref = q0.ref; } });
    return ref;
  };
  /* AI placement at an exact grid spot */
  B.placeAt = function (game, f, kind, cx, cz, k, edge, dirx, dirz, ref) {
    var t = _t;
    if (ref === undefined) ref = B.refNear(game.world, cx * B.GRID + 2, f.y, cz * B.GRID + 2);
    B._fill(t, kind, cx, cz, k, edge, dirx, dirz, ref);
    B._finish(game, f, t);
    if (!t.valid) return false;
    return B._commit(game, f, t);
  };
  B._commit = function (game, f, t) {
    var mi = f.buildMat | 0, M = B.MATS[mi];
    if (f.mats[M.key] < B.COST) return false;
    var piece = B.makePiece(game.world, { kind: t.kind, x: t.x, y: t.y, z: t.z, sx: t.sx, sy: t.sy, sz: t.sz, k: t.k, dirx: t.dirx, dirz: t.dirz, mat: mi, ref: t.ref, key: t.key, owner: f.id });
    if (t.kind === 'floor' && Math.abs(f.x - t.x) < t.sx / 2 + 0.3 && Math.abs(f.z - t.z) < t.sz / 2 + 0.3 && f.y < t.y + t.sy + 0.01 && f.y > t.y - 1.2) { f.y = t.y + t.sy; f.vy = Math.max(f.vy, 0); }
    f.mats[M.key] -= B.COST;
    game.events.push({ type: 'built', id: f.id, x: t.x, y: t.y + t.sy / 2, z: t.z, mat: mi });
    return piece;
  };

  /* create a piece (colliders + registry). Used by the simulation and by network clients mirroring the server. */
  B.makePiece = function (world, spec) {
    world.buildMap = world.buildMap || {}; world.buildCount = world.buildCount | 0; world.pieceSeq = world.pieceSeq | 0;
    var M = B.MATS[spec.mat];
    var piece = { built: true, id: spec.id !== undefined ? spec.id : ++world.pieceSeq, kind: spec.kind, hp: M.hp * B.START_FRAC, maxHp: M.hp, growing: true, key: spec.key, ref: spec.ref, parts: [], mat: spec.mat, owner: spec.owner, x: spec.x, y: spec.y, z: spec.z, spec: spec, mask: 0 };
    if (spec.id !== undefined) world.pieceSeq = Math.max(world.pieceSeq, spec.id);
    piece.mask = spec.mask | 0; spec.mask = piece.mask;
    B._buildParts(world, piece);
    world.buildMap[spec.key] = piece; world.buildCount++;
    B.index(world, piece);
    (world.growing || (world.growing = [])).push(piece);
    (world.tintQ || (world.tintQ = [])).push(piece);
    spec.id = piece.id; (world.pieceById || (world.pieceById = {}))[piece.id] = piece;
    if (world.pieceLog) world.pieceLog.adds.push(spec);
    return piece;
  };

  /* build-up: every fresh piece grows from START_FRAC to full health over its material's build time. Runs identically on the server and on clients. */
  B.update = function (world, dt) {
    var g = world.growing; if (!g || !g.length) return;
    for (var i = g.length - 1; i >= 0; i--) {
      var p = g[i];
      if (p.dead) { g[i] = g[g.length - 1]; g.pop(); continue; }
      var M = B.MATS[p.mat];
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * (1 - B.START_FRAC) / M.buildT * dt);
      if (p.hp >= p.maxHp) { p.growing = false; p.hp = p.maxHp; g[i] = g[g.length - 1]; g.pop(); (world.tintQ || (world.tintQ = [])).push(p); }
    }
  };

  /* ---- tile editing: every piece is a 3x3 grid of tiles (bit = row * 3 + col). A set bit means the tile is cut away.
     wall : col along the wall, row 0 = bottom   floor: col along x, row along z   ramp: col across the ramp, row along the climb ---- */
  B.FULL = 511;
  /* solid boxes for a piece with the given cut mask: strips of uncut tiles are merged so edited pieces stay cheap */
  B.boxesFor = function (spec, mask) {
    var out = [], ext = spec.k === 0 ? 0.6 : 0, c, r, i;
    if (mask === 0 && spec.kind !== 'ramp') return [{ kind: spec.kind === 'wall' ? 'bwall' : 'bfloor', x: spec.x, y: spec.y - ext, z: spec.z, sx: spec.sx, sy: spec.sy + ext, sz: spec.sz }];
    function cut(row, col) { return (mask >> (row * 3 + col)) & 1; }
    if (spec.kind === 'wall') {
      var alongX = spec.sx > spec.sz, L = alongX ? spec.sx : spec.sz, T = alongX ? spec.sz : spec.sx, tw = L / 3, th = spec.sy / 3;
      for (c = 0; c < 3; c++) {
        var u = -L / 2 + tw * (c + 0.5);
        for (r = 0; r < 3; r++) {
          if (cut(r, c)) continue;
          var r1 = r; while (r1 + 1 < 3 && !cut(r1 + 1, c)) r1++;
          var e0 = r === 0 ? ext : 0, y0 = spec.y + r * th - e0, hh = (r1 - r + 1) * th + e0;
          out.push({ kind: 'bwall', x: spec.x + (alongX ? u : 0), y: y0, z: spec.z + (alongX ? 0 : u), sx: alongX ? tw : T, sy: hh, sz: alongX ? T : tw });
          r = r1;
        }
      }
    } else if (spec.kind === 'floor') {
      var tw2 = spec.sx / 3, td = spec.sz / 3;
      for (r = 0; r < 3; r++) {
        for (c = 0; c < 3; c++) {
          if (cut(r, c)) continue;
          var c1 = c; while (c1 + 1 < 3 && !cut(r, c1 + 1)) c1++;
          var cx0 = -spec.sx / 2 + tw2 * c, cx1 = -spec.sx / 2 + tw2 * (c1 + 1);
          out.push({ kind: 'bfloor', x: spec.x + (cx0 + cx1) / 2, y: spec.y - ext, z: spec.z - spec.sz / 2 + td * (r + 0.5), sx: cx1 - cx0, sy: spec.sy + ext, sz: td });
          c = c1;
        }
      }
    } else {
      var n = 6, run = B.GRID / n, aw = B.GRID / 3, ax = -spec.dirz, az = spec.dirx;     // 'across' axis
      for (i = 0; i < n; i++) {
        var row = Math.floor(i / 2), along = -B.GRID / 2 + run * (i + 0.5), topH = 0.3 + i * 0.52;
        for (c = 0; c < 3; c++) {
          if (cut(row, c)) continue;
          var c2 = c; while (c2 + 1 < 3 && !cut(row, c2 + 1)) c2++;
          var a0 = -B.GRID / 2 + aw * c, a1 = -B.GRID / 2 + aw * (c2 + 1), am = (a0 + a1) / 2;
          out.push({ kind: 'bstep', x: spec.x + spec.dirx * along + ax * am, y: spec.y - ext, z: spec.z + spec.dirz * along + az * am,
            sx: spec.dirx ? run : (a1 - a0), sy: topH + ext, sz: spec.dirz ? run : (a1 - a0) });
          c = c2;
        }
      }
    }
    return out;
  };
  B._buildParts = function (world, piece) {
    var spec = piece.spec, M = B.MATS[piece.mat], boxes = B.boxesFor(spec, piece.mask), i;
    piece.parts = [];
    for (i = 0; i < boxes.length; i++) {
      var q = boxes[i], s = world.addStructure({ kind: q.kind, x: q.x, y: q.y, z: q.z, sx: q.sx, sy: q.sy, sz: q.sz, hp: 1e9, color: M.color });
      s.built = true; s.group = piece; s.matIdx = piece.mat; piece.parts.push(s);
    }
  };
  B._killParts = function (world, piece) {
    for (var i = 0; i < piece.parts.length; i++) {
      var s = piece.parts[i]; if (!s.dead) { s.dead = true; world.col.remove(s.collider); if (world.hooks.structureRemoved) world.hooks.structureRemoved(s); }
    }
    piece.parts = [];
  };
  /* apply a mask to a piece (simulation and network clients) */
  B.setMask = function (world, piece, mask) {
    if (piece.dead) return;
    B._killParts(world, piece);
    piece.mask = mask; piece.spec.mask = mask;
    B._buildParts(world, piece);
    (world.tintQ || (world.tintQ = [])).push(piece);
    if (world.pieceLog) world.pieceLog.edits.push([piece.id, mask]);
  };

  /* Where does a ray cross a piece's plane, and which of the 9 tiles is that? returns 0..8 or -1 */
  B.tileAt = function (piece, ox, oy, oz, dx, dy, dz) {
    var sp = piece.spec, t, hx, hy, hz, col, row, u, v;
    if (sp.kind === 'wall') {
      var alongX = sp.sx > sp.sz, L = alongX ? sp.sx : sp.sz;
      var d = alongX ? dz : dx; if (Math.abs(d) < 1e-6) return -1;
      t = ((alongX ? sp.z - oz : sp.x - ox)) / d; if (t < 0 || t > 40) return -1;
      hx = ox + dx * t; hy = oy + dy * t; hz = oz + dz * t;
      u = (alongX ? hx - sp.x : hz - sp.z) + L / 2; v = hy - sp.y;
      col = Math.floor(u / (L / 3)); row = Math.floor(v / (sp.sy / 3));
    } else if (sp.kind === 'floor') {
      if (Math.abs(dy) < 1e-6) return -1;
      t = (sp.y + sp.sy - oy) / dy; if (t < 0 || t > 40) return -1;
      hx = ox + dx * t; hz = oz + dz * t;
      col = Math.floor((hx - sp.x + sp.sx / 2) / (sp.sx / 3)); row = Math.floor((hz - sp.z + sp.sz / 2) / (sp.sz / 3));
    } else {
      var along0 = (ox - sp.x) * sp.dirx + (oz - sp.z) * sp.dirz, dAlong = dx * sp.dirx + dz * sp.dirz;
      var den = dy - 0.75 * dAlong; if (Math.abs(den) < 1e-6) return -1;
      t = (sp.y + 0.75 * (along0 + B.GRID / 2) - oy) / den; if (t < 0 || t > 40) return -1;
      hx = ox + dx * t; hz = oz + dz * t;
      var s = (hx - sp.x) * sp.dirx + (hz - sp.z) * sp.dirz + B.GRID / 2, w = (hx - sp.x) * (-sp.dirz) + (hz - sp.z) * sp.dirx + B.GRID / 2;
      row = Math.floor(s / (B.GRID / 3)); col = Math.floor(w / (B.GRID / 3));
    }
    if (col < 0 || col > 2 || row < 0 || row > 2) return -1;
    return row * 3 + col;
  };
  /* common edit shapes (fractions of the grid) */
  B.PRESETS = {
    wall: [{ name: 'Door', mask: (1 << 1) | (1 << 4) }, { name: 'Window', mask: 1 << 4 }, { name: 'Arch', mask: (1 << 1) | (1 << 4) | (1 << 7) }, { name: 'Peek slot', mask: 1 << 5 }],
    floor: [{ name: 'Hatch', mask: 1 << 4 }, { name: 'Corner', mask: 1 << 0 }, { name: 'Trench', mask: (1 << 3) | (1 << 4) | (1 << 5) }, { name: 'Ring', mask: 0x1EF }],
    ramp: [{ name: 'Notch', mask: (1 << 4) }, { name: 'Side cut', mask: (1 << 0) | (1 << 3) | (1 << 6) }, { name: 'Gap', mask: (1 << 3) | (1 << 4) | (1 << 5) }, { name: 'Bridge', mask: (1 << 3) | (1 << 5) }]
  };

  /* the built piece you are aiming at (only yours when `mine` is true) */
  B.pick = function (game, f, mine) {
    var inp = f.input, cp = Math.cos(inp.aimPitch), dx = Math.sin(inp.aimYaw) * cp, dy = Math.sin(inp.aimPitch), dz = Math.cos(inp.aimYaw) * cp;
    var ox = f.isPlayer && isFinite(inp.ox) ? inp.ox : f.x, oy = f.isPlayer && isFinite(inp.oy) ? inp.oy : f.y + 1.6, oz = f.isPlayer && isFinite(inp.oz) ? inp.oz : f.z;
    var h = game.world.col.raycast(ox, oy, oz, dx, dy, dz, B.RANGE + 4);
    if (!h || !h.c || h.c.tag !== 'struct') return null;
    var p = h.c.owner && h.c.owner.group; if (!p || p.dead) return null;
    if (mine && p.owner !== f.id) return null;
    return p;
  };

  /* validated edit (player command or bot decision). returns true if applied */
  B.edit = function (game, f, pieceId, mask) {
    var world = game.world, p = world.pieceById && world.pieceById[pieceId];
    mask = mask | 0;
    if (!p || p.dead || !f.alive || f.state !== 'ground') return false;
    if (p.owner !== f.id || mask < 0 || mask >= B.FULL || mask === p.mask) return false;
    if (Math.sqrt((p.x - f.x) * (p.x - f.x) + (p.z - f.z) * (p.z - f.z)) > B.RANGE + 6) return false;
    // restoring a tile may not trap somebody inside it
    var boxes = B.boxesFor(p.spec, mask), i, j;
    for (i = 0; i < game.fighters.length; i++) {
      var g = game.fighters[i]; if (!g.alive || g.state === 'bus' || g.state === 'staging') continue;
      for (j = 0; j < boxes.length; j++) {
        var q = boxes[j], qx = U.clamp(g.x, q.x - q.sx / 2, q.x + q.sx / 2), qz = U.clamp(g.z, q.z - q.sz / 2, q.z + q.sz / 2), ddx = g.x - qx, ddz = g.z - qz;
        if (ddx * ddx + ddz * ddz < 0.4 * 0.4 && g.y < q.y + q.sy - 0.05 && g.y + g.h > q.y + 0.05 && ((p.mask & ~mask) !== 0)) {
          var wasSolid = false, k; for (k = 0; k < p.parts.length; k++) { var o = p.parts[k]; if (Math.abs(o.x - q.x) < 1e-3 && Math.abs(o.y - q.y) < 1e-3 && Math.abs(o.z - q.z) < 1e-3 && Math.abs(o.sy - q.sy) < 1e-3 && Math.abs(o.sx - q.sx) < 1e-3 && Math.abs(o.sz - q.sz) < 1e-3) wasSolid = true; }
          if (!wasSolid) { if (f.isPlayer) game.events.push({ type: 'buildFail', id: f.id, why: 'blocked' }); return false; }
        }
      }
    }
    B.setMask(world, p, mask);
    game.events.push({ type: 'edited', id: f.id, x: p.x, y: p.y + 1.2, z: p.z });
    return true;
  };

  B.place = function (game, f) {
    if (!f.mats) return false;
    var mi = f.buildMat | 0, M = B.MATS[mi];
    if (f.mats[M.key] < B.COST) { game.events.push({ type: 'buildFail', id: f.id, why: 'mats' }); return false; }
    var t = B.target(game, f);
    if (!t.valid) { if (f.isPlayer) game.events.push({ type: 'buildFail', id: f.id, why: t.why }); return false; }
    return B._commit(game, f, t);
  };

  /* called by World.damageStructure for grouped (built) structures. returns true when the whole piece is destroyed */
  B.damage = function (world, s, dmg, events, by) {
    var p = s.group; if (p.dead) return false;
    p.hp -= dmg;
    var hp = Math.max(0, Math.round(p.hp));
    if (world.pieceLog) world.pieceLog.hp.push([p.id, hp]);
    if (events) events.push({ type: 'structHit', x: s.x, y: s.y + s.sy / 2, z: s.z, id: s.id, pid: p.id, hp: hp, max: p.maxHp, dmg: Math.round(dmg), by: by === undefined ? -1 : by });
    if (p.hp > 0) return false;
    var px = p.x, py = p.y + 1.2, pz = p.z, col = B.MATS[p.mat].color;
    B.remove(world, p, events);
    if (events) events.push({ type: 'structDestroyed', x: px, y: py, z: pz, s: s, color: col });
    return true;
  };
  /* remove a piece. Unless noCollapse is set, anything that was only held up by it comes down too (events: optional list for effects) */
  B.remove = function (world, p, events, noCollapse) {
    if (p.dead) return; p.dead = true;
    if (world.pieceLog) world.pieceLog.dels.push(p.id);
    if (world.pieceById) delete world.pieceById[p.id];
    B._killParts(world, p);
    B.unindex(world, p);
    if (world.buildMap && world.buildMap[p.key] === p) { delete world.buildMap[p.key]; world.buildCount = Math.max(0, (world.buildCount | 0) - 1); }
    if (!noCollapse) B.collapse(world, p, events);
  };

  /* structural integrity: a piece must be joined to the ground (a level-0 piece) through a chain of touching pieces.
     After `gone` was removed, every group of pieces that lost its last link to the ground collapses. */
  B.anchored = function (p) { return p.spec.k === 0; };
  B.collapse = function (world, gone, events) {
    var seeds = touchingPieces(world, gone.spec, gone), seen = {}, doomed = [], i, j;
    for (i = 0; i < seeds.length; i++) {
      var s0 = seeds[i]; if (seen[s0.id]) continue;
      var comp = [s0], held = B.anchored(s0), head = 0; seen[s0.id] = 1;
      while (head < comp.length) {
        var c = comp[head++], nb = touchingPieces(world, c.spec, c);
        for (j = 0; j < nb.length; j++) { var q = nb[j]; if (seen[q.id]) continue; seen[q.id] = 1; comp.push(q); if (B.anchored(q)) held = true; }
      }
      if (!held) for (j = 0; j < comp.length; j++) doomed.push(comp[j]);
    }
    if (!doomed.length) return 0;
    for (i = 0; i < doomed.length; i++) {
      var d = doomed[i];
      if (events) events.push({ type: 'structDestroyed', x: d.x, y: d.y + 1.2, z: d.z, color: B.MATS[d.mat].color, collapse: 1 });
      B.remove(world, d, null, true);
    }
    if (events) events.push({ type: 'collapse', x: gone.x, y: gone.y + 1.5, z: gone.z, n: doomed.length });
    return doomed.length;
  };
  B.clearAll = function (world) {
    var i, keep = [];
    for (i = 0; i < world.structures.length; i++) { var s = world.structures[i]; if (s.built) { if (!s.dead) { s.dead = true; world.col.remove(s.collider); if (world.hooks.structureRemoved) world.hooks.structureRemoved(s); } } else keep.push(s); }
    world.structures = keep; world.buildMap = {}; world.buildCount = 0; world.pieceById = {}; world.pieceGrid = {}; world.growing = []; world.tintQ = [];
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

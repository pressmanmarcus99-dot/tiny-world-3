/* physics.js - collision world: boxes + vertical cylinders in a spatial grid, raycasts, character movement.
   Colliders can be added/removed at runtime (destructible objects, player-built structures later). */
(function (G) {
  'use strict';
  var BR = G.BR, U = BR.U, C = BR.C, P = C.P;

  function CollisionWorld(terrain) {
    this.terrain = terrain;
    this.cell = 12;
    this.n = Math.ceil(C.WORLD / this.cell) + 3;
    this.cells = new Array(this.n * this.n);
    this.nextId = 1;
    this.mark = 0;
    this.hit = { t: 0, kind: '', c: null, nx: 0, ny: 1, nz: 0 };
    this.platform = null;   // optional staging platform {x,y,z,r}
  }

  CollisionWorld.prototype._ci = function (v) {
    var i = Math.floor((v + C.HALF) / this.cell) + 1;
    return i < 0 ? 0 : (i >= this.n ? this.n - 1 : i);
  };

  CollisionWorld.prototype._insert = function (c, x0, z0, x1, z1) {
    var i0 = this._ci(x0), i1 = this._ci(x1), j0 = this._ci(z0), j1 = this._ci(z1);
    for (var j = j0; j <= j1; j++) for (var i = i0; i <= i1; i++) {
      var k = j * this.n + i;
      var arr = this.cells[k];
      if (!arr) arr = this.cells[k] = [];
      arr.push(c);
    }
  };

  CollisionWorld.prototype.addBox = function (x0, y0, z0, x1, y1, z1, tag, owner) {
    var c = { t: 0, x0: x0, y0: y0, z0: z0, x1: x1, y1: y1, z1: z1, id: this.nextId++, alive: true, tag: tag || 'static', owner: owner || null, m: 0 };
    this._insert(c, x0, z0, x1, z1);
    return c;
  };
  CollisionWorld.prototype.addCyl = function (x, z, r, y0, y1, tag, owner) {
    var c = { t: 1, x: x, z: z, r: r, y0: y0, y1: y1, id: this.nextId++, alive: true, tag: tag || 'static', owner: owner || null, m: 0 };
    this._insert(c, x - r, z - r, x + r, z + r);
    return c;
  };
  CollisionWorld.prototype.remove = function (c) {
    if (!c || !c.alive) return;
    c.alive = false;
    var x0, z0, x1, z1;
    if (c.t === 0) { x0 = c.x0; z0 = c.z0; x1 = c.x1; z1 = c.z1; } else { x0 = c.x - c.r; z0 = c.z - c.r; x1 = c.x + c.r; z1 = c.z + c.r; }
    var i0 = this._ci(x0), i1 = this._ci(x1), j0 = this._ci(z0), j1 = this._ci(z1);
    for (var j = j0; j <= j1; j++) for (var i = i0; i <= i1; i++) {
      var arr = this.cells[j * this.n + i];
      if (!arr) continue;
      var idx = arr.indexOf(c);
      if (idx >= 0) { arr[idx] = arr[arr.length - 1]; arr.pop(); }
    }
  };

  /* terrain height clamped to the walkable sea floor */
  CollisionWorld.prototype.floorAt = function (x, z) {
    var h = this.terrain.heightAt(x, z);
    return h < C.FLOOR_Y ? C.FLOOR_Y : h;
  };

  /* highest box top under the circle that is <= maxTop */
  CollisionWorld.prototype.supportY = function (x, z, r, maxTop) {
    var best = -1e9;
    var i0 = this._ci(x - r), i1 = this._ci(x + r), j0 = this._ci(z - r), j1 = this._ci(z + r);
    var m = ++this.mark, rr = r * 0.85;
    for (var j = j0; j <= j1; j++) for (var i = i0; i <= i1; i++) {
      var arr = this.cells[j * this.n + i];
      if (!arr) continue;
      for (var k = 0; k < arr.length; k++) {
        var c = arr[k];
        if (c.m === m || c.t !== 0) continue;
        c.m = m;
        if (c.y1 > maxTop || c.y1 <= best) continue;
        var px = x < c.x0 ? c.x0 : (x > c.x1 ? c.x1 : x);
        var pz = z < c.z0 ? c.z0 : (z > c.z1 ? c.z1 : z);
        var dx = x - px, dz = z - pz;
        if (dx * dx + dz * dz <= rr * rr) best = c.y1;
      }
    }
    var pl = this.platform;
    if (pl) {
      var ddx = x - pl.x, ddz = z - pl.z;
      if (ddx * ddx + ddz * ddz <= pl.r * pl.r && pl.y <= maxTop && pl.y > best) best = pl.y;
    }
    return best;
  };

  /* push the fighter out of boxes/cylinders in XZ. returns number of contacts */
  CollisionWorld.prototype.resolveXZ = function (f) {
    var r = P.radius, contacts = 0;
    for (var pass = 0; pass < 2; pass++) {
      var i0 = this._ci(f.x - r), i1 = this._ci(f.x + r), j0 = this._ci(f.z - r), j1 = this._ci(f.z + r);
      var m = ++this.mark;
      var top = f.y + f.h, stepY = f.y + P.step;
      for (var j = j0; j <= j1; j++) for (var i = i0; i <= i1; i++) {
        var arr = this.cells[j * this.n + i];
        if (!arr) continue;
        for (var k = 0; k < arr.length; k++) {
          var c = arr[k];
          if (c.m === m) continue;
          c.m = m;
          if (c.t === 0) {
            if (c.y1 <= stepY || c.y0 >= top) continue;
            var px = f.x < c.x0 ? c.x0 : (f.x > c.x1 ? c.x1 : f.x);
            var pz = f.z < c.z0 ? c.z0 : (f.z > c.z1 ? c.z1 : f.z);
            var dx = f.x - px, dz = f.z - pz, d2 = dx * dx + dz * dz;
            if (d2 >= r * r) continue;
            contacts++;
            if (d2 > 1e-9) {
              var d = Math.sqrt(d2), push = (r - d) / d;
              f.x += dx * push; f.z += dz * push;
              var nx = dx / d, nz = dz / d, vn = f.vx * nx + f.vz * nz;
              if (vn < 0) { f.vx -= vn * nx; f.vz -= vn * nz; }
            } else {
              // centre is inside the box: leave through the nearest face
              var l = f.x - c.x0, rgt = c.x1 - f.x, fr = f.z - c.z0, bk = c.z1 - f.z;
              var mn = Math.min(l, rgt, fr, bk);
              if (mn === l) { f.x = c.x0 - r; f.vx = Math.min(f.vx, 0); }
              else if (mn === rgt) { f.x = c.x1 + r; f.vx = Math.max(f.vx, 0); }
              else if (mn === fr) { f.z = c.z0 - r; f.vz = Math.min(f.vz, 0); }
              else { f.z = c.z1 + r; f.vz = Math.max(f.vz, 0); }
            }
          } else {
            if (f.y >= c.y1 - 0.05 || top <= c.y0) continue;
            var cdx = f.x - c.x, cdz = f.z - c.z, cd2 = cdx * cdx + cdz * cdz, rs = c.r + r;
            if (cd2 >= rs * rs) continue;
            contacts++;
            var cd = Math.sqrt(cd2) || 0.0001;
            f.x = c.x + cdx / cd * rs; f.z = c.z + cdz / cd * rs;
            var cnx = cdx / cd, cnz = cdz / cd, cvn = f.vx * cnx + f.vz * cnz;
            if (cvn < 0) { f.vx -= cvn * cnx; f.vz -= cvn * cnz; }
          }
        }
      }
    }
    return contacts;
  };

  /* lowest ceiling (box underside) between yFrom and yTo above the fighter */
  CollisionWorld.prototype.ceilingY = function (x, z, r, yFrom, yTo) {
    var best = 1e9;
    var i0 = this._ci(x - r), i1 = this._ci(x + r), j0 = this._ci(z - r), j1 = this._ci(z + r);
    var m = ++this.mark, rr = r * 0.8;
    for (var j = j0; j <= j1; j++) for (var i = i0; i <= i1; i++) {
      var arr = this.cells[j * this.n + i];
      if (!arr) continue;
      for (var k = 0; k < arr.length; k++) {
        var c = arr[k];
        if (c.m === m || c.t !== 0) continue;
        c.m = m;
        if (c.y0 < yFrom - 0.02 || c.y0 > yTo || c.y0 >= best) continue;
        var px = x < c.x0 ? c.x0 : (x > c.x1 ? c.x1 : x);
        var pz = z < c.z0 ? c.z0 : (z > c.z1 ? c.z1 : z);
        var dx = x - px, dz = z - pz;
        if (dx * dx + dz * dz <= rr * rr) best = c.y0;
      }
    }
    return best;
  };

  /* Integrate a fighter: uses f.x,y,z, f.vx,vy,vz, f.h, f.gravityScale, f.collide.
     Sets f.onGround, f.floorY. Returns landing speed (>0) if it landed this tick. */
  CollisionWorld.prototype.move = function (f, dt) {
    var r = P.radius, half = C.HALF - 2;
    var sp = Math.sqrt(f.vx * f.vx + f.vz * f.vz) * dt;
    var n = sp > 0.3 ? Math.ceil(sp / 0.3) : 1, sdt = dt / n;
    var ter = this.terrain;
    for (var s = 0; s < n; s++) {
      var nx = f.x + f.vx * sdt, nz = f.z + f.vz * sdt;
      if (f.onGround && f.collide) {
        var th0 = this.floorAt(f.x, f.z);
        var th1 = this.floorAt(nx, nz), run = Math.sqrt((nx - f.x) * (nx - f.x) + (nz - f.z) * (nz - f.z)) || 1e-6;
        if (th1 > f.y + 0.12 && (th1 - th0) > P.maxSlope * run) {
          // too steep: try sliding along one axis
          var okx = this.floorAt(nx, f.z) - th0 <= P.maxSlope * Math.abs(nx - f.x) || this.floorAt(nx, f.z) <= f.y + 0.12;
          var okz = this.floorAt(f.x, nz) - th0 <= P.maxSlope * Math.abs(nz - f.z) || this.floorAt(f.x, nz) <= f.y + 0.12;
          if (okx && Math.abs(nx - f.x) > 1e-6) { nz = f.z; }
          else if (okz && Math.abs(nz - f.z) > 1e-6) { nx = f.x; }
          else { nx = f.x; nz = f.z; f.vx *= 0.5; f.vz *= 0.5; }
        }
      }
      f.x = nx; f.z = nz;
      if (f.collide) this.resolveXZ(f);
      if (!(f.onPlatform && this.platform)) {          // the practice island floats outside the map: world bounds must not drag fighters off it
        if (f.x > half) { f.x = half; f.vx = 0; } else if (f.x < -half) { f.x = -half; f.vx = 0; }
        if (f.z > half) { f.z = half; f.vz = 0; } else if (f.z < -half) { f.z = -half; f.vz = 0; }
      }
    }
    // staging platform boundary
    var pl = this.platform;
    if (pl && f.onPlatform) {
      var pdx = f.x - pl.x, pdz = f.z - pl.z, pd = Math.sqrt(pdx * pdx + pdz * pdz), lim = pl.r - 0.6;
      if (pd > lim) { f.x = pl.x + pdx / pd * lim; f.z = pl.z + pdz / pd * lim; }
    }

    // vertical
    var yprev = f.y;
    f.vy -= P.gravity * (f.gravityScale === undefined ? 1 : f.gravityScale) * dt;
    if (f.vy < -90) f.vy = -90;
    f.y += f.vy * dt;
    var landed = 0;
    if (f.collide) {
      if (f.vy > 0) {
        var cy = this.ceilingY(f.x, f.z, r, yprev + f.h - 0.1, f.y + f.h);
        if (cy < 1e8) { f.y = cy - f.h; f.vy = 0; }
      }
      var fl = this.floorAt(f.x, f.z);
      var sup = this.supportY(f.x, f.z, r, yprev + P.step);
      var gh = sup > fl ? sup : fl;
      f.floorY = gh;
      if (f.y <= gh) {
        if (f.vy < 0) landed = -f.vy;
        f.y = gh; f.vy = 0; f.onGround = true;
      } else if (f.onGround && f.vy <= 0 && f.y - gh <= 0.5) {
        f.y = gh; f.vy = 0; f.onGround = true;
      } else {
        f.onGround = false;
      }
    } else {
      f.onGround = false;
    }
    return landed;
  };

  /* ---------- raycasting ---------- */
  CollisionWorld.prototype.rayTerrain = function (ox, oy, oz, dx, dy, dz, maxT) {
    var ter = this.terrain, t = 0, y, h, prevT = 0;
    var above = oy - ter.heightAt(ox, oz);
    if (above < 0) return 0;
    while (t < maxT) {
      var x = ox + dx * t, z = oz + dz * t;
      y = oy + dy * t; h = ter.heightAt(x, z);
      var gap = y - h;
      if (gap < 0) {
        var lo = prevT, hi = t;
        for (var b = 0; b < 6; b++) {
          var mid = (lo + hi) * 0.5;
          if (oy + dy * mid < ter.heightAt(ox + dx * mid, oz + dz * mid)) hi = mid; else lo = mid;
        }
        return hi;
      }
      if (dy > 0.05 && y > 110) return -1;
      prevT = t;
      var step = gap * 0.45;
      t += step < 0.8 ? 0.8 : (step > 16 ? 16 : step);
    }
    return -1;
  };

  /* Cast a ray (direction must be normalised). Returns shared hit object or null. */
  CollisionWorld.prototype.raycast = function (ox, oy, oz, dx, dy, dz, maxT) {
    var hit = this.hit, best = maxT, kind = '', bc = null, bnx = 0, bny = 1, bnz = 0;
    var tt = this.rayTerrain(ox, oy, oz, dx, dy, dz, maxT);
    if (tt >= 0 && tt < best) { best = tt; kind = 'terrain'; bnx = 0; bny = 1; bnz = 0; }
    var pl = this.platform;
    if (pl && dy < -1e-4) {
      var tp = (pl.y - oy) / dy;
      if (tp > 0 && tp < best) {
        var px = ox + dx * tp - pl.x, pz = oz + dz * tp - pl.z;
        if (px * px + pz * pz < pl.r * pl.r) { best = tp; kind = 'terrain'; bnx = 0; bny = 1; bnz = 0; }
      }
    }
    // grid traversal
    var cs = this.cell, half = C.HALF;
    var x = ox, z = oz;
    var ci = Math.floor((x + half) / cs), cj = Math.floor((z + half) / cs);
    var stepI = dx > 0 ? 1 : -1, stepJ = dz > 0 ? 1 : -1;
    var tMaxX = Math.abs(dx) < 1e-9 ? 1e30 : ((dx > 0 ? (ci + 1) * cs - half - x : ci * cs - half - x) / dx);
    var tMaxZ = Math.abs(dz) < 1e-9 ? 1e30 : ((dz > 0 ? (cj + 1) * cs - half - z : cj * cs - half - z) / dz);
    var tDX = Math.abs(dx) < 1e-9 ? 1e30 : cs / Math.abs(dx);
    var tDZ = Math.abs(dz) < 1e-9 ? 1e30 : cs / Math.abs(dz);
    var m = ++this.mark, tcur = 0, guard = 0;
    while (tcur <= best && guard++ < 400) {
      var arr = this.cells[(cj + 1) * this.n + (ci + 1)];
      if (arr && ci >= -1 && cj >= -1 && ci + 1 < this.n && cj + 1 < this.n) {
        for (var k = 0; k < arr.length; k++) {
          var c = arr[k];
          if (c.m === m) continue;
          c.m = m;
          var t;
          if (c.t === 0) {
            var t0 = 0, t1 = best, nxx = 0, nyy = 0, nzz = 0, ok = true;
            // x slab
            if (Math.abs(dx) < 1e-9) { if (ox < c.x0 || ox > c.x1) ok = false; }
            else {
              var a = (c.x0 - ox) / dx, b = (c.x1 - ox) / dx, sgn = -1;
              if (a > b) { var tmp = a; a = b; b = tmp; sgn = 1; }
              if (a > t0) { t0 = a; nxx = sgn; nyy = 0; nzz = 0; }
              if (b < t1) t1 = b;
              if (t0 > t1) ok = false;
            }
            if (ok) {
              if (Math.abs(dy) < 1e-9) { if (oy < c.y0 || oy > c.y1) ok = false; }
              else {
                var a2 = (c.y0 - oy) / dy, b2 = (c.y1 - oy) / dy, sg2 = -1;
                if (a2 > b2) { var tm2 = a2; a2 = b2; b2 = tm2; sg2 = 1; }
                if (a2 > t0) { t0 = a2; nxx = 0; nyy = sg2; nzz = 0; }
                if (b2 < t1) t1 = b2;
                if (t0 > t1) ok = false;
              }
            }
            if (ok) {
              if (Math.abs(dz) < 1e-9) { if (oz < c.z0 || oz > c.z1) ok = false; }
              else {
                var a3 = (c.z0 - oz) / dz, b3 = (c.z1 - oz) / dz, sg3 = -1;
                if (a3 > b3) { var tm3 = a3; a3 = b3; b3 = tm3; sg3 = 1; }
                if (a3 > t0) { t0 = a3; nxx = 0; nyy = 0; nzz = sg3; }
                if (b3 < t1) t1 = b3;
                if (t0 > t1) ok = false;
              }
            }
            if (ok && t0 >= 0 && t0 < best) { best = t0; kind = 'box'; bc = c; bnx = nxx; bny = nyy; bnz = nzz; }
          } else {
            var ex = ox - c.x, ez = oz - c.z;
            var A = dx * dx + dz * dz;
            if (A > 1e-9) {
              var B = 2 * (ex * dx + ez * dz), Cc = ex * ex + ez * ez - c.r * c.r;
              var disc = B * B - 4 * A * Cc;
              if (disc >= 0) {
                var sq = Math.sqrt(disc);
                t = (-B - sq) / (2 * A);
                if (t >= 0 && t < best) {
                  var yy = oy + dy * t;
                  if (yy >= c.y0 && yy <= c.y1) {
                    best = t; kind = 'cyl'; bc = c;
                    var hx = ox + dx * t - c.x, hz = oz + dz * t - c.z, hl = Math.sqrt(hx * hx + hz * hz) || 1;
                    bnx = hx / hl; bny = 0; bnz = hz / hl;
                  } else if (dy < 0 && yy > c.y1) {
                    var tTop = (c.y1 - oy) / dy;
                    if (tTop >= 0 && tTop < best) {
                      var tx2 = ox + dx * tTop - c.x, tz2 = oz + dz * tTop - c.z;
                      if (tx2 * tx2 + tz2 * tz2 <= c.r * c.r) { best = tTop; kind = 'cyl'; bc = c; bnx = 0; bny = 1; bnz = 0; }
                    }
                  }
                }
              }
            }
          }
        }
      }
      if (tMaxX < tMaxZ) { tcur = tMaxX; tMaxX += tDX; ci += stepI; } else { tcur = tMaxZ; tMaxZ += tDZ; cj += stepJ; }
      if (ci < -2 || cj < -2 || ci > this.n || cj > this.n) break;
    }
    if (!kind) return null;
    hit.t = best; hit.kind = kind; hit.c = bc; hit.nx = bnx; hit.ny = bny; hit.nz = bnz;
    return hit;
  };

  /* true when something solid lies between two points */
  CollisionWorld.prototype.blocked = function (ax, ay, az, bx, by, bz) {
    var dx = bx - ax, dy = by - ay, dz = bz - az;
    var d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d < 0.01) return false;
    var h = this.raycast(ax, ay, az, dx / d, dy / d, dz / d, d - 0.15);
    return !!h;
  };

  BR.CollisionWorld = CollisionWorld;
})(typeof globalThis !== 'undefined' ? globalThis : window);

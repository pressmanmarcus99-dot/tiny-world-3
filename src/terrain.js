/* terrain.js - procedural island heightfield, POI pads, lake, roads, biome queries */
(function (G) {
  'use strict';
  var BR = G.BR, U = BR.U, C = BR.C;

  function Terrain(seed) {
    this.seed = seed || 1337;
    this.size = C.WORLD;
    this.half = C.HALF;
    this.res = 2;
    this.N = (this.size / this.res | 0) + 1;
    this.pads = [];
    this.scatter = [];
    this.roads = [];          // arrays of [x,z] points
    this.pois = C.POIS;
    this.nHill = U.Noise(this.seed);
    this.nDet = U.Noise(this.seed + 17);
    this.nCoast = U.Noise(this.seed + 31);
    this.nForest = U.Noise(this.seed + 57);
    this.nRoad = U.Noise(this.seed + 91);
    this.nCol = U.Noise(this.seed + 123);
    this.generate();
  }

  Terrain.prototype.rawHeight = function (x, z) {
    var d = Math.sqrt(x * x + z * z) / C.ISLAND_R;
    var warp = this.nCoast.fbm(x * 0.0035 + 11.3, z * 0.0035 - 4.7, 3, 2, 0.5) * 0.30 +
      this.nCoast.n2(x * 0.013, z * 0.013) * 0.04;
    var rr = d + warp;
    var land = 1 - U.smooth(0.55, 1.0, rr);
    var e = -10 + 14.6 * U.smooth(0.0, 0.5, land);
    var inland = U.smooth(0.35, 0.75, land);
    e += this.nHill.fbm(x * 0.0052, z * 0.0052, 4, 2, 0.5) * 12 * inland;
    e += this.nDet.n2(x * 0.03, z * 0.03) * 1.3 * inland;
    for (var i = 0; i < C.PEAKS.length; i++) {
      var p = C.PEAKS[i];
      var dx = x - p.x, dz = z - p.z;
      var d2 = dx * dx + dz * dz;
      if (d2 > p.s * p.s * 16) continue;
      var rid = this.nDet.ridged(x * 0.012 + i * 7, z * 0.012, 3);
      e += p.h * Math.exp(-d2 / (2 * p.s * p.s)) * (0.8 + 0.4 * rid);
    }
    return e;
  };

  Terrain.prototype.generate = function () {
    var N = this.N, res = this.res, half = this.half, i, j, x, z;
    var H = this.h = new Float32Array(N * N);
    for (j = 0; j < N; j++) {
      z = -half + j * res;
      for (i = 0; i < N; i++) {
        x = -half + i * res;
        H[j * N + i] = this.rawHeight(x, z);
      }
    }
    var self = this;

    // ---- Pads (flat areas for POIs) ----
    var pois = C.POIS, k;
    for (k = 0; k < pois.length; k++) {
      var P = pois[k];
      var ph = P.auto ? this.rawHeight(P.x, P.z) - 2 : (P.h !== undefined ? P.h : U.clamp(this.rawHeight(P.x, P.z), 3.4, 48));
      P.baseH = ph;
      this.pads.push({ x: P.x, z: P.z, rin: P.pad, rout: P.pad * 1.38, h: ph, poi: P });
    }
    // scattered small pads for farmhouses / cabins / outposts
    var rng = U.RNG(this.seed + 5);
    var tries = 0, types = ['farmhouse', 'cabin', 'shack', 'ranger', 'cabin', 'farmhouse', 'outpost'];
    while (this.scatter.length < 26 && tries < 4000) {
      tries++;
      var sx = rng.range(-560, 560), sz = rng.range(-560, 560);
      var rh = this.rawHeight(sx, sz);
      if (rh < 4.5 || rh > 40) continue;
      if (Math.sqrt(sx * sx + sz * sz) > 590) continue;
      var ok = true;
      for (k = 0; k < pois.length; k++) if (U.dist2(sx, sz, pois[k].x, pois[k].z) < pois[k].r + 50) { ok = false; break; }
      if (!ok) continue;
      for (k = 0; k < this.scatter.length; k++) if (U.dist2(sx, sz, this.scatter[k].x, this.scatter[k].z) < 120) { ok = false; break; }
      if (!ok) continue;
      var s1 = this.rawHeight(sx + 12, sz) - rh, s2 = this.rawHeight(sx, sz + 12) - rh;
      if (Math.abs(s1) > 3 || Math.abs(s2) > 3) continue;
      var sc = { x: sx, z: sz, h: rh, type: types[this.scatter.length % types.length] };
      this.scatter.push(sc);
      this.pads.push({ x: sx, z: sz, rin: 15, rout: 26, h: rh, poi: null });
    }
    for (k = 0; k < this.pads.length; k++) {
      var pd = this.pads[k];
      var i0 = Math.max(0, Math.floor((pd.x - pd.rout + half) / res)), i1 = Math.min(N - 1, Math.ceil((pd.x + pd.rout + half) / res));
      var j0 = Math.max(0, Math.floor((pd.z - pd.rout + half) / res)), j1 = Math.min(N - 1, Math.ceil((pd.z + pd.rout + half) / res));
      for (j = j0; j <= j1; j++) {
        z = -half + j * res;
        for (i = i0; i <= i1; i++) {
          x = -half + i * res;
          var dd = Math.sqrt((x - pd.x) * (x - pd.x) + (z - pd.z) * (z - pd.z));
          if (dd >= pd.rout) continue;
          var w = 1 - U.smooth(pd.rin, pd.rout, dd);
          H[j * N + i] = U.lerp(H[j * N + i], pd.h, w);
        }
      }
    }

    // ---- Lake carve ----
    var lake = null;
    for (k = 0; k < pois.length; k++) if (pois[k].kind === 'lake') lake = pois[k];
    if (lake) {
      this.lake = { x: lake.x, z: lake.z, r: 46 };
      var lr = 60;
      var li0 = Math.floor((lake.x - lr + half) / res), li1 = Math.ceil((lake.x + lr + half) / res);
      var lj0 = Math.floor((lake.z - lr + half) / res), lj1 = Math.ceil((lake.z + lr + half) / res);
      for (j = lj0; j <= lj1; j++) {
        z = -half + j * res;
        for (i = li0; i <= li1; i++) {
          x = -half + i * res;
          var ld = Math.sqrt((x - lake.x) * (x - lake.x) + (z - lake.z) * (z - lake.z));
          ld += this.nDet.n2(x * 0.05, z * 0.05) * 4;
          var lw = 1 - U.smooth(30, 56, ld);
          if (lw > 0) H[j * N + i] = U.lerp(H[j * N + i], -3.4, lw);
        }
      }
    }

    // ---- Roads ----
    var rd = this.rd = new Float32Array(N * N);
    rd.fill(99);
    var rt = new Float32Array(N * N);
    var byId = {};
    for (k = 0; k < pois.length; k++) byId[pois[k].id] = pois[k];
    for (k = 0; k < C.ROADS.length; k++) {
      var a = byId[C.ROADS[k][0]], b = byId[C.ROADS[k][1]];
      this.roads.push(this._buildRoad(a, b, k));
    }
    var W_IN = 5, W_OUT = 16;
    for (k = 0; k < this.roads.length; k++) {
      var pts = this.roads[k];
      for (var s = 0; s < pts.length - 1; s++) {
        var p0 = pts[s], p1 = pts[s + 1];
        var minx = Math.min(p0[0], p1[0]) - W_OUT, maxx = Math.max(p0[0], p1[0]) + W_OUT;
        var minz = Math.min(p0[1], p1[1]) - W_OUT, maxz = Math.max(p0[1], p1[1]) + W_OUT;
        var ii0 = Math.max(0, Math.floor((minx + half) / res)), ii1 = Math.min(N - 1, Math.ceil((maxx + half) / res));
        var jj0 = Math.max(0, Math.floor((minz + half) / res)), jj1 = Math.min(N - 1, Math.ceil((maxz + half) / res));
        var sx0 = p1[0] - p0[0], sz0 = p1[1] - p0[1], sl2 = sx0 * sx0 + sz0 * sz0 || 1;
        for (j = jj0; j <= jj1; j++) {
          z = -half + j * res;
          for (i = ii0; i <= ii1; i++) {
            x = -half + i * res;
            var t = U.clamp(((x - p0[0]) * sx0 + (z - p0[1]) * sz0) / sl2, 0, 1);
            var cx = p0[0] + sx0 * t, cz = p0[1] + sz0 * t;
            var dist = Math.sqrt((x - cx) * (x - cx) + (z - cz) * (z - cz));
            var idx = j * N + i;
            if (dist < rd[idx]) { rd[idx] = dist; rt[idx] = U.lerp(p0[2], p1[2], t); }
          }
        }
      }
    }
    for (j = 0; j < N; j++) for (i = 0; i < N; i++) {
      var id = j * N + i;
      if (rd[id] < W_OUT) {
        var rw = 1 - U.smooth(W_IN, W_OUT, rd[id]);
        var gx = -half + i * res, gz = -half + j * res;
        for (k = 0; k < this.pads.length; k++) {
          var pp = this.pads[k], pdist = Math.sqrt((gx - pp.x) * (gx - pp.x) + (gz - pp.z) * (gz - pp.z));
          if (pdist < pp.rout) rw *= U.smooth(pp.rin * 0.9, pp.rout, pdist);
        }
        H[id] = U.lerp(H[id], rt[id], rw);
      }
    }
  };

  /* Build a wobbly road from POI a to POI b; returns points [x,z,targetHeight] spaced ~10m */
  Terrain.prototype._buildRoad = function (a, b, seedOff) {
    var self = this;
    var dx = b.x - a.x, dz = b.z - a.z, len = Math.sqrt(dx * dx + dz * dz);
    var nx = -dz / len, nz = dx / len;
    var n = Math.max(3, Math.round(len / 45));
    var ctrl = [];
    for (var i = 0; i <= n; i++) {
      var t = i / n;
      var off = this.nRoad.n2(t * 3.1 + seedOff * 7.3, seedOff * 1.7) * 55 * Math.sin(Math.PI * t);
      ctrl.push([a.x + dx * t + nx * off, a.z + dz * t + nz * off]);
    }
    // Catmull-Rom densify
    var pts = [];
    function cr(p0, p1, p2, p3, t) {
      var t2 = t * t, t3 = t2 * t;
      return [0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)];
    }
    for (i = 0; i < ctrl.length - 1; i++) {
      var p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
      var steps = Math.max(2, Math.round(U.dist2(p1[0], p1[1], p2[0], p2[1]) / 10));
      for (var s = 0; s < steps; s++) pts.push(cr(p0, p1, p2, p3, s / steps));
    }
    pts.push(ctrl[ctrl.length - 1]);
    // sample heights (pad-aware via current grid) and smooth along the road
    var hs = [];
    for (i = 0; i < pts.length; i++) hs.push(Math.max(self.heightAt(pts[i][0], pts[i][1]), 1.4));
    var sm = [];
    for (i = 0; i < pts.length; i++) {
      var sum = 0, cnt = 0;
      for (var w = -7; w <= 7; w++) {
        var q = i + w;
        if (q < 0 || q >= pts.length) continue;
        sum += hs[q]; cnt++;
      }
      sm.push(sum / cnt);
    }
    sm[0] = hs[0]; sm[sm.length - 1] = hs[hs.length - 1];
    for (i = 0; i < pts.length; i++) pts[i].push(sm[i]);
    return pts;
  };

  Terrain.prototype.heightAt = function (x, z) {
    var half = this.half, N = this.N;
    var fx = (x + half) / this.res, fz = (z + half) / this.res;
    if (fx < 0) fx = 0; else if (fx > N - 1.001) fx = N - 1.001;
    if (fz < 0) fz = 0; else if (fz > N - 1.001) fz = N - 1.001;
    var ix = fx | 0, iz = fz | 0, tx = fx - ix, tz = fz - iz;
    var h = this.h, o = iz * N + ix;
    var a = h[o], b = h[o + 1], c = h[o + N], d = h[o + N + 1];
    return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
  };
  Terrain.prototype.slopeAt = function (x, z) {
    var e = 2;
    var dx = this.heightAt(x + e, z) - this.heightAt(x - e, z);
    var dz = this.heightAt(x, z + e) - this.heightAt(x, z - e);
    return Math.sqrt(dx * dx + dz * dz) / (2 * e);
  };
  Terrain.prototype.roadDist = function (x, z) {
    var i = Math.round((x + this.half) / this.res), j = Math.round((z + this.half) / this.res);
    if (i < 0 || j < 0 || i >= this.N || j >= this.N) return 99;
    return this.rd[j * this.N + i];
  };
  /* Distance inside a pad area: returns the pad whose rout contains the point, or null */
  Terrain.prototype.padAt = function (x, z, extra) {
    extra = extra || 0;
    for (var i = 0; i < this.pads.length; i++) {
      var p = this.pads[i];
      if (U.dist2(x, z, p.x, p.z) < p.rout + extra) return p;
    }
    return null;
  };
  Terrain.prototype.forestDensity = function (x, z) {
    return this.nForest.fbm(x * 0.0065 + 5, z * 0.0065 + 9, 3, 2, 0.5) + 0.12;
  };
  Terrain.prototype.isLand = function (x, z) { return this.heightAt(x, z) > 0.6; };

  /* Ground colour (0..255 rgb) for the terrain splat texture and minimap */
  Terrain.prototype.colorAt = function (x, z, h, slope, out) {
    var r, g, b;
    var n = this.nCol.n2(x * 0.045, z * 0.045) * 0.5 + this.nCol.n2(x * 0.19, z * 0.19) * 0.5;
    if (h < -0.2) {
      var dp = U.sat(-h / 8);
      r = U.lerp(62, 18, dp) | 0; g = U.lerp(130, 70, dp) | 0; b = U.lerp(150, 120, dp) | 0;
    } else if (h < 1.7) {
      r = 214 + n * 10; g = 198 + n * 10; b = 150 + n * 8;
    } else {
      var f = this.forestDensity(x, z);
      var gr = 86 + n * 14, gg = 142 + n * 16, gb = 62 + n * 8;
      if (f > 0.12) { gr -= 16; gg -= 22; gb -= 6; }
      r = gr; g = gg; b = gb;
      if (h < 3.1) { var sa = U.smooth(1.7, 3.1, h); r = U.lerp(214, r, sa); g = U.lerp(198, g, sa); b = U.lerp(150, b, sa); }
      if (slope > 0.42 || h > 52) {
        var rk = U.sat((slope - 0.42) / 0.3 + (h > 52 ? (h - 52) / 22 : 0));
        r = U.lerp(r, 122 + n * 16, rk); g = U.lerp(g, 118 + n * 14, rk); b = U.lerp(b, 110 + n * 12, rk);
      }
      if (h > 74) {
        var sn = U.sat((h - 74) / 10 - Math.max(0, slope - 0.7));
        r = U.lerp(r, 238, sn); g = U.lerp(g, 242, sn); b = U.lerp(b, 248, sn);
      }
    }
    out = out || [0, 0, 0];
    out[0] = r; out[1] = g; out[2] = b;
    return out;
  };

  BR.Terrain = Terrain;
})(typeof globalThis !== 'undefined' ? globalThis : window);

/* util.js - namespace, math helpers, seeded RNG, Perlin noise */
(function (G) {
  'use strict';
  var BR = G.BR = G.BR || {};
  var U = BR.U = {};

  U.TAU = Math.PI * 2;
  U.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  U.lerp = function (a, b, t) { return a + (b - a) * t; };
  U.sat = function (v) { return v < 0 ? 0 : (v > 1 ? 1 : v); };
  U.smooth = function (a, b, x) { var t = U.sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  U.wrap = function (a) {
    while (a > Math.PI) a -= U.TAU;
    while (a < -Math.PI) a += U.TAU;
    return a;
  };
  U.angDiff = function (from, to) { return U.wrap(to - from); };
  U.approach = function (v, t, d) { return v < t ? Math.min(v + d, t) : Math.max(v - d, t); };
  U.damp = function (cur, target, rate, dt) { return cur + (target - cur) * (1 - Math.exp(-rate * dt)); };
  U.dist2 = function (ax, az, bx, bz) { var dx = ax - bx, dz = az - bz; return Math.sqrt(dx * dx + dz * dz); };
  U.fmtTime = function (s) {
    s = Math.max(0, Math.ceil(s));
    var m = Math.floor(s / 60), r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  };

  /* Mulberry32 seeded RNG */
  U.RNG = function (seed) {
    var a = (seed >>> 0) || 1;
    var r = {};
    r.f = function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    r.range = function (lo, hi) { return lo + (hi - lo) * r.f(); };
    r.int = function (lo, hi) { return Math.floor(lo + (hi - lo + 1) * r.f()); };
    r.pick = function (arr) { return arr[Math.floor(r.f() * arr.length) % arr.length]; };
    r.chance = function (p) { return r.f() < p; };
    r.gauss = function () {
      var u = 0, v = 0;
      while (u === 0) u = r.f();
      while (v === 0) v = r.f();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(U.TAU * v);
    };
    r.shuffle = function (arr) {
      for (var i = arr.length - 1; i > 0; i--) {
        var j = Math.floor(r.f() * (i + 1));
        var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
      }
      return arr;
    };
    r.weighted = function (weights) {
      var sum = 0, i;
      for (i = 0; i < weights.length; i++) sum += weights[i];
      var x = r.f() * sum;
      for (i = 0; i < weights.length; i++) { x -= weights[i]; if (x <= 0) return i; }
      return weights.length - 1;
    };
    return r;
  };

  /* Gameplay RNG (replaceable for deterministic tests) */
  BR.rng = U.RNG((Math.random() * 4294967296) >>> 0);
  BR.setSeed = function (s) { BR.rng = U.RNG(s); };

  /* 2D Perlin noise */
  U.Noise = function (seed) {
    var rng = U.RNG(seed);
    var perm = [], i;
    for (i = 0; i < 256; i++) perm[i] = i;
    rng.shuffle(perm);
    var p = new Uint8Array(512);
    for (i = 0; i < 512; i++) p[i] = perm[i & 255];
    function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
    function grad(h, x, z) {
      switch (h & 7) {
        case 0: return x + z; case 1: return x - z; case 2: return -x + z; case 3: return -x - z;
        case 4: return x; case 5: return -x; case 6: return z; default: return -z;
      }
    }
    var n = {};
    n.n2 = function (x, z) {
      var xi = Math.floor(x), zi = Math.floor(z);
      var xf = x - xi, zf = z - zi;
      xi &= 255; zi &= 255;
      var u = fade(xf), v = fade(zf);
      var aa = p[p[xi] + zi], ab = p[p[xi] + zi + 1], ba = p[p[xi + 1] + zi], bb = p[p[xi + 1] + zi + 1];
      var x1 = grad(aa, xf, zf) + u * (grad(ba, xf - 1, zf) - grad(aa, xf, zf));
      var x2 = grad(ab, xf, zf - 1) + u * (grad(bb, xf - 1, zf - 1) - grad(ab, xf, zf - 1));
      return (x1 + v * (x2 - x1)) * 1.1;
    };
    n.fbm = function (x, z, oct, lac, gain) {
      oct = oct || 4; lac = lac || 2; gain = gain || 0.5;
      var amp = 1, f = 1, sum = 0, norm = 0;
      for (var o = 0; o < oct; o++) {
        sum += amp * n.n2(x * f, z * f);
        norm += amp; amp *= gain; f *= lac;
      }
      return sum / norm;
    };
    n.ridged = function (x, z, oct) {
      var amp = 1, f = 1, sum = 0, norm = 0;
      for (var o = 0; o < (oct || 3); o++) {
        sum += amp * (1 - Math.abs(n.n2(x * f, z * f)));
        norm += amp; amp *= 0.5; f *= 2;
      }
      return sum / norm;
    };
    return n;
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

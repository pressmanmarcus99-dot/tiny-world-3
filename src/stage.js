/* Staging ("pre") island layout - shared by the simulation (colliders) and renderer (visuals).
   Positions are local to the island centre. Deterministic per match from the given RNG. */
(function () {
  'use strict';
  var BR = globalThis.BR, U = BR.U;
  var Stage = BR.Stage = {};

  // kind -> collider radius (0 = no collision) and height
  Stage.KINDS = {
    tree: { r: 0.45, h: 6 }, crate: { r: 0.9, h: 1.6 }, lamp: { r: 0.25, h: 4 }, fire: { r: 0.9, h: 0.8 },
    tent: { r: 2.1, h: 2.4 }, bench: { r: 0.0, h: 0 }, rock: { r: 1.2, h: 1.6 }, flag: { r: 0.2, h: 5 }, barrel: { r: 0.55, h: 1.2 },
    dummy: { r: 0.5, h: 1.8 }
  };

  Stage.build = function (rng, R) {
    var props = [], i, tries;
    function free(x, z, rad) {
      for (var k = 0; k < props.length; k++) { var q = props[k], dx = q.x - x, dz = q.z - z; if (dx * dx + dz * dz < (rad + q.rad + 1.2) * (rad + q.rad + 1.2)) return false; }
      return true;
    }
    function add(kind, x, z, extra) {
      var K = Stage.KINDS[kind], p = { kind: kind, x: x, z: z, rot: rng.f() * U.TAU, s: 0.9 + rng.f() * 0.3, rad: Math.max(K.r, 0.8), r: K.r, h: K.h };
      if (extra) for (var k in extra) p[k] = extra[k];
      props.push(p); return p;
    }
    function ring(kind, n, rMin, rMax, extra) {
      for (var j = 0; j < n; j++) for (tries = 0; tries < 25; tries++) {
        var a = rng.f() * U.TAU, r = rng.range(rMin, rMax), x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (free(x, z, Stage.KINDS[kind].r)) { add(kind, x, z, extra); break; }
      }
    }
    // centre is kept clear (spawn / gathering space); camp on one side, training yard on the other
    var campA = rng.f() * U.TAU, cx = Math.cos(campA) * (R * 0.55), cz = Math.sin(campA) * (R * 0.55);
    add('fire', cx, cz);
    for (i = 0; i < 4; i++) { var ba = i / 4 * U.TAU + 0.4; add('bench', cx + Math.cos(ba) * 3.2, cz + Math.sin(ba) * 3.2, { rot: ba }); }
    for (i = 0; i < 2; i++) { var ta = campA + (i ? 0.55 : -0.55); add('tent', Math.cos(ta) * (R * 0.78), Math.sin(ta) * (R * 0.78), { rot: ta + 3.14 }); }
    var yardA = campA + Math.PI, yx = Math.cos(yardA) * (R * 0.5), yz = Math.sin(yardA) * (R * 0.5);
    for (i = 0; i < 3; i++) add('dummy', yx + (i - 1) * 3.4 * Math.cos(yardA + 1.57), yz + (i - 1) * 3.4 * Math.sin(yardA + 1.57), { rot: yardA });
    ring('crate', 5, R * 0.55, R * 0.85);
    ring('barrel', 4, R * 0.55, R * 0.85);
    ring('tree', 14, R * 0.6, R * 0.9);
    ring('rock', 4, R * 0.6, R * 0.88);
    // lamp posts and flags around the rim
    for (i = 0; i < 8; i++) { var la = i / 8 * U.TAU + 0.2; add(i % 2 ? 'flag' : 'lamp', Math.cos(la) * (R - 2.5), Math.sin(la) * (R - 2.5), { rot: la }); }
    return props;
  };
})();

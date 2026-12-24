/* storm.js - shrinking safe zone with randomised future circles */
(function (G) {
  'use strict';
  var BR = G.BR, U = BR.U, C = BR.C;

  function Storm(world) {
    this.world = world;
    this.reset();
  }

  Storm.prototype.reset = function () {
    var S = C.STORM;
    this.cx = 0; this.cz = 0; this.r = S.startRadius;
    this.phase = 0;                // 0 = before first shrink; i = shrinking/finished phase i (1-based)
    this.mode = 'idle';            // idle | wait | shrink | done
    this.timer = 0;                // seconds left in current mode
    this.fromX = 0; this.fromZ = 0; this.fromR = this.r;
    this.nx = 0; this.nz = 0; this.nr = this.r;
    this.dps = 0;
    this.active = false;
  };

  Storm.prototype.start = function () {
    this.active = true;
    this.phase = 0;
    this._planNext();
    this.mode = 'wait'; this.timer = C.STORM.firstDelay;
  };

  /* choose the next circle fully inside the current one, centred on land when possible */
  Storm.prototype._planNext = function () {
    var S = C.STORM, ph = S.phases[this.phase];
    if (!ph) { this.nx = this.cx; this.nz = this.cz; this.nr = this.r; return; }
    var rng = BR.rng, best = null;
    for (var tries = 0; tries < 20; tries++) {
      var maxOff = Math.max(0, (this.r - ph.radius) * 0.85);
      var a = rng.f() * U.TAU, d = Math.sqrt(rng.f()) * maxOff;
      var x = this.cx + Math.cos(a) * d, z = this.cz + Math.sin(a) * d;
      if (this.phase === 0) {   // first circle: keep it over land
        if (!this.world.terrain.isLand(x, z)) continue;
      }
      best = [x, z];
      if (this.world.terrain.isLand(x, z)) break;
    }
    if (!best) best = [this.cx, this.cz];
    this.nx = best[0]; this.nz = best[1]; this.nr = ph.radius;
  };

  Storm.prototype.update = function (dt) {
    if (!this.active || this.mode === 'done') return;
    var S = C.STORM;
    this.timer -= dt;
    if (this.mode === 'wait') {
      if (this.timer <= 0) {
        this.phase++;
        this.mode = 'shrink';
        this.timer = S.phases[this.phase - 1].shrink;
        this.fromX = this.cx; this.fromZ = this.cz; this.fromR = this.r;
        this.dps = S.phases[this.phase - 1].dps;
        this.shrinkTotal = this.timer;
      }
    } else if (this.mode === 'shrink') {
      var t = 1 - Math.max(0, this.timer) / this.shrinkTotal;
      this.cx = U.lerp(this.fromX, this.nx, t); this.cz = U.lerp(this.fromZ, this.nz, t); this.r = U.lerp(this.fromR, this.nr, t);
      if (this.timer <= 0) {
        this.cx = this.nx; this.cz = this.nz; this.r = this.nr;
        if (this.phase >= S.phases.length) { this.mode = 'done'; return; }
        this._planNext();
        this.mode = 'wait'; this.timer = S.phases[this.phase].wait;
      }
    }
  };

  /* 'outside' amount: positive distance beyond the edge, negative inside */
  Storm.prototype.edgeDist = function (x, z) {
    return Math.sqrt((x - this.cx) * (x - this.cx) + (z - this.cz) * (z - this.cz)) - this.r;
  };
  Storm.prototype.isInside = function (x, z, margin) { return this.edgeDist(x, z) < -(margin || 0); };
  Storm.prototype.currentDps = function () {
    if (!this.active) return 0;
    // before the first shrink the circle still hurts anyone beyond the start radius
    return this.dps || 1;
  };
  /* is point inside the NEXT (target) circle */
  Storm.prototype.insideNext = function (x, z, margin) {
    var d = Math.sqrt((x - this.nx) * (x - this.nx) + (z - this.nz) * (z - this.nz));
    return d < this.nr - (margin || 0);
  };
  Storm.prototype.label = function () {
    if (!this.active) return '';
    if (this.mode === 'wait') return 'Storm forms in';
    if (this.mode === 'shrink') return 'Storm closing';
    return 'Final circle';
  };

  BR.Storm = Storm;
})(typeof globalThis !== 'undefined' ? globalThis : window);

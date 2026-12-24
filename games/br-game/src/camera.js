/* camera.js - Fortnite-style third-person camera: over-the-shoulder, smooth follow, collision, zoom, ADS.
   Pure maths (no THREE) - outputs position / look target / fov for the renderer. */
(function (G) {
  'use strict';
  var BR = G.BR, U = BR.U, C = BR.C;

  function CameraRig() {
    this.yaw = 0; this.pitch = 0.18;
    this.zoom = 4.6;             // desired distance (user zoom)
    this.minZoom = 2.2; this.maxZoom = 9;
    this.curDist = 4.6; this.ads = 0; this.shoulder = 1; this.shoulderCur = 1;
    this.px = 0; this.py = 0; this.pz = 0;       // smoothed pivot
    this.x = 0; this.y = 10; this.z = 0;         // camera position
    this.tx = 0; this.ty = 0; this.tz = 0;       // look target
    this.fov = 78; this.baseFov = 78;
    this.ox = 0; this.oy = 0; this.oz = 0;       // bullet ray origin
    this.mode = 'follow';
    this.initd = false;
    this.shake = 0;
    this.scoped = false;
  }

  CameraRig.prototype.snap = function () { this.initd = false; };

  CameraRig.prototype.setZoom = function (d) { this.zoom = U.clamp(d, this.minZoom, this.maxZoom); };

  CameraRig.prototype.turn = function (look) {
    this.yaw = U.wrap(this.yaw + look.dyaw);
    this.pitch = U.clamp(this.pitch + look.dpitch, -1.25, 1.35);
  };

  /* subject: {x,y,z,eyeY,h,state,crouch, ads(0/1), sprint(0/1), scoped}; col: CollisionWorld */
  CameraRig.prototype.update = function (dt, s, look, col) {
    this.yaw = U.wrap(this.yaw + look.dyaw);
    this.pitch = U.clamp(this.pitch + look.dpitch, -1.25, 1.35);
    var air = s.state === 'freefall' || s.state === 'glide';
    var bus = s.state === 'bus';
    var adsT = (s.ads && !air && !bus) ? 1 : 0;
    this.ads = U.damp(this.ads, adsT, 14, dt);
    this.scoped = !!s.scoped;

    var dist = this.zoom, shoulderOff = 0.78, heightOff = 0.32;
    if (air) { dist = Math.max(this.zoom, 7.5); shoulderOff = 0; heightOff = 0.8; }
    else if (bus) { dist = 24; shoulderOff = 0; heightOff = 4; }
    else if (s.state === 'staging') { dist = Math.max(this.zoom, 5.2); }
    var adsDist = 2.1;
    dist = U.lerp(dist, adsDist, this.ads);
    shoulderOff = U.lerp(shoulderOff, 1.0, this.ads);
    heightOff = U.lerp(heightOff, 0.2, this.ads);
    this.shoulderCur = U.damp(this.shoulderCur, this.shoulder, 10, dt);

    // pivot follows the fighter's (smoothed) eye position
    var tx = s.x, ty = (s.eyeY !== undefined ? s.eyeY : s.y + 1.6), tz = s.z;
    if (!this.initd) { this.px = tx; this.py = ty; this.pz = tz; this.curDist = dist; this.initd = true; }
    else {
      var k = 1 - Math.exp(-(bus ? 6 : 26) * dt);
      this.px += (tx - this.px) * k; this.pz += (tz - this.pz) * k;
      this.py += (ty - this.py) * (1 - Math.exp(-16 * dt));
    }
    var cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    var dx = sy * cp, dy = sp, dz = cy * cp;                   // look direction
    var rx = -cy, rz = sy;                                       // right vector
    var so = shoulderOff * this.shoulderCur;

    // keep the shoulder offset from clipping into walls: ray from head to shoulder point
    var hx = this.px, hy = this.py + 0.1, hz = this.pz;
    if (so !== 0 && col) {
      var sh = col.raycast(hx, hy, hz, rx * Math.sign(so), 0, rz * Math.sign(so), Math.abs(so) + 0.25);
      if (sh) so = Math.sign(so) * Math.max(0, sh.t - 0.25);
    }
    var pvx = hx + rx * so, pvy = hy + heightOff, pvz = hz + rz * so;

    // camera boom with collision
    var want = dist, hit = null;
    if (col) {
      hit = col.raycast(pvx, pvy, pvz, -dx, -dy, -dz, dist + 0.3);
      if (hit) want = Math.max(0.35, hit.t - 0.28);
    }
    if (want < this.curDist) this.curDist = U.damp(this.curDist, want, 40, dt);
    else this.curDist = U.damp(this.curDist, want, 5, dt);
    if (this.curDist > want) this.curDist = want;   // never behind a wall

    this.x = pvx - dx * this.curDist; this.y = pvy - dy * this.curDist; this.z = pvz - dz * this.curDist;
    // keep above terrain
    if (col) {
      var gy = col.floorAt(this.x, this.z) + 0.3;
      if (this.y < gy) this.y = gy;
    }
    this.tx = this.x + dx * 60; this.ty = this.y + dy * 60; this.tz = this.z + dz * 60;
    // bullet origin: along the camera ray at the player's depth so we can't shoot through geometry behind them
    var off = Math.max(0, this.curDist + 0.2);
    this.ox = this.x + dx * off; this.oy = this.y + dy * off; this.oz = this.z + dz * off;
    this.dirx = dx; this.diry = dy; this.dirz = dz;

    // FOV
    var f = this.baseFov + (s.sprint ? 5 : 0) + (air ? 6 : 0);
    f = U.lerp(f, this.baseFov * 0.78, this.ads);
    if (this.scoped) f = 24;
    this.fov = U.damp(this.fov, f, 10, dt);
  };

  BR.CameraRig = CameraRig;
})(typeof globalThis !== 'undefined' ? globalThis : window);

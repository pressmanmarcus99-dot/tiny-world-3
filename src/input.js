/* input.js - keyboard / mouse with pointer-lock when available and a cursor-steering fallback
   (Apps Script's sandboxed iframe may refuse pointer lock). Also converts input into Fighter input. */
(function (G) {
  'use strict';
  var BR = G.BR, U = BR.U, C = BR.C;

  var In = BR.Input = {
    keys: {}, edge: {}, mouse: { left: false, right: false, leftEdge: false, rightEdge: false, x: 0, y: 0, nx: 0, ny: 0 },
    wheel: 0, lookDX: 0, lookDY: 0, locked: false, lockFailed: false, enabled: false, canvas: null,
    settings: { sens: 1.0, invertY: false, mode: 'auto' }, onLockChange: null, onKey: null, active: false
  };

  In.init = function (canvas) {
    In.canvas = canvas;
    window.addEventListener('keydown', function (e) {
      if (e.repeat) { if (In.active) e.preventDefault(); return; }
      var c = e.code;
      In.keys[c] = true; In.edge[c] = true;
      if (In.onKey && In.onKey(c, e) === true) { e.preventDefault(); return; }
      if (In.active && (c === 'Space' || c === 'Tab' || c.indexOf('Arrow') === 0 || c === 'ControlLeft' || c === 'ControlRight' || c === 'AltLeft')) e.preventDefault();
    }, false);
    window.addEventListener('keyup', function (e) { In.keys[e.code] = false; }, false);
    window.addEventListener('blur', function () { In.keys = {}; In.mouse.left = In.mouse.right = false; });
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    document.addEventListener('contextmenu', function (e) { if (In.active) e.preventDefault(); });
    window.addEventListener('mousedown', function (e) {
      if (!In.active) return;
      if (e.button === 0) { In.mouse.left = true; In.mouse.leftEdge = true; }
      if (e.button === 2) { In.mouse.right = true; In.mouse.rightEdge = true; }
      if (In.wantsLock() && !In.locked && e.target === canvas) In.requestLock();
    });
    window.addEventListener('mouseup', function (e) {
      if (e.button === 0) In.mouse.left = false;
      if (e.button === 2) In.mouse.right = false;
    });
    window.addEventListener('mousemove', function (e) {
      if (!In.active) return;
      if (In.locked) { In.lookDX += e.movementX || 0; In.lookDY += e.movementY || 0; }
      var r = canvas.getBoundingClientRect();
      In.mouse.x = e.clientX - r.left; In.mouse.y = e.clientY - r.top;
      In.mouse.nx = (In.mouse.x / r.width) * 2 - 1; In.mouse.ny = (In.mouse.y / r.height) * 2 - 1;
    });
    window.addEventListener('wheel', function (e) {
      if (!In.active) return;
      In.wheel += e.deltaY > 0 ? 1 : -1;
      e.preventDefault();
    }, { passive: false });
    document.addEventListener('pointerlockchange', function () {
      In.locked = document.pointerLockElement === canvas;
      if (In.onLockChange) In.onLockChange(In.locked);
    });
    document.addEventListener('pointerlockerror', function () {
      In.lockFailed = true; In.locked = false;
      if (In.onLockChange) In.onLockChange(false, true);
    });
  };

  In.wantsLock = function () {
    if (In.settings.mode === 'cursor') return false;
    return !In.lockFailed;
  };
  In.requestLock = function () {
    try {
      var p = In.canvas.requestPointerLock && In.canvas.requestPointerLock();
      if (p && p.catch) p.catch(function () { In.lockFailed = true; if (In.onLockChange) In.onLockChange(false, true); });
    } catch (e) { In.lockFailed = true; }
  };
  In.releaseLock = function () { try { if (document.exitPointerLock) document.exitPointerLock(); } catch (e) { } };
  /* true when mouse aiming is available (locked, or cursor mode in use) */
  In.cursorMode = function () { return !In.locked; };

  In.down = function (c) { return !!In.keys[c]; };
  In.pressed = function (c) { return !!In.edge[c]; };
  In.endFrame = function () {
    In.edge = {}; In.mouse.leftEdge = false; In.mouse.rightEdge = false; In.wheel = 0; In.lookDX = 0; In.lookDY = 0;
  };

  /* returns {dyaw, dpitch} in radians for this frame */
  In.look = function (dt) {
    var s = In.settings.sens, yaw = 0, pitch = 0;
    if (In.locked) {
      yaw = -In.lookDX * 0.0022 * s; pitch = In.lookDY * 0.0022 * s * (In.settings.invertY ? -1 : 1);
    } else if (In.active && In.canvas) {
      // cursor steering: offset from screen centre sets turn rate (dead zone in the middle)
      var nx = In.mouse.nx, ny = In.mouse.ny;
      var dz = 0.06;
      function curve(v) { var a = Math.abs(v); if (a < dz) return 0; a = (a - dz) / (1 - dz); return Math.sign(v) * a * (0.35 + 0.65 * a); }
      yaw = -curve(nx) * 3.4 * s * dt; pitch = curve(ny) * 2.0 * s * dt * (In.settings.invertY ? -1 : 1);
    }
    var rs = BR.Pad && BR.Pad.rRS; if (rs && (rs[0] || rs[1])) { yaw += -rs[0] * 3.2 * s * dt; pitch += rs[1] * 2.0 * s * dt * (In.settings.invertY ? -1 : 1); }
    var kl = (In.down('ArrowLeft') ? 1 : 0) - (In.down('ArrowRight') ? 1 : 0), ku = (In.down('ArrowDown') ? 1 : 0) - (In.down('ArrowUp') ? 1 : 0);
    yaw += kl * 2.2 * s * dt; pitch += ku * 1.5 * s * dt * (In.settings.invertY ? -1 : 1);
    return { dyaw: yaw, dpitch: pitch };
  };

  /* ---------------- player controller: input -> fighter.input ---------------- */
  BR.PlayerController = {
    apply: function (game, f, cam) {
      var inp = f.input, I = In;
      var yaw = cam.yaw;
      var fw = (I.down('KeyW') ? 1 : 0) - (I.down('KeyS') ? 1 : 0), st = (I.down('KeyD') ? 1 : 0) - (I.down('KeyA') ? 1 : 0);
      var rl = BR.Pad && BR.Pad.rLS; if (rl && (rl[0] || rl[1])) { fw = Math.max(-1, Math.min(1, fw - rl[1])); st = Math.max(-1, Math.min(1, st + rl[0])); }
      var sy = Math.sin(yaw), cy = Math.cos(yaw);
      var mx = sy * fw + (-cy) * st, mz = cy * fw + sy * st;
      var l = Math.sqrt(mx * mx + mz * mz);
      if (l > 1) { mx /= l; mz /= l; }
      inp.mx = mx; inp.mz = mz; inp.fwd = fw; inp.strafe = st;
      inp.sprint = I.down('ShiftLeft') || I.down('ShiftRight');
      inp.crouch = I.down('ControlLeft') || I.down('ControlRight') || I.down('KeyC');
      inp.jump = I.down('Space');
      if (I.pressed('Space')) inp.jumpPressed = true;
      inp.fire = I.mouse.left;
      if (I.mouse.leftEdge) inp.firePressed = true;
      inp.ads = I.mouse.right;
      if (I.pressed('KeyR')) inp.reload = true;
      if (I.pressed('KeyF')) inp.ability = true;
      for (var i = 0; i < 9; i++) if (I.pressed('Digit' + (i + 1))) inp.select = i;
      if (I.pressed('KeyQ')) { inp.select = -1; if (f.buildMode) inp.buildToggle = true; }
      if (I.pressed('KeyB')) inp.buildToggle = true;
      if (I.pressed('KeyT')) inp.matCycle = 1;
      if (I.wheel) inp.cycle = I.wheel > 0 ? 1 : -1;
      if (I.pressed('KeyX')) inp.cancel = true;
      inp.aimYaw = cam.yaw + f.kickYaw;
      inp.aimPitch = U.clamp(cam.pitch + f.kickPitch, -1.4, 1.4);
      inp.ox = cam.ox; inp.oy = cam.oy; inp.oz = cam.oz;
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

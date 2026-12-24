/* pad.js - what a game pad would be doing: turns the keyboard/mouse actions into controller state and (in console mode)
   tells the host game, which draws the controller the character is holding.
   Message: { type: 'pad', pad: { btn: ['ZR','B',...], ls: [x,y], rs: [x,y] } }   (sticks -1..1, y down is +)
   Buttons: A B X Y L R ZL ZR plus minus home capture up down left right lsc rsc */
(function (G) {
  'use strict';
  var BR = G.BR;
  var P = BR.Pad = { on: false, held: {}, until: {}, ls: [0, 0], rs: [0, 0], sent: '', last: 0, rsx: 0, rsy: 0 };
  P.on = !!(G.location && /[?&]console=1/.test(G.location.search || '')) && !!G.parent && G.parent !== G;
  /* a button that is a tap (e.g. open a chest): shows as pressed for a moment */
  P.pulse = function (name, ms) { if (P.on) P.until[name] = Date.now() + (ms || 160); };
  P.hold = function (name, down) { P.held[name] = !!down; };
  function clamp(v) { return v < -1 ? -1 : v > 1 ? 1 : v; }
  /* once per frame while playing. look = {dyaw,dpitch} radians this frame */
  P.frame = function (dt, look, playing) {
    if (!P.on) return;
    var I = BR.Input, d = function (c) { return !!I.keys[c]; };
    if (playing) {
      P.hold('ZR', I.mouse.left); P.hold('ZL', I.mouse.right);
      P.hold('B', d('Space')); P.hold('lsc', d('ShiftLeft') || d('ShiftRight'));
      P.hold('rsc', d('ControlLeft') || d('ControlRight') || d('KeyC'));
      if (I.edge.KeyR) P.pulse('X'); if (I.edge.KeyF || I.edge.KeyX) P.pulse('A');
      if (I.edge.KeyQ || I.edge.KeyB || I.edge.KeyG) P.pulse('R'); if (I.edge.KeyT) P.pulse('L');
      if (I.edge.KeyM) P.pulse('minus'); if (I.edge.Tab || I.edge.KeyI) P.pulse('down');
      if (I.wheel > 0) P.pulse('right'); else if (I.wheel < 0) P.pulse('left');
      for (var i = 1; i <= 9; i++) if (I.edge['Digit' + i]) P.pulse('up');
      var sx = (d('KeyD') ? 1 : 0) - (d('KeyA') ? 1 : 0), sy = (d('KeyS') ? 1 : 0) - (d('KeyW') ? 1 : 0);
      var l = Math.sqrt(sx * sx + sy * sy) || 1; P.ls = [clamp(sx / Math.max(1, l) + P.rLS[0]), clamp(sy / Math.max(1, l) + P.rLS[1])];
      var h = dt > 0 ? dt : 0.016;
      var tx = clamp(-look.dyaw / h / 3.5), ty = clamp(look.dpitch / h / 2.5);
      P.rsx += (tx - P.rsx) * 0.3; P.rsy += (ty - P.rsy) * 0.3; P.rs = [P.rsx, P.rsy];
    } else {
      P.held = {}; P.ls = [0, 0]; P.rsx = P.rsy = 0; P.rs = [0, 0];
    }
    P.send();
  };
  /* ---- the other way: the host sends the touched controller ({type:'padin', pad}) and it drives the game like keys and mouse */
  P.rLS = [0, 0]; P.rRS = [0, 0]; var rem = {};
  var TAP = { Y: 'KeyE', X: 'KeyR', A: 'KeyF', R: 'KeyB', L: 'KeyT', minus: 'KeyM', plus: 'Escape', down: 'Tab', up: 'KeyV' };
  function tap(c) {
    var I = BR.Input; I.keys[c] = true; I.edge[c] = true;
    if (I.onKey) { try { I.onKey(c, { preventDefault: function () { } }); } catch (e) { } }
    setTimeout(function () { I.keys[c] = false; }, 90);
  }
  P.applyRemote = function (pad) {
    var I = BR.Input, now = {}, k;
    (pad.btn || []).forEach(function (b) { now[b] = true; });
    function edge(name) { return now[name] && !rem[name]; }
    function rel(name) { return !now[name] && rem[name]; }
    if (edge('ZR')) { I.mouse.left = true; I.mouse.leftEdge = true; } if (rel('ZR')) I.mouse.left = false;
    if (edge('ZL')) { I.mouse.right = true; I.mouse.rightEdge = true; } if (rel('ZL')) I.mouse.right = false;
    if (edge('B')) { I.keys.Space = true; I.edge.Space = true; } if (rel('B')) I.keys.Space = false;
    if (edge('lsc')) I.keys.ShiftLeft = true; if (rel('lsc')) I.keys.ShiftLeft = false;
    if (edge('rsc')) I.keys.KeyC = true; if (rel('rsc')) I.keys.KeyC = false;
    for (k in TAP) if (edge(k)) tap(TAP[k]);
    if (I.active) { if (edge('left')) I.wheel -= 1; if (edge('right')) I.wheel += 1; }
    function pair(v) { return [clamp(Number(v && v[0]) || 0), clamp(Number(v && v[1]) || 0)]; }
    P.rLS = pair(pad.ls); P.rRS = pair(pad.rs);
    rem = now;
  };
  G.addEventListener('message', function (e) {
    var d = e.data; if (d && d.type === 'padin' && d.pad && e.source === G.parent) P.applyRemote(d.pad);
  });
  P.release = function () { P.applyRemote({ btn: [], ls: [0, 0], rs: [0, 0] }); };
  P.send = function () {
    var now = Date.now(), btn = [], k;
    for (k in P.held) if (P.held[k]) btn.push(k);
    for (k in P.until) if (P.until[k] > now) { if (btn.indexOf(k) < 0) btn.push(k); } else delete P.until[k];
    btn.sort();
    var q = function (v) { return Math.round(v * 20) / 20; };
    var pad = { btn: btn, ls: [q(P.ls[0]), q(P.ls[1])], rs: [q(P.rs[0]), q(P.rs[1])] };
    var key = JSON.stringify(pad);
    if (key === P.sent || now - P.last < 30) return;
    P.sent = key; P.last = now;
    try { G.parent.postMessage({ type: 'pad', pad: pad }, '*'); } catch (e) { }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

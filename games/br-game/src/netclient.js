/* netclient.js - browser side of multiplayer. The server owns the simulation; this module mirrors its state into the
   local Game object so the existing renderer / HUD work unchanged, interpolates other fighters, and sends our input. */
(function (G) {
  'use strict';
  var BR = G.BR, U = BR.U, C = BR.C, Net = BR.Net;
  var DELAY = 0.1, SELF_DELAY = 0.05;

  var NC = BR.NetClient = {
    active: false, ws: null, available: false, id: -1, players: [], host: 0, connected: false, you: -1,
    buf: [], lastSend: 0, acc: null, onLobby: null, onStart: null, onStatus: null, onEnd: null, onError: null, onToLobby: null, rtt: 0
  };

  /* is a multiplayer host reachable? (only when served by server.js over http) */
  NC.probe = function (cb) {
    if (!/^https?:$/.test(location.protocol) || typeof fetch !== 'function') { NC.available = false; cb(false); return; }
    fetch('/mp-status', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) { NC.available = !!(j && j.ok && j.protocol === Net.PROTOCOL); cb(NC.available, j); })
      .catch(function () { NC.available = false; cb(false); });
  };

  NC.connect = function (name, cb) {
    NC.disconnect();
    var url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + (/[?&]console=1/.test(location.search) ? '/brws' : '/ws');
    var ws;
    try { ws = new WebSocket(url); } catch (e) { if (NC.onError) NC.onError('Could not open a connection'); return; }
    NC.ws = ws; NC.active = true; NC.name = name;
    ws.onopen = function () { NC.connected = true; ws.send(JSON.stringify({ t: 'join', name: name, skill: BR.Skill.get(), worthy: BR.Skill.getStreak() >= 3 })); if (cb) cb(true); };
    ws.onmessage = function (e) { var m; try { m = JSON.parse(e.data); } catch (x) { return; } NC.onMessage(m); };
    ws.onclose = function () { var was = NC.connected; NC.connected = false; if (NC.ws === ws) { NC.ws = null; if (was && NC.onError) NC.onError('Disconnected from the server'); NC.active = false; } };
    ws.onerror = function () { if (!NC.connected && NC.onError) NC.onError('Could not reach the multiplayer server'); };
  };
  NC.disconnect = function () {
    var ws = NC.ws; NC.ws = null; NC.active = false; NC.connected = false; NC.buf = []; NC.players = [];
    if (ws) { try { ws.onclose = null; ws.close(); } catch (e) { } }
  };
  NC.send = function (m) { if (NC.ws && NC.connected && NC.ws.readyState === 1) NC.ws.send(JSON.stringify(m)); };
  NC.isHost = function () { return NC.id === NC.host; };

  NC.onMessage = function (m) {
    switch (m.t) {
      case 'hello': NC.id = m.id; break;
      case 'lobby': NC.players = m.players; NC.host = m.host; NC.size = m.size || 1; NC.teams = m.teams || 1; if (NC.onLobby) NC.onLobby(m); break;
      case 'error': if (NC.onError) NC.onError(m.msg); break;
      case 'start': NC.applyStart(m); break;
      case 'snap': NC.buf.push(NC.prepSnap(m)); if (NC.buf.length > 14) NC.buf.shift(); NC.applyShared(m); break;
      case 'result': if (NC.game) { NC.game.result = m.r; NC.canSpec = !!m.canSpec; } break;
      case 'toLobby': if (NC.onToLobby) NC.onToLobby(); break;
    }
  };

  /* ---- match start: rebuild fighters, loot and stage from the server's description ---- */
  NC.applyStart = function (m) {
    var g = NC.game = BR.App.game, i;
    g._resetWorld(); g.events.length = 0; g.killfeed = []; g.result = null; g.spectate = null; g.winner = null;
    g.loot.reset(); g.loot.log = null;
    g.storm.reset(); g.pads = [];
    NC.buf = []; NC.you = m.you; NC.canSpec = false;
    g.fighters.length = 0; g.humans = [];
    for (i = 0; i < m.fighters.length; i++) {
      var d = m.fighters[i], f = new BR.Fighter(d.id, d.name, d.human);
      f.color = d.color; f.isSelf = d.id === m.you; f.reset(); f.human = d.human; f.eyeOff = C.P.eye; f.team = d.team;
      f.state = 'staging'; f.alive = true; f.hittable = true;
      if (f.isSelf) { f.color = 0xff7a2f; g.player = f; }
      g.fighters.push(f);
    }
    g.teamSize = m.size || 1; g.teams = []; g.cards = [];
    for (i = 0; i < g.fighters.length; i++) { var tf = g.fighters[i]; (g.teams[tf.team] || (g.teams[tf.team] = [])).push(tf); }
    g.bus = m.bus; g.stageProps = m.stageProps; g.stageId = m.stageId; g.stagePos = m.stagePos;
    g._clearStage(); g.stageCols = [];
    var col = g.world.col, y0 = m.plat ? m.plat.y : m.stagePos.y;
    col.platform = m.plat;
    for (i = 0; i < m.stageProps.length; i++) { var sp = m.stageProps[i]; if (sp.r > 0) g.stageCols.push(col.addCyl(m.stagePos.x + sp.x, m.stagePos.z + sp.z, sp.r, y0, y0 + sp.h, 'stage', sp)); }
    for (i = 0; i < m.loot.chests.length; i++) g.loot.chests.push(m.loot.chests[i]);
    for (i = 0; i < m.loot.items.length; i++) g.loot.addRemote(m.loot.items[i]);
    g.state = m.state; g.stagingT = m.stagingT; g.time = m.tm; g.matchStart = 0;
    for (i = 0; i < g.fighters.length; i++) { var f2 = g.fighters[i]; f2.x = f2.px = m.bus.sx - m.bus.dx * 100; f2.z = f2.pz = m.bus.sz - m.bus.dz * 100; f2.y = f2.py = y0; }
    NC.acc = null; NC.lastSend = 0; NC.serverT = m.tm; NC.recv = performance.now() / 1000;
    if (NC.onStart) NC.onStart(m);
  };

  NC.prepSnap = function (m) { m.recv = performance.now() / 1000; return m; };

  /* ---- everything that is not an interpolated position ---- */
  NC.applyShared = function (m) {
    var g = NC.game; if (!g || !g.player) return;
    var i, col = g.world.col;
    NC.serverT = m.tm; NC.recv = m.recv || performance.now() / 1000;
    g.state = m.st; g.stagingT = m.sg; g.matchStart = m.ms;
    if (m.bus) { g.bus.s = m.bus[0]; g.bus.x = m.bus[1]; g.bus.z = m.bus[2]; }
    if (!m.pl && col.platform) { col.platform = null; g._clearStage(); }
    for (var k in m.storm) g.storm[k] = m.storm[k];
    for (i = 0; i < m.f.length; i++) {
      var a = m.f[i], f = g.fighters[a[0]]; if (!f) continue;
      var wasAlive = f.alive; Net.unpackFighter(f, a);
      if (wasAlive && !f.alive) f.deathTime = a[16];
    }
    Net.unpackSelf(g.player, m.me);
    g.cards = (m.cd || []).map(function (c) { return { id: c[0], team: c[1], victim: c[2], x: c[3], y: c[4], z: c[5], left: c[6] }; });
    var vans = g.world.vans || []; for (i = 0; i < vans.length && m.vn; i++) vans[i].readyAt = g.time + m.vn[i];
    // events
    for (i = 0; i < m.ev.length; i++) g.events.push(m.ev[i]);
    // loot
    var L = g.loot, id, it, j;
    for (i = 0; i < m.la.length; i++) L.addRemote(m.la[i]);
    if (m.ld.length || m.lq.length) {
      var byId = {}; for (j = 0; j < L.items.length; j++) byId[L.items[j].id] = L.items[j];
      for (i = 0; i < m.ld.length; i++) { it = byId[m.ld[i]]; if (it) L.remove(it); }
      for (i = 0; i < m.lq.length; i++) { it = byId[m.lq[i][0]]; if (it) it.qty = m.lq[i][1]; }
    }
    for (i = 0; i < m.ev.length; i++) if (m.ev[i].type === 'chestOpen') { for (j = 0; j < L.chests.length; j++) if (L.chests[j].id === m.ev[i].id) L.chests[j].opened = true; }
    // destroyed map structures
    if (m.sd.length) {
      var sts = g.world.structures, sid = {}; for (j = 0; j < m.sd.length; j++) sid[m.sd[j]] = 1;
      for (j = 0; j < sts.length; j++) if (sid[sts[j].id] && !sts[j].dead) { sts[j].dead = true; g.world.col.remove(sts[j].collider); if (g.world.hooks.structureRemoved) g.world.hooks.structureRemoved(sts[j]); }
    }
    // player-built pieces
    for (i = 0; i < m.pa.length; i++) BR.Build.makePiece(g.world, m.pa[i]);
    for (i = 0; i < m.pe.length; i++) { var ep = g.world.pieceById && g.world.pieceById[m.pe[i][0]]; if (ep) BR.Build.setMask(g.world, ep, m.pe[i][1]); }
    for (i = 0; i < m.ph.length; i++) { var hp2 = g.world.pieceById && g.world.pieceById[m.ph[i][0]]; if (hp2) { hp2.hp = m.ph[i][1]; (g.world.tintQ || (g.world.tintQ = [])).push(hp2); } }
    for (i = 0; i < m.pd.length; i++) { var pc = g.world.pieceById && g.world.pieceById[m.pd[i]]; if (pc) BR.Build.remove(g.world, pc, null, true); }
    g.pads = m.pads.map(function (p) { return { id: p[0], x: p[1], y: p[2], z: p[3], t: p[4], life: BR.C.MOBILITY.padLife, owner: -1 }; });
    g.killfeed = m.kf;
  };

  function lerp(a, b, t) { return a + (b - a) * t; }
  function lerpAng(a, b, t) { var d = U.wrap(b - a); return a + d * t; }

  /* ---- per frame: interpolate positions, advance local clocks ---- */
  NC.update = function (dt) {
    var g = NC.game; if (!g || !g.player || NC.buf.length < 1) return;
    if (g.world) BR.Build.update(g.world, dt);
    var now = performance.now() / 1000, serverNow = NC.serverT + (now - NC.recv);
    g.time = serverNow;
    var buf = NC.buf, i;
    for (i = 0; i < g.fighters.length; i++) {
      var f = g.fighters[i], rt = serverNow - (f.isSelf ? SELF_DELAY : DELAY);
      var a = null, b = null, j;
      for (j = buf.length - 1; j >= 0; j--) { if (buf[j].tm <= rt) { a = buf[j]; b = buf[j + 1] || null; break; } }
      if (!a) { a = buf[0]; b = null; }
      var pa = a.f[i], pb = b ? b.f[i] : null; if (!pa) continue;
      var t = pb ? U.clamp((rt - a.tm) / Math.max(1e-3, b.tm - a.tm), 0, 1) : 0;
      var x, y, z, yaw;
      if (pb && Math.abs(pb[1] - pa[1]) + Math.abs(pb[3] - pa[3]) < 30 && Math.abs(pb[2] - pa[2]) < 30) { x = lerp(pa[1], pb[1], t); y = lerp(pa[2], pb[2], t); z = lerp(pa[3], pb[3], t); yaw = lerpAng(pa[4], pb[4], t); }
      else { x = pa[1]; y = pa[2]; z = pa[3]; yaw = pa[4]; }
      f.x = f.px = x; f.y = f.py = y; f.z = f.pz = z; f.yaw = yaw;
      f.eyeY = y + (f.eyeOff || 1.6);
      if (f.alive) f.moveAnim += f.speedXZ * dt * 0.9;
    }
    var p = g.player;
    if (p.state === 'bus' && g.bus) { p.x = p.px = g.bus.x; p.z = p.pz = g.bus.z; p.y = p.py = g.bus.y; }
  };

  /* ---- input upload (~30 Hz); edge presses are accumulated between sends ---- */
  NC.collect = function (p) {
    var inp = p.input, E = Net.EDGE_DEFAULTS, a = NC.acc || (NC.acc = {});
    if (inp.jumpPressed) a.jumpPressed = true; if (inp.firePressed) a.firePressed = true; if (inp.reload) a.reload = true;
    if (inp.select !== -9) a.select = inp.select; if (inp.cycle) a.cycle = inp.cycle; if (inp.cancel) a.cancel = true;
    if (inp.ability) a.ability = true; if (inp.buildToggle) a.buildToggle = true; if (inp.matCycle) a.matCycle = inp.matCycle;
    inp.jumpPressed = false; inp.firePressed = false; inp.reload = false; inp.select = -9; inp.cycle = 0; inp.cancel = false; inp.buildToggle = false; inp.matCycle = 0; inp.use = null; inp.ability = false;
  };
  NC.sendInput = function (p) {
    var now = performance.now();
    NC.collect(p);
    if (now - NC.lastSend < 30) return;
    NC.lastSend = now;
    var a = NC.acc || {}; if (a.select === undefined) a.select = -9; if (!a.cycle) a.cycle = 0; if (!a.matCycle) a.matCycle = 0;
    NC.send(Net.packInput(p.input, a)); NC.acc = null;
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

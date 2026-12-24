/* main.js - application entry: builds the island, owns the frame loop and connects sim <-> render <-> HUD <-> input */
(function (G) {
  'use strict';
  var BR = G.BR, U = BR.U, C = BR.C, Input = BR.Input, R = BR.Render, H = BR.HUD, A = BR.Audio;
  var STEP = 1 / 60;

  var App = BR.App = {
    settings: { gfx: 'medium', sens: 1, fov: 78, volume: 0.6, mode: 'auto', invertY: false },
    net: null, edit: null, game: null, cam: null, acc: 0, last: 0, time: 0, paused: false, spectating: false, deathT: 0, endShown: false, interact: null, started: false
  };

  function loadSettings() {
    try {
      var s = JSON.parse(localStorage.getItem('br_settings') || 'null');
      if (s) for (var k in s) if (k in App.settings) App.settings[k] = s[k];
      else { }
    } catch (e) { }
    if (!localStorage || !localStorage.getItem || !localStorage.getItem('br_settings')) {
      try { if ((navigator.hardwareConcurrency || 4) <= 4) App.settings.gfx = 'low'; } catch (e) { }
    }
  }
  function saveSettings() { try { localStorage.setItem('br_settings', JSON.stringify(App.settings)); } catch (e) { } }

  App.applySettings = function (which) {
    var S = App.settings;
    Input.settings.sens = S.sens; Input.settings.invertY = S.invertY; Input.settings.mode = S.mode;
    App.cam.baseFov = S.fov; A.setVolume(S.volume);
    if (which === 'sGfx' && R.ready) { R.setGfx(S.gfx); if (R.worldBuilt) { R.scene.remove(R.terrainMesh); R.terrainMesh.geometry.dispose(); R._buildTerrain(R.world); } }
    saveSettings();
  };

  /* ---------------------------------------------------------------- startup */
  App.init = function () {
    loadSettings();
    if (BR.Progress && BR.Progress.consoleMode) {
      /* running on a console in the town game: the host owns the Fake-Bucks balance */
      window.addEventListener('message', function (e) { var d = e.data; if (d && d.type === 'br-init') BR.Progress.setHostFb(d.fb); });
      try { window.parent.postMessage({ type: 'br-ready' }, '*'); } catch (e) { }
    }
    var canvas = document.getElementById('gameCanvas');
    App.cam = new BR.CameraRig();
    App.game = new BR.Game({});
    App.net = BR.NetClient; App.net.game = App.game;
    Input.init(canvas);
    H.init(App);
    H.showHud(false);
    Input.onLockChange = function (locked, failed) {
      if (failed) H.toast('Mouse lock unavailable - using cursor steering (move cursor from centre to turn)', '#ffd34a');
      if (!locked && App.started && !App.paused && !H.menuOpen() && !App.mapOpen && !App.invOpen && App.game.state !== 'lobby' && !failed && Input.settings.mode !== 'cursor') App.pause();
    };
    Input.onKey = App.onKey;
    App.applySettings();
    try {
      R.init(canvas, App.game, App.settings.gfx);
    } catch (e) {
      H.setLoading(0, 'WebGL is not available');
      H.loadError('Could not start 3D rendering: ' + e.message + '. Enable hardware acceleration in your browser settings and reload.');
      return;
    }
    H.setLoading(0.02, 'Generating island');
    setTimeout(function () {
      try {
        var t0 = performance.now();
        var terrain = new BR.Terrain(1337);
        H.setLoading(0.15, 'Building world');
        setTimeout(function () {
          try {
            var world = BR.World.generate(terrain);
            App.game.setWorld(world);
            App.game.onStructureAdded = function (s) { R.addStructureView(s); };
            App.game.onStructureRemoved = function (s) { R.removeStructureView(s); };
            H.setLoading(0.3, 'Painting terrain');
            R.buildWorld(world, function (p) { H.setLoading(0.3 + p * 0.65, 'Creating meshes'); }, function () {
              H.setLoading(1, 'Ready');
              App.ready = true;
              App.toLobby(true);
              App.last = performance.now() / 1000;
              requestAnimationFrame(App.frame);
              if (G.__BR_LOG) console.log('world ready in ' + Math.round(performance.now() - t0) + 'ms');
            });
          } catch (e2) { H.loadError('World build failed: ' + e2.message + '\n' + (e2.stack || '')); console.error(e2); }
        }, 20);
      } catch (e1) { H.loadError('Terrain failed: ' + e1.message); console.error(e1); }
    }, 30);
  };

  /* ---------------------------------------------------------------- flow */
  App.toLobby = function (first) {
    var g = App.game, net = App.net;
    if (net && net.active) net.disconnect();
    g.state = 'lobby'; g.fighters.length = 0; g.player = null; g.events.length = 0;
    if (g.world) { g.world.col.platform = null; g._clearStage(); }
    App.started = false; App.paused = false; App.spectating = false; App.endShown = false; App.mapOpen = false;
    Input.active = false; Input.releaseLock();
    H.showHud(false); H.setSpectate(null); H.menu('menuLobby');
    H.toggleMap(false);
  };

  /* ---- multiplayer flow ---- */
  App.toMpLobby = function () {
    var g = App.game;
    g.state = 'lobby'; g.fighters.length = 0; g.player = null; g.events.length = 0;
    if (g.world) { g.world.col.platform = null; g._clearStage(); }
    App.started = false; App.paused = false; App.spectating = false; App.endShown = false; App.mapOpen = false; App.invOpen = false;
    Input.active = false; Input.releaseLock(); H.showHud(false); H.setSpectate(null); H.toggleMap(false);
    H.menu('menuMP'); H.renderMp(App.net);
  };
  App.mpConnect = function (name) {
    var n = App.net;
    n.onLobby = function () { if (!App.started) { H.menu('menuMP'); H.renderMp(n); } };
    n.onError = function (msg) { H.mpError(msg); if (!n.active && App.started) { App.toLobby(true); H.menu('menuMP'); H.renderMp(n); } };
    n.onToLobby = function () { App.toMpLobby(); };
    n.onStart = function () { App.beginMp(); };
    n.connect(name);
  };
  App.mpLeave = function () { App.net.disconnect(); App.toLobby(true); };
  App.mpRejoin = function () { var n = App.net, nm = n.name || 'Player'; n.disconnect(); App.mpConnect(nm); App.toMpLobby(); };
  App.beginMp = function () {
    A.init();
    var g = App.game, p = g.player, cam = App.cam;
    App.resetStats(); BR.Progress.load();
    cam.yaw = g.bus.yaw; cam.pitch = 0.22; cam.zoom = 5; cam.snap();
    App.started = true; App.paused = false; App.spectating = false; App.endShown = false; App.deathT = 0; App.acc = 0; App.invOpen = false;
    Input.active = true; Input.keys = {}; Input.edge = {};
    H.menu(null); H.showHud(true); H.setSpectate(null);
    if (Input.wantsLock()) Input.requestLock();
    H.toast('Match starting - explore the staging island!', '#fff');
  };

  App.creditMatch = function (g, res) {
    var ms = App.ms || {}, P = BR.Progress;
    var mins = (res.time || 0) / 60;
    App.lastReward = P.endMatch({ win: res.win, place: res.place, kills: res.kills, minutes: mins, chests: ms.chests, builds: ms.builds, harvest: ms.harvest, damage: ms.damage, reboots: ms.reboots, edits: ms.edits, webs: ms.webs, worthy: ms.worthy, teamSize: g.teamSize });
  };
  App.resetStats = function () { App.ms = { kills: 0, chests: 0, builds: 0, harvest: 0, damage: 0, reboots: 0, edits: 0, webs: 0, worthy: false, start: 0 }; App.xpShown = false; };
  App.startMatch = function () {
    if (!App.ready) return;
    A.init();
    var g = App.game;
    App.resetStats(); BR.Progress.load();
    g.newMatch({ difficulty: BR.Skill.get(), worthy: BR.Skill.getStreak() >= 3 });
    var p = g.player, cam = App.cam;
    cam.yaw = g.bus.yaw; cam.pitch = 0.22; cam.zoom = 5; cam.snap();
    App.started = true; App.paused = false; App.spectating = false; App.endShown = false; App.deathT = 0; App.acc = 0;
    Input.active = true; Input.keys = {}; Input.edge = {};
    H.menu(null); H.showHud(true); H.setSpectate(null);
    if (Input.wantsLock()) Input.requestLock();
    H.toast('Match starting - explore the staging island!', '#fff');
    window.onbeforeunload = function () { return 'Leave the match?'; };
  };

  App.pause = function () {
    if (!App.started || App.paused || App.endShown) return;
    App.paused = true; Input.active = false; H.menu('menuPause'); Input.releaseLock();
  };
  App.resume = function () {
    App.paused = false; Input.active = true; Input.keys = {}; H.menu(null);
    if (Input.wantsLock()) Input.requestLock();
  };
  App.toggleFullscreen = function () {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
    } catch (e) { }
  };
  App.onMap = function (open) { App.mapOpen = open; };
  App.onInv = function (open) { App.invOpen = open; if (open) { Input.releaseLock(); } else if (Input.wantsLock && Input.wantsLock()) Input.requestLock(); };
  function game_t(g) { return g.teamSize > 1; }
  App.spectateNow = function () {
    var g = App.game;
    App.spectating = true; App.autoSpec = false; Input.active = true; H.menu(null); H.showHud(true);
    g.spectate = g.nextSpectate(1);
    if (Input.wantsLock()) Input.requestLock();
  };

  App.onKey = function (code, e) {
    var g = App.game;
    if (!App.started) return false;
    if (code === 'Escape') {
      BR.Pad.pulse('plus');
      if (App.edit) { App.endEdit(false); return true; }
      if (H.invOpen) { H.toggleInv(false); return true; }
      if (H.mapOpen) { H.toggleMap(false); return true; }
      if (App.paused) { App.resume(); return true; }
      if (App.endShown) return true;
      App.pause(); return true;
    }
    if (App.paused || App.endShown && !App.spectating) return false;
    if (H.invOpen) {
      if (code === 'Tab' || code === 'KeyI') { H.toggleInv(false); return true; }
      if (code === 'KeyG' && H.invSel >= 0) { H.dropSlot(H.invSel); return true; }
      return true;
    }
    if (code === 'KeyG' && !App.spectating) { if (App.edit) App.endEdit(true); else App.beginEdit(); return true; }
    if (App.edit) {
      if (code === 'Enter') { App.endEdit(true); return true; }
      if (code === 'KeyX') { App.endEdit(false); return true; }
      if (code === 'KeyR') { App.edit.mask = App.edit.piece.mask; return true; }
      var dn = /^Digit([1-4])$/.exec(code);
      if (dn) { var pr = BR.Build.PRESETS[App.edit.piece.kind][+dn[1] - 1]; if (pr) App.edit.mask = (App.edit.mask === pr.mask ? 0 : pr.mask); return true; }
    }
    if (code === 'Tab' || code === 'KeyI') { if (!App.spectating && g.player && g.player.alive) H.toggleInv(true); return true; }
    if (code === 'KeyM') { H.toggleMap(); return true; }
    if (code === 'KeyE') { BR.Pad.pulse('Y'); App.doInteract(); return true; }
    if (code === 'Equal' || code === 'NumpadAdd') { App.cam.setZoom(App.cam.zoom - 0.6); return true; }
    if (code === 'Minus' || code === 'NumpadSubtract') { App.cam.setZoom(App.cam.zoom + 0.6); return true; }
    if (code === 'KeyV') { App.cam.shoulder = -App.cam.shoulder; return true; }
    if (App.spectating && (code === 'ArrowRight' || code === 'Space')) { g.spectate = g.nextSpectate(1); return true; }
    if (App.spectating && code === 'ArrowLeft') { g.spectate = g.nextSpectate(-1); return true; }
    return false;
  };

  /* ---- build editing: aim at one of your pieces, press G, click tiles to cut / restore them, G or Enter to confirm ---- */
  App.beginEdit = function () {
    var g = App.game, p = g.player, B = BR.Build;
    if (!p || !p.alive || p.state !== 'ground' || App.paused || App.invOpen) return;
    var pc = B.pick(g, p, true);
    if (!pc) { H.toast('Aim at one of your own pieces and press G to edit it', '#9fe3ff'); return; }
    App.edit = { piece: pc, id: pc.id, mask: pc.mask, hover: -1, paint: null };
    p.buildMode = p.buildMode; // unchanged: editing works from any mode
  };
  App.endEdit = function (confirm) {
    var E = App.edit; App.edit = null;
    R.setEdit(null); H.setEdit(null);
    if (!E || !confirm) return;
    if (E.mask === E.piece.mask) return;
    if (E.mask >= BR.Build.FULL) { H.toast('Leave at least one tile standing', '#ff8a7a'); return; }
    App.cmd({ c: 'edit', id: E.id, mask: E.mask });
  };
  App.updateEdit = function (g, p) {
    var E = App.edit, B = BR.Build, inp = p.input; if (!E) return;
    if (!p.alive || p.state !== 'ground' || E.piece.dead || App.invOpen) { App.endEdit(false); return; }
    var cp = Math.cos(inp.aimPitch), dx = Math.sin(inp.aimYaw) * cp, dy = Math.sin(inp.aimPitch), dz = Math.cos(inp.aimYaw) * cp;
    E.hover = B.tileAt(E.piece, inp.ox, inp.oy, inp.oz, dx, dy, dz);
    var bit = E.hover >= 0 ? (1 << E.hover) : 0;
    if (Input.mouse.leftEdge && E.hover >= 0) { E.paint = (E.mask & bit) ? 0 : 1; }
    if (Input.mouse.left && E.paint !== null && E.hover >= 0) E.mask = E.paint ? (E.mask | bit) : (E.mask & ~bit);
    if (!Input.mouse.left) E.paint = null;
    if (Input.mouse.rightEdge) E.mask = E.piece.mask;
    inp.fire = false; inp.firePressed = false; inp.ads = false; inp.reload = false; inp.buildToggle = false; inp.select = -9; inp.cycle = 0;
    var pr = B.PRESETS[E.piece.kind], hint = '<b>EDIT</b> &nbsp; click / drag tiles to cut or restore &middot; ';
    for (var i = 0; i < pr.length; i++) hint += (i + 1) + ' ' + pr[i].name + ' &middot; ';
    H.setEdit(hint + 'R reset &middot; <b>G</b> confirm &middot; Esc cancel');
    R.setEdit(E.piece, E.mask, E.hover);
  };

  App.doInteract = function () {
    var g = App.game, p = g.player, it = App.interact;
    if (!it && p.alive && p.worthy && g.state !== 'staging' && p.state !== 'bus') { App.cmd({ c: 'hammer' }); return; }
    if (!it || !p.alive || p.state !== 'ground') return;
    if (it.type === 'weapon') { if (it.obj.alive) { App.cmd({ c: 'pickup', id: it.obj.id }); A.pickup(); } }
    else if (it.type === 'chest') { if (!it.obj.opened) { App.cmd({ c: 'chest', id: it.obj.id }); A.chest(); } }
  };

  /* player commands: executed locally in single player, sent to the server in multiplayer */
  App.cmd = function (m) {
    if (App.net && App.net.active) { m.t = 'cmd'; App.net.send(m); return; }
    var g = App.game, p = g.player; if (!p) return;
    if (m.c === 'drop') g.cmdDrop(p, m.i);
    else if (m.c === 'swap') g.cmdSwap(p, m.a, m.b);
    else if (m.c === 'edit') g.cmdEdit(p, m.id, m.mask);
    else if (m.c === 'hammer') g.cmdHammer(p);
    else if (m.c === 'pickup') { var it = null, i; for (i = 0; i < g.loot.items.length; i++) if (g.loot.items[i].id === m.id) it = g.loot.items[i]; g.cmdPickup(p, it); }
    else if (m.c === 'chest') { var ch = null, j; for (j = 0; j < g.loot.chests.length; j++) if (g.loot.chests[j].id === m.id) ch = g.loot.chests[j]; g.cmdChest(p, ch); }
  };

  /* find the nearest interactable around the player */
  function findInteract(g, p) {
    if (!p.alive || p.state !== 'ground' || g.state === 'staging') return null;
    var best = null, bd = 1e9;
    g.loot.near(p.x, p.z, 2.7, function (it) {
      if (it.kind !== 'weapon' || Math.abs(it.y - p.y) > 2.4) return;
      var d = U.dist2(p.x, p.z, it.x, it.z);
      if (d < bd) { bd = d; best = { type: 'weapon', obj: it }; }
    });
    g.loot.nearChests(p.x, p.z, 2.6, function (c) {
      if (Math.abs(c.y - p.y) > 2.4) return;
      var d = U.dist2(p.x, p.z, c.x, c.z) - 0.5;
      if (d < bd) { bd = d; best = { type: 'chest', obj: c }; }
    });
    if (!best) return null;
    if (best.type === 'chest') { best.text = 'Open Chest'; best.color = '#ffd34a'; }
    else {
      var o = best.obj, nm = C.RARITY[o.rarity].name + ' ' + C.WEAPONS[o.wtype].name;
      best.text = (p.inv.firstEmpty() >= 0 ? 'Pick up ' : 'Swap for ') + '<span style="color:' + C.RARITY[o.rarity].color + '">' + nm + '</span>';
      best.color = C.RARITY[o.rarity].color;
    }
    return best;
  }

  /* ---------------------------------------------------------------- events */
  function processEvents(g, p, cam) {
    var ev = g.events, i, e, cx = cam.x, cz = cam.z;
    for (i = 0; i < ev.length; i++) {
      e = ev[i];
      switch (e.type) {
        case 'tracer': R.fxTracer(e); break;
        case 'impact': R.fxImpact(e); break;
        case 'shot':
          R.fxFlash(e.id);
          var d = U.dist2(e.x, e.z, p.x, p.z), rel = U.wrap(Math.atan2(e.x - p.x, e.z - p.z) - cam.yaw);
          A.shot(e.wtype, d, -rel, e.id === p.id); break;
        case 'hitmark': if (e.id === p.id) { H.hitmarker(e.kill); A.hit(false); if (e.kill) A.kill(); } break;
        case 'damage':
          if (e.victim === p.id) { H.hurt(e.attacker >= 0 && e.cause !== 'storm' && e.cause !== 'fall' ? Math.atan2(e.ax - p.x, e.az - p.z) : null, e.amount); A.hurt(); }
          if (e.attacker === p.id) { H.damageNumber(e.x, e.y, e.z, e.amount, e.head); if (App.ms) App.ms.damage += e.amount; }
          break;
        case 'kill':
          if (e.killer === p.id) { H.toast('Eliminated ' + e.victimName, '#ffd34a'); if (App.ms) App.ms.kills++; }
          break;
        case 'web': if (e.id === p.id && App.ms) App.ms.webs++; R.webLines[e.id] = e.kind === 'slide' ? [{ x: e.x, y: e.y, z: e.z }, { x: e.x2, y: e.y2, z: e.z2 }] : [{ x: e.x, y: e.y, z: e.z }]; if (e.kind === 'zip') setTimeout(function () { if (R.webLines[e.id] && R.webLines[e.id][0].x === e.x) delete R.webLines[e.id]; }, 1200); R.fxBurst(e.x, e.y, e.z, 0xffffff, 6); A.swing(); break;
        case 'webOff': delete R.webLines[e.id]; break;
        case 'webMiss': if (e.id === p.id) H.toast(e.two ? 'Web-glide needs a surface on both sides' : 'Nothing to web onto', '#ff8a7a'); break;
        case 'powerFx': R.fxBurst(e.x, e.y, e.z, e.color, e.n || 12); break;
        case 'thunder': A.smash(); break;
        case 'quake': R.fxBurst(e.x, e.y + 0.3, e.z, 0xbfefff, 30); A.smash(); break;
        case 'ward': if (e.id === p.id) H.toast('Ward up', '#66ff99'); break;
        case 'surge': R.fxBurst(e.x, e.y + 1, e.z, 0xbfefff, 20); A.swing(); break;
        case 'hammerCall': if (e.id === p.id) H.toast('The Tempest Maul answers your call!', '#9fe8ff'); R.fxBurst(e.x, e.y + 8, e.z, 0xbfefff, 20); break;
        case 'hammerArrive': R.fxBurst(e.x, e.y + 1, e.z, 0xbfefff, 40); A.smash(); if (e.id === p.id) H.toast('You are Worthy. LMB lightning - RMB smash - F surge', '#9fe8ff'); break;
        case 'rigOn': R.fxBurst(e.x, e.y + 1, e.z, 0x57e6ff, 30); if (e.id === p.id) H.toast('Aegis Rig online: hold SPACE in the air to fly - F repulsor', '#57e6ff'); break;
        case 'rigBroken': R.fxBurst(e.x, e.y, e.z, 0x57e6ff, 24); if (e.id === p.id) H.toast('Aegis Rig destroyed', '#ff8a7a'); break;
        case 'rareDrop': R.fxBurst(e.x, e.y + 1, e.z, e.what === 'rig' ? 0x57e6ff : 0x66ff99, 40); if (U.dist2(e.x, e.z, p.x, p.z) < 60) H.toast(e.what === 'rig' ? 'A rare Aegis Rig dropped!' : 'A rare Despot Gauntlet dropped!', '#ffd34a'); break;
        case 'chestOpen': if (App.ms && e.by === p.id) App.ms.chests++; R.fxBurst(e.x, e.y + 0.6, e.z, 0, 6); if (U.dist2(e.x, e.z, p.x, p.z) < 40) A.chest(); break;
        case 'structHit': if (e.pid !== undefined) { var hp0 = g.world.pieceById && g.world.pieceById[e.pid]; if (hp0) { hp0.hp = e.hp; R.tintPiece(hp0); } if (e.by === p.id) { H.damageNumber(e.x, e.y, e.z, e.dmg, false, true); App.sbarT = 2.5; } } break;
        case 'cardDrop': if (game_t(g) && e.team === p.team) { H.toast(g.fighters[e.victim].name + ' was eliminated - grab their reboot card!', '#7dfcff'); } break;
        case 'cardPick': if (game_t(g) && g.fighters[e.id] && g.fighters[e.id].team === p.team) { H.toast(e.id === p.id ? 'Reboot card collected - take it to a Reboot Van' : g.fighters[e.id].name + ' has the reboot card', '#7dfcff'); } break;
        case 'reboot': if (App.ms && e.by === p.id && e.id !== p.id) App.ms.reboots++; R.fxBurst(e.x, e.y + 1, e.z, 0x7dfcff, 26); if (e.id === p.id) { H.toast('You were rebooted!', '#7dfcff'); } else if (game_t(g) && g.fighters[e.id].team === p.team) H.toast(e.name + ' is back in the fight', '#7dfcff'); A.smash(); break;
        case 'cardExpire': if (game_t(g) && g.fighters[e.victim] && g.fighters[e.victim].team === p.team) H.toast(g.fighters[e.victim].name + "'s reboot card expired", '#ff8a7a'); break;
        case 'collapse': R.fxBurst(e.x, e.y, e.z, 0x8a8a8a, 14); if (U.dist2(e.x, e.z, p.x, p.z) < 70) { A.smash(); H.toast('Structure collapsed (' + e.n + ' piece' + (e.n > 1 ? 's' : '') + ')'); } break;
        case 'structDestroyed': R.fxBurst(e.x, e.y, e.z, e.color, 10); if (U.dist2(e.x, e.z, p.x, p.z) < 50) A.smash(); break;
        case 'autoPickup': if (e.id === p.id) A.pickup(); break;
        case 'mantle': if (U.dist2(e.x, e.z, p.x, p.z) < 40) A.swing(); break;
        case 'healed': if (e.id === p.id) A.heal(); break;
        case 'built': if (App.ms && e.id === p.id) App.ms.builds++; R.fxBurst(e.x, e.y, e.z, BR.Build.MATS[e.mat].color, 5); if (U.dist2(e.x, e.z, p.x, p.z) < 50) A.smash(); break;
        case 'buildFail': if (e.id === p.id) H.toast(e.why === 'mats' ? 'Not enough materials' : (e.why === 'occupied' ? 'Already built here' : (e.why === 'blocked' ? 'Something is in the way' : (e.why === 'limit' ? 'Build limit reached' : (e.why === 'support' ? 'Needs to connect to something' : 'Too far')))), '#ff8a7a'); break;
        case 'edited': if (e.id === p.id) { A.pickup(); if (App.ms) App.ms.edits++; } else if (U.dist2(e.x, e.z, p.x, p.z) < 900) R.fxBurst(e.x, e.y, e.z, 0, 3); break;
        case 'buildMode': if (e.id === p.id) H.toast(e.on ? 'BUILD MODE  -  1 Wall  2 Floor  3 Ramp  T material' : 'Build mode off', '#9fe3ff'); break;
        case 'harvest': if (e.id === p.id) { if (App.ms) App.ms.harvest += e.n; R.fxBurst(e.x, e.y, e.z, 0xcfae6a, 4); A.smash(); H.toast('+' + e.n + ' ' + e.key, '#d8e8a0'); } break;
        case 'buff': if (e.id === p.id) { A.heal(); H.toast((e.kind === 'dash' ? 'Dash Drink - speed up!' : 'Moon Potion - low gravity!') + (e.left > 0 ? '  (' + e.left + ' charge' + (e.left > 1 ? 's' : '') + ' left)' : '  (empty)'), '#ffe58a'); } break;
        case 'padPlaced': R.fxBurst(e.x, e.y + 0.2, e.z, 0x3ddc97, 6); if (U.dist2(e.x, e.z, p.x, p.z) < 40) A.pickup(); break;
        case 'padLaunch': R.fxBurst(e.x, e.y + 0.3, e.z, 0x3ddc97, 12); if (U.dist2(e.x, e.z, p.x, p.z) < 60) A.bus && A.land(); break;
        case 'hook': R.fxBurst(e.x, e.y, e.z, 0xff7a59, 8); if (U.dist2(e.x, e.z, p.x, p.z) < 80) A.swing(); break;
        case 'reloaded': if (e.id === p.id) A.reload(); break;
        case 'swing': if (e.id === p.id) A.swing(); break;
        case 'land': if (e.id === p.id) A.land(); break;
        case 'fall': if (e.id === p.id) H.toast('Fall damage -' + e.dmg, '#ff8a7a'); break;
        case 'busStart': H.toast('Battle bus is launching!', '#fff'); A.bus(); break;
      }
    }
    ev.length = 0;
  }

  /* ---------------------------------------------------------------- frame */
  var lobbyAng = 0;
  App.frame = function (ts) {
    requestAnimationFrame(App.frame);
    var now = ts / 1000, dt = Math.min(0.1, now - App.last); App.last = now; App.time += dt;
    var g = App.game, cam = App.cam, p = g.player;

    if (App.edit && (g.state === 'lobby' || !p)) App.endEdit(false);
    if (g.state === 'lobby' || !p) {
      lobbyAng += dt * 0.06;
      var r = 1000;
      cam.x = Math.cos(lobbyAng) * r; cam.z = Math.sin(lobbyAng) * r; cam.y = 330;
      cam.tx = 0; cam.ty = 20; cam.tz = 0; cam.fov = 55; cam.px = 0; cam.py = 30; cam.pz = 0; cam.curDist = 20;
      R.update(dt, 0, cam, g, App.time);
      R.draw();
      Input.endFrame();
      return;
    }

    var active = App.started && !App.paused;
    if (!active) BR.Pad.frame(dt, null, false);
    var look = { dyaw: 0, dpitch: 0 };
    var subject = (p.alive || !App.spectating) ? p : (g.spectate && g.spectate.alive ? g.spectate : (g.spectate = g.nextSpectate(1)) || p);

    if (active) {
      look = Input.look(dt);
      cam.turn(look);
      BR.Pad.frame(dt, look, !App.invOpen);
      if (p.alive && !App.spectating && !App.invOpen) { BR.PlayerController.apply(g, p, cam); if (App.edit) App.updateEdit(g, p); }
      else { p.input.mx = p.input.mz = 0; p.input.fire = false; }
      // simulation (multiplayer: the server simulates; we only upload input and interpolate its snapshots)
      if (!App.net.active) { App.acc += dt; var n = 0; while (App.acc >= STEP && n < 5) { g.step(STEP); App.acc -= STEP; n++; } if (n === 5) App.acc = 0; }
    }
    if (App.net.active) {
      if (!active || !p.alive) { var pi = p.input; pi.mx = pi.mz = 0; pi.fwd = pi.strafe = 0; pi.fire = false; pi.jump = false; pi.sprint = false; pi.crouch = false; pi.ads = false; }
      App.net.sendInput(p); App.net.update(dt);
    }
    var alpha = active && !App.net.active ? App.acc / STEP : 1;

    // camera
    var s = subject;
    var ix = s.px + (s.x - s.px) * alpha, iy = s.py + (s.y - s.py) * alpha, iz = s.pz + (s.z - s.pz) * alpha;
    var state = s.state;
    if (state === 'bus' && g.bus) { ix = g.bus.x; iy = g.bus.y; iz = g.bus.z; }
    cam.update(dt, {
      x: ix, y: iy, z: iz, eyeY: state === 'bus' ? iy + 2 : s.eyeY + (iy - s.y), state: state,
      ads: s.input.ads && s.alive, sprint: s.sprinting, scoped: s.scoped
    }, { dyaw: 0, dpitch: 0 }, g.world.col);

    // interactions
    App.interact = active && !App.spectating ? findInteract(g, p) : null;

    processEvents(g, p, cam);

    // the hidden difficulty rating learns from every finished match (never shown)
    if (g.result && g.result !== App.recorded) { App.recorded = g.result; BR.Skill.record(g.result); App.creditMatch(g, g.result); }

    // team modes: eliminated but your team can still reboot you -> watch your teammates until the card is used / expires
    if (g.teamSize > 1 && !App.endShown) {
      if (!p.alive && p.waiting && !App.spectating) { App.deathT += dt; if (App.deathT > 2) { App.autoSpec = true; App.spectating = true; App.deathT = 0; g.spectate = g.nextSpectate(1); Input.active = true; if (Input.wantsLock()) Input.requestLock(); } }
      else if (p.alive && App.spectating && App.autoSpec) { App.spectating = false; App.autoSpec = false; g.spectate = null; App.deathT = 0; }
    }
    // dead -> end screen
    if (!p.alive && !App.endShown && (!App.spectating || App.autoSpec) && g.result) {
      App.deathT += dt;
      if (App.deathT > 2.6) { App.endShown = true; Input.active = false; Input.releaseLock(); H.showEnd(g.result, g, g.aliveCount() > 1); }
    }
    if (g.state === 'finished' && !App.endShown && g.result && g.result.win) {
      App.deathT += dt;
      if (App.deathT > 1.5) { App.endShown = true; Input.active = false; Input.releaseLock(); H.showEnd(g.result, g, false); }
    }
    if (g.state === 'finished' && !p.alive && App.spectating && !App.endShown) {
      App.endShown = true; Input.active = false; Input.releaseLock(); H.showEnd(g.result, g, false);
    }

    // prompts / big messages
    if (g.state === 'staging') H.big('Battle bus launches in ' + Math.ceil(g.stagingT), 'Practice island: shoot, harvest and test - infinite health');
    else if (p.state === 'bus') H.big('Press SPACE to jump', 'Pick your landing spot (M for map)');
    else if (p.state === 'freefall') H.big('Skydiving', 'W to dive · SPACE to open glider');
    else if (p.state === 'ground' && !p.onGround && p.vy < -7 && p.y - g.world.col.floorAt(p.x, p.z) > 7 && p.alive) H.big('Falling', 'SPACE to open glider');
    else if (p.state === 'glide') H.big('', ''); else H.big('', '');
    if (p.state === 'glide' && p.y - g.world.col.floorAt(p.x, p.z) > 30 && p.alive) H.big('Gliding', 'W faster · S slower · SPACE to close glider');
    var specTxt = App.spectating && g.spectate ? 'Spectating <b>' + g.spectate.name + '</b> &nbsp; <small>SPACE / arrows: next</small>' : null;
    if (specTxt && g.teamSize > 1 && p.waiting && !p.alive) {
      var mc = null, ci; for (ci = 0; ci < g.cards.length; ci++) if (g.cards[ci].victim === p.id) mc = g.cards[ci].left;
      if (mc === null) g.teams[p.team].forEach(function (m) { m.cards.forEach(function (c) { if (c.victim === p.id) mc = c.expires - g.time; }); });
      specTxt = '<b style="color:#7dfcff">Waiting for a reboot' + (mc !== null ? ' &middot; ' + Math.max(0, Math.ceil(mc)) + 's' : '') + '</b> &nbsp; ' + specTxt;
    }
    H.setSpectate(specTxt);

    H.update(dt, g, subject, cam, App.interact, App);

    // health bar of the piece you are looking at (damaged or still building) - not while building / editing
    App.sbarT = Math.max(0, (App.sbarT || 0) - dt);
    if (((App.frameN = (App.frameN || 0) + 1) & 3) === 0) {
      var sp = null;
      if (p && p.alive && p.state === 'ground' && !p.buildMode && !App.edit && !App.invOpen) { sp = BR.Build.pick(g, p, false); if (sp && !(sp.hp < sp.maxHp - 0.5 || App.sbarT > 0)) sp = null; }
      H.setStructBar(sp);
    }
    if (p && p.alive && p.buildMode && !App.invOpen) R.setGhost(BR.Build.target(g, p), true); else R.setGhost(null, false);
    R.update(dt, alpha, cam, g, App.time);
    R.draw();
    Input.endFrame();
  };

  window.addEventListener('DOMContentLoaded', function () { App.init(); });
})(typeof globalThis !== 'undefined' ? globalThis : window);

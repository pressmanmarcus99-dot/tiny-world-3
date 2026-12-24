/* render.js - Three.js rendering: terrain, water, batched world, props, fighters, loot, effects, storm, bus */
(function (G) {
  'use strict';
  var BR = G.BR, U = BR.U, C = BR.C, T = G.THREE;
  var R = BR.Render = { ready: false };

  var boxGeo, cylGeo, mats = {}, modelCache = {};

  /* ------------------------------------------------------------ weapon / item models */
  var Models = BR.Models = {};
  function m(color) { var k = 'm' + color; return mats[k] || (mats[k] = new T.MeshLambertMaterial({ color: color })); }
  function part(g, w, h, d, x, y, z, color) {
    var mesh = new T.Mesh(boxGeo, m(color)); mesh.scale.set(w, h, d); mesh.position.set(x, y, z); g.add(mesh); return mesh;
  }
  Models.weapon = function (type) {
    if (modelCache[type]) return modelCache[type].clone();
    var g = new T.Group(), dark = 0x2b2e33, mid = 0x5a5f68, wood = 0x6b4a30, acc = 0x9aa0aa;
    if (type === 'ar') {
      part(g, 0.07, 0.11, 0.55, 0, 0, 0.1, dark); part(g, 0.035, 0.035, 0.4, 0, 0.02, 0.58, mid);
      part(g, 0.06, 0.14, 0.3, 0, -0.03, -0.32, wood); part(g, 0.05, 0.2, 0.09, 0, -0.14, 0.12, dark);
      part(g, 0.04, 0.06, 0.2, 0, 0.09, 0.1, acc);
    } else if (type === 'smg') {
      part(g, 0.07, 0.11, 0.4, 0, 0, 0.08, dark); part(g, 0.03, 0.03, 0.22, 0, 0.02, 0.38, mid);
      part(g, 0.045, 0.26, 0.07, 0, -0.18, 0.1, dark); part(g, 0.05, 0.12, 0.2, 0, -0.02, -0.26, mid);
    } else if (type === 'shotgun') {
      part(g, 0.07, 0.1, 0.45, 0, 0, 0.0, wood); part(g, 0.045, 0.045, 0.62, 0, 0.03, 0.5, mid);
      part(g, 0.06, 0.07, 0.24, 0, -0.04, 0.42, wood); part(g, 0.06, 0.15, 0.3, 0, -0.03, -0.35, wood);
    } else if (type === 'pistol') {
      part(g, 0.05, 0.08, 0.26, 0, 0.02, 0.1, dark); part(g, 0.045, 0.14, 0.07, 0, -0.07, -0.0, mid);
    } else if (type === 'sniper') {
      part(g, 0.065, 0.1, 0.6, 0, 0, 0.0, dark); part(g, 0.03, 0.03, 0.75, 0, 0.02, 0.62, mid);
      part(g, 0.055, 0.15, 0.36, 0, -0.03, -0.42, wood); var sc = part(g, 0.06, 0.06, 0.3, 0, 0.1, 0.05, 0x1b1d20);
      part(g, 0.04, 0.12, 0.05, 0, -0.1, 0.16, dark);
    } else if (type === 'pickaxe') {
      part(g, 0.035, 0.035, 0.9, 0, 0, 0.3, wood); part(g, 0.5, 0.05, 0.07, 0, 0, 0.78, 0xb0b5bc);
    }
    modelCache[type] = g;
    return g.clone();
  };

  /* ------------------------------------------------------------ init */
  R.init = function (canvas, game, gfxName) {
    R.canvas = canvas; R.game = game;
    R.gfxName = gfxName || 'medium';
    var gfx = C.GFX[R.gfxName];
    boxGeo = new T.BoxGeometry(1, 1, 1);
    cylGeo = new T.CylinderGeometry(0.5, 0.5, 1, 10);
    R.renderer = new T.WebGLRenderer({ canvas: canvas, antialias: gfx.aa, powerPreference: 'high-performance' });
    R.renderer.setClearColor(0xbfd9ef, 1);
    R.scene = new T.Scene();
    R.camera = new T.PerspectiveCamera(78, 1, 0.12, 3200);
    R.fogColor = new T.Color(0xc4dcef);
    R.scene.fog = new T.Fog(0xc4dcef, 80, 600);
    R.hemi = new T.HemisphereLight(0xdfeeff, 0x6f7f58, 0.95); R.scene.add(R.hemi);
    R.sun = new T.DirectionalLight(0xfff1d6, 0.95);
    R.sun.position.set(-60, 110, 45); R.scene.add(R.sun); R.scene.add(R.sun.target);
    R.chunks = []; R.structViews = {}; R.lootViews = {}; R.fighterViews = {};
    R.tracers = []; R.parts = []; R.flashes = {};
    R._buildSky(); R._buildEffects(); R._buildStorm(); R._buildBus(); R._buildPlatform();
    R.setGfx(R.gfxName);
    R.resize();
    window.addEventListener('resize', R.resize);
    R.ready = true;
  };

  R.setGfx = function (name) {
    R.gfxName = name; var gfx = C.GFX[name]; R.gfx = gfx;
    var r = R.renderer;
    r.shadowMap.enabled = gfx.shadows;
    r.shadowMap.type = T.PCFShadowMap;
    R.sun.castShadow = gfx.shadows;
    if (gfx.shadows) {
      var s = name === 'high' ? 85 : 62;
      var sc = R.sun.shadow.camera; sc.left = -s; sc.right = s; sc.top = s; sc.bottom = -s; sc.near = 10; sc.far = 400; sc.updateProjectionMatrix();
      if (R.sun.shadow.map) { R.sun.shadow.map.dispose(); R.sun.shadow.map = null; }
      R.sun.shadow.mapSize.set(gfx.shadowRes, gfx.shadowRes); R.sun.shadow.bias = -0.0006; R.shadowSize = s;
    }
    R.fogNear = gfx.view * 0.28; R.fogFar = gfx.view; R.scene.fog.near = R.fogNear; R.scene.fog.far = R.fogFar;
    R.resize();
    R.scene.traverse(function (o) { if (o.material) o.material.needsUpdate = true; });
  };

  R.resize = function () {
    var w = window.innerWidth, h = window.innerHeight, gfx = R.gfx || C.GFX.medium;
    var pr = Math.min(window.devicePixelRatio || 1, 1.5) * gfx.scale;
    R.renderer.setPixelRatio(pr);
    R.renderer.setSize(w, h, false);
    R.camera.aspect = w / h; R.camera.updateProjectionMatrix();
  };

  R._buildSky = function () {
    var geo = new T.SphereGeometry(1500, 20, 12), col = [], pos = geo.attributes.position;
    var top = new T.Color(0x3f7fd4), hor = new T.Color(0xcfe6f7), c = new T.Color();
    for (var i = 0; i < pos.count; i++) {
      var y = pos.getY(i) / 1500, t = Math.pow(Math.max(0, y), 0.55);
      c.copy(hor).lerp(top, t); col.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    R.sky = new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false, depthWrite: false }));
    R.sky.renderOrder = -10; R.sky.frustumCulled = false; R.scene.add(R.sky);
  };

  /* ------------------------------------------------------------ world build */
  function noiseTexture(size) {
    var cv = document.createElement('canvas'); cv.width = cv.height = size;
    var ctx = cv.getContext('2d'), id = ctx.createImageData(size, size), rng = U.RNG(99);
    for (var i = 0; i < size * size; i++) { var v = 110 + rng.f() * 90; id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255; }
    ctx.putImageData(id, 0, 0);
    var t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; return t;
  }

  R.paintSplat = function (world, S) {
    var terr = world.terrain, half = C.HALF, size = C.WORLD;
    var B = Math.min(S, 512), tmp = document.createElement('canvas'); tmp.width = tmp.height = B;
    var tctx = tmp.getContext('2d'), id = tctx.createImageData(B, B), col = [0, 0, 0];
    for (var j = 0; j < B; j++) {
      var z = -half + (j + 0.5) / B * size;
      for (var i = 0; i < B; i++) {
        var x = -half + (i + 0.5) / B * size, h = terr.heightAt(x, z);
        var sl = Math.sqrt(Math.pow(terr.heightAt(x + 3, z) - terr.heightAt(x - 3, z), 2) + Math.pow(terr.heightAt(x, z + 3) - terr.heightAt(x, z - 3), 2)) / 6;
        terr.colorAt(x, z, h, sl, col);
        var o = (j * B + i) * 4; id.data[o] = col[0]; id.data[o + 1] = col[1]; id.data[o + 2] = col[2]; id.data[o + 3] = 255;
      }
    }
    tctx.putImageData(id, 0, 0);
    var cv = document.createElement('canvas'); cv.width = cv.height = S;
    var ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = true; ctx.drawImage(tmp, 0, 0, S, S);
    var k = S / size;
    function px(x) { return (x + half) * k; }
    var decals = world.decals, d, n;
    for (n = 0; n < decals.length; n++) {
      d = decals[n];
      if (d.t === 'circ') { ctx.fillStyle = d.c; ctx.beginPath(); ctx.arc(px(d.x), px(d.z), d.r * k, 0, 6.2832); ctx.fill(); }
      else if (d.t === 'ring') { ctx.strokeStyle = d.c; ctx.lineWidth = d.w * k; ctx.beginPath(); ctx.arc(px(d.x), px(d.z), d.r * k, 0, 6.2832); ctx.stroke(); }
      else if (d.t === 'rect') {
        ctx.fillStyle = d.c; ctx.fillRect(px(d.x - d.w / 2), px(d.z - d.d / 2), d.w * k, d.d * k);
        if (d.mark) {
          ctx.strokeStyle = '#d9c14a'; ctx.lineWidth = 0.3 * k; ctx.setLineDash([2.5 * k, 2.5 * k]); ctx.beginPath();
          if (d.d > d.w) { ctx.moveTo(px(d.x), px(d.z - d.d / 2)); ctx.lineTo(px(d.x), px(d.z + d.d / 2)); } else { ctx.moveTo(px(d.x - d.w / 2), px(d.z)); ctx.lineTo(px(d.x + d.w / 2), px(d.z)); }
          ctx.stroke(); ctx.setLineDash([]);
        }
        if (d.rows) {
          ctx.strokeStyle = 'rgba(0,0,0,0.13)'; ctx.lineWidth = 1.2 * k;
          for (var s = -d.d / 2 + 3; s < d.d / 2; s += 3.5) { ctx.beginPath(); ctx.moveTo(px(d.x - d.w / 2), px(d.z + s)); ctx.lineTo(px(d.x + d.w / 2), px(d.z + s)); ctx.stroke(); }
        }
      }
    }
    // roads (trimmed where they enter a POI pad so they don't cut across plazas)
    var roads = terr.roads;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    function trace(pts, ends) {
      ctx.beginPath(); var started = false;
      for (var i = 0; i < pts.length; i++) {
        var inside = false;
        for (var e = 0; e < ends.length; e++) if (U.dist2(pts[i][0], pts[i][1], ends[e].x, ends[e].z) < ends[e].pad * 0.8) inside = true;
        if (inside) { started = false; continue; }
        if (!started) { ctx.moveTo(px(pts[i][0]), px(pts[i][1])); started = true; } else ctx.lineTo(px(pts[i][0]), px(pts[i][1]));
      }
    }
    var byId = {}; C.POIS.forEach(function (p) { byId[p.id] = p; });
    for (n = 0; n < roads.length; n++) {
      var ends = [byId[C.ROADS[n][0]], byId[C.ROADS[n][1]]];
      ctx.strokeStyle = '#9a8f78'; ctx.lineWidth = 9.5 * k; trace(roads[n], ends); ctx.stroke();
      ctx.strokeStyle = '#43474c'; ctx.lineWidth = 7.2 * k; trace(roads[n], ends); ctx.stroke();
      ctx.strokeStyle = '#d9c14a'; ctx.lineWidth = 0.25 * k; ctx.setLineDash([3 * k, 3 * k]); trace(roads[n], ends); ctx.stroke(); ctx.setLineDash([]);
    }
    return cv;
  };

  R.buildWorld = function (world, onProgress, done) {
    var gfx = R.gfx, step = 0;
    R.world = world;
    var stages = [
      function () { R.splat = R.paintSplat(world, gfx.splat); R.mapCanvas = R._makeMap(world); },
      function () { R._buildTerrain(world); },
      function () { R._buildStatics(world); },
      function () { R._buildStructures(world); R._buildWater(); }
    ];
    function next() {
      if (step >= stages.length) { if (onProgress) onProgress(1); R.worldBuilt = true; done && done(); return; }
      if (onProgress) onProgress(step / stages.length);
      stages[step++]();
      setTimeout(next, 0);
    }
    setTimeout(next, 0);
  };

  R._makeMap = function (world) {
    var cv = document.createElement('canvas'); cv.width = cv.height = 1024;
    var ctx = cv.getContext('2d'), k = 1024 / C.WORLD, half = C.HALF;
    ctx.drawImage(R.splat, 0, 0, 1024, 1024);
    ctx.fillStyle = 'rgba(40,42,48,0.9)';
    for (var i = 0; i < world.buildings.length; i++) {
      var b = world.buildings[i];
      ctx.fillRect((b.x0 + half) * k, (b.z0 + half) * k, Math.max(2, (b.x1 - b.x0) * k), Math.max(2, (b.z1 - b.z0) * k));
    }
    return cv;
  };

  R._buildTerrain = function (world) {
    var terr = world.terrain, N = terr.N, step = R.gfx.terrainStep, res = terr.res, half = C.HALF;
    var nx = Math.floor((N - 1) / step) + 1;
    var pos = new Float32Array(nx * nx * 3), nrm = new Float32Array(nx * nx * 3), uv = new Float32Array(nx * nx * 2);
    var e = res * step, p = 0, q = 0;
    for (var j = 0; j < nx; j++) {
      var gz = Math.min(j * step, N - 1), z = -half + gz * res;
      for (var i = 0; i < nx; i++) {
        var gx = Math.min(i * step, N - 1), x = -half + gx * res;
        var h = terr.h[gz * N + gx];
        pos[p] = x; pos[p + 1] = h; pos[p + 2] = z;
        var hl = terr.heightAt(x - e, z), hr = terr.heightAt(x + e, z), hu = terr.heightAt(x, z - e), hd = terr.heightAt(x, z + e);
        var ax = hl - hr, ay = 2 * e, az = hu - hd, l = Math.sqrt(ax * ax + ay * ay + az * az);
        nrm[p] = ax / l; nrm[p + 1] = ay / l; nrm[p + 2] = az / l;
        uv[q] = (x + half) / C.WORLD; uv[q + 1] = (z + half) / C.WORLD;
        p += 3; q += 2;
      }
    }
    var idx = new Uint32Array((nx - 1) * (nx - 1) * 6), t = 0;
    for (j = 0; j < nx - 1; j++) for (i = 0; i < nx - 1; i++) {
      var a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      idx[t++] = a; idx[t++] = c; idx[t++] = b; idx[t++] = b; idx[t++] = c; idx[t++] = d;
    }
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.BufferAttribute(nrm, 3));
    geo.setAttribute('uv', new T.BufferAttribute(uv, 2)); geo.setIndex(new T.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    var tex = new T.CanvasTexture(R.splat); tex.flipY = false; tex.anisotropy = 4;
    var detail = noiseTexture(128);
    var mat = new T.MeshLambertMaterial({ map: tex });
    mat.onBeforeCompile = function (sh) {
      sh.uniforms.detailMap = { value: detail };
      sh.fragmentShader = 'uniform sampler2D detailMap;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= (0.8 + 0.4 * texture2D(detailMap, vUv * 260.0).r);');
    };
    R.terrainMesh = new T.Mesh(geo, mat); R.terrainMesh.receiveShadow = true; R.terrainMesh.frustumCulled = false;
    R.scene.add(R.terrainMesh);
  };

  R._buildWater = function () {
    var geo = new T.PlaneGeometry(7000, 7000, 1, 1); geo.rotateX(-Math.PI / 2);
    var tex = noiseTexture(64); tex.repeat.set(900, 900);
    R.waterMat = new T.MeshPhongMaterial({ color: 0x2f8fcf, transparent: true, opacity: 0.8, shininess: 90, specular: 0x99ccee, map: tex, depthWrite: false });
    R.water = new T.Mesh(geo, R.waterMat); R.water.position.y = -0.05; R.water.renderOrder = 1; R.scene.add(R.water);
  };

  R._buildStatics = function (world) {
    var mat = new T.MeshLambertMaterial({ vertexColors: true });
    R.chunks.length = 0;
    for (var key in world.batch.map) {
      var b = world.batch.map[key];
      if (!b.pos.length) continue;
      var geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute('normal', new T.Float32BufferAttribute(b.nrm, 3));
      geo.setAttribute('color', new T.Float32BufferAttribute(b.col, 3));
      geo.computeBoundingSphere();
      var mesh = new T.Mesh(geo, mat); mesh.castShadow = true; mesh.receiveShadow = true;
      R.scene.add(mesh);
      R.chunks.push({ mesh: mesh, x: geo.boundingSphere.center.x, z: geo.boundingSphere.center.z, r: geo.boundingSphere.radius });
    }
  };

  R._buildStructures = function (world) {
    var counts = { crate: 0, barrel: 0 };
    world.structures.forEach(function (s) { counts[s.kind] = (counts[s.kind] || 0) + 1; });
    var mat = new T.MeshLambertMaterial({ color: 0xffffff });
    [['crate', boxGeo], ['barrel', cylGeo], ['bwall', boxGeo], ['bfloor', boxGeo], ['bstep', boxGeo]].forEach(function (k) {
      var cap = (counts[k[0]] || 0) + (k[0] === 'bstep' ? 4800 : (k[0].charAt(0) === 'b' ? 1000 : 80)), im = new T.InstancedMesh(k[1], mat, cap);
      im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.count = 0;
      var free = [];
      R.structViews[k[0]] = { mesh: im, free: free, used: 0, cap: cap };
      R.scene.add(im);
    });
    world.structures.forEach(function (s) { R.addStructureView(s); });
  };
  var _m4 = null, _q = null, _v3 = null, _v3b = null, _col = null;
  R.addStructureView = function (s) {
    var v = R.structViews[s.kind]; if (!v) return;
    if (!_m4) { _m4 = new T.Matrix4(); _q = new T.Quaternion(); _v3 = new T.Vector3(); _v3b = new T.Vector3(); _col = new T.Color(); }
    var i = v.free.length ? v.free.pop() : v.used++;
    if (i >= v.cap) return;
    s.view = i;
    _m4.compose(_v3.set(s.x, s.y + s.sy / 2, s.z), _q.identity(), _v3b.set(s.sx, s.sy, s.sz));
    v.mesh.setMatrixAt(i, _m4); v.mesh.setColorAt(i, _col.setHex(s.color));
    v.mesh.count = Math.max(v.mesh.count, v.used);
    v.mesh.instanceMatrix.needsUpdate = true; if (v.mesh.instanceColor) v.mesh.instanceColor.needsUpdate = true;
  };
  /* tint a built piece by its state: pale blue while it is still building up, charred as it loses health */
  var _tc = null, _tc2 = null;
  R.tintPiece = function (p) {
    if (!p || p.dead || !p.parts) return;
    if (!_tc) { _tc = new T.Color(); _tc2 = new T.Color(); }
    var fr = Math.max(0, Math.min(1, p.hp / p.maxHp));
    _tc.setHex(BR.Build.MATS[p.mat].color);
    if (p.growing) _tc.lerp(_tc2.setHex(0xbfe0ff), 0.62 * (1 - fr));
    else if (fr < 1) _tc.lerp(_tc2.setHex(0x1e1914), 0.6 * (1 - fr));
    for (var i = 0; i < p.parts.length; i++) {
      var s = p.parts[i], v = R.structViews[s.kind]; if (!v || s.view === null || s.view === undefined) continue;
      v.mesh.setColorAt(s.view, _tc); if (v.mesh.instanceColor) v.mesh.instanceColor.needsUpdate = true;
    }
  };
  /* reboot cards: a spinning card with a tall beam, in the team's colour (only your own team's cards are drawn) */
  R.cardViews = [];
  R.updateCards = function (game, me, time) {
    var pool = R.cardViews, cards = game.cards || [], n = 0, i;
    for (i = 0; i < cards.length; i++) {
      var c = cards[i]; if (me && game.teamSize > 1 && c.team !== me.team) continue;
      var v = pool[n];
      if (!v) {
        var g = new T.Group(), col = BR.Team.COLORS[c.team % BR.Team.COLORS.length];
        var card = new T.Mesh(new T.BoxGeometry(0.75, 1.05, 0.06), new T.MeshBasicMaterial({ color: 0xffffff }));
        var beam = new T.Mesh(new T.CylinderGeometry(0.1, 0.1, 40, 6), new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.4, depthWrite: false }));
        beam.position.y = 20; g.add(card); g.add(beam); g.userData = { card: card, beam: beam }; R.scene.add(g); v = pool[n] = g;
      }
      v.userData.beam.material.color.setHex(BR.Team.COLORS[c.team % BR.Team.COLORS.length]); v.userData.card.material.color.setHex(BR.Team.COLORS[c.team % BR.Team.COLORS.length]);
      v.visible = true; v.position.set(c.x, c.y + 1.1 + Math.sin(time * 2.4 + i) * 0.14, c.z); v.userData.card.rotation.y = time * 2.2; n++;
    }
    for (; n < pool.length; n++) pool[n].visible = false;
  };
  var _tintAcc = 0;
  R.updateTints = function (world, dt) {
    var q = world.tintQ, i;
    if (q && q.length) { for (i = 0; i < q.length; i++) R.tintPiece(q[i]); q.length = 0; }
    _tintAcc += dt;
    if (_tintAcc > 0.2 && world.growing && world.growing.length) { _tintAcc = 0; for (i = 0; i < world.growing.length; i++) R.tintPiece(world.growing[i]); }
  };
  R.removeStructureView = function (s) {
    var v = R.structViews[s.kind]; if (!v || s.view === null || s.view === undefined) return;
    _m4.compose(_v3.set(0, -500, 0), _q.identity(), _v3b.set(0.001, 0.001, 0.001));
    v.mesh.setMatrixAt(s.view, _m4); v.mesh.instanceMatrix.needsUpdate = true;
    v.free.push(s.view); s.view = null;
  };

  /* ------------------------------------------------------------ effects */
  R._buildEffects = function () {
    var trMat = new T.MeshBasicMaterial({ color: 0xffeeaa, transparent: true, opacity: 0.9, depthWrite: false, fog: false });
    for (var i = 0; i < 40; i++) {
      var mesh = new T.Mesh(boxGeo, trMat.clone()); mesh.visible = false; mesh.frustumCulled = false; R.scene.add(mesh);
      R.tracers.push({ mesh: mesh, life: 0, max: 0.08 });
    }
    var pm = { dirt: 0x7a6548, world: 0xd0d0d0, body: 0xc03030, head: 0xffd040, struct: 0xa07840 };
    R.partMats = {}; for (var k in pm) R.partMats[k] = new T.MeshBasicMaterial({ color: pm[k], fog: false });
    for (i = 0; i < 70; i++) {
      var p = new T.Mesh(boxGeo, R.partMats.dirt); p.scale.setScalar(0.09); p.visible = false; p.frustumCulled = false; R.scene.add(p);
      R.parts.push({ mesh: p, life: 0, vx: 0, vy: 0, vz: 0 });
    }
    R.partI = 0;
  };
  R.fxTracer = function (e) {
    var maxDist = 400, best = null;
    for (var i = 0; i < R.tracers.length; i++) if (!R.tracers[i].mesh.visible) { best = R.tracers[i]; break; }
    if (!best) best = R.tracers[0];
    var dx = e.x1 - e.x0, dy = e.y1 - e.y0, dz = e.z1 - e.z0, len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (len < 0.5) return;
    var mesh = best.mesh; mesh.visible = true;
    mesh.position.set((e.x0 + e.x1) / 2, (e.y0 + e.y1) / 2, (e.z0 + e.z1) / 2);
    mesh.scale.set(e.long ? 0.06 : 0.035, e.long ? 0.06 : 0.035, len);
    mesh.lookAt(e.x1, e.y1, e.z1); mesh.material.color.setHex(e.color);
    best.life = e.long ? 0.18 : 0.07; best.max = best.life;
  };
  R.fxImpact = function (e) {
    var n = Math.round(4 * R.gfx.fx) + 1, kind = e.kind === 'world' ? 'world' : e.kind;
    for (var i = 0; i < n; i++) {
      var p = R.parts[R.partI++ % R.parts.length];
      p.mesh.material = R.partMats[kind] || R.partMats.world; p.mesh.visible = true;
      p.mesh.position.set(e.x, e.y, e.z);
      p.vx = (e.nx + (Math.random() - 0.5)) * 3; p.vy = (Math.abs(e.ny) + Math.random()) * 3; p.vz = (e.nz + (Math.random() - 0.5)) * 3;
      p.life = 0.35 + Math.random() * 0.3;
    }
  };
  R.fxFlash = function (id) { R.flashes[id] = 0.06; };
  R.fxBurst = function (x, y, z, color, n) {
    for (var i = 0; i < n; i++) {
      var p = R.parts[R.partI++ % R.parts.length];
      p.mesh.material = R.partMats.struct; p.mesh.visible = true; p.mesh.position.set(x, y, z);
      p.vx = (Math.random() - 0.5) * 6; p.vy = Math.random() * 5; p.vz = (Math.random() - 0.5) * 6; p.life = 0.6 + Math.random() * 0.4;
    }
  };
  R._updateFx = function (dt) {
    var i, t;
    for (i = 0; i < R.tracers.length; i++) {
      t = R.tracers[i]; if (!t.mesh.visible) continue;
      t.life -= dt; t.mesh.material.opacity = Math.max(0, t.life / t.max);
      if (t.life <= 0) t.mesh.visible = false;
    }
    for (i = 0; i < R.parts.length; i++) {
      var p = R.parts[i]; if (!p.mesh.visible) continue;
      p.life -= dt; p.vy -= 14 * dt;
      p.mesh.position.x += p.vx * dt; p.mesh.position.y += p.vy * dt; p.mesh.position.z += p.vz * dt;
      if (p.life <= 0) p.mesh.visible = false;
    }
  };

  /* ------------------------------------------------------------ storm / bus / platform */
  R._buildStorm = function () {
    var cv = document.createElement('canvas'); cv.width = 64; cv.height = 256;
    var ctx = cv.getContext('2d'); var g = ctx.createLinearGradient(0, 0, 64, 0);
    for (var i = 0; i < 8; i++) { ctx.fillStyle = i % 2 ? 'rgba(190,110,255,0.95)' : 'rgba(110,40,200,0.6)'; ctx.fillRect(i * 8, 0, 8, 256); }
    var tex = new T.CanvasTexture(cv); tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.repeat.set(60, 1);
    R.stormTex = tex;
    var geo = new T.CylinderGeometry(1, 1, 700, 96, 1, true);
    R.stormWall = new T.Mesh(geo, new T.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.42, side: T.DoubleSide, depthWrite: false, fog: false }));
    R.stormWall.frustumCulled = false; R.stormWall.visible = false; R.scene.add(R.stormWall);
    R.nextRing = new T.Mesh(new T.CylinderGeometry(1, 1, 60, 96, 1, true), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, side: T.DoubleSide, depthWrite: false, fog: false }));
    R.nextRing.frustumCulled = false; R.nextRing.visible = false; R.scene.add(R.nextRing);
  };
  R._buildBus = function () {
    var g = new T.Group();
    part(g, 3.2, 3.0, 10, 0, 0, 0, 0x3a7bd5); part(g, 3.3, 0.5, 10.2, 0, 0.9, 0, 0xf0c040); part(g, 12, 0.3, 2.2, 0, 0.2, 0.5, 0x2e5ea8);
    part(g, 2.4, 1.2, 0.2, 0, 0.5, 5.05, 0x9fd0ee);
    var balloon = new T.Mesh(new T.IcosahedronGeometry(4.2, 1), m(0xe8567a)); balloon.position.set(0, 7.5, 0); balloon.scale.set(1, 1.2, 1.5); g.add(balloon);
    part(g, 0.12, 4.5, 0.12, -1.2, 3.2, 1, 0x333333); part(g, 0.12, 4.5, 0.12, 1.2, 3.2, 1, 0x333333);
    R.bus = g; g.visible = false; R.scene.add(g);
  };
  R._buildPlatform = function () {
    var g = new T.Group(), r = C.MATCH.stagingR, rr = U.RNG(4242), i, j;
    // grass top: vertex-coloured disc (patchy greens, sandy path ring, darker rim) - no flat-colour glare
    var seg = 48, rings = 10, pos = [], col = [], idx = [];
    var cG = new T.Color(0x5d9e45), cG2 = new T.Color(0x4f8a3b), cD = new T.Color(0x6e5a3c), cS = new T.Color(0xcdbd8a), tmp = new T.Color();
    pos.push(0, 0, 0); col.push(cS.r, cS.g, cS.b);
    for (j = 1; j <= rings; j++) for (i = 0; i < seg; i++) {
      var a = i / seg * Math.PI * 2, rad = j / rings * r, px = Math.cos(a) * rad, pz = Math.sin(a) * rad;
      pos.push(px, 0, pz);
      var n = U.noise2 ? U.noise2(px * 0.12, pz * 0.12) : Math.sin(px * 0.3) * Math.cos(pz * 0.3);
      tmp.copy(cG).lerp(cG2, U.clamp(n * 0.5 + 0.5, 0, 1));
      if (rad < 9) tmp.lerp(cS, U.smooth(9, 3, rad) * 0.9);                      // sandy centre gathering plaza
      if (rad > r - 3) tmp.lerp(cD, U.smooth(r - 3, r - 0.5, rad));               // dirt lip at the edge
      col.push(tmp.r, tmp.g, tmp.b);
    }
    for (i = 0; i < seg; i++) idx.push(0, 1 + (i + 1) % seg, 1 + i);
    for (j = 1; j < rings; j++) for (i = 0; i < seg; i++) {
      var a0 = 1 + (j - 1) * seg + i, a1 = 1 + (j - 1) * seg + (i + 1) % seg, b0 = 1 + j * seg + i, b1 = 1 + j * seg + (i + 1) % seg;
      idx.push(a0, a1, b0, a1, b1, b0);
    }
    var gg = new T.BufferGeometry(); gg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); gg.setAttribute('color', new T.Float32BufferAttribute(col, 3)); gg.setIndex(idx); gg.computeVertexNormals();
    var top = new T.Mesh(gg, new T.MeshLambertMaterial({ vertexColors: true })); top.receiveShadow = true; g.add(top);
    // thick earth + rock underside, with hanging stalactites
    var soil = new T.Mesh(new T.CylinderGeometry(r, r * 0.93, 2.2, 40), m(0x6b4f33)); soil.position.y = -1.2; g.add(soil);
    var rock = new T.Mesh(new T.CylinderGeometry(r * 0.93, r * 0.3, 22, 14, 3), m(0x7d7468)); rock.position.y = -13.2; g.add(rock);
    var rock2 = new T.Mesh(new T.CylinderGeometry(r * 0.55, r * 0.05, 30, 9, 2), m(0x665e55)); rock2.position.y = -37; g.add(rock2);
    for (i = 0; i < 14; i++) {
      var sa = rr.f() * 6.283, sr = r * (0.35 + rr.f() * 0.5), sh = 8 + rr.f() * 16;
      var sp = new T.Mesh(new T.ConeGeometry(2 + rr.f() * 2.5, sh, 6), m(i % 2 ? 0x7d7468 : 0x6e665c)); sp.rotation.x = Math.PI; sp.position.set(Math.cos(sa) * sr, -5 - sh / 2, Math.sin(sa) * sr); g.add(sp);
    }
    // stone rim wall with posts and a rail (this is the visible edge; physics clamps just inside it)
    var wall = new T.Group();
    var wr = r - 0.7;
    for (i = 0; i < 40; i++) {
      var wa = i / 40 * 6.283, nx = Math.cos(wa), nz = Math.sin(wa);
      var post = part(wall, 0.5, 1.5, 0.5, nx * wr, 0.75, nz * wr, 0x8d8576); post.rotation.y = -wa;
      var cap = part(wall, 0.7, 0.18, 0.7, nx * wr, 1.55, nz * wr, 0xb8b09e); cap.rotation.y = -wa;
      var wa2 = (i + 0.5) / 40 * 6.283, seglen = 2 * Math.PI * wr / 40;
      var rail = part(wall, seglen * 1.02, 0.18, 0.2, Math.cos(wa2) * wr, 1.05, Math.sin(wa2) * wr, 0x6b4a30); rail.rotation.y = -wa2 - Math.PI / 2;
    }
    g.add(wall);
    // launch ring in the plaza + arrow showing the bus heading (rotated each frame)
    var plaza = new T.Mesh(new T.RingGeometry(6.5, 7.6, 40), new T.MeshBasicMaterial({ color: 0xffd34a, side: T.DoubleSide })); plaza.rotation.x = -Math.PI / 2; plaza.position.y = 0.06; g.add(plaza);
    var arrow = new T.Group();
    part(arrow, 1.4, 0.06, 5, 0, 0.08, 0, 0xffd34a); var head = part(arrow, 4, 0.06, 0.2, 0, 0.08, 3.3, 0xffd34a);
    var tri = new T.Mesh(new T.ConeGeometry(2.4, 3.4, 3), new T.MeshBasicMaterial({ color: 0xffd34a })); tri.rotation.x = Math.PI / 2; tri.rotation.z = Math.PI; tri.position.set(0, 0.1, 5.3); tri.scale.set(1, 1, 0.02); arrow.add(tri); arrow.remove(head);
    g.add(arrow); R.stageArrow = arrow;
    // clouds ringing the island
    var cm = new T.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
    R.stageClouds = [];
    for (i = 0; i < 12; i++) {
      var ca = i / 12 * 6.283 + rr.f(), cr = r * (1.25 + rr.f() * 0.9), cl = new T.Group();
      for (j = 0; j < 4; j++) { var b = new T.Mesh(new T.SphereGeometry(5 + rr.f() * 5, 8, 6), cm); b.position.set((j - 1.5) * 6, rr.f() * 2, rr.f() * 4); b.scale.y = 0.45; cl.add(b); }
      cl.position.set(Math.cos(ca) * cr, -14 - rr.f() * 14, Math.sin(ca) * cr); g.add(cl); R.stageClouds.push(cl);
    }
    R.stageProps = new T.Group(); g.add(R.stageProps); R.stageId = -1;
    R.platform = g; g.visible = false; R.scene.add(g);
  };

  // per-match props (trees, tents, camp fire, crates, training dummies, lamps, flags...)
  R._buildStageProps = function (list) {
    var G = R.stageProps, k;
    while (G.children.length) G.remove(G.children[0]);
    R.stageFire = null; R.stageLights = [];
    var leaf = [0x2f7a3a, 0x3d8f45, 0x2a6b36];
    for (k = 0; k < list.length; k++) {
      var p = list[k], g = new T.Group();
      g.position.set(p.x, 0, p.z); g.rotation.y = p.rot;
      if (p.kind === 'tree') {            // stylised pine / palm mix
        var h = 5 + p.s * 2; part(g, 0.35, h, 0.35, 0, h / 2, 0, 0x6b4a30);
        if (k % 3 === 0) { for (var l = 0; l < 6; l++) { var lf = part(g, 0.25, 0.08, 2.6, 0, h, 0, leaf[l % 3]); lf.rotation.y = l / 6 * 6.283; lf.rotation.x = 0.35; lf.position.set(Math.sin(l / 6 * 6.283) * 1.1, h - 0.2, Math.cos(l / 6 * 6.283) * 1.1); } }
        else { for (var t = 0; t < 3; t++) { var cone = new T.Mesh(new T.ConeGeometry(2.2 - t * 0.6, 2.6, 7), m(leaf[t % 3])); cone.position.y = h - 1 + t * 1.5; g.add(cone); } }
      } else if (p.kind === 'crate') { part(g, 1.5 * p.s, 1.5 * p.s, 1.5 * p.s, 0, 0.75 * p.s, 0, 0x9a7448); part(g, 1.56 * p.s, 0.12, 1.56 * p.s, 0, 1.5 * p.s, 0, 0x6b4a30); part(g, 1.56 * p.s, 0.12, 1.56 * p.s, 0, 0.06, 0, 0x6b4a30); }
      else if (p.kind === 'barrel') { var br = new T.Mesh(new T.CylinderGeometry(0.5, 0.5, 1.1, 10), m(k % 2 ? 0xc0452e : 0x3a6ea8)); br.position.y = 0.55; g.add(br); part(g, 1.02, 0.08, 1.02, 0, 0.9, 0, 0x2b2e33); }
      else if (p.kind === 'lamp') { part(g, 0.18, 4, 0.18, 0, 2, 0, 0x3a3f47); var bulb = new T.Mesh(new T.SphereGeometry(0.34, 8, 6), new T.MeshBasicMaterial({ color: 0xfff0b0 })); bulb.position.y = 4.1; g.add(bulb); }
      else if (p.kind === 'flag') { part(g, 0.12, 5, 0.12, 0, 2.5, 0, 0xd8d8d8); var fl = part(g, 0.05, 1.1, 1.8, 0, 4.3, 0.95, k % 2 ? 0xff7a2f : 0x3b82f6); R.stageFlags = R.stageFlags || []; fl.userData.ph = k; R.stageFlags.push(fl); }
      else if (p.kind === 'fire') {
        for (var q = 0; q < 8; q++) { var a = q / 8 * 6.283; var st = part(g, 0.35, 0.3, 0.35, Math.cos(a) * 0.8, 0.15, Math.sin(a) * 0.8, 0x7a7268); }
        part(g, 1.4, 0.15, 0.2, 0, 0.3, 0, 0x4a3320).rotation.y = 0.6; part(g, 1.4, 0.15, 0.2, 0, 0.3, 0, 0x4a3320).rotation.y = -0.6;
        var fire = new T.Mesh(new T.ConeGeometry(0.5, 1.3, 6), new T.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.9 })); fire.position.y = 0.95; g.add(fire); R.stageFire = fire;
        var fire2 = new T.Mesh(new T.ConeGeometry(0.28, 0.9, 6), new T.MeshBasicMaterial({ color: 0xffe070 })); fire2.position.y = 0.8; g.add(fire2); R.stageFire2 = fire2;
      }
      else if (p.kind === 'tent') {
        var tm = new T.Mesh(new T.ConeGeometry(2.6, 2.6, 4), m(k % 2 ? 0xd9d2bc : 0xc86a3c)); tm.rotation.y = Math.PI / 4; tm.position.y = 1.3; g.add(tm);
        part(g, 0.9, 1.6, 0.05, 0, 0.8, 1.35, 0x2a1d14); // door flap
      }
      else if (p.kind === 'bench') { part(g, 2.2, 0.15, 0.6, 0, 0.5, 0, 0x8a6a45); part(g, 0.15, 0.5, 0.5, -0.9, 0.25, 0, 0x5a4a38); part(g, 0.15, 0.5, 0.5, 0.9, 0.25, 0, 0x5a4a38); }
      else if (p.kind === 'rock') { var rk = new T.Mesh(new T.DodecahedronGeometry(1.2 * p.s, 0), m(0x8a867d)); rk.position.y = 0.7; rk.scale.y = 0.75; g.add(rk); }
      else if (p.kind === 'dummy') {
        part(g, 0.12, 1.6, 0.12, 0, 0.8, 0, 0x6b4a30); part(g, 0.9, 0.12, 0.12, 0, 1.25, 0, 0x6b4a30);
        var bd = new T.Mesh(new T.CylinderGeometry(0.45, 0.45, 0.2, 14), m(0xffffff)); bd.rotation.x = Math.PI / 2; bd.position.set(0, 1.25, 0.12); g.add(bd);
        var rd = new T.Mesh(new T.CylinderGeometry(0.28, 0.28, 0.22, 14), m(0xd63b3b)); rd.rotation.x = Math.PI / 2; rd.position.set(0, 1.25, 0.13); g.add(rd);
      }
      G.add(g);
    }
  };

  /* ------------------------------------------------------------ fighters */
  var SKIN = 0xe0b090, PANTS = 0x2b3340, HAIR = 0x2a2018;
  function limb(w, h, d, mat) {
    var grp = new T.Group(), mesh = new T.Mesh(boxGeo, mat); mesh.scale.set(w, h, d); mesh.position.y = -h / 2; grp.add(mesh); mesh.castShadow = R.gfx.shadows; return grp;
  }
  /* the equipped season skin: recolours the player's blocky model and adds an accessory kit (all original designs) */
  function applySkin(v, shirt, body, head, hair, torso) {
    var id = BR.Progress.skin(), k = BR.Progress.SKINS[id]; if (!k || id === 'scout') return;
    var basic = function (c, e, ei) { return new T.MeshLambertMaterial({ color: c, emissive: e || 0, emissiveIntensity: ei || 0 }); };
    if (k.body) shirt.color.setHex(k.body);
    if (k.hair) hair.material = basic(k.hair);
    var acc = k.accent ? basic(k.accent) : null;
    function box(w, h, d, x, y, z, mat, parent) { var mesh = new T.Mesh(boxGeo, mat); mesh.scale.set(w, h, d); mesh.position.set(x, y, z); (parent || body).add(mesh); return mesh; }
    if (k.kit === 'warden') {                       // storm-warden: silver chest plate, tealish cape, gold hair, sparking bracers
      box(0.52, 0.36, 0.32, 0, 1.24, 0.01, acc); box(0.18, 0.18, 0.18, -0.33, 1.2, 0, acc); box(0.18, 0.18, 0.18, 0.33, 1.2, 0, acc);
      var cape = box(0.46, 0.95, 0.05, 0, 1.12, -0.19, basic(k.cape)); v.cape = cape;
    } else if (k.kit === 'weaver') {                // web-runner: dark suit, violet stripes, wide white lens eyes
      box(0.1, 0.62, 0.32, 0, 1.16, 0, acc); box(0.1, 0.3, 0.3, -0.12, 0.6, 0, acc); box(0.1, 0.3, 0.3, 0.12, 0.6, 0, acc);
      head.material = basic(k.body); box(0.09, 0.07, 0.02, -0.07, 1.64, 0.14, basic(0xffffff, 0xffffff, 0.7)); box(0.09, 0.07, 0.02, 0.07, 1.64, 0.14, basic(0xffffff, 0xffffff, 0.7));
      box(0.17, 0.08, 0.17, -0.33, 1.2, 0, acc); box(0.17, 0.08, 0.17, 0.33, 1.2, 0, acc);
    } else if (k.kit === 'aegis') {                 // powered-armour pilot: white plates, cobalt trim, glowing core and visor
      head.material = basic(k.body); box(0.26, 0.09, 0.03, 0, 1.64, 0.15, basic(k.glow, k.glow, 1));
      box(0.14, 0.14, 0.04, 0, 1.2, 0.17, basic(k.glow, k.glow, 1)); box(0.56, 0.12, 0.34, 0, 1.4, 0, acc); box(0.18, 0.2, 0.18, -0.33, 1.38, 0, acc); box(0.18, 0.2, 0.18, 0.33, 1.38, 0, acc);
      box(0.24, 0.5, 0.26, -0.12, 0.72, 0, acc, null); box(0.24, 0.5, 0.26, 0.12, 0.72, 0, acc, null);
    } else if (k.kit === 'vexar') {                 // tyrant: steel faceplate and shoulders, long dark-green cloak
      head.material = basic(k.accent); box(0.29, 0.12, 0.29, 0, 1.78, 0, basic(k.body)); box(0.07, 0.04, 0.02, -0.06, 1.65, 0.14, basic(0x66ff99, 0x66ff99, 1)); box(0.07, 0.04, 0.02, 0.06, 1.65, 0.14, basic(0x66ff99, 0x66ff99, 1));
      box(0.24, 0.12, 0.34, -0.33, 1.5, 0, basic(k.accent)); box(0.24, 0.12, 0.34, 0.33, 1.5, 0, basic(k.accent));
      v.cape = box(0.62, 1.25, 0.05, 0, 1.0, -0.2, basic(k.cape));
    } else if (k.accent) { box(0.52, 0.12, 0.31, 0, 1.0, 0, acc); }
  }
  var _heldCache = {};
  function heldCons(kind) {
    var K = C.CONSUMABLES[kind], col = new T.Color(K && K.color || '#ffffff'), g = new T.Group(), m = new T.MeshLambertMaterial({ color: col, emissive: col, emissiveIntensity: 0.25 });
    var body = new T.Mesh(boxGeo, m), w = K && K.hp > 0 && K.sh === 0 ? 0.16 : 0.14;
    body.scale.set(w, 0.22, w); body.position.set(0, 0.1, 0.15); g.add(body);
    var cap = new T.Mesh(boxGeo, new T.MeshLambertMaterial({ color: 0xf2f2f2 })); cap.scale.set(w * 0.6, 0.06, w * 0.6); cap.position.set(0, 0.25, 0.15); g.add(cap);
    return g;
  }
  function makeFighterView(f) {
    var shirt = new T.MeshLambertMaterial({ color: f.color });
    var v = { group: new T.Group(), shirt: shirt, weapon: null, weaponKey: '' };
    var body = v.body = new T.Group(); v.group.add(body);
    v.legL = limb(0.19, 0.85, 0.22, m(PANTS)); v.legL.position.set(-0.12, 0.85, 0); body.add(v.legL);
    v.legR = limb(0.19, 0.85, 0.22, m(PANTS)); v.legR.position.set(0.12, 0.85, 0); body.add(v.legR);
    var torso = new T.Mesh(boxGeo, shirt); torso.scale.set(0.5, 0.62, 0.3); torso.position.y = 1.16; torso.castShadow = R.gfx.shadows; body.add(torso);
    var head = new T.Mesh(boxGeo, m(SKIN)); head.scale.set(0.27, 0.29, 0.27); head.position.y = 1.62; body.add(head);
    var hair = new T.Mesh(boxGeo, m(f.isPlayer ? 0xff7a2f : HAIR)); hair.scale.set(0.29, 0.1, 0.29); hair.position.y = 1.78; body.add(hair);
    v.armL = limb(0.14, 0.55, 0.14, shirt); v.armL.position.set(-0.33, 1.43, 0); body.add(v.armL);
    v.armR = limb(0.14, 0.55, 0.14, shirt); v.armR.position.set(0.33, 1.43, 0); body.add(v.armR);
    v.holder = new T.Group(); v.holder.position.set(0.17, 1.26, 0.28); body.add(v.holder);
    v.flash = new T.Mesh(new T.PlaneGeometry(0.4, 0.4), new T.MeshBasicMaterial({ color: 0xffd060, transparent: true, opacity: 0.95, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false }));
    v.flash.visible = false; v.holder.add(v.flash);
    var glider = new T.Mesh(new T.ConeGeometry(2.3, 0.7, 10, 1, true), new T.MeshLambertMaterial({ color: f.color, side: T.DoubleSide })); glider.position.set(0, 3.4, 0); glider.visible = false; body.add(glider); v.glider = glider;
    if (f.isPlayer && BR.Progress) applySkin(v, shirt, body, head, hair, torso);
    v.lod = new T.Mesh(boxGeo, shirt); v.lod.scale.set(0.5, 1.7, 0.35); v.lod.position.y = 0.85; v.lod.visible = false; v.group.add(v.lod);
    R.scene.add(v.group);
    return v;
  }
  // Reload animation: k = 0..1 progress. Gun drops and cants, off-hand pulls the magazine, swaps it, slaps it home, gun returns.
  // Shotgun loads shells one at a time (repeated reach-and-push cycles).
  function ease(t) { return t * t * (3 - 2 * t); }
  function reloadPose(v, k, key, aimP) {
    var env = k < 0.12 ? ease(k / 0.12) : k > 0.88 ? ease((1 - k) / 0.12) : 1;        // gun lowered / canted
    var reach, tw = 0;
    if (key === 'shotgun') { var c = (k * 4) % 1; reach = Math.sin(c * Math.PI); tw = c > 0.5 ? (c - 0.5) * 0.3 : 0; if (k > 0.88) reach = 0; }
    else if (key === 'pistol') { reach = k < 0.35 ? ease(k / 0.35) : k < 0.55 ? 1 - ease((k - 0.35) / 0.2) * 0.2 : k < 0.75 ? 0.8 - ease((k - 0.55) / 0.2) * 0.8 : 0; }
    else {
      // 0-.30 hand to mag & pull out (mag drops), .30-.55 hand away/new mag, .55-.80 insert, .80-.9 slap
      reach = k < 0.3 ? ease(k / 0.3) : k < 0.55 ? 1 - ease((k - 0.3) / 0.25) * 0.55 : k < 0.8 ? 0.45 + ease((k - 0.55) / 0.25) * 0.55 : 1 - ease(Math.min(1, (k - 0.8) / 0.1));
      if (k > 0.8 && k < 0.9) tw = Math.sin((k - 0.8) / 0.1 * Math.PI) * 0.12;                 // slap jolt
    }
    v.holder.position.y -= 0.10 * env; v.holder.position.z -= 0.05 * env;
    v.holder.rotation.x += 0.45 * env + tw;
    v.holder.rotation.z = -0.5 * env;
    v.armR.rotation.x += 0.25 * env;
    v.armL.rotation.x = -1.35 + aimP * 0.9 + (0.95 * reach) * env;      // off-hand drops to the magazine well
    v.armL.rotation.z = 0.35 + 0.55 * reach * env;
    v.weapon.rotation.z = 0.06 * Math.sin(k * 40) * env;                  // little rattle while the mag moves
  }
  var _tmp = [0, 0, 0];
  R._updateFighters = function (game, alpha, cam, dt) {
    var fl = game.fighters, camx = cam.x, camz = cam.z;
    var lob = game.state === 'lobby'; R.scene.fog.near = lob ? 1600 : R.fogNear; R.scene.fog.far = lob ? 3000 : R.fogFar;
    if (lob) { for (var hid in R.fighterViews) R.fighterViews[hid].group.visible = false; return; }
    var seen = {};
    for (var i = 0; i < fl.length; i++) {
      var f = fl[i], v = R.fighterViews[f.id];
      if (!v) v = R.fighterViews[f.id] = makeFighterView(f);
      seen[f.id] = true;
      var dead = !f.alive, td = dead ? game.time - f.deathTime : 0;
      var vis = f.state !== 'bus' && !(dead && td > 2.6);
      if (f.isPlayer && cam.curDist < 0.9 && f.alive) vis = false;
      if (!vis) { v.group.visible = false; continue; }
      v.group.visible = true;
      var x = f.px + (f.x - f.px) * alpha, y = f.py + (f.y - f.py) * alpha, z = f.pz + (f.z - f.pz) * alpha;
      v.group.position.set(x, y, z);
      var dx = x - camx, dz = z - camz, d2 = dx * dx + dz * dz;
      if (d2 > 160 * 160) { v.body.visible = false; v.lod.visible = d2 < 420 * 420; v.lod.scale.y = 1.7; continue; }
      v.body.visible = true; v.lod.visible = false;
      v.group.rotation.y = f.yaw;
      var spd = f.speedXZ || Math.sqrt(f.vx * f.vx + f.vz * f.vz);
      var sw = Math.sin(f.moveAnim * 2.2) * Math.min(1, spd / 6) * 0.9;
      var item = f.inv.current(), key = item ? item.wtype : 'pickaxe';
      var hs = f.inv.cur >= 0 ? f.inv.slots[f.inv.cur] : null; if (hs && hs.kind === 'cons') key = 'cons:' + hs.ckind;
      if (v.weaponKey !== key) {
        if (v.weapon) v.holder.remove(v.weapon);
        v.weapon = key.indexOf('cons:') === 0 ? heldCons(key.slice(5)) : Models.weapon(key); v.weapon.scale.setScalar(key === 'pickaxe' ? 1 : 1.1); v.holder.add(v.weapon); v.weaponKey = key;
      }
      var air = f.state === 'freefall', glide = f.state === 'glide', slide = f.sliding, crouch = f.crouching;
      var b = v.body; b.rotation.set(0, 0, 0); b.position.set(0, 0, 0);
      v.legL.rotation.x = sw; v.legR.rotation.x = -sw;
      var aimP = U.clamp(f.input.aimPitch, -1, 1);
      if (dead) {
        var k = Math.min(1, td / 0.45); b.rotation.x = -1.5 * k; b.position.y = 0.2 * k; b.position.z = -0.3 * k;
        v.armL.rotation.x = 0.4; v.armR.rotation.x = 0.4; v.holder.visible = false;
        v.glider.visible = false; continue;
      }
      v.holder.visible = !f.buildMode; v.holder.position.set(0.17, 1.26, 0.28); v.holder.rotation.set(0, 0, 0); v.armL.rotation.z = 0; v.armR.rotation.z = 0; v.weapon.position.set(0, 0, 0); v.weapon.rotation.set(0, 0, 0);
      if (air) {
        b.rotation.x = 1.35 - U.clamp(f.input.fwd, 0, 1) * 0.0; b.position.y = 0.8; v.armL.rotation.set(0, 0, 1.2); v.armR.rotation.set(0, 0, -1.2);
        v.legL.rotation.x = 0.1; v.legR.rotation.x = 0.1; v.holder.visible = false;
      } else if (glide) {
        v.armL.rotation.set(Math.PI, 0, 0.3); v.armR.rotation.set(Math.PI, 0, -0.3); v.legL.rotation.x = 0.3; v.legR.rotation.x = -0.1; v.holder.visible = false;
      } else if (slide) {
        b.rotation.x = -0.9; b.position.y = -0.1; b.position.z = -0.1; v.legL.rotation.x = -1.2; v.legR.rotation.x = -1.2;
        v.armL.rotation.x = -1.2; v.armR.rotation.x = -1.3;
      } else if (item && f.state === 'ground') {
        v.armR.rotation.x = -1.45 + aimP * 0.9; v.armL.rotation.x = -1.35 + aimP * 0.9; v.armL.rotation.z = 0.35;
        v.holder.rotation.x = -aimP * 0.9;
        if (f.reloadT > 0 && f.reloadTotal > 0) reloadPose(v, 1 - f.reloadT / f.reloadTotal, key, aimP);
        if (crouch) { b.position.y = -0.25; v.legL.rotation.x = 0.7; v.legR.rotation.x = -0.4; }
      } else {
        var sw2 = f.swingT > 0 ? Math.sin((0.35 - f.swingT) / 0.35 * 3.14) * -2.3 : 0;
        v.armR.rotation.x = (item ? 0 : -0.5 + sw2) - sw * 0.5; v.armL.rotation.x = sw * 0.7; v.armL.rotation.z = 0;
        v.holder.rotation.x = -0.4;
        if (crouch) { b.position.y = -0.25; }
      }
      if (crouch && !slide && !air) { b.scale.set(1, 0.82, 1); } else b.scale.set(1, 1, 1);
      v.glider.visible = glide;
      var fl2 = R.flashes[f.id];
      v.flash.visible = !!(fl2 && fl2 > 0 && item);
      if (v.flash.visible) { v.flash.position.set(0, 0.03, C.WEAPONS[item.wtype] ? 1.0 : 0.6); v.flash.rotation.z = Math.random() * 3; v.flash.lookAt(R.camera.position); }
    }
    for (var id in R.flashes) { R.flashes[id] -= dt; if (R.flashes[id] <= 0) delete R.flashes[id]; }
  };

  /* ------------------------------------------------------------ loot views */
  function makeLootView(kind, sub, rarity) {
    var g = new T.Group(), main = new T.Group(); g.add(main);
    var beamColor = 0xffffff;
    if (kind === 'weapon') {
      var w = Models.weapon(sub); w.scale.setScalar(1.5); main.add(w); beamColor = C.RARITY[rarity].hex; main.position.y = 0.7;
    } else if (kind === 'ammo') {
      var col = parseInt(C.AMMO[sub].color.slice(1), 16);
      part(main, 0.38, 0.22, 0.26, 0, 0, 0, 0x4a4f3a); part(main, 0.36, 0.06, 0.24, 0, 0.13, 0, col); main.position.y = 0.3; beamColor = col;
    } else if (kind === 'cons') {
      var K = C.CONSUMABLES[sub], cc = parseInt(K.color.slice(1), 16);
      if (sub === 'bandage') { part(main, 0.3, 0.12, 0.3, 0, 0, 0, 0xf2f2f2); part(main, 0.08, 0.14, 0.24, 0, 0, 0, 0xd03030); part(main, 0.24, 0.14, 0.08, 0, 0, 0, 0xd03030); }
      else if (sub === 'medkit') { part(main, 0.44, 0.28, 0.32, 0, 0, 0, 0xf2f2f2); part(main, 0.1, 0.3, 0.26, 0, 0, 0, 0xd03030); part(main, 0.3, 0.3, 0.1, 0, 0, 0, 0xd03030); }
      else if (sub === 'pad') { var pdm = new T.Mesh(new T.CylinderGeometry(0.3, 0.34, 0.08, 14), new T.MeshLambertMaterial({ color: cc, emissive: cc, emissiveIntensity: 0.5 })); main.add(pdm); part(main, 0.12, 0.2, 0.12, 0, 0.12, 0, 0xffffff); }
      else if (sub === 'webs' || sub === 'gauntlet' || sub === 'rig') { var pm0 = new T.Mesh(sub === 'rig' ? new T.BoxGeometry(0.34, 0.44, 0.2) : new T.SphereGeometry(0.2, 10, 8), new T.MeshLambertMaterial({ color: cc, emissive: cc, emissiveIntensity: 0.6 })); main.add(pm0); }
      else if (sub === 'grapple') { part(main, 0.12, 0.12, 0.34, 0, 0, 0, 0x4a4f58); var hk0 = new T.Mesh(new T.TorusGeometry(0.14, 0.035, 6, 12, 4.4), new T.MeshLambertMaterial({ color: cc, emissive: cc, emissiveIntensity: 0.4 })); hk0.position.z = 0.22; main.add(hk0); }
      else { var bl = new T.Mesh(new T.CylinderGeometry(0.1, 0.16, sub === 'big' ? 0.4 : 0.28, 8), new T.MeshLambertMaterial({ color: cc, emissive: cc, emissiveIntensity: 0.4 })); main.add(bl); }
      main.position.y = 0.35; beamColor = cc;
    } else if (kind === 'chest') {
      part(main, 1.1, 0.55, 0.7, 0, 0.28, 0, 0x7a4a1e); part(main, 1.14, 0.1, 0.74, 0, 0.58, 0, 0xe0b040);
      part(main, 0.16, 0.2, 0.06, 0, 0.45, 0.36, 0xe0b040);
      var lid = new T.Group(); lid.position.set(0, 0.55, -0.35); var lm = part(lid, 1.1, 0.22, 0.7, 0, 0.11, 0.35, 0x8a5a2a); main.add(lid); g.userData.lid = lid;
      beamColor = 0xffd34a;
    }
    var beam = new T.Mesh(new T.CylinderGeometry(0.1, 0.1, kind === 'chest' ? 6 : 4, 8, 1, true), new T.MeshBasicMaterial({ color: beamColor, transparent: true, opacity: 0.35, depthWrite: false, fog: false, side: T.DoubleSide }));
    beam.position.y = kind === 'chest' ? 3 : 2; g.add(beam); g.userData.beam = beam;
    if (kind !== 'chest') { var ring = new T.Mesh(new T.RingGeometry(0.35, 0.5, 20), new T.MeshBasicMaterial({ color: beamColor, transparent: true, opacity: 0.55, side: T.DoubleSide, depthWrite: false, fog: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; g.add(ring); }
    g.userData.main = main; g.userData.kind = kind;
    return g;
  }
  /* launch pads + grapple lines */
  R._syncPads = function (game, time) {
    var pads = game.pads || [], i, v;
    R.padViews = R.padViews || {}; R.hookViews = R.hookViews || [];
    var seen = {};
    for (i = 0; i < pads.length; i++) {
      var pd = pads[i], key = 'p' + pd.id; seen[key] = true; v = R.padViews[key];
      if (!v) {
        v = R.padViews[key] = new T.Group();
        var base = new T.Mesh(new T.CylinderGeometry(1.5, 1.6, 0.18, 20), m(0x2d3a35)); base.position.y = 0.09; v.add(base);
        var glow = new T.Mesh(new T.CylinderGeometry(1.2, 1.2, 0.06, 20), new T.MeshBasicMaterial({ color: 0x3ddc97 })); glow.position.y = 0.2; v.add(glow); v.userData.glow = glow;
        var ar = new T.Mesh(new T.ConeGeometry(0.55, 0.7, 4), new T.MeshBasicMaterial({ color: 0xffffff })); ar.position.y = 0.6; v.add(ar); v.userData.ar = ar;
        R.scene.add(v);
      }
      v.position.set(pd.x, pd.y, pd.z);
      v.userData.ar.position.y = 0.55 + (Math.sin(time * 4) * 0.5 + 0.5) * 0.35; v.userData.ar.rotation.y = time * 2;
      v.userData.glow.material.color.setHex(Math.sin(time * 6) > 0 ? 0x3ddc97 : 0x9bffd0);
    }
    for (var k in R.padViews) if (!seen[k]) { R.scene.remove(R.padViews[k]); delete R.padViews[k]; }
    // grapple ropes
    var n = 0, fl = game.fighters;
    for (i = 0; i < fl.length; i++) {
      var f = fl[i]; if (!f.hook || !f.alive) continue;
      var rope = R.hookViews[n]; if (!rope) { rope = R.hookViews[n] = new T.Mesh(boxGeo, new T.MeshBasicMaterial({ color: 0xff7a59 })); R.scene.add(rope); }
      n++;
      var sx = f.x, sy = f.y + 1.3, sz = f.z, dx = f.hook.x - sx, dy = f.hook.y - sy, dz = f.hook.z - sz, len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      rope.visible = true; rope.position.set(sx + dx / 2, sy + dy / 2, sz + dz / 2); rope.scale.set(0.05, 0.05, len);
      rope.lookAt(f.hook.x, f.hook.y, f.hook.z);
    }
    for (; n < R.hookViews.length; n++) R.hookViews[n].visible = false;
  };
  /* build-mode ghost preview: t = Build.target result (or null to hide) */
  R.setGhost = function (t, show) {
    if (!R.ghost) {
      var g = new T.Group();
      var gm = new T.MeshBasicMaterial({ color: 0x66ccff, transparent: true, opacity: 0.4, depthWrite: false });
      var box = new T.Mesh(boxGeo, gm), edge = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1, 1, 1)), new T.LineBasicMaterial({ color: 0xffffff }));
      var ramp = new T.Mesh(boxGeo, gm);
      g.add(box); g.add(edge); g.add(ramp); g.userData = { box: box, edge: edge, ramp: ramp, mat: gm }; g.frustumCulled = false; R.scene.add(g); R.ghost = g;
    }
    var gh = R.ghost, d = gh.userData; gh.visible = !!(show && t);
    if (!gh.visible) return;
    d.mat.color.setHex(t.valid ? 0x66ddff : 0xff5544);
    if (t.kind === 'ramp') {
      d.box.visible = false; d.edge.visible = true; d.ramp.visible = true;
      var len = Math.sqrt(16 + 9), ang = Math.atan2(3, 4);
      d.ramp.scale.set(t.dirx ? len : 4, 0.25, t.dirz ? len : 4);
      d.ramp.position.set(t.x, t.y + 1.5, t.z);
      d.ramp.rotation.set(0, 0, 0);
      if (t.dirx) d.ramp.rotation.z = t.dirx > 0 ? ang : -ang; else d.ramp.rotation.x = t.dirz > 0 ? -ang : ang;
      d.edge.scale.set(4, 3, 4); d.edge.position.set(t.x, t.y + 1.5, t.z);
    } else {
      d.ramp.visible = false; d.box.visible = true; d.edge.visible = true;
      d.box.scale.set(t.sx, t.sy, t.sz); d.box.position.set(t.x, t.y + t.sy / 2, t.z);
      d.edge.scale.set(t.sx, t.sy, t.sz); d.edge.position.set(t.x, t.y + t.sy / 2, t.z);
      d.ramp.rotation.set(0, 0, 0);
    }
  };
  /* edit overlay: 3x3 tiles on the piece being edited. mask bit = tile will be cut. hover = tile under the crosshair */
  R.setEdit = function (piece, mask, hover) {
    if (!R.editG) {
      var grp = new T.Group(), tiles = [], i;
      for (i = 0; i < 9; i++) {
        var m = new T.Mesh(boxGeo, new T.MeshBasicMaterial({ color: 0x66ccff, transparent: true, opacity: 0.25, depthTest: false, depthWrite: false }));
        m.renderOrder = 50; m.frustumCulled = false; grp.add(m); tiles.push(m);
      }
      grp.visible = false; R.scene.add(grp); R.editG = grp; R.editTiles = tiles;
    }
    var G2 = R.editG; G2.visible = !!piece; if (!piece) return;
    var sp = piece.spec, B = BR.Build, tiles = R.editTiles, r, c, i = 0, gap = 0.07;
    for (r = 0; r < 3; r++) for (c = 0; c < 3; c++, i++) {
      var m2 = tiles[i], idx = r * 3 + c, cut = (mask >> idx) & 1, hov = idx === hover, was = (piece.mask >> idx) & 1;
      m2.material.color.setHex(hov ? (cut ? 0xff9a3c : 0xffe14a) : (cut ? 0xff4444 : 0x66ccff));
      m2.material.opacity = hov ? 0.62 : (cut ? 0.5 : (was ? 0.08 : 0.22));
      m2.rotation.set(0, 0, 0);
      if (sp.kind === 'wall') {
        var aX = sp.sx > sp.sz, L = aX ? sp.sx : sp.sz, Th = (aX ? sp.sz : sp.sx) + 0.1, tw = L / 3, th = sp.sy / 3, u = -L / 2 + tw * (c + 0.5);
        m2.position.set(aX ? sp.x + u : sp.x, sp.y + th * (r + 0.5), aX ? sp.z : sp.z + u);
        m2.scale.set(aX ? tw - gap : Th, th - gap, aX ? Th : tw - gap);
      } else if (sp.kind === 'floor') {
        var tw2 = sp.sx / 3, td = sp.sz / 3;
        m2.position.set(sp.x - sp.sx / 2 + tw2 * (c + 0.5), sp.y + sp.sy / 2, sp.z - sp.sz / 2 + td * (r + 0.5));
        m2.scale.set(tw2 - gap, sp.sy + 0.1, td - gap);
      } else {
        var s = (r + 0.5) * B.GRID / 3 - B.GRID / 2, a = (c + 0.5) * B.GRID / 3 - B.GRID / 2, len = Math.sqrt(16 + 9), ang = Math.atan2(3, 4);
        m2.position.set(sp.x + sp.dirx * s - sp.dirz * a, sp.y + 0.75 * (s + 2) + 0.05, sp.z + sp.dirz * s + sp.dirx * a);
        m2.scale.set(sp.dirx ? len / 3 - gap : B.GRID / 3 - gap, 0.16, sp.dirz ? len / 3 - gap : B.GRID / 3 - gap);
        if (sp.dirx) m2.rotation.z = sp.dirx > 0 ? ang : -ang; else m2.rotation.x = sp.dirz > 0 ? -ang : ang;
      }
    }
  };
  R._syncLoot = function (game, cam, time) {
    var loot = game.loot, views = R.lootViews, seen = {};
    var range = R.gfx === C.GFX.low ? 55 : 80;
    loot.near(cam.px, cam.pz, range, function (it) {
      var key = 'i' + it.id, v = views[key];
      seen[key] = true;
      if (!v) {
        v = views[key] = makeLootView(it.kind, it.wtype || it.atype || it.ckind, it.rarity || 0);
        R.scene.add(v); v.userData.t = Math.random() * 6;
      }
      v.position.set(it.x, it.y, it.z);
      v.userData.main.rotation.y = time * 1.6 + v.userData.t;
      v.userData.main.position.y = (it.kind === 'weapon' ? 0.7 : 0.35) + Math.sin(time * 2 + v.userData.t) * 0.06;
    });
    loot.nearChests(cam.px, cam.pz, range + 30, function (c) {
      var key = 'c' + c.id, v = views[key]; seen[key] = true;
      if (!v) { v = views[key] = makeLootView('chest'); v.position.set(c.x, c.y, c.z); v.rotation.y = -c.rot * Math.PI / 2; R.scene.add(v); }
    });
    // opened chests stay visible (lid open) while near
    for (var i = 0; i < loot.chests.length; i++) {
      var c = loot.chests[i]; if (!c.opened) continue;
      var key2 = 'c' + c.id, v2 = views[key2];
      if (v2) { seen[key2] = true; var lid = v2.userData.lid; lid.rotation.x = U.damp(lid.rotation.x, -1.9, 10, 0.016); v2.userData.beam.visible = false; }
    }
    for (var k in views) if (!seen[k]) { R.scene.remove(views[k]); delete views[k]; }
  };

  /* ------------------------------------------------------------ per-frame */

  /* ---------------- season power items: hammer, gauntlet glow, web lines, jetpack (original designs) */
  R.webLines = {};            // fighter id -> [{x,y,z}] anchors, set from events
  var _pwMats = null;
  function pwMats() { return _pwMats || (_pwMats = { steel: new T.MeshLambertMaterial({ color: 0x9aa7b8 }), wood: new T.MeshLambertMaterial({ color: 0x5a3b22 }), glow: new T.MeshBasicMaterial({ color: 0x9fe8ff, fog: false }), green: new T.MeshBasicMaterial({ color: 0x66ff99, fog: false }), violet: new T.MeshBasicMaterial({ color: 0xb9a4ff, fog: false }), cyan: new T.MeshBasicMaterial({ color: 0x57e6ff, fog: false }), web: new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, fog: false }), flame: new T.MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: 0.9, fog: false }) }); }
  function pwView(v) {
    if (v.pw) return v.pw; var M = pwMats(), g = new T.Group();
    var maul = new T.Group(); var head = new T.Mesh(boxGeo, M.steel); head.scale.set(0.36, 0.2, 0.2); head.position.y = 0.38; maul.add(head);
    var h = new T.Mesh(boxGeo, M.wood); h.scale.set(0.06, 0.62, 0.06); h.position.y = 0.05; maul.add(h);
    var spark = new T.Mesh(new T.SphereGeometry(0.1, 8, 6), M.glow); spark.position.y = 0.38; maul.add(spark);
    maul.position.set(0, 0.1, 0.1); maul.rotation.x = 1.1; maul.visible = false; v.holder.add(maul);
    var gaunt = new T.Mesh(new T.SphereGeometry(0.16, 10, 8), M.green); gaunt.position.set(0, 0, 0.1); gaunt.visible = false; v.holder.add(gaunt);
    var gl = new T.Mesh(new T.SphereGeometry(0.1, 8, 6), M.violet); gl.visible = false; v.armL.add(gl); gl.position.y = -0.3; var gr = gl.clone(); v.armR.add(gr); gr.visible = false;
    var pack = new T.Mesh(boxGeo, M.steel); pack.scale.set(0.34, 0.5, 0.16); pack.position.set(0, 1.2, -0.25); pack.visible = false; v.body.add(pack);
    var flame = new T.Mesh(new T.ConeGeometry(0.12, 0.7, 6), M.flame); flame.rotation.x = Math.PI; flame.position.set(0, 0.7, -0.25); flame.visible = false; v.body.add(flame);
    var core = new T.Mesh(new T.BoxGeometry(1, 1, 1), M.cyan); core.scale.set(0.14, 0.14, 0.04); core.position.set(0, 1.2, 0.17); core.visible = false; v.body.add(core);
    var fly = new T.Mesh(boxGeo, M.steel); fly.scale.set(0.5, 0.3, 0.3); fly.visible = false; R.scene.add(fly);
    return (v.pw = { maul: maul, gaunt: gaunt, gl: gl, gr: gr, pack: pack, flame: flame, core: core, fly: fly });
  }
  var _webGeo = null, _webLinesPool = [];
  R.updatePowers = function (game, time) {
    if (!R.fighterViews) return;
    var fl = game.fighters, i, k, M = pwMats();
    for (i = 0; i < fl.length; i++) {
      var f = fl[i], v = R.fighterViews[f.id]; if (!v || !v.group.visible) continue;
      if (!f.power && !f.rig && !(f.hammerT > 0) && !v.pw) continue;
      var p = pwView(v);
      p.maul.visible = f.power === 'maul' && f.alive; p.gaunt.visible = f.power === 'gauntlet' && f.alive;
      p.gl.visible = p.gr.visible = f.power === 'webs' && f.alive;
      p.pack.visible = p.core.visible = !!f.rig; p.flame.visible = !!(f.rig && f.jet);
      if (p.flame.visible) p.flame.scale.y = 0.8 + 0.4 * Math.sin(time * 40);
      if (p.maul.visible) p.maul.children[2].scale.setScalar(1 + 0.3 * Math.sin(time * 18));
      if (f.hammerT > 0) { var k2 = 1 - f.hammerT / (BR.Powers.CFG.hammerFly); p.fly.visible = true; p.fly.position.set(f.x + (1 - k2) * 40, f.y + 1.5 + (1 - k2) * (1 - k2) * 70, f.z - (1 - k2) * 30); p.fly.rotation.set(time * 12, time * 7, 0); } else p.fly.visible = false;
    }
    // web lines (from the event anchors)
    var used = 0;
    for (var id in R.webLines) {
      var ws = R.webLines[id], ff = game.fighters[+id]; if (!ws || !ff || !ff.alive) { delete R.webLines[id]; continue; }
      for (k = 0; k < ws.length; k++) {
        var ln = _webLinesPool[used]; if (!ln) { var gg = new T.BufferGeometry(); gg.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(6), 3)); ln = _webLinesPool[used] = new T.Line(gg, M.web); ln.frustumCulled = false; R.scene.add(ln); }
        var pa = ln.geometry.attributes.position; pa.setXYZ(0, ff.x, ff.y + 1.3, ff.z); pa.setXYZ(1, ws[k].x, ws[k].y, ws[k].z); pa.needsUpdate = true; ln.visible = true; used++;
      }
    }
    for (k = used; k < _webLinesPool.length; k++) _webLinesPool[k].visible = false;
  };
  R.update = function (dt, alpha, cam, game, time) {
    var camera = R.camera;
    camera.position.set(cam.x, cam.y, cam.z);
    camera.lookAt(cam.tx, cam.ty, cam.tz);
    if (Math.abs(camera.fov - cam.fov) > 0.01) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
    R.sky.position.copy(camera.position);
    if (!R.worldBuilt) return;
    R.updateTints(game.world, dt); R.updateCards(game, game.player, time);
    var view = R.gfx.view;
    // chunk culling
    for (var i = 0; i < R.chunks.length; i++) {
      var c = R.chunks[i], dx = c.x - cam.x, dz = c.z - cam.z;
      c.mesh.visible = (Math.sqrt(dx * dx + dz * dz) - c.r) < view + 40;
    }
    // sun shadow follows the camera focus
    if (R.gfx.shadows) {
      var tx = cam.px, ty = cam.py, tz = cam.pz, tex = 2 * R.shadowSize / R.gfx.shadowRes;
      tx = Math.round(tx / tex) * tex; tz = Math.round(tz / tex) * tex;
      R.sun.target.position.set(tx, ty, tz); R.sun.position.set(tx - 60, ty + 110, tz + 45);
    }
    R._updateFighters(game, alpha, cam, dt);
    R.updatePowers(game, time);
    R._syncLoot(game, cam, time);
    R._syncPads(game, time);
    R._updateFx(dt);
    // storm
    var st = game.storm;
    if (st && st.active) {
      R.stormWall.visible = true;
      R.stormWall.position.set(st.cx, 150, st.cz); R.stormWall.scale.set(st.r, 1, st.r);
      R.stormTex.offset.x = (time * 0.05) % 1; R.stormTex.offset.y = 0;
      R.stormTex.repeat.set(Math.max(6, st.r * 0.07), 1);
      var showNext = st.mode === 'wait' || st.mode === 'shrink';
      R.nextRing.visible = showNext; R.nextRing.position.set(st.nx, 150, st.nz); R.nextRing.scale.set(st.nr, 1, st.nr);
    } else { R.stormWall.visible = false; R.nextRing.visible = false; }
    // bus + platform
    var bus = game.bus;
    if (bus && game.state === 'bus') {
      R.bus.visible = true; R.bus.position.set(bus.x, bus.y, bus.z); R.bus.rotation.y = bus.yaw;
    } else if (bus && game.state === 'playing' && bus.s < 1.15) {
      R.bus.visible = true; bus.s += 0; R.bus.position.set(bus.x + bus.dx * (bus.s - 1) * 0, bus.y, bus.z);
    } else R.bus.visible = false;
    var pl = game.world && game.world.col.platform;
    R.platform.visible = !!pl;
    if (pl) R.platform.position.set(pl.x, pl.y, pl.z);
    if (pl) {
      if (R.stageId !== game.stageId) { R.stageId = game.stageId; R.stageFlags = []; R._buildStageProps(game.stageProps || []); }
      if (game.bus) R.stageArrow.rotation.y = game.bus.yaw;
      if (R.stageFire) { var fk = 1 + Math.sin(time * 14) * 0.12 + Math.sin(time * 23) * 0.07; R.stageFire.scale.set(fk, 0.9 + fk * 0.15, fk); R.stageFire2.scale.set(1 / fk, fk, 1 / fk); }
      for (var fi = 0; R.stageFlags && fi < R.stageFlags.length; fi++) { var fg = R.stageFlags[fi]; fg.rotation.y = Math.sin(time * 3 + fg.userData.ph) * 0.25; }
      for (var ci = 0; ci < R.stageClouds.length; ci++) R.stageClouds[ci].position.x += Math.sin(time * 0.2 + ci) * dt * 0.4;
    }
    if (R.water) { R.waterMat.map.offset.set((time * 0.004) % 1, (time * 0.003) % 1); }
  };

  R.draw = function () { R.renderer.render(R.scene, R.camera); };

  /* project a world point to screen pixels; returns null if behind the camera */
  var _pv = null;
  R.project = function (x, y, z) {
    if (!_pv) _pv = new T.Vector3();
    _pv.set(x, y, z).project(R.camera);
    if (_pv.z > 1) return null;
    return { x: (_pv.x * 0.5 + 0.5) * window.innerWidth, y: (-_pv.y * 0.5 + 0.5) * window.innerHeight };
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

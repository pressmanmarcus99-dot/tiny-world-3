/* loot.js - ground items, chests, rolls, pickups. Everything is data; render/loot view reads from here. */
(function (G) {
  'use strict';
  var BR = G.BR, U = BR.U, C = BR.C, Inv = BR.Inventory;

  function Loot(game) {
    this.game = game;
    this.items = [];
    this.chests = [];
    this.cells = {};
    this.nextId = 1;
    this.cell = 16;
  }

  Loot.prototype._key = function (x, z) { return Math.floor(x / this.cell) * 1000 + Math.floor(z / this.cell); };

  Loot.prototype.reset = function () { this.items.length = 0; this.chests.length = 0; this.cells = {}; };

  Loot.prototype.rollRarity = function (tier, bonus) {
    var t = U.clamp((tier || 0) + (bonus || 0), 0, 3);
    return BR.rng.weighted(C.RARITY_WEIGHTS[t]);
  };
  Loot.prototype.rollWeaponType = function () {
    var keys = C.WEAPON_ORDER, w = keys.map(function (k) { return C.WEAPON_WEIGHTS[k]; });
    return keys[BR.rng.weighted(w)];
  };
  Loot.prototype.rollAmmoType = function () {
    return ['light', 'medium', 'shells', 'heavy'][BR.rng.weighted([30, 32, 20, 8])];
  };

  /* spawn helpers --------------------------------------------------- */
  Loot.prototype.add = function (it) {
    it.id = this.nextId++; it.alive = true;
    var k = this._key(it.x, it.z);
    (this.cells[k] || (this.cells[k] = [])).push(it);
    this.items.push(it);
    if (this.log) this.log.adds.push(it);
    return it;
  };
  /* client side: insert an item the server created, keeping the server's id */
  Loot.prototype.addRemote = function (it) {
    it.alive = true;
    var k = this._key(it.x, it.z);
    (this.cells[k] || (this.cells[k] = [])).push(it);
    this.items.push(it);
    return it;
  };
  Loot.prototype.remove = function (it) {
    if (!it.alive) return;
    it.alive = false;
    if (this.log) this.log.dels.push(it.id);
    var arr = this.cells[this._key(it.x, it.z)];
    if (arr) { var i = arr.indexOf(it); if (i >= 0) { arr[i] = arr[arr.length - 1]; arr.pop(); } }
    var j = this.items.indexOf(it);
    if (j >= 0) { this.items[j] = this.items[this.items.length - 1]; this.items.pop(); }
  };
  Loot.prototype.spawnWeapon = function (x, y, z, wtype, rarity, mag) {
    var it = Inv.makeWeapon(wtype, rarity);
    if (mag !== undefined) it.mag = mag;
    it.x = x; it.y = y; it.z = z;
    return this.add(it);
  };
  Loot.prototype.spawnAmmo = function (x, y, z, atype, qty) {
    return this.add({ kind: 'ammo', atype: atype, qty: qty, x: x, y: y, z: z });
  };
  /* quantity for a freshly rolled stack: mobility items are multi-use and come fully charged */
  function rollQty(k, base) { var K = C.CONSUMABLES[k]; return K && K.charges ? K.charges : base; }
  Loot.prototype.spawnCons = function (x, y, z, ckind, qty) {
    return this.add({ kind: 'cons', ckind: ckind, qty: qty || 1, x: x, y: y, z: z });
  };
  Loot.prototype.ammoQty = function (atype) { var r = C.AMMO[atype].pickup; return BR.rng.int(r[0], r[1]); };

  /* fill the island with chests + floor loot for a new match */
  Loot.prototype.populate = function (world) {
    var rng = BR.rng, i;
    this.reset();
    var cs = world.chestSpots;
    for (i = 0; i < cs.length; i++) {
      var s = cs[i];
      this.chests.push({ id: this.nextId++, x: s.x, y: s.y, z: s.z, rot: s.rot || 0, tier: s.tier, building: s.building, floor: s.floor || 0, opened: false, openT: 0, claim: 0 });
    }
    var fs = world.floorSpots, kinds = Object.keys(C.FLOOR_KIND_WEIGHTS), kw = kinds.map(function (k) { return C.FLOOR_KIND_WEIGHTS[k]; });
    for (i = 0; i < fs.length; i++) {
      var f = fs[i], k = kinds[rng.weighted(kw)];
      if (rng.chance(0.2)) continue;
      var x = f.x + rng.range(-0.4, 0.4), z = f.z + rng.range(-0.4, 0.4);
      var it;
      if (k === 'weapon') it = this.spawnWeapon(x, f.y, z, this.rollWeaponType(), this.rollRarity(f.tier, 0));
      else if (k === 'ammo') { var at = this.rollAmmoType(); it = this.spawnAmmo(x, f.y, z, at, this.ammoQty(at)); }
      else it = this.spawnCons(x, f.y, z, k, rollQty(k, k === 'bandage' ? rng.int(2, 5) : (k === 'mini' ? rng.int(1, 3) : 1)));
      if (f.building) { it.bld = f.building; it.floor = f.floor || 0; }
    }
  };

  Loot.prototype.openChest = function (ch, by) {
    if (ch.opened) return false;
    ch.opened = true;
    var rng = BR.rng, ang = ch.rot * Math.PI / 2;
    // spawn in a small fan in front of the chest
    var self = this;
    function spot(n) {
      var a = ang + (n - 1) * 0.9 + Math.PI / 2;
      return [ch.x + Math.cos(a) * 1.5, ch.z + Math.sin(a) * 1.5];
    }
    var wt = this.rollWeaponType(), p = spot(0);
    var y = ch.y;
    this.spawnWeapon(p[0], y, p[1], wt, this.rollRarity(ch.tier, C.CHEST_RARITY_BONUS));
    var at = C.WEAPONS[wt].ammo; p = spot(1);
    this.spawnAmmo(p[0], y, p[1], at, this.ammoQty(at) + 6);
    p = spot(2);
    var pr = rng.f();
    if (pr < 0.01) { this.spawnCons(ch.x, y, ch.z, 'gauntlet', C.CONSUMABLES.gauntlet.charges); this.game.events.push({ type: 'rareDrop', x: ch.x, y: y, z: ch.z, what: 'gauntlet' }); }
    else if (pr < 0.02) { this.spawnCons(ch.x, y, ch.z, 'rig', 1); this.game.events.push({ type: 'rareDrop', x: ch.x, y: y, z: ch.z, what: 'rig' }); }
    if (rng.chance(0.6)) {
      var ck = ['bandage', 'mini', 'mini', 'medkit', 'big', 'dash', 'moon', 'pad', 'grapple', 'webs'][rng.int(0, 9)];
      this.spawnCons(p[0], y, p[1], ck, rollQty(ck, ck === 'bandage' ? 3 : 1));
    } else if (rng.chance(0.5)) {
      var wt2 = this.rollWeaponType(); this.spawnWeapon(p[0], y, p[1], wt2, this.rollRarity(ch.tier, 0));
    } else { var at2 = this.rollAmmoType(); this.spawnAmmo(p[0], y, p[1], at2, this.ammoQty(at2)); }
    if (ch.building) {
      for (var q = this.items.length - 1; q >= Math.max(0, this.items.length - 3); q--) { this.items[q].bld = ch.building; this.items[q].floor = ch.floor; }
    }
    this.game.events.push({ type: 'chestOpen', x: ch.x, y: ch.y, z: ch.z, id: ch.id, by: by ? by.id : -1 });
    return true;
  };

  Loot.prototype.minorDrop = function (x, y, z) {
    var rng = BR.rng, r = rng.f();
    if (r < 0.45) { var at = this.rollAmmoType(); this.spawnAmmo(x, y, z, at, Math.ceil(this.ammoQty(at) * 0.6)); }
    else if (r < 0.7) this.spawnCons(x, y, z, rng.pick(['bandage', 'mini', 'bandage', 'dash', 'pad']), 1);   // small floor/crate roll: a partial charge top-up is fine
    else if (r < 0.78) this.spawnWeapon(x, y, z, this.rollWeaponType(), this.rollRarity(0, 0));
  };

  /* eliminated fighters drop weapons + ammo + consumables */
  Loot.prototype.dropFrom = function (f) {
    var rng = BR.rng, inv = f.inv, i, a = rng.f() * U.TAU, n = 0;
    function p() { a += 1.2; n++; return [f.x + Math.cos(a) * 0.9, f.z + Math.sin(a) * 0.9]; }
    var y = f.floorY !== undefined && f.floorY > -50 ? f.floorY : f.y;
    for (i = 0; i < inv.slots.length; i++) if (inv.slots[i] && inv.slots[i].kind === 'weapon') { var q = p(); this.spawnWeapon(q[0], y, q[1], inv.slots[i].wtype, inv.slots[i].rarity, inv.slots[i].mag); inv.slots[i] = null; }
    for (var t in inv.ammo) if (inv.ammo[t] >= 8) { q = p(); this.spawnAmmo(q[0], y, q[1], t, inv.ammo[t]); inv.ammo[t] = 0; }
    for (var c in inv.cons) if (inv.cons[c] > 0) { q = p(); this.spawnCons(q[0], y, q[1], c, inv.cons[c]); inv.cons[c] = 0; }
    for (i = 0; i < inv.slots.length; i++) inv.slots[i] = null;
  };

  /* queries ------------------------------------------------------------ */
  Loot.prototype.near = function (x, z, r, cb) {
    var cs = this.cell, i0 = Math.floor((x - r) / cs), i1 = Math.floor((x + r) / cs), j0 = Math.floor((z - r) / cs), j1 = Math.floor((z + r) / cs);
    var r2 = r * r;
    for (var j = j0; j <= j1; j++) for (var i = i0; i <= i1; i++) {
      var arr = this.cells[i * 1000 + j];
      if (!arr) continue;
      for (var k = arr.length - 1; k >= 0; k--) {
        var it = arr[k], dx = it.x - x, dz = it.z - z;
        if (dx * dx + dz * dz <= r2) cb(it);
      }
    }
  };
  Loot.prototype.nearChests = function (x, z, r, cb) {
    var r2 = r * r;
    for (var i = 0; i < this.chests.length; i++) {
      var c = this.chests[i];
      if (c.opened) continue;
      var dx = c.x - x, dz = c.z - z;
      if (dx * dx + dz * dz <= r2) cb(c);
    }
  };

  /* apply an item to a fighter. Weapons need explicit pickup. Returns true when consumed. */
  Loot.prototype.pickupAuto = function (f, it) {
    var inv = f.inv, took = 0;
    if (it.kind === 'ammo') {
      took = inv.addAmmo(it.atype, it.qty);
      if (took <= 0) return false;
      it.qty -= took;
      if (this.log && it.qty > 0) this.log.qty.push([it.id, it.qty]);
      if (it.qty <= 0) this.remove(it);
      f.pickupFlash = 'ammo';
      return true;
    }
    if (it.kind === 'cons') {
      if (f.ai && C.CONSUMABLES[it.ckind].mob) return false;       // bots ignore mobility items
      took = inv.addCons(it.ckind, it.qty);
      if (took <= 0) return false;
      it.qty -= took;
      if (this.log && it.qty > 0) this.log.qty.push([it.id, it.qty]);
      if (it.qty <= 0) this.remove(it);
      f.pickupFlash = 'cons';
      return true;
    }
    return false;
  };
  Loot.prototype.pickupWeapon = function (f, it) {
    if (!it.alive) return false;
    if (f.inv.firstEmpty() < 0 && f.inv.worstSlot() < 0) return false;     // all slots hold utility stacks
    var res = f.inv.addWeapon({ kind: 'weapon', wtype: it.wtype, rarity: it.rarity, mag: it.mag }, !!f.ai);
    this.remove(it);
    if (res.dropped) {
      var d = res.dropped, a = BR.rng.f() * U.TAU;
      this.spawnWeapon(f.x + Math.cos(a) * 1.1, f.floorY !== undefined ? f.floorY : f.y, f.z + Math.sin(a) * 1.1, d.wtype, d.rarity, d.mag);
    }
    if (f.inv.cur === res.slot) f.onEquip();
    f.pickupFlash = 'weapon';
    this.game.events.push({ type: 'pickup', id: f.id, wtype: it.wtype, rarity: it.rarity });
    return true;
  };

  /* every tick: auto pickups for a fighter (ammo, consumables) */
  Loot.prototype.autoPickup = function (f) {
    var self = this, list = null;
    this.near(f.x, f.z, 2.0, function (it) {
      if (it.kind === 'weapon') return;
      if (it.holdT && self.game.time < it.holdT) return;
      if (Math.abs(it.y - f.y) > 2.2) return;
      (list || (list = [])).push(it);
    });
    if (list) for (var i = 0; i < list.length; i++) if (self.pickupAuto(f, list[i])) { if (f.isPlayer) self.game.events.push({ type: 'autoPickup', id: f.id, kind: list[i].kind }); }
  };

  BR.Loot = Loot;
})(typeof globalThis !== 'undefined' ? globalThis : window);

/* inventory.js - 5 weapon slots, ammo reserves (not slotted), consumables */
(function (G) {
  'use strict';
  var BR = G.BR, C = BR.C;

  var NS = 9;                      // shared slots: weapons AND consumable/utility stacks
  function Inventory() {
    this.slots = [null, null, null, null, null, null, null, null, null];   // weapon item | {kind:'cons', ckind}
    this.cur = -1;                 // -1 = pickaxe
    this.ammo = { light: 0, medium: 0, heavy: 0, shells: 0 };
    this.cons = { bandage: 0, medkit: 0, mini: 0, big: 0, dash: 0, moon: 0, pad: 0, grapple: 0, webs: 0, gauntlet: 0, rig: 0 };   // stack counts; each non-empty stack occupies one slot
  }
  Inventory.SLOTS = NS;

  Inventory.magSize = function (item) {
    return Math.round(C.WEAPONS[item.wtype].mag * C.RARITY[item.rarity].mag);
  };
  Inventory.makeWeapon = function (wtype, rarity) {
    var it = { kind: 'weapon', wtype: wtype, rarity: rarity };
    it.mag = Inventory.magSize(it);
    return it;
  };
  Inventory.damage = function (item) { return C.WEAPONS[item.wtype].dmg * C.RARITY[item.rarity].dmg; };
  Inventory.score = function (item) { return C.WEAPONS[item.wtype].score * (1 + item.rarity * 0.16); };
  Inventory.itemName = function (item) { return C.RARITY[item.rarity].name + ' ' + C.WEAPONS[item.wtype].name; };

  Inventory.prototype.firstEmpty = function () {
    for (var i = 0; i < NS; i++) if (!this.slots[i]) return i;
    return -1;
  };
  Inventory.isWeapon = function (it) { return !!it && it.kind === 'weapon'; };
  Inventory.prototype.count = function () { var n = 0; for (var i = 0; i < NS; i++) if (Inventory.isWeapon(this.slots[i])) n++; return n; };
  Inventory.prototype.hasType = function (t) { for (var i = 0; i < NS; i++) if (Inventory.isWeapon(this.slots[i]) && this.slots[i].wtype === t) return true; return false; };
  Inventory.prototype.worstSlot = function () {
    var w = -1, ws = 1e9;
    for (var i = 0; i < NS; i++) { var it = this.slots[i]; if (!Inventory.isWeapon(it)) continue; var s = Inventory.score(it); if (s < ws) { ws = s; w = i; } }
    return w;
  };
  Inventory.prototype.current = function () { var it = this.cur >= 0 ? this.slots[this.cur] : null; return Inventory.isWeapon(it) ? it : null; };
  Inventory.prototype.slotOf = function (ckind) { for (var i = 0; i < NS; i++) { var it = this.slots[i]; if (it && it.kind === 'cons' && it.ckind === ckind) return i; } return -1; };
  /* drop empty stacks out of their slots (call after anything decrements inv.cons) */
  Inventory.prototype.normalize = function () {
    for (var i = 0; i < NS; i++) { var it = this.slots[i]; if (it && it.kind === 'cons' && this.cons[it.ckind] <= 0) { this.slots[i] = null; if (this.cur === i) this.cur = -1; } }
  };
  Inventory.prototype.canTakeCons = function (kind) {
    return this.cons[kind] < C.CONSUMABLES[kind].stack && (this.cons[kind] > 0 || this.firstEmpty() >= 0);
  };
  /* swap two slots (drag & drop in the inventory screen); keeps the equipped item selected */
  Inventory.prototype.swap = function (a, b) {
    if (a === b || a < 0 || b < 0 || a >= NS || b >= NS) return;
    var t = this.slots[a]; this.slots[a] = this.slots[b]; this.slots[b] = t;
    if (this.cur === a) this.cur = b; else if (this.cur === b) this.cur = a;
  };

  /* add weapon: fills an empty slot, otherwise replaces the held weapon (or the worst slot). Returns {slot, dropped}. */
  Inventory.prototype.addWeapon = function (item, preferWorst) {
    var e = this.firstEmpty(), dropped = null, slot = e;
    if (e < 0) {
      slot = (Inventory.isWeapon(this.slots[this.cur]) && !preferWorst) ? this.cur : this.worstSlot();
      if (slot < 0) return { slot: -1, dropped: null, full: true };
      dropped = this.slots[slot];
    }
    this.slots[slot] = item;
    if (this.cur < 0 || (e < 0 && slot === this.cur)) this.cur = slot;
    return { slot: slot, dropped: dropped };
  };
  Inventory.prototype.removeSlot = function (i) {
    var it = this.slots[i]; this.slots[i] = null;
    if (this.cur === i) this.cur = -1;
    return it;
  };
  Inventory.prototype.addAmmo = function (type, n) {
    var cap = C.AMMO[type].cap, room = cap - this.ammo[type], take = Math.max(0, Math.min(room, n));
    this.ammo[type] += take;
    return take;
  };
  Inventory.prototype.addCons = function (kind, n) {
    var cap = C.CONSUMABLES[kind].stack, take = Math.max(0, Math.min(cap - this.cons[kind], n));
    if (take > 0 && this.cons[kind] === 0) {
      var e = this.firstEmpty(); if (e < 0) return 0;          // no free slot for a new stack
      this.slots[e] = { kind: 'cons', ckind: kind };
    }
    this.cons[kind] += take;
    return take;
  };

  BR.Inventory = Inventory;
})(typeof globalThis !== 'undefined' ? globalThis : window);

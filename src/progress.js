/* progress.js - season progression: XP, levels, the battle pass, quests, fake-bucks and the skin locker.
   Everything here is an in-game, free currency system: "fake-bucks" are earned by winning, by quests and by pass tiers.
   There is no real-money anything. State lives in localStorage (when available) so it survives reloads. */
(function (G) {
  'use strict';
  var BR = G.BR, U = BR.U;
  var KEY = 'br_prog1';

  var SEASON = { id: 1, name: 'TITAN RISING', tiers: 40, xpPerTier: 600, passCost: 950 };

  /* ---- original hero skins (colours are applied to the blocky fighter model in render.js) */
  var SKINS = {
    scout:   { name: 'Scout',          rarity: 'common',    body: 0, accent: 0 },
    ranger:  { name: 'Ranger',         rarity: 'common',    body: 0x3f7d4e, accent: 0x2a5535 },
    ember:   { name: 'Ember',          rarity: 'uncommon',  body: 0xd9692a, accent: 0x7a2f12 },
    tempest: { name: 'Tempest Warden', rarity: 'legendary', body: 0x3a5ea8, accent: 0xc9d4e6, hair: 0xf2d27a, cape: 0x1f6f78, kit: 'warden' },
    weaver:  { name: 'Weaver',         rarity: 'epic',      body: 0x17171f, accent: 0x7a3cff, hair: 0x17171f, kit: 'weaver' },
    aegis:   { name: 'Aegis Pilot',    rarity: 'legendary', body: 0xdfe6ee, accent: 0x2a5db0, glow: 0x57e6ff, kit: 'aegis' },
    vexar:   { name: 'Lord Vexar',     rarity: 'legendary', body: 0x3b4a40, accent: 0x9aa5ad, cape: 0x16382a, kit: 'vexar' }
  };
  var SKIN_PRICE = { ember: 600, ranger: 300, tempest: 1800, weaver: 1500, aegis: 1800, vexar: 1800 };

  /* ---- battle pass rewards. free track: fake-bucks/xp. premium track: skins + more fake-bucks. */
  function buildTrack() {
    var t = [], i;
    for (i = 1; i <= SEASON.tiers; i++) {
      var free = null, prem = null;
      if (i % 5 === 0) free = { fb: 50 };
      else if (i % 5 === 3) free = { xp: 150 };
      if (i % 2 === 0) prem = { fb: 25 + (i % 10 === 0 ? 75 : 0) }; else prem = { xp: 120 };
      t.push({ tier: i, free: free, prem: prem });
    }
    t[0].prem = { skin: 'tempest' }; t[11].prem = { skin: 'weaver' }; t[24].prem = { skin: 'aegis' }; t[39].prem = { skin: 'vexar' };
    t[7].free = { skin: 'ranger' }; t[19].free = { skin: 'ember' };
    return t;
  }
  var TRACK = buildTrack();

  /* ---- quests */
  var QUEST_POOL = [
    { id: 'kill3',   type: 'kills',   goal: 3,   xp: 800,  fb: 20, text: 'Eliminate 3 opponents' },
    { id: 'kill1w',  type: 'kills',   goal: 1,   xp: 500,  fb: 10, text: 'Get an elimination' },
    { id: 'win1',    type: 'wins',    goal: 1,   xp: 1500, fb: 60, text: 'Win a match' },
    { id: 'top10',   type: 'top10',   goal: 2,   xp: 700,  fb: 15, text: 'Finish in the top 10 twice' },
    { id: 'chest8',  type: 'chests',  goal: 8,   xp: 700,  fb: 15, text: 'Open 8 chests' },
    { id: 'build60', type: 'builds',  goal: 60,  xp: 600,  fb: 10, text: 'Build 60 pieces' },
    { id: 'harv300', type: 'harvest', goal: 300, xp: 600,  fb: 10, text: 'Harvest 300 materials' },
    { id: 'play3',   type: 'matches', goal: 3,   xp: 600,  fb: 10, text: 'Play 3 matches' },
    { id: 'surv10',  type: 'minutes', goal: 10,  xp: 600,  fb: 10, text: 'Survive 10 minutes in matches' },
    { id: 'dmg1000', type: 'damage',  goal: 1000, xp: 700, fb: 15, text: 'Deal 1000 damage' },
    { id: 'reboot2', type: 'reboots', goal: 2,   xp: 900,  fb: 25, text: 'Reboot 2 teammates' },
    { id: 'edit10',  type: 'edits',   goal: 10,  xp: 500,  fb: 10, text: 'Edit 10 building pieces' },
    { id: 'hammer',  type: 'worthy',  goal: 1,   xp: 1200, fb: 40, text: 'Become Worthy (3 wins in a row)' },
    { id: 'web',     type: 'webs',    goal: 25,  xp: 700,  fb: 15, text: 'Use web gloves 25 times' }
  ];

  var S = BR.Progress = { SEASON: SEASON, SKINS: SKINS, SKIN_PRICE: SKIN_PRICE, TRACK: TRACK, POOL: QUEST_POOL, loaded: false };
  S.state = null;
  /* Console mode (?console=1, the game running on a console inside the town game): no Fake-Bucks are earned by playing.
     The balance lives in the host game: it is sent in by postMessage and every spend is reported back. */
  S.consoleMode = !!(G.location && /[?&]console=1/.test(G.location.search || ''));
  S.hostFb = 0;
  function tellHost() { if (!S.consoleMode || !G.parent || G.parent === G) return; try { G.parent.postMessage({ type: 'br-fb', fb: S.state ? S.state.fb : 0 }, '*'); } catch (e) { } }
  S.setHostFb = function (n) { S.hostFb = Math.max(0, Math.floor(Number(n) || 0)); if (S.loaded) S.state.fb = S.hostFb; };

  function fresh() { return { xp: 0, fb: 0, premium: false, claimed: {}, owned: { scout: 1 }, skin: 'scout', quests: [], questDay: '', questWeek: '', done: 0, lifetime: { wins: 0, kills: 0, matches: 0 } }; }

  function dayKey(d) { d = d || new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function weekKey(d) { d = d || new Date(); var j = new Date(d.getFullYear(), 0, 1); return d.getFullYear() + 'w' + Math.floor(((d - j) / 864e5 + j.getDay()) / 7); }

  S.load = function () {
    if (S.loaded) return S.state; S.loaded = true; S.state = fresh();
    try {
      var raw = G.localStorage && G.localStorage.getItem(KEY);
      if (raw) { var o = JSON.parse(raw), f = fresh(), k; for (k in f) if (o[k] !== undefined) f[k] = o[k]; if (!f.owned.scout) f.owned.scout = 1; S.state = f; }
    } catch (e) { }
    if (S.consoleMode) S.state.fb = S.hostFb;
    S.rollQuests();
    return S.state;
  };
  S.save = function () { if (S.consoleMode && S.state) { tellHost(); } try { if (G.localStorage) G.localStorage.setItem(KEY, JSON.stringify(S.state)); } catch (e) { } };
  S.reset = function () { S.state = fresh(); S.loaded = true; S.rollQuests(); };

  /* daily quests: 3 a day (each worth less); weekly quests: 2 a week (bigger) */
  function pick(n, seed, bigger) {
    var pool = QUEST_POOL.slice(), out = [], s = seed >>> 0 || 1;
    function rnd() { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }
    while (out.length < n && pool.length) {
      var q = pool.splice(Math.floor(rnd() * pool.length), 1)[0];
      out.push({ id: q.id, type: q.type, goal: bigger ? Math.ceil(q.goal * 3) : q.goal, xp: bigger ? q.xp * 3 : q.xp, fb: bigger ? q.fb * 3 : q.fb, text: bigger ? q.text.replace(/\d+/, function (m) { return String(m * 3); }) : q.text, kind: bigger ? 'weekly' : 'daily', prog: 0, claimed: false });
    }
    return out;
  }
  function hash(str) { var h = 7; for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0; return h; }
  S.rollQuests = function () {
    var st = S.state, dk = dayKey(), wk = weekKey(), changed = false;
    if (st.questDay !== dk) { st.quests = st.quests.filter(function (q) { return q.kind === 'weekly'; }).concat(pick(3, hash(dk), false)); st.questDay = dk; changed = true; }
    if (st.questWeek !== wk) { st.quests = st.quests.filter(function (q) { return q.kind === 'daily'; }).concat(pick(2, hash(wk + 'x'), true)); st.questWeek = wk; changed = true; }
    if (changed) S.save();
  };

  /* ---- levels / tiers */
  S.tier = function () { var st = S.load(); return Math.min(SEASON.tiers, Math.floor(st.xp / SEASON.xpPerTier) + 1 - (st.xp >= SEASON.tiers * SEASON.xpPerTier ? 0 : 0)); };
  S.level = function () { var st = S.load(); return Math.min(SEASON.tiers, Math.floor(st.xp / SEASON.xpPerTier)); };    // tiers fully earned
  S.levelFrac = function () { var st = S.load(); if (S.level() >= SEASON.tiers) return 1; return (st.xp % SEASON.xpPerTier) / SEASON.xpPerTier; };
  S.addXp = function (n) { var st = S.load(), before = S.level(); st.xp += Math.max(0, Math.round(n)); return S.level() - before; };

  /* ---- fake-bucks, skins */
  S.addFb = function (n) { if (S.consoleMode) return; S.load().fb += Math.max(0, Math.round(n)); };
  S.buyPass = function () { var st = S.load(); if (st.premium) return 'owned'; if (st.fb < SEASON.passCost) return 'poor'; st.fb -= SEASON.passCost; st.premium = true; S.save(); return 'ok'; };
  S.buySkin = function (id) {
    var st = S.load(), price = SKIN_PRICE[id]; if (!SKINS[id]) return 'nope'; if (st.owned[id]) return 'owned';
    if (!price) return 'locked'; if (st.fb < price) return 'poor'; st.fb -= price; st.owned[id] = 1; S.save(); return 'ok';
  };
  S.equip = function (id) { var st = S.load(); if (!st.owned[id]) return false; st.skin = id; S.save(); return true; };
  S.skin = function () { var st = S.load(); return SKINS[st.skin] ? st.skin : 'scout'; };

  /* ---- tiers: claim a reward (free track always, premium track with the pass) */
  S.claimable = function (tier, track) {
    var st = S.load(), r = TRACK[tier - 1]; if (!r || !r[track]) return false;
    if (tier > S.level()) return false; if (track === 'prem' && !st.premium) return false;
    return !st.claimed[track + tier];
  };
  S.claim = function (tier, track) {
    if (!S.claimable(tier, track)) return null;
    var st = S.state, r = TRACK[tier - 1][track];
    st.claimed[track + tier] = 1;
    if (r.fb && !S.consoleMode) st.fb += r.fb; if (r.xp) st.xp += r.xp; if (r.skin) st.owned[r.skin] = 1;
    S.save(); return r;
  };
  S.claimAll = function () { var n = 0, t, tr; for (t = 1; t <= SEASON.tiers; t++) for (tr in { free: 1, prem: 1 }) if (S.claim(t, tr)) n++; return n; };

  /* ---- quest progress */
  S.event = function (type, n) {
    var st = S.load(), i, q; n = n === undefined ? 1 : n;
    for (i = 0; i < st.quests.length; i++) { q = st.quests[i]; if (q.type === type && !q.claimed && q.prog < q.goal) q.prog = Math.min(q.goal, q.prog + n); }
  };
  S.claimQuest = function (i) {
    var st = S.load(), q = st.quests[i]; if (!q || q.claimed || q.prog < q.goal) return false;
    q.claimed = true; st.xp += q.xp; if (!S.consoleMode) st.fb += q.fb; st.done++; S.save(); return true;
  };

  /* ---- the end of a match. stats: { win, place, kills, minutes, chests, builds, harvest, damage, reboots, edits, webs, teamSize } */
  S.endMatch = function (st0) {
    var st = S.load(), lines = [], xp = 0, fb = 0, place = st0.place || 30, pl;
    function add(label, n) { if (n > 0) { lines.push({ label: label, xp: Math.round(n) }); xp += Math.round(n); } }
    add('Survival time', (st0.minutes || 0) * 60);
    add('Eliminations x' + (st0.kills || 0), (st0.kills || 0) * 150);
    add('Chests opened x' + (st0.chests || 0), (st0.chests || 0) * 25);
    add('Pieces built x' + (st0.builds || 0), (st0.builds || 0) * 3);
    add('Materials harvested', (st0.harvest || 0) * 0.5);
    add('Damage dealt', (st0.damage || 0) * 0.5);
    add('Teammates rebooted x' + (st0.reboots || 0), (st0.reboots || 0) * 200);
    var tops = st0.teamSize > 1 ? 4 : 5;
    if (st0.win) { add('Victory Royale', 1000); fb += 200; } else if (place <= tops) { add('Top ' + tops, 400); fb += 40; } else if (place <= 10) { add('Top 10', 200); fb += 20; } else if (place <= 20) { add('Top 20', 100); fb += 8; }
    st.lifetime.matches++; st.lifetime.kills += st0.kills || 0; if (st0.win) st.lifetime.wins++;
    S.event('matches', 1); S.event('kills', st0.kills || 0); S.event('chests', st0.chests || 0); S.event('builds', st0.builds || 0); S.event('harvest', st0.harvest || 0);
    S.event('minutes', Math.floor(st0.minutes || 0)); S.event('damage', st0.damage || 0); S.event('reboots', st0.reboots || 0); S.event('edits', st0.edits || 0); S.event('webs', st0.webs || 0);
    if (st0.win) S.event('wins', 1); if (place <= 10) S.event('top10', 1);
    if (st0.worthy) S.event('worthy', 1);
    if (S.consoleMode) fb = 0;
    var before = S.level(); S.addXp(xp); S.addFb(fb); S.save();
    return { lines: lines, xp: xp, fb: fb, tiersGained: S.level() - before };
  };
  /* progress made through the pass "unlocks" an extra weekly-style quest when worthy is reached */
  S.markWorthy = function () { S.event('worthy', 1); S.save(); };
})(typeof globalThis !== 'undefined' ? globalThis : window);

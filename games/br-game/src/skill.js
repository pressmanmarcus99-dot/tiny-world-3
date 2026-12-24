/* skill.js - the hidden bot-difficulty rating.
   Every player has a private rating 0..1 that rises as they win and eases off when they keep losing. Bots in that player's
   lobbies are generated from it (aim, reaction, strategy, building, editing). It is never shown in the UI.
   In multiplayer the lobby uses the average of everyone in the room. Stored in localStorage (when available). */
(function (G) {
  'use strict';
  var BR = G.BR, U = BR.U;
  var KEY = 'br_bd1';
  var S = BR.Skill = { rating: 0.25, wins: 0, played: 0, streak: 0, loaded: false };

  S.load = function () {
    if (S.loaded) return S; S.loaded = true;
    try {
      var raw = G.localStorage && G.localStorage.getItem(KEY);
      if (raw) { var o = JSON.parse(raw); if (typeof o.rating === 'number') { S.rating = U.clamp(o.rating, 0, 1); S.wins = o.wins | 0; S.played = o.played | 0; S.streak = o.streak | 0; } }
    } catch (e) { }
    return S;
  };
  S.save = function () { try { if (G.localStorage) G.localStorage.setItem(KEY, JSON.stringify({ rating: S.rating, wins: S.wins, played: S.played, streak: S.streak })); } catch (e) { } };
  S.get = function () { S.load(); return S.rating; };
  S.getStreak = function () { S.load(); return S.streak; };

  /* result: { win, place, kills } from the end of a match. Wins are what move the needle. */
  S.update = function (rating, result) {
    var r = rating, win = !!(result && result.win), place = (result && result.place) || 30, kills = (result && result.kills) || 0;
    if (win) r += 0.12 + 0.04 * Math.min(3, S.streak);
    else if (place <= 5) r += 0.025;
    else if (place > 20) r -= 0.02;
    else r -= 0.008;
    r += Math.min(4, kills) * 0.004;
    return U.clamp(r, 0, 1);
  };
  S.record = function (result) {
    S.load();
    var win = !!(result && result.win);
    S.rating = S.update(S.rating, result);
    S.played++; if (win) { S.wins++; S.streak++; } else S.streak = 0;
    S.save();
    return S.rating;
  };
  /* difficulty for a room: average of the humans' ratings (garbage in -> clamped) */
  S.forLobby = function (list) {
    var n = 0, sum = 0;
    for (var i = 0; i < list.length; i++) { var v = +list[i]; if (isFinite(v)) { sum += U.clamp(v, 0, 1); n++; } }
    return n ? sum / n : 0.25;
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

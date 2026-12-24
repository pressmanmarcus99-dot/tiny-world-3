/* audio.js - tiny synthesised sound effects (no audio files needed) */
(function (G) {
  'use strict';
  var BR = G.BR;
  var A = BR.Audio = { ctx: null, master: null, volume: 0.6, noiseBuf: null, ok: false, lastStep: 0 };

  A.init = function () {
    if (A.ctx) { if (A.ctx.state === 'suspended') A.ctx.resume(); return; }
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      A.ctx = new AC();
      A.master = A.ctx.createGain(); A.master.gain.value = A.volume; A.master.connect(A.ctx.destination);
      var n = A.ctx.sampleRate * 0.6, buf = A.ctx.createBuffer(1, n, A.ctx.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      A.noiseBuf = buf; A.ok = true;
    } catch (e) { A.ok = false; }
  };
  A.setVolume = function (v) { A.volume = v; if (A.master) A.master.gain.value = v; };

  function out(gain, pan) {
    var g = A.ctx.createGain(); g.gain.value = gain;
    if (A.ctx.createStereoPanner && pan) { var p = A.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(A.master); }
    else g.connect(A.master);
    return g;
  }
  function noise(dur, f0, f1, gain, pan, type) {
    if (!A.ok) return;
    var t = A.ctx.currentTime, s = A.ctx.createBufferSource(); s.buffer = A.noiseBuf;
    var flt = A.ctx.createBiquadFilter(); flt.type = type || 'lowpass';
    flt.frequency.setValueAtTime(f0, t); flt.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    var g = out(gain, pan); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(flt); flt.connect(g); s.start(t, Math.random() * 0.2); s.stop(t + dur + 0.02);
  }
  function tone(freq, dur, gain, type, f1, pan) {
    if (!A.ok) return;
    var t = A.ctx.currentTime, o = A.ctx.createOscillator(); o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    var g = out(gain, pan); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); o.start(t); o.stop(t + dur + 0.02);
  }

  /* dist in metres, rel = angle of source relative to listener facing (radians, for panning) */
  A.shot = function (wtype, dist, rel, own) {
    if (!A.ok) return;
    var att = own ? 1 : 1 / (1 + dist / 28);
    if (dist > 260 && !own) return;
    var pan = own ? 0 : Math.sin(rel || 0) * 0.8;
    var big = wtype === 'shotgun' ? 1.5 : wtype === 'sniper' ? 1.7 : wtype === 'smg' ? 0.8 : wtype === 'pistol' ? 0.75 : 1;
    noise(0.12 + 0.1 * big, 2600 * big, 160, 0.5 * att * big, pan, 'lowpass');
    tone(wtype === 'sniper' ? 90 : 140, 0.09, 0.35 * att, 'square', 45, pan);
  };
  A.hit = function (head) { tone(head ? 1900 : 1200, 0.06, 0.22, 'triangle', head ? 1500 : 900); };
  A.kill = function () { tone(520, 0.12, 0.25, 'square', 780); setTimeout(function () { tone(780, 0.18, 0.25, 'square', 1100); }, 90); };
  A.hurt = function () { noise(0.14, 700, 120, 0.4, 0, 'lowpass'); tone(120, 0.12, 0.3, 'sawtooth', 60); };
  A.reload = function () { tone(300, 0.04, 0.2, 'square', 220); setTimeout(function () { tone(220, 0.05, 0.2, 'square', 330); }, 140); };
  A.pickup = function () { tone(660, 0.07, 0.2, 'sine', 990); };
  A.chest = function () { tone(440, 0.1, 0.25, 'triangle', 880); setTimeout(function () { tone(880, 0.2, 0.25, 'triangle', 1320); }, 80); };
  A.heal = function () { tone(500, 0.2, 0.2, 'sine', 900); };
  A.land = function () { noise(0.12, 400, 80, 0.3, 0, 'lowpass'); };
  A.swing = function () { noise(0.1, 1800, 600, 0.2, 0, 'bandpass'); };
  A.smash = function () { noise(0.2, 1500, 200, 0.35, 0, 'bandpass'); };
  A.storm = function () { tone(70, 0.5, 0.12, 'sawtooth', 55); };
  A.bus = function () { tone(220, 0.3, 0.2, 'square', 220); };
})(typeof globalThis !== 'undefined' ? globalThis : window);

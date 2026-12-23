/*
 * Wizard's Chess - sound.
 * Everything is synthesised and played into a long stone reverb, so there are
 * no audio files to download.
 */
(function (global) {
  'use strict';

  var WC = global.WC, ctx = null, out, wet, dry, on = true, bed = null, R = Math.random;
  var rr = function (a, b) { return a + R() * (b - a); };

  function ensure() {
    if (ctx) return ctx;
    var AC = global.AudioContext || global.webkitAudioContext; if (!AC) return null;
    ctx = new AC(); out = ctx.createGain(); out.gain.value = 0.85; var comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.22; out.connect(comp); comp.connect(ctx.destination);
    // the hall: a decaying, darkening impulse with a few early slaps off the walls
    var n = Math.floor(ctx.sampleRate * 3.4), ir = ctx.createBuffer(2, n, ctx.sampleRate); for (var c = 0; c < 2; c++) { var d = ir.getChannelData(c), lp = 0; for (var i = 0; i < n; i++) { var t = i / n, k = 0.55 * Math.pow(1 - t, 1.4) + 0.03; lp += ((R() * 2 - 1) - lp) * k; d[i] = lp * Math.pow(1 - t, 3.1); } [0.031, 0.047, 0.071, 0.098].forEach(function (s, j) { d[Math.floor((s + c * 0.006) * ctx.sampleRate)] += 0.7 - j * 0.14; }); }
    var conv = ctx.createConvolver(); conv.buffer = ir; wet = ctx.createGain(); wet.gain.value = 0.5; wet.connect(conv); conv.connect(out); dry = ctx.createGain(); dry.connect(out); return ctx;
  }
  function route(node, rev) { var g = ctx.createGain(); g.gain.value = rev === undefined ? 0.5 : rev; node.connect(dry); node.connect(g); g.connect(wet); }
  function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function tone(o) { var t = ctx.currentTime + (o.at || 0), s = ctx.createOscillator(), g = ctx.createGain(); s.type = o.type || 'sine'; s.frequency.setValueAtTime(o.f, t); if (o.to) s.frequency.exponentialRampToValueAtTime(Math.max(18, o.to), t + (o.a || 0.005) + o.d); if (o.det) s.detune.value = o.det; env(g, t, o.a || 0.005, o.g, o.d); var last = s; if (o.lp) { var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(o.lp, t); if (o.lpTo) f.frequency.exponentialRampToValueAtTime(o.lpTo, t + (o.a || 0) + o.d * 0.5); s.connect(f); last = f; } last.connect(g); route(g, o.rev); s.start(t); s.stop(t + (o.a || 0.005) + o.d + 0.1); }
  var nb; function noiseBuf() { if (nb) return nb; var n = ctx.sampleRate * 3; nb = ctx.createBuffer(1, n, ctx.sampleRate); var d = nb.getChannelData(0); for (var i = 0; i < n; i++) d[i] = R() * 2 - 1; return nb; }
  function noise(o) { var t = ctx.currentTime + (o.at || 0), s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf(); s.loop = true; s.playbackRate.value = o.rate || 1; f.type = o.type || 'bandpass'; f.Q.value = o.q || 0.8; f.frequency.setValueAtTime(o.f, t); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + (o.a || 0.003) + o.d); env(g, t, o.a || 0.003, o.g, o.d); s.connect(f); f.connect(g); route(g, o.rev); s.start(t, R() * 2); s.stop(t + (o.a || 0.003) + o.d + 0.1); }

  function rocks(n, span, g, base) { for (var i = 0; i < n; i++) { var at = Math.pow(R(), 1.7) * span, f = rr(0.6, 1.7) * (base || 900); noise({ at: at, f: f, to: f * 0.5, d: rr(0.03, 0.12), g: g * rr(0.3, 1) * (1 - at / span * 0.7), q: 2.4, rev: 0.6 }); if (R() < 0.4) tone({ at: at, f: f * 0.33, to: f * 0.18, d: 0.07, g: g * 0.5, type: 'triangle', rev: 0.4 }); } }
  function chord(at, notes, d, g, lp) { notes.forEach(function (f, i) { [-7, 6].forEach(function (det) { tone({ at: at, f: f, d: d * 0.62, a: d * 0.38, g: g / notes.length, type: 'sawtooth', det: det + i, lp: lp || 520, rev: 1 }); }); }); }

  var S = {
    select: function () { tone({ f: 392, d: 0.5, g: 0.05, type: 'triangle', rev: 0.8 }); tone({ f: 784, d: 0.35, g: 0.022, rev: 1 }); noise({ f: 2400, d: 0.06, g: 0.03 }); },
    deny: function () { tone({ f: 130, to: 84, d: 0.16, g: 0.13, type: 'triangle' }); },
    tap: function () { noise({ f: 1500, d: 0.035, g: 0.09, q: 2 }); },
    page: function () { noise({ f: 1800, to: 3600, d: 0.22, a: 0.05, g: 0.05, q: 0.6 }); },
    grind: function (d) { d = d || 0.6; noise({ f: 170, to: 115, d: d, a: 0.07, g: 0.42, q: 1.1, rate: 0.5, rev: 0.4 }); noise({ f: 620, to: 430, d: d * 0.9, a: 0.06, g: 0.11, q: 2.2, rate: 0.7, rev: 0.4 }); for (var i = 0; i < d * 16; i++) noise({ at: R() * d, f: rr(300, 1100), d: 0.03, g: 0.07, q: 3 }); },
    settle: function () { tone({ f: 84, to: 42, d: 0.2, g: 0.42, rev: 0.5 }); noise({ f: 340, d: 0.08, g: 0.2, q: 1 }); },
    whoosh: function (d) { noise({ f: 280, to: 1500, d: (d || 0.4), a: (d || 0.4) * 0.6, g: 0.22, q: 1.1, rev: 0.4 }); },
    steel: function () { [2093, 3140, 4410, 5920, 7300].forEach(function (f, i) { tone({ f: f * rr(0.98, 1.02), d: 1.1 - i * 0.16, g: 0.055 - i * 0.008, type: 'sine', rev: 0.9 }); }); noise({ f: 5200, d: 0.09, g: 0.24, q: 0.7 }); },
    draw: function () { noise({ f: 2600, to: 6800, d: 0.45, a: 0.1, g: 0.08, q: 3, rev: 0.7 }); tone({ f: 3300, to: 3900, d: 0.7, a: 0.2, g: 0.018, rev: 1 }); },
    impact: function (k) { k = k || 1; tone({ f: 105 * k, to: 26, d: 0.85, g: 0.95, rev: 0.7 }); tone({ f: 58, to: 30, d: 1.5, g: 0.45, rev: 1 }); noise({ f: 900, to: 160, d: 0.32, g: 0.75, q: 0.5, rev: 0.7 }); noise({ f: 3600, to: 900, d: 0.1, g: 0.3, q: 0.5 }); },
    shatter: function () { noise({ f: 1500, to: 380, d: 0.5, g: 0.5, q: 0.5, rev: 0.6 }); rocks(34, 1.7, 0.32, 1000); rocks(12, 0.6, 0.4, 420); },
    hit: function (v) { noise({ f: rr(240, 800), d: 0.05, g: Math.min(0.22, 0.045 * v), q: 1.6, rev: 0.5 }); },
    crack: function () { for (var i = 0; i < 9; i++) noise({ at: Math.pow(R(), 1.4) * 0.42, f: rr(1300, 4300), d: 0.022, g: 0.32, q: 1.2, rev: 0.6 }); tone({ f: 170, to: 60, d: 0.22, g: 0.3, type: 'triangle' }); },
    hoof: function () { tone({ f: 190, to: 74, d: 0.1, g: 0.5, type: 'triangle', rev: 0.5 }); noise({ f: 1100, d: 0.045, g: 0.26, q: 1.6 }); },
    snort: function () { noise({ f: 520, to: 240, d: 0.5, a: 0.06, g: 0.34, q: 1.6, rev: 0.7 }); noise({ at: 0.06, f: 1300, to: 700, d: 0.4, a: 0.05, g: 0.12, q: 2, rev: 0.7 }); tone({ f: 640, to: 300, d: 0.6, a: 0.06, g: 0.045, type: 'sawtooth', lp: 1500, rev: 1 }); },
    awaken: function () { tone({ f: 55, d: 1.1, a: 0.35, g: 0.3, type: 'sawtooth', lp: 160, lpTo: 380, rev: 0.8 }); tone({ f: 82.4, d: 1.0, a: 0.4, g: 0.16, type: 'sawtooth', det: 8, lp: 180, lpTo: 460, rev: 0.8 }); [1244, 1661, 2489].forEach(function (f, i) { tone({ at: 0.25 + i * 0.07, f: f, d: 1.1, a: 0.1, g: 0.016, rev: 1 }); }); rocks(5, 0.9, 0.12, 1500); },
    charge: function (d) { d = d || 1; [110, 165, 220, 331].forEach(function (f, i) { tone({ f: f, to: f * 2.02, d: d * 0.35, a: d * 0.65, g: 0.07, type: 'sawtooth', det: i * 7, lp: 700, lpTo: 2600, rev: 1 }); }); noise({ f: 500, to: 5200, d: d * 0.3, a: d * 0.7, g: 0.12, q: 1.5, rev: 0.9 }); },
    beam: function (d) { d = d || 0.6; [73, 147, 221].forEach(function (f, i) { tone({ f: f, d: d, a: 0.02, g: 0.2, type: 'sawtooth', det: i * 11, lp: 2400, rev: 0.6 }); }); noise({ f: 2800, d: d, a: 0.01, g: 0.26, q: 0.5, rev: 0.6 }); },
    ignite: function () { noise({ f: 180, to: 700, d: 0.7, a: 0.09, g: 0.55, q: 0.6, rev: 0.7 }); tone({ f: 70, to: 38, d: 0.6, g: 0.34, rev: 0.7 }); },
    clang: function () { [466, 1130, 1870, 2720, 3990].forEach(function (f, i) { tone({ f: f * rr(0.985, 1.015), d: 2.0 - i * 0.28, g: 0.15 - i * 0.022, rev: 1 }); }); noise({ f: 3800, d: 0.06, g: 0.4, q: 0.6 }); },
    ting: function () { [1870, 2990, 4700].forEach(function (f, i) { tone({ f: f * rr(0.97, 1.03), d: 0.6 - i * 0.12, g: 0.055 - i * 0.012, rev: 1 }); }); },
    check: function () { chord(0, [73.4, 110, 116.5], 1.7, 0.42, 620); tone({ f: 49, to: 36, d: 0.9, g: 0.6, rev: 0.8 }); },
    bell: function () { [98, 196, 233, 294, 392, 588].forEach(function (f, i) { tone({ f: f, d: 4.2 - i * 0.5, g: 0.22 - i * 0.03, rev: 1 }); }); },
    ascend: function () { [[293.7, 440, 587.3], [349.2, 523.3, 698.5], [440, 659.3, 880]].forEach(function (c, i) { chord(i * 0.55, c, 1.5, 0.28, 1900); }); },
    gather: function (d) { noise({ f: 260, to: 1300, d: (d || 1.5) * 0.3, a: (d || 1.5) * 0.7, g: 0.24, q: 1, rev: 0.7 }); rocks(24, d || 1.5, 0.2, 800); },
    victory: function () { [[146.8, 220, 293.7], [174.6, 261.6, 349.2], [196, 293.7, 392], [220, 329.6, 440, 554.4], [293.7, 440, 587.3, 740]].forEach(function (c, i) { chord(i * 0.62, c, i === 4 ? 4.4 : 1.4, 0.42, 1500); }); tone({ f: 73.4, d: 4, a: 0.1, g: 0.3, rev: 0.6 }); },
    defeat: function () { [[146.8, 174.6, 220], [138.6, 174.6, 207.7], [116.5, 146.8, 174.6], [73.4, 110, 146.8]].forEach(function (c, i) { chord(i * 0.95, c, i === 3 ? 4.2 : 1.8, 0.42, 700); }); },
    coin: function (n) { tone({ f: 587 * Math.pow(1.122, Math.min(n || 0, 7)), d: 0.5, g: 0.05, type: 'triangle', rev: 0.9 }); },
    /** The opening: a slow D-minor climb, timed to the film. */
    overture: function () {
      tone({ f: 36.7, d: 9, a: 5, g: 0.36, type: 'sawtooth', lp: 130, rev: 0.7 }); tone({ f: 73.4, d: 20, a: 4, g: 0.1, type: 'sawtooth', lp: 240, rev: 0.9 });
      [[4.6, [146.8, 220]], [7.6, [146.8, 220, 261.6]], [10.4, [174.6, 220, 293.7]], [13.2, [130.8, 196, 311.1]], [15.8, [116.5, 233.1, 293.7, 349.2]], [18.4, [110, 220, 277.2, 440]]].forEach(function (c, i) { chord(c[0], c[1], 4.4, 0.3 + i * 0.05, 480 + i * 190); });
      [[7.6, 587.3], [8.6, 698.5], [9.6, 659.3], [10.6, 880], [12.4, 830.6], [13.4, 698.5], [14.6, 784], [15.9, 932.3], [17.1, 880], [18.6, 1108.7], [19.8, 1174.7]].forEach(function (n) { tone({ at: n[0], f: n[1], d: 2.2, a: 0.012, g: 0.05, rev: 1 }); tone({ at: n[0], f: n[1] * 2.997, d: 0.9, a: 0.004, g: 0.013, rev: 1 }); });
    }
  };

  /* fire crackle and the low breath of the hall */
  function startBed() {
    if (bed || !ctx) return; bed = ctx.createGain(); bed.gain.value = 0.0001; bed.gain.exponentialRampToValueAtTime(on ? 1 : 0.0001, ctx.currentTime + 4); bed.connect(dry); var w = ctx.createGain(); w.gain.value = 0.6; bed.connect(w); w.connect(wet);
    [[130, 0.045, 0.4], [420, 0.012, 0.8]].forEach(function (p) { var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf(); s.loop = true; s.playbackRate.value = p[2]; f.type = 'lowpass'; f.frequency.value = p[0]; g.gain.value = p[1] * 2; s.connect(f); f.connect(g); g.connect(bed); s.start(); });
    setInterval(function () { if (!on || document.hidden || ctx.state !== 'running') return; for (var i = 0; i < 3; i++) if (R() < 0.6) noise({ at: R() * 0.4, f: rr(1500, 5200), d: 0.012, g: rr(0.006, 0.03), q: 1, rev: 0.4 }); }, 420);
  }

  WC.Sound = {
    play: function (n, a) { if (!on || !ctx || ctx.state === 'suspended' || (WC.Stage && WC.Stage.skipping)) return; try { S[n](a); } catch (e) { /* sound is best effort */ } },
    unlock: function () { var c = ensure(); if (!c) return; if (c.state !== 'running') c.resume(); startBed(); },
    hush: function () { if (!ctx) return; var t = ctx.currentTime; out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(0.0001, t + 0.18); var old = out; setTimeout(function () { old.gain.cancelScheduledValues(ctx.currentTime); old.gain.linearRampToValueAtTime(0.85, ctx.currentTime + 0.3); }, 260); },
    setEnabled: function (v) { on = v; if (v && ctx) ctx.resume(); if (bed) bed.gain.setTargetAtTime(v ? 1 : 0.0001, ctx.currentTime, 0.2); }
  };
})(window);

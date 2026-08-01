/*
 * Wizard's Chess — synthesised sound.
 * Everything is generated with the Web Audio API, so there are no audio
 * assets to ship and nothing to download.
 */
(function (global) {
  'use strict';

  var ctx = null;
  var master = null;
  var enabled = true;

  function ensure() {
    if (ctx) return ctx;
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(ctx.destination);
    return ctx;
  }

  function unlock() {
    var c = ensure();
    if (c && c.state === 'suspended') c.resume();
  }

  function tone(opts) {
    var c = ensure();
    if (!c || !enabled) return;
    var t0 = c.currentTime + (opts.delay || 0);
    var osc = c.createOscillator();
    var gain = c.createGain();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(opts.freq, t0);
    if (opts.slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.slideTo), t0 + opts.dur);
    var peak = opts.gain === undefined ? 0.2 : opts.gain;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + (opts.attack || 0.008));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
    var node = osc;
    if (opts.filter) {
      var f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = opts.filter;
      osc.connect(f); f.connect(gain);
    } else {
      osc.connect(gain);
    }
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + opts.dur + 0.05);
    return node;
  }

  function noise(opts) {
    var c = ensure();
    if (!c || !enabled) return;
    var t0 = c.currentTime + (opts.delay || 0);
    var dur = opts.dur || 0.3;
    var frames = Math.max(1, Math.floor(c.sampleRate * dur));
    var buffer = c.createBuffer(1, frames, c.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < frames; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / frames, opts.decay || 2.2);
    }
    var src = c.createBufferSource();
    src.buffer = buffer;
    var filter = c.createBiquadFilter();
    filter.type = opts.filterType || 'bandpass';
    filter.frequency.setValueAtTime(opts.freq || 1400, t0);
    if (opts.slideTo) filter.frequency.exponentialRampToValueAtTime(opts.slideTo, t0 + dur);
    filter.Q.value = opts.q === undefined ? 1.1 : opts.q;
    var gain = c.createGain();
    gain.gain.setValueAtTime(opts.gain === undefined ? 0.28 : opts.gain, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter); filter.connect(gain); gain.connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  var SFX = {
    lift: function () {
      noise({ dur: 0.16, freq: 900, slideTo: 2600, gain: 0.09, q: 0.7 });
      tone({ freq: 520, slideTo: 880, dur: 0.16, type: 'sine', gain: 0.07 });
    },
    move: function () {
      tone({ freq: 190, slideTo: 96, dur: 0.16, type: 'triangle', gain: 0.16, filter: 900 });
      noise({ dur: 0.12, freq: 420, gain: 0.09, decay: 3 });
    },
    slide: function () {
      noise({ dur: 0.26, freq: 320, slideTo: 1500, gain: 0.06, q: 0.6 });
    },
    clash: function () {
      noise({ dur: 0.32, freq: 2600, slideTo: 700, gain: 0.34, q: 0.9, decay: 1.6 });
      tone({ freq: 1180, slideTo: 420, dur: 0.28, type: 'square', gain: 0.09 });
      tone({ freq: 1560, slideTo: 620, dur: 0.2, type: 'sawtooth', gain: 0.06, delay: 0.02 });
      tone({ freq: 74, slideTo: 40, dur: 0.42, type: 'sine', gain: 0.4 });
    },
    shatter: function () {
      noise({ dur: 0.5, freq: 3400, slideTo: 900, gain: 0.22, q: 0.5, decay: 1.2 });
      for (var i = 0; i < 5; i++) {
        tone({
          freq: 900 + Math.random() * 1900, dur: 0.16 + Math.random() * 0.2,
          type: 'triangle', gain: 0.05, delay: 0.02 + i * 0.035,
          slideTo: 300 + Math.random() * 400
        });
      }
    },
    castle: function () {
      tone({ freq: 150, slideTo: 90, dur: 0.22, type: 'triangle', gain: 0.18 });
      tone({ freq: 150, slideTo: 90, dur: 0.22, type: 'triangle', gain: 0.14, delay: 0.13 });
      noise({ dur: 0.4, freq: 260, gain: 0.08, decay: 2.4 });
    },
    promote: function () {
      [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
        tone({ freq: f, dur: 0.42, type: 'triangle', gain: 0.15, delay: i * 0.07 });
        tone({ freq: f * 2, dur: 0.3, type: 'sine', gain: 0.06, delay: i * 0.07 });
      });
    },
    check: function () {
      tone({ freq: 320, slideTo: 190, dur: 0.5, type: 'sawtooth', gain: 0.12, filter: 1200 });
      tone({ freq: 80, dur: 0.6, type: 'sine', gain: 0.3 });
    },
    select: function () {
      tone({ freq: 880, dur: 0.09, type: 'sine', gain: 0.07 });
    },
    deny: function () {
      tone({ freq: 220, slideTo: 130, dur: 0.18, type: 'square', gain: 0.09, filter: 700 });
    },
    victory: function () {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach(function (f, i) {
        tone({ freq: f, dur: 0.85, type: 'triangle', gain: 0.16, delay: i * 0.11 });
        tone({ freq: f / 2, dur: 0.9, type: 'sine', gain: 0.1, delay: i * 0.11 });
      });
    },
    defeat: function () {
      [392, 349.23, 293.66, 220].forEach(function (f, i) {
        tone({ freq: f, dur: 0.9, type: 'sawtooth', gain: 0.1, delay: i * 0.16, filter: 900 });
      });
      tone({ freq: 60, dur: 1.6, type: 'sine', gain: 0.32, delay: 0.2 });
    },
    score: function (streak) {
      var base = 660 * Math.pow(1.12, Math.min(streak || 0, 8));
      tone({ freq: base, dur: 0.2, type: 'sine', gain: 0.1 });
      tone({ freq: base * 1.5, dur: 0.24, type: 'sine', gain: 0.06, delay: 0.05 });
    }
  };

  function play(name, arg) {
    if (!enabled) return;
    var fn = SFX[name];
    if (fn) { try { fn(arg); } catch (e) { /* audio is best-effort */ } }
  }

  global.WC.Sound = {
    play: play,
    unlock: unlock,
    setEnabled: function (v) { enabled = v; if (v) unlock(); },
    isEnabled: function () { return enabled; },
    setVolume: function (v) { if (master) master.gain.value = v; }
  };
})(window);

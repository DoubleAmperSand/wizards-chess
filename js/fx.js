/*
 * Wizard's Chess — particle & impact effects.
 * One full-screen canvas sitting above the board. Everything is drawn in
 * viewport pixels so callers can just hand over an element's bounding rect.
 */
(function (global) {
  'use strict';

  var canvas, ctx, dpr = 1;
  var particles = [];
  var waves = [];
  var bolts = [];
  var embers = [];
  var running = false;
  var lastTime = 0;
  var enabled = true;
  var ambient = true;

  var PALETTES = {
    gold: ['#fff3c4', '#ffd479', '#ffa93c', '#ff7b2c'],
    violet: ['#f0e2ff', '#c79bff', '#8f5bff', '#5f2fd6'],
    ember: ['#fff0d0', '#ffc46b', '#ff8a3c'],
    frost: ['#eaf6ff', '#a8d8ff', '#5aa6ff']
  };

  function init(el) {
    canvas = el;
    ctx = canvas.getContext('2d');
    resize();
    global.addEventListener('resize', resize, { passive: true });
    seedEmbers();
    start();
  }

  function resize() {
    if (!canvas) return;
    dpr = Math.min(global.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(global.innerWidth * dpr);
    canvas.height = Math.floor(global.innerHeight * dpr);
    canvas.style.width = global.innerWidth + 'px';
    canvas.style.height = global.innerHeight + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function seedEmbers() {
    embers.length = 0;
    var count = global.innerWidth < 700 ? 16 : 34;
    for (var i = 0; i < count; i++) {
      embers.push({
        x: Math.random() * global.innerWidth,
        y: Math.random() * global.innerHeight,
        r: 0.6 + Math.random() * 1.8,
        vy: -(4 + Math.random() * 14),
        vx: (Math.random() - 0.5) * 8,
        a: 0.15 + Math.random() * 0.45,
        hue: Math.random() < 0.5 ? '#ffcf7a' : '#b799ff',
        phase: Math.random() * Math.PI * 2
      });
    }
  }

  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }

  function start() {
    if (running) return;
    running = true;
    lastTime = performance.now();
    requestAnimationFrame(tick);
  }

  function tick(now) {
    var dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    ctx.clearRect(0, 0, global.innerWidth, global.innerHeight);

    if (ambient && enabled) drawEmbers(dt);
    updateWaves(dt);
    updateBolts(dt);
    updateParticles(dt);

    requestAnimationFrame(tick);
  }

  function drawEmbers(dt) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < embers.length; i++) {
      var e = embers[i];
      e.phase += dt * 1.4;
      e.x += (e.vx + Math.sin(e.phase) * 6) * dt;
      e.y += e.vy * dt;
      if (e.y < -20) { e.y = global.innerHeight + 20; e.x = Math.random() * global.innerWidth; }
      if (e.x < -20) e.x = global.innerWidth + 20;
      if (e.x > global.innerWidth + 20) e.x = -20;
      ctx.globalAlpha = e.a * (0.6 + 0.4 * Math.sin(e.phase));
      ctx.fillStyle = e.hue;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function updateParticles(dt) {
    if (!particles.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.vy += p.gravity * dt;
      p.vx *= (1 - p.drag * dt);
      p.vy *= (1 - p.drag * dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;

      var t = p.life / p.maxLife;
      ctx.globalAlpha = Math.max(0, Math.min(1, t * p.alpha));
      ctx.fillStyle = p.colour;

      if (p.shape === 'shard') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        var s = p.size * (0.4 + t * 0.6);
        ctx.beginPath();
        ctx.moveTo(-s, -s * 0.55);
        ctx.lineTo(s, -s * 0.2);
        ctx.lineTo(s * 0.5, s);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (p.shape === 'streak') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.atan2(p.vy, p.vx));
        ctx.fillRect(0, -p.size * 0.35, p.size * (1 + t * 2.5), p.size * 0.7);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.3 + t * 0.7), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function updateWaves(dt) {
    if (!waves.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = waves.length - 1; i >= 0; i--) {
      var w = waves[i];
      w.life -= dt;
      if (w.life <= 0) { waves.splice(i, 1); continue; }
      var t = 1 - w.life / w.maxLife;
      var r = w.from + (w.to - w.from) * easeOut(t);
      ctx.globalAlpha = (1 - t) * w.alpha;
      ctx.lineWidth = w.width * (1 - t * 0.7);
      ctx.strokeStyle = w.colour;
      ctx.beginPath();
      ctx.arc(w.x, w.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function updateBolts(dt) {
    if (!bolts.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (var i = bolts.length - 1; i >= 0; i--) {
      var b = bolts[i];
      b.life -= dt;
      if (b.life <= 0) { bolts.splice(i, 1); continue; }
      var t = 1 - b.life / b.maxLife;
      ctx.globalAlpha = (1 - t) * 0.9;
      var seed = b.seed;
      for (var pass = 0; pass < 2; pass++) {
        ctx.lineWidth = pass === 0 ? b.width * 2.4 : b.width;
        ctx.strokeStyle = pass === 0 ? b.glow : '#fff';
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        var segs = 7;
        for (var s = 1; s < segs; s++) {
          var f = s / segs;
          var nx = b.x1 + (b.x2 - b.x1) * f;
          var ny = b.y1 + (b.y2 - b.y1) * f;
          var wob = Math.sin(seed + s * 2.1 + t * 12) * b.jitter * Math.sin(f * Math.PI);
          var dx = -(b.y2 - b.y1), dy = (b.x2 - b.x1);
          var len = Math.hypot(dx, dy) || 1;
          ctx.lineTo(nx + dx / len * wob, ny + dy / len * wob);
        }
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }

  /* ------------------------------------------------------------- emitters */

  function burst(x, y, opts) {
    if (!enabled) return;
    opts = opts || {};
    var palette = PALETTES[opts.palette || 'gold'];
    var count = opts.count || 26;
    for (var i = 0; i < count; i++) {
      var angle = opts.angle !== undefined
        ? opts.angle + rand(-opts.spread || -0.7, opts.spread || 0.7)
        : rand(0, Math.PI * 2);
      var speed = rand(opts.minSpeed || 90, opts.maxSpeed || 460);
      var life = rand(opts.minLife || 0.35, opts.maxLife || 0.95);
      particles.push({
        x: x, y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        gravity: opts.gravity === undefined ? 620 : opts.gravity,
        drag: opts.drag === undefined ? 1.2 : opts.drag,
        size: rand(opts.minSize || 1.6, opts.maxSize || 4.4),
        colour: opts.colour || pick(palette),
        life: life, maxLife: life, alpha: 1,
        rot: rand(0, Math.PI * 2), spin: rand(-9, 9),
        shape: opts.shape || 'spark'
      });
    }
  }

  function shatter(rect, opts) {
    if (!enabled) return;
    opts = opts || {};
    var cx = rect.left + rect.width / 2;
    var cy = rect.top + rect.height / 2;
    var palette = PALETTES[opts.palette || 'gold'];
    for (var i = 0; i < (opts.count || 30); i++) {
      var angle = rand(-Math.PI, 0.15);
      var speed = rand(120, 520);
      var life = rand(0.6, 1.35);
      particles.push({
        x: cx + rand(-rect.width * 0.32, rect.width * 0.32),
        y: cy + rand(-rect.height * 0.36, rect.height * 0.36),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        gravity: 980, drag: 0.35,
        size: rand(2.4, 7),
        colour: pick(palette),
        life: life, maxLife: life, alpha: 1,
        rot: rand(0, 6.3), spin: rand(-14, 14),
        shape: 'shard'
      });
    }
    burst(cx, cy, { count: 18, palette: opts.palette, gravity: 120, drag: 2.2, maxSpeed: 300 });
  }

  function shockwave(x, y, opts) {
    if (!enabled) return;
    opts = opts || {};
    waves.push({
      x: x, y: y,
      from: opts.from || 6, to: opts.to || 130,
      life: opts.life || 0.5, maxLife: opts.life || 0.5,
      width: opts.width || 5, alpha: opts.alpha || 0.85,
      colour: opts.colour || '#ffd479'
    });
  }

  function bolt(x1, y1, x2, y2, opts) {
    if (!enabled) return;
    opts = opts || {};
    bolts.push({
      x1: x1, y1: y1, x2: x2, y2: y2,
      life: opts.life || 0.32, maxLife: opts.life || 0.32,
      width: opts.width || 2.2, jitter: opts.jitter || 16,
      glow: opts.colour || '#ffc46b',
      seed: Math.random() * 100
    });
  }

  function trail(x, y, opts) {
    if (!enabled) return;
    opts = opts || {};
    burst(x, y, {
      count: opts.count || 3, palette: opts.palette || 'gold',
      minSpeed: 6, maxSpeed: 46, gravity: -30, drag: 2.6,
      minSize: 1.1, maxSize: 2.8, minLife: 0.28, maxLife: 0.6
    });
  }

  var shakeTimer = null;
  function shake(el, intensity, duration) {
    if (!enabled || !el) return;
    el.style.setProperty('--shake-power', (intensity || 6) + 'px');
    el.classList.remove('is-shaking');
    void el.offsetWidth;
    el.classList.add('is-shaking');
    clearTimeout(shakeTimer);
    shakeTimer = setTimeout(function () { el.classList.remove('is-shaking'); }, duration || 420);
  }

  function centreOf(el) {
    var r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, rect: r };
  }

  function clear() {
    particles.length = 0; waves.length = 0; bolts.length = 0;
  }

  function setEnabled(v) { enabled = v; if (!v) clear(); }
  function setAmbient(v) { ambient = v; }

  global.WC.FX = {
    init: init, burst: burst, shatter: shatter, shockwave: shockwave,
    bolt: bolt, trail: trail, shake: shake, centreOf: centreOf,
    clear: clear, setEnabled: setEnabled, setAmbient: setAmbient,
    PALETTES: PALETTES
  };
})(window);

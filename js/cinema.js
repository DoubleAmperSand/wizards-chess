/*
 * Wizard's Chess - the director.
 * Camera work, the opening film, and one cut scene for each kind of attacker.
 *
 * A scene only ever moves things the game has already decided; skipping one
 * fast-forwards every tween, so the outcome is identical either way.
 */
(function (global) {
  'use strict';

  var T = global.THREE, WC = global.WC, Stage = WC.Stage, World = WC.World, FX = WC.FX, Statues = WC.Statues, Snd = WC.Sound;
  var run = Stage.run, wait = Stage.wait, film = Stage.film, V = function (x, y, z) { return new T.Vector3(x, y, z); };
  var UP = V(0, 1, 0), lerp = function (a, b, k) { return a + (b - a) * k; };

  /* --------------------------------------------------------------- camera */
  var cam = { p: V(0, 9, 9), t: V(0, 0, 0), fov: 34, roll: 0, hand: 0, shake: 0, wide: false };
  var view = { mode: 'high', az: 0, el: 0, zoom: 1, side: 0, home: null, menu: 0 };
  var actors = [], cast = [], look = V(0, 0, 0), n3 = V(0, 0, 0);

  function wob(t, s) { return Math.sin(t * 1.3 + s) * 0.5 + Math.sin(t * 2.9 + s * 2.1) * 0.3 + Math.sin(t * 5.3 + s * 3.7) * 0.2; }
  function applyCamera(dt) {
    var c = Stage.camera, t = Stage.real; cam.shake *= Math.exp(-5.5 * dt); if (cam.shake < 0.0005) cam.shake = 0;
    var s = cam.shake, h = cam.hand; c.position.copy(cam.p); c.position.x += wob(t * 9, 1) * s + wob(t * 0.7, 2) * h; c.position.y += wob(t * 10, 5) * s + wob(t * 0.8, 7) * h; c.position.z += wob(t * 8.6, 9) * s + wob(t * 0.6, 4) * h;
    if (c.position.y < 0.07 && Math.max(Math.abs(c.position.x), Math.abs(c.position.z)) < 5) c.position.y = 0.07;
    look.copy(cam.t); look.x += wob(t * 0.9, 11) * h * 0.6; look.y += wob(t * 1.1, 13) * h * 0.6; c.up.copy(UP); c.lookAt(look); if (cam.roll) c.rotateZ(cam.roll);
    // tall phones see less to the sides, so open the lens up for film shots
    var f = cam.fov, a = c.aspect; if (cam.wide && a < 1.2) { var k = Math.min(1.75, Math.pow(1.2 / a, 0.62)); f = 2 * Math.atan(Math.tan(f * Math.PI / 360) * k) * 180 / Math.PI; }
    if (Math.abs(c.fov - f) > 0.001) { c.fov = f; c.updateProjectionMatrix(); }
    // a tall phone seats the camera high above the arches: lift the roof and thin the haze
    var far = c.position.distanceTo(look), playing = !document.body.classList.contains('is-film'); World.roof.visible = c.position.y < 8.6; Stage.scene.fog.density = 0.034 * Math.min(1, 10 / far); World.shaft.visible = true;
    if (playing) film.exposure += ((far > 14 ? 1.42 : 1.12) - film.exposure) * Math.min(1, dt * 3); else film.exposure += (1 - film.exposure) * Math.min(1, dt * 5);
    // never let a bystander stand between the lens and the action
    if (cast.length) actors.forEach(function (s2) {
      if (cast.indexOf(s2) >= 0) return; var p = s2.root.position, vx = look.x - c.position.x, vz = look.z - c.position.z, L = vx * vx + vz * vz || 1, k = ((p.x - c.position.x) * vx + (p.z - c.position.z) * vz) / L, kk = Math.max(0, Math.min(1, k)), d = Math.hypot(p.x - c.position.x - vx * kk, p.z - c.position.z - vz * kk);
      var hide = (k < 0.86 && d < 0.46 + 0.1 * (1 - kk)) || Math.hypot(p.x - c.position.x, p.z - c.position.z) < 0.7; s2.root.visible = !hide;
    });
  }

  /** The playing view: find the closest camera that keeps the whole board clear of the HUD. */
  var box = []; [-1, 1].forEach(function (x) { [-1, 1].forEach(function (z) { box.push(V(x * 4.16, 0, z * 4.2)); box.push(V(x * 3.95, 1.05, z * 3.85)); }); });
  function playView(out) {
    var a = Stage.width / Stage.height, tall = a < 0.8, inset = Cine.inset || { top: 60, bottom: 90, left: 0, right: 0 }, fov = tall ? 30 : 32, el = ({ high: tall ? 1.1 : 0.93, low: tall ? 0.76 : 0.60, top: 1.5 })[view.mode] + view.el;
    el = Math.max(0.3, Math.min(1.53, el)); var az = view.side + view.az, dir = V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)), pc = playView.c || (playView.c = new T.PerspectiveCamera());
    pc.fov = fov; pc.aspect = a; pc.updateProjectionMatrix(); var L = -1 + 2 * (inset.left + 6) / Stage.width, Rr = 1 - 2 * (inset.right + 6) / Stage.width, B = -1 + 2 * inset.bottom / Stage.height, Tt = 1 - 2 * inset.top / Stage.height;
    var lo = 5, hi = 60, tg = V(0, 0, 0), best = null; for (var it = 0; it < 22; it++) {
      var d = (lo + hi) / 2, ok = false; tg.set(0, 0, 0);
      for (var j = 0; j < 5; j++) { pc.position.copy(dir).multiplyScalar(d).add(tg); pc.up.set(0, 1, 0); if (el > 1.5) pc.up.set(-Math.sin(az), 0, -Math.cos(az)); pc.lookAt(tg); pc.updateMatrixWorld(); var x0 = 9, x1 = -9, y0 = 9, y1 = -9; box.forEach(function (b) { n3.copy(b).project(pc); x0 = Math.min(x0, n3.x); x1 = Math.max(x1, n3.x); y0 = Math.min(y0, n3.y); y1 = Math.max(y1, n3.y); }); var hh = Math.tan(fov * Math.PI / 360) * d, sx = ((x0 + x1) - (L + Rr)) / 2 * hh * a, sy = ((y0 + y1) - (B + Tt)) / 2 * hh, m = pc.matrixWorld.elements; tg.x += m[0] * sx + m[4] * sy; tg.y += m[1] * sx + m[5] * sy; tg.z += m[2] * sx + m[6] * sy; ok = x1 - x0 <= Rr - L && y1 - y0 <= Tt - B; }
      if (ok) { hi = d; best = { p: pc.position.clone(), t: tg.clone() }; } else lo = d;
    }
    best = best || { p: dir.clone().multiplyScalar(30), t: tg }; best.p.sub(best.t).multiplyScalar(view.zoom).add(best.t); best.fov = fov; return best;
  }
  function toPlay(dur, ease) { var g = playView(), p = cam.p.clone(), t = cam.t.clone(), f = cam.fov, r = cam.roll, w = cam.wide; view.goal = g; cam.wide = false; if (w) f = Stage.camera.fov; return run(dur, function (k) { var q = view.goal || g; cam.p.lerpVectors(p, q.p, k); cam.p.y += Math.sin(k * Math.PI) * 0.6 * (dur > 0.5 ? 1 : 0); cam.t.lerpVectors(t, q.t, k); cam.fov = lerp(f, q.fov, k); cam.roll = r * (1 - k); }, ease || 'inOut', { real: true }); }
  function refit() { if (Cine.busy) { view.goal = playView(); return; } if (view.menu) return; var g = playView(); cam.p.copy(g.p); cam.t.copy(g.t); cam.fov = g.fov; cam.wide = false; }

  /** Cut to a framing, then drift toward another. All in world space. */
  function shot(from, to, dur, o) {
    o = o || {}; if (Cine.quick) return Promise.resolve(); cam.wide = true; cam.hand = o.hand === undefined ? 0.012 : o.hand; film.blur = o.blur === undefined ? 0.75 : o.blur; var a = from, b = to || from;
    var set = function (k) { var fp = typeof a[1] === 'function' ? a[1]() : a[1], tp = typeof b[1] === 'function' ? b[1]() : b[1]; cam.p.lerpVectors(a[0], b[0], k); cam.t.lerpVectors(fp, tp, k); cam.fov = lerp(a[2], b[2] || a[2], k); cam.roll = lerp(a[3] || 0, b[3] || 0, k); var fo = o.focus ? (typeof o.focus === 'function' ? o.focus() : o.focus) : cam.t; film.focus = cam.p.distanceTo(fo); };
    set(0); return run(dur, set, o.ease || 'sine', { real: o.real !== false });
  }
  function slow(v, dur) { if (Cine.quick) v = Math.max(v, 0.55); var a = Stage.scale; return run(dur || 0.08, function (k) { Stage.scale = lerp(a, v, k); }, 'linear', { real: true }); }
  function kick(v) { if (!Stage.skipping) cam.shake = Math.max(cam.shake, v * (Cine.quick ? 0.8 : 1)); }
  function flash(v, d) { if (Stage.skipping || Cine.calm) return; run(d || 0.3, function (k) { film.flash = v * 0.42 * (1 - k); }, 'out', { real: true }); }
  function accent(p, c, i, d) { World.accent.position.copy(p); World.accent.color.setRGB(c[0], c[1], c[2]); return run(d || 0.5, function (k) { World.accent.intensity = i * 0.42 * (1 - k); }, 'out'); }
  function hero(p, target, i) { World.hero.position.copy(p); World.hero.target.position.copy(target); World.hero.intensity = i; }

  /* ----------------------------------------------------------- scene frame */
  var MAGIC = { ivory: [0.5, 0.95, 2.4], onyx: [2.8, 0.55, 0.10] };
  var HEAT = { ivory: [0.4, 0.8, 2.6], onyx: [2.6, 0.7, 0.12] };

  async function begin(who) {
    Cine.busy = true; cast = who; if (!Cine.quick) { document.body.classList.add('is-film'); run(0.5, function (k) { film.vignette = lerp(0.42, 0.7, k); World.level.fill = lerp(330, 150, k); World.level.key = lerp(900, 760, k); }, 'out', { real: true }); }
  }
  async function finish(keepCamera) {
    Stage.scale = 1; film.blur = 0; film.flash = 0; cam.hand = 0; World.accent.intensity = 0; World.hero.intensity = 0; document.body.classList.remove('is-film');
    if (!keepCamera) { run(0.7, function (k) { film.vignette = lerp(film.vignette, 0.42, k); World.level.fill = lerp(World.level.fill, 330, k); World.level.key = lerp(World.level.key, 900, k); }, 'linear', { real: true }); await toPlay(Cine.quick ? 0.35 : 1.0); }
    cast = []; actors.forEach(function (s) { s.root.visible = true; }); Stage.skipping = false; film.vignette = 0.42; World.level.fill = 330; World.level.key = 900; Cine.busy = false; refit();
  }

  /** A statue grinding across the marble, trailing dust. */
  function slide(s, x, z, dur, ease, o) {
    var due = 0; Snd.play('grind', dur); o = o || {};
    return s.moveTo(x, z, dur, ease || 'inOut', function (k, dt) { due += dt; if (due > 0.045) { due = 0; FX.dust(s.root.position.x, 0.02, s.root.position.z, { count: 1, spread: 0.3, size: o.dust || 0.75, alpha: 0.2, speed: 0.35, rise: 0.25 }); } if (o.fn) o.fn(k, dt); });
  }

  /* ------------------------------------------------------------- the fights */
  /**
   * ctx: a attacker, v victim, at/vt their positions, d direction of attack,
   * s sideways (camera side), spd tempo. Each fight ends with ctx.rubble made.
   */
  var P = function (c, along, side, up, base) { return V((base || c.vt).x + c.d.x * along + c.s.x * side, up, (base || c.vt).z + c.d.z * along + c.s.z * side); };
  function breakUp(c, heat) { var r = c.rubble = new Statues.Rubble(c.v); r.blockers = c.blockers; r.onhit = function (b, v) { Snd.play('hit', v); var p = b.m.position; FX.dust(p.x, p.y, p.z, { count: 1, size: 0.45 + b.r, alpha: 0.2, speed: 0.4 }); if (v > 2) FX.chips(p.x, p.y, p.z, { count: 2, speed: 0.8, up: 0.9, skin: c.v.skin }); }; r.heat(heat || 0, HEAT[c.a.skin]); return r; }
  function blow(c, y, k) { // the shared punctuation of any heavy hit
    k = k || 1; Snd.play('impact', k); Snd.play('shatter'); kick(0.10 * k); flash(0.5 * k, 0.25); FX.chips(c.vt.x, y, c.vt.z, { count: 40, speed: 2.6, up: 2.6, skin: c.v.skin, dx: c.d.x, dz: c.d.z }); FX.dust(c.vt.x, y, c.vt.z, { count: 26, spread: 0.3, high: 0.4, size: 1.5, speed: 1.5, alpha: 0.42, dx: c.d.x * 0.5, dz: c.d.z * 0.5 }); FX.dust(c.vt.x, 0.05, c.vt.z, { count: 16, spread: 0.3, size: 1.3, speed: 2.2, alpha: 0.32, rise: 0.15 }); FX.ring(c.vt.x, c.vt.z, 1.9, [0.8, 0.62, 0.42], 0.6); }

  var Fights = {
    /* Footman: closes behind the shield, then runs the enemy through. */
    pawn: async function (c) {
      var a = c.a, t = c.t, mid = c.v.height * 0.55, st = P(c, -0.92, 0, 0);
      shot([P(c, -0.75, 1.75, 0.62), P(c, -0.45, 0, mid), 32], [P(c, -0.5, 1.45, 0.66), P(c, -0.3, 0, mid + 0.05), 29], 1.5 * t);
      await a.pose({ body: [0.16, -0.38, 0], armR: [-0.55, 0.1, 0.2], head: [-0.05, 0.3, 0] }, 0.42 * t, 'out'); Snd.play('draw'); await wait(0.16 * t, false);
      Snd.play('whoosh', 0.2); a.moveTo(st.x + c.d.x * 0.24, st.z + c.d.z * 0.24, 0.17 * t, 'in'); await a.pose({ body: [0.30, 0.42, 0], armR: [1.42, -0.12, 0.02], head: [-0.2, -0.35, 0] }, 0.17 * t, 'heavy');
      Snd.play('steel'); Snd.play('crack'); kick(0.05); var hit = P(c, -0.2, 0, mid + 0.12); FX.sparks(hit.x, hit.y, hit.z, { count: 60, speed: 4.5, dir: [-c.d.x, 0.35, -c.d.z], focus: 0.45 }); accent(hit, [1, 0.7, 0.35], 14, 0.4); FX.chips(hit.x, hit.y, hit.z, { count: 14, skin: c.v.skin });
      slow(0.22); var r = breakUp(c, 0.2); run(0.5 * t, function (k) { r.crack(0.35 * k); r.heat(0.2 + 1.3 * k, HEAT[a.skin]); }, 'out', { real: true });
      shot([P(c, 0.95, 0.72, 0.42), P(c, -0.1, 0, mid + 0.1), 30, 0.04], [P(c, 1.15, 0.85, 0.34), P(c, -0.15, 0, mid + 0.05), 30, 0.02], 0.95 * t, { blur: 1.0 }); await wait(0.6 * t);
      Snd.play('steel'); a.moveTo(st.x, st.z, 0.2 * t, 'out'); a.pose({ body: [0, -0.1, 0], armR: [0.35, 0, -0.9], head: [0, 0, 0] }, 0.26 * t, 'out'); slow(0.5);
      blow(c, mid, 0.8); r.release(function (b) { var up = b.y / c.v.height; return V(c.d.x * (0.4 + up) + (Math.random() - 0.5) * 1.3, 0.3 + up * 0.9, c.d.z * (0.4 + up) + (Math.random() - 0.5) * 1.3); }, 5); r.heat(0.5, HEAT[a.skin]);
      await wait(0.55 * t); slow(1, 0.4); a.pose({ body: [0, 0, 0], armR: [0, 0, 0] }, 0.7 * t); await wait(0.35 * t);
    },

    /* Warhorse: clears the board in one leap, rears, and comes down on them. */
    knight: async function (c) {
      var a = c.a, t = c.t, st = P(c, -0.86, 0, 0), hd = c.v.height;
      shot([P(c, 0.95, 0.85, 0.28), P(c, -0.7, 0, 0.95), 38, -0.05], [P(c, 1.1, 0.95, 0.22), P(c, -0.62, 0, 1.12), 36, -0.02], 1.75 * t, { blur: 0.6 });
      Snd.play('snort'); a.pose({ body: [-0.82, 0, 0], head: [0.22, 0, 0], legL: [-0.95, 0, 0], legR: [-0.5, 0, 0] }, 0.62 * t, 'out'); FX.dust(st.x, 0.03, st.z, { count: 12, size: 1 });
      await wait(0.62 * t, false); await a.pose({ legL: [-0.2, 0, 0], legR: [-1.1, 0, 0], head: [-0.12, 0.1, 0] }, 0.2 * t); await a.pose({ legL: [-1.15, 0, 0], legR: [-0.35, 0, 0], head: [0.1, -0.1, 0] }, 0.2 * t);
      slow(0.3); Snd.play('whoosh', 0.5); shot([P(c, 0.1, 1.7, 0.5), P(c, -0.25, 0, 0.75), 34], [P(c, 0.05, 1.5, 0.42), P(c, -0.15, 0, 0.5), 32], 1.35 * t, { blur: 0.7 });
      a.moveTo(st.x + c.d.x * 0.2, st.z + c.d.z * 0.2, 0.2 * t, 'in'); await a.pose({ body: [0.16, 0, 0], head: [0.3, 0, 0], legL: [0.12, 0, 0], legR: [0.2, 0, 0] }, 0.2 * t, 'heavy');
      Snd.play('hoof'); var r = breakUp(c, 0.9); blow(c, hd * 0.7, 1.15); accent(P(c, -0.3, 0, 0.7), [1, 0.75, 0.45], 18, 0.5); FX.sparks(c.vt.x, hd * 0.6, c.vt.z, { count: 50, speed: 4 });
      r.release(function (b) { var o = b.home, dx = o.x - c.vt.x, dz = o.z - c.vt.z, up = b.y / hd; return V(dx * 6 + c.d.x * (0.8 + 1.4 * up), -1.6 * up + 0.9, dz * 6 + c.d.z * (0.8 + 1.4 * up)); }, 9);
      await wait(0.75 * t); slow(1, 0.35); await a.pose({ body: [0, 0, 0], head: [0, 0, 0], legL: [0, 0, 0], legR: [0, 0, 0] }, 0.45 * t); Snd.play('snort');
    },

    /* Bishop: judgement at a distance. */
    bishop: async function (c) {
      var a = c.a, t = c.t, m = MAGIC[a.skin], hd = c.v.height, tip = function () { return a.tip(); }, heart = function () { return V(c.vt.x, hd * 0.6 + c.lift, c.vt.z); }; c.lift = 0; var st = c.stand;
      shot([V(st.x + c.d.x * 1.0 + c.s.x * 0.85, 0.75, st.z + c.d.z * 1.0 + c.s.z * 0.85), V(st.x, 1.18, st.z), 34], [V(st.x + c.d.x * 0.85 + c.s.x * 0.7, 0.55, st.z + c.d.z * 0.85 + c.s.z * 0.7), V(st.x, 1.36, st.z), 32], 1.35 * t, { blur: 0.9 });
      Snd.play('charge', 1.1 * t); a.pose({ armR: [-0.62, 0, -0.15], body: [-0.08, -0.12, 0], head: [-0.18, 0, 0] }, 0.8 * t, 'out'); run(1.05 * t, function (k) { a.eyes(1 + k); var p = tip(); World.accent.position.copy(p); World.accent.color.setRGB(m[0], m[1], m[2]); World.accent.intensity = 2.4 * k; FX.motes(p.x, p.y, p.z, { count: 1, spread: 0.35, color: m, pull: p, life: 0.5, speed: 0.6 }); }, 'in');
      await wait(1.1 * t); Snd.play('settle'); a.pose({ armR: [0.04, 0, 0], body: [0.05, 0.1, 0], head: [0.06, 0, 0] }, 0.1 * t, 'heavy'); await wait(0.1 * t); FX.ring(st.x, st.z, 2.4, m, 0.7); FX.dust(st.x, 0.03, st.z, { count: 14, size: 1, speed: 1.8 }); kick(0.05); Snd.play('beam', 0.95 * t);
      shot([P(c, -0.4, 1.95, 0.8), P(c, -0.35, 0, hd * 0.62), 36], [P(c, 0.2, 1.65, 0.6), P(c, -0.12, 0, hd * 0.62), 31], 1.0 * t, { blur: 0.55 });
      var r = breakUp(c, 0); FX.beam(tip, heart, 0.95 * t, m, 0.13); FX.beam(tip, heart, 0.9 * t, m, 0.05);
      await run(0.9 * t, function (k) { r.crack(0.55 * k * k); r.heat(2.1 * k * k, m); World.accent.position.copy(heart()); World.accent.intensity = 3 + 5 * k; if (Math.random() < 0.6) FX.sparks(c.vt.x, hd * 0.6, c.vt.z, { count: 2, speed: 2.2, color: m, gravity: 1 }); }, 'linear'); Snd.play('crack');
      slow(0.16); flash(0.9, 0.4); blow(c, hd * 0.55, 1); FX.flash(c.vt.x, hd * 0.55, c.vt.z, 1.6, m, 0.35); FX.sparks(c.vt.x, hd * 0.55, c.vt.z, { count: 90, speed: 6, color: m, gravity: 2.5, life: 1.3 }); accent(heart(), m, 40, 0.8);
      r.release(function (b) { var o = b.home, v = V(o.x - c.vt.x, (o.y - hd * 0.45) * 0.9, o.z - c.vt.z).normalize(); return v.multiplyScalar(2.3 + Math.random() * 1.8).add(V(c.d.x * 0.6, 1.1, c.d.z * 0.6)); }, 11); run(1.3, function (k) { r.heat(2.1 * (1 - k), m); }, 'out');
      shot([P(c, 0.55, 1.6, 0.35), P(c, 0, 0, hd * 0.55), 40, 0.05], [P(c, 0.7, 1.95, 0.3), P(c, 0, 0, hd * 0.45), 40], 1.15 * t, { blur: 0.35 }); await wait(0.8 * t); slow(1, 0.4); a.pose({ armR: [0, 0, 0], body: [0, 0, 0], head: [0, 0, 0] }, 0.6 * t); await wait(0.35 * t);
    },

    /* Rook: a siege engine with fists. Two blows. */
    rook: async function (c) {
      var a = c.a, t = c.t, hd = c.v.height;
      shot([P(c, 0.75, 0.95, 0.3), P(c, -0.8, 0, 0.95), 38], [P(c, 0.95, 1.05, 0.24), P(c, -0.8, 0, 1.05), 38], 1.25 * t, { blur: 0.6 }); Snd.play('grind', 0.6 * t);
      await a.pose({ armL: [-2.5, 0, 0.12], armR: [-2.85, 0, -0.12], body: [-0.07, 0, 0] }, 0.62 * t, 'inOut'); FX.dust(c.stand.x, 1.0, c.stand.z, { count: 10, spread: 0.35, rise: -0.4, alpha: 0.25 }); FX.chips(c.stand.x, 1.0, c.stand.z, { count: 8, speed: 0.4, up: 0.2, skin: a.skin }); await wait(0.14 * t, false);
      Snd.play('whoosh', 0.25); await a.pose({ armR: [-1.12, 0, 0.1], body: [0.12, 0.16, 0] }, 0.15 * t, 'heavy'); Snd.play('impact', 1.3); Snd.play('crack'); kick(0.07); var r = breakUp(c, 0.6), h1 = P(c, -0.15, 0, hd * 0.75); FX.sparks(h1.x, h1.y, h1.z, { count: 30 }); FX.chips(h1.x, h1.y, h1.z, { count: 26, skin: c.v.skin }); FX.dust(h1.x, h1.y, h1.z, { count: 10, size: 1.1 });
      r.crack(0.42); r.release(function (b) { return b.y > hd * 0.8 ? V(c.d.x * 2.2 - c.s.x * 1.2, 1.4, c.d.z * 2.2 - c.s.z * 1.2) : null; }, 8);
      shot([P(c, -0.2, 1.9, 0.55), P(c, -0.4, 0, 0.72), 36], [P(c, 0, 1.7, 0.45), P(c, -0.25, 0, 0.6), 34], 1.6 * t, { blur: 0.6 }); a.pose({ armR: [-2.8, 0, -0.1], body: [-0.05, 0, 0] }, 0.36 * t, 'out'); await wait(0.4 * t, false);
      Snd.play('whoosh', 0.25); slow(0.4); await a.pose({ armL: [-0.95, 0, -0.1], armR: [-0.95, 0, 0.1], body: [0.17, 0, 0] }, 0.14 * t, 'heavy'); slow(0.2); blow(c, hd * 0.5, 1.4); accent(P(c, -0.2, 0, 0.6), [1, 0.7, 0.4], 20, 0.5);
      r.release(function (b) { var up = b.y / hd; return V(c.d.x * (2.2 + Math.random() * 2.2) + (Math.random() - 0.5) * 2, 0.5 + up * 1.6, c.d.z * (2.2 + Math.random() * 2.2) + (Math.random() - 0.5) * 2); }, 10); await wait(0.75 * t); slow(1, 0.35); a.pose({ armL: [0, 0, 0], armR: [0, 0, 0], body: [0, 0, 0] }, 0.8 * t); Snd.play('grind', 0.7); await wait(0.4 * t);
    },

    /* Queen: never touches them. */
    queen: async function (c) {
      var a = c.a, t = c.t, m = MAGIC[a.skin], hd = c.v.height, r, grip = V(c.vt.x, hd * 0.5, c.vt.z), orb = function () { return a.orb.getWorldPosition(V(0, 0, 0)); }, st = c.stand;
      shot([V(st.x + c.d.x * 1.15 + c.s.x * 0.5, 1.18, st.z + c.d.z * 1.15 + c.s.z * 0.5), V(st.x, 1.16, st.z), 30], [V(st.x + c.d.x * 0.95 + c.s.x * 0.35, 1.02, st.z + c.d.z * 0.95 + c.s.z * 0.35), V(st.x, 1.26, st.z), 27], 1.35 * t, { blur: 1.1 }); Snd.play('charge', 1.2 * t);
      a.pose({ armL: [-0.75, 0.25, 0.55], armR: [-0.75, -0.25, -0.55], head: [-0.1, 0, 0], body: [-0.05, 0, 0] }, 1.0 * t, 'inOut'); var oh = a.orbHome; run(1.2 * t, function (k) { a.eyes(1 + 1.2 * k); a.orb.position.set(oh.x, oh.y + 0.36 * k, oh.z + 0.12 * k); var o = orb(); World.accent.position.copy(o); World.accent.color.setRGB(m[0], m[1], m[2]); World.accent.intensity = 2.6 * k; if (Math.random() < 0.7) FX.motes(o.x, o.y, o.z, { count: 1, spread: 0.4, color: m, pull: o, life: 0.6 }); }, 'inOut'); await wait(1.25 * t);
      r = breakUp(c, 0); Snd.play('beam', 1.5 * t); shot([P(c, -0.55, 2.1, 0.45), P(c, -0.6, 0, 0.85), 40], [P(c, -0.1, 1.95, 0.62), P(c, -0.22, 0, 1.12), 36], 1.65 * t, { blur: 0.45 }); FX.beam(orb, function () { return grip; }, 1.6 * t, m, 0.07); FX.beam(orb, function () { return grip; }, 1.55 * t, m, 0.035);
      var spin = new T.Quaternion(), e = V(0, 0, 0); function hold(k, h, ang) { grip.y = hd * 0.5 + h; spin.setFromAxisAngle(UP, ang); World.accent.position.copy(grip); World.accent.intensity = 5; r.bits.forEach(function (b, i) { e.copy(b.home); e.x -= c.vt.x; e.z -= c.vt.z; e.y -= hd * 0.5; e.applyQuaternion(spin).multiplyScalar(1 + k * (0.75 + 0.25 * Math.sin(i * 2.4))); b.m.position.set(c.vt.x + e.x, grip.y + e.y, c.vt.z + e.z); b.m.quaternion.copy(b.hq).premultiply(spin); }); r.heat(1.6 * k, m); }
      FX.dust(c.vt.x, 0.05, c.vt.z, { count: 14, size: 1 }); await run(1.15 * t, function (k) { hold(0.42 * k, 0.72 * k, k * 2.6); }, 'inOut'); Snd.play('crack');
      a.pose({ armL: [-1.2, -0.2, 0.05], armR: [-1.2, 0.2, -0.05], head: [0.1, 0, 0] }, 0.3 * t, 'heavy'); await run(0.3 * t, function (k) { hold(0.42 - 0.62 * k, 0.72, 2.6 + k * 1.5); }, 'heavy');
      slow(0.25); a.pose({ armL: [-0.1, 0, 0.35], armR: [-0.1, 0, -0.35], body: [0.1, 0, 0] }, 0.2 * t, 'heavy'); Snd.play('whoosh', 0.2); await run(0.13 * t, function (k) { hold(-0.2, 0.72 - 0.78 * k, 4.1); }, 'in'); flash(0.7, 0.35);
      blow(c, 0.25, 1.25); FX.sparks(c.vt.x, 0.3, c.vt.z, { count: 90, speed: 5.5, color: m, gravity: 3, life: 1.3 }); FX.ring(c.vt.x, c.vt.z, 3.2, m, 0.9); accent(V(c.vt.x, 0.5, c.vt.z), m, 34, 0.8); r.release(function (b) { var o = b.m.position, an = Math.atan2(o.x - c.vt.x, o.z - c.vt.z) + (Math.random() - 0.5), s = 1.6 + Math.random() * 2.2; return V(Math.sin(an) * s, 1.0 + Math.random() * 2.2, Math.cos(an) * s); }, 12); run(1.4, function (k) { r.heat(1.6 * (1 - k), m); }, 'out');
      shot([P(c, 0.35, 1.7, 0.3), P(c, -0.2, 0, 0.45), 40], [P(c, 0.35, 2.0, 0.42), P(c, -0.4, 0, 0.6), 38], 1.2 * t, { blur: 0.4 }); await wait(0.85 * t); slow(1, 0.35); run(0.6 * t, function (k) { a.orb.position.set(oh.x, oh.y + 0.36 * (1 - k), oh.z + 0.12 * (1 - k)); }); a.pose({ armL: [0, 0, 0], armR: [0, 0, 0], body: [0, 0, 0], head: [0, 0, 0] }, 0.6 * t); await wait(0.5 * t);
    },

    /* King: one stroke. The top half has time to notice. */
    king: async function (c) {
      var a = c.a, t = c.t, hd = c.v.height;
      shot([P(c, 0.35, 1.0, 0.35), P(c, -0.9, 0, 1.15), 40], [P(c, 0.5, 1.1, 0.28), P(c, -0.9, 0, 1.4), 40], 1.35 * t, { blur: 0.7 }); Snd.play('grind', 0.7 * t);
      await a.pose({ arms: [-3.35, 0, 0.12], body: [-0.12, 0.12, 0], head: [0.1, 0, 0] }, 0.85 * t, 'inOut'); Snd.play('draw'); var tp = a.tip(); FX.flash(tp.x, tp.y, tp.z, 0.16, [3, 3, 3.6], 0.3); await wait(0.3 * t, false);
      Snd.play('whoosh', 0.3); shot([P(c, 0.25, 2.0, 0.8), P(c, -0.32, 0, 0.92), 40], [P(c, 0.35, 1.75, 0.7), P(c, -0.14, 0, 0.8), 36], 2.0 * t, { blur: 0.6 }); var g = c.stand; a.moveTo(g.x + c.d.x * 0.12, g.z + c.d.z * 0.12, 0.2 * t, 'in'); await a.pose({ arms: [-1.02, 0, -0.1], body: [0.26, -0.18, 0], head: [-0.1, 0, 0] }, 0.2 * t, 'heavy');
      Snd.play('steel'); Snd.play('impact', 1.1); kick(0.08); flash(0.55, 0.2); var r = breakUp(c, 1.8), nrm = V(c.s.x * 0.55 + c.d.x * 0.12, 0.8, c.s.z * 0.55 + c.d.z * 0.12).normalize(), cy = hd * 0.56, hit = V(c.vt.x, cy, c.vt.z); FX.sparks(hit.x, hit.y, hit.z, { count: 110, speed: 6, dir: [c.s.x, 0.25, c.s.z], focus: 0.4, life: 1.2 }); accent(hit, [1, 0.72, 0.4], 26, 0.6); slow(0.14); await wait(0.25 * t);
      var top = r.bits.filter(function (b) { return (b.home.x - c.vt.x) * nrm.x + (b.home.y - cy) * nrm.y + (b.home.z - c.vt.z) * nrm.z > 0; }), slip = V(-c.s.x * nrm.y, nrm.x * c.s.x + nrm.z * c.s.z, -c.s.z * nrm.y).multiplyScalar(-1); slip.set(c.s.x, -(nrm.x * c.s.x + nrm.z * c.s.z) / nrm.y, c.s.z).normalize();
      Snd.play('grind', 0.8); await run(0.95 * t, function (k) { top.forEach(function (b) { b.m.position.copy(b.home).addScaledVector(slip, k * 0.34); }); r.heat(1.8 - k, HEAT[a.skin]); if (Math.random() < 0.4) FX.dust(c.vt.x + slip.x * 0.2, cy, c.vt.z + slip.z * 0.2, { count: 1, size: 0.5, rise: -0.6, alpha: 0.25 }); }, 'in', { real: true });
      slow(0.45, 0.2); r.release(function (b) { return top.indexOf(b) >= 0 ? V(slip.x * 1.25, slip.y * 0.8, slip.z * 1.25) : null; }, 1.4); await wait(0.42 * t, false); blow(c, hd * 0.35, 1.05); r.release(function (b) { return V((Math.random() - 0.5) * 1.6 + c.d.x * 0.7, 0.5 + Math.random() * 0.8, (Math.random() - 0.5) * 1.6 + c.d.z * 0.7); }, 6);
      await wait(0.5 * t); slow(1, 0.35); a.moveTo(g.x, g.z, 0.5 * t); a.pose({ arms: [0, 0, 0], body: [0, 0, 0], head: [0, 0, 0] }, 0.95 * t); await wait(0.95 * t, false); Snd.play('settle');
    }
  };
  var GAP = { pawn: 0.92, knight: 0.86, bishop: 1.75, rook: 0.84, queen: 1.95, king: 1.02 };

  /** Attacker takes victim, then stands on `dest` ({x, z}). */
  async function battle(a, v, dest) {
    var c = { a: a, v: v, at: a.root.position.clone(), vt: v.root.position.clone(), t: Cine.quick ? 0.62 : 1 }, dist = c.at.distanceTo(c.vt);
    c.d = c.vt.clone().sub(c.at).normalize(); var gap = Math.min(GAP[a.name], a.name === 'bishop' || a.name === 'queen' ? Math.max(dist, 1.25) : GAP[a.name]); c.stand = c.vt.clone().addScaledVector(c.d, -gap);
    var side = V(-c.d.z, 0, c.d.x), others = actors.filter(function (s) { return s !== a && s !== v; }), score = function (k) { var n = 0; others.forEach(function (s) { var dx = s.root.position.x - c.vt.x, dz = s.root.position.z - c.vt.z, al = dx * c.d.x + dz * c.d.z, sd = (dx * side.x + dz * side.z) * k; if (sd > 0.3 && sd < 2.6 && Math.abs(al + 0.3) < 1.2) n += 1 / sd; }); var ex = c.vt.x + side.x * k * 1.8, ez = c.vt.z + side.z * k * 1.8; return n - (ez < c.vt.z ? 0 : 0.25) + (Math.max(Math.abs(ex), Math.abs(ez)) > 6 ? 1 : 0); };
    c.s = side.multiplyScalar(score(1) <= score(-1) ? 1 : -1); c.blockers = others.map(function (s) { return { x: s.root.position.x, z: s.root.position.z, h: s.height }; }).concat([{ get x() { return a.root.position.x; }, get z() { return a.root.position.z; }, h: a.height * 0.8 }]);
    a.live(true); v.live(true); await begin([a, v]); var yaw = Math.atan2(c.d.x, c.d.z), H = a.height, at = c.at;
    if (!Cine.quick) {
      // eyes first
      shot([V(at.x + c.d.x * 1.25 + c.s.x * 0.62, H * 0.78, at.z + c.d.z * 1.25 + c.s.z * 0.62), V(at.x, H * 0.78, at.z), 27], [V(at.x + c.d.x * 1.0 + c.s.x * 0.42, H * 0.74, at.z + c.d.z * 1.0 + c.s.z * 0.42), V(at.x, H * 0.8, at.z), 24], 1.35, { blur: 1.3 });
      hero(V(at.x + c.d.x * 1.4 - c.s.x * 1.6, H + 1.1, at.z + c.d.z * 1.4 - c.s.z * 1.6), V(at.x, H * 0.7, at.z), 9); Snd.play('awaken'); FX.dust(at.x, H * 0.95, at.z, { count: 9, spread: 0.14, rise: -0.5, size: 0.55, alpha: 0.24, speed: 0.2 });
      run(0.5, function (k) { a.eyes(1.15 * k); }, 'out'); a.turn(yaw, 0.7); await wait(0.45, false); a.pose({ head: [0.08, 0, 0] }, 0.3); await wait(0.9); a.pose({ head: [0, 0, 0] }, 0.3);
    } else { a.eyes(1); a.turn(yaw, 0.18, 'out'); }
    var travel = c.at.distanceTo(c.stand), dur = (Cine.quick ? 0.16 + travel * 0.05 : 0.55 + travel * 0.13);
    v.turn(yaw + Math.PI, dur * 0.8);
    if (!Cine.quick) { var follow = function () { return V(a.root.position.x + c.d.x * 0.35, H * 0.55 + a.root.position.y * 0.7, a.root.position.z + c.d.z * 0.35); }, m1 = c.at.clone().lerp(c.stand, 0.45).addScaledVector(c.s, 2.3), m2 = c.stand.clone().addScaledVector(c.s, 1.95).addScaledVector(c.d, 0.4); m1.y = 0.62; m2.y = 0.42; shot([m1, follow, 40], [m2, follow, 37], dur + 0.12, { blur: 0.5, hand: 0.03 }); hero(V(c.vt.x - c.s.x * 1.9 + c.d.x * 0.7, 2.6, c.vt.z - c.s.z * 1.9 + c.d.z * 0.7), V(c.vt.x - c.d.x * 0.5, 0.7, c.vt.z - c.d.z * 0.5), 12); }
    if (a.name === 'knight') {
      Snd.play('hoof'); Snd.play('whoosh', dur); a.pose({ body: [-0.5, 0, 0], legL: [-1.0, 0, 0], legR: [-0.7, 0, 0], head: [0.2, 0, 0] }, dur * 0.35, 'out'); FX.dust(at.x, 0.03, at.z, { count: 16, size: 1, speed: 1.4 });
      var hop = Math.max(1.0, travel * 0.55); await a.moveTo(c.stand.x, c.stand.z, dur * 1.1, 'linear', function (k) { a.root.position.y = Math.sin(k * Math.PI) * hop; a.joints.body.rotation.x = lerp(-0.5, 0.18, k); }); a.root.position.y = 0; Snd.play('hoof'); Snd.play('settle'); kick(0.05); FX.dust(c.stand.x, 0.03, c.stand.z, { count: 20, size: 1.2, speed: 1.9 }); a.pose({ body: [0, 0, 0], legL: [0, 0, 0], legR: [0, 0, 0], head: [0, 0, 0] }, 0.16); await wait(0.14 * c.t, false);
    } else if (travel > 0.02) { var heavy = a.name === 'rook'; await slide(a, c.stand.x, c.stand.z, dur, heavy ? 'in' : 'inOut', { dust: heavy ? 1.2 : 0.8, fn: heavy ? function () { kick(0.012); } : null }); }
    if (!Cine.quick && travel > 1.4) { v.eyes(0.9); var hx = v.name === 'knight' ? 0.38 : 0, vy = v.height * (v.name === 'knight' ? 0.78 : 0.8); shot([P(c, -1.15 - hx, 0.5, vy * 0.94), P(c, -hx * 0.9, 0, vy), 29], [P(c, -1.0 - hx, 0.42, vy * 0.9), P(c, -hx * 0.9, 0, vy), 27], 0.62, { blur: 1.3 }); v.pose({ head: [-0.16, 0, 0] }, 0.3, 'out'); await wait(0.6); }

    await Fights[a.name](c);

    // the dust clears; the winner takes the square
    if (!Cine.quick) { hero(V(dest.x + c.d.x * 1.2 - c.s.x * 1.5, 2.6, dest.z + c.d.z * 1.2 - c.s.z * 1.5), V(dest.x, H * 0.7, dest.z), 11); shot([V(dest.x + c.d.x * 1.75 + c.s.x * 0.85, 0.24, dest.z + c.d.z * 1.75 + c.s.z * 0.85), function () { return V(a.root.position.x, H * 0.62, a.root.position.z); }, 40], [V(dest.x + c.d.x * 1.6 + c.s.x * 0.6, 0.5, dest.z + c.d.z * 1.6 + c.s.z * 0.6), function () { return V(a.root.position.x, H * 0.68, a.root.position.z); }, 36], 1.55, { blur: 0.7 }); }
    if (c.rubble) { var h0 = c.rubble.u.uHeat.value; run(0.5, function (k) { c.rubble.u.uHeat.value = lerp(h0, 0.35, k); }); c.rubble.vanish(Cine.quick ? 0.55 : 1.15); } FX.motes(c.vt.x, 0.2, c.vt.z, { count: 20, spread: 0.6, color: HEAT[a.skin], rise: 0.9 }); await wait(Cine.quick ? 0.12 : 0.35); await slide(a, dest.x, dest.z, Cine.quick ? 0.24 : 0.75); Snd.play('settle');
    run(0.5, function (k) { a.eyes(1.1 * (1 - k)); }, 'out'); a.turn(a.home, Cine.quick ? 0.18 : 0.5); await wait(Cine.quick ? 0.08 : 0.4);
    if (c.rubble && !c.rubble.gone) c.rubble.dispose(); v.dispose(); a.reset().place(dest.x, dest.z).live(true); await finish(); a.live(false);
  }

  /* --------------------------------------------------------- quiet moves */
  async function glide(s, x, z) {
    Cine.busy = true; var p = s.root.position, dist = Math.hypot(x - p.x, z - p.z), dur = 0.34 + Math.min(dist, 7) * 0.075; s.eyes(0.8);
    if (s.name === 'knight') { s.live(true); Snd.play('hoof'); s.pose({ body: [-0.4, 0, 0], legL: [-0.9, 0, 0], legR: [-0.6, 0, 0] }, dur * 0.35, 'out'); await s.moveTo(x, z, dur, 'soft', function (k) { p.y = Math.sin(k * Math.PI) * 0.75; s.joints.body.rotation.x = lerp(-0.4, 0.12, k); }); p.y = 0; Snd.play('hoof'); s.pose({ body: [0, 0, 0], legL: [0, 0, 0], legR: [0, 0, 0] }, 0.14); FX.dust(x, 0.03, z, { count: 10, size: 0.85, speed: 1.2 }); kick(0.02); await wait(0.14); }
    else { await slide(s, x, z, dur); kick(0.008); }
    Snd.play('settle'); s.reset().place(x, z); Stage.skipping = false; Cine.busy = false; refit();
  }
  async function castle(k, kx, r, rx) { Cine.busy = true; var z = k.root.position.z; k.eyes(0.8); r.eyes(0.8); var a = slide(k, kx, z, 0.8); r.live(true); r.pose({ armL: [-0.5, 0, 0.3], armR: [-0.5, 0, -0.3] }, 0.3); await Promise.all([a, slide(r, rx, z, 0.95)]); FX.ring((kx + rx) / 2, z, 1.6, [0.9, 0.62, 0.3], 0.7); Snd.play('settle'); kick(0.03); k.reset().place(kx, z); r.reset().place(rx, z); Stage.skipping = false; Cine.busy = false; refit(); }

  /** The pawn breaks open and something greater is assembled from the light. */
  async function promote(pawn, risen) {
    var p = pawn.root.position.clone(), q = Cine.quick, m = MAGIC[pawn.skin], f = V(0, 0, pawn.home ? -1 : 1), H = risen.height; pawn.live(true); risen.place(p.x, p.z).live(true); risen.root.visible = false; await begin([pawn, risen]);
    if (!q) { shot([V(p.x + 0.9, 0.35, p.z + f.z * 1.5), V(p.x, 0.65, p.z), 34], [V(p.x + 0.6, 0.55, p.z + f.z * 1.7), V(p.x, 0.75, p.z), 32], 1.3, { blur: 0.8 }); Snd.play('awaken'); run(0.9, function (k) { pawn.eyes(2 * k); pawn.glow(1.4 * k, m); }); pawn.pose({ armR: [-0.4, 0, -0.35], head: [-0.35, 0, 0], body: [-0.1, 0, 0] }, 0.9); await wait(1.0); }
    var r = new Statues.Rubble(pawn); r.heat(2.5, m); Snd.play('shatter'); Snd.play('impact', 0.8); flash(0.6); kick(0.05); FX.flash(p.x, 0.6, p.z, 1.4, m, 0.3); FX.sparks(p.x, 0.6, p.z, { count: 70, color: m, gravity: 1.5 }); r.release(function (b) { return V((b.home.x - p.x) * 7, 1.8 + Math.random() * 2, (b.home.z - p.z) * 7); }, 8); slow(0.4);
    var n = new Statues.Rubble(risen), seeds = n.bits.map(function () { var a = Math.random() * 6.283, d = 0.9 + Math.random() * 1.1; return { p: V(p.x + Math.cos(a) * d, 0.15 + Math.random() * 2.4, p.z + Math.sin(a) * d), a: a }; }), ax = V(0.4, 1, 0.2).normalize(), qq = new T.Quaternion(), D = q ? 0.7 : 1.9; n.heat(2.8, m);
    if (!q) shot([V(p.x + 1.5, 0.45, p.z + f.z * 2.0), V(p.x, H * 0.5, p.z), 42], [V(p.x - 0.9, 0.35, p.z + f.z * 2.2), V(p.x, H * 0.62, p.z), 36], D + 1.3, { blur: 0.45 }); Snd.play('gather', D); Snd.play('ascend'); r.vanish(D * 0.7);
    var pt = V(0, 0, 0); await run(D, function (k) { World.accent.position.set(p.x, H * 0.6, p.z); World.accent.color.setRGB(m[0], m[1], m[2]); World.accent.intensity = 14 * k; n.bits.forEach(function (b, i) { var l = Math.max(0, Math.min(1, k * 1.5 - (b.y / H) * 0.5)), e = Stage.Ease.inOut(l), s = seeds[i], w = (1 - e) * 5; pt.set(p.x + Math.cos(s.a + w) * Math.hypot(s.p.x - p.x, s.p.z - p.z), s.p.y, p.z + Math.sin(s.a + w) * Math.hypot(s.p.x - p.x, s.p.z - p.z)); b.m.position.lerpVectors(pt, b.home, e); b.m.quaternion.copy(b.hq).premultiply(qq.setFromAxisAngle(ax, (1 - e) * 6)); b.m.scale.setScalar(Math.min(1, k * 6)); }); if (Math.random() < 0.7) FX.motes(p.x, H * 0.5, p.z, { count: 2, spread: 0.9, high: 0.9, color: m, pull: V(p.x, H * 0.5, p.z), life: 0.6 }); }, 'linear', { real: true });
    n.dispose(); if (!r.gone) r.dispose(); Stage.scale = 1; risen.root.visible = true; Snd.play('impact', 1); Snd.play('bell'); flash(0.8, 0.5); kick(0.06); FX.ring(p.x, p.z, 3.4, m, 1.0); FX.dust(p.x, 0.05, p.z, { count: 20, size: 1.2, speed: 2 }); run(1.1, function (k) { risen.glow(2.2 * (1 - k), m); risen.eyes(2 * (1 - k * 0.6)); }, 'out'); accent(V(p.x, H, p.z), m, 26, 1.0); await wait(q ? 0.25 : 1.3); pawn.dispose(); risen.reset().place(p.x, p.z).live(true); await finish(); risen.live(false);
  }

  /** Checkmate: the sword falls, then the crown. */
  async function checkmate(king, killers, won) {
    var p = king.root.position.clone(), f = V(0, 0, king.home ? -1 : 1), H = king.height, was = Cine.quick; Cine.quick = false; king.live(true); await begin([king]); hero(V(p.x - 1.8, 3.2, p.z + f.z * 1.6), V(p.x, 1.1, p.z), 15); Snd.play('bell');
    killers.forEach(function (s) { s.eyes(1.6); var d = V(p.x - s.root.position.x, 0, p.z - s.root.position.z); if (s.root.visible) s.turn(Math.atan2(d.x, d.z), 0.9); });
    var B = function (x, y, z) { return V(p.x + x, y, p.z + f.z * z); }; shot([B(2.6, 2.5, 3.6), B(0, 0.8, 0), 40], [B(1.6, 1.6, 2.5), B(0, 1.0, 0), 34], 2.2, { blur: 0.45 }); await wait(2.1);
    shot([B(0.45, 1.32, 1.05), B(0, 1.28, 0), 27], [B(0.3, 1.2, 0.95), B(0, 1.3, 0), 24], 1.7, { blur: 1.3 }); king.eyes(1); king.pose({ head: [-0.12, 0.15, 0] }, 0.5); await wait(0.7); run(0.9, function (k) { king.eyes((1 - k) * (0.6 + 0.4 * Math.sin(k * 40))); }, 'linear'); king.pose({ head: [0.42, 0, 0] }, 0.9, 'soft'); await wait(1.0);
    // hands open, the sword topples
    var sw = king.joints.sword, gd = king.joints.guard, pivot = new T.Group(); king.root.updateMatrixWorld(true); [sw, gd].forEach(function (j) { if (j) { var w = new T.Matrix4().copy(j.matrixWorld); j.parent.remove(j); w.decompose(j.position, j.quaternion, j.scale); pivot.add(j); j.position.x -= p.x; j.position.z -= p.z + f.z * 0.25; } }); pivot.position.set(p.x, 0, p.z + f.z * 0.25); Stage.scene.add(pivot);
    shot([B(1.15, 0.28, 1.5), B(0.1, 0.45, 0.3), 38], [B(1.25, 0.2, 1.55), B(0.2, 0.2, 0.5), 38], 1.8, { blur: 0.6 }); Snd.play('grind', 0.4); await king.pose({ arms: [0.1, 0, 0] }, 0.4); slow(0.55); await run(0.7, function (k) { pivot.rotation.z = -1.42 * k; pivot.position.x = p.x + 0.1 * k; pivot.position.y = 0.03 * k - 0.1 * k * k; }, 'in'); Snd.play('clang'); kick(0.03); FX.sparks(p.x + 0.7, 0.04, p.z + f.z * 0.25, { count: 26, speed: 2.4 }); await run(0.16, function (k) { pivot.rotation.z = -1.42 + 0.1 * Math.sin(k * Math.PI); }, 'linear'); Snd.play('ting'); await run(0.1, function (k) { pivot.rotation.z = -1.42 + 0.04 * Math.sin(k * Math.PI); }, 'linear'); Snd.play('ting'); slow(1, 0.2); await wait(0.45);
    // cracks climb, then he comes apart from the ground up
    var crown = king.joints.crown, cw = new T.Matrix4().copy((king.root.updateMatrixWorld(true), crown.matrixWorld)); crown.parent.remove(crown); var cg = new T.Group(); Stage.scene.add(cg); var hold = new T.Group(); cg.add(hold); hold.add(crown); crown.position.set(0, -king.lib.parts.crown.pivot[1] * 0 - 0.19, 0); crown.rotation.set(0, 0, 0); cw.decompose(cg.position, cg.quaternion, cg.scale); cg.position.y += 0.19;
    shot([B(0.5, 0.3, 1.5), B(0, 0.95, 0), 42], [B(0.3, 0.18, 1.7), B(0, 0.85, 0), 40], 2.6, { blur: 0.5 }); var r = new Statues.Rubble(king); r.onhit = function (b, v) { Snd.play('hit', v); FX.dust(b.m.position.x, 0.04, b.m.position.z, { count: 1, size: 0.7, alpha: 0.22 }); }; r.blockers = actors.filter(function (s) { return s !== king; }).map(function (s) { return { x: s.root.position.x, z: s.root.position.z, h: s.height }; }); Snd.play('crack'); await run(0.9, function (k) { r.crack(0.24 * k); r.heat(1.8 * k, won ? HEAT.ivory : HEAT.onyx); if (Math.random() < 0.3) { Snd.play('hit', 1.5); FX.dust(p.x, 1.2 * k, p.z, { count: 1, size: 0.4, rise: -0.4 }); } }, 'linear');
    Snd.play('impact', 0.8); Snd.play('shatter'); kick(0.07); slow(0.42); var cv = { v: 0, x: 0.1, spin: 0, roll: false }; FX.dust(p.x, 0.1, p.z, { count: 30, size: 1.5, speed: 1.4, alpha: 0.4 }); FX.chips(p.x, 0.7, p.z, { count: 40, skin: king.skin }); r.release(function (b) { return V((b.home.x - p.x) * 1.6 + (Math.random() - 0.5) * 0.5, -0.2, (b.home.z - p.z) * 1.6 + (Math.random() - 0.5) * 0.5); }, 2.2); run(1.6, function (k) { r.heat(1.8 * (1 - k), won ? HEAT.ivory : HEAT.onyx); }, 'out');
    var bounce = 0, fall = run(3.6, function (k, dt) { cv.v -= 6.4 * dt; cg.position.y += cv.v * dt; if (cg.position.y < 0.082) { cg.position.y = 0.082; if (cv.v < -0.35) { Snd.play(bounce++ ? 'ting' : 'clang'); FX.sparks(cg.position.x, 0.03, cg.position.z, { count: bounce > 2 ? 3 : 12, speed: 1.6 }); cv.v *= -0.36; } else cv.v = 0; cv.roll = true; } var sp = cv.roll ? Math.max(0, 0.95 * (1 - k * 1.08)) : 0.1; cg.position.x += sp * dt * 0.62; cg.position.z += f.z * sp * dt * 0.85; hold.rotation.x = lerp(hold.rotation.x, cv.roll ? 1.32 : 0.6, Math.min(1, dt * 5)); cg.rotation.y -= sp * dt * 5.2; }, 'linear');
    await wait(1.0); slow(0.8, 0.3); shot([B(1.1, 0.16, 2.2), function () { return cg.position; }, 30], [B(0.95, 0.24, 2.0), function () { return cg.position; }, 24], 2.7, { blur: 1.2 }); await fall; slow(1); Snd.play(won ? 'victory' : 'defeat');
    shot([cg.position.clone().add(V(0.5, 0.35, f.z * 0.9)), cg.position.clone(), 30], [cg.position.clone().add(V(1.6, 3.4, f.z * 4.4)), V(p.x * 0.5, 0.3, 0), 42], 2.6, { blur: 0.35, ease: 'inOut' }); await wait(2.3);
    Cine.quick = was; Cine.wreck = { rubble: r, extra: [pivot, cg] }; king.dispose(); await finish(true); view.menu = 1;
  }
  function clearWreck() { var w = Cine.wreck; if (!w) return; if (!w.rubble.gone) w.rubble.dispose(); w.extra.forEach(function (g) { Stage.scene.remove(g); }); Cine.wreck = null; }

  /* --------------------------------------------------------- the opening */
  /** `card(text, seconds)` shows a line of on-screen text. */
  async function opening(card, title) {
    Cine.busy = true; Cine.film = true; Cine.quick = false; cast = []; var W = actors.filter(function (s) { return s.colour === 1; }), B = actors.filter(function (s) { return s.colour !== 1; }), find = function (l, n) { return l.filter(function (s) { return s.name === n; })[0]; }; document.body.classList.add('is-film'); actors.forEach(function (s) { s.reset(); });
    var L = World.level, lights = function (key, fill, rim, d) { var a = L.key, b = L.fill, c = L.rim; return run(d, function (k) { L.key = lerp(a, key, k); L.fill = lerp(b, fill, k); L.rim = lerp(c, rim, k); }, 'soft', { real: true }); };
    World.light(0); L.key = 0; L.fill = 0; L.rim = 0; World.sweep.value = 1; World.shaft.uniforms.k.value = 0; Stage.scene.environmentIntensity = 0.12; film.fade = 1; film.vignette = 0.6; film.exposure = 1; Snd.play('overture');
    var pair = function (i) { return function () { [i, i + 1].forEach(function (j) { var b = World.braziers[j]; run(0.7, function (k) { b.on = Math.min(1, k * 1.0) + Math.sin(k * Math.PI) * 0.7; }, 'out'); FX.sparks(b.x, b.y, b.z, { count: 24, speed: 2, up: 2, gravity: 1, life: 1.4 }); }); Snd.play('ignite'); kick(0.02); }; };
    // I. darkness, and a corridor of fires waking one pair at a time
    run(1.6, function (k) { film.fade = 1 - k; }, 'soft', { real: true }); run(5, function (k) { World.shaft.uniforms.k.value = 1.5 * k; }, 'soft', { real: true }); lights(140, 0, 0.5, 4);
    shot([V(1.3, 0.35, 27), V(0, 1.6, 8), 44], [V(0.35, 1.15, 12.5), V(0, 1.5, 0), 40], 6.6, { blur: 0.2, ease: 'soft', hand: 0.02 }); card('Beneath the castle there is a hall', 2.8); await wait(1.5); [8].forEach(function (i) { pair(i)(); }); await wait(1.1); pair(4)(); await wait(1.1); pair(0)(); run(2, function (k) { World.candles.on = k; Stage.scene.environmentIntensity = 0.12 + 0.75 * k; }, 'soft', { real: true }); await wait(0.9); pair(2)(); await wait(0.6); pair(6)(); pair(10)(); await wait(1.2);
    // II. along the ivory line, eyes opening as we pass
    lights(520, 120, 1.2, 0.8); var row = W.filter(function (s) { return s.name === 'pawn'; }).sort(function (a, b) { return b.root.position.x - a.root.position.x; }); card('where two armies have stood for a thousand years', 3); W.forEach(function (s) { s.live(true); });
    shot([V(3.9, 0.86, 1.05), V(3.0, 0.72, 2.5), 30], [V(-1.4, 0.92, 0.95), V(-2.3, 0.76, 2.5), 30], 4.0, { blur: 0.95, focus: function () { return V(cam.t.x, 0.8, 2.5); }, ease: 'soft' }); row.forEach(function (s, i) { wait(0.25 + i * 0.42).then(function () { if (Stage.skipping) return; run(0.4, function (k) { s.eyes(0.9 * k); }, 'out'); s.pose({ head: [-0.06, (i % 2 ? 0.12 : -0.12), 0] }, 0.6); FX.dust(s.root.position.x, 0.95, s.root.position.z, { count: 3, spread: 0.08, size: 0.4, rise: -0.5, alpha: 0.24, speed: 0.15 }); Snd.play('hit', 1); }); }); await wait(3.9);
    // III. the black king
    B.forEach(function (s) { s.live(true); }); var k1 = find(B, 'king'), kx = k1.root.position; hero(V(kx.x - 1.9, 2.8, kx.z + 1.4), V(kx.x, 1.2, kx.z), 13); card('waiting', 2.2); shot([V(kx.x + 0.9, 0.5, kx.z + 0.62), V(kx.x, 0.9, kx.z), 36], [V(kx.x + 0.42, 1.12, kx.z + 0.66), V(kx.x, 1.3, kx.z), 32], 3.4, { blur: 1.0, ease: 'inOut' }); cast = [k1]; await wait(1.5); Snd.play('awaken'); run(0.35, function (k) { k1.eyes(1.7 * k); }, 'out'); k1.pose({ head: [-0.1, 0.42, 0] }, 1.0, 'soft'); FX.dust(kx.x, 1.45, kx.z, { count: 8, spread: 0.12, rise: -0.6, size: 0.5, alpha: 0.28 }); await wait(1.85);
    // IV. rise over the board as the light races through the seams
    cast = []; World.hero.intensity = 0; B.forEach(function (s) { s.eyes(1); }); lights(900, 300, 1.5, 2.2); run(2.6, function (k) { World.sweep.value = k; }, 'linear', { real: true }); Snd.play('impact', 0.7); shot([V(0, 1.1, 5.4), V(0, 0.4, 0), 44], [V(-3.4, 6.3, 7.6), V(0, 0, 0), 42], 4.4, { blur: 0, ease: 'inOut' }); await wait(1.3); title(true); kick(0.03); Snd.play('bell'); await wait(3.0);
    title(false); actors.forEach(function (s) { s.pose({ head: [0, 0, 0] }, 0.6); }); run(0.8, function (k) { actors.forEach(function (s) { s.eyes(0.9 * (1 - k)); }); }); await wait(0.5); card('');
    Cine.film = false; ready(); Stage.skipping = false; Cine.busy = false; document.body.classList.remove('is-film');
  }
  /** Lights up, statues at rest: the state every game starts from. */
  function ready() { World.light(1); World.level.key = 900; World.level.fill = 330; World.level.rim = 1.5; World.sweep.value = 1; World.shaft.uniforms.k.value = 1; Stage.scene.environmentIntensity = 1.25; World.hero.intensity = World.accent.intensity = 0; Object.assign(film, { fade: 0, flash: 0, blur: 0, vignette: 0.42, exposure: 1 }); Stage.scale = 1; cam.hand = 0; cam.shake = 0; cam.roll = 0; actors.forEach(function (s) { s.reset(); }); }

  /* menu: a slow orbit while the player chooses */
  var menuT = 2.2;
  function update(dt, real) {
    if (view.menu && !Cine.busy) { menuT += real * 0.06; var tall = Stage.camera.aspect < 0.8, R = tall ? 13.5 : 9.2; if (view.menu === 1) { view.menu = 2; menuT = Math.atan2(cam.p.x, cam.p.z); } n3.set(Math.sin(menuT) * R, tall ? 5.4 : 3.7, Math.cos(menuT) * R); var k = 1 - Math.exp(-1.6 * real), off = tall || Stage.width < 700 ? 0 : -2.3; cam.p.lerp(n3, k); cam.t.lerp(look.set(Math.cos(menuT) * off, tall ? -1.6 : 0.2, -Math.sin(menuT) * off), k); cam.fov = lerp(cam.fov, 38, k); cam.wide = false; cam.roll = 0; }
    applyCamera(real);
  }

  var Cine = WC.Cinema = {
    cam: cam, view: view, busy: false, quick: false, calm: false, inset: null, battle: battle, glide: glide, castle: castle, promote: promote, checkmate: checkmate, opening: opening, ready: ready, clearWreck: clearWreck,
    actors: function (l) { actors = l; }, refit: refit, toPlay: toPlay, update: update, playView: playView,
    menu: function (on) { view.menu = on ? 1 : 0; if (!on) { Cine.busy = true; return toPlay(1.5).then(function () { Stage.skipping = false; Cine.busy = false; refit(); }); } return Promise.resolve(); }
  };
})(window);

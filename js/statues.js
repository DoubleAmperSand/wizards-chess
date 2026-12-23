/*
 * Wizard's Chess - the statues.
 * Unpacks the sculpted models, hinges their parts, and breaks them into the
 * pre-cut solid chunks when they are destroyed.
 */
(function (global) {
  'use strict';

  var T = global.THREE, WC = global.WC, Stage = WC.Stage, World = WC.World, E = WC.Engine;
  var NAMES = { 1: 'pawn', 2: 'knight', 3: 'bishop', 4: 'rook', 5: 'queen', 6: 'king' };
  var library = {}, glowTex, V = function (x, y, z) { return new T.Vector3(x, y, z); };

  /* --------------------------------------------------------------- unpack */
  function decode(k, D, pivot) {
    var raw = new Uint8Array(k.n * 12); T.MeshoptDecoder.decodeVertexBuffer(raw, k.n, 12, D.subarray(k.v[0], k.v[0] + k.v[1]));
    var u16 = new Uint16Array(raw.buffer), i8 = new Int8Array(raw.buffer), P = new Float32Array(k.n * 3), N = new Int8Array(k.n * 4), A = new Uint8Array(k.n * 4), s = k.s / 65535;
    for (var v = 0; v < k.n; v++) {
      P[v * 3] = k.lo[0] + u16[v * 6] * s; P[v * 3 + 1] = k.lo[1] + u16[v * 6 + 1] * s; P[v * 3 + 2] = k.lo[2] + u16[v * 6 + 2] * s;
      N[v * 4] = i8[v * 12 + 6]; N[v * 4 + 1] = i8[v * 12 + 7]; N[v * 4 + 2] = i8[v * 12 + 8]; A[v * 4] = raw[v * 12 + 9]; A[v * 4 + 1] = raw[v * 12 + 10]; A[v * 4 + 2] = raw[v * 12 + 11];
    }
    function index(count, at) { var out = new Uint32Array(count); T.MeshoptDecoder.decodeIndexBuffer(new Uint8Array(out.buffer), count, 4, D.subarray(at[0], at[0] + at[1])); return new T.BufferAttribute(out, 1); }
    function geo(idx) { var g = new T.BufferGeometry(); g.setAttribute('position', pos); g.setAttribute('normal', nor); g.setAttribute('aux', aux); g.setIndex(idx); return g; }
    var pos = new T.BufferAttribute(P, 3), nor = new T.BufferAttribute(N, 4, true), aux = new T.BufferAttribute(A, 4, true);
    return { hi: geo(index(k.ni, k.i)), lo: k.l ? geo(index(k.nl, k.l)) : null };
  }
  /** Give hand-built geometry the same attributes the sculpted parts carry. */
  function dress(g, ao) {
    if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv'); var n = g.attributes.position.count, src = g.attributes.normal, N = new Int8Array(n * 4), A = new Uint8Array(n * 4), P = g.attributes.position;
    for (var i = 0; i < n; i++) { N[i * 4] = src.getX(i) * 127; N[i * 4 + 1] = src.getY(i) * 127; N[i * 4 + 2] = src.getZ(i) * 127; A[i * 4] = ao ? ao(P.getX(i), P.getY(i), P.getZ(i)) * 255 : 255; A[i * 4 + 1] = 128; }
    g.setAttribute('normal', new T.BufferAttribute(N, 4, true)); g.setAttribute('aux', new T.BufferAttribute(A, 4, true));
    var idx = new Uint32Array(n); for (i = 0; i < n; i++) idx[i] = i; g.setIndex(new T.BufferAttribute(idx, 1)); return g;
  }
  function plinth(r) {
    var p = [[0, 0], [r - 0.012, 0], [r, 0.012], [r, 0.036], [r - 0.012, 0.047], [r - 0.032, 0.051], [r - 0.032, 0.059], [r - 0.016, 0.064], [r - 0.012, 0.074], [r - 0.016, 0.086], [r - 0.03, 0.093], [r - 0.034, 0.104], [r - 0.042, 0.111], [0, 0.112]];
    return dress(new T.LatheGeometry(p.map(function (q) { return new T.Vector2(q[0], q[1]); }), 56), function (x, y, z) { var d = Math.hypot(x, z); return Math.min(y < 0.003 ? 0.3 : 0.62 + y * 3, y > 0.108 ? 0.35 + 0.65 * d / r : 1); });
  }
  /** A ground steel blade: two bevels, a central ridge, a real point. */
  function blade(len, w, t, dir) {
    var tip = w * 3.4, ring = function (y, k) { return [[w * k, y, 0], [0, y, t * k], [-w * k, y, 0], [0, y, -t * k]]; };
    var a = ring(0, 1), b = ring(dir * (len - tip), 0.78), c = [0, dir * len, 0], v = [], tri = function (p, q, r) { dir > 0 ? v.push.apply(v, p.concat(q, r)) : v.push.apply(v, p.concat(r, q)); };
    for (var i = 0; i < 4; i++) { var j = (i + 1) % 4; tri(a[j], a[i], b[i]); tri(a[j], b[i], b[j]); tri(b[j], b[i], c); }
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return dress(g);
  }

  var gold = { ivory: [1.0, 0.70, 0.30], onyx: [0.78, 0.42, 0.20] };
  function metal(color, rough) {
    var m = new T.MeshStandardMaterial({ color: new T.Color(color[0], color[1], color[2]), metalness: 1, roughness: rough, envMapIntensity: 1.5 });
    m.onBeforeCompile = function (sh) {
      sh.uniforms.tA = World.texA;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aux;varying vec4 vAux;varying vec3 vOP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAux=aux;vOP=position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tA;varying vec4 vAux;varying vec3 vOP;')
        .replace('#include <map_fragment>', 'float gr=texture2D(tA,vOP.xy*2.3+vOP.z).z;diffuseColor.rgb*=mix(.22,1.,smoothstep(.1,.9,vAux.x))*(.75+.5*gr);')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(roughness+(gr-.5)*.5+(1.-vAux.x)*.35,.08,1.);');
    };
    m.customProgramCacheKey = function () { return 'metal'; }; return m;
  }

  var shared = {};
  function build(name, D) {
    var meta = WC.Models.meta[name], lib = library[name] = { meta: meta, parts: {}, chunks: [] }, S = meta.scale;
    Object.keys(meta.parts).forEach(function (p) { var k = meta.parts[p], g = decode(k, D); lib.parts[p] = { hi: g.hi, lo: g.lo, pivot: k.pivot, parent: k.parent || (p === 'body' ? null : 'body'), mat: k.mat || 'stone' }; });
    var base = plinth(meta.plinth); lib.plinth = base;
    if (meta.hilt) {
      var king = name === 'king', b = king ? blade(0.60 * S, 0.031 * S, 0.0105 * S, -1) : blade(0.43 * S, 0.0225 * S, 0.0085 * S, 1), h = meta.hilt;
      b.translate(0, (king ? -0.128 : 0.022) * S, 0); b.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(h[3], h[4], h[5], 'ZYX')).setPosition(h[0], h[1], h[2]));
      if (king) { var guard = [new T.BoxGeometry(0.21 * S, 0.024 * S, 0.03 * S), new T.CylinderGeometry(0.0125 * S, 0.0125 * S, 0.13 * S, 12).translate(0, 0.065 * S, 0), new T.SphereGeometry(0.0185 * S, 14, 10).translate(0.105 * S, 0, 0), new T.SphereGeometry(0.0185 * S, 14, 10).translate(-0.105 * S, 0, 0), new T.SphereGeometry(0.026 * S, 16, 12).translate(0, 0.142 * S, 0)].map(function (g) { g.translate(h[0], h[1] - 0.128 * S, h[2]); return dress(g); }); lib.parts.guard = { hi: T.mergeGeometries(guard), pivot: meta.parts.arms.pivot, parent: 'arms', mat: 'gold' }; lib.parts.guard.lo = lib.parts.guard.hi; }
      var arm = king ? 'arms' : 'armR'; lib.parts.sword = { hi: b, lo: b, pivot: meta.parts[arm].pivot, parent: arm, mat: 'steel' };
    }
    // at rest a statue is drawn as one merged mesh per material
    var by = { stone: [base], gold: [], steel: [] }; Object.keys(lib.parts).forEach(function (p) { by[lib.parts[p].mat].push(lib.parts[p].lo); });
    lib.rest = {}; Object.keys(by).forEach(function (m) { if (by[m].length) lib.rest[m] = T.mergeGeometries(by[m]); });
    lib.chunks = meta.chunks.map(function (k) { return { k: k, c: k.c, geo: null }; }); lib.data = D;
  }
  function chunkGeo(lib, ch) { if (!ch.geo) { ch.geo = decode(ch.k, lib.data).hi; ch.geo.translate(-ch.c[0], -ch.c[1], -ch.c[2]); ch.geo.computeBoundingSphere(); ch.r = ch.geo.boundingSphere.radius; } return ch.geo; }

  /* --------------------------------------------------------------- statue */
  function Statue(type, colour) {
    var name = this.name = NAMES[type], lib = this.lib = library[name], skin = this.skin = colour === E.WHITE ? 'ivory' : 'onyx', self = this;
    this.type = type; this.colour = colour; this.height = lib.meta.height;
    this.stone = World.stone(skin); this.stone.userData.u.uOff.value.set(Math.random() * 9, Math.random() * 9, Math.random() * 9);
    if (!shared[skin]) shared[skin] = { gold: metal(gold[skin], 0.3), steel: metal(skin === 'ivory' ? [0.72, 0.75, 0.80] : [0.34, 0.35, 0.39], 0.24) };
    var mats = { stone: this.stone, gold: shared[skin].gold, steel: shared[skin].steel };
    this.root = new T.Group(); this.fig = new T.Group(); this.root.add(this.fig); this.home = colour === E.WHITE ? Math.PI : 0; this.root.rotation.y = this.home;
    this.rest = new T.Group(); Object.keys(lib.rest).forEach(function (m) { self.rest.add(new T.Mesh(lib.rest[m], mats[m])); }); this.root.add(this.rest);
    this.joints = {}; this.meshes = [];
    var base = this.base = new T.Mesh(lib.plinth, this.stone); this.root.add(base); this.meshes.push(base);
    Object.keys(lib.parts).forEach(function (p) {
      var d = lib.parts[p], g = self.joints[p] = new T.Group(), par = d.parent && lib.parts[d.parent], m = new T.Mesh(d.hi, mats[d.mat]);
      g.position.set(d.pivot[0] - (par ? par.pivot[0] : 0), d.pivot[1] - (par ? par.pivot[1] : 0), d.pivot[2] - (par ? par.pivot[2] : 0));
      m.position.set(-d.pivot[0], -d.pivot[1], -d.pivot[2]); g.add(m); self.meshes.push(m);
    });
    Object.keys(lib.parts).forEach(function (p) { var q = lib.parts[p].parent; (q ? self.joints[q] : self.fig).add(self.joints[p]); });
    this.tint = colour === E.WHITE ? new T.Color(0.55, 0.85, 1.6) : new T.Color(1.7, 0.45, 0.10);
    this.eyeMat = new T.SpriteMaterial({ map: glowTex, color: 0x000000, blending: T.AdditiveBlending, depthWrite: false, transparent: true, fog: false }); this.sprites = [];
    lib.meta.eyes.forEach(function (e) { var s = new T.Sprite(self.eyeMat), pv = lib.parts[e[3]].pivot; s.position.set(e[0] - pv[0], e[1] - pv[1], e[2] - pv[2] + 0.012); s.scale.setScalar(0.058 * e[4]); s.visible = false; self.joints[e[3]].add(s); self.sprites.push(s); });
    if (lib.meta.orb) {
      this.orbMat = new T.MeshStandardMaterial({ color: 0x20262e, roughness: 0.08, metalness: 0.1, emissive: this.tint.clone(), emissiveIntensity: 0.5 });
      this.orb = new T.Mesh(new T.SphereGeometry(0.052, 24, 16), this.orbMat); var bp = lib.parts.body.pivot; this.orb.position.set(lib.meta.orb[0] - bp[0], lib.meta.orb[1] - bp[1], lib.meta.orb[2] - bp[2]); this.joints.body.add(this.orb); this.orbHome = this.orb.position.clone();
    }
    this.root.traverse(function (o) { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } o.layers.enable(Stage.MIRROR_LAYER); });
    this.live(false); Stage.scene.add(this.root);
  }
  /** Live statues use the jointed, full-detail rig; resting ones the cheap merge. */
  Statue.prototype.live = function (on) { this.isLive = on; this.rest.visible = !on; this.meshes.forEach(function (m) { m.visible = on; }); return this; };
  Statue.prototype.place = function (x, z) { this.root.position.set(x, 0, z); return this; };
  Statue.prototype.eyes = function (v) { this.eyeK = v; this.eyeMat.color.copy(this.tint).multiplyScalar(v); this.sprites.forEach(function (s) { s.visible = v > 0.01; }); if (this.orbMat) this.orbMat.emissiveIntensity = 0.5 + v * 3.5; return this; };
  Statue.prototype.glow = function (v, c) { var u = this.stone.userData.u; u.uGlow.value = v; if (c) u.uGlowC.value.setRGB(c[0], c[1], c[2]); return this; };
  Statue.prototype.reset = function () { var j = this.joints; Object.keys(j).forEach(function (k) { j[k].rotation.set(0, 0, 0); }); this.fig.position.set(0, 0, 0); this.fig.rotation.set(0, 0, 0); this.root.rotation.set(0, this.home, 0); this.root.position.y = 0; if (this.orb) this.orb.position.copy(this.orbHome); this.glow(0).eyes(0); this.root.visible = true; return this.live(false); };
  /** Swing joints to a pose: { armR: [x, y, z], body: [...] } in radians. */
  Statue.prototype.pose = function (target, dur, ease, opts) {
    var self = this, from = {}; Object.keys(target).forEach(function (k) { var j = k === 'fig' ? self.fig : self.joints[k]; if (j) from[k] = [j.rotation.x, j.rotation.y, j.rotation.z]; });
    return Stage.run(dur, function (t) { Object.keys(from).forEach(function (k) { var j = k === 'fig' ? self.fig : self.joints[k], a = from[k], b = target[k]; j.rotation.set(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t); }); }, ease || 'inOut', opts);
  };
  Statue.prototype.turn = function (yaw, dur, ease) { var r = this.root.rotation, a = r.y, d = Math.atan2(Math.sin(yaw - a), Math.cos(yaw - a)); return Stage.run(dur, function (k) { r.y = a + d * k; }, ease || 'inOut'); };
  Statue.prototype.moveTo = function (x, z, dur, ease, fn) { var p = this.root.position, ax = p.x, az = p.z; return Stage.run(dur, function (k, dt) { p.x = ax + (x - ax) * k; p.z = az + (z - az) * k; if (fn) fn(k, dt); }, ease || 'inOut'); };
  /** World position of a point given in the statue's own (rest-pose) space. */
  Statue.prototype.point = function (x, y, z, joint) {
    this.root.updateMatrixWorld(true); var v = V(x, y, z); if (!joint) return this.fig.localToWorld(v);
    var p = this.lib.parts[joint].pivot; return this.joints[joint].localToWorld(v.set(x - p[0], y - p[1], z - p[2]));
  };
  Statue.prototype.tip = function () { var t = this.lib.meta.tip, j = { pawn: 'sword', king: 'sword', bishop: 'staff' }[this.name]; return this.point(t[0], t[1], t[2], j); };
  Statue.prototype.dispose = function () { Stage.scene.remove(this.root); this.stone.dispose(); this.eyeMat.dispose(); if (this.orbMat) { this.orbMat.dispose(); this.orb.geometry.dispose(); } };

  /* --------------------------------------------------------------- rubble */
  var G = 6.4, tmp = V(), q = new T.Quaternion(), ax = V(), heaps = [];
  /** Replace a statue with its own broken pieces, still standing in place. */
  function Rubble(statue) {
    var lib = statue.lib, self = this, src = statue.stone.userData.u;
    this.mat = World.stone(statue.skin, { chunk: true, side: T.DoubleSide }); this.u = this.mat.userData.u; this.u.uOff.value.copy(src.uOff.value); this.statue = statue; this.active = false; this.age = 0;
    statue.root.updateMatrixWorld(true); var M = statue.root.matrixWorld, R = new T.Quaternion().setFromRotationMatrix(M);
    this.bits = lib.chunks.map(function (ch) {
      var m = new T.Mesh(chunkGeo(lib, ch), self.mat); m.position.set(ch.c[0], ch.c[1], ch.c[2]).applyMatrix4(M); m.quaternion.copy(R); m.castShadow = m.receiveShadow = true; m.layers.enable(Stage.MIRROR_LAYER); Stage.scene.add(m);
      return { m: m, home: m.position.clone(), hq: R.clone(), v: V(), w: V(), r: ch.r, y: ch.c[1], free: false, rest: 0 };
    });
    this.centre = statue.root.position.clone(); statue.root.visible = false; heaps.push(this);
  }
  Rubble.prototype.heat = function (v, c) { this.u.uHeat.value = v; if (c) this.u.uHeatC.value.setRGB(c[0], c[1], c[2]); };
  /** Open the fracture lines by a hair so light leaks out of them. */
  Rubble.prototype.crack = function (k) { var c = this.centre, h = this.statue.height * 0.5; this.bits.forEach(function (b) { if (b.free) return; tmp.set(b.home.x - c.x, (b.home.y - h) * 0.6, b.home.z - c.z); b.m.position.copy(b.home).addScaledVector(tmp, k * 0.16); }); };
  /** Let pieces go. `fn(bit, i)` returns a velocity, or null to leave it standing. */
  Rubble.prototype.release = function (fn, spin) { var self = this; this.active = true; this.bits.forEach(function (b, i) { if (b.free) return; var v = fn(b, i); if (!v) return; b.free = true; b.v.copy(v); var s = (spin === undefined ? 5 : spin); b.w.set((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s); }); return self; };
  Rubble.prototype.update = function (dt) {
    if (!this.active || dt <= 0) return; this.age += dt; var n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n, blockers = this.blockers || [];
    for (var i = 0; i < this.bits.length; i++) {
      var b = this.bits[i]; if (!b.free || b.rest > 0.4) continue; var p = b.m.position, r = b.r * 0.5;
      for (var s = 0; s < n; s++) {
        b.v.y -= G * h; p.addScaledVector(b.v, h); var o = Math.max(Math.abs(p.x), Math.abs(p.z)), floor = (o < 4.66 ? 0 : o < 5.5 ? -0.2 : o < 6.25 ? -0.48 : -0.78) + r * 0.72;
        for (var c = 0; c < blockers.length; c++) { var dx = p.x - blockers[c].x, dz = p.z - blockers[c].z, d = Math.hypot(dx, dz), lim = 0.3 + r; if (d < lim && p.y < blockers[c].h && d > 0.001) { var nx = dx / d, nz = dz / d, vn = b.v.x * nx + b.v.z * nz; p.x += nx * (lim - d); p.z += nz * (lim - d); if (vn < 0) { b.v.x -= 1.4 * vn * nx; b.v.z -= 1.4 * vn * nz; } } }
        if (p.y < floor) {
          p.y = floor; var hit = -b.v.y;
          if (hit > 1.1 && this.onhit) this.onhit(b, hit);
          b.v.y = hit > 0.45 ? hit * 0.26 : 0; b.v.x *= 0.72; b.v.z *= 0.72;
          b.w.multiplyScalar(0.74); b.w.x += b.v.z / Math.max(r, 0.05) * 0.16; b.w.z -= b.v.x / Math.max(r, 0.05) * 0.16;
          if (hit < 0.45 && b.v.length() < 0.12) { b.rest += h; b.w.multiplyScalar(0.6); }
        }
        var w = b.w.length(); if (w > 0.001) { ax.copy(b.w).divideScalar(w); q.setFromAxisAngle(ax, w * h); b.m.quaternion.premultiply(q); }
      }
    }
  };
  /** Crumble what is left into dust. */
  Rubble.prototype.vanish = function (dur) { var self = this; return Stage.run(dur, function (k) { self.u.uGone.value = Math.max(0.001, k); }, 'linear', { real: true }).then(function () { self.dispose(); }); };
  Rubble.prototype.dispose = function () { var i = heaps.indexOf(this); if (i >= 0) heaps.splice(i, 1); this.bits.forEach(function (b) { Stage.scene.remove(b.m); }); this.mat.dispose(); this.gone = true; };

  /* ----------------------------------------------------------- portraits */
  /** Small rendered portraits for the trays and the promotion chooser. */
  function portraits() {
    var out = {}, r = Stage.renderer, w = 132, h = 176, t = new T.WebGLRenderTarget(w, h, { samples: 4, type: T.UnsignedByteType }), sc = new T.Scene(), cam = new T.PerspectiveCamera(16, w / h, 0.1, 30), buf = new Uint8Array(w * h * 4);
    sc.environment = Stage.scene.environment; sc.environmentIntensity = 2.6; var a = new T.DirectionalLight(0xfff0dc, 5), b = new T.DirectionalLight(0x9cc4ff, 4); a.position.set(-2, 3, 3); b.position.set(3, 2, -2); sc.add(a, b);
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h; var c = cv.getContext('2d'), on = Stage.mirrorOn.value;
    [E.WHITE, E.BLACK].forEach(function (col) { for (var ty = 1; ty <= 6; ty++) {
      var s = new Statue(ty, col); Stage.scene.remove(s.root); sc.add(s.root); s.root.rotation.y = 0.5; var H = s.height; cam.position.set(0, H * 0.72, 5.0 + H * 1.5); cam.lookAt(0, H * 0.5, 0); r.setRenderTarget(t); r.setClearColor(0, 0); r.clear(); r.render(sc, cam); r.readRenderTargetPixels(t, 0, 0, w, h, buf);
      var im = c.createImageData(w, h); for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) { var i = (y * w + x) * 4, j = ((h - 1 - y) * w + x) * 4; for (var k = 0; k < 3; k++) im.data[i + k] = Math.pow(Math.min(1, buf[j + k] / 255 * 1.25), 1 / 2.2) * 255; im.data[i + 3] = buf[j + 3]; }
      c.putImageData(im, 0, 0); out[ty + ':' + col] = cv.toDataURL('image/png'); sc.remove(s.root); s.dispose();
    } });
    t.dispose(); Stage.mirrorOn.value = on; return out;
  }

  var Statues = {
    NAMES: NAMES, Statue: Statue, Rubble: Rubble, heaps: heaps, library: library,
    load: function () {
      return T.MeshoptDecoder.ready.then(function () {
        var bin = atob(WC.Models.data), D = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) D[i] = bin.charCodeAt(i); WC.Models.data = null;
        var cv = document.createElement('canvas'); cv.width = cv.height = 64; var c = cv.getContext('2d'), g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.16, '#fff'); g.addColorStop(0.32, 'rgba(255,255,255,.32)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); glowTex = new T.CanvasTexture(cv); Statues.glowTex = glowTex;
        Object.keys(WC.Models.meta).forEach(function (n) { build(n, D); });
      });
    },
    warm: function (name) { var l = library[name]; l.chunks.forEach(function (c) { chunkGeo(l, c); }); },
    portraits: function () { return (Statues.images = portraits()); },
    update: function (dt) { heaps.slice().forEach(function (h) { h.update(dt); }); }
  };
  WC.Statues = Statues;
})(window);

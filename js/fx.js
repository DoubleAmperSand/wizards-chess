/*
 * Wizard's Chess - dust, sparks, embers, stone chips and magic.
 */
(function (global) {
  'use strict';

  var T = global.THREE, WC = global.WC, Stage = WC.Stage, World = WC.World;
  var DUST = 220, LIT = 420, CHIPS = 260, dust, lit, chips, rings = [], beams = [], R = Math.random;
  var rr = function (a, b) { return a + R() * (b - a); };

  function system(n, additive) {
    var geo = new T.InstancedBufferGeometry(), q = new T.PlaneGeometry(1, 1), a = new Float32Array(n * 4), b = new Float32Array(n * 4), c = new Float32Array(n * 4);
    geo.index = q.index; geo.setAttribute('position', q.attributes.position); geo.setAttribute('uv', q.attributes.uv);
    geo.setAttribute('iA', new T.InstancedBufferAttribute(a, 4).setUsage(T.DynamicDrawUsage)); geo.setAttribute('iB', new T.InstancedBufferAttribute(b, 4).setUsage(T.DynamicDrawUsage)); geo.setAttribute('iC', new T.InstancedBufferAttribute(c, 4).setUsage(T.DynamicDrawUsage)); geo.instanceCount = 0;
    var m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? T.AdditiveBlending : T.NormalBlending, uniforms: { tA: World.texA },
      vertexShader: 'attribute vec4 iA,iB,iC;varying vec2 v;varying vec4 c;varying float s,ns;void main(){v=uv;c=iB;s=iC.w;vec4 p=viewMatrix*vec4(iA.xyz,1.);vec2 q=position.xy*iA.w;vec3 vv=(viewMatrix*vec4(iC.xyz,0.)).xyz;float l=length(vv.xy);' +
        (additive ? 'if(l>.0001){vec2 d=vv.xy/l;q=d*position.y*(iA.w+l)+vec2(-d.y,d.x)*position.x*iA.w;}' : 'float a=iC.w;q=mat2(cos(a),-sin(a),sin(a),cos(a))*q;') + 'p.xy+=q;ns=' + (additive ? 'smoothstep(.1,.6,-p.z)' : 'smoothstep(.55,2.6,-p.z)') + ';gl_Position=projectionMatrix*p;}',
      fragmentShader: 'uniform sampler2D tA;varying vec2 v;varying vec4 c;varying float s,ns;void main(){float d=length(v-.5)*2.;' + (additive ? 'float a=pow(max(0.,1.-d),1.7);gl_FragColor=vec4(c.rgb*c.a*a*ns,1.);' :
        'float n=texture2D(tA,v*.22+s*.37).y,m=texture2D(tA,v*.55-s*.21).z;float a=smoothstep(1.,.05,d+(n-.5)*1.5+(m-.5)*.35)*c.a*ns;gl_FragColor=vec4(c.rgb*(.65+.7*n)*(1.15-.35*v.y+.2),a);') + '}' });
    var mesh = new T.Mesh(geo, m); mesh.frustumCulled = false; mesh.renderOrder = additive ? 7 : 6; Stage.scene.add(mesh);
    return { n: n, p: [], geo: geo, a: a, b: b, c: c, mesh: mesh };
  }
  function flushSystem(S) {
    var i, n = S.p.length; if (S === dust) { var cam = Stage.camera.position; S.p.forEach(function (p) { p.d = (p.x - cam.x) * (p.x - cam.x) + (p.y - cam.y) * (p.y - cam.y) + (p.z - cam.z) * (p.z - cam.z); }); S.p.sort(function (a, b) { return b.d - a.d; }); }
    for (i = 0; i < n; i++) { var p = S.p[i], o = i * 4; S.a[o] = p.x; S.a[o + 1] = p.y; S.a[o + 2] = p.z; S.a[o + 3] = p.s; S.b[o] = p.r; S.b[o + 1] = p.g; S.b[o + 2] = p.b; S.b[o + 3] = p.a; if (S === dust) S.c[o + 3] = p.rot; else { S.c[o] = p.vx * p.st; S.c[o + 1] = p.vy * p.st; S.c[o + 2] = p.vz * p.st; } }
    S.geo.instanceCount = n; S.mesh.visible = n > 0; if (n) ['iA', 'iB', 'iC'].forEach(function (k) { S.geo.attributes[k].needsUpdate = true; });
  }
  function add(S, p) { if (Stage.skipping) return; if (S.p.length >= S.n) S.p.shift(); S.p.push(p); }

  var FX = {
    /** Rolling stone dust. */
    dust: function (x, y, z, o) {
      o = o || {}; var n = o.count || 10, c = o.color || [0.30, 0.285, 0.265];
      for (var i = 0; i < n; i++) { var a = R() * 6.283, v = rr(0.15, 1) * (o.speed || 0.8), k = rr(0.75, 1.15); add(dust, { x: x + rr(-1, 1) * (o.spread || 0.12), y: y + rr(0, 1) * (o.high || 0.1), z: z + rr(-1, 1) * (o.spread || 0.12), vx: Math.cos(a) * v + (o.dx || 0), vy: rr(0.1, 0.7) * (o.rise === undefined ? 0.5 : o.rise), vz: Math.sin(a) * v + (o.dz || 0), s: rr(0.18, 0.4) * (o.size || 1), gr: rr(0.35, 0.8) * (o.size || 1), life: 0, max: rr(0.9, 2.1) * (o.life || 1), r: c[0] * k, g: c[1] * k, b: c[2] * k, a0: (o.alpha || 0.34) * 0.62 * rr(0.6, 1), a: 0, rot: R() * 6, w: rr(-0.5, 0.5) }); }
    },
    sparks: function (x, y, z, o) {
      o = o || {}; var n = o.count || 40, c = o.color || [3.4, 1.7, 0.5], d = o.dir;
      for (var i = 0; i < n; i++) { var u = R() * 2 - 1, a = R() * 6.283, s = Math.sqrt(1 - u * u), v = Math.pow(R(), 1.6) * (o.speed || 5) + 0.4, vx = s * Math.cos(a), vy = u, vz = s * Math.sin(a), k = o.focus || 0; if (d) { vx = vx * (1 - k) + d[0] * k * 1.6; vy = vy * (1 - k) + d[1] * k * 1.6; vz = vz * (1 - k) + d[2] * k * 1.6; } add(lit, { x: x, y: y, z: z, vx: vx * v, vy: vy * v + (o.up || 0.6), vz: vz * v, s: rr(0.008, 0.02) * (o.size || 1), g0: o.gravity === undefined ? 6 : o.gravity, drag: o.drag || 1.1, st: 0.035, life: 0, max: rr(0.25, 1.1) * (o.life || 1), r: c[0], g: c[1], b: c[2], a0: 1, a: 1, bounce: true }); }
    },
    /** Slow drifting points of light: embers, magic, lit motes. */
    motes: function (x, y, z, o) {
      o = o || {}; var n = o.count || 10, c = o.color || [2.2, 1.1, 0.35];
      for (var i = 0; i < n; i++) add(lit, { x: x + rr(-1, 1) * (o.spread || 0.2), y: y + rr(-1, 1) * (o.high || o.spread || 0.2), z: z + rr(-1, 1) * (o.spread || 0.2), vx: rr(-1, 1) * (o.speed || 0.25), vy: rr(0.1, 1) * (o.rise || 0.4), vz: rr(-1, 1) * (o.speed || 0.25), s: rr(0.012, 0.034) * (o.size || 1), g0: 0, drag: 0.5, st: 0, life: 0, max: rr(0.8, 2.4) * (o.life || 1), r: c[0], g: c[1], b: c[2], a0: rr(0.4, 1), a: 0, sway: rr(0, 9), pull: o.pull || null });
    },
    flash: function (x, y, z, size, c, life) { add(lit, { x: x, y: y, z: z, vx: 0, vy: 0, vz: 0, s: size, g0: 0, drag: 0, st: 0, life: 0, max: life || 0.22, r: c[0], g: c[1], b: c[2], a0: 1, a: 1, pop: true }); },
    chips: function (x, y, z, o) {
      if (Stage.skipping) return; o = o || {}; var dark = o.skin === 'onyx';
      for (var i = 0; i < (o.count || 24); i++) { var a = R() * 6.283, v = rr(0.3, 1) * (o.speed || 2.4), c = chips.list[chips.next]; chips.next = (chips.next + 1) % CHIPS; c.on = true; c.age = 0; c.max = rr(2.2, 4.5); c.p.set(x + rr(-0.1, 0.1), y + rr(-0.1, 0.1), z + rr(-0.1, 0.1)); c.v.set(Math.cos(a) * v + (o.dx || 0), rr(0.3, 1) * (o.up || 2.2), Math.sin(a) * v + (o.dz || 0)); c.w.set(rr(-14, 14), rr(-14, 14), rr(-14, 14)); c.s = rr(0.008, 0.034) * (o.size || 1); c.rest = false; chips.mesh.setColorAt(c.i, dark ? CD : CL); } chips.mesh.instanceColor.needsUpdate = true;
    },
    /** A ring of force racing across the marble. */
    ring: function (x, z, radius, c, dur) {
      if (Stage.skipping) return; var m = new T.Mesh(ringGeo, ringMat.clone()); m.material.uniforms.tA = World.texA; m.material.uniforms.c = { value: new T.Vector3(c[0], c[1], c[2]) }; m.material.uniforms.k = { value: 0 }; m.position.set(x, 0.012, z); m.renderOrder = 3; Stage.scene.add(m); rings.push({ m: m, t: 0, d: dur || 0.7, r: radius });
    },
    /** A crackling ribbon of magic between two moving points. */
    beam: function (from, to, dur, c, width) {
      if (Stage.skipping) return; var g = new T.PlaneGeometry(1, 1, 40, 1), m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { tA: World.texA, uT: World.time, a: { value: new T.Vector3() }, b: { value: new T.Vector3() }, c: { value: new T.Vector3(c[0], c[1], c[2]) }, w: { value: width || 0.1 }, k: { value: 1 } },
        vertexShader: 'uniform vec3 a,b;uniform float w,uT;uniform sampler2D tA;varying vec2 v;void main(){v=vec2(position.x+.5,position.y);vec3 p=mix(a,b,v.x);vec3 d=normalize(b-a),e=normalize(cross(d,normalize(cameraPosition-p))),u=cross(d,e);float s=sin(v.x*3.1416);vec2 n=texture2D(tA,vec2(v.x*.35-uT*1.4,uT*.9)).yz-.5;p+=(e*n.x+u*n.y)*s*.55*min(1.,distance(a,b));p+=e*position.y*w*2.;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
        fragmentShader: 'uniform vec3 c;uniform float k,uT;uniform sampler2D tA;varying vec2 v;void main(){float d=abs(v.y)*2.,n=texture2D(tA,vec2(v.x*1.2-uT*2.6,v.y*.4)).z;float core=smoothstep(.16,.02,d),g=pow(max(0.,1.-d),2.4)*(.4+n);gl_FragColor=vec4((c*g*1.4+vec3(1.,.96,.9)*core*3.2)*k,1.);}' }));
      m.frustumCulled = false; m.renderOrder = 8; Stage.scene.add(m); beams.push({ m: m, t: 0, d: dur, from: from, to: to });
    },
    update: function (dt) {
      var i, p, S;
      for (i = dust.p.length - 1; i >= 0; i--) { p = dust.p[i]; p.life += dt; var k = p.life / p.max; if (k >= 1) { dust.p.splice(i, 1); continue; } var dr = Math.exp(-1.7 * dt); p.vx *= dr; p.vz *= dr; p.vy = p.vy * dr - 0.03 * dt; p.x += p.vx * dt; p.y = Math.max(p.s * 0.22 - 0.78 * (Math.max(Math.abs(p.x), Math.abs(p.z)) > 5 ? 1 : 0), p.y + p.vy * dt); p.z += p.vz * dt; p.s += p.gr * dt; p.rot += p.w * dt; p.a = p.a0 * Math.min(1, k * 7) * Math.pow(1 - k, 1.5); }
      S = lit; for (i = S.p.length - 1; i >= 0; i--) { p = S.p[i]; p.life += dt; var j = p.life / p.max; if (j >= 1) { S.p.splice(i, 1); continue; } var d2 = Math.exp(-p.drag * dt); p.vx *= d2; p.vz *= d2; p.vy = p.vy * d2 - p.g0 * dt; if (p.sway !== undefined) { p.vx += Math.sin(p.life * 3 + p.sway) * dt * 0.35; p.vz += Math.cos(p.life * 2.6 + p.sway) * dt * 0.35; } if (p.pull) { p.vx += (p.pull.x - p.x) * dt * 6; p.vy += (p.pull.y - p.y) * dt * 6; p.vz += (p.pull.z - p.z) * dt * 6; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.bounce && p.y < 0.01 && Math.abs(p.x) < 4.6 && Math.abs(p.z) < 4.6) { p.y = 0.01; p.vy = Math.abs(p.vy) * 0.42; } p.a = p.a0 * (p.pop ? 1 - j : p.bounce ? 1 - j * j : Math.min(1, j * 5) * (1 - j)); if (p.pop) p.s *= 1 + dt * 2; }
      flushSystem(dust); flushSystem(lit);
      var any = false; chips.list.forEach(function (c) { if (!c.on) return; any = true; c.age += dt; if (c.age > c.max) { c.on = false; M.makeScale(0, 0, 0); chips.mesh.setMatrixAt(c.i, M); return; } if (!c.rest) { c.v.y -= 6.4 * dt; c.p.addScaledVector(c.v, dt); var fl = Math.max(Math.abs(c.p.x), Math.abs(c.p.z)) < 4.66 ? 0 : -0.78; if (c.p.y < fl + c.s * 0.5) { c.p.y = fl + c.s * 0.5; if (c.v.y > -0.4) c.rest = true; c.v.y *= -0.3; c.v.x *= 0.6; c.v.z *= 0.6; c.w.multiplyScalar(0.5); } c.e.x += c.w.x * dt; c.e.y += c.w.y * dt; c.e.z += c.w.z * dt; } var f = Math.min(1, (c.max - c.age) * 2) * c.s; M.compose(c.p, Q.setFromEuler(c.e), SC.set(f, f * 0.7, f * 0.85)); chips.mesh.setMatrixAt(c.i, M); }); chips.mesh.visible = any; if (any) chips.mesh.instanceMatrix.needsUpdate = true;
      for (i = rings.length - 1; i >= 0; i--) { var g = rings[i]; g.t += dt; var e = g.t / g.d; if (e >= 1) { Stage.scene.remove(g.m); g.m.material.dispose(); rings.splice(i, 1); continue; } g.m.scale.setScalar(g.r * 2 * (0.1 + 0.9 * (1 - Math.pow(1 - e, 3)))); g.m.material.uniforms.k.value = Math.pow(1 - e, 1.4); }
      for (i = beams.length - 1; i >= 0; i--) { var b = beams[i]; b.t += dt; if (b.t >= b.d) { Stage.scene.remove(b.m); b.m.geometry.dispose(); b.m.material.dispose(); beams.splice(i, 1); continue; } b.m.material.uniforms.a.value.copy(b.from()); b.m.material.uniforms.b.value.copy(b.to()); b.m.material.uniforms.k.value = Math.min(1, b.t * 9) * Math.min(1, (b.d - b.t) * 7); }
      ambient(dt);
    },
    clear: function () { dust.p.length = lit.p.length = 0; chips.list.forEach(function (c) { if (c.on) { c.on = false; M.makeScale(0, 0, 0); chips.mesh.setMatrixAt(c.i, M); } }); chips.mesh.instanceMatrix.needsUpdate = true; rings.concat(beams).forEach(function (r) { Stage.scene.remove(r.m); }); rings.length = beams.length = 0; }
  };
  var M = new T.Matrix4(), Q = new T.Quaternion(), SC = new T.Vector3(), CL = new T.Color(0.62, 0.58, 0.5), CD = new T.Color(0.05, 0.052, 0.06), ringGeo, ringMat, due = 0;
  /* embers off the fires, and dust hanging in the light */
  function ambient(dt) {
    due += dt; if (due < 0.09 || Stage.skipping) return; due = 0; var b = World.braziers[(R() * 4) | 0]; if (b && b.on > 0.3) FX.motes(b.x, b.y + 0.5, b.z, { count: 1, spread: 0.3, speed: 0.4, rise: 1.4, life: 1.6, size: 0.62, color: [3.2, 1.1, 0.22] });
    if (R() < 0.5) FX.motes(rr(-5, 5), rr(0.3, 3.4), rr(-5, 5), { count: 1, spread: 0.1, speed: 0.06, rise: 0.05, life: 2.6, size: 0.42, color: [0.30, 0.36, 0.48] });
  }
  FX.init = function () {
    dust = system(DUST, false); lit = system(LIT, true); FX.lit = lit; FX.dustSys = dust;
    var g = new T.IcosahedronGeometry(1, 0), p = g.attributes.position; for (var i = 0; i < p.count; i++) { var h = Math.sin(p.getX(i) * 91 + p.getY(i) * 47 + p.getZ(i) * 71); p.setXYZ(i, p.getX(i) * (1 + h * 0.25), p.getY(i) * (1 - h * 0.2), p.getZ(i) * (1 + h * 0.15)); } g.computeVertexNormals();
    var mesh = new T.InstancedMesh(g, new T.MeshStandardMaterial({ roughness: 0.85 }), CHIPS); mesh.castShadow = true; mesh.frustumCulled = false; mesh.visible = false; Stage.scene.add(mesh); chips = { mesh: mesh, list: [], next: 0 };
    M.makeScale(0, 0, 0); for (i = 0; i < CHIPS; i++) { mesh.setMatrixAt(i, M); mesh.setColorAt(i, CL); chips.list.push({ i: i, on: false, p: new T.Vector3(), v: new T.Vector3(), w: new T.Vector3(), e: new T.Euler(), s: 1 }); }
    ringGeo = new T.PlaneGeometry(1, 1); ringGeo.rotateX(-Math.PI / 2); ringMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { tA: { value: null }, c: { value: null }, k: { value: 0 } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform sampler2D tA;uniform vec3 c;uniform float k;varying vec2 v;void main(){vec2 p=(v-.5)*2.;float d=length(p),n=texture2D(tA,p*.3).z;float r=smoothstep(.62,.93,d+(n-.5)*.22)*smoothstep(1.,.95,d);gl_FragColor=vec4(c*r*k*(.5+n),1.);}' });
  };
  WC.FX = FX;
})(window);

/*
 * Wizard's Chess - the stage.
 * Renderer, film-style post processing, the clock, and the tween engine that
 * every camera move and sword swing runs on.
 */
(function (global) {
  'use strict';

  var T = global.THREE, WC = global.WC = global.WC || {};
  var test = global.WC_TEST || {};

  var Stage = {
    time: 0, real: 0, scale: 1, skipping: false, updaters: [], quality: null,
    // film controls, all animatable
    film: { focus: 10, blur: 0, bloom: 0.55, vignette: 0.42, fade: 1, flash: 0, exposure: 1.0, grain: 0.035, warmth: 0, desat: 0 }
  };
  var tweens = [], renderer, scene, camera, W = 1, H = 1, canvas;

  /* -------------------------------------------------------------- quality */
  var TIERS = {
    high: { ratio: 2, samples: 4, shadow: 2048, mirror: 0.6, dof: true },
    medium: { ratio: 1.6, samples: 4, shadow: 2048, mirror: 0.42, dof: true },
    low: { ratio: 1.0, samples: 2, shadow: 1024, mirror: 0, dof: false }
  };
  var renderScale = 1;

  /* --------------------------------------------------------------- easing */
  var Ease = {
    linear: function (t) { return t; },
    in: function (t) { return t * t * t; },
    out: function (t) { return 1 - Math.pow(1 - t, 3); },
    inOut: function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    soft: function (t) { return t * t * (3 - 2 * t); },
    heavy: function (t) { return t * t * t * t; },
    outBack: function (t) { var c = 1.4; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
    sine: function (t) { return 0.5 - 0.5 * Math.cos(Math.PI * t); }
  };

  /**
   * Run fn(k, dt) for `dur` seconds. Follows slow motion unless opts.real.
   * When a scene is skipped every tween jumps straight to its final value, so
   * the board always lands in exactly the state the full scene would leave.
   */
  function run(dur, fn, ease, opts) {
    ease = typeof ease === 'function' ? ease : Ease[ease || 'inOut'];
    return new Promise(function (resolve) {
      if (Stage.skipping || dur <= 0) { if (fn) fn(1, 0); resolve(); return; }
      tweens.push({ t: 0, dur: dur, fn: fn, ease: ease, real: !!(opts && opts.real), done: resolve });
      if (fn) fn(ease(0), 0);
    });
  }
  function wait(dur, real) { return run(dur, null, Ease.linear, { real: real !== false }); }
  function flush() {
    var list = tweens; tweens = [];
    list.forEach(function (w) { if (w.fn) w.fn(w.ease(1), 0); w.done(); });
  }
  function skip() { Stage.skipping = true; Stage.scale = 1; flush(); }

  function step(dt) {
    var sdt = dt * Stage.scale;
    Stage.real += dt; Stage.time += sdt;
    for (var i = 0; i < tweens.length; i++) {
      var w = tweens[i], d = w.real ? dt : sdt;
      w.t += d;
      var k = Math.min(1, w.t / w.dur);
      if (w.fn) w.fn(w.ease(k), d);
      if (k >= 1) { tweens.splice(i--, 1); w.done(); }
    }
    for (var u = 0; u < Stage.updaters.length; u++) Stage.updaters[u](sdt, dt);
  }

  /* ----------------------------------------------------------- screen pass */
  var quadScene, quadCam, quad;
  function pass(material, target, clear) {
    quad.material = material;
    renderer.setRenderTarget(target || null);
    if (clear) renderer.clear();
    renderer.render(quadScene, quadCam);
  }
  var VERT = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
  function shader(frag, uniforms, extra) {
    return new T.ShaderMaterial(Object.assign({ vertexShader: VERT, fragmentShader: frag, uniforms: uniforms, depthTest: false, depthWrite: false, toneMapped: false }, extra || {}));
  }
  function target(w, h, opts) {
    return new T.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), Object.assign({ type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false }, opts || {}));
  }

  var rt = {}, mats = {}, mirrorCam, mirrorMatrix;
  function buildPost() {
    mats.bright = shader('uniform sampler2D t;uniform vec2 px;varying vec2 v;vec3 g(vec2 o){vec3 c=min(texture2D(t,v+o*px).rgb,vec3(24.));return c/(1.+max(c.r,max(c.g,c.b))*.35);}' +
      'void main(){vec3 c=(g(vec2(-1,-1))+g(vec2(1,-1))+g(vec2(-1,1))+g(vec2(1,1)))*.25;float l=max(c.r,max(c.g,c.b));c*=smoothstep(.62,1.15,l);gl_FragColor=vec4(c,1.);}', { t: { value: null }, px: { value: new T.Vector2() } });
    mats.down = shader('uniform sampler2D t;uniform vec2 px;varying vec2 v;void main(){vec3 c=texture2D(t,v).rgb*.25;' +
      'for(int i=0;i<4;i++){float a=float(i)*1.5708+.7854;c+=texture2D(t,v+vec2(cos(a),sin(a))*1.5*px).rgb*.125;c+=texture2D(t,v+vec2(cos(a+.7854),sin(a+.7854))*2.3*px).rgb*.0625;}gl_FragColor=vec4(c,1.);}', { t: { value: null }, px: { value: new T.Vector2() } });
    mats.up = shader('uniform sampler2D t;uniform sampler2D b;uniform vec2 px;uniform float k;varying vec2 v;void main(){vec3 c=texture2D(t,v).rgb*.25;' +
      'c+=(texture2D(t,v+vec2(1,0)*px).rgb+texture2D(t,v-vec2(1,0)*px).rgb+texture2D(t,v+vec2(0,1)*px).rgb+texture2D(t,v-vec2(0,1)*px).rgb)*.125;' +
      'c+=(texture2D(t,v+px).rgb+texture2D(t,v-px).rgb+texture2D(t,v+vec2(1,-1)*px).rgb+texture2D(t,v+vec2(-1,1)*px).rgb)*.0625;gl_FragColor=vec4(texture2D(b,v).rgb+c*k,1.);}', { t: { value: null }, b: { value: null }, px: { value: new T.Vector2() }, k: { value: 0.9 } });
    var depth = 'uniform sampler2D d;uniform float near,far,focus,blur;float Z(vec2 u){float z=texture2D(d,u).r;return near*far/(far-z*(far-near));}' +
      'float coc(float z){return clamp((z-focus)/z*blur,-1.,1.);}';
    // bokeh gather: blurred background never bleeds over a sharp foreground
    mats.dof = shader(depth + 'uniform sampler2D t;uniform vec2 px;varying vec2 v;void main(){float c0=coc(Z(v)),jt=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283;vec3 s=min(texture2D(t,v).rgb,vec3(12.));float w=1.,m=abs(c0);' +
      'for(int i=1;i<30;i++){float r=sqrt(float(i)/30.),a=float(i)*2.39996+jt;vec2 u=v+vec2(cos(a),sin(a))*r*px*13.;float c=coc(Z(u));float k=smoothstep(r-.12,r+.12,c>c0?min(abs(c),abs(c0)+max(-c,0.)):abs(c));s+=min(texture2D(t,u).rgb,vec3(12.))*k;w+=k;m=max(m,abs(c)*k*step(c,0.));}' +
      'gl_FragColor=vec4(s/w,m);}', { t: { value: null }, d: { value: null }, px: { value: new T.Vector2() }, near: { value: 0.1 }, far: { value: 100 }, focus: { value: 5 }, blur: { value: 0 } });
    mats.out = shader('uniform sampler2D t,b,f;uniform float dof,bloom,vig,fade,flash,exposure,grain,time,warmth,desat,aspect;varying vec2 v;' +
      'vec3 aces(vec3 c){const mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),o=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);c=a*c;c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.432951)+.238081);return clamp(o*c,0.,1.);}' +
      'float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}' +
      'void main(){vec3 c=texture2D(t,v).rgb;if(dof>0.){vec4 f4=texture2D(f,v);c=mix(c,f4.rgb,smoothstep(.04,.22,f4.a));}' +
      'c+=texture2D(b,v).rgb*bloom;c*=exposure;vec2 q=(v-.5)*vec2(mix(1.,aspect,.45),1.);c*=1.-vig*smoothstep(.12,.95,dot(q,q)*2.4);c+=flash*vec3(1.,.93,.82);' +
      'float l=dot(c,vec3(.2126,.7152,.0722));c=mix(c,vec3(l),desat);c*=mix(vec3(1.),vec3(1.12,1.,.84),warmth);c*=mix(vec3(.93,.985,1.09),vec3(1.05,1.,.94),smoothstep(0.,.5,l));' +
      'c=aces(c*1.12);c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));c+=(h(gl_FragCoord.xy+fract(time)*61.)-.5)*grain*(1.1-min(l,1.));gl_FragColor=vec4(c*(1.-fade),1.);}',
      { t: { value: null }, b: { value: null }, f: { value: null }, dof: { value: 0 }, bloom: { value: 0 }, vig: { value: 0 }, fade: { value: 0 }, flash: { value: 0 }, exposure: { value: 1 }, grain: { value: 0 }, time: { value: 0 }, warmth: { value: 0 }, desat: { value: 0 }, aspect: { value: 1 } });
  }

  function resize() {
    var q = TIERS[Stage.quality];
    W = global.innerWidth; H = global.innerHeight;
    var ratio = Math.min(global.devicePixelRatio || 1, q.ratio) * renderScale;
    if (test.ratio) ratio = test.ratio;
    renderer.setPixelRatio(ratio); renderer.setSize(W, H, false);
    var w = Math.round(W * ratio), h = Math.round(H * ratio);
    Object.keys(rt).forEach(function (k) { if (rt[k] instanceof Array) rt[k].forEach(function (r) { r.dispose(); }); else if (rt[k]) rt[k].dispose(); });
    rt.main = target(w, h, { samples: test.samples === undefined ? q.samples : test.samples, depthBuffer: true });
    rt.main.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType);
    rt.dof = q.dof ? target(w / 2, h / 2) : null;
    rt.bloom = []; rt.up = [];
    for (var i = 0, bw = w / 2, bh = h / 2; i < 6; i++, bw /= 2, bh /= 2) { rt.bloom.push(target(bw, bh)); rt.up.push(target(bw, bh)); }
    rt.mirror = q.mirror ? target(w * q.mirror, h * q.mirror, { depthBuffer: true, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }) : null;
    Stage.mirrorOn.value = q.mirror ? 1 : 0; Stage.mirrorMap.value = rt.mirror && rt.mirror.texture;
    camera.aspect = W / H; camera.updateProjectionMatrix();
    Stage.width = W; Stage.height = H;
    if (Stage.onresize) Stage.onresize(W, H);
  }

  /* Reflections: the statues seen from under the floor, laid onto the marble. */
  var MIRROR_LAYER = 1, dir = new T.Vector3();
  function renderMirror() {
    if (!rt.mirror || camera.position.y < 0.05) return;
    camera.updateMatrixWorld(); camera.getWorldDirection(dir);
    var up = new T.Vector3(0, 1, 0).applyQuaternion(camera.quaternion), p = camera.position;
    mirrorCam.position.set(p.x, -p.y, p.z); mirrorCam.up.set(up.x, -up.y, up.z);
    mirrorCam.lookAt(p.x + dir.x, -p.y - dir.y, p.z + dir.z);
    mirrorCam.projectionMatrix.copy(camera.projectionMatrix); mirrorCam.updateMatrixWorld();
    mirrorMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(mirrorCam.projectionMatrix).multiply(mirrorCam.matrixWorldInverse);
    var on = Stage.mirrorOn.value, fog = scene.fog, auto = renderer.shadowMap.autoUpdate, bg = scene.background;
    Stage.mirrorOn.value = 0; renderer.shadowMap.autoUpdate = false; scene.background = null;
    renderer.setRenderTarget(rt.mirror); renderer.setClearColor(0x000000, 0); renderer.clear();
    renderer.render(scene, mirrorCam);
    renderer.shadowMap.autoUpdate = auto; scene.background = bg; Stage.mirrorOn.value = on;
  }

  function draw() {
    var f = Stage.film;
    if (f.fade >= 0.999) { renderer.setRenderTarget(null); renderer.setClearColor(0x000000, 1); renderer.clear(); return; }
    renderMirror();
    renderer.setRenderTarget(rt.main); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(scene, camera);
    var i, m = mats.bright, src = rt.main;
    m.uniforms.t.value = src.texture; m.uniforms.px.value.set(1 / src.width, 1 / src.height); pass(m, rt.bloom[0]);
    for (i = 1; i < 6; i++) { m = mats.down; src = rt.bloom[i - 1]; m.uniforms.t.value = src.texture; m.uniforms.px.value.set(1 / src.width, 1 / src.height); pass(m, rt.bloom[i]); }
    var last = rt.bloom[5];
    for (i = 4; i >= 0; i--) { m = mats.up; m.uniforms.t.value = last.texture; m.uniforms.b.value = rt.bloom[i].texture; m.uniforms.px.value.set(1 / last.width, 1 / last.height); pass(m, rt.up[i]); last = rt.up[i]; }
    var dof = rt.dof && f.blur > 0.01;
    if (dof) {
      var u = mats.dof.uniforms; u.t.value = rt.main.texture; u.d.value = rt.main.depthTexture; u.near.value = camera.near; u.far.value = camera.far; u.focus.value = f.focus; u.blur.value = f.blur;
      u.px.value.set(1 / (rt.dof.height * camera.aspect), 1 / rt.dof.height).multiplyScalar(rt.dof.height / 480); pass(mats.dof, rt.dof);
    }
    var o = mats.out.uniforms;
    o.t.value = rt.main.texture; o.b.value = last.texture; o.f.value = dof ? rt.dof.texture : null; o.dof.value = dof ? 1 : 0; o.bloom.value = f.bloom; o.vig.value = f.vignette; o.fade.value = f.fade; o.flash.value = f.flash;
    o.exposure.value = f.exposure; o.grain.value = f.grain; o.time.value = Stage.real; o.warmth.value = f.warmth; o.desat.value = f.desat; o.aspect.value = camera.aspect;
    pass(mats.out, null);
  }

  /* ----------------------------------------------------------------- loop */
  var lastT = 0, acc = 0, frames = 0, settled = 0, running = false;
  function loop(now) {
    if (!running) return;
    global.requestAnimationFrame(loop);
    // nothing is happening but firelight: half rate is plenty, and kinder to the battery
    var idle = !tweens.length && Stage.idle && Stage.idle(); if (idle && now - lastT < 30) return;
    var raw = (now - lastT) / 1000; lastT = now;
    if (raw <= 0) return;
    step(Math.min(raw, 0.05)); draw(); if (idle) { acc = frames = 0; } else adapt(raw);
  }
  /* If the phone cannot hold the frame rate, trade pixels for smoothness. */
  function adapt(raw) {
    if (raw > 0.25 || document.hidden) return;
    acc += raw; frames++;
    if (acc < 1.5) return;
    var ms = (acc / frames) * 1000; acc = 0; frames = 0;
    if (settled++ < 1) return;
    if (ms > 24 && renderScale > 0.5) { renderScale = Math.max(0.5, renderScale * (ms > 34 ? 0.72 : 0.85)); settled = 0; resize(); }
    else if (ms > 24 && Stage.quality !== 'low' && Stage.auto) { Stage.quality = 'low'; renderScale = 0.8; settled = 0; applyTier(); }
  }
  function applyTier() {
    var q = TIERS[Stage.quality];
    if (Stage.keyLight) { Stage.keyLight.shadow.mapSize.set(q.shadow, q.shadow); if (Stage.keyLight.shadow.map) { Stage.keyLight.shadow.map.dispose(); Stage.keyLight.shadow.map = null; } }
    resize();
  }
  Stage.setQuality = function (name) {
    Stage.auto = !TIERS[name];
    var small = Math.min(global.screen ? global.screen.width : 1000, global.innerWidth) < 820;
    Stage.quality = TIERS[name] ? name : (small ? 'medium' : 'high'); renderScale = 1; settled = 0;
    if (renderer) applyTier();
  };

  Stage.init = function (el, quality) {
    canvas = el;
    renderer = Stage.renderer = new T.WebGLRenderer({ canvas: canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' });
    renderer.autoClear = false; renderer.info.autoReset = true;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
    renderer.toneMapping = T.NoToneMapping; renderer.outputColorSpace = T.LinearSRGBColorSpace;
    scene = Stage.scene = new T.Scene();
    camera = Stage.camera = new T.PerspectiveCamera(35, 1, 0.08, 90); camera.layers.enable(MIRROR_LAYER); camera.layers.enable(0);
    mirrorCam = new T.PerspectiveCamera(); mirrorCam.layers.set(MIRROR_LAYER);
    quadScene = new T.Scene(); quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad = new T.Mesh(new T.PlaneGeometry(2, 2)); quad.frustumCulled = false; quadScene.add(quad);
    buildPost(); Stage.setQuality(quality || 'auto');
    global.addEventListener('resize', resize, { passive: true });
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); running = false; if (Stage.onlost) Stage.onlost(); });
    document.addEventListener('visibilitychange', function () { lastT = performance.now(); acc = frames = 0; });
  };
  Stage.start = function () { if (test.manual) return; running = true; lastT = performance.now(); global.requestAnimationFrame(loop); };

  Stage.mirrorMap = { value: null }; Stage.mirrorOn = { value: 0 }; mirrorMatrix = Stage.mirrorMatrix = { value: new T.Matrix4() };
  Stage.MIRROR_LAYER = MIRROR_LAYER; Stage.Ease = Ease; Stage.run = run; Stage.wait = wait; Stage.skip = skip; Stage.step = step; Stage.draw = draw; Stage.pass = pass; Stage.shader = shader; Stage.target = target; Stage.TIERS = TIERS;
  WC.Stage = Stage;
})(window);

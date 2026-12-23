/*
 * Wizard's Chess - the hall.
 * Stone and marble are generated on the GPU at load, so there are no texture
 * files to download. Contains the materials, the board, and the great hall.
 */
(function (global) {
  'use strict';

  var T = global.THREE, WC = global.WC, Stage = WC.Stage;
  var World = { flames: [], braziers: [], candles: null };
  var time = { value: 0 }, texA = { value: null }, texN = { value: null };

  /* ------------------------------------------------- procedural textures */
  function buildTextures() {
    var noise = 'varying vec2 v;vec2 h2(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453)*2.-1.;}' +
      'float gn(vec2 p,float w){vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);' +
      'return mix(mix(dot(h2(mod(i,w)),f),dot(h2(mod(i+vec2(1,0),w)),f-vec2(1,0)),u.x),mix(dot(h2(mod(i+vec2(0,1),w)),f-vec2(0,1)),dot(h2(mod(i+vec2(1,1),w)),f-vec2(1,1)),u.x),u.y);}' +
      'float fb(vec2 p,float w){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*gn(p*w,w);w*=2.;a*=.52;p+=.37;}return s;}' +
      'float cell(vec2 p,float w){p*=w;vec2 i=floor(p),f=fract(p);float d=1.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=h2(mod(i+g,w))*.5+.5;d=min(d,length(g+o-f));}return d;}';
    var opts = { type: T.UnsignedByteType, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8 };
    var a = Stage.target(1024, 1024, opts), n = Stage.target(1024, 1024, opts);
    Stage.pass(Stage.shader('precision highp float;' + noise + 'void main(){vec2 q=vec2(fb(v+.13,3.),fb(v+.71,3.));vec2 r=vec2(fb(v+q*.32,4.),fb(v+q*.32+.5,4.));' +
      'float n1=fb(v+r*.42+q*.1,3.),n2=fb(v+q*.55+.21,5.);float ve=pow(max(0.,1.-abs(n1)*5.5),4.)*smoothstep(-.25,.2,fb(v+.3,3.))+.55*pow(max(0.,1.-abs(n2)*8.),6.);' +
      'float pit=smoothstep(.32,.08,cell(v,46.))*smoothstep(.0,.25,fb(v+.9,5.));gl_FragColor=vec4(clamp(ve,0.,1.),fb(v+q*.2,3.)+.5,fb(v,48.)*.9+.5,pit);}', {}), a);
    Stage.pass(Stage.shader('precision highp float;' + noise + 'float H(vec2 p){float c=fb(p,9.);return c*.8+abs(gn(p*26.+fb(p,7.)*2.,26.))*.18+fb(p+.4,60.)*.22-smoothstep(.3,.05,cell(p,46.))*smoothstep(0.,.25,fb(p+.9,5.))*.22;}' +
      'void main(){float e=1./1024.;float h0=H(v);vec2 g=vec2(H(v+vec2(e,0))-h0,H(v+vec2(0,e))-h0)/e*.03;gl_FragColor=vec4(clamp(-g*.5+.5,0.,1.),h0*.5+.5,1.);}', {}), n);
    texA.value = a.texture; texN.value = n.texture; a.texture.anisotropy = n.texture.anisotropy = 8;
    World.noise = texA;
  }

  /* ------------------------------------------------------- stone material */
  var SKINS = {
    ivory: { base: [0.80, 0.775, 0.72], alt: [0.63, 0.60, 0.55], vein: [0.27, 0.245, 0.225], veinK: 0.72, dirt: [0.19, 0.12, 0.07], edge: 0.2, rough: [0.4, 0.62], scale: 0.62, bump: 0.3 },
    onyx: { base: [0.052, 0.060, 0.072], alt: [0.098, 0.094, 0.104], vein: [0.46, 0.40, 0.33], veinK: 0.5, dirt: [0.016, 0.012, 0.011], edge: 0.42, rough: [0.24, 0.5], scale: 0.62, bump: 0.42 },
    hall: { base: [0.215, 0.205, 0.195], alt: [0.115, 0.11, 0.112], vein: [0.07, 0.068, 0.066], veinK: 0.35, dirt: [0.05, 0.04, 0.032], edge: 0.1, rough: [0.72, 0.95], scale: 0.13, bump: 0.7 }
  };
  var TRI = 'uniform sampler2D tA,tN;uniform float uScale,uBump;varying vec3 vOP,vON;varying vec4 vAux;uniform mat3 normalMatrix;\n' +
    'vec4 tri(sampler2D s,vec3 p,vec3 w){return texture2D(s,p.zy)*w.x+texture2D(s,p.xz)*w.y+texture2D(s,p.xy)*w.z;}\n' +
    'vec3 triN(vec3 p,vec3 w){vec2 a=texture2D(tN,p.zy).xy*2.-1.,b=texture2D(tN,p.xz).xy*2.-1.,c=texture2D(tN,p.xy).xy*2.-1.;return vec3(0.,a.y,a.x)*w.x+vec3(b.x,0.,b.y)*w.y+vec3(c.x,c.y,0.)*w.z;}\n';

  function stone(skin, opts) {
    var s = SKINS[skin]; opts = opts || {};
    var m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: opts.env === undefined ? 1 : opts.env, side: opts.side || T.FrontSide });
    var u = m.userData.u = {
      tA: texA, tN: texN, uScale: { value: opts.scale || s.scale }, uBump: { value: opts.bump || s.bump }, uOff: { value: new T.Vector3() },
      cB: { value: new T.Vector3().fromArray(s.base) }, cA: { value: new T.Vector3().fromArray(s.alt) }, cV: { value: new T.Vector3().fromArray(s.vein) }, cD: { value: new T.Vector3().fromArray(s.dirt) },
      uK: { value: new T.Vector4(s.veinK, s.edge, s.rough[0], s.rough[1]) },
      uGlow: { value: 0 }, uGlowC: { value: new T.Color(1, 0.7, 0.3) }, uHeat: { value: 0 }, uHeatC: { value: new T.Color(1, 0.45, 0.12) }, uGone: { value: 0 }
    };
    var chunk = !!opts.chunk, aux = opts.aux !== false;
    m.onBeforeCompile = function (sh) {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + (aux ? 'attribute vec4 aux;' : '') + 'varying vec3 vOP,vON;varying vec4 vAux;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP=position;vON=normal;vAux=' + (aux ? 'aux' : 'vec4(1.,.5,0.,0.)') + ';' + (opts.world ? '\nvOP=(modelMatrix*' + (opts.instanced ? 'instanceMatrix*' : '') + 'vec4(position,1.)).xyz;vON=mat3(modelMatrix)*' + (opts.instanced ? 'mat3(instanceMatrix)*' : '') + 'normal;' : ''));
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + TRI + 'uniform vec3 uOff,cB,cA,cV,cD,uGlowC,uHeatC;uniform vec4 uK;uniform float uGlow,uHeat,uGone;vec4 gS;vec3 gP,gW;')
        .replace('#include <map_fragment>',
          'gP=vOP*uScale+uOff;gW=pow(abs(normalize(vON)),vec3(4.));gW/=gW.x+gW.y+gW.z;gS=tri(tA,gP,gW);float fine=tri(tA,gP*4.3,gW).z;' +
          (chunk ? 'if(uGone>0.&&gS.y*.6+fine*.5<uGone*1.35-.1)discard;' : '') +
          'float ao=vAux.x,edge=vAux.y;vec3 cc=mix(cA,cB,smoothstep(.28,.66,gS.y+.18*(fine-.5)));cc=mix(cc,cV,clamp(gS.x*uK.x,0.,1.));cc*=.86+.28*fine;' +
          (chunk ? 'float ins=edge;edge=.5;' : 'float ins=0.;') +
          'cc=mix(cc,cB*1.18+.02,clamp((edge-.56)*3.2,0.,1.)*uK.y*2.2*smoothstep(.35,.7,fine+.15));' +
          'cc=mix(cD,cc,smoothstep(.05,.82,ao+.16*(fine-.5)));cc*=mix(1.,.55,gS.w);' +
          'cc=mix(cc,mix(cB,cA,.5)*1.05*(.6+.6*fine),ins);' + (chunk ? 'float gilt=step(.5,vAux.z)*(1.-ins);cc=mix(cc,vec3(.95,.62,.26)*mix(.3,1.,ao),gilt);' : '') + 'diffuseColor.rgb=cc;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metalness;' + (chunk ? 'metalnessFactor=gilt;roughnessFactor=mix(roughnessFactor,.32,gilt);' : ''))
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(uK.z,uK.w,clamp(gS.y*.55+fine*.5+(1.-ao)*.5,0.,1.));roughnessFactor=mix(roughnessFactor,.95,ins);')
        .replace('#include <normal_fragment_maps>', 'vec3 dN=triN(gP*1.7,gW)*uBump+triN(gP*6.1,gW)*uBump*.45;dN*=1.+ins*1.6;normal=normalize(normal+normalMatrix*dN' + (opts.world ? '*0.+mat3(viewMatrix)*dN' : '') + ');')
        .replace('#include <aomap_fragment>', 'float occ=mix(.18,1.,ao);reflectedLight.indirectDiffuse*=occ;reflectedLight.indirectSpecular*=occ*occ;reflectedLight.directDiffuse*=mix(.55,1.,ao);reflectedLight.directSpecular*=smoothstep(0.,.7,ao);')
        .replace('#include <emissivemap_fragment>', 'float fr=pow(1.-abs(dot(normalize(vViewPosition),normal)),2.6);totalEmissiveRadiance+=uGlowC*uGlow*(fr*1.5+.035);' +
          (chunk ? 'totalEmissiveRadiance+=uHeatC*uHeat*ins*(.10+.9*smoothstep(.46,.62,gS.y+.5*(fine-.5))*.5+2.4*smoothstep(.12,.7,gS.x));if(uGone>0.)totalEmissiveRadiance+=uHeatC*3.*smoothstep(.09,0.,gS.y*.6+fine*.5-(uGone*1.35-.1));' : ''));
    };
    m.customProgramCacheKey = function () { return 'stone' + [chunk, aux, !!opts.world, !!opts.instanced].join(); };
    m.defines = Object.assign(m.defines || {}, {});
    return m;
  }

  /* ---------------------------------------------------------------- board */
  var marks = new Uint8Array(64 * 4), marksTex;
  World.buildBoard = function () {
    marksTex = new T.DataTexture(marks, 8, 8, T.RGBAFormat); marksTex.magFilter = marksTex.minFilter = T.NearestFilter; marksTex.needsUpdate = true;
    var g = new T.Group();
    var top = new T.MeshStandardMaterial({ roughness: 0.2, metalness: 0, envMapIntensity: 0.55 });
    var u = { tA: texA, tN: texN, tM: { value: marksTex }, tR: Stage.mirrorMap, uR: Stage.mirrorOn, mR: Stage.mirrorMatrix, uT: time, uSweep: World.sweep = { value: 1 } };
    top.onBeforeCompile = function (sh) {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;varying vec4 vR;uniform mat4 mR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 wp=modelMatrix*vec4(position,1.);vW=wp.xyz;vR=mR*wp;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tA,tN,tM,tR;uniform float uR,uT,uSweep;varying vec3 vW;varying vec4 vR;vec4 gA;float seam,isD;vec2 cel,loc;' +
        'float ring(float d,float r,float w){return smoothstep(w,0.,abs(d-r));}')
        .replace('#include <map_fragment>', 'vec2 bp=vW.xz+4.;cel=floor(bp);loc=fract(bp)-.5;isD=mod(cel.x+cel.y,2.);float rr=fract(sin(dot(cel,vec2(12.9,78.2)))*437.5);' +
          'vec2 q=loc*.34;float an=floor(rr*4.)*1.5708+.2;q=mat2(cos(an),-sin(an),sin(an),cos(an))*q+vec2(rr*7.3,rr*3.1);gA=texture2D(tA,q);float fi=texture2D(tA,q*5.).z;' +
          'vec3 li=mix(vec3(.50,.465,.40),vec3(.70,.665,.60),smoothstep(.3,.65,gA.y));li=mix(li,vec3(.24,.225,.22),gA.x*.62);' +
          'vec3 dk=mix(vec3(.030,.036,.042),vec3(.062,.064,.066),smoothstep(.3,.7,gA.y));dk=mix(dk,vec3(.34,.31,.27),gA.x*.34);' +
          'vec3 cc=mix(li,dk,isD)*(.85+.3*fi)*(.9+.2*rr);float ed=.5-max(abs(loc.x),abs(loc.y));seam=smoothstep(.014,.004,ed);cc=mix(cc,vec3(.012,.010,.009),seam);' +
          'cc*=mix(.72,1.,smoothstep(0.,.07,ed));diffuseColor.rgb=cc;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(mix(.26,.17,isD)+(fi-.5)*.22+(1.-smoothstep(0.,.06,ed))*.3+gA.w*.3,.08,1.);')
        .replace('#include <normal_fragment_maps>', 'vec2 bn=(texture2D(tN,q*1.6).xy*2.-1.)*.05;vec2 be=sign(loc)*step(abs(loc.yx),abs(loc))*smoothstep(.03,0.,ed)*.35;normal=normalize(normal+mat3(viewMatrix)*vec3(bn.x+be.x,0.,bn.y+be.y));')
        .replace('#include <aomap_fragment>','reflectedLight.directSpecular=min(reflectedLight.directSpecular*.035,vec3(.035));').replace('#include <opaque_fragment>', 'if(uR>.5){vec2 ru=vR.xy/vR.w+bn*.35;float fr=mix(.10,.85,pow(1.-clamp(dot(normalize(vViewPosition),normalize(vNormal)),0.,1.),4.));vec4 rf=textureLod(tR,ru,roughnessFactor*6.5);outgoingLight=mix(outgoingLight,rf.rgb,rf.a*fr*(1.-seam));}' +
          'vec4 mk=texture2D(tM,(cel+.5)/8.);float ty=floor(mk.r*255.+.5),d=length(loc),pu=.5+.5*sin(uT*3.2),aa=atan(loc.y,loc.x);vec3 em=vec3(0.);' +
          'float rn=texture2D(tA,vec2(aa*.8,uT*.02)).z;' +
          'if(ty==1.)em=vec3(1.,.66,.22)*(ring(d,.425,.022)*1.9+ring(d,.385,.008)+.10*smoothstep(.45,.1,d))*(.75+.25*pu);' +
          'if(ty==2.)em=vec3(1.,.70,.28)*(ring(d,.17,.024)*1.8+smoothstep(.08,.05,d)*1.6+.10*smoothstep(.48,.0,d))*(.7+.3*pu);' +
          'if(ty==3.)em=vec3(1.,.13,.05)*(ring(d,.435,.026)*2.1+ring(d,.385,.010)*step(.35,rn)*1.4+.12*smoothstep(.5,.2,d))*(.7+.3*pu);' +
          'if(ty==4.){vec2 al=abs(loc);em=vec3(.95,.62,.24)*(smoothstep(.012,.0,abs(max(al.x,al.y)-.455))*step(.33,min(al.x,al.y))*.8+.012);}' +
          'if(ty==5.)em=vec3(1.,.06,.03)*(ring(d,.44,.04)*2.+.42*smoothstep(.55,.1,d))*(.45+.55*pu);' +
          'if(ty==6.)em=vec3(.25,.72,1.)*(ring(d,.43,.024)*2.+ring(d,.36,.01)*step(.4,rn)+.10*smoothstep(.5,.1,d))*(.6+.4*pu);' +
          'if(ty==2.||ty==1.||ty==3.||ty==6.)outgoingLight*=mix(1.,ty==2.?.16:.42,smoothstep(ty==2.?.25:.49,ty==2.?.17:.40,d)*(1.-isD*.6)*mk.g);outgoingLight+=em*mk.g;outgoingLight+=vec3(1.,.72,.35)*seam*2.2*smoothstep(.55,.0,abs(length(vW.xz)-uSweep*9.));\n#include <opaque_fragment>');
    };
    var slab = new T.Mesh(new T.PlaneGeometry(8, 8), top); slab.rotation.x = -Math.PI / 2; slab.receiveShadow = true; g.add(slab); World.slab = slab;

    // carved border, then three steps down to the hall floor
    var rim = stone('hall', { world: true, aux: false, scale: 0.35, bump: 0.6 }); rim.userData.u.cB.value.set(0.19, 0.165, 0.135); rim.userData.u.cA.value.set(0.10, 0.088, 0.075); rim.userData.u.uK.value.z = 0.45; rim.userData.u.uK.value.w = 0.7;
    var hall = stone('hall', { world: true, aux: false, scale: 0.2 });
    function ringBox(inner, outer, y0, y1, mat, bevel) {
      var s = new T.Shape(), h = new T.Path(); s.moveTo(-outer, -outer); s.lineTo(outer, -outer); s.lineTo(outer, outer); s.lineTo(-outer, outer); s.closePath();
      h.moveTo(-inner, -inner); h.lineTo(-inner, inner); h.lineTo(inner, inner); h.lineTo(inner, -inner); h.closePath(); s.holes.push(h);
      var geo = new T.ExtrudeGeometry(s, { depth: y1 - y0 - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, bevelOffset: -bevel });
      geo.rotateX(-Math.PI / 2); geo.translate(0, y0 + bevel, 0); var m = new T.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; g.add(m); return m;
    }
    ringBox(4.0, 4.09, -0.3, 0.035, rim, 0.02); ringBox(4.09, 4.52, -0.3, 0.012, rim, 0.006); ringBox(4.52, 4.68, -0.3, 0.07, rim, 0.03);
    ringBox(3.9, 5.5, -0.62, -0.2, hall, 0.03); ringBox(5.0, 6.25, -0.9, -0.48, hall, 0.03); ringBox(5.6, 7.0, -1.2, -0.76, hall, 0.03);

    // engraved coordinates
    var cv = document.createElement('canvas'); cv.width = 1024; cv.height = 128; var c = cv.getContext('2d'); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '400 76px "IM Fell", Georgia, serif';
    'abcdefgh'.split('').forEach(function (ch, i) { c.fillText(ch, 30 + i * 64, 62); c.fillText(String(8 - i), 544 + i * 64, 62); });
    var gt = new T.CanvasTexture(cv); gt.anisotropy = 8;
    var gm = new T.MeshBasicMaterial({ color: new T.Color(0.62, 0.44, 0.2), alphaMap: gt, transparent: true, opacity: 0.8, depthWrite: false });
    var geos = [];
    function glyph(cell, x, z, rot) { var p = new T.PlaneGeometry(0.34, 0.68), uv = p.attributes.uv; for (var k = 0; k < 4; k++) uv.setX(k, (cell + uv.getX(k)) / 16); p.rotateX(-Math.PI / 2); p.rotateY(rot); p.translate(x, 0.0155, z); geos.push(p); }
    for (var i = 0; i < 8; i++) { glyph(i, i - 3.5, 4.3, 0); glyph(i, i - 3.5, -4.3, Math.PI); glyph(8 + i, -4.3, i - 3.5, 0); glyph(8 + i, 4.3, i - 3.5, Math.PI); }
    g.add(new T.Mesh(T.mergeGeometries(geos), gm));
    Stage.scene.add(g); World.board = g;
  };
  /** Square highlights are inlaid light in the marble. type 0 clears. */
  World.mark = function (file, rank, type, strength) { var i = (rank * 8 + file) * 4; marks[i] = type; marks[i + 1] = Math.round((strength === undefined ? 1 : strength) * 255); marksTex.needsUpdate = true; };
  World.clearMarks = function () { marks.fill(0); marksTex.needsUpdate = true; };

  /* ---------------------------------------------------------------- flames */
  function flameMaterial() {
    return new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { tA: texA, uT: time },
      vertexShader: 'attribute vec4 fl;attribute float sd;varying vec2 v;varying float vs,vl;void main(){v=uv;vs=sd;vl=fl.w;vec3 c=(modelMatrix*vec4(fl.xyz,1.)).xyz;vec3 r=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0]));float s=abs(sd);gl_Position=projectionMatrix*viewMatrix*vec4(c+r*position.x*s*1.05+vec3(0.,1.,0.)*(position.y+.42)*s*1.7*mix(.4,1.,vl),1.);}',
      fragmentShader: 'uniform sampler2D tA;uniform float uT;varying vec2 v;varying float vs,vl;void main(){vec2 p=v;float t=uT*(.55+fract(vs*7.)*.2)+vs*9.;float n=texture2D(tA,vec2(p.x*.33+vs,p.y*.30-t*.62)).y,m=texture2D(tA,vec2(p.x*.7-vs,p.y*.55-t*1.05)).z;' +
        'p.x+=(n-.5)*p.y*.95+(m-.5)*.16*p.y;float w=.40*pow(1.-p.y,.72)*smoothstep(-.02,.16,p.y);float d=abs(p.x-.5)/max(w,.001);float f=smoothstep(1.,.15,d)*smoothstep(1.,.45,p.y+(n-.5)*.7);f*=.7+m*.6;' +
        'vec3 c=mix(vec3(1.4,.22,.02),vec3(2.6,1.05,.22),smoothstep(.15,.6,f));c=mix(c,vec3(3.2,2.2,1.),smoothstep(.62,1.05,f));gl_FragColor=vec4(c*f*vl*1.25,1.);}'
    });
  }
  function flameSet(list) {
    var geo = new T.InstancedBufferGeometry(), q = new T.PlaneGeometry(1, 1); geo.index = q.index; geo.setAttribute('position', q.attributes.position); geo.setAttribute('uv', q.attributes.uv);
    var fl = new Float32Array(list.length * 4), sd = new Float32Array(list.length); list.forEach(function (f, i) { fl.set([f.x, f.y, f.z, f.on], i * 4); sd[i] = f.size * (1 + (i % 7) * 0.013); });
    geo.setAttribute('fl', new T.InstancedBufferAttribute(fl, 4)); geo.setAttribute('sd', new T.InstancedBufferAttribute(sd, 1)); geo.instanceCount = list.length;
    var m = new T.Mesh(geo, flameMaterial()); m.frustumCulled = false; m.renderOrder = 5; Stage.scene.add(m);
    return { mesh: m, set: function (i, v) { fl[i * 4 + 3] = v; geo.attributes.fl.needsUpdate = true; }, move: function (i, y) { fl[i * 4 + 1] = y; geo.attributes.fl.needsUpdate = true; } };
  }

  /* ------------------------------------------------------------------ hall */
  World.buildHall = function () {
    var scene = Stage.scene, FLOOR = -0.78, stoneW = stone('hall', { world: true, aux: false }), stoneI = stone('hall', { world: true, aux: false, instanced: true });
    scene.fog = new T.FogExp2(new T.Color(0.012, 0.017, 0.026), 0.034); scene.background = new T.Color(0.004, 0.006, 0.010);

    // flagstones
    var fm = stone('hall', { world: true, aux: false }), base = fm.onBeforeCompile; fm.userData.u.uK.value.set(0.35, 0.1, 0.42, 0.8);
    fm.onBeforeCompile = function (sh) {
      base(sh); sh.fragmentShader = sh.fragmentShader.replace('cc=mix(cD,cc,', 'vec2 tl=vOP.xz/1.9;tl.x+=.5*mod(floor(tl.y),2.);vec2 tf=fract(tl);float te=min(min(tf.x,1.-tf.x),min(tf.y,1.-tf.y)),tr=fract(sin(dot(floor(tl),vec2(41.3,289.1)))*917.3);cc*=.66+.6*tr;cc=mix(cc*.12,cc,smoothstep(.004,.022,te));cc=mix(cD,cc,');
    };
    fm.customProgramCacheKey = function () { return 'flag'; };
    var floor = new T.Mesh(new T.PlaneGeometry(60, 90), fm); floor.rotation.x = -Math.PI / 2; floor.position.y = FLOOR; floor.receiveShadow = true; scene.add(floor);

    // clustered gothic piers carrying pointed arches
    var parts = [], prof = function (pts, seg) { return new T.LatheGeometry(pts.map(function (p) { return new T.Vector2(p[0], p[1]); }), seg); };
    parts.push(prof([[1.25, 0], [1.25, 0.3], [1.12, 0.42], [1.12, 0.62], [0.96, 0.78], [0.86, 0.86], [0.92, 0.96], [0.8, 1.06], [0.66, 1.12], [0.62, 9.2], [0.74, 9.3], [0.7, 9.42], [0.92, 9.8], [1.1, 9.95], [1.1, 10.2]], 24));
    for (var k = 0; k < 8; k++) { var a = k * Math.PI / 4, sh = prof([[0.24, 1.0], [0.27, 1.1], [0.17, 1.2], [0.165, 9.15], [0.24, 9.25], [0.2, 9.35], [0.3, 9.7]], 10); sh.translate(Math.cos(a) * 0.68, 0, Math.sin(a) * 0.68); parts.push(sh); }
    var pier = T.mergeGeometries(parts), spots = []; for (var z = -26; z <= 26.01; z += 6.5) { spots.push([-10.2, z], [10.2, z]); }
    var piers = new T.InstancedMesh(pier, stoneI, spots.length), M = new T.Matrix4(); spots.forEach(function (s, i) { M.makeRotationY((i % 5) * 0.4).setPosition(s[0], FLOOR, s[1]); piers.setMatrixAt(i, M); }); piers.frustumCulled = false; scene.add(piers);

    function archGeo(span, spring, rise, depth, thick) {
      var s = new T.Shape(), i, n = 14, h = span / 2, R = (h * h + rise * rise) / (2 * h); // two arcs meeting in a point
      function arc(r, sign) { var out = [], cx = sign * (h - R), a1 = Math.acos(Math.min(1, (R - h) / r)); for (i = 0; i <= n; i++) { var t = a1 * i / n; out.push([cx + sign * r * Math.cos(t), spring + r * Math.sin(t)]); } return out; }
      var ro = arc(R + thick, 1), ri = arc(R, 1), lo = arc(R + thick, -1), li = arc(R, -1);
      s.moveTo(ro[0][0], ro[0][1]); ro.forEach(function (p) { s.lineTo(p[0], p[1]); }); lo.slice().reverse().forEach(function (p) { s.lineTo(p[0], p[1]); }); li.forEach(function (p) { s.lineTo(p[0], p[1]); }); ri.slice().reverse().forEach(function (p) { s.lineTo(p[0], p[1]); });
      var g = new T.ExtrudeGeometry(s, { depth: depth, bevelEnabled: true, bevelSize: 0.09, bevelThickness: 0.09, bevelSegments: 2 }); g.translate(0, 0, -depth / 2); return g;
    }
    var side = [], along = archGeo(5.1, 9.4, 3.0, 0.9, 0.55), rib = archGeo(19.2, 9.4, 7.6, 0.6, 0.5);
    for (z = -22.75; z < 23; z += 6.5) [-10.2, 10.2].forEach(function (x) { var g = along.clone(); g.rotateY(Math.PI / 2); g.translate(x, 0, z); side.push(g); });
    for (z = -26; z <= 26.01; z += 6.5) { var r = rib.clone(); r.translate(0, 0, z); side.push(r); }
    World.roof = new T.Mesh(T.mergeGeometries(side), stoneW); scene.add(World.roof);
    var wallMat = stone('hall', { world: true, aux: false, side: T.DoubleSide }), wall = new T.BoxGeometry(1, 24, 70);
    [-15.4, 15.4].forEach(function (x) { var m = new T.Mesh(wall, wallMat); m.position.set(x, 10, 0); scene.add(m); });
    [-31, 31].forEach(function (zz) { var m = new T.Mesh(new T.BoxGeometry(34, 26, 1), wallMat); m.position.set(0, 11, zz); scene.add(m); });

    buildRose(scene, -30.4); buildFires(scene, FLOOR); buildCandles(scene); buildShafts(scene);
  };

  /* A great rose window: moonlight, not stained-glass brightness. */
  function buildRose(scene, z) {
    var cv = document.createElement('canvas'); cv.width = cv.height = 1024; var c = cv.getContext('2d'), R = 500; c.translate(512, 512);
    var g = c.createRadialGradient(0, 0, 20, 0, 0, R); g.addColorStop(0, '#dcebff'); g.addColorStop(0.45, '#8fb4e6'); g.addColorStop(1, '#3c5f9c'); c.fillStyle = '#000'; c.fillRect(-512, -512, 1024, 1024);
    function pane(fn, tint) { c.save(); c.beginPath(); fn(); c.closePath(); c.fillStyle = g; c.fill(); if (tint) { c.globalAlpha = 0.5; c.fillStyle = tint; c.fill(); } c.restore(); }
    pane(function () { c.arc(0, 0, 74, 0, 7); }, '#ffd89a');
    for (var i = 0; i < 12; i++) { var a = i * Math.PI / 6;
      (function (a, i) {
        pane(function () { c.moveTo(Math.cos(a - 0.2) * 96, Math.sin(a - 0.2) * 96); c.lineTo(Math.cos(a - 0.225) * 262, Math.sin(a - 0.225) * 262); c.quadraticCurveTo(Math.cos(a) * 330, Math.sin(a) * 330, Math.cos(a + 0.225) * 262, Math.sin(a + 0.225) * 262); c.lineTo(Math.cos(a + 0.2) * 96, Math.sin(a + 0.2) * 96); }, i % 2 ? '#30509a' : null);
        var b = a + Math.PI / 12; pane(function () { c.arc(Math.cos(b) * 350, Math.sin(b) * 350, 52, 0, 7); }, '#7a3550'); pane(function () { c.arc(Math.cos(a) * 420, Math.sin(a) * 420, 58, 0, 7); }, i % 2 ? null : '#2f5b8e');
        pane(function () { c.arc(Math.cos(b) * 452, Math.sin(b) * 452, 24, 0, 7); }, '#ffd89a');
      })(a, i); }
    c.strokeStyle = '#000'; c.lineWidth = 3; for (i = 0; i < 60; i++) { var q = i * Math.PI / 30; c.beginPath(); c.moveTo(Math.cos(q) * 100, Math.sin(q) * 100); c.lineTo(Math.cos(q) * R, Math.sin(q) * R); c.stroke(); } for (i = 130; i < R; i += 44) { c.beginPath(); c.arc(0, 0, i, 0, 7); c.stroke(); }
    var tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 8;
    var m = new T.Mesh(new T.CircleGeometry(5.4, 64), new T.MeshBasicMaterial({ map: tx, color: new T.Color(2.4, 2.7, 3.2), fog: false })); m.position.set(0, 12.2, z); scene.add(m); World.rose = m;
    var frame = new T.Mesh(new T.TorusGeometry(5.6, 0.42, 12, 64), stone('hall', { world: true, aux: false })); frame.position.set(0, 12.2, z + 0.1); scene.add(frame);
  }

  function buildFires(scene, FLOOR) {
    var iron = new T.MeshStandardMaterial({ color: 0x1a1613, roughness: 0.55, metalness: 0.85, envMapIntensity: 0.8 }), coal = new T.MeshBasicMaterial({ color: new T.Color(2.2, 0.5, 0.08) });
    var L = function (pts) { return new T.LatheGeometry(pts.map(function (p) { return new T.Vector2(p[0], p[1]); }), 28); };
    var bowl = [L([[0.02, 1.5], [0.2, 1.52], [0.5, 1.7], [0.68, 1.98], [0.72, 2.06], [0.78, 2.08], [0.78, 2.14], [0.7, 2.14], [0.62, 1.98], [0.42, 1.78], [0.02, 1.72]]), L([[0.42, 0], [0.42, 0.08], [0.2, 0.16], [0.09, 0.3], [0.07, 0.7], [0.14, 0.78], [0.14, 0.86], [0.07, 0.94], [0.08, 1.4], [0.2, 1.5]])];
    for (var i = 0; i < 3; i++) { var leg = new T.CylinderGeometry(0.035, 0.05, 1.7, 8); leg.rotateZ(0.42); leg.translate(0.42, 0.8, 0); leg.rotateY(i * Math.PI * 2 / 3); bowl.push(leg); }
    var geo = T.mergeGeometries(bowl.map(function (g) { return g.index ? g : g; })), fires = [];
    var places = [[-6.9, 6.4], [6.9, 6.4], [-6.9, -6.4], [6.9, -6.4], [-7.6, 14.5], [7.6, 14.5], [-7.6, -14.5], [7.6, -14.5], [-7.6, 22], [7.6, 22], [-7.6, -22], [7.6, -22]];
    var coals = new T.CircleGeometry(0.6, 20); coals.rotateX(-Math.PI / 2);
    places.forEach(function (p, k) {
      var m = new T.Mesh(geo, iron); m.position.set(p[0], FLOOR, p[1]); m.scale.setScalar(1.15); m.castShadow = k < 4; scene.add(m);
      var cm = coal.clone(), co = new T.Mesh(coals, cm); co.position.set(p[0], FLOOR + 2.32, p[1]); scene.add(co);
      var light = null; if (k < 4) { light = new T.PointLight(new T.Color(1, 0.50, 0.17), 0, 20, 1.75); light.position.set(p[0] * 0.95, FLOOR + 3.35, p[1] * 0.95); scene.add(light); }
      World.braziers.push({ x: p[0], z: p[1], y: FLOOR + 2.3, on: 1, light: light, coal: cm, seed: k * 3.7 });
      for (var j = 0; j < 3; j++) fires.push({ x: p[0] + [0, 0.24, -0.22][j], y: FLOOR + 2.24, z: p[1] + [0.05, -0.16, -0.1][j], size: [1.35, 0.95, 1.0][j], on: 1 });
    });
    World.fire = flameSet(fires);
  }
  function buildCandles(scene) {
    var n = 54, geo = new T.LatheGeometry([[0, 0], [0.05, 0], [0.052, 0.3], [0.04, 0.325], [0.02, 0.31], [0, 0.31]].map(function (p) { return new T.Vector2(p[0], p[1]); }), 10);
    var mat = new T.MeshStandardMaterial({ color: 0xe8d9b4, roughness: 0.6, emissive: new T.Color(0.5, 0.2, 0.05), emissiveIntensity: 0.7 }), mesh = new T.InstancedMesh(geo, mat, n), list = [], fl = [], r = WC.random(7);
    for (var i = 0; i < n; i++) { var a = r() * 6.283, d = 5.6 + r() * 7, c = { x: Math.cos(a) * d * 0.92, z: Math.sin(a) * d * 1.7, y: 5.0 + r() * 3.6, s: r() * 9 }; list.push(c); fl.push({ x: c.x, y: c.y + 0.32, z: c.z, size: 0.2, on: 1 }); }
    mesh.frustumCulled = false; scene.add(mesh); World.candles = { mesh: mesh, list: list, fire: flameSet(fl), on: 1 };
  }
  function buildShafts(scene) {
    var m = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { tA: texA, uT: time, k: { value: 1 } },
      vertexShader: 'varying vec2 v;varying vec3 w;void main(){v=uv;w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
      fragmentShader: 'uniform sampler2D tA;uniform float uT,k;varying vec2 v;varying vec3 w;void main(){float n=texture2D(tA,vec2(v.x*1.3+uT*.004,v.y*.18-uT*.006)).y,s=.45+.55*sin(v.x*41.)*sin(v.x*17.+2.);float e=smoothstep(0.,.25,v.x)*smoothstep(1.,.75,v.x)*smoothstep(0.,.35,v.y)*smoothstep(1.02,.8,v.y);float near=smoothstep(1.5,6.,distance(w,cameraPosition));gl_FragColor=vec4(vec3(.30,.46,.80)*e*s*n*near*k*.10,1.);}' });
    World.shaft = m; for (var i = 0; i < 4; i++) { var p = new T.Mesh(new T.PlaneGeometry(7.5, 34), m); p.position.set((i - 1.5) * 0.7, 6.2, -14.5); p.rotation.set(-1.18, 0, 0); p.rotateY((i - 1.5) * 0.42); p.renderOrder = 4; scene.add(p); }
  }

  World.buildLights = function () {
    var s = Stage.scene, key = Stage.keyLight = new T.SpotLight(new T.Color(0.62, 0.76, 1.0), 900, 40, 0.42, 0.55, 1.8);
    key.position.set(-5.5, 13.5, -8.5); key.target.position.set(0, 0, 0.2); key.castShadow = true; key.shadow.mapSize.set(Stage.TIERS[Stage.quality].shadow, Stage.TIERS[Stage.quality].shadow);
    key.shadow.camera.near = 6; key.shadow.camera.far = 26; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.018; key.shadow.radius = 3; s.add(key, key.target);
    var fill = World.fill = new T.SpotLight(new T.Color(1.0, 0.80, 0.58), 260, 40, 0.5, 0.8, 1.8); fill.position.set(6.5, 10.5, 11); fill.target.position.set(0, 0, 0); s.add(fill, fill.target);
    var rim = World.rim = new T.DirectionalLight(new T.Color(0.50, 0.68, 1.0), 1.5); rim.position.set(3, 5.5, -9); s.add(rim, rim.target);
    World.accent = new T.PointLight(0xffffff, 0, 7, 1.8); s.add(World.accent);
    World.hero = new T.SpotLight(new T.Color(1, 0.86, 0.66), 0, 14, 0.5, 0.9, 1.6); s.add(World.hero, World.hero.target);
    World.level = { key: 900, fill: 330, fire: 26, rim: 1.5 };
  };

  /* Bake what the room looks like into the reflections on every surface. */
  World.bakeEnvironment = function () {
    var r = Stage.renderer, cr = new T.WebGLCubeRenderTarget(128, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }), cc = new T.CubeCamera(0.1, 80, cr), pm = new T.PMREMGenerator(r);
    cc.position.set(0, 1.6, 0); Stage.scene.environment = null; World.board.visible = false; r.setClearColor(0x000000, 1); r.autoClear = true; cc.update(r, Stage.scene); r.autoClear = false; World.board.visible = true;
    Stage.scene.environment = pm.fromCubemap(cr.texture).texture; Stage.scene.environmentIntensity = 1.25; cr.dispose();
  };

  var M4 = new T.Matrix4();
  World.update = function (dt, real) {
    time.value = Stage.real % 1000;
    var t = Stage.real, L = World.level;
    World.braziers.forEach(function (b, i) {
      var f = 0.82 + 0.1 * Math.sin(t * 11 + b.seed) + 0.08 * Math.sin(t * 23.7 + b.seed * 2) + 0.06 * Math.sin(t * 5.1 + b.seed * 3);
      if (b.light) b.light.intensity = L.fire * b.on * f; b.coal.color.setRGB(2.4 * b.on * f, 0.55 * b.on * f, 0.08 * b.on);
      for (var j = 0; j < 3; j++) World.fire.set(i * 3 + j, b.on);
    });
    if (Stage.keyLight) { Stage.keyLight.intensity = L.key; World.fill.intensity = L.fill; World.rim.intensity = L.rim; }
    var c = World.candles; c.list.forEach(function (q, i) { var y = q.y + Math.sin(t * 0.5 + q.s) * 0.16; M4.makeTranslation(q.x, y, q.z); c.mesh.setMatrixAt(i, M4); c.fire.move(i, y + 0.31); c.fire.set(i, c.on * (0.85 + 0.15 * Math.sin(t * 9 + q.s * 5))); }); c.mesh.instanceMatrix.needsUpdate = true;
  };
  World.light = function (on) { World.braziers.forEach(function (b) { b.on = on; }); World.candles.on = on; };

  World.build = function () { buildTextures(); World.buildBoard(); World.buildHall(); World.buildLights(); World.update(0, 0); };
  World.stone = stone; World.SKINS = SKINS; World.time = time; World.texA = texA; World.texN = texN;
  WC.random = function (s) { return function () { s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5 | 0; return ((s ^ (s >>> 14)) >>> 0) / 4294967296; }; };
  WC.World = World;
})(window);

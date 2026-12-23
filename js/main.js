/*
 * Wizard's Chess - game flow, input and interface.
 * The rules live in engine.js, the pictures in stage/world/statues/cinema.
 */
(function (global) {
  'use strict';

  var WC = global.WC, T = global.THREE, E = WC.Engine, AI = WC.AI, Stage = WC.Stage, World = WC.World, Statues = WC.Statues, FX = WC.FX, Cine = WC.Cinema, Snd = WC.Sound, ScoreLib = WC.Score;
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var PLAYER = E.WHITE, FOE = E.BLACK, NAMES = ScoreLib.NAMES;

  var App = {
    game: null, level: AI.DIFFICULTIES[1], score: null, on: {}, selected: -1, targets: [], busy: false, over: false, started: false, token: 0, last: null, history: [], took: [], lost: [], startFen: null, images: {},
    prefs: { sound: true, scenes: 'full', opening: true, quality: 'auto', calm: false }
  };
  var file = E.fileOf, rank = E.rankOf, X = function (sq) { return file(sq) - 3.5; }, Z = function (sq) { return rank(sq) - 3.5; };

  /* --------------------------------------------------------------- pieces */
  function list() { return Object.keys(App.on).map(function (k) { return App.on[k]; }); }
  function sync() { Cine.actors(list()); }
  function stand(type, colour, sq) { var s = new Statues.Statue(type, colour); s.place(X(sq), Z(sq)); App.on[sq] = s; return s; }
  /** Rebuild the board from the rules engine, reusing statues where possible. */
  function setBoard() {
    Cine.clearWreck(); Statues.heaps.slice().forEach(function (h) { h.dispose(); }); FX.clear(); var pool = list(); App.on = {};
    App.game.pieces().forEach(function (p) { var i = pool.findIndex(function (s) { return s.type === p.type && s.colour === p.colour; }); if (i >= 0) { var s = pool.splice(i, 1)[0]; s.reset().place(X(p.sq), Z(p.sq)); App.on[p.sq] = s; } else stand(p.type, p.colour, p.sq); });
    pool.forEach(function (s) { s.dispose(); }); sync(); paint();
  }

  /* ---------------------------------------------------------- highlights */
  function mark(sq, type, k) { World.mark(file(sq), rank(sq), type, k); }
  function paint() {
    World.clearMarks(); if (App.last) { mark(App.last.from, 4, 0.7); mark(App.last.to, 4, 1); }
    if (App.started && App.game.inCheck(App.game.turn)) mark(App.game.kings[App.game.turn], 5);
    if (App.selected >= 0) { App.targets.forEach(function (m) { mark(m.to, m.captured ? 3 : 2); }); mark(App.selected, 1); }
  }
  function lift(sq, on) { var s = App.on[sq]; if (!s) return; Stage.run(0.22, function (k) { var v = on ? k : 1 - k; s.eyes(v); s.glow(0.55 * v, [1, 0.66, 0.3]); }, 'out', { real: true }); }
  function select(sq) { if (App.selected >= 0) lift(App.selected, false); App.selected = sq; App.targets = App.game.movesFrom(sq); lift(sq, true); paint(); }
  function deselect(quiet) { if (App.selected >= 0 && !quiet) lift(App.selected, false); App.selected = -1; App.targets = []; paint(); }

  /* --------------------------------------------------------------- moving */
  async function play(move, mine) {
    App.busy = true; var a = App.on[move.from], from = App.selected; deselect(from === move.from); if (a) a.glow(0); if (!a) { App.busy = false; return; } var token = App.token;
    var san = App.game.toSan(move), us = App.game.turn, capSq = move.flags.indexOf('e') >= 0 ? move.to + (us === E.WHITE ? 16 : -16) : move.to, v = move.captured ? App.on[capSq] : null;
    Cine.quick = App.prefs.scenes === 'quick'; Cine.calm = App.prefs.calm; World.clearMarks(); chrome(false);
    if (move.flags === 'k' || move.flags === 'q') { var ks = move.flags === 'k', base = us === E.WHITE ? 112 : 0, rf = base + (ks ? 7 : 0), rt = base + (ks ? 5 : 3), r = App.on[rf]; await Cine.castle(a, X(move.to), r, X(rt)); delete App.on[rf]; App.on[rt] = r; }
    else if (v) await Cine.battle(a, v, { x: X(move.to), z: Z(move.to) });
    else await Cine.glide(a, X(move.to), Z(move.to));
    if (token !== App.token) return;
    delete App.on[move.from]; if (v) delete App.on[capSq]; App.on[move.to] = a; sync();
    if (move.promotion) { var risen = new Statues.Statue(move.promotion, us); await Cine.promote(a, risen); if (token !== App.token) { risen.dispose(); return; } App.on[move.to] = risen; sync(); }

    App.game.makeMove(move); App.last = move; App.history.push(san); if (v) (mine ? App.took : App.lost).push(v.type);
    points(move, v, mine, san); paint(); trays(); chronicle(); hud();
    var end = App.game.result(); if (end) { await finish(end); return; }
    if (App.game.inCheck(App.game.turn)) { Snd.play('check'); var k = App.on[App.game.kings[App.game.turn]]; k.eyes(1.4); Stage.run(1.4, function (q) { k.eyes(1.4 * (1 - q)); }, 'in'); Cine.cam.shake = 0.03; say('Check', 'danger'); }
    App.busy = false; chrome(true); status(); if (App.game.turn === FOE) foe();
  }
  function points(move, v, mine, san) {
    var got = 0, S = App.score, add = function (e) { if (e) got += e.points; };
    if (!mine) { if (v) { add(S.onLoss(v.type)); if (got) floater(move.to, String(got), 'loss'); } return; }
    S.moves++; if (v) add(S.onCapture(v.type)); if (move.flags.indexOf('e') >= 0) add(S.onSpecial('enpassant')); if (move.flags === 'k' || move.flags === 'q') add(S.onSpecial('castle')); if (move.promotion) add(S.onSpecial('promotion')); if (/[+#]/.test(san)) add(S.onCheck());
    if (got) { floater(move.to, '+' + got, 'gain'); Snd.play('coin', S.streak); }
  }
  async function finish(end) {
    App.over = true; var won = end.winner === PLAYER, draw = end.winner === 0, loser = won ? FOE : PLAYER;
    if (end.type === 'checkmate') {
      var ksq = App.game.kings[loser], king = App.on[ksq], hunters = list().filter(function (s) { return s.colour !== loser && Math.hypot(s.root.position.x - X(ksq), s.root.position.z - Z(ksq)) < 9 && s.type !== 6; }).slice(0, 8);
      World.clearMarks(); chrome(false); if (App.prefs.scenes !== 'off') { await Stage.wait(0.35); await Cine.checkmate(king, hunters, won); delete App.on[ksq]; sync(); }
    } else Snd.play('bell');
    App.score.onGameEnd(end, PLAYER); hud(); App.busy = false; results(end, won, draw);
  }

  /* ------------------------------------------------------------- opponent */
  var worker = null, seq = 0, waiting = {};
  function initWorker() {
    if (!global.Worker) return null; try {
      var w = new global.Worker(WC.workerURL || 'js/worker.js'); w.onmessage = function (ev) { var cb = waiting[ev.data.id]; delete waiting[ev.data.id]; if (cb) cb(ev.data); };
      w.onerror = function () { worker = null; Object.keys(waiting).forEach(function (k) { var cb = waiting[k]; delete waiting[k]; cb(null); }); }; return w;
    } catch (e) { return null; }
  }
  function resolve(d) { return d && App.game.generateMoves({ legal: true }).filter(function (m) { return m.from === d.from && m.to === d.to && (m.promotion || 0) === (d.promotion || 0); })[0]; }
  function inline() { var r = AI.chooseMove(App.game, App.level); return r && r.move; }
  function foe() {
    if (App.over) return; var token = App.token; status(); setTimeout(function () {
      if (token !== App.token || App.over) return; var go = function (m) { if (m && token === App.token && !App.over) play(m, false); };
      if (worker) { var id = ++seq; waiting[id] = function (d) { if (token !== App.token || App.over) return; go(resolve(d && d.move) || inline()); }; worker.postMessage({ id: id, fen: App.game.fen(), level: App.level }); } else go(inline());
    }, 320);
  }

  /* ---------------------------------------------------------------- input */
  var ray = new T.Raycaster(), ground = new T.Plane(new T.Vector3(0, 1, 0), 0), hit = new T.Vector3(), nd = new T.Vector2();
  function pointAt(x, y, h) { nd.set((x / Stage.width) * 2 - 1, 1 - (y / Stage.height) * 2); Stage.camera.updateMatrixWorld(); ray.setFromCamera(nd, Stage.camera); ground.constant = -(h || 0); return ray.ray.intersectPlane(ground, hit); }
  function squareAt(p) { if (!p) return -1; var f = Math.floor(p.x + 4), r = Math.floor(p.z + 4); return f < 0 || r < 0 || f > 7 || r > 7 ? -1 : E.sq0x88(f, r); }
  /** The statue under the finger, treating each as an upright capsule. */
  function statueAt(x, y) {
    pointAt(x, y); var o = ray.ray.origin, d = ray.ray.direction, best = -1, bd = 1e9; Object.keys(App.on).forEach(function (k) {
      var s = App.on[k], p = s.root.position, dx = o.x - p.x, dz = o.z - p.z, a = d.x * d.x + d.z * d.z, t = a > 1e-6 ? -(dx * d.x + dz * d.z) / a : 0, yy = Math.max(0, Math.min(s.height * 0.95, o.y + d.y * t)); if (Math.abs(d.y) > 1e-5 && (o.y + d.y * t < 0 || o.y + d.y * t > s.height * 0.95)) t = (yy - o.y) / d.y;
      var m = Math.hypot(o.x + d.x * t - p.x, o.z + d.z * t - p.z), r = yy < 0.12 ? 0.38 : 0.27; if (t > 0 && m < r && t < bd) { bd = t; best = +k; }
    }); return best;
  }
  function pick(x, y) { var sq = squareAt(pointAt(x, y)), st = statueAt(x, y), legal = function (q) { return App.targets.some(function (m) { return m.to === q; }); }; if (App.selected >= 0) { if (st >= 0 && legal(st)) return st; if (sq >= 0 && legal(sq)) return sq; } return st >= 0 ? st : sq; }
  function mine(sq) { return sq >= 0 && App.on[sq] && App.on[sq].colour === PLAYER; }
  function ready() { return App.started && !App.busy && !App.over && !Cine.busy && App.game.turn === PLAYER; }
  function tryMove(sq) { var m = App.targets.filter(function (q) { return q.to === sq; }); if (!m.length) return false; if (m[0].promotion) ascend(m); else play(m[0], true); return true; }
  function tap(x, y, already) {
    var sq = pick(x, y); if (App.selected >= 0 && tryMove(sq)) return;
    if (mine(sq)) { if (App.selected === sq && !already) { deselect(); return; } if (App.selected !== sq) { Snd.play('select'); select(sq); } return; }
    if (App.selected >= 0) { Snd.play('deny'); deselect(); }
  }
  function bindInput() {
    var c = $('#stage'), P = {}, g = null, pinch = 0, V = Cine.view;
    c.addEventListener('pointerdown', function (ev) {
      ev.preventDefault(); if (Cine.busy) { if (Cine.film || document.body.classList.contains('is-film')) hintSkip(); return; } if (!App.started) return; P[ev.pointerId] = { x: ev.clientX, y: ev.clientY }; try { c.setPointerCapture(ev.pointerId); } catch (e) { /* fine */ }
      var ids = Object.keys(P); if (ids.length === 2) { var a = P[ids[0]], b = P[ids[1]]; pinch = Math.hypot(a.x - b.x, a.y - b.y); if (g && g.drag) drop(true); g = { pinch: true, z: V.zoom }; return; }
      var sq = ready() ? pick(ev.clientX, ev.clientY) : -1, own = mine(sq) && !(App.selected >= 0 && App.targets.some(function (m) { return m.to === sq; })); g = { x: ev.clientX, y: ev.clientY, sq: sq, own: own, az: V.az, el: V.el, fresh: false }; if (own && App.selected !== sq) { Snd.play('select'); select(sq); g.fresh = true; }
    });
    c.addEventListener('pointermove', function (ev) {
      var p = P[ev.pointerId]; if (!p || !g) return; p.x = ev.clientX; p.y = ev.clientY; var ids = Object.keys(P);
      if (g.pinch) { if (ids.length < 2) return; var a = P[ids[0]], b = P[ids[1]], d = Math.hypot(a.x - b.x, a.y - b.y); V.zoom = Math.max(0.5, Math.min(1.35, g.z * pinch / Math.max(40, d))); Cine.refit(); return; }
      var dx = ev.clientX - g.x, dy = ev.clientY - g.y; if (!g.drag && !g.orbit && Math.hypot(dx, dy) < 9) return;
      if (g.own && !g.orbit && ready()) { var s = App.on[g.sq]; if (!s) return; g.drag = s; var q = pointAt(ev.clientX, ev.clientY - (ev.pointerType === 'touch' ? 34 : 0), 0.28); if (q) { s.root.position.set(q.x, 0.28, q.z); var over = squareAt(q); if (over !== g.over) { g.over = over; paint(); if (App.targets.some(function (m) { return m.to === over; })) mark(over, 1); } } }
      else if (!g.own) { g.orbit = true; V.az = g.az - dx * 0.0062; V.el = Math.max(-0.7, Math.min(0.6, g.el + dy * 0.004)); Cine.refit(); }
    });
    function drop(cancel) { var s = g.drag, from = g.sq, to = cancel ? -1 : squareAt(s.root.position); s.root.position.set(X(from), 0, Z(from)); g.drag = null; if (to >= 0 && to !== from && App.targets.some(function (m) { return m.to === to; })) { var p = s.root.position; p.set(X(from), 0, Z(from)); tryMove(to); } else { if (to !== from && !cancel) Snd.play('deny'); paint(); } }
    function up(ev) { var had = P[ev.pointerId]; delete P[ev.pointerId]; if (!had || !g) return; if (g.pinch) { if (!Object.keys(P).length) g = null; return; } if (g.drag) drop(ev.type === 'pointercancel'); else if (!g.orbit && ev.type === 'pointerup' && ready() && !g.fresh) tap(ev.clientX, ev.clientY); g = null; }
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', function (ev) { ev.preventDefault(); if (Cine.busy || !App.started) return; V.zoom = Math.max(0.5, Math.min(1.35, V.zoom * (1 + ev.deltaY * 0.0012))); Cine.refit(); }, { passive: false });
    ['touchmove', 'gesturestart'].forEach(function (e) { document.addEventListener(e, function (ev) { if (!ev.target.closest || !ev.target.closest('.scroll')) ev.preventDefault(); }, { passive: false }); });
  }
  function ascend(moves) {
    App.busy = true; var box = $('#ascend .choices'); box.innerHTML = ''; [E.QUEEN, E.ROOK, E.BISHOP, E.KNIGHT].forEach(function (t) { var b = document.createElement('button'); b.className = 'choice'; b.innerHTML = '<img alt="" src="' + App.images[t + ':1'] + '"><span>' + NAMES[t] + '</span>'; b.onclick = function () { close('#ascend'); play(moves.filter(function (m) { return m.promotion === t; })[0], true); }; box.appendChild(b); }); open('#ascend');
  }

  /* ------------------------------------------------------------ interface */
  function chrome(on) { document.body.classList.toggle('is-acting', !on); }
  function status() {
    if (!App.started) return; var yours = App.game.turn === PLAYER, chk = App.game.inCheck(App.game.turn); document.body.dataset.turn = yours ? 'you' : 'foe';
    $('#status').textContent = App.over ? 'The duel is over' : yours ? (chk ? 'Your king is in check' : 'Your move') : (chk ? 'Their king is in check' : 'Considering'); $('#btnUndo').disabled = !App.history.length || !yours; $('#btnHint').disabled = !yours || App.over;
  }
  function hud() { var S = App.score, c = S.comboMultiplier(); $('#score').textContent = S.total.toLocaleString(); $('#combo').textContent = c > 1 ? '\u00d7' + c.toFixed(2).replace(/\.?0+$/, '') + ' streak' : S.rank(); $('#combo').classList.toggle('is-hot', c > 1); $('#foeName').textContent = App.level.name; }
  function trays() {
    var val = { 1: 1, 2: 3, 3: 3, 4: 5, 5: 9 }, sum = function (l) { return l.reduce(function (s, t) { return s + (val[t] || 0); }, 0); }, row = function (l, col) { return l.slice().sort(function (a, b) { return b - a; }).map(function (t) { return '<img alt="' + NAMES[t] + '" src="' + App.images[t + ':' + col] + '">'; }).join(''); }, d = sum(App.took) - sum(App.lost);
    $('#took').innerHTML = row(App.took, FOE) + (d > 0 ? '<b>+' + d + '</b>' : ''); $('#lost').innerHTML = row(App.lost, PLAYER) + (d < 0 ? '<b>+' + (-d) + '</b>' : '');
  }
  function chronicle() { var h = App.history, o = ''; for (var i = 0; i < h.length; i += 2) o += '<li><span>' + (i / 2 + 1) + '</span><b>' + h[i] + '</b><i>' + (h[i + 1] || '') + '</i></li>'; $('#moves').innerHTML = o || '<li class="none">No moves yet.</li>'; }
  function floater(sq, text, kind) { var p = new T.Vector3(X(sq), 1.3, Z(sq)).project(Stage.camera), n = document.createElement('div'); n.className = 'floater ' + kind; n.textContent = text; n.style.left = Math.max(40, Math.min(Stage.width - 40, (p.x * 0.5 + 0.5) * Stage.width)) + 'px'; n.style.top = Math.max(70, (0.5 - p.y * 0.5) * Stage.height) + 'px'; $('#floaters').appendChild(n); setTimeout(function () { n.remove(); }, 1700); }
  function say(text, kind) { var n = document.createElement('div'); n.className = 'say ' + (kind || ''); n.textContent = text; $('#floaters').appendChild(n); setTimeout(function () { n.remove(); }, 1900); }
  var cardT; function card(text) { var c = $('#card'); clearTimeout(cardT); c.classList.remove('on'); if (!text || Stage.skipping) return; cardT = setTimeout(function () { c.textContent = text; c.classList.add('on'); cardT = setTimeout(function () { c.classList.remove('on'); }, 2900); }, 350); }
  function title(on) { $('#title').classList.toggle('on', !!on && !Stage.skipping); }
  var skipT; function hintSkip() { $('#skip').classList.add('on'); clearTimeout(skipT); skipT = setTimeout(function () { $('#skip').classList.remove('on'); }, 2600); }

  function open(sel) { var m = $(sel); m.hidden = false; void m.offsetWidth; m.classList.add('on'); }
  function close(sel) { var m = $(sel); m.classList.remove('on'); setTimeout(function () { if (!m.classList.contains('on')) m.hidden = true; }, 260); }
  function fame(sel, id) { var l = ScoreLib.highScores(id); $(sel).innerHTML = l.length ? l.map(function (s, i) { return '<li><span>' + (i + 1) + '</span><b>' + s.score.toLocaleString() + '</b><i>' + ({ win: 'Won', loss: 'Lost', draw: 'Drew' }[s.result] || s.result) + ', ' + s.moves + ' moves</i></li>'; }).join('') : '<li class="none">No duels finished at this level yet.</li>'; }
  function levels() {
    var box = $('#levels'); box.innerHTML = ''; AI.DIFFICULTIES.forEach(function (l) {
      var b = document.createElement('button'), best = ScoreLib.bestScore(l.id); b.className = 'level' + (l.id === App.level.id ? ' on' : ''); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(l.id === App.level.id)); b.innerHTML = '<strong>' + l.name + '</strong><em>' + l.blurb + '</em><span>\u00d7' + l.scoreMultiplier + ' points' + (best ? '<br>best ' + best.toLocaleString() : '') + '</span>';
      b.onclick = function () { App.level = l; Snd.play('tap'); levels(); save(); }; box.appendChild(b);
    });
  }
  function results(end, won, draw) {
    var S = App.score, place = ScoreLib.submitScore(App.level.id, { score: S.total, date: new Date().toISOString().slice(0, 10), result: draw ? 'draw' : won ? 'win' : 'loss', moves: S.moves }), sec = S.elapsed();
    $('#endTitle').textContent = draw ? 'A truce' : won ? 'Checkmate' : 'Your king has fallen'; $('#endWhy').textContent = draw ? end.reason + '. Neither army holds the hall.' : won ? 'The hall is yours.' : App.level.name + ' holds the hall.'; $('#endScore').textContent = S.total.toLocaleString(); $('#endRank').textContent = S.rank() + (place === 0 ? ', your best yet at this level' : '');
    $('#endStats').innerHTML = [['Moves', S.moves], ['Taken', S.captures], ['Lost', S.losses], ['Time', Math.floor(sec / 60) + ':' + ('0' + sec % 60).slice(-2)]].map(function (r) { return '<div><dt>' + r[0] + '</dt><dd>' + r[1] + '</dd></div>'; }).join(''); fame('#endFame', App.level.id); if (end.type !== 'checkmate' || App.prefs.scenes === 'off') Cine.view.menu = 1; setTimeout(function () { document.body.classList.add('in-menu'); open('#end'); }, 500);
  }

  /* ------------------------------------------------------------- controls */
  function save() { ScoreLib.savePrefs({ prefs: App.prefs, levelId: App.level.id }); }
  function prefs() {
    var p = App.prefs; Snd.setEnabled(p.sound); Cine.calm = p.calm; $('#optSound').checked = p.sound; $('#optOpening').checked = p.opening; $$('[data-set]').forEach(function (b) { var on = String(p[b.dataset.set]) === b.dataset.value; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); save();
  }
  function start(fen) {
    App.token++; App.game = new E.Game(); App.game.trackRepetition = true; try { App.game.reset(fen || E.START_FEN); } catch (e) { App.game.reset(E.START_FEN); }
    App.score = new ScoreLib.Score(App.level); App.selected = -1; App.targets = []; App.over = false; App.last = null; App.history = []; App.took = []; App.lost = []; App.started = false; setBoard(); trays(); chronicle(); hud();
  }
  async function begin() {
    start(App.startFen); document.body.classList.remove('in-menu'); App.busy = true; Snd.play('ascend'); await Cine.menu(false); App.started = true; App.busy = false; chrome(true); document.body.classList.add('in-game'); measure(); paint(); status(); var end = App.game.result(); if (end) { finish(end); return; } if (App.game.turn === FOE) { App.busy = true; foe(); }
  }
  function toMenu() { App.token++; App.started = false; App.busy = false; deselect(true); list().forEach(function (s) { s.reset(); }); World.clearMarks(); document.body.classList.remove('in-game', 'is-acting'); document.body.classList.add('in-menu'); Cine.view.menu = 1; levels(); open('#choose'); }
  function undo() {
    if (!ready() || !App.history.length) return; App.token++; App.game.unmakeMove(); App.history.pop(); while (App.game.history.length && App.game.turn !== PLAYER) { App.game.unmakeMove(); App.history.pop(); }
    App.score.onSpecial('undo'); App.score.streak = 0; App.selected = -1; App.targets = []; var h = App.game.history; App.last = h.length ? h[h.length - 1].move : null; recount(); setBoard(); Snd.play('gather', 0.7); FX.dust(0, 0.05, 0, { count: 30, spread: 3.5, size: 1.2 }); trays(); chronicle(); hud(); status(); if (App.game.turn === FOE) { App.busy = true; foe(); }
  }
  function recount() { App.took = []; App.lost = []; App.game.history.forEach(function (u) { if (u.move.captured) (u.move.piece > 0 ? App.took : App.lost).push(Math.abs(u.move.captured)); }); }
  function hint() { if (!ready()) return; var m = AI.bestMoveFor(App.game, 3); if (!m) return; App.score.onSpecial('hint'); hud(); Snd.play('coin', 4); deselect(); mark(m.from, 6); mark(m.to, 6); var c = [0.5, 1.4, 2.4]; FX.beam(function () { return new T.Vector3(X(m.from), 0.5, Z(m.from)); }, function () { return new T.Vector3(X(m.to), 0.1, Z(m.to)); }, 0.9, c, 0.05); FX.motes(X(m.to), 0.3, Z(m.to), { count: 16, spread: 0.4, color: c }); var t = App.token, n = App.history.length; setTimeout(function () { if (t === App.token && n === App.history.length && App.selected < 0) paint(); }, 2600); }
  function changeView() { if (Cine.busy) return; var V = Cine.view, order = ['high', 'low', 'top'], moved = V.az || V.el || V.zoom !== 1; if (!moved) V.mode = order[(order.indexOf(V.mode) + 1) % 3]; V.az = V.el = 0; V.zoom = 1; swing(); }
  function swing() { Cine.busy = true; Snd.play('whoosh', 0.5); Cine.toPlay(0.8).then(function () { Cine.busy = false; Stage.skipping = false; Cine.refit(); }); }
  function flip() { if (Cine.busy) return; Cine.view.side = Cine.view.side ? 0 : Math.PI; Cine.view.az = 0; close('#menu'); swing(); }
  function measure() { var t = $('#top').getBoundingClientRect(), b = $('#bar').getBoundingClientRect(), H = Stage.height, wide = Stage.width / H > 1.15 && H < 560; Cine.inset = wide ? { top: 14, bottom: 12, left: Math.max(150, t.width), right: Math.max(84, b.width) } : { top: Math.max(t.bottom + 6, 40), bottom: Math.max(H - b.top + 6, 40), left: 0, right: 0 }; if (App.started) Cine.refit(); }

  async function film() {
    close('#choose'); close('#menu'); document.body.classList.remove('in-menu', 'in-game', 'is-acting'); App.token++; App.started = false; start(App.startFen); Cine.view.menu = 0; hintSkip(); await Cine.opening(card, title); title(false); toMenu();
  }
  function bindUI() {
    var on = function (s, fn) { $(s).addEventListener('click', fn); };
    on('#enter', function () { Snd.unlock(); $('#gate').classList.add('gone'); setTimeout(function () { $('#gate').hidden = true; }, 900); if (App.prefs.opening) film(); else { start(App.startFen); Cine.ready(); Stage.film.fade = 1; Stage.run(1.4, function (k) { Stage.film.fade = 1 - k; }, 'soft', { real: true }); toMenu(); } });
    on('#skip', function () { if (!Cine.busy) return; Snd.hush(); $('#skip').classList.remove('on'); card(''); title(false); Stage.skip(); });
    on('#begin', function () { close('#choose'); begin(); }); on('#again', function () { close('#end'); begin(); }); on('#other', function () { close('#end'); start(App.startFen); toMenu(); });
    on('#btnUndo', undo); on('#btnHint', hint); on('#btnView', changeView); on('#btnMenu', function () { Snd.play('page'); fame('#fame', App.level.id); $('#fameLevel').textContent = App.level.name; open('#menu'); });
    on('#mNew', function () { close('#menu'); if (Cine.busy) return; start(App.startFen); toMenu(); }); on('#mFlip', flip); on('#mFilm', function () { if (!Cine.busy) film(); });
    $$('[data-close]').forEach(function (b) { b.addEventListener('click', function () { close('#' + b.dataset.close); Snd.play('tap'); }); }); $$('.sheet').forEach(function (m) { m.addEventListener('click', function (e) { if (e.target === m && m.id === 'menu') close('#menu'); }); });
    $$('[data-tab]').forEach(function (b) { b.addEventListener('click', function () { $$('[data-tab]').forEach(function (q) { q.setAttribute('aria-selected', String(q === b)); }); $$('.tab').forEach(function (t) { t.hidden = t.id !== b.dataset.tab; }); Snd.play('page'); }); });
    $$('[data-set]').forEach(function (b) { b.addEventListener('click', function () { var k = b.dataset.set, v = b.dataset.value; App.prefs[k] = v === 'true' ? true : v === 'false' ? false : v; if (k === 'quality') Stage.setQuality(v); Snd.play('tap'); prefs(); }); });
    $('#optSound').addEventListener('change', function (e) { App.prefs.sound = e.target.checked; prefs(); }); $('#optOpening').addEventListener('change', function (e) { App.prefs.opening = e.target.checked; prefs(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' || (e.key === ' ' && Cine.busy)) { if (Cine.busy && document.body.classList.contains('is-film')) { e.preventDefault(); $('#skip').click(); return; } close('#menu'); if (App.selected >= 0) deselect(); } if (!App.started || e.target.tagName === 'INPUT') return; if (e.key === 'u') undo(); if (e.key === 'h') hint(); if (e.key === 'v') changeView(); if (e.key === 'f') flip(); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) Snd.unlock(); }); document.addEventListener('pointerdown', function () { if (App.started || Cine.busy) Snd.unlock(); }, { passive: true });
  }

  /* ----------------------------------------------------------------- boot */
  function progress(t) { $('#loading').textContent = t; return new Promise(function (r) { setTimeout(r, 16); }); }
  async function boot() {
    var saved = ScoreLib.loadPrefs() || {}, p = saved.prefs || (saved.sound !== undefined ? { sound: saved.sound } : {}); ['sound', 'scenes', 'opening', 'quality', 'calm'].forEach(function (k) { if (p[k] !== undefined && typeof p[k] === typeof App.prefs[k]) App.prefs[k] = p[k]; }); if (App.prefs.scenes === 'off') App.prefs.scenes = 'quick';
    if (!Object.keys(p).length && global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches) { App.prefs.scenes = 'quick'; App.prefs.opening = false; App.prefs.calm = true; }
    var q = new URLSearchParams(global.location.search); App.startFen = q.get('fen'); var id = q.get('level') || saved.levelId; AI.DIFFICULTIES.forEach(function (d) { if (d.id === id) App.level = d; });
    try { Stage.init($('#stage'), App.prefs.quality); } catch (e) { $('#loading').textContent = 'This browser cannot draw 3D graphics (WebGL 2), which the game needs.'; return; }
    Stage.onlost = function () { $('#gate').hidden = false; $('#gate').classList.remove('gone'); $('#enter').hidden = true; $('#loading').innerHTML = 'The graphics were interrupted. <a href="">Reload the hall</a>'; };
    try { if (document.fonts && document.fonts.load) await Promise.race([document.fonts.load('400 40px "IM Fell"'), new Promise(function (r) { setTimeout(r, 1500); })]); } catch (e) { /* fall back to Georgia */ }
    await progress('Raising the hall'); World.build(); FX.init(); await progress('Carving the pieces'); await Statues.load(); await progress('Lighting the fires'); World.bakeEnvironment(); App.images = Statues.portraits(); worker = initWorker();
    var touched = 0; ['pointerdown', 'pointermove', 'wheel', 'keydown'].forEach(function (e) { document.addEventListener(e, function () { touched = performance.now(); }, { passive: true }); }); Stage.idle = function () { return App.started && !Cine.busy && performance.now() - touched > 1500; };
    Stage.updaters.push(World.update, FX.update, Statues.update, Cine.update); bindInput(); bindUI(); prefs(); start(App.startFen); Stage.onresize = function () { measure(); }; measure();
    Stage.film.fade = 1; Cine.cam.p.set(0, 1, 26); Cine.busy = true; Stage.start(); $('#loading').textContent = ''; $('#enter').hidden = false; document.body.classList.add('is-ready'); App.booted = true;
  }
  App.play = play; App.resolve = resolve; WC.App = App; if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(window);

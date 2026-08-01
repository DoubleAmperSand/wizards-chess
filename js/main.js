/*
 * Wizard's Chess — application shell.
 * Board rendering, input (tap + drag), battle choreography, scoring and flow.
 */
(function (global) {
  'use strict';

  var E = global.WC.Engine;
  var AI = global.WC.AI;
  var FX = global.WC.FX;
  var Snd = global.WC.Sound;
  var Pieces = global.WC.Pieces;
  var ScoreLib = global.WC.Score;

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  var PLAYER = E.WHITE;
  var ENGINE_SIDE = E.BLACK;

  var App = {
    game: null,
    level: AI.DIFFICULTIES[1],
    score: null,
    selected: -1,
    targets: [],
    busy: false,
    flipped: false,
    over: false,
    pieceSeq: 0,
    bySquare: {},        // 0x88 square -> piece record
    prefs: { sound: true, effects: true, ambient: true },
    lastMove: null,
    pendingPromotion: null,
    turnToken: 0,
    history: [],         // { san, colour, number }
    capturedByPlayer: [],
    capturedByEngine: []
  };

  /* ------------------------------------------------------------ elements */
  var el = {};

  function cacheElements() {
    el.board = $('#board');
    el.squares = $('#squares');
    el.pieces = $('#pieces');
    el.frame = $('#boardFrame');
    el.floats = $('#floats');
    el.promo = $('#promo');
    el.dragLayer = $('#dragLayer');
    el.status = $('#statusText');
    el.statusCard = $('#statusCard');
    el.turnDot = $('#turnDot');
    el.scoreValue = $('#scoreValue');
    el.comboValue = $('#comboValue');
    el.bestValue = $('#bestValue');
    el.rankValue = $('#rankValue');
    el.moveList = $('#moveList');
    el.takenByPlayer = $('#takenByPlayer');
    el.takenByEngine = $('#takenByEngine');
    el.advantage = $('#advantage');
    el.levelName = $('#levelName');
    el.levelBlurb = $('#levelBlurb');
    el.thinking = $('#thinking');
  }

  /* --------------------------------------------------------------- board */

  function buildBoard() {
    el.squares.innerHTML = '';
    for (var rank = 0; rank < 8; rank++) {
      for (var file = 0; file < 8; file++) {
        var sq = E.sq0x88(file, rank);
        var d = document.createElement('div');
        d.className = 'square ' + ((file + rank) % 2 === 0 ? 'light' : 'dark');
        d.dataset.sq = sq;
        if (file === 0) {
          var r = document.createElement('span');
          r.className = 'sq-label rank';
          r.textContent = 8 - rank;
          d.appendChild(r);
        }
        if (rank === 7) {
          var f = document.createElement('span');
          f.className = 'sq-label file';
          f.textContent = 'abcdefgh'[file];
          d.appendChild(f);
        }
        el.squares.appendChild(d);
      }
    }
  }

  function squareEl(sq) {
    return el.squares.querySelector('[data-sq="' + sq + '"]');
  }

  function transformFor(sq) {
    var t = 'translate(' + (E.fileOf(sq) * 100) + '%,' + (E.rankOf(sq) * 100) + '%)';
    return App.flipped ? t + ' rotate(180deg)' : t;
  }

  function placePiece(rec) {
    rec.el.style.transform = transformFor(rec.sq);
  }

  function createPiece(type, colour, sq) {
    var node = document.createElement('div');
    node.className = 'piece ' + (colour === E.WHITE ? 'white' : 'black');
    node.dataset.id = 'p' + (++App.pieceSeq);
    node.innerHTML = Pieces.svg(type, colour);
    var rec = { el: node, sq: sq, type: type, colour: colour, id: node.dataset.id };
    node.style.transform = transformFor(sq);
    el.pieces.appendChild(node);
    App.bySquare[sq] = rec;
    return rec;
  }

  function renderAllPieces() {
    el.pieces.innerHTML = '';
    App.bySquare = {};
    App.pieceSeq = 0;
    App.game.pieces().forEach(function (p) { createPiece(p.type, p.colour, p.sq); });
  }

  function refreshTransforms() {
    Object.keys(App.bySquare).forEach(function (sq) { placePiece(App.bySquare[sq]); });
  }

  /* ------------------------------------------------------------ highlights */

  function clearHighlights() {
    $$('.square', el.squares).forEach(function (s) {
      s.classList.remove('is-selected', 'is-target', 'is-capture', 'is-check', 'is-last');
    });
    $$('.piece', el.pieces).forEach(function (p) { p.classList.remove('is-selected'); });
  }

  function paintLastMove() {
    if (!App.lastMove) return;
    var a = squareEl(App.lastMove.from), b = squareEl(App.lastMove.to);
    if (a) a.classList.add('is-last');
    if (b) b.classList.add('is-last');
  }

  function paintCheck() {
    if (App.game.inCheck(App.game.turn)) {
      var k = squareEl(App.game.kings[App.game.turn]);
      if (k) k.classList.add('is-check');
    }
  }

  function showTargets(sq) {
    clearHighlights();
    paintLastMove();
    paintCheck();
    App.selected = sq;
    App.targets = App.game.movesFrom(sq);
    var s = squareEl(sq);
    if (s) s.classList.add('is-selected');
    var rec = App.bySquare[sq];
    if (rec) rec.el.classList.add('is-selected');
    App.targets.forEach(function (m) {
      var t = squareEl(m.to);
      if (!t) return;
      t.classList.add(m.captured ? 'is-capture' : 'is-target');
    });
  }

  function deselect() {
    App.selected = -1;
    App.targets = [];
    clearHighlights();
    paintLastMove();
    paintCheck();
  }

  /* ------------------------------------------------------------- geometry */

  function centreInViewport(sq) {
    var s = squareEl(sq);
    var r = s.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, rect: r };
  }

  function centreInFrame(sq) {
    var s = squareEl(sq).getBoundingClientRect();
    var f = el.frame.getBoundingClientRect();
    return { x: s.left - f.left + s.width / 2, y: s.top - f.top + s.height / 2, size: s.width };
  }

  /* ------------------------------------------------------------ animation */

  function delta(from, to) {
    return { dx: E.fileOf(to) - E.fileOf(from), dy: E.rankOf(to) - E.rankOf(from) };
  }

  function T(from, fx, fy, extra) {
    var x = (E.fileOf(from) + (fx || 0)) * 100;
    var y = (E.rankOf(from) + (fy || 0)) * 100;
    var t = 'translate(' + x + '%,' + y + '%)';
    if (App.flipped) t += ' rotate(180deg)';
    return t + (extra ? ' ' + extra : '');
  }

  function animate(node, frames, options) {
    if (!node.animate) return Promise.resolve();
    var anim = node.animate(frames, Object.assign({ fill: 'forwards' }, options));
    return anim.finished.catch(function () { }).then(function () { try { anim.cancel(); } catch (e) { } });
  }

  function speed(ms) {
    return App.prefs.effects ? ms : Math.round(ms * 0.35);
  }

  function trailAlong(fromSq, toSq, duration, palette) {
    if (!App.prefs.effects) return;
    var a = centreInViewport(fromSq), b = centreInViewport(toSq);
    var steps = Math.max(4, Math.round(duration / 34));
    for (var i = 0; i < steps; i++) {
      (function (i) {
        setTimeout(function () {
          var f = i / steps;
          FX.trail(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, { palette: palette, count: 2 });
        }, (duration / steps) * i);
      })(i);
    }
  }

  function paletteFor(colour) { return colour === E.WHITE ? 'gold' : 'violet'; }

  /* A quiet move: the piece lifts, drifts and settles. */
  async function animateGlide(rec, move) {
    var isKnight = rec.type === E.KNIGHT;
    var d = delta(move.from, move.to);
    var dur = speed(isKnight ? 420 : 340);
    rec.el.classList.add('is-moving');
    Snd.play(isKnight ? 'lift' : 'slide');
    trailAlong(move.from, move.to, dur, paletteFor(rec.colour));

    var arc = isKnight ? -0.42 : -0.12;
    await animate(rec.el, [
      { transform: T(move.from, 0, 0, 'scale(1)'), offset: 0 },
      { transform: T(move.from, d.dx * 0.5, d.dy * 0.5 + arc, 'scale(1.16)'), offset: 0.55 },
      { transform: T(move.to, 0, 0, 'scale(1)'), offset: 1 }
    ], { duration: dur, easing: 'cubic-bezier(.25,.9,.3,1)' });

    rec.el.classList.remove('is-moving');
    rec.el.style.transform = transformFor(move.to);
    Snd.play('move');
    var c = centreInViewport(move.to);
    FX.shockwave(c.x, c.y, { to: c.rect.width * 0.55, life: 0.34, width: 2, alpha: 0.4, colour: rec.colour === E.WHITE ? '#ffd479' : '#c79bff' });
  }

  /* A capture at range: the piece hurls a bolt of magic first. */
  async function animateRangedKill(attacker, defender, move) {
    var pal = paletteFor(attacker.colour);
    var boltColour = attacker.colour === E.WHITE ? '#ffc46b' : '#b98cff';
    attacker.el.classList.add('is-casting');
    var d = delta(move.from, move.to);

    await animate(attacker.el, [
      { transform: T(move.from, 0, 0, 'scale(1)') },
      { transform: T(move.from, -d.dx * 0.12, -d.dy * 0.12, 'scale(1.1)') }
    ], { duration: speed(200), easing: 'ease-out' });

    var a = centreInViewport(move.from), b = centreInViewport(move.to);
    Snd.play('lift');
    for (var i = 0; i < 3; i++) {
      setTimeout(function () { FX.bolt(a.x, a.y, b.x, b.y, { colour: boltColour, jitter: 14 + Math.random() * 12 }); }, i * 45);
    }
    FX.burst(a.x, a.y, { count: 14, palette: pal, gravity: 0, drag: 3, maxSpeed: 240 });
    await wait(speed(200));

    await impact(attacker, defender, move, { melee: false });

    attacker.el.classList.remove('is-casting');
    attacker.el.classList.add('is-moving');
    trailAlong(move.from, move.to, speed(320), pal);
    await animate(attacker.el, [
      { transform: T(move.from, -d.dx * 0.12, -d.dy * 0.12, 'scale(1.1)') },
      { transform: T(move.to, 0, 0, 'scale(1)') }
    ], { duration: speed(320), easing: 'cubic-bezier(.3,.9,.3,1)' });
    attacker.el.classList.remove('is-moving');
    attacker.el.style.transform = transformFor(move.to);
  }

  /* A capture in close quarters: wind up, charge, collide. */
  async function animateMeleeKill(attacker, defender, move) {
    var d = delta(move.from, move.to);
    var pal = paletteFor(attacker.colour);
    var isKnight = attacker.type === E.KNIGHT;
    attacker.el.classList.add('is-attacking');

    // wind up
    await animate(attacker.el, [
      { transform: T(move.from, 0, 0, 'scale(1)') },
      { transform: T(move.from, -d.dx * 0.22, -d.dy * 0.22, 'scale(1.05)') }
    ], { duration: speed(170), easing: 'cubic-bezier(.3,0,.7,1)' });

    // charge
    Snd.play('lift');
    trailAlong(move.from, move.to, speed(180), pal);
    var lunge = isKnight
      ? [
        { transform: T(move.from, -d.dx * 0.22, -d.dy * 0.22, 'scale(1.05)') },
        { transform: T(move.from, d.dx * 0.45, d.dy * 0.45 - 0.5, 'scale(1.3)'), offset: 0.5 },
        { transform: T(move.from, d.dx * 0.82, d.dy * 0.82, 'scale(1.2)') }
      ]
      : [
        { transform: T(move.from, -d.dx * 0.22, -d.dy * 0.22, 'scale(1.05)') },
        { transform: T(move.from, d.dx * 0.82, d.dy * 0.82, 'scale(1.18)') }
      ];
    await animate(attacker.el, lunge, { duration: speed(190), easing: 'cubic-bezier(.6,0,.9,.4)' });

    await impact(attacker, defender, move, { melee: true });

    // recoil then settle
    await animate(attacker.el, [
      { transform: T(move.from, d.dx * 0.82, d.dy * 0.82, 'scale(1.18)') },
      { transform: T(move.from, d.dx * 0.66, d.dy * 0.66, 'scale(1.08)'), offset: 0.35 },
      { transform: T(move.to, 0, 0, 'scale(1)') }
    ], { duration: speed(320), easing: 'cubic-bezier(.2,.8,.3,1)' });

    attacker.el.classList.remove('is-attacking');
    attacker.el.style.transform = transformFor(move.to);
  }

  /* Shared impact beat: flash, sparks, shake, and the loser shatters. */
  async function impact(attacker, defender, move, opts) {
    var c = centreInViewport(move.to);
    var pal = paletteFor(attacker.colour);
    Snd.play('clash');
    FX.shockwave(c.x, c.y, { to: c.rect.width * 1.5, life: 0.5, width: 6, colour: attacker.colour === E.WHITE ? '#ffd479' : '#c79bff' });
    FX.burst(c.x, c.y, { count: 34, palette: pal, shape: 'streak', maxSpeed: 620, gravity: 300 });
    FX.shake(el.frame, opts.melee ? 9 : 6, 420);

    var flash = document.createElement('div');
    flash.className = 'impact-flash';
    var pos = centreInFrame(move.to);
    flash.style.left = pos.x + 'px';
    flash.style.top = pos.y + 'px';
    flash.style.width = flash.style.height = pos.size * 2.2 + 'px';
    el.floats.appendChild(flash);
    setTimeout(function () { flash.remove(); }, 500);

    if (defender) {
      defender.el.classList.add('is-dying');
      var back = opts.melee ? 0.2 : 0.12;
      var d = delta(move.from, move.to);
      await animate(defender.el, [
        { transform: T(move.to, 0, 0, 'scale(1)'), opacity: 1 },
        { transform: T(move.to, d.dx * back, d.dy * back, 'scale(1.12) rotate(' + (d.dx >= 0 ? 14 : -14) + 'deg)'), opacity: 1, offset: 0.25 },
        { transform: T(move.to, d.dx * back * 1.6, d.dy * back * 1.6, 'scale(0.15) rotate(' + (d.dx >= 0 ? 90 : -90) + 'deg)'), opacity: 0 }
      ], { duration: speed(330), easing: 'cubic-bezier(.4,0,.6,1)' });
      FX.shatter(defender.el.getBoundingClientRect(), {
        palette: defender.colour === E.WHITE ? 'gold' : 'violet', count: 34
      });
      Snd.play('shatter');
      defender.el.remove();
    }
  }

  async function animateCastle(king, move, rook, rookFrom, rookTo) {
    Snd.play('castle');
    var dk = delta(move.from, move.to);

    var kingAnim = animate(king.el, [
      { transform: T(move.from, 0, 0, 'scale(1)') },
      { transform: T(move.from, dk.dx * 0.5, 0, 'scale(1.12)'), offset: 0.5 },
      { transform: T(move.to, 0, 0, 'scale(1)') }
    ], { duration: speed(420), easing: 'cubic-bezier(.25,.9,.3,1)' });

    var rookAnim = Promise.resolve();
    if (rook) {
      var dr = delta(rookFrom, rookTo);
      rookAnim = animate(rook.el, [
        { transform: T(rookFrom, 0, 0, 'scale(1)') },
        { transform: T(rookFrom, dr.dx * 0.5, 0, 'scale(1.1)'), offset: 0.5 },
        { transform: T(rookTo, 0, 0, 'scale(1)') }
      ], { duration: speed(420), easing: 'cubic-bezier(.25,.9,.3,1)', delay: speed(90) });
      trailAlong(rookFrom, rookTo, speed(420), paletteFor(rook.colour));
    }
    trailAlong(move.from, move.to, speed(420), paletteFor(king.colour));
    await Promise.all([kingAnim, rookAnim]);
    king.el.style.transform = transformFor(move.to);
    if (rook) rook.el.style.transform = transformFor(rookTo);
    var c = centreInViewport(move.to);
    FX.shockwave(c.x, c.y, { to: c.rect.width * 1.2, life: 0.45, width: 3, colour: '#9fd8ff' });
  }

  async function animatePromotion(rec, move) {
    rec.el.innerHTML = Pieces.svg(move.promotion, rec.colour);
    rec.type = move.promotion;
    rec.el.classList.add('is-ascending');
    Snd.play('promote');
    var c = centreInViewport(move.to);
    FX.shockwave(c.x, c.y, { to: c.rect.width * 2.2, life: 0.7, width: 5, colour: '#ffe9a8' });
    FX.burst(c.x, c.y, { count: 46, palette: paletteFor(rec.colour), gravity: -160, drag: 1.4, maxSpeed: 340, maxLife: 1.4 });
    await animate(rec.el, [
      { transform: transformFor(move.to) + ' scale(0.7)', filter: 'brightness(3)' },
      { transform: transformFor(move.to) + ' scale(1.35)', filter: 'brightness(2)', offset: 0.5 },
      { transform: transformFor(move.to) + ' scale(1)', filter: 'brightness(1)' }
    ], { duration: speed(620), easing: 'cubic-bezier(.2,1.4,.4,1)' });
    rec.el.classList.remove('is-ascending');
    rec.el.style.transform = transformFor(move.to);
  }

  /* ------------------------------------------------------------- floaters */

  function floatText(sq, text, kind) {
    var pos = centreInFrame(sq);
    var node = document.createElement('div');
    node.className = 'float-text ' + (kind || '');
    node.textContent = text;
    node.style.left = pos.x + 'px';
    node.style.top = pos.y + 'px';
    el.floats.appendChild(node);
    setTimeout(function () { node.remove(); }, 1400);
  }

  function banner(text, kind) {
    var node = document.createElement('div');
    node.className = 'banner ' + (kind || '');
    node.textContent = text;
    el.floats.appendChild(node);
    setTimeout(function () { node.remove(); }, 1600);
  }

  /* ------------------------------------------------------------ move play */

  function findRecord(sq) { return App.bySquare[sq]; }

  async function playMove(move, byPlayer) {
    App.busy = true;
    deselect();

    var san = App.game.toSan(move);
    var attacker = findRecord(move.from);
    var defender = null;
    var capturedSq = move.to;
    if (move.flags.indexOf('e') >= 0) {
      capturedSq = move.to + (App.game.turn === E.WHITE ? 16 : -16);
    }
    if (move.captured) defender = findRecord(capturedSq);

    if (!attacker) { App.busy = false; return; }

    // book-keeping on the DOM map before animating
    delete App.bySquare[move.from];
    if (defender) delete App.bySquare[capturedSq];
    App.bySquare[move.to] = attacker;
    attacker.sq = move.to;
    attacker.el.style.zIndex = 30;

    if (move.flags === 'k' || move.flags === 'q') {
      var kingSide = move.flags === 'k';
      var rookFrom = App.game.turn === E.WHITE ? (kingSide ? 119 : 112) : (kingSide ? 7 : 0);
      var rookTo = App.game.turn === E.WHITE ? (kingSide ? 117 : 115) : (kingSide ? 5 : 3);
      var rook = App.bySquare[rookFrom];
      if (rook) {
        delete App.bySquare[rookFrom];
        App.bySquare[rookTo] = rook;
        rook.sq = rookTo;
      }
      await animateCastle(attacker, move, rook, rookFrom, rookTo);
    } else if (defender) {
      var dist = Math.max(Math.abs(E.fileOf(move.to) - E.fileOf(move.from)),
        Math.abs(E.rankOf(move.to) - E.rankOf(move.from)));
      var ranged = dist >= 3 && (attacker.type === E.BISHOP || attacker.type === E.ROOK || attacker.type === E.QUEEN);
      if (ranged) await animateRangedKill(attacker, defender, move);
      else await animateMeleeKill(attacker, defender, move);
    } else {
      await animateGlide(attacker, move);
    }

    if (move.promotion) await animatePromotion(attacker, move);
    attacker.el.style.zIndex = '';

    // commit to the engine
    App.game.makeMove(move);
    App.lastMove = move;
    App.history.push({ san: san, colour: byPlayer ? PLAYER : ENGINE_SIDE, number: App.game.fullmove });

    // captured trays
    if (defender) {
      if (byPlayer) App.capturedByPlayer.push(defender.type);
      else App.capturedByEngine.push(defender.type);
    }

    scoreMove(move, defender, byPlayer, san);
    renderTrays();
    renderMoves();
    updateHud();
    deselect();

    var result = App.game.result();
    if (result) {
      await finishGame(result);
      App.busy = false;
      return;
    }

    if (App.game.inCheck(App.game.turn)) {
      Snd.play('check');
      var kc = centreInViewport(App.game.kings[App.game.turn]);
      FX.shockwave(kc.x, kc.y, { to: kc.rect.width * 1.6, life: 0.6, width: 4, colour: '#ff6b6b' });
      banner('Check!', 'danger');
    }

    App.busy = false;
    updateStatus();

    if (App.game.turn === ENGINE_SIDE) scheduleEngineMove();
  }

  function scoreMove(move, defender, byPlayer, san) {
    var entry = null;
    if (byPlayer) {
      App.score.moves++;
      if (defender) entry = App.score.onCapture(defender.type);
      if (move.flags.indexOf('e') >= 0) App.score.onSpecial('enpassant');
      if (move.flags === 'k' || move.flags === 'q') entry = App.score.onSpecial('castle') || entry;
      if (move.promotion) entry = App.score.onSpecial('promotion') || entry;
      if (san.indexOf('+') >= 0 || san.indexOf('#') >= 0) {
        var chk = App.score.onCheck();
        entry = entry || chk;
      }
      if (entry) {
        floatText(move.to, '+' + entry.points, 'gain');
        Snd.play('score', App.score.streak);
        if (App.score.streak >= 2 && defender) {
          banner('Combo ×' + App.score.comboMultiplier().toFixed(2).replace(/\.?0+$/, ''), 'combo');
        }
      }
    } else if (defender) {
      var loss = App.score.onLoss(defender.type);
      if (loss) floatText(move.to, loss.points, 'loss');
    }
  }

  /* ---------------------------------------------------------- engine turn */

  var worker = null, workerSeq = 0, workerPending = {};

  function initWorker() {
    if (!global.Worker) return null;
    try {
      var w = new global.Worker('js/worker.js');
      w.onmessage = function (ev) {
        var cb = workerPending[ev.data.id];
        delete workerPending[ev.data.id];
        if (cb) cb(ev.data);
      };
      w.onerror = function () {
        // e.g. opened straight from the file system — fall back to inline search
        worker = null;
        Object.keys(workerPending).forEach(function (k) {
          var cb = workerPending[k];
          delete workerPending[k];
          cb(null);
        });
      };
      return w;
    } catch (err) {
      return null;
    }
  }

  /** Resolve a {from,to,promotion} descriptor against the live legal moves. */
  function resolveMove(desc) {
    if (!desc) return null;
    var legal = App.game.generateMoves({ legal: true });
    for (var i = 0; i < legal.length; i++) {
      var m = legal[i];
      if (m.from === desc.from && m.to === desc.to &&
        (m.promotion || 0) === (desc.promotion || 0)) return m;
    }
    return null;
  }

  function requestEngineMove(callback) {
    if (worker) {
      var id = ++workerSeq;
      workerPending[id] = function (data) {
        var move = data ? resolveMove(data.move) : null;
        if (!move) {
          // worker failed or returned something stale — search inline instead
          var fallback = AI.chooseMove(App.game, App.level);
          move = fallback ? fallback.move : null;
        }
        callback(move);
      };
      worker.postMessage({ id: id, fen: App.game.fen(), level: App.level });
      return;
    }
    requestAnimationFrame(function () {
      var result = AI.chooseMove(App.game, App.level);
      callback(result ? result.move : null);
    });
  }

  function scheduleEngineMove() {
    if (App.over) return;
    var token = App.turnToken;
    setStatus('The obsidian army is scheming…', true);
    setTimeout(function () {
      if (token !== App.turnToken || App.over) return;
      requestEngineMove(function (move) {
        if (!move || token !== App.turnToken || App.over) return;
        setStatus('', false);
        playMove(move, false);
      });
    }, 260);
  }

  /* ---------------------------------------------------------------- input */

  function onSquareActivate(sq) {
    if (App.busy || App.over) return;
    if (App.game.turn !== PLAYER) return;

    var rec = App.bySquare[sq];

    if (App.selected >= 0) {
      var move = App.targets.filter(function (m) { return m.to === sq; });
      if (move.length) {
        if (move[0].promotion) return askPromotion(move);
        return playMove(move[0], true);
      }
    }

    if (rec && rec.colour === PLAYER) {
      if (App.selected === sq) { deselect(); return; }
      Snd.play('select');
      showTargets(sq);
      return;
    }

    if (App.selected >= 0) { Snd.play('deny'); deselect(); }
  }

  function askPromotion(moves) {
    App.pendingPromotion = moves;
    var sq = moves[0].to;
    var pos = centreInFrame(sq);
    el.promo.innerHTML = '';
    var order = [E.QUEEN, E.ROOK, E.BISHOP, E.KNIGHT];
    order.forEach(function (type) {
      var btn = document.createElement('button');
      btn.className = 'promo-option';
      btn.innerHTML = Pieces.svg(type, PLAYER) + '<span>' + Pieces.NAMES[type] + '</span>';
      btn.addEventListener('click', function () {
        var chosen = moves.filter(function (m) { return m.promotion === type; })[0];
        el.promo.hidden = true;
        App.pendingPromotion = null;
        if (chosen) playMove(chosen, true);
      });
      el.promo.appendChild(btn);
    });
    el.promo.hidden = false;
    // keep the whole chooser inside the frame, whichever file promoted
    var frameRect = el.frame.getBoundingClientRect();
    var half = el.promo.offsetWidth / 2 + 6;
    var height = el.promo.offsetHeight;
    var top = pos.y + pos.size * 0.55;
    if (top + height > frameRect.height) top = pos.y - pos.size * 0.55 - height;
    el.promo.style.left = Math.min(Math.max(pos.x, half), Math.max(half, frameRect.width - half)) + 'px';
    el.promo.style.top = Math.max(4, top) + 'px';
  }

  /* Pointer handling: tap to select, or drag a piece to its destination. */
  function bindPointer() {
    var drag = null;

    el.board.addEventListener('pointerdown', function (ev) {
      if (App.busy || App.over || App.game.turn !== PLAYER) return;
      var pieceNode = ev.target.closest ? ev.target.closest('.piece') : null;
      var sqNode = document.elementFromPoint(ev.clientX, ev.clientY);
      var square = sqNode && sqNode.closest ? sqNode.closest('.square') : null;
      var sq = square ? parseInt(square.dataset.sq, 10) : (pieceNode ? recordFromNode(pieceNode).sq : -1);
      if (sq < 0) return;
      var rec = App.bySquare[sq];
      drag = { sq: sq, rec: rec, x: ev.clientX, y: ev.clientY, moved: false };
      if (rec && rec.colour === PLAYER) {
        // pre-select so the legal squares appear the instant a finger lands
        if (App.selected !== sq) {
          Snd.play('select');
          showTargets(sq);
          drag.preselected = true;
        }
        drag.canDrag = true;
      }
    });

    global.addEventListener('pointermove', function (ev) {
      if (!drag || !drag.canDrag) return;
      var dist = Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y);
      if (!drag.moved && dist < 7) return;
      if (!drag.moved) {
        drag.moved = true;
        var r = drag.rec.el.getBoundingClientRect();
        drag.size = r.width;
        drag.rec.el.classList.add('is-dragging');
        el.dragLayer.appendChild(drag.rec.el);
        drag.rec.el.style.width = r.width + 'px';
        drag.rec.el.style.height = r.height + 'px';
      }
      drag.rec.el.style.transform =
        'translate(' + (ev.clientX - drag.size / 2) + 'px,' + (ev.clientY - drag.size * 0.62) + 'px) scale(1.15)';
    }, { passive: true });

    global.addEventListener('pointerup', function (ev) {
      if (!drag) return;
      var d = drag; drag = null;
      if (!d.moved) {
        // a tap that already selected the piece on pointerdown needs no further work
        if (!d.preselected) onSquareActivate(d.sq);
        return;
      }

      d.rec.el.classList.remove('is-dragging');
      d.rec.el.style.width = '';
      d.rec.el.style.height = '';
      el.pieces.appendChild(d.rec.el);
      d.rec.el.style.transform = transformFor(d.rec.sq);

      var node = document.elementFromPoint(ev.clientX, ev.clientY);
      var square = node && node.closest ? node.closest('.square') : null;
      if (!square) { Snd.play('deny'); return; }
      var target = parseInt(square.dataset.sq, 10);
      var move = App.targets.filter(function (m) { return m.to === target; });
      if (!move.length) { Snd.play('deny'); return; }
      if (move[0].promotion) return askPromotion(move);
      playMove(move[0], true);
    });

    global.addEventListener('pointercancel', function () {
      if (drag && drag.moved) {
        drag.rec.el.classList.remove('is-dragging');
        drag.rec.el.style.width = '';
        drag.rec.el.style.height = '';
        el.pieces.appendChild(drag.rec.el);
        drag.rec.el.style.transform = transformFor(drag.rec.sq);
      }
      drag = null;
    });
  }

  function recordFromNode(node) {
    var id = node.dataset.id;
    var found = null;
    Object.keys(App.bySquare).forEach(function (k) {
      if (App.bySquare[k].id === id) found = App.bySquare[k];
    });
    return found || { sq: -1 };
  }

  /* ------------------------------------------------------------------ HUD */

  function setStatus(text, thinking) {
    if (text) el.status.textContent = text;
    el.thinking.hidden = !thinking;
    el.statusCard.classList.toggle('is-thinking', !!thinking);
  }

  function updateStatus() {
    if (App.over) return;
    var yours = App.game.turn === PLAYER;
    el.turnDot.className = 'turn-dot ' + (yours ? 'you' : 'them');
    if (App.game.inCheck(App.game.turn)) {
      setStatus(yours ? 'Your Archmage is under siege!' : 'Their Archmage is cornered!', false);
    } else {
      setStatus(yours ? 'Your move, wizard.' : 'The obsidian army is scheming…', !yours);
    }
  }

  function updateHud() {
    el.scoreValue.textContent = App.score.total.toLocaleString();
    var combo = App.score.comboMultiplier();
    el.comboValue.textContent = '×' + (Math.round(combo * 100) / 100);
    el.comboValue.parentElement.classList.toggle('is-hot', App.score.streak >= 2);
    el.bestValue.textContent = ScoreLib.bestScore(App.level.id).toLocaleString();
    el.rankValue.textContent = App.score.rank();
  }

  function renderTrays() {
    function fill(node, list, colour) {
      node.innerHTML = list.slice().sort(function (a, b) { return a - b; }).map(function (t) {
        return '<span class="taken">' + Pieces.svg(t, colour) + '</span>';
      }).join('');
    }
    fill(el.takenByPlayer, App.capturedByPlayer, ENGINE_SIDE);
    fill(el.takenByEngine, App.capturedByEngine, PLAYER);

    var vals = { 1: 1, 2: 3, 3: 3, 4: 5, 5: 9 };
    var mine = App.capturedByPlayer.reduce(function (s, t) { return s + (vals[t] || 0); }, 0);
    var theirs = App.capturedByEngine.reduce(function (s, t) { return s + (vals[t] || 0); }, 0);
    var diff = mine - theirs;
    el.advantage.textContent = diff === 0 ? 'Material even' : (diff > 0 ? '+' + diff + ' you' : (-diff) + ' them');
    el.advantage.className = 'advantage ' + (diff > 0 ? 'up' : diff < 0 ? 'down' : '');
  }

  function renderMoves() {
    var rows = [];
    for (var i = 0; i < App.history.length; i += 2) {
      rows.push('<li><span class="num">' + (i / 2 + 1) + '.</span>' +
        '<span class="san you">' + App.history[i].san + '</span>' +
        '<span class="san them">' + (App.history[i + 1] ? App.history[i + 1].san : '') + '</span></li>');
    }
    el.moveList.innerHTML = rows.join('');
    el.moveList.scrollTop = el.moveList.scrollHeight;
  }

  /* ------------------------------------------------------------- game end */

  async function finishGame(result) {
    App.over = true;
    var playerWon = result.winner === PLAYER;
    var draw = result.winner === 0;

    if (result.type === 'checkmate') {
      var loserKingSq = App.game.kings[result.winner === PLAYER ? ENGINE_SIDE : PLAYER];
      var rec = App.bySquare[loserKingSq];
      if (rec) {
        var c = centreInViewport(loserKingSq);
        FX.shake(el.frame, 14, 700);
        FX.shockwave(c.x, c.y, { to: c.rect.width * 4, life: 1, width: 8, colour: playerWon ? '#ffd479' : '#ff6b6b' });
        rec.el.classList.add('is-dying');
        await animate(rec.el, [
          { transform: transformFor(loserKingSq) + ' scale(1)', opacity: 1 },
          { transform: transformFor(loserKingSq) + ' scale(1.4)', opacity: 1, offset: 0.4 },
          { transform: transformFor(loserKingSq) + ' scale(0.1) rotate(180deg)', opacity: 0 }
        ], { duration: 700, easing: 'ease-in' });
        FX.shatter(rec.el.getBoundingClientRect(), { palette: playerWon ? 'violet' : 'gold', count: 60 });
        Snd.play('shatter');
        rec.el.remove();
      }
    }

    App.score.onGameEnd(result, PLAYER);
    updateHud();
    Snd.play(playerWon ? 'victory' : draw ? 'promote' : 'defeat');
    await wait(500);
    showGameOver(result);
  }

  function showGameOver(result) {
    var playerWon = result.winner === PLAYER;
    var draw = result.winner === 0;
    var entry = {
      score: App.score.total,
      date: new Date().toISOString().slice(0, 10),
      result: draw ? 'draw' : (playerWon ? 'win' : 'loss'),
      moves: App.score.moves
    };
    var placement = ScoreLib.submitScore(App.level.id, entry);

    $('#overTitle').textContent = draw ? 'A Truce' : playerWon ? 'Victory!' : 'Defeated';
    $('#overTitle').className = 'over-title ' + (draw ? 'draw' : playerWon ? 'win' : 'loss');
    $('#overReason').textContent = result.reason + (draw ? '' : playerWon ? ' — the obsidian Archmage falls.' : ' — your Archmage has fallen.');

    $('#overStats').innerHTML = [
      stat('Final score', App.score.total.toLocaleString()),
      stat('Rank', App.score.rank()),
      stat('Captures', App.score.captures),
      stat('Best combo', '×' + (Math.round(Math.min(1 + Math.max(0, App.score.bestStreak - 1) * 0.25, 3) * 100) / 100)),
      stat('Pieces lost', App.score.losses),
      stat('Moves', App.score.moves),
      stat('Duration', formatTime(App.score.elapsed())),
      stat('Difficulty', App.level.name)
    ].join('');

    $('#overPlacement').textContent = placement === 0
      ? 'A new personal best on ' + App.level.name + '!'
      : placement > 0 ? 'Number ' + (placement + 1) + ' on your ' + App.level.name + ' table.'
        : '';

    renderHighScores('#overScores');
    openModal('#gameOver');
  }

  function stat(label, value) {
    return '<div class="stat"><span>' + label + '</span><strong>' + value + '</strong></div>';
  }

  function formatTime(sec) {
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function renderHighScores(sel) {
    var list = ScoreLib.highScores(App.level.id);
    var node = $(sel);
    if (!node) return;
    if (!list.length) { node.innerHTML = '<li class="empty">No duels recorded yet.</li>'; return; }
    node.innerHTML = list.map(function (s, i) {
      return '<li><span class="pos">' + (i + 1) + '</span><span class="pts">' + s.score.toLocaleString() +
        '</span><span class="meta">' + s.result + ' · ' + s.date + '</span></li>';
    }).join('');
  }

  /* --------------------------------------------------------------- modals */

  function openModal(sel) {
    var m = $(sel);
    m.hidden = false;
    requestAnimationFrame(function () { m.classList.add('is-open'); });
  }
  function closeModal(sel) {
    var m = $(sel);
    m.classList.remove('is-open');
    setTimeout(function () { m.hidden = true; }, 220);
  }

  /* ------------------------------------------------------------- controls */

  function newGame(level, fen) {
    App.level = level || App.level;
    App.game = new E.Game();
    App.game.trackRepetition = true;
    try {
      App.game.reset(fen || E.START_FEN);
    } catch (err) {
      App.game.reset(E.START_FEN);
    }
    App.score = new ScoreLib.Score(App.level);
    App.selected = -1;
    App.targets = [];
    App.busy = false;
    App.over = false;
    App.turnToken++;
    App.lastMove = null;
    App.history = [];
    App.capturedByPlayer = [];
    App.capturedByEngine = [];
    FX.clear();
    renderAllPieces();
    clearHighlights();
    renderTrays();
    renderMoves();
    updateHud();
    updateStatus();
    el.levelName.textContent = App.level.name;
    el.levelBlurb.textContent = App.level.blurb;
    renderHighScores('#panelScores');
    banner('Let the duel begin', 'good');
    if (App.game.turn === ENGINE_SIDE) scheduleEngineMove();
  }

  function undo() {
    if (App.busy || !App.game.history.length) return;
    App.turnToken++;
    // rewind to the player's turn — usually the engine reply plus our own move
    App.game.unmakeMove();
    App.history.pop();
    while (App.game.history.length && App.game.turn !== PLAYER) {
      App.game.unmakeMove();
      App.history.pop();
    }
    App.over = false;
    FX.clear();
    App.score.onSpecial('undo');
    App.score.streak = 0;
    recountCaptures();
    App.lastMove = null;
    renderAllPieces();
    renderTrays();
    renderMoves();
    updateHud();
    clearHighlights();
    updateStatus();
    closeModal('#gameOver');
  }

  function recountCaptures() {
    var start = { 1: 8, 2: 2, 3: 2, 4: 2, 5: 1, 6: 1 };
    var live = { 1: {}, '-1': {} };
    App.game.pieces().forEach(function (p) {
      var side = p.colour === E.WHITE ? 1 : -1;
      live[side][p.type] = (live[side][p.type] || 0) + 1;
    });
    App.capturedByPlayer = [];
    App.capturedByEngine = [];
    Object.keys(start).forEach(function (t) {
      var type = parseInt(t, 10);
      var missingBlack = start[type] - (live['-1'][type] || 0);
      var missingWhite = start[type] - (live[1][type] || 0);
      for (var i = 0; i < missingBlack; i++) App.capturedByPlayer.push(type);
      for (var j = 0; j < missingWhite; j++) App.capturedByEngine.push(type);
    });
  }

  function hint() {
    if (App.busy || App.over || App.game.turn !== PLAYER) return;
    var move = AI.bestMoveFor(App.game, 3);
    if (!move) return;
    App.score.onSpecial('hint');
    updateHud();
    showTargets(move.from);
    var a = squareEl(move.from), b = squareEl(move.to);
    [a, b].forEach(function (n) {
      if (!n) return;
      n.classList.add('is-hint');
      setTimeout(function () { n.classList.remove('is-hint'); }, 2400);
    });
    var ca = centreInViewport(move.from), cb = centreInViewport(move.to);
    FX.bolt(ca.x, ca.y, cb.x, cb.y, { colour: '#7ee0ff', life: 0.6, jitter: 10 });
    floatText(move.to, '−120', 'loss');
  }

  function flip() {
    App.flipped = !App.flipped;
    el.board.classList.toggle('flipped', App.flipped);
    refreshTransforms();
  }

  function applyPrefs() {
    Snd.setEnabled(App.prefs.sound);
    FX.setEnabled(App.prefs.effects);
    FX.setAmbient(App.prefs.ambient);
    $('#btnSound').classList.toggle('is-off', !App.prefs.sound);
    $('#btnSound').setAttribute('aria-pressed', String(App.prefs.sound));
    var s = $('#optSound'), e2 = $('#optEffects'), a = $('#optAmbient');
    if (s) s.checked = App.prefs.sound;
    if (e2) e2.checked = App.prefs.effects;
    if (a) a.checked = App.prefs.ambient;
    ScoreLib.savePrefs(App.prefs);
  }

  function buildDifficultyCards(container, onPick) {
    container.innerHTML = '';
    AI.DIFFICULTIES.forEach(function (level) {
      var card = document.createElement('button');
      card.className = 'level-card' + (level.id === App.level.id ? ' is-active' : '');
      card.innerHTML =
        '<span class="level-name">' + level.name + '</span>' +
        '<span class="level-blurb">' + level.blurb + '</span>' +
        '<span class="level-meta">×' + level.scoreMultiplier + ' score · depth ' + level.depth + '</span>' +
        '<span class="level-best">Best ' + ScoreLib.bestScore(level.id).toLocaleString() + '</span>';
      card.addEventListener('click', function () {
        $$('.level-card', container).forEach(function (c) { c.classList.remove('is-active'); });
        card.classList.add('is-active');
        onPick(level);
      });
      container.appendChild(card);
    });
  }

  /* ----------------------------------------------------------------- boot */

  function bindUI() {
    $('#btnNew').addEventListener('click', function () {
      buildDifficultyCards($('#startLevels'), function (lv) { App.level = lv; });
      openModal('#startModal');
    });
    $('#btnUndo').addEventListener('click', undo);
    $('#btnHint').addEventListener('click', hint);
    $('#btnFlip').addEventListener('click', flip);
    $('#btnSound').addEventListener('click', function () {
      App.prefs.sound = !App.prefs.sound;
      applyPrefs();
      if (App.prefs.sound) Snd.play('select');
    });
    $('#btnSettings').addEventListener('click', function () { openModal('#settings'); });
    $('#btnRules').addEventListener('click', function () { openModal('#rules'); });

    $$('[data-close]').forEach(function (btn) {
      btn.addEventListener('click', function () { closeModal('#' + btn.dataset.close); });
    });

    $('#btnBegin').addEventListener('click', function () {
      closeModal('#startModal');
      newGame(App.level, App.startFen);
    });
    $('#btnRematch').addEventListener('click', function () {
      closeModal('#gameOver');
      newGame(App.level, App.startFen);
    });
    $('#btnChangeLevel').addEventListener('click', function () {
      closeModal('#gameOver');
      buildDifficultyCards($('#startLevels'), function (lv) { App.level = lv; });
      openModal('#startModal');
    });

    ['optSound', 'optEffects', 'optAmbient'].forEach(function (id) {
      var node = $('#' + id);
      if (!node) return;
      node.addEventListener('change', function () {
        App.prefs.sound = $('#optSound').checked;
        App.prefs.effects = $('#optEffects').checked;
        App.prefs.ambient = $('#optAmbient').checked;
        applyPrefs();
      });
    });

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') {
        $$('.modal').forEach(function (m) { if (!m.hidden) closeModal('#' + m.id); });
        el.promo.hidden = true;
        deselect();
      }
      if (ev.key === 'f') flip();
      if (ev.key === 'h') hint();
      if (ev.key === 'u') undo();
    });

    ['pointerdown', 'keydown'].forEach(function (evt) {
      global.addEventListener(evt, function once() {
        Snd.unlock();
        global.removeEventListener(evt, once);
      }, { once: true });
    });

    global.addEventListener('resize', function () { refreshTransforms(); }, { passive: true });
  }

  function boot() {
    cacheElements();
    FX.init($('#fx'));
    worker = initWorker();
    buildBoard();
    bindPointer();
    bindUI();

    var saved = ScoreLib.loadPrefs();
    App.prefs = Object.assign(App.prefs, saved.prefs || saved);
    if (saved.levelId) {
      var found = AI.DIFFICULTIES.filter(function (d) { return d.id === saved.levelId; })[0];
      if (found) App.level = found;
    }
    if (global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      App.prefs.effects = false;
      App.prefs.ambient = false;
    }
    applyPrefs();

    // ?fen=... starts from a custom position, ?level=sorcerer picks the opponent
    var params = new URLSearchParams(global.location.search);
    var startFen = params.get('fen');
    var levelParam = params.get('level');
    if (levelParam) {
      var lvl = AI.DIFFICULTIES.filter(function (d) { return d.id === levelParam; })[0];
      if (lvl) App.level = lvl;
    }
    App.startFen = startFen || null;

    newGame(App.level, App.startFen);
    buildDifficultyCards($('#startLevels'), function (lv) {
      App.level = lv;
      ScoreLib.savePrefs(Object.assign(ScoreLib.loadPrefs(), { levelId: lv.id, prefs: App.prefs }));
    });
    openModal('#startModal');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  global.WC.App = App;
})(window);

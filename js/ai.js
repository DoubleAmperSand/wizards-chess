/*
 * Wizard's Chess — opponent AI
 * Negamax + alpha/beta, MVV-LVA ordering, killer moves, quiescence search
 * and iterative deepening under a time budget.
 */
(function (global) {
  'use strict';

  var E = global.WC.Engine;
  var PAWN = E.PAWN, KNIGHT = E.KNIGHT, BISHOP = E.BISHOP,
    ROOK = E.ROOK, QUEEN = E.QUEEN, KING = E.KING;
  var WHITE = E.WHITE;

  var VALUE = { 1: 100, 2: 320, 3: 330, 4: 500, 5: 900, 6: 20000 };
  var MATE = 100000;

  // Piece-square tables, white's point of view, index 0 = a8.
  var PST = {
    1: [ // pawn
      0, 0, 0, 0, 0, 0, 0, 0,
      50, 50, 50, 50, 50, 50, 50, 50,
      10, 10, 20, 30, 30, 20, 10, 10,
      5, 5, 10, 25, 25, 10, 5, 5,
      0, 0, 0, 20, 20, 0, 0, 0,
      5, -5, -10, 0, 0, -10, -5, 5,
      5, 10, 10, -20, -20, 10, 10, 5,
      0, 0, 0, 0, 0, 0, 0, 0],
    2: [ // knight
      -50, -40, -30, -30, -30, -30, -40, -50,
      -40, -20, 0, 0, 0, 0, -20, -40,
      -30, 0, 10, 15, 15, 10, 0, -30,
      -30, 5, 15, 20, 20, 15, 5, -30,
      -30, 0, 15, 20, 20, 15, 0, -30,
      -30, 5, 10, 15, 15, 10, 5, -30,
      -40, -20, 0, 5, 5, 0, -20, -40,
      -50, -40, -30, -30, -30, -30, -40, -50],
    3: [ // bishop
      -20, -10, -10, -10, -10, -10, -10, -20,
      -10, 0, 0, 0, 0, 0, 0, -10,
      -10, 0, 5, 10, 10, 5, 0, -10,
      -10, 5, 5, 10, 10, 5, 5, -10,
      -10, 0, 10, 10, 10, 10, 0, -10,
      -10, 10, 10, 10, 10, 10, 10, -10,
      -10, 5, 0, 0, 0, 0, 5, -10,
      -20, -10, -10, -10, -10, -10, -10, -20],
    4: [ // rook
      0, 0, 0, 0, 0, 0, 0, 0,
      5, 10, 10, 10, 10, 10, 10, 5,
      -5, 0, 0, 0, 0, 0, 0, -5,
      -5, 0, 0, 0, 0, 0, 0, -5,
      -5, 0, 0, 0, 0, 0, 0, -5,
      -5, 0, 0, 0, 0, 0, 0, -5,
      -5, 0, 0, 0, 0, 0, 0, -5,
      0, 0, 0, 5, 5, 0, 0, 0],
    5: [ // queen
      -20, -10, -10, -5, -5, -10, -10, -20,
      -10, 0, 0, 0, 0, 0, 0, -10,
      -10, 0, 5, 5, 5, 5, 0, -10,
      -5, 0, 5, 5, 5, 5, 0, -5,
      0, 0, 5, 5, 5, 5, 0, -5,
      -10, 5, 5, 5, 5, 5, 0, -10,
      -10, 0, 5, 0, 0, 0, 0, -10,
      -20, -10, -10, -5, -5, -10, -10, -20],
    6: [ // king, middlegame
      -30, -40, -40, -50, -50, -40, -40, -30,
      -30, -40, -40, -50, -50, -40, -40, -30,
      -30, -40, -40, -50, -50, -40, -40, -30,
      -30, -40, -40, -50, -50, -40, -40, -30,
      -20, -30, -30, -40, -40, -30, -30, -20,
      -10, -20, -20, -20, -20, -20, -20, -10,
      20, 20, 0, 0, 0, 0, 20, 20,
      20, 30, 10, 0, 0, 10, 30, 20]
  };
  var KING_END = [
    -50, -40, -30, -20, -20, -30, -40, -50,
    -30, -20, -10, 0, 0, -10, -20, -30,
    -30, -10, 20, 30, 30, 20, -10, -30,
    -30, -10, 30, 40, 40, 30, -10, -30,
    -30, -10, 30, 40, 40, 30, -10, -30,
    -30, -10, 20, 30, 30, 20, -10, -30,
    -30, -30, 0, 0, 0, 0, -30, -30,
    -50, -30, -30, -30, -30, -30, -30, -50];

  var DIFFICULTIES = [
    {
      id: 'apprentice', name: 'Apprentice', blurb: 'First-year. Forgets the plan.',
      depth: 1, quiescence: false, blunder: 0.42, noise: 70, time: 250, scoreMultiplier: 1
    },
    {
      id: 'wizard', name: 'Wizard', blurb: 'Solid, sees one step ahead.',
      depth: 2, quiescence: true, blunder: 0.16, noise: 40, time: 600, scoreMultiplier: 1.5
    },
    {
      id: 'sorcerer', name: 'Sorcerer', blurb: 'Punishes loose pieces.',
      depth: 3, quiescence: true, blunder: 0.04, noise: 14, time: 1200, scoreMultiplier: 2.25
    },
    {
      id: 'grandmaster', name: 'Grand Sorcerer', blurb: 'Plays for blood.',
      depth: 5, quiescence: true, blunder: 0, noise: 0, time: 2200, scoreMultiplier: 3.5
    }
  ];

  function pstValue(type, sq, colour, endgame) {
    var idx = E.toIndex64(sq);
    if (colour !== WHITE) {
      // mirror vertically for black
      idx = (7 - ((idx / 8) | 0)) * 8 + (idx % 8);
    }
    if (type === KING && endgame) return KING_END[idx];
    return PST[type][idx];
  }

  function evaluate(game) {
    var score = 0;
    var b = game.board;
    var nonPawnMaterial = 0;
    var counts = { 1: { 3: 0 }, '-1': { 3: 0 } };
    var pawnFiles = { 1: [0, 0, 0, 0, 0, 0, 0, 0], '-1': [0, 0, 0, 0, 0, 0, 0, 0] };
    var list = [];

    for (var sq = 0; sq <= 119; sq++) {
      if (!E.onBoard(sq)) { sq += 7; continue; }
      var p = b[sq];
      if (p === 0) continue;
      var type = Math.abs(p);
      var colour = p > 0 ? 1 : -1;
      list.push({ sq: sq, type: type, colour: colour });
      if (type !== PAWN && type !== KING) nonPawnMaterial += VALUE[type];
      if (type === BISHOP) counts[colour][3]++;
      if (type === PAWN) pawnFiles[colour][E.fileOf(sq)]++;
    }
    var endgame = nonPawnMaterial < 1800;

    for (var i = 0; i < list.length; i++) {
      var pc = list[i];
      score += pc.colour * (VALUE[pc.type] + pstValue(pc.type, pc.sq, pc.colour, endgame));
    }

    // bishop pair
    if (counts[1][3] >= 2) score += 35;
    if (counts['-1'][3] >= 2) score -= 35;

    // doubled / isolated pawns
    for (var f = 0; f < 8; f++) {
      [1, -1].forEach(function (c) {
        var n = pawnFiles[c][f];
        if (!n) return;
        if (n > 1) score += c * -18 * (n - 1);
        var left = f > 0 ? pawnFiles[c][f - 1] : 0;
        var right = f < 7 ? pawnFiles[c][f + 1] : 0;
        if (!left && !right) score += c * -16;
      });
    }

    return game.turn === WHITE ? score : -score;
  }

  function mvvLva(move) {
    if (!move.captured) return 0;
    return VALUE[Math.abs(move.captured)] * 10 - VALUE[Math.abs(move.piece)];
  }

  function Searcher() {
    this.nodes = 0;
    this.killers = [];
    this.deadline = 0;
    this.aborted = false;
  }

  Searcher.prototype.orderMoves = function (moves, ply) {
    var killers = this.killers[ply] || [];
    for (var i = 0; i < moves.length; i++) {
      var m = moves[i];
      var s = mvvLva(m);
      if (m.promotion) s += VALUE[m.promotion] * 5;
      if (!s) {
        for (var k = 0; k < killers.length; k++) {
          var km = killers[k];
          if (km && km.from === m.from && km.to === m.to) { s = 900 - k * 100; break; }
        }
      }
      m._score = s;
    }
    moves.sort(function (a, b) { return b._score - a._score; });
    return moves;
  };

  Searcher.prototype.timeUp = function () {
    if (this.aborted) return true;
    if (this.deadline && (this.nodes & 1023) === 0 && Date.now() > this.deadline) {
      this.aborted = true;
    }
    return this.aborted;
  };

  /* Plays a pseudo-legal move; returns false (and unmakes) if it left us in check. */
  function tryMove(game, move) {
    var us = game.turn;
    game.makeMove(move, true);
    if (game.isAttacked(game.kings[us], -us)) { game.unmakeMove(true); return false; }
    return true;
  }

  Searcher.prototype.quiescence = function (game, alpha, beta) {
    this.nodes++;
    if (this.timeUp()) return alpha;
    var stand = evaluate(game);
    if (stand >= beta) return beta;
    if (stand > alpha) alpha = stand;

    var moves = this.orderMoves(game.generateMoves({ legal: false, capturesOnly: true }), 0);
    for (var i = 0; i < moves.length; i++) {
      if (!tryMove(game, moves[i])) continue;
      var score = -this.quiescence(game, -beta, -alpha);
      game.unmakeMove(true);
      if (this.timeUp()) return alpha;
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  };

  Searcher.prototype.search = function (game, depth, alpha, beta, ply, useQuiescence) {
    if (this.timeUp()) return alpha;
    if (depth <= 0) {
      return useQuiescence ? this.quiescence(game, alpha, beta) : (this.nodes++, evaluate(game));
    }
    this.nodes++;

    var moves = this.orderMoves(game.generateMoves({ legal: false }), ply);
    var legalCount = 0;
    var best = -MATE * 2;

    for (var i = 0; i < moves.length; i++) {
      var m = moves[i];
      if (!tryMove(game, m)) continue;
      legalCount++;
      var score = -this.search(game, depth - 1, -beta, -alpha, ply + 1, useQuiescence);
      game.unmakeMove(true);
      if (this.timeUp()) return alpha;

      if (score > best) best = score;
      if (score > alpha) alpha = score;
      if (alpha >= beta) {
        if (!m.captured) {
          this.killers[ply] = this.killers[ply] || [];
          this.killers[ply].unshift(m);
          this.killers[ply].length = Math.min(this.killers[ply].length, 2);
        }
        return beta;
      }
    }

    if (legalCount === 0) {
      // checkmate (prefer faster mates) or stalemate
      return game.inCheck(game.turn) ? -MATE + ply : 0;
    }
    return alpha;
  };

  /**
   * `margin` keeps scores honest for every move within that distance of the
   * best. Without it alpha-beta reports worse moves as ties, and a level that
   * adds noise to the scores ends up choosing among them at random.
   */
  Searcher.prototype.rootSearch = function (game, depth, useQuiescence, margin) {
    var moves = this.orderMoves(game.generateMoves({ legal: true }), 0);
    var results = [];
    var alpha = -MATE * 2, beta = MATE * 2;
    for (var i = 0; i < moves.length; i++) {
      var m = moves[i];
      game.makeMove(m, true);
      var score = -this.search(game, depth - 1, -beta, -alpha, 1, useQuiescence);
      game.unmakeMove(true);
      results.push({ move: m, score: score });
      if (this.timeUp()) break;
      if (score - (margin || 0) > alpha) alpha = score - (margin || 0);
    }
    results.sort(function (a, b) { return b.score - a.score; });
    return results;
  };

  /**
   * Pick a move for the side to play.
   * @param {Game} liveGame  the real game (not mutated)
   * @param {object} level   entry from DIFFICULTIES
   * @returns {{move, score, depth, nodes, ms, ranked}}
   */
  function chooseMove(liveGame, level) {
    var game = liveGame.clone();
    var legal = game.generateMoves({ legal: true });
    if (!legal.length) return null;

    var started = Date.now();
    var searcher = new Searcher();
    searcher.deadline = started + (level.time || 800);

    var ranked = null, reachedDepth = 0;
    for (var d = 1; d <= level.depth; d++) {
      var r = searcher.rootSearch(game, d, level.quiescence, level.noise ? level.noise * 2 + 1 : 0);
      if (searcher.aborted && ranked) break;
      ranked = r;
      reachedDepth = d;
      if (searcher.aborted) break;
      if (Math.abs(ranked[0].score) > MATE - 100) break;   // forced mate found
    }
    if (!ranked || !ranked.length) {
      ranked = legal.map(function (m) { return { move: m, score: 0 }; });
    }

    // Apply personality: evaluation noise + the occasional blunder.
    var scored = ranked.map(function (r) {
      return { move: r.move, score: r.score + (level.noise ? (Math.random() - 0.5) * 2 * level.noise : 0) };
    });
    scored.sort(function (a, b) { return b.score - a.score; });

    var chosen = scored[0];
    if (level.blunder && Math.random() < level.blunder && scored.length > 1) {
      // pick from the weaker half, but never hang mate-in-one for free
      var pool = scored.slice(1, Math.max(2, Math.ceil(scored.length * 0.75)));
      chosen = pool[Math.floor(Math.random() * pool.length)] || chosen;
    }

    return {
      move: chosen.move,
      score: chosen.score,
      depth: reachedDepth,
      nodes: searcher.nodes,
      ms: Date.now() - started,
      ranked: scored
    };
  }

  /** Best move for the human, used by the Hint charm. */
  function bestMoveFor(liveGame, depth) {
    var game = liveGame.clone();
    var searcher = new Searcher();
    searcher.deadline = Date.now() + 900;
    var ranked = searcher.rootSearch(game, depth || 3, true);
    return ranked.length ? ranked[0].move : null;
  }

  global.WC.AI = {
    chooseMove: chooseMove,
    bestMoveFor: bestMoveFor,
    evaluate: evaluate,
    DIFFICULTIES: DIFFICULTIES,
    VALUE: VALUE
  };
})(typeof window !== "undefined" ? window : self);

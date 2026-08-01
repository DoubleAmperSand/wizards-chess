/*
 * Wizard's Chess — rules engine
 * 0x88 board representation. Full FIDE rules: castling, en passant,
 * promotion, check / checkmate / stalemate, fifty-move, threefold
 * repetition and insufficient material.
 */
(function (global) {
  'use strict';

  var EMPTY = 0, PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
  var WHITE = 1, BLACK = -1;

  // castling right bits
  var WK = 1, WQ = 2, BK = 4, BQ = 8;

  var KNIGHT_DIRS = [-18, -33, -31, -14, 18, 33, 31, 14];
  var BISHOP_DIRS = [-17, -15, 17, 15];
  var ROOK_DIRS = [-16, -1, 1, 16];
  var KING_DIRS = [-17, -16, -15, -1, 1, 15, 16, 17];

  var PIECE_LETTER = { 1: 'P', 2: 'N', 3: 'B', 4: 'R', 5: 'Q', 6: 'K' };
  var LETTER_PIECE = { p: PAWN, n: KNIGHT, b: BISHOP, r: ROOK, q: QUEEN, k: KING };

  var START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  function onBoard(sq) { return (sq & 0x88) === 0; }
  function fileOf(sq) { return sq & 7; }
  function rankOf(sq) { return sq >> 4; }          // 0 = rank 8 (top), 7 = rank 1
  function sq0x88(file, rank) { return rank * 16 + file; }
  function toIndex64(sq) { return rankOf(sq) * 8 + fileOf(sq); }
  function fromIndex64(i) { return ((i / 8) | 0) * 16 + (i % 8); }

  function algebraic(sq) {
    return 'abcdefgh'[fileOf(sq)] + (8 - rankOf(sq));
  }
  function parseSquare(str) {
    var f = 'abcdefgh'.indexOf(str[0]);
    var r = 8 - parseInt(str[1], 10);
    if (f < 0 || r < 0 || r > 7) return -1;
    return sq0x88(f, r);
  }

  function Game(fen) {
    this.board = new Int8Array(128);
    this.trackRepetition = false;
    this.reset(fen || START_FEN);
  }

  Game.prototype.reset = function (fen) {
    this.board = new Int8Array(128);
    this.turn = WHITE;
    this.castling = 0;
    this.ep = -1;
    this.halfmove = 0;
    this.fullmove = 1;
    this.kings = { 1: -1, '-1': -1 };
    this.history = [];
    this.repetition = Object.create(null);
    this.loadFen(fen || START_FEN);
    if (this.trackRepetition) this.bumpRepetition(1);
    return this;
  };

  Game.prototype.loadFen = function (fen) {
    var parts = fen.trim().split(/\s+/);
    var rows = parts[0].split('/');
    for (var r = 0; r < 8; r++) {
      var file = 0;
      var row = rows[r] || '8';
      for (var i = 0; i < row.length; i++) {
        var ch = row[i];
        if (ch >= '1' && ch <= '8') { file += parseInt(ch, 10); continue; }
        var code = LETTER_PIECE[ch.toLowerCase()];
        var colour = ch === ch.toUpperCase() ? WHITE : BLACK;
        var sq = sq0x88(file, r);
        this.board[sq] = code * colour;
        if (code === KING) this.kings[colour] = sq;
        file++;
      }
    }
    this.turn = (parts[1] === 'b') ? BLACK : WHITE;
    this.castling = 0;
    var rights = parts[2] || '-';
    if (rights.indexOf('K') >= 0) this.castling |= WK;
    if (rights.indexOf('Q') >= 0) this.castling |= WQ;
    if (rights.indexOf('k') >= 0) this.castling |= BK;
    if (rights.indexOf('q') >= 0) this.castling |= BQ;
    this.ep = (parts[3] && parts[3] !== '-') ? parseSquare(parts[3]) : -1;
    this.halfmove = parseInt(parts[4] || '0', 10);
    this.fullmove = parseInt(parts[5] || '1', 10);
  };

  Game.prototype.fen = function () {
    var out = '';
    for (var r = 0; r < 8; r++) {
      var empty = 0;
      for (var f = 0; f < 8; f++) {
        var p = this.board[sq0x88(f, r)];
        if (p === EMPTY) { empty++; continue; }
        if (empty) { out += empty; empty = 0; }
        var letter = PIECE_LETTER[Math.abs(p)];
        out += p > 0 ? letter : letter.toLowerCase();
      }
      if (empty) out += empty;
      if (r < 7) out += '/';
    }
    var rights = '';
    if (this.castling & WK) rights += 'K';
    if (this.castling & WQ) rights += 'Q';
    if (this.castling & BK) rights += 'k';
    if (this.castling & BQ) rights += 'q';
    return out + ' ' + (this.turn === WHITE ? 'w' : 'b') + ' ' + (rights || '-') +
      ' ' + (this.ep >= 0 ? algebraic(this.ep) : '-') + ' ' + this.halfmove + ' ' + this.fullmove;
  };

  /* Compact key used for threefold repetition detection. */
  Game.prototype.positionKey = function () {
    var s = '';
    for (var r = 0; r < 8; r++) {
      for (var f = 0; f < 8; f++) s += String.fromCharCode(this.board[sq0x88(f, r)] + 7);
    }
    return s + (this.turn === WHITE ? 'w' : 'b') + this.castling + ':' + this.ep;
  };

  Game.prototype.bumpRepetition = function (delta) {
    var key = this.positionKey();
    var n = (this.repetition[key] || 0) + delta;
    if (n <= 0) delete this.repetition[key]; else this.repetition[key] = n;
    return n;
  };

  Game.prototype.pieceAt = function (sq) {
    var p = this.board[sq];
    if (p === EMPTY) return null;
    return { type: Math.abs(p), colour: p > 0 ? WHITE : BLACK };
  };

  /* ---------------------------------------------------------------- attacks */

  Game.prototype.isAttacked = function (sq, byColour) {
    var b = this.board, i, dir, t, p;

    // pawns
    var pawnDirs = byColour === WHITE ? [17, 15] : [-17, -15];
    for (i = 0; i < 2; i++) {
      t = sq + pawnDirs[i];
      if (onBoard(t) && b[t] === PAWN * byColour) return true;
    }
    // knights
    for (i = 0; i < 8; i++) {
      t = sq + KNIGHT_DIRS[i];
      if (onBoard(t) && b[t] === KNIGHT * byColour) return true;
    }
    // king
    for (i = 0; i < 8; i++) {
      t = sq + KING_DIRS[i];
      if (onBoard(t) && b[t] === KING * byColour) return true;
    }
    // bishops / queens
    for (i = 0; i < 4; i++) {
      dir = BISHOP_DIRS[i]; t = sq + dir;
      while (onBoard(t)) {
        p = b[t];
        if (p !== EMPTY) {
          if (p === BISHOP * byColour || p === QUEEN * byColour) return true;
          break;
        }
        t += dir;
      }
    }
    // rooks / queens
    for (i = 0; i < 4; i++) {
      dir = ROOK_DIRS[i]; t = sq + dir;
      while (onBoard(t)) {
        p = b[t];
        if (p !== EMPTY) {
          if (p === ROOK * byColour || p === QUEEN * byColour) return true;
          break;
        }
        t += dir;
      }
    }
    return false;
  };

  Game.prototype.inCheck = function (colour) {
    colour = colour || this.turn;
    var k = this.kings[colour];
    if (k < 0) return false;
    return this.isAttacked(k, -colour);
  };

  /* ------------------------------------------------------------ generation */

  function mv(from, to, piece, captured, flags, promotion) {
    return {
      from: from, to: to, piece: piece, captured: captured || 0,
      flags: flags || '', promotion: promotion || 0
    };
  }

  /**
   * options: { legal: true|false, from: sq, capturesOnly: bool }
   */
  Game.prototype.generateMoves = function (options) {
    options = options || {};
    var legalOnly = options.legal !== false;
    var capturesOnly = !!options.capturesOnly;
    var moves = [];
    var b = this.board;
    var us = this.turn, them = -us;
    var first = 0, last = 119;
    if (options.from !== undefined && options.from >= 0) { first = last = options.from; }

    for (var sq = first; sq <= last; sq++) {
      if (!onBoard(sq)) { sq += 7; continue; }
      var p = b[sq];
      if (p === EMPTY) continue;
      var colour = p > 0 ? WHITE : BLACK;
      if (colour !== us) continue;
      var type = Math.abs(p);

      if (type === PAWN) {
        var forward = us === WHITE ? -16 : 16;
        var startRank = us === WHITE ? 6 : 1;
        var promoRank = us === WHITE ? 0 : 7;
        var one = sq + forward;
        if (!capturesOnly && onBoard(one) && b[one] === EMPTY) {
          if (rankOf(one) === promoRank) {
            addPromotions(moves, sq, one, p, 0);
          } else {
            moves.push(mv(sq, one, p, 0, 'n'));
            var two = sq + forward * 2;
            if (rankOf(sq) === startRank && b[two] === EMPTY) moves.push(mv(sq, two, p, 0, 'b'));
          }
        }
        var caps = [forward - 1, forward + 1];
        for (var ci = 0; ci < 2; ci++) {
          var t = sq + caps[ci];
          if (!onBoard(t)) continue;
          var target = b[t];
          if (target !== EMPTY && (target > 0 ? WHITE : BLACK) === them) {
            if (rankOf(t) === promoRank) addPromotions(moves, sq, t, p, target);
            else moves.push(mv(sq, t, p, target, 'c'));
          } else if (t === this.ep) {
            moves.push(mv(sq, t, p, PAWN * them, 'e'));
          }
        }
        continue;
      }

      var dirs = type === KNIGHT ? KNIGHT_DIRS
        : type === BISHOP ? BISHOP_DIRS
          : type === ROOK ? ROOK_DIRS : KING_DIRS;
      var sliding = (type === BISHOP || type === ROOK || type === QUEEN);
      var dirList = type === QUEEN ? KING_DIRS : dirs;

      for (var di = 0; di < dirList.length; di++) {
        var d = dirList[di];
        var to = sq + d;
        while (onBoard(to)) {
          var tp = b[to];
          if (tp === EMPTY) {
            if (!capturesOnly) moves.push(mv(sq, to, p, 0, 'n'));
          } else {
            if ((tp > 0 ? WHITE : BLACK) === them) moves.push(mv(sq, to, p, tp, 'c'));
            break;
          }
          if (!sliding) break;
          to += d;
        }
      }

      if (type === KING && !capturesOnly && (options.from === undefined || options.from === sq)) {
        this.addCastles(moves, sq, p, us);
      }
    }

    if (!legalOnly) return moves;

    var legal = [];
    for (var i = 0; i < moves.length; i++) {
      var m = moves[i];
      this.makeMove(m, true);
      if (!this.isAttacked(this.kings[us], -us)) legal.push(m);
      this.unmakeMove(true);
    }
    return legal;
  };

  function addPromotions(list, from, to, piece, captured) {
    var flags = captured ? 'cp' : 'np';
    var promos = [QUEEN, ROOK, BISHOP, KNIGHT];
    for (var i = 0; i < 4; i++) list.push(mv(from, to, piece, captured, flags, promos[i]));
  }

  Game.prototype.addCastles = function (moves, sq, piece, us) {
    var b = this.board;
    var them = -us;
    if (this.isAttacked(sq, them)) return;
    if (us === WHITE) {
      if ((this.castling & WK) && b[117] === EMPTY && b[118] === EMPTY && b[119] === ROOK &&
        !this.isAttacked(117, them) && !this.isAttacked(118, them)) {
        moves.push(mv(sq, 118, piece, 0, 'k'));
      }
      if ((this.castling & WQ) && b[115] === EMPTY && b[114] === EMPTY && b[113] === EMPTY &&
        b[112] === ROOK && !this.isAttacked(115, them) && !this.isAttacked(114, them)) {
        moves.push(mv(sq, 114, piece, 0, 'q'));
      }
    } else {
      if ((this.castling & BK) && b[5] === EMPTY && b[6] === EMPTY && b[7] === -ROOK &&
        !this.isAttacked(5, them) && !this.isAttacked(6, them)) {
        moves.push(mv(sq, 6, piece, 0, 'k'));
      }
      if ((this.castling & BQ) && b[3] === EMPTY && b[2] === EMPTY && b[1] === EMPTY &&
        b[0] === -ROOK && !this.isAttacked(3, them) && !this.isAttacked(2, them)) {
        moves.push(mv(sq, 2, piece, 0, 'q'));
      }
    }
  };

  Game.prototype.movesFrom = function (sq) {
    return this.generateMoves({ from: sq, legal: true });
  };

  /* ------------------------------------------------------------ make/unmake */

  var CASTLE_MASK = new Int8Array(128);
  (function () {
    for (var i = 0; i < 128; i++) CASTLE_MASK[i] = 15;
    CASTLE_MASK[116] = 15 & ~(WK | WQ);   // e1
    CASTLE_MASK[119] = 15 & ~WK;          // h1
    CASTLE_MASK[112] = 15 & ~WQ;          // a1
    CASTLE_MASK[4] = 15 & ~(BK | BQ);     // e8
    CASTLE_MASK[7] = 15 & ~BK;            // h8
    CASTLE_MASK[0] = 15 & ~BQ;            // a8
  })();

  Game.prototype.makeMove = function (move, quiet) {
    var b = this.board;
    var us = this.turn;
    var undo = {
      move: move, castling: this.castling, ep: this.ep,
      halfmove: this.halfmove, fullmove: this.fullmove,
      kingW: this.kings[WHITE], kingB: this.kings[BLACK]
    };
    this.history.push(undo);

    var type = Math.abs(move.piece);

    if (move.flags.indexOf('e') >= 0) {
      var capturedSq = move.to + (us === WHITE ? 16 : -16);
      b[capturedSq] = EMPTY;
      undo.epCaptureSq = capturedSq;
    }

    b[move.to] = move.promotion ? move.promotion * us : move.piece;
    b[move.from] = EMPTY;

    if (type === KING) {
      this.kings[us] = move.to;
      if (move.flags === 'k') {
        var rookFromK = us === WHITE ? 119 : 7;
        var rookToK = us === WHITE ? 117 : 5;
        b[rookToK] = b[rookFromK]; b[rookFromK] = EMPTY;
      } else if (move.flags === 'q') {
        var rookFromQ = us === WHITE ? 112 : 0;
        var rookToQ = us === WHITE ? 115 : 3;
        b[rookToQ] = b[rookFromQ]; b[rookFromQ] = EMPTY;
      }
    }

    this.castling &= CASTLE_MASK[move.from];
    this.castling &= CASTLE_MASK[move.to];

    this.ep = (move.flags === 'b') ? (move.from + (us === WHITE ? -16 : 16)) : -1;

    if (type === PAWN || move.captured) this.halfmove = 0; else this.halfmove++;
    if (us === BLACK) this.fullmove++;
    this.turn = -us;

    if (!quiet && this.trackRepetition) this.bumpRepetition(1);
    return this;
  };

  Game.prototype.unmakeMove = function (quiet) {
    var undo = this.history.pop();
    if (!undo) return null;
    if (!quiet && this.trackRepetition) this.bumpRepetition(-1);

    var move = undo.move;
    var b = this.board;
    var us = move.piece > 0 ? WHITE : BLACK;

    b[move.from] = move.piece;
    b[move.to] = EMPTY;

    if (move.flags.indexOf('e') >= 0) {
      b[undo.epCaptureSq] = move.captured;
    } else if (move.captured) {
      b[move.to] = move.captured;
    }

    if (move.flags === 'k') {
      var rookToK = us === WHITE ? 117 : 5;
      var rookFromK = us === WHITE ? 119 : 7;
      b[rookFromK] = b[rookToK]; b[rookToK] = EMPTY;
    } else if (move.flags === 'q') {
      var rookToQ = us === WHITE ? 115 : 3;
      var rookFromQ = us === WHITE ? 112 : 0;
      b[rookFromQ] = b[rookToQ]; b[rookToQ] = EMPTY;
    }

    this.castling = undo.castling;
    this.ep = undo.ep;
    this.halfmove = undo.halfmove;
    this.fullmove = undo.fullmove;
    this.kings[WHITE] = undo.kingW;
    this.kings[BLACK] = undo.kingB;
    this.turn = us;
    return move;
  };

  /* ---------------------------------------------------------------- status */

  Game.prototype.insufficientMaterial = function () {
    var counts = { 1: [], '-1': [] };
    for (var sq = 0; sq <= 119; sq++) {
      if (!onBoard(sq)) { sq += 7; continue; }
      var p = this.board[sq];
      if (p === EMPTY) continue;
      var type = Math.abs(p);
      if (type === KING) continue;
      counts[p > 0 ? 1 : -1].push({ type: type, light: (fileOf(sq) + rankOf(sq)) % 2 === 0 });
    }
    var w = counts[1], bl = counts['-1'];
    var all = w.concat(bl);
    for (var i = 0; i < all.length; i++) {
      if (all[i].type === PAWN || all[i].type === ROOK || all[i].type === QUEEN) return false;
    }
    if (all.length <= 1) return true;                         // K vs K, K+minor vs K
    if (w.length === 1 && bl.length === 1) return true;        // K+minor vs K+minor
    // any number of same-coloured bishops only
    var onlyBishops = all.every(function (p) { return p.type === BISHOP; });
    if (onlyBishops) {
      var light = all[0].light;
      if (all.every(function (p) { return p.light === light; })) return true;
    }
    return false;
  };

  Game.prototype.isThreefold = function () {
    if (!this.trackRepetition) return false;
    return (this.repetition[this.positionKey()] || 0) >= 3;
  };

  /**
   * Returns null while the game is live, otherwise
   * { type, winner (1|-1|0), reason }
   */
  Game.prototype.result = function () {
    var moves = this.generateMoves({ legal: true });
    if (moves.length === 0) {
      if (this.inCheck(this.turn)) {
        return { type: 'checkmate', winner: -this.turn, reason: 'Checkmate' };
      }
      return { type: 'stalemate', winner: 0, reason: 'Stalemate' };
    }
    if (this.insufficientMaterial()) {
      return { type: 'draw', winner: 0, reason: 'Insufficient material' };
    }
    if (this.halfmove >= 100) {
      return { type: 'draw', winner: 0, reason: 'Fifty-move rule' };
    }
    if (this.isThreefold()) {
      return { type: 'draw', winner: 0, reason: 'Threefold repetition' };
    }
    return null;
  };

  /* ------------------------------------------------------------------- SAN */

  Game.prototype.toSan = function (move) {
    var san;
    if (move.flags === 'k') san = 'O-O';
    else if (move.flags === 'q') san = 'O-O-O';
    else {
      var type = Math.abs(move.piece);
      if (type === PAWN) {
        san = move.captured ? 'abcdefgh'[fileOf(move.from)] + 'x' : '';
        san += algebraic(move.to);
      } else {
        san = PIECE_LETTER[type];
        // disambiguation
        var others = this.generateMoves({ legal: true }).filter(function (m) {
          return m.to === move.to && m.from !== move.from && Math.abs(m.piece) === type;
        });
        if (others.length) {
          var sameFile = others.some(function (m) { return fileOf(m.from) === fileOf(move.from); });
          var sameRank = others.some(function (m) { return rankOf(m.from) === rankOf(move.from); });
          if (!sameFile) san += 'abcdefgh'[fileOf(move.from)];
          else if (!sameRank) san += (8 - rankOf(move.from));
          else san += algebraic(move.from);
        }
        if (move.captured) san += 'x';
        san += algebraic(move.to);
      }
      if (move.promotion) san += '=' + PIECE_LETTER[move.promotion];
    }
    this.makeMove(move, true);
    var opponentMoves = this.generateMoves({ legal: true });
    if (this.inCheck(this.turn)) san += opponentMoves.length ? '+' : '#';
    this.unmakeMove(true);
    return san;
  };

  Game.prototype.clone = function () {
    var g = new Game();
    g.board = new Int8Array(this.board);
    g.turn = this.turn;
    g.castling = this.castling;
    g.ep = this.ep;
    g.halfmove = this.halfmove;
    g.fullmove = this.fullmove;
    g.kings = { 1: this.kings[WHITE], '-1': this.kings[BLACK] };
    g.history = [];
    g.trackRepetition = false;
    g.repetition = Object.create(null);
    return g;
  };

  /** All pieces on the board as {sq, type, colour} */
  Game.prototype.pieces = function () {
    var out = [];
    for (var sq = 0; sq <= 119; sq++) {
      if (!onBoard(sq)) { sq += 7; continue; }
      var p = this.board[sq];
      if (p === EMPTY) continue;
      out.push({ sq: sq, type: Math.abs(p), colour: p > 0 ? WHITE : BLACK });
    }
    return out;
  };

  global.WC = global.WC || {};
  global.WC.Engine = {
    Game: Game,
    WHITE: WHITE, BLACK: BLACK,
    EMPTY: EMPTY, PAWN: PAWN, KNIGHT: KNIGHT, BISHOP: BISHOP,
    ROOK: ROOK, QUEEN: QUEEN, KING: KING,
    START_FEN: START_FEN,
    onBoard: onBoard, fileOf: fileOf, rankOf: rankOf, sq0x88: sq0x88,
    toIndex64: toIndex64, fromIndex64: fromIndex64,
    algebraic: algebraic, parseSquare: parseSquare,
    PIECE_LETTER: PIECE_LETTER
  };
})(typeof window !== "undefined" ? window : self);

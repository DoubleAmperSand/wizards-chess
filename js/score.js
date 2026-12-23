/*
 * Wizard's Chess — scoring, streaks and persisted high scores.
 */
(function (global) {
  'use strict';

  var NAMES = { 1: 'Pawn', 2: 'Knight', 3: 'Bishop', 4: 'Rook', 5: 'Queen', 6: 'King' };
  var STORE_KEY = 'wizards-chess.scores.v1';
  var PREFS_KEY = 'wizards-chess.prefs.v1';

  var CAPTURE_POINTS = { 1: 40, 2: 110, 3: 120, 4: 185, 5: 350, 6: 0 };
  var LOSS_PENALTY = 0.35;

  var RANKS = [
    { min: 0, title: 'Muggle' },
    { min: 750, title: 'First Year' },
    { min: 1800, title: 'Duellist' },
    { min: 3200, title: 'Prefect' },
    { min: 5200, title: 'Enchanter' },
    { min: 7800, title: 'Archmage' },
    { min: 11000, title: 'Grand Sorcerer' }
  ];

  function Score(level) {
    this.reset(level);
  }

  Score.prototype.reset = function (level) {
    this.level = level;
    this.multiplier = level ? level.scoreMultiplier : 1;
    this.total = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.captures = 0;
    this.losses = 0;
    this.moves = 0;
    this.checks = 0;
    this.startedAt = Date.now();
    this.log = [];
    return this;
  };

  Score.prototype.comboMultiplier = function () {
    return Math.min(1 + Math.max(0, this.streak - 1) * 0.25, 3);
  };

  Score.prototype.award = function (points, label, opts) {
    points = Math.round(points);
    if (!points) return null;
    this.total = Math.max(0, this.total + points);
    var entry = { points: points, label: label, combo: (opts && opts.combo) || 0 };
    this.log.push(entry);
    return entry;
  };

  /** Player captured an enemy piece. */
  Score.prototype.onCapture = function (pieceType) {
    this.captures++;
    this.streak++;
    if (this.streak > this.bestStreak) this.bestStreak = this.streak;
    var combo = this.comboMultiplier();
    var base = CAPTURE_POINTS[pieceType] || 0;
    var points = base * this.multiplier * combo;
    return this.award(points, 'Captured ' + NAMES[pieceType], { combo: combo });
  };

  /** Player lost a piece — breaks the streak and costs points. */
  Score.prototype.onLoss = function (pieceType) {
    this.losses++;
    this.streak = 0;
    var base = CAPTURE_POINTS[pieceType] || 0;
    return this.award(-base * LOSS_PENALTY, 'Lost ' + NAMES[pieceType]);
  };

  Score.prototype.onCheck = function () {
    this.checks++;
    return this.award(60 * this.multiplier, 'Check!');
  };

  Score.prototype.onSpecial = function (kind) {
    switch (kind) {
      case 'castle': return this.award(90 * this.multiplier, 'Castled');
      case 'promotion': return this.award(280 * this.multiplier, 'Ascension!');
      case 'enpassant': return this.award(160 * this.multiplier, 'En passant!');
      case 'hint': return this.award(-120, 'Charm used');
      case 'undo': return this.award(-90, 'Time turned');
      default: return null;
    }
  };

  Score.prototype.onGameEnd = function (result, playerColour) {
    var entries = [];
    if (!result) return entries;
    if (result.winner === playerColour) {
      entries.push(this.award(1600 * this.multiplier, 'Victory'));
      var efficiency = Math.max(0, 2400 - this.moves * 45) * this.multiplier;
      if (efficiency > 0) entries.push(this.award(efficiency, 'Swift finish'));
      var flawless = this.losses === 0 ? 900 * this.multiplier : 0;
      if (flawless) entries.push(this.award(flawless, 'Not a scratch'));
    } else if (result.winner === 0) {
      entries.push(this.award(420 * this.multiplier, 'Draw'));
    }
    return entries.filter(Boolean);
  };

  Score.prototype.rank = function () {
    var title = RANKS[0].title;
    for (var i = 0; i < RANKS.length; i++) if (this.total >= RANKS[i].min) title = RANKS[i].title;
    return title;
  };

  Score.prototype.elapsed = function () {
    return Math.floor((Date.now() - this.startedAt) / 1000);
  };

  /* --------------------------------------------------------- persistence */

  function readJSON(key, fallback) {
    try {
      var raw = global.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function writeJSON(key, value) {
    try { global.localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode */ }
  }

  function highScores(levelId) {
    var all = readJSON(STORE_KEY, {});
    return (all[levelId] || []).slice(0, 5);
  }

  function submitScore(levelId, entry) {
    var all = readJSON(STORE_KEY, {});
    var list = all[levelId] || [];
    list.push(entry);
    list.sort(function (a, b) { return b.score - a.score; });
    all[levelId] = list.slice(0, 5);
    writeJSON(STORE_KEY, all);
    return all[levelId].indexOf(entry);   // -1 if it did not make the table
  }

  function bestScore(levelId) {
    var list = highScores(levelId);
    return list.length ? list[0].score : 0;
  }

  function loadPrefs() {
    return readJSON(PREFS_KEY, {});
  }
  function savePrefs(prefs) {
    writeJSON(PREFS_KEY, prefs);
  }

  global.WC.Score = {
    NAMES: NAMES,
    Score: Score,
    CAPTURE_POINTS: CAPTURE_POINTS,
    RANKS: RANKS,
    highScores: highScores,
    submitScore: submitScore,
    bestScore: bestScore,
    loadPrefs: loadPrefs,
    savePrefs: savePrefs
  };
})(window);

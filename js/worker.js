/*
 * Wizard's Chess — search worker.
 * Keeps the opponent's thinking off the main thread so animations and the
 * particle canvas stay smooth even on the hardest difficulty.
 */
/* global importScripts */
importScripts('engine.js', 'ai.js');

self.onmessage = function (event) {
  var req = event.data || {};
  try {
    var game = new self.WC.Engine.Game(req.fen);
    var result = self.WC.AI.chooseMove(game, req.level);
    self.postMessage({
      id: req.id,
      // only the identifying fields travel back; the main thread re-resolves
      // this against its own legal move list
      move: result ? {
        from: result.move.from,
        to: result.move.to,
        promotion: result.move.promotion || 0
      } : null,
      depth: result ? result.depth : 0,
      nodes: result ? result.nodes : 0,
      ms: result ? result.ms : 0
    });
  } catch (err) {
    self.postMessage({ id: req.id, move: null, error: String(err && err.message || err) });
  }
};

/*
 * Wizard's Chess — piece artwork.
 * Hand-built faceted "carved statue" set. Every shape is a flat polygon that
 * picks up its colour from CSS custom properties, so the same markup renders
 * the ivory army and the obsidian army without duplicated art.
 *
 *   --f1  lit face      --f2  mid face      --f3  shadow face
 *   --gem accent        --void  hollow / negative space
 */
(function (global) {
  'use strict';

  var E = global.WC.Engine;

  // Shared pedestal every statue stands on.
  var PLINTH =
    '<polygon class="f2" points="27,80 63,80 68,87 22,87"/>' +
    '<polygon class="f3" points="22,87 68,87 66,95 24,95"/>' +
    '<polygon class="f1" points="27,80 63,80 61,82 29,82"/>' +
    '<polygon class="gem-soft" points="30,89 60,89 59,91 31,91"/>';

  var ART = {};

  /* ---------------------------------------------------------------- pawn
     Deliberately the shortest silhouette on the board — a squat acolyte. */
  ART[E.PAWN] =
    // robe
    '<polygon class="f2" points="36,57 45,57 45,80 31,80"/>' +
    '<polygon class="f3" points="45,57 54,57 59,80 45,80"/>' +
    // sash
    '<polygon class="f1" points="34,65 56,65 57,70 33,70"/>' +
    // hood
    '<polygon class="f1" points="45,31 34,58 45,58"/>' +
    '<polygon class="f3" points="45,31 56,58 45,58"/>' +
    // hood opening
    '<polygon class="void" points="45,39 39,50 45,57 51,50"/>' +
    // spark inside the hood
    '<polygon class="gem" points="45,43 41.5,47.5 45,52 48.5,47.5"/>' +
    PLINTH;

  /* -------------------------------------------------------------- knight */
  ART[E.KNIGHT] =
    // neck + head silhouette (facing left)
    '<polygon class="f2" points="17,50 30,26 40,20 42,10 47,21 51,8 57,23 63,34 66,50 63,66 62,80 34,80 32,62 25,56"/>' +
    // mane / shadow side
    '<polygon class="f3" points="51,8 57,23 63,34 66,50 63,66 62,80 50,80 52,54 48,34"/>' +
    // muzzle highlight
    '<polygon class="f1" points="17,50 30,26 36,30 26,52"/>' +
    // cheek plate
    '<polygon class="f1" points="36,44 48,38 50,54 38,58"/>' +
    // eye
    '<polygon class="void" points="37,33 42,31 43,36 38,38"/>' +
    '<polygon class="gem" points="38.5,33.5 41.5,32.5 42,35.5 39,36.5"/>' +
    // nostril
    '<polygon class="void" points="21,45 25,43 25,47 21,49"/>' +
    // bridle rune
    '<polygon class="gem-soft" points="28,38 44,30 45,34 29,42"/>' +
    PLINTH;

  /* -------------------------------------------------------------- bishop
     Tallest of the minor pieces: a narrow mitre crowned with a floating
     crystal, with winged shoulders so it never reads as a pawn. */
  ART[E.BISHOP] =
    // gown
    '<polygon class="f2" points="35,54 45,54 45,80 30,80"/>' +
    '<polygon class="f3" points="45,54 55,54 60,80 45,80"/>' +
    // winged shoulders
    '<polygon class="f2" points="24,58 32,44 35,54 28,62"/>' +
    '<polygon class="f3" points="66,58 58,44 55,54 62,62"/>' +
    // collar
    '<polygon class="f1" points="32,46 58,46 60,54 30,54"/>' +
    // mitre
    '<polygon class="f1" points="45,16 36,46 45,46"/>' +
    '<polygon class="f3" points="45,16 54,46 45,46"/>' +
    // cleft down the mitre
    '<polygon class="void" points="45,23 41.5,40 45,46 48.5,40"/>' +
    // crystal
    '<polygon class="gem" points="45,3 39,11 45,21 51,11"/>' +
    '<polygon class="gem-soft" points="34,64 56,64 57,69 33,69"/>' +
    PLINTH;

  /* ---------------------------------------------------------------- rook */
  ART[E.ROOK] =
    // merlons
    '<polygon class="f1" points="24,16 33,16 33,30 24,30"/>' +
    '<polygon class="f1" points="40,16 50,16 50,30 40,30"/>' +
    '<polygon class="f1" points="57,16 66,16 66,30 57,30"/>' +
    // parapet
    '<polygon class="f2" points="24,28 45,28 45,38 22,38"/>' +
    '<polygon class="f3" points="45,28 66,28 68,38 45,38"/>' +
    // tower body
    '<polygon class="f2" points="30,38 45,38 45,80 28,80"/>' +
    '<polygon class="f3" points="45,38 60,38 62,80 45,80"/>' +
    // arrow slit
    '<polygon class="void" points="42,46 48,46 48,62 45,66 42,62"/>' +
    '<polygon class="gem" points="43.5,49 46.5,49 46.5,60 45,63 43.5,60"/>' +
    // masonry band
    '<polygon class="f1" points="29,70 61,70 62,74 28,74"/>' +
    PLINTH;

  /* --------------------------------------------------------------- queen
     Five-pointed crown; every gem sits exactly on a spike tip so the
     crown reads as one carved piece rather than floating dots. */
  ART[E.QUEEN] =
    // crown
    '<polygon class="f1" points="27,38 29,15 33,30 37,9 41,28 45,5 45,38"/>' +
    '<polygon class="f3" points="45,38 45,5 49,28 53,9 57,30 61,15 63,38"/>' +
    // crown gems, centred on the tips
    '<circle class="gem" cx="29" cy="15" r="3.6"/>' +
    '<circle class="gem" cx="37" cy="9" r="3.6"/>' +
    '<circle class="gem" cx="45" cy="5" r="4.2"/>' +
    '<circle class="gem" cx="53" cy="9" r="3.6"/>' +
    '<circle class="gem" cx="61" cy="15" r="3.6"/>' +
    // collar
    '<polygon class="f2" points="27,38 45,38 45,46 26,46"/>' +
    '<polygon class="f3" points="45,38 63,38 64,46 45,46"/>' +
    // gown
    '<polygon class="f2" points="30,46 45,46 45,80 26,80"/>' +
    '<polygon class="f3" points="45,46 60,46 64,80 45,80"/>' +
    // sash + heart stone
    '<polygon class="gem-soft" points="31,58 59,58 60,63 30,63"/>' +
    '<polygon class="gem" points="45,49 40,55 45,61 50,55"/>' +
    PLINTH;

  /* ---------------------------------------------------------------- king
     The tallest statue, topped by a rune that grows out of the crown. */
  ART[E.KING] =
    // rune finial — its stem runs down into the crown's centre spike
    '<polygon class="gem" points="41.5,2 48.5,2 48.5,9 56,9 56,15.5 48.5,15.5 48.5,26 41.5,26 41.5,15.5 34,15.5 34,9 41.5,9"/>' +
    // crown
    '<polygon class="f1" points="28,40 31,22 37,33 45,18 45,40"/>' +
    '<polygon class="f3" points="45,40 45,18 53,33 59,22 62,40"/>' +
    // crown band
    '<polygon class="f2" points="28,40 45,40 45,48 27,48"/>' +
    '<polygon class="f3" points="45,40 62,40 63,48 45,48"/>' +
    // robe
    '<polygon class="f2" points="31,48 45,48 45,80 25,80"/>' +
    '<polygon class="f3" points="45,48 59,48 65,80 45,80"/>' +
    // mantle
    '<polygon class="f1" points="33,48 57,48 59,58 31,58"/>' +
    // amulet
    '<polygon class="gem" points="45,60 39,67 45,75 51,67"/>' +
    PLINTH;

  var NAMES = { 1: 'Acolyte', 2: 'Warhorse', 3: 'Seer', 4: 'Bastion', 5: 'Sorceress', 6: 'Archmage' };

  /**
   * @param {number} type   engine piece type
   * @param {number} colour engine colour (1 white / -1 black)
   * @param {string} extra  extra class names for the <svg>
   */
  function svg(type, colour, extra) {
    return '<svg class="piece-art ' + (colour === E.WHITE ? 'ivory' : 'obsidian') +
      (extra ? ' ' + extra : '') + '" viewBox="0 0 90 100" aria-hidden="true">' +
      ART[type] + '</svg>';
  }

  global.WC.Pieces = { svg: svg, art: ART, NAMES: NAMES };
})(window);

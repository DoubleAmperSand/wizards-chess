# Wizard's Chess

Carved stone armies in a firelit hall. Full chess rules, four opponents, and a
cut scene for every capture, rendered live in 3D in the browser.

Nothing is downloaded at play time beyond this folder: the statues are sculpted
in code, the marble is generated on the graphics card, and the sound is
synthesised.

## Running it

```sh
git clone https://github.com/DoubleAmperSand/wizards-chess.git
cd wizards-chess
npx http-server . -p 8080
```

Opening `index.html` directly works too. GitHub Pages can serve the repository
root as it is; there is no build step. After one visit online the game is cached
and plays with no network. It needs a browser with WebGL 2.

## Playing

- **Tap** a piece, then a lit square, or drag the piece there.
- **Drag the floor** to look around, **pinch** or scroll to move closer, and use
  **View** to change seat (or put the camera back).
- **Skip** jumps to the end of any cut scene. Settings has a quick mode that
  fights each battle from the normal camera in a couple of seconds.
- Keys: `u` undo, `h` hint, `v` view, `f` turn the board, `Esc` or space skip.

`?fen=<FEN>` starts from a position and `?level=apprentice|wizard|sorcerer|grandmaster`
picks the opponent.

## The battles

| Attacker | How it takes a piece |
| --- | --- |
| Pawn | Closes behind its shield and runs the enemy through |
| Knight | Leaps, rears, and comes down on them |
| Bishop | Judgement at range: a beam from the crozier until the stone bursts |
| Rook | A siege golem. The first blow cracks, the second demolishes |
| Queen | Lifts the enemy off the board, crushes it, throws it down |
| King | One stroke. The top half slides off |

Promotion and checkmate have scenes of their own.

## Scoring

Captures pay 40 (pawn) to 350 (queen), and a run of captures without a loss pays
up to three times as much. Check 60, castling 90, en passant 160, promotion 280,
victory 1,600 plus bonuses for speed and for losing nothing, a draw 420. Losing a
piece costs 35% of its value, a hint 120, an undo 90. Awards are multiplied by
the opponent: ×1, ×1.5, ×2.25, ×3.5. The best five scores per opponent are kept
on the device.

## How it fits together

```
js/engine.js      rules: moves, legality, results, notation
js/ai.js          the opponents (js/worker.js runs them off the main thread)
js/score.js       scoring and saved scores
js/stage.js       renderer, reflections, bloom, depth of field, clock, tweens
js/world.js       procedural stone and marble, the board, the hall, lighting
js/statues.js     jointed statues, poses, and the physics of breaking them
js/fx.js          dust, sparks, stone chips, magic
js/sound.js       synthesised sound in a long stone reverb
js/cinema.js      camera, opening film, battles, promotion, checkmate
js/main.js        game flow, input, interface
js/models.js      generated: the sculpted statues and their fragments
vendor/three.js   generated: the parts of Three.js the game uses
```

Every animation runs on one clock, and skipping a scene fast-forwards it, so the
board always ends in the same state whether or not you watch.

The statues are signed-distance sculptures in `tools/statues.mjs`. To change one:

```sh
cd tools
npm i three@0.188 esbuild meshoptimizer
./build.sh                       # both generated files, a couple of minutes
node sculpt.mjs --draft --only king --out /tmp/king.js   # a fast look
```

When any file changes, bump `CACHE` in `sw.js` or installed copies keep the old
version.

## Licences

MIT, see [LICENSE](LICENSE). Three.js and meshoptimizer are MIT. IM Fell Double
Pica and Alegreya Sans are under the SIL Open Font License, see `fonts/`.

# Wizard's Chess

A browser chess duel where the pieces fight. Full standard chess rules, four
difficulty levels, a scoring system with combo multipliers, and battle
choreography for every capture — pieces charge, clash and shatter, and
long-range pieces blast their target with a bolt of magic before moving in.

No build step, no dependencies, no assets to download. Every piece is
hand-built SVG, every sound is synthesised with the Web Audio API, and every
particle is drawn on a canvas.

## Running it

Open `index.html` in a browser, or serve the folder:

```sh
git clone https://github.com/DoubleAmperSand/wizards-chess.git
cd wizards-chess
npx http-server . -p 8080
# then visit http://127.0.0.1:8080
```

Serving over HTTP is preferable — it lets the opponent's search run in a Web
Worker, so the board stays at full frame rate while it thinks. Opened straight
from disk the game falls back to searching on the main thread and plays
identically, just with a brief pause on the hardest level.

Because everything is static, GitHub Pages hosts it as-is: enable Pages on the
`main` branch from the repository root — no workflow required.

## Playing

- **Tap** a piece to light up its legal squares, then tap the destination.
  On a desktop you can drag pieces instead.
- Keyboard: `f` flips the board, `h` asks for a hint, `u` takes back a move,
  `Esc` closes dialogs.
- The board, panels and dialogs reflow for phones in both orientations, and
  the whole thing honours `prefers-reduced-motion`.

## Rules

Everything a real board does: castling (both sides, with the usual
restrictions), en passant, under-promotion to any piece, check, checkmate,
stalemate, the fifty-move rule, threefold repetition and insufficient
material.

The move generator is verified against the standard perft positions —
start position through depth 5, plus Kiwipete and positions 3–6 — all of
which match the published node counts exactly.

## Scoring

| Event | Points |
| --- | --- |
| Capture | 40 (Acolyte) → 350 (Sorceress), × combo |
| Combo | +25% per consecutive capture, capped at ×3 |
| Check | 60 |
| Castling | 90 |
| En passant | 160 |
| Promotion | 280 |
| Victory | 1600, plus a bonus for finishing quickly |
| No pieces lost | 900 |
| Draw | 420 |
| Losing a piece | −35% of its value, and the combo resets |
| Hint / Undo | −120 / −90 |

Every award is multiplied by the difficulty: ×1 Apprentice, ×1.5 Wizard,
×2.25 Sorcerer, ×3.5 Grand Sorcerer. The top five scores per difficulty are
kept in `localStorage`, along with your rank — Muggle up to Grand Sorcerer.

## Difficulty

| Opponent | Search | Character |
| --- | --- | --- |
| Apprentice | depth 1 | Blunders often, plays loosely |
| Wizard | depth 2 + quiescence | Solid, occasionally slips |
| Sorcerer | depth 3 + quiescence | Punishes hanging pieces |
| Grand Sorcerer | depth 5, iterative deepening | Plays it straight, no mercy |

The search is negamax with alpha–beta pruning, MVV-LVA move ordering, killer
moves and a quiescence search, evaluated on material, piece-square tables,
bishop pair and pawn structure. The easier levels add evaluation noise and a
chance of deliberately choosing a weaker move, so they feel careless rather
than merely slow.

## URL parameters

- `?fen=<FEN>` — start from a position, e.g. a puzzle to share
- `?level=apprentice|wizard|sorcerer|grandmaster` — pick the opponent

## Layout

```
index.html          markup and dialogs
css/style.css       the whole visual system
js/engine.js        0x88 rules engine — moves, legality, results, SAN
js/ai.js            search, evaluation, difficulty profiles
js/worker.js        runs the search off the main thread
js/pieces.js        the faceted statue piece set (SVG)
js/fx.js            particles, shockwaves, magic bolts, screen shake
js/sound.js         synthesised sound effects
js/score.js         scoring, streaks, persisted high scores
js/main.js          board rendering, input, battle choreography, game flow
```

## Licence

MIT — see [LICENSE](LICENSE).

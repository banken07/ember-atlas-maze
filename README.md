# EMBER ATLAS — Twelve Districts of the Ashen Maze

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/banken07/ember-atlas-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/banken07/ember-atlas-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

Entry for make.fun's [best maze game bounty](https://make.fun/bounty/best-maze-game-20261212-1200)
($100, top 50 paid). A complete, original, offline maze game: you are a
cartographer with an ember lantern, charting twelve named districts of an
ashen maze that hides itself in fog.

## What's inside (all real, all playable)

- **12 named districts**, seeded mazes from 15×10 to 33×22
  (Cinder Gate → Gatekeeper Heart), **3 difficulties**
  (Calm / Standard / Tempest: fog radius, warden speed, oil drain, hearts)
- **3 maze algorithms** the player picks — Backtracker, Prim's, Wilson's —
  each genuinely generating a different maze from the same seed
- **Fog-of-war** ember-lantern radius + explored memory + an atlas chart
  minimap that inks in as you walk; the Dawn Gate exit beacon and START
  are always marked
- **Step-by-step movement only** (WASD/arrows or click a neighbouring
  cell) — no click-to-destination auto-pathfind
- **Ember keys + sealed gates in sequence**: each key sits in the region
  before its gate, gates seal the unique route, and the Dawn Gate stays
  shut until every seal is open
- **4 warden types** — patrol, line-of-sight chaser, sentry, short-range
  teleporter stalker — plus a **Gatekeeper boss** in District XII
  (3 HP, 3 phases, strike with Space, holds the boss key to the exit)
- **156 embers** to collect across the campaign, portals, lava-pool
  traps, oil flasks, checkpoint banners, a hint thread that costs oil
- **8 upgrades** in the Cartographer's Outfitter, bought with banked
  embers, every one with a real gameplay effect
- **24 feats** with panel + unlock toasts, **36 par stars** (12 × 3)
- **Daily seed** and **Endless** modes beside the campaign, progress in
  localStorage, synthesized audio, fully offline

## Scoring and par

Keys +150, gates +200, embers +100, checkpoints +50, oil bonus up to
+100, clear bonus +500 (+300 for felling the Gatekeeper), par bonus for
beating par moves/time. The HUD shows TIME / MOVES / SCORE and the full
score breakdown, always consistent with the panel and overlays.

Par is calibrated from the state-space solver's optimal route × 1.3
(par time = par moves × 0.8 s). Shipped-seed optimal routes
(Backtracker): 55 / 86 / 119 / 152 / 183 / 215 / 247 / 278 / 312 / 343 /
375 / 407 moves, so par runs 72 → 530 moves. Oil drains per step and per
second and hearts are finite: run out of either and the lantern dies —
a clear game-over screen with restart.

## Audit numbers (shipped module, 200 seeds per district)

The simulation imports the exact `game/js/maze.js` that ships and runs a
BFS over position + keys held + gates opened + keys taken, algorithms
rotated, 2,400 mazes total:

- **Exit reachable without keys: 0.00% in every district** (0 / 2,400)
- **Solvable with keys: 100.0% in every district** (2,400 / 2,400)
- Average optimal route grows 61.7 → 285.6 moves across the districts

## Run it

Static site in `game/` — open `game/index.html` or `node serve.ts` and
visit http://localhost:8905. `main.ts` (Node 22+) builds the make.fun
dossier to stdout via the vendored `vendor/makefun-game.ts`.

## Screenshots

1. `screenshots/1-ember-district.jpg` — District VII fog, hint thread to
   the ember key, sealed gate, chart 82% inked
2. `screenshots/2-outfitter-feats.jpg` — 8 upgrade cards + 24-feat grid
3. `screenshots/3-gatekeeper-danger.jpg` — District XII boss danger moment
4. `screenshots/4-dawn-gate.jpg` — cleared, 3 stars, new feats

MIT licensed. Built for the make.fun bounty above.

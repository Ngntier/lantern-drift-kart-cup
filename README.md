# lantern-drift-kart-cup

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/Ngntier/lantern-drift-kart-cup/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/Ngntier/lantern-drift-kart-cup/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

Eight karts, three laps, one lantern trophy. Lantern Drift is an original
kart racer set at the Emberfall festival: a dusk circuit strung with glowing
lanterns, river bends, hairpins, boost pads and a dusty gravel shortcut.
Drift through bends to charge a boost, grab the glowing item boxes for an
Ember Boost, a Lantern Shield, a homing Cinder Dart or a Spilled-Tea Slick,
and cross the chequered line first against seven named rivals.

## Play

Serve the `game/` folder with any static file server and open it in desktop
Chrome — everything runs offline from its own files:

```sh
npx serve game        # or: python3 -m http.server -d game
```

- **Drive:** WASD or arrow keys, or hold the mouse and point where to steer
- **Drift:** hold Shift (or right mouse) through a bend, release for boost
- **Item:** Space, E, or click the item slot
- **Pause / restart / mute:** P or Esc · R · M — H shows help

Pick your kart's paint on the title screen. The HUD tracks lap, position,
standings, race time, best lap, your held item, drift charge and a live
minimap; results show the full finishing order with gaps.

## Layout

- `game/index.html` — the page; loads `game/src/main.js` as a module
- `game/src/track.js` — circuit spline, geometry, pre-rendered festival world
- `game/src/karts.js` — racer roster and kart rendering
- `game/src/items.js` — item boxes, item effects' icons, darts and slicks
- `game/src/hud.js` — lap/position plates, minimap, menus, results
- `game/src/audio.js` — synthesised WebAudio engine and effects (no files)
- `game/src/main.js` — race loop, physics, drift-boost, AI, camera, input
- `main.ts` — hands the game in: copies `game/` + `screenshots/` to the
  output directory and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — four real renders of the game (grid, race, drift, finish)

Hand-in check: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`

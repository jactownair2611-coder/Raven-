# Architecture

The game is a set of ES modules with a single entry point and no build step. `index.html` declares an import map that resolves `three` to the vendored build in `vendor/`, so the code imports `three` exactly as it would in a bundled project.

## Runtime flow

```
index.html
  └── src/main.js            Game class
        ├── core/engine.js   renderer, camera, sky, sun, quality levels
        ├── core/input.js    keyboard/mouse state, pointer lock
        ├── core/audio.js    procedural WebAudio engine
        ├── core/mods.js     JSON map and weapon pack loader
        ├── ui/menu.js       deploy, pause and end screens
        ├── ui/hud.js        in-game HUD, minimap, scoreboard, tactical map
        └── start(config)
              ├── world/maps.js     map definition lookup
              ├── world/terrain.js  heightfield, water, mountains
              ├── world/scenery.js  flora, bases, flags
              ├── game/effects.js   bullets, impacts, explosions, smoke
              ├── game/cover.js     destructible cover pieces and their manager
              ├── game/vehicles.js  vehicles, crew seats and their manager
              ├── game/match.js     tickets, capture, spawning, waves
              ├── game/player.js    first-person controller
              └── game/bots.js      AI soldiers
```

`Game.update(dt)` runs a fixed order every frame: player, bots, vehicles, effects, match rules, scenery animation, ammo bags and charges, audio listener, shadow focus, HUD. Rendering happens once at the end of the loop.

## Terrain

`Terrain` samples a 289 × 289 heightfield from layered value noise plus per-map modifiers (river carving, ridge rings, mesas, island falloff). Objective pads are flattened around each flag so bases and capture points are always buildable and never under water. Bilinear interpolation provides fast `height(x, z)` queries for movement, ballistics and AI line of sight.

## Ballistics

`Effects.bullet()` stores position, velocity, gravity, damage, team, owner and an optional explosion payload. Each frame the projectile is substepped in segments of at most 3.5 m, testing terrain height, soldier head and body spheres, vehicle spheres and the player capsule in that order. Bullets therefore have travel time and drop, and fast rounds cannot tunnel through targets.

## AI

Bots maintain a perception pass per update: candidate enemies are scored by distance, filtered by terrain line of sight, then a reaction timer gates acquisition. Firing leads the target, compensates for gravity drop and applies skill-scaled angular error. Movement is objective-driven with squad assignments, separation forces and terrain-slope limits.

## Soldiers and animation

Every infantry unit is one `THREE.SkinnedMesh`. `soldier.js` declares 16 bones (hips, spine,
chest, head, two arms with forearms and hands, two legs with shins and feet) and a list of
rigid parts, each weighted 100% to one bone. The parts are merged into a single geometry per
team with vertex colours and skin attributes baked in, so a soldier costs one draw call
instead of twenty. `soldier.update(dt, speed, crouch)` writes absolute joint rotations for
walk cycles, idle sway, crouch, aim pose and recoil kick, and `fall()` plays a death collapse.

## Destructible cover

`CoverManager` builds around forty pieces per map: clusters around every capture point plus
scattered pieces in the open. Each piece is a merged vertex-coloured mesh with an oriented
bounding box, hit points and a collapse state. Bullets test the box before soldiers, so cover
actually stops fire; explosions call `damageSphere()` with falloff, drums chain-explode, and
`pushOut()` keeps soldiers and bots from walking through standing pieces. Destroyed pieces
squash and sink, leaving a low pile that no longer blocks.

## Vehicle crews

Vehicles expose seats (`driver`, plus `gunner` on tanks). A seat holds either the player or a
bot. Control is a small object — `throttle`, `steer`, `lift` — produced by the player input
mapper or by `Bot.vehicleDrive()`. Aiming is a direction vector: the player's camera, or a
bot's predicted target point. The turret damps towards that direction and the cannon fires
along the actual barrel axis, so a bot gunner hits what its turret points at. Bots claim a
vehicle when their objective is more than 80 m away, hide their infantry model while aboard,
and leave the seat when the hull is destroyed.

## Mods

`core/mods.js` fetches `mods/index.json`, then each listed pack. Maps and weapons are
normalised against documented defaults with clamped numeric ranges, colour parsing and id
collision checks, then registered into the live `MAPS` array and `WEAPONS` object through
`registerMap()` / `registerWeapon()`. The deploy screen re-renders its map list and loadout
selects once loading finishes. Validation errors never break the boot: they are collected,
logged once and counted in the UI. See `MODDING.md` for the schema.

## Capture and tickets

Each flag carries `progress` from −100 (Raven) to +100 (Eagle). Contesting soldiers push progress at 7 units per second per net man, and ownership flips at the extremes. Flag advantage drains enemy tickets over time; each death also costs a ticket. Hitting zero ends the match and hands the result to the end screen.

## Extending it

- New weapon: add an entry to `WEAPONS` in `src/game/weapons.js` and list it in `PRIMARY_CHOICES`, `SECONDARY_CHOICES` or `GEAR_CHOICES`.
- New map: append a definition to `MAPS` in `src/world/maps.js` with terrain, palette, flora, lighting and seven flags.
- New vehicle: add a builder and handling branch in `src/game/vehicles.js`.
- New game mode: extend `Match` with a mode branch in `start()` and `update()`.

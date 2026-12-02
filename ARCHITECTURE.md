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
              ├── world/scenery.js  flora, bases, flags (snapped to dry land)
        ├── world/nav.js      coarse A* navigation grid for bots
              ├── game/effects.js   bullets, impacts, explosions, smoke
              ├── game/cover.js     destructible cover pieces and their manager
              ├── game/vehicles.js  vehicles, crew seats and their manager
              ├── game/match.js     tickets, capture, spawning, waves
              ├── game/commander.js team battle plan: four squads per army
              ├── game/player.js    first-person controller, flight and parachute
              └── game/bots.js      AI soldiers, vehicle crews, pilots and captains
```

`Game.update(dt)` runs a fixed order every frame: player, commanders, bots, vehicles, effects, match rules, scenery animation, ammo bags and charges, audio listener, shadow focus, HUD. Rendering happens once at the end of the loop.

## Terrain

`Terrain` samples a 289 × 289 heightfield from layered value noise plus per-map modifiers (river carving, ridge rings, mesas, island falloff). Objective pads are flattened around each flag so bases and capture points are always buildable and never under water. Bilinear interpolation provides fast `height(x, z)` queries for movement, ballistics and AI line of sight.

## Ballistics

`Effects.bullet()` stores position, velocity, gravity, damage, team, owner and an optional explosion payload. Each frame the projectile is substepped in segments of at most 3.5 m, testing terrain height, soldier head and body spheres, vehicle spheres and the player capsule in that order. Bullets therefore have travel time and drop, and fast rounds cannot tunnel through targets.

## AI

Bots maintain a perception pass per update: candidate enemies are scored by distance, threat history, suppression and recency, filtered by a 155° field of view and a terrain line-of-sight trace, then a reaction timer gates acquisition. Contacts are remembered for several seconds, shouted to nearby allies, and pursued when they break line of sight. Firing leads the target, compensates for gravity drop and applies skill-scaled angular error with occasional headshots.

Movement is objective-driven with squad assignments, roles (assault, support, flank), strafing, range keeping, cover seeking, grenade throws when a target hides, and separation forces. `world/nav.js` builds a coarse 8 m A* grid at map start, pricing water at roughly 3.6× land, cliffs at 6.5× and map edges as impassable. Bots replan every few seconds, string-pull the route into a handful of waypoints, and only swim when a detour would cost more than the crossing. That is what stops a whole team from spending a match in a lake.

Swimming bots float at the waterline (`waterY − 0.62`), cannot fire, and ignore the slope limit while climbing a bank so they can always get out. Vehicle crews check for water between them and the objective, prefer boats for crossings, refuse to drive loaded vehicles into water, and dismount a pinned or parked vehicle instead of riding it forever.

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

Vehicles expose seats (`driver`, plus `gunner` on tanks and boats). A seat holds either the player or a
bot. Control is a small object — `throttle`, `steer`, `lift` — produced by the player input
mapper or by `Bot.vehicleDrive()`. Aiming is a direction vector: the player's camera, or a
bot's predicted target point. The turret damps towards that direction and the cannon fires
along the actual barrel axis, so a bot gunner hits what its turret points at. Bots claim a
vehicle when their objective is more than 80 m away, hide their infantry model while aboard,
and leave the seat when the hull is destroyed, the vehicle is parked at the objective, or it
has been stuck for a few seconds. A boat seats a driver and a gunner, floats on idle, bobs and
rolls while moving, and scrubs speed when it runs aground.

## Command, air and sea

`game/commander.js` runs one `Commander` per team. Every few seconds it re-plans four squad
slots as `attack`, `defend` or `regroup`, scores the flags worth taking from the squad centroid,
and marks threatened friendly flags for one squad to plug. `Match.objectiveFor()` asks the
commander first, so both armies execute the same kind of order; the generic lane logic is only a
fallback. Squadmates follow their lowest-index member and the leader holds position while
stragglers catch up, which keeps a push together instead of stringing it out.

`vehicles.js` also builds jets and capital ships. A jet has a take-off roll, a bank-to-turn
flight model (roll drives yaw), stall sink, ridge avoidance and a terrain crash check; `Game`
keeps it in a locked chase camera and `F` bails the player out under a parachute. Ships —
carrier 5200 hp, cruiser 3200, frigate 2200 — steer with bow probes into deep water, fire a
main gun and a secondary, and run `updateAA()` against aircraft. Both teams board ships and
jets through `VehicleManager.seedCrews()` and `maintainCrews()` so respawned hulls get a crew
without losing infantry that is already in contact.

## Oceans, ports and decks

`world/terrain.js` adds an ocean rim after the base heightfield: everything past a per-map
radius is pulled down to `oceanDepth` below `waterY`, and the island/atoll presets also drop
the outer shelf. `world/maps.js` publishes that as `ocean` and `oceanDepth` per map.
`Scenery.buildPorts()` marches seaward from each team base in a fan of headings, finds the
shoreline, and lays a quay, seawall, two piers, gantry cranes, warehouses, containers, fuel
tanks and a lighthouse. Quays and piers register rectangular platforms.

`Game.platformY(x, z)` is the single query used by the player, bots, planes and the spawn
system for walkable surfaces: static platform rects plus each capital ship's deck rect,
transformed into the hull's local frame so a turning carrier still carries its deck with it.
The player treats a platform more than 0.4 m above terrain as `onDeck`, which zeroes the slope
limit and disables wading, so walking the flight deck works like walking a floor.

`VehicleManager.addDeckJets()` parks four carried jets on the flight deck. A carried jet
follows the carrier rigidly (`followCarrier()`); occupying its driver seat calls
`releaseFromDeck()`, and `updatePlane()` then runs a short catapult roll that ends with
`airborne` and at least 58 m/s when the nose leaves the deck. `Game.carrierSpawn(team)` returns
a point near the stern for spawn selection and for `spawnPointFor()`, which sends part of each
wave onto the deck and seats those soldiers directly in a free jet.

## Flight and naval weapons

`updatePlane()` is an energy model: target speed is `52 + throttle * 78`, climbing bleeds
24 m/s per second of climb rate, speed is clamped to 26–178, bank angle drives yaw with turn
rate scaled by airspeed, and the velocity vector damps toward the nose over about a third of a
second. That lag is what produces drift in hard turns instead of rail-like flight. Bot pilots
run lead pursuit on the nearest hostile aircraft inside 950 m, break when a bandit is inside
220 m and off-nose, and hold a hard floor 26 m above the sea so they do not fly into it.

Weapon loadouts are per vehicle: tanks have a coaxial machine gun (`fireMG` on the secondary
turret), jets have a nose cannon plus six homing missiles (`fireMissile`, 2.8 s cooldown, lock
cone check, `Effects.rocket` with `homing`), helicopters fire rocket pod pairs, submarines fire
homing torpedoes from the bow tubes, and warships keep main, secondary, CIWS and AA. Capturing
a flag calls `VehicleManager.spawnForFlag()`: airfields deliver a jet, coastal flags a boat,
bases armour, anything else a jeep, capped at two vehicles within 70 m.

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
- New map: append a definition to `MAPS` in `src/world/maps.js` with terrain, palette, flora, lighting, `ocean`/`oceanDepth` and flags.
- New vehicle: add a builder and handling branch in `src/game/vehicles.js`, plus its entries in `weaponSlots()`, `stationAmmo()` and `fireStation()` so the player can select and feed each gun.
- New game mode: extend `Match` with a mode branch in `start()` and `update()`.

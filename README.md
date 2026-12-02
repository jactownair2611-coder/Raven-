# Ravenfield — Web Edition

A large-scale, single-player battlefield shooter that runs entirely in the browser. Two armies, seven capture points per map, forty-plus AI soldiers, drivable armour and close air support, built on three.js with no build step and no plugins.

**[Play it in your browser](https://jactownair2611-coder.github.io/Raven-/)** once GitHub Pages is enabled for this repo.

![Deploy screen](docs/screenshot-menu.jpg)
![Battlefield](docs/screenshot-game.jpg)
![Assault boat](docs/screenshot-boats.jpg)
![Jet over the valley](docs/screenshot-jet.jpg)
![Capital ship](docs/screenshot-naval.jpg)

## What this is

This is an original, from-scratch fan project inspired by Ravenfield: the same broad fantasy of a chaotic sandbox battle where you spawn into a big fight, grab a rifle, take flags and hop into a tank. Every line of code and every asset here is generated procedurally in the repo — there are no ripped models, textures, sounds or scripts from the Unity game. It is not a port and it is not a byte-for-byte reproduction; it is a web-native shooter built to feel like the same genre.

## Features

- **Seven capture points per map** with contested capture, ticket bleed and announcer callouts
- **Skinned soldiers** — every infantry unit is a skeleton-driven mesh with 16 bones, so gait, crouch, aim, lean and recoil animate the actual joints instead of rotating a block
- **Destructible cover** — sandbag walls, concrete barriers, crates, fuel drums and stone walls are built around objectives, block bullets and line of sight, and break apart under fire or explosions (drums cook off)
- **Bots that crew vehicles** — AI soldiers board tanks, jeeps, boats and helicopters, drive them to objectives, man the turret and bail out when the hull is destroyed or the ride is parked
- **Swimming and boats** — soldiers swim at the surface, dive with C, climb out onto steep banks, and use fast assault boats to cross water; bots do all of this too
- **Two commanders, four squads each** — every army runs the same battle plan: squads get attack, defend or regroup orders, pick their own objectives, hold the line when a flag is threatened, and wait for stragglers so pushes arrive together
- **Jets, carriers and submarines** — carrier air wings park four jets on the deck; walk aboard with F and a catapult shot throws you off the bow. Bot pilots fly strike sorties and air-to-air intercepts, cruisers and frigates work the naval guns, and submarines run submerged torpedo attacks. Bail out of a jet and a parachute opens
- **Naval ports and ocean maps** — every stock map is ringed by open sea. Each team gets a working port with quays, piers, cranes, warehouses and fuel farms, and the carrier, cruiser, frigate and submarine spawn in that harbour
- **Weapon stations** — every armed vehicle exposes selectable stations with their own ammo counts, shown as chips in the HUD with the active station highlighted
- **Weapon feel** — first rounds climb hardest and the pattern drifts in a burst-learnable spray, casings eject and bounce, hot barrels wisp, tracers ride every third round, and recoil scales with stance, sprinting and aiming
- **Vehicle weapon loads** — tanks carry a coaxial machine gun, jets have cannons plus six homing air-to-air missiles, helicopters fire rocket pods, submarines fire homing torpedoes, and warships mount main batteries, secondary guns, CIWS and AA
- **Checkpoint vehicle spawns** — capturing a flag delivers a vehicle to that checkpoint for the capturing team: armour at bases, boats at coastal flags, jets at airfields
- **Choose your spawn** — deploy from the front line or straight onto your carrier deck while the carrier is afloat
- **Navigation grid AI** — bots plan real A* routes around lakes, cliffs and steep ridges instead of grinding along a shoreline, so pushes reach objectives from any map layout
- **Vehicle chase camera** — riding a tank, jeep, boat or helicopter switches to a third-person camera that still looks wherever the mouse moves, and weapon slots stay usable in the seat
- **JSON mods** — maps and weapons are loadable from `mods/*.json` with a schema-checked loader; see [MODDING.md](MODDING.md)
- **Six built-in maps** — Woodland Valley, Dust Basin, Frostline, Island Assault, Coral Atoll and Highland Front (plus the Harbor Siege mod map). Each has its own terrain generator, palette, flora and lighting, a coastline of several hundred metres of ocean, and objectives snapped to dry, buildable ground
- **Five classes** (Assault, Support, Recon, Engineer, Breacher) and 20+ weapons with distinct ballistics, recoil, spread, penetration and reload timings
- **Ballistic simulation** — projectile travel time, gravity drop, tracer rounds, headshot multipliers and material-aware impact effects
- **Drivable vehicles** — main battle tanks with turret and cannon, armed jeeps and a flyable helicopter, each with armour, respawn timers and explosion damage
- **Squad AI** — bots use line-of-sight perception in a 155° cone, reaction times, target leading, bullet-drop compensation, suppression, burst control, strafing, crouching, cover seeking, grenade throws, contact memory, squad callouts, assault/support/flank roles, squad orders and objective selection
- **Full HUD** — compass, rotating minimap, ticket bar, killfeed, capture bar, damage direction indicators, hitmarkers, stance and stamina
- **Tactical map** (M) where you click to issue squad attack and defend orders
- **Procedural audio** — every gunshot, explosion, footstep and UI sound is synthesised at runtime with WebAudio; no audio files
- **Three game modes** — Conquest, Skirmish and Survival
- **Zero dependencies at runtime** — three.js is vendored, everything else is hand-written ES modules

## Controls

| Input | Action |
| --- | --- |
| WASD | Move |
| Shift | Sprint |
| Space | Jump |
| C / Z | Crouch / prone |
| Q / E | Lean left / right |
| Left mouse | Fire |
| Right mouse | Aim down sights |
| R | Reload |
| 1 / 2 / 3 | Primary / sidearm / gear (in a vehicle: weapon stations) |
| Mouse wheel | Cycle slots, or vehicle stations |
| G | Throw selected gear |
| V | Melee |
| F | Enter or exit vehicle |
| G (in a jet) | Drop a bomb |
| M | Tactical map |
| Tab | Scoreboard |
| Esc | Pause |

Swimming: hold Shift to sprint-swim, C to dive, Space to rise. In a vehicle the same mouse look applies, 1-3 or the wheel switch stations (tank cannon and coaxial MG, jet cannon, missiles and bombs, helicopter nose gun and rocket pods), right mouse pulls the second station, and F gets out. In a jet: W/S throttle, A/D roll, Space/Shift pitch, G bombs; F bails out with a parachute. If you die, the death screen has a Redeploy button.

## Running locally

The game is a static site, but ES modules and import maps need a real HTTP origin, so open it through a server rather than double-clicking the file.

```bash
# any static server works
python3 -m http.server 8080
# then open http://localhost:8080
```

or with Node:

```bash
npx serve .
```

## Project layout

```
index.html            entry point, import map for three.js
styles.css            HUD and menu styling
src/
  main.js             game orchestrator, loop, damage routing
  core/               math helpers, renderer/engine, input, procedural audio
  world/              map definitions, terrain generator, scenery and flags
  game/               weapons, soldiers, bots, player, vehicles, effects, match rules
  ui/                 HUD and menus
vendor/three.module.js  pinned three.js build
legacy/               the original single-file prototype kept for reference
```

More detail lives in [ARCHITECTURE.md](ARCHITECTURE.md).

## Roadmap

See [ROADMAP.md](ROADMAP.md). The short version: animation fidelity, destruction, more vehicles, mod support.

## Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first.

## Legal

Ravenfield is a game by Johan Hassel, built in Unity. This project is an unofficial tribute: it shares no code, art, audio or level data with it, and it is not affiliated with or endorsed by the original author. All content here is original or generated procedurally in this repository.

Licensed under the MIT License, see [LICENSE](LICENSE).

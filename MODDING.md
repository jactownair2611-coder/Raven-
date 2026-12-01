# Modding guide

Everything the mod loader touches lives in plain JSON under `mods/`. No build step, no
JavaScript, no bundler — drop a file in, list it in the manifest, reload the page.

```
mods/
  index.json                        manifest: which packs to load
  packs/
    harbor-siege.map.json           example map pack
    blackout-arms.weapons.json      example weapon pack
```

Water is optional on a custom map: set `terrain.water` above −30 and the game builds a water
plane, spawns assault boats on the nearest deep water, lets everyone swim, and prices the
water in the bot navigation grid. Any flag that lands in deep water is automatically moved to
the closest dry, gently sloped ground when the map loads, so a mod map can never strand its
objectives in a lake.

Opening `mods/index.json` fails gracefully: the game still boots with the four stock maps
and the vanilla arsenal, and the deployment panel shows `No mod packs loaded`.

## Manifest

`mods/index.json`:

```json
{
  "format": "raven-mods",
  "version": 1,
  "packs": ["packs/harbor-siege.map.json", "packs/blackout-arms.weapons.json"]
}
```

Paths are relative to `mods/`. Packs load in order; if one fails to parse or fails
validation, the loader logs the reason and continues with the rest.

## Map packs

```json
{
  "format": "raven-map",
  "version": 1,
  "name": "Harbor Siege",
  "maps": [
    {
      "id": "harbor",
      "name": "Harbor Siege",
      "subtitle": "A tight coastal dockyard at dusk.",
      "seed": 4412,
      "halfSize": 240,
      "terrain": { "hills": 12, "ridges": 52, "roughness": 0.95, "plateau": 0.35, "valley": 0.6, "water": -3 },
      "palette": { "low": "#5f6344", "mid": "#4a5136", "high": "#6d6a5c", "rock": "#6b665c", "sand": "#a9a086", "snow": "#e9eef2", "water": "#1c3a44" },
      "flora": { "trees": 180, "type": "pine", "rocks": 300, "bushes": 240, "grass": 0.25 },
      "sunElevation": 0.16, "sunAzimuth": 1.1, "sunColor": "#ffc98a", "sunIntensity": 2.2,
      "hemiSky": "#8fa8c8", "hemiGround": "#3a3a30", "hemiIntensity": 0.45, "exposure": 1.0,
      "skyTop": "#243b56", "skyHorizon": "#c98f6a", "skyGround": "#4a4436", "sunGlow": "#ffb066",
      "clouds": 0.4, "fogColor": "#8d7f74", "fogDensity": 0.0022,
      "flags": [
        { "name": "Eagle Pier", "x": 0, "z": 214 },
        { "name": "Dry Dock", "x": 0, "z": -6 },
        { "name": "Raven Pier", "x": 0, "z": -214 }
      ]
    }
  ]
}
```

### Fields

| Field | Range | Notes |
| --- | --- | --- |
| `id` | `a-z 0-9 _ -`, 2–32 chars | Unique. Duplicate ids are rejected. |
| `name` | ≤ 40 chars | Shown in the deployment list. |
| `subtitle` | ≤ 160 chars | One-line description. |
| `seed` | 0–1e9 | Terrain noise seed. Same seed = same ground. |
| `halfSize` | 120–600 | Half the map width in metres. Stock maps use 520–620. |
| `ocean` | 0–1.2 | Share of the map radius that becomes open sea past the coast. Optional, default 0. |
| `oceanDepth` | 10–120 | How far the sea floor drops below `terrain.water` past the coast. Optional. |
| `terrain.hills` | 0–60 | Broad rolling hills. |
| `terrain.ridges` | 0–180 | Sharp ridge amplitude. |
| `terrain.roughness` | 0.2–3 | Fine noise. |
| `terrain.plateau` | 0–1 | Flat-topped mesa bias. |
| `terrain.valley` | 0–2 | Valley carving strength. |
| `terrain.water` | -60–40 | Water height; above 0 floods low ground. |
| `palette.*` | hex | `low`, `mid`, `high`, `rock`, `sand`, `snow`, `water`. `#rrggbb` or `0xrrggbb`. |
| `flora.trees` / `rocks` / `bushes` | counts | Instanced props. |
| `flora.type` | `mixed pine palm desert dead none` | Tree silhouette set. |
| `flora.grass` | 0–3 | Grass density multiplier. |
| `sunElevation` | 0.05–1.5 | Radians above the horizon. |
| `sunAzimuth` | -7–7 | Sun heading. |
| `sunIntensity` | 0.2–6 | Directional light. |
| `hemiIntensity` | 0–2 | Ambient sky/ground bounce. |
| `exposure` | 0.4–2 | Tone mapping exposure. |
| `clouds` | 0–1 | Cloud coverage. |
| `fogDensity` | 0–0.01 | Exponential fog. |
| `flags` | 3–9 entries | First entry is Eagle base, last is Raven base, the rest are neutral capture points. |

Flags are clamped to `halfSize - 12` so objectives never sit off the map. A map needs at
least one capture point between the two bases; three flags total is the minimum.

Adding `"ocean"` and `"oceanDepth"` gives the map a coastline and water ring. A flag named with
`Airfield` draws jets when captured, a flag standing in water draws boats, the two base flags
get armour, and any map with ocean also gets a port at each team base where the carrier,
cruiser, frigate and submarine moor.

## Weapon packs

```json
{
  "format": "raven-weapons",
  "version": 1,
  "name": "Blackout Arms",
  "weapons": [
    {
      "id": "mk18",
      "name": "MK18 CQBR",
      "cat": "ar",
      "damage": 30, "rpm": 860, "mag": 30, "velocity": 830,
      "spread": 0.0038, "recoilV": 1.05, "recoilH": 0.36,
      "reload": 2.1, "zoom": 24, "len": 0.72, "mass": 3.1,
      "auto": true, "sight": "reddot", "sound": "rifle"
    }
  ]
}
```

| Field | Range | Notes |
| --- | --- | --- |
| `cat` | `ar smg lmg dmr shotgun pistol` | Decides which loadout slot the weapon can occupy. |
| `damage` | 1–400 | Per bullet. |
| `rpm` | 20–1600 | Rounds per minute. |
| `mag` | 1–200 | Magazine size. |
| `velocity` | 80–1400 | m/s, used for travel time and bot lead. |
| `spread` | 0–0.09 | Radians, hip fire. |
| `recoilV` / `recoilH` | 0–8 / 0–4 | Degrees per shot. |
| `reload` | 0.4–9 | Seconds. |
| `zoom` | 4–70 | ADS field of view. |
| `len` | 0.2–1.6 | First-person model length. |
| `mass` | 0.4–14 | Sway and walk-speed penalty. |
| `pellets` | 1–24 | Shotgun pellet count. |
| `auto` | boolean | Hold to fire. |
| `sight` | `iron scope reddot` | Sight model. |
| `sound` | `rifle lmg smg sniper shotgun pistol` | Gunshot sample. |

Gear items (`frag`, `smoke`, `c4`, `rpg`, `medkit`, `ammo`) are not moddable yet: their
behaviour is wired to specific ids in the player controller. A `cat: "gear"` entry is
rejected with a clear error instead of silently doing nothing.

## Validation and errors

Every pack is normalised before it reaches the game: numbers are clamped to the ranges
above, colours accept `#rrggbb` or `0xrrggbb`, unknown `flora.type` / `sight` / `sound`
values fall back to defaults, and ids are checked for collisions. Problems are collected
and printed once to the browser console when the game boots, and the count is shown next
to the deployment panel (`Mods: 1 map · 3 weapons · 2 issues`).

## Hosting

Packs are fetched with `fetch()` from `./mods/...`, so the game must be served over HTTP
— GitHub Pages works as-is. Opening `index.html` from the file system blocks the fetch and
the loader reports that the manifest is unavailable.

## Ideas for a first pack

- A night map: low `sunIntensity`, high `fogDensity`, dark palette, `flora.type: "dead"`.
- A close-quarters map: `halfSize: 140`, three flags in a line, `flora.trees: 40`.
- A marksman pack: slow `rpm`, high `velocity`, tiny `spread`, `sight: "scope"`.
- A bullet-hose SMG: `rpm: 1100`, `mag: 50`, high `spread`, low `damage`.

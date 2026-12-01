// Map definitions: terrain shape, palette, lighting and capture-point layout.
const F = (name, x, z) => ({ name, x, z });

export const MAPS = [
  {
    id: 'valley',
    name: 'Woodland Valley',
    subtitle: 'Temperate hills, dense pine and oak, a river running through the middle.',
    seed: 2317,
    halfSize: 520,
    terrain: { hills: 26, ridges: 95, roughness: 1.25, plateau: 0, valley: 1, water: -7.5, ocean: 0.68, oceanDepth: 58 },
    palette: { low: 0x50682f, mid: 0x3d5a24, high: 0x6a6a58, rock: 0x6f6a5e, sand: 0xb6a179, snow: 0xf2f5f8, water: 0x21404a },
    flora: { trees: 1500, type: 'mixed', rocks: 260, bushes: 900, grass: 1.0 },
    sunElevation: 0.62, sunAzimuth: 2.2, sunColor: 0xfff1d6, sunIntensity: 3.1,
    hemiSky: 0xbdd9ff, hemiGround: 0x4e5232, hemiIntensity: 0.5, exposure: 1.05,
    skyTop: 0x2c5f9e, skyHorizon: 0xc7d8e2, skyGround: 0x7b7f6a, sunGlow: 0xffe6b8,
    clouds: 0.55, fogColor: 0xc0d2dc, fogDensity: 0.00135,
    flags: [
      F('Eagle Base', -215, 255), F('North Ridge', -190, 150), F('Old Mill', 200, 150),
      F('Quarry', -195, 0), F('Depot', 190, -40), F('Radio Tower', -185, -150),
      F('Raven Base', 215, -255),
    ],
  },
  {
    id: 'basin',
    name: 'Dust Basin',
    subtitle: 'Sun-bleached desert, long sightlines, sandbag fortifications.',
    seed: 9901,
    halfSize: 520,
    terrain: { hills: 18, ridges: 78, roughness: 1.1, plateau: 1, valley: 0.3, water: -3.2, ocean: 0.70, oceanDepth: 52 },
    palette: { low: 0xc2a269, mid: 0xb08f56, high: 0x8d7048, rock: 0x9a7d59, sand: 0xd9c091, snow: 0xf5f2ea, water: 0x2f6d7a },
    flora: { trees: 80, type: 'desert', rocks: 420, bushes: 260, grass: 0.06 },
    sunElevation: 0.48, sunAzimuth: 0.9, sunColor: 0xffe8c4, sunIntensity: 3.6,
    hemiSky: 0xf0dcbc, hemiGround: 0x9c8458, hemiIntensity: 0.62, exposure: 1.0,
    skyTop: 0x3a6fb0, skyHorizon: 0xe8d3ad, skyGround: 0xb59a6f, sunGlow: 0xffd9a0,
    clouds: 0.22, fogColor: 0xdcc9a6, fogDensity: 0.0016,
    flags: [
      F('Eagle Base', 0, 270), F('Mesa Overlook', -150, 140), F('Pump Station', 145, 112),
      F('Dry Wells', 0, 6), F('Scrapyard', -138, -98), F('Sniper Ridge', 150, -150),
      F('Raven Base', 0, -270),
    ],
  },
  {
    id: 'frost',
    name: 'Frostline',
    subtitle: 'Snowbound pine forest above the treeline, low winter sun.',
    seed: 4412,
    halfSize: 520,
    terrain: { hills: 30, ridges: 110, roughness: 1.35, plateau: 0, valley: 0.8, water: -9, ocean: 0.68, oceanDepth: 58 },
    palette: { low: 0xdfe6ec, mid: 0xc9d5de, high: 0xa9b6c2, rock: 0x6f7880, sand: 0xb7ada0, snow: 0xf6f9fc, water: 0x4a6f80 },
    flora: { trees: 1200, type: 'snowpine', rocks: 300, bushes: 200, grass: 0.1 },
    sunElevation: 0.33, sunAzimuth: 1.9, sunColor: 0xffe9d0, sunIntensity: 2.6,
    hemiSky: 0xd9e8ff, hemiGround: 0x8d97a5, hemiIntensity: 0.75, exposure: 1.12,
    skyTop: 0x4a7ba8, skyHorizon: 0xd9e4ee, skyGround: 0x8f9ba6, sunGlow: 0xffe0bb,
    clouds: 0.7, fogColor: 0xd3e0ea, fogDensity: 0.0019,
    flags: [
      F('Eagle Base', -200, 250), F('Timber Camp', -185, 130), F('Frozen Ford', 205, 140),
      F('Summit Relay', -195, 10), F('Ski Lodge', 190, -50), F('Ice Cave', -175, -150),
      F('Raven Base', 205, -250),
    ],
  },
  {
    id: 'island',
    name: 'Island Assault',
    subtitle: 'Tropical archipelago, dense palms, beaches and a contested airfield.',
    seed: 7723,
    halfSize: 520,
    terrain: { hills: 21, ridges: 70, roughness: 1.15, plateau: 0, valley: 1.4, water: 0.6, ocean: 0.62, oceanDepth: 46 },
    palette: { low: 0xd8c795, mid: 0x4a6b28, high: 0x3c5a22, rock: 0x7b7266, sand: 0xe3d3a4, snow: 0xffffff, water: 0x1d6b7d },
    flora: { trees: 900, type: 'palm', rocks: 200, bushes: 1200, grass: 1.2 },
    sunElevation: 0.75, sunAzimuth: 2.6, sunColor: 0xfff6e2, sunIntensity: 3.4,
    hemiSky: 0xb8e0ff, hemiGround: 0x557a3a, hemiIntensity: 0.6, exposure: 1.02,
    skyTop: 0x1f6fa8, skyHorizon: 0xbfe0e8, skyGround: 0x6f9a8a, sunGlow: 0xfff2cf,
    clouds: 0.5, fogColor: 0xc2dfe4, fogDensity: 0.0012,
    flags: [
      F('Eagle Beachhead', 0, 236), F('Coconut Grove', -132, 142), F('Airfield', 142, 96),
      F('Harbor', 0, 2), F('Jungle Ruins', -140, -86), F('Radar Hill', 128, -146),
      F('Raven Beachhead', 0, -236),
    ],
  },

  {
    id: 'atoll',
    name: 'Coral Atoll',
    subtitle: 'A wide lagoon ringed by reef, ports at both ends and airstrips on the sand.',
    seed: 6131,
    halfSize: 620,
    terrain: { hills: 16, ridges: 54, roughness: 1.0, plateau: 0, valley: 1.6, water: 0.8, ocean: 0.56, oceanDepth: 44 },
    palette: { low: 0xe0d3a6, mid: 0x4c7030, high: 0x3d5c26, rock: 0x7f7768, sand: 0xecddaa, snow: 0xffffff, water: 0x1b7f95 },
    flora: { trees: 820, type: 'palm', rocks: 210, bushes: 1100, grass: 1.15 },
    sunElevation: 0.78, sunAzimuth: 2.9, sunColor: 0xfff8e6, sunIntensity: 3.5,
    hemiSky: 0xaee2ff, hemiGround: 0x5b7f45, hemiIntensity: 0.66, exposure: 1.02,
    skyTop: 0x1a6ea6, skyHorizon: 0xc6e6ea, skyGround: 0x74a396, sunGlow: 0xfff4d4,
    clouds: 0.42, fogColor: 0xc9e4e8, fogDensity: 0.00105,
    flags: [
      F('Eagle Port', -255, 262), F('Reef Battery', -210, 150), F('Sandbar Strip', -30, 240),
      F('Lagoon Airfield', 120, 90), F('Coral Depot', -110, -80), F('Palm Ridge', 210, -180),
      F('Raven Port', 262, -255),
    ],
  },
  {
    id: 'highland',
    name: 'Highland Front',
    subtitle: 'A large coastal theatre: mountain passes, farmland, two ports and an airbase.',
    seed: 3308,
    halfSize: 620,
    terrain: { hills: 32, ridges: 118, roughness: 1.4, plateau: 0, valley: 0.9, water: -6, ocean: 0.66, oceanDepth: 60 },
    palette: { low: 0x5d7038, mid: 0x455a29, high: 0x6f6b55, rock: 0x726c60, sand: 0xb8a67c, snow: 0xf0f4f7, water: 0x244854 },
    flora: { trees: 1900, type: 'mixed', rocks: 340, bushes: 1000, grass: 1.0 },
    sunElevation: 0.55, sunAzimuth: 2.1, sunColor: 0xffeed3, sunIntensity: 3.0,
    hemiSky: 0xc2dcff, hemiGround: 0x505733, hemiIntensity: 0.52, exposure: 1.05,
    skyTop: 0x2b5f9c, skyHorizon: 0xc9dae4, skyGround: 0x7d8168, sunGlow: 0xffe8bd,
    clouds: 0.6, fogColor: 0xc4d5de, fogDensity: 0.00125,
    flags: [
      F('Eagle Base', -272, 244), F('North Airfield', -215, 300), F('Hilltop Farm', -120, 190),
      F('Bridgehead', -330, 40), F('Rail Yard', 60, 60), F('South Airfield', 300, 210),
      F('Refinery', 140, -170), F('Coast Battery', -160, -262),
      F('Raven Base', 244, -272),
    ],
  },
];

// Mod hook: register a runtime map definition (see MODDING.md).
export function registerMap(map) {
  if (!map || typeof map.id !== 'string' || MAPS.some((m) => m.id === map.id)) return false;
  MAPS.push(map);
  return true;
}

export function getMap(id) {
  return MAPS.find((m) => m.id === id) || MAPS[0];
}

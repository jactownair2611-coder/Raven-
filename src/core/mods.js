// JSON mod loader. Reads mods/index.json, then every pack it lists, validates
// the contents and registers maps / weapons into the live game registries.
// Everything is plain JSON so packs can be written without touching the code.

import { registerMap, MAPS } from '../world/maps.js';
import { registerWeapon, weaponDefaults, WEAPONS } from '../game/weapons.js';

const INDEX_URL = './mods/index.json';

const MAP_DEFAULTS = {
  subtitle: 'Community map.',
  seed: 1234,
  halfSize: 300,
  terrain: { hills: 20, ridges: 80, roughness: 1.1, plateau: 0, valley: 1, water: -6 },
  palette: {
    low: 0x50682f, mid: 0x3d5a24, high: 0x6a6a58, rock: 0x6f6a5e,
    sand: 0xb6a179, snow: 0xf2f5f8, water: 0x21404a,
  },
  flora: { trees: 900, type: 'mixed', rocks: 200, bushes: 600, grass: 1 },
  sunElevation: 0.6, sunAzimuth: 2.2, sunColor: 0xfff1d6, sunIntensity: 3.1,
  hemiSky: 0xbdd9ff, hemiGround: 0x4e5232, hemiIntensity: 0.5, exposure: 1.05,
  skyTop: 0x2c5f9e, skyHorizon: 0xc7d8e2, skyGround: 0x7b7f6a, sunGlow: 0xffe6b8,
  clouds: 0.5, fogColor: 0xc0d2dc, fogDensity: 0.0014,
};

const WEAPON_CATS = ['ar', 'smg', 'lmg', 'dmr', 'shotgun', 'pistol'];
const FLORA_TYPES = ['mixed', 'pine', 'palm', 'desert', 'dead', 'none'];

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const num = (v, fallback, min, max) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
};
const color = (v, fallback) => {
  if (typeof v === 'number') return v;
  if (typeof v === 'string') {
    const hex = parseInt(v.replace(/^#/, '').replace(/^0x/, ''), 16);
    if (Number.isFinite(hex)) return hex;
  }
  return fallback;
};
const merge = (base, patch) => {
  const out = { ...base };
  for (const [k, v] of Object.entries(patch || {})) {
    out[k] = isObj(v) && isObj(base[k]) ? merge(base[k], v) : v;
  }
  return out;
};

function normalizeMap(raw, packName, index, errors) {
  const where = `${packName} map #${index + 1}`;
  if (!isObj(raw)) { errors.push(`${where}: not an object`); return null; }
  const id = String(raw.id || '').trim();
  if (!/^[a-z0-9_-]{2,32}$/.test(id)) { errors.push(`${where}: bad id "${raw.id}"`); return null; }
  if (MAPS.some((m) => m.id === id)) { errors.push(`${where}: id "${id}" already exists`); return null; }

  const flags = Array.isArray(raw.flags) ? raw.flags : [];
  if (flags.length < 3) { errors.push(`${where}: needs at least 3 flags`); return null; }
  if (flags.length > 9) { errors.push(`${where}: at most 9 flags`); return null; }

  const half = num(raw.halfSize, MAP_DEFAULTS.halfSize, 120, 600);
  const spec = merge(MAP_DEFAULTS, raw);
  spec.id = id;
  spec.name = String(raw.name || id).slice(0, 40);
  spec.subtitle = String(spec.subtitle).slice(0, 160);
  spec.halfSize = half;
  spec.seed = num(raw.seed, MAP_DEFAULTS.seed, 0, 1e9);

  spec.terrain = {
    hills: num(spec.terrain.hills, 20, 0, 60),
    ridges: num(spec.terrain.ridges, 80, 0, 180),
    roughness: num(spec.terrain.roughness, 1.1, 0.2, 3),
    plateau: num(spec.terrain.plateau, 0, 0, 1),
    valley: num(spec.terrain.valley, 1, 0, 2),
    water: num(spec.terrain.water, -6, -60, 40),
  };
  for (const key of Object.keys(MAP_DEFAULTS.palette)) {
    spec.palette[key] = color(spec.palette[key], MAP_DEFAULTS.palette[key]);
  }
  spec.flora = {
    trees: num(spec.flora.trees, 700, 0, 4000),
    type: FLORA_TYPES.includes(spec.flora.type) ? spec.flora.type : 'mixed',
    rocks: num(spec.flora.rocks, 150, 0, 1200),
    bushes: num(spec.flora.bushes, 400, 0, 3000),
    grass: num(spec.flora.grass, 1, 0, 3),
  };
  spec.sunElevation = num(spec.sunElevation, 0.6, 0.05, 1.5);
  spec.sunAzimuth = num(spec.sunAzimuth, 2.2, -7, 7);
  spec.sunColor = color(spec.sunColor, MAP_DEFAULTS.sunColor);
  spec.sunIntensity = num(spec.sunIntensity, 3, 0.2, 6);
  spec.hemiSky = color(spec.hemiSky, MAP_DEFAULTS.hemiSky);
  spec.hemiGround = color(spec.hemiGround, MAP_DEFAULTS.hemiGround);
  spec.hemiIntensity = num(spec.hemiIntensity, 0.5, 0, 2);
  spec.exposure = num(spec.exposure, 1.05, 0.4, 2);
  spec.skyTop = color(spec.skyTop, MAP_DEFAULTS.skyTop);
  spec.skyHorizon = color(spec.skyHorizon, MAP_DEFAULTS.skyHorizon);
  spec.skyGround = color(spec.skyGround, MAP_DEFAULTS.skyGround);
  spec.sunGlow = color(spec.sunGlow, MAP_DEFAULTS.sunGlow);
  spec.clouds = num(spec.clouds, 0.5, 0, 1);
  spec.fogColor = color(spec.fogColor, MAP_DEFAULTS.fogColor);
  spec.fogDensity = num(spec.fogDensity, 0.0014, 0, 0.01);

  const limit = half - 12;
  spec.flags = flags.map((f, i) => ({
    name: String((isObj(f) && f.name) || `Objective ${i + 1}`).slice(0, 32),
    x: num(isObj(f) ? f.x : 0, 0, -limit, limit),
    z: num(isObj(f) ? f.z : 0, 0, -limit, limit),
  }));

  return spec;
}

function normalizeWeapon(raw, packName, index, errors) {
  const where = `${packName} weapon #${index + 1}`;
  if (!isObj(raw)) { errors.push(`${where}: not an object`); return null; }
  const id = String(raw.id || '').trim();
  if (!/^[a-z0-9_-]{2,32}$/.test(id)) { errors.push(`${where}: bad id "${raw.id}"`); return null; }
  if (WEAPONS[id]) { errors.push(`${where}: id "${id}" already exists`); return null; }
  const cat = String(raw.cat || 'ar');
  if (cat === 'gear') { errors.push(`${where}: gear mods are not supported yet`); return null; }
  if (!WEAPON_CATS.includes(cat)) { errors.push(`${where}: unknown category "${raw.cat}"`); return null; }

  const def = weaponDefaults({
    ...raw,
    id,
    cat,
    name: String(raw.name || id).slice(0, 28),
    damage: num(raw.damage, 30, 1, 400),
    rpm: num(raw.rpm, 600, 20, 1600),
    mag: Math.round(num(raw.mag, 30, 1, 200)),
    velocity: num(raw.velocity, 800, 80, 1400),
    spread: num(raw.spread, 0.0035, 0, 0.09),
    recoilV: num(raw.recoilV, 1.4, 0, 8),
    recoilH: num(raw.recoilH, 0.45, 0, 4),
    reload: num(raw.reload, 2.4, 0.4, 9),
    zoom: num(raw.zoom, 22, 4, 70),
    len: num(raw.len, 0.85, 0.2, 1.6),
    mass: num(raw.mass, 3.2, 0.4, 14),
    pellets: Math.round(num(raw.pellets, 1, 1, 24)),
    auto: raw.auto !== false,
    sight: ['iron', 'scope', 'reddot'].includes(raw.sight) ? raw.sight : 'iron',
    sound: ['rifle', 'lmg', 'smg', 'sniper', 'shotgun', 'pistol'].includes(raw.sound) ? raw.sound : 'rifle',
  });
  return def;
}

async function fetchJson(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// Load and register every pack listed in mods/index.json.
export async function loadMods() {
  const result = { packs: [], maps: [], weapons: [], errors: [] };
  let index;
  try {
    index = await fetchJson(INDEX_URL);
  } catch (e) {
    result.errors.push(`mods/index.json unavailable (${e.message})`);
    return result;
  }

  const packs = Array.isArray(index?.packs) ? index.packs : [];
  for (const entry of packs) {
    const file = String(entry);
    try {
      const pack = await fetchJson(`./mods/${file}`);
      const packName = pack.name || file;
      if (pack.format === 'raven-map') {
        (Array.isArray(pack.maps) ? pack.maps : []).forEach((raw, i) => {
          const map = normalizeMap(raw, packName, i, result.errors);
          if (map && registerMap(map)) result.maps.push(map.id);
        });
      } else if (pack.format === 'raven-weapons') {
        (Array.isArray(pack.weapons) ? pack.weapons : []).forEach((raw, i) => {
          const w = normalizeWeapon(raw, packName, i, result.errors);
          if (w && registerWeapon(w)) result.weapons.push(w.id);
        });
      } else {
        result.errors.push(`${file}: unknown format "${pack.format}"`);
        continue;
      }
      result.packs.push(packName);
    } catch (e) {
      result.errors.push(`${file}: ${e.message}`);
    }
  }
  return result;
}

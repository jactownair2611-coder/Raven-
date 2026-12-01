import * as THREE from 'three';

// Data-driven arsenal. Velocity in m/s, spread in radians, recoil in degrees.
const base = (o) => ({
  auto: true, pellets: 1, spread: 0.0035, recoilV: 1.4, recoilH: 0.45,
  adsSpread: 0.25, reload: 2.4, reserveMult: 4, sound: 'rifle', sight: 'iron',
  ...o,
});

export const WEAPONS = {
  m4: base({ id: 'm4', name: 'M4A1', cat: 'ar', damage: 33, rpm: 800, mag: 30, velocity: 880, spread: 0.0032, recoilV: 1.15, recoilH: 0.4, reload: 2.2, zoom: 22, len: 0.86, mass: 3.4 }),
  ak12: base({ id: 'ak12', name: 'AK-12', cat: 'ar', damage: 39, rpm: 650, mag: 30, velocity: 870, spread: 0.0036, recoilV: 1.6, recoilH: 0.55, reload: 2.5, zoom: 22, len: 0.9, mass: 3.8 }),
  scar: base({ id: 'scar', name: 'SCAR-H', cat: 'ar', damage: 46, rpm: 600, mag: 20, velocity: 790, spread: 0.003, recoilV: 1.9, recoilH: 0.6, reload: 2.7, zoom: 20, len: 0.92, mass: 4.2 }),
  hk416: base({ id: 'hk416', name: 'HK416', cat: 'ar', damage: 32, rpm: 780, mag: 30, velocity: 890, spread: 0.0028, recoilV: 1.1, recoilH: 0.38, reload: 2.15, zoom: 23, len: 0.84, mass: 3.5 }),
  mp5: base({ id: 'mp5', name: 'MP5A5', cat: 'smg', damage: 26, rpm: 800, mag: 30, velocity: 400, spread: 0.005, recoilV: 0.8, recoilH: 0.35, reload: 2.0, zoom: 26, len: 0.66, mass: 2.9 }),
  mp7: base({ id: 'mp7', name: 'MP7A2', cat: 'smg', damage: 22, rpm: 950, mag: 40, velocity: 440, spread: 0.0052, recoilV: 0.72, recoilH: 0.32, reload: 1.9, zoom: 27, len: 0.6, mass: 2.4 }),
  p90: base({ id: 'p90', name: 'P90', cat: 'smg', damage: 21, rpm: 900, mag: 50, velocity: 570, spread: 0.0048, recoilV: 0.7, recoilH: 0.3, reload: 2.3, zoom: 26, len: 0.62, mass: 3.0 }),
  m60: base({ id: 'm60', name: 'M60E4', cat: 'lmg', damage: 44, rpm: 550, mag: 100, velocity: 850, spread: 0.0045, recoilV: 2.0, recoilH: 0.7, reload: 5.2, zoom: 20, len: 1.08, mass: 6.4 }),
  svd: base({ id: 'svd', name: 'SVD', cat: 'dmr', damage: 62, rpm: 90, auto: false, mag: 10, velocity: 830, spread: 0.0012, recoilV: 2.6, recoilH: 0.5, reload: 2.9, zoom: 10, sight: 'scope', len: 1.02, mass: 4.6 }),
  m82: base({ id: 'm82', name: 'M82A1 .50', cat: 'dmr', damage: 190, rpm: 45, auto: false, mag: 10, velocity: 850, spread: 0.0008, recoilV: 5.2, recoilH: 0.9, reload: 3.6, zoom: 8, sight: 'scope', len: 1.28, mass: 8.2 }),
  aa12: base({ id: 'aa12', name: 'AA-12', cat: 'shotgun', damage: 17, rpm: 300, mag: 8, velocity: 400, pellets: 8, spread: 0.028, recoilV: 2.2, recoilH: 0.7, reload: 3.4, zoom: 24, len: 0.78, mass: 5.2 }),
  r870: base({ id: 'r870', name: 'M870', cat: 'shotgun', damage: 19, rpm: 75, auto: false, mag: 6, velocity: 400, pellets: 9, spread: 0.03, recoilV: 3.4, recoilH: 1.0, reload: 2.6, zoom: 24, len: 0.98, mass: 3.6 }),

  glock: base({ id: 'glock', name: 'Glock 17', cat: 'pistol', damage: 27, rpm: 420, mag: 17, velocity: 375, spread: 0.006, recoilV: 1.0, recoilH: 0.4, reload: 1.7, zoom: 28, len: 0.34, mass: 0.9, sound: 'pistol' }),
  m1911: base({ id: 'm1911', name: 'M1911A1', cat: 'pistol', damage: 36, rpm: 360, auto: false, mag: 7, velocity: 260, spread: 0.0065, recoilV: 1.3, recoilH: 0.5, reload: 1.9, zoom: 28, len: 0.32, mass: 1.1, sound: 'pistol' }),
  deagle: base({ id: 'deagle', name: 'Desert Eagle', cat: 'pistol', damage: 58, rpm: 200, auto: false, mag: 7, velocity: 470, spread: 0.007, recoilV: 2.6, recoilH: 0.7, reload: 2.1, zoom: 26, len: 0.38, mass: 1.8, sound: 'pistol' }),

  frag: { id: 'frag', name: 'M67 Frag', cat: 'gear', gear: true, damage: 150, radius: 11, fuse: 3.2, count: 2 },
  smoke: { id: 'smoke', name: 'Smoke', cat: 'gear', gear: true, damage: 0, radius: 9, fuse: 1.6, count: 2 },
  rpg: { id: 'rpg', name: 'RPG-7', cat: 'gear', gear: true, damage: 220, radius: 8, count: 2, velocity: 120 },
  medkit: { id: 'medkit', name: 'Medkit', cat: 'gear', gear: true, heal: 70, count: 2 },
  ammo: { id: 'ammo', name: 'Ammo Bag', cat: 'gear', gear: true, count: 2 },
  c4: { id: 'c4', name: 'C4 Charge', cat: 'gear', gear: true, damage: 300, radius: 14, count: 2 },
};

export const CLASSES = {
  assault: {
    name: 'Assault', blurb: 'Balanced rifleman with frag grenades.',
    primary: 'm4', secondary: 'glock', gear: 'frag', icon: '▲',
  },
  support: {
    name: 'Support', blurb: 'Heavy automatic fire and an ammo bag for the squad.',
    primary: 'm60', secondary: 'm1911', gear: 'ammo', icon: '▮',
  },
  recon: {
    name: 'Recon', blurb: 'Long-range marksman with a scoped rifle.',
    primary: 'svd', secondary: 'glock', gear: 'smoke', icon: '◈',
  },
  engineer: {
    name: 'Engineer', blurb: 'Anti-vehicle rockets and demolition charges.',
    primary: 'hk416', secondary: 'm1911', gear: 'rpg', icon: '⌁',
  },
  breacher: {
    name: 'Breacher', blurb: 'Close-quarters shotgun and smoke.',
    primary: 'aa12', secondary: 'deagle', gear: 'smoke', icon: '✳',
  },
};

export const PRIMARY_CHOICES = Object.values(WEAPONS).filter((w) => ['ar', 'smg', 'lmg', 'dmr', 'shotgun'].includes(w.cat));
export const SECONDARY_CHOICES = Object.values(WEAPONS).filter((w) => w.cat === 'pistol');
export const GEAR_CHOICES = [WEAPONS.frag, WEAPONS.smoke, WEAPONS.rpg, WEAPONS.c4, WEAPONS.medkit, WEAPONS.ammo];

// Mod hook: register a data-driven weapon at runtime (see MODDING.md).
export function registerWeapon(def) {
  if (!def || typeof def.id !== 'string' || WEAPONS[def.id]) return false;
  WEAPONS[def.id] = def;
  if (['ar', 'smg', 'lmg', 'dmr', 'shotgun'].includes(def.cat)) PRIMARY_CHOICES.push(def);
  else if (def.cat === 'pistol') SECONDARY_CHOICES.push(def);
  else if (def.cat === 'gear') GEAR_CHOICES.push(def);
  return true;
}

export function weaponDefaults(extra = {}) {
  return base({ ...extra });
}

// ---------- procedural view models ----------
const GUN_MAT = {};
const gm = (color, rough = 0.55, metal = 0.55) => {
  const k = `${color}_${rough}_${metal}`;
  if (!GUN_MAT[k]) GUN_MAT[k] = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  return GUN_MAT[k];
};

function part(group, w, h, d, color, x, y, z, rough = 0.55, metal = 0.55, rot = null) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), gm(color, rough, metal));
  m.position.set(x, y, z);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  group.add(m);
  return m;
}

export function buildViewModel(def) {
  const g = new THREE.Group();
  const L = def.len || 0.8;
  const dark = 0x1b1d20, body = 0x2e3236, tan = 0x6b6248, wood = 0x5a3d22;

  if (def.cat === 'pistol') {
    part(g, 0.055, 0.075, 0.22, body, 0, 0, -0.06, 0.45, 0.6);
    part(g, 0.045, 0.035, 0.2, dark, 0, 0.048, -0.06, 0.5, 0.5);
    part(g, 0.05, 0.145, 0.06, dark, 0, -0.09, 0.035, 0.65, 0.25, [0.22, 0, 0]);
    part(g, 0.02, 0.02, 0.05, 0xcccccc, 0, 0.066, -0.15, 0.3, 0.8);
    part(g, 0.03, 0.02, 0.03, 0xcccccc, 0, 0.066, 0.02, 0.3, 0.8);
  } else if (def.cat === 'shotgun') {
    part(g, 0.07, 0.1, 0.5, body, 0, 0, -0.2, 0.45, 0.6);
    part(g, 0.045, 0.045, 0.62, dark, 0, 0.035, -0.5, 0.5, 0.7);
    part(g, 0.06, 0.06, 0.3, tan, 0, -0.02, -0.34, 0.8, 0.1);
    part(g, 0.07, 0.1, 0.22, wood, 0, -0.02, 0.18, 0.8, 0.05);
    part(g, 0.05, 0.13, 0.06, dark, 0, -0.1, 0.02, 0.6, 0.2, [0.2, 0, 0]);
    part(g, 0.02, 0.02, 0.04, 0xdddddd, 0, 0.075, -0.72, 0.3, 0.8);
  } else if (def.cat === 'lmg') {
    part(g, 0.085, 0.11, 0.62, body, 0, 0, -0.16, 0.5, 0.5);
    part(g, 0.05, 0.05, 0.62, dark, 0, 0.04, -0.62, 0.55, 0.6);
    part(g, 0.09, 0.15, 0.14, dark, 0, -0.11, -0.06, 0.6, 0.3);
    part(g, 0.075, 0.1, 0.3, wood, 0, -0.01, 0.28, 0.8, 0.05);
    part(g, 0.045, 0.2, 0.12, tan, 0, -0.16, -0.3, 0.6, 0.1);
    part(g, 0.04, 0.06, 0.02, 0xcccccc, 0, 0.085, -0.2, 0.3, 0.8);
    [-0.05, 0.05].forEach((x) => part(g, 0.02, 0.16, 0.02, dark, x, -0.19, -0.42, 0.6, 0.4));
  } else if (def.cat === 'dmr') {
    part(g, 0.07, 0.1, 0.66, def.id === 'm82' ? tan : body, 0, 0, -0.16, 0.5, 0.4);
    part(g, 0.05, 0.05, 0.72, dark, 0, 0.035, -0.66, 0.55, 0.6);
    part(g, 0.075, 0.12, 0.26, def.id === 'm82' ? tan : wood, 0, -0.03, 0.3, 0.75, 0.08);
    part(g, 0.05, 0.16, 0.1, dark, 0, -0.13, -0.02, 0.6, 0.3);
    // Scope.
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.34, 14), gm(0x141618, 0.45, 0.6));
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, 0.105, -0.2);
    g.add(tube);
    part(g, 0.06, 0.06, 0.02, 0x0a0c0e, 0, 0.105, -0.38, 0.4, 0.5);
    part(g, 0.02, 0.07, 0.02, dark, -0.04, 0.08, -0.02, 0.6, 0.4);
    part(g, 0.02, 0.07, 0.02, dark, 0.04, 0.08, -0.02, 0.6, 0.4);
  } else if (def.cat === 'smg') {
    part(g, 0.06, 0.09, 0.34, body, 0, 0, -0.1, 0.45, 0.55);
    part(g, 0.04, 0.04, 0.24, dark, 0, 0.03, -0.38, 0.5, 0.6);
    part(g, 0.04, 0.19, 0.08, dark, 0, -0.13, -0.06, 0.6, 0.3);
    part(g, 0.05, 0.12, 0.05, dark, 0, -0.09, 0.06, 0.6, 0.2, [0.2, 0, 0]);
    part(g, 0.05, 0.06, 0.16, dark, 0, 0.01, 0.16, 0.6, 0.4);
    part(g, 0.02, 0.02, 0.03, 0xdddddd, 0, 0.065, -0.44, 0.3, 0.8);
    part(g, 0.02, 0.02, 0.03, 0xdddddd, 0, 0.065, 0.02, 0.3, 0.8);
  } else {
    // Assault rifles.
    const tanGun = def.id === 'scar' || def.id === 'ak12';
    part(g, 0.065, 0.095, 0.4, tanGun ? tan : body, 0, 0, -0.12, 0.45, 0.5);
    part(g, 0.055, 0.07, 0.4, tanGun ? tan : body, 0, 0.005, -0.44, 0.5, 0.45);
    part(g, 0.032, 0.032, 0.34, dark, 0, 0.035, -0.7, 0.5, 0.7);
    part(g, 0.055, 0.055, 0.06, 0x0d0f11, 0, 0.035, -0.86, 0.4, 0.6);
    part(g, 0.05, 0.17, 0.085, dark, 0, -0.13, -0.16, 0.6, 0.25, [0.06, 0, 0]);
    part(g, 0.05, 0.12, 0.055, dark, 0, -0.1, 0.06, 0.6, 0.2, [0.2, 0, 0]);
    part(g, 0.06, 0.075, 0.24, tanGun ? tan : body, 0, -0.01, 0.22, 0.55, 0.3);
    part(g, 0.02, 0.02, 0.03, 0xdddddd, 0, 0.062, -0.78, 0.3, 0.8);
    part(g, 0.03, 0.05, 0.02, 0x0a0a0a, 0, 0.05, 0.04, 0.4, 0.6);
    part(g, 0.02, 0.02, 0.06, 0x333333, 0, 0.075, -0.44, 0.5, 0.5);
    const rail = part(g, 0.035, 0.025, 0.26, 0x15171a, 0, 0.062, -0.42, 0.5, 0.5);
    rail.castShadow = false;
  }

  // Hands and sleeves.
  const glove = 0x2b2f2a;
  part(g, 0.075, 0.075, 0.085, glove, 0.012, -0.115, 0.05, 0.85, 0.05, [0.2, 0.1, 0]);
  part(g, 0.07, 0.07, 0.09, glove, -0.02, -0.09, -0.3, 0.85, 0.05, [0.1, -0.1, 0]);
  part(g, 0.1, 0.1, 0.16, 0x4a4f3d, 0.02, -0.16, 0.14, 0.95, 0, [0.35, 0, 0]);
  part(g, 0.1, 0.1, 0.18, 0x4a4f3d, -0.03, -0.14, -0.36, 0.95, 0, [0.15, 0, 0]);

  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  g.userData.muzzle = new THREE.Vector3(0, 0.035, -(L + 0.08));
  g.userData.sightHeight = def.sight === 'scope' ? 0.105 : 0.062;
  g.userData.adsZ = def.cat === 'pistol' ? -0.28 : def.sight === 'scope' ? -0.2 : -0.34;
  return g;
}

// Simplified rifle for AI soldiers to hold.
export function buildSoldierRifle(def) {
  const g = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x24272a, roughness: 0.6, metalness: 0.4 });
  const body = new THREE.MeshStandardMaterial({ color: 0x33373a, roughness: 0.7, metalness: 0.25 });
  const mk = (w, h, d, x, y, z, m) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    g.add(mesh);
  };
  mk(0.05, 0.09, 0.44, 0, 0, -0.1, body);
  mk(0.028, 0.028, 0.36, 0, 0.02, -0.46, dark);
  mk(0.045, 0.16, 0.07, 0, -0.1, -0.06, dark);
  mk(0.05, 0.08, 0.2, 0, -0.005, 0.2, body);
  mk(0.02, 0.02, 0.03, 0, 0.055, -0.5, dark);
  return g;
}

// Small silhouettes used in the HUD / deploy screen.
export function weaponIcon(def, w = 96, h = 32) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.fillStyle = 'rgba(0,0,0,0)';
  x.fillRect(0, 0, w, h);
  x.fillStyle = '#c7d3dd';
  const L = def.len || 0.8;
  const scale = (w * 0.82) / 1.3;
  const cx = w / 2 - (L * 0.3) * scale, cy = h / 2;
  const bar = (bw, bh, ox, oy) => x.fillRect(cx + ox * scale - (bw * scale) / 2, cy + oy * scale - (bh * scale) / 2, bw * scale, bh * scale);
  if (def.cat === 'pistol') {
    bar(0.22, 0.07, 0, 0); bar(0.06, 0.13, 0.03, 0.08);
  } else {
    bar(L * 0.95, 0.075, 0, 0);
    bar(0.07, 0.18, -0.12, 0.1);
    bar(0.1, 0.13, 0.12, 0.09);
    bar(0.16, 0.1, 0.26, 0.02);
    if (def.sight === 'scope') bar(0.24, 0.055, -0.12, -0.075);
  }
  return c.toDataURL();
}

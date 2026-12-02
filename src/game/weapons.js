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
  const dark = 0x17191c, steel = 0x3a3f44, poly = 0x26292c, tan = 0x8a7c5b, wood = 0x6a4526;
  const brass = 0xb08a3e;

  const box = (w, h, d, color, x, y, z, rough = 0.55, metal = 0.5, rot = null) =>
    part(g, w, h, d, color, x, y, z, rough, metal, rot);
  // Barrel sections are cylinders so muzzles and gas blocks read as round.
  const tube = (r, len, color, x, y, z, rough = 0.4, metal = 0.75, seg = 12) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), gm(color, rough, metal));
    m.rotation.x = Math.PI / 2;
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  const rail = (len, y, z, color = 0x121417) => {
    box(0.042, 0.014, len, color, 0, y, z, 0.45, 0.65);
    const n = Math.max(3, Math.round(len / 0.045));
    for (let i = 0; i < n; i++) {
      box(0.05, 0.008, 0.012, color, 0, y + 0.012, z + len / 2 - 0.02 - i * (len / n), 0.5, 0.6);
    }
  };
  const irons = (y, zFront, zRear) => {
    box(0.012, 0.05, 0.014, dark, 0, y + 0.026, zFront, 0.45, 0.7);
    box(0.05, 0.012, 0.014, dark, 0, y + 0.012, zFront, 0.45, 0.7);
    box(0.04, 0.03, 0.012, dark, 0, y + 0.016, zRear, 0.45, 0.7);
    box(0.012, 0.018, 0.012, 0x0a0b0c, 0, y + 0.022, zRear, 0.4, 0.6);
  };
  const optic = (y, z, len = 0.2) => {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, len, 16), gm(0x141618, 0.42, 0.62));
    t.rotation.x = Math.PI / 2;
    t.position.set(0, y + 0.055, z);
    g.add(t);
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.034, 0.05, 16), gm(0x101214, 0.4, 0.66));
    bell.rotation.x = Math.PI / 2;
    bell.position.set(0, y + 0.055, z - len / 2 - 0.02);
    g.add(bell);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.037, 18), gm(0x2b4a63, 0.15, 0.9));
    lens.position.set(0, y + 0.055, z - len / 2 - 0.047);
    lens.rotation.y = Math.PI;
    g.add(lens);
    box(0.05, 0.03, 0.03, dark, 0, y + 0.02, z + len / 2 - 0.03); // rear ring
    box(0.05, 0.03, 0.03, dark, 0, y + 0.02, z - len / 2 + 0.03);
  };
  const magCurve = (x, y, z, color, tall = 1) => {
    for (let i = 0; i < 3; i++) {
      box(0.055, 0.07 * tall, 0.085, color, x, y - i * 0.062 * tall, z + i * 0.012, 0.6, 0.3, [i * 0.16, 0, 0]);
    }
  };

  if (def.cat === 'pistol') {
    box(0.052, 0.045, 0.19, steel, 0, 0.028, -0.04, 0.42, 0.7);          // slide
    box(0.05, 0.008, 0.19, dark, 0, 0.052, -0.04, 0.5, 0.6);              // slide top
    for (let i = 0; i < 5; i++) box(0.055, 0.02, 0.006, dark, 0, 0.03, 0.02 + i * 0.012, 0.55, 0.5); // serrations
    box(0.044, 0.032, 0.13, poly, 0, -0.006, -0.02, 0.7, 0.15);           // frame
    box(0.046, 0.1, 0.05, poly, 0, -0.068, 0.045, 0.75, 0.12, [0.28, 0, 0]); // grip
    box(0.048, 0.012, 0.052, dark, 0, -0.118, 0.062, 0.7, 0.2, [0.28, 0, 0]);
    tube(0.011, 0.05, dark, 0, 0.028, -0.15, 0.35, 0.85);                 // muzzle
    box(0.014, 0.012, 0.014, dark, 0, 0.066, -0.125, 0.4, 0.65);          // front sight
    box(0.026, 0.012, 0.012, dark, 0, 0.066, 0.045, 0.4, 0.65);           // rear sight
    box(0.03, 0.018, 0.03, dark, 0, -0.028, -0.035, 0.6, 0.4, [0.5, 0, 0]); // trigger guard
  } else if (def.cat === 'shotgun') {
    box(0.062, 0.085, 0.3, steel, 0, 0, -0.12, 0.42, 0.65);               // receiver
    box(0.05, 0.06, 0.36, poly, 0, -0.005, -0.44, 0.7, 0.15);             // forend
    for (let i = 0; i < 6; i++) box(0.054, 0.012, 0.03, dark, 0, -0.02, -0.3 - i * 0.03); // pump ribs
    tube(0.014, 0.5, dark, 0, 0.038, -0.5, 0.35, 0.85);                   // barrel
    tube(0.02, 0.09, steel, 0, 0.038, -0.76, 0.4, 0.7);                   // muzzle
    tube(0.017, 0.42, dark, 0, -0.032, -0.42, 0.45, 0.7);                 // mag tube
    box(0.055, 0.085, 0.24, wood, 0, -0.02, 0.14, 0.7, 0.05, [-0.06, 0, 0]); // stock
    box(0.06, 0.1, 0.03, dark, 0, -0.03, 0.27, 0.75, 0.1);                // butt pad
    box(0.048, 0.1, 0.045, poly, 0, -0.075, 0.02, 0.75, 0.12, [0.24, 0, 0]); // grip
    irons(0.05, -0.72, -0.06);
    box(0.02, 0.008, 0.03, brass, 0.035, 0.01, -0.02);                     // shell on the lifter
  } else if (def.cat === 'lmg') {
    box(0.09, 0.11, 0.38, steel, 0, 0, -0.12, 0.45, 0.6);                 // receiver
    box(0.075, 0.09, 0.2, dark, 0, 0.005, -0.36, 0.55, 0.4);              // barrel shroud
    for (let i = 0; i < 5; i++) box(0.08, 0.012, 0.02, 0x0e1012, 0, 0.02, -0.28 - i * 0.045);
    tube(0.017, 0.42, dark, 0, 0.028, -0.6, 0.35, 0.85);                  // barrel
    tube(0.026, 0.08, steel, 0, 0.028, -0.84, 0.4, 0.7);                  // flash hider
    box(0.12, 0.14, 0.16, dark, 0.02, -0.08, -0.06, 0.6, 0.3);            // ammo box
    box(0.13, 0.012, 0.17, 0x6f6a4a, 0.02, -0.012, -0.06);                // belt cover
    box(0.075, 0.1, 0.26, poly, 0, -0.01, 0.2, 0.7, 0.12);                 // stock
    box(0.05, 0.11, 0.05, poly, 0, -0.075, 0.05, 0.75, 0.12, [0.22, 0, 0]); // grip
    box(0.03, 0.34, 0.03, dark, 0.06, -0.12, -0.5, 0.55, 0.5, [0.5, 0, 0]); // bipod leg
    box(0.03, 0.34, 0.03, dark, -0.06, -0.12, -0.5, 0.55, 0.5, [0.5, 0, 0]);
    rail(0.24, 0.062, -0.18);
    irons(0.062, -0.78, -0.04);
  } else if (def.cat === 'dmr') {
    const furniture = def.id === 'm82' ? tan : wood;
    box(0.075, 0.095, 0.42, def.id === 'm82' ? tan : steel, 0, 0, -0.14, 0.45, 0.55); // receiver
    box(0.07, 0.075, 0.3, furniture, 0, 0.005, -0.42, 0.65, 0.15);        // forend
    for (let i = 0; i < 4; i++) box(0.075, 0.01, 0.02, 0x0c0e10, 0, 0.04, -0.3 - i * 0.06);
    tube(0.013, 0.62, dark, 0, 0.032, -0.66, 0.32, 0.85);                 // long barrel
    tube(0.022, 0.1, steel, 0, 0.032, -0.98, 0.4, 0.72);                  // muzzle brake
    for (let i = 0; i < 3; i++) box(0.05, 0.008, 0.012, 0x0a0b0c, 0, 0.032, -0.94 - i * 0.02); // brake ports
    magCurve(0, -0.1, -0.12, dark, 0.9);
    box(0.07, 0.09, 0.3, furniture, 0, -0.02, 0.22, 0.65, 0.12, [-0.05, 0, 0]); // stock
    box(0.045, 0.055, 0.08, dark, 0, 0.04, 0.3, 0.7, 0.15);               // cheek riser
    box(0.05, 0.1, 0.05, poly, 0, -0.075, 0.06, 0.75, 0.12, [0.22, 0, 0]);
    optic(0.06, -0.16, def.id === 'm82' ? 0.34 : 0.26);
  } else if (def.cat === 'smg') {
    box(0.058, 0.085, 0.3, poly, 0, 0, -0.08, 0.62, 0.2);                 // receiver
    box(0.05, 0.05, 0.2, dark, 0, 0.005, -0.31, 0.55, 0.4);               // handguard
    tube(0.009, 0.16, dark, 0, 0.03, -0.42, 0.35, 0.85);                  // barrel
    tube(0.015, 0.05, steel, 0, 0.03, -0.5, 0.4, 0.7);
    box(0.045, 0.16, 0.06, dark, 0, -0.11, -0.06, 0.6, 0.4, [0.05, 0, 0]); // straight mag
    box(0.048, 0.12, 0.045, poly, 0, -0.075, 0.06, 0.75, 0.12, [0.24, 0, 0]);
    box(0.05, 0.05, 0.14, dark, 0, 0.03, 0.12, 0.6, 0.4);                 // folded stock
    rail(0.16, 0.05, -0.24);
    irons(0.05, -0.46, 0.0);
  } else {
    // Assault rifles: full receiver set, handguard, optic rail, curved mag.
    const tanGun = def.id === 'scar' || def.id === 'ak12';
    const furn = tanGun ? tan : poly;
    box(0.066, 0.092, 0.34, steel, 0, 0.004, -0.12, 0.42, 0.62);          // upper
    box(0.062, 0.078, 0.28, furn, 0, -0.03, -0.1, 0.68, 0.18);            // lower
    box(0.058, 0.07, 0.3, furn, 0, 0.002, -0.4, 0.66, 0.2);               // handguard
    for (let i = 0; i < 4; i++) box(0.062, 0.012, 0.03, 0x0d0f11, 0, -0.01, -0.3 - i * 0.055);
    tube(0.011, 0.36, dark, 0, 0.032, -0.68, 0.32, 0.88);                 // barrel
    box(0.03, 0.045, 0.05, steel, 0, 0.032, -0.55, 0.45, 0.7);            // gas block
    tube(0.017, 0.07, steel, 0, 0.032, -0.86, 0.4, 0.72);                 // muzzle brake
    box(0.036, 0.008, 0.014, 0x090a0b, 0, 0.032, -0.83);
    magCurve(0, -0.075, -0.1, dark, 1);
    box(0.048, 0.11, 0.05, poly, 0, -0.08, 0.05, 0.75, 0.12, [0.22, 0, 0]); // pistol grip
    box(0.06, 0.075, 0.24, furn, 0, -0.005, 0.22, 0.66, 0.18);            // stock
    box(0.062, 0.095, 0.025, dark, 0, -0.01, 0.35, 0.75, 0.1);            // butt pad
    box(0.03, 0.02, 0.06, steel, 0.036, 0.02, -0.02, 0.5, 0.6);           // charging handle
    rail(0.26, 0.056, -0.2);
    if (def.sight === 'scope') optic(0.056, -0.18, 0.24);
    else irons(0.056, -0.84, 0.02);
    if (tanGun) box(0.02, 0.02, 0.26, 0x15171a, 0.04, 0.02, -0.28);       // side rail
  }

  // Hands and sleeves.
  const glove = 0x33352c;
  part(g, 0.072, 0.07, 0.09, glove, 0.01, -0.1, 0.045, 0.88, 0.04, [0.24, 0.12, 0]);
  part(g, 0.066, 0.062, 0.09, glove, -0.018, -0.055, -0.36, 0.88, 0.04, [0.12, -0.14, 0]);
  part(g, 0.1, 0.1, 0.2, 0x4b503c, 0.02, -0.155, 0.18, 0.95, 0, [0.4, 0, 0]);   // sleeve
  part(g, 0.095, 0.095, 0.22, 0x4b503c, -0.03, -0.12, -0.44, 0.95, 0, [0.2, 0, 0]);

  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  g.userData.muzzle = new THREE.Vector3(0, 0.032, -(L + 0.06));
  g.userData.sightHeight = def.sight === 'scope' ? 0.118 : 0.075;
  g.userData.adsZ = def.cat === 'pistol' ? -0.28 : def.sight === 'scope' ? -0.16 : -0.32;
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

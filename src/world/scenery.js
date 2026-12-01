import * as THREE from 'three';
import { clamp, mulberry32, rand, smoothstep } from '../core/math.js';

const MAT = {};
function mat(color, rough = 0.85, metal = 0.05) {
  const key = `${color}_${rough}_${metal}`;
  if (!MAT[key]) MAT[key] = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  return MAT[key];
}

function box(w, h, d, color, x, y, z, parent, rough = 0.85) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, rough));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function cyl(rt, rb, h, seg, color, x, y, z, parent, rough = 0.8) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color, rough));
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}

function instanced(parts, transforms, castShadow = true) {
  const group = new THREE.Group();
  for (const p of parts) {
    const im = new THREE.InstancedMesh(p.geo, mat(p.color, p.rough ?? 0.9), transforms.length);
    im.castShadow = castShadow;
    im.receiveShadow = true;
    for (let i = 0; i < transforms.length; i++) im.setMatrixAt(i, transforms[i]);
    im.instanceMatrix.needsUpdate = true;
    group.add(im);
  }
  return group;
}

function makeTreeParts(type, palette) {
  if (type === 'pine' || type === 'snowpine') {
    const snow = type === 'snowpine';
    return [
      { geo: new THREE.CylinderGeometry(0.22, 0.4, 3.6, 5).translate(0, 1.8, 0), color: 0x4a3421 },
      { geo: new THREE.ConeGeometry(2.3, 4.6, 8).translate(0, 4.4, 0), color: snow ? 0x2c4436 : 0x1e4a2a },
      { geo: new THREE.ConeGeometry(1.75, 3.9, 8).translate(0, 6.2, 0), color: snow ? 0x35513f : 0x245730 },
      { geo: new THREE.ConeGeometry(1.15, 3.1, 8).translate(0, 7.9, 0), color: snow ? 0x3f5c48 : 0x2b6337 },
    ];
  }
  if (type === 'oak') {
    return [
      { geo: new THREE.CylinderGeometry(0.3, 0.55, 4.4, 6).translate(0, 2.2, 0), color: 0x4b3623 },
      { geo: new THREE.IcosahedronGeometry(2.7, 0).translate(0, 6.1, 0), color: 0x33591f },
      { geo: new THREE.IcosahedronGeometry(2.0, 0).translate(1.5, 5.4, 0.7), color: 0x3d6626 },
      { geo: new THREE.IcosahedronGeometry(1.8, 0).translate(-1.3, 5.6, -0.6), color: 0x2d511c },
    ];
  }
  if (type === 'palm') {
    const fronds = [];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const g = new THREE.BoxGeometry(0.5, 0.08, 3.4);
      g.translate(0, 0, 1.7);
      g.rotateY(a);
      g.rotateX(-0.5 - (i % 2) * 0.2);
      g.translate(0, 6.4, 0);
      fronds.push({ geo: g, color: i % 2 ? 0x2f6b28 : 0x3b7d2e });
    }
    return [
      { geo: new THREE.CylinderGeometry(0.22, 0.42, 6.6, 6).translate(0, 3.3, 0), color: 0x6b5232 },
      ...fronds,
    ];
  }
  // desert / dead shrub
  return [
    { geo: new THREE.CylinderGeometry(0.28, 0.34, 2.2, 6).translate(0, 1.1, 0), color: 0x5c6b3a },
    { geo: new THREE.CylinderGeometry(0.2, 0.2, 1.3, 6).translate(0, 1.9, 0), color: 0x64763f },
  ];
}

export class Scenery {
  constructor(game, terrain) {
    this.game = game;
    this.terrain = terrain;
    this.map = terrain.map;
    this.group = new THREE.Group();
    this.flags = [];
    this.flagMeshes = [];
    this.ports = [];
    this.rand = mulberry32(this.map.seed + 555);
  }

  build() {
    this.snapFlagsToLand();
    this.buildTrees();
    this.buildRocks();
    this.buildBushes();
    this.buildGrass();
    this.buildFlags();
    this.buildBases();
    this.buildPorts();
    this.buildOutposts();
    return this.group;
  }

  ground(x, z) { return this.terrain.height(x, z); }

  // Objectives must sit on dry, buildable ground. The procedural terrain put a
  // few capture points inside a lake, which made bots swim to them forever.
  snapFlagsToLand() {
    const wy = this.terrain.waterY;
    if (!(wy > -30)) return;
    const half = this.map.halfSize;
    const dry = (x, z) => {
      const h = this.terrain.height(x, z);
      return h > wy + 1.6 && h < 105 && this.terrain.slope(x, z) < 0.34;
    };
    for (const f of this.map.flags) {
      if (dry(f.x, f.z)) continue;
      let found = null;
      for (let r = 10; r <= 150 && !found; r += 10) {
        for (let a = 0; a < 16; a++) {
          const ang = (a / 16) * Math.PI * 2;
          const x = clamp(f.x + Math.cos(ang) * r, -half + 20, half - 20);
          const z = clamp(f.z + Math.sin(ang) * r, -half + 20, half - 20);
          if (dry(x, z)) { found = { x, z }; break; }
        }
      }
      if (found) { f.x = found.x; f.z = found.z; }
    }
  }

  buildTrees() {
    const t = this.map.flora;
    const kinds = t.type === 'mixed' ? ['pine', 'oak'] : t.type === 'snowpine' ? ['snowpine'] : [t.type];
    const buckets = kinds.map(() => []);
    const dummy = new THREE.Object3D();
    const half = this.map.halfSize;

    let placed = 0, tries = 0;
    while (placed < t.trees && tries < t.trees * 30) {
      tries++;
      const x = (this.rand() * 2 - 1) * half * 0.97;
      const z = (this.rand() * 2 - 1) * half * 0.97;
      const y = this.ground(x, z);
      if (y < this.terrain.waterY + 1.5 || y > 105) continue;
      if (this.terrain.slope(x, z) > 0.55) continue;
      let blocked = false;
      for (const f of this.map.flags) if (Math.hypot(x - f.x, z - f.z) < 26) blocked = true;
      if (blocked) continue;
      const s = 0.75 + this.rand() * 0.55;
      dummy.position.set(x, y - 0.3, z);
      dummy.rotation.set((this.rand() - 0.5) * 0.06, this.rand() * Math.PI * 2, (this.rand() - 0.5) * 0.06);
      dummy.scale.set(s, s * (0.9 + this.rand() * 0.35), s);
      dummy.updateMatrix();
      const idx = (this.rand() * kinds.length) | 0;
      buckets[idx].push(dummy.matrix.clone());
      placed++;
    }
    kinds.forEach((k, i) => {
      if (!buckets[i].length) return;
      const g = instanced(makeTreeParts(k, this.map.palette), buckets[i]);
      this.group.add(g);
    });
  }

  buildRocks() {
    const n = this.map.flora.rocks;
    const dummy = new THREE.Object3D();
    const mats = [];
    for (let i = 0; i < n; i++) {
      const x = (this.rand() * 2 - 1) * this.map.halfSize * 0.95;
      const z = (this.rand() * 2 - 1) * this.map.halfSize * 0.95;
      const y = this.ground(x, z);
      if (y < this.terrain.waterY + 0.5) continue;
      const s = 0.5 + Math.pow(this.rand(), 2.2) * 3.4;
      dummy.position.set(x, y + s * 0.18, z);
      dummy.rotation.set(this.rand() * 3, this.rand() * 3, this.rand() * 3);
      dummy.scale.set(s, s * (0.6 + this.rand() * 0.6), s * (0.8 + this.rand() * 0.5));
      dummy.updateMatrix();
      mats.push(dummy.matrix.clone());
    }
    const rockColor = this.map.id === 'frost' ? 0x8a9099 : this.map.id === 'basin' ? 0x9b8059 : 0x6f6a5e;
    this.group.add(instanced([{ geo: new THREE.DodecahedronGeometry(1, 0), color: rockColor, rough: 0.98 }], mats));
  }

  buildBushes() {
    const n = this.map.flora.bushes;
    const dummy = new THREE.Object3D();
    const mats = [];
    for (let i = 0; i < n; i++) {
      const x = (this.rand() * 2 - 1) * this.map.halfSize * 0.95;
      const z = (this.rand() * 2 - 1) * this.map.halfSize * 0.95;
      const y = this.ground(x, z);
      if (y < this.terrain.waterY + 1) continue;
      if (this.terrain.slope(x, z) > 0.6) continue;
      const s = 0.35 + this.rand() * 0.9;
      dummy.position.set(x, y + s * 0.35, z);
      dummy.rotation.set(0, this.rand() * 6, 0);
      dummy.scale.set(s * 1.4, s, s * 1.4);
      dummy.updateMatrix();
      mats.push(dummy.matrix.clone());
    }
    const c = this.map.id === 'basin' ? 0x6f7440 : this.map.id === 'frost' ? 0x5d6b5c : 0x33521f;
    this.group.add(instanced([{ geo: new THREE.IcosahedronGeometry(1, 0), color: c, rough: 0.95 }], mats, false));
  }

  buildGrass() {
    const amount = Math.floor(15000 * this.map.flora.grass);
    if (amount < 50) return;
    const dummy = new THREE.Object3D();
    const colors = [];
    const mats = [];
    const geo = new THREE.BufferGeometry();
    // A single tapered blade: cheap, three triangles.
    geo.setAttribute('position', new THREE.Float32BufferAttribute([
      -0.06, 0, 0, 0.06, 0, 0, 0, 0.55, 0.04,
    ], 3));
    geo.setIndex([0, 1, 2]);
    geo.computeVertexNormals();

    const n = amount;
    for (let i = 0; i < n; i++) {
      const x = (this.rand() * 2 - 1) * this.map.halfSize * 0.98;
      const z = (this.rand() * 2 - 1) * this.map.halfSize * 0.98;
      const y = this.ground(x, z);
      if (y < this.terrain.waterY + 1.2) continue;
      if (this.terrain.slope(x, z) > 0.4) continue;
      const s = 0.7 + this.rand() * 1.1;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, this.rand() * 6.28, (this.rand() - 0.5) * 0.3);
      dummy.scale.set(s, s * (0.8 + this.rand() * 0.8), s);
      dummy.updateMatrix();
      mats.push(dummy.matrix.clone());
    }
    const base = new THREE.Color(this.map.palette.mid);
    const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({
      color: base.clone().offsetHSL(0, 0.02, 0.06), roughness: 1, side: THREE.DoubleSide,
    }), mats.length);
    for (let i = 0; i < mats.length; i++) im.setMatrixAt(i, mats[i]);
    im.instanceMatrix.needsUpdate = true;
    im.receiveShadow = true;
    this.group.add(im);
  }

  buildFlags() {
    const teamColors = { eagle: 0x3d7bd6, raven: 0xc23a3a, neutral: 0xdedede };
    this.map.flags.forEach((def, i) => {
      const base = i === 0 ? 'eagle' : i === this.map.flags.length - 1 ? 'raven' : 'neutral';
      const y = this.terrain.height(def.x, def.z);
      const g = new THREE.Group();
      g.position.set(def.x, y, def.z);

      const pole = cyl(0.09, 0.11, 9, 8, 0xd8d8d8, 0, 4.5, 0, g, 0.45);
      pole.castShadow = true;
      box(0.9, 0.9, 0.9, 0x9aa0a4, 0, 0.4, 0, g);

      const bannerGeo = new THREE.PlaneGeometry(3.0, 1.9, 12, 6);
      bannerGeo.translate(1.5, 0, 0);
      const bannerMat = new THREE.MeshStandardMaterial({
        color: teamColors[base], side: THREE.DoubleSide, roughness: 0.85,
      });
      const banner = new THREE.Mesh(bannerGeo, bannerMat);
      banner.position.set(0.05, 7.4, 0);
      banner.castShadow = true;
      g.add(banner);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(9.2, 9.8, 48),
        new THREE.MeshBasicMaterial({ color: teamColors[base], transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.12;
      g.add(ring);

      this.group.add(g);
      this.flags.push({
        ...def, index: i, y, team: base, baseTeam: base, group: g,
        banner, ring, bannerMat, ringMat: ring.material,
        radius: 14, progress: base === 'eagle' ? 100 : base === 'raven' ? -100 : 0,
      });
      this.flagMeshes.push(banner);
    });
  }

  setFlagTeam(flag, team) {
    const color = team === 'eagle' ? 0x3d7bd6 : team === 'raven' ? 0xc23a3a : 0xdedede;
    flag.bannerMat.color.setHex(color);
    flag.ringMat.color.setHex(color);
  }

  buildBases() {
    const flags = this.map.flags;
    [flags[0], flags[flags.length - 1]].forEach((f, idx) => {
      const team = idx === 0 ? 'eagle' : 'raven';
      const g = new THREE.Group();
      g.position.set(f.x, this.terrain.height(f.x, f.z), f.z);
      const accent = team === 'eagle' ? 0x3a4f63 : 0x5a3a3a;

      // Vehicle hangar.
      const hg = new THREE.Group();
      hg.position.set(-30, 0, 22);
      box(22, 7, 16, 0x8c949a, 0, 3.4, 0, hg);
      box(23, 1, 17, 0x6d757b, 0, 7.2, 0, hg);
      box(18, 5.6, 0.6, 0x5d666d, 0, 2.8, 8.1, hg);
      box(1.2, 5.6, 0.8, 0x4d565c, -9, 2.8, 8.1, hg);
      box(1.2, 5.6, 0.8, 0x4d565c, 9, 2.8, 8.1, hg);
      box(26, 0.12, 19, 0x6b7076, 0, 0.07, 0, hg, 0.95);
      g.add(hg);

      // Barracks.
      [-14, 24].forEach((z, i) => {
        const b = new THREE.Group();
        b.position.set(22, 0, z);
        box(14, 4, 7, 0x9a9384, 0, 2, 0, b);
        box(15, 0.6, 8, 0x5c5a52, 0, 4.2, 0, b);
        for (let d = 0; d < 3; d++) box(1.1, 2.1, 0.2, 0x3a3a38, -4 + d * 4, 1.05, 3.55, b);
        box(2.2, 0.3, 1.6, accent, 6.6, 3.4, 3.6, b);
        g.add(b);
      });

      // Watchtower.
      const tw = new THREE.Group();
      tw.position.set(34, 0, -18);
      for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) box(0.35, 8.5, 0.35, 0x6d5c47, dx, 4.25, dz, tw);
      box(5.6, 0.3, 5.6, 0x6d5c47, 0, 8.4, 0, tw);
      for (const [dx, dz, w, d] of [[0, -2.75, 5.6, 0.14], [0, 2.75, 5.6, 0.14], [-2.75, 0, 0.14, 5.6], [2.75, 0, 0.14, 5.6]]) {
        box(w, 0.95, d, 0x4e4437, dx, 9.0, dz, tw);
      }
      box(6.2, 0.25, 6.2, 0x3d382e, 0, 9.6, 0, tw);
      g.add(tw);

      // Sandbag emplacements around the flag.
      for (let s = 0; s < 4; s++) {
        const a = (s / 4) * Math.PI * 2 + 0.4;
        const sg = new THREE.Group();
        sg.position.set(Math.cos(a) * 13, 0, Math.sin(a) * 13);
        sg.rotation.y = -a + Math.PI / 2;
        for (let r = 0; r < 2; r++) {
          for (let b = 0; b < 5; b++) {
            box(1.2, 0.42, 0.7, 0x8d8560, b * 1.24 - 2.5, 0.22 + r * 0.42, r * 0.08, sg, 0.98);
          }
        }
        g.add(sg);
      }

      // Fuel tanks, crates, antenna.
      for (let i = 0; i < 3; i++) cyl(2.1, 2.1, 4.2, 12, 0x71805f, 8 + i * 5, 2.1, -34, g, 0.6).rotation.z = Math.PI / 2;
      for (let i = 0; i < 8; i++) {
        const s = 0.9 + (i % 3) * 0.2;
        box(s, s, s, i % 2 ? 0x6f6a4e : 0x7d7355, 14 + (i % 4) * 1.9, s / 2, 6 + Math.floor(i / 4) * 2, g);
      }
      for (let i = 0; i < 4; i++) cyl(0.45, 0.45, 1.4, 8, 0x8a2f2f, -10 + i * 1.2, 0.7, -14, g, 0.55);

      const pole = cyl(0.06, 0.08, 18, 6, 0xa8b0b6, 30, 9, 30, g, 0.4);
      box(0.15, 6, 0.15, 0xa8b0b6, 30, 15, 30, g);
      box(0.15, 0.15, 4, 0xa8b0b6, 30, 17, 28, g);

      // Perimeter fencing.
      for (let i = -8; i <= 8; i++) {
        box(0.16, 2.4, 0.16, 0x555b5f, i * 5.5, 1.2, 48, g);
        box(0.1, 0.1, 5.5, 0x6b7175, i * 5.5 + 2.75, 1.9, 48, g);
        box(0.1, 0.1, 5.5, 0x6b7175, i * 5.5 + 2.75, 0.8, 48, g);
      }

      // Concrete apron for vehicles.
      box(46, 0.14, 34, 0x5a5d60, 2, 0.08, 0, g, 0.96);

      this.group.add(g);
    });
  }


  // Each team base gets a working harbour: quay, piers, gantry cranes and
  // container stacks, cut into the shoreline that the ocean rim creates.
  buildPorts() {
    const flags = this.map.flags;
    if (!(this.terrain.waterY > -30)) return;
    const wy = this.terrain.waterY;
    const half = this.map.halfSize;
    const bases = [flags[0], flags[flags.length - 1]];
    bases.forEach((f, idx) => {
      const team = idx === 0 ? 'eagle' : 'raven';
      let dx = f.x, dz = f.z;
      const l = Math.hypot(dx, dz) || 1;
      dx /= l; dz /= l;
      // March seaward from the flag until the seabed drops away.
      let shore = null;
      // Sweep a fan of headings: a headland can hide the water directly
      // seaward of the base.
      for (const off of [0, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95]) {
        const ca = Math.cos(off), sa = Math.sin(off);
        const sx0 = dx * ca - dz * sa, sz0 = dx * sa + dz * ca;
        for (let r = 20; r <= 400; r += 3) {
          const x = f.x + sx0 * r, z = f.z + sz0 * r;
          if (Math.abs(x) > half - 25 || Math.abs(z) > half - 25) break;
          if (this.terrain.height(x, z) < wy - 1.6) {
            shore = { x, z, r };
            dx = sx0; dz = sz0;
            break;
          }
        }
        if (shore) break;
      }
      if (!shore) return;
      const yaw = Math.atan2(-dx, -dz);
      const g = new THREE.Group();
      g.position.set(shore.x, wy, shore.z);
      g.rotation.y = yaw;

      // Quay deck runs along the shore, piers reach out to sea (-Z local).
      box(96, 2.6, 30, 0x7c7f80, 0, 0.2, 17, g, 0.94);
      box(96, 3.4, 2.4, 0x686c6d, 0, 0.4, 2.6, g, 0.92);
      for (let i = -5; i <= 5; i++) box(0.5, 1.0, 0.5, 0x4c5052, i * 9, 2.1, 2.2, g);
      // Crane rails and bollards.
      for (const side of [-1, 1]) box(96, 0.22, 0.5, 0x565b5d, 0, 1.55, 10 + side * 9, g);

      this.game.platforms.push({ x: shore.x + 17 * Math.sin(yaw), z: shore.z + 17 * Math.cos(yaw), hw: 48, hd: 15, y: wy + 1.5, yaw });
      const pierZ = [-26, -54];
      for (let pi = 0; pi < 2; pi++) {
        const px = pi === 0 ? -30 : 30;
        const pz = pierZ[pi];
        const len = pi === 0 ? 62 : 48;
        box(9, 1.1, len, 0x8b8f8f, px, 1.9, pz, g, 0.9);
        box(9.6, 0.5, len, 0x5d6264, px, 1.3, pz, g, 0.95);
        for (let i = 0; i < 7; i++) {
          for (const side of [-1, 1]) {
            cyl(0.42, 0.46, 8, 6, 0x5a5f5f, px + side * 4, -2.2, pz - len / 2 + 3 + i * (len - 6) / 6, g, 0.95);
          }
        }
        // Mooring bollards and crane corner blocks.
        for (let i = 0; i < 5; i++) cyl(0.26, 0.3, 0.5, 8, 0x3d4243, px + 3.6, 2.1, pz - len / 2 + 5 + i * (len - 10) / 4, g, 0.6);
        const wx = shore.x + px * Math.cos(yaw) + pz * Math.sin(yaw);
        const wz = shore.z - px * Math.sin(yaw) + pz * Math.cos(yaw);
        this.game.platforms.push({ x: wx, z: wz, hw: 4.8, hd: len / 2, y: wy + 2.5, yaw });
      }

      // Gantry cranes straddling the quay.
      for (const px of [-30, 30]) {
        const cg = new THREE.Group();
        cg.position.set(px, 0, 5);
        for (const [lx, lz] of [[-5, -4], [5, -4], [-5, 4], [5, 4]]) box(1.5, 26, 1.5, 0xd6a52c, lx, 13, lz, cg);
        box(12, 1.8, 3.2, 0xd6a52c, 0, 26.5, 0, cg);
        box(3.2, 2.2, 22, 0xcf9f28, 0, 25.4, -12, cg);
        box(2.4, 1.6, 2.6, 0x8a6d1c, 0, 23.6, -19, cg);
        box(6, 3.2, 5, 0x4f5658, 0, 3.2, 0, cg);
        box(1.0, 1.6, 1.0, 0xe8e2cf, 4.6, 5.0, -1.5, cg);
        g.add(cg);
      }

      // Warehouses behind the quay.
      for (const [wx, wz, ww] of [[-36, 36, 26], [34, 34, 22]]) {
        box(ww, 9, 16, 0x9a9c94, wx, 4.5, wz, g);
        box(ww + 1, 1.2, 17, 0x5f6360, wx, 9.6, wz, g);
        for (let d = 0; d < 3; d++) box(4.4, 4.6, 0.4, 0x585d5e, wx - 6 + d * 6, 2.4, wz - 8.2, g);
      }

      // Container stacks: the visual signature of a working port.
      const colors = [0x8d3b34, 0x2f5d7a, 0x5c6b39, 0xb07a2a, 0x7a4a6b, 0x37636b];
      for (let st = 0; st < 5; st++) {
        const sx = -40 + st * 19;
        const sz = 20 + (st % 2) * 4;
        const h = 2 + (st % 3);
        for (let lvl = 0; lvl < h; lvl++) {
          box(12.2, 2.5, 4.6, colors[(st + lvl) % colors.length], sx, 3.1 + lvl * 2.6, sz, g, 0.88);
        }
      }

      // Fuel farm and a lighthouse-style harbour light.
      for (let i = 0; i < 3; i++) {
        const tank = cyl(3.4, 3.4, 7, 14, 0x77806b, -58, 3.6, 30 + i * 9, g, 0.6);
        tank.rotation.z = Math.PI / 2;
      }
      const lh = new THREE.Group();
      lh.position.set(46, 0, 4);
      cyl(3.6, 4.4, 4, 10, 0x8f918c, 0, 2, 0, lh);
      cyl(1.5, 2.0, 16, 10, 0xd9d6c8, 0, 12, 0, lh);
      cyl(1.9, 1.9, 2.2, 10, 0x2c3a40, 0, 21, 0, lh);
      g.add(lh);

      this.group.add(g);
      // Ship anchorage: a point well clear of the piers, out in the bay.
      const bx = shore.x + dx * 95, bz = shore.z + dz * 95;
      this.ports.push({
        team, yaw, x: shore.x, z: shore.z,
        water: { x: bx, z: bz },
        dir: { x: dx, z: dz },
      });
    });
  }

  buildOutposts() {
    const flags = this.map.flags.slice(1, -1);
    flags.forEach((f) => {
      const y = this.terrain.height(f.x, f.z);
      const g = new THREE.Group();
      g.position.set(f.x, y, f.z);

      for (let s = 0; s < 3; s++) {
        const a = (s / 3) * Math.PI * 2 + 0.9;
        const sg = new THREE.Group();
        sg.position.set(Math.cos(a) * 12, 0, Math.sin(a) * 12);
        sg.rotation.y = -a;
        for (let b = 0; b < 4; b++) box(1.1, 0.4, 0.7, 0x8b8460, b * 1.16 - 1.7, 0.2, 0, sg, 0.98);
        g.add(sg);
      }

      box(3.4, 2.4, 2.6, 0x7d7a63, -9, 1.2, 7, g);
      box(0.9, 6, 0.9, 0x707765, 10, 3, -7, g);
      box(1.4, 0.3, 1.4, 0x555c4c, 10, 6.1, -7, g);
      for (let i = 0; i < 3; i++) box(0.9, 0.9, 0.9, 0x6c6750, 7 + i * 1.1, 0.45, 6, g);

      this.group.add(g);
    });
  }

  update(dt, time) {
    // Waving banner: cheap vertex animation on each flag's cloth.
    for (const f of this.flags) {
      const pos = f.banner.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const t = (x - 1.5) / 3.0;
        const wave = Math.sin(time * 3.2 + x * 2.4 + f.index) * 0.18 * t;
        pos.setZ(i, wave);
      }
      pos.needsUpdate = true;
      f.banner.geometry.computeVertexNormals();
    }
  }
}

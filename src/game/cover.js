import * as THREE from 'three';
import { rand, pick, clamp } from '../core/math.js';

// Destructible battlefield cover: sandbag walls, concrete barriers, crates,
// fuel drums and low stone walls. Every piece is a single merged mesh with
// vertex colours, so one piece costs one draw call and can be shot apart.

const MATERIAL = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0.02 });
const COLOR = new THREE.Color();
const GEO_CACHE = {};
function box(w, h, d) {
  const k = `${w}_${h}_${d}`;
  if (!GEO_CACHE[k]) GEO_CACHE[k] = new THREE.BoxGeometry(w, h, d);
  return GEO_CACHE[k];
}
function cyl(rt, rb, h, seg) {
  const k = `c_${rt}_${rb}_${h}_${seg}`;
  if (!GEO_CACHE[k]) GEO_CACHE[k] = new THREE.CylinderGeometry(rt, rb, h, seg);
  return GEO_CACHE[k];
}

function merge(parts) {
  const pos = [], nor = [], col = [];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3(1, 1, 1);
  for (const [geo, p, color, rot] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    q.setFromEuler(new THREE.Euler(rot?.[0] || 0, rot?.[1] || 0, rot?.[2] || 0));
    m.compose(new THREE.Vector3(p[0], p[1], p[2]), q, s);
    g.applyMatrix4(m);
    const ap = g.attributes.position, an = g.attributes.normal;
    const c = COLOR.setHex(color);
    for (let i = 0; i < ap.count; i++) {
      pos.push(ap.getX(i), ap.getY(i), ap.getZ(i));
      nor.push(an.getX(i), an.getY(i), an.getZ(i));
      col.push(c.r, c.g, c.b);
    }
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

// Kind blueprints: geometry, footprint half extents, hit points.
const KINDS = {
  sandbag: {
    hp: 240, half: [1.55, 0.5, 0.42], height: 1.0,
    build() {
      const parts = [];
      const shades = [0x8d8466, 0x968b6c, 0x827a5f];
      for (let row = 0; row < 3; row++) {
        const n = 4 - (row === 2 ? 1 : 0);
        for (let i = 0; i < n; i++) {
          const x = -1.2 + i * 0.78 + (row % 2) * 0.39;
          parts.push([box(0.72, 0.3, 0.72), [x, 0.16 + row * 0.3, 0], shades[(i + row) % 3], [0, rand(0.12, -0.12), 0]]);
        }
      }
      parts.push([box(0.9, 0.3, 0.6), [-0.9, 0.16, 0.45], 0x8d8466, [0, 0.2, 0]]);
      return parts;
    },
  },
  barrier: {
    hp: 420, half: [1.7, 0.55, 0.4], height: 1.1,
    build() {
      return [
        [box(3.4, 0.42, 0.55), [0, 0.21, 0], 0x9a9a92],
        [box(3.0, 0.5, 0.36), [0, 0.62, 0], 0x93938b],
        [box(0.5, 0.22, 0.6), [-1.3, 0.95, 0], 0x8b8b84],
        [box(0.5, 0.22, 0.6), [1.3, 0.95, 0], 0x8b8b84],
        [box(0.7, 0.18, 0.58), [0, 0.94, 0], 0xb9a24a],
      ];
    },
  },
  crate: {
    hp: 130, half: [0.65, 0.5, 0.65], height: 1.0,
    build() {
      return [
        [box(1.2, 1.0, 1.2), [0, 0.5, 0], 0x8a6a45],
        [box(1.24, 0.12, 0.09), [0, 0.85, 0.61], 0x6d5236],
        [box(1.24, 0.12, 0.09), [0, 0.15, 0.61], 0x6d5236],
        [box(0.12, 1.0, 0.09), [-0.55, 0.5, 0.61], 0x6d5236],
        [box(0.12, 1.0, 0.09), [0.55, 0.5, 0.61], 0x6d5236],
        [box(0.5, 0.24, 0.02), [0, 0.62, 0.612], 0x4a4a44],
      ];
    },
  },
  drum: {
    hp: 70, half: [0.42, 0.55, 0.42], height: 1.1,
    build() {
      return [
        [cyl(0.4, 0.4, 1.05, 12), [0, 0.53, 0], 0x9c4b3a],
        [cyl(0.42, 0.42, 0.07, 12), [0, 0.28, 0], 0x6d3327],
        [cyl(0.42, 0.42, 0.07, 12), [0, 0.8, 0], 0x6d3327],
        [cyl(0.32, 0.32, 0.04, 12), [0, 1.07, 0], 0x7c3a2c],
        [box(0.24, 0.24, 0.02), [0, 1.08, 0.31], 0xb8b0a0],
      ];
    },
  },
  wall: {
    hp: 520, half: [1.8, 0.6, 0.35], height: 1.2,
    build() {
      const parts = [];
      const shades = [0x7d7a72, 0x868379, 0x74716a, 0x8d8a80];
      for (let row = 0; row < 3; row++) {
        for (let i = 0; i < 5; i++) {
          const x = -1.45 + i * 0.72 + (row % 2) * 0.36;
          parts.push([box(0.68, 0.38, 0.62), [clamp(x, -1.5, 1.5), 0.2 + row * 0.38, 0], shades[(i * 3 + row) % 4], [0, rand(0.06, -0.06), 0]]);
        }
      }
      return parts;
    },
  },
};

const KIND_NAMES = Object.keys(KINDS);
const GEOMETRY = {};

function kindGeometry(kind) {
  if (!GEOMETRY[kind]) GEOMETRY[kind] = merge(KINDS[kind].build());
  return GEOMETRY[kind];
}

class CoverPiece {
  constructor(kind, x, y, z, yaw) {
    const spec = KINDS[kind];
    this.kind = kind;
    this.hp = spec.hp;
    this.maxHp = spec.hp;
    this.half = new THREE.Vector3(...spec.half);
    this.height = spec.height;
    this.yaw = yaw;
    this.center = new THREE.Vector3(x, y + spec.half[1], z);
    this.destroyed = false;
    this.mesh = new THREE.Mesh(kindGeometry(kind), MATERIAL);
    this.mesh.position.set(x, y, z);
    this.mesh.rotation.y = yaw;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.game = null;
  }

  // Segment vs oriented box, in the piece's local frame.
  hitSegment(a, b) {
    if (this.destroyed) return false;
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const cx = Math.cos(-this.yaw), sx = Math.sin(-this.yaw);
    const lx = (a.x - this.center.x) * cx - (a.z - this.center.z) * sx;
    const lz = (a.x - this.center.x) * sx + (a.z - this.center.z) * cx;
    const ld = [dx * cx - dz * sx, dy, dx * sx + dz * cx];
    const o = [lx, a.y - this.center.y, lz];
    const h = [this.half.x, this.half.y, this.half.z];
    let tmin = 0, tmax = 1;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(ld[i]) < 1e-6) {
        if (Math.abs(o[i]) > h[i]) return false;
      } else {
        let t1 = (-h[i] - o[i]) / ld[i];
        let t2 = (h[i] - o[i]) / ld[i];
        if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) return false;
      }
    }
    return true;
  }

  distanceTo(p) {
    const dx = Math.abs(p.x - this.center.x), dz = Math.abs(p.z - this.center.z);
    return Math.hypot(Math.max(0, dx - this.half.x), Math.max(0, dz - this.half.z), Math.max(0, p.y - (this.center.y + this.half.y)));
  }
}

export class CoverManager {
  constructor(game) {
    this.game = game;
    this.pieces = [];
    this.group = new THREE.Group();
    game.scene.add(this.group);
  }

  build(map, flags, terrain) {
    const seedPieces = [];
    flags.forEach((f, fi) => {
      const isBase = fi === 0 || fi === flags.length - 1;
      const count = isBase ? 9 : 6;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + rand(0.5, -0.5);
        const radius = isBase ? rand(34, 20) : rand(19, 11);
        const x = f.x + Math.cos(a) * radius;
        const z = f.z + Math.sin(a) * radius;
        const kind = isBase
          ? (i % 3 === 0 ? 'barrier' : i % 3 === 1 ? 'sandbag' : 'crate')
          : pick(KIND_NAMES);
        const yaw = -a + Math.PI / 2 + rand(0.35, -0.35);
        seedPieces.push({ kind, x, z, yaw });
      }
    });
    // A few extra clusters in the open ground between objectives.
    for (let i = 0; i < 14; i++) {
      const x = rand(map.halfSize * 0.75, -map.halfSize * 0.75);
      const z = rand(map.halfSize * 0.75, -map.halfSize * 0.75);
      const kind = pick(KIND_NAMES);
      seedPieces.push({ kind, x, z, yaw: rand(6.28) });
    }

    for (const p of seedPieces) {
      const y = terrain.height(p.x, p.z);
      if (y < terrain.waterY + 0.4) continue;
      if (terrain.slope(p.x, p.z) > 0.4) continue;
      const piece = new CoverPiece(p.kind, p.x, y, p.z, p.yaw);
      piece.game = this.game;
      this.pieces.push(piece);
      this.group.add(piece.mesh);
    }
    return this;
  }

  // Returns true when the round is stopped by cover.
  hitSegment(from, to, damage, opts = {}) {
    for (const p of this.pieces) {
      if (p.destroyed) continue;
      if (Math.abs(p.center.x - to.x) > 4 || Math.abs(p.center.z - to.z) > 4) continue;
      if (!p.hitSegment(from, to)) continue;
      this.damage(p, damage, opts);
      return true;
    }
    return false;
  }

  damage(piece, amount, opts = {}) {
    if (piece.destroyed) return;
    piece.hp -= amount;
    const g = this.game;
    if (piece.hp > 0) {
      if (opts.impact !== false) {
        const pos = piece.center.clone();
        pos.y += rand(piece.half.y * 0.8, -piece.half.y * 0.4);
        g.effects?.impact(pos, new THREE.Vector3(0, 1, 0), piece.kind === 'crate' ? 'wood' : 'concrete');
      }
      return;
    }
    this.destroy(piece);
  }

  destroy(piece) {
    piece.destroyed = true;
    piece.hp = 0;
    const g = this.game;
    const pos = piece.center.clone();
    g.effects?.explode(pos, piece.kind === 'drum' ? 3.4 : 1.6, piece.kind === 'drum' ? 70 : 12, null, null);
    g.audio?.explosion(pos);
    // Collapse the wreck: squash it and sink it into the ground.
    piece.mesh.scale.y = 0.26;
    piece.mesh.position.y -= piece.half.y * 0.62;
    piece.mesh.castShadow = false;
    piece.half.set(piece.half.x, piece.half.y * 0.26, piece.half.z);
    piece.center.y = piece.mesh.position.y + piece.half.y;
  }

  damageSphere(pos, radius, damage, opts = {}) {
    for (const p of this.pieces) {
      if (p.destroyed) continue;
      const d = p.center.distanceTo(pos) - Math.max(p.half.x, p.half.z);
      if (d > radius) continue;
      const falloff = 1 - clamp(d / radius, 0, 1);
      this.damage(p, damage * falloff * 1.6, { ...opts, impact: false });
    }
  }

  // Best spot to crouch behind, on the far side from a threat.
  bestCover(pos, from = null, maxDist = 24) {
    let best = null, bestScore = -Infinity;
    for (const p of this.pieces) {
      if (p.destroyed) continue;
      const d = Math.hypot(p.center.x - pos.x, p.center.z - pos.z);
      if (d > maxDist) continue;
      let ax = 0, az = 1;
      if (from) {
        const dx = p.center.x - from.x, dz = p.center.z - from.z;
        const l = Math.hypot(dx, dz) || 1;
        ax = dx / l; az = dz / l;
      }
      const rad = Math.max(p.half.x, p.half.z) + 1.1;
      const sx = p.center.x + ax * rad, sz = p.center.z + az * rad;
      const sd = Math.hypot(sx - pos.x, sz - pos.z);
      if (sd > maxDist + 8) continue;
      const score = 24 - sd - d * 0.18;
      if (score > bestScore) { bestScore = score; best = { piece: p, x: sx, z: sz }; }
    }
    return best;
  }

  // Push a moving body (player, bot) out of solid cover.
  pushOut(pos, radius = 0.4) {
    for (const p of this.pieces) {
      if (p.destroyed) continue;
      const dx = pos.x - p.center.x, dz = pos.z - p.center.z;
      if (Math.abs(dx) > p.half.x + 2 || Math.abs(dz) > p.half.z + 2) continue;
      const c = Math.cos(-p.yaw), s = Math.sin(-p.yaw);
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      const ex = p.half.x + radius, ez = p.half.z + radius;
      if (Math.abs(lx) > ex || Math.abs(lz) > ez) continue;
      // Choose the axis with the smallest penetration.
      const px = ex - Math.abs(lx), pz = ez - Math.abs(lz);
      let nx = 0, nz = 0;
      if (px < pz) nx = (lx < 0 ? -1 : 1) * px;
      else nz = (lz < 0 ? -1 : 1) * pz;
      pos.x += nx * c + nz * s;
      pos.z += -nx * s + nz * c;
    }
  }

  reset() {
    for (const p of this.pieces) this.group.remove(p.mesh);
    this.pieces.length = 0;
  }

  clear() {
    this.reset();
    this.group.removeFromParent();
  }

  get stats() {
    return { total: this.pieces.length, standing: this.pieces.filter((p) => !p.destroyed).length };
  }
}

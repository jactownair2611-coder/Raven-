import * as THREE from 'three';
import { clamp, damp } from '../core/math.js';
import { WEAPONS } from './weapons.js';

// A skinned soldier: one merged, vertex-coloured mesh driven by a 16 bone
// skeleton. Parts are rigidly weighted to a single bone each, which is exactly
// how blocky soldiers deform, and keeps the whole body at one draw call.

const BONES = [
  ['hips', null, 0, 0.86, 0],
  ['spine', 'hips', 0, 0.2, 0],
  ['chest', 'spine', 0, 0.2, 0],
  ['head', 'chest', 0, 0.3, 0],
  ['armL', 'chest', -0.235, 0.1, 0],
  ['foreL', 'armL', 0, -0.3, 0],
  ['handL', 'foreL', 0, -0.26, 0],
  ['armR', 'chest', 0.235, 0.1, 0],
  ['foreR', 'armR', 0, -0.3, 0],
  ['handR', 'foreR', 0, -0.26, 0],
  ['thighL', 'hips', -0.12, 0, 0],
  ['shinL', 'thighL', 0, -0.46, 0],
  ['footL', 'shinL', 0, -0.42, 0],
  ['thighR', 'hips', 0.12, 0, 0],
  ['shinR', 'thighR', 0, -0.46, 0],
  ['footR', 'shinR', 0, -0.42, 0],
];
const BONE_INDEX = Object.fromEntries(BONES.map((b, i) => [b[0], i]));
const BONE_WORLD = (() => {
  const w = {};
  for (const [name, parent, x, y, z] of BONES) {
    const p = parent ? w[parent] : new THREE.Vector3();
    w[name] = new THREE.Vector3(x, y, z).add(p);
  }
  return w;
})();

const TEAM_STYLE = {
  eagle: { uniform: 0x46586b, vest: 0x2f3b47, helmet: 0x2a333c, pants: 0x3a4753, boot: 0x23211e, skin: 0xb58a68, patch: 0x4f8fd8, pack: 0x3b4436 },
  raven: { uniform: 0x6b4b45, vest: 0x48322f, helmet: 0x362827, pants: 0x503b37, boot: 0x22201d, skin: 0xa97a58, patch: 0xd85959, pack: 0x453a30 },
  skeleton: { uniform: 0xd8d2bd, vest: 0xc4bda6, helmet: 0xded8c4, pants: 0xc9c2ab, boot: 0x2a2a26, skin: 0xd8d2bd, patch: 0x222222, pack: 0xbdb69f },
};

// Geometry is shared between every soldier of the same team: the skin weights
// are identical, only the bones differ per instance.
const TEAM_GEO = {};
const MATERIAL = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.05 });

const GEO_CACHE = {};
function boxGeo(w, h, d) {
  const k = `${w}_${h}_${d}`;
  if (!GEO_CACHE[k]) GEO_CACHE[k] = new THREE.BoxGeometry(w, h, d);
  return GEO_CACHE[k];
}
function sphereGeo(r, seg, rings, phi) {
  const k = `s_${r}_${seg}_${rings}_${phi}`;
  if (!GEO_CACHE[k]) GEO_CACHE[k] = new THREE.SphereGeometry(r, seg, rings, 0, Math.PI * 2, 0, phi);
  return GEO_CACHE[k];
}
function cylGeo(rt, rb, h, seg) {
  const k = `c_${rt}_${rb}_${h}_${seg}`;
  if (!GEO_CACHE[k]) GEO_CACHE[k] = new THREE.CylinderGeometry(rt, rb, h, seg);
  return GEO_CACHE[k];
}

// bone, geometry, offset from the bone origin, colour key, optional scale
const PARTS = [
  ['hips', boxGeo(0.36, 0.24, 0.27), [0, 0.02, 0], 'pants'],
  ['hips', boxGeo(0.4, 0.12, 0.3), [0, 0.13, 0], 'vest'],
  ['chest', boxGeo(0.42, 0.54, 0.25), [0, 0.15, 0], 'uniform'],
  ['chest', boxGeo(0.47, 0.4, 0.31), [0, 0.14, 0.01], 'vest'],
  ['chest', boxGeo(0.07, 0.09, 0.012), [0.14, 0.25, -0.16], 'patch'],
  ['chest', boxGeo(0.3, 0.34, 0.17), [0, 0.16, 0.22], 'pack'],
  ['chest', boxGeo(0.1, 0.12, 0.12), [-0.19, 0.3, 0.12], 'vest'],
  ['head', boxGeo(0.19, 0.22, 0.2), [0, 0.1, 0], 'skin'],
  ['head', sphereGeo(0.135, 10, 8, Math.PI * 0.62), [0, 0.16, 0], 'helmet', [1.05, 1, 1.05]],
  ['head', cylGeo(0.145, 0.152, 0.04, 10), [0, 0.135, 0], 'helmet'],
  ['head', boxGeo(0.16, 0.05, 0.035), [0, 0.105, -0.1], 'boot'],
  ['head', boxGeo(0.06, 0.06, 0.06), [0, 0.09, -0.12], 'boot'],
  ['armL', boxGeo(0.115, 0.3, 0.115), [0, -0.14, 0], 'uniform'],
  ['foreL', boxGeo(0.105, 0.28, 0.105), [0, -0.13, 0], 'uniform'],
  ['handL', boxGeo(0.09, 0.1, 0.1), [0, -0.02, 0], 'boot'],
  ['armR', boxGeo(0.115, 0.3, 0.115), [0, -0.14, 0], 'uniform'],
  ['foreR', boxGeo(0.105, 0.28, 0.105), [0, -0.13, 0], 'uniform'],
  ['handR', boxGeo(0.09, 0.1, 0.1), [0, -0.02, 0], 'boot'],
  ['thighL', boxGeo(0.165, 0.46, 0.185), [0, -0.23, 0], 'pants'],
  ['shinL', boxGeo(0.145, 0.44, 0.165), [0, -0.21, 0], 'pants'],
  ['footL', boxGeo(0.17, 0.11, 0.3), [0, -0.02, -0.05], 'boot'],
  ['thighR', boxGeo(0.165, 0.46, 0.185), [0, -0.23, 0], 'pants'],
  ['shinR', boxGeo(0.145, 0.44, 0.165), [0, -0.21, 0], 'pants'],
  ['footR', boxGeo(0.17, 0.11, 0.3), [0, -0.02, -0.05], 'boot'],
];

const COLOR = new THREE.Color();

function pushGeometry(target, geo, matrix, color, boneIndex) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.applyMatrix4(matrix);
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    target.pos.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    target.nor.push(nor.getX(i), nor.getY(i), nor.getZ(i));
    target.col.push(color.r, color.g, color.b);
    target.si.push(boneIndex, 0, 0, 0);
    target.sw.push(1, 0, 0, 0);
  }
  g.dispose();
}

function buildBodyGeometry(style) {
  const t = { pos: [], nor: [], col: [], si: [], sw: [] };
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const scale = new THREE.Vector3(1, 1, 1);
  for (const [bone, geo, off, colorKey, sc] of PARTS) {
    const base = BONE_WORLD[bone];
    const p = new THREE.Vector3(base.x + off[0], base.y + off[1], base.z + off[2]);
    if (sc) scale.set(sc[0], sc[1], sc[2]); else scale.set(1, 1, 1);
    m.compose(p, q, scale);
    pushGeometry(t, geo, m, COLOR.setHex(style[colorKey] ?? 0x808080), BONE_INDEX[bone]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(t.pos, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(t.nor, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(t.col, 3));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(t.si, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(t.sw, 4));
  geometry.computeBoundingSphere();
  return geometry;
}

function bodyGeometry(team) {
  if (!TEAM_GEO[team]) TEAM_GEO[team] = buildBodyGeometry(TEAM_STYLE[team] || TEAM_STYLE.eagle);
  return TEAM_GEO[team];
}

// One merged rifle mesh so a soldier costs two draw calls total.
const RIFLE_GEO = (() => {
  const t = { pos: [], nor: [], col: [], si: [], sw: [] };
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  const parts = [
    [boxGeo(0.05, 0.09, 0.44), [0, 0, -0.1], 0x33373a],
    [boxGeo(0.028, 0.028, 0.36), [0, 0.02, -0.46], 0x24272a],
    [boxGeo(0.045, 0.16, 0.07), [0, -0.1, -0.06], 0x24272a],
    [boxGeo(0.05, 0.08, 0.2), [0, -0.005, 0.2], 0x33373a],
    [boxGeo(0.02, 0.02, 0.03), [0, 0.055, -0.5], 0x24272a],
    [boxGeo(0.03, 0.06, 0.12), [0.03, 0.05, 0.02], 0x2a2e31],
  ];
  for (const [geo, off, color] of parts) {
    m.compose(new THREE.Vector3(off[0], off[1], off[2]), q, one);
    pushGeometry(t, geo, m, COLOR.setHex(color), 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(t.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(t.nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(t.col, 3));
  g.computeBoundingSphere();
  return g;
})();
const RIFLE_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.35 });

export class Soldier {
  constructor(team, weaponDef) {
    this.team = team;
    this.style = TEAM_STYLE[team] || TEAM_STYLE.eagle;

    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    const bones = BONES.map(([name, , x, y, z]) => {
      const b = new THREE.Bone();
      b.name = name;
      b.position.set(x, y, z);
      return b;
    });
    for (let i = 0; i < BONES.length; i++) {
      const parent = BONES[i][1];
      if (parent) bones[BONE_INDEX[parent]].add(bones[i]);
    }

    const mesh = new THREE.SkinnedMesh(bodyGeometry(team), MATERIAL);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;
    body.add(mesh);
    mesh.add(bones[0]);
    const skeleton = new THREE.Skeleton(bones);
    mesh.bind(skeleton);
    this.skinned = mesh;

    const rifle = new THREE.Mesh(RIFLE_GEO, RIFLE_MAT);
    rifle.castShadow = true;
    rifle.position.set(0.03, -0.16, -0.32);
    rifle.rotation.set(0.14, 0, 0);
    bones[BONE_INDEX.chest].add(rifle);

    this.root = root;
    this.body = body;
    this.bones = bones;
    this.b = {
      hips: bones[0], spine: bones[1], chest: bones[2], head: bones[3],
      armL: bones[4], foreL: bones[5], handL: bones[6],
      armR: bones[7], foreR: bones[8], handR: bones[9],
      thighL: bones[10], shinL: bones[11], footL: bones[12],
      thighR: bones[13], shinR: bones[14], footR: bones[15],
    };
    this.rifle = rifle;
    this.weaponDef = weaponDef || WEAPONS.m4;

    this.baseHipY = 0.86;
    this.phase = Math.random() * 6.28;
    this.deadT = 0;
    this.isDead = false;
    this.recoil = 0;
    this.aimPitch = 0;
    this.armAim = 0;
    this.baseY = undefined;
    this.applyAimPose(1);
  }

  // Arms carried across the chest holding the rifle. These angles are the
  // reference pose; update() writes absolute rotations from them each frame.
  applyAimPose(amount = 1) {
    const b = this.b;
    this.pose = {
      armR: [-0.3 * amount, 0, -0.6 * amount],
      foreR: [1.72 * amount, 0, 0],
      armL: [-0.3 * amount, 0, 0.8 * amount],
      foreL: [1.72 * amount, 0, 0],
    };
    b.armR.rotation.set(...this.pose.armR);
    b.foreR.rotation.set(...this.pose.foreR);
    b.armL.rotation.set(...this.pose.armL);
    b.foreL.rotation.set(...this.pose.foreL);
    b.handR.rotation.set(0, 0, 0);
    b.handL.rotation.set(0, 0, 0);
  }

  setAim(pitch) {
    this.aimPitch = clamp(pitch, -0.6, 0.6);
  }

  update(dt, speed = 0, crouch = 0) {
    const b = this.b;

    if (this.isDead) {
      this.deadT += dt;
      const t = clamp(this.deadT / 0.7, 0, 1);
      const e = 1 - Math.pow(1 - t, 3);
      this.root.rotation.x = -e * Math.PI * 0.47;
      this.root.position.y = this.baseY !== undefined ? this.baseY - e * 0.1 : this.root.position.y;
      b.thighL.rotation.x = e * 0.5;
      b.thighR.rotation.x = e * 0.2;
      b.shinL.rotation.x = -e * 0.7;
      b.shinR.rotation.x = -e * 0.4;
      b.armL.rotation.x = 1.28 + e * 0.7;
      b.armR.rotation.x = 1.16 + e * 0.9;
      b.head.rotation.x = e * 0.4;
      b.chest.rotation.x = e * 0.15;
      return;
    }

    const amp = clamp(speed / 5, 0, 1.8);
    this.phase += dt * (2.4 + speed * 1.5);
    const s = Math.sin(this.phase);
    const c = Math.cos(this.phase);

    // Gait.
    b.thighL.rotation.x = s * 0.62 * amp;
    b.thighR.rotation.x = -s * 0.62 * amp;
    b.shinL.rotation.x = -Math.max(0, -s) * 0.85 * amp - 0.06;
    b.shinR.rotation.x = -Math.max(0, s) * 0.85 * amp - 0.06;
    b.footL.rotation.x = Math.max(0, s) * 0.3 * amp;
    b.footR.rotation.x = Math.max(0, -s) * 0.3 * amp;

    // Crouch folds the legs and drops the hips.
    const crouchLeg = crouch * 0.95;
    b.thighL.rotation.x += crouchLeg * 0.65;
    b.thighR.rotation.x += crouchLeg * 0.5;
    b.shinL.rotation.x -= crouchLeg * 0.95;
    b.shinR.rotation.x -= crouchLeg * 0.8;
    b.hips.position.y = this.baseHipY - crouch * 0.24 + Math.abs(s) * 0.03 * amp;
    b.hips.position.z = crouch * 0.06;

    // Torso bob, lean and breathing.
    b.spine.rotation.x = damp(b.spine.rotation.x, amp * 0.09 + crouch * 0.16, 9, dt);
    b.spine.rotation.z = damp(b.spine.rotation.z, -c * 0.055 * amp, 9, dt);
    b.spine.rotation.y = damp(b.spine.rotation.y, s * 0.07 * amp, 8, dt);
    b.head.rotation.x = damp(b.head.rotation.x, -b.spine.rotation.x * 0.8 + this.aimPitch * 0.55, 10, dt);
    b.head.rotation.y = damp(b.head.rotation.y, Math.sin(this.phase * 0.23) * 0.14, 3, dt);

    // Arms settle with the body and kick on recoil.
    this.recoil = Math.max(0, this.recoil - dt * 9);
    const rec = this.recoil;
    const P = this.pose;
    b.armR.rotation.set(P.armR[0] - s * 0.02 * amp - rec * 0.06, P.armR[1], P.armR[2]);
    b.foreR.rotation.set(P.foreR[0] - rec * 0.03, 0, 0);
    b.armL.rotation.set(P.armL[0] + s * 0.02 * amp - rec * 0.06, P.armL[1], P.armL[2]);
    b.foreL.rotation.set(P.foreL[0], P.foreL[1], 0);
    b.chest.rotation.x = damp(b.chest.rotation.x, -rec * 0.06 - this.aimPitch * 0.15, 12, dt);
    this.rifle.position.z = -0.32 + rec * 0.05;
    this.rifle.rotation.x = rec * 0.16;
  }

  fall(dirX = 0, dirZ = 0) {
    if (this.isDead) return;
    this.isDead = true;
    this.deadT = 0;
    this.baseY = this.root.position.y;
    const yaw = Math.atan2(dirX, dirZ);
    this.root.rotation.y = yaw;
  }

  dispose() {
    this.root.removeFromParent();
  }
}

// Kept for scenery props that want a bare set of bones.
export function createSkeleton() {
  const s = new Soldier('skeleton', WEAPONS.m4);
  s.rifle.visible = false;
  return s;
}

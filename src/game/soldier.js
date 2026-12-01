import * as THREE from 'three';
import { clamp, lerp, damp } from '../core/math.js';
import { buildSoldierRifle, WEAPONS } from './weapons.js';

const GEO = {
  torso: new THREE.BoxGeometry(0.42, 0.54, 0.24),
  vest: new THREE.BoxGeometry(0.47, 0.4, 0.3),
  hips: new THREE.BoxGeometry(0.36, 0.22, 0.26),
  head: new THREE.BoxGeometry(0.19, 0.22, 0.2),
  helmet: new THREE.SphereGeometry(0.135, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
  helmetRim: new THREE.CylinderGeometry(0.145, 0.15, 0.035, 10),
  pack: new THREE.BoxGeometry(0.3, 0.34, 0.16),
  upperArm: new THREE.BoxGeometry(0.115, 0.3, 0.115),
  foreArm: new THREE.BoxGeometry(0.1, 0.28, 0.1),
  hand: new THREE.BoxGeometry(0.09, 0.1, 0.1),
  thigh: new THREE.BoxGeometry(0.16, 0.46, 0.18),
  shin: new THREE.BoxGeometry(0.14, 0.44, 0.16),
  boot: new THREE.BoxGeometry(0.17, 0.11, 0.3),
  patch: new THREE.BoxGeometry(0.07, 0.09, 0.01),
};

const TEAM_STYLE = {
  eagle: { uniform: 0x46586b, vest: 0x2f3b47, helmet: 0x2a333c, pants: 0x3a4753, patch: 0x4f8fd8 },
  raven: { uniform: 0x6b4b45, vest: 0x48322f, helmet: 0x362827, pants: 0x503b37, patch: 0xd85959 },
  skeleton: { uniform: 0xd8d2bd, vest: 0xc4bda6, helmet: 0xd8d2bd, pants: 0xc9c2ab, patch: 0x222222 },
};

const MATS = {};
function m(color, rough = 0.9, metal = 0.02) {
  const k = `${color}_${rough}`;
  if (!MATS[k]) MATS[k] = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  return MATS[k];
}

function mesh(geo, material, x, y, z, parent) {
  const mm = new THREE.Mesh(geo, material);
  mm.position.set(x, y, z);
  mm.castShadow = true;
  mm.receiveShadow = true;
  parent.add(mm);
  return mm;
}

export class Soldier {
  constructor(team, weaponDef) {
    const style = TEAM_STYLE[team] || TEAM_STYLE.eagle;
    const skin = m(0xb58a68, 0.85);
    const uni = m(style.uniform);
    const vest = m(style.vest, 0.95);
    const helmet = m(style.helmet, 0.75, 0.1);
    const pants = m(style.pants);
    const boot = m(0x23211e, 0.9);
    const glove = m(0x2b2b26, 0.9);
    const patch = m(style.patch, 0.8);

    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    const torso = new THREE.Group();
    torso.position.y = 0.92;
    body.add(torso);

    mesh(GEO.hips, pants, 0, 0.04, 0, torso);
    mesh(GEO.torso, uni, 0, 0.33, 0, torso);
    mesh(GEO.vest, vest, 0, 0.34, 0.01, torso);
    mesh(GEO.pack, m(0x3b4436, 0.95), 0, 0.36, 0.22, torso);
    mesh(GEO.patch, patch, 0.13, 0.44, -0.155, torso);

    const neck = new THREE.Group();
    neck.position.set(0, 0.62, 0);
    torso.add(neck);
    mesh(GEO.head, skin, 0, 0.11, 0, neck);
    const helm = mesh(GEO.helmet, helmet, 0, 0.17, 0, neck);
    helm.scale.set(1.05, 1.0, 1.05);
    const rim = mesh(GEO.helmetRim, helmet, 0, 0.15, 0, neck);
    rim.scale.set(1.02, 1, 1.02);
    // Simple goggles/visor.
    const visor = mesh(new THREE.BoxGeometry(0.16, 0.05, 0.03), m(0x14181c, 0.25, 0.4), 0, 0.115, -0.1, neck);

    // Arms.
    const shoulderL = new THREE.Group();
    shoulderL.position.set(-0.26, 0.52, 0);
    torso.add(shoulderL);
    mesh(GEO.upperArm, uni, 0, -0.15, 0, shoulderL);
    const elbowL = new THREE.Group();
    elbowL.position.y = -0.3;
    shoulderL.add(elbowL);
    mesh(GEO.foreArm, uni, 0, -0.14, 0, elbowL);
    mesh(GEO.hand, glove, 0, -0.3, 0, elbowL);

    const shoulderR = new THREE.Group();
    shoulderR.position.set(0.26, 0.52, 0);
    torso.add(shoulderR);
    mesh(GEO.upperArm, uni, 0, -0.15, 0, shoulderR);
    const elbowR = new THREE.Group();
    elbowR.position.y = -0.3;
    shoulderR.add(elbowR);
    mesh(GEO.foreArm, uni, 0, -0.14, 0, elbowR);
    mesh(GEO.hand, glove, 0, -0.3, 0, elbowR);

    // Legs.
    const hipL = new THREE.Group();
    hipL.position.set(-0.12, 0.92, 0);
    body.add(hipL);
    mesh(GEO.thigh, pants, 0, -0.23, 0, hipL);
    const kneeL = new THREE.Group();
    kneeL.position.y = -0.46;
    hipL.add(kneeL);
    mesh(GEO.shin, pants, 0, -0.22, 0, kneeL);
    mesh(GEO.boot, boot, 0, -0.45, -0.05, kneeL);

    const hipR = hipL.clone();
    hipR.position.x = 0.12;
    body.add(hipR);

    // Rifle in a chest mount (keeps aim readable at distance).
    const rifle = buildSoldierRifle(weaponDef || WEAPONS.m4);
    rifle.position.set(0.1, 0.35, -0.26);
    torso.add(rifle);

    // Hands grip the rifle.
    shoulderR.rotation.set(-1.25, 0, 0.12);
    elbowR.rotation.set(-0.55, 0, 0);
    shoulderL.rotation.set(-1.32, 0, -0.35);
    elbowL.rotation.set(-0.5, 0.5, 0);

    root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });

    this.root = root;
    this.body = body;
    this.torso = torso;
    this.neck = neck;
    this.rifle = rifle;
    this.legs = { hipL, hipR };
    this.arms = { shoulderL, shoulderR, elbowL, elbowR };
    this.phase = Math.random() * 6.28;
    this.deadT = 0;
    this.isDead = false;
    this.recoil = 0;
    this.style = style;
  }

  update(dt, speed = 0, crouch = 0) {
    if (this.isDead) {
      this.deadT += dt;
      const t = clamp(this.deadT / 0.55, 0, 1);
      const e = 1 - Math.pow(1 - t, 3);
      this.root.rotation.x = -e * Math.PI * 0.48;
      this.root.position.y = this.baseY !== undefined ? this.baseY - e * 0.15 : this.root.position.y;
      this.legs.hipL.rotation.x = e * 0.4;
      this.legs.hipR.rotation.x = -e * 0.2;
      return;
    }

    const amp = clamp(speed / 5, 0, 1.8);
    this.phase += dt * (2.6 + speed * 1.55);
    const s = Math.sin(this.phase);

    this.legs.hipL.rotation.x = s * 0.62 * amp;
    this.legs.hipR.rotation.x = -s * 0.62 * amp;
    const kneeBend = Math.max(0, -s) * 0.75 * amp;
    this.legs.hipL.children[1].rotation.x = kneeBend;
    this.legs.hipR.children[1].rotation.x = Math.max(0, s) * 0.75 * amp;

    this.body.position.y = Math.abs(s) * 0.035 * amp - crouch * 0.28;
    this.torso.rotation.x = damp(this.torso.rotation.x, -crouch * 0.16 + amp * 0.06, 8, dt);
    this.torso.rotation.z = damp(this.torso.rotation.z, s * 0.05 * amp, 10, dt);

    this.recoil = Math.max(0, this.recoil - dt * 9);
    const rec = this.recoil;
    this.rifle.position.z = -0.26 + rec * 0.05;
    this.rifle.rotation.x = rec * 0.15;
    this.torso.rotation.x -= rec * 0.03;

    // Subtle breathing/idle sway.
    this.neck.rotation.y = Math.sin(this.phase * 0.35) * 0.04;
  }

  fall(dirX = 0, dirZ = 0) {
    if (this.isDead) return;
    this.isDead = true;
    this.deadT = 0;
    this.baseY = this.root.position.y;
    const yaw = Math.atan2(dirX, dirZ);
    this.root.rotation.y = yaw;
  }
}

export function createSkeleton() {
  const bone = new THREE.MeshStandardMaterial({ color: 0xd9d3be, roughness: 0.9 });
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const torso = new THREE.Group();
  torso.position.y = 0.92;
  body.add(torso);
  const mk = (geo, x, y, z, p) => {
    const mm = new THREE.Mesh(geo, bone);
    mm.position.set(x, y, z);
    mm.castShadow = true;
    p.add(mm);
    return mm;
  };
  mk(GEO.torso, 0, 0.33, 0, torso);
  mk(GEO.head, 0, 0.72, 0, torso);
  const legL = new THREE.Group(); legL.position.set(-0.12, 0.92, 0); body.add(legL);
  mk(GEO.thigh, 0, -0.23, 0, legL);
  const kneeL = new THREE.Group(); kneeL.position.y = -0.46; legL.add(kneeL);
  mk(GEO.shin, 0, -0.22, 0, kneeL);
  const legR = legL.clone(); legR.position.x = 0.12; body.add(legR);
  return { root, body, torso, legL, legR };
}

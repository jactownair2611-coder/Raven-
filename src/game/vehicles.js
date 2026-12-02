import * as THREE from 'three';
import { clamp, damp, rand, lerp } from '../core/math.js';

export const isShip = (t) => t === 'carrier' || t === 'cruiser' || t === 'frigate' || t === 'submarine';
export const isWater = (t) => t === 'boat' || isShip(t);
export const isAir = (t) => t === 'plane' || t === 'heli';

const M = {};
const mat = (c, r = 0.75, m = 0.25) => {
  const k = `${c}_${r}_${m}`;
  if (!M[k]) M[k] = new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
  return M[k];
};
const add = (parent, geo, color, x, y, z, rot) => {
  const mesh = new THREE.Mesh(geo, mat(color));
  mesh.position.set(x, y, z);
  if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
};

export class Vehicle {
  constructor(game, type, team, pos, yaw = 0) {
    this.game = game;
    this.type = type;
    this.team = team;
    this.pos = pos.clone();
    this.yaw = yaw;
    this.speed = 0;
    this.vy = 0;
    this.hp = ({
      tank: 900, heli: 420, boat: 300,
      carrier: 5200, cruiser: 3200, frigate: 2200, submarine: 1900, plane: 620,
    })[type] ?? 240;
    this.maxHp = this.hp;
    this.alive = true;
    this.driver = null;
    this.gunner = null;
    this.aimDir = new THREE.Vector3(0, 0, -1);
    this.cd = 0;
    this.mgCd = 0;
    this.respawn = 0;
    this.turretYaw = yaw;
    this.turretPitch = 0;
    this.radius = ({
      tank: 3.4, heli: 3.0, boat: 2.6, plane: 5.5,
      carrier: 34, cruiser: 16, frigate: 11, submarine: 13,
    })[type] ?? 2.2;
    this.pitch = 0;
    this.roll = 0;
    this.airborne = false;
    this.turret2 = null;
    this.aaCd = rand(1.2, 0.2);
    this.bombCd = 0;
    this.crashT = 0;
    this.carried = null;
    this.deckSlot = null;
    this.missiles = type === 'plane' ? 6 : 0;
    this.missileCd = 0;
    // Player-selectable weapon stations. Bots still fire through fireMain and
    // fireMG directly, so this only changes what a human trigger pulls.
    this.vSlot = 0;
    this.bombs = type === 'plane' ? 4 : 0;
    this.rockets = type === 'heli' ? 14 : 0;
    this.torpedoes = type === 'submarine' ? 4 : 0;
    this.shells = type === 'tank' ? 21 : 0;
    this.subDepth = 0;
    this.mesh = new THREE.Group();
    this.mesh.rotation.order = 'YXZ';
    game.scene.add(this.mesh);
    this.build();
    this.sync();
    // Walkable deck outline, used by troops and by aircraft for their floor.
    this.platform = ({
      carrier: { hw: 15, hd: 63, y: 8.25 },
      cruiser: { hw: 7.5, hd: 42, y: 5.82 },
      frigate: { hw: 5.2, hd: 29, y: 4.65 },
      submarine: { hw: 3.8, hd: 27, y: 4.4 },
    })[this.type] || null;
  }

  build() {
    const team = this.team === 'eagle' ? 0x40566b : 0x6b4640;
    const dark = 0x2a2d30;
    if (this.type === 'jeep') {
      add(this.mesh, new THREE.BoxGeometry(2.0, 0.55, 3.6), team, 0, 0.85, 0);
      add(this.mesh, new THREE.BoxGeometry(1.85, 0.4, 1.4), team, 0, 1.3, 0.1);
      add(this.mesh, new THREE.BoxGeometry(1.7, 0.7, 0.1), 0x1e2a33, 0, 1.75, 0.75);
      add(this.mesh, new THREE.BoxGeometry(1.55, 0.55, 1.5), 0x2b3033, 0, 1.3, -0.9);
      add(this.mesh, new THREE.CylinderGeometry(0.38, 0.38, 0.3, 12), dark, -1.05, 0.45, 1.2, [0, 0, Math.PI / 2]);
      add(this.mesh, new THREE.CylinderGeometry(0.38, 0.38, 0.3, 12), dark, 1.05, 0.45, 1.2, [0, 0, Math.PI / 2]);
      add(this.mesh, new THREE.CylinderGeometry(0.38, 0.38, 0.3, 12), dark, -1.05, 0.45, -1.2, [0, 0, Math.PI / 2]);
      add(this.mesh, new THREE.CylinderGeometry(0.38, 0.38, 0.3, 12), dark, 1.05, 0.45, -1.2, [0, 0, Math.PI / 2]);
      // Mounted MG.
      const mount = new THREE.Group();
      mount.position.set(0, 1.75, -0.4);
      add(mount, new THREE.CylinderGeometry(0.07, 0.07, 0.45, 8), dark, 0, 0.15, 0);
      add(mount, new THREE.BoxGeometry(0.16, 0.16, 0.8), 0x282b2e, 0, 0.42, -0.3);
      add(mount, new THREE.BoxGeometry(0.48, 0.36, 0.22), 0x33383b, 0, 0.4, 0.05);
      this.mesh.add(mount);
      this.turret = mount;
      this.muzzleY = 1.9;
    } else if (this.type === 'tank') {
      add(this.mesh, new THREE.BoxGeometry(3.4, 0.95, 6.2), team, 0, 1.05, 0);
      add(this.mesh, new THREE.BoxGeometry(3.7, 0.7, 6.4), 0x1f2224, 0, 0.5, 0);
      add(this.mesh, new THREE.BoxGeometry(0.75, 1.0, 6.5), dark, -1.9, 0.85, 0);
      add(this.mesh, new THREE.BoxGeometry(0.75, 1.0, 6.5), dark, 1.9, 0.85, 0);
      add(this.mesh, new THREE.BoxGeometry(2.9, 0.45, 4.2), team, 0, 1.6, -0.6);
      add(this.mesh, new THREE.BoxGeometry(3.2, 0.5, 0.5), 0x3a3f42, 0, 1.35, 3.15);
      const turret = new THREE.Group();
      turret.position.set(0, 1.95, -0.3);
      add(turret, new THREE.BoxGeometry(2.5, 0.95, 3.0), team, 0, 0.2, 0);
      add(turret, new THREE.BoxGeometry(2.7, 0.35, 3.2), 0x333a3d, 0, 0.7, 0);
      add(turret, new THREE.BoxGeometry(0.7, 0.5, 1.3), 0x3b4245, -0.85, 0.55, 0.9);
      add(turret, new THREE.CylinderGeometry(0.13, 0.15, 5.4, 12), 0x2c3234, 0, 0.2, -3.5, [Math.PI / 2, 0, 0]);
      add(turret, new THREE.CylinderGeometry(0.2, 0.2, 0.7, 12), 0x23282a, 0, 0.2, -6.4, [Math.PI / 2, 0, 0]);
      add(turret, new THREE.BoxGeometry(0.1, 0.34, 0.1), 0x8c949a, 0.6, 0.95, 0.6);
      // Coaxial machine gun beside the main armament.
      const coax = new THREE.Group();
      coax.position.set(0.95, 0.34, 0.7);
      add(coax, new THREE.BoxGeometry(0.42, 0.34, 0.7), 0x33383b, 0, 0, 0);
      add(coax, new THREE.CylinderGeometry(0.075, 0.085, 1.9, 8), 0x24292b, 0, 0.05, -1.1, [Math.PI / 2, 0, 0]);
      add(coax, new THREE.BoxGeometry(0.26, 0.3, 0.36), 0x2a2f31, 0, 0.32, 0.3);
      turret.add(coax);
      this.turret2 = coax;
      this.mesh.add(turret);
      this.turret = turret;
      this.muzzleY = 2.2;
      this.barrelLen = 6.4;
    } else if (this.type === 'boat') {
      // Rigid-hull assault boat: shallow hull, raked bow, console and a pintle MG.
      add(this.mesh, new THREE.BoxGeometry(2.4, 0.8, 6.0), team, 0, 0.36, 0.2);
      add(this.mesh, new THREE.BoxGeometry(2.5, 0.18, 6.1), 0x2b3337, 0, 0.78, 0.2);
      add(this.mesh, new THREE.BoxGeometry(2.1, 0.55, 1.6), 0x33424a, 0, 0.55, -2.7, [-0.16, 0, 0]);
      add(this.mesh, new THREE.BoxGeometry(2.0, 0.32, 1.2), 0x1f272b, 0, 0.52, 3.0);
      add(this.mesh, new THREE.BoxGeometry(1.7, 0.12, 4.6), 0x3c474c, 0, 0.8, 0.3);
      // Console and windscreen.
      add(this.mesh, new THREE.BoxGeometry(1.1, 0.75, 0.5), 0x39454b, 0, 1.12, -0.9);
      add(this.mesh, new THREE.BoxGeometry(1.15, 0.5, 0.06), 0x9fb4c0, 0, 1.5, -1.1, [0.28, 0, 0]);
      // Bench seating.
      add(this.mesh, new THREE.BoxGeometry(1.8, 0.22, 0.55), 0x2f383d, 0, 0.92, 1.1);
      add(this.mesh, new THREE.BoxGeometry(1.8, 0.22, 0.55), 0x2f383d, 0, 0.92, 2.1);
      // Outboard motors.
      [-0.55, 0.55].forEach((x) => {
        add(this.mesh, new THREE.BoxGeometry(0.42, 0.75, 0.5), 0x252b2e, x, 0.95, 3.35);
        add(this.mesh, new THREE.BoxGeometry(0.3, 0.3, 0.22), 0x14181a, x, 0.45, 3.5);
      });
      // Pintle-mounted machine gun at the bow.
      const mount = new THREE.Group();
      mount.position.set(0, 1.05, -2.2);
      add(mount, new THREE.CylinderGeometry(0.07, 0.07, 0.5, 8), dark, 0, 0.22, 0);
      add(mount, new THREE.BoxGeometry(0.16, 0.16, 0.9), 0x282b2e, 0, 0.5, -0.32);
      add(mount, new THREE.BoxGeometry(0.46, 0.34, 0.2), 0x33383b, 0, 0.46, 0.05);
      this.mesh.add(mount);
      this.turret = mount;
      this.muzzleY = 1.6;
      this.bobT = rand(6.28, 0);
    } else if (this.type === 'heli') {
      const body = add(this.mesh, new THREE.BoxGeometry(2.0, 1.7, 4.6), team, 0, 2.0, 0);
      add(this.mesh, new THREE.SphereGeometry(0.95, 10, 8), 0x24323b, 0, 2.2, 2.1).scale.set(0.85, 0.9, 1.0);
      add(this.mesh, new THREE.BoxGeometry(1.1, 0.9, 1.2), 0x1e262c, 0, 2.8, 2.0);
      add(this.mesh, new THREE.BoxGeometry(0.32, 0.32, 3.4), team, 0, 2.35, -3.4);
      add(this.mesh, new THREE.BoxGeometry(0.2, 1.4, 0.5), team, 0, 3.0, -4.9);
      add(this.mesh, new THREE.BoxGeometry(0.14, 0.12, 1.5), 0x30383c, 0, 2.35, -5.2);
      [-1.35, 1.35].forEach((x) => {
        add(this.mesh, new THREE.BoxGeometry(0.12, 0.12, 3.4), 0x3a4247, x, 1.35, 0.1);
        add(this.mesh, new THREE.BoxGeometry(0.3, 0.12, 0.9), 0x3a4247, x, 1.35, 1.1);
      });
      add(this.mesh, new THREE.BoxGeometry(3.0, 0.16, 1.0), team, 0, 1.2, -1.6);
      // Stub-wing rocket pods: seven tubes each, aimed with the nose.
      this.rocketPods = [];
      for (const x of [-1.75, 1.75]) {
        const pod = new THREE.Group();
        pod.position.set(x, 1.15, -1.75);
        add(pod, new THREE.CylinderGeometry(0.52, 0.52, 1.5, 12), 0x3b4a3f, 0, 0, 0, [Math.PI / 2, 0, 0]);
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2;
          add(pod, new THREE.CylinderGeometry(0.11, 0.11, 0.3, 6), 0x14181a, Math.cos(a) * 0.3, Math.sin(a) * 0.3, -0.8, [Math.PI / 2, 0, 0]);
        }
        this.mesh.add(pod);
        this.rocketPods.push(pod);
      }
      const rotor = new THREE.Group();
      rotor.position.set(0, 2.95, 0);
      for (let i = 0; i < 4; i++) {
        add(rotor, new THREE.BoxGeometry(0.22, 0.04, 5.6), 0x1b1f21, 0, 0, 0, [0, (i / 4) * Math.PI, 0]);
      }
      this.mesh.add(rotor);
      const tail = new THREE.Group();
      tail.position.set(0.32, 3.6, -5.0);
      for (let i = 0; i < 2; i++) add(tail, new THREE.BoxGeometry(0.05, 1.5, 0.2), 0x1b1f21, 0, 0, 0, [0, 0, (i / 2) * Math.PI]);
      this.mesh.add(tail);
      this.rotor = rotor;
      this.tailRotor = tail;
      this.muzzleY = 1.4;
      this.radius = 3.2;
    } else if (this.type === 'plane') {
      // Single-seat ground-attack jet: swept wings, twin tail, nose cannon.
      add(this.mesh, new THREE.BoxGeometry(1.5, 1.35, 8.4), team, 0, 1.7, 0.2);
      add(this.mesh, new THREE.ConeGeometry(0.72, 2.4, 12), team, 0, 1.7, -5.2, [-Math.PI / 2, 0, 0]);
      add(this.mesh, new THREE.BoxGeometry(1.15, 0.75, 1.9), 0x1b2b33, 0, 2.55, 0.6);
      add(this.mesh, new THREE.BoxGeometry(10.6, 0.22, 2.4), team, 0, 1.6, 0.4);
      add(this.mesh, new THREE.BoxGeometry(2.6, 0.18, 1.5), team, 0, 1.55, -1.9);
      add(this.mesh, new THREE.BoxGeometry(0.18, 2.0, 1.9), team, 0, 3.0, 3.3);
      add(this.mesh, new THREE.BoxGeometry(4.4, 0.18, 1.25), team, 0, 1.75, 3.6);
      add(this.mesh, new THREE.BoxGeometry(0.16, 0.9, 0.6), team, -2.1, 2.4, 3.4);
      add(this.mesh, new THREE.BoxGeometry(0.16, 0.9, 0.6), team, 2.1, 2.4, 3.4);
      add(this.mesh, new THREE.CylinderGeometry(0.34, 0.42, 1.5, 10), 0x2a3034, -0.62, 2.4, -3.4, [Math.PI / 2, 0, 0]);
      add(this.mesh, new THREE.CylinderGeometry(0.34, 0.42, 1.5, 10), 0x2a3034, 0.62, 2.4, -3.4, [Math.PI / 2, 0, 0]);
      add(this.mesh, new THREE.CylinderGeometry(0.42, 0.5, 0.9, 10), 0x1d2225, 0, 1.7, 4.5, [Math.PI / 2, 0, 0]);
      add(this.mesh, new THREE.CylinderGeometry(0.09, 0.09, 7.4, 16), 0x2b3438, -4.3, 1.35, 0.9, [0, 0, Math.PI / 2]);
      add(this.mesh, new THREE.CylinderGeometry(0.09, 0.09, 7.4, 16), 0x2b3438, 4.3, 1.35, 0.9, [0, 0, Math.PI / 2]);
      add(this.mesh, new THREE.CylinderGeometry(0.14, 0.14, 6.4, 10), 0x2b3438, -0.42, 1.15, -5.9, [Math.PI / 2, 0, 0]);
      add(this.mesh, new THREE.CylinderGeometry(0.14, 0.14, 6.4, 10), 0x2b3438, 0.42, 1.15, -5.9, [Math.PI / 2, 0, 0]);
      // Under-wing rails: four short-range air-to-air missiles and two heavier
      // pylons, so the jet has a real secondary weapon.
      this.missileMeshes = [];
      for (const [x, z, y] of [[-3.1, -0.4, 1.25], [-4.0, -0.2, 1.05], [3.1, -0.4, 1.25], [4.0, -0.2, 1.05], [-2.3, 1.2, 1.05], [2.3, 1.2, 1.05]]) {
        const m = new THREE.Group();
        m.position.set(x, y, z);
        add(m, new THREE.CylinderGeometry(0.14, 0.14, 2.3, 8), 0xd8d6c8, 0, 0, 0, [Math.PI / 2, 0, 0]);
        add(m, new THREE.ConeGeometry(0.14, 0.5, 8), 0xc9c4ae, 0, 0, -1.35, [-Math.PI / 2, 0, 0]);
        add(m, new THREE.BoxGeometry(0.66, 0.05, 0.5), 0xb9b49c, 0, 0, 1.1);
        this.mesh.add(m);
        this.missileMeshes.push(m);
      }
      this.muzzleY = 1.2;
      this.barrelLen = 0.9;
    } else if (this.type === 'carrier') {
      // Fleet carrier: long flight deck, port island, two CIWS mounts.
      add(this.mesh, new THREE.BoxGeometry(24, 7, 116), team, 0, 2.6, 0);
      add(this.mesh, new THREE.BoxGeometry(26, 3.2, 108), 0x3a454b, 0, 6.0, 0);
      add(this.mesh, new THREE.BoxGeometry(30, 0.7, 126), 0x39434a, 0, 7.9, 0);
      add(this.mesh, new THREE.BoxGeometry(2.2, 0.35, 118), 0x9aa4a8, 4.2, 8.3, 0);
      add(this.mesh, new THREE.BoxGeometry(34, 1.0, 6), 0x2c353a, 0, 6.6, -58, [0, 0.12, 0]);
      // Island and tower.
      add(this.mesh, new THREE.BoxGeometry(6, 9, 18), team, -11, 12.6, 12);
      add(this.mesh, new THREE.BoxGeometry(4.2, 4.5, 10), 0x2f3c43, -11, 19.2, 13);
      add(this.mesh, new THREE.CylinderGeometry(0.22, 0.3, 12, 8), 0x2a3236, -11, 27, 9);
      add(this.mesh, new THREE.BoxGeometry(0.3, 5, 0.3), 0x2a3236, -11, 25, 18);
      add(this.mesh, new THREE.BoxGeometry(9, 0.5, 1.2), 0x8d999e, -8, 24, 6.4);
      // Deck edge stripes, catapult tracks and arresting wires.
      for (const sx of [-8, 8]) add(this.mesh, new THREE.BoxGeometry(0.5, 0.06, 104), 0xb9bcae, sx, 8.28, 2);
      for (const wz of [-44, -28, 34]) add(this.mesh, new THREE.BoxGeometry(26, 0.07, 0.22), 0x232a2d, 0, 8.28, wz);
      add(this.mesh, new THREE.BoxGeometry(2.4, 0.1, 58), 0x5a636a, 6.4, 8.3, 2);
      // CIWS mounts.
      const ciws = new THREE.Group();
      ciws.position.set(10, 8.4, 40);
      add(ciws, new THREE.CylinderGeometry(1.0, 1.2, 0.9, 12), 0x515c62, 0, 0.4, 0);
      add(ciws, new THREE.CylinderGeometry(0.7, 0.8, 1.1, 12), 0xe7e9e4, 0, 1.2, 0);
      add(ciws, new THREE.CylinderGeometry(0.1, 0.1, 2.0, 8), 0x2a3134, 0, 1.3, -1.2, [Math.PI / 2, 0, 0]);
      this.mesh.add(ciws);
      this.turret = ciws;
      const ciws2 = new THREE.Group();
      ciws2.position.set(-10, 8.4, -38);
      add(ciws2, new THREE.CylinderGeometry(1.0, 1.2, 0.9, 12), 0x515c62, 0, 0.4, 0);
      add(ciws2, new THREE.CylinderGeometry(0.7, 0.8, 1.1, 12), 0xe7e9e4, 0, 1.2, 0);
      add(ciws2, new THREE.CylinderGeometry(0.1, 0.1, 2.0, 8), 0x2a3134, 0, 1.3, -1.2, [Math.PI / 2, 0, 0]);
      this.mesh.add(ciws2);
      this.turret2 = ciws2;
      this.muzzleY = 8.8;
      this.deckY = 8.5;
      this.radius = 34;
    } else if (this.type === 'cruiser') {
      // Guided-missile cruiser: two twin-gun turrets, missile boxes, CIWS.
      add(this.mesh, new THREE.BoxGeometry(16, 6.4, 88), team, 0, 2.2, 0);
      add(this.mesh, new THREE.BoxGeometry(13, 4.4, 14), team, 0, 2.6, -46, [0, 0, 0]).scale.set(0.8, 1, 1);
      add(this.mesh, new THREE.BoxGeometry(15, 0.6, 84), 0x39434a, 0, 5.5, 0);
      add(this.mesh, new THREE.BoxGeometry(11, 7.5, 26), team, 0, 9.0, -6);
      add(this.mesh, new THREE.BoxGeometry(8, 4.0, 12), 0x2f3c43, 0, 14.5, -3);
      add(this.mesh, new THREE.BoxGeometry(7, 3.0, 9), 0x28343a, 0, 4.4, 25);
      add(this.mesh, new THREE.CylinderGeometry(0.25, 0.35, 16, 8), 0x2a3236, 0, 19, -10);
      add(this.mesh, new THREE.BoxGeometry(8, 0.4, 1.0), 0x8d999e, 0, 18, -14);
      // Missile canisters.
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          add(this.mesh, new THREE.BoxGeometry(1.5, 1.2, 4.2), 0x4a555b, side * 5.6, 7.2, 18 + i * 1.6);
        }
      }
      const mkTurret = (z, twin) => {
        const t = new THREE.Group();
        t.position.set(0, 6.2, z);
        add(t, new THREE.CylinderGeometry(2.4, 2.8, 1.2, 14), 0x4d565b, 0, 0.4, 0);
        add(t, new THREE.BoxGeometry(3.4, 1.5, 4.2), team, 0, 1.2, 0);
        const barrels = twin ? [-0.75, 0.75] : [0];
        for (const bx of barrels) {
          add(t, new THREE.CylinderGeometry(0.2, 0.24, 5.6, 10), 0x2b3438, bx, 1.3, -4.2, [Math.PI / 2, 0, 0]);
          add(t, new THREE.CylinderGeometry(0.3, 0.3, 0.5, 10), 0x23282b, bx, 1.3, -7.0, [Math.PI / 2, 0, 0]);
        }
        this.mesh.add(t);
        return t;
      };
      this.turret = mkTurret(-28, true);
      this.turret2 = mkTurret(30, true);
      const ciws = new THREE.Group();
      ciws.position.set(0, 6.1, 40);
      add(ciws, new THREE.CylinderGeometry(0.8, 1.0, 0.8, 12), 0x515c62, 0, 0.4, 0);
      add(ciws, new THREE.CylinderGeometry(0.55, 0.65, 1.0, 12), 0xe7e9e4, 0, 1.1, 0);
      add(ciws, new THREE.CylinderGeometry(0.09, 0.09, 1.6, 8), 0x2a3134, 0, 1.2, -1.0, [Math.PI / 2, 0, 0]);
      this.mesh.add(ciws);
      this.muzzleY = 7.5;
      this.deckY = 5.8;
      this.radius = 16;
      this.barrelLen = 7.0;
    } else if (this.type === 'frigate') {
      // Light frigate: one 76 mm mount, aft CIWS, helicopter deck.
      add(this.mesh, new THREE.BoxGeometry(11, 5.2, 62), team, 0, 1.9, 0);
      add(this.mesh, new THREE.BoxGeometry(8.5, 3.6, 10), team, 0, 2.1, -33).scale.set(0.85, 1, 1);
      add(this.mesh, new THREE.BoxGeometry(10, 0.5, 58), 0x39434a, 0, 4.4, 0);
      add(this.mesh, new THREE.BoxGeometry(7.5, 6.0, 18), team, 0, 7.2, -4);
      add(this.mesh, new THREE.BoxGeometry(5.4, 3.0, 8), 0x2f3c43, 0, 11.6, -2);
      add(this.mesh, new THREE.CylinderGeometry(0.18, 0.28, 11, 8), 0x2a3236, 0, 14.5, -6);
      add(this.mesh, new THREE.BoxGeometry(6, 0.3, 0.8), 0x8d999e, 0, 13.6, -9);
      // Helipad.
      add(this.mesh, new THREE.BoxGeometry(7, 0.12, 12), 0x3b4449, 0, 4.8, 22);
      add(this.mesh, new THREE.BoxGeometry(4, 0.02, 0.4), 0xd8d8cc, 0, 4.9, 22);
      const t = new THREE.Group();
      t.position.set(0, 5.0, -24);
      add(t, new THREE.CylinderGeometry(1.6, 1.9, 0.9, 14), 0x4d565b, 0, 0.35, 0);
      add(t, new THREE.BoxGeometry(2.2, 1.1, 2.8), team, 0, 0.9, 0);
      add(t, new THREE.CylinderGeometry(0.16, 0.18, 4.6, 10), 0x2b3438, 0, 0.95, -3.0, [Math.PI / 2, 0, 0]);
      add(t, new THREE.CylinderGeometry(0.24, 0.24, 0.4, 10), 0x23282b, 0, 0.95, -5.2, [Math.PI / 2, 0, 0]);
      this.mesh.add(t);
      this.turret = t;
      const ciws = new THREE.Group();
      ciws.position.set(0, 5.0, 14);
      add(ciws, new THREE.CylinderGeometry(0.7, 0.9, 0.7, 12), 0x515c62, 0, 0.35, 0);
      add(ciws, new THREE.CylinderGeometry(0.5, 0.6, 0.9, 12), 0xe7e9e4, 0, 1.0, 0);
      add(ciws, new THREE.CylinderGeometry(0.08, 0.08, 1.4, 8), 0x2a3134, 0, 1.1, -0.9, [Math.PI / 2, 0, 0]);
      this.mesh.add(ciws);
      this.turret2 = ciws;
      this.muzzleY = 6.0;
      this.deckY = 4.9;
      this.radius = 11;
      this.barrelLen = 5.6;
    } else if (this.type === 'submarine') {
      // Diesel-electric attack boat: pressure hull, sail, dive planes, deck gun
      // and four torpedo tubes in the bow.
      add(this.mesh, new THREE.CylinderGeometry(3.6, 3.6, 52, 16), 0x2b3437, 0, 0.6, 0, [Math.PI / 2, 0, 0]);
      add(this.mesh, new THREE.SphereGeometry(3.6, 14, 10), 0x2b3437, 0, 0.6, -26).scale.set(1, 1, 0.85);
      add(this.mesh, new THREE.SphereGeometry(3.6, 14, 10), 0x2b3437, 0, 0.6, 26).scale.set(1, 1, 1.15);
      add(this.mesh, new THREE.BoxGeometry(4.2, 6.2, 13), 0x333d40, 0, 5.4, 2);
      add(this.mesh, new THREE.BoxGeometry(3.0, 2.4, 9), 0x2a3336, 0, 9.0, 2);
      add(this.mesh, new THREE.CylinderGeometry(0.16, 0.22, 4.2, 8), 0x22292b, 0, 11.6, -1.4);
      add(this.mesh, new THREE.CylinderGeometry(0.1, 0.1, 2.4, 6), 0x22292b, 0, 14.2, -1.4);
      // Bridge wings and periscope heads.
      add(this.mesh, new THREE.BoxGeometry(9.5, 0.5, 4.4), 0x2f3a3d, 0, 8.6, 2);
      add(this.mesh, new THREE.CylinderGeometry(0.28, 0.28, 1.6, 8), 0x1c2325, 1.4, 10.4, -2.2);
      // Stern planes, rudder and propeller.
      for (const sx of [-1, 1]) add(this.mesh, new THREE.BoxGeometry(7.2, 0.4, 3.4), 0x2f3a3d, sx * 4.4, 0.6, 23);
      add(this.mesh, new THREE.BoxGeometry(0.4, 6.4, 3.2), 0x2f3a3d, 0, 0.6, 23);
      add(this.mesh, new THREE.CylinderGeometry(1.5, 1.5, 0.6, 10), 0x8a7b4a, 0, 0.6, 28, [Math.PI / 2, 0, 0]);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        add(this.mesh, new THREE.BoxGeometry(0.3, 2.2, 1.4), 0x8a7b4a, Math.cos(a) * 0.9, 0.6 + Math.sin(a) * 0.9, 28.4);
      }
      // Torpedo tube doors.
      for (const [tx, ty] of [[-1.6, 2.4], [1.6, 2.4], [-1.6, -1.0], [1.6, -1.0]]) {
        add(this.mesh, new THREE.CylinderGeometry(0.62, 0.62, 0.3, 10), 0x1a1f21, tx, ty, -28.6, [Math.PI / 2, 0, 0]);
      }
      // Deck gun forward of the sail.
      const gun = new THREE.Group();
      gun.position.set(0, 3.9, -12);
      add(gun, new THREE.CylinderGeometry(1.25, 1.5, 0.9, 12), 0x3d474a, 0, 0.4, 0);
      add(gun, new THREE.BoxGeometry(1.6, 1.0, 2.0), team, 0, 1.0, 0);
      add(gun, new THREE.CylinderGeometry(0.13, 0.16, 3.6, 10), 0x24292b, 0, 1.0, -2.6, [Math.PI / 2, 0, 0]);
      this.mesh.add(gun);
      this.turret = gun;
      this.muzzleY = 4.6;
      this.deckY = 3.6;
      this.radius = 13;
      this.barrelLen = 4.2;
    }
  }

  sync() {
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y = this.yaw;
  }

  get occupied() { return this.driver === this.game.player || this.gunner === this.game.player; }

  get crewed() { return !!(this.driver || this.gunner); }

  seats() {
    if (this.type === 'carrier') return ['driver'];
    if (this.type === 'tank' || this.type === 'boat' || isShip(this.type)) return ['driver', 'gunner'];
    return ['driver'];
  }

  // Segment/AABB test in the vehicle's own frame: a 120 m carrier is not a
  // 34 m sphere, and shells should hit the hull where they actually land.
  hitSegment(a, b) {
    if (!isShip(this.type) && this.type !== 'plane') {
      const dx = this.pos.x - b.x, dy = this.pos.y + 1 - b.y, dz = this.pos.z - b.z;
      return dx * dx + dy * dy + dz * dz < (this.radius + 1) * (this.radius + 1);
    }
    const half = isShip(this.type)
      ? { x: this.type === 'carrier' ? 15 : this.radius * 0.5, y: 9, z: this.type === 'carrier' ? 63 : this.radius * 2.9 }
      : { x: 5.4, y: 2.2, z: 5.6 };
    const c = Math.cos(-this.yaw), s2 = Math.sin(-this.yaw);
    const toLocal = (p) => {
      const dx = p.x - this.pos.x, dz = p.z - this.pos.z;
      return {
        x: dx * c - dz * s2,
        y: p.y - this.pos.y - (isShip(this.type) ? 4 : 1.2),
        z: dx * s2 + dz * c,
      };
    };
    const A = toLocal(a), B = toLocal(b);
    // Slab method for the segment against the box.
    let t0 = 0, t1 = 1;
    for (const ax of ['x', 'y', 'z']) {
      const d = B[ax] - A[ax];
      const h = half[ax];
      if (Math.abs(d) < 1e-6) {
        if (A[ax] < -h || A[ax] > h) return false;
      } else {
        let ta = (-h - A[ax]) / d, tb = (h - A[ax]) / d;
        if (ta > tb) { const tmp = ta; ta = tb; tb = tmp; }
        t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
        if (t0 > t1) return false;
      }
    }
    return true;
  }

  freeSeats() {
    return this.seats().filter((s) => !this[s]);
  }

  board(who, seat) {
    if (!this.alive || this[seat]) return false;
    // Sitting in the cockpit of a parked deck jet releases it from the deck.
    if (seat === 'driver') this.releaseFromDeck();
    this[seat] = who;
    return true;
  }

  leave(who) {
    if (this.driver === who) this.driver = null;
    if (this.gunner === who) this.gunner = null;
  }

  seeker() { return this.gunner || this.driver; }

  // Direction the barrel (or nose gun) actually points right now.
  turretDir(out = new THREE.Vector3()) {
    if (!this.turret) return out.copy(this.aimDir);
    this.mesh.updateMatrixWorld(true);
    return out.set(0, 0, -1).transformDirection(this.turret.matrixWorld).normalize();
  }

  playerInput() {
    const i = this.game.input;
    return {
      throttle: (i.down('KeyW') ? 1 : 0) - (i.down('KeyS') ? 1 : 0),
      steer: (i.down('KeyA') ? 1 : 0) - (i.down('KeyD') ? 1 : 0),
      lift: (i.down('Space') ? 1 : 0) - (i.down('ShiftLeft') ? 1 : 0),
    };
  }

  playerAim() {
    // Aim at whatever the crosshair covers rather than the raw camera axis, so a
    // chase camera still puts shells on the reticle.
    const cam = this.game.camera;
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    const point = cam.position.clone().addScaledVector(dir, 240);
    const muzzle = this.muzzleWorld();
    return { dir: point.sub(muzzle).normalize() };
  }

  update(dt) {
    if (!this.alive) {
      this.respawn -= dt;
      if (this.respawn <= 0) this.respawnVehicle();
      return;
    }
    this.cd = Math.max(0, this.cd - dt);
    this.mgCd = Math.max(0, this.mgCd - dt);
    this.missileCd = Math.max(0, (this.missileCd || 0) - dt);
    const g = this.game;
    if (this.carried) { this.followCarrier(dt); return; }

    if (!this.crewed) {
      // Settle onto the ground, or float on the water.
      const gh = g.terrain.height(this.pos.x, this.pos.z);
      if (isWater(this.type)) {
        this.bobT = (this.bobT || 0) + dt;
        const amp = isShip(this.type) ? 0.16 : 0.07;
        this.pos.y = damp(this.pos.y, g.terrain.waterY + 0.1 + Math.sin(this.bobT * (isShip(this.type) ? 0.7 : 1.6)) * amp, 4, dt);
        this.mesh.rotation.x = damp(this.mesh.rotation.x, Math.sin(this.bobT * 0.6) * 0.012, 3, dt);
        this.mesh.rotation.z = damp(this.mesh.rotation.z, Math.cos(this.bobT * 0.5) * 0.015, 3, dt);
      } else if (this.type === 'plane') {
        const ground = this.groundUnder();
        this.airborne = this.pos.y > ground + 2;
        if (this.airborne) {
          // An abandoned plane glides down rather than hanging in the sky.
          this.speed = damp(this.speed, 42, 0.35, dt);
          this.pitch = damp(this.pitch, -0.22, 0.7, dt);
          this.pos.x -= Math.sin(this.yaw) * Math.cos(this.pitch) * this.speed * dt;
          this.pos.z -= Math.cos(this.yaw) * Math.cos(this.pitch) * this.speed * dt;
          this.pos.y += Math.sin(this.pitch) * this.speed * dt;
          const nh = g.terrain.height(this.pos.x, this.pos.z) + 1.35;
          if (this.pos.y <= nh) this.destroy('crash');
        } else {
          this.pos.y = damp(this.pos.y, ground, 8, dt);
        }
      } else if (this.type === 'heli') {
        // An empty helicopter the crew bailed out of autorotates down.
        this.speed = damp(this.speed, 0, 1.4, dt);
        this.pos.x -= Math.sin(this.yaw) * this.speed * dt;
        this.pos.z -= Math.cos(this.yaw) * this.speed * dt;
        this.pos.y = damp(this.pos.y, gh + 1.0, 1.1, dt);
        this.mesh.rotation.z = damp(this.mesh.rotation.z, 0.06, 2, dt);
        if (this.pos.y < gh + 1.4) this.pos.y = gh + 1.0;
      } else this.pos.y = damp(this.pos.y, gh, 8, dt);
      this.turretYaw = damp(this.turretYaw, 0, 1.5, dt);
      if (this.turret) this.turret.rotation.y = this.turretYaw;
      if (isShip(this.type)) this.updateAA(dt);
      this.sync();
      return;
    }

    const playerAboard = this.occupied;
    const crew = this.seeker();
    const isPlayerCrew = playerAboard && (this.driver === g.player || this.gunner === g.player);
    const ctl = this.driver === g.player ? this.playerInput()
      : this.driver && this.driver.vehicleDrive ? this.driver.vehicleDrive(this, dt)
      : { throttle: 0, steer: 0, lift: 0 };

    if (this.driver) {
      if (this.type === 'heli') this.updateHeli(dt, ctl);
      else if (this.type === 'plane') this.updatePlane(dt, ctl);
      else if (isShip(this.type)) this.updateShip(dt, ctl);
      else if (this.type === 'boat') this.updateBoat(dt, ctl);
      else this.updateGround(dt, ctl);
    } else {
      this.speed = damp(this.speed, 0, 2.5, dt);
    }
    if (isShip(this.type)) this.updateAA(dt);

    // Aim: the player aims with the camera, bots aim at their target.
    let aim = null;
    if (this.driver === g.player || this.gunner === g.player) aim = this.playerAim();
    else if (crew && crew.vehicleAim) aim = crew.vehicleAim(this);

    if (aim && aim.dir) this.aimDir.copy(aim.dir).normalize();

    if (this.turret && aim) {
      const d = this.aimDir;
      const wantYaw = clamp(wrapAngle(Math.atan2(-d.x, -d.z) - this.yaw), -2.7, 2.7);
      this.turretYaw = damp(this.turretYaw, wantYaw, 4.5, dt);
      this.turret.rotation.y = this.turretYaw;
      if (this.type === 'tank') {
        const wantPitch = clamp(Math.asin(clamp(d.y, -1, 1)), -0.12, 0.3);
        this.turretPitch = damp(this.turretPitch, wantPitch, 5, dt);
        this.turret.rotation.x = -this.turretPitch;
      }
      if (this.turret2) {
        const want2 = clamp(wrapAngle(Math.atan2(-d.x, -d.z) - this.yaw), -2.4, 2.4);
        this.turret2.rotation.y = damp(this.turret2.rotation.y, want2, 3.2, dt);
        if (isShip(this.type)) this.turret2.rotation.x = damp(this.turret2.rotation.x, -clamp(Math.asin(clamp(d.y, -1, 1)), -0.15, 0.5), 3, dt);
      }
    }

    const gh = g.terrain.height(this.pos.x, this.pos.z);
    if (isWater(this.type)) {
      this.bobT = (this.bobT || 0) + dt;
      const amp = isShip(this.type) ? 0.14 : 0.06;
      this.pos.y = damp(this.pos.y, g.terrain.waterY + 0.1 + Math.sin(this.bobT * (isShip(this.type) ? 0.7 : 1.6)) * amp, 5, dt);
    } else if (this.type !== 'heli' && this.type !== 'plane') {
      this.pos.y = damp(this.pos.y, gh, 10, dt);
    }
    this.sync();
    if (this.turret) this.mesh.updateMatrixWorld(true);

    if (isPlayerCrew) {
      const input = g.input;
      const slots = this.weaponSlots();
      for (let i = 0; i < Math.min(3, slots.length); i++) {
        if (input.wasPressed(`Digit${i + 1}`)) this.selectSlot(i);
      }
      const wheel = input.mouse.wheel;
      if (wheel && slots.length > 1) {
        this.selectSlot((this.vSlot + (wheel > 0 ? 1 : slots.length - 1)) % slots.length);
      }
      if (input.mouse.left && g.input.locked) this.fireSelected();
      // Right mouse pulls the station in slot two, or the coax gun if that is
      // the only other thing aboard.
      if (input.mouse.right && g.input.locked) {
        if (slots.length > 1) this.fireStation(1);
        else this.fireMG();
      }
      if (this.type === 'plane' && g.input.wasPressed('KeyG')) this.dropBomb();
    } else if (aim) {
      if (aim.fireMain && this.cd <= 0) this.fireMain(this.turretDir());
      if (aim.fireMG && this.mgCd <= 0) this.fireMG(this.aimDir);
    }
  }

  updateGround(dt, ctl) {
    const throttle = ctl.throttle || 0;
    const steer = ctl.steer || 0;
    const maxSpeed = this.type === 'tank' ? 11 : 21;
    const accel = this.type === 'tank' ? 4.5 : 9.5;

    this.speed += throttle * accel * dt;
    this.speed -= this.speed * 0.9 * dt;
    this.speed = clamp(this.speed, -maxSpeed * 0.4, maxSpeed);

    if (Math.abs(this.speed) > 0.4) {
      this.yaw += steer * (this.type === 'tank' ? 0.55 : 1.1) * dt * clamp(Math.abs(this.speed) / 6, 0.3, 1) * Math.sign(this.speed);
    }

    const nx = this.pos.x - Math.sin(this.yaw) * this.speed * dt;
    const nz = this.pos.z - Math.cos(this.yaw) * this.speed * dt;
    const gh = this.game.terrain.height(nx, nz);
    if (gh > this.game.terrain.waterY - 0.5 && this.game.terrain.slope(nx, nz) < 0.55) {
      this.pos.x = nx;
      this.pos.z = nz;
    } else {
      this.speed *= -0.15;
    }

    // Tilt with the terrain.
    const fw = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const rh = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const hf = this.game.terrain.height(this.pos.x + fw.x * 2.4, this.pos.z + fw.z * 2.4) - this.game.terrain.height(this.pos.x - fw.x * 2.4, this.pos.z - fw.z * 2.4);
    const hr = this.game.terrain.height(this.pos.x + rh.x * 1.6, this.pos.z + rh.z * 1.6) - this.game.terrain.height(this.pos.x - rh.x * 1.6, this.pos.z - rh.z * 1.6);
    this.mesh.rotation.x = damp(this.mesh.rotation.x, Math.atan2(hf, 4.8) * 0.9, 8, dt);
    this.mesh.rotation.z = damp(this.mesh.rotation.z, -Math.atan2(hr, 3.2) * 0.9, 8, dt);
    this.mesh.position.y = this.pos.y;
  }

  updateBoat(dt, ctl) {
    const g = this.game;
    const throttle = ctl.throttle || 0;
    const steer = ctl.steer || 0;
    const maxSpeed = 26;

    this.speed += throttle * 8.5 * dt;
    this.speed -= this.speed * 0.85 * dt;
    this.speed = clamp(this.speed, -maxSpeed * 0.32, maxSpeed);

    if (Math.abs(this.speed) > 0.3) {
      this.yaw += steer * 0.9 * dt * clamp(Math.abs(this.speed) / 9, 0.3, 1) * Math.sign(this.speed);
    }

    const nx = this.pos.x - Math.sin(this.yaw) * this.speed * dt;
    const nz = this.pos.z - Math.cos(this.yaw) * this.speed * dt;
    const hAhead = g.terrain.height(nx, nz);
    // Boats only make way in water; running aground scrubs speed off fast.
    if (hAhead < g.terrain.waterY - 0.45) {
      this.pos.x = clamp(nx, -g.terrain.half + 12, g.terrain.half - 12);
      this.pos.z = clamp(nz, -g.terrain.half + 12, g.terrain.half - 12);
    } else {
      this.speed *= 0.22;
    }

    this.bobT = (this.bobT || 0) + dt;
    const plane = clamp(Math.abs(this.speed) / maxSpeed, 0, 1);
    this.mesh.rotation.x = damp(this.mesh.rotation.x, -plane * 0.06 + Math.sin(this.bobT * 1.6) * 0.012, 4, dt);
    this.mesh.rotation.z = damp(this.mesh.rotation.z, steer * plane * 0.16 + Math.cos(this.bobT * 1.2) * 0.018, 4, dt);
    this.mesh.position.set(this.pos.x, this.pos.y, this.pos.z);

    if (plane > 0.25 && Math.random() < plane * 0.5) {
      g.effects?.spray?.(this.pos.clone().setY(g.terrain.waterY + 0.1));
    }
  }

  updateHeli(dt, ctl) {
    const throttle = ctl.throttle || 0;
    const yawIn = ctl.steer || 0;
    const lift = ctl.lift || 0;

    this.yaw += yawIn * 1.1 * dt;
    this.speed = damp(this.speed, throttle * 34, 1.4, dt);
    this.vy = damp(this.vy, lift * 9, 2.2, dt);

    this.pos.x -= Math.sin(this.yaw) * this.speed * dt;
    this.pos.z -= Math.cos(this.yaw) * this.speed * dt;
    this.pos.y += this.vy * dt;

    const gh = this.game.terrain.height(this.pos.x, this.pos.z) + 1.0;
    if (this.pos.y < gh) {
      const impact = Math.max(0, -this.vy);
      this.pos.y = gh;
      this.vy = Math.max(0, this.vy);
      if (impact > 8) this.damage(impact * 4, 'crash');
    }

    this.mesh.rotation.x = damp(this.mesh.rotation.x, -throttle * 0.18, 3, dt);
    this.mesh.rotation.z = damp(this.mesh.rotation.z, yawIn * 0.16, 3, dt);
    this.mesh.position.set(this.pos.x, this.pos.y, this.pos.z);

    if (this.rotor) this.rotor.rotation.y += dt * 32;
    if (this.tailRotor) this.tailRotor.rotation.x += dt * 40;
  }

  updatePlane(dt, ctl) {
    const g = this.game;
    const throttle = ctl.throttle || 0;
    const steer = ctl.steer || 0;
    const terrainH = g.terrain.height(this.pos.x, this.pos.z);
    const deckH = g.platformY ? g.platformY(this.pos.x, this.pos.z) : -Infinity;
    const onDeck = deckH > terrainH + 2;
    const ground = (onDeck ? deckH : terrainH) + 1.35;
    const onGround = this.pos.y <= ground + 1.2 && !this.airborne;

    if (onGround) {
      // Take-off roll. A catapult shot on a carrier deck is much shorter and
      // more violent than a runway run.
      this.speed = damp(this.speed, throttle > 0 ? (onDeck ? 72 : 64) : 0, onDeck ? 0.34 : 0.55, dt);
      if (throttle > 0) this.speed = Math.max(this.speed, Math.min(onDeck ? 62 : 54, this.speed + (onDeck ? 30 : 20) * dt));
      this.pitch = damp(this.pitch, 0, 4, dt);
      this.roll = damp(this.roll, 0, 4, dt);
      if (Math.abs(this.speed) > 3) this.yaw += steer * 0.55 * dt * clamp(this.speed / 40, 0.2, 1);
      const nx = this.pos.x - Math.sin(this.yaw) * this.speed * dt;
      const nz = this.pos.z - Math.cos(this.yaw) * this.speed * dt;
      const nh = g.terrain.height(nx, nz);
      const nd = g.platformY ? g.platformY(nx, nz) : -Infinity;
      if (onDeck) {
        // Rolling along the flight deck: the sea underneath is irrelevant.
        this.pos.x = nx; this.pos.z = nz;
        if (nd < this.pos.y - 4 || nd === -Infinity) {
          // Ran off the bow: the cat shot ends and the jet flies.
          this.airborne = true;
          this.pos.y += 2.4;
          this.pitch = 0.14;
          this.speed = Math.max(this.speed, 58);
        } else {
          this.pos.y = damp(this.pos.y, nd + 1.35, 10, dt);
        }
      } else if (nh > g.terrain.waterY - 8 && g.terrain.slope(nx, nz) < 0.5) {
        this.pos.x = nx; this.pos.z = nz;
        this.pos.y = damp(this.pos.y, nh + 1.35, 8, dt);
        if (this.speed > 52) {
          this.airborne = true;
          this.pos.y = nh + 3.4;
          this.pitch = 0.16;
        }
      } else if (this.speed > 46) {
        // Rotate over a shoreline or a jetty instead of stopping dead.
        this.airborne = true;
        this.pos.x = nx; this.pos.z = nz;
        this.pos.y = Math.max(this.pos.y, g.terrain.waterY) + 3.4;
        this.pitch = 0.16;
      } else {
        this.speed *= 0.55;
      }
      if (!this.airborne) {
        this.mesh.rotation.set(0, this.yaw, 0);
        this.mesh.position.copy(this.pos);
        this.bombCd = Math.max(0, (this.bombCd || 0) - dt);
        return;
      }
    }

    this.airborne = true;
    // Energy: a climb bleeds speed, a dive buys it back, throttle adds thrust.
    const speedTarget = 52 + throttle * 78;
    this.speed = damp(this.speed, speedTarget, 0.9, dt);
    this.speed = clamp(this.speed - Math.sin(this.pitch) * 24 * dt, 26, 178);
    this.pitch = damp(this.pitch, clamp((ctl.lift || 0) * 0.34, -0.4, 0.4), 2.6, dt);
    this.roll = damp(this.roll, clamp(steer * 0.95, -0.95, 0.95), 2.2, dt);
    // Bank turns the aircraft, but the turn rate is limited by airspeed: slow
    // jets need a wide arc, fast ones can pull hard.
    this.yaw += this.roll * 1.25 * dt * clamp(this.speed / 92, 0.15, 1.2);

    // The velocity vector lags the nose, so hard turns drift sideways rather
    // than snapping the jet onto rails.
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const nx = -Math.sin(this.yaw) * cp, nz = -Math.cos(this.yaw) * cp;
    this.flightX = damp(this.flightX === undefined ? nx : this.flightX, nx, 3.1, dt);
    this.flightZ = damp(this.flightZ === undefined ? nz : this.flightZ, nz, 3.1, dt);
    const fl = Math.hypot(this.flightX, this.flightZ) || 1;
    this.pos.x += (this.flightX / fl) * this.speed * dt;
    this.pos.z += (this.flightZ / fl) * this.speed * dt;
    this.pos.y += sp * this.speed * dt;
    if (this.speed < 46) this.pos.y -= (46 - this.speed) * 0.22 * dt;

    const gh = g.terrain.height(this.pos.x, this.pos.z);
    const floor = Math.max(gh, g.terrain.waterY > -30 ? g.terrain.waterY : gh) + 1.5;
    if (this.pos.y < floor) {
      this.pos.y = floor;
      this.damage(260, 'crash');
      return;
    }
    if (this.pos.y > 340) this.pos.y = 340;
    if (Math.abs(this.pos.x) > g.terrain.half - 12 || Math.abs(this.pos.z) > g.terrain.half - 12) {
      // Turn back over the battlefield instead of leaving the map.
      this.yaw += 1.1 * dt;
      this.pos.x = clamp(this.pos.x, -g.terrain.half + 12, g.terrain.half - 12);
      this.pos.z = clamp(this.pos.z, -g.terrain.half + 12, g.terrain.half - 12);
    }

    this.mesh.rotation.set(this.pitch, this.yaw, this.roll);
    this.mesh.position.copy(this.pos);
    this.bombCd = Math.max(0, (this.bombCd || 0) - dt);
  }

  updateShip(dt, ctl) {
    const g = this.game;
    const t = g.terrain;
    const throttle = ctl.throttle || 0;
    let steer = ctl.steer || 0;
    const maxSpeed = this.type === 'carrier' ? 9 : this.type === 'cruiser' ? 13 : this.type === 'submarine' ? 11 : 16;
    const accel = this.type === 'carrier' ? 2.0 : this.type === 'cruiser' ? 2.4 : this.type === 'submarine' ? 2.2 : 3.0;
    const turnRate = this.type === 'carrier' ? 0.05 : this.type === 'cruiser' ? 0.08 : this.type === 'submarine' ? 0.1 : 0.11;
    const draft = this.type === 'carrier' ? 4.2 : this.type === 'cruiser' ? 3.2 : this.type === 'submarine' ? 3.0 : 2.4;

    // A submarine can slip under the surface, which hides it from gunfire.
    if (this.type === 'submarine') {
      const dive = -(ctl.lift || 0);
      this.subDepth = clamp(this.subDepth + dive * 4 * dt, 0, 9);
      this.pos.y = t.waterY + 0.1 - this.subDepth;
    }

    this.speed += throttle * accel * dt;
    this.speed -= this.speed * 0.32 * dt;
    this.speed = clamp(this.speed, -maxSpeed * 0.22, maxSpeed);

    if (Math.abs(this.speed) > 0.3) {
      this.yaw += steer * turnRate * dt * clamp(Math.abs(this.speed) / 4, 0.25, 1) * Math.sign(this.speed);
    }

    // Probes well ahead of the bow: a big hull cannot turn in a boat length.
    let danger = 0;
    for (const len of [this.radius * 0.9, this.radius * 1.7, this.radius * 2.6]) {
      const ax = this.pos.x - Math.sin(this.yaw) * len;
      const az = this.pos.z - Math.cos(this.yaw) * len;
      if (t.height(ax, az) > t.waterY - draft) { danger = len; break; }
    }
    if (danger) {
      const side = this.radius * 1.4;
      const lx = this.pos.x + Math.cos(this.yaw) * side, lz = this.pos.z - Math.sin(this.yaw) * side;
      const rx = this.pos.x - Math.cos(this.yaw) * side, rz = this.pos.z + Math.sin(this.yaw) * side;
      const lDepth = t.height(lx, lz), rDepth = t.height(rx, rz);
      steer = lDepth <= rDepth ? 1 : -1;
      this.speed *= 0.86;
      this.pos.x += Math.cos(this.yaw) * steer * 1.4 * dt * (this.type === 'carrier' ? 0.5 : 1);
      this.pos.z -= Math.sin(this.yaw) * steer * 1.4 * dt * (this.type === 'carrier' ? 0.5 : 1);
    }

    const nx = this.pos.x - Math.sin(this.yaw) * this.speed * dt;
    const nz = this.pos.z - Math.cos(this.yaw) * this.speed * dt;
    if (t.height(nx, nz) < t.waterY - draft * 0.65) {
      this.pos.x = clamp(nx, -t.half + this.radius, t.half - this.radius);
      this.pos.z = clamp(nz, -t.half + this.radius, t.half - this.radius);
    } else {
      // Touching the bottom scrubs way off and the ship heels back.
      this.speed *= 0.35;
      this.roll = damp(this.roll, 0, 2, dt);
    }

    this.bobT = (this.bobT || 0) + dt;
    const planeF = clamp(Math.abs(this.speed) / maxSpeed, 0, 1);
    this.mesh.rotation.x = damp(this.mesh.rotation.x, -planeF * 0.012 + Math.sin(this.bobT * 0.7) * 0.008, 2.5, dt);
    this.mesh.rotation.z = damp(this.mesh.rotation.z, steer * planeF * (this.type === 'carrier' ? 0.012 : 0.03) + Math.cos(this.bobT * 0.5) * 0.006, 2.5, dt);
    this.mesh.position.set(this.pos.x, this.pos.y, this.pos.z);
  }

  // Close-in weapon systems: ships defend themselves against aircraft even with
  // nobody in the gunner seat.
  updateAA(dt) {
    this.aaCd -= dt;
    if (this.aaCd > 0 || !this.alive) return;
    this.aaCd = rand(1.1, 0.6);
    const g = this.game;
    let best = null, bd = 300;
    for (const v of g.vehicles) {
      if (v === this || !v.alive || v.team === this.team) continue;
      if (v.type !== 'plane' && v.type !== 'heli') continue;
      // Only engage aircraft that are actually up and flying: a jet warming up
      // on the runway is not a threat and should not be sniped at spawn.
      if (v.type === 'plane' && !v.airborne) continue;
      const alt = v.pos.y - this.game.terrain.height(v.pos.x, v.pos.z);
      if (alt < 35) continue;
      const d = v.pos.distanceTo(this.pos);
      if (d < bd) { bd = d; best = v; }
    }
    if (!best) return;
    const origin = this.pos.clone().setY(this.pos.y + this.muzzleY + 1.2);
    const lead = best.pos.clone().addScaledVector(new THREE.Vector3(0, 0, 0), 0);
    if (best.speed) {
      const tof = bd / 700;
      lead.x -= Math.sin(best.yaw || 0) * (best.speed || 0) * tof;
      lead.z -= Math.cos(best.yaw || 0) * (best.speed || 0) * tof;
    }
    const dir = lead.sub(origin).normalize();
    dir.x += rand(0.045, -0.045); dir.y += rand(0.045, -0.045); dir.z += rand(0.045, -0.045);
    g.effects.bullet({
      pos: origin, dir, speed: 720, damage: 4, team: this.team, owner: this,
      tracer: true, weapon: 'mg', antiAir: true,
    });
    g.effects.muzzleFlash(origin, dir);
  }

  dropBomb() {
    if (this.bombCd > 0 || !this.alive) return;
    if (this.type === 'plane' && this.bombs <= 0) {
      if (this.driver === this.game.player) this.game.hud?.toast('No bombs left');
      return;
    }
    if (this.type === 'plane') this.bombs--;
    const g = this.game;
    this.bombCd = 2.6;
    const owner = this.driver || this.gunner || g.player;
    const pos = this.pos.clone().setY(this.pos.y - 1.8);
    const dir = new THREE.Vector3(0, -1, 0).addScaledVector(new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), 0.35).normalize();
    g.effects.rocket(pos, dir, { speed: 55, radius: 15, damage: 380, team: this.team, owner });
    g.audio.click();
  }

  // Floor under an aircraft: terrain, or a flight deck when it is parked on one.
  groundUnder() {
    const g = this.game;
    let h = g.terrain.height(this.pos.x, this.pos.z);
    if (g.platformY) {
      const p = g.platformY(this.pos.x, this.pos.z);
      if (p > h) h = p;
    }
    // A shallow helicopter pad or carrier deck must not be read from below.
    return h + 1.35;
  }

  // Parked aircraft ride their carrier until somebody straps in.
  followCarrier() {
    const c = this.carried;
    if (!c || !c.alive) { this.carried = null; return; }
    const slot = this.deckSlot || { x: 0, z: 0, ry: 0 };
    const cw = Math.cos(c.yaw), sw = Math.sin(c.yaw);
    this.pos.x = c.pos.x + slot.x * cw + slot.z * sw;
    this.pos.z = c.pos.z - slot.x * sw + slot.z * cw;
    this.pos.y = c.pos.y + 9.6;
    this.yaw = c.yaw + (slot.ry || 0);
    this.speed = 0;
    this.airborne = false;
    this.mesh.rotation.set(0, this.yaw, 0);
    this.mesh.position.copy(this.pos);
  }

  releaseFromDeck() {
    const c = this.carried;
    if (!c) return;
    this.carried = null;
    this.pos.y = c.pos.y + 9.6;
    this.airborne = false;
    this.speed = 0;
  }

  // Air-to-air missile: locks the nearest enemy aircraft inside a forward cone.
  fireMissile(dirArg) {
    if (!this.alive || this.missiles <= 0 || this.missileCd > 0) return;
    const g = this.game;
    this.missiles--;
    this.missileCd = 2.8;
    const owner = this.driver || this.gunner || g.player;
    const dir = new THREE.Vector3();
    if (dirArg) dir.copy(dirArg).normalize();
    else dir.set(0, 0, -1).applyQuaternion(this.mesh.quaternion).normalize();
    let target = null, best = 1500;
    for (const v of g.vehicles) {
      if (!v.alive || v === this || v.team === this.team || !isAir(v.type)) continue;
      const d = v.pos.distanceTo(this.pos);
      if (d > best) continue;
      const to = v.pos.clone().sub(this.pos).normalize();
      if (to.dot(dir) > 0.5) { best = d; target = v; }
    }
    const pos = this.muzzleWorld().add(new THREE.Vector3(0, -0.3, 0));
    g.effects.rocket(pos, dir, {
      speed: 300, radius: 11, damage: 210, team: this.team, owner,
      homing: 1.8, target,
    });
    const m = (this.missileMeshes || []).find((mm) => mm.visible);
    if (m) m.visible = false;
    g.audio.burst({ dur: 0.7, freq: 320, gain: 0.22, pos, sweep: 1.8 });
    if (this.driver === g.player) g.hud?.toast(`MISSILES ${this.missiles}`, 'eagle');
  }

  // Helicopter rocket pods: a pair of unguided rockets per trigger pull.
  fireRockets(dirArg) {
    if (this.rockets <= 0) {
      if (this.driver === this.game.player) this.game.hud?.toast('Rocket pods empty');
      this.mgCd = 0.5;
      return;
    }
    this.rockets = Math.max(0, this.rockets - 2);
    const g = this.game;
    this.mgCd = 0.42;
    const owner = this.driver || this.gunner || g.player;
    const dir = new THREE.Vector3();
    if (dirArg) dir.copy(dirArg).normalize();
    else g.camera.getWorldDirection(dir);
    const side = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    for (const sgn of [-1, 1]) {
      const pos = this.pos.clone().add(new THREE.Vector3(0, 1.1, 0)).addScaledVector(side, sgn * 1.75).addScaledVector(fwd, 2.4);
      const d = dir.clone();
      d.x += rand(0.02, -0.02); d.y += rand(0.02, -0.02);
      g.effects.rocket(pos, d, { speed: 135, radius: 9, damage: 145, team: this.team, owner });
    }
    g.audio.burst({ dur: 0.5, freq: 260, gain: 0.22, pos: this.pos, sweep: 0.8 });
    if (this.driver === g.player) g.player.viewKick.z += 0.05;
  }

  torpedoTarget(dir) {
    let best = null, bd = 720;
    for (const v of this.game.vehicles) {
      if (!v.alive || v === this || v.team === this.team) continue;
      if (!isShip(v.type) && v.type !== 'boat') continue;
      const d = v.pos.distanceTo(this.pos);
      if (d > bd) continue;
      const to = v.pos.clone().sub(this.pos).normalize();
      if (to.dot(dir) < 0.4) continue;
      bd = d; best = v;
    }
    return best;
  }

  muzzleWorld(out = new THREE.Vector3()) {
    if (this.type === 'tank') {
      this.mesh.updateMatrixWorld(true);
      return this.turret.localToWorld(out.set(0, 0.2, -this.barrelLen - 0.4));
    }
    if (this.type === 'heli') {
      return out.set(this.pos.x, this.pos.y + 1.2, this.pos.z);
    }
    if (this.type === 'plane') {
      return out.set(this.pos.x, this.pos.y + 1.3, this.pos.z)
        .addScaledVector(new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), 6.2);
    }
    if (isShip(this.type) && this.turret) {
      this.mesh.updateMatrixWorld(true);
      return this.turret.localToWorld(out.set(0, 1.3, -(this.barrelLen || 6)));
    }
    if (this.type === 'boat' && this.turret) {
      this.mesh.updateMatrixWorld(true);
      return this.turret.localToWorld(out.set(0, 0.5, -0.75));
    }
    this.mesh.updateMatrixWorld(true);
    return this.turret.localToWorld(out.set(0, 0.42, -0.68));
  }

  // Weapon stations exposed to the driver, in slot order.
  weaponSlots() {
    switch (this.type) {
      case 'tank':
        return [{ key: 'cannon', label: '120 mm Cannon', short: 'CANNON' },
          { key: 'mg', label: 'Coaxial MG', short: 'COAX' }];
      case 'plane':
        return [{ key: 'gun', label: '20 mm Cannon', short: 'CANNON' },
          { key: 'missile', label: 'Air-to-Air Missile', short: 'AAM' },
          { key: 'bomb', label: 'Bomb', short: 'BOMB' }];
      case 'heli':
        return [{ key: 'gun', label: 'Nose Cannon', short: 'CANNON' },
          { key: 'rocket', label: 'Rocket Pods', short: 'ROCKETS' }];
      case 'submarine':
        return [{ key: 'torpedo', label: 'Torpedo Tubes', short: 'TORPEDO' },
          { key: 'mg', label: 'Deck Gun', short: 'DECK GUN' }];
      case 'carrier':
        return [{ key: 'ciws', label: 'CIWS', short: 'CIWS' }];
      default:
        if (isShip(this.type)) {
          return [{ key: 'main', label: 'Main Battery', short: 'MAIN' },
            { key: 'aa', label: 'Secondary Battery', short: 'SECONDARY' }];
        }
        return [{ key: 'mg', label: 'Machine Gun', short: 'MG' }];
    }
  }

  stationAmmo(slot = this.vSlot) {
    const st = this.weaponSlots()[slot];
    if (!st) return Infinity;
    switch (st.key) {
      case 'missile': return this.missiles;
      case 'bomb': return this.bombs;
      case 'rocket': return this.rockets;
      case 'torpedo': return this.torpedoes;
      case 'cannon': return this.shells;
      default: return Infinity;
    }
  }

  selectSlot(i) {
    const slots = this.weaponSlots();
    if (!slots.length) return;
    const next = clamp(i, 0, slots.length - 1);
    if (next === this.vSlot) return;
    this.vSlot = next;
    if (this.driver === this.game.player) {
      this.game.hud?.toast(slots[next].label);
      this.game.audio.click();
    }
  }

  fireStation(slot, dirArg) {
    const st = this.weaponSlots()[slot];
    if (!st) return;
    if (st.key === 'missile') { this.fireMissile(dirArg); return; }
    if (st.key === 'bomb') { this.dropBomb(); return; }
    if (st.key === 'rocket') { this.fireRockets(dirArg); return; }
    if (st.key === 'mg' && this.type !== 'tank' && this.type !== 'submarine') { this.fireMG(dirArg); return; }
    this.fireMain(dirArg);
  }

  // What the mouse trigger does for the driver's selected station.
  fireSelected(dirArg) {
    const st = this.weaponSlots()[this.vSlot];
    if (!st) return;
    if (st.key === 'missile') { this.fireMissile(dirArg); return; }
    if (st.key === 'bomb') { this.dropBomb(); return; }
    if (st.key === 'rocket') { this.fireRockets(dirArg); return; }
    if (st.key === 'mg' && this.type !== 'tank' && this.type !== 'submarine') { this.fireMG(dirArg); return; }
    this.fireMain(dirArg);
  }

  fireMain(dirArg) {
    const g = this.game;
    const owner = this.gunner || this.driver || g.player;
    const playerFiring = owner === g.player;
    const dir = new THREE.Vector3();
    if (this.type === 'tank' && this.turret) this.turretDir(dir);
    else if (dirArg) dir.copy(dirArg).normalize();
    else g.camera.getWorldDirection(dir);
    const muzzle = this.muzzleWorld();
    if (this.type === 'plane') {
      this.cd = 0.09;
      const d = dir.clone();
      const spread = 0.011;
      d.x += rand(spread, -spread); d.y += rand(spread, -spread); d.z += rand(spread, -spread);
      g.effects.bullet({
        pos: muzzle, dir: d, speed: 900, damage: 12, team: this.team, owner,
        tracer: true, weapon: 'mg',
      });
      g.effects.muzzleFlash(muzzle, dir);
      g.audio.gunshot('lmg', this.pos);
      return;
    }
    if (this.type === 'carrier') {
      // CIWS only: the carrier fights through its air wing and escorts.
      this.cd = 0.12;
      const d = dir.clone();
      d.x += rand(0.01, -0.01); d.y += rand(0.01, -0.01);
      g.effects.bullet({ pos: muzzle, dir: d, speed: 760, damage: 12, team: this.team, owner, tracer: true, weapon: 'mg' });
      g.effects.muzzleFlash(muzzle, dir);
      return;
    }
    if (this.type === 'submarine') {
      if (this.torpedoes <= 0) {
        this.cd = 1.5;
        if (playerFiring) { g.audio.click(); g.hud?.toast('Tubes empty'); }
        return;
      }
      this.torpedoes--;
      this.cd = playerFiring ? 8 : rand(13, 9);
      this.torpSide = -(this.torpSide || 1);
      const d = dir.clone();
      const side = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).multiplyScalar(this.torpSide * 0.05);
      d.add(side).normalize();
      const pos = this.pos.clone().setY(this.pos.y - 1.2).addScaledVector(d, 20);
      g.effects.rocket(pos, d, {
        speed: 38, radius: 15, damage: 460, team: this.team, owner,
        homing: 0.9, target: this.torpedoTarget(dir), wake: true,
      });
      g.audio.gunshot('sniper', this.pos);
      g.audio.burst({ dur: 0.9, freq: 220, gain: 0.2, pos, sweep: 0.5 });
      if (playerFiring) g.player.viewKick.z += 0.06;
      return;
    }
    if (isShip(this.type)) {
      const heavy = this.type === 'cruiser';
      this.cd = playerFiring ? (heavy ? 3.0 : 2.0) : rand(heavy ? 5.2 : 3.4, heavy ? 3.6 : 2.4);
      g.effects.bullet({
        pos: muzzle, dir, speed: 280, damage: 0, team: this.team, owner,
        tracer: true, gravity: 3.2, weapon: 'cannon',
        explode: { radius: heavy ? 13 : 8, damage: heavy ? 330 : 190 },
      });
      g.effects.muzzleFlash(muzzle, dir, true);
      g.audio.gunshot('sniper', this.pos);
      g.audio.explosion(muzzle);
      if (playerFiring) { g.player.viewKick.z += 0.1; g.player.pitch += 0.02; }
      return;
    }
    if (this.type === 'tank') {
      if (this.shells <= 0) {
        this.cd = 1.2;
        if (playerFiring) { g.audio.click(); g.hud?.toast('Rack empty'); }
        return;
      }
      this.shells--;
      this.cd = playerFiring ? 3.4 : rand(4.6, 3.2);
      g.effects.bullet({
        pos: muzzle, dir, speed: 320, damage: 0, team: this.team, owner,
        tracer: true, gravity: 2.5, weapon: 'cannon',
        explode: { radius: 9, damage: 260 },
      });
      g.effects.muzzleFlash(muzzle, dir, true);
      g.audio.gunshot('sniper', this.pos);
      if (playerFiring) { g.player.viewKick.z += 0.14; g.player.pitch += 0.045; }
    } else {
      this.cd = 0.11;
      const spread = playerFiring ? 0.006 : 0.012;
      const d = dir.clone();
      d.x += rand(spread, -spread); d.y += rand(spread, -spread);
      g.effects.bullet({ pos: muzzle, dir: d, speed: 780, damage: 26, team: this.team, owner, tracer: true, weapon: 'mg' });
      g.effects.muzzleFlash(muzzle, dir);
      g.audio.gunshot('lmg', this.pos);
    }
  }

  fireMG(dirArg) {
    if (this.type === 'plane') {
      if (this.airborne && this.missiles > 0) this.fireMissile(dirArg);
      else this.dropBomb();
      return;
    }
    if (this.type === 'heli') {
      this.fireRockets(dirArg);
      return;
    }
    if (isShip(this.type)) {
      const g = this.game;
      const owner = this.gunner || this.driver || g.player;
      const dir = new THREE.Vector3();
      if (dirArg) dir.copy(dirArg).normalize();
      else g.camera.getWorldDirection(dir);
      if (this.turret2) {
        this.mesh.updateMatrixWorld(true);
        this.muzzleWorld(); // keep matrices fresh for the secondary mount
      }
      const origin = this.pos.clone().setY(this.pos.y + this.muzzleY + 1.6);
      this.mgCd = 0.14;
      dir.x += rand(0.014, -0.014); dir.y += rand(0.014, -0.014);
      g.effects.bullet({ pos: origin, dir, speed: 820, damage: 15, team: this.team, owner, tracer: true, weapon: 'mg', antiAir: true });
      g.effects.muzzleFlash(origin, dir);
      g.audio.gunshot('lmg', this.pos);
      return;
    }
    if (this.type !== 'tank') {
      this.fireMain(dirArg);
      return;
    }
    const g = this.game;
    const owner = this.gunner || this.driver || g.player;
    const playerFiring = owner === g.player;
    const dir = new THREE.Vector3();
    if (dirArg) dir.copy(dirArg).normalize();
    else g.camera.getWorldDirection(dir);
    const muzzle = this.muzzleWorld().add(new THREE.Vector3(0, 0.6, 0));
    this.mgCd = 0.09;
    dir.x += rand(0.008, -0.008); dir.y += rand(0.008, -0.008);
    g.effects.bullet({ pos: muzzle, dir, speed: 800, damage: 22, team: this.team, owner, tracer: true, weapon: 'mg' });
    g.effects.muzzleFlash(muzzle, dir);
    g.audio.gunshot('lmg', this.pos);
    if (playerFiring) g.player.viewKick.x += 0.02;
  }

  damage(amount, source = 'hit') {
    if (!this.alive) return;
    this.hp -= amount;
    if (this.hp <= 0) this.destroy(source);
  }

  destroy(source) {
    if (!this.alive) return;
    this.alive = false;
    this.respawn = isShip(this.type) ? 110 : this.type === 'plane' ? 55 : 45;
    const blast = isShip(this.type) ? 26 : this.type === 'plane' ? 15 : 11;
    this.game.effects.explode(this.pos.clone().setY(this.pos.y + (isShip(this.type) ? 4 : 1)), blast, 180, null, null);
    if (this.type === 'plane' && this.game.player.pos.distanceTo(this.pos) < 40) {
      this.game.hud?.toast('PLANE DOWN', 'raven');
    }
    const crew = [this.driver, this.gunner].filter(Boolean);
    this.driver = null;
    this.gunner = null;
    for (const c of crew) {
      if (c === this.game.player) this.game.exitVehicle(true);
      else if (c.leaveVehicle) c.leaveVehicle(true);
    }
    if (this.game.player.pos.distanceTo(this.pos) < 8) this.game.player.takeDamage(60, this.pos, null);
    this.mesh.visible = false;
    this.game.hud?.toast(`${this.type.toUpperCase()} destroyed`);
  }

  respawnVehicle() {
    this.alive = true;
    this.hp = this.maxHp;
    this.vSlot = 0;
    this.missiles = this.type === 'plane' ? 6 : 0;
    this.bombs = this.type === 'plane' ? 4 : 0;
    this.rockets = this.type === 'heli' ? 14 : 0;
    this.torpedoes = this.type === 'submarine' ? 4 : 0;
    this.shells = this.type === 'tank' ? 21 : 0;
    this.mesh.visible = true;
    this.speed = 0;
    this.vy = 0;
    if (isWater(this.type)) this.pos.y = this.game.terrain.waterY + 0.1;
    else this.pos.y = this.game.terrain.height(this.pos.x, this.pos.z) + (this.type === 'plane' ? 1.35 : 0);
    this.pitch = 0;
    this.roll = 0;
    this.airborne = false;
    this.mesh.rotation.set(0, this.yaw, 0);
    this.sync();
  }

  get turretAngle() { return this.yaw + this.turretYaw; }
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export class VehicleManager {
  constructor(game) {
    this.game = game;
    this.vehicles = [];
  }

  spawn(map, flags) {
    const bases = [flags[0], flags[flags.length - 1]];
    bases.forEach((f, i) => {
      const team = i === 0 ? 'eagle' : 'raven';
      const sign = i === 0 ? 1 : -1;
      // Nudge a parked vehicle onto dry, gentle ground: some islands have a
      // lagoon cutting straight through the apron offsets.
      const drySpot = (x, z) => {
        const t = this.game.terrain;
        for (let r = 0; r <= 150; r += 6) {
          for (let a = 0; a < 8; a++) {
            const ang = (a / 8) * Math.PI * 2;
            const px = x + Math.cos(ang) * r, pz = z + Math.sin(ang) * r;
            if (t.height(px, pz) > t.waterY + 0.8 && t.slope(px, pz) < 0.4) return [px, pz];
          }
        }
        return [x, z];
      };
      const mk = (type, dx, dz, yaw) => {
        const [x, z] = drySpot(f.x + dx, f.z + dz);
        const v = new Vehicle(this.game, type, team, new THREE.Vector3(x, this.game.terrain.height(x, z), z), yaw);
        this.vehicles.push(v);
      };
      mk('tank', 12, -8 * sign, i === 0 ? 0 : Math.PI);
      mk('tank', -13, -6 * sign, i === 0 ? 0 : Math.PI);
      mk('jeep', 2, 10 * sign, i === 0 ? 0 : Math.PI);
      mk('jeep', -2, 18 * sign, i === 0 ? 0 : Math.PI);
      mk('heli', 26, 30 * sign, i === 0 ? 0 : Math.PI);
      // Aircraft sit on the apron, nose towards the middle of the map.
      const apronYaw = Math.atan2(-(0 - (f.x + 38)), -(0 - (f.z - 34 * sign)));
      for (const [dx, dz] of [[38, -34 * sign], [52, -34 * sign]]) {
        const [ax, az] = drySpot(f.x + dx, f.z + dz);
        const v = new Vehicle(this.game, 'plane', team,
          new THREE.Vector3(ax, this.game.terrain.height(ax, az) + 1.35, az), apronYaw);
        this.vehicles.push(v);
      }

      // Boats live on the nearest water and face the middle of the map.
      const water = this.waterNear(f.x, f.z, 340);
      if (water) {
        const yawToCentre = Math.atan2(-(0 - water.x), -(0 - water.z));
        for (const off of [0, 9]) {
          const bx = water.x + Math.cos(yawToCentre + Math.PI / 2) * off;
          const bz = water.z + Math.sin(yawToCentre + Math.PI / 2) * off;
          const v = new Vehicle(this.game, 'boat', team, new THREE.Vector3(bx, this.game.terrain.waterY + 0.1, bz), yawToCentre);
          this.vehicles.push(v);
        }
      }
    });

    // Capital ships and submarines are moored at each team's port, laid out in
    // the bay so a carrier has sea room to turn and launch.
    const used = [];
    const half = this.game.terrain.half;
    const freeSpot = (x, z, gap) => used.every((u) => Math.hypot(u.x - x, u.z - z) > gap);
    const putShip = (type, team, cx, cz, gap) => {
      const t = this.game.terrain;
      const need = type === 'carrier' ? 7 : type === 'submarine' ? 5 : 4.5;
      for (let r = 0; r <= 320; r += 24) {
        for (let a = 0; a < 14; a++) {
          const ang = (a / 14) * Math.PI * 2 + r * 0.07;
          const x = cx + Math.cos(ang) * r, z = cz + Math.sin(ang) * r;
          if (Math.abs(x) > half - 42 || Math.abs(z) > half - 42) continue;
          if (!freeSpot(x, z, gap)) continue;
          if (t.waterY - t.height(x, z) < need) continue;
          let clear = true;
          for (let k = 0; k < 6; k++) {
            const ka = (k / 6) * Math.PI * 2;
            const sx = x + Math.cos(ka) * (type === 'carrier' ? 70 : 40);
            const sz = z + Math.sin(ka) * (type === 'carrier' ? 70 : 40);
            if (t.height(sx, sz) > t.waterY - 3.2) { clear = false; break; }
          }
          if (!clear) continue;
          const yaw = Math.atan2(-(0 - x), -(0 - z));
          const v = new Vehicle(this.game, type, team, new THREE.Vector3(x, t.waterY + 0.1, z), yaw);
          this.vehicles.push(v);
          used.push({ x, z });
          return v;
        }
      }
      return null;
    };
    const ports = this.game.world.ports || [];
    for (const team of ['eagle', 'raven']) {
      const port = ports.find((p) => p.team === team);
      const base = team === 'eagle' ? flags[0] : flags[flags.length - 1];
      const anchor = port ? port.water : base;
      const spots = [[anchor.x, anchor.z]];
      if (base && (base.x !== anchor.x || base.z !== anchor.z)) spots.push([base.x, base.z]);
      const place = (type, gap) => {
        for (const [sx, sz] of spots) {
          const v = putShip(type, team, sx, sz, gap);
          if (v) return v;
        }
        return null;
      };
      const carrier = place('carrier', 110);
      place('cruiser', 85);
      place('frigate', 70);
      place('submarine', 70);
      if (carrier) this.addDeckJets(carrier);
    }

    // A pair of neutral boats mid-map so either side can contest the water.
    const midWater = this.waterNear(0, 0, 320);
    if (midWater) {
      const yawToCentre = Math.atan2(midWater.x, midWater.z);
      for (const off of [-7, 7]) {
        const v = new Vehicle(this.game, 'boat', 'neutral',
          new THREE.Vector3(midWater.x + off, this.game.terrain.waterY + 0.1, midWater.z), yawToCentre + Math.PI / 2);
        this.vehicles.push(v);
      }
    }
    return this.vehicles;
  }

  // A carrier air wing: four real jets parked on deck, ride-along until a
  // pilot straps in, then they launch off the bow.
  addDeckJets(carrier) {
    const slots = [[5, -34, 0], [5, -12, 0], [-6, 26, 0], [-6, 46, 0]];
    for (const [x, z, ry] of slots) {
      const p = new Vehicle(this.game, 'plane', carrier.team, carrier.pos.clone(), carrier.yaw + ry);
      p.carried = carrier;
      p.deckSlot = { x, z, ry };
      p.followCarrier();
      this.vehicles.push(p);
    }
  }

  // Flags hand out vehicles: an airfield gives aircraft, a coastal flag gives
  // boats, everything else gets armour.
  spawnForFlag(flag, team) {
    if (!flag) return null;
    const t = this.game.terrain;
    const near = this.vehicles.filter((v) => v.alive && v.team === team
      && Math.hypot(v.pos.x - flag.x, v.pos.z - flag.z) < 70).length;
    if (near >= 2) return null;
    const waterHere = t.waterY > -30 && t.height(flag.x, flag.z) < t.waterY - 1.2;
    let type = 'jeep';
    if (flag.name && flag.name.includes('Airfield')) type = 'plane';
    else if (waterHere) type = 'boat';
    else if (flag.name && flag.name.includes('Base')) type = 'tank';
    if (type === 'boat') {
      const w = this.waterNear(flag.x, flag.z, 160, 2.2);
      if (!w) return null;
      const yaw = Math.atan2(-(0 - w.x), -(0 - w.z));
      const v = new Vehicle(this.game, 'boat', team, new THREE.Vector3(w.x, t.waterY + 0.1, w.z), yaw);
      this.vehicles.push(v);
      return v;
    }
    for (let tries = 0; tries < 24; tries++) {
      const a = rand(Math.PI * 2), r = rand(30, 16);
      const x = flag.x + Math.cos(a) * r, z = flag.z + Math.sin(a) * r;
      if (t.height(x, z) < t.waterY + 0.5) continue;
      const yaw = Math.atan2(-(0 - x), -(0 - z));
      const y = type === 'plane' ? t.height(x, z) + 1.35 : t.height(x, z);
      const v = new Vehicle(this.game, type, team, new THREE.Vector3(x, y, z), yaw);
      this.vehicles.push(v);
      return v;
    }
    return null;
  }

  // Capital ships and aircraft go to war already crewed: a destroyer does not
  // wait at the quay for somebody to walk aboard.
  seedCrews(bots) {
    for (const team of ['eagle', 'raven']) {
      const pool = bots.filter((b) => b.alive && b.team === team && !b.vehicle).sort((a, b) => a.index - b.index);
      let next = 0;
      const take = () => (next < pool.length ? pool[next++] : null);
      for (const v of this.vehicles) {
        if (v.team !== team || !v.alive) continue;
        if (isShip(v.type)) {
          // One captain is enough; the rest of the team fights ashore.
          const driver = take();
          if (driver && v.freeSeats().includes('driver')) driver.boardVehicle(v, 'driver');
        } else if (v.type === 'plane' && !v.carried) {
          const pilot = take();
          if (pilot && v.freeSeats().includes('driver')) pilot.boardVehicle(v, 'driver');
        }
      }
    }
  }

  // Nearest deep-water sample around a point, searched in expanding rings.
  waterNear(x0, z0, radius = 200, depth = 2.4) {
    const t = this.game.terrain;
    if (t.waterY <= -30) return null;
    for (let r = 24; r <= radius; r += 22) {
      for (let a = 0; a < 12; a++) {
        const ang = (a / 12) * Math.PI * 2 + r * 0.11;
        const x = x0 + Math.cos(ang) * r, z = z0 + Math.sin(ang) * r;
        if (Math.abs(x) > t.half - 20 || Math.abs(z) > t.half - 20) continue;
        if (t.height(x, z) < t.waterY - depth) return { x, z };
      }
    }
    return null;
  }

  findBoat(bot, maxDist = 300) {
    let best = null, bd = maxDist;
    for (const v of this.vehicles) {
      if (!v.alive || v.type !== 'boat') continue;
      if (v.team !== bot.team && v.team !== 'neutral') continue;
      const seats = v.freeSeats();
      if (!seats.length) continue;
      const claimed = this.game.bots.filter((b) => b.alive && b.mount && b.mount.vehicle === v && b !== bot).length;
      if (claimed >= seats.length) continue;
      const d = v.pos.distanceTo(bot.pos);
      if (d < bd) { bd = d; best = { vehicle: v, seat: seats[0] }; }
    }
    return best;
  }

  nearest(pos, maxDist = 4.5) {
    let best = null, bd = Infinity;
    for (const v of this.vehicles) {
      if (!v.alive) continue;
      // A carrier's centre is 60 m from its deck edge, so use the hull size.
      const reach = maxDist + (isShip(v.type) ? v.radius * 1.35 : v.type === 'plane' ? 4 : 0);
      const d = v.pos.distanceTo(pos);
      if (d < reach && d < bd) { bd = d; best = v; }
    }
    return best;
  }

  // Pick a friendly vehicle and an empty seat for a bot to crew.
  claimFor(bot, maxDist = 150) {
    let best = null, bd = Infinity;
    const crewedShips = (type) => this.vehicles.some((v) => v.alive && v.team === bot.team && v.type === type && v.driver);
    for (const v of this.vehicles) {
      if (!v.alive || v.team !== bot.team) continue;
      if (v.type === 'boat') continue;
      const seats = v.freeSeats();
      if (!seats.length) continue;
      // Reserve seats for bots already walking over so a dozen soldiers do not
      // converge on the same jeep.
      const claimed = this.game.bots.filter((b) => b.alive && b.mount && b.mount.vehicle === v && b !== bot).length;
      if (claimed >= seats.length) continue;
      const d = v.pos.distanceTo(bot.pos);
      if (d > maxDist) continue;
      // Fill a gunner seat on a tank somebody else is already driving.
      if ((v.type === 'tank' || isShip(v.type)) && v.driver && seats.includes('gunner')) seats.unshift('gunner');
      const bias = v.type === 'tank' ? 0.72
        : v.type === 'jeep' ? 0.85
        : v.type === 'plane' ? 1.4
        : isShip(v.type) ? 2.2
        : 1.0;
      const score = d * bias;
      if (score < bd) { bd = score; best = { vehicle: v, seat: seats[0] }; }
    }
    return best;
  }

  // Ground and air assets only: a capital ship always counts as deployed.
  countCrewed(team) {
    return this.vehicles.filter((v) => v.alive && v.team === team && v.driver && !isShip(v.type)).length;
  }

  ships(team) {
    return this.vehicles.filter((v) => v.alive && v.type !== undefined && isShip(v.type) && (team === undefined || v.team === team));
  }

  update(dt) {
    this.crewTimer = (this.crewTimer || 0) - dt;
    if (this.crewTimer <= 0) {
      this.crewTimer = 4;
      this.maintainCrews();
    }
    for (const v of this.vehicles) v.update(dt);
  }

  // Keep capital assets manned: a respawned ship or aircraft gets a fresh crew
  // from soldiers who are not currently in a firefight.
  maintainCrews() {
    const g = this.game;
    for (const v of this.vehicles) {
      if (!v.alive || (!isShip(v.type) && v.type !== 'plane')) continue;
      if (v.freeSeats().length === 0) continue;
      const crew = g.bots.filter((b) => b.alive && b.team === v.team && !b.vehicle
        && !b.target && b.alertT <= 0
        && !g.bots.some((o) => o.alive && o.team !== b.team && Math.hypot(o.pos.x - b.pos.x, o.pos.z - b.pos.z) < 110));
      if (!crew.length) continue;
      crew.sort((a, b) => Math.hypot(a.pos.x - v.pos.x, a.pos.z - v.pos.z) - Math.hypot(b.pos.x - v.pos.x, b.pos.z - v.pos.z));
      const seat = v.freeSeats()[0];
      crew[0].boardVehicle(v, seat);
    }
  }

  clear() {
    for (const v of this.vehicles) this.game.scene.remove(v.mesh);
    this.vehicles.length = 0;
  }
}

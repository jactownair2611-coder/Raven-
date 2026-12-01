import * as THREE from 'three';
import { clamp, damp, rand, lerp } from '../core/math.js';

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
    this.hp = type === 'tank' ? 900 : type === 'heli' ? 420 : type === 'boat' ? 300 : 240;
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
    this.radius = type === 'tank' ? 3.4 : type === 'heli' ? 3.0 : type === 'boat' ? 2.6 : 2.2;
    this.mesh = new THREE.Group();
    this.mesh.rotation.order = 'YXZ';
    game.scene.add(this.mesh);
    this.build();
    this.sync();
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
    }
  }

  sync() {
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y = this.yaw;
  }

  get occupied() { return this.driver === this.game.player || this.gunner === this.game.player; }

  get crewed() { return !!(this.driver || this.gunner); }

  seats() {
    if (this.type === 'tank' || this.type === 'boat') return ['driver', 'gunner'];
    return ['driver'];
  }

  freeSeats() {
    return this.seats().filter((s) => !this[s]);
  }

  board(who, seat) {
    if (!this.alive || this[seat]) return false;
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
    const g = this.game;

    if (!this.crewed) {
      // Settle onto the ground, or float on the water.
      const gh = g.terrain.height(this.pos.x, this.pos.z);
      if (this.type === 'boat') {
        this.bobT = (this.bobT || 0) + dt;
        this.pos.y = damp(this.pos.y, g.terrain.waterY + 0.1 + Math.sin(this.bobT * 1.6) * 0.07, 4, dt);
        this.mesh.rotation.x = damp(this.mesh.rotation.x, Math.sin(this.bobT * 1.1) * 0.02, 3, dt);
        this.mesh.rotation.z = damp(this.mesh.rotation.z, Math.cos(this.bobT * 0.9) * 0.025, 3, dt);
      } else if (this.type !== 'heli') this.pos.y = damp(this.pos.y, gh, 8, dt);
      this.turretYaw = damp(this.turretYaw, 0, 1.5, dt);
      if (this.turret) this.turret.rotation.y = this.turretYaw;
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
      else if (this.type === 'boat') this.updateBoat(dt, ctl);
      else this.updateGround(dt, ctl);
    } else {
      this.speed = damp(this.speed, 0, 2.5, dt);
    }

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
    }

    const gh = g.terrain.height(this.pos.x, this.pos.z);
    if (this.type === 'boat') {
      this.bobT = (this.bobT || 0) + dt;
      this.pos.y = damp(this.pos.y, g.terrain.waterY + 0.1 + Math.sin(this.bobT * 1.6) * 0.06, 5, dt);
    } else if (this.type !== 'heli') {
      this.pos.y = damp(this.pos.y, gh, 10, dt);
    }
    this.sync();
    if (this.turret) this.mesh.updateMatrixWorld(true);

    if (isPlayerCrew) {
      const input = g.input;
      if (input.mouse.left && this.cd <= 0 && g.input.locked) this.fireMain();
      if (input.mouse.right && this.mgCd <= 0 && g.input.locked) this.fireMG();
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

  muzzleWorld(out = new THREE.Vector3()) {
    if (this.type === 'tank') {
      this.mesh.updateMatrixWorld(true);
      return this.turret.localToWorld(out.set(0, 0.2, -this.barrelLen - 0.4));
    }
    if (this.type === 'heli') {
      return out.set(this.pos.x, this.pos.y + 1.2, this.pos.z);
    }
    if (this.type === 'boat' && this.turret) {
      this.mesh.updateMatrixWorld(true);
      return this.turret.localToWorld(out.set(0, 0.5, -0.75));
    }
    this.mesh.updateMatrixWorld(true);
    return this.turret.localToWorld(out.set(0, 0.42, -0.68));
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
    if (this.type === 'tank') {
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
    this.respawn = 45;
    this.game.effects.explode(this.pos.clone().setY(this.pos.y + 1), 11, 140, null, null);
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
    this.mesh.visible = true;
    this.speed = 0;
    this.vy = 0;
    if (this.type === 'boat') this.pos.y = this.game.terrain.waterY + 0.1;
    else this.pos.y = this.game.terrain.height(this.pos.x, this.pos.z);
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
      const mk = (type, dx, dz, yaw) => {
        const x = f.x + dx, z = f.z + dz;
        const v = new Vehicle(this.game, type, team, new THREE.Vector3(x, this.game.terrain.height(x, z), z), yaw);
        this.vehicles.push(v);
      };
      mk('tank', 12, -8 * sign, i === 0 ? 0 : Math.PI);
      mk('tank', -13, -6 * sign, i === 0 ? 0 : Math.PI);
      mk('jeep', 2, 10 * sign, i === 0 ? 0 : Math.PI);
      mk('jeep', -2, 18 * sign, i === 0 ? 0 : Math.PI);
      mk('heli', 26, 30 * sign, i === 0 ? 0 : Math.PI);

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

  // Nearest deep-water sample around a point, searched in expanding rings.
  waterNear(x0, z0, radius = 200) {
    const t = this.game.terrain;
    if (t.waterY <= -30) return null;
    for (let r = 24; r <= radius; r += 22) {
      for (let a = 0; a < 12; a++) {
        const ang = (a / 12) * Math.PI * 2 + r * 0.11;
        const x = x0 + Math.cos(ang) * r, z = z0 + Math.sin(ang) * r;
        if (Math.abs(x) > t.half - 20 || Math.abs(z) > t.half - 20) continue;
        if (t.height(x, z) < t.waterY - 2.4) return { x, z };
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
      const d = v.pos.distanceTo(bot.pos);
      if (d < bd) { bd = d; best = { vehicle: v, seat: seats[0] }; }
    }
    return best;
  }

  nearest(pos, maxDist = 4.5) {
    let best = null, bd = maxDist;
    for (const v of this.vehicles) {
      if (!v.alive || v.driver === this.game.player) continue;
      const d = v.pos.distanceTo(pos);
      if (d < bd) { bd = d; best = v; }
    }
    return best;
  }

  // Pick a friendly vehicle and an empty seat for a bot to crew.
  claimFor(bot, maxDist = 150) {
    let best = null, bd = Infinity;
    for (const v of this.vehicles) {
      if (!v.alive || v.team !== bot.team) continue;
      if (v.type === 'boat') continue;
      const seats = v.freeSeats();
      if (!seats.length) continue;
      // Fill a gunner seat on a tank somebody else is already driving.
      if (v.type === 'tank' && v.driver && seats.includes('gunner')) seats.unshift('gunner');
      const d = v.pos.distanceTo(bot.pos);
      if (d > maxDist) continue;
      const bias = v.type === 'tank' ? 0.72 : v.type === 'jeep' ? 0.85 : 1.0;
      const score = d * bias;
      if (score < bd) { bd = score; best = { vehicle: v, seat: seats[0] }; }
    }
    return best;
  }

  countCrewed(team) {
    return this.vehicles.filter((v) => v.alive && v.team === team && v.driver).length;
  }

  update(dt) {
    for (const v of this.vehicles) v.update(dt);
  }

  clear() {
    for (const v of this.vehicles) this.game.scene.remove(v.mesh);
    this.vehicles.length = 0;
  }
}

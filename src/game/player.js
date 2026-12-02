import * as THREE from 'three';
import { clamp, damp, rand, lerp } from '../core/math.js';
import { WEAPONS, buildViewModel } from './weapons.js';

const DEG = Math.PI / 180;
const EYE = { stand: 1.68, crouch: 1.18, prone: 0.55 };

export class Player {
  constructor(game) {
    this.game = game;
    this.team = 'eagle';
    this.pos = new THREE.Vector3(0, 0, 0);
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.hp = 100;
    this.maxHp = 100;
    this.stamina = 100;
    this.stance = 'stand';
    this.lean = 0;
    this.dead = false;
    this.respawnAt = 0;
    this.lastDamage = 99;
    this.lastStep = 0;
    this.walkPhase = 0;
    this.sensitivity = 0.0022;

    this.slots = [];
    this.slot = 0;
    this.reloadT = 0;
    this.reloadTotal = 0;
    this.fireCd = 0;
    this.bloom = 0;
    this.ads = 0;
    this.aiming = false;
    this.viewKick = new THREE.Vector3();
    this.kickRot = new THREE.Vector2();
    this.sway = new THREE.Vector2();
    this.bob = 0;
    this.inVehicle = null;
    this.parachute = 0;
    this.swimming = false;
    this.wading = false;
    this.holdBreath = 0;
    this.meleeCd = 0;
    this.throwCd = 0;
    this.score = 0;
    this.kills = 0;
    this.deaths = 0;
    this.hitFlash = 0;
    this.damageDirs = [];

    this.gunGroup = new THREE.Group();
    game.camera.add(this.gunGroup);
    this.muzzleLight = new THREE.PointLight(0xffb060, 0, 9, 2);
    game.camera.add(this.muzzleLight);
  }

  setLoadout(loadout) {
    const mk = (id) => {
      const def = WEAPONS[id] || WEAPONS.m4;
      if (def.gear) return { def, count: def.count ?? 2 };
      return { def, ammo: def.mag, reserve: def.mag * (def.reserveMult || 4) };
    };
    this.slots = [mk(loadout.primary), mk(loadout.secondary), mk(loadout.gear)];
    this.slot = 0;
    this.equip(0, true);
  }

  get weapon() { return this.slots[this.slot]; }
  get def() { return this.weapon.def; }

  equip(i, immediate = false) {
    if (i < 0 || i >= this.slots.length) return;
    if (i === this.slot && !immediate) return;
    this.slot = i;
    this.reloadT = 0;
    this.ads = 0;
    this.bloom = 0;
    this.fireCd = immediate ? 0 : 0.45;
    this.buildGun();
    this.game.audio.click();
    this.game.hud?.refreshWeapon();
  }

  buildGun() {
    while (this.gunGroup.children.length) {
      const c = this.gunGroup.children.pop();
      c.traverse?.((o) => { if (o.isMesh) o.geometry.dispose?.(); });
    }
    const d = this.def;
    if (d.gear) {
      if (d.id === 'frag' || d.id === 'smoke') {
        const g = new THREE.Group();
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), new THREE.MeshStandardMaterial({ color: d.id === 'smoke' ? 0x8b9179 : 0x3d4a33, roughness: 0.7 }));
        g.add(ball);
        const pin = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.006, 6, 10), new THREE.MeshStandardMaterial({ color: 0xb8a06a, metalness: 0.7, roughness: 0.4 }));
        pin.rotation.y = Math.PI / 2;
        pin.position.y = 0.08;
        g.add(pin);
        this.gunGroup.add(g);
      } else if (d.id === 'rpg') {
        const g = new THREE.Group();
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.95, 12), new THREE.MeshStandardMaterial({ color: 0x4a5638, roughness: 0.7 }));
        tube.rotation.x = Math.PI / 2;
        tube.position.z = -0.35;
        g.add(tube);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 12), new THREE.MeshStandardMaterial({ color: 0x5b6644, roughness: 0.6 }));
        cone.rotation.x = -Math.PI / 2;
        cone.position.z = -0.9;
        g.add(cone);
        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.06), new THREE.MeshStandardMaterial({ color: 0x222222 }));
        grip.position.set(0, -0.11, -0.18);
        g.add(grip);
        this.gunGroup.add(g);
        this.gunGroup.userData.muzzle = new THREE.Vector3(0, 0, -1.05);
      } else {
        const g = new THREE.Group();
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.24), new THREE.MeshStandardMaterial({ color: 0x5c6644, roughness: 0.8 }));
        b.position.set(0, -0.04, -0.22);
        g.add(b);
        const cross = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.25), new THREE.MeshStandardMaterial({ color: 0x7a2f2f }));
        cross.position.set(0, 0.06, -0.2);
        g.add(cross);
        this.gunGroup.add(g);
        this.gunGroup.userData.muzzle = new THREE.Vector3(0, 0, -0.4);
      }
      this.gunGroup.userData.sightHeight = 0;
      this.gunGroup.userData.adsZ = -0.3;
      return;
    }
    const vm = buildViewModel(d);
    this.gunGroup.add(vm);
    this.gunGroup.userData.muzzle = vm.userData.muzzle;
    this.gunGroup.userData.sightHeight = vm.userData.sightHeight;
    this.gunGroup.userData.adsZ = vm.userData.adsZ;
  }

  eyeHeight() {
    if (this.swimming) return 1.02;
    return EYE[this.stance];
  }

  eyePos(out = new THREE.Vector3()) {
    return out.set(this.pos.x, this.pos.y + this.eyeHeight(), this.pos.z);
  }

  spawn(pos) {
    this.pos.copy(pos);
    this.vel.set(0, 0, 0);
    this.hp = this.maxHp;
    this.stamina = 100;
    this.dead = false;
    this.stance = 'stand';
    this.ads = 0;
    this.reloadT = 0;
    this.parachute = 0;
    this.swimming = false;
    this.it = 0;
    for (const s of this.slots) {
      if (!s.def.gear) { s.ammo = s.def.mag; s.reserve = s.def.mag * (s.def.reserveMult || 4); }
      else s.count = s.def.count ?? 2;
    }
    this.equip(0, true);
    this.game.hud?.refreshWeapon();
  }

  takeDamage(amount, from = null, attacker = null) {
    if (this.dead || this.game.match?.ended) return;
    this.hp -= amount;
    this.lastDamage = 0;
    this.hitFlash = Math.min(1, this.hitFlash + amount / 55);
    this.game.hud?.damageFrom(from);
    this.game.audio.burst({ dur: 0.1, freq: 320, gain: 0.25, verb: 0 });
    if (this.hp <= 0) {
      this.hp = 0;
      this.die(attacker);
    }
  }

  die(attacker) {
    if (this.dead) return;
    this.dead = true;
    this.deaths++;
    this.ads = 0;
    this.stance = 'stand';
    this.respawnAt = 5;
    if (this.inVehicle) this.game.exitVehicle(true);
    this.game.match?.onPlayerDeath(attacker);
  }

  heal(amount) {
    this.hp = Math.min(this.maxHp, this.hp + amount);
    this.lastDamage = 8;
  }

  update(dt) {
    const g = this.game, input = g.input;
    this.fireCd = Math.max(0, this.fireCd - dt);
    this.meleeCd = Math.max(0, this.meleeCd - dt);
    this.throwCd = Math.max(0, this.throwCd - dt);
    this.lastDamage += dt;
    this.hitFlash = Math.max(0, this.hitFlash - dt * 1.4);

    if (this.dead) {
      this.respawnAt -= dt;
      return;
    }

    if (this.lastDamage > 7 && this.hp < this.maxHp && !this.swimming) this.hp = Math.min(this.maxHp, this.hp + dt * 9);

    // ---- look (also drives the chase camera while riding) ----
    if (input.locked) {
      const zoomScale = this.inVehicle ? 1 : clamp(g.camera.fov / 78, 0.25, 1);
      const sens = this.sensitivity * (g.settings.sens / 50) * zoomScale;
      this.yaw -= input.mouse.dx * sens;
      this.pitch -= input.mouse.dy * sens * (g.settings.invertY ? -1 : 1);
      this.pitch = clamp(this.pitch, this.inVehicle ? -1.1 : -1.48, this.inVehicle ? 0.9 : 1.48);
      this.sway.x = lerp(this.sway.x, clamp(-input.mouse.dx * 0.06, -3, 3), 0.35);
      this.sway.y = lerp(this.sway.y, clamp(input.mouse.dy * 0.06, -3, 3), 0.35);
    }

    if (this.inVehicle) {
      // Number keys and the wheel belong to the vehicle's weapon stations
      // while riding; the personal loadout is untouched underneath.
      if (input.wasPressed('KeyF')) this.game.toggleVehicle();
      this.updateVehicleInput(dt);
      return;
    }

    const aiming = input.mouse.right && this.reloadT <= 0;
    this.aiming = aiming;
    this.ads = clamp(this.ads + (aiming ? dt * 7.5 : -dt * 9), 0, 1);
    this.holdBreath = aiming && input.down('ShiftLeft') ? Math.min(1, this.holdBreath + dt) : Math.max(0, this.holdBreath - dt * 2);

    // ---- stance ----
    if (input.wasPressed('KeyC')) this.setStance(this.stance === 'crouch' ? 'stand' : 'crouch');
    if (input.wasPressed('KeyZ')) this.setStance(this.stance === 'prone' ? 'stand' : 'prone');

    // ---- movement ----
    const f = (input.down('KeyW') ? 1 : 0) - (input.down('KeyS') ? 1 : 0);
    const s = (input.down('KeyD') ? 1 : 0) - (input.down('KeyA') ? 1 : 0);
    const sprintWanted = input.down('ShiftLeft') && f > 0 && this.stance === 'stand' && !aiming;
    const canSprint = this.stamina > 12;
    const sprinting = sprintWanted && canSprint;
    this.isSprint = sprinting;

    if (sprinting) this.stamina = Math.max(0, this.stamina - dt * 15);
    else this.stamina = Math.min(100, this.stamina + dt * (this.stamina < 12 ? 6 : 13));

    let speed = sprinting ? 6.6 : this.stance === 'crouch' ? 2.2 : this.stance === 'prone' ? 0.9 : 4.2;
    if (aiming) speed *= 0.55;
    if (this.stamina < 3) speed *= 0.6;
    if (this.swimming) {
      speed = (input.down('ShiftLeft') && this.stamina > 5 ? 4.4 : 2.6) * (aiming ? 0.7 : 1);
      if (input.down('ShiftLeft') && this.stamina > 5) this.stamina = Math.max(0, this.stamina - dt * 9);
    }

    const sinY = Math.sin(this.yaw), cosY = Math.cos(this.yaw);
    let mx = -sinY * f + cosY * s;
    let mz = -cosY * f - sinY * s;
    const len = Math.hypot(mx, mz) || 1;
    mx /= len; mz /= len;

    const accel = 42;
    this.vel.x = damp(this.vel.x, mx * speed, accel / 5, dt);
    this.vel.z = damp(this.vel.z, mz * speed, accel / 5, dt);
    if (!f && !s) {
      this.vel.x = damp(this.vel.x, 0, 14, dt);
      this.vel.z = damp(this.vel.z, 0, 14, dt);
    }

    const nx = this.pos.x + this.vel.x * dt;
    const nz = this.pos.z + this.vel.z * dt;
    const ghTerrain = g.terrain.height(nx, nz);
    const plat = g.platformY ? g.platformY(nx, nz) : -Infinity;
    const onDeck = plat > -Infinity && plat > ghTerrain + 0.4;
    const gh = onDeck ? plat : ghTerrain;
    const slope = onDeck ? 0 : g.terrain.slope(nx, nz);
    const waterY = g.terrain.waterY;
    const hasWater = waterY > -30;
    const wading = !onDeck && hasWater && ghTerrain < waterY - 0.35;
    const canStep = gh - this.pos.y < (onDeck ? 1.0 : 0.75);
    const climbingOut = this.swimming && hasWater && gh > waterY - 1.3 && gh - this.pos.y < 2.0;
    if (wading || climbingOut || (canStep && slope < 0.62 && (!hasWater || gh > waterY - 0.4))) {
      this.pos.x = clamp(nx, -g.terrain.half + 8, g.terrain.half - 8);
      this.pos.z = clamp(nz, -g.terrain.half + 8, g.terrain.half - 8);
      g.cover?.pushOut(this.pos, 0.38);
    } else {
      // Slide along terrain that is too steep.
      const gx = g.terrain.height(this.pos.x + 0.6, this.pos.z) - g.terrain.height(this.pos.x - 0.6, this.pos.z);
      const gz = g.terrain.height(this.pos.x, this.pos.z + 0.6) - g.terrain.height(this.pos.x, this.pos.z - 0.6);
      const gl = Math.hypot(gx, gz) || 1;
      this.pos.x -= (gx / gl) * 3 * dt;
      this.pos.z -= (gz / gl) * 3 * dt;
    }

    // ---- swimming / wading ----
    const depthHere = hasWater && !onDeck ? waterY - g.terrain.height(this.pos.x, this.pos.z) : 0;
    this.swimming = hasWater && depthHere > 1.15;
    this.wading = hasWater && depthHere > 0.2 && !this.swimming;
    if (this.swimming) {
      // Float with the head and shoulders above the surface.
      const surface = waterY - 0.55;
      const diveWanted = input.down('KeyC') ? 1 : 0;
      const riseWanted = input.down('Space') && this.stamina > 4 ? 1 : 0;
      const targetY = surface - diveWanted * 0.9 + riseWanted * 0.55;
      this.pos.y = damp(this.pos.y, targetY, 5, dt);
      this.vel.y = 0;
      this.stance = 'stand';
      this.lastStep = this.walkPhase;
      if (Math.random() < dt * 1.6) {
        this.game.audio.burst({ dur: 0.2, freq: 260, gain: 0.07, pos: this.pos, sweep: 0.4 });
      }
    } else {
      // Gravity, jumping, fall damage.
      if (input.down('Space') && this.pos.y <= gh + 0.05 && this.stamina > 8 && !this.parachute) {
        this.vel.y = 5.4;
        this.stamina -= 6;
        this.game.audio.footstep(g.terrain.surfaceAt(this.pos.x, this.pos.z), this.pos);
      }
      this.vel.y -= 22 * dt;
      if (this.parachute && this.pos.y > gh + 0.4) {
        // Canopy keeps the descent slow and drifts with your input.
        this.vel.y = damp(this.vel.y, -4.4, 2.4, dt);
        this.vel.x = damp(this.vel.x, mx * 3.2, 1.4, dt);
        this.vel.z = damp(this.vel.z, mz * 3.2, 1.4, dt);
      }
      this.pos.y += this.vel.y * dt;
      if (this.pos.y <= gh) {
        if (this.vel.y < -9) {
          this.takeDamage(clamp((-this.vel.y - 9) * 5.5, 0, 90), null, null);
          this.game.audio.land(this.pos);
        }
        this.pos.y = gh;
        this.vel.y = 0;
        this.parachute = 0;
      }
    }

    // Lean.
    const leanTarget = (input.down('KeyE') ? 1 : 0) - (input.down('KeyQ') ? 1 : 0);
    this.lean = damp(this.lean, leanTarget * 0.28, 8, dt);

    // Footsteps.
    const hspeed = Math.hypot(this.vel.x, this.vel.z);
    this.walkPhase += hspeed * dt * 1.9;
    if (!this.swimming && hspeed > 0.7 && this.walkPhase - this.lastStep > 2.4) {
      this.lastStep = this.walkPhase;
      this.game.audio.footstep(g.terrain.surfaceAt(this.pos.x, this.pos.z), this.pos);
      this.bloom = Math.min(1, this.bloom + 0.1);
    }

    // ---- weapon handling ----
    this.bloom = Math.max(0, this.bloom - dt * (this.aiming ? 2.2 : 1.5));
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) this.finishReload();
    }

    if (input.wasPressed('KeyR')) this.startReload();
    for (let i = 0; i < 3; i++) if (input.wasPressed(`Digit${i + 1}`)) this.equip(i);
    const wheel = input.mouse.wheel;
    if (wheel) this.equip((this.slot + (wheel > 0 ? 1 : 2)) % 3);

    if (input.wasPressed('KeyG') && !this.inVehicle) this.throwGear();
    if (input.wasPressed('KeyV')) this.melee();
    if (input.wasPressed('KeyF')) this.game.toggleVehicle();

    if (input.mouse.left && this.fireCd <= 0 && !g.mapOpen && input.locked) {
      if (this.def.auto || !this.triggerHeld) this.fire();
      this.triggerHeld = true;
    }
    if (!input.mouse.left) this.triggerHeld = false;

    // ---- camera ----
    this.updateCamera(dt);
  }

  setStance(s) {
    if (this.stance === s) return;
    this.stance = s;
    this.game.audio.burst({ dur: 0.12, freq: 700, gain: 0.1, pos: this.pos });
  }

  updateCamera(dt) {
    const cam = this.game.camera;
    const eye = this.eyeHeight();
    const hspeed = Math.hypot(this.vel.x, this.vel.z);
    const bobAmt = clamp(hspeed / 6, 0, 1) * (1 - this.ads * 0.75);

    // Recoil recovery: camera returns to the pre-shot aim.
    this.viewKick.lerp(new THREE.Vector3(0, 0, 0), 1 - Math.exp(-12 * dt));
    this.kickRot.x = damp(this.kickRot.x, 0, 14, dt);
    this.kickRot.y = damp(this.kickRot.y, 0, 14, dt);

    const swayX = Math.cos(this.lean) * 0;
    cam.position.set(
      this.pos.x + Math.cos(this.yaw) * this.lean,
      this.pos.y + eye + Math.sin(this.walkPhase * 2) * 0.028 * bobAmt - (this.dead ? 0.6 : 0),
      this.pos.z - Math.sin(this.yaw) * this.lean
    );
    cam.position.x += Math.sin(this.walkPhase * 2) * 0.022 * bobAmt;
    cam.position.add(this.viewKick);

    const breathYaw = Math.sin(performance.now() * 0.0011) * 0.0018 * (this.ads) * (1 - this.holdBreath);
    const breathPitch = Math.cos(performance.now() * 0.0016) * 0.0012 * (this.ads) * (1 - this.holdBreath);

    cam.rotation.set(
      this.pitch + this.kickRot.x + breathPitch,
      this.yaw + this.kickRot.y + breathYaw,
      this.lean * -0.32
    );
    cam.rotation.z += this.hitFlash * 0.01 * Math.sin(performance.now() * 0.02);

    const fovTarget = this.def.gear ? 78 : lerp(78, this.def.zoom || 55, this.ads);
    if (Math.abs(cam.fov - fovTarget) > 0.05) {
      cam.fov = damp(cam.fov, fovTarget, 14, dt);
      cam.updateProjectionMatrix();
    }

    // ---- view model ----
    const gun = this.gunGroup;
    gun.visible = !this.inVehicle;
    const d = this.def;
    const adsZ = -0.3;
    const baseX = 0.2, baseY = -0.19;
    const sx = (1 - this.ads) * (baseX + this.sway.x * 0.004 + Math.sin(this.walkPhase * 2) * 0.006 * bobAmt);
    const sy = (1 - this.ads) * (baseY + this.sway.y * 0.004 - Math.abs(Math.cos(this.walkPhase * 2)) * 0.006 * bobAmt);
    const sz = lerp(baseZ(d) - 0.05, gun.userData.adsZ ?? adsZ, this.ads);

    gun.position.set(sx, sy + this.viewKick.y * 0.4, sz + this.viewKick.z);
    gun.rotation.set(
      this.kickRot.x * 1.4 + (1 - this.ads) * 0.02 + this.sway.y * 0.01,
      this.sway.x * 0.012,
      (1 - this.ads) * 0.03 + this.sway.x * 0.008
    );
    if (this.reloadT > 0) {
      const t = 1 - this.reloadT / this.reloadTotal;
      const dip = Math.sin(t * Math.PI);
      gun.position.y -= dip * 0.16;
      gun.rotation.z += dip * 0.5;
      gun.rotation.x -= dip * 0.3;
    }
  }

  getSpread() {
    const d = this.def;
    if (!d.spread) return 0;
    const hspeed = Math.hypot(this.vel.x, this.vel.z);
    let s = d.spread;
    s *= 1 + hspeed * 0.35;
    s *= 1 + this.bloom * 1.9;
    s *= lerp(1, d.adsSpread ?? 0.25, this.ads);
    if (this.stance === 'crouch') s *= 0.75;
    if (this.stance === 'prone') s *= 0.55;
    return s;
  }

  fire() {
    const g = this.game, d = this.def;
    if (this.reloadT > 0 || this.fireCd > 0) return;

    if (d.gear) {
      this.throwGear();
      return;
    }
    if (this.weapon.ammo <= 0) {
      this.startReload();
      return;
    }

    this.weapon.ammo--;
    this.fireCd = 60 / d.rpm;
    const spread = this.getSpread();
    const cam = g.camera;
    const forward = new THREE.Vector3();
    cam.getWorldDirection(forward);
    const muzzle = this.muzzleWorld();

    // Spray pattern: the first rounds climb hard, then drift wanders side to
    // side. It resets after a pause, so bursts beat one long trigger hold.
    if (g.time - (this.lastFireAt ?? -9) > 0.34) this.shotIndex = 0;
    this.lastFireAt = g.time;
    const n = (this.shotIndex = (this.shotIndex || 0) + 1);
    const climb = n <= 4 ? 1 : Math.max(0.42, 1 - (n - 4) * 0.055);
    const drift = Math.sin(n * 0.9) * 0.55 + Math.sin(n * 0.33) * 0.45;

    const tracerEvery = d.cat === 'dmr' || d.cat === 'pistol' ? 1 : 3;
    for (let p = 0; p < (d.pellets || 1); p++) {
      const dir = forward.clone();
      dir.x += rand(spread, -spread);
      dir.y += rand(spread, -spread);
      dir.z += rand(spread, -spread);
      dir.normalize();
      g.effects.bullet({
        pos: muzzle, dir, speed: d.velocity, damage: d.damage,
        team: this.team, owner: this, tracer: p === 0 && (n % tracerEvery === 1),
        weapon: d.id,
      });
    }

    const big = d.cat === 'dmr' || d.cat === 'shotgun' || d.cat === 'lmg';
    g.effects.muzzleFlash(muzzle, forward, big);
    g.audio.gunshot(d.sound, null);
    g.hud?.punch();

    // Brass out the ejection port, and a wisp off a hot barrel.
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
    const port = muzzle.clone().addScaledVector(forward, -(d.len || 0.8) * 0.42)
      .addScaledVector(right, 0.06);
    port.y += 0.02;
    if (this.gunGroup.visible) g.effects.casing(port, right);
    if (n % 7 === 0 && g.effects.barrelSmoke) g.effects.barrelSmoke(muzzle, forward);

    const stanceMul = this.stance === 'prone' ? 0.5 : this.stance === 'crouch' ? 0.78 : 1;
    const recScale = (this.ads ? 0.6 : 1) * stanceMul * (this.isSprint ? 1.3 : 1);
    this.pitch += d.recoilV * DEG * climb * recScale;
    this.yaw += d.recoilH * DEG * drift * recScale;
    this.kickRot.x += d.recoilV * 0.014 * climb * recScale;
    this.kickRot.y += d.recoilH * 0.01 * drift * recScale;
    this.viewKick.z += (0.016 + d.recoilV * 0.005) * recScale;
    this.viewKick.y += d.recoilV * 0.0025 * recScale * (this.ads ? 0.4 : 1);
    this.bloom = Math.min(2, this.bloom + 0.2 + d.recoilV * 0.05);

    if (this.weapon.ammo === 0) this.startReload();
    g.hud?.refreshWeapon();
  }

  muzzleWorld() {
    const local = this.gunGroup.userData.muzzle || new THREE.Vector3(0, 0, -0.8);
    const v = local.clone();
    this.gunGroup.localToWorld(v);
    return v;
  }

  startReload() {
    const w = this.weapon, d = w.def;
    if (d.gear || this.reloadT > 0 || w.ammo >= d.mag || w.reserve <= 0) return;
    const empty = w.ammo === 0;
    this.reloadTotal = d.reload * (empty ? 1.15 : 1);
    this.reloadT = this.reloadTotal;
    this.ads = 0;
    this.game.audio.click();
    setTimeout(() => this.game.audio.click(), 420);
    this.game.hud?.refreshWeapon();
  }

  finishReload() {
    const w = this.weapon, d = w.def;
    const need = d.mag - w.ammo;
    const take = Math.min(need, w.reserve);
    w.ammo += take;
    w.reserve -= take;
    this.game.hud?.refreshWeapon();
  }

  throwGear() {
    const g = this.game;
    const w = this.weapon;
    if (w.def.category === 'gear' || w.def.gear) {
      if (w.count <= 0) return;
      if (this.throwCd > 0) return;
      this.throwCd = 0.9;
      w.count--;
      const cam = g.camera;
      const dir = new THREE.Vector3();
      cam.getWorldDirection(dir);
      if (w.def.heal) {
        this.heal(w.def.heal);
        g.audio.click();
        g.hud?.toast('Healed');
      } else if (w.def.id === 'ammo') {
        g.dropAmmo(this.pos);
        g.hud?.toast('Ammo bag dropped');
      } else if (w.def.id === 'rpg') {
        const m = this.muzzleWorld();
        g.effects.rocket(m, dir, { speed: 95, radius: 8.5, damage: 230, team: this.team, owner: this });
        g.audio.gunshot('sniper', null);
        g.hud?.refreshWeapon();
      } else if (w.def.id === 'c4') {
        g.dropC4(this.pos);
      } else {
        const m = this.eyePos();
        g.effects.throwGrenade(m, dir, {
          speed: 19, fuse: w.def.fuse ?? 3.2, radius: w.def.radius ?? 10,
          damage: w.def.damage ?? 140, team: this.team, owner: this,
          smoke: w.def.id === 'smoke',
        });
        g.audio.click();
      }
      g.hud?.refreshWeapon();
      return;
    }
    // Pressing G with a gun out throws the equipped grenade item.
    const gearSlot = this.slots.find((s) => s.def.id === 'frag' || s.def.id === 'smoke');
    if (gearSlot && gearSlot.count > 0 && this.throwCd <= 0) {
      this.throwCd = 0.9;
      gearSlot.count--;
      const cam = g.camera;
      const dir = new THREE.Vector3();
      cam.getWorldDirection(dir);
      g.effects.throwGrenade(this.eyePos(), dir, {
        speed: 19, fuse: 3.2, radius: 10, damage: 145, team: this.team, owner: this,
        smoke: gearSlot.def.id === 'smoke',
      });
      g.audio.click();
      g.hud?.toast(`${gearSlot.def.name}: ${gearSlot.count} left`);
      g.hud?.refreshWeapon();
    }
  }

  melee() {
    if (this.meleeCd > 0) return;
    this.meleeCd = 0.8;
    this.game.audio.burst({ dur: 0.12, freq: 500, gain: 0.2 });
    const cam = this.game.camera;
    const fwd = new THREE.Vector3();
    cam.getWorldDirection(fwd);
    const eye = this.eyePos();
    for (const bot of this.game.bots) {
      if (!bot.alive || bot.team === this.team) continue;
      const to = bot.pos.clone().setY(bot.pos.y + 1.2).sub(eye);
      if (to.length() < 2.4 && to.normalize().dot(fwd) > 0.55) {
        this.game.damageSoldier(bot, 85, { head: false, from: eye, team: this.team, owner: this, weapon: 'melee' });
        this.game.hud?.hitmarker(false);
        break;
      }
    }
  }

  updateVehicleInput(dt) {
    const v = this.inVehicle;
    if (!v) return;
    const g = this.game, cam = g.camera;
    this.gunGroup.visible = false;
    this.muzzleLight.intensity = 0;

    if (v.type === 'plane') {
      // Locked chase cam: the aircraft's own attitude, not the mouse, drives it.
      const back = new THREE.Vector3(-Math.sin(v.yaw), 0, -Math.cos(v.yaw));
      cam.rotation.order = 'YXZ';
      cam.position.copy(v.pos).addScaledVector(back, -21);
      cam.position.y += 5.2;
      cam.rotation.set(v.pitch * 0.55, v.yaw, -v.roll * 0.55);
      const floorY = Math.max(g.terrain.height(cam.position.x, cam.position.z) + 1.4,
        g.terrain.waterY > -30 ? g.terrain.waterY + 1.4 : -100);
      if (cam.position.y < floorY) cam.position.y = floorY;
      if (Math.abs(cam.fov - 82) > 0.05) { cam.fov = damp(cam.fov, 82, 10, dt); cam.updateProjectionMatrix(); }
      this.viewKick.set(0, 0, 0);
      this.kickRot.set(0, 0);
      return;
    }

    const ship = v.type === 'carrier' || v.type === 'cruiser' || v.type === 'frigate';
    const dist = ship ? (v.type === 'carrier' ? 62 : v.type === 'cruiser' ? 38 : 28)
      : v.type === 'tank' ? 15 : v.type === 'heli' ? 20 : v.type === 'boat' ? 13 : 11;
    const height = ship ? (v.type === 'carrier' ? 26 : v.type === 'cruiser' ? 18 : 14)
      : v.type === 'heli' ? 4.2 : v.type === 'tank' ? 4.0 : v.type === 'boat' ? 3.0 : 2.7;

    cam.rotation.order = 'YXZ';
    cam.rotation.set(this.pitch, this.yaw, 0);
    const fwd = new THREE.Vector3(0, 0, -1).applyEuler(cam.rotation);
    const pivot = v.pos.clone().setY(v.pos.y + height);
    cam.position.copy(pivot).addScaledVector(fwd, -dist);

    // Keep the chase camera above ground and above the waterline.
    let floorY = g.terrain.height(cam.position.x, cam.position.z) + 1.1;
    if (g.terrain.waterY > -30) floorY = Math.max(floorY, g.terrain.waterY + 1.1);
    if (cam.position.y < floorY) cam.position.y = floorY;

    // Lean the view towards the vehicle so the chase cam reads as a follow cam.
    const heightErr = (pivot.y - cam.position.y) / Math.max(1, dist);
    cam.rotation.set(this.pitch + clamp(heightErr * 0.22, -0.18, 0.18), this.yaw, 0);

    if (Math.abs(cam.fov - 78) > 0.05) {
      cam.fov = damp(cam.fov, 78, 12, dt);
      cam.updateProjectionMatrix();
    }
    this.viewKick.set(0, 0, 0);
    this.kickRot.set(0, 0);
  }
}

function baseZ(d) {
  if (!d) return -0.4;
  if (d.cat === 'pistol') return -0.3;
  return -0.42;
}

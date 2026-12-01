import * as THREE from 'three';
import { clamp, rand, shortestAngle, damp } from '../core/math.js';
import { Soldier } from './soldier.js';
import { WEAPONS } from './weapons.js';

const ROLE_WEAPONS = ['m4', 'ak12', 'hk416', 'scar', 'mp5', 'm60', 'svd'];

export class Bot {
  constructor(game, team, index) {
    this.game = game;
    this.team = team;
    this.index = index;
    this.name = `${team === 'eagle' ? 'Eagle' : 'Raven'}-${index}`;
    this.weaponId = ROLE_WEAPONS[Math.floor(Math.random() * ROLE_WEAPONS.length)];
    this.def = WEAPONS[this.weaponId];
    this.soldier = new Soldier(team, this.def);
    game.scene.add(this.soldier.root);

    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.hp = 100;
    this.maxHp = 100;
    this.alive = true;
    this.deadTimer = 0;
    this.ammo = this.def.mag;
    this.reloadT = 0;
    this.burstLeft = 0;
    this.fireCd = rand(1.4, 0.4);
    this.aimError = 0;
    this.target = null;
    this.targetDist = 999;
    this.los = false;
    this.think = rand(0.4);
    this.goalT = rand(6, 1);
    this.goal = null;
    this.squad = index % 4;
    this.skill = rand(1.0, 0.55);
    this.crouch = 0;
    this.stepPhase = rand(6);
    this.strafeDir = Math.random() < 0.5 ? -1 : 1;
    this.strafeT = rand(2, 0.5);
    this.suppressed = 0;
    this.kills = 0;
    this.deaths = 0;
    this.lastAttacker = null;
    this.reaction = 0;
    this.assigned = null;
  }

  get eye() { return this.pos.clone().setY(this.pos.y + 1.55); }

  spawnAt(pos) {
    this.pos.copy(pos);
    this.pos.y = this.game.terrain.height(pos.x, pos.z);
    this.hp = this.maxHp;
    this.alive = true;
    this.ammo = this.def.mag;
    this.reloadT = 0;
    this.deadTimer = 0;
    this.soldier.isDead = false;
    this.soldier.deadT = 0;
    this.soldier.root.visible = true;
    this.soldier.root.rotation.set(0, rand(6.28, 0), 0);
    this.soldier.root.position.copy(this.pos);
    this.soldier.body.position.y = 0;
    this.target = null;
    this.think = 0;
    this.burstLeft = 0;
  }

  update(dt) {
    const g = this.game;
    if (!this.alive) {
      this.deadTimer -= dt;
      this.soldier.update(dt, 0, 0);
      if (this.deadTimer <= 0) g.match?.respawnBot(this);
      return;
    }

    this.think -= dt;
    this.goalT -= dt;
    this.fireCd -= dt;
    this.suppressed = Math.max(0, this.suppressed - dt);
    this.strafeT -= dt;

    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) this.ammo = this.def.mag;
    }

    if (this.think <= 0) {
      this.think = rand(0.34, 0.22);
      this.acquire();
    }
    if (this.goalT <= 0) {
      this.goalT = rand(9, 5);
      this.goal = g.match?.objectiveFor(this) || null;
    }

    const inCombat = this.target && this.los && this.targetDist < 150;
    const desired = new THREE.Vector3();
    let moveSpeed = 0;

    if (inCombat) {
      this.soldier.root.rotation.y = Math.atan2(
        this.target.pos.x - this.pos.x,
        this.target.pos.z - this.pos.z
      );
      const dist = this.targetDist;
      const wantCrouch = dist > 32 && this.def.cat !== 'smg' && !this.suppressed ? 1 : 0;
      this.crouch = damp(this.crouch, wantCrouch, 6, dt);

      // Strafe a little to avoid standing still.
      if (this.strafeT <= 0) { this.strafeT = rand(1.9, 0.7); this.strafeDir *= -1; }
      const side = new THREE.Vector3(Math.cos(this.soldier.root.rotation.y), 0, -Math.sin(this.soldier.root.rotation.y));
      desired.copy(side).multiplyScalar(this.strafeDir * 1.6);
      if (dist > 55) desired.add(new THREE.Vector3(this.target.pos.x - this.pos.x, 0, this.target.pos.z - this.pos.z).normalize().multiplyScalar(1.4));
      moveSpeed = 2.4;

      this.reaction = Math.max(0, this.reaction - dt);
      if (this.reaction <= 0) this.tryShoot(dt);
    } else {
      this.crouch = damp(this.crouch, 0, 6, dt);
      const goal = this.goal;
      if (goal) {
        const dx = goal.x - this.pos.x, dz = goal.z - this.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > (goal.radius ? goal.radius * 0.65 : 4)) {
          desired.set(dx, 0, dz).normalize();
          moveSpeed = this.suppressed > 0 ? 3.6 : 5.0;
          this.soldier.root.rotation.y = Math.atan2(dx, dz);
        }
      }
      this.reloadIfNeeded();
    }

    // Movement with terrain limits.
    if (moveSpeed > 0.1) {
      const nx = this.pos.x + desired.x * moveSpeed * dt;
      const nz = this.pos.z + desired.z * moveSpeed * dt;
      const gh = g.terrain.height(nx, nz);
      if (gh > g.terrain.waterY - 0.2 && g.terrain.slope(nx, nz) < 0.55) {
        this.pos.x = nx;
        this.pos.z = nz;
      } else {
        // Slide along the obstacle.
        const gx = g.terrain.height(this.pos.x + 0.7, this.pos.z) - g.terrain.height(this.pos.x - 0.7, this.pos.z);
        const gz = g.terrain.height(this.pos.x, this.pos.z + 0.7) - g.terrain.height(this.pos.x, this.pos.z - 0.7);
        const gl = Math.hypot(gx, gz) || 1;
        this.pos.x -= (gx / gl) * 2.4 * dt;
        this.pos.z -= (gz / gl) * 2.4 * dt;
      }
    }
    this.pos.y = damp(this.pos.y, g.terrain.height(this.pos.x, this.pos.z), 14, dt);

    // Keep bots out of each other.
    for (const o of g.bots) {
      if (o === this || !o.alive) continue;
      const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < 1.4 && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        this.pos.x += (dx / d) * (1.2 - d) * 1.4 * dt;
        this.pos.z += (dz / d) * (1.2 - d) * 1.4 * dt;
      }
    }

    this.stepPhase += moveSpeed * dt * 1.4;
    this.soldier.root.position.copy(this.pos);
    this.soldier.update(dt, moveSpeed, this.crouch);
  }

  acquire() {
    const g = this.game;
    let best = null;
    let bestScore = Infinity;
    const eye = this.eye;

    for (const b of g.bots) {
      if (!b.alive || b.team === this.team) continue;
      const d = this.pos.distanceTo(b.pos);
      if (d > 230) continue;
      const score = d * (b === this.target ? 0.75 : 1);
      if (score < bestScore) {
        const canSee = g.terrain.lineOfSight(eye, b.pos.clone().setY(b.pos.y + 1.3), 4);
        if (canSee) { best = b; bestScore = score; }
      }
    }

    const p = g.player;
    if (!p.dead && p.team !== this.team) {
      const d = this.pos.distanceTo(p.pos);
      if (d < 200) {
        const canSee = g.terrain.lineOfSight(eye, p.eyePos(), 4);
        if (canSee && d * 0.85 < bestScore) {
          best = p; bestScore = d * 0.85;
        }
      }
    }

    if (best) {
      if (best !== this.target) this.reaction = rand(0.55, 0.18) * (1.6 - this.skill);
      this.target = best;
      this.targetDist = bestScore;
      this.los = true;
    } else {
      this.target = null;
      this.los = false;
      this.targetDist = 999;
    }
  }

  reloadIfNeeded() {
    if (this.ammo <= 0 && this.reloadT <= 0) this.reloadT = this.def.reload * rand(1.15, 0.95);
  }

  tryShoot(dt) {
    if (this.reloadT > 0) return;
    if (this.ammo <= 0) { this.reloadIfNeeded(); return; }
    if (this.targetDist > 150) return;
    if (this.fireCd > 0) return;

    const t = this.target;
    if (!t || (t !== this.game.player && !t.alive)) return;

    const dist = this.targetDist;
    const origin = this.pos.clone().setY(this.pos.y + 1.45);

    // Lead the target and compensate for bullet drop.
    const lead = t.vel ? t.vel.clone().multiplyScalar(dist / this.def.velocity).multiplyScalar(0.7) : new THREE.Vector3();
    const aim = (t === this.game.player ? t.eyePos().add(new THREE.Vector3(0, -0.25, 0)) : t.pos.clone().setY(t.pos.y + 1.15)).add(lead);
    const dir = aim.sub(origin).normalize();
    dir.y += (dist * dist * 9.81) / (2 * this.def.velocity * this.def.velocity);

    const moveFactor = 1 + (this.soldier ? 0 : 0);
    const errBase = (0.004 + dist * 0.00013) * (1.5 - this.skill) * (this.crouch > 0.5 ? 0.65 : 1) * moveFactor;
    dir.x += rand(errBase, -errBase);
    dir.y += rand(errBase, -errBase) * 0.7;
    dir.z += rand(errBase, -errBase);
    dir.normalize();

    this.ammo--;
    this.game.effects.bullet({
      pos: origin.clone().addScaledVector(dir, 0.55), dir,
      speed: this.def.velocity, damage: this.game.settings.botDamage * (this.def.damage / 33),
      team: this.team, owner: this, tracer: Math.random() < 0.45, weapon: this.weaponId,
    });

    if (dist < 90) {
      this.game.audio.gunshot(this.def.sound, this.pos);
      this.game.effects.muzzleFlash(origin.clone().addScaledVector(dir, 0.5), dir);
    }
    this.soldier.recoil = 1;

    // Burst control.
    if (this.burstLeft <= 0) {
      this.burstLeft = Math.floor(rand(6, 2));
      this.fireCd = rand(0.9, 0.35) + dist * 0.002;
    } else {
      this.burstLeft--;
      this.fireCd = this.def.auto ? 60 / this.def.rpm * rand(1.2, 0.95) : rand(0.5, 0.2);
    }
    this.reloadIfNeeded();
  }

  damage(amount, opts = {}) {
    if (!this.alive) return;
    this.hp -= amount;
    this.suppressed = Math.min(1, this.suppressed + amount / 180);
    if (opts.from) this.lastAttacker = opts.owner;
    if (this.hp <= 0) this.die(opts);
  }

  die(opts = {}) {
    if (!this.alive) return;
    this.alive = false;
    this.deaths++;
    this.deadTimer = rand(7, 5.5);
    this.hp = 0;
    const from = opts.from || this.pos.clone();
    const dx = this.pos.x - from.x, dz = this.pos.z - from.z;
    this.soldier.root.position.copy(this.pos);
    this.soldier.fall(dx, dz);
    this.game.audio.burst({ dur: 0.25, freq: 380, gain: 0.16, pos: this.pos, sweep: 0.5 });
    this.game.match?.onBotKilled(this, opts);
  }

  dispose() {
    this.game.scene.remove(this.soldier.root);
  }
}

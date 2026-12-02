import * as THREE from 'three';
import { clamp, rand, shortestAngle, damp, angleTowards } from '../core/math.js';
import { Soldier } from './soldier.js';
import { WEAPONS } from './weapons.js';
import { isShip, isAir } from './vehicles.js';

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
    this.lane = index % 3;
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
    this.vehicle = null;
    this.seat = null;
    this.mount = null;
    this.mountCd = rand(7, 2);

    // Brain state: facing, memory of contacts, cover, roles.
    this.faceYaw = rand(6.28, 0);
    this.scanBase = null;
    this.scanT = rand(6.28, 0);
    this.memory = null;
    this.alertPos = null;
    this.alertT = 0;
    this.coverSpot = null;
    this.coverCd = 0;
    this.role = index % 5 === 0 ? 'support' : index % 5 === 2 ? 'flank' : 'assault';
    this.swimming = false;
    this.grenadeCd = rand(30, 14);
    this.goalOffset = null;
    this.route = null;
    this.routeT = 0;
    this.path = null;
    this.pathIdx = 0;
    this.pathGoal = '';
    this.pathT = 0;
    this.blocked = 0;
    this.detourT = 0;
    this.detourSign = 1;
  }

  get eye() { return this.pos.clone().setY(this.pos.y + 1.55); }

  spawnAt(pos) {
    this.pos.copy(pos);
    this.pos.y = pos.y !== undefined && pos.y > this.game.terrain.height(pos.x, pos.z) + 0.5
      ? pos.y
      : this.game.terrain.height(pos.x, pos.z);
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
    this.vehicle = null;
    this.seat = null;
    this.mount = null;
    this.mountCd = rand(7, 2);
    this.faceYaw = rand(6.28, 0);
    this.scanBase = null;
    this.memory = null;
    this.alertPos = null;
    this.alertT = 0;
    this.coverSpot = null;
    this.swimming = false;
    this.goal = null;
    this.goalOffset = null;
    this.blocked = 0;
    this.detourT = 0;
    this.crouch = 0;
    this.waitT = 0;
    this.rallyKey = null;
  }

  update(dt) {
    const g = this.game;
    if (!this.alive) {
      if (this.vehicle) this.leaveVehicle(true);
      this.deadTimer -= dt;
      this.soldier.update(dt, 0, 0);
      if (this.deadTimer <= 0) g.match?.respawnBot(this);
      return;
    }

    if (this.vehicle) { this.updateCrew(dt); return; }

    this.think -= dt;
    this.goalT -= dt;
    this.fireCd -= dt;
    this.grenadeCd -= dt;
    this.coverCd -= dt;
    this.suppressed = Math.max(0, this.suppressed - dt);
    this.strafeT -= dt;
    this.alertT = Math.max(0, this.alertT - dt);
    if (this.memory) { this.memory.t -= dt; if (this.memory.t <= 0) this.memory = null; }

    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) this.ammo = this.def.mag;
    }

    if (this.think <= 0) {
      this.think = rand(0.36, 0.2);
      this.acquire();
    }

    // Squad cohesion: stragglers close up on their leader unless they are in a
    // firefight, so squads arrive together instead of trickling in one by one.
    const cmd = g.commanders?.for(this.team);
    if (cmd && !this.visibleTargetNow() && cmd.shouldRally(this)) {
      const rally = cmd.rallyPoint(this);
      if (rally) {
        const key = `${Math.round(rally.x / 6)},${Math.round(rally.z / 6)}`;
        if (this.rallyKey !== key) { this.rallyKey = key; this.goal = rally; this.goalOffset = null; }
      }
    } else {
      this.rallyKey = null;
    }

    // Commit to an objective until we arrive or the clock runs out.
    const goalDist = this.goal ? Math.hypot(this.goal.x - this.pos.x, this.goal.z - this.pos.z) : Infinity;
    const arrived = this.goal && goalDist < (this.goal.radius || 6) * 0.9;
    if (!this.goal || arrived || this.goalT <= 0) {
      this.goalT = rand(45, 30);
      this.goal = g.match?.objectiveFor(this) || null;
      this.goalOffset = null;
      this.patrol = null;
      this.patrolT = 0;
    }
    this.thinkVehicle(dt);
    this.detourT = Math.max(0, this.detourT - dt);
    this.routeT -= dt;

    // A swimming soldier keeps swimming for the shore: treading water to trade
    // shots leaves whole squads floating in the middle of a lake.
    const visible = this.target && this.los && this.targetDist < this.engageRange()
      && (!this.swimming || this.targetDist < 20);
    const desired = new THREE.Vector3();
    let moveSpeed = 0;
    let desiredYaw = this.faceYaw;
    let crouchWant = 0;
    const hurt = this.hp / this.maxHp < 0.4;

    this.debugBranch = visible ? 'fight' : this.mount ? 'mount' : this.memory ? 'memory' : this.alertT > 0 ? 'alert' : this.goal ? 'goal' : 'idle';
    if (visible) {
      const t = this.target;
      desiredYaw = Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
      this.memory = { x: t.pos.x, z: t.pos.z, t: 6 + this.skill * 5 };
      this.scanBase = null;
      this.route = null;
      this.path = null;

      const dist = this.targetDist;
      const ideal = this.idealRange();
      const eyeY = this.pos.y + 1.45;
      const targetY = (t === g.player ? t.pos.y + 1.25 : t.pos.y + 1.1);
      this.soldier.setAim(clamp(Math.atan2(targetY - eyeY, Math.max(1, dist)), -0.5, 0.5));

      if (hurt || this.suppressed > 0.6) {
        // Break contact and fight from cover instead of standing in the open.
        this.seekCover(t.pos, dt);
        if (this.coverSpot) {
          const cx = this.coverSpot.x - this.pos.x, cz = this.coverSpot.z - this.pos.z;
          const cd = Math.hypot(cx, cz);
          if (cd > 0.9) { desired.set(cx, 0, cz).normalize(); moveSpeed = hurt ? 5.3 : 4.2; }
          crouchWant = 1;
        } else {
          const away = new THREE.Vector3(this.pos.x - t.pos.x, 0, this.pos.z - t.pos.z);
          if (away.lengthSq() < 0.001) away.set(1, 0, 0);
          desired.copy(away.normalize());
          moveSpeed = 4.6;
        }
      } else {
        const side = new THREE.Vector3(Math.cos(desiredYaw), 0, -Math.sin(desiredYaw));
        if (this.strafeT <= 0) { this.strafeT = rand(1.7, 0.55); this.strafeDir *= -1; }
        desired.copy(side).multiplyScalar(this.strafeDir * (this.skill > 0.82 ? 2.0 : 1.35));
        if (dist > ideal * 1.25) {
          desired.add(new THREE.Vector3(t.pos.x - this.pos.x, 0, t.pos.z - this.pos.z).normalize().multiplyScalar(2.0));
        } else if (dist < ideal * 0.55) {
          desired.add(new THREE.Vector3(this.pos.x - t.pos.x, 0, this.pos.z - t.pos.z).normalize().multiplyScalar(1.7));
        }
        moveSpeed = this.suppressed > 0.2 ? 2.0 : 2.6;
        crouchWant = dist > 28 && dist < 95 && this.def.cat !== 'smg' && this.def.cat !== 'shotgun' ? 1 : 0;
        if (this.suppressed > 0.35) crouchWant = 1;
      }

      this.crouch = damp(this.crouch, crouchWant, 6, dt);
      this.reaction = Math.max(0, this.reaction - dt);
      if (this.reaction <= 0 && !this.swimming) this.tryShoot(dt);
      this.tryGrenade(dt);
    } else {
      this.crouch = damp(this.crouch, this.suppressed > 0.5 ? 1 : 0, 6, dt);
      this.soldier.setAim(0);
      this.coverSpot = null;

      const ride = this.mount && this.mount.vehicle;
      if (ride) {
        const dx = ride.pos.x - this.pos.x, dz = ride.pos.z - this.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 4.6) { this.boardVehicle(ride, this.mount.seat); return; }
        desired.set(dx, 0, dz).normalize();
        moveSpeed = 6.0;
        desiredYaw = Math.atan2(dx, dz);
      } else if (this.memory && Math.hypot(this.memory.x - this.pos.x, this.memory.z - this.pos.z) > 7) {
        // Push to where an enemy was last seen or last fired from.
        const dx = this.memory.x - this.pos.x, dz = this.memory.z - this.pos.z;
        desired.set(dx, 0, dz).normalize();
        moveSpeed = 4.8;
        desiredYaw = Math.atan2(dx, dz);
      } else if (this.alertT > 0 && this.alertPos) {
        const dx = this.alertPos.x - this.pos.x, dz = this.alertPos.z - this.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 6) {
          desired.set(dx, 0, dz).normalize();
          moveSpeed = d > 18 ? 5.0 : 3.0;
          desiredYaw = Math.atan2(dx, dz);
        } else {
          desiredYaw = this.scanYaw(dt);
        }
      } else if (this.goal) {
        if (!this.goalOffset) this.goalOffset = this.pickGoalOffset();
        const gx = this.goal.x + this.goalOffset.x, gz = this.goal.z + this.goalOffset.z;
        let dx = gx - this.pos.x, dz = gz - this.pos.z;
        // Follow a real path when the terrain demands it (lakes, cliffs).
        this.followPath(gx, gz, dt);
        if (this.path) {
          const wp = this.path[Math.min(this.pathIdx, this.path.length - 1)];
          dx = wp.x - this.pos.x; dz = wp.z - this.pos.z;
        }
        const d = Math.hypot(dx, dz);
        const arriveAt = this.path ? 1.4 : (this.goal.radius ? this.goal.radius * 0.62 : 4);
        this.patrolT = (this.patrolT || 0) - dt;
        if (d > arriveAt) {
          desired.set(dx, 0, dz).normalize();
          if (this.suppressed > 0.25) moveSpeed = 3.6;
          else if (d > 55) moveSpeed = 6.9;
          else moveSpeed = this.skill > 0.85 ? 5.8 : 5.2;
          crouchWant = 0;
          desiredYaw = Math.atan2(dx, dz);
        } else {
          // Holding ground, but never planted: each bot walks its own short
          // beat around the objective, checking different arcs.
          if (!this.patrol || this.patrolT <= 0) {
            this.patrolT = rand(11, 6);
            const pa = rand(Math.PI * 2), pr = rand(19, 3);
            this.patrol = { x: this.goal.x + Math.cos(pa) * pr, z: this.goal.z + Math.sin(pa) * pr };
          }
          const pdx = this.patrol.x - this.pos.x, pdz = this.patrol.z - this.pos.z;
          const pd = Math.hypot(pdx, pdz);
          if (pd > 2.4) {
            desired.set(pdx, 0, pdz).normalize();
            moveSpeed = this.suppressed > 0.4 ? 1.6 : 2.9;
            desiredYaw = Math.atan2(pdx, pdz);
            if (this.suppressed > 0.3) crouchWant = 1;
          } else {
            desiredYaw = this.scanYaw(dt);
          }
        }
        // The squad leader waits at the objective for the rest of the squad,
        // but only for a few seconds so a straggler cannot stall the push.
        if (moveSpeed > 0 && d < 22 && cmd && cmd.squadWaiting(this)) {
          this.waitT = (this.waitT || 0) + dt;
          if (this.waitT < 6) {
            moveSpeed = 0;
            desiredYaw = this.scanYaw(dt);
          }
        } else {
          this.waitT = 0;
        }
      } else {
        desiredYaw = this.scanYaw(dt);
      }
      if (moveSpeed < 0.2) desiredYaw = this.scanYaw(dt);
      this.reloadIfNeeded();
    }

    this.debugSpeed = moveSpeed;
    this.debugGoal = this.goal ? [+this.goal.x.toFixed(1), +this.goal.z.toFixed(1)] : null;
    // Sidestep around water, ridgelines and wrecks instead of grinding into them.
    if (this.detourT > 0 && moveSpeed > 0.1) {
      const sx = -desired.z * this.detourSign, sz = desired.x * this.detourSign;
      desired.set(sx, 0, sz).normalize();
    }

    // ---- movement, terrain and water ----
    const waterY = g.terrain.waterY;
    const hasWater = waterY > -30;
    const ghHere = g.terrain.height(this.pos.x, this.pos.z);
    this.swimming = hasWater && ghHere < waterY - 1.15;
    if (this.swimming) moveSpeed = Math.min(moveSpeed || 3.6, 5.4);

    if (moveSpeed > 0.1) {
      const nx = this.pos.x + desired.x * moveSpeed * dt;
      const nz = this.pos.z + desired.z * moveSpeed * dt;
      const gh = g.terrain.height(nx, nz);
      const wading = hasWater && gh < waterY - 0.3;
      // Climbing out of the water: banks are steep, so ignore the slope limit
      // while the body is still below the waterline.
      const climbingOut = this.swimming && gh > waterY - 1.4 && gh - this.pos.y < 3.4;
      const descending = gh < ghHere - 0.15;
      if (wading || climbingOut || descending || (gh > waterY - 0.2 && g.terrain.slope(nx, nz) < 0.62)) {
        this.pos.x = clamp(nx, -g.terrain.half + 10, g.terrain.half - 10);
        this.pos.z = clamp(nz, -g.terrain.half + 10, g.terrain.half - 10);
        this.blocked = Math.max(0, this.blocked - dt * 2);
      } else {
        // Skirt the obstacle along its contour, towards where we want to go.
        const gx = g.terrain.height(this.pos.x + 0.7, this.pos.z) - g.terrain.height(this.pos.x - 0.7, this.pos.z);
        const gz = g.terrain.height(this.pos.x, this.pos.z + 0.7) - g.terrain.height(this.pos.x, this.pos.z - 0.7);
        const gl = Math.hypot(gx, gz) || 1;
        let tx = -gz / gl, tz = gx / gl;
        if (tx * desired.x + tz * desired.z < 0) { tx = -tx; tz = -tz; }
        this.pos.x += tx * 2.8 * dt;
        this.pos.z += tz * 2.8 * dt;
        this.blocked += dt;
        if (this.blocked > 1.1) {
          this.blocked = 0;
          this.detourT = rand(2.6, 1.4);
          this.detourSign = Math.random() < 0.5 ? 1 : -1;
        }
      }
    }
    if (!this.swimming) g.cover?.pushOut(this.pos, 0.36);

    // Float at the surface instead of sinking to the lake bed.
    if (this.swimming) {
      this.pos.y = damp(this.pos.y, waterY - 0.62, 6, dt);
      this.crouch = damp(this.crouch, 0, 4, dt);
      if (this.stepPhase === undefined) this.stepPhase = 0;
    } else {
      const floor = g.platformY ? Math.max(g.terrain.height(this.pos.x, this.pos.z), g.platformY(this.pos.x, this.pos.z)) : g.terrain.height(this.pos.x, this.pos.z);
      this.pos.y = damp(this.pos.y, floor, 14, dt);
    }

    // Keep bots out of each other.
    for (const o of g.bots) {
      if (o === this || !o.alive) continue;
      const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < 11.5 && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        const push = (3.4 - d) * 1.7 * dt;
        this.pos.x += (dx / d) * push;
        this.pos.z += (dz / d) * push;
      }
    }

    // Smoothly turn towards wherever they are looking.
    const turn = this.visibleTargetNow() ? 7 : 3.6;
    this.faceYaw = angleTowards(this.faceYaw, desiredYaw, turn * dt);
    this.soldier.root.rotation.y = this.faceYaw;

    this.stepPhase += moveSpeed * dt * 1.4;
    this.soldier.root.position.copy(this.pos);
    this.soldier.update(dt, moveSpeed, this.swimming ? 0.15 : this.crouch);
  }

  visibleTargetNow() { return !!(this.target && this.los && this.targetDist < this.engageRange()); }

  // Idle soldiers sweep their arcs, which reads as troops scanning a treeline.
  scanYaw(dt) {
    if (this.scanBase == null) { this.scanBase = this.faceYaw; this.scanT = rand(6.28, 0); }
    this.scanT += dt * (0.45 + this.skill * 0.55);
    return this.scanBase + Math.sin(this.scanT) * 1.2;
  }

  // Path following on the coarse nav grid. Replans when the goal moves, the
  // path runs out, or the bot drifts far from the corridor.
  followPath(gx, gz, dt) {
    const g = this.game;
    const nav = g.nav;
    if (!nav) { this.path = null; return; }
    this.pathT -= dt;
    const key = `${Math.round(gx / 8)},${Math.round(gz / 8)}`;
    if (!this.path || key !== this.pathGoal || this.pathT <= 0) {
      this.pathGoal = key;
      this.pathT = rand(5.5, 3.5);
      const straight = nav.straightOk(this.pos.x, this.pos.z, gx, gz);
      this.path = straight ? null : nav.findPath(this.pos.x, this.pos.z, gx, gz);
      this.pathIdx = 0;
      if (this.path && this.path.length > 1 && nav.straightOk(this.pos.x, this.pos.z, this.path[1].x, this.path[1].z)) this.pathIdx = 1;
    }
    if (!this.path) return;
    while (this.pathIdx < this.path.length && Math.hypot(this.path[this.pathIdx].x - this.pos.x, this.path[this.pathIdx].z - this.pos.z) < 6.5) this.pathIdx++;
    if (this.pathIdx >= this.path.length) this.path = null;
  }

  // Stable per-bot approach offset. Recomputed only when the objective
  // changes, so soldiers stop walking in circles.
  pickGoalOffset() {
    const jitter = ((this.index * 37) % 11) / 11 - 0.5;
    if (this.role === 'support') {
      const a = jitter * 6.28;
      return { x: Math.cos(a) * 7, z: Math.sin(a) * 7 };
    }
    if (this.role === 'flank') {
      const a = (this.squad / 4) * Math.PI * 2 + Math.PI * 0.5 + jitter * 0.5;
      return { x: Math.cos(a) * 34, z: Math.sin(a) * 34 };
    }
    const a = (this.squad / 4) * Math.PI * 2 + jitter * 0.9;
    return { x: Math.cos(a) * 15, z: Math.sin(a) * 15 };
  }

  idealRange() {
    const cat = this.def.cat;
    if (cat === 'smg') return 17;
    if (cat === 'shotgun') return 11;
    if (cat === 'sniper') return 80;
    if (cat === 'lmg') return 44;
    return 34;
  }

  engageRange() {
    const cat = this.def.cat;
    if (cat === 'sniper') return 190;
    if (cat === 'lmg') return 125;
    if (cat === 'smg' || cat === 'shotgun') return 72;
    return 115;
  }

  // Pick a piece of cover that sits between us and the threat.
  seekCover(threatPos, dt) {
    if (this.coverCd > 0) return;
    this.coverCd = 0.55;
    const g = this.game;
    if (!g.cover) return;
    const best = g.cover.bestCover(this.pos, threatPos, 26);
    this.coverSpot = best ? { x: best.x, z: best.z } : null;
  }

  // Thrown explosives for targets tucked behind cover.
  tryGrenade(dt) {
    const g = this.game;
    if (this.grenadeCd > 0 || !this.target) return;
    const t = this.target;
    const d = this.targetDist;
    if (d < 7 || d > 26) return;
    const visible = this.los;
    if (visible && Math.random() > 0.3) return;
    if (this.suppressed > 0.7) return;
    this.grenadeCd = rand(34, 18);
    const eye = this.pos.clone().setY(this.pos.y + 1.5);
    const aim = t === g.player ? t.pos.clone().setY(t.pos.y + 0.4) : t.pos.clone().setY(t.pos.y + 0.4);
    const dir = aim.sub(eye).normalize();
    dir.y += clamp(d / 60, 0, 0.4);
    g.effects.throwGrenade(eye, dir, {
      speed: 15, fuse: 2.6, radius: 8, damage: 90, team: this.team, owner: this,
    });
    g.audio?.click();
  }

  thinkVehicle(dt) {
    const g = this.game;
    this.mountCd -= dt;
    if (this.mountCd > 0) {
      // Give up on a vehicle we have been walking to for too long.
      if (this.mount && (this.mountT = (this.mountT || 0) + dt) > 30) {
        this.mount = null;
        this.mountT = 0;
        this.mountCd = rand(22, 14);
      }
      return;
    }
    this.mountT = 0;
    this.mountCd = rand(15, 10);
    if (!g.vehicleManager) return;
    const goal = this.goal || g.match?.objectiveFor(this);
    if (!goal) { this.mount = null; return; }

    const gd = Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z);
    const crossing = g.terrain.waterY > -30 && this.waterBetween(goal);

    // Boats first: swimming is slow, so a boat across open water is worth the detour.
    if (crossing && !this.swimming) {
      const seeking = g.bots.filter((b) => b.alive && b.team === this.team && b.mount && b.mount.vehicle.type === 'boat').length;
      if (seeking < 4) {
        const boat = g.vehicleManager.findBoat(this, 260);
        if (boat) { this.mount = boat; this.mountT = 0; return; }
      }
      this.mount = null;
      return;
    }
    if (crossing) { this.mount = null; return; }
    if (this.target && this.targetDist < 70) { this.mount = null; return; }
    if (gd < 150) { this.mount = null; return; }
    // Keep most of the team on foot: a handful of vehicles is enough, and a
    // whole squad walking to a jeep leaves the flags uncovered.
    const heading = g.bots.filter((b) => b.alive && b.team === this.team && b.mount).length;
    if (heading >= 3) { this.mount = null; return; }
    if (g.vehicleManager.countCrewed(this.team) >= 3) { this.mount = null; return; }
    this.mount = g.vehicleManager.claimFor(this, 60);
    this.mountT = 0;
  }

  // True when a straight line to the goal crosses deep water.
  waterBetween(goal) {
    const t = this.game.terrain;
    if (t.waterY <= -30) return false;
    const dx = goal.x - this.pos.x, dz = goal.z - this.pos.z;
    const len = Math.hypot(dx, dz);
    if (len < 1) return false;
    const steps = Math.min(24, Math.max(4, Math.round(len / 25)));
    let deep = 0;
    for (let i = 1; i < steps; i++) {
      const f = i / steps;
      const h = t.height(this.pos.x + dx * f, this.pos.z + dz * f);
      if (h < t.waterY - 1.3) deep++;
    }
    return deep >= 2;
  }

  boardVehicle(vehicle, seat) {
    if (!vehicle || !vehicle.board(this, seat)) { this.mount = null; this.mountCd = rand(5, 2); return; }
    this.mountT = 0;
    if (vehicle.team === 'neutral') vehicle.team = this.team;
    this.vehicle = vehicle;
    this.seat = seat;
    this.mount = null;
    this.pos.copy(vehicle.pos);
    this.soldier.root.visible = false;
    this.target = null;
    this.think = rand(0.6);
    this.fireCd = rand(1.2, 0.4);
  }

  leaveVehicle(destroyed = false) {
    const v = this.vehicle;
    if (v) {
      v.leave(this);
      const side = new THREE.Vector3(Math.cos(v.yaw), 0, -Math.sin(v.yaw)).multiplyScalar(2.8);
      this.pos.copy(v.pos).add(side);
      if (!destroyed) this.pos.y = this.game.terrain.height(this.pos.x, this.pos.z);
    }
    this.vehicle = null;
    this.seat = null;
    this.mount = null;
    this.mountCd = rand(9, 4);
    this.soldier.root.visible = true;
    this.soldier.root.position.copy(this.pos);
  }

  updateCrew(dt) {
    const g = this.game;
    const v = this.vehicle;
    if (!v || !v.alive) { this.leaveVehicle(true); return; }
    this.pos.copy(v.pos);
    this.pos.y = v.pos.y;
    this.think -= dt;
    this.fireCd -= dt;
    this.grenadeCd -= dt;
    if (this.think <= 0) {
      this.think = rand(0.4, 0.22);
      this.acquire();
    }

    // A ship or an aircraft in flight is not a place to step out of.
    if (isShip(v.type)) {
      this.think = rand(0.4, 0.22);
      return;
    }
    if (v.type === 'plane') {
      if (!v.airborne && Math.abs(v.speed) < 3 && this.seat !== 'driver') this.leaveVehicle(false);
      return;
    }

    // Passengers step out when the ride is parked or has no driver left.
    if (this.seat !== 'driver') {
      const gd2 = this.goal ? Math.hypot(this.goal.x - v.pos.x, this.goal.z - v.pos.z) : 999;
      const foe = this.target && this.targetDist < 70;
      if (!v.driver || (gd2 < 55 && !foe)) {
        this.leaveVehicle(false);
        this.mountCd = rand(14, 8);
        return;
      }
    }

    // A ground vehicle that has been pinned for a while (shoreline, cliff, wreck)
    // is useless: get out and walk instead of riding it forever.
    if (!isShip(v.type) && v.type !== 'boat' && v.type !== 'heli' && v.type !== 'plane' && this.seat === 'driver') {
      const moving = Math.abs(v.speed) > 1.1;
      this.vehStuckT = moving ? 0 : (this.vehStuckT || 0) + dt;
      const goal = this.goal;
      const cross = goal && this.waterBetween(goal);
      const goal2 = this.goal;
      const gd = goal2 ? Math.hypot(goal2.x - v.pos.x, goal2.z - v.pos.z) : 999;
      const enemyNear = this.target && this.targetDist < 60;
      if (this.vehStuckT > 3.5 || (cross && Math.abs(v.speed) < 2.5) || (gd < 62 && !enemyNear)) {
        this.vehStuckT = 0;
        this.leaveVehicle(false);
        this.mountCd = rand(18, 11);
        return;
      }
    }

    // Step off a boat once it reaches the shore or has delivered us close enough.
    if (v.type === 'boat' && this.seat === 'driver') {
      const goal = this.goal;
      const gd = goal ? Math.hypot(goal.x - v.pos.x, goal.z - v.pos.z) : 999;
      const aheadH = g.terrain.height(
        v.pos.x - Math.sin(v.yaw) * 12,
        v.pos.z - Math.cos(v.yaw) * 12
      );
      const aground = g.terrain.height(v.pos.x, v.pos.z) > g.terrain.waterY - 0.9;
      if (aground || (gd < 55 && aheadH > g.terrain.waterY - 1.6)) {
        this.leaveVehicle(false);
        // Step onto the nearest dry ground.
        for (let r = 3; r <= 12; r += 3) {
          for (let a = 0; a < 6; a++) {
            const ang = (a / 6) * Math.PI * 2;
            const x = this.pos.x + Math.cos(ang) * r, z = this.pos.z + Math.sin(ang) * r;
            if (g.terrain.height(x, z) > g.terrain.waterY + 0.3) {
              this.pos.set(x, g.terrain.height(x, z), z);
              this.soldier.root.position.copy(this.pos);
              return;
            }
          }
        }
      }
    }
  }

  // Called by the vehicle every frame while this bot holds the driver seat.
  vehicleDrive(v, dt = 1 / 60) {
    const g = this.game;
    const t = g.terrain;
    const ctl = { throttle: 0, steer: 0, lift: 0 };
    this.stuckT = this.stuckT || 0;
    this.reverseT = this.reverseT || 0;

    if (v.type === 'plane') return this.planeDrive(v, dt, ctl);
    if (isShip(v.type)) return this.shipDrive(v, dt, ctl);

    if (this.reverseT > 0) {
      this.reverseT -= dt;
      ctl.throttle = -0.7;
      ctl.steer = this.reverseSign || 1;
      if (v.type === 'heli') ctl.lift = 0.4;
      return ctl;
    }

    const goal = this.goal || g.match?.objectiveFor(this);
    if (!goal) return ctl;
    let tx = goal.x, tz = goal.z;
    if (v.type === 'boat') {
      const shore = this.shoreNear(goal);
      if (shore) { tx = shore.x; tz = shore.z; }
    }
    const dx = tx - v.pos.x, dz = tz - v.pos.z;
    const d = Math.hypot(dx, dz);
    const want = Math.atan2(-dx, -dz);
    const err = shortestAngle(v.yaw, want);

    if (v.type === 'heli') return this.heliDrive(v, dt, ctl);

    if (Math.abs(err) > 0.55) { ctl.steer = clamp(err * 2.2, -1, 1); ctl.throttle = d > 25 ? 0.4 : 0; }
    else { ctl.steer = clamp(err * 1.8, -1, 1); ctl.throttle = d > 18 ? 1 : 0; }

    if (v.type === 'boat') {
      // Stay in deep water and only stop when we are close to our landing.
      for (const len of [12, 24, 40]) {
        const ax = v.pos.x - Math.sin(v.yaw) * len, az = v.pos.z - Math.cos(v.yaw) * len;
        if (t.height(ax, az) > t.waterY - 1.4) {
          const lh = t.height(v.pos.x + Math.cos(v.yaw) * 20, v.pos.z - Math.sin(v.yaw) * 20);
          const rh = t.height(v.pos.x - Math.cos(v.yaw) * 20, v.pos.z + Math.sin(v.yaw) * 20);
          ctl.steer = lh <= rh ? 1 : -1;
          ctl.throttle = 0.35;
          break;
        }
      }
      if (d < 12) ctl.throttle = 0;
      return ctl;
    }

    // Look further and further ahead: water, a steep bank or a wreck means turn
    // towards whichever shoulder is higher and flatter.
    let danger = 0;
    for (const len of [11, 20, 32, 46]) {
      const ax = v.pos.x - Math.sin(v.yaw) * len, az = v.pos.z - Math.cos(v.yaw) * len;
      if (t.height(ax, az) < t.waterY + 1.0 || t.slope(ax, az) > 0.45) { danger = len; break; }
    }
    if (danger) {
      const side = danger * 0.9;
      const lx = v.pos.x + Math.cos(v.yaw) * side, lz = v.pos.z - Math.sin(v.yaw) * side;
      const rx = v.pos.x - Math.cos(v.yaw) * side, rz = v.pos.z + Math.sin(v.yaw) * side;
      const lScore = t.height(lx, lz) - t.slope(lx, lz) * 60;
      const rScore = t.height(rx, rz) - t.slope(rx, rz) * 60;
      ctl.steer = lScore >= rScore ? 1 : -1;
      ctl.throttle = 0.5;
    }

    // Wedged against terrain or wreckage: reverse and take another line.
    if (ctl.throttle > 0.1 && Math.abs(v.speed) < 0.9) {
      this.stuckT += dt;
      if (this.stuckT > 1.4) { this.stuckT = 0; this.reverseT = 1.2; this.reverseSign = Math.random() < 0.5 ? 1 : -1; }
    } else {
      this.stuckT = Math.max(0, this.stuckT - dt * 2);
    }
    return ctl;
  }

  // Fighter-bomber pilot: cruise above the battlefield, roll onto the target,
  // strafe with the cannon and drop when it is under the nose.
  // Helicopter gunship: run in on a target, orbit at rocket range, and when
  // the objective is reached set down instead of circling the flag forever.
  heliDrive(v, dt, ctl) {
    const g = this.game, t = g.terrain;
    const dry = (x, z) => Math.max(t.height(x, z), t.waterY > -30 ? t.waterY : -100);
    const goal = this.goal || g.match?.objectiveFor(this);

    if (this.target && this.target.pos) {
      const tx = this.target.pos.x, tz = this.target.pos.z;
      const d = Math.hypot(tx - v.pos.x, tz - v.pos.z);
      const bearing = Math.atan2(-(tx - v.pos.x), -(tz - v.pos.z));
      const errT = shortestAngle(v.yaw, bearing);
      if (d > 150) { ctl.steer = clamp(errT * 1.4, -1, 1); ctl.throttle = 0.85; }
      else if (d < 95) {
        // Too close: peel off and come round again rather than hovering on it.
        ctl.steer = clamp(errT * 1.2 + (errT >= 0 ? 0.9 : -0.9), -1, 1);
        ctl.throttle = 0.6;
      } else { ctl.steer = clamp(errT * 0.9, -1, 1); ctl.throttle = 0.35; }
      ctl.lift = clamp((dry(tx, tz) + 32 - v.pos.y) * 0.09, -0.8, 0.8);
      this.heliT = 0;
      return ctl;
    }
    if (!goal) {
      ctl.throttle = 0.2;
      ctl.lift = clamp((dry(v.pos.x, v.pos.z) + 24 - v.pos.y) * 0.1, -1, 1);
      return ctl;
    }

    const dx = goal.x - v.pos.x, dz = goal.z - v.pos.z;
    const d = Math.hypot(dx, dz);
    const err = shortestAngle(v.yaw, Math.atan2(-dx, -dz));

    // Arrived: slow down over the spot, then set down and dismount.
    if (d < 90 || this.heliState === 'land') {
      this.heliState = 'land';
      this.heliT = (this.heliT || 0) + dt;
      const plat = g.platformY ? g.platformY(v.pos.x, v.pos.z) : -Infinity;
      const gy = Math.max(t.height(v.pos.x, v.pos.z), plat);
      const overWater = gy < t.waterY + 1.0;
      if (overWater) {
        // No ditching: hold height over the sea and run for the nearest shore.
        const land = this.dryGroundNear(v.pos.x, v.pos.z, 160);
        if (land) {
          const bx = land.x - v.pos.x, bz = land.z - v.pos.z;
          const berr = shortestAngle(v.yaw, Math.atan2(-bx, -bz));
          ctl.steer = clamp(berr * 1.4, -1, 1);
          ctl.throttle = 0.6;
          ctl.lift = clamp((t.waterY + 20 - v.pos.y) * 0.14, -0.5, 0.8);
        } else {
          ctl.steer = 0;
          ctl.throttle = 0.15;
          ctl.lift = clamp((t.waterY + 24 - v.pos.y) * 0.12, -0.4, 0.7);
        }
        this.heliT = 0;
        return ctl;
      }
      ctl.steer = d > 12 ? clamp(err * 1.1, -1, 1) : 0;
      ctl.throttle = d > 14 ? clamp(d / 140, 0.05, 0.22) : 0;
      ctl.lift = clamp(((gy + 2.0) - v.pos.y) * 0.22, -0.85, 0.4);
      const down = v.pos.y - gy < 2.3 && Math.abs(v.speed) < 7;
      if ((down && this.heliT > 1.4) || this.heliT > 22) {
        this.heliState = 'transit';
        this.heliT = 0;
        this.leaveVehicle();
      }
      return ctl;
    }

    ctl.steer = clamp(err * 1.5 - v.roll * 0.6, -1, 1);
    ctl.throttle = 0.85;
    ctl.lift = clamp((dry(v.pos.x, v.pos.z) + 26 - v.pos.y) * 0.12, -0.7, 0.9);
    // Climb early over a ridge or a treeline in the flight path.
    const ax = v.pos.x - Math.sin(v.yaw) * 70, az = v.pos.z - Math.cos(v.yaw) * 70;
    if (t.height(ax, az) + 16 > v.pos.y) ctl.lift = 0.9;
    return ctl;
  }

  planeDrive(v, dt, ctl) {
    const g = this.game;
    const t = g.terrain;
    const goal = this.goal || g.match?.objectiveFor(this);
    const foe = this.target && this.target !== g.player ? this.target : this.target;
    let tx, tz;
    if (foe && foe.pos) { tx = foe.pos.x; tz = foe.pos.z; }
    else if (goal) { tx = goal.x; tz = goal.z; }
    else { tx = 0; tz = 0; }

    const floor = Math.max(t.height(v.pos.x, v.pos.z), t.waterY > -30 ? t.waterY : -50);
    const cruise = Math.max(floor + 55, t.waterY + 45);
    const dx = tx - v.pos.x, dz = tz - v.pos.z;
    const d = Math.hypot(dx, dz);
    const want = Math.atan2(-dx, -dz);
    const err = shortestAngle(v.yaw, want);

    // Air-to-air first: a hostile jet in the neighbourhood turns a strike sortie
    // into a dogfight. Lead the target and pull to the merge.
    let airFoe = null, ad = 950;
    for (const o of g.vehicles) {
      if (o === v || !o.alive || o.team === v.team || !isAir(o.type)) continue;
      const od = o.pos.distanceTo(v.pos);
      if (od < ad) { ad = od; airFoe = o; }
    }
    if (airFoe) {
      const tof = ad / Math.max(90, v.speed || 90);
      const afp = Math.cos(airFoe.pitch || 0);
      const lx = airFoe.pos.x - Math.sin(airFoe.yaw) * (airFoe.speed || 0) * tof * afp;
      const lz = airFoe.pos.z - Math.cos(airFoe.yaw) * (airFoe.speed || 0) * tof * afp;
      const ly = airFoe.pos.y + Math.sin(airFoe.pitch || 0) * (airFoe.speed || 0) * tof;
      const adx = lx - v.pos.x, adz = lz - v.pos.z;
      const aerr = shortestAngle(v.yaw, Math.atan2(-adx, -adz));
      ctl.steer = clamp(aerr * 1.9 - v.roll * 0.7, -1, 1);
      ctl.throttle = 1;
      ctl.lift = clamp((ly - v.pos.y) * 0.02, -0.7, 0.7);
      // Break hard if the bandit is close and behind.
      if (ad < 220 && Math.abs(aerr) > 1.2) ctl.steer = clamp(aerr * 2.4, -1, 1);
      return ctl;
    }

    ctl.throttle = d > 160 ? 1 : 0.55;
    ctl.steer = clamp(err * 1.5 - v.roll * 0.85, -1, 1);
    ctl.lift = clamp((cruise - v.pos.y) * 0.03, -0.55, 0.6);
    // Hard floor: never let a bot fly itself into the sea.
    if (v.pos.y < t.waterY + 26) ctl.lift = 1;

    // Pull up over ridgelines and never fly into a mountainside.
    const ax = v.pos.x - Math.sin(v.yaw) * 75;
    const az = v.pos.z - Math.cos(v.yaw) * 75;
    if (t.height(ax, az) + 24 > v.pos.y) ctl.lift = 0.85;

    if (foe && d < 95) {
      // Over the target: shallow dive, bomb release, then climb away.
      ctl.lift = clamp((t.height(tx, tz) + 16 - v.pos.y) * 0.04, -0.75, 0.2);
      if (v.bombCd <= 0 && v.pos.y > t.height(tx, tz) + 14) v.dropBomb();
      if (d < 60) ctl.steer = clamp(err * 1.2 + 0.5, -1, 1);
    }
    return ctl;
  }

  // Capital-ship captain: close to naval-gun range, then steer broadside so the
  // main battery can bear, and never run the bow onto a shoreline.
  shipDrive(v, dt, ctl) {
    const g = this.game;
    const goal = this.goal || g.match?.objectiveFor(this);
    let tx = 0, tz = 0, d = 0;
    let foeShip = null, fd = 520;
    for (const o of g.vehicles) {
      if (o === v || !o.alive || o.team === v.team || !isShip(o.type)) continue;
      const od = o.pos.distanceTo(v.pos);
      if (od < fd) { fd = od; foeShip = o; }
    }
    if (foeShip) { tx = foeShip.pos.x; tz = foeShip.pos.z; d = fd; }
    else if (goal) {
      // Sail to the water off the objective rather than beaching on it.
      const shore = this.shoreNear(goal);
      tx = shore ? shore.x : goal.x;
      tz = shore ? shore.z : goal.z;
      d = Math.hypot(tx - v.pos.x, tz - v.pos.z);
    } else { tx = 0; tz = 0; d = Math.hypot(tx, tz); }

    if (foeShip && d < 220) {
      // Broadside: turn across the target's bearing instead of closing further.
      const bearing = Math.atan2(-(tx - v.pos.x), -(tz - v.pos.z));
      const side = shortestAngle(v.yaw, bearing);
      const want = bearing + (side >= 0 ? 1.35 : -1.35);
      ctl.steer = clamp(shortestAngle(v.yaw, want) * 1.1, -1, 1);
      ctl.throttle = d < 150 ? 0.15 : 0.4;
      return ctl;
    }

    const want = Math.atan2(-(tx - v.pos.x), -(tz - v.pos.z));
    const err = shortestAngle(v.yaw, want);
    ctl.steer = Math.abs(err) > 0.05 ? clamp(err * 1.2, -1, 1) : 0;
    ctl.throttle = d > 260 ? 0.9 : d > 150 ? 0.6 : 0.15;
    return ctl;
  }

  // A navigable water point close to a land objective, used as the boat's landing.
  shoreNear(goal) {
    const t = this.game.terrain;
    for (let r = 10; r <= 100; r += 10) {
      for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * Math.PI * 2;
        const x = goal.x + Math.cos(ang) * r, z = goal.z + Math.sin(ang) * r;
        if (t.height(x, z) < t.waterY - 1.6) return { x, z };
      }
    }
    return null;
  }

  // Nearest spot of dry ground, used so a helicopter never sets down at sea.
  dryGroundNear(x, z, maxR = 140) {
    const t = this.game.terrain;
    for (let r = 0; r <= maxR; r += 8) {
      for (let a = 0; a < 12; a++) {
        const ang = (a / 12) * Math.PI * 2;
        const px = x + Math.cos(ang) * r, pz = z + Math.sin(ang) * r;
        if (t.height(px, pz) > t.waterY + 1.2) return { x: px, z: pz };
      }
    }
    return null;
  }

  // Called by the vehicle: where to shoot and whether to pull the trigger.
  vehicleAim(v) {
    const g = this.game;
    const t = this.target;
    if (!t || (t !== g.player && !t.alive)) return null;
    const isVeh = !!t.type && t.pos && !t.soldier;
    const tpos = t === g.player
      ? t.eyePos().add(new THREE.Vector3(0, -0.3, 0))
      : t.pos.clone().setY(t.pos.y + (isVeh ? (isShip(t.type) ? 5 : 1) : 1.15));
    const muzzle = v.seat === 'gunner' || v.type === 'tank' || isShip(v.type)
      ? v.muzzleWorld()
      : v.pos.clone().setY(v.pos.y + 1.9);
    const dist = muzzle.distanceTo(tpos);
    const reach = isShip(v.type) ? 460 : v.type === 'plane' ? 170 : 210;
    if (dist > reach) return null;
    // Aircraft look down from altitude; ground cover does not break that line.
    if (!(v.type === 'plane') && !g.terrain.lineOfSight(muzzle, tpos, 2)) return null;

    const dir = tpos.sub(muzzle).normalize();
    const speed = v.type === 'tank' ? 320 : isShip(v.type) ? 280 : 800;
    const drop = (dist * dist * 9.81) / (2 * speed * speed);
    dir.y += drop;
    const err = (0.002 + dist * 0.00009) * (1.6 - this.skill) * (v.speed > 4 ? 1.6 : 1);
    dir.x += rand(err, -err);
    dir.y += rand(err, -err) * 0.8;
    dir.z += rand(err, -err);
    dir.normalize();

    const ready = this.fireCd <= 0;
    const out = { dir, fireMain: false, fireMG: false };
    if (v.type === 'tank' && v.seat === 'gunner') {
      if (ready && dist > 16) { out.fireMain = true; this.fireCd = rand(4.4, 2.9); }
      else if (ready && dist < 90) { out.fireMG = true; this.fireCd = rand(0.5, 0.22); }
    } else if (isShip(v.type)) {
      const air = t.type === 'plane' || t.type === 'heli';
      // A 13-inch turret is not an anti-aircraft weapon: ships answer aircraft
      // with their secondary battery and leave the main gun for hulls.
      if (ready && v.type !== 'carrier' && !air) {
        out.fireMain = true;
        this.fireCd = rand(v.type === 'cruiser' ? 6.5 : 4.2, v.type === 'cruiser' ? 4.5 : 2.8);
      }
      if (ready && (air || dist < 260)) {
        out.fireMG = v.type === 'carrier' || air;
        if (air) this.fireCd = rand(0.9, 0.45);
      }
    } else if (v.type === 'plane' && ready) {
      out.fireMain = dist < 170;
      if (dist < 110 && Math.random() < 0.3) v.dropBomb();
      this.fireCd = rand(0.5, 0.18);
    } else if (ready) {
      out.fireMain = true;
      this.fireCd = rand(1.4, 0.5);
    }
    return out;
  }

  acquire() {
    const g = this.game;
    let best = null;
    let bestScore = Infinity;
    const eye = this.eye;
    const range = this.def.cat === 'sniper' ? 280 : 210;
    const halfFov = 1.35; // ~155 degree cone, plus close-range awareness

    const scoreOf = (dist, isPlayer, obj) => {
      let score = dist;
      if (isPlayer) score *= 0.9;
      if (obj === this.target) score *= 0.7;
      // Someone shooting at us is the priority.
      if (obj === this.lastAttacker) score *= 0.55;
      if (obj.suppressed > 0.4) score *= 1.25;
      return score;
    };

    const consider = (obj, isPlayer) => {
      const d = this.pos.distanceTo(obj.pos);
      if (d > range) return;
      // Field of view check before the expensive terrain trace.
      if (d > 16) {
        const bearing = Math.atan2(obj.pos.x - this.pos.x, obj.pos.z - this.pos.z);
        if (Math.abs(shortestAngle(this.faceYaw, bearing)) > halfFov) return;
      }
      const score = scoreOf(d, isPlayer, obj);
      if (score >= bestScore) return;
      const targetPoint = isPlayer
        ? obj.eyePos().add(new THREE.Vector3(0, -0.25, 0))
        : obj.pos.clone().setY(obj.pos.y + 1.25);
      if (!g.terrain.lineOfSight(eye, targetPoint, 4)) return;
      best = obj; bestScore = score;
    };

    for (const b of g.bots) {
      if (!b.alive || b.team === this.team || b === this) continue;
      consider(b, false);
    }
    const p = g.player;
    if (!p.dead && p.team !== this.team) consider(p, true);

    // Aircrew and sailors also hunt hulls and aircraft, not just infantry.
    const veh = this.vehicle;
    if (veh && (veh.type === 'plane' || isShip(veh.type))) {
      for (const v of g.vehicles) {
        if (!v.alive || v === veh || v.team === this.team) continue;
        const d = this.pos.distanceTo(v.pos);
        if (d > (veh.type === 'plane' ? 420 : 500)) continue;
        if (d > 30 && !g.terrain.lineOfSight(this.eye, v.pos.clone().setY(v.pos.y + 4), 6)) continue;
        const score = d * (isShip(v.type) ? 0.8 : 0.95);
        if (score < bestScore) { best = v; bestScore = score; }
      }
    }

    if (best) {
      if (best !== this.target) {
        this.reaction = rand(0.5, 0.16) * (1.5 - this.skill);
        this.alertPos = { x: best.pos.x, z: best.pos.z };
        this.alertT = Math.max(this.alertT, 4);
        // Shout a contact to the rest of the squad.
        for (const o of g.bots) {
          if (o === this || !o.alive || o.team !== this.team) continue;
          if (Math.hypot(o.pos.x - this.pos.x, o.pos.z - this.pos.z) < 45) {
            o.alertPos = { x: best.pos.x, z: best.pos.z };
            o.alertT = Math.max(o.alertT, 5);
            if (!o.target && o.faceYaw !== undefined) {
              o.faceYaw = Math.atan2(best.pos.x - o.pos.x, best.pos.z - o.pos.z);
              o.scanBase = null;
            }
          }
        }
      }
      this.target = best;
      this.targetDist = this.pos.distanceTo(best.pos);
      this.los = true;
    } else {
      // Lose the target but keep hunting the last known position.
      if (this.target) this.memory = { x: this.target.pos.x, z: this.target.pos.z, t: 8 };
      this.target = null;
      this.los = false;
      this.targetDist = 999;
    }
  }

  alertAllies(pos, radius = 80) {
    for (const o of this.game.bots) {
      if (o === this || !o.alive || o.team !== this.team) continue;
      if (Math.hypot(o.pos.x - pos.x, o.pos.z - pos.z) < radius) {
        o.alertPos = { x: pos.x, z: pos.z };
        o.alertT = Math.max(o.alertT, 7);
      }
    }
  }

  reloadIfNeeded() {
    if (this.ammo <= 0 && this.reloadT <= 0) this.reloadT = this.def.reload * rand(1.15, 0.95);
  }

  tryShoot(dt) {
    if (this.reloadT > 0) return;
    if (this.ammo <= 0) { this.reloadIfNeeded(); return; }
    if (this.swimming) return;
    const range = this.engageRange();
    if (this.targetDist > range) return;
    if (this.fireCd > 0) return;

    const t = this.target;
    if (!t || (t !== this.game.player && !t.alive)) return;

    const g = this.game;
    const dist = this.targetDist;
    const origin = this.pos.clone().setY(this.pos.y + 1.45);

    // Aim for the head at closer ranges when the shooter is good.
    const head = dist < 55 && Math.random() < (this.skill - 0.45) * 0.55;
    const lead = t.vel ? t.vel.clone().multiplyScalar(dist / this.def.velocity).multiplyScalar(0.85) : new THREE.Vector3();
    const base = t === g.player
      ? t.eyePos().add(new THREE.Vector3(0, head ? 0 : -0.55, 0))
      : t.pos.clone().setY(t.pos.y + (head ? 1.62 : 1.12));
    const aim = base.add(lead);
    const dir = aim.sub(origin).normalize();
    // Gravity drop for this range: theta ~= g * d / (2 v^2).
    dir.y += (9.81 * dist) / (2 * this.def.velocity * this.def.velocity);

    // Accuracy: skill, stance, suppression and the shooter's own movement.
    const moving = Math.hypot(this.vel.x, this.vel.z) > 2.5 || this.debugSpeed > 3;
    const errBase = (0.0016 + dist * 0.00006)
      * (1.5 - this.skill)
      * (this.crouch > 0.5 ? 0.62 : 1)
      * (moving ? 1.5 : 1)
      * (1 + this.suppressed * 1.2);
    dir.x += rand(errBase, -errBase);
    dir.y += rand(errBase, -errBase) * 0.7;
    dir.z += rand(errBase, -errBase);
    dir.normalize();

    this.ammo--;
    g.effects.bullet({
      pos: origin.clone().addScaledVector(dir, 0.55), dir,
      speed: this.def.velocity, damage: g.settings.botDamage * (this.def.damage / 33),
      team: this.team, owner: this, tracer: Math.random() < 0.45, weapon: this.weaponId,
      headshot: head,
    });

    if (dist < 90) {
      g.audio.gunshot(this.def.sound, this.pos);
      g.effects.muzzleFlash(origin.clone().addScaledVector(dir, 0.5), dir);
    }
    this.soldier.recoil = 1;
    // Gunfire gives the position away to nearby enemies.
    this.alertAllies(this.pos, 55);
    for (const o of g.bots) {
      if (!o.alive || o.team === this.team) continue;
      if (Math.hypot(o.pos.x - this.pos.x, o.pos.z - this.pos.z) < 85) {
        o.alertPos = { x: this.pos.x, z: this.pos.z };
        o.alertT = Math.max(o.alertT, 5);
      }
    }

    // Burst control.
    if (this.burstLeft <= 0) {
      this.burstLeft = Math.floor(rand(6, 2));
      this.fireCd = rand(0.85, 0.3) + dist * 0.002 + (1 - this.skill) * 0.2;
    } else {
      this.burstLeft--;
      this.fireCd = this.def.auto ? 60 / this.def.rpm * rand(1.25, 0.95) : rand(0.5, 0.2);
    }
    this.reloadIfNeeded();
  }

  damage(amount, opts = {}) {
    if (!this.alive) return;
    this.hp -= amount;
    this.suppressed = Math.min(1, this.suppressed + amount / 180);
    if (opts.from) {
      this.lastAttacker = opts.owner;
      this.alertPos = { x: opts.from.x, z: opts.from.z };
      this.alertT = Math.max(this.alertT, 6);
      this.alertAllies(opts.from, 70);
    }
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

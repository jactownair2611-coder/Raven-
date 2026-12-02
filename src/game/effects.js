import * as THREE from 'three';
import { clamp, rand } from '../core/math.js';

function puffTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,0.95)');
  grd.addColorStop(0.45, 'rgba(255,255,255,0.45)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const TRACER_GEO = new THREE.BoxGeometry(0.045, 0.045, 1);
const TRACER_MAT = new THREE.MeshBasicMaterial({ color: 0xffd28a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
const CASING_GEO = new THREE.CylinderGeometry(0.007, 0.007, 0.026, 6);
const CASING_MAT = new THREE.MeshStandardMaterial({ color: 0xb08a3e, roughness: 0.35, metalness: 0.85 });
CASING_MAT.userData.shared = true;

function sphereHit(p0, p1, c, r) {
  const dx = p1.x - p0.x, dy = p1.y - p0.y, dz = p1.z - p0.z;
  const fx = p0.x - c.x, fy = p0.y - c.y, fz = p0.z - c.z;
  const a = dx * dx + dy * dy + dz * dz;
  if (a < 1e-8) return fx * fx + fy * fy + fz * fz < r * r;
  const b = 2 * (fx * dx + fy * dy + fz * dz);
  const cc = fx * fx + fy * fy + fz * fz - r * r;
  const disc = b * b - 4 * a * cc;
  if (disc < 0) return false;
  const sq = Math.sqrt(disc);
  const t = (-b - sq) / (2 * a);
  return t >= 0 && t <= 1;
}

export class Effects {
  constructor(game) {
    this.game = game;
    this.scene = game.scene;
    this.bullets = [];
    this.fx = [];
    this.impacts = [];
    this.grenades = [];
    this.smokes = [];
    this.pool = [];
    this.tex = puffTexture();
    this.lightPool = [];
    this.maxBullets = 420;
  }

  tracer(pos, dir, len = 7) {
    const m = new THREE.Mesh(TRACER_GEO, TRACER_MAT.clone());
    m.position.copy(pos).addScaledVector(dir, -len / 2);
    m.scale.z = len;
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    m.renderOrder = 3;
    this.scene.add(m);
    this.fx.push({ m, age: 0, life: 0.09, kind: 'tracer' });
  }

  bullet(opts) {
    const { pos, dir, speed = 850, damage = 30, team = 'eagle', owner = null, tracer = false, gravity = 9.81, life = 4, headMult = 2.4 } = opts;
    if (this.bullets.length > this.maxBullets) return;
    const d = dir.clone().normalize();
    if (tracer) this.tracer(pos, d);
    this.bullets.push({
      pos: pos.clone(), prev: pos.clone(), vel: d.multiplyScalar(speed),
      damage, team, owner, life, gravity, headMult, travelled: 0,
      tracer: tracer ? 1 : 0, weapon: opts.weapon || null, explode: opts.explode || null,
    });
  }

  impact(pos, normal, surface = 'dirt') {
    const colors = { dirt: 0x6b5b43, grass: 0x4c5b31, rock: 0x8a8a86, sand: 0xb9a67c, metal: 0xc9c9c9, water: 0x9fc8d6, snow: 0xe8f0f8, concrete: 0xa9a9a4 };
    const color = colors[surface] ?? colors.dirt;
    const mat = new THREE.SpriteMaterial({ map: this.tex, color, transparent: true, opacity: 0.85, depthWrite: false });
    const s = new THREE.Sprite(mat);
    s.position.copy(pos);
    s.scale.setScalar(0.5 + rand(0.5));
    this.scene.add(s);
    this.fx.push({ m: s, age: 0, life: 0.5, kind: 'impact', vel: new THREE.Vector3(normal.x * 1.2, 1.4, normal.z * 1.2) });
  }

  groundAt(x, z) {
    const t = this.game?.terrain;
    return t ? Math.max(t.height(x, z), t.waterY ?? -999) : 0;
  }

  // Spent brass, thrown to the right and dropped by gravity.
  casing(pos, right) {
    if (this.fx.length > 260) return;
    const m = new THREE.Mesh(CASING_GEO, CASING_MAT);
    m.position.copy(pos);
    this.scene.add(m);
    this.fx.push({
      m, age: 0, life: 1.1, kind: 'casing', gravity: 1,
      vel: new THREE.Vector3(right.x * rand(2.6, 1.4) + rand(0.5, -0.5), rand(2.2, 1.2), right.z * rand(2.6, 1.4)),
      spin: new THREE.Vector3(rand(9, -9), rand(9, -9), rand(9, -9)),
    });
  }

  // Thin wisp off a hot barrel after a long burst.
  barrelSmoke(pos, dir) {
    const mat = new THREE.SpriteMaterial({ map: this.tex, color: 0xb9bcb6, transparent: true, opacity: 0.32, depthWrite: false });
    const s = new THREE.Sprite(mat);
    s.position.copy(pos).addScaledVector(dir, 0.2);
    s.scale.setScalar(0.22);
    this.scene.add(s);
    this.fx.push({ m: s, age: 0, life: 0.9, kind: 'vapor', grow: 2.4, vel: new THREE.Vector3(rand(0.35, -0.35), rand(0.9, 0.4), rand(0.35, -0.35)) });
  }

  muzzleFlash(pos, dir, big = false) {
    const light = this.getLight();
    light.position.copy(pos);
    light.intensity = big ? 22 : 10;
    light.distance = big ? 18 : 10;
    this.fx.push({ light, age: 0, life: 0.055, kind: 'light' });

    const mat = new THREE.SpriteMaterial({ map: this.tex, color: 0xffc060, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
    const s = new THREE.Sprite(mat);
    s.position.copy(pos).addScaledVector(dir, 0.25);
    s.scale.setScalar(big ? 1.7 : 0.9);
    this.scene.add(s);
    this.fx.push({ m: s, age: 0, life: 0.07, kind: 'flash', grow: 2 });
  }

  getLight() {
    const l = this.lightPool.pop();
    if (l) { l.visible = true; l.intensity = 0; return l; }
    const nl = new THREE.PointLight(0xffb060, 0, 14, 2);
    this.scene.add(nl);
    return nl;
  }

  smokeCloud(pos, radius = 8, life = 13, color = 0xd6d6d0) {
    const group = new THREE.Group();
    group.position.copy(pos);
    for (let i = 0; i < 14; i++) {
      const mat = new THREE.SpriteMaterial({ map: this.tex, color, transparent: true, opacity: 0.5, depthWrite: false });
      const s = new THREE.Sprite(mat);
      s.position.set(rand(3, -3), rand(2.5, 0.5), rand(3, -3));
      s.scale.setScalar(2 + rand(2));
      group.add(s);
    }
    this.scene.add(group);
    this.smokes.push({ group, age: 0, life, radius });
  }

  explode(pos, radius = 8, damage = 160, team = null, owner = null) {
    this.game.audio.explosion(pos);

    const flash = this.getLight();
    flash.position.copy(pos);
    flash.intensity = 90;
    flash.distance = radius * 9;
    this.fx.push({ light: flash, age: 0, life: 0.28, kind: 'light' });

    const ball = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color: 0xffa03c, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
    );
    ball.position.copy(pos);
    this.scene.add(ball);
    this.fx.push({ m: ball, age: 0, life: 0.55, kind: 'ball', radius });

    for (let i = 0; i < 10; i++) {
      const mat = new THREE.SpriteMaterial({ map: this.tex, color: 0x2a2622, transparent: true, opacity: 0.7, depthWrite: false });
      const s = new THREE.Sprite(mat);
      s.position.copy(pos).add(new THREE.Vector3(rand(radius * 0.5, -radius * 0.3), rand(2, 0.2), rand(radius * 0.5, -radius * 0.3)));
      s.scale.setScalar(2 + rand(3));
      this.scene.add(s);
      this.fx.push({ m: s, age: 0, life: 1.6 + rand(0.8), kind: 'smoke', vel: new THREE.Vector3(rand(1.6, -0.6), 1.6 + rand(1.5), rand(1.6, -0.6)), grow: 3 });

      const dMat = new THREE.MeshBasicMaterial({ color: 0x3a322a });
      const debris = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.2), dMat);
      debris.position.copy(pos);
      this.scene.add(debris);
      this.fx.push({
        m: debris, age: 0, life: 1.0, kind: 'debris',
        vel: new THREE.Vector3(rand(14, -14), rand(20, 5), rand(14, -14)),
        spin: new THREE.Vector3(rand(8, -8), rand(8, -8), rand(8, -8)),
      });
    }

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.6, 1, 40),
      new THREE.MeshBasicMaterial({ color: 0xffca8a, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(pos);
    ring.position.y = this.game.terrain.height(pos.x, pos.z) + 0.2;
    this.scene.add(ring);
    this.fx.push({ m: ring, age: 0, life: 0.55, kind: 'ring', radius });

    this.game.damageArea(pos, radius, damage, team, owner);
  }

  rocket(pos, dir, opts = {}) {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.72, 8),
      new THREE.MeshStandardMaterial({ color: 0x55603f, roughness: 0.6, metalness: 0.3 })
    );
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    mesh.position.copy(pos);
    this.scene.add(mesh);
    this.grenades.push({
      m: mesh,
      vel: dir.clone().normalize().multiplyScalar(opts.speed || 95),
      fuse: 12, radius: opts.radius ?? 8.5, damage: opts.damage ?? 230,
      team: opts.team ?? 'eagle', owner: opts.owner ?? null, age: 0,
      smoke: false, rocket: 1, gravity: 0,
      homing: opts.homing || 0, target: opts.target || null, wake: !!opts.wake,
      spin: new THREE.Vector3(0, 0, 0),
    });
  }

  throwGrenade(pos, dir, opts = {}) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 8, 6),
      new THREE.MeshStandardMaterial({ color: opts.smoke ? 0x8a8f7a : 0x3f4a35, roughness: 0.7 })
    );
    mesh.position.copy(pos);
    mesh.castShadow = true;
    this.scene.add(mesh);
    const g = {
      m: mesh,
      vel: dir.clone().multiplyScalar(opts.speed || 18),
      fuse: opts.fuse ?? 3.2,
      radius: opts.radius ?? 10,
      damage: opts.damage ?? 150,
      team: opts.team ?? 'eagle',
      owner: opts.owner ?? null,
      smoke: !!opts.smoke,
      spin: new THREE.Vector3(rand(9, -9), rand(9, -9), rand(9, -9)),
      age: 0,
    };
    this.grenades.push(g);
  }

  update(dt) {
    const game = this.game;
    const terrain = game.terrain;

    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.life -= dt;
      if (b.life <= 0) { this.bullets.splice(i, 1); continue; }

      const steps = Math.max(1, Math.ceil((b.vel.length() * dt) / 3.5));
      let hit = false;

      for (let s = 0; s < steps && !hit; s++) {
        b.prev.copy(b.pos);
        b.vel.y -= b.gravity * dt / steps;
        b.pos.addScaledVector(b.vel, dt / steps);
        b.travelled += b.vel.length() * dt / steps;

        // Terrain.
        const gh = terrain.height(b.pos.x, b.pos.z);
        if (b.pos.y <= gh) {
          const surf = b.pos.y < terrain.waterY ? 'water' : terrain.surfaceAt(b.pos.x, b.pos.z);
          this.impact(b.pos.clone().setY(gh + 0.02), new THREE.Vector3(0, 1, 0), surf);
          if (surf === 'water') this.game.audio.burst({ dur: 0.18, freq: 900, gain: 0.12, pos: b.pos });
          hit = true;
          break;
        }

        // Destructible cover.
        if (game.cover?.hitSegment(b.prev, b.pos, b.damage, { weapon: b.weapon })) {
          hit = true;
          break;
        }

        // Soldiers.
        for (const bot of game.bots) {
          if (!bot.alive || bot.team === b.team) continue;
          const p = bot.pos;
          if (Math.abs(p.x - b.pos.x) > 2.2 || Math.abs(p.z - b.pos.z) > 2.2) continue;
          const headC = new THREE.Vector3(p.x, p.y + 1.66, p.z);
          const bodyC = new THREE.Vector3(p.x, p.y + 1.12, p.z);
          if (sphereHit(b.prev, b.pos, headC, 0.2)) {
            game.damageSoldier(bot, b.damage * b.headMult, { head: true, from: b.prev.clone(), team: b.team, owner: b.owner, weapon: b.weapon });
            hit = true; break;
          }
          if (sphereHit(b.prev, b.pos, bodyC, 0.36)) {
            game.damageSoldier(bot, b.damage, { head: false, from: b.prev.clone(), team: b.team, owner: b.owner, weapon: b.weapon });
            hit = true; break;
          }
        }
        if (hit) break;

        // Vehicles.
        for (const v of game.vehicles) {
          if (!v.alive || v.team === b.team) continue;
          const hits = v.hitSegment ? v.hitSegment(b.prev, b.pos) : sphereHit(b.prev, b.pos, v.pos, v.radius);
          if (hits) {
            game.damageVehicle(v, b.damage * (b.antiAir ? 1 : 0.55), b.team, b.owner);
            this.impact(b.pos.clone(), new THREE.Vector3(0, 1, 0), 'metal');
            hit = true; break;
          }
        }
        if (hit) break;

        // Player.
        if (b.team !== game.player.team && !game.player.dead) {
          const pc = game.player.eyePos();
          if (sphereHit(b.prev, b.pos, pc.clone().setY(pc.y - 0.25), 0.36)) {
            game.player.takeDamage(b.damage, b.prev.clone(), b.owner);
            hit = true; break;
          }
          const d = pc.distanceTo(b.pos);
          if (d < 3.2 && Math.random() < 0.35) game.audio.whizz(b.pos);
        }
      }

      if (hit) {
        if (b.explode) this.explode(b.pos.clone(), b.explode.radius, b.explode.damage, b.team, b.owner);
        this.bullets.splice(i, 1);
      }
    }

    // Grenades.
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.age += dt;
      g.vel.y -= (g.gravity ?? 18) * dt;
      // Guided missiles steer towards their lock; unguided rockets just fly.
      if (g.homing && g.target && g.target.alive && g.age < 9) {
        const tp = g.target.pos.clone();
        tp.y += 1.2;
        const want = tp.sub(g.m.position).normalize().multiplyScalar(g.vel.length());
        g.vel.lerp(want, Math.min(1, g.homing * dt));
      }
      g.m.position.addScaledVector(g.vel, dt);
      if (g.wake) {
        const puff = this.fx[this.fx.length - 1];
        if (!puff || puff.kind !== 'rocket' || puff.age > 0.3) {
          const mat = new THREE.SpriteMaterial({ map: this.tex, color: 0xdfe6ea, transparent: true, opacity: 0.35, depthWrite: false });
          const sp = new THREE.Sprite(mat);
          sp.position.copy(g.m.position);
          sp.scale.setScalar(1.1);
          this.scene.add(sp);
          this.fx.push({ m: sp, age: 0, life: 0.9, kind: 'rocket' });
        }
      }
      const gh = terrain.height(g.m.position.x, g.m.position.z);
      const groundHit = g.m.position.y < gh + 0.09;
      if (groundHit) {
        g.m.position.y = gh + 0.09;
        if (g.rocket) {
          this.explode(g.m.position.clone(), g.radius, g.damage, g.team, g.owner);
          this.scene.remove(g.m);
          this.grenades.splice(i, 1);
          continue;
        }
        if (Math.abs(g.vel.y) > 1.2) game.audio.burst({ dur: 0.05, freq: 1400, gain: 0.1, pos: g.m.position });
        g.vel.y *= -0.35;
        g.vel.x *= 0.72; g.vel.z *= 0.72;
        g.spin.multiplyScalar(0.6);
      }
      if (g.rocket) {
        const puff = this.fx[this.fx.length - 1];
        if (!puff || puff.kind !== 'rocket' || puff.age > 0.22) {
          const mat = new THREE.SpriteMaterial({ map: this.tex, color: 0xbfbcb0, transparent: true, opacity: 0.4, depthWrite: false });
          const sp = new THREE.Sprite(mat);
          sp.position.copy(g.m.position);
          sp.scale.setScalar(0.5);
          this.scene.add(sp);
          this.fx.push({ m: sp, age: 0, life: 0.6, kind: 'rocket' });
        }
      }
      g.m.rotation.x += g.spin.x * dt;
      g.m.rotation.z += g.spin.z * dt;

      if (g.age > g.fuse) {
        const pos = g.m.position.clone();
        this.scene.remove(g.m);
        if (g.smoke) {
          this.smokeCloud(pos, g.radius, 14);
          game.audio.burst({ dur: 1.2, freq: 800, gain: 0.3, pos, sweep: 0.3 });
        } else {
          this.explode(pos, g.radius, g.damage, g.team, g.owner);
        }
        this.grenades.splice(i, 1);
      }
    }

    // Generic effect ticking.
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const e = this.fx[i];
      e.age += dt;
      const t = e.age / e.life;

      if (e.kind === 'light') {
        e.light.intensity *= Math.pow(0.0016, dt);
        if (t >= 1) { e.light.visible = false; e.light.intensity = 0; this.lightPool.push(e.light); this.fx.splice(i, 1); }
        continue;
      }
      if (e.kind === 'tracer') {
        e.m.material.opacity = 0.85 * (1 - t);
        e.m.scale.z *= 0.9;
      } else if (e.kind === 'impact') {
        e.m.material.opacity = 0.85 * (1 - t);
        e.m.scale.addScalar(dt * 2.4);
        e.m.position.addScaledVector(e.vel, dt);
        e.vel.multiplyScalar(0.92);
      } else if (e.kind === 'flash') {
        e.m.material.opacity = 0.95 * (1 - t);
        e.m.scale.addScalar(dt * 6);
      } else if (e.kind === 'ball') {
        const s = 0.6 + t * e.radius;
        e.m.scale.setScalar(s);
        e.m.material.opacity = 0.95 * (1 - t);
      } else if (e.kind === 'smoke') {
        e.m.material.opacity = 0.7 * (1 - t) * 0.8;
        e.m.scale.addScalar(dt * e.grow);
        e.m.position.addScaledVector(e.vel, dt);
        e.vel.y += dt * 0.6;
        e.vel.multiplyScalar(0.985);
      } else if (e.kind === 'debris') {
        e.vel.y -= 22 * dt;
        e.m.position.addScaledVector(e.vel, dt);
        e.m.rotation.x += e.spin.x * dt;
        e.m.rotation.y += e.spin.y * dt;
        e.m.material.opacity = Math.max(0, 1 - t);
        e.m.material.transparent = true;
      } else if (e.kind === 'casing') {
        e.vel.y -= 16 * dt;
        e.m.position.addScaledVector(e.vel, dt);
        e.m.rotation.x += e.spin.x * dt;
        e.m.rotation.z += e.spin.z * dt;
        if (e.m.position.y < this.groundAt(e.m.position.x, e.m.position.z) + 0.02) {
          e.m.position.y = this.groundAt(e.m.position.x, e.m.position.z) + 0.02;
          e.vel.set(e.vel.x * 0.35, Math.abs(e.vel.y) * 0.22, e.vel.z * 0.35);
          e.spin.multiplyScalar(0.4);
        }
      } else if (e.kind === 'vapor') {
        e.m.material.opacity = 0.32 * (1 - t);
        e.m.scale.addScalar(dt * e.grow);
        e.m.position.addScaledVector(e.vel, dt);
        e.vel.multiplyScalar(0.96);
      } else if (e.kind === 'ring') {
        e.m.scale.setScalar(1 + t * e.radius * 2.2);
        e.m.material.opacity = 0.7 * (1 - t);
      }

      if (e.age >= e.life) {
        this.scene.remove(e.m);
        if (e.m.material && !e.m.material.userData.shared) e.m.material.dispose?.();
        this.fx.splice(i, 1);
      }
    }

    // Smoke clouds slowly dissipate.
    for (let i = this.smokes.length - 1; i >= 0; i--) {
      const s = this.smokes[i];
      s.age += dt;
      const fade = clamp(1 - s.age / s.life, 0, 1);
      for (const sp of s.group.children) {
        sp.material.opacity = 0.42 * Math.min(1, fade * 3);
        sp.scale.addScalar(dt * 0.5);
        sp.position.y += dt * 0.25;
      }
      if (s.age >= s.life) {
        this.scene.remove(s.group);
        for (const sp of s.group.children) { sp.material.dispose(); }
        this.smokes.splice(i, 1);
      }
    }
  }

  clear() {
    for (const b of this.bullets) this.scene.remove(b.m);
    this.bullets.length = 0;
    for (const e of this.fx) this.scene.remove(e.m || e.light);
    this.fx.length = 0;
    for (const g of this.grenades) this.scene.remove(g.m);
    this.grenades.length = 0;
    for (const s of this.smokes) this.scene.remove(s.group);
    this.smokes.length = 0;
  }
}

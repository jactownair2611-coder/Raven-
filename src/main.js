import * as THREE from 'three';
import { Engine } from './core/engine.js';
import { Input } from './core/input.js';
import { AudioEngine } from './core/audio.js';
import { getMap } from './world/maps.js';
import { Terrain } from './world/terrain.js';
import { Scenery } from './world/scenery.js';
import { NavGrid } from './world/nav.js';
import { Effects } from './game/effects.js';
import { Player } from './game/player.js';
import { VehicleManager } from './game/vehicles.js';
import { CoverManager } from './game/cover.js';
import { Match } from './game/match.js';
import { HUD } from './ui/hud.js';
import { Menu } from './ui/menu.js';
import { clamp } from './core/math.js';
import { loadMods } from './core/mods.js';

class Game {
  constructor() {
    this.settings = loadSettings();
    this.engine = new Engine(document.getElementById('app'));
    this.scene = this.engine.scene;
    this.camera = this.engine.camera;
    this.renderer = this.engine.renderer;
    this.input = new Input(this.renderer.domElement);
    this.audio = new AudioEngine();
    this.audio.setVolume(this.settings.volume ?? 0.7);

    this.state = 'menu';
    this.paused = false;
    this.mapOpen = false;
    this.bots = [];
    this.vehicles = [];
    this.bags = [];
    this.charges = [];
    this.match = null;
    this.world = null;
    this.terrain = null;
    this.time = 0;

    this.player = new Player(this);
    this.player.setLoadout({ primary: 'm4', secondary: 'glock', gear: 'frag' });

    this.hud = new HUD(this);
    this.hud.hide();
    this.menu = new Menu(this);
    this.mods = { packs: [], maps: [], weapons: [], errors: [] };
    loadMods()
      .then((res) => {
        this.mods = res;
        this.menu.refreshMods(res);
        if (res.errors.length) console.warn('Mod load issues:', res.errors);
      })
      .catch((e) => {
        this.menu.refreshMods(null);
        console.warn('Mod loading failed:', e);
      });

    this.bindEvents();
    this.menu.show();
    document.getElementById('loading')?.classList.add('hidden');
    this.clock = new THREE.Clock();
    this.loop();

    window.game = this;
  }

  bindEvents() {
    this.input.on('lock', (locked) => {
      if (locked) this.hasLocked = true;
      if (this.state !== 'playing' || this.match?.ended) return;
      if (!locked && this.hasLocked && !this.mapOpen && !this.paused) {
        this.paused = true;
        this.menu.showPause();
      }
    });

    this.renderer.domElement.addEventListener('click', () => {
      if (this.state === 'playing' && !this.mapOpen && !this.paused) this.input.lock();
    });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.state === 'playing') {
        if (this.mapOpen) { this.hud.toggleMap(false); return; }
        if (!this.paused) {
          this.paused = true;
          this.input.unlock();
          this.menu.showPause();
        }
      }
      if (e.code === 'KeyF5') e.preventDefault();
    });

    window.addEventListener('resize', () => this.engine.resize());
  }

  start(config) {
    this.cleanup();
    this.map = getMap(config.map);
    this.engine.applyMap(this.map);
    this.engine.setQuality(this.settings.quality ?? 2);

    this.terrain = new Terrain(this.map);
    this.scene.add(this.terrain.mesh);
    if (this.terrain.water) this.scene.add(this.terrain.water);
    this.scene.add(this.terrain.backdrop);

    this.platforms = [];
    this.world = new Scenery(this, this.terrain);
    this.scene.add(this.world.build());
    this.nav = new NavGrid(this.terrain);

    this.effects = new Effects(this);
    this.cover = new CoverManager(this);
    this.cover.build(this.map, this.world.flags, this.terrain);
    this.vehicles = [];
    this.vehicleManager = new VehicleManager(this);
    this.vehicles = this.vehicleManager.spawn(this.map, this.world.flags);

    this.bots = [];
    this.commanders = null;
    this.match = new Match(this, {
      mode: config.mode,
      tickets: config.mode === 'skirmish' ? Math.max(80, Math.round(config.tickets * 0.6)) : config.tickets,
      botsPerTeam: config.botsPerTeam,
    });
    this.match.start();

    this.player = new Player(this);
    this.player.team = 'eagle';
    this.player.setLoadout(config.loadout);
    const spawn = (config.spawn === 'carrier' && this.carrierSpawn('eagle')) || this.match.spawnPointFor('eagle');
    this.player.spawn(spawn);
    // Deck spawns start standing on the flight deck, not falling past it.
    this.player.pos.y = Math.max(this.player.pos.y, this.platformY(this.player.pos.x, this.player.pos.z) + 0.1);

    this.hud.reset();
    this.hud.show();
    this.hud.setObjective('Capture and hold the objectives');
    document.getElementById('loading')?.classList.add('hidden');
    this.audio.init();
    this.audio.setVolume(this.settings.volume ?? 0.7);
    this.settings.botDamage = config.botDamage ?? 26;

    this.state = 'playing';
    this.paused = false;
    this.player.swimming = false;
    this.hasLocked = false;
    this.mapOpen = false;
    this.time = 0;
    this.clock.getDelta();
    this.input.lock();
    this.hud.toast(`${this.map.name} — ${config.mode.toUpperCase()}`);
  }

  cleanup() {
    if (this.world) {
      this.scene.remove(this.world.group);
      this.world = null;
    }
    this.nav = null;
    if (this.terrain) {
      this.scene.remove(this.terrain.mesh);
      if (this.terrain.water) this.scene.remove(this.terrain.water);
      this.scene.remove(this.terrain.backdrop);
      this.terrain.mesh.geometry.dispose();
      this.terrain = null;
    }
    if (this.effects) { this.effects.clear(); this.effects = null; }
    if (this.cover) { this.cover.clear(); this.cover = null; }
    if (this.vehicleManager) { this.vehicleManager.clear(); this.vehicleManager = null; }
    for (const b of this.bots) b.dispose();
    this.bots = [];
    this.commanders = null;
    for (const bag of this.bags) this.scene.remove(bag.mesh);
    this.bags = [];
    for (const c of this.charges) this.scene.remove(c.mesh);
    this.charges = [];
    this.vehicles = [];
    this.match = null;
    if (this.player) {
      this.camera.remove(this.player.gunGroup);
      this.camera.remove(this.player.muzzleLight);
    }
    this.hud.toggleMap(false);
  }

  quitToMenu() {
    this.state = 'menu';
    this.paused = false;
    this.input.unlock();
    this.cleanup();
    this.hud.hide();
    this.menu.state = 'deploy';
    this.menu.show();
    this.menu.build();
    this.menu.root.classList.remove('hidden');
  }

  update(dt) {
    this.time += dt;
    const p = this.player;
    // A match can be torn down between frames while the menu fades back in.
    if (!this.terrain || !this.world) return;

    p.update(dt);

    this.commanders?.update(dt);
    for (const b of this.bots) b.update(dt);
    for (const v of this.vehicles) v.update(dt);
    this.effects.update(dt);
    this.match.update(dt);
    this.world.update(dt, this.time);

    // Ammo bags and charges.
    for (let i = this.bags.length - 1; i >= 0; i--) {
      const bag = this.bags[i];
      bag.t -= dt;
      if (!p.dead && p.pos.distanceTo(bag.mesh.position) < 3) {
        for (const s of p.slots) {
          if (!s.def.gear) s.reserve = Math.max(s.reserve, s.def.mag * 4);
        }
        if (!bag.used) {
          bag.used = true;
          this.hud.toast('Resupplied');
          this.audio.click();
          this.hud.refreshWeapon();
        }
      }
      if (bag.t <= 0) {
        this.scene.remove(bag.mesh);
        this.bags.splice(i, 1);
      }
    }

    for (let i = this.charges.length - 1; i >= 0; i--) {
      const c = this.charges[i];
      c.t -= dt;
      if (c.t < 3 && Math.floor(c.t * 2) !== Math.floor((c.t + dt) * 2)) this.audio.click();
      if (c.t <= 0) {
        this.effects.explode(c.mesh.position.clone(), 13, 280, p.team, p);
        this.scene.remove(c.mesh);
        this.charges.splice(i, 1);
      }
    }

    this.audio.listener.x = p.pos.x;
    this.audio.listener.y = p.pos.y;
    this.audio.listener.z = p.pos.z;
    this.audio.listener.yaw = p.yaw;

    const focus = p.inVehicle ? p.inVehicle.pos : p.pos;
    this.engine.followShadow(focus);
    this.hud.update(dt);
  }

  loop() {
    requestAnimationFrame(() => this.loop());
    const dt = Math.min(this.clock.getDelta(), 0.05);
    if (this.state === 'playing' && !this.paused && !this.mapOpen) {
      this.update(dt);
    } else if (this.state === 'playing') {
      this.hud.update(0);
    }
    // Clear per-frame input state. Without this, mouse deltas accumulate and the
    // view keeps turning after the mouse stops, and held "pressed" flags stick.
    this.input.endFrame();
    this.engine.render(dt);
  }

  // ---------------- combat plumbing ----------------
  damageSoldier(bot, amount, opts = {}) {
    if (!bot || !bot.alive) return;
    const wasAlive = bot.alive;
    bot.damage(amount, opts);
    if (opts.owner === this.player) {
      this.hud.hitmarker(!!opts.head, !bot.alive);
      this.audio.hitmarker(!!opts.head);
      if (bot.alive) this.player.score += 10;
    }
  }

  damageVehicle(v, amount, team, owner) {
    if (!v || !v.alive) return;
    v.damage(amount, 'bullet');
    if (owner === this.player) {
      this.hud.hitmarker(false, false);
      this.player.score += 15;
    }
  }

  damageArea(pos, radius, damage, team, owner) {
    this.cover?.damageSphere(pos, radius, damage, { team, owner });
    for (const bot of this.bots) {
      if (!bot.alive) continue;
      if (team && bot.team === team && bot !== owner) continue;
      const d = bot.pos.distanceTo(pos);
      if (d > radius) continue;
      if (!this.terrain.lineOfSight(pos, bot.pos.clone().setY(bot.pos.y + 1), 3)) continue;
      const falloff = 1 - d / radius;
      this.damageSoldier(bot, damage * falloff * 0.85, {
        head: false, from: pos, team: team || 'neutral', owner, weapon: 'explosive',
      });
    }

    const p = this.player;
    if (!p.dead) {
      const d = p.pos.distanceTo(pos);
      if (d < radius) {
        const falloff = 1 - d / radius;
        p.takeDamage(damage * falloff * 0.55, pos, owner);
      }
    }

    for (const v of this.vehicles) {
      if (!v.alive) continue;
      // Blasts do not wreck friendly hulls, including the one that dropped them.
      if (team && v.team === team && v.driver !== owner && v.gunner !== owner) continue;
      const d = v.pos.distanceTo(pos);
      if (d < radius + v.radius) {
        this.damageVehicle(v, damage * (1 - d / (radius + v.radius)) * 1.2, team, owner);
      }
    }
  }

  // Deck height at a point: carrier flight decks, cruiser/frigate decks and
  // harbour piers are all walkable, so troops can fight across them.
  platformY(x, z) {
    let best = -Infinity;
    for (const p of this.platforms) {
      const dx = x - p.x, dz = z - p.z;
      const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) <= p.hw && Math.abs(lz) <= p.hd) best = Math.max(best, p.y);
    }
    for (const v of this.vehicles) {
      if (!v.alive || !v.platform) continue;
      const dx = x - v.pos.x, dz = z - v.pos.z;
      const c = Math.cos(v.yaw), s = Math.sin(v.yaw);
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) <= v.platform.hw && Math.abs(lz) <= v.platform.hd) {
        best = Math.max(best, v.pos.y + v.platform.y);
      }
    }
    return best;
  }

  carrierOf(team) {
    return this.vehicles.find((v) => v.alive && v.type === 'carrier' && v.team === team) || null;
  }

  // Rear of the flight deck, clear of the island and the parked jets.
  carrierSpawn(team) {
    const c = this.carrierOf(team);
    if (!c) return null;
    const fwd = new THREE.Vector3(-Math.sin(c.yaw), 0, -Math.cos(c.yaw));
    const p = c.pos.clone().addScaledVector(fwd, -48);
    p.y = c.pos.y + c.deckY + 0.15;
    return p;
  }

  toggleVehicle() {
    const p = this.player;
    if (p.dead) return;
    if (p.inVehicle) { this.exitVehicle(); return; }
    const v = this.vehicleManager.nearest(p.pos, 6);
    if (!v) { this.hud.toast('No vehicle nearby'); return; }
    const displaced = v.driver;
    if (displaced && displaced !== p) {
      v.driver = null;
      if (displaced.leaveVehicle) displaced.leaveVehicle();
    }
    v.board(p, 'driver');
    p.inVehicle = v;
    p.yaw = v.yaw;
    p.pitch = -0.06;
    p.swimming = false;
    p.parachute = 0;
    v.team = 'eagle';
    p.pos.copy(v.pos);
    this.hud.toast(displaced ? `Took the ${v.type.toUpperCase()}` : `Entered ${v.type.toUpperCase()}`);
    if (v.type === 'plane') this.hud.toast('W/S throttle · A/D roll · Space/Shift pitch · G bomb', 'eagle');
    this.audio.click();
    this.hud.refreshWeapon();
  }

  exitVehicle(force = false) {
    const p = this.player;
    const v = p.inVehicle;
    if (!v) return;
    const side = new THREE.Vector3(Math.cos(v.yaw), 0, -Math.sin(v.yaw)).multiplyScalar(3.2);
    const out = v.pos.clone().add(side);
    const ground = this.terrain.height(out.x, out.z);
    p.pos.copy(out);
    // Bailing out of an aircraft deploys a canopy instead of dropping you.
    if (v.type === 'plane' && v.pos.y > this.terrain.height(v.pos.x, v.pos.z) + 9) {
      p.pos.copy(v.pos).setY(v.pos.y - 2);
      p.parachute = 1;
      p.vel.set(0, -2, 0);
      p.swimming = false;
      p.hp = Math.max(1, p.hp);
      this.hud.toast('Parachute deployed');
    } else if (this.terrain.waterY > -30 && ground < this.terrain.waterY - 1.0) {
      // Stepping off a boat drops you into the water, so start swimming properly.
      p.pos.y = this.terrain.waterY - 0.55;
      p.swimming = true;
    } else {
      p.pos.y = ground;
      p.swimming = false;
    }
    v.leave(p);
    p.inVehicle = null;
    this.hud.toast('Exited vehicle');
    if (!force) this.audio.click();
    this.hud.refreshWeapon();
  }

  dropAmmo(pos) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.45, 0.6),
      new THREE.MeshStandardMaterial({ color: 0x4d5a3a, roughness: 0.9 })
    );
    m.position.copy(pos).setY(this.terrain.height(pos.x, pos.z) + 0.22);
    m.castShadow = true;
    this.scene.add(m);
    this.bags.push({ mesh: m, t: 45, used: false });
  }

  dropC4(pos) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.14, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x9a9e8a, roughness: 0.9 })
    );
    m.position.copy(pos).setY(this.terrain.height(pos.x, pos.z) + 0.08);
    this.scene.add(m);
    this.charges.push({ mesh: m, t: 7 });
    this.hud.toast('C4 planted — 7s');
  }

  onMatchEnd(result, match) {
    this.paused = false;
    this.hud.toggleMap(false);
    this.menu.showEnd(result, match || this.match);
  }
}

function loadSettings() {
  const defaults = { sens: 50, volume: 0.7, quality: 2, invertY: false, botDamage: 26 };
  try {
    const raw = localStorage.getItem('ravenfield.settings');
    if (!raw) return defaults;
    return { ...defaults, ...JSON.parse(raw) };
  } catch (e) {
    return defaults;
  }
}

const game = new Game();
export default game;

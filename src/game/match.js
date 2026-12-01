import * as THREE from 'three';
import { clamp, rand, pick } from '../core/math.js';
import { Bot } from './bots.js';
import { Commanders } from './commander.js';

export class Match {
  constructor(game, config) {
    this.game = game;
    this.config = config;
    this.mode = config.mode;
    this.tickets = { eagle: config.tickets, raven: config.tickets };
    this.maxTickets = config.tickets;
    this.ended = false;
    this.time = 0;
    this.squads = [];
    this.order = { type: 'auto' };
    this.wave = 0;
    this.waveTimer = 4;
    this.killFeed = [];
    this.stats = { eagle: 0, raven: 0 };
    this.firstBlood = false;
  }

  start() {
    const g = this.game;
    const flags = g.world.flags;

    // Initial ownership.
    flags.forEach((f) => {
      if (f.index === 0) { f.team = 'eagle'; f.progress = 100; }
      else if (f.index === flags.length - 1) { f.team = 'raven'; f.progress = -100; }
      else { f.team = 'neutral'; f.progress = 0; }
      g.world.setFlagTeam(f, f.team);
    });

    const perTeam = this.config.botsPerTeam;
    for (let i = 0; i < perTeam; i++) {
      for (const team of ['eagle', 'raven']) {
        const bot = new Bot(g, team, g.bots.length + 1);
        // Four squads per army, filled in order, so each squad has a leader,
        // followers and a shared order from its own commander.
        bot.squad = i % 4;
        g.bots.push(bot);
        const sp = this.spawnPointFor(team);
        bot.spawnAt(sp);
      }
    }
    g.commanders = new Commanders(g);
    g.vehicleManager?.seedCrews(g.bots);

    if (this.mode === 'survival') {
      this.tickets.raven = 9999;
      for (const b of g.bots) {
        if (b.team === 'raven') { b.spawnAt(new THREE.Vector3(0, 0, 9999)); b.alive = false; }
      }
      this.spawnWave();
    }
  }

  spawnPointFor(team) {
    const g = this.game;
    // Part of each wave arrives on the deck of the team carrier when it is
    // still afloat, so the carrier keeps acting as a forward spawn.
    if (Math.random() < 0.35) {
      const freeJet = g.vehicles.some((v) => v.alive && v.team === team
        && v.type === 'plane' && v.carried && !v.driver);
      if (freeJet) {
        const deck = this.carrierSpawn(team);
        if (deck) return deck;
      }
    }
    const flags = g.world.flags;
    const owned = flags.filter((f) => f.team === team);
    const f = owned.length ? pick(owned) : flags[team === 'eagle' ? 0 : flags.length - 1];
    for (let tries = 0; tries < 12; tries++) {
      const a = rand(Math.PI * 2), r = rand(16, 5);
      const x = f.x + Math.cos(a) * r, z = f.z + Math.sin(a) * r;
      if (g.terrain.height(x, z) > g.terrain.waterY + 0.3) return new THREE.Vector3(x, g.terrain.height(x, z), z);
    }
    return new THREE.Vector3(f.x, g.terrain.height(f.x, f.z), f.z);
  }

  // Deck spawn for bots on their own carrier, used when the carrier is alive
  // and the soldier has no better forward position.
  carrierSpawn(team) {
    const g = this.game;
    if (!g.carrierSpawn) return null;
    return g.carrierSpawn(team);
  }

  respawnBot(bot) {
    if (this.ended) return;
    if (this.tickets[bot.team] <= 0) return;
    if (this.mode === 'survival' && bot.team === 'raven') return;
    let sp = this.spawnPointFor(bot.team);
    // A soldier dropped on a flight deck climbs straight into a parked jet
    // instead of wandering across the deck and falling into the sea.
    const jet = this.game.vehicles.find((v) => v.alive && v.team === bot.team
      && v.type === 'plane' && v.carried && !v.driver && v.pos.distanceTo(sp) < 95);
    if (jet) {
      sp = new THREE.Vector3(jet.pos.x, this.game.platformY(jet.pos.x, jet.pos.z), jet.pos.z);
    }
    bot.spawnAt(sp);
    if (jet) {
      bot.boardVehicle(jet, 'driver');
      bot.mount = null;
      bot.mountT = 0;
      bot.mountCd = 0;
    }
  }

  onBotKilled(bot, opts) {
    const killer = opts.owner;
    if (killer === this.game.player) {
      this.game.player.kills++;
      this.game.player.score += opts.head ? 150 : 100;
      this.game.hud?.hitmarker(!!opts.head, true);
      this.game.audio.hitmarker(!!opts.head);
    }
    if (killer && killer.kills !== undefined && killer !== this.game.player) {
      killer.kills++;
      killer.score = (killer.score || 0) + 100;
    }

    this.tickets[bot.team] = Math.max(0, this.tickets[bot.team] - 1);
    const label = opts.head ? 'headshot' : bot.weaponId === 'melee' ? 'melee' : 'killed';
    this.game.hud?.killfeed(killer === this.game.player ? 'You' : killer?.name || 'AI', killer?.team, bot.name, bot.team, opts.head);
    if (!this.firstBlood) {
      this.firstBlood = true;
      this.game.hud?.toast('FIRST BLOOD');
    }
  }

  onPlayerDeath(attacker) {
    this.tickets.eagle = Math.max(0, this.tickets.eagle - 1);
    this.game.hud?.killfeed(attacker?.name || 'AI', attacker?.team || 'raven', 'You', 'eagle', false);
    this.game.hud?.toast(`Killed by ${attacker?.name || 'unknown'}`);
  }

  objectiveFor(bot) {
    const g = this.game;
    if (this.mode === 'survival') {
      return g.player.dead ? null : { x: g.player.pos.x, z: g.player.pos.z, radius: 2 };
    }

    // Squad-level orders from the player.
    const isPlayerSquad = this.order.type === 'attack' || this.order.type === 'defend';
    if (isPlayerSquad && bot.team === 'eagle' && bot.squad === 0) {
      const f = this.order.flag;
      if (f) return { x: f.x, z: f.z, radius: 8, flag: f };
    }
    if (this.order.type === 'follow' && bot.team === 'eagle' && bot.squad === 0) {
      return { x: g.player.pos.x, z: g.player.pos.z, radius: 4 };
    }

    // The team commander's squad order outranks the generic lane logic. Both
    // armies run the same commander, so enemy squads attack, defend, regroup
    // and use transport exactly like friendly ones.
    const cmd = g.commanders?.for(bot.team);
    if (cmd) {
      const order = cmd.orderFor(bot);
      if (order) return order;
    }

    const flags = g.world.flags;
    const enemyFlags = flags.filter((f) => f.team !== bot.team && f.team !== 'neutral');
    const neutral = flags.filter((f) => f.team === 'neutral');
    const owned = flags.filter((f) => f.team === bot.team);

    // Hold a lane: squads stick to one objective and only pick again once it
    // has been taken or lost, so a push actually travels the map.
    const lane = bot.lane | 0;
    if (bot.index % 5 === 0 && owned.length) {
      const f = owned[lane % owned.length];
      return { x: f.x + rand(9, -9), z: f.z + rand(9, -9), radius: 7, flag: f };
    }

    const options = neutral.concat(enemyFlags);
    if (!options.length) {
      const f = pick(flags);
      return { x: f.x, z: f.z, radius: 8, flag: f };
    }
    // Both armies push the objectives closest to the middle of the map, so the
    // fight actually meets instead of each team quietly taking its own half.
    const centreDist = (f) => Math.hypot(f.x, f.z);
    const ranked = options.slice().sort((a, b) => centreDist(a) - centreDist(b));
    const lanes = Math.min(3, ranked.length);
    const f = ranked[(lane + bot.squad) % lanes];
    return { x: f.x + rand(7, -7), z: f.z + rand(7, -7), radius: 7, flag: f };
  }

  spawnWave() {
    const g = this.game;
    this.wave++;
    const count = Math.min(10 + this.wave * 2, 34);
    let spawned = 0;
    const ravenBots = g.bots.filter((b) => b.team === 'raven');
    for (const bot of ravenBots) {
      if (spawned >= count) break;
      const a = rand(Math.PI * 2);
      const r = rand(150, 90);
      const x = g.player.pos.x + Math.cos(a) * r;
      const z = g.player.pos.z + Math.sin(a) * r;
      if (g.terrain.height(x, z) < g.terrain.waterY) continue;
      bot.spawnAt(new THREE.Vector3(x, g.terrain.height(x, z), z));
      spawned++;
    }
    g.hud?.toast(`WAVE ${this.wave} — ${spawned} hostiles inbound`);
    g.audio.capture(false);
  }

  setOrder(type, flag = null) {
    this.order = { type, flag };
  }

  update(dt) {
    if (this.ended) return;
    const g = this.game;
    this.time += dt;

    if (this.mode === 'survival') {
      const alive = g.bots.filter((b) => b.team === 'raven' && b.alive).length;
      this.waveTimer -= dt;
      if (alive === 0 && this.waveTimer <= 0) {
        this.waveTimer = 7;
        this.spawnWave();
      }
      g.hud?.setObjective(`Wave ${this.wave} · Hostiles ${alive}`);
      if (g.player.dead && g.player.respawnAt <= 0) this.finish('DEFEAT');
      this.updateRespawns(dt);
      return;
    }

    // Capture progress.
    for (const f of g.world.flags) {
      let e = 0, r = 0;
      for (const b of g.bots) {
        if (!b.alive) continue;
        if (Math.hypot(b.pos.x - f.x, b.pos.z - f.z) < f.radius) {
          if (b.team === 'eagle') e++; else r++;
        }
      }
      if (!g.player.dead && !g.player.inVehicle && Math.hypot(g.player.pos.x - f.x, g.player.pos.z - f.z) < f.radius) e++;
      if (g.player.inVehicle && Math.hypot(g.player.inVehicle.pos.x - f.x, g.player.inVehicle.pos.z - f.z) < f.radius) e++;

      const prevTeam = f.team;
      if (e > r) {
        f.progress = Math.min(100, f.progress + (e - r) * 7 * dt);
        if (f.progress >= 100) { f.team = 'eagle'; f.progress = 100; }
      } else if (r > e) {
        f.progress = Math.max(-100, f.progress - (r - e) * 7 * dt);
        if (f.progress <= -100) { f.team = 'raven'; f.progress = -100; }
      }

      if (f.team !== prevTeam) {
        g.world.setFlagTeam(f, f.team);
        const msg = `${f.team === 'eagle' ? 'Eagle' : 'Raven'} captured ${f.name}`;
        g.hud?.toast(msg, f.team);
        g.hud?.killfeed(null, null, msg, f.team, false);
        g.audio.capture(f.team === 'eagle');
        if (f.team === 'eagle') g.player.score += 250;
        // A captured checkpoint becomes a forward depot: the new owner gets a
        // vehicle delivered there, aircraft if it is an airfield.
        g.vehicleManager?.spawnForFlag(f, f.team);
      }
    }

    // Ticket bleed from flag control.
    const ef = g.world.flags.filter((f) => f.team === 'eagle').length;
    const rf = g.world.flags.filter((f) => f.team === 'raven').length;
    if (ef > rf) this.tickets.raven = Math.max(0, this.tickets.raven - (ef - rf) * 0.55 * dt);
    if (rf > ef) this.tickets.eagle = Math.max(0, this.tickets.eagle - (rf - ef) * 0.55 * dt);

    // Auto respawn the player.
    this.updateRespawns(dt);

    if (this.tickets.eagle <= 0) this.finish('DEFEAT');
    else if (this.tickets.raven <= 0) this.finish('VICTORY');

    g.hud?.setObjective(`${ef} / ${g.world.flags.length} objectives held`);
  }

  updateRespawns(dt) {
    const g = this.game;
    if (g.player.dead && g.player.respawnAt <= 0) {
      const sp = this.spawnPointFor('eagle');
      g.player.spawn(sp);
      g.player.equip(0, true);
      g.hud?.toast('Redeployed');
    }
  }

  finish(result) {
    if (this.ended) return;
    this.ended = true;
    this.result = result;
    this.game.input.unlock();
    this.game.onMatchEnd?.(result, this);
  }
}

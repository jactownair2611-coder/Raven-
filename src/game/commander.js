// Team-level battle plan. Each team runs its own commander: it groups bots into
// squads, gives every squad an attack, defend or regroup order, and keeps the
// squad together while it moves. Both armies use the same brain, so enemy
// squads push, flank, hold ground and use vehicles exactly like friendly ones.

import { rand, pick } from '../core/math.js';

const SQUADS = 4;

export class Commander {
  constructor(game, team) {
    this.game = game;
    this.team = team;
    this.squads = [];
    this.timer = rand(2.4, 0.4);
    this.plan = [];
    this.bulletins = [];
  }

  get enemyTeam() { return this.team === 'eagle' ? 'raven' : 'eagle'; }

  aliveSquad(id) {
    const g = this.game;
    const out = [];
    for (const b of g.bots) {
      if (b.alive && b.team === this.team && b.squad === id) out.push(b);
    }
    return out;
  }

  centroid(bots) {
    if (!bots.length) return null;
    let x = 0, z = 0;
    for (const b of bots) { x += b.pos.x; z += b.pos.z; }
    return { x: x / bots.length, z: z / bots.length };
  }

  // Flags worth fighting for, scored from a squad's position.
  targetFlags(bots, claimed) {
    const g = this.game;
    const c = this.centroid(bots) || { x: 0, z: 0 };
    const flags = g.world?.flags || [];
    const list = [];
    for (const f of flags) {
      if (f.team === this.team) continue;
      if (claimed.has(f)) continue;
      // Neutral flags first, then enemy-held ones.
      const base = f.team === 'neutral' ? 1 : 0.72;
      const d = Math.hypot(f.x - c.x, f.z - c.z);
      list.push({ f, score: d * (2 - base) + rand(40) });
    }
    list.sort((a, b) => a.score - b.score);
    return list.map((x) => x.f);
  }

  threatenedFlags() {
    const g = this.game;
    const flags = g.world?.flags || [];
    const out = [];
    for (const f of flags) {
      if (f.team !== this.team) continue;
      let threat = 0;
      for (const b of g.bots) {
        if (!b.alive || b.team === this.team) continue;
        if (Math.hypot(b.pos.x - f.x, b.pos.z - f.z) < (f.radius || 12) * 2.2) threat++;
      }
      if (!g.player.dead && g.player.team !== this.team) {
        if (Math.hypot(g.player.pos.x - f.x, g.player.pos.z - f.z) < (f.radius || 12) * 2.2) threat++;
      }
      if (threat) out.push({ f, threat });
    }
    out.sort((a, b) => b.threat - a.threat);
    return out.map((x) => x.f);
  }

  update(dt) {
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = rand(4.2, 3.0);
    const g = this.game;
    if (!g.world?.flags?.length) return;

    const threatened = this.threatenedFlags();
    const claimed = new Set();

    for (let id = 0; id < SQUADS; id++) {
      const bots = this.aliveSquad(id);
      const slot = this.plan[id] || (this.plan[id] = { type: 'attack', flag: null, t: 0, rally: null });
      slot.t -= 4;

      if (!bots.length) { slot.type = 'attack'; slot.flag = null; continue; }

      const avgHp = bots.reduce((a, b) => a + b.hp, 0) / bots.length;
      const scattered = this.spread(bots);
      const c = this.centroid(bots);

      // A broken or scattered squad regroups before it attacks again.
      if (avgHp < 38 || (slot.type === 'regroup' && slot.t > 0 && bots.length < 3)) {
        if (slot.type !== 'regroup') {
          slot.type = 'regroup';
          slot.t = rand(16, 10);
          const own = (g.world.flags || []).filter((f) => f.team === this.team);
          const home = own.length
            ? own.slice().sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[0]
            : null;
          slot.rally = home ? { x: home.x + rand(10, -10), z: home.z + rand(10, -10) } : null;
        }
      } else if (slot.type === 'regroup' && slot.t <= 0 && scattered < 60) {
        slot.type = 'attack';
        slot.flag = null;
      } else if (threatened.length && (id === 0 || !this.plan.some((p) => p.type === 'defend' && p.flag))) {
        // One squad falls back to plug the hole.
        slot.type = 'defend';
        slot.flag = threatened[0];
        claimed.add(slot.flag);
      } else if (slot.type !== 'attack' || !slot.flag || slot.flag.team === this.team || slot.t <= 0) {
        slot.type = 'attack';
        const options = this.targetFlags(bots, claimed);
        slot.flag = options[0] || pick(g.world.flags);
        slot.t = rand(22, 14);
        if (slot.flag) claimed.add(slot.flag);
      } else {
        claimed.add(slot.flag);
      }

      // A held flag that has been recaptured is no longer an objective.
      if (slot.flag && slot.type === 'attack' && slot.flag.team === this.team) { slot.flag = null; slot.t = 0; }
    }

    this.plan.length = SQUADS;
  }

  spread(bots) {
    if (bots.length < 2) return 0;
    const c = this.centroid(bots);
    let sum = 0;
    for (const b of bots) sum += Math.hypot(b.pos.x - c.x, b.pos.z - c.z);
    return sum / bots.length;
  }

  // Order a bot's squad is currently executing.
  slotFor(bot) {
    return this.plan[bot.squad | 0] || null;
  }

  // Where the squad should be. Returns a goal object in the match's format.
  orderFor(bot) {
    const slot = this.slotFor(bot);
    if (!slot) return null;
    if (slot.type === 'regroup') {
      const bots = this.aliveSquad(bot.squad | 0);
      const c = this.centroid(bots);
      const p = slot.rally || c;
      if (!p) return null;
      return { x: p.x + rand(5, -5), z: p.z + rand(5, -5), radius: 9, rally: true };
    }
    if (slot.flag) {
      return {
        x: slot.flag.x + rand(8, -8),
        z: slot.flag.z + rand(8, -8),
        radius: 8,
        flag: slot.flag,
        order: slot.type,
      };
    }
    return null;
  }

  // Squadmate whose position the rest of the squad should follow.
  leaderOf(squadId) {
    const bots = this.aliveSquad(squadId);
    if (!bots.length) return null;
    return bots.reduce((a, b) => (b.index < a.index ? b : a));
  }

  // Followers stay near their leader unless they are actually fighting.
  shouldRally(bot) {
    if (bot.target) return false;
    const leader = this.leaderOf(bot.squad | 0);
    if (!leader || leader === bot) return false;
    const slot = this.slotFor(bot);
    if (slot && slot.type === 'regroup') return true;
    const d = Math.hypot(leader.pos.x - bot.pos.x, leader.pos.z - bot.pos.z);
    return d > 34 && bot.alertT <= 0;
  }

  rallyPoint(bot) {
    const leader = this.leaderOf(bot.squad | 0);
    if (!leader) return null;
    const a = (bot.index % 6) / 6 * Math.PI * 2;
    return { x: leader.pos.x + Math.cos(a) * 4, z: leader.pos.z + Math.sin(a) * 4, radius: 5, follow: true };
  }

  // The leader holds position while stragglers catch up, so squads move as
  // groups instead of stringing out across the map.
  squadWaiting(bot) {
    if (bot.target) return false;
    const leader = this.leaderOf(bot.squad | 0);
    if (!leader || leader !== bot) return false;
    const squad = this.aliveSquad(bot.squad | 0);
    if (squad.length < 2) return false;
    let behind = 0;
    for (const o of squad) {
      if (o === bot) continue;
      if (Math.hypot(o.pos.x - bot.pos.x, o.pos.z - bot.pos.z) > 34) behind++;
    }
    return behind >= Math.max(1, Math.floor(squad.length * 0.4));
  }
}

export class Commanders {
  constructor(game) {
    this.game = game;
    this.eagle = new Commander(game, 'eagle');
    this.raven = new Commander(game, 'raven');
  }

  update(dt) {
    this.eagle.update(dt);
    this.raven.update(dt);
  }

  for(team) { return team === 'eagle' ? this.eagle : this.raven; }
}

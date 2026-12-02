import * as THREE from 'three';
import { clamp } from '../core/math.js';

const TEAM_HEX = { eagle: '#4f9be8', raven: '#e05a5a', neutral: '#cccccc' };

export class HUD {
  constructor(game) {
    this.game = game;
    this.root = document.getElementById('hud');
    this.root.innerHTML = `
      <div id="crosshair"><i class="t"></i><i class="b"></i><i class="l"></i><i class="r"></i><i class="dot"></i></div>
      <div id="hitmarker"><i class="a"></i><i class="b"></i><i class="c"></i><i class="d"></i></div>
      <div id="vignette"></div>
      <div id="lowhp"></div>
      <div id="scope"><div class="mil"></div><div class="reticle"></div></div>
      <div id="dmgdir"></div>

      <div id="topbar">
        <div class="tickets eagle">
          <div class="row"><span>Eagle</span><span class="num" id="tEagle">0</span></div>
          <div class="bar"><i id="bEagle"></i></div>
        </div>
        <div id="midinfo"><b id="flagCount">0/0</b><span>Objectives</span></div>
        <div class="tickets raven">
          <div class="row"><span>Raven</span><span class="num" id="tRaven">0</span></div>
          <div class="bar"><i id="bRaven"></i></div>
        </div>
      </div>
      <canvas id="compass" width="760" height="52"></canvas>
      <div id="killfeed"></div>
      <div id="objective"></div>
      <div id="toasts"></div>

      <div id="vitals">
        <div class="label"><span>Health</span><b id="hpText">100</b></div>
        <div class="hpbar" id="hpBar"><i id="hpFill" style="width:100%"></i></div>
        <div class="stambar"><i id="stamFill" style="width:100%"></i></div>
        <div id="stanceTag">Standing</div>
      </div>

      <div id="weaponPanel">
        <div id="wname">M4A1</div>
        <div id="ammo"><span id="ammoCur">30</span><span id="ammoRes">/ 120</span></div>
        <div id="firemode">Auto</div>
        <div id="slots"></div>
      </div>

      <div id="squadOrder">Squad <b>Auto</b></div>
      <div id="minimapWrap"><canvas id="minimap" width="392" height="392"></canvas></div>
      <div id="capture">
        <div class="name"></div>
        <div class="track"><i></i></div>
        <div class="status"></div>
      </div>

      <div id="scoreboard">
        <div class="cols">
          <div><h2>Eagle</h2><table><tbody id="sbEagle"></tbody></table></div>
          <div><h2>Raven</h2><table><tbody id="sbRaven"></tbody></table></div>
        </div>
      </div>

      <div id="deathScreen">
        <div class="death-inner">
          <h2>Killed in action</h2>
          <div class="sub" id="deathSub">Respawning…</div>
          <button class="btn" id="redeployBtn">Redeploy</button>
        </div>
      </div>

      <div id="mapOverlay">
        <h3>Tactical Map</h3>
        <canvas id="bigmap" width="760" height="760"></canvas>
        <div class="hint">Click an objective to order your squad · M or Esc to close</div>
      </div>
    `;

    this.el = {};
    for (const id of ['crosshair', 'hitmarker', 'vignette', 'lowhp', 'scope', 'dmgdir', 'tEagle', 'tRaven',
      'bEagle', 'bRaven', 'flagCount', 'killfeed', 'objective', 'toasts', 'hpText', 'hpFill', 'stamFill',
      'hpBar', 'stanceTag', 'wname', 'ammoCur', 'ammoRes', 'firemode', 'slots', 'squadOrder', 'capture',
      'scoreboard', 'sbEagle', 'sbRaven', 'mapOverlay', 'compass', 'minimap', 'bigmap',
      'deathScreen', 'deathSub', 'redeployBtn']) {
      this.el[id] = document.getElementById(id);
    }
    this.compCtx = this.el.compass.getContext('2d');
    this.miniCtx = this.el.minimap.getContext('2d');
    this.bigCtx = this.el.bigmap.getContext('2d');
    this.hitTimer = 0;
    this.punchT = 0;
    this.killfeedItems = [];
    this.toastEls = [];
    this.dmgArrows = [];
    this.mapOpen = false;
    this.scoreboardOpen = false;
    this.lastWeaponSlot = -1;

    this.el.redeployBtn.addEventListener('click', () => {
      const p = this.game.player;
      if (!p || !p.dead) return;
      p.respawnAt = 0;
      this.game.match?.updateRespawns(0);
      this.game.input.lock();
    });

    this.el.bigmap.addEventListener('click', (e) => this.onMapClick(e));
    this.el.bigmap.addEventListener('mousemove', (e) => {
      this.mapHover = this.pickFlag(e);
      this.drawBigMap();
    });
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Tab') {
        e.preventDefault();
        if (this.game.state !== 'playing') return;
        this.scoreboardOpen = !this.scoreboardOpen;
        this.el.scoreboard.style.display = this.scoreboardOpen ? 'block' : 'none';
        if (this.scoreboardOpen) this.renderScoreboard();
      }
      if (e.code === 'KeyM' && !e.repeat && this.game.state === 'playing') {
        e.preventDefault();
        this.toggleMap();
      }
    });
  }

  refreshWeapon() {
    const p = this.game.player;
    if (!p || !p.def) return;
    const d = p.def;
    this.el.wname.textContent = d.name;
    const w = p.weapon;
    if (d.gear) {
      this.el.ammoCur.textContent = w.count ?? 0;
      this.el.ammoCur.classList.remove('empty');
      this.el.ammoRes.textContent = d.id === 'frag' || d.id === 'smoke' ? 'grenades' : '';
      this.el.firemode.textContent = d.id === 'medkit' ? 'Heal' : d.id === 'ammo' ? 'Supplies' : 'Equipment';
    } else {
      this.el.ammoCur.textContent = w.ammo;
      this.el.ammoRes.textContent = `/ ${w.reserve}`;
      this.el.ammoCur.classList.toggle('empty', w.ammo === 0);
      this.el.firemode.textContent = p.reloadT > 0 ? 'Reloading…' : (d.auto ? 'Auto' : 'Semi');
    }

    this.el.slots.innerHTML = p.slots.map((s, i) => {
      const count = s.def.gear ? `<span class="cnt">${s.count ?? 0}</span>` : '';
      return `<div class="slot ${i === p.slot ? 'active' : ''}"><span class="key">${i + 1}</span>${s.def.name}${count}</div>`;
    }).join('');
  }

  punch() { this.punchT = 1; }

  hitmarker(head = false, kill = false) {
    const el = this.el.hitmarker;
    el.classList.toggle('head', head && !kill);
    el.classList.toggle('kill', kill);
    el.style.opacity = '1';
    this.hitTimer = kill ? 0.28 : 0.16;
  }

  killfeed(killer, killerTeam, victim, victimTeam, head = false) {
    const div = document.createElement('div');
    div.className = 'kf';
    const kName = killer || '';
    const kClass = killer === 'You' ? `eagle me` : (killerTeam || 'neutral');
    const vClass = victimTeam || 'neutral';
    div.innerHTML = `<span class="${kClass}">${escapeHtml(kName)}</span>` +
      (killer ? ' <span style="opacity:.45">✕</span> ' : '') +
      `<span class="${vClass}">${escapeHtml(victim)}</span>` +
      (head ? '<span class="hs">HEADSHOT</span>' : '');
    this.el.killfeed.prepend(div);
    this.killfeedItems.push({ el: div, t: 6.5 });
    while (this.el.killfeed.children.length > 6) this.el.killfeed.lastChild.remove();
  }

  toast(text, team = null) {
    const div = document.createElement('div');
    div.className = 'toast';
    div.textContent = text;
    if (team) div.style.color = TEAM_HEX[team] || '#fff';
    this.el.toasts.appendChild(div);
    this.toastEls.push({ el: div, t: 2.4 });
    while (this.el.toasts.children.length > 4) this.el.toasts.firstChild.remove();
  }

  setObjective(text) { this.el.objective.textContent = text; }

  damageFrom(from) {
    if (!from) return;
    const p = this.game.player;
    const dx = from.x - p.pos.x, dz = from.z - p.pos.z;
    const ang = Math.atan2(dx, dz) - p.yaw;
    const arrow = document.createElement('div');
    arrow.className = 'arrow';
    arrow.style.transform = `rotate(${(-ang * 180) / Math.PI + 180}deg)`;
    this.el.dmgdir.appendChild(arrow);
    this.dmgArrows.push({ el: arrow, t: 1.6 });
  }

  toggleMap(force) {
    const open = force !== undefined ? force : !this.mapOpen;
    this.mapOpen = open;
    this.el.mapOverlay.style.display = open ? 'flex' : 'none';
    this.game.mapOpen = open;
    if (open) {
      this.game.input.unlock();
      this.drawBigMap();
    } else if (this.game.state === 'playing') {
      this.game.input.lock();
    }
  }

  renderScoreboard() {
    const g = this.game;
    const rows = (team) => {
      const list = [{ name: 'You', team, kills: g.player.kills, deaths: g.player.deaths, me: true, score: g.player.score }]
        .concat(g.bots.filter((b) => b.team === team).map((b) => ({ name: b.name, kills: b.kills, deaths: b.deaths, score: b.kills * 100 })))
        .sort((a, b) => b.score - a.score || b.kills - a.kills);
      return list.map((r) => `<tr class="${r.team} ${r.me ? 'me' : ''}">
        <td>${escapeHtml(r.name)}</td><td>${r.kills}</td><td>${r.deaths}</td><td>${r.score}</td></tr>`).join('');
    };
    this.el.sbEagle.innerHTML = `<tr><th>Name</th><th>K</th><th>D</th><th>Score</th></tr>` + rows('eagle');
    this.el.sbRaven.innerHTML = `<tr><th>Name</th><th>K</th><th>D</th><th>Score</th></tr>` + rows('raven');
  }

  update(dt) {
    const g = this.game, p = g.player;
    if (!p) return;

    // Crosshair gap follows spread.
    const spread = p.def && p.def.spread ? p.getSpread() : 0;
    const gap = clamp(3 + spread * 900 + (this.punchT * 6), 3, 26);
    this.el.crosshair.style.setProperty('--gap', gap + 'px');
    for (const cls of ['t', 'b', 'l', 'r']) {
      const el = this.el.crosshair.querySelector('.' + cls);
      if (!el) continue;
      if (cls === 't') el.style.transform = `translateY(${-gap}px)`;
      if (cls === 'b') el.style.transform = `translateY(${gap}px)`;
      if (cls === 'l') el.style.transform = `translateX(${-gap}px)`;
      if (cls === 'r') el.style.transform = `translateX(${gap}px)`;
    }
    this.punchT = Math.max(0, this.punchT - dt * 6);

    const scoped = p.def && p.def.sight === 'scope' && p.ads > 0.86;
    this.el.scope.style.display = scoped ? 'block' : 'none';
    this.el.crosshair.style.opacity = (scoped || p.dead) ? '0' : '1';
    this.el.crosshair.classList.toggle('vehicle', !!p.inVehicle);
    const dead = p.dead && !(g.match && g.match.ended);
    this.el.deathScreen.classList.toggle('open', !!dead);
    if (dead) {
      this.el.deathSub.textContent = p.respawnAt > 0
        ? `Respawning in ${Math.ceil(p.respawnAt)}s`
        : 'Respawning…';
    }

    this.hitTimer -= dt;
    if (this.hitTimer <= 0) this.el.hitmarker.style.opacity = '0';

    // Health / stamina.
    const hpPct = clamp(p.hp / p.maxHp, 0, 1);
    this.el.hpFill.style.width = `${hpPct * 100}%`;
    this.el.hpText.textContent = Math.ceil(p.hp);
    this.el.hpBar.classList.toggle('low', hpPct < 0.35);
    this.el.stamFill.style.width = `${p.stamina}%`;
    this.el.stanceTag.textContent = p.inVehicle
      ? `Vehicle · ${p.inVehicle.type.toUpperCase()}`
      : p.swimming ? 'Swimming'
      : p.stance.charAt(0).toUpperCase() + p.stance.slice(1);

    const hurt = 1 - hpPct;
    this.el.vignette.style.opacity = String(clamp(hurt * 1.5 + p.hitFlash * 1.4, 0, 0.95));
    this.el.lowhp.style.opacity = String(clamp((0.4 - hpPct) * 3.2, 0, 1));

    // Damage arrows fade.
    for (let i = this.dmgArrows.length - 1; i >= 0; i--) {
      const a = this.dmgArrows[i];
      a.t -= dt;
      a.el.style.opacity = String(clamp(a.t, 0, 1));
      if (a.t <= 0) { a.el.remove(); this.dmgArrows.splice(i, 1); }
    }

    // Weapon state: vehicle stations replace the personal loadout on screen.
    if (p.inVehicle && p.inVehicle.weaponSlots) {
      const v = p.inVehicle;
      const stations = v.weaponSlots();
      const st = stations[v.vSlot] || stations[0];
      const count = v.stationAmmo();
      this.el.wname.textContent = st ? st.label : 'Vehicle';
      this.el.ammoCur.textContent = Number.isFinite(count) ? count : '∞';
      this.el.ammoCur.classList.toggle('empty', Number.isFinite(count) && count === 0);
      this.el.ammoRes.textContent = '';
      this.el.firemode.textContent = stations.length > 1 ? `Station ${v.vSlot + 1}/${stations.length}` : 'Fixed';
      if (stations !== this.lastStations || v.vSlot !== this.lastStationSlot) {
        this.lastStations = stations;
        this.lastStationSlot = v.vSlot;
        this.el.slots.innerHTML = stations.map((x, i) =>
          `<div class="slot ${i === v.vSlot ? 'active' : ''}"><span class="key">${i + 1}</span>${x.short}</div>`).join('');
      }
    } else {
      const curName = p.weapon?.def?.name;
      if (curName !== this.lastWeaponName) { this.lastWeaponName = curName; this.refreshWeapon(); }
      if (p.def && !p.def.gear) {
        this.el.ammoCur.textContent = p.weapon.ammo;
        this.el.ammoRes.textContent = `/ ${p.weapon.reserve}`;
        this.el.ammoCur.classList.toggle('empty', p.weapon.ammo === 0);
        this.el.firemode.textContent = p.reloadT > 0 ? 'Reloading…' : (p.def.auto ? 'Auto' : 'Semi');
      }
    }

    // Tickets.
    const m = g.match;
    if (m) {
      this.el.tEagle.textContent = Math.max(0, Math.ceil(m.tickets.eagle));
      this.el.tRaven.textContent = m.mode === 'survival' ? '∞' : Math.max(0, Math.ceil(m.tickets.raven));
      this.el.bEagle.style.width = `${clamp(m.tickets.eagle / m.maxTickets, 0, 1) * 100}%`;
      this.el.bRaven.style.width = `${clamp(m.tickets.raven / m.maxTickets, 0, 1) * 100}%`;
      const ef = g.world.flags.filter((f) => f.team === 'eagle').length;
      this.el.flagCount.textContent = `${ef}/${g.world.flags.length}`;
    }

    this.el.squadOrder.innerHTML = `Squad <b>${m ? orderLabel(m.order) : 'Auto'}</b>`;

    // Killfeed timers.
    for (let i = this.killfeedItems.length - 1; i >= 0; i--) {
      const k = this.killfeedItems[i];
      k.t -= dt;
      if (k.t < 1) k.el.style.opacity = String(clamp(k.t, 0, 1));
      if (k.t <= 0) { k.el.remove(); this.killfeedItems.splice(i, 1); }
    }
    for (let i = this.toastEls.length - 1; i >= 0; i--) {
      const t = this.toastEls[i];
      t.t -= dt;
      if (t.t <= 0) { t.el.remove(); this.toastEls.splice(i, 1); }
    }

    this.drawCompass();
    this.drawMinimap();
    this.updateCapture();
    if (this.mapOpen) this.drawBigMap();
  }

  updateCapture() {
    const g = this.game, p = g.player;
    let near = null;
    for (const f of g.world.flags) {
      if (Math.hypot(p.pos.x - f.x, p.pos.z - f.z) < f.radius + 6) { near = f; break; }
    }
    if (!near) { this.el.capture.style.display = 'none'; return; }
    this.el.capture.style.display = 'block';
    const pct = (near.progress + 100) / 2;
    const bar = this.el.capture.querySelector('.track > i');
    bar.style.left = `${Math.min(50, pct)}%`;
    bar.style.width = `${Math.abs(pct - 50)}%`;
    bar.classList.toggle('raven', pct < 50);
    this.el.capture.querySelector('.name').textContent = near.name;
    this.el.capture.querySelector('.status').textContent =
      near.team === 'neutral' ? (pct > 50 ? 'Securing…' : 'Contested') : `${near.team === 'eagle' ? 'Eagle' : 'Raven'} held`;
  }

  drawCompass() {
    const c = this.compCtx, w = this.el.compass.width, h = this.el.compass.height;
    const yaw = this.game.player ? this.game.player.yaw : 0;
    c.clearRect(0, 0, w, h);
    const deg = ((-yaw * 180) / Math.PI % 360 + 360) % 360;
    const pxPerDeg = 3.1;
    const labels = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };

    c.save();
    c.strokeStyle = 'rgba(255,255,255,.22)';
    c.fillStyle = 'rgba(232,237,242,.7)';
    c.font = '600 15px "Barlow Condensed", sans-serif';
    c.textAlign = 'center';
    for (let d = -60; d <= 60; d += 5) {
      const abs = (Math.round(deg) + d) % 360;
      const a = ((abs + 360) % 360);
      const x = w / 2 + d * pxPerDeg;
      const major = a % 45 === 0;
      c.globalAlpha = 1 - Math.abs(d) / 75;
      c.beginPath();
      c.moveTo(x, h * 0.62);
      c.lineTo(x, h * 0.62 - (major ? 14 : 7));
      c.stroke();
      if (labels[a] !== undefined) {
        c.fillText(labels[a], x, h * 0.42);
      } else if (a % 15 === 0) {
        c.font = '400 11px "Barlow Condensed", sans-serif';
        c.fillStyle = 'rgba(232,237,242,.42)';
        c.fillText(String(a).padStart(2, '0'), x, h * 0.44);
        c.font = '600 15px "Barlow Condensed", sans-serif';
        c.fillStyle = 'rgba(232,237,242,.7)';
      }
    }
    c.restore();
    c.fillStyle = '#e8b04f';
    c.beginPath();
    c.moveTo(w / 2, h * 0.98);
    c.lineTo(w / 2 - 6, h * 0.86);
    c.lineTo(w / 2 + 6, h * 0.86);
    c.closePath();
    c.fill();
    c.fillStyle = 'rgba(232,237,242,.9)';
    c.font = '600 13px "Barlow Condensed", sans-serif';
    c.fillText(String(Math.round(deg)).padStart(3, '0'), w / 2, h * 0.86);
  }

  drawMinimap() {
    const g = this.game, p = g.player;
    if (!g.world) return;
    const c = this.miniCtx, W = this.el.minimap.width, H = this.el.minimap.height;
    const half = g.terrain.half;
    const toPx = (x, z) => [((x + half) / (half * 2)) * W, ((z + half) / (half * 2)) * H];

    c.clearRect(0, 0, W, H);
    c.fillStyle = 'rgba(8,14,18,.92)';
    c.fillRect(0, 0, W, H);

    // Terrain silhouette, sampled coarsely.
    const step = 14;
    for (let y = 0; y < H; y += step) {
      for (let x = 0; x < W; x += step) {
        const wx = (x / W) * half * 2 - half;
        const wz = (y / H) * half * 2 - half;
        const h = g.terrain.height(wx, wz);
        if (h < g.terrain.waterY) c.fillStyle = 'rgba(28,62,78,.85)';
        else if (g.terrain.slope(wx, wz) > 0.4) c.fillStyle = 'rgba(60,62,58,.55)';
        else c.fillStyle = `rgba(46, 62, 40, ${0.35 + clamp(h / 80, 0, 0.3)})`;
        c.fillRect(x, y, step, step);
      }
    }

    // Flags.
    for (const f of g.world.flags) {
      const [x, y] = toPx(f.x, f.z);
      c.fillStyle = TEAM_HEX[f.team];
      c.strokeStyle = 'rgba(0,0,0,.7)';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(x, y, f.radius / (half * 2) * W + 4, 0, 6.283);
      c.fill();
      c.stroke();
    }

    // Allies and nearby enemies.
    for (const b of g.bots) {
      if (!b.alive) continue;
      const [x, y] = toPx(b.pos.x, b.pos.z);
      const isEnemy = b.team !== p.team;
      if (isEnemy && b.pos.distanceTo(p.pos) > 70) continue;
      c.fillStyle = isEnemy ? '#e05a5a' : '#4f9be8';
      c.beginPath();
      c.arc(x, y, isEnemy ? 2.5 : 3, 0, 6.283);
      c.fill();
    }

    // Player arrow.
    const [px, py] = toPx(p.pos.x, p.pos.z);
    c.save();
    c.translate(px, py);
    c.rotate(-p.yaw);
    c.fillStyle = '#fff';
    c.beginPath();
    c.moveTo(0, -8);
    c.lineTo(5.5, 6);
    c.lineTo(0, 3);
    c.lineTo(-5.5, 6);
    c.closePath();
    c.fill();
    c.restore();

    // View cone.
    c.save();
    c.translate(px, py);
    c.rotate(-p.yaw);
    const grad = c.createLinearGradient(0, 0, 0, -70);
    grad.addColorStop(0, 'rgba(255,255,255,.18)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = grad;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(-34, -66);
    c.lineTo(34, -66);
    c.closePath();
    c.fill();
    c.restore();
  }

  pickFlag(e) {
    const g = this.game;
    const rect = this.el.bigmap.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * this.el.bigmap.width;
    const my = ((e.clientY - rect.top) / rect.height) * this.el.bigmap.height;
    const half = g.terrain.half;
    for (const f of g.world.flags) {
      const fx = ((f.x + half) / (half * 2)) * this.el.bigmap.width;
      const fy = ((f.z + half) / (half * 2)) * this.el.bigmap.height;
      if (Math.hypot(fx - mx, fy - my) < 26) return f;
    }
    return null;
  }

  onMapClick(e) {
    const f = this.pickFlag(e);
    const g = this.game;
    if (!f) {
      g.match.setOrder('auto');
      this.toast('Squad: auto-assault');
    } else {
      const type = f.team === 'eagle' ? 'defend' : 'attack';
      g.match.setOrder(type, f);
      this.toast(`Squad: ${type} ${f.name}`, type === 'defend' ? 'eagle' : 'raven');
      g.audio.ui('click');
    }
  }

  drawBigMap() {
    const g = this.game, p = g.player;
    if (!g.world) return;
    const c = this.bigCtx, W = this.el.bigmap.width, H = this.el.bigmap.height;
    const half = g.terrain.half;
    const toPx = (x, z) => [((x + half) / (half * 2)) * W, ((z + half) / (half * 2)) * H];

    c.fillStyle = '#0a1116';
    c.fillRect(0, 0, W, H);

    const cell = 10;
    for (let y = 0; y < H; y += cell) {
      for (let x = 0; x < W; x += cell) {
        const wx = (x / W) * half * 2 - half;
        const wz = (y / H) * half * 2 - half;
        const h = g.terrain.height(wx, wz);
        if (h < g.terrain.waterY) c.fillStyle = '#14323e';
        else {
          const shade = clamp(0.15 + h / 90, 0.1, 0.42);
          c.fillStyle = `rgb(${Math.round(28 + shade * 40)}, ${Math.round(40 + shade * 44)}, ${Math.round(30 + shade * 30)})`;
          if (g.terrain.slope(wx, wz) > 0.42) c.fillStyle = `rgba(90,92,86,${0.35 + shade})`;
        }
        c.fillRect(x, y, cell, cell);
      }
    }

    c.strokeStyle = 'rgba(255,255,255,.06)';
    c.lineWidth = 1;
    for (let i = 1; i < 8; i++) {
      c.beginPath(); c.moveTo((W / 8) * i, 0); c.lineTo((W / 8) * i, H); c.stroke();
      c.beginPath(); c.moveTo(0, (H / 8) * i); c.lineTo(W, (H / 8) * i); c.stroke();
    }

    // Squad order line.
    if (g.match.order.flag) {
      const [ax, ay] = toPx(p.pos.x, p.pos.z);
      const [bx, by] = toPx(g.match.order.flag.x, g.match.order.flag.z);
      c.strokeStyle = 'rgba(232,176,79,.8)';
      c.setLineDash([8, 8]);
      c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke();
      c.setLineDash([]);
    }

    for (const f of g.world.flags) {
      const [x, y] = toPx(f.x, f.z);
      c.beginPath();
      c.arc(x, y, 22, 0, 6.283);
      c.fillStyle = 'rgba(6,10,14,.85)';
      c.fill();
      c.lineWidth = 4;
      c.strokeStyle = TEAM_HEX[f.team];
      c.stroke();
      c.fillStyle = TEAM_HEX[f.team];
      c.font = '600 15px "Barlow Condensed", sans-serif';
      c.textAlign = 'center';
      c.fillText(f.name.toUpperCase(), x, y + 4);
      if (this.mapHover === f) {
        c.strokeStyle = 'rgba(232,176,79,.9)';
        c.lineWidth = 2;
        c.beginPath(); c.arc(x, y, 28, 0, 6.283); c.stroke();
      }
    }

    for (const b of g.bots) {
      if (!b.alive) continue;
      const [x, y] = toPx(b.pos.x, b.pos.z);
      c.fillStyle = b.team === 'eagle' ? 'rgba(79,155,232,.85)' : 'rgba(224,90,90,.85)';
      c.fillRect(x - 3, y - 3, 6, 6);
    }

    const [px, py] = toPx(p.pos.x, p.pos.z);
    c.fillStyle = '#fff';
    c.beginPath();
    c.arc(px, py, 7, 0, 6.283);
    c.fill();

    c.fillStyle = 'rgba(232,237,242,.5)';
    c.font = '600 12px "Barlow Condensed", sans-serif';
    c.textAlign = 'left';
    c.fillText(`${g.map.name.toUpperCase()} · ${Math.round(half * 2)} m`, 14, H - 14);
  }

  show() { this.root.style.display = 'block'; }
  hide() { this.root.style.display = 'none'; }
  reset() {
    this.el.killfeed.innerHTML = '';
    this.el.toasts.innerHTML = '';
    this.killfeedItems.length = 0;
    this.toastEls.length = 0;
    this.toggleMap(false);
    this.el.scoreboard.style.display = 'none';
    this.scoreboardOpen = false;
    this.refreshWeapon();
  }
}

function orderLabel(order) {
  if (!order) return 'Auto';
  if (order.type === 'auto') return 'Auto';
  if (order.type === 'follow') return 'Follow';
  return `${order.type === 'attack' ? 'Attack' : 'Defend'} ${order.flag?.name || ''}`;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

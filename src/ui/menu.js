import { MAPS } from '../world/maps.js';
import { CLASSES, PRIMARY_CHOICES, SECONDARY_CHOICES, GEAR_CHOICES, WEAPONS } from '../game/weapons.js';

const MODES = [
  { id: 'conquest', name: 'Conquest', desc: 'Capture objectives to bleed enemy tickets.' },
  { id: 'skirmish', name: 'Skirmish', desc: 'Fast capture-and-hold with fewer tickets.' },
  { id: 'survival', name: 'Survival', desc: 'Hold out against escalating waves.' },
];

export class Menu {
  constructor(game) {
    this.game = game;
    this.selectedMap = MAPS[0].id;
    this.selectedMode = 'conquest';
    this.selectedClass = 'assault';
    this.root = document.getElementById('uiScreen');
    if (!this.root) {
      this.root = document.createElement('div');
      this.root.id = 'uiScreen';
      document.body.appendChild(this.root);
    }
    this.state = 'deploy';
    this.build();
  }

  refreshMods(mods) {
    const $ = (id) => this.root.querySelector('#' + id);
    const list = $('mapList');
    if (!list) return;
    if (!MAPS.some((m) => m.id === this.selectedMap)) this.selectedMap = MAPS[0].id;
    list.innerHTML = MAPS.map((m, i) => `
      <div class="map-item ${m.id === this.selectedMap ? 'sel' : ''}" data-map="${m.id}">
        <span class="idx">${String(i + 1).padStart(2, '0')}</span>
        <span class="nm">${m.name}</span>
        <span class="meta">${Math.round(m.halfSize * 2)} m</span>
      </div>`).join('');
    $('mapName').textContent = (MAPS.find((m) => m.id === this.selectedMap) || MAPS[0]).name;

    const fill = (id, items) => {
      const el = $(id);
      if (!el) return;
      const current = el.value;
      el.innerHTML = items.map((w) => `<option value="${w.id}">${w.name}</option>`).join('');
      if ([...el.options].some((o) => o.value === current)) el.value = current;
    };
    fill('primarySel', PRIMARY_CHOICES);
    fill('secondarySel', SECONDARY_CHOICES);
    fill('gearSel', GEAR_CHOICES);

    const badge = $('modBadge');
    if (badge) {
      const n = mods ? mods.maps.length + mods.weapons.length : 0;
      if (!mods || !n && !mods.errors.length) {
        badge.textContent = 'No mod packs loaded · add JSON packs in /mods';
      } else {
        const bits = [];
        if (mods.maps.length) bits.push(`${mods.maps.length} map${mods.maps.length > 1 ? 's' : ''}`);
        if (mods.weapons.length) bits.push(`${mods.weapons.length} weapon${mods.weapons.length > 1 ? 's' : ''}`);
        badge.textContent = `Mods: ${bits.join(' · ') || 'none'}${mods.errors.length ? ` · ${mods.errors.length} issue${mods.errors.length > 1 ? 's' : ''}` : ''}`;
      }
    }
  }

  build() {
    this.root.innerHTML = `
      <div class="menu-bg"></div>
      <div class="menu-wrap">
        <header class="brand">
          <div>
            <span class="tag">Unofficial web tribute</span>
            <h1>Ravenfield <span class="thin">Web Edition</span></h1>
          </div>
          <p class="tagline">Two armies, seven capture points, drivable armour and close air support — a large-scale battlefield running entirely in your browser.</p>
        </header>

        <div class="panel deploy">
          <div class="panel-head"><span>Deployment</span><span id="mapName">Woodland Valley</span></div>
          <div class="panel-body">
            <div class="map-list" id="mapList"></div>
            <div class="opt-row"><label>Mode</label><select id="modeSel"></select></div>
            <div class="opt-row"><label>Tickets</label><select id="ticketSel">
              <option value="150">150</option><option value="250" selected>250</option><option value="400">400</option>
            </select></div>
            <div class="opt-row"><label>Bots / team</label>
              <div style="display:flex;align-items:center;gap:10px">
                <input type="range" id="botRange" min="6" max="40" step="2" value="18">
                <b id="botCount" style="min-width:24px;text-align:right">18</b>
              </div>
            </div>
            <div class="modaline" id="modBadge">Loading mod packs…</div>
          </div>
        </div>

        <div class="panel loadout">
          <div class="panel-head"><span>Loadout</span><span id="classBlurb"></span></div>
          <div class="panel-body">
            <div class="class-list" id="classList"></div>
            <div class="opt-row"><label>Primary</label><select id="primarySel"></select></div>
            <div class="opt-row"><label>Sidearm</label><select id="secondarySel"></select></div>
            <div class="opt-row"><label>Gear</label><select id="gearSel"></select></div>
            <div class="loadout-preview" id="loadoutPreview"></div>
            <div class="opt-row"><label>Spawn</label><select id="spawnSel">
              <option value="front">Front line</option><option value="carrier">Aircraft carrier</option>
            </select></div>
            <div class="opt-row"><label>Graphics</label><select id="qualitySel">
              <option value="1">Low</option><option value="2" selected>High</option><option value="3">Ultra</option>
            </select></div>
            <div class="opt-row"><label>Sensitivity</label>
              <div style="display:flex;align-items:center;gap:10px">
                <input type="range" id="sensRange" min="10" max="120" step="1" value="50">
                <b id="sensVal" style="min-width:24px;text-align:right">50</b>
              </div>
            </div>
            <div class="opt-row"><label>Volume</label>
              <div style="display:flex;align-items:center;gap:10px">
                <input type="range" id="volRange" min="0" max="100" step="1" value="70">
                <b id="volVal" style="min-width:24px;text-align:right">70</b>
              </div>
            </div>
          </div>
        </div>

        <footer class="menu-foot">
          <div class="menu-actions">
            <button class="btn" id="deployBtn">Deploy</button>
            <button class="btn ghost" id="settingsBtn">Reset settings</button>
          </div>
          <p class="controls">
            <b>WASD</b> move · <b>Shift</b> sprint · <b>Space</b> jump · <b>C</b> crouch · <b>Z</b> prone · <b>Q/E</b> lean ·
            <b>LMB</b> fire · <b>RMB</b> aim · <b>R</b> reload · <b>1-3</b> weapons · <b>G</b> gear · <b>V</b> melee ·
            <b>F</b> vehicle · <b>M</b> map · <b>Tab</b> scores · <b>Esc</b> pause
          </p>
        </footer>
      </div>
    `;

    const $ = (id) => this.root.querySelector('#' + id);

    // Map list.
    $('mapList').innerHTML = MAPS.map((m, i) => `
      <div class="map-item ${m.id === this.selectedMap ? 'sel' : ''}" data-map="${m.id}">
        <span class="idx">0${i + 1}</span>
        <span class="nm">${m.name}</span>
        <span class="meta">${Math.round(m.halfSize * 2)} m</span>
      </div>`).join('');
    $('mapList').addEventListener('click', (e) => {
      const item = e.target.closest('[data-map]');
      if (!item) return;
      this.selectedMap = item.dataset.map;
      for (const el of $('mapList').children) el.classList.toggle('sel', el.dataset.map === this.selectedMap);
      $('mapName').textContent = MAPS.find((m) => m.id === this.selectedMap).name;
      this.game.audio.init();
      this.game.audio.ui('click');
    });

    $('modeSel').innerHTML = MODES.map((m) => `<option value="${m.id}">${m.name} — ${m.desc}</option>`).join('');
    $('modeSel').addEventListener('change', (e) => { this.selectedMode = e.target.value; });

    $('primarySel').innerHTML = PRIMARY_CHOICES.map((w) => `<option value="${w.id}">${w.name}</option>`).join('');
    $('secondarySel').innerHTML = SECONDARY_CHOICES.map((w) => `<option value="${w.id}">${w.name}</option>`).join('');
    $('gearSel').innerHTML = GEAR_CHOICES.map((w) => `<option value="${w.id}">${w.name}</option>`).join('');

    $('classList').innerHTML = Object.entries(CLASSES).map(([id, c]) => `
      <div class="class-card ${id === this.selectedClass ? 'sel' : ''}" data-class="${id}">
        <div class="ic">${c.icon}</div><div class="nm">${c.name}</div>
      </div>`).join('');
    $('classList').addEventListener('click', (e) => {
      const card = e.target.closest('[data-class]');
      if (!card) return;
      this.applyClass(card.dataset.class);
      this.game.audio.init();
      this.game.audio.ui('click');
    });

    $('botRange').addEventListener('input', (e) => { $('botCount').textContent = e.target.value; });
    $('sensRange').addEventListener('input', (e) => {
      $('sensVal').textContent = e.target.value;
      this.game.settings.sens = +e.target.value;
      this.saveSettings();
    });
    $('volRange').addEventListener('input', (e) => {
      $('volVal').textContent = e.target.value;
      this.game.audio.setVolume(+e.target.value / 100);
      this.saveSettings();
    });
    $('qualitySel').addEventListener('change', (e) => {
      this.game.settings.quality = +e.target.value;
      this.game.engine.setQuality(this.game.settings.quality);
      this.saveSettings();
    });

    $('deployBtn').addEventListener('click', () => this.deploy());
    $('settingsBtn').addEventListener('click', () => {
      this.game.audio.init();
      this.game.audio.ui('click');
      this.toggleSettings();
    });

    // Restore settings.
    const s = this.game.settings;
    $('sensRange').value = s.sens = s.sens ?? 50;
    $('sensVal').textContent = s.sens;
    $('volRange').value = Math.round((s.volume ?? 0.7) * 100);
    $('volVal').textContent = Math.round((s.volume ?? 0.7) * 100);
    $('qualitySel').value = String(s.quality ?? 2);
    this.game.audio.setVolume(s.volume ?? 0.7);

    this.applyClass('assault');
    this.bindChangePreview();
    if (this.game.mods) this.refreshMods(this.game.mods);
  }

  bindChangePreview() {
    const $ = (id) => this.root.querySelector('#' + id);
    for (const id of ['primarySel', 'secondarySel', 'gearSel']) {
      $(id).addEventListener('change', () => this.refreshPreview());
    }
  }

  applyClass(id) {
    const c = CLASSES[id];
    if (!c) return;
    this.selectedClass = id;
    const $ = (sel) => this.root.querySelector('#' + sel);
    for (const card of $('classList').children) card.classList.toggle('sel', card.dataset.class === id);
    $('primarySel').value = c.primary;
    $('secondarySel').value = c.secondary;
    $('gearSel').value = c.gear;
    $('classBlurb').textContent = c.name;
    this.refreshPreview();
  }

  refreshPreview() {
    const $ = (id) => this.root.querySelector('#' + id);
    const p = WEAPONS[$('primarySel').value], s = WEAPONS[$('secondarySel').value], g = WEAPONS[$('gearSel').value];
    const rof = p ? Math.round(60000 / (60 / p.rpm)) : 0;
    $('loadoutPreview').innerHTML = p && s && g
      ? `<b>${p.name}</b> · ${p.mag} rnd · ${p.rpm} rpm · ${p.damage} dmg · ${p.velocity} m/s<br>
         <b>${s.name}</b> sidearm · <b>${g.name}</b><br>
         <span style="opacity:.7">${CLASSES[this.selectedClass].blurb}</span>`
      : '';
  }

  toggleSettings() {
    // Settings live inline on the deploy screen; this restores the defaults.
    const $ = (id) => this.root.querySelector('#' + id);
    const d = { sens: 50, volume: 0.7, quality: 2 };
    this.game.settings = { ...this.game.settings, ...d };
    $('sensRange').value = d.sens; $('sensVal').textContent = d.sens;
    $('volRange').value = d.volume * 100; $('volVal').textContent = d.volume * 100;
    $('qualitySel').value = String(d.quality);
    this.game.audio.setVolume(d.volume);
    this.saveSettings();
    this.game.audio.ui('click');
    const panel = $('classList')?.closest('.panel');
    if (panel) {
      panel.style.outline = '1px solid rgba(232,176,79,.5)';
      setTimeout(() => { panel.style.outline = 'none'; }, 900);
    }
  }

  deploy() {
    const g = this.game;
    g.audio.init();
    g.settings.sens = +this.root.querySelector('#sensRange').value;
    g.settings.volume = +this.root.querySelector('#volRange').value / 100;
    g.settings.quality = +this.root.querySelector('#qualitySel').value;
    g.audio.setVolume(g.settings.volume);
    this.saveSettings();

    const config = {
      map: this.selectedMap,
      mode: this.selectedMode,
      botsPerTeam: +this.root.querySelector('#botRange').value,
      tickets: +this.root.querySelector('#ticketSel').value,
      loadout: {
        primary: this.root.querySelector('#primarySel').value,
        secondary: this.root.querySelector('#secondarySel').value,
        gear: this.root.querySelector('#gearSel').value,
      },
      className: this.selectedClass,
      spawn: this.root.querySelector('#spawnSel')?.value || 'front',
    };
    this.lastConfig = config;
    this.hide();
    document.getElementById('loading')?.classList.remove('hidden');
    setTimeout(() => {
      g.start(config);
      document.getElementById('loading')?.classList.add('hidden');
    }, 40);
  }

  // Redeploy from the end screen: reuse the last battle's settings without going
  // through the deploy form (which no longer exists in the DOM at that point).
  redeploy() {
    const g = this.game;
    const config = this.lastConfig || {
      map: this.selectedMap,
      mode: this.selectedMode,
      botsPerTeam: 18,
      tickets: 250,
      loadout: { primary: 'm4', secondary: 'glock', gear: 'frag' },
      className: 'assault',
    };
    this.hide();
    this.state = 'playing';
    document.getElementById('loading')?.classList.remove('hidden');
    setTimeout(() => {
      g.start(config);
      document.getElementById('loading')?.classList.add('hidden');
    }, 40);
  }

  saveSettings() {
    try {
      localStorage.setItem('ravenfield.settings', JSON.stringify(this.game.settings));
    } catch (e) { /* storage disabled */ }
  }

  hide() { this.root.classList.add('hidden'); }
  show() { this.root.classList.remove('hidden'); }

  showPause() {
    this.state = 'pause';
    this.root.classList.remove('hidden');
    this.root.innerHTML = `
      <div class="menu-bg"></div>
      <div class="end-wrap">
        <h2 class="res" style="font-size:44px">Paused</h2>
        <div class="sub">${this.game.map?.name || ''}</div>
        <div class="end-actions" style="margin-top:28px">
          <button class="btn" id="resumeBtn">Resume</button>
          <button class="btn ghost" id="quitBtn">Abandon Battle</button>
        </div>
        <p style="font-size:12px;color:#7f8b96;margin-top:26px;line-height:1.9">
          <b style="color:#c7d3dd">Controls</b><br>
          WASD move · Shift sprint · Space jump · C crouch · Z prone · Q/E lean<br>
          LMB fire · RMB aim · R reload · 1-3 weapons · G grenade · V melee<br>
          F enter/exit vehicle · M tactical map · Tab scoreboard
        </p>
      </div>`;
    this.root.querySelector('#resumeBtn').onclick = () => {
      this.game.audio.ui('click');
      this.hide();
      this.state = 'playing';
      this.game.input.lock();
      this.game.paused = false;
    };
    this.root.querySelector('#quitBtn').onclick = () => {
      this.game.audio.ui('click');
      this.game.quitToMenu();
    };
  }

  showEnd(result, match) {
    this.state = 'end';
    this.root.classList.remove('hidden');
    const p = this.game.player;
    const win = result === 'VICTORY';
    this.root.innerHTML = `
      <div class="menu-bg"></div>
      <div class="end-wrap">
        <h2 class="res ${win ? 'win' : 'lose'}">${win ? 'Victory' : result === 'DEFEAT' ? 'Defeat' : result}</h2>
        <div class="sub">${this.game.map?.name || ''} · ${match.mode}</div>
        <div class="end-stats">
          <div><b>${p.kills}</b><span>Kills</span></div>
          <div><b>${p.deaths}</b><span>Deaths</span></div>
          <div><b>${p.score}</b><span>Score</span></div>
          <div><b>${Math.round(match.time / 60)}m</b><span>Duration</span></div>
        </div>
        <div class="end-actions">
          <button class="btn" id="againBtn">Redeploy</button>
          <button class="btn ghost" id="menuBtn">Main Menu</button>
        </div>
      </div>`;
    this.root.querySelector('#againBtn').onclick = () => {
      this.game.audio.ui('click');
      this.redeploy();
    };
    this.root.querySelector('#menuBtn').onclick = () => this.game.quitToMenu();
  }
}

// AhmadX interface: main menu, HUD, minimap, kill feed, scoreboard, buy menu, pause and end screens.
// Pure DOM/canvas; the game calls these methods and passes callbacks for actions.
import { WEAPONS, SHOP, ARMOR } from './weapondefs.js';
import { AGENTS, ABILITIES, ABILITY_SVG } from './abilities.js';

const BYID = Object.fromEntries(WEAPONS.map(w => [w.id, w]));
const SVG = {
  heart: '<svg viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.6-9.3C.9 8.3 3 4.5 6.6 4.5c2.1 0 3.6 1.1 5.4 3 1.8-1.9 3.3-3 5.4-3 3.6 0 5.7 3.8 4.2 7.2C19.5 16.4 12 21 12 21z"/></svg>',
  shield: '<svg viewBox="0 0 24 24"><path d="M12 2l8 3v6.5c0 5-3.4 8.9-8 10.5-4.6-1.6-8-5.5-8-10.5V5l8-3z"/></svg>',
  coin: '<svg viewBox="0 0 24 24"><path d="M12 2l9 5v10l-9 5-9-5V7l9-5zm0 4.2L6.5 9.3v5.4L12 17.8l5.5-3.1V9.3L12 6.2z"/></svg>',
  drink: '<svg viewBox="0 0 24 24"><path d="M9 2h6v3l2 3v12a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V8l2-3V2zm1 9v2H8v2h2v2h2v-2h2v-2h-2v-2h-2z"/></svg>',
  skull: '<svg viewBox="0 0 24 24"><path d="M12 2C7 2 4 5.6 4 10c0 2.6 1.2 4.4 3 5.5V19h2v2h2v-2h2v2h2v-2h2v-3.5c1.8-1.1 3-2.9 3-5.5 0-4.4-3-8-8-8zm-3.5 7.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm7 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4z"/></svg>',
  head: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="12" cy="12" r="3.2"/></svg>',
};
export const MODES = [
  { id: 'waves', name: 'Wave Assault', tag: 'SOLO • 8 WAVES', text: 'Hold the map against eight squads that grow bigger and smarter. Earn credits for every kill and buy between waves.' },
  { id: 'tactical', name: 'Tactical 5v5', tag: 'PLANT / DEFUSE · FIRST TO 5', text: 'You and four bots attack, then defend after half-time. Plant the charge at A or B, or stop it. One life per round, buy with your round economy.' },
  { id: 'tdm', name: 'Team Deathmatch', tag: '5v5 · FIRST TO 40', text: 'Two squads, instant respawns at your team base. First team to 40 eliminations wins.' },
  { id: 'dm', name: 'Deathmatch', tag: 'FREE FOR ALL · FIRST TO 25', text: 'Everyone against everyone across the whole map. First to 25 eliminations or the top score after 6 minutes wins.' },
  { id: 'practice', name: 'Practice Range', tag: 'TRAINING', text: 'Bots patrol and react but never fire back. Unlimited ammo and a free buy menu to try every weapon.' },
];
const fmt = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

export class UI {
  constructor(root, { icons, settings, sfx, maps = [], mapId = 'solenne', onMap, onPlay, onOpenSettings, onResume, onQuit, onBuy, onLoadout, onCloseBuy }) {
    this.icons = icons; this.settings = settings; this.maps = maps; this.mapId = mapId; this.mapName = (maps.find(m => m.id === mapId) || { name: 'Solenne Bay' }).name;
    this.cb = { onMap, onPlay, onOpenSettings, onResume, onQuit, onBuy, onLoadout, onCloseBuy };
    this.mode = 'waves'; this.loadout = { primary: settings.primary || 'talon', secondary: settings.secondary || 'viper', agent: settings.agent || 'vesper' };
    const div = document.createElement('div'); div.id = 'ui'; root.appendChild(div); this.root = div;
    div.innerHTML = this.menuHTML() + this.hudHTML() + this.overlayHTML();
    this.$ = id => div.querySelector('#' + id);
    this.bindMenu(); this.feed = []; this.lastStreakT = 0;
    const SEL = '.mode,.chips b,.wcard,.agent,.cta,.ghost,#mmNav a,.bi,.end-btns button';
    div.addEventListener('mouseover', e => { const t = e.target.closest(SEL); if (t && t !== this._hov) { this._hov = t; sfx?.uiHover(); } });
    div.addEventListener('click', e => { if (e.target.closest(SEL)) sfx?.uiClick(); });
  }

  // ---------------- main menu ----------------
  menuHTML() {
    const diffs = ['Easy', 'Normal', 'Hard', 'Elite'];
    return `<div id="mm" class="mm"><div class="mm-shade"></div>
    <div class="mm-left">
      <div class="mm-logo">AHMAD<span>X</span></div><div class="mm-tag">TACTICAL OPERATIONS · ${this.mapName.toUpperCase()}</div>
      <nav id="mmNav"><a data-p="play" class="on"><i>01</i>Play</a><a data-p="loadout"><i>02</i>Loadout</a><a data-p="settings"><i>03</i>Settings</a><a data-p="controls"><i>04</i>Controls</a></nav>
      <div class="mm-load"><div class="bar"><i id="loadFill"></i></div><span id="loadTxt">Preparing ${this.mapName}…</span></div>
    </div>
    <div class="mm-right">
      <section data-p="play" class="on"><h2>Select mode</h2>
        <div class="modes">${MODES.map((m, i) => `<div class="mode${i ? '' : ' on'}" data-mode="${m.id}"><div class="mtag">${m.tag}</div><div class="mname">${m.name}</div><p>${m.text}</p></div>`).join('')}</div>
        <div class="chiprow"><div class="chips maps"><span>Map</span>${this.maps.map(m => `<b data-map="${m.id}" title="${m.text}" class="${m.id === this.mapId ? 'on' : ''}">${m.name}</b>`).join('')}</div>
        <div class="chips diff"><span>Bot difficulty</span>${diffs.map(d => `<b data-d="${d}" class="${d === (this.settings.difficulty || 'Normal') ? 'on' : ''}">${d}</b>`).join('')}</div></div>
        <div class="mm-sel" id="mmSel"></div>
        <button class="cta" id="startBtn" disabled>LOADING…</button>
      </section>
      <section data-p="loadout"><h2>Operator</h2><div class="agents" id="agents"></div><h2 style="margin-top:22px">Starting loadout</h2><p class="hint">Your weapons at the start of a match. You can buy others with credits during the buy phase (B).</p>
        <div class="lo-row"><div class="lo-lab">Primary</div><div class="lo-grid" id="loPrim"></div></div>
        <div class="lo-row"><div class="lo-lab">Secondary</div><div class="lo-grid" id="loSec"></div></div>
        <div class="lo-stats" id="loStats"></div>
      </section>
      <section data-p="controls"><h2>Controls</h2><div class="keys">${[
        ['W A S D', 'Move'], ['Mouse', 'Look'], ['Left click', 'Fire'], ['Right click', 'Aim / scope'], ['Space', 'Jump'], ['Shift', 'Walk silently'], ['Ctrl / C', 'Crouch'], ['R', 'Reload'],
        ['1 / 2 / 3', 'Primary / secondary / knife'], ['4', 'Charge (attackers, Tactical)'], ['5', 'Rocket launcher'], ['Q / E', 'Operator abilities'], ['F (hold)', 'Defuse the charge'], ['Mouse wheel', 'Switch weapon'], ['G', 'Drop weapon'], ['F', 'Pick up weapon'], ['B', 'Buy menu'], ['H', 'Healing drink'], ['V', 'Inspect weapon'], ['Tab', 'Scoreboard'], ['Esc', 'Pause and settings']].map(([k, v]) => `<div><kbd>${k}</kbd><span>${v}</span></div>`).join('')}</div></section>
    </div></div>`;
  }
  bindMenu() {
    const $ = this.$, root = this.root;
    root.querySelectorAll('#mmNav a').forEach(a => a.onclick = () => {
      if (a.dataset.p === 'settings') { this.cb.onOpenSettings(); return; }
      root.querySelectorAll('#mmNav a').forEach(b => b.classList.toggle('on', b === a));
      root.querySelectorAll('.mm-right section').forEach(s => s.classList.toggle('on', s.dataset.p === a.dataset.p));
    });
    root.querySelectorAll('.mode').forEach(m => m.onclick = () => { this.mode = m.dataset.mode; root.querySelectorAll('.mode').forEach(o => o.classList.toggle('on', o === m)); this.renderSel(); });
    root.querySelectorAll('.chips.diff b').forEach(c => c.onclick = () => { this.settings.difficulty = c.dataset.d; root.querySelectorAll('.chips.diff b').forEach(o => o.classList.toggle('on', o === c)); this.cb.onLoadout(); this.renderSel(); });
    root.querySelectorAll('.chips.maps b').forEach(c => c.onclick = () => { if (c.dataset.map === this.mapId) return; root.querySelectorAll('.chips.maps b').forEach(o => o.classList.toggle('on', o === c)); $('loadTxt').textContent = 'Loading ' + c.textContent + '…'; this.cb.onMap && this.cb.onMap(c.dataset.map); });
    $('startBtn').onclick = () => { if (!$('startBtn').disabled) this.cb.onPlay(this.mode, { ...this.loadout }); };
    const card = (w, slot) => `<div class="wcard${this.loadout[slot] === w.id ? ' on' : ''}" data-id="${w.id}" data-slot="${slot}"><img src="${this.icons[w.id]}" alt=""><b>${w.name}</b><small>${w.cls}</small></div>`;
    const render = () => {
      $('loPrim').innerHTML = WEAPONS.filter(w => w.slot === 'primary').map(w => card(w, 'primary')).join('');
      $('loSec').innerHTML = WEAPONS.filter(w => w.slot === 'secondary').map(w => card(w, 'secondary')).join('');
      root.querySelectorAll('.wcard').forEach(c => {
        c.onclick = () => { this.loadout[c.dataset.slot] = c.dataset.id; this.settings[c.dataset.slot] = c.dataset.id; this.cb.onLoadout(); render(); this.renderSel(); };
        c.onmouseenter = () => { $('loStats').innerHTML = this.statsHTML(BYID[c.dataset.id]); };
      });
      $('loStats').innerHTML = this.statsHTML(BYID[this.loadout.primary]);
      $('agents').innerHTML = AGENTS.map(a => `<div class="agent${this.loadout.agent === a.id ? ' on' : ''}" data-a="${a.id}" style="--ag:${a.color}"><div class="ag-role">${a.role}</div><b>${a.name}</b><p>${a.bio}</p><div class="ag-ab">${['q', 'e'].map(k => `<span title="${ABILITIES[a[k]].desc}"><i>${ABILITY_SVG[a[k]]}</i><kbd>${k.toUpperCase()}</kbd>${ABILITIES[a[k]].name}</span>`).join('')}</div></div>`).join('');
      root.querySelectorAll('.agent').forEach(c => c.onclick = () => { this.loadout.agent = c.dataset.a; this.settings.agent = c.dataset.a; this.cb.onLoadout(); render(); this.renderSel(); });
    };
    render(); this.renderSel();
  }
  renderSel() {
    const m = MODES.find(m => m.id === this.mode);
    const ag = AGENTS.find(a => a.id === this.loadout.agent) || AGENTS[0];
    this.$('mmSel').innerHTML = `<span>${this.mapName}</span><span>${m.name}</span><span style="color:${ag.color}">${ag.name}</span><span>${this.settings.difficulty || 'Normal'} bots</span><span><img src="${this.icons[this.loadout.primary]}">${BYID[this.loadout.primary].name}</span><span><img src="${this.icons[this.loadout.secondary]}">${BYID[this.loadout.secondary].name}</span>`;
  }
  statsHTML(w) {
    const bar = (lab, v) => `<div class="st"><span>${lab}</span><div><i style="width:${Math.round(Math.max(.04, Math.min(1, v)) * 100)}%"></i></div></div>`;
    const dps = w.melee ? .3 : (w.damage * (w.pellets || 1)) / (w.rate / 1000) / 450;
    return `<div class="st-head"><img src="${this.icons[w.id]}"><div><b>${w.name}</b><small>${w.cls}${SHOP[w.id] ? ' · ¤' + SHOP[w.id].price : ''}</small></div></div>
      ${SHOP[w.id] ? `<p>${SHOP[w.id].blurb}</p>` : ''}
      ${bar('Damage', (w.damage * (w.pellets || 1)) / 150)}${bar('Fire rate', w.melee ? .2 : Math.min(1, 100 / w.rate * .9))}${bar('Damage per second', dps)}${bar('Range', w.range / 300 + (w.falloff[2] - .3) * .4)}${bar('Mobility', (w.speed - .75) / .35)}${bar('Magazine', w.mag / 75)}`;
  }
  setLoading(p, txt) { this.$('loadFill').style.width = Math.round(p * 100) + '%'; if (txt) this.$('loadTxt').textContent = txt; }
  ready() { const b = this.$('startBtn'); b.disabled = false; b.textContent = 'DEPLOY'; this.setLoading(1, 'Ready'); }
  showMenu() { this.$('mm').classList.remove('hidden'); this.$('hudv').classList.add('hidden'); this.closeAll(); }
  hideMenu() { this.$('mm').classList.add('hidden'); this.$('hudv').classList.remove('hidden'); }

  // ---------------- HUD ----------------
  hudHTML() {
    return `<div id="hudv" class="hudv hidden">
      <div class="mini"><canvas id="mini" width="220" height="220"></canvas><div class="mini-n">N</div></div>
      <div class="topbar"><div class="tb-side tb-l"><small id="tbLLab">WAVE</small><b id="tbL">1</b></div><div class="tb-mid"><b id="tbTime">2:30</b><small id="tbPhase">LIVE</small></div><div class="tb-side tb-r"><small id="tbRLab">HOSTILES</small><b id="tbR">0</b><div class="pips" id="tbPips"></div></div></div>
      <div class="feed" id="feed"></div>
      <div class="vitals"><div class="vrow hp"><i>${SVG.heart}</i><b id="vHp">100</b><div class="vbar"><div id="vHpBar"></div><div id="vHpLag" class="lag"></div></div></div>
        <div class="vrow ar"><i>${SVG.shield}</i><b id="vAr">0</b><div class="vbar"><div id="vArBar"></div></div></div></div>
      <div class="abil"><div id="abQE" class="abqe"></div><div class="ab" id="abHeal"><i>${SVG.drink}</i><kbd>H</kbd><em id="abHealN">3</em></div><div class="credits"><i>${SVG.coin}</i><b id="cred">0</b></div><div class="buyhint" id="buyHint"><kbd>B</kbd> BUY</div></div>
      <div class="wpanel"><div class="wp-top"><img id="wpIcon" alt=""><div class="wp-ammo"><b id="wpAmmo">30</b><small id="wpRes">/ 90</small></div></div><div class="wp-name" id="wpName">KR-7 Talon</div>
        <div class="wslots" id="wslots"></div></div>
      <div class="notif" id="notif"></div><div class="streak" id="streak"></div>
      <div class="dmgdir" id="dmgdir"></div>
      <div class="pickup" id="pickup"></div>
      <div class="sayline" id="say"></div>
      <div class="objbar hidden" id="objbar"><span id="objLab">PLANTING</span><div><i id="objFill"></i></div></div>
      <div class="spect hidden" id="spect"></div>
      <div class="flashov" id="flashov"></div>
    </div>`;
  }
  hud(s) {
    const $ = this.$, w = s.weapon;
    $('vHp').textContent = Math.ceil(s.hp); $('vHpBar').style.width = Math.max(0, s.hp) + '%'; $('vHpLag').style.width = Math.max(0, s.hp) + '%';
    $('vHp').parentElement.classList.toggle('low', s.hp < 35);
    $('vAr').textContent = Math.ceil(s.armor); $('vArBar').style.width = Math.max(0, s.armor * 2) + '%'; $('vAr').parentElement.classList.toggle('none', s.armor <= 0);
    $('abHealN').textContent = s.heals; $('abHeal').classList.toggle('empty', s.heals <= 0);
    $('cred').textContent = s.credits;
    $('buyHint').classList.toggle('on', !!s.canBuy);
    $('wpIcon').src = this.icons[w.id]; $('wpName').textContent = w.name;
    $('wpAmmo').textContent = w.melee ? '—' : w.ammo; $('wpRes').textContent = w.melee ? '' : '/ ' + (s.infinite ? '∞' : w.res);
    $('wpAmmo').classList.toggle('low', !w.melee && w.ammo <= Math.ceil(w.mag * .25));
    $('wslots').innerHTML = s.slots.map(sl => `<div class="ws${sl.active ? ' on' : ''}${sl.id ? '' : ' empty'}"><kbd>${sl.key}</kbd>${sl.id ? `<img src="${this.icons[sl.id]}">` : '<span>EMPTY</span>'}</div>`).join('');
    $('tbLLab').textContent = s.leftLabel; $('tbL').textContent = s.left; $('tbRLab').textContent = s.rightLabel || 'HOSTILES';
    $('tbR').textContent = s.right ?? s.alive;
    if (s.abilities) $('abQE').innerHTML = s.abilities.map(a => `<div class="ab2${a.cd > 0 ? ' cd' : ''}" style="--p:${a.cd > 0 ? Math.round((1 - a.cd / a.max) * 100) : 100}%"><i>${ABILITY_SVG[a.id]}</i><kbd>${a.key}</kbd>${a.cd > 0 ? `<em>${Math.ceil(a.cd)}</em>` : ''}</div>`).join(''); $('tbPips').innerHTML = Array.from({ length: s.total }, (_, i) => `<i class="${i < s.alive ? 'on' : ''}"></i>`).join('');
  }
  timer(sec, phase, urgent) { this.$('tbTime').textContent = sec == null ? '∞' : fmt(sec); this.$('tbPhase').textContent = phase; this.$('tbTime').classList.toggle('urgent', !!urgent); this.$('tbPhase').className = phase === 'BUY PHASE' ? 'buy' : urgent ? 'urgent' : ''; }
  say(t, ms = 1400) { const el = this.$('say'); el.textContent = t; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); clearTimeout(this.sayT); this.sayT = setTimeout(() => el.classList.remove('show'), ms); }
  objective(label, k) { const b = this.$('objbar'); if (label == null) { b.classList.add('hidden'); return; } b.classList.remove('hidden'); this.$('objLab').textContent = label; this.$('objFill').style.width = Math.round(k * 100) + '%'; }
  spectate(text) { const el = this.$('spect'); el.innerHTML = text || ''; el.classList.toggle('hidden', !text); }
  flash(k) { this.$('flashov').style.opacity = Math.max(0, Math.min(1, k)); }
  pickup(text) { const el = this.$('pickup'); el.innerHTML = text || ''; el.classList.toggle('on', !!text); }

  killfeed(killer, weaponId, victim, head, kind) {
    const el = document.createElement('div'); el.className = 'kf ' + (kind || '');
    el.innerHTML = `<span class="k">${killer}</span><img src="${this.icons[weaponId]}">${head ? `<i class="hs">${SVG.head}</i>` : ''}<span class="v">${victim}</span>`;
    const f = this.$('feed'); f.prepend(el); while (f.children.length > 5) f.lastChild.remove();
    setTimeout(() => el.classList.add('out'), 5200); setTimeout(() => el.remove(), 5800);
  }
  notify(text, cls) { const el = this.$('notif'); el.innerHTML = text; el.className = 'notif ' + (cls || ''); void el.offsetWidth; el.classList.add('show'); clearTimeout(this.nT); this.nT = setTimeout(() => el.classList.remove('show'), 1300); }
  headshot() { this.notify(`<i>${SVG.head}</i>HEADSHOT`, 'hs'); }
  streak(n) {
    const names = { 2: 'DOUBLE KILL', 3: 'TRIPLE KILL', 4: 'QUAD KILL', 5: 'RAMPAGE' }, t = names[Math.min(n, 5)]; if (!t) return;
    const el = this.$('streak'); el.innerHTML = `<div class="ring"></div><b>${t}</b><div class="skulls">${SVG.skull.repeat(Math.min(n, 5))}</div>`;
    el.className = 'streak s' + Math.min(n, 5); void el.offsetWidth; el.classList.add('show'); clearTimeout(this.stT); this.stT = setTimeout(() => el.classList.remove('show'), 1800);
  }
  damageDir(angle) { // radians, 0 = in front, positive = to the right
    const el = document.createElement('i'); el.style.transform = `rotate(${angle}rad)`; this.$('dmgdir').appendChild(el);
    setTimeout(() => el.classList.add('out'), 60); setTimeout(() => el.remove(), 1100);
  }

  // ---------------- overlays: scoreboard, buy menu, pause, end ----------------
  overlayHTML() {
    return `<div id="sb" class="ov sb hidden"><div class="sb-card"><div class="sb-head"><b id="sbTitle">SCOREBOARD</b><span id="sbSub"></span></div><table id="sbTable"></table></div></div>
    <div id="buy" class="ov buy hidden"><div class="buy-card"><div class="buy-head"><b>ARMOURY</b><span class="buy-cred"><i>${SVG.coin}</i><em id="buyCred">0</em></span><span class="buy-close">B / Esc to close</span><button class="buy-x" id="buyClose">CLOSE</button></div>
      <div class="buy-body"><div class="buy-cols" id="buyCols"></div><div class="buy-prev" id="buyPrev"></div></div></div></div>
    <div id="pause" class="ov pause hidden"><div class="pz-card"><div class="mm-logo sm">AHMAD<span>X</span></div><div class="pz-sub">PAUSED</div><button class="cta" id="pzResume">RESUME</button><button class="ghost" id="pzSettings">SETTINGS</button><button class="ghost" id="pzQuit">QUIT TO MAIN MENU</button></div></div>
    <div id="end" class="ov end hidden"><div class="end-card"><div class="end-title" id="endTitle">VICTORY</div><div class="end-sub" id="endSub"></div><div class="end-stats" id="endStats"></div><div class="end-btns"><button class="cta" id="endAgain">PLAY AGAIN</button><button class="ghost" id="endMenu">MAIN MENU</button></div></div></div>`;
  }
  closeAll() { for (const id of ['sb', 'buy', 'pause', 'end']) this.$(id).classList.add('hidden'); }
  get buyOpen() { return !this.$('buy').classList.contains('hidden'); }
  get pauseOpen() { return !this.$('pause').classList.contains('hidden'); }
  get endOpen() { return !this.$('end').classList.contains('hidden'); }

  scoreboard(show, d) {
    this.$('sb').classList.toggle('hidden', !show); if (!show || !d) return;
    this.$('sbTitle').textContent = d.title; this.$('sbSub').textContent = d.sub;
    const rows = d.rows.map(r => r.cls === 'sep' ? '<tr class="sep"><td colspan="7"></td></tr>' : `<tr class="${r.cls || ''}"><td class="nm">${r.name}</td><td>${r.role || ''}</td><td>${r.k}</td><td>${r.d}</td><td>${r.hs}</td><td>${r.acc}</td><td class="st2">${r.status || ''}</td></tr>`).join('');
    this.$('sbTable').innerHTML = `<tr><th>PLAYER</th><th>ROLE</th><th>K</th><th>D</th><th>HS%</th><th>ACC</th><th></th></tr>${rows}`;
  }
  openBuy(getState) {
    const cats = ['Sidearms', 'SMG & Shotgun', 'Rifles', 'Heavy'];
    const $ = this.$; $('buy').classList.remove('hidden');
    this.$('buyClose').onclick = () => this.cb.onCloseBuy?.();
    let state; const render = () => {
      state = getState();
      $('buyCred').textContent = state.free ? 'FREE' : state.credits;
      const own = id => state.owned.includes(id);
      const item = (id, name, price, sub) => { const afford = state.free || state.credits >= price; return `<div class="bi${own(id) ? ' own' : ''}${afford ? '' : ' poor'}" data-id="${id}">${this.icons[id] ? `<img src="${this.icons[id]}">` : `<i class="armi">${SVG.shield}</i>`}<b>${name}</b><small>${sub}</small><em>${own(id) ? 'OWNED' : state.free || !price ? 'FREE' : '¤ ' + price}</em></div>`; };
      $('buyCols').innerHTML = cats.map(c => `<div class="bc"><h4>${c}</h4>${WEAPONS.filter(w => SHOP[w.id] && SHOP[w.id].cat === c).map(w => item(w.id, w.name, SHOP[w.id].price, w.cls)).join('')}</div>`).join('')
        + `<div class="bc"><h4>Armour</h4>${ARMOR.map(a => item(a.id, a.name, a.price, '+' + a.value + ' armour')).join('')}</div>`;
      this.root.querySelectorAll('.bi').forEach(el => {
        el.onmouseenter = () => this.buyPreview(el.dataset.id);
        el.onclick = () => { if (this.cb.onBuy(el.dataset.id)) { render(); this.buyPreview(el.dataset.id); } else { el.classList.remove('deny'); void el.offsetWidth; el.classList.add('deny'); } };
      });
    };
    render(); this.buyPreview(state.owned[0] || 'talon');
  }
  buyPreview(id) {
    const w = BYID[id], a = ARMOR.find(a => a.id === id);
    this.$('buyPrev').innerHTML = w ? this.statsHTML(w) : `<div class="st-head"><i class="armi big">${SVG.shield}</i><div><b>${a.name}</b><small>¤${a.price}</small></div></div><p>Absorbs two thirds of incoming damage until its ${a.value} points are used up. Tops up to ${a.value} if you already wear less.</p>`;
  }
  closeBuy() { this.$('buy').classList.add('hidden'); }
  pause(open, { onResume, onSettings, onQuit }) {
    this.$('pause').classList.toggle('hidden', !open);
    this.$('pzResume').onclick = onResume; this.$('pzSettings').onclick = onSettings; this.$('pzQuit').onclick = onQuit;
  }
  end(win, d, { onAgain, onMenu }) {
    this.closeAll(); this.$('end').classList.remove('hidden'); this.$('end').classList.toggle('lose', !win);
    this.$('endTitle').textContent = win ? 'VICTORY' : 'DEFEAT'; this.$('endSub').textContent = d.sub;
    this.$('endStats').innerHTML = d.stats.map(([k, v]) => `<div><b>${v}</b><small>${k}</small></div>`).join('');
    this.$('endAgain').onclick = onAgain; this.$('endMenu').onclick = onMenu;
  }
}

// ---------------- minimap ----------------
export class Minimap {
  constructor(canvas, colliders, bounds, labels) {
    this.c = canvas; this.ctx = canvas.getContext('2d'); this.b = bounds; this.ppm = 4;
    const W = Math.ceil((bounds.maxX - bounds.minX) * this.ppm), H = Math.ceil((bounds.maxZ - bounds.minZ) * this.ppm);
    const bg = document.createElement('canvas'); bg.width = W; bg.height = H; const g = bg.getContext('2d');
    g.fillStyle = 'rgba(30,44,58,.92)'; g.fillRect(0, 0, W, H);
    const sorted = [...colliders].sort((a, b) => a.h - b.h);
    for (const c of sorted) {
      const x = (c.minX - bounds.minX) * this.ppm, y = (c.minZ - bounds.minZ) * this.ppm, w = (c.maxX - c.minX) * this.ppm, h = (c.maxZ - c.minZ) * this.ppm;
      if (w * h > W * H * .5) continue;
      g.fillStyle = c.y0 > .9 ? 'rgba(120,150,170,.55)' : c.h >= 2.4 ? '#7d8e9c' : c.h >= 1.2 ? '#5d7080' : 'rgba(90,110,125,.7)';
      g.fillRect(x, y, w, h);
      if (c.h >= 2.4 && c.y0 < .5) { g.strokeStyle = 'rgba(200,220,235,.35)'; g.lineWidth = 1; g.strokeRect(x + .5, y + .5, w - 1, h - 1); }
    }
    g.font = '900 26px Segoe UI, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const l of labels) { g.fillStyle = l.color || 'rgba(255,214,120,.9)'; g.fillText(l.text, (l.x - bounds.minX) * this.ppm, (l.z - bounds.minZ) * this.ppm); }
    this.bg = bg;
  }
  draw(px, pz, yaw, enemies, pings, allies = [], objs = []) {
    const ctx = this.ctx, S = this.c.width, scale = 2.6; // px per metre on the minimap
    ctx.clearRect(0, 0, S, S); ctx.save();
    ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 2, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = 'rgba(8,14,20,.75)'; ctx.fillRect(0, 0, S, S);
    ctx.translate(S / 2, S / 2); ctx.rotate(yaw); ctx.scale(scale / this.ppm, scale / this.ppm);
    ctx.translate(-(px - this.b.minX) * this.ppm, -(pz - this.b.minZ) * this.ppm);
    ctx.drawImage(this.bg, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const toMini = (x, z) => { const dx = (x - px) * scale, dz = (z - pz) * scale, c = Math.cos(yaw), s = Math.sin(yaw); return [S / 2 + dx * c - dz * s, S / 2 + dx * s + dz * c]; };
    for (const p of pings) { const [x, y] = toMini(p.x, p.z); ctx.strokeStyle = `rgba(255,190,80,${p.a})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 6 + (1 - p.a) * 10, 0, 7); ctx.stroke(); }
    for (const o of objs) { const [x, y] = toMini(o.x, o.z); ctx.fillStyle = o.color || '#ffc35a'; ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.fillRect(-5, -5, 10, 10); ctx.restore(); }
    for (const a of allies) { const [x, y] = toMini(a.x, a.z); ctx.fillStyle = '#59dcff'; ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill(); ctx.strokeStyle = '#05202b'; ctx.lineWidth = 1.2; ctx.stroke(); }
    for (const e of enemies) { const [x, y] = toMini(e.x, e.z); ctx.globalAlpha = e.a; ctx.fillStyle = '#ff4747'; ctx.beginPath(); ctx.arc(x, y, 4.2, 0, 7); ctx.fill(); ctx.strokeStyle = '#2a0707'; ctx.lineWidth = 1.2; ctx.stroke(); ctx.globalAlpha = 1; }
    // view cone + player arrow
    const grd = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, 70); grd.addColorStop(0, 'rgba(120,230,255,.35)'); grd.addColorStop(1, 'rgba(120,230,255,0)');
    ctx.fillStyle = grd; ctx.beginPath(); ctx.moveTo(S / 2, S / 2); ctx.arc(S / 2, S / 2, 70, -Math.PI / 2 - .6, -Math.PI / 2 + .6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#59dcff'; ctx.beginPath(); ctx.moveTo(S / 2, S / 2 - 8); ctx.lineTo(S / 2 + 6, S / 2 + 6); ctx.lineTo(S / 2, S / 2 + 3); ctx.lineTo(S / 2 - 6, S / 2 + 6); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 2, 0, 7); ctx.stroke();
    return -yaw; // rotation for the N marker
  }
}

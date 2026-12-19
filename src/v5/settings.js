// Player settings (saved in this browser) and the in-game settings panel (Esc).
const KEY = 'ahmadx.settings.v1';
export const DEFAULTS = { sens: 1.0, fov: 103, gfx: null, volume: .8, cross: { color: '#ffffff', size: 8, gap: 4, thick: 2, dot: false, dynamic: true }, fps: false, difficulty: 'Normal', adaptive: true, volSfx: 1, volAmb: .6, volVoice: .9, volUi: .7 };
export function loadSettings() { try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); return { ...DEFAULTS, ...s, cross: { ...DEFAULTS.cross, ...(s.cross || {}) } }; } catch { return structuredClone(DEFAULTS); } }
export function saveSettings(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { } }

export function buildSettingsPanel(root, s, { presets, onChange, onResume }) {
  const el = document.createElement('div'); el.id = 'settings'; el.className = 'menu settings hidden';
  const colors = ['#ffffff', '#3cff8f', '#38e8ff', '#ffe14d', '#ff4d6d'];
  el.innerHTML = `<div class="card"><div class="logo small">SETTINGS</div>
  <div class="setgrid">
    <label>Mouse sensitivity <b id="sv-sens"></b><input id="s-sens" type="range" min="0.1" max="3" step="0.05"></label>
    <label>Field of view <b id="sv-fov"></b><input id="s-fov" type="range" min="80" max="110" step="1"></label>
    <label>Graphics <select id="s-gfx">${presets.map(p => `<option>${p}</option>`).join('')}</select></label>
    <label>Bot difficulty <select id="s-diff">${['Easy', 'Normal', 'Hard', 'Elite'].map(p => `<option>${p}</option>`).join('')}</select></label>
    <label>Master volume <b id="sv-vol"></b><input id="s-vol" type="range" min="0" max="1" step="0.05"></label>
    <label>Effects <b id="sv-volSfx"></b><input id="s-volSfx" type="range" min="0" max="1" step="0.05"></label>
    <label>Ambience <b id="sv-volAmb"></b><input id="s-volAmb" type="range" min="0" max="1" step="0.05"></label>
    <label>Announcer <b id="sv-volVoice"></b><input id="s-volVoice" type="range" min="0" max="1" step="0.05"></label>
    <label>Interface <b id="sv-volUi"></b><input id="s-volUi" type="range" min="0" max="1" step="0.05"></label>
    <div class="sub2">Crosshair</div>
    <label>Colour <span class="swatches">${colors.map(c => `<button class="sw" data-c="${c}" style="background:${c}"></button>`).join('')}</span></label>
    <label>Length <b id="sv-size"></b><input id="s-size" type="range" min="2" max="16" step="1"></label>
    <label>Gap <b id="sv-gap"></b><input id="s-gap" type="range" min="0" max="12" step="1"></label>
    <label>Thickness <b id="sv-thick"></b><input id="s-thick" type="range" min="1" max="4" step="1"></label>
    <label class="row"><input id="s-dot" type="checkbox"> Centre dot</label>
    <label class="row"><input id="s-dyn" type="checkbox"> Opens up while moving and firing</label>
    <label class="row"><input id="s-fps" type="checkbox"> Show FPS counter</label>
    <label class="row"><input id="s-adapt" type="checkbox"> Adaptive resolution (keeps the frame rate smooth)</label>
  </div>
  <div class="crossprev"><div id="crossPreview" class="xhair"></div></div>
  <button id="s-resume">RESUME</button></div>`;
  root.appendChild(el);
  const $ = id => el.querySelector('#' + id);
  const sync = () => {
    $('s-sens').value = s.sens; $('sv-sens').textContent = (+s.sens).toFixed(2);
    $('s-diff').value = s.difficulty || 'Normal';
    $('s-fov').value = s.fov; $('sv-fov').textContent = s.fov + '°';
    $('s-gfx').value = s.gfx; $('s-vol').value = s.volume; $('sv-vol').textContent = Math.round(s.volume * 100) + '%';
    for (const k of ['volSfx', 'volAmb', 'volVoice', 'volUi']) { $('s-' + k).value = s[k] ?? 1; $('sv-' + k).textContent = Math.round((s[k] ?? 1) * 100) + '%'; }
    $('s-size').value = s.cross.size; $('sv-size').textContent = s.cross.size; $('s-gap').value = s.cross.gap; $('sv-gap').textContent = s.cross.gap;
    $('s-thick').value = s.cross.thick; $('sv-thick').textContent = s.cross.thick; $('s-dot').checked = s.cross.dot; $('s-dyn').checked = s.cross.dynamic; $('s-fps').checked = s.fps; $('s-adapt').checked = s.adaptive !== false;
    el.querySelectorAll('.sw').forEach(b => b.classList.toggle('on', b.dataset.c === s.cross.color));
    drawCrosshair($('crossPreview'), s.cross, 0);
  };
  const change = () => { saveSettings(s); sync(); onChange(s); };
  $('s-sens').oninput = e => { s.sens = +e.target.value; change(); };
  $('s-diff').onchange = e => { s.difficulty = e.target.value; change(); };
  $('s-fov').oninput = e => { s.fov = +e.target.value; change(); };
  $('s-gfx').onchange = e => { s.gfx = e.target.value; change(); };
  $('s-vol').oninput = e => { s.volume = +e.target.value; change(); };
  for (const k of ['volSfx', 'volAmb', 'volVoice', 'volUi']) $('s-' + k).oninput = e => { s[k] = +e.target.value; change(); };
  $('s-size').oninput = e => { s.cross.size = +e.target.value; change(); };
  $('s-gap').oninput = e => { s.cross.gap = +e.target.value; change(); };
  $('s-thick').oninput = e => { s.cross.thick = +e.target.value; change(); };
  $('s-dot').onchange = e => { s.cross.dot = e.target.checked; change(); };
  $('s-dyn').onchange = e => { s.cross.dynamic = e.target.checked; change(); };
  $('s-fps').onchange = e => { s.fps = e.target.checked; change(); };
  $('s-adapt').onchange = e => { s.adaptive = e.target.checked; change(); };
  el.querySelectorAll('.sw').forEach(b => b.onclick = () => { s.cross.color = b.dataset.c; change(); });
  $('s-resume').onclick = () => onResume();
  sync();
  return { el, show() { sync(); el.classList.remove('hidden'); }, hide() { el.classList.add('hidden'); }, get open() { return !el.classList.contains('hidden'); } };
}

// Four-line crosshair with optional dot; `open` widens the gap (pixels)
export function drawCrosshair(el, c, open) {
  const g = c.gap + (c.dynamic ? open : 0), L = c.size, t = c.thick, col = c.color;
  const line = (x, y, w, h) => `<i style="left:calc(50% + ${x}px);top:calc(50% + ${y}px);width:${w}px;height:${h}px;background:${col}"></i>`;
  el.innerHTML = line(-t / 2, -g - L, t, L) + line(-t / 2, g, t, L) + line(-g - L, -t / 2, L, t) + line(g, -t / 2, L, t) + (c.dot ? line(-t / 2, -t / 2, t, t) : '');
}

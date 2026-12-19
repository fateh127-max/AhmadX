// Phone and tablet controls: left stick to move, drag anywhere on the right to aim,
// on-screen buttons for fire, aim, jump, crouch, reload, switch, use, abilities, buy, scoreboard and pause.
export const IS_TOUCH = matchMedia('(pointer: coarse)').matches || ('ontouchstart' in window && navigator.maxTouchPoints > 0);

const BTN = [
  // id, label, class (position), action kind
  ['fire', 'FIRE', 'b-fire', 'hold'], ['ads', 'AIM', 'b-ads', 'toggle'], ['jump', 'JUMP', 'b-jump', 'tap'],
  ['crouch', 'CROUCH', 'b-crouch', 'toggle'], ['reload', 'RELOAD', 'b-reload', 'tap'], ['switch', 'SWITCH', 'b-switch', 'tap'],
  ['use', 'USE', 'b-use', 'hold'],
];

export function setupTouch(root, api) {
  document.body.classList.add('touch');
  const el = document.createElement('div'); el.id = 'touch'; el.className = 'touch hidden';
  el.innerHTML = `<div class="t-look" id="tLook"></div>
    <div class="t-stick" id="tStick"><div class="t-knob" id="tKnob"></div></div>
    ${BTN.map(([id, label, cls]) => `<button class="tb ${cls}" data-b="${id}">${label}</button>`).join('')}
    <div class="t-top"><button class="tb sm" data-b="pause">II</button><button class="tb sm" data-b="board">SCORE</button><button class="tb sm" data-b="buy">BUY</button></div>
    <div class="t-rotate" id="tRotate"><b>Turn your phone sideways</b><span>AhmadX plays in landscape</span></div>`;
  root.appendChild(el);
  const $ = id => el.querySelector('#' + id);
  const stick = $('tStick'), knob = $('tKnob'), look = $('tLook');
  const state = { crouch: false, ads: false };
  const opts = { passive: false };

  // ----- move stick (left half): appears where the thumb lands -----
  let moveId = null, sx = 0, sy = 0; const R = 52;
  const setStick = (x, y) => { const d = Math.hypot(x, y), k = d > R ? R / d : 1; knob.style.transform = `translate(${x * k}px, ${y * k}px)`; api.move(x * k / R, y * k / R); };
  el.addEventListener('touchstart', e => {
    for (const t of e.changedTouches) {
      const b = t.target.closest && t.target.closest('.tb'); if (b) continue;
      if (t.clientX < innerWidth * .42 && moveId === null) { moveId = t.identifier; sx = t.clientX; sy = t.clientY; stick.style.left = (sx - 60) + 'px'; stick.style.top = (sy - 60) + 'px'; stick.classList.add('on'); setStick(0, 0); e.preventDefault(); }
      else if (lookId === null) { lookId = t.identifier; lx = t.clientX; ly = t.clientY; e.preventDefault(); }
    }
  }, opts);
  // ----- look: drag on the right side (also while holding FIRE) -----
  let lookId = null, lx = 0, ly = 0;
  const onMove = e => {
    for (const t of e.changedTouches) {
      if (t.identifier === moveId) setStick(t.clientX - sx, t.clientY - sy);
      else if (t.identifier === lookId || t.identifier === fireLookId) { const px = t.identifier === lookId ? lx : flx, py = t.identifier === lookId ? ly : fly; api.look(t.clientX - px, t.clientY - py); if (t.identifier === lookId) { lx = t.clientX; ly = t.clientY; } else { flx = t.clientX; fly = t.clientY; } }
    }
    e.preventDefault();
  };
  const onEnd = e => {
    for (const t of e.changedTouches) {
      if (t.identifier === moveId) { moveId = null; stick.classList.remove('on'); stick.style.left = stick.style.top = ''; knob.style.transform = ''; api.move(0, 0); }
      if (t.identifier === lookId) lookId = null;
      if (t.identifier === fireLookId) { fireLookId = null; api.fire(false); el.querySelector('.b-fire').classList.remove('on'); }
      if (t.identifier === useId) { useId = null; api.use(false); el.querySelector('.b-use').classList.remove('on'); }
    }
  };
  el.addEventListener('touchmove', onMove, opts); el.addEventListener('touchend', onEnd); el.addEventListener('touchcancel', onEnd);

  // ----- buttons -----
  let fireLookId = null, flx = 0, fly = 0, useId = null;
  el.querySelectorAll('.tb').forEach(b => b.addEventListener('touchstart', e => {
    e.preventDefault(); e.stopPropagation(); const t = e.changedTouches[0], id = b.dataset.b;
    if (id === 'fire') { fireLookId = t.identifier; flx = t.clientX; fly = t.clientY; b.classList.add('on'); api.fire(true); return; }
    if (id === 'use') { useId = t.identifier; b.classList.add('on'); api.use(true); return; }
    if (id === 'ads') { state.ads = !state.ads; b.classList.toggle('on', state.ads); api.ads(state.ads); return; }
    if (id === 'crouch') { state.crouch = !state.crouch; b.classList.toggle('on', state.crouch); api.crouch(state.crouch); return; }
    b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 120);
    api.tap(id);
  }, opts));
  // the HUD's ability tiles, healing drink and buy hint double as buttons on touch screens
  document.addEventListener('touchstart', e => {
    if (el.classList.contains('hidden')) return;
    const t = e.target.closest && e.target.closest('.ab2, #abHeal, #buyHint'); if (!t) return;
    e.preventDefault(); api.tap(t.id === 'abHeal' ? 'heal' : t.id === 'buyHint' ? 'buy' : t.querySelector('kbd')?.textContent.toLowerCase());
  }, opts);
  // stop the page from scrolling or zooming while playing
  document.addEventListener('gesturestart', e => e.preventDefault());

  return {
    show(v) { el.classList.toggle('hidden', !v); },
    reset() { state.ads = false; state.crouch = false; el.querySelectorAll('.tb.on').forEach(b => b.classList.remove('on')); moveId = lookId = fireLookId = useId = null; stick.classList.remove('on'); api.move(0, 0); api.fire(false); api.ads(false); api.crouch(false); api.use(false); },
  };
}

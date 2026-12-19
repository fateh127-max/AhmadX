// Procedural audio (no audio files): weapons, 3D-positioned world sounds, surface footsteps,
// harbour ambience, announcer and menu sounds, on separate volume buses.
let ctx = null, noise = null, master = null, bus = {};
const vol = { master: .8, sfx: 1, amb: .6, voice: .9, ui: .7 };
let ambTheme = 'coast';
export function setAmbienceTheme(t) { ambTheme = t; }

export function initAudio() {
  if (ctx) { ctx.resume?.(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ctx = new AC(); master = ctx.createGain(); master.connect(ctx.destination);
  for (const k of ['sfx', 'amb', 'voice', 'ui']) { bus[k] = ctx.createGain(); bus[k].connect(master); }
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  applyVolumes(); startAmbience();
}
function applyVolumes() { if (!ctx) return; master.gain.value = .7 * vol.master; for (const k in bus) bus[k].gain.value = vol[k]; }
export function setVolumes(v) { Object.assign(vol, v); applyVolumes(); }
export function setVolume(v) { setVolumes({ master: v }); }

// 3D listener follows the camera
export function setListener(p, yaw) {
  if (!ctx) return; const L = ctx.listener, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  if (L.positionX) { L.positionX.value = p.x; L.positionY.value = p.y; L.positionZ.value = p.z; L.forwardX.value = fx; L.forwardY.value = 0; L.forwardZ.value = fz; L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
  else { L.setPosition(p.x, p.y, p.z); L.setOrientation(fx, 0, fz, 0, 1, 0); }
}
function panner(pos) {
  const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 4; p.maxDistance = 120; p.rolloffFactor = 1.1;
  if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y, pos.z);
  p.connect(bus.sfx); return p;
}
const at3d = pos => (pos && ctx ? panner(pos) : undefined);

function burst({ dur = .15, freq = 1800, q = .7, vol: v = .6, type = 'lowpass', delay = 0, thump = 0, out, rate = 1 }) {
  if (!ctx) return;
  const dest = out || bus.sfx, t = ctx.currentTime + delay;
  const src = ctx.createBufferSource(); src.buffer = noise; src.playbackRate.value = rate * (.85 + Math.random() * .3);
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur);
  src.connect(f); f.connect(g); g.connect(dest); src.start(t, Math.random() * 1.2, dur + .05);
  if (thump) {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(thump, t); o.frequency.exponentialRampToValueAtTime(30, t + dur * .8);
    const og = ctx.createGain(); og.gain.setValueAtTime(v * .9, t); og.gain.exponentialRampToValueAtTime(.0008, t + dur);
    o.connect(og); og.connect(dest); o.start(t); o.stop(t + dur + .05);
  }
}
function tone(freq, dur, { type = 'sine', v = .15, out, delay = 0, to } = {}) {
  if (!ctx) return; const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur); o.connect(g); g.connect(out || bus.sfx); o.start(t); o.stop(t + dur + .05);
}

const SHOT = {
  melee: { dur: .12, freq: 900, vol: .25, type: 'bandpass', q: 1.5 },
  gun: { dur: .22, freq: 2400, vol: .7, thump: 140 },
  rifle: { dur: .18, freq: 3200, vol: .6, thump: 120 },
  shotgun: { dur: .4, freq: 1600, vol: .9, thump: 90 },
  sniper: { dur: .55, freq: 2800, vol: 1, thump: 80 },
  rocket: { dur: .6, freq: 700, vol: .7, thump: 60 },
  silenced: { dur: .12, freq: 650, vol: .35, thump: 110, type: 'lowpass' },
  revolver: { dur: .5, freq: 2200, vol: 1, thump: 90 },
  smg: { dur: .14, freq: 3400, vol: .5, thump: 150 },
  lmg: { dur: .22, freq: 2600, vol: .75, thump: 95 },
};
export function playShot(kind) { burst(SHOT[kind] || SHOT.gun); if (kind !== 'melee' && kind !== 'silenced') burst({ dur: .5, freq: 600, vol: .08, delay: .06 }); } // + short street echo
// A shot fired somewhere in the world: positioned in 3D, duller with distance
export function playShotAt(pos, dist, kind = 'gun') {
  if (!ctx) return; const s = SHOT[kind] || SHOT.gun;
  burst({ ...s, vol: s.vol * .9, freq: Math.max(500, s.freq - dist * 35), out: panner(pos) });
  if (dist > 15) burst({ dur: .7, freq: 500, vol: Math.min(.12, dist * .003), delay: .05 + dist * .002 });
}
export function playEnemyShot(dist) { const v = Math.max(.05, .55 - dist * .02); burst({ dur: .2, freq: 2000 - dist * 30, vol: v, thump: 130 }); }
// Footsteps by surface: stone, metal, wood, sand
const STEP = { stone: { freq: 520, q: .6, v: .1 }, metal: { freq: 2400, q: 4, v: .09, ring: 420 }, wood: { freq: 380, q: 1.4, v: .12, thump: 110 }, sand: { freq: 1400, q: .3, v: .06, type: 'highpass' } };
export function playStep(surface = 'stone', at) {
  const s = STEP[surface] || STEP.stone, out = at3d(at);
  burst({ dur: surface === 'sand' ? .11 : .07, freq: s.freq, q: s.q, vol: s.v * (at ? 2.2 : 1), type: s.type || 'lowpass', thump: s.thump || 0, out });
  if (s.ring) tone(s.ring * (.95 + Math.random() * .1), .09, { type: 'triangle', v: .02 * (at ? 2 : 1), out });
}
export function playLand(v) { burst({ dur: .12, freq: 400, vol: Math.min(.3, v * .03), thump: 70 }); }
export function playExplosion(dist) { const v = Math.max(.15, 1.1 - dist * .02); burst({ dur: 1.4, freq: 500, vol: v, thump: 55 }); burst({ dur: .5, freq: 3000, vol: v * .3, delay: .02 }); }
export function playHit() { burst({ dur: .05, freq: 1200, vol: .15, type: 'bandpass', q: 3 }); }
export function playClick(freq = 1400) { burst({ dur: .04, freq, vol: .22, type: 'bandpass', q: 6 }); burst({ dur: .03, freq: freq * 1.8, vol: .12, type: 'bandpass', q: 8, delay: .025 }); }
export function playSwitch() { burst({ dur: .18, freq: 900, vol: .12, type: 'lowpass', q: .4 }); burst({ dur: .05, freq: 2200, vol: .1, type: 'bandpass', q: 5, delay: .16 }); }
export function playKill(head) { tone(head ? 1400 : 900, .18, { type: 'triangle', v: .18, to: head ? 2200 : 1300 }); }
// abilities
export function playThrow() { burst({ dur: .25, freq: 700, vol: .12, type: 'bandpass', q: .8 }); }
export function playSmoke(at) { burst({ dur: 1.6, freq: 900, vol: .35, type: 'lowpass', q: .3, out: at3d(at) }); }
export function playFlash(at) { burst({ dur: .3, freq: 4000, vol: .5, type: 'highpass', out: at3d(at) }); tone(3200, .9, { v: .05, delay: .05 }); }
export function playDash() { burst({ dur: .35, freq: 1200, vol: .25, type: 'bandpass', q: .6, rate: 1.4 }); }
export function playHeal() { for (let i = 0; i < 3; i++) tone(660 * (1 + i * .25), .35, { type: 'sine', v: .07, delay: i * .08 }); }
export function playBarrier() { burst({ dur: .5, freq: 300, vol: .4, thump: 80 }); tone(180, .6, { type: 'sawtooth', v: .04 }); }
export function playRecon() { tone(1800, .12, { type: 'square', v: .05 }); tone(2400, .12, { type: 'square', v: .05, delay: .14 }); }
export function playFire(at) { burst({ dur: 2, freq: 800, vol: .25, type: 'bandpass', q: .4, out: at3d(at) }); }
// objective device
export function playBeep(urgent, at) { tone(urgent ? 1900 : 1500, .07, { type: 'square', v: .08, out: at3d(at) }); }
export function playPlanted() { tone(880, .15, { type: 'square', v: .08 }); tone(1320, .25, { type: 'square', v: .08, delay: .16 }); }
// menus
export function uiHover() { tone(2400, .03, { type: 'sine', v: .05, out: bus.ui }); }
export function uiClick() { tone(1200, .05, { type: 'triangle', v: .12, out: bus.ui }); tone(1800, .06, { type: 'triangle', v: .08, out: bus.ui, delay: .04 }); }

// Announcer: a short two-note sting plus a spoken line when the browser has a voice for it.
export function announce(text, kind = 'info') {
  if (ctx) { const base = kind === 'win' ? 660 : kind === 'lose' ? 330 : kind === 'alert' ? 880 : 520; tone(base, .18, { type: 'triangle', v: .12, out: bus.voice }); tone(base * (kind === 'lose' ? .75 : 1.5), .3, { type: 'triangle', v: .12, out: bus.voice, delay: .16 }); }
  try {
    if (!('speechSynthesis' in window) || vol.voice <= 0) return;
    const u = new SpeechSynthesisUtterance(text); u.rate = 1.05; u.pitch = .85; u.volume = Math.min(1, vol.voice * vol.master);
    const v = speechSynthesis.getVoices().find(v => /en(-|_)(GB|US)/i.test(v.lang)); if (v) u.voice = v;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  } catch (_) { }
}

// Harbour ambience: sea swell, wind and occasional gulls
function startAmbience() {
  const mk = (freq, type, q, v) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = ctx.createGain(); g.gain.value = v; s.connect(f); f.connect(g); g.connect(bus.amb); s.start(); return g; };
  const desert = ambTheme === 'desert';
  // desert: no sea, a stronger dry wind with sand hiss and the odd distant hawk
  const sea = desert ? mk(260, 'lowpass', .4, .05) : mk(420, 'lowpass', .5, .12), wind = desert ? mk(900, 'bandpass', .5, .07) : mk(1200, 'bandpass', .4, .035);
  if (desert) mk(5200, 'highpass', .3, .006);
  const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = .09; lg.gain.value = .07; lfo.connect(lg); lg.connect(sea.gain); lfo.start();
  const lfo2 = ctx.createOscillator(), lg2 = ctx.createGain(); lfo2.frequency.value = .05; lg2.gain.value = .02; lfo2.connect(lg2); lg2.connect(wind.gain); lfo2.start();
  if (desert) { const hawk = () => { if (!ctx) return; tone(2300, .9, { type: 'sine', v: .012, out: bus.amb, to: 1400 }); setTimeout(hawk, 16000 + Math.random() * 20000); }; setTimeout(hawk, 8000); return; }
  const gull = () => { if (!ctx) return; const n = 2 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) tone(1500 + Math.random() * 300, .22, { type: 'sine', v: .018, out: bus.amb, delay: i * .27, to: 1050 }); setTimeout(gull, 9000 + Math.random() * 14000); };
  setTimeout(gull, 5000);
}

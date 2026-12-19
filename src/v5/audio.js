// Procedural audio (no audio files): weapons, 3D-positioned world sounds, surface footsteps,
// harbour ambience, announcer and menu sounds, on separate volume buses.
let ctx = null, noise = null, master = null, bus = {}, verb = null, verbIn = null;
const vol = { master: .8, sfx: 1, amb: .6, voice: .9, ui: .7 };
let ambTheme = 'coast';
export function setAmbienceTheme(t) { ambTheme = t; }

export function initAudio() {
  if (ctx) { ctx.resume?.(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ctx = new AC(); master = ctx.createGain(); master.connect(ctx.destination);
  for (const k of ['sfx', 'amb', 'voice', 'ui']) { bus[k] = ctx.createGain(); bus[k].connect(master); }
  // generated room tail: a convolution reverb whose impulse is decaying filtered noise (longer and wetter by the sea, drier in the desert)
  const len = ambTheme === 'desert' ? 1.5 : 2.2, n = Math.floor(ctx.sampleRate * len), ir = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n; lp += ((Math.random() * 2 - 1) - lp) * (.35 - t * .25); d[i] = lp * Math.pow(1 - t, 3.2) * (i < ctx.sampleRate * .012 ? i / (ctx.sampleRate * .012) : 1); } }
  verb = ctx.createConvolver(); verb.buffer = ir; verbIn = ctx.createGain(); verbIn.gain.value = ambTheme === 'desert' ? .55 : .8; verbIn.connect(verb); verb.connect(bus.sfx);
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

// Layered gunshot synthesis: a sharp crack, a filtered body, a low punch, the action cycling and a room/street tail.
// Each weapon has its own recipe so they are told apart by ear.
const SHOT = {
  melee: { body: [900, .12, .25, 'bandpass', 1.5] },
  gun: { crack: .5, body: [2400, .16, .7], punch: [150, .12, .7], mech: [3600, .05], tail: .35 },
  rifle: { crack: .6, body: [2900, .14, .62], punch: [120, .13, .75], mech: [4200, .035], tail: .45 },
  burst: { crack: .6, body: [3100, .12, .6], punch: [130, .11, .7], mech: [4600, .03], tail: .4 },
  dmr: { crack: .8, body: [2500, .22, .8], punch: [95, .2, .9], mech: [3300, .06], tail: .6 },
  shotgun: { crack: .5, body: [1500, .34, .9], punch: [80, .26, 1], tail: .6 },
  sniper: { crack: 1, body: [2600, .45, 1], punch: [70, .32, 1], tail: .9 },
  rocket: { body: [600, .7, .8, 'lowpass'], punch: [55, .5, 1], hiss: true, tail: .7 },
  silenced: { body: [700, .1, .38, 'lowpass'], punch: [110, .07, .35], mech: [2800, .05], tail: .08 },
  revolver: { crack: .9, body: [2100, .38, 1], punch: [85, .3, 1], tail: .7 },
  smg: { crack: .4, body: [3400, .1, .5], punch: [160, .08, .55], mech: [5000, .03], tail: .3 },
  mpistol: { crack: .4, body: [3700, .08, .46], punch: [170, .07, .5], mech: [5200, .025], tail: .25 },
  lmg: { crack: .6, body: [2500, .18, .72], punch: [100, .15, .85], mech: [3400, .04], tail: .5 },
  heli: { crack: .5, body: [2000, .1, .55], punch: [90, .09, .6], tail: .45 },
  cannon: { crack: .7, body: [900, .9, 1.1, 'lowpass'], punch: [42, .8, 1.3], tail: 1.2 },
};
function shotLayers(r, { vol = 1, out, far = 0 } = {}) {
  if (!ctx) return;
  const dest = out || bus.sfx, damp = Math.max(0, 1 - far / 140);           // distance takes the top end off
  const jit = .94 + Math.random() * .12;
  if (r.crack && far < 60) burst({ dur: .018, freq: 5200 * jit, vol: r.crack * vol * damp, type: 'highpass', q: .5, out: dest });
  if (r.body) { const [f, d, v, type = 'bandpass', q = .8] = r.body; burst({ dur: d * (1 + far / 120), freq: Math.max(380, f * jit * (.35 + .65 * damp)), vol: v * vol, type, q, out: dest }); }
  if (r.punch) { const [f, d, v] = r.punch; burst({ dur: d, freq: 260, vol: v * vol * .55 * (.5 + .5 * damp), type: 'lowpass', q: .7, thump: f * jit, out: dest }); }
  if (r.mech && far < 25) { burst({ dur: .02, freq: r.mech[0], vol: .18 * vol, type: 'bandpass', q: 6, delay: r.mech[1], out: dest }); tone(r.mech[0] * .5, .03, { type: 'triangle', v: .03 * vol, delay: r.mech[1] + .01, out: dest }); }
  if (r.hiss) burst({ dur: .9, freq: 2600, vol: .25 * vol, type: 'bandpass', q: .4, delay: .03, out: dest });
  if (r.tail && verbIn) { // the same shot fed into the reverb, louder relative to the dry sound when far away
    const g = ctx.createGain(); g.gain.value = r.tail * vol * (.6 + Math.min(1.2, far / 40)); g.connect(verbIn);
    burst({ dur: .12, freq: 1600 * (.5 + .5 * damp), vol: 1, type: 'lowpass', q: .5, out: g }); setTimeout(() => g.disconnect(), 3000);
  }
}
export function playShot(kind) { shotLayers(SHOT[kind] || SHOT.gun); }
// A shot fired somewhere in the world: positioned in 3D, duller and more echoing with distance
export function playShotAt(pos, dist, kind = 'gun') { if (!ctx) return; shotLayers(SHOT[kind] || SHOT.gun, { vol: .95, out: panner(pos), far: dist }); }
export function playHeliGun(pos, dist) { if (ctx) shotLayers(SHOT.heli, { vol: .9, out: panner(pos), far: dist }); }
export function playCannon(pos, dist) { if (ctx) shotLayers(SHOT.cannon, { vol: 1.2, out: panner(pos), far: dist * .5 }); }
export function playRocketLaunch(pos, dist) { if (ctx) shotLayers(SHOT.rocket, { vol: .9, out: panner(pos), far: dist }); }
// supersonic crack of a round passing close by
export function playWhiz(pos) { if (!ctx) return; burst({ dur: .05, freq: 4200, vol: .35, type: 'highpass', q: .4, out: at3d(pos) }); tone(2600 + Math.random() * 900, .07, { type: 'sine', v: .05, to: 1400 }); }
// Looping engine sounds for vehicles: rotor chop for the helicopter, diesel rumble and track clatter for the tank
export function vehicleLoop(kind) {
  if (!ctx) return null;
  const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 8; p.maxDistance = 400; p.rolloffFactor = .9; p.connect(bus.sfx);
  const out = ctx.createGain(); out.gain.value = 0; out.connect(p); out.gain.linearRampToValueAtTime(kind === 'heli' ? 1 : .8, ctx.currentTime + 2);
  const nodes = [];
  const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true; nodes.push(src);
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = kind === 'heli' ? 520 : 260; f.Q.value = 1;
  const am = ctx.createGain(); am.gain.value = .5; src.connect(f); f.connect(am); am.connect(out);
  const lfo = ctx.createOscillator(); lfo.frequency.value = kind === 'heli' ? 17 : 9; const lg = ctx.createGain(); lg.gain.value = kind === 'heli' ? .5 : .2; lfo.connect(lg); lg.connect(am.gain); nodes.push(lfo);
  const hum = ctx.createOscillator(); hum.type = 'sawtooth'; hum.frequency.value = kind === 'heli' ? 92 : 46; const hf = ctx.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = kind === 'heli' ? 400 : 180; const hg = ctx.createGain(); hg.gain.value = kind === 'heli' ? .06 : .14; hum.connect(hf); hf.connect(hg); hg.connect(out); nodes.push(hum);
  let clank = null; if (kind === 'tank') { clank = ctx.createGain(); clank.gain.value = 0; const c = ctx.createBufferSource(); c.buffer = noise; c.loop = true; const cf = ctx.createBiquadFilter(); cf.type = 'bandpass'; cf.frequency.value = 1900; cf.Q.value = 3; const cl = ctx.createOscillator(); cl.type = 'square'; cl.frequency.value = 11; const cg = ctx.createGain(); cg.gain.value = .5; cl.connect(cg); cg.connect(clank.gain); c.connect(cf); cf.connect(clank); clank.connect(out); nodes.push(c, cl); }
  for (const n of nodes) n.start();
  return {
    at(pos) { if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y, pos.z); },
    speed(k) { if (clank) clank.gain.value = .06 * k; hum.frequency.value = 46 + k * 18; },
    stop() { try { out.gain.linearRampToValueAtTime(0, ctx.currentTime + .6); setTimeout(() => { for (const n of nodes) try { n.stop(); } catch (_) { } p.disconnect(); }, 800); } catch (_) { } },
  };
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
export function playExplosion(dist) {
  const v = Math.max(.15, 1.1 - dist * .02);
  burst({ dur: .03, freq: 3000, vol: v * .6, type: 'highpass', q: .5 });                       // initial crack
  burst({ dur: 1.6, freq: 420, vol: v, thump: 48 }); burst({ dur: .6, freq: 2600, vol: v * .25, delay: .02 });
  burst({ dur: 2.4, freq: 900, vol: v * .12, type: 'bandpass', q: .4, delay: .25 });          // debris rattle
  if (verbIn) { const g = ctx.createGain(); g.gain.value = 1.4; g.connect(verbIn); burst({ dur: .3, freq: 900, vol: v, out: g }); setTimeout(() => g.disconnect(), 4000); }
}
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

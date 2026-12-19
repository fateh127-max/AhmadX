// Procedural sound effects (no audio files): gunshots, footsteps, explosions.
let ctx = null, noise = null, master = null;

export function initAudio() {
  if (ctx) { ctx.resume?.(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ctx = new AC(); master = ctx.createGain(); master.gain.value = .7 * volume; master.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

function burst({ dur = .15, freq = 1800, q = .7, vol = .6, type = 'lowpass', decay = 18, delay = 0, thump = 0 }) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const src = ctx.createBufferSource(); src.buffer = noise; src.playbackRate.value = .8 + Math.random() * .4;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur);
  src.connect(f); f.connect(g); g.connect(master); src.start(t, Math.random() * .5, dur + .05);
  if (thump) {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(thump, t); o.frequency.exponentialRampToValueAtTime(30, t + dur * .8);
    const og = ctx.createGain(); og.gain.setValueAtTime(vol * .9, t); og.gain.exponentialRampToValueAtTime(.0008, t + dur);
    o.connect(og); og.connect(master); o.start(t); o.stop(t + dur + .05);
  }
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
export function playShot(kind) { burst(SHOT[kind] || SHOT.gun); }
export function playEnemyShot(dist) { const v = Math.max(.05, .55 - dist * .02); burst({ dur: .2, freq: 2000 - dist * 30, vol: v, thump: 130 }); }
export function playStep(sprint) { burst({ dur: .07, freq: sprint ? 700 : 500, vol: sprint ? .12 : .08, type: 'lowpass', q: .5 }); }
export function playLand(v) { burst({ dur: .12, freq: 400, vol: Math.min(.3, v * .03), thump: 70 }); }
export function playExplosion(dist) { const v = Math.max(.15, 1.1 - dist * .02); burst({ dur: 1.4, freq: 500, vol: v, thump: 55 }); burst({ dur: .5, freq: 3000, vol: v * .3, delay: .02 }); }
export function playHit() { burst({ dur: .05, freq: 1200, vol: .15, type: 'bandpass', q: 3 }); }
export function playClick(freq = 1400) { burst({ dur: .04, freq, vol: .22, type: 'bandpass', q: 6 }); burst({ dur: .03, freq: freq * 1.8, vol: .12, type: 'bandpass', q: 8, delay: .025 }); }
export function playSwitch() { burst({ dur: .18, freq: 900, vol: .12, type: 'lowpass', q: .4 }); burst({ dur: .05, freq: 2200, vol: .1, type: 'bandpass', q: 5, delay: .16 }); }
export function playKill(head) { if (!ctx) return; const t = ctx.currentTime; const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(head ? 1400 : 900, t); o.frequency.exponentialRampToValueAtTime(head ? 2200 : 1300, t + .08); g.gain.setValueAtTime(.18, t); g.gain.exponentialRampToValueAtTime(.001, t + .18); o.connect(g); g.connect(master); o.start(t); o.stop(t + .2); }
let volume = .8;
export function setVolume(v) { volume = v; if (master) master.gain.value = .7 * v; }

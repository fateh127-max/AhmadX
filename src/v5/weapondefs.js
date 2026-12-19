// Weapon roster (original designs). Times in ms, distances in metres.
export const WEAPONS = [
  { id: 'talon', headMult: 3.2, legMult: .85, falloff: [30, 60, .85], pen: 1.0, speed: .94, pattern: 'rifle', name: 'KR-7 Talon', cls: 'Assault rifle', auto: true, rate: 100, damage: 32, mag: 30, reserve: 90, reload: 2200, range: 140, spread: .004, moveSpread: .03, kick: .012, sound: 'rifle', slot: 'primary' },
  { id: 'whisper', headMult: 3.4, legMult: .85, falloff: [30, 60, .85], pen: .9, speed: .95, pattern: 'rifleSoft', name: 'SR-4 Whisper', cls: 'Silenced rifle', auto: true, rate: 110, damage: 30, mag: 25, reserve: 75, reload: 2300, range: 140, spread: .0035, moveSpread: .028, kick: .009, sound: 'silenced', slot: 'primary' },
  { id: 'longshot', headMult: 2.0, legMult: .9, falloff: [999, 999, 1], pen: 2.2, speed: .84, pattern: 'none', hipSpread: .07, scope: 20, name: 'HX-50 Longshot', cls: 'Heavy sniper', auto: false, rate: 1400, damage: 150, mag: 5, reserve: 20, reload: 3000, range: 300, spread: .0005, moveSpread: .08, kick: .06, sound: 'sniper', slot: 'primary', bolt: true },
  { id: 'viper', headMult: 2.8, legMult: .8, falloff: [20, 50, .75], pen: .5, speed: 1.0, pattern: 'pistol', name: 'P9 Viper', cls: 'Pistol', auto: false, rate: 160, damage: 26, mag: 15, reserve: 45, reload: 1500, range: 90, spread: .006, moveSpread: .02, kick: .016, sound: 'gun', slot: 'secondary' },
  { id: 'brute', headMult: 2.8, legMult: .85, falloff: [25, 55, .8], pen: .9, speed: .98, pattern: 'pistolHeavy', name: 'Brute .44', cls: 'Heavy revolver', auto: false, rate: 450, damage: 55, mag: 6, reserve: 24, reload: 2600, range: 100, spread: .004, moveSpread: .03, kick: .045, sound: 'revolver', slot: 'secondary' },
  { id: 'hornet', headMult: 2.5, legMult: .75, falloff: [15, 40, .7], pen: .5, speed: 1.0, pattern: 'smg', name: 'MV-11 Hornet', cls: 'Submachine gun', auto: true, rate: 70, damage: 20, mag: 32, reserve: 96, reload: 1900, range: 70, spread: .008, moveSpread: .015, kick: .007, sound: 'smg', slot: 'primary' },
  { id: 'breaker', headMult: 2.0, legMult: .8, falloff: [8, 25, .3], pen: .3, speed: .95, pattern: 'none', name: 'Breaker 12', cls: 'Pump shotgun', auto: false, rate: 850, damage: 18, pellets: 8, mag: 6, reserve: 24, reload: 500, range: 40, spread: .09, moveSpread: .02, kick: .05, sound: 'shotgun', slot: 'primary', pump: true, perShell: true },
  { id: 'bastion', headMult: 2.5, legMult: .85, falloff: [30, 60, .85], pen: 1.6, speed: .82, pattern: 'lmg', name: 'Bastion LMG', cls: 'Light machine gun', auto: true, rate: 85, damage: 28, mag: 75, reserve: 150, reload: 4000, range: 140, spread: .007, moveSpread: .04, kick: .01, sound: 'lmg', slot: 'primary' },
  { id: 'sparrow', headMult: 3.2, legMult: .85, falloff: [30, 60, .85], pen: 1.0, speed: .95, pattern: 'rifleSoft', name: 'BR-3 Sparrow', cls: 'Burst rifle', auto: false, burst: 3, burstGap: 65, rate: 360, damage: 34, mag: 24, reserve: 72, reload: 2100, range: 140, spread: .003, moveSpread: .028, kick: .011, sound: 'burst', slot: 'primary' },
  { id: 'falcon', headMult: 2.6, legMult: .85, falloff: [60, 120, .9], pen: 1.4, speed: .9, pattern: 'none', optic: 2.5, name: 'DM-14 Falcon', cls: 'Marksman rifle', auto: false, rate: 300, damage: 62, mag: 12, reserve: 36, reload: 2500, range: 220, spread: .0015, hipSpread: .025, moveSpread: .045, kick: .03, sound: 'dmr', slot: 'primary' },
  { id: 'jackal', headMult: 2.4, legMult: .8, falloff: [12, 35, .65], pen: .4, speed: 1.0, pattern: 'smg', name: 'MP-6 Jackal', cls: 'Machine pistol', auto: true, rate: 65, damage: 17, mag: 24, reserve: 72, reload: 1700, range: 60, spread: .012, moveSpread: .015, kick: .008, sound: 'mpistol', slot: 'secondary' },
  { id: 'thunder', headMult: 1, legMult: 1, falloff: [999, 999, 1], pen: 0, speed: .82, pattern: 'none', name: 'RL-9 Thunder', cls: 'Rocket launcher', auto: false, rate: 1200, damage: 160, splash: 5.5, rocket: true, mag: 1, reserve: 3, reload: 2800, range: 200, spread: .004, hipSpread: .02, moveSpread: .03, kick: .08, sound: 'rocket', slot: 'heavy' },
  { id: 'charge', headMult: 1, legMult: 1, falloff: [999, 999, 1], pen: 0, speed: .95, pattern: 'none', name: 'Breach Charge', cls: 'Objective', auto: false, rate: 200, damage: 0, mag: 0, reserve: 0, reload: 0, range: 0, spread: 0, moveSpread: 0, kick: 0, sound: 'melee', slot: 'device', melee: true, device: true },
  { id: 'tanto', headMult: 1, legMult: 1, falloff: [999, 999, 1], pen: 0, speed: 1.1, pattern: 'none', name: 'Tanto Blade', cls: 'Combat knife', auto: false, rate: 450, damage: 75, mag: 0, reserve: 0, reload: 0, range: 2.4, spread: 0, moveSpread: 0, kick: 0, sound: 'melee', slot: 'melee', melee: true },
];
export const SHOP = {
  viper: { price: 0, cat: 'Sidearms', blurb: 'Reliable 15-round sidearm. Fast follow-up shots, free every round.' },
  jackal: { price: 1000, cat: 'Sidearms', blurb: 'Fully automatic pistol. Shreds at close range, hard to control far away.' },
  brute: { price: 700, cat: 'Sidearms', blurb: 'Six heavy rounds. One headshot drops an unarmoured target at close range.' },
  hornet: { price: 1600, cat: 'SMG & Shotgun', blurb: 'Very fast fire and light handling. Accurate on the move up close.' },
  breaker: { price: 1800, cat: 'SMG & Shotgun', blurb: 'Pump-action, eight pellets. Wins every corner fight inside 8 metres.' },
  whisper: { price: 2800, cat: 'Rifles', blurb: 'Suppressed rifle. Quieter shots that enemies hear only up close.' },
  sparrow: { price: 2500, cat: 'Rifles', blurb: 'Fires three-round bursts. Very accurate when you tap the trigger.' },
  falcon: { price: 3600, cat: 'Rifles', blurb: 'Semi-automatic marksman rifle with a 2.5x scope. Two body shots or one headshot.' },
  talon: { price: 2900, cat: 'Rifles', blurb: 'All-round assault rifle with a learnable climb-then-sway pattern.' },
  bastion: { price: 3200, cat: 'Heavy', blurb: '75-round belt. Punches through wood, glass and thin metal.' },
  thunder: { price: 3000, cat: 'Heavy', blurb: 'Shoulder-fired rocket with blast damage. The answer to helicopters and tanks.' },
  longshot: { price: 4700, cat: 'Heavy', blurb: 'Bolt-action sniper with 4x scope. Inaccurate unless scoped.' },
};
export const ARMOR = [{ id: 'light', name: 'Light vest', value: 25, price: 400 }, { id: 'heavy', name: 'Heavy vest', value: 50, price: 1000 }];
export function freshLoadout() { return WEAPONS.map(w => ({ ...w, ammo: w.mag, res: w.reserve })); }

// Recoil patterns: per-shot [yaw, pitch] kicks in radians (bullets follow them; the view follows part way).
function pattern(n, up, sway, settle) {
  const out = []; for (let i = 0; i < n; i++) { const climb = i < settle ? up * (1 - i / (settle * 1.6)) : up * .12; const side = i < 3 ? 0 : Math.sin(i * .55) * sway * (i < settle ? .5 : 1); out.push([side, climb]); } return out;
}
export const PATTERNS = {
  none: [[0, 0]],
  rifle: pattern(30, .011, .007, 9), rifleSoft: pattern(25, .009, .006, 9), smg: pattern(32, .006, .005, 10),
  lmg: pattern(75, .008, .008, 12), pistol: pattern(15, .012, .004, 4), pistolHeavy: pattern(6, .03, .006, 2),
};

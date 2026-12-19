// Weapon roster (original designs). Times in ms, distances in metres.
export const WEAPONS = [
  { id: 'talon', name: 'KR-7 Talon', cls: 'Assault rifle', auto: true, rate: 100, damage: 32, mag: 30, reserve: 90, reload: 2200, range: 140, spread: .004, moveSpread: .03, kick: .012, sound: 'rifle', slot: 'primary' },
  { id: 'whisper', name: 'SR-4 Whisper', cls: 'Silenced rifle', auto: true, rate: 110, damage: 30, mag: 25, reserve: 75, reload: 2300, range: 140, spread: .0035, moveSpread: .028, kick: .009, sound: 'silenced', slot: 'primary' },
  { id: 'longshot', name: 'HX-50 Longshot', cls: 'Heavy sniper', auto: false, rate: 1400, damage: 150, mag: 5, reserve: 20, reload: 3000, range: 300, spread: .0005, moveSpread: .08, kick: .06, sound: 'sniper', slot: 'primary', bolt: true },
  { id: 'viper', name: 'P9 Viper', cls: 'Pistol', auto: false, rate: 160, damage: 26, mag: 15, reserve: 45, reload: 1500, range: 90, spread: .006, moveSpread: .02, kick: .016, sound: 'gun', slot: 'secondary' },
  { id: 'brute', name: 'Brute .44', cls: 'Heavy revolver', auto: false, rate: 450, damage: 55, mag: 6, reserve: 24, reload: 2600, range: 100, spread: .004, moveSpread: .03, kick: .045, sound: 'revolver', slot: 'secondary' },
  { id: 'hornet', name: 'MV-11 Hornet', cls: 'Submachine gun', auto: true, rate: 70, damage: 20, mag: 32, reserve: 96, reload: 1900, range: 70, spread: .008, moveSpread: .015, kick: .007, sound: 'smg', slot: 'primary' },
  { id: 'breaker', name: 'Breaker 12', cls: 'Pump shotgun', auto: false, rate: 850, damage: 18, pellets: 8, mag: 6, reserve: 24, reload: 500, range: 40, spread: .09, moveSpread: .02, kick: .05, sound: 'shotgun', slot: 'primary', pump: true, perShell: true },
  { id: 'bastion', name: 'Bastion LMG', cls: 'Light machine gun', auto: true, rate: 85, damage: 28, mag: 75, reserve: 150, reload: 4000, range: 140, spread: .007, moveSpread: .04, kick: .01, sound: 'lmg', slot: 'primary' },
  { id: 'tanto', name: 'Tanto Blade', cls: 'Combat knife', auto: false, rate: 450, damage: 75, mag: 0, reserve: 0, reload: 0, range: 2.4, spread: 0, moveSpread: 0, kick: 0, sound: 'melee', slot: 'melee', melee: true },
];
export function freshLoadout() { return WEAPONS.map(w => ({ ...w, ammo: w.mag, res: w.reserve })); }

# AhmadX — development progress

Working branch: `realistic-look` (Vercel preview). `main` / production is unchanged until FH approves.
Entry point: `src/ahmadx.js` (loaded by `index.html`). Older builds (`main.js`, `main-fixed.js`, `main-v3.js`, `main-v4.js`) are kept untouched for reference.

## Phase 1 — Graphics, lighting, environment, map ✅ (Dec 19 2026)
- New original map **Solenne Bay** (`src/v5/map.js`): futuristic Mediterranean harbour. Attacker spawn (south plaza with fountain), defender spawn (north gate), **Site A** on the docks (containers, crane, crates, quay and sea), **Site B** tech plaza (solar canopy, holo kiosk, planters, raised balcony), market **Mid** with a heaven balcony, A-main and B-main streets, two link corridors per side and two alleys for rotations.
- Elevation: climbable stairs to the A container, mid heaven and B balcony. Player physics now supports steps, platforms and ceilings (`ahmadx.js`, collision boxes have a bottom `y0` and top `h`).
- Buildings in pastel plaster with stone plinths, windows, sills, shutters, balconies, AC units, roof tanks, terracotta pitched roofs, glass/aluminium tower, LED strips; street lamps, cables with bulbs, market stalls, original graffiti and signs, painted A/B site markers, distant skyline, moored boat.
- Sky: gradient sky shader with sun glow, cloud dome, animated sea (`src/v5/env.js`); image-based lighting generated from the sky; 4096 soft shadow map.
- Post-processing (`src/v5/post.js`): Low / Medium / High / Ultra presets (G key) with MSAA, GTAO ambient occlusion, subtle bloom and colour grading (saturation, contrast, warmth, vignette).
- First-person weapon now drawn in its own overlay pass (no AO halo, never clips into walls).
- Static geometry merged per material, windows/shutters/bulbs instanced (low draw calls).
- Bullets and LOS use the collision boxes (bullets stop at walls; impact puffs by surface material).
- Bots path-find with A* over a 1 m navigation grid (`src/v5/nav.js`).
- Bug fixed: W/A/S/D was mirrored relative to the view in v4.

## Phase 2 — First-person weapons, hands, animation ✅ (Dec 19 2026)
- Nine original weapons (`src/v5/weapondefs.js`, models in `src/v5/viewmodel.js`): KR-7 Talon assault rifle, SR-4 Whisper silenced rifle, HX-50 Longshot heavy sniper, P9 Viper pistol, Brute .44 revolver, MV-11 Hornet SMG, Breaker 12 pump shotgun, Bastion LMG, Tanto Blade knife. Models are built from extruded bevelled profiles: receivers, handguards, rails with teeth, barrels, muzzle devices, curved magazines, grips, trigger guards, stocks, red-dot / reflex / rifle scopes, bolt, pump, revolver cylinder and hammer.
- Gloved hands with cuffs and sleeves on every weapon (left hand rides the pump on the shotgun).
- Animation: idle breathing, mouse sway, walk bob, sprint pose, landing dip, recoil kick, pistol slide, revolver cylinder turn, sniper bolt cycle, shotgun pump cycle, knife slash, inspect (V), switch lower/raise, reloads with magazine drop and new magazine insert, revolver swing-out with ejected casings, shotgun shell-by-shell loading (fire to interrupt).
- Ejected brass, muzzle flash and light, player tracers, surface-specific bullet holes (masonry, metal, wood, glass), kill and headshot confirmation sounds, per-weapon fire sounds, reload clicks, switch sound.
- Right-click aim down sights (sight aligned to the crosshair, FOV zoom; stronger for the sniper). Automatic weapons fire while the button is held.
- Viewmodel drawn with its own fixed-FOV camera on top of the scene.
- Number keys 1–9 select weapons for now; Phase 3/5 will move to primary / secondary / knife slots with the buy menu.

## Phase 3 — Shooting mechanics and movement ✅ (Dec 19 2026)
- Per-weapon recoil patterns (`PATTERNS` in `weapondefs.js`): bullets climb and sway shot by shot, the view follows part of it, and the pattern resets after a short pause; first-shot accuracy bonus.
- Spread from movement, jumping and crouching; aim-down-sights tightens spread; sniper is accurate only when scoped.
- Damage: per-weapon head multiplier, body, and new leg hitbox with reduced damage; distance falloff per weapon.
- Wall penetration by material: wood, glass, thin metal, sandbags and thin plaster can be shot through (thickness vs weapon power, damage loss, exit holes); concrete, stone and containers stop bullets. Bots still never shoot through walls.
- Sniper scope overlay with ~4x zoom and lower scoped sensitivity; ADS zoom 1.3x for other guns.
- Movement: Shift walks silently, Ctrl (or C) crouches with smooth height change and can't stand up under a ceiling; speed depends on the equipped weapon; footsteps only when running.
- Settings panel (Esc): mouse sensitivity, horizontal FOV, graphics preset, master volume, crosshair colour/length/gap/thickness/centre dot/dynamic, FPS counter. Saved in the browser.
- Dynamic crosshair that opens with spread; hit marker; kill / headshot banner.

## Phase 4 — Enemy gear, animation and AI ✅ (Dec 19 2026)
- Original tactical gear built in code and attached to the skeleton: plate carrier with pouches, straps and radio; helmet with visor band and a red team light; knee pads (`dressUp` in `soldiers.js`).
- Animation layers on top of Idle/Walk/Run: crouch (hip/knee bend + lowered body, hitboxes shrink), two-handed reload, aim pose with muzzle flash and burst recoil, head scan, hit flinch, stagger, knee-buckle death.
- AI state machine: patrol (waypoints around post, look around) → investigate (hears your gunshots up to 45 m, silenced 12 m, running footsteps 13 m) → engage (vision cone + line of sight) with roles: anchor holds long range and crouches, rusher pushes close, flanker circles 9 m to your side. Spotter calls your position to teammates within 40 m.
- Cover and peek: wounded or empty bots run to cover, crouch, reload, then peek out to a side with a view of you, fire, and duck back (max 3 peeks). Bots chase your last seen position for 9 s then search.
- 24-round magazines with reload; reaction delay before first shot; accuracy drops with distance, when you move fast or crouch, and on the first half-second after spotting.
- Difficulty in Settings: Easy / Normal / Hard / Elite (reaction time, accuracy, fire rate, bot health).
- Bots still only hit you with clear line of sight (no wall shots).

## Phase 5 — Menus, HUD and interface ✅ (Dec 19 2026)
- New interface module `src/v5/ui.js` + `ui.css` (no external fonts or images). Weapon icons are rendered at start-up from the real 3D weapon models (`weaponIcons` in `viewmodel.js`), so every icon matches the gun in your hands.
- Main menu over a live scene: Play (mode cards + bot difficulty + summary + Deploy), Loadout (primary/secondary picker with stat bars), Settings, Controls.
- Modes available now: Wave Assault (8 waves, buy phase before each wave, 2:30 wave timer, then the hostiles push you; victory after wave 8) and Practice Range (bots never fire back, unlimited ammo, free buying). Deathmatch, Team Deathmatch and 5v5 come in Phase 6.
- HUD: health with damage-lag bar, armour, healing drink, credits, buy hint, weapon panel with icon/ammo/reserve and 1-2-3 slots, top bar with wave, timer/phase and hostiles left, rotating minimap (map drawn from collision data, enemies shown only while you can see them, amber rings where unseen enemies fired), kill feed, headshot and multi-kill notifications, damage direction arcs, pickup prompt.
- Controls brought in line with the brief: 1 primary, 2 secondary, 3 knife, mouse wheel switch, G drop weapon, F pick up, B buy menu, Tab scoreboard, Esc pause.
- Buy menu (B, during buy phase): sidearms, SMG and shotgun, rifles, heavy, armour (light 25 / heavy 50), prices, owned state, preview with stats. Economy: start ¤800, ¤200 per kill (+¤100 headshot), ¤1000 + ¤150 × wave for clearing a wave.
- Armour absorbs two thirds of damage until used up. Scoreboard (hold Tab), pause menu (resume, settings, quit) and victory/defeat screen with kills, headshots, accuracy, waves, time and score.

## Phase 6 — Modes, economy, operators, sound ✅ (Dec 19 2026)
- Bots are now team-aware (`soldiers.js`): each bot picks the nearest hostile it can see (you or another bot), hears only enemies, calls targets to its own team, and wears team kit (attackers slate-blue with cyan light, defenders sand-olive with red light). Bot-vs-bot fights, kill credit and kill feed for everyone.
- Modes: Tactical 5v5 (you + 4 bots, plant/defuse, 15 s buy phase locked to spawn, 1:40 rounds, 40 s charge, 7 s defuse, 4 s plant, one life per round, spectate a teammate when down, half-time side swap after round 4, first to 5), Team Deathmatch (first to 40 or 8:00, respawn at base), Deathmatch (7 bots, first to 25 or 6:00, safe random respawns), plus Wave Assault and Practice Range.
- Economy (tactical): start ¤800, kill ¤200, plant ¤300, win ¤3000, loss ¤1900 rising by ¤500 per loss in a row (max ¤2900), cap ¤9000. You keep your guns only if you survive; bots buy SMG/rifle/armour from their own credits. Pistol first round.
- Breach Charge: key 4, hold LMB inside site A or B to plant; F (hold) to defuse; dropped when the carrier dies, picked up by walking over it; beeps faster as it runs out; detonation radius 14 m.
- Four original operators with two abilities each (`abilities.js`): Vesper (Veil smoke, Slipstream dash), Halcyon (Mend heal incl. teammates, Bulwark bullet-proof wall), Ridge (Seeker dart reveal, Glare flash), Cinder (Kindle incendiary, Glare flash). Smoke blocks bot vision; flash blinds bots and you; reveal marks enemies through walls and on the minimap. Q/E with cooldowns shown on the HUD.
- Sound (`audio.js`): HRTF 3D positioning for gunshots and enemy footsteps, footsteps by surface (stone, metal, wood, sand), street echo, harbour ambience (sea swell, wind, gulls), announcer stings plus spoken lines where the browser has a voice, menu hover/click sounds, separate Master / Effects / Ambience / Announcer / Interface volumes.
- QA flags (testing only): `?mode=tactical|dm|tdm|waves|practice`, `?sim=4` faster simulation, `?norender` logic-only runs.

## Phase 7 — Performance and quality ✅ (Dec 19 2026)
- Collision broad phase: colliders bucketed in a 4 m grid; bullets, line-of-sight and ability rays walk the grid (DDA) and movement queries only test nearby boxes. Verified identical results to the brute-force test on 600 random rays (`__ahmadx.rayCheck`).
- Adaptive resolution (Settings, on by default): render scale moves between 60 % and 100 % of the preset to hold ~60 fps.
- Shadows: the sun's shadow map is redrawn every 3rd frame on Low, every 2nd on Medium, every frame on High/Ultra; bots stop casting shadows beyond 22/32/45/70 m by preset.
- Bot LOD: far (>38 m / >60 m) and off-screen bots re-pose every 2nd–5th frame; their logic still runs every frame. Bot gear is merged into one mesh per material (fewer draw calls).
- Object pooling for impact smoke and tracers; bullet-hole decals capped per preset (40/60/80/120).
- Presets now also set MSAA samples (Low none, Medium 2x, High/Ultra 4x).
- FPS counter (Settings) now also shows frame time, render scale, draw calls and triangles.
- Settings panel laid out in three columns so it fits a 720p screen.
- Already in place from earlier phases: instanced windows/shutters/props, static geometry merged per material, textures generated in code at load (no downloads), map built after the menu paints, the soldier model loaded asynchronously.

## Update — bots use abilities (Dec 19 2026, preview)
- Every bot gets one of the four operators (shown in the scoreboard's ROLE column) and uses both abilities with per-difficulty cooldowns (Easy ×2, Normal ×1.35, Hard ×1.1, Elite ×0.9 of the player's cooldowns); not in Practice Range.
- When they use them: Mend below 55 % health (heals nearby teammates too, including you); Veil smoke between them and you when hurt, taking cover or flanking, and defenders smoke the planted charge to retake; Glare flash toward where they last saw you before pushing, or mid-fight; Kindle on your position, and attackers burn a planted charge when someone is defusing; Seeker dart when they have no contact (reveals you to their whole team and you get a "spotted" warning); Bulwark wall toward you when hurt in a fight; Slipstream dash sideways when low or along a flank.
- Bot projectiles are lobbed to land on target and bounce off walls like yours. Enemy flashes blind you, allied flashes don't; enemy fire burns you, allied fire doesn't; fire kills are credited to the bot that threw it.
- Verified in sped-up matches: all seven abilities used by both teams in 5v5 and Team Deathmatch.

## Update — phone controls, spawn protection, crouch-walk (Dec 19 2026, preview)
- Touch controls (`src/v5/touch.js`, shown only on touch screens): move stick that appears under the left thumb (light push = silent walk), drag anywhere on the right to aim (also while holding FIRE), buttons for FIRE (hold), AIM and CROUCH (toggle), JUMP, RELOAD, SWITCH, USE (hold: pick up / plant / defuse), and the HUD's Q/E ability tiles, healing drink and BUY hint are tappable; top buttons for pause, scoreboard and buy. Buy menu gets a CLOSE button. HUD scales down on phones; a "turn your phone sideways" screen in portrait; menus compact on short landscape screens. Tested with simulated touches on an 844×390 iPhone-size screen.
- Spawn protection in Deathmatch and Team Deathmatch: 2.5 s for you and bots after spawning (bots flicker, you see a bar); ends early when the protected player shoots.
- Bots crouch-walk (keep the walk cycle with bent knees) for the last metres to cover or a noise they're investigating.

## Ideas for later
- crouch-walk animation clip, real recorded sounds if licensed packs are added.

## QA notes
- Screenshots are taken with headless Chromium + SwiftShader (`?autostart&freeze&gfx=Low` QA flags; `window.__ahmadx.setView(x,y,z,yawDeg,pitchDeg)`).

## Update — second map: Qasr Dunes

- New original map **Qasr Dunes**: a desert fort and oasis at sunset. Same flow as Solenne Bay (attackers south, defenders north, site A west, site B east) so every mode works on both.
  - Mid: palm oasis with a pool, ruined walls for cover. Covered passages with rooms overhead link mid to A and B.
  - Site A: ruined fort courtyard with columns, broken walls and a stone tower you can climb.
  - Site B: caravanserai with an arched gallery, a rooftop walkway with stairs, market stalls and a cistern.
  - Attacker camp with tents and a well; defender fort gate.
- Desert lighting: low golden sun, warm sky and fog, sand dunes and mesas on the horizon, no sea.
- Desert ambience: dry wind and sand hiss with a distant hawk instead of sea and gulls.
- Map picker on the Play screen (Solenne Bay / Qasr Dunes). The choice is saved; switching reloads the page to build the other map.
- Sites, bot hold points, minimap labels and spawn points now come from the map itself.
- QA: `?map=qasr`, `window.__ahmadx.navCheck()` lists any key point that is blocked or unreachable.

## Update — vehicles, new weapons, sound and graphics

- **Vehicles** (`src/v5/vehicles.js`, original models):
  - Attack helicopter: flies in, circles the map, then holds at range to strafe with its chin gun and fire rocket pairs. Crashes in a spiral when destroyed and leaves a smoking wreck.
  - Tank: drives on wide streets toward the player (its own path grid ignores small props it would roll over), aims its turret, fires its main gun under 46 m and bursts its machine gun under 38 m. Blocks the player like a wall.
  - Wave Assault: helicopter on waves 3 and 6, tank on waves 5 and 7, both on wave 8. A rocket launcher is handed to the player in slot 5 for those waves. Practice Range has both as passive targets that respawn.
  - Damage: bullets do little to the tank, more to the helicopter; rockets do most. Kill rewards +500/+700 score and credits.
- **New weapons**: BR-3 Sparrow burst rifle (3-round burst), DM-14 Falcon marksman rifle (2.5x scope, no overlay), MP-6 Jackal machine pistol, RL-9 Thunder rocket launcher (new heavy slot, key 5, blast damage, back-blast smoke). All with original first-person models, icons and shop entries.
- **Sound**: layered gunshot synthesis per weapon (crack, body, punch, action, reverb tail), a generated convolution reverb per map, distance damping, near-miss cracks, helicopter rotor and tank engine/track loops, cannon and rocket sounds, bigger explosions with debris rattle.
- **Graphics**: sharpen, slight lens fringing and film grain in the grade (warmer on Qasr Dunes), glowing tracer streaks, fireballs, ground shockwave rings, scorch marks, flying debris, muzzle smoke.
- QA hooks: `vehicles`, `lookAt()`, `give(id)`, `fire()`, `setWave(n)`.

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

## Next
- Phase 2: detailed first-person weapons (rifle, silenced rifle, sniper, pistol, revolver, SMG, shotgun, LMG, knife), gloved animated hands, sway, walk/run, recoil, reload with magazine, inspect, switch, shell casings, tracers.
- Phase 3: per-weapon recoil patterns, first-shot accuracy, movement inaccuracy, damage falloff, body/leg damage, wall penetration by material, crouch, silent walk, ADS and sniper scope, sensitivity/FOV settings.
- Phase 4: enemy shoot/reload/crouch/death animations, patrol, hearing, peeking, flanking, difficulty levels.
- Phase 5: main menu, settings, HUD (armor, minimap, round timer, kill feed, scoreboard), buy menu.
- Phase 6: practice range, deathmatch, team deathmatch, 5v5 plant/defuse with economy, abilities, spatial audio.
- Phase 7: adaptive resolution, LOD, FPS counter, performance and bug pass.

## QA notes
- Screenshots are taken with headless Chromium + SwiftShader (`?autostart&freeze&gfx=Low` QA flags; `window.__ahmadx.setView(x,y,z,yawDeg,pitchDeg)`).

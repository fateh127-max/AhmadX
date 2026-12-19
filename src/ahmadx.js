// AhmadX — entry point. Phase 1: Solenne Bay map, sky/sea lighting, quality presets.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import './style-fixed.css';
import './v5/style-v5.css';
import './v5/ui.css';
import { UI, Minimap } from './v5/ui.js';
import { setMaxAnisotropy } from './v5/textures.js';
import { buildMap } from './v5/map.js';
import { setupEnvironment } from './v5/env.js';
import { Post, ORDER } from './v5/post.js';
import { NavGrid } from './v5/nav.js';
import { SoldierSystem, DIFF } from './v5/soldiers.js';
const BOUNDS = { minX: -43.6, maxX: 39.6, minZ: -39.6, maxZ: 37.6 };
import { ViewModel, weaponIcons, buildWeaponModel } from './v5/viewmodel.js';
import { freshLoadout, PATTERNS, WEAPONS, SHOP, ARMOR } from './v5/weapondefs.js';
import { loadSettings, saveSettings, buildSettingsPanel, drawCrosshair } from './v5/settings.js';
import * as SFX from './v5/audio.js';

const app = document.getElementById('app');
app.innerHTML = `<div id="hud"><div id="cross" class="xhair"></div><div id="scope"><div class="dot"></div></div><div id="fps"></div><div id="hitmark"></div><div id="damage"></div></div>`;
const $ = id => document.getElementById(id);
const QA = new URLSearchParams(location.search);

// ---------- renderer ----------
const lowSpec = matchMedia('(pointer: coarse)').matches || innerWidth < 820 || (navigator.hardwareConcurrency || 8) <= 4;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(74, innerWidth / innerHeight, .05, 600);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .62;
app.prepend(renderer.domElement);
setMaxAnisotropy(renderer.capabilities.getMaxAnisotropy());
const env = setupEnvironment(scene, renderer, { lowSpec });
const post = new Post(renderer, scene, camera, env.sun);
const settings = loadSettings();
let gfx = QA.get('gfx') || settings.gfx || (lowSpec ? 'Low' : 'High'); settings.gfx = gfx;
post.apply(gfx);

// ---------- interface (weapon icons are rendered from the real 3D models) ----------
const ICONS = weaponIcons(renderer, WEAPONS.map(w => w.id));
const ui = new UI(app, { icons: ICONS, settings,
  onPlay: (mode, lo) => startGame(mode, lo), onOpenSettings: () => openSettings(), onLoadout: () => saveSettings(settings),
  onBuy: id => buy(id) });

// ---------- map (built after the menu paints: textures are generated in code) ----------
let colliders = [], bounds = null, spawns = null, nav = null, minimap = null;
setTimeout(() => {
  const m = buildMap(scene, { lowSpec });
  colliders = m.colliders; bounds = m.bounds; spawns = m.spawns;
  nav = new NavGrid(colliders, { ...bounds, cell: 1 });
  if (gfx !== 'Low') addDust();
  minimap = new Minimap(document.getElementById('mini'), colliders, bounds, [{ text: 'A', x: -31, z: -12 }, { text: 'B', x: 30, z: -14 }, { text: 'MID', x: -5, z: -21, color: 'rgba(200,220,235,.55)' }]);
  markReady();
}, 60);
let dust = null;
function addDust() {
  const n = 700, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = -42 + Math.random() * 80; arr[i * 3 + 1] = Math.random() * 8 + .3; arr[i * 3 + 2] = -38 + Math.random() * 74; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  dust = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xfff2d8, size: .03, transparent: true, opacity: .4, depthWrite: false })); scene.add(dust);
}

// ---------- loading ----------
const manager = new THREE.LoadingManager();
manager.onProgress = (_, done, total) => { if (ready < 2) ui.setLoading(done / total * .9, 'Loading soldiers…'); };
let soldiers = null, playerBody = null, ready = 0;
function markReady() { if (++ready === 2) { ui.ready(); spawnBackdrop(); if (QA.has('autostart')) startGame(QA.get('mode') || 'waves', { primary: settings.primary || 'talon', secondary: settings.secondary || 'viper' }); } }
new GLTFLoader(manager).load('/assets/models/soldier.glb', gltf => { soldiers = new SoldierSystem(scene, gltf, { lowSpec }); playerBody = soldiers.makePlayerBody(); markReady(); },
  undefined, err => { ui.setLoading(0, 'Could not load the soldier model. Please reload the page.'); console.error(err); });

// ---------- game state ----------
const inv = Object.fromEntries(freshLoadout().map(w => [w.id, w]));   // every weapon's ammo state
const slots = { primary: 'talon', secondary: 'viper', melee: 'tanto' }; let cur = 'primary';
const W = () => inv[slots[cur]];
let score = 0, wave = 1, hp = 100, armor = 0, heals = 3, credits = 0, lastShot = 0, reloading = false, started = false, locked = false, yaw = 0, pitch = 0;
let mode = 'waves', phase = 'buy', phaseT = 0, ended = false, streak = 0, lastKillT = 0, squad = [];
const MAX_WAVES = 8, stats = { shots: 0, hits: 0, kills: 0, hs: 0, deaths: 0, t0: 0 };
const keys = {}, rockets = [];
const SLOT_KEYS = [['primary', '1'], ['secondary', '2'], ['melee', '3']];
function canBuy() { return started && !ended && (mode === 'practice' || phase === 'buy'); }
function hud() {
  if (!started) return;
  ui.hud({ hp, armor, heals, credits: mode === 'practice' ? '∞' : credits, canBuy: canBuy(), weapon: W(), infinite: mode === 'practice',
    slots: SLOT_KEYS.map(([k, key]) => ({ key, id: slots[k], active: k === cur })),
    leftLabel: mode === 'practice' ? 'KILLS' : 'WAVE', left: mode === 'practice' ? stats.kills : wave + '/' + MAX_WAVES,
    alive: soldiers ? soldiers.list.length : 0, total: Math.max(squad.length, soldiers ? soldiers.list.length : 0) });
}
function say(t, ms = 1400) { ui.say(t, ms); }

// ---------- first-person weapon ----------
const fpScene = new THREE.Scene(), fpRig = new THREE.Group(); fpScene.add(fpRig);
const fpCamera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, .01, 20); // fixed viewmodel FOV
fpScene.environment = scene.environment; fpScene.environmentIntensity = .7;
{ const l = new THREE.DirectionalLight(0xfff1dd, 3.2); l.position.set(-.4, 1, .6); fpScene.add(l, new THREE.HemisphereLight(0xffeedd, 0x8a7058, .8)); }
scene.add(camera);
const vm = new ViewModel(fpRig, SFX);
const flashTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,235,1)'); g.addColorStop(.3, 'rgba(255,200,110,.85)'); g.addColorStop(1, 'rgba(255,110,20,0)'); x.fillStyle = g; x.beginPath(); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, r = i % 2 ? 11 : 32; x.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } x.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const muzzleFlash = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, opacity: 0 }));
muzzleFlash.renderOrder = 10;
const muzzleLight = new THREE.PointLight(0xffb060, 0, 9, 2); scene.add(muzzleLight);
let flashT = 0;
function rebuildWeapon() { const w = W(); vm.equip(w); vm.cur.muzzle.add(muzzleFlash); muzzleFlash.scale.setScalar(w.pellets ? .32 : w.sound === 'silenced' ? .1 : .22); reloading = false; }
rebuildWeapon();

// ---------- effects ----------
const puffTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const decalGeo = new THREE.PlaneGeometry(.1, .1);
const HOLE = {};
function holeMat(mat) {
  const key = ['metal', 'wood', 'glass', 'ground'].includes(mat) ? mat : 'masonry'; if (HOLE[key]) return HOLE[key];
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.translate(32, 32);
  if (key === 'metal') { x.fillStyle = 'rgba(200,200,205,.9)'; x.beginPath(); x.arc(0, 0, 9, 0, 7); x.fill(); x.fillStyle = 'rgba(20,20,22,1)'; x.beginPath(); x.arc(0, 0, 5, 0, 7); x.fill(); }
  else if (key === 'wood') { x.strokeStyle = 'rgba(70,45,25,.85)'; x.lineWidth = 2; for (let i = 0; i < 9; i++) { const a = Math.random() * 6.3; x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(a) * 16, Math.sin(a) * 6); x.stroke(); } x.fillStyle = 'rgba(25,15,8,1)'; x.beginPath(); x.arc(0, 0, 6, 0, 7); x.fill(); }
  else if (key === 'glass') { x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 1.2; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.3 + Math.random() * .3; x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(a) * 30, Math.sin(a) * 30); x.stroke(); } x.beginPath(); x.arc(0, 0, 10, 0, 7); x.stroke(); x.fillStyle = 'rgba(30,40,50,.9)'; x.beginPath(); x.arc(0, 0, 3, 0, 7); x.fill(); }
  else { const g = x.createRadialGradient(0, 0, 2, 0, 0, 20); g.addColorStop(0, 'rgba(15,12,10,1)'); g.addColorStop(.3, 'rgba(40,34,28,.85)'); g.addColorStop(.55, 'rgba(120,110,95,.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 20, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return (HOLE[key] = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
}
const fx = [], decals = [], tracers = [];
const IMPACT_COL = { concrete: 0xc8c2b6, plaster: 0xe8dcc8, stone: 0xd6c6a6, wood: 0x9a7650, metal: 0xffd27a, glass: 0xcfe8ff, sand: 0xc9b48a, ground: 0xc0b49a };
function puff(pos, color, size = .35, life = .5, rise = .4) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color, transparent: true, depthWrite: false, opacity: .8 })); s.position.copy(pos); s.scale.setScalar(size * .4); scene.add(s); fx.push({ s, life, max: life, size, rise }); }
function impact(point, normal, mat) {
  puff(point.clone().addScaledVector(normal, .05), IMPACT_COL[mat] || 0xc8b8a0, .5, .6);
  if (mat === 'metal') puff(point.clone().addScaledVector(normal, .03), 0xffc860, .15, .12, 0);
  const d = new THREE.Mesh(decalGeo, holeMat(mat)); d.position.copy(point).addScaledVector(normal, .01); d.lookAt(d.position.clone().add(normal)); d.rotateZ(Math.random() * 6.3); d.scale.setScalar(mat === 'glass' ? 1.8 : .8 + Math.random() * .4); scene.add(d); decals.push(d);
  if (decals.length > 80) scene.remove(decals.shift());
}
const tracerMat = new THREE.LineBasicMaterial({ color: 0xffe3a0, transparent: true, opacity: .9 });
function tracer(a, b) { const g = new THREE.BufferGeometry().setFromPoints([a, b]); const l = new THREE.Line(g, tracerMat); scene.add(l); tracers.push({ l, life: .05 }); }
const boomLight = new THREE.PointLight(0xffa040, 0, 26, 2); scene.add(boomLight);
let shake = 0;
function explosion(pos) {
  boomLight.position.copy(pos).y += 1; boomLight.intensity = 260;
  for (let i = 0; i < 7; i++) puff(pos.clone().add(new THREE.Vector3((Math.random() - .5) * 1.5, Math.random() * 1.2 + .3, (Math.random() - .5) * 1.5)), i < 3 ? 0xffb050 : 0x6b625a, 3 + Math.random() * 2, 1.1 + Math.random() * .6, 1.2);
  const dist = pos.distanceTo(P); shake = Math.max(shake, Math.max(0, 1 - dist / 25)); SFX.playExplosion(dist);
}

// ---------- collision world (boxes with bottom y0 and top h) ----------
const STEP = .55, BODY = 1.8, eyeHeight = 1.7, playerRadius = .42;
function overlaps(c, x, z, r) { return x > c.minX - r && x < c.maxX + r && z > c.minZ - r && z < c.maxZ + r; }
function outOfBounds(x, z, r) { return !bounds || x < bounds.minX + r || x > bounds.maxX - r || z < bounds.minZ + r || z > bounds.maxZ - r; }
function blockedAt(x, z, feet, r = playerRadius) { if (outOfBounds(x, z, r)) return true; for (const c of colliders) if (overlaps(c, x, z, r) && c.h > feet + STEP && c.y0 < feet + eyeH + .1) return true; return false; }
function groundAt(x, z, feet) { let g = 0; for (const c of colliders) if (overlaps(c, x, z, .25) && c.h <= feet + STEP && c.h > g) g = c.h; return g; }
function ceilingAt(x, z, feet) { let top = Infinity; for (const c of colliders) if (overlaps(c, x, z, .25) && c.y0 >= feet + 1.0 && c.y0 < top) top = c.y0; return top; }
// ray vs boxes and ground; returns { t, point, normal, mat } or null
const _rp = new THREE.Vector3();
function rayWorld(o, d, far) {
  let best = null, bestT = far;
  if (d.y < -1e-4) { const t = -o.y / d.y; if (t > 0 && t < far) { best = { t, exit: t, normal: new THREE.Vector3(0, 1, 0), mat: 'ground' }; bestT = t; } }
  const oo = [o.x, o.y, o.z], dd = [d.x, d.y, d.z];
  for (const c of colliders) {
    let t0 = 0, t1 = far, axis = -1, sign = 0; const lo = [c.minX, c.y0, c.minZ], hi = [c.maxX, c.h, c.maxZ]; let ok = true;
    for (let k = 0; k < 3; k++) {
      if (Math.abs(dd[k]) < 1e-8) { if (oo[k] < lo[k] || oo[k] > hi[k]) { ok = false; break; } continue; }
      let ta = (lo[k] - oo[k]) / dd[k], tb = (hi[k] - oo[k]) / dd[k], sg = -1; if (ta > tb) { [ta, tb] = [tb, ta]; sg = 1; }
      if (ta > t0) { t0 = ta; axis = k; sign = sg; } if (tb < t1) t1 = tb; if (t0 > t1) { ok = false; break; }
    }
    if (ok && axis >= 0 && t0 < bestT) { const n = new THREE.Vector3(); n.setComponent(axis, sign); best = { t: t0, exit: t1, normal: n, mat: c.mat }; bestT = t0; }
  }
  if (best) best.point = o.clone().addScaledVector(d, best.t);
  return best;
}
function segBlocked(a, b) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length(); d.divideScalar(len);
  const h = rayWorld(a, d, len - .05); return !!h && h.mat !== 'ground';
}

// ---------- player movement / physics ----------
const P = new THREE.Vector3(0, eyeHeight, 35);
const horizontalVelocity = new THREE.Vector3();
let feet = 0, verticalVelocity = 0, grounded = true, stepSmooth = 0, eyeH = 1.7, crouching = false;
let stride = 0, bobAmp = 0, landDip = 0, roll = 0, recoil = 0, lastStep = 0, swayX = 0, swayY = 0;
function resetPlayer() { eyeH = 1.7; crouching = false; const s = spawns ? spawns.attack : new THREE.Vector3(0, 0, 35); P.set(s.x, eyeHeight, s.z); feet = 0; horizontalVelocity.set(0, 0, 0); verticalVelocity = 0; grounded = true; yaw = 0; pitch = 0; }
function tryMove(dx, dz) { const nx = P.x + dx; if (!blockedAt(nx, P.z, feet)) P.x = nx; const nz = P.z + dz; if (!blockedAt(P.x, nz, feet)) P.z = nz; }
function updateMovement(dt) {
  const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const wish = new THREE.Vector3();
  if (keys.KeyW) wish.add(forward); if (keys.KeyS) wish.sub(forward); if (keys.KeyD) wish.add(right); if (keys.KeyA) wish.sub(right);
  if (wish.lengthSq() > 0) wish.normalize();
  const walk = keys.ShiftLeft || keys.ShiftRight, sprint = false;
  const wantCrouch = keys.ControlLeft || keys.ControlRight || keys.KeyC;
  crouching = wantCrouch || (crouching && ceilingAt(P.x, P.z, feet) < feet + 1.82);
  eyeH = THREE.MathUtils.damp(eyeH, crouching ? 1.12 : 1.7, 12, dt);
  const targetSpeed = 5.6 * W().speed * (crouching ? .45 : walk ? .48 : 1);
  const target = wish.multiplyScalar(targetSpeed), accel = grounded ? 18 : 7;
  horizontalVelocity.x = THREE.MathUtils.damp(horizontalVelocity.x, target.x, accel, dt);
  horizontalVelocity.z = THREE.MathUtils.damp(horizontalVelocity.z, target.z, accel, dt);
  tryMove(horizontalVelocity.x * dt, horizontalVelocity.z * dt);
  // vertical: gravity, stairs, platforms, ceilings
  const prevFeet = feet; verticalVelocity -= 20 * dt; feet += verticalVelocity * dt;
  if (verticalVelocity > 0) { const ceil = ceilingAt(P.x, P.z, prevFeet); if (feet + eyeH + .1 > ceil) { feet = ceil - eyeH - .1; verticalVelocity = 0; } }
  const g = groundAt(P.x, P.z, Math.max(prevFeet, feet));
  if (feet <= g) {
    if (!grounded && verticalVelocity < -3) { landDip = Math.min(.22, -verticalVelocity * .022); SFX.playLand(-verticalVelocity); }
    if (g > prevFeet + .02 && grounded) stepSmooth -= (g - prevFeet); // smooth stair steps
    feet = g; verticalVelocity = 0; grounded = true;
  } else if (grounded && feet > g && feet - g < .35 && verticalVelocity <= 0) { stepSmooth += feet - g; feet = g; verticalVelocity = 0; } // walking down steps
  else grounded = false;
  stepSmooth = THREE.MathUtils.damp(stepSmooth, 0, 14, dt);
  P.y = feet + eyeH;
  const speed = Math.hypot(horizontalVelocity.x, horizontalVelocity.z);
  bobAmp = THREE.MathUtils.damp(bobAmp, grounded ? Math.min(1, speed / 5.4) * .036 : 0, 10, dt);
  stride += speed * dt / .8 * Math.PI;
  const step = Math.floor(stride / Math.PI); if (grounded && speed > 3.2 && !walk && !crouching && step !== lastStep) { SFX.playStep(false); if (started) soldiers?.hear(P, 13); } lastStep = step;
  landDip = THREE.MathUtils.damp(landDip, 0, 7, dt);
  roll = THREE.MathUtils.damp(roll, -horizontalVelocity.dot(right) * .0045, 8, dt);
}

// ---------- shooting ----------
const ray = new THREE.Raycaster();
function aimDir(spread = 0, dy = 0, dp = 0) { const d = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(pitch + dp, yaw + dy, 0, 'YXZ')); d.x += (Math.random() - .5) * spread; d.y += (Math.random() - .5) * spread; d.z += (Math.random() - .5) * spread; return d.normalize(); }
function addScore(n) { score += n; hud(); }
function checkWave() {
  if (!soldiers || soldiers.list.length || ended || phase === 'buy') return;
  if (mode === 'practice') { setTimeout(() => { if (started && mode === 'practice' && !soldiers.list.length) spawnWave(); }, 2000); return; }
  if (wave >= MAX_WAVES) { setTimeout(() => endGame(true), 900); return; }
  const bonus = 1000 + wave * 150; credits += bonus; wave++; say('WAVE CLEARED  +¤' + bonus, 2200); setTimeout(() => { if (started && !ended) beginBuyPhase(); }, 1800); hud();
}
let hitT = 0; function showHit(head) { hitT = .12; $('hitmark').className = head ? 'head' : ''; }
const PEN = { wood: 1.4, glass: 3, metal: .3, sand: .5, plaster: .25 }; // max thickness (m) a power-1 bullet passes
let shotIndex = 0, lastShotAt = 0, patYaw = 0, patPitch = 0;
function falloff(w, d) { const [a, b, m] = w.falloff; return d <= a ? 1 : d >= b ? m : 1 - (1 - m) * (d - a) / (b - a); }
function hitScan(dmg, range, spread, tracerOn = true) {
  const w = W();
  const dir = aimDir(spread, patYaw, patPitch); let o = P.clone(), remaining = range, mult = 1, travelled = 0, end = null;
  for (let pass = 0; pass < 3 && remaining > 0; pass++) {
    const wh = rayWorld(o, dir, remaining);
    let eh = null; if (soldiers) { ray.set(o, dir); ray.far = wh ? wh.t : remaining; eh = ray.intersectObjects(soldiers.hitMeshes(), false)[0]; }
    if (eh && eh.object.userData.enemy && !eh.object.userData.enemy.dead) {
      const e = eh.object.userData.enemy, part = eh.object.userData.part, head = part === 'head';
      const dmgTotal = dmg * mult * falloff(w, travelled + eh.distance) * (head ? w.headMult : part === 'leg' ? w.legMult : 1);
      puff(eh.point, 0x7a1e1a, .35, .35, .1); SFX.playHit(); showHit(head); end = eh.point; shotHit = true;
      if (soldiers.damage(e, dmgTotal, dir)) onKill(e, head, w.id);
      break;
    }
    if (!wh) { end = o.clone().addScaledVector(dir, Math.min(remaining, 60)); break; }
    impact(wh.point, wh.normal, wh.mat); end = wh.point;
    const thick = wh.exit - wh.t, cap = (PEN[wh.mat] || 0) * w.pen;
    if (wh.mat === 'ground' || thick > cap || cap <= 0) break;
    mult *= .7 * (1 - thick / cap * .5);                                     // lose damage passing through
    const exitP = o.clone().addScaledVector(dir, wh.exit); impact(exitP, dir.clone(), wh.mat);
    travelled += wh.exit; remaining -= wh.exit + .02; o = exitP.addScaledVector(dir, .02);
  }
  if (tracerOn && !w.melee && end && Math.random() < (w.pellets ? .3 : .6)) { vm.muzzleWorld(_mz); _mz.applyMatrix4(camera.matrixWorld); tracer(_mz.clone(), end.clone()); }
}
let shotHit = false;
function onKill(e, head, weaponId) {
  stats.kills++; if (head) stats.hs++; addScore(head ? 150 : 100); SFX.playKill(head);
  if (mode !== 'practice') credits += 200 + (head ? 100 : 0);
  const now = performance.now(); streak = now - lastKillT < 4500 ? streak + 1 : 1; lastKillT = now;
  ui.killfeed('YOU', weaponId, e.name || 'HOSTILE', head, 'you');
  if (streak >= 2) ui.streak(streak); else if (head) ui.headshot(); else ui.notify('ELIMINATED');
  hud(); checkWave();
}
let mouseDown = false, ads = 0, adsHeld = false;
function currentSpread(w) {
  const speed = Math.hypot(horizontalVelocity.x, horizontalVelocity.z), moving = Math.min(1, speed / 5.4);
  if (w.scope) return ads > .9 ? w.spread + w.moveSpread * moving : w.hipSpread + w.moveSpread * moving;
  const first = shotIndex === 0 ? .5 : 1;                                     // first-shot accuracy
  return (w.spread * first + w.moveSpread * moving + (grounded ? 0 : .08)) * (crouching ? .7 : 1) * (1 - ads * .55);
}
const _mz = new THREE.Vector3();
function fire() {
  if (!started || paused || vm.equipT < .85) return;
  const w = W(), now = performance.now(); if (now - lastShot < w.rate) return;
  if (vm.reload) { if (w.perShell && w.ammo > 0) vm.cancelReload(); else return; }
  if (!w.melee && w.ammo <= 0) { lastShot = now; SFX.playClick(2400); reload(); return; }
  lastShot = now;
  // recoil pattern: consecutive shots walk up and sideways; resets after a short pause
  if (now - lastShotAt > w.rate + 260) { shotIndex = 0; patYaw = 0; patPitch = 0; }
  const pat = PATTERNS[w.pattern] || PATTERNS.none, k = pat[Math.min(shotIndex, pat.length - 1)];
  if (shotIndex > 0) { patYaw += k[0]; patPitch += k[1]; }
  if (!w.melee) { w.ammo--; flashT = .045; recoil += w.kick; pitch = Math.min(1.2, pitch + k[1] * .4 + w.kick * .2); yaw -= k[0] * .4; }
  vm.fire(); SFX.playShot(w.sound); if (!w.melee) soldiers?.hear(P, w.sound === 'silenced' ? 12 : 45);
  shotHit = false;
  const spread = currentSpread(w);
  if (w.pellets) { for (let i = 0; i < w.pellets; i++) hitScan(w.damage, w.range, w.spread, i < 3); }
  else hitScan(w.damage, w.range, spread);
  if (!w.melee) { stats.shots++; if (shotHit) stats.hits++; }
  shotIndex++; lastShotAt = now; spreadKick = Math.min(1, spreadKick + .35);
  hud();
}
function reload() {
  const w = W(); if (vm.reload || w.melee || w.ammo >= w.mag || w.res <= 0) return;
  reloading = true; const inf = mode === 'practice';
  vm.startReload(() => { const n = Math.min(w.mag - w.ammo, w.res); w.ammo += n; if (!inf) w.res -= n; reloading = false; hud(); },
    () => { if (w.ammo < w.mag && w.res > 0) { w.ammo++; if (!inf) w.res--; hud(); } const more = w.ammo < w.mag && w.res > 0; if (!more) reloading = false; return more; });
}
function heal() { if (heals <= 0 || hp >= 100) return; heals--; hp = Math.min(100, hp + 45); say('HEALING +45'); hud(); }
function hurt(v, by) {
  if (!started || ended) return;
  const absorbed = Math.min(armor, v * .66); armor -= absorbed; hp = Math.max(0, hp - (v - absorbed));
  $('damage').style.background = 'radial-gradient(circle, rgba(255,0,0,0) 40%, rgba(170,0,0,.45))'; setTimeout(() => $('damage').style.background = 'rgba(255,0,0,0)', 120);
  if (by) { const dx = by.holder.position.x - P.x, dz = by.holder.position.z - P.z, f = { x: -Math.sin(yaw), z: -Math.cos(yaw) }, r = { x: Math.cos(yaw), z: -Math.sin(yaw) }; ui.damageDir(Math.atan2(dx * r.x + dz * r.z, dx * f.x + dz * f.z)); }
  if (hp <= 0) {
    stats.deaths++; ui.killfeed(by?.name || 'HOSTILE', 'viper', 'YOU', false, 'died'); if (by) by.kills = (by.kills || 0) + 1;
    if (mode === 'practice') { hp = 100; armor = 0; resetPlayer(); say('RESPAWNED'); } else { endGame(false); }
  }
  hud();
}

// ---------- enemies ----------
function enemyBlocked(x, z, r) { if (outOfBounds(x, z, r)) return true; for (const c of colliders) if (overlaps(c, x, z, r) && c.y0 < 1.7 && c.h > .25) return true; return false; }
function enemyMove(e, dx, dz) {
  const p = e.holder.position, r = .4; let moved = false;
  const free = (x, z) => { if (enemyBlocked(x, z, r)) return false; if ((x - P.x) ** 2 + (z - P.z) ** 2 < 1.1 && feet < 1) return false; for (const o of soldiers.list) { if (o !== e && (x - o.holder.position.x) ** 2 + (z - o.holder.position.z) ** 2 < .75) return false; } return true; };
  if (free(p.x + dx, p.z)) { p.x += dx; moved = moved || Math.abs(dx) > 1e-5; }
  if (free(p.x, p.z + dz)) { p.z += dz; moved = moved || Math.abs(dz) > 1e-5; }
  return moved;
}
function steer(e, target) {
  const p = e.holder.position, now = performance.now();
  const key = Math.round(target.x) + ',' + Math.round(target.z);
  if (!e.path || now - e.pathT > 1200 || e.pathKey !== key) { e.path = nav ? nav.path(p.x, p.z, target.x, target.z) : null; e.pathT = now; e.pathKey = key; }
  while (e.path && e.path.length && Math.hypot(e.path[0].x - p.x, e.path[0].z - p.z) < .6) e.path.shift();
  const wp = e.path && e.path.length ? e.path[0] : target;
  const dx = wp.x - p.x, dz = wp.z - p.z, d = Math.hypot(dx, dz) || 1; return { x: dx / d, z: dz / d };
}
const enemyCtx = {
  player: P, dt: 0, now: 0, get difficulty() { return settings.difficulty; }, get playerSpeed() { return Math.hypot(horizontalVelocity.x, horizontalVelocity.z); }, get playerCrouch() { return crouching; },
  patrolPoints: (e) => { const h = e.holder.position, pts = [h.clone()]; for (let k = 0; k < 6 && pts.length < 3; k++) { const a = Math.random() * 6.28, r = 5 + Math.random() * 7, x = h.x + Math.cos(a) * r, z = h.z + Math.sin(a) * r; if (x > BOUNDS.minX + 1 && x < BOUNDS.maxX - 1 && z > BOUNDS.minZ + 1 && z < BOUNDS.maxZ - 1 && !enemyBlocked(x, z, .45)) pts.push(new THREE.Vector3(x, 0, z)); } return pts; },
  losClear: (a, b) => !segBlocked(a, b), move: enemyMove, steer,
  findCover: (e) => {
    const p = e.holder.position; let best = null, bd = 14;
    for (const c of colliders) {
      if (c.h < 1.3 || c.y0 > .5 || c.maxX - c.minX > 30 || c.maxZ - c.minZ > 30) continue;
      const cx = (c.minX + c.maxX) / 2, cz = (c.minZ + c.maxZ) / 2, hx = (c.maxX - c.minX) / 2 + .9, hz = (c.maxZ - c.minZ) / 2 + .9;
      for (let k = 0; k < 12; k++) {
        const a = k / 12 * Math.PI * 2, x = cx + Math.cos(a) * hx, z = cz + Math.sin(a) * hz;
        if (enemyBlocked(x, z, .45)) continue;
        const d = Math.hypot(x - p.x, z - p.z); if (d > bd) continue;
        if (segBlocked(new THREE.Vector3(x, 1.45, z), P)) { best = new THREE.Vector3(x, 0, z); bd = d; }
      }
    }
    return best;
  },
  passive: false,
  onShoot: (e, hit, dist) => {
    SFX.playEnemyShot(dist); pings.push({ x: e.holder.position.x, z: e.holder.position.z, a: 1 });
    const from = new THREE.Vector3(); e.gun.userData.muzzle.getWorldPosition(from);
    const to = P.clone().add(new THREE.Vector3(0, -.2, 0));
    if (!hit) to.add(new THREE.Vector3((Math.random() - .5) * 2.4, (Math.random() - .3) * 1.4, (Math.random() - .5) * 2.4));
    tracer(from, from.clone().lerp(to, .85));
    if (hit) hurt(4 + Math.random() * 5, e);
  },
};
const CALLSIGNS = ['ROOK', 'KESTREL', 'MAKO', 'JACKAL', 'SABLE', 'ONYX', 'HUSK', 'DRIFT', 'GRIM', 'VANTA', 'EMBER', 'TALUS'];
function spawnWave() {
  if (!soldiers || !spawns) return; soldiers.clear(); squad = [];
  const n = mode === 'practice' ? 6 : Math.min(4 + wave, 10), pts = [...spawns.defend].sort(() => Math.random() - .5), names = [...CALLSIGNS].sort(() => Math.random() - .5);
  for (let i = 0; i < n; i++) { const [x, z] = pts[i % pts.length]; const e = soldiers.spawn(x + (Math.random() - .5), z + (Math.random() - .5)); e.path = null; e.hp = 100 * (DIFF[settings.difficulty] || DIFF.Normal).hp; e.name = names[i % names.length]; e.kills = 0; e.revealT = 0; squad.push(e); }
  hud();
}
function spawnBackdrop() { if (!soldiers || !spawns) return; soldiers.clear(); squad = []; for (const [x, z, r] of [[-2.6, 9.6, .5], [0.4, 11.4, -.3], [3.1, 9.2, -.9]]) { const e = soldiers.spawn(x, z); e.holder.rotation.y = r; } }

// ---------- input ----------
function lockPointer() { try { renderer.domElement.requestPointerLock?.(); } catch (_) { } }
function startGame(m, lo) {
  mode = m; ended = false; paused = false; started = true;
  for (const w of WEAPONS) Object.assign(inv[w.id], { ammo: w.mag, res: w.reserve });
  slots.primary = lo.primary; slots.secondary = lo.secondary; cur = 'primary'; clearPickups();
  hp = 100; armor = 0; heals = 3; score = 0; wave = 1; credits = mode === 'practice' ? 0 : 800; streak = 0;
  Object.assign(stats, { shots: 0, hits: 0, kills: 0, hs: 0, deaths: 0, t0: performance.now() });
  enemyCtx.passive = mode === 'practice';
  ui.closeAll(); ui.hideMenu(); resetPlayer(); rebuildWeapon();
  SFX.initAudio(); SFX.setVolume(settings.volume);
  if (mode === 'practice') { phase = 'live'; spawnWave(); say('PRACTICE RANGE'); } else beginBuyPhase();
  hud(); lockPointer();
}
function beginBuyPhase() { phase = 'buy'; phaseT = wave === 1 ? 15 : 12; soldiers?.clear(); squad = []; resetPlayer(); hud(); say(wave === 1 ? 'BUY PHASE · PRESS B' : 'WAVE ' + wave + ' INCOMING · BUY NOW', 2200); }
function startLive() { phase = 'live'; phaseT = 150; if (ui.buyOpen) closeBuy(); spawnWave(); say('WAVE ' + wave, 1400); hud(); }
function endGame(win) {
  ended = true; paused = true; mouseDown = false; adsHeld = false; if (ui.buyOpen) ui.closeBuy();
  try { document.exitPointerLock?.(); } catch (_) { }
  const secs = Math.round((performance.now() - stats.t0) / 1000), acc = stats.shots ? Math.round(stats.hits / stats.shots * 100) : 0;
  ui.end(win, { sub: win ? `All ${MAX_WAVES} waves cleared on ${settings.difficulty || 'Normal'}` : `Fell on wave ${wave} of ${MAX_WAVES}`,
    stats: [['Kills', stats.kills], ['Headshots', stats.hs], ['Accuracy', acc + '%'], ['Waves cleared', win ? MAX_WAVES : wave - 1], ['Time', Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0')], ['Score', score]] },
    { onAgain: () => startGame(mode, { primary: settings.primary || 'talon', secondary: settings.secondary || 'viper' }), onMenu: toMenu });
}
function toMenu() { started = false; ended = false; paused = false; ui.closeAll(); ui.showMenu(); clearPickups(); spawnBackdrop(); try { document.exitPointerLock?.(); } catch (_) { } }
function openSettings() { ui.pause(false, {}); panel.show(); }
function showPause() { paused = true; mouseDown = false; adsHeld = false; ui.pause(true, { onResume: resume, onSettings: openSettings, onQuit: toMenu }); }
function resume() { ui.pause(false, {}); panel.hide(); paused = false; lockPointer(); }

// ---------- buying, dropping and picking up ----------
function buy(id) {
  const a = ARMOR.find(a => a.id === id), price = mode === 'practice' ? 0 : a ? a.price : SHOP[id].price;
  if (!canBuy() || credits < price) { SFX.playClick(900); return false; }
  if (a) { if (armor >= a.value) return false; armor = a.value; }
  else {
    const def = WEAPONS.find(w => w.id === id); const owned = slots[def.slot] === id;
    if (owned && inv[id].ammo === def.mag && inv[id].res === def.reserve) return false;
    removePickup(id); slots[def.slot] = id; Object.assign(inv[id], { ammo: def.mag, res: def.reserve }); cur = def.slot; rebuildWeapon();
  }
  credits -= price; SFX.playSwitch(); hud(); return true;
}
function openBuy() { if (!canBuy()) { if (started && !ended) say('BUYING ONLY DURING THE BUY PHASE', 1200); return; } buying = true; try { document.exitPointerLock?.(); } catch (_) { } ui.openBuy(() => ({ credits, free: mode === 'practice', owned: [slots.primary, slots.secondary, armor >= 50 ? 'heavy' : armor >= 25 ? 'light' : null].filter(Boolean) })); }
function closeBuy() { ui.closeBuy(); buying = false; if (started && !ended && !paused) lockPointer(); }
const pickups = [];
function clearPickups() { for (const p of pickups) scene.remove(p.m); pickups.length = 0; }
function removePickup(id) { for (let i = pickups.length - 1; i >= 0; i--) if (pickups[i].id === id) { scene.remove(pickups[i].m); pickups.splice(i, 1); } }
function dropWeapon() {
  if (cur === 'melee' || !slots[cur]) return;
  const id = slots[cur], m = buildWeaponModel(id); m.scale.setScalar(1.25);
  const f = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
  m.position.set(P.x + f.x * 1.2, feet + .06, P.z + f.z * 1.2); m.rotation.set(0, yaw + Math.PI / 2, Math.PI / 2); m.traverse(o => { if (o.isMesh) o.castShadow = true; });
  scene.add(m); pickups.push({ id, m }); slots[cur] = null;
  cur = slots.primary ? 'primary' : slots.secondary ? 'secondary' : 'melee'; rebuildWeapon(); hud(); SFX.playSwitch();
}
function nearestPickup() { let best = null, bd = 2.3; for (const p of pickups) { const d = Math.hypot(p.m.position.x - P.x, p.m.position.z - P.z); if (d < bd && Math.abs(p.m.position.y - feet) < 1.2) { best = p; bd = d; } } return best; }
function pickUp() {
  const p = nearestPickup(); if (!p) return;
  const def = WEAPONS.find(w => w.id === p.id), slot = def.slot;
  scene.remove(p.m); pickups.splice(pickups.indexOf(p), 1);
  if (slots[slot]) { cur = slot; dropWeapon(); }
  slots[slot] = p.id; cur = slot; rebuildWeapon(); hud();
}
function selectSlot(k) { if (slots[k] && k !== cur) { cur = k; rebuildWeapon(); hud(); } }
let buying = false, sbOpen = false;
function scoreboardData() {
  const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '—';
  const rows = [{ name: 'YOU', role: 'Operator', k: stats.kills, d: stats.deaths, hs: pct(stats.hs, stats.kills), acc: pct(stats.hits, stats.shots), status: mode === 'practice' ? '' : '¤ ' + credits, cls: 'me' }, { cls: 'sep', name: '' }];
  for (const e of squad) rows.push({ name: e.name, role: e.role, k: e.kills || 0, d: e.dead ? 1 : 0, hs: '—', acc: '—', status: e.dead ? 'DOWN' : 'ACTIVE', cls: 'foe' + (e.dead ? ' dead' : '') });
  return { title: mode === 'practice' ? 'PRACTICE RANGE' : 'WAVE ASSAULT', sub: (mode === 'practice' ? '' : 'WAVE ' + wave + ' / ' + MAX_WAVES + ' · ') + (settings.difficulty || 'Normal').toUpperCase() + ' BOTS', rows };
}
renderer.domElement.addEventListener('click', () => { if (started && !locked && !paused && !ended) lockPointer(); });
let paused = false, spreadKick = 0;
const panel = buildSettingsPanel(app, settings, { presets: ORDER, onChange: (st) => { if (st.gfx !== gfx) { gfx = st.gfx; post.apply(gfx); if (gfx !== 'Low' && !dust && colliders.length) addDust(); if (dust) dust.visible = gfx !== 'Low'; } SFX.setVolume?.(st.volume); $('fps').style.display = st.fps ? 'block' : 'none'; }, onResume: () => { panel.hide(); if (started && !ended) showPause(); } });
document.getElementById('s-resume').textContent = 'BACK';
$('fps').style.display = settings.fps ? 'block' : 'none';
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === renderer.domElement; if (!locked && started && !ended && !buying && !QA.has('autostart')) showPause(); else if (locked) { ui.pause(false, {}); panel.hide(); paused = false; } });
document.addEventListener('mousemove', e => { if (!started || !locked || paused) return; const sens = .0016 * settings.sens * (ads > .5 ? (W().scope ? .35 : .8) : 1); yaw -= e.movementX * sens; pitch -= e.movementY * sens; pitch = Math.max(-1.2, Math.min(1.2, pitch)); swayX += e.movementX * .00012; swayY += e.movementY * .00012; });
document.addEventListener('mousedown', e => { if (!started || paused || buying) return; if (e.button === 0) { mouseDown = true; fire(); } if (e.button === 2) adsHeld = true; });
document.addEventListener('mouseup', e => { if (e.button === 0) mouseDown = false; if (e.button === 2) adsHeld = false; });
document.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'Tab') { e.preventDefault(); if (started && !ended && !sbOpen) { sbOpen = true; ui.scoreboard(true, scoreboardData()); } return; }
  if (!started || ended) return;
  if (e.code === 'Escape') { if (buying) closeBuy(); else if (panel.open) { panel.hide(); showPause(); } else if (paused) resume(); return; }
  if (e.code === 'KeyB') { if (buying) closeBuy(); else openBuy(); return; }
  if (paused || buying) return;
  if (e.code === 'ControlLeft' || e.code === 'ControlRight') e.preventDefault();
  if (e.code === 'Space' && started && grounded) { verticalVelocity = 7.2; grounded = false; e.preventDefault(); }
  if (e.code === 'KeyR') reload(); if (e.code === 'KeyH') heal();
  if (e.code === 'KeyG') dropWeapon();
  if (e.code === 'KeyF') pickUp();
  if (e.code === 'Digit1') selectSlot('primary'); if (e.code === 'Digit2') selectSlot('secondary'); if (e.code === 'Digit3') selectSlot('melee');
  if (e.code === 'KeyV') vm.inspect();
});
document.addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'Tab') { sbOpen = false; ui.scoreboard(false); } });
document.addEventListener('wheel', e => { if (!started || paused || buying || ended) return; const order = SLOT_KEYS.map(s => s[0]).filter(k => slots[k]); const i = order.indexOf(cur); selectSlot(order[(i + (e.deltaY > 0 ? 1 : -1) + order.length) % order.length]); }, { passive: true });

// QA hooks for automated screenshots (?cam=x,y,z,yawDeg,pitchDeg)
window.__ahmadx = { keys, ui, showSettings() { panel.show(); }, openBuy, skipBuy() { if (phase === 'buy') startLive(); }, scoreboard() { ui.scoreboard(true, scoreboardData()); }, end(w) { endGame(w); }, kill(i = 0) { const e = soldiers.list[i]; if (e && soldiers.damage(e, 999, new THREE.Vector3(0, 0, -1))) onKill(e, true, W().id); }, hurt(v) { hurt(v, soldiers.list[0]); }, drop: () => dropWeapon(), get state() { return { feet, eyeH, crouching, ads, shotIndex }; }, get pos() { return [P.x, P.y, P.z]; }, setView(x, y, z, yd, pd) { P.set(x, y, z); feet = y - eyeHeight; yaw = THREE.MathUtils.degToRad(yd); pitch = THREE.MathUtils.degToRad(pd); }, get soldiers() { return soldiers; } };

// ---------- loop ----------
const tmp = new THREE.Vector3();
let prev = performance.now(), idleT = 0;
camera.position.set(0, 16, 46); camera.lookAt(0, 2, 0);
function loop(t) {
  requestAnimationFrame(loop);
  const dt = Math.min(.033, (t - prev) / 1000); prev = t;
  env.update(dt, t, camera);
  if (started && !paused) {
    updateMovement(dt);
    recoil = THREE.MathUtils.damp(recoil, 0, 10, dt); shake = THREE.MathUtils.damp(shake, 0, 4, dt);
    const bobY = -Math.abs(Math.sin(stride)) * bobAmp + bobAmp * .5, bobX = Math.cos(stride) * bobAmp * .5, sh = shake * .06;
    camera.rotation.set(pitch + recoil * .6 + (Math.random() - .5) * sh, yaw, roll + bobX * .15, 'YXZ');
    const sx = bobX + (Math.random() - .5) * sh;
    camera.position.set(P.x + Math.cos(yaw) * sx, P.y + bobY - landDip + stepSmooth, P.z - Math.sin(yaw) * sx);
    swayX = THREE.MathUtils.damp(swayX, 0, 6, dt); swayY = THREE.MathUtils.damp(swayY, 0, 6, dt);
    const wcur = W();
    ads = THREE.MathUtils.damp(ads, adsHeld && !vm.reload && !wcur.melee ? 1 : 0, wcur.scope ? 16 : 12, dt);
    const vBase = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(settings.fov) / 2) / camera.aspect);
    const zoom = THREE.MathUtils.lerp(1, wcur.scope ? 4.2 : 1.3, ads);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(vBase / 2) / zoom)); camera.updateProjectionMatrix();
    const scoped = wcur.scope && ads > .85; $('scope').style.display = scoped ? 'block' : 'none'; fpRig.visible = !scoped;
    spreadKick = THREE.MathUtils.damp(spreadKick, 0, 6, dt);
    if (performance.now() - lastShotAt > wcur.rate + 260) { patYaw = THREE.MathUtils.damp(patYaw, 0, 8, dt); patPitch = THREE.MathUtils.damp(patPitch, 0, 8, dt); }
    const openPx = (currentSpread(wcur) * 260 + spreadKick * 10) * (wcur.melee ? 0 : 1);
    drawCrosshair($('cross'), settings.cross, openPx); $('cross').style.opacity = wcur.scope ? 1 - ads : 1 - ads * .85;
    updateMatch(dt); updateMinimap(dt);
    if (mouseDown && wcur.auto) fire();
    vm.update({ dt, speed: Math.hypot(horizontalVelocity.x, horizontalVelocity.z), sprint: false, grounded, swayX, swayY, bob: { x: bobX, y: bobY }, landDip, roll, ads });
    if (soldiers && !QA.has('freeze')) { enemyCtx.dt = dt; enemyCtx.now = t; soldiers.update(enemyCtx); }
    if (playerBody) playerBody.update(P.x, P.z, yaw, Math.hypot(horizontalVelocity.x, horizontalVelocity.z), dt), playerBody.model.position.y = feet;
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i]; const step = r.v.clone().multiplyScalar(dt), dir = r.v.clone().normalize();
      const wh = rayWorld(r.m.position, dir, step.length() + .2);
      let hitEnemy = false; if (soldiers) { ray.set(r.m.position, dir); ray.far = step.length() + .2; hitEnemy = ray.intersectObjects(soldiers.hitMeshes(), false).length > 0; }
      r.m.position.add(step); r.life -= dt; r.trailT -= dt;
      if (r.trailT <= 0) { puff(r.m.position.clone(), 0xb9b2a8, .7, .7, .3); r.trailT = .03; }
      if (wh || hitEnemy || r.life <= 0) {
        const at = wh ? wh.point : r.m.position; explosion(at);
        if (soldiers) for (const e of [...soldiers.list]) { const d = e.holder.position.distanceTo(at); if (d < 6) { if (soldiers.damage(e, Math.max(30, 175 * (1 - d / 6)), e.holder.position.clone().sub(at).normalize())) addScore(100); } }
        if (P.distanceTo(at) < 4) hurt(18 * (1 - P.distanceTo(at) / 4));
        scene.remove(r.m); rockets.splice(i, 1); checkWave();
      }
    }
  } else if (started) { // paused or end screen: keep the scene alive behind the overlay
    if (soldiers) for (const e of soldiers.list) e.mixer.update(dt * .3);
  } else { // menu backdrop: slow flyover of the harbour
    idleT += dt; const a = Math.sin(idleT * .05) * .25;
    camera.position.set(4.5 + Math.sin(a) * 6, 1.9, 17.5 + Math.cos(a) * 1.5); camera.lookAt(-1.5, 1.35, 9.5);
    if (soldiers) for (const e of soldiers.list) e.mixer.update(dt);
  }
  if (flashT > 0) { flashT -= dt; muzzleFlash.material.opacity = 1; muzzleFlash.material.rotation = Math.random() * 6; muzzleFlash.getWorldPosition(muzzleLight.position); muzzleLight.position.applyMatrix4(camera.matrixWorld); muzzleLight.intensity = 18; }
  else { muzzleFlash.material.opacity = 0; muzzleLight.intensity = 0; }
  boomLight.intensity = THREE.MathUtils.damp(boomLight.intensity, 0, 6, dt);
  if (dust && dust.visible) { const pa = dust.geometry.attributes.position; for (let i = 0; i < pa.count; i++) { pa.setY(i, pa.getY(i) + Math.sin(t * .0004 + i) * dt * .05); pa.setX(i, pa.getX(i) + dt * .08); if (pa.getX(i) > 38) pa.setX(i, -42); } pa.needsUpdate = true; }
  for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i]; f.life -= dt; const k = 1 - f.life / f.max; f.s.scale.setScalar(f.size * (.4 + k * .9)); f.s.position.y += f.rise * dt; f.s.material.opacity = .8 * (1 - k); if (f.life <= 0) { scene.remove(f.s); f.s.material.dispose(); fx.splice(i, 1); } }
  for (let i = tracers.length - 1; i >= 0; i--) { const tr = tracers[i]; tr.life -= dt; if (tr.life <= 0) { scene.remove(tr.l); tr.l.geometry.dispose(); tracers.splice(i, 1); } }
  if (hitT > 0) { hitT -= dt; $('hitmark').style.opacity = 1; } else $('hitmark').style.opacity = 0;
  camera.updateMatrixWorld(); if (!started) fpRig.visible = false;
  post.render(dt, fpScene, fpCamera);
  if (settings.fps) { fpsN++; if (t - fpsT > 500) { $('fps').textContent = Math.round(fpsN * 1000 / (t - fpsT)) + ' FPS'; fpsN = 0; fpsT = t; } }
}
let fpsN = 0, fpsT = 0;
let lastSec = -1, losT = 0;
function updateMatch(dt) {
  if (mode !== 'practice') {
    phaseT -= dt;
    if (phase === 'buy' && phaseT <= 0) startLive();
    else if (phase === 'live' && phaseT <= 0) { phase = 'push'; say('HOSTILES ARE PUSHING', 1800); for (const e of soldiers.list) { e.lastSeen = P.clone(); e.lastSeenT = performance.now(); if (e.state === 'patrol' || e.state === 'investigate' || e.state === 'hide') e.state = 'engage'; } }
    const sec = Math.ceil(Math.max(0, phaseT));
    if (sec !== lastSec) { lastSec = sec; ui.timer(phase === 'push' ? 0 : phaseT, phase === 'buy' ? 'BUY PHASE' : phase === 'push' ? 'PUSH' : 'LIVE', phase !== 'buy' && phaseT < 20); if (phase === 'buy') hud(); }
  } else if (lastSec !== -2) { lastSec = -2; ui.timer(null, 'PRACTICE'); }
  const p = nearestPickup(); ui.pickup(p ? `<kbd>F</kbd> Pick up ${WEAPONS.find(w => w.id === p.id).name}` : '');
}
const pings = [];
function updateMinimap(dt) {
  if (!minimap || !soldiers) return;
  losT -= dt; const check = losT <= 0; if (check) losT = .2;
  const dots = [];
  for (const e of soldiers.list) {
    if (check) { const head = e.holder.position.clone(); head.y = 1.5; if (P.distanceTo(head) < 60 && !segBlocked(P, head)) e.revealT = Math.max(e.revealT || 0, .6); }
    if ((e.revealT || 0) > 0) { e.revealT -= dt; dots.push({ x: e.holder.position.x, z: e.holder.position.z, a: Math.min(1, e.revealT * 2) }); }
  }
  for (let i = pings.length - 1; i >= 0; i--) { pings[i].a -= dt * .8; if (pings[i].a <= 0) pings.splice(i, 1); }
  const nr = minimap.draw(P.x, P.z, yaw, dots, pings);
  const n = document.querySelector('.mini-n'); if (n) { n.style.left = (110 + Math.sin(-nr) * 100) + 'px'; n.style.top = (104 - Math.cos(-nr) * 100) + 'px'; n.style.transform = 'translate(-50%,0)'; }
}
requestAnimationFrame(loop);
addEventListener('resize', () => { camera.aspect = fpCamera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); fpCamera.updateProjectionMatrix(); post.resize(); });

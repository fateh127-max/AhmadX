// AhmadX — entry point. Phase 1: Solenne Bay map, sky/sea lighting, quality presets.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import './style-fixed.css';
import './v5/style-v5.css';
import './v5/ui.css';
import { UI, Minimap } from './v5/ui.js';
import { setMaxAnisotropy } from './v5/textures.js';
import { buildMap, MAPS } from './v5/map.js';
import { setupEnvironment } from './v5/env.js';
import { Post, ORDER } from './v5/post.js';
import { NavGrid } from './v5/nav.js';
import { Vehicles } from './v5/vehicles.js';
import { SoldierSystem, DIFF } from './v5/soldiers.js';
const BOUNDS = { minX: -43.6, maxX: 39.6, minZ: -39.6, maxZ: 37.6 };
import { ViewModel, weaponIcons, buildWeaponModel } from './v5/viewmodel.js';
import { freshLoadout, PATTERNS, WEAPONS, SHOP, ARMOR } from './v5/weapondefs.js';
import { loadSettings, saveSettings, buildSettingsPanel, drawCrosshair } from './v5/settings.js';
import * as SFX from './v5/audio.js';
import { AbilitySystem, ABILITY_SVG, AGENTS, ABILITIES } from './v5/abilities.js';
import { IS_TOUCH, setupTouch } from './v5/touch.js';

const app = document.getElementById('app');
app.innerHTML = `<div id="hud"><div id="cross" class="xhair"></div><div id="scope"><div class="dot"></div></div><div id="fps"></div><div id="hitmark"></div><div id="damage"></div></div>`;
const $ = id => document.getElementById(id);
const QA = new URLSearchParams(location.search);
const SIM = Math.min(6, +QA.get('sim') || 1), NORENDER = QA.has('norender'); // QA only: faster simulation / logic-only runs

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
const settings = loadSettings();
const MAP_ID = MAPS.some(m => m.id === QA.get('map')) ? QA.get('map') : MAPS.some(m => m.id === settings.map) ? settings.map : 'solenne';
const env = setupEnvironment(scene, renderer, { lowSpec, theme: MAP_ID === 'qasr' ? 'desert' : 'coast' });
SFX.setAmbienceTheme(MAP_ID === 'qasr' ? 'desert' : 'coast');
const post = new Post(renderer, scene, camera, env.sun);
if (MAP_ID === 'qasr') post.setGrade({ warmth: .045, saturation: 1.1, contrast: 1.07 });
let gfx = QA.get('gfx') || settings.gfx || (lowSpec ? 'Low' : 'High'); settings.gfx = gfx;
post.apply(gfx);

// ---------- interface (weapon icons are rendered from the real 3D models) ----------
const ICONS = weaponIcons(renderer, WEAPONS.map(w => w.id));
const svgIcon = svg => 'data:image/svg+xml;utf8,' + encodeURIComponent(svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" fill="white" color="white" '));
ICONS.fire = svgIcon(ABILITY_SVG.fire);
const ui = new UI(app, { icons: ICONS, settings, sfx: SFX, maps: MAPS, mapId: MAP_ID, onMap: id => { if (id === MAP_ID) return; settings.map = id; saveSettings(settings); const u = new URL(location.href); u.searchParams.delete('map'); location.replace(u); },
  onPlay: (mode, lo) => startGame(mode, lo), onOpenSettings: () => openSettings(), onLoadout: () => saveSettings(settings),
  onBuy: id => buy(id), onCloseBuy: () => closeBuy() });

// ---------- map (built after the menu paints: textures are generated in code) ----------
let colliders = [], bounds = null, spawns = null, nav = null, minimap = null, vehicles = null;
setTimeout(() => {
  const m = buildMap(scene, { lowSpec, map: MAP_ID });
  colliders = m.colliders; bounds = m.bounds; spawns = m.spawns; SITES = m.sites; HOLDS = m.holds;
  nav = new NavGrid(colliders, { ...bounds, cell: 1 }); buildGrid(); makeVehicles();
  if (gfx !== 'Low') addDust();
  minimap = new Minimap(document.getElementById('mini'), colliders, bounds, m.labels);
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
let touchMove = { x: 0, y: 0 }, touchCrouch = false, protectT = 0, playerTeam = 'atk', playerAlive = true, respawnT = 0, roster = [], me = null, teamScore = { blue: 0, red: 0 }, round = 1, roundWins = { blue: 0, red: 0 }, sideOf = { blue: 'atk', red: 'def' }, lossStreak = { blue: 0, red: 0 }, site = 'A', device = null, matchT = 0, deathPos = new THREE.Vector3(), killerRef = null, dashT = 0, flashK = 0, plantT = 0, roundElapsed = 0, abilities = null;
const FREE_BUY = () => mode === 'practice' || mode === 'dm' || mode === 'tdm';
const MAX_WAVES = 8, stats = { shots: 0, hits: 0, kills: 0, hs: 0, deaths: 0, t0: 0 };
const keys = {}, rockets = [];
const SLOT_KEYS = [['primary', '1'], ['secondary', '2'], ['melee', '3'], ['device', '4'], ['heavy', '5']];
function canBuy() { return started && !ended && playerAlive && (FREE_BUY() || phase === 'buy'); }
function hud() {
  if (!started) return;
  const L = {
    waves: ['WAVE', wave + '/' + MAX_WAVES, 'HOSTILES', null], practice: ['KILLS', stats.kills, 'HOSTILES', null],
    dm: ['YOUR KILLS', me ? me.kills : 0, 'LEADER', Math.max(0, ...roster.filter(r => !r.isPlayer).map(r => r.kills))],
    tdm: ['YOUR TEAM', teamScore.blue, 'ENEMY TEAM', teamScore.red],
    tactical: [(sideOf.blue === 'atk' ? 'ATTACK' : 'DEFEND'), roundWins.blue, (sideOf.red === 'atk' ? 'ATTACK' : 'DEFEND'), roundWins.red],
  }[mode];
  const foes = (soldiers ? soldiers.list.filter(e => e.team !== playerTeam).length : 0) + (vehicles && (mode === 'waves' || mode === 'practice') ? vehicles.alive : 0);
  ui.hud({ hp, armor, heals, credits: FREE_BUY() ? '∞' : credits, canBuy: canBuy(), weapon: W(), infinite: mode === 'practice',
    slots: SLOT_KEYS.filter(([k]) => (k !== 'device' || slots.device) && (k !== 'heavy' || slots.heavy)).map(([k, key]) => ({ key, id: slots[k], active: k === cur })),
    leftLabel: L[0], left: L[1], rightLabel: L[2], right: L[3] ?? foes,
    alive: foes, total: mode === 'dm' || mode === 'tdm' ? 0 : Math.max(foes, roster.filter(r => !r.isPlayer && r.team !== playerTeam).length),
    abilities: abilities ? abilities.state() : null });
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
// Object pools: smoke puffs and tracer lines are reused instead of created and thrown away
const puffPool = [], tracerPool = [];
function puff(pos, color, size = .35, life = .5, rise = .4) { const s = puffPool.pop() || new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false })); s.material.color.set(color); s.material.opacity = .8; s.position.copy(pos); s.scale.setScalar(size * .4); scene.add(s); fx.push({ s, life, max: life, size, rise }); }
function impact(point, normal, mat) {
  puff(point.clone().addScaledVector(normal, .05), IMPACT_COL[mat] || 0xc8b8a0, .5, .6);
  if (mat === 'metal') puff(point.clone().addScaledVector(normal, .03), 0xffc860, .15, .12, 0);
  const d = new THREE.Mesh(decalGeo, holeMat(mat)); d.position.copy(point).addScaledVector(normal, .01); d.lookAt(d.position.clone().add(normal)); d.rotateZ(Math.random() * 6.3); d.scale.setScalar(mat === 'glass' ? 1.8 : .8 + Math.random() * .4); scene.add(d); decals.push(d);
  while (decals.length > post.preset.decals) scene.remove(decals.shift());
}
const tracerMat = new THREE.LineBasicMaterial({ color: 0xffe3a0, transparent: true, opacity: .9 });
const streakGeo = new THREE.CylinderGeometry(.012, .012, 1, 5, 1, true).rotateX(Math.PI / 2), streakMat = new THREE.MeshBasicMaterial({ color: 0xffd890, transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false }), streaks = [], streakPool = [];
function tracerStreak(a, b) { const len = a.distanceTo(b); if (len < 2) return; const m = streakPool.pop() || new THREE.Mesh(streakGeo, streakMat); const sl = Math.min(len, 6 + Math.random() * 4); m.scale.set(1, 1, sl); m.position.copy(a); m.lookAt(b); scene.add(m); streaks.push({ m, a: a.clone(), d: b.clone().sub(a).normalize(), len, at: 0, sl }); }
function tracer(a, b) { tracerStreak(a, b); const l = tracerPool.pop() || new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), tracerMat); const pa = l.geometry.attributes.position; pa.setXYZ(0, a.x, a.y, a.z); pa.setXYZ(1, b.x, b.y, b.z); pa.needsUpdate = true; l.geometry.computeBoundingSphere(); l.frustumCulled = false; scene.add(l); tracers.push({ l, life: .05 }); }
const boomLight = new THREE.PointLight(0xffa040, 0, 26, 2); scene.add(boomLight);
let shake = 0;
const shockwaves = [], ringGeo = new THREE.RingGeometry(.8, 1, 40).rotateX(-Math.PI / 2);
const scorchTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const g = x.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, 'rgba(12,10,8,.95)'); g.addColorStop(.5, 'rgba(25,20,16,.6)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; for (let i = 0; i < 18; i++) { const a = i / 18 * 6.28; x.beginPath(); x.moveTo(64, 64); x.arc(64, 64, 40 + Math.random() * 24, a, a + .4); x.fill(); } return new THREE.CanvasTexture(c); })();
const scorches = [];
function explosion(pos, big = false) {
  boomLight.position.copy(pos).y += 1; boomLight.intensity = big ? 520 : 260;
  { const fb = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, color: 0xffc070 })); fb.position.copy(pos).y += .8; scene.add(fb); fx.push({ s: fb, life: .35, max: .35, size: big ? 16 : 9, rise: 1, fire: true }); }
  { const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xfff0d8, transparent: true, opacity: .5, depthWrite: false, side: THREE.DoubleSide })); ring.position.set(pos.x, Math.max(.06, pos.y - .4), pos.z); scene.add(ring); shockwaves.push({ m: ring, t: 0, max: .45, size: big ? 16 : 9 }); }
  if (pos.y < 1.8) { const sc = new THREE.Mesh(new THREE.PlaneGeometry(big ? 7 : 4.5, big ? 7 : 4.5), new THREE.MeshStandardMaterial({ map: scorchTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: 1 })); sc.rotation.set(-Math.PI / 2, 0, Math.random() * 6); sc.position.set(pos.x, .03, pos.z); scene.add(sc); scorches.push(sc); while (scorches.length > 10) scene.remove(scorches.shift()); }
  if (big) { for (let i = 0; i < 10; i++) puff(pos.clone().add(new THREE.Vector3((Math.random() - .5) * 4, Math.random() * 3, (Math.random() - .5) * 4)), i < 4 ? 0xffa040 : 0x3a332c, 5 + Math.random() * 4, 1.6 + Math.random(), 2); debris(pos, 14); }
  else debris(pos, 6);
  for (let i = 0; i < 7; i++) puff(pos.clone().add(new THREE.Vector3((Math.random() - .5) * 1.5, Math.random() * 1.2 + .3, (Math.random() - .5) * 1.5)), i < 3 ? 0xffb050 : 0x6b625a, 3 + Math.random() * 2, 1.1 + Math.random() * .6, 1.2);
  const dist = pos.distanceTo(P); shake = Math.max(shake, Math.max(0, 1 - dist / 25)); SFX.playExplosion(dist);
}

// ---------- rockets, blasts and debris ----------
const rocketGeo = new THREE.CylinderGeometry(.06, .06, .7, 10).rotateX(Math.PI / 2), rocketMat = new THREE.MeshStandardMaterial({ color: 0x55603f, roughness: .5, metalness: .4 });
const flameMat = new THREE.MeshBasicMaterial({ color: 0xffb050, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false });
function launchRocket(from, dir, speed, opt) {
  const m = new THREE.Group(); m.add(new THREE.Mesh(rocketGeo, rocketMat)); const fl = new THREE.Mesh(new THREE.SphereGeometry(.12, 8, 6), flameMat); fl.scale.set(1, 1, 2.4); fl.position.z = .45; m.add(fl);
  m.position.copy(from); m.lookAt(from.clone().sub(dir)); scene.add(m);
  rockets.push({ m, pos: from.clone(), dir: dir.clone().normalize(), speed, life: 4, trail: 0, ...opt });
  if (!opt.byPlayer) SFX.playRocketLaunch?.(from, from.distanceTo(P));
}
function clearRockets() { for (const sc of scorches) scene.remove(sc); scorches.length = 0; for (const r of rockets) scene.remove(r.m); rockets.length = 0; for (const d of debrisList) scene.remove(d.m); debrisList.length = 0; }
function blast(pos, radius, dmg, byPlayer, src) {
  explosion(pos, radius > 5); if (vehicles && byPlayer) vehicles.splash(pos, radius, dmg, true);
  if (soldiers) for (const e of [...soldiers.list]) {
    if (e.dead || (byPlayer && e.team === playerTeam && mode !== 'dm')) continue;
    const c = e.holder.position.clone().setY(1.1), d = c.distanceTo(pos); if (d > radius || segBlocked(pos.clone().setY(pos.y + .3), c)) continue;
    const k = 1 - d / radius; if (soldiers.damage(e, dmg * (.25 + .75 * k), c.clone().sub(pos).normalize()) && byPlayer) registerKill(me, e.entry, 'thunder', false);
  }
  const pd = P.distanceTo(pos); if (playerAlive && pd < radius && !segBlocked(pos.clone().setY(pos.y + .3), P)) { const k = 1 - pd / radius; hurt(dmg * (.25 + .75 * k) * (byPlayer ? .45 : 1), byPlayer ? null : src); shake = Math.max(shake, k); }
}
function updateRockets(dt) {
  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i], step = r.speed * dt; r.life -= dt; let hitP = null, hitV = null;
    const wh = rayWorld(r.pos, r.dir, step); let far = wh ? wh.t : step;
    if (r.byPlayer) {
      const vh = vehicles?.rayHit(r.pos, r.dir, far); if (vh) { far = vh.t; hitV = vh.v; hitP = vh.point; }
      if (soldiers && !hitV) { ray.set(r.pos, r.dir); ray.far = far; const eh = ray.intersectObjects(soldiers.hitMeshes(playerTeam), false)[0]; if (eh) { hitP = eh.point; const e = eh.object.userData.enemy; if (e && !e.dead && soldiers.damage(e, r.dmg, r.dir)) registerKill(me, e.entry, 'thunder', false); } }
    } else if (playerAlive) { const pd = P.clone().sub(r.pos).dot(r.dir); if (pd > 0 && pd < far && P.distanceTo(r.pos.clone().addScaledVector(r.dir, pd)) < .9) hitP = r.pos.clone().addScaledVector(r.dir, pd); }
    if (!hitP && wh) hitP = wh.point;
    if (hitP || r.life <= 0) {
      const at = hitP || r.pos; scene.remove(r.m); rockets.splice(i, 1);
      if (hitV) vehicles.damage(hitV, r.dmg * 2.2, true, 'rocket');
      blast(at, r.radius, r.byPlayer ? r.dmg * .7 : r.dmg, r.byPlayer, r.src); continue;
    }
    r.pos.addScaledVector(r.dir, step); r.m.position.copy(r.pos);
    r.trail += dt; if (r.trail > .025) { r.trail = 0; puff(r.pos.clone().addScaledVector(r.dir, -.5), 0xd8d2c8, .7, .9, .25); }
  }
  for (let i = debrisList.length - 1; i >= 0; i--) { const d = debrisList[i]; d.life -= dt; d.v.y -= 14 * dt; d.m.position.addScaledVector(d.v, dt); d.m.rotation.x += d.s * dt; d.m.rotation.z += d.s * .7 * dt; if (d.m.position.y < .05) { d.m.position.y = .05; d.v.multiplyScalar(.4); d.v.y = Math.abs(d.v.y) * .3; } if (d.life <= 0) { scene.remove(d.m); debrisList.splice(i, 1); } }
}
const debrisList = [], debrisGeo = new THREE.DodecahedronGeometry(.09, 0), debrisMat = new THREE.MeshStandardMaterial({ color: 0x3a342e, roughness: .9 });
function debris(pos, n) { if (post.preset.decals < 40) n = Math.ceil(n / 2); for (let i = 0; i < n; i++) { const m = new THREE.Mesh(debrisGeo, debrisMat); m.scale.setScalar(.5 + Math.random() * 1.5); m.position.copy(pos).add(new THREE.Vector3(0, .3, 0)); m.castShadow = true; scene.add(m); debrisList.push({ m, v: new THREE.Vector3((Math.random() - .5) * 12, 4 + Math.random() * 8, (Math.random() - .5) * 12), s: (Math.random() - .5) * 20, life: 1.6 + Math.random() }); } }

// ---------- vehicles ----------
const VEHICLE_WAVES = { 3: ['heli'], 5: ['tank'], 6: ['heli'], 7: ['tank'], 8: ['heli', 'tank'] };
function makeVehicles() {
  vehicles = new Vehicles({ scene, colliders, bounds, desert: MAP_ID === 'qasr', player: () => P, playerAlive: () => playerAlive && started && !ended,
    losClear: (a, b) => !segBlocked(a, b), rayWorld, impact, tracer: (a, b) => tracer(a, b), puff, sfx: SFX, explosion, launchRocket, blast,
    hurtPlayer: (v, src) => hurt(v, src), get tankSpawns() { return spawns ? spawns.defend.map(([x, z]) => ({ x, z })) : []; }, passive: () => mode === 'practice' || phase !== 'live',
    onDestroyed: (v, byPlayer) => {
      if (byPlayer) { addScore(v.kind === 'heli' ? 500 : 700); if (!FREE_BUY()) credits += v.kind === 'heli' ? 600 : 800; ui.killfeed('YOU', 'thunder', v.name, false, 'you'); ui.notify(v.kind === 'heli' ? 'HELICOPTER DOWN' : 'TANK DESTROYED'); SFX.announce(v.kind === 'heli' ? 'Helicopter down' : 'Tank destroyed', 'info'); }
      if (mode === 'practice') setTimeout(() => { if (started && mode === 'practice') { if (v.kind === 'heli') vehicles.spawnHeli(); else vehicles.spawnTank(BASE.def, BASE.atk); hud(); } }, 9000);
      setTimeout(() => { hud(); checkWave(); }, 2500);
    } });
}
function vehicleEntry(v) { v.entry = { name: v.kind === 'heli' ? 'HELICOPTER' : 'TANK', team: 'def', kills: 0, deaths: 0 }; return v; }
function spawnWaveVehicles() {
  const kinds = VEHICLE_WAVES[wave]; if (!kinds || !vehicles) return;
  for (const k of kinds) vehicleEntry(k === 'heli' ? vehicles.spawnHeli() : vehicles.spawnTank(BASE.def, BASE.atk));
  // hand the player a launcher for the fight
  Object.assign(inv.thunder, { ammo: 1, res: WEAPONS.find(w => w.id === 'thunder').reserve });
  if (slots.heavy !== 'thunder') { slots.heavy = 'thunder'; }
  setTimeout(() => { if (started && !ended) { say(kinds.length > 1 ? 'HELICOPTER AND TANK INBOUND · PRESS 5 FOR ROCKETS' : kinds[0] === 'heli' ? 'ATTACK HELICOPTER INBOUND · PRESS 5 FOR ROCKETS' : 'ENEMY TANK · PRESS 5 FOR ROCKETS', 3200); SFX.announce(kinds[0] === 'heli' ? 'Air support incoming' : 'Armour incoming', 'alert'); } }, 1600);
  hud();
}

// ---------- collision world (boxes with bottom y0 and top h) ----------
const STEP = .55, BODY = 1.8, eyeHeight = 1.7, playerRadius = .42;
function overlaps(c, x, z, r) { return x > c.minX - r && x < c.maxX + r && z > c.minZ - r && z < c.maxZ + r; }
function outOfBounds(x, z, r) { return !bounds || x < bounds.minX + r || x > bounds.maxX - r || z < bounds.minZ + r || z > bounds.maxZ - r; }
// Broad phase: colliders bucketed in a 4 m grid; rays walk the grid (DDA) instead of testing every box.
const CELL = 4; let grid = null, staticN = 0, gstamp = 1, gmark = null; const _near = [], _rayC = [];
function buildGrid() {
  staticN = colliders.length; gmark = new Uint32Array(staticN);
  const W = Math.ceil((BOUNDS.maxX - BOUNDS.minX) / CELL) + 1, H = Math.ceil((BOUNDS.maxZ - BOUNDS.minZ) / CELL) + 1, cells = Array.from({ length: W * H }, () => []);
  const cx = v => Math.max(0, Math.min(W - 1, Math.floor((v - BOUNDS.minX) / CELL))), cz = v => Math.max(0, Math.min(H - 1, Math.floor((v - BOUNDS.minZ) / CELL)));
  colliders.forEach((c, i) => { for (let z = cz(c.minZ); z <= cz(c.maxZ); z++) for (let x = cx(c.minX); x <= cx(c.maxX); x++) cells[z * W + x].push(i); });
  grid = { W, H, cells, cx, cz };
}
function near(x, z, r) {
  if (!grid) return colliders;
  _near.length = 0; gstamp++;
  for (let gz = grid.cz(z - r); gz <= grid.cz(z + r); gz++) for (let gx = grid.cx(x - r); gx <= grid.cx(x + r); gx++) for (const i of grid.cells[gz * grid.W + gx]) if (gmark[i] !== gstamp) { gmark[i] = gstamp; _near.push(colliders[i]); }
  for (let i = staticN; i < colliders.length; i++) _near.push(colliders[i]);
  return _near;
}
function rayCandidates(o, d, far) {
  if (!grid) return colliders;
  const out = _rayC; out.length = 0; gstamp++;
  const x = o.x - BOUNDS.minX, z = o.z - BOUNDS.minZ; let cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
  const ax = Math.abs(d.x), az = Math.abs(d.z), sx = d.x > 0 ? 1 : -1, sz = d.z > 0 ? 1 : -1;
  const tdx = ax > 1e-9 ? CELL / ax : Infinity, tdz = az > 1e-9 ? CELL / az : Infinity;
  let tmx = ax > 1e-9 ? (d.x > 0 ? (cx + 1) * CELL - x : x - cx * CELL) / ax : Infinity, tmz = az > 1e-9 ? (d.z > 0 ? (cz + 1) * CELL - z : z - cz * CELL) / az : Infinity;
  for (let it = 0, t = 0; it < 300 && t <= far; it++) {
    const qx = Math.max(0, Math.min(grid.W - 1, cx)), qz = Math.max(0, Math.min(grid.H - 1, cz)); // outside the map: buildings past the edge live in the edge cells
    for (const i of grid.cells[qz * grid.W + qx]) if (gmark[i] !== gstamp) { gmark[i] = gstamp; out.push(colliders[i]); }
    if (tmx < tmz) { t = tmx; tmx += tdx; cx += sx; } else { t = tmz; tmz += tdz; cz += sz; }
  }
  for (let i = staticN; i < colliders.length; i++) out.push(colliders[i]);
  return out;
}
function blockedAt(x, z, feet, r = playerRadius) { if (outOfBounds(x, z, r)) return true; if (feet < 2.4 && vehicles?.blocks(x, z, r)) return true; for (const c of near(x, z, r)) if (overlaps(c, x, z, r) && c.h > feet + STEP && c.y0 < feet + eyeH + .1) return true; return false; }
function groundAt(x, z, feet) { let g = 0; for (const c of near(x, z, .25)) if (overlaps(c, x, z, .25) && c.h <= feet + STEP && c.h > g) g = c.h; return g; }
function ceilingAt(x, z, feet) { let top = Infinity; for (const c of near(x, z, .25)) if (overlaps(c, x, z, .25) && c.y0 >= feet + 1.0 && c.y0 < top) top = c.y0; return top; }
// ray vs boxes and ground; returns { t, point, normal, mat } or null
const _rp = new THREE.Vector3();
function rayWorld(o, d, far) {
  let best = null, bestT = far;
  if (d.y < -1e-4) { const t = -o.y / d.y; if (t > 0 && t < far) { best = { t, exit: t, normal: new THREE.Vector3(0, 1, 0), mat: 'ground' }; bestT = t; } }
  const oo = [o.x, o.y, o.z], dd = [d.x, d.y, d.z];
  for (const c of (rayWorld.brute ? colliders : rayCandidates(o, d, far))) {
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
function surfaceAt(x, z, f) { if (f < .15) return 'stone'; for (const c of near(x, z, .1)) if (overlaps(c, x, z, .1) && Math.abs(c.h - f) < .06) return c.mat === 'metal' ? 'metal' : c.mat === 'wood' ? 'wood' : c.mat === 'sand' ? 'sand' : 'stone'; return 'stone'; }
function tryMove(dx, dz) { const nx = P.x + dx; if (!blockedAt(nx, P.z, feet)) P.x = nx; const nz = P.z + dz; if (!blockedAt(P.x, nz, feet)) P.z = nz; }
function updateMovement(dt) {
  const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const wish = new THREE.Vector3();
  if (keys.KeyW) wish.add(forward); if (keys.KeyS) wish.sub(forward); if (keys.KeyD) wish.add(right); if (keys.KeyA) wish.sub(right);
  const stickMag = Math.min(1, Math.hypot(touchMove.x, touchMove.y)); if (stickMag > .08) { wish.addScaledVector(forward, -touchMove.y / stickMag).addScaledVector(right, touchMove.x / stickMag); }
  if (wish.lengthSq() > 0) wish.normalize();
  const walk = keys.ShiftLeft || keys.ShiftRight || (stickMag > .08 && stickMag < .55), sprint = false;
  const wantCrouch = keys.ControlLeft || keys.ControlRight || keys.KeyC || touchCrouch;
  crouching = wantCrouch || (crouching && ceilingAt(P.x, P.z, feet) < feet + 1.82);
  eyeH = THREE.MathUtils.damp(eyeH, crouching ? 1.12 : 1.7, 12, dt);
  const targetSpeed = 5.6 * W().speed * (crouching ? .45 : walk ? .48 : 1);
  const target = wish.multiplyScalar(targetSpeed), accel = grounded ? 18 : 7;
  if (dashT > 0) dashT -= dt; else {
  horizontalVelocity.x = THREE.MathUtils.damp(horizontalVelocity.x, target.x, accel, dt);
  horizontalVelocity.z = THREE.MathUtils.damp(horizontalVelocity.z, target.z, accel, dt); }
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
  const step = Math.floor(stride / Math.PI); if (grounded && speed > 3.2 && !walk && !crouching && step !== lastStep) { SFX.playStep(surfaceAt(P.x, P.z, feet)); if (started) soldiers?.hear(P, 13, playerTeam); } lastStep = step;
  landDip = THREE.MathUtils.damp(landDip, 0, 7, dt);
  roll = THREE.MathUtils.damp(roll, -horizontalVelocity.dot(right) * .0045, 8, dt);
}

// ---------- shooting ----------
const ray = new THREE.Raycaster();
function aimDir(spread = 0, dy = 0, dp = 0) { const d = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(pitch + dp, yaw + dy, 0, 'YXZ')); d.x += (Math.random() - .5) * spread; d.y += (Math.random() - .5) * spread; d.z += (Math.random() - .5) * spread; return d.normalize(); }
function addScore(n) { score += n; hud(); }
function checkWave() {
  if (!soldiers || soldiers.list.some(e => e.team !== playerTeam) || (vehicles && vehicles.alive > 0) || ended || phase === 'buy') return;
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
    let eh = null; if (soldiers) { ray.set(o, dir); ray.far = wh ? wh.t : remaining; eh = ray.intersectObjects(soldiers.hitMeshes(playerTeam), false)[0]; }
    const vh = vehicles?.rayHit(o, dir, Math.min(wh ? wh.t : remaining, eh ? eh.distance : remaining));
    if (vh) { puff(vh.point, 0xffc860, .2, .15, 0); puff(vh.point, 0x8a8a8a, .4, .4); SFX.playHit(); showHit(false); end = vh.point; shotHit = true; vehicles.damage(vh.v, dmg * mult * falloff(w, travelled + vh.t), true); break; }
    if (eh && eh.object.userData.enemy && !eh.object.userData.enemy.dead) {
      const e = eh.object.userData.enemy, part = eh.object.userData.part, head = part === 'head';
      const dmgTotal = dmg * mult * falloff(w, travelled + eh.distance) * (head ? w.headMult : part === 'leg' ? w.legMult : 1);
      puff(eh.point, 0x7a1e1a, .35, .35, .1); SFX.playHit(); showHit(head); end = eh.point; shotHit = true;
      if (soldiers.damage(e, dmgTotal, dir)) registerKill(me, e.entry, w.id, head);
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
function playerKillRewards(head) {
  stats.kills++; if (head) stats.hs++; addScore(head ? 150 : 100); SFX.playKill(head);
  if (!FREE_BUY()) credits += 200 + (head ? 100 : 0);
  const now = performance.now(); streak = now - lastKillT < 4500 ? streak + 1 : 1; lastKillT = now;
  if (streak >= 2) ui.streak(streak); else if (head) ui.headshot(); else ui.notify('ELIMINATED');
}
// One place for every elimination: player, teammates and enemies
function registerKill(killer, victim, weaponId, head) {
  if (!victim) return;
  if (killer) killer.kills++; victim.deaths++;
  const kind = killer?.isPlayer ? 'you' : victim.isPlayer ? 'died' : killer && killer.team === playerTeam ? 'ak' : '';
  ui.killfeed(killer ? (killer.isPlayer ? 'YOU' : killer.name) : 'HARBOUR', weaponId, victim.isPlayer ? 'YOU' : victim.name, head, kind);
  if (killer?.isPlayer) playerKillRewards(head); else if (killer && mode === 'tactical') killer.credits += 200;
  if (mode === 'dm') { if (killer && killer.kills >= 25) endGame(killer.isPlayer); if (!victim.isPlayer) victim.respawnT = 3; }
  else if (mode === 'tdm') { if (killer) { teamScore[killer.team]++; if (teamScore[killer.team] >= 40) endGame(killer.team === playerTeam); } if (!victim.isPlayer) victim.respawnT = 3.5; }
  else if (mode === 'tactical') checkElimination();
  else if (!victim.isPlayer) checkWave();
  hud();
}
function botWeapon(en) { return ['viper', 'hornet', 'talon'][en?.tier || 0]; }
let mouseDown = false, ads = 0, adsHeld = false;
function currentSpread(w) {
  const speed = Math.hypot(horizontalVelocity.x, horizontalVelocity.z), moving = Math.min(1, speed / 5.4);
  if (w.scope) return ads > .9 ? w.spread + w.moveSpread * moving : w.hipSpread + w.moveSpread * moving;
  if (w.optic) return (ads > .8 ? w.spread : w.hipSpread) + w.moveSpread * moving + (grounded ? 0 : .08);
  const first = shotIndex === 0 ? .5 : 1;                                     // first-shot accuracy
  return (w.spread * first + w.moveSpread * moving + (grounded ? 0 : .08)) * (crouching ? .7 : 1) * (1 - ads * .55);
}
const _mz = new THREE.Vector3();
let burstLeft = 0;
function fire(burstShot = false) {
  if (!started || paused || !playerAlive || vm.equipT < .85) return;
  const w = W(), now = performance.now(); if (w.device || (!burstShot && (now - lastShot < w.rate || burstLeft > 0))) return;
  if (protectT > 0) { protectT = 0; ui.objective(null); } // shooting ends your spawn protection
  if (vm.reload) { if (w.perShell && w.ammo > 0) vm.cancelReload(); else return; }
  if (!w.melee && w.ammo <= 0) { lastShot = now; burstLeft = 0; SFX.playClick(2400); reload(); return; }
  lastShot = now;
  // recoil pattern: consecutive shots walk up and sideways; resets after a short pause
  if (now - lastShotAt > w.rate + 260) { shotIndex = 0; patYaw = 0; patPitch = 0; }
  const pat = PATTERNS[w.pattern] || PATTERNS.none, k = pat[Math.min(shotIndex, pat.length - 1)];
  if (shotIndex > 0) { patYaw += k[0]; patPitch += k[1]; }
  if (!w.melee) { w.ammo--; flashT = .045; recoil += w.kick; pitch = Math.min(1.2, pitch + k[1] * .4 + w.kick * .2); yaw -= k[0] * .4; }
  vm.fire(); SFX.playShot(w.sound); if (!w.melee) soldiers?.hear(P, w.sound === 'silenced' ? 12 : 45, playerTeam);
  shotHit = false;
  const spread = currentSpread(w);
  if (w.rocket) { vm.muzzleWorld(_mz); _mz.applyMatrix4(camera.matrixWorld); const d = aimDir(spread); launchRocket(P.clone().addScaledVector(d, .9).add(new THREE.Vector3(0, -.15, 0)), d, 62, { byPlayer: true, dmg: w.damage, radius: w.splash }); puff(P.clone().addScaledVector(d, -1.2), 0xcfc6b8, 1.6, .9, .3); shake = Math.max(shake, .35); }
  else if (w.pellets) { for (let i = 0; i < w.pellets; i++) hitScan(w.damage, w.range, w.spread, i < 3); }
  else hitScan(w.damage, w.range, spread);
  if (!w.melee && w.sound !== 'silenced' && Math.random() < .6) { vm.muzzleWorld(_mz); _mz.applyMatrix4(camera.matrixWorld); puff(_mz.clone(), 0xd8d4cc, w.pellets || w.rocket ? .9 : .3, .6, .35); }
  if (w.burst && !burstShot) burstLeft = w.burst - 1; else if (burstShot) burstLeft--;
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
  if (!started || ended || !playerAlive || protectT > 0) return;
  const absorbed = Math.min(armor, v * .66); armor -= absorbed; hp = Math.max(0, hp - (v - absorbed));
  $('damage').style.background = 'radial-gradient(circle, rgba(255,0,0,0) 40%, rgba(170,0,0,.45))'; setTimeout(() => $('damage').style.background = 'rgba(255,0,0,0)', 120);
  if (by) { const bp = by.holder ? by.holder.position : by.pos, dx = bp.x - P.x, dz = bp.z - P.z, f = { x: -Math.sin(yaw), z: -Math.cos(yaw) }, r = { x: Math.cos(yaw), z: -Math.sin(yaw) }; ui.damageDir(Math.atan2(dx * r.x + dz * r.z, dx * f.x + dz * f.z)); }
  if (hp <= 0) {
    stats.deaths++; registerKill(by?.entry || null, me, by ? (by.kind ? 'thunder' : botWeapon(by.entry)) : 'fire', false);
    if (mode === 'practice') { hp = 100; armor = 0; resetPlayer(); say('RESPAWNED'); }
    else if (mode === 'waves') endGame(false);
    else playerDown(by);
  }
  hud();
}

// ---------- enemies ----------
function enemyBlocked(x, z, r) { if (outOfBounds(x, z, r)) return true; for (const c of near(x, z, r)) if (overlaps(c, x, z, r) && c.y0 < 1.7 && c.h > .25) return true; return false; }
function enemyMove(e, dx, dz) {
  const p = e.holder.position, r = .4; let moved = false;
  const free = (x, z) => { if (enemyBlocked(x, z, r)) return false; if (playerAlive && (x - P.x) ** 2 + (z - P.z) ** 2 < 1.1 && feet < 1) return false; for (const o of soldiers.list) { if (o !== e && (x - o.holder.position.x) ** 2 + (z - o.holder.position.z) ** 2 < .75) return false; } return true; };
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
function losClear(a, b) { return !segBlocked(a, b) && !(abilities && abilities.smokeBlocks(a, b)); }
const targets = [], playerTarget = { pos: P, team: 'atk', alive: true, isPlayer: true, speed: 0, crouch: false, ref: null };
function buildTargets() {
  playerTarget.team = playerTeam; playerTarget.alive = playerAlive && started && !ended; playerTarget.speed = Math.hypot(horizontalVelocity.x, horizontalVelocity.z); playerTarget.crouch = crouching;
  targets.length = 0; targets.push(playerTarget);
  for (const e of soldiers.list) { const t = e.tInfo || (e.tInfo = { ref: e, pos: e.eye }); t.team = e.team; t.alive = !e.dead; t.speed = e.speed; t.crouch = e.crouchW > .5; targets.push(t); }
}
const enemyCtx = {
  targets, frozen: false, dt: 0, now: 0, get difficulty() { return settings.difficulty; }, get playerSpeed() { return Math.hypot(horizontalVelocity.x, horizontalVelocity.z); }, get playerCrouch() { return crouching; },
  patrolPoints: (e) => { const h = e.holder.position, pts = [h.clone()]; for (let k = 0; k < 6 && pts.length < 3; k++) { const a = Math.random() * 6.28, r = 5 + Math.random() * 7, x = h.x + Math.cos(a) * r, z = h.z + Math.sin(a) * r; if (x > BOUNDS.minX + 1 && x < BOUNDS.maxX - 1 && z > BOUNDS.minZ + 1 && z < BOUNDS.maxZ - 1 && !enemyBlocked(x, z, .45)) pts.push(new THREE.Vector3(x, 0, z)); } return pts; },
  losClear, move: enemyMove, steer, patrolGoal: e => botGoal(e), botAction: (e, dt, see) => botAction(e, dt, see),
  findCover: (e) => {
    const p = e.holder.position; let best = null, bd = 14;
    for (const c of colliders) {
      if (c.h < 1.3 || c.y0 > .5 || c.maxX - c.minX > 30 || c.maxZ - c.minZ > 30) continue;
      const cx = (c.minX + c.maxX) / 2, cz = (c.minZ + c.maxZ) / 2, hx = (c.maxX - c.minX) / 2 + .9, hz = (c.maxZ - c.minZ) / 2 + .9;
      for (let k = 0; k < 12; k++) {
        const a = k / 12 * Math.PI * 2, x = cx + Math.cos(a) * hx, z = cz + Math.sin(a) * hz;
        if (enemyBlocked(x, z, .45)) continue;
        const d = Math.hypot(x - p.x, z - p.z); if (d > bd) continue;
        if (segBlocked(new THREE.Vector3(x, 1.45, z), e.tgt ? e.tgt.pos : P)) { best = new THREE.Vector3(x, 0, z); bd = d; }
      }
    }
    return best;
  },
  passive: false,
  onShoot: (e, hit, dist, T) => {
    if (e.protectT > 0) { e.protectT = 0; e.model.visible = true; }
    const dP = e.eye.distanceTo(P), tier = e.tier || 0;
    SFX.playShotAt(e.eye, dP, ['gun', 'smg', 'rifle'][tier]); if (e.team !== playerTeam) pings.push({ x: e.holder.position.x, z: e.holder.position.z, a: 1 });
    const from = new THREE.Vector3(); e.gun.userData.muzzle.getWorldPosition(from);
    const to = T.pos.clone().add(new THREE.Vector3(0, -.2, 0));
    if (!hit) to.add(new THREE.Vector3((Math.random() - .5) * 2.4, (Math.random() - .3) * 1.4, (Math.random() - .5) * 2.4));
    if (!hit && T.pos === P && dP > 6 && Math.random() < .6) setTimeout(() => SFX.playWhiz(P.clone().add(new THREE.Vector3((Math.random() - .5) * 2, .3, (Math.random() - .5) * 2))), Math.min(250, dP * 3));
    tracer(from, from.clone().lerp(to, .85));
    if (!hit) return;
    if (T.isPlayer) hurt([5 + Math.random() * 4, 7 + Math.random() * 5, 9 + Math.random() * 6][tier], e);
    else if (!T.ref.dead) { const head = Math.random() < .18; if (soldiers.damage(T.ref, [14, 18, 24][tier] * (head ? 2.5 : 1), new THREE.Vector3().subVectors(T.ref.holder.position, e.holder.position).normalize())) registerKill(e.entry, T.ref.entry, botWeapon(e.entry), head); }
  },
};
const CALLSIGNS = ['ROOK', 'KESTREL', 'MAKO', 'JACKAL', 'SABLE', 'ONYX', 'HUSK', 'DRIFT', 'GRIM', 'VANTA', 'EMBER', 'TALUS', 'CORVO', 'LYNX'];
const BASE = { atk: { x: 0, z: 32, face: 0 }, def: { x: 0, z: -31, face: Math.PI } };
const BASE_PTS = { atk: [[-3, 34], [0, 32], [3, 34], [-5, 31], [5, 31], [0, 35.5]], def: [[-3, -34], [0, -31], [3, -34], [-5, -35], [5, -35], [0, -27]] };
let SITES = { A: { x: -31, z: -15, hx: 7, hz: 9 }, B: { x: 32, z: -14, hx: 7.5, hz: 10 } }; // replaced by the map's own sites once it is built
let HOLDS = [{ x: -30, z: -20, site: 'A' }, { x: -35.5, z: -8.5, site: 'A' }, { x: 28, z: -19, site: 'B' }, { x: 34.5, z: -7, site: 'B' }, { x: -4, z: -16, site: 'mid' }];
const inSite = (p, k) => { const S = SITES[k]; return Math.abs(p.x - S.x) < S.hx && Math.abs(p.z - S.z) < S.hz; };
function entry(name, team, look) { return { agent: AGENTS[Math.floor(Math.random() * AGENTS.length)], name, team, look, kills: 0, deaths: 0, credits: 800, tier: 0, e: null, isPlayer: false, respawnT: 0, off: { x: (Math.random() - .5) * 6, z: (Math.random() - .5) * 6 }, delay: 0 }; }
function spawnEntry(en, x, z, face) {
  const e = soldiers.spawn(x + (Math.random() - .5) * .6, z + (Math.random() - .5) * .6, { team: en.team, look: en.look, tier: en.tier });
  e.name = en.name; e.entry = en; e.revealT = 0; e.agent = en.agent; e.abCd = { q: 4 + Math.random() * 10, e: 6 + Math.random() * 12 }; e.stepAcc = 0; e.path = null; e.holder.rotation.y = face ?? Math.random() * 6.28;
  const D = DIFF[settings.difficulty] || DIFF.Normal, scale = en.team === playerTeam ? 1 : D.hp;
  e.hp = e.maxHp = 100 * scale * (en.armorHp ? 1.25 : 1); en.e = e; return e;
}
function randomFreePoint(minDist = 0, avoid = []) {
  let best = null, bs = -1;
  for (let k = 0; k < 16; k++) {
    const x = BOUNDS.minX + 3 + Math.random() * (BOUNDS.maxX - BOUNDS.minX - 6), z = BOUNDS.minZ + 3 + Math.random() * (BOUNDS.maxZ - BOUNDS.minZ - 6);
    if (!nav || !nav.free(nav.idx(x, z)) || enemyBlocked(x, z, .6)) continue;
    let md = 99; for (const a of avoid) md = Math.min(md, Math.hypot(a.x - x, a.z - z));
    if (md >= minDist) return { x, z }; if (md > bs) { bs = md; best = { x, z }; }
  }
  return best || { x: 0, z: 0 };
}
function hostilesOf(team) { const out = []; if (playerAlive && team !== playerTeam) out.push(P); for (const e of soldiers.list) if (e.team !== team) out.push(e.holder.position); return out; }
function spawnWave() {
  if (!soldiers || !spawns) return; soldiers.clear(); roster = [me];
  const n = mode === 'practice' ? 6 : Math.min(4 + wave, 10), pts = [...spawns.defend].sort(() => Math.random() - .5), names = [...CALLSIGNS].sort(() => Math.random() - .5);
  for (let i = 0; i < n; i++) { const [x, z] = pts[i % pts.length], en = entry(names[i % names.length], 'def', 'def'); en.tier = Math.min(2, Math.floor((wave - 1) / 3)); roster.push(en); spawnEntry(en, x, z); }
  hud();
}
function spawnBackdrop() { if (!soldiers || !spawns) return; soldiers.clear(); for (const [x, z, r, look] of [[-2.6, 9.6, .5, 'atk'], [0.4, 11.4, -.3, 'def'], [3.1, 9.2, -.9, 'atk']]) { const e = soldiers.spawn(x, z, { look }); e.holder.rotation.y = r; } }

// ---------- bot objectives (patrol goals and plant/defuse actions) ----------
function botGoal(e) {
  const en = e.entry; if (!en) return null;
  if (mode === 'dm' || mode === 'tdm') {
    if (!en.roam || Math.hypot(en.roam.x - e.holder.position.x, en.roam.z - e.holder.position.z) < 1.5 || performance.now() > en.roamUntil) {
      const p = mode === 'tdm' && Math.random() < .5 ? { x: BASE[en.team === 'blue' ? 'def' : 'atk'].x + (Math.random() - .5) * 30, z: (en.team === 'blue' ? -1 : 1) * (8 + Math.random() * 20) } : randomFreePoint();
      en.roam = { x: p.x, z: p.z, run: Math.random() < .6 }; en.roamUntil = performance.now() + 15000 + Math.random() * 10000;
    }
    return en.roam;
  }
  if (mode !== 'tactical' || !device) return null;
  const atk = e.team === teamOn('atk');
  if (device.state === 'planted') { if (atk) return { x: device.pos.x + en.off.x, z: device.pos.z + en.off.z, crouch: true }; return { x: device.pos.x, z: device.pos.z, run: true }; }
  if (atk) {
    if (roundElapsed < en.delay) return { x: e.holder.position.x, z: e.holder.position.z };
    if (device.state === 'dropped') { const c = nearestBot(device.pos, teamOn('atk')); if (c === e) return { x: device.pos.x, z: device.pos.z, run: true }; }
    const S = SITES[site]; return device.holder === en ? { x: S.x, z: S.z, run: true } : { x: S.x + en.off.x, z: S.z + en.off.z, run: true };
  }
  const h = en.hold || HOLDS[4], ax = BASE[sideOf.blue === 'atk' ? 'atk' : 'def'];
  const atkBase = BASE.atk, fx = atkBase.x - h.x, fz = atkBase.z - h.z, fl = Math.hypot(fx, fz) || 1;
  return { x: h.x, z: h.z, faceX: fx / fl, faceZ: fz / fl, crouch: en.anchor };
}
function nearestBot(p, team) { let best = null, bd = 1e9; for (const e of soldiers.list) if (e.team === team) { const d = e.holder.position.distanceTo(p); if (d < bd) { bd = d; best = e; } } return best; }
function botAction(e, dt, see) {
  if (mode !== 'tactical' || !device || (phase !== 'live' && phase !== 'planted')) return false;
  const en = e.entry;
  if (phase === 'live' && device.state === 'carried' && device.holder === en && inSite(e.holder.position, site) && !see) { en.plantT = (en.plantT || 0) + dt; ui.objective(null); if (en.plantT >= 4) plantAt(e.holder.position, en); return true; }
  if (en) en.plantT = 0;
  if (phase === 'planted' && e.team === teamOn('def') && Math.hypot(e.holder.position.x - device.pos.x, e.holder.position.z - device.pos.z) < 1.6 && !see) { device.defuseT += dt; device.defusingNow = true; if (device.defuseT >= 7) defused(en); return true; }
  return false;
}

// ---------- tactical rounds ----------
function teamOn(side) { return sideOf.blue === side ? 'blue' : 'red'; }
function aliveOf(team) { let n = team === playerTeam && playerAlive ? 1 : 0; for (const e of soldiers.list) if (e.team === team) n++; return n; }
function deviceMesh() { const m = buildWeaponModel('charge'); m.scale.setScalar(2); m.traverse(o => { if (o.isMesh) o.castShadow = true; }); const l = new THREE.PointLight(0xff3a2a, 0, 5, 2); l.position.y = .3; m.add(l); m.userData.light = l; return m; }
function placeDevice(pos, state) {
  if (!device.mesh) { device.mesh = deviceMesh(); scene.add(device.mesh); }
  device.mesh.visible = true; device.mesh.position.set(pos.x, groundAt(pos.x, pos.z, 5) + .02, pos.z); device.state = state; device.pos = device.mesh.position.clone(); device.holder = null;
}
function clearDevice() { if (device?.mesh) scene.remove(device.mesh); device = null; slots.device = null; if (cur === 'device') cur = slots.primary ? 'primary' : 'secondary'; }
function dropDevice(pos) { if (!device || device.state !== 'carried') return; placeDevice(pos, 'dropped'); if (slots.device) { slots.device = null; if (cur === 'device') { cur = slots.primary ? 'primary' : 'secondary'; rebuildWeapon(); } } say('CHARGE DROPPED', 1400); }
function plantAt(pos, en) {
  placeDevice(pos, 'planted'); device.timer = 40; device.defuseT = 0; device.beepT = 0; phase = 'planted'; phaseT = 40; lastSec = -1;
  if (en) { en.credits += 300; if (en.isPlayer) credits += 300; }
  slots.device = null; if (cur === 'device') { cur = slots.primary ? 'primary' : 'secondary'; rebuildWeapon(); }
  SFX.playPlanted(); SFX.announce('Charge planted', 'alert'); say('CHARGE PLANTED', 2000); hud();
}
function defused(en) { if (phase !== 'planted') return; device.state = 'defused'; SFX.announce('Charge defused', 'info'); roundEnd(teamOn('def'), 'CHARGE DEFUSED'); }
function detonate() {
  explosion(device.pos); explosion(device.pos.clone().add(new THREE.Vector3(1.5, 1, 0))); shake = 1; device.mesh.visible = false;
  for (const e of [...soldiers.list]) if (e.holder.position.distanceTo(device.pos) < 14) { if (soldiers.damage(e, 999, e.holder.position.clone().sub(device.pos).normalize())) registerKill(null, e.entry, 'charge', false); }
  if (playerAlive && Math.hypot(P.x - device.pos.x, P.z - device.pos.z) < 14) hurt(999, null);
  roundEnd(teamOn('atk'), 'CHARGE DETONATED');
}
function checkElimination() {
  if (mode !== 'tactical' || (phase !== 'live' && phase !== 'planted')) return;
  const atk = teamOn('atk'), def = teamOn('def');
  if (aliveOf(def) === 0) roundEnd(atk, 'DEFENDERS ELIMINATED');
  else if (aliveOf(atk) === 0 && phase === 'live') roundEnd(def, 'ATTACKERS ELIMINATED');
}
function roundEnd(winner, reason) {
  if (phase === 'end' || ended) return;
  phase = 'end'; phaseT = 5; lastSec = -1; roundWins[winner]++; ui.objective(null);
  const loser = winner === 'blue' ? 'red' : 'blue'; lossStreak[winner] = 0; lossStreak[loser] = Math.min(2, lossStreak[loser] + 1);
  for (const en of roster) { en.credits = Math.min(9000, en.credits + (en.team === winner ? 3000 : 1900 + 500 * (lossStreak[loser] - 1))); en.survived = en.isPlayer ? playerAlive : !!(en.e && !en.e.dead); }
  credits = me.credits = Math.min(9000, credits + (winner === playerTeam ? 3000 : 1900 + 500 * (lossStreak[loser] - 1)));
  const won = winner === playerTeam; say((won ? 'ROUND WON · ' : 'ROUND LOST · ') + reason, 3500); SFX.announce(won ? 'Round won' : 'Round lost', won ? 'win' : 'lose'); hud();
}
function startRound() {
  phase = 'buy'; phaseT = 15; lastSec = -1; roundElapsed = 0; soldiers.clear(); clearPickups(); clearDevice(); abilities.reset(); ui.objective(null); ui.spectate(null);
  const atk = teamOn('atk'), def = teamOn('def');
  // bots buy with their own credits; a bot that survived keeps its gun
  for (const en of roster) if (!en.isPlayer) {
    if (!en.survived) en.tier = 0; en.armorHp = false;
    if (en.tier < 2 && en.credits >= 2900) { en.tier = 2; en.credits -= 2900; } else if (en.tier < 1 && en.credits >= 1600) { en.tier = 1; en.credits -= 1600; }
    if (en.credits >= 1000) { en.armorHp = true; en.credits -= 1000; }
    en.e = null; en.plantT = 0; en.delay = 3 + Math.random() * 14; en.off = { x: (Math.random() - .5) * 8, z: (Math.random() - .5) * 8 };
  }
  // player: lose guns if you died last round
  if (!playerAlive || me.survived === false) { slots.primary = null; slots.secondary = 'viper'; armor = 0; }
  for (const w of WEAPONS) if (w.id === slots.primary || w.id === slots.secondary) Object.assign(inv[w.id], { ammo: w.mag, res: w.reserve });
  playerAlive = true; hp = 100; cur = slots.primary ? 'primary' : 'secondary'; rebuildWeapon();
  const pb = BASE_PTS[sideOf.blue], ob = BASE_PTS[sideOf.red];
  resetPlayerAt(pb[1][0], pb[1][1], BASE[sideOf.blue].face);
  const slotsBase = [0, 2, 3, 4, 5]; // index 1 is where you stand
  roster.filter(r => !r.isPlayer && r.team === 'blue').forEach((en, i) => { const q = pb[slotsBase[i % 5]]; spawnEntry(en, q[0], q[1], sideOf.blue === 'atk' ? Math.PI : 0); });
  roster.filter(r => r.team === 'red').forEach((en, i) => spawnEntry(en, ob[i % ob.length][0], ob[i % ob.length][1], sideOf.red === 'atk' ? Math.PI : 0));
  // defenders take positions: two per site and one mid; attackers pick a site
  roster.filter(r => r.team === def && !r.isPlayer).forEach((en, i) => { en.hold = HOLDS[i % HOLDS.length]; en.anchor = i % 2 === 0; });
  site = Math.random() < .5 ? 'A' : 'B';
  device = { state: 'carried', holder: null, pos: new THREE.Vector3(), mesh: null, timer: 40, defuseT: 0 };
  if (playerTeam === atk) { device.holder = me; slots.device = 'charge'; }
  else { const c = roster.filter(r => r.team === atk && !r.isPlayer); device.holder = c[Math.floor(Math.random() * c.length)]; device.holder.delay = 6; }
  me.credits = credits; enemyCtx.frozen = true;
  say(`ROUND ${round} · ${sideOf.blue === 'atk' ? 'ATTACK' : 'DEFEND'} · BUY PHASE`, 2600); SFX.announce('Round ' + round, 'info'); hud();
}
function nextRoundOrEnd() {
  const target = 5;
  if (roundWins.blue >= target || roundWins.red >= target) { endGame(roundWins.blue >= target); return; }
  round++;
  if (round === 5) { // half-time: swap sides, reset economy
    sideOf = { blue: sideOf.blue === 'atk' ? 'def' : 'atk', red: sideOf.red === 'atk' ? 'def' : 'atk' }; lossStreak = { blue: 0, red: 0 };
    for (const en of roster) { en.credits = 800; en.tier = 0; en.survived = false; } credits = 800; me.survived = false; playerAlive = false;
    SFX.announce('Switching sides', 'alert'); say('HALF-TIME · SWITCHING SIDES', 2600);
  }
  startRound();
}
function playerDown(by) {
  playerAlive = false; deathPos.copy(P); killerRef = by || null; mouseDown = false; adsHeld = false; if (vm.reload) vm.cancelReload?.();
  if (device && device.state === 'carried' && device.holder === me) dropDevice(new THREE.Vector3(P.x, 0, P.z));
  if (mode === 'dm' || mode === 'tdm') respawnT = 3;
  hud();
}
function respawnPlayer() {
  let p;
  if (mode === 'tdm') { const b = BASE_PTS[playerTeam === 'blue' ? 'atk' : 'def']; const q = b[Math.floor(Math.random() * b.length)]; p = { x: q[0], z: q[1] }; }
  else p = randomFreePoint(16, hostilesOf(playerTeam));
  playerAlive = true; hp = 100; armor = 0; for (const w of WEAPONS) Object.assign(inv[w.id], { ammo: w.mag, res: w.reserve });
  resetPlayerAt(p.x, p.z, mode === 'tdm' ? 0 : Math.random() * 6.28); protectT = 2.5; ui.spectate(null); rebuildWeapon(); hud();
}
function respawnBots(dt) {
  for (const en of roster) {
    if (en.isPlayer || !(en.respawnT > 0)) continue;
    en.respawnT -= dt; if (en.respawnT > 0) continue; en.respawnT = 0;
    let p; if (mode === 'tdm') { const b = BASE_PTS[en.team === 'blue' ? 'atk' : 'def']; const q = b[Math.floor(Math.random() * b.length)]; p = { x: q[0], z: q[1] }; }
    else p = randomFreePoint(16, hostilesOf(en.team));
    en.tier = 1 + Math.floor(Math.random() * 2); spawnEntry(en, p.x, p.z).protectT = 2.5;
  }
}
function spectate(dt) {
  fpRig.visible = false; $('scope').style.display = 'none'; ui.objective(null);
  let tgt = null; if (mode === 'tactical') tgt = soldiers.list.find(e => e.team === playerTeam);
  if (tgt) {
    const h = tgt.holder, f = new THREE.Vector3(0, 0, 1).applyQuaternion(h.quaternion);
    tmp.set(h.position.x - f.x * 3.2, 2.6, h.position.z - f.z * 3.2); camera.position.lerp(tmp, 1 - Math.exp(-5 * dt)); camera.lookAt(h.position.x + f.x * 5, 1.3, h.position.z + f.z * 5);
    ui.spectate(`SPECTATING <b>${tgt.name}</b> · you are back next round`);
  } else {
    camera.position.set(deathPos.x, deathPos.y + .6, deathPos.z); const k = killerRef && !killerRef.dead ? killerRef.holder.position : null; if (k) camera.lookAt(k.x, 1.4, k.z);
    ui.spectate(mode === 'tactical' ? 'ELIMINATED · waiting for the next round' : `ELIMINATED${killerRef ? ' BY <b>' + killerRef.name + '</b>' : ''} · RESPAWNING IN ${Math.max(0, Math.ceil(respawnT))}`);
  }
}

// ---------- input ----------
function lockPointer() { try { renderer.domElement.requestPointerLock?.(); } catch (_) { } }
function startGame(m, lo) {
  protectT = 0; mode = m; ended = false; paused = false; started = true; playerAlive = true; respawnT = 0;
  for (const w of WEAPONS) Object.assign(inv[w.id], { ammo: w.mag, res: w.reserve });
  slots.primary = lo.primary; slots.secondary = lo.secondary; slots.device = null; slots.heavy = null; cur = 'primary'; clearPickups(); clearDevice(); vehicles?.clear(); clearRockets();
  hp = 100; armor = 0; heals = 3; score = 0; wave = 1; credits = FREE_BUY() ? 0 : 800; streak = 0; teamScore = { blue: 0, red: 0 }; roundWins = { blue: 0, red: 0 };
  Object.assign(stats, { shots: 0, hits: 0, kills: 0, hs: 0, deaths: 0, t0: performance.now() });
  enemyCtx.passive = mode === 'practice'; enemyCtx.frozen = false; abilities.setAgent(lo.agent || settings.agent);
  ui.closeAll(); ui.hideMenu(); ui.spectate(null); ui.objective(null);
  SFX.initAudio(); applyVolumes();
  playerTeam = mode === 'dm' ? 'you' : mode === 'tdm' || mode === 'tactical' ? 'blue' : 'atk';
  me = { name: 'YOU', team: playerTeam, isPlayer: true, kills: 0, deaths: 0, credits, e: null };
  const names = [...CALLSIGNS].sort(() => Math.random() - .5);
  soldiers.clear(); roster = [me]; lastSec = -1;
  if (mode === 'practice') { resetPlayer(); phase = 'live'; spawnWave(); say('PRACTICE RANGE'); setTimeout(() => { if (started && mode === 'practice') { vehicles.spawnHeli(); vehicles.spawnTank(BASE.def, BASE.atk); hud(); } }, 1500); }
  else if (mode === 'waves') { resetPlayer(); beginBuyPhase(); }
  else if (mode === 'dm') {
    for (let i = 0; i < 7; i++) { const en = entry(names[i], 'ffa' + i, 'def'); en.tier = 1 + (i % 2); roster.push(en); const p = randomFreePoint(10, hostilesOf(en.team)); spawnEntry(en, p.x, p.z); }
    const p = randomFreePoint(16, hostilesOf('you')); resetPlayerAt(p.x, p.z, Math.random() * 6.28); protectT = 2.5; phase = 'live'; matchT = 360; say('DEATHMATCH · FIRST TO 25'); SFX.announce('Deathmatch', 'info');
  } else if (mode === 'tdm') {
    for (let i = 0; i < 9; i++) { const team = i < 4 ? 'blue' : 'red', en = entry(names[i], team, team === 'blue' ? 'atk' : 'def'); en.tier = 1 + (i % 2); roster.push(en); const b = BASE_PTS[team === 'blue' ? 'atk' : 'def'][i % 5]; spawnEntry(en, b[0], b[1], team === 'blue' ? Math.PI : 0); }
    resetPlayerAt(BASE.atk.x, BASE.atk.z, 0); protectT = 2.5; phase = 'live'; matchT = 480; say('TEAM DEATHMATCH · FIRST TO 40'); SFX.announce('Team deathmatch', 'info');
  } else { // tactical 5v5
    for (let i = 0; i < 9; i++) { const team = i < 4 ? 'blue' : 'red'; roster.push(entry(names[i], team, team === 'blue' ? 'atk' : 'def')); }
    sideOf = { blue: 'atk', red: 'def' }; lossStreak = { blue: 0, red: 0 }; round = 1; me.survived = false; startRound(); // pistol round
  }
  rebuildWeapon(); hud(); lockPointer(); touch?.reset(); touch?.show(true);
}
function resetPlayerAt(x, z, faceYaw) { resetPlayer(); P.set(x, eyeHeight, z); yaw = faceYaw; }
function beginBuyPhase() { phase = 'buy'; phaseT = wave === 1 ? 15 : 12; soldiers?.clear(); vehicles?.clear(); clearRockets(); roster = [me]; resetPlayer(); hud(); say(wave === 1 ? 'BUY PHASE · PRESS B' : 'WAVE ' + wave + ' INCOMING · BUY NOW', 2200); }
function startLive() { phase = 'live'; phaseT = 150; if (ui.buyOpen) closeBuy(); spawnWave(); say('WAVE ' + wave, 1400); SFX.announce('Wave ' + wave, 'alert'); spawnWaveVehicles(); hud(); }
function endGame(win) {
  if (ended) return;
  ended = true; paused = true; mouseDown = false; adsHeld = false; touch?.reset(); touch?.show(false); if (ui.buyOpen) ui.closeBuy(); ui.spectate(null); ui.objective(null);
  try { document.exitPointerLock?.(); } catch (_) { }
  SFX.announce(win ? 'Victory' : 'Defeat', win ? 'win' : 'lose');
  const secs = Math.round((performance.now() - stats.t0) / 1000), acc = stats.shots ? Math.round(stats.hits / stats.shots * 100) : 0;
  const leader = roster.filter(r => !r.isPlayer).sort((a, b) => b.kills - a.kills)[0];
  const sub = mode === 'waves' ? (win ? `All ${MAX_WAVES} waves cleared on ${settings.difficulty || 'Normal'}` : `Fell on wave ${wave} of ${MAX_WAVES}`)
    : mode === 'dm' ? (win ? `Top of the board with ${me.kills} eliminations` : `${leader?.name || 'A bot'} finished on ${leader?.kills || 0}, you had ${me.kills}`)
    : mode === 'tdm' ? `Final score ${teamScore.blue} – ${teamScore.red}` : `Rounds ${roundWins.blue} – ${roundWins.red}`;
  const third = mode === 'waves' ? ['Waves cleared', win ? MAX_WAVES : wave - 1] : mode === 'tactical' ? ['Rounds won', roundWins.blue] : ['Deaths', stats.deaths];
  ui.end(win, { sub, stats: [['Kills', stats.kills], ['Headshots', stats.hs], ['Accuracy', acc + '%'], third, ['Time', Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0')], ['Score', score]] },
    { onAgain: () => startGame(mode, { primary: settings.primary || 'talon', secondary: settings.secondary || 'viper', agent: settings.agent }), onMenu: toMenu });
}
function toMenu() { vehicles?.clear(); clearRockets(); touch?.reset(); touch?.show(false); started = false; ended = false; paused = false; playerAlive = true; ui.closeAll(); ui.showMenu(); ui.spectate(null); ui.objective(null); clearPickups(); clearDevice(); abilities?.reset(); ui.flash(0); spawnBackdrop(); try { document.exitPointerLock?.(); } catch (_) { } }
function openSettings() { ui.pause(false, {}); panel.show(); }
function showPause() { paused = true; mouseDown = false; adsHeld = false; touch?.reset(); ui.pause(true, { onResume: resume, onSettings: openSettings, onQuit: toMenu }); }
function resume() { ui.pause(false, {}); panel.hide(); paused = false; lockPointer(); }

// ---------- buying, dropping and picking up ----------
function buy(id) {
  const a = ARMOR.find(a => a.id === id), price = FREE_BUY() ? 0 : a ? a.price : SHOP[id].price;
  if (!canBuy() || credits < price) { SFX.playClick(900); return false; }
  if (a) { if (armor >= a.value) return false; armor = a.value; }
  else {
    const def = WEAPONS.find(w => w.id === id); const owned = slots[def.slot] === id;
    if (owned && inv[id].ammo === def.mag && inv[id].res === def.reserve) return false;
    removePickup(id); slots[def.slot] = id; Object.assign(inv[id], { ammo: def.mag, res: def.reserve }); cur = def.slot; rebuildWeapon();
  }
  credits -= price; SFX.playSwitch(); hud(); return true;
}
function openBuy() { if (!canBuy()) { if (started && !ended) say('BUYING ONLY DURING THE BUY PHASE', 1200); return; } buying = true; try { document.exitPointerLock?.(); } catch (_) { } ui.openBuy(() => ({ credits, free: FREE_BUY(), owned: [slots.primary, slots.secondary, slots.heavy, armor >= 50 ? 'heavy' : armor >= 25 ? 'light' : null].filter(Boolean) })); }
function closeBuy() { ui.closeBuy(); buying = false; if (started && !ended && !paused) lockPointer(); }
const pickups = [];
function clearPickups() { for (const p of pickups) scene.remove(p.m); pickups.length = 0; }
function removePickup(id) { for (let i = pickups.length - 1; i >= 0; i--) if (pickups[i].id === id) { scene.remove(pickups[i].m); pickups.splice(i, 1); } }
function dropWeapon() {
  if (cur === 'melee' || cur === 'device' || !slots[cur] || !playerAlive) return;
  const id = slots[cur], m = buildWeaponModel(id); m.scale.setScalar(1.25);
  const f = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
  m.position.set(P.x + f.x * 1.2, feet + .06, P.z + f.z * 1.2); m.rotation.set(0, yaw + Math.PI / 2, Math.PI / 2); m.traverse(o => { if (o.isMesh) o.castShadow = true; });
  scene.add(m); pickups.push({ id, m }); slots[cur] = null;
  cur = slots.primary ? 'primary' : slots.secondary ? 'secondary' : 'melee'; rebuildWeapon(); hud(); SFX.playSwitch();
}
function nearestPickup() { if (!playerAlive) return null; let best = null, bd = 2.3; for (const p of pickups) { const d = Math.hypot(p.m.position.x - P.x, p.m.position.z - P.z); if (d < bd && Math.abs(p.m.position.y - feet) < 1.2) { best = p; bd = d; } } return best; }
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
  const meRow = { name: 'YOU', role: abilities ? abilities.agent.name : 'Operator', k: stats.kills, d: stats.deaths, hs: pct(stats.hs, stats.kills), acc: pct(stats.hits, stats.shots), status: FREE_BUY() ? '' : '¤ ' + credits, cls: 'me' + (playerAlive ? '' : ' dead') };
  const botRow = (en, cls) => { const dead = !en.e || en.e.dead; return { name: en.name, role: en.agent ? en.agent.name : '', k: en.kills || 0, d: en.deaths || 0, hs: '—', acc: '—', status: mode === 'dm' || mode === 'tdm' ? (dead ? 'RESPAWNING' : '') : dead ? 'DOWN' : mode === 'tactical' ? '¤ ' + en.credits : 'ACTIVE', cls: cls + (dead ? ' dead' : '') }; };
  let rows;
  if (mode === 'dm') { rows = roster.slice().sort((a, b) => b.kills - a.kills).map(en => en.isPlayer ? meRow : botRow(en, 'foe')); }
  else { const allies = roster.filter(r => !r.isPlayer && r.team === playerTeam), foes = roster.filter(r => r.team !== playerTeam); rows = [meRow, ...allies.map(en => botRow(en, 'ally')), { cls: 'sep', name: '' }, ...foes.map(en => botRow(en, 'foe'))]; }
  const title = { waves: 'WAVE ASSAULT', practice: 'PRACTICE RANGE', dm: 'DEATHMATCH', tdm: 'TEAM DEATHMATCH', tactical: 'TACTICAL 5V5' }[mode];
  const sub = mode === 'waves' ? 'WAVE ' + wave + ' / ' + MAX_WAVES : mode === 'tdm' ? `${teamScore.blue} – ${teamScore.red}` : mode === 'tactical' ? `ROUND ${round} · ${roundWins.blue} – ${roundWins.red}` : '';
  return { title, sub: (sub ? sub + ' · ' : '') + (settings.difficulty || 'Normal').toUpperCase() + ' BOTS', rows };
}
let paused = false, spreadKick = 0;
function applyVolumes() { SFX.setVolumes({ master: settings.volume, sfx: settings.volSfx ?? 1, amb: settings.volAmb ?? .6, voice: settings.volVoice ?? .9, ui: settings.volUi ?? .7 }); }
document.addEventListener('pointerdown', () => { SFX.initAudio(); applyVolumes(); }, { once: true });
const panel = buildSettingsPanel(app, settings, { presets: ORDER, onChange: (st) => { if (st.gfx !== gfx) { gfx = st.gfx; post.apply(gfx); if (gfx !== 'Low' && !dust && colliders.length) addDust(); if (dust) dust.visible = gfx !== 'Low'; } applyVolumes(); $('fps').style.display = st.fps ? 'block' : 'none'; }, onResume: () => { panel.hide(); if (started && !ended) showPause(); } });
document.getElementById('s-resume').textContent = 'BACK';
$('fps').style.display = settings.fps ? 'block' : 'none';
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === renderer.domElement; if (!locked && started && !ended && !buying && !QA.has('autostart')) showPause(); else if (locked) { ui.pause(false, {}); panel.hide(); paused = false; } });
document.addEventListener('mousemove', e => { if (!started || !locked || paused) return; const sens = .0016 * settings.sens * (ads > .5 ? (W().scope ? .35 : W().optic ? .55 : .8) : 1); yaw -= e.movementX * sens; pitch -= e.movementY * sens; pitch = Math.max(-1.2, Math.min(1.2, pitch)); swayX += e.movementX * .00012; swayY += e.movementY * .00012; });
document.addEventListener('mousedown', e => { if (!started || paused || buying) return; if (e.button === 0) { mouseDown = true; fire(); } if (e.button === 2) adsHeld = true; });
document.addEventListener('mouseup', e => { if (e.button === 0) mouseDown = false; if (e.button === 2) adsHeld = false; });
document.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'Tab') { e.preventDefault(); if (started && !ended && !sbOpen) { sbOpen = true; ui.scoreboard(true, scoreboardData()); } return; }
  if (e.code === 'ControlLeft' || e.code === 'ControlRight' || e.code === 'Space') e.preventDefault();
  action(e.code);
});
function action(code) {
  if (!started || ended) return;
  if (code === 'Escape') { if (buying) closeBuy(); else if (panel.open) { panel.hide(); showPause(); } else if (paused) resume(); return; }
  if (code === 'KeyB') { if (buying) closeBuy(); else openBuy(); return; }
  if (paused || buying || !playerAlive) return;
  const e = { code };
  if (e.code === 'Space' && started && grounded) { verticalVelocity = 7.2; grounded = false; }
  if (e.code === 'KeyR') reload(); if (e.code === 'KeyH') heal();
  if (e.code === 'KeyG') dropWeapon();
  if (e.code === 'KeyF') pickUp();
  if (e.code === 'Digit1') selectSlot('primary'); if (e.code === 'Digit2') selectSlot('secondary'); if (e.code === 'Digit3') selectSlot('melee'); if (e.code === 'Digit4') selectSlot('device'); if (e.code === 'Digit5') selectSlot('heavy');
  if ((e.code === 'KeyQ' || e.code === 'KeyE') && playerAlive && abilities && !(mode === 'tactical' && phase === 'buy')) { if (!abilities.use(e.code === 'KeyQ' ? 'q' : 'e')) SFX.playClick(700); hud(); }
  if (e.code === 'KeyV') vm.inspect();
}
document.addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'Tab') { sbOpen = false; ui.scoreboard(false); } });
function cycleWeapon(dir) { const order = SLOT_KEYS.map(s => s[0]).filter(k => slots[k]); const i = order.indexOf(cur); selectSlot(order[(i + dir + order.length) % order.length]); }
document.addEventListener('wheel', e => { if (!started || paused || buying || ended) return; cycleWeapon(e.deltaY > 0 ? 1 : -1); }, { passive: true });
// ---------- touch controls ----------
const touch = IS_TOUCH ? setupTouch(app, {
  move: (x, y) => { touchMove.x = x; touchMove.y = y; },
  look: (dx, dy) => { if (!started || paused || buying || ended || !playerAlive) return; const k = .0052 * settings.sens * (ads > .5 ? (W().scope ? .35 : W().optic ? .5 : .75) : 1); yaw -= dx * k; pitch = Math.max(-1.2, Math.min(1.2, pitch - dy * k)); swayX += dx * .0001; swayY += dy * .0001; },
  fire: down => { mouseDown = down && started && !paused && !buying; if (mouseDown) fire(); },
  ads: v => { adsHeld = v; }, crouch: v => { touchCrouch = v; },
  use: v => { keys.KeyF = v; if (v) action('KeyF'); },
  tap: id => { const map = { jump: 'Space', reload: 'KeyR', heal: 'KeyH', q: 'KeyQ', e: 'KeyE', buy: 'KeyB' }; if (map[id]) action(map[id]); else if (id === 'switch') { if (started && !paused && !buying && playerAlive) cycleWeapon(1); } else if (id === 'pause') { if (started && !ended && !paused) showPause(); } else if (id === 'board') { sbOpen = !sbOpen; ui.scoreboard(sbOpen, sbOpen ? scoreboardData() : null); } },
}) : null;

// QA hooks for automated screenshots (?cam=x,y,z,yawDeg,pitchDeg)
window.__ahmadx = { get vehicles() { return vehicles; }, lookAt(x, y, z, fromX, fromY, fromZ) { const dx = x - fromX, dy = y - fromY, dz = z - fromZ; this.setView(fromX, fromY, fromZ, Math.atan2(-dx, -dz) * 57.2958, Math.atan2(dy, Math.hypot(dx, dz)) * 57.2958); }, give(id) { const d = WEAPONS.find(w => w.id === id); slots[d.slot] = id; Object.assign(inv[id], { ammo: d.mag, res: d.reserve }); cur = d.slot; rebuildWeapon(); hud(); }, fire() { fire(); }, setWave(n) { wave = n; }, navCheck() { const pts = { atkSpawn: [spawns.attack.x, spawns.attack.z], ...Object.fromEntries(Object.entries(SITES).map(([k, v]) => ['site' + k, [v.x, v.z]])), ...Object.fromEntries(HOLDS.map((h, i) => ['hold' + i, [h.x, h.z]])), ...Object.fromEntries(spawns.defend.map((p, i) => ['def' + i, p])), ...Object.fromEntries(['atk', 'def'].flatMap(k => BASE_PTS[k].map((p, i) => [k + 'Base' + i, p]))) }; const out = {}; for (const [k, [x, z]] of Object.entries(pts)) { const free = nav.free(nav.idx(x, z)); const path = nav.path(spawns.attack.x, spawns.attack.z, x, z, 20000); if (!free || !path) out[k] = { free, path: !!path }; } return out; }, rayCheck(n = 400) { let bad = 0; for (let i = 0; i < n; i++) { const o = new THREE.Vector3(BOUNDS.minX + Math.random() * 80, .2 + Math.random() * 6, BOUNDS.minZ + Math.random() * 75), d = new THREE.Vector3(Math.random() - .5, (Math.random() - .5) * .4, Math.random() - .5).normalize(); const a = rayWorld(o, d, 90); rayWorld.brute = true; const b = rayWorld(o, d, 90); rayWorld.brute = false; if (!!a !== !!b || (a && Math.abs(a.t - b.t) > 1e-6)) bad++; } return bad; }, get info() { return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geos: renderer.info.memory.geometries, tex: renderer.info.memory.textures, colliders: colliders.length }; }, keys, ui, get abilities() { return abilities; }, get roster() { return roster; }, get phase() { return phase; }, get device() { return device; }, plant() { if (device && device.state === 'carried') plantAt(new THREE.Vector3(SITES[site].x, 0, SITES[site].z), me); }, skipPhase() { phaseT = .01; }, showSettings() { panel.show(); }, openBuy, skipBuy() { if (phase === 'buy') startLive(); }, scoreboard() { ui.scoreboard(true, scoreboardData()); }, end(w) { endGame(w); }, kill(i = 0) { const e = soldiers.list.filter(x => x.team !== playerTeam)[i]; if (e && soldiers.damage(e, 999, new THREE.Vector3(0, 0, -1))) registerKill(me, e.entry, W().id, true); }, hurt(v) { hurt(v, soldiers.list[0]); }, drop: () => dropWeapon(), useAbility: k => { abilities.use(k); hud(); }, botCast(i, id) { const e = soldiers.list.filter(x => x.team !== playerTeam)[i]; if (e) abilities.botCast(e, id, P.clone()); }, get state() { return { feet, eyeH, crouching, ads, shotIndex }; }, get pos() { return [P.x, P.y, P.z]; }, setView(x, y, z, yd, pd) { P.set(x, y, z); feet = y - eyeHeight; yaw = THREE.MathUtils.degToRad(yd); pitch = THREE.MathUtils.degToRad(pd); }, get soldiers() { return soldiers; } };

// ---------- operator abilities ----------
abilities = new AbilitySystem({ scene, get colliders() { return colliders; }, soldiers: () => soldiers, playerTeam: () => playerTeam, eye: () => P, yaw: () => yaw, pitch: () => pitch, rayWorld, losClear, sfx: SFX,
  heal: n => { hp = Math.min(100, hp + n); hud(); },
  dash: () => { const f = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), r = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), d = new THREE.Vector3(); if (keys.KeyW) d.add(f); if (keys.KeyS) d.sub(f); if (keys.KeyD) d.add(r); if (keys.KeyA) d.sub(r); if (d.lengthSq() < .01) d.copy(f); d.normalize(); horizontalVelocity.set(d.x * 17, 0, d.z * 17); dashT = .2; },
  me: () => me, playerAlive: () => playerAlive && started && !ended, spotted: () => say('AN ENEMY DART SPOTTED YOU', 1500),
  hurtPlayer: (v, byE) => hurt(v, byE || null), damageBot: (e, v, owner) => { if (!e.dead && soldiers.damage(e, v, null)) registerKill(owner || me, e.entry, 'fire', false); },
  reveal: (e, t) => { e.revealT = Math.max(e.revealT || 0, t); }, flashPlayer: k => { flashK = Math.max(flashK, k * 2.2); } });

// ---------- loop ----------
const tmp = new THREE.Vector3();
let prev = performance.now(), idleT = 0;
camera.position.set(0, 16, 46); camera.lookAt(0, 2, 0);
function loop(t) {
  requestAnimationFrame(loop);
  const rawMs = t - prev, dt = Math.min(.033 * SIM, rawMs / 1000 * SIM); prev = t;
  renderer.info.reset(); adaptResolution(rawMs);
  env.update(dt, t, camera);
  if (started && !paused) {
    if (playerAlive) updateMovement(dt);
    recoil = THREE.MathUtils.damp(recoil, 0, 10, dt); shake = THREE.MathUtils.damp(shake, 0, 4, dt);
    const bobY = -Math.abs(Math.sin(stride)) * bobAmp + bobAmp * .5, bobX = Math.cos(stride) * bobAmp * .5, sh = shake * .06;
    camera.rotation.set(pitch + recoil * .6 + (Math.random() - .5) * sh, yaw, roll + bobX * .15, 'YXZ');
    const sx = bobX + (Math.random() - .5) * sh;
    camera.position.set(P.x + Math.cos(yaw) * sx, P.y + bobY - landDip + stepSmooth, P.z - Math.sin(yaw) * sx);
    swayX = THREE.MathUtils.damp(swayX, 0, 6, dt); swayY = THREE.MathUtils.damp(swayY, 0, 6, dt);
    const wcur = W();
    ads = THREE.MathUtils.damp(ads, adsHeld && !vm.reload && !wcur.melee ? 1 : 0, wcur.scope ? 16 : 12, dt);
    const vBase = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(settings.fov) / 2) / camera.aspect);
    const zoom = THREE.MathUtils.lerp(1, wcur.scope ? 4.2 : wcur.optic || 1.3, ads);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(vBase / 2) / zoom)); camera.updateProjectionMatrix();
    const scoped = wcur.scope && ads > .85; $('scope').style.display = scoped ? 'block' : 'none'; fpRig.visible = !scoped && playerAlive;
    if (!playerAlive) spectate(dt);
    spreadKick = THREE.MathUtils.damp(spreadKick, 0, 6, dt);
    if (performance.now() - lastShotAt > wcur.rate + 260) { patYaw = THREE.MathUtils.damp(patYaw, 0, 8, dt); patPitch = THREE.MathUtils.damp(patPitch, 0, 8, dt); }
    const openPx = (currentSpread(wcur) * 260 + spreadKick * 10) * (wcur.melee ? 0 : 1);
    drawCrosshair($('cross'), settings.cross, openPx); $('cross').style.opacity = !playerAlive ? 0 : wcur.scope ? 1 - ads : 1 - ads * .85;
    updateMatch(dt); updateMinimap(dt);
    if (mouseDown && wcur.auto) fire();
    if (burstLeft > 0 && performance.now() - lastShotAt >= (wcur.burstGap || 70)) fire(true);
    if (vm.cur?.parts?.warhead) vm.cur.parts.warhead.visible = wcur.ammo > 0;
    vm.update({ dt, speed: Math.hypot(horizontalVelocity.x, horizontalVelocity.z), sprint: false, grounded, swayX, swayY, bob: { x: bobX, y: bobY }, landDip, roll, ads });
    if (soldiers && !QA.has('freeze')) { enemyCtx.dt = dt; enemyCtx.now = t; camera.updateMatrixWorld(); _pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(_pv); enemyCtx.cam = camera.position; enemyCtx.frustum = frustum; enemyCtx.shadowDist = post.preset.soldierShadowDist; buildTargets(); soldiers.update(enemyCtx); botSounds(dt); botAbilities(dt); }
    if (vehicles && !QA.has('freeze')) vehicles.update(dt); updateRockets(dt);
    abilities?.update(dt); if (abilities && (abilities.cd.q > 0 || abilities.cd.e > 0)) { abTick -= dt; if (abTick <= 0) { abTick = .25; hud(); } }
    if (flashK > 0) { flashK = Math.max(0, flashK - dt * .9); ui.flash(Math.min(1, flashK)); }
    SFX.setListener(camera.position, yaw);
    if (playerBody) { playerBody.model.visible = playerAlive; playerBody.update(P.x, P.z, yaw, Math.hypot(horizontalVelocity.x, horizontalVelocity.z), dt); playerBody.model.position.y = feet; }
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
  for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i]; f.life -= dt; const k = 1 - f.life / f.max; f.s.scale.setScalar(f.size * (.4 + k * .9)); f.s.position.y += f.rise * dt; f.s.material.opacity = (f.fire ? 1 : .8) * (1 - k); if (f.life <= 0) { scene.remove(f.s); if (f.fire) f.s.material.dispose(); else puffPool.push(f.s); fx.splice(i, 1); } }
  for (let i = streaks.length - 1; i >= 0; i--) { const st = streaks[i]; st.at += dt * 420; if (st.at > st.len) { scene.remove(st.m); streakPool.push(st.m); streaks.splice(i, 1); continue; } st.m.position.copy(st.a).addScaledVector(st.d, Math.min(st.at + st.sl / 2, st.len - st.sl / 2)); }
  for (let i = shockwaves.length - 1; i >= 0; i--) { const w = shockwaves[i]; w.t += dt; const k = w.t / w.max; w.m.scale.setScalar(.5 + k * w.size); w.m.material.opacity = (1 - k) * .55; if (k >= 1) { scene.remove(w.m); w.m.material.dispose(); shockwaves.splice(i, 1); } }
  for (let i = tracers.length - 1; i >= 0; i--) { const tr = tracers[i]; tr.life -= dt; if (tr.life <= 0) { scene.remove(tr.l); tracerPool.push(tr.l); tracers.splice(i, 1); } }
  if (hitT > 0) { hitT -= dt; $('hitmark').style.opacity = 1; } else $('hitmark').style.opacity = 0;
  camera.updateMatrixWorld(); if (!started) fpRig.visible = false;
  if (!NORENDER) post.render(dt, fpScene, fpCamera);
  if (settings.fps) { fpsN++; if (t - fpsT > 500) { const i = renderer.info.render; $('fps').innerHTML = `${Math.round(fpsN * 1000 / (t - fpsT))} FPS <small>${emaMs.toFixed(1)} ms · ${Math.round(post.scale * 100)}% res · ${i.calls} draws · ${(i.triangles / 1000).toFixed(0)}k tris</small>`; fpsN = 0; fpsT = t; } }
}
let fpsN = 0, fpsT = 0, emaMs = 16, adaptT = 0;
const frustum = new THREE.Frustum(), _pv = new THREE.Matrix4();
renderer.info.autoReset = false;
// Adaptive resolution: keep ~60 fps by trading render resolution (60–100 % of the preset), checked every 1.5 s
function adaptResolution(ms) {
  if (!(ms > 0 && ms < 250)) return; emaMs += (ms - emaMs) * .05;
  if (!settings.adaptive || NORENDER) { if (post.scale !== 1) post.setScale(1); return; }
  adaptT += ms; if (adaptT < 1500) return; adaptT = 0;
  if (emaMs > 20) post.setScale(post.scale - .1); else if (emaMs < 13.5 && post.scale < 1) post.setScale(post.scale + .05);
}
let lastSec = -1, losT = 0;
let abTick = 0;
// Bots use their operator's abilities: heal when hurt, smoke or wall off a fight, flash or burn a corner, dart to find enemies, dash on a flank.
const AB_CD = { Easy: 2, Normal: 1.35, Hard: 1.1, Elite: .9 };
function botAbilities(dt) {
  if (mode === 'practice' || enemyCtx.frozen || !abilities || ended) return;
  const mul = AB_CD[settings.difficulty] || 1.35, now = performance.now();
  for (const e of soldiers.list) {
    const ag = e.agent; if (!ag || e.blindT > 0) continue;
    e.abCd.q -= dt; e.abCd.e -= dt; e.abThink = (e.abThink || 0) - dt; if (e.abThink > 0) continue; e.abThink = .45 + Math.random() * .5;
    const pos = e.holder.position, T = e.tgt && e.tgt.alive ? e.tgt : null, tp = T ? T.pos : null, see = e.spotT > .25;
    const dist = tp ? Math.hypot(tp.x - pos.x, tp.z - pos.z) : 99, recent = e.lastSeen && now - e.lastSeenT < 5000;
    const planted = mode === 'tactical' && phase === 'planted' && device, atkSide = mode === 'tactical' && e.team === teamOn('atk');
    for (const slot of ['q', 'e']) {
      if (e.abCd[slot] > 0) continue;
      const id = ag[slot]; let target = null;
      if (id === 'heal') { if (e.hp < (e.maxHp || 100) * .55) target = e.eye; }
      else if (id === 'smoke') {
        if (planted && !atkSide) { const d = pos.distanceTo(device.pos); if (d > 10 && d < 32) target = device.pos.clone().setY(1.5); }
        else if (tp && see && dist > 10 && dist < 38 && (e.hp < 75 || e.state === 'cover' || e.state === 'flank')) target = tp;
      } else if (id === 'flash') {
        if (tp && !see && recent && dist > 5 && dist < 24) target = e.lastSeen;
        else if (tp && see && dist > 8 && dist < 20 && Math.random() < .25) target = tp;
      } else if (id === 'fire') {
        if (planted && atkSide) { const d = pos.distanceTo(device.pos), threat = soldiers.list.some(o => o.team !== e.team && o.holder.position.distanceTo(device.pos) < 3) || (playerAlive && playerTeam !== e.team && Math.hypot(P.x - device.pos.x, P.z - device.pos.z) < 3); if (threat && d < 24) target = device.pos; }
        else if (tp && dist > 6 && dist < 22 && (see || recent) && Math.random() < .5) target = see ? tp : e.lastSeen;
      } else if (id === 'recon') {
        if (!see && !recent && Math.random() < .35) { const f = new THREE.Vector3(0, 0, 1).applyQuaternion(e.holder.quaternion); target = tp && dist < 40 ? tp : pos.clone().addScaledVector(f, 16).setY(1.5); }
      } else if (id === 'barrier') { if (tp && see && dist > 7 && dist < 35 && e.hp < 80) target = tp; }
      else if (id === 'dash') {
        if (tp && see && e.hp < 45) { const sx = -(tp.z - pos.z) / dist, sz = (tp.x - pos.x) / dist, k = Math.random() < .5 ? 1 : -1; target = new THREE.Vector3(pos.x + sx * k * 5, 1.5, pos.z + sz * k * 5); }
        else if (e.state === 'flank' && e.goal) target = e.goal;
      }
      if (target) { abilities.botCast(e, id, target.clone()); e.abCd[slot] = ABILITIES[id].cd * mul; break; }
    }
  }
}
function botSounds(dt) {
  for (const e of soldiers.list) {
    if (e.team === playerTeam || e.speed < 2.4) continue;
    const d = Math.hypot(e.holder.position.x - P.x, e.holder.position.z - P.z); if (d > 28) continue;
    e.stepAcc = (e.stepAcc || 0) + e.speed * dt; if (e.stepAcc > 1.7) { e.stepAcc = 0; SFX.playStep(surfaceAt(e.holder.position.x, e.holder.position.z, 0), e.holder.position); }
  }
}
function updateMatch(dt) {
  if (mode === 'waves') {
    phaseT -= dt;
    if (phase === 'buy' && phaseT <= 0) startLive();
    else if (phase === 'live' && phaseT <= 0) { phase = 'push'; say('HOSTILES ARE PUSHING', 1800); SFX.announce('Hostiles are pushing', 'alert'); for (const e of soldiers.list) { e.lastSeen = P.clone(); e.lastSeenT = performance.now(); if (e.state === 'patrol' || e.state === 'investigate' || e.state === 'hide') e.state = 'engage'; } }
    timerUI(phase === 'push' ? 0 : phaseT, phase === 'buy' ? 'BUY PHASE' : phase === 'push' ? 'PUSH' : 'LIVE', phase !== 'buy' && phaseT < 20);
  } else if (mode === 'practice') { if (lastSec !== -2) { lastSec = -2; ui.timer(null, 'PRACTICE'); } }
  else if (mode === 'dm' || mode === 'tdm') {
    matchT -= dt; respawnBots(dt);
    if (protectT > 0) { protectT -= dt; ui.objective(protectT > 0 ? 'SPAWN PROTECTION' : null, Math.max(0, protectT / 2.5)); }
    if (!playerAlive) { respawnT -= dt; if (respawnT <= 0) respawnPlayer(); }
    timerUI(matchT, mode === 'dm' ? 'FREE FOR ALL' : 'TEAM DEATHMATCH', matchT < 30);
    if (matchT <= 0 && !ended) { if (mode === 'dm') { const top = Math.max(...roster.map(r => r.kills)); endGame(me.kills >= top); } else endGame(teamScore.blue > teamScore.red); }
  } else if (mode === 'tactical') tacticalTick(dt);
  const p = nearestPickup(); ui.pickup(p ? `<kbd>F</kbd> Pick up ${WEAPONS.find(w => w.id === p.id).name}` : mode === 'tactical' && phase === 'planted' && playerTeam === teamOn('def') && playerAlive && device && Math.hypot(P.x - device.pos.x, P.z - device.pos.z) < 1.8 ? '<kbd>F</kbd> Hold to defuse the charge' : mode === 'tactical' && cur === 'device' ? (inSite(P, 'A') || inSite(P, 'B') ? 'Hold <kbd>LMB</kbd> to plant the charge' : 'Carry the charge to site A or B') : '');
}
function timerUI(sec, label, urgent) { const s = Math.ceil(Math.max(0, sec)); if (s !== lastSec) { lastSec = s; ui.timer(sec, label, urgent); hud(); } }
function tacticalTick(dt) {
  phaseT -= dt; if (phase !== 'buy') roundElapsed += dt;
  enemyCtx.frozen = phase === 'buy' || phase === 'end';
  if (phase === 'buy') {
    const B = BASE[sideOf.blue], dx = P.x - B.x, dz = P.z - B.z, d = Math.hypot(dx, dz); if (d > 9) { P.x = B.x + dx / d * 9; P.z = B.z + dz / d * 9; }
    if (phaseT <= 0) { phase = 'live'; phaseT = 100; lastSec = -1; if (ui.buyOpen) closeBuy(); SFX.announce('Round start', 'alert'); say('ROUND START', 1200); return; }
    timerUI(phaseT, 'BUY PHASE', false); return;
  }
  if (phase === 'end') { timerUI(phaseT, 'ROUND OVER', false); if (phaseT <= 0) nextRoundOrEnd(); return; }
  // charge: carried / dropped / planted
  if (device.state === 'carried' && device.holder && !device.holder.isPlayer && device.holder.e && device.holder.e.dead) dropDevice(device.holder.e.holder.position.clone());
  if (device.state === 'dropped') {
    if (playerAlive && playerTeam === teamOn('atk') && Math.hypot(P.x - device.pos.x, P.z - device.pos.z) < 1.5) { device.state = 'carried'; device.holder = me; device.mesh.visible = false; slots.device = 'charge'; say('YOU HAVE THE CHARGE', 1400); hud(); }
    else for (const e of soldiers.list) if (e.team === teamOn('atk') && e.holder.position.distanceTo(device.pos) < 1.3) { device.state = 'carried'; device.holder = e.entry; device.mesh.visible = false; break; }
  }
  // player planting
  const still = Math.hypot(horizontalVelocity.x, horizontalVelocity.z) < .8 && grounded;
  if (phase === 'live' && playerAlive && cur === 'device' && mouseDown && still && (inSite(P, 'A') || inSite(P, 'B'))) { plantT += dt; ui.objective('PLANTING', plantT / 4); if (plantT >= 4) { plantT = 0; ui.objective(null); plantAt(new THREE.Vector3(P.x, 0, P.z), me); } }
  else if (plantT > 0) { plantT = 0; ui.objective(null); }
  if (phase === 'planted') {
    const playerDefusing = playerAlive && playerTeam === teamOn('def') && keys.KeyF && still && Math.hypot(P.x - device.pos.x, P.z - device.pos.z) < 1.8;
    if (playerDefusing) { device.defuseT += dt; device.defusingNow = true; ui.objective('DEFUSING', device.defuseT / 7); if (device.defuseT >= 7) { ui.objective(null); defused(me); return; } }
    else if (!device.defusingNow) { device.defuseT = 0; ui.objective(null); }
    device.defusingNow = false;
    device.timer -= dt; device.beepT -= dt;
    const urgent = device.timer < 10; if (device.beepT <= 0) { device.beepT = urgent ? .35 : device.timer < 20 ? .7 : 1.2; SFX.playBeep(urgent, device.pos); const l = device.mesh.userData.light; l.intensity = 6; setTimeout(() => l.intensity = 0, 90); }
    timerUI(device.timer, 'CHARGE PLANTED', true);
    if (device.timer <= 0) { detonate(); return; }
  } else {
    timerUI(phaseT, 'LIVE', phaseT < 20);
    if (phaseT <= 0) { roundEnd(teamOn('def'), 'TIME RAN OUT'); return; }
  }
  checkElimination();
}
const pings = [];
function updateMinimap(dt) {
  if (!minimap || !soldiers) return;
  losT -= dt; const check = losT <= 0; if (check) losT = .2;
  const dots = [];
  for (const e of soldiers.list) {
    if (e.team === playerTeam) continue;
    if (check) { const head = e.holder.position.clone(); head.y = 1.5; if (playerAlive && P.distanceTo(head) < 60 && losClear(P, head)) e.revealT = Math.max(e.revealT || 0, .6); }
    if ((e.revealT || 0) > 0) { e.revealT -= dt; dots.push({ x: e.holder.position.x, z: e.holder.position.z, a: Math.min(1, e.revealT * 2) }); }
  }
  for (let i = pings.length - 1; i >= 0; i--) { pings[i].a -= dt * .8; if (pings[i].a <= 0) pings.splice(i, 1); }
  const allies = soldiers.list.filter(e => e.team === playerTeam).map(e => ({ x: e.holder.position.x, z: e.holder.position.z }));
  const objs = device && (device.state === 'planted' || device.state === 'dropped') && (device.state === 'planted' || playerTeam === teamOn('atk')) ? [{ x: device.pos.x, z: device.pos.z, color: device.state === 'planted' ? '#ff5a3a' : '#ffc35a' }] : [];
  const nr = minimap.draw(playerAlive ? P.x : camera.position.x, playerAlive ? P.z : camera.position.z, yaw, dots, pings, allies, objs);
  const n = document.querySelector('.mini-n'); if (n) { n.style.left = (110 + Math.sin(-nr) * 100) + 'px'; n.style.top = (104 - Math.cos(-nr) * 100) + 'px'; n.style.transform = 'translate(-50%,0)'; }
}
requestAnimationFrame(loop);
addEventListener('resize', () => { camera.aspect = fpCamera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); fpCamera.updateProjectionMatrix(); post.resize(); });

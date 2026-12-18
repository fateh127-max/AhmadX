// AhmadX v5 — realistic look: rigged human soldiers, PBR scenery, HDR sky lighting.
// Movement, jumping and collision rules are carried over from v4.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import './style-fixed.css';
import './v5/style-v5.css';
import { setMaxAnisotropy } from './v5/textures.js';
import { buildWorld } from './v5/world.js';
import { SoldierSystem } from './v5/soldiers.js';
import { buildWeapon } from './v5/weapons.js';
import * as SFX from './v5/audio.js';

const app = document.getElementById('app');
app.innerHTML = `<div id="hud"><div class="panel brand">AHMAD<span>X</span> • TACTICAL COURTYARD</div><div class="panel score">SCORE <b id="score">0</b> • WAVE <b id="wave">1</b></div><div class="panel help">WASD move • Shift sprint • Space jump • Mouse look • Click fire • 1–6 weapons • R reload • H heal • G graphics</div><div id="msg"></div><div class="panel health">HEALTH <b id="hp">100</b><div class="bar"><div id="hpFill"></div></div><div class="heal">Healing drink: <b id="heals">3</b> • H</div></div><div class="panel weapon"><div class="eyebrow">CURRENT WEAPON</div><div id="weaponName">Glock 17</div><div id="ammo">17 <small>/ 85</small></div></div><div id="slots"></div><div id="cross"></div><div id="hitmark"></div><div id="damage"></div></div><div id="menu" class="menu"><div class="card"><div class="logo">AHMAD<span>X</span></div><div class="sub">Realistic 3D tactical FPS. Enemy soldiers walk, run, take cover and shoot back, and walls stop bullets. Click Start, then click the arena if your mouse is not captured.</div><div class="grid"><div class="key"><b>W A S D</b> — move</div><div class="key"><b>Shift</b> — sprint</div><div class="key"><b>Space</b> — jump</div><div class="key"><b>Mouse</b> — look / aim</div><div class="key"><b>Left click</b> — fire</div><div class="key"><b>1–6</b> — knife to bazooka</div><div class="key"><b>R</b> — reload</div><div class="key"><b>H</b> — healing drink</div></div><button id="startBtn" disabled>LOADING…</button><div class="loadbar"><div id="loadFill"></div></div></div></div>`;
const $ = id => document.getElementById(id);

// ---------- renderer / quality ----------
const lowSpec = matchMedia('(pointer: coarse)').matches || innerWidth < 820 || (navigator.hardwareConcurrency || 8) <= 4;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbfc8cf);
scene.fog = new THREE.FogExp2(0xcfc7b9, .0065);
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, .05, 400);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, lowSpec ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
app.prepend(renderer.domElement);
setMaxAnisotropy(renderer.capabilities.getMaxAnisotropy());

const hemi = new THREE.HemisphereLight(0xdfe9f5, 0x6b5640, .45); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0dc, 3.1);
sun.position.set(-20, 32, 14); sun.castShadow = true;
sun.shadow.mapSize.set(lowSpec ? 1024 : 2048, lowSpec ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -36, right: 36, top: 36, bottom: -36, near: 1, far: 100 });
sun.shadow.camera.layers.enable(1); // player body casts a shadow but isn't drawn
sun.shadow.bias = -.0003; sun.shadow.normalBias = .03; sun.target.position.set(0, 0, -6);
scene.add(sun, sun.target);

let composer = null, gtao = null, highGfx = !lowSpec;
function setupComposer() {
  try {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    gtao = new GTAOPass(scene, camera, innerWidth, innerHeight);
    gtao.updateGtaoMaterial({ radius: .6, distanceExponent: 1.5, thickness: 1.2, scale: 1 });
    gtao.blendIntensity = .85;
    composer.addPass(gtao); composer.addPass(new OutputPass());
  } catch (err) { console.warn('AO disabled', err); composer = null; highGfx = false; }
}

// ---------- world ----------
// Textures are generated in code, so build after the menu has painted.
const colliders = [], worldMeshes = [];
let dust = null;
setTimeout(() => {
  const before = new Set(scene.children);
  colliders.push(...buildWorld(scene, { lowSpec }).colliders);
  for (const c of scene.children) if (!before.has(c)) c.traverse(o => { if (o.isMesh) worldMeshes.push(o); });
  if (!lowSpec) { // sunlit dust drifting in the air
    const n = 500, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = (Math.random() - .5) * 46; arr[i * 3 + 1] = Math.random() * 7 + .3; arr[i * 3 + 2] = -28 + Math.random() * 48; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    dust = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xfff2d8, size: .035, transparent: true, opacity: .45, depthWrite: false }));
    scene.add(dust);
  }
  markReady();
}, 60);

// ---------- loading ----------
const manager = new THREE.LoadingManager();
manager.onProgress = (_, done, total) => { $('loadFill').style.width = Math.round(done / total * 100) + '%'; };
let soldiers = null, ready = 0;
function markReady() { if (++ready === 3) { $('startBtn').disabled = false; $('startBtn').textContent = 'START AHMADX'; spawnWave(); } }
new HDRLoader(manager).load('/assets/hdri/quarry_01_1k.hdr', tex => {
  tex.mapping = THREE.EquirectangularReflectionMapping;
  scene.background = tex; scene.environment = tex;
  scene.backgroundIntensity = .95; scene.environmentIntensity = .75; scene.backgroundRotation.y = scene.environmentRotation.y = 1.2;
  markReady();
}, undefined, () => markReady());
let playerBody = null;
new GLTFLoader(manager).load('/assets/models/soldier.glb', gltf => { soldiers = new SoldierSystem(scene, gltf, { lowSpec }); playerBody = soldiers.makePlayerBody(); markReady(); },
  undefined, err => { $('startBtn').textContent = 'COULD NOT LOAD'; console.error(err); });

// ---------- game state ----------
const weapons = [
  { name: 'Combat Knife', mag: 999, ammo: 999, res: 999, damage: 70, rate: 420, range: 2.2, type: 'melee', sfx: 'melee', recoil: .0 },
  { name: 'Glock 17', mag: 17, ammo: 17, res: 85, damage: 34, rate: 220, range: 90, type: 'gun', sfx: 'gun', recoil: .018 },
  { name: 'MX-4 Rifle', mag: 30, ammo: 30, res: 150, damage: 25, rate: 95, range: 120, type: 'gun', sfx: 'rifle', recoil: .011 },
  { name: 'Pump Shotgun', mag: 8, ammo: 8, res: 40, damage: 17, rate: 650, range: 40, type: 'shotgun', sfx: 'shotgun', recoil: .05 },
  { name: 'SR-1 Sniper', mag: 5, ammo: 5, res: 25, damage: 125, rate: 1050, range: 160, type: 'gun', sfx: 'sniper', recoil: .07 },
  { name: 'BX-9 Bazooka', mag: 1, ammo: 1, res: 6, damage: 175, rate: 1600, range: 130, type: 'rocket', sfx: 'rocket', recoil: .06 },
];
let wi = 1, score = 0, wave = 1, hp = 100, heals = 3, lastShot = 0, reloading = false, started = false, locked = false, yaw = 0, pitch = 0;
const keys = {}, rockets = [];
weapons.forEach((w, i) => { const s = document.createElement('div'); s.id = 'slot' + i; s.className = 'slot'; s.textContent = (i + 1) + ' ' + w.name; $('slots').appendChild(s); });
function hud() { const w = weapons[wi]; $('weaponName').textContent = w.name; $('ammo').innerHTML = (w.type === 'melee' ? '∞' : w.ammo) + ` <small>/ ${w.type === 'melee' ? '∞' : w.res}</small>`; $('score').textContent = score; $('wave').textContent = wave; $('hp').textContent = Math.ceil(hp); $('hpFill').style.width = Math.max(0, hp) + '%'; $('heals').textContent = heals; weapons.forEach((_, i) => $('slot' + i).className = 'slot' + (i === wi ? ' active' : '')); }
hud();
function say(t, ms = 850) { $('msg').textContent = t; setTimeout(() => { if ($('msg').textContent === t) $('msg').textContent = ''; }, ms); }

// ---------- first-person weapon ----------
const weaponGroup = new THREE.Group(); camera.add(weaponGroup); scene.add(camera);
weaponGroup.scale.setScalar(.72);
const WEAPON_REST = new THREE.Vector3(-.02, -.02, -.05);
weaponGroup.position.copy(WEAPON_REST);
const flashTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,235,1)'); g.addColorStop(.3, 'rgba(255,200,110,.85)'); g.addColorStop(1, 'rgba(255,110,20,0)'); x.fillStyle = g; x.beginPath(); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, r = i % 2 ? 11 : 32; x.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } x.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const muzzleFlash = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, opacity: 0 }));
muzzleFlash.renderOrder = 10;
const muzzleLight = new THREE.PointLight(0xffb060, 0, 9, 2); scene.add(muzzleLight);
let flashT = 0;
function rebuildWeapon() {
  weaponGroup.clear(); const g = buildWeapon(weapons[wi].name); weaponGroup.add(g);
  g.userData.muzzle.add(muzzleFlash); muzzleFlash.scale.setScalar(weapons[wi].type === 'shotgun' ? .55 : .4);
}
rebuildWeapon();

// ---------- effects: impacts, tracers, explosions ----------
const puffTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return t; })();
const decalMat = new THREE.MeshBasicMaterial({ color: 0x0d0b09, transparent: true, opacity: .8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
const decalGeo = new THREE.CircleGeometry(.045, 10);
const fx = [], decals = [];
function puff(pos, color, size = .35, life = .5, rise = .4) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color, transparent: true, depthWrite: false, opacity: .8 }));
  s.position.copy(pos); s.scale.setScalar(size * .4); scene.add(s); fx.push({ s, life, max: life, size, rise });
}
function impact(hit) {
  const n = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
  puff(hit.point.clone().addScaledVector(n, .05), 0xc8b8a0, .5, .6);
  const d = new THREE.Mesh(decalGeo, decalMat); d.position.copy(hit.point).addScaledVector(n, .01); d.lookAt(d.position.clone().add(n)); scene.add(d); decals.push(d);
  if (decals.length > 60) scene.remove(decals.shift());
}
const tracerMat = new THREE.LineBasicMaterial({ color: 0xffe3a0, transparent: true, opacity: .9 });
const tracers = [];
function tracer(a, b) { const g = new THREE.BufferGeometry().setFromPoints([a, b]); const l = new THREE.Line(g, tracerMat); scene.add(l); tracers.push({ l, life: .05 }); }
const boomLight = new THREE.PointLight(0xffa040, 0, 26, 2); scene.add(boomLight);
let shake = 0;
function explosion(pos) {
  boomLight.position.copy(pos).y += 1; boomLight.intensity = 260;
  for (let i = 0; i < 7; i++) puff(pos.clone().add(new THREE.Vector3((Math.random() - .5) * 1.5, Math.random() * 1.2 + .3, (Math.random() - .5) * 1.5)), i < 3 ? 0xffb050 : 0x6b625a, 3 + Math.random() * 2, 1.1 + Math.random() * .6, 1.2);
  const dist = pos.distanceTo(P); shake = Math.max(shake, Math.max(0, 1 - dist / 25)); SFX.playExplosion(dist);
}

// ---------- player movement / physics (v4 rules) ----------
const playerRadius = .48, eyeHeight = 1.7;
const P = new THREE.Vector3(0, eyeHeight, 18); // eye position, authoritative
const horizontalVelocity = new THREE.Vector3();
let verticalVelocity = 0, grounded = true;
let stride = 0, bobAmp = 0, landDip = 0, roll = 0, recoil = 0, lastStep = 0, swayX = 0, swayY = 0;
function blocked(x, z, r = playerRadius) { if (x < -23.8 || x > 23.8 || z < -28.2 || z > 20.5) return true; for (const b of colliders) { if (x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r) return true; } return false; }
function resetPlayer() { P.set(0, eyeHeight, 18); horizontalVelocity.set(0, 0, 0); verticalVelocity = 0; grounded = true; yaw = 0; pitch = 0; }
function tryMove(dx, dz) { let nx = P.x + dx; if (!blocked(nx, P.z)) P.x = nx; const nz = P.z + dz; if (!blocked(P.x, nz)) P.z = nz; }
function updateMovement(dt) {
  // v4 had these mirrored, so W/A/S/D drifted once you turned; now they follow where you look
  const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const wish = new THREE.Vector3();
  if (keys.KeyW) wish.add(forward); if (keys.KeyS) wish.sub(forward); if (keys.KeyD) wish.add(right); if (keys.KeyA) wish.sub(right);
  if (wish.lengthSq() > 0) wish.normalize();
  const sprint = keys.ShiftLeft || keys.ShiftRight;
  const targetSpeed = sprint ? 8.2 : 5.4;
  const target = wish.multiplyScalar(targetSpeed);
  const accel = grounded ? 18 : 7;
  horizontalVelocity.x = THREE.MathUtils.damp(horizontalVelocity.x, target.x, accel, dt);
  horizontalVelocity.z = THREE.MathUtils.damp(horizontalVelocity.z, target.z, accel, dt);
  tryMove(horizontalVelocity.x * dt, horizontalVelocity.z * dt);
  verticalVelocity -= 20 * dt; P.y += verticalVelocity * dt;
  if (P.y <= eyeHeight) {
    if (!grounded && verticalVelocity < -3) { landDip = Math.min(.22, -verticalVelocity * .022); SFX.playLand(-verticalVelocity); }
    P.y = eyeHeight; verticalVelocity = 0; grounded = true;
  } else grounded = false;

  // human-like camera: footstep bob, landing dip, slight lean when strafing
  const speed = Math.hypot(horizontalVelocity.x, horizontalVelocity.z);
  bobAmp = THREE.MathUtils.damp(bobAmp, grounded ? Math.min(1, speed / 5.4) * (sprint ? .062 : .038) : 0, 10, dt);
  stride += speed * dt / (sprint ? .95 : .78) * Math.PI;
  const step = Math.floor(stride / Math.PI);
  if (grounded && speed > 1.2 && step !== lastStep) SFX.playStep(sprint);
  lastStep = step;
  landDip = THREE.MathUtils.damp(landDip, 0, 7, dt);
  const sideVel = horizontalVelocity.dot(right);
  roll = THREE.MathUtils.damp(roll, -sideVel * .0045, 8, dt);
}

// ---------- shooting ----------
const ray = new THREE.Raycaster();
function aimDir(spread = 0) { const d = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')); d.x += (Math.random() - .5) * spread; d.y += (Math.random() - .5) * spread; d.z += (Math.random() - .5) * spread; return d.normalize(); }
function addScore(n) { score += n; hud(); }
function checkWave() { if (soldiers && !soldiers.list.length) { wave++; hud(); setTimeout(spawnWave, 1400); } }
function hitScan(dmg, range, spread) {
  if (!soldiers) return;
  const dir = aimDir(spread); ray.set(P, dir); ray.far = range;
  const hits = ray.intersectObjects([...soldiers.hitMeshes(), ...worldMeshes], false);
  const h = hits[0]; if (!h) return;
  const e = h.object.userData.enemy;
  if (e && !e.dead) {
    const head = h.object.userData.part === 'head';
    puff(h.point, 0x7a1e1a, .35, .35, .1); SFX.playHit(); showHit(head);
    if (soldiers.damage(e, dmg * (head ? 1.65 : 1), dir)) { addScore(head ? 150 : 100); checkWave(); }
  } else if (!e) impact(h);
}
let hitT = 0; function showHit(head) { hitT = .12; $('hitmark').className = head ? 'head' : ''; }
function fire() {
  if (!started || reloading) return;
  const w = weapons[wi], now = performance.now(); if (now - lastShot < w.rate) return; lastShot = now;
  if (w.type !== 'melee' && w.ammo <= 0) { reload(); return; }
  if (w.type !== 'melee') { w.ammo--; flashT = .05; recoil += w.recoil; pitch = Math.min(.72, pitch + w.recoil * .35); }
  weaponGroup.position.z += w.type === 'melee' ? -.06 : .05; SFX.playShot(w.sfx);
  if (w.type === 'rocket') {
    const dir = aimDir(.004);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(.05, .07, .5, 10).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3d4430, roughness: .5, metalness: .4, emissive: 0x000000 }));
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, color: 0xffa040, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); glow.scale.setScalar(.6); glow.position.z = .3; m.add(glow);
    m.position.copy(P).add(dir.clone().multiplyScalar(.9)); m.lookAt(m.position.clone().sub(dir)); scene.add(m); rockets.push({ m, v: dir.multiplyScalar(30), life: 4, trailT: 0 });
  } else if (w.type === 'shotgun') { for (let i = 0; i < 8; i++) hitScan(w.damage, w.range, .10); }
  else hitScan(w.damage, w.range, w.type === 'melee' ? 0 : .010);
  hud();
}
function reload() { const w = weapons[wi]; if (reloading || w.type === 'melee' || w.ammo === w.mag || w.res <= 0) return; reloading = true; say('RELOADING...'); setTimeout(() => { const n = Math.min(w.mag - w.ammo, w.res); w.ammo += n; w.res -= n; reloading = false; hud(); }, 900); }
function heal() { if (heals <= 0 || hp >= 100) return; heals--; hp = Math.min(100, hp + 45); say('HEALING +45'); hud(); }
function hurt(v) { hp = Math.max(0, hp - v); $('damage').style.background = 'radial-gradient(circle, rgba(255,0,0,0) 40%, rgba(170,0,0,.45))'; setTimeout(() => $('damage').style.background = 'rgba(255,0,0,0)', 120); if (hp <= 0) { hp = 100; heals = 3; resetPlayer(); say('RESPAWNED'); } hud(); }

// ---------- enemies ----------
function segBlocked(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  for (const c of colliders) {
    if (c.h < 1.3) continue;
    let t0 = 0, t1 = 1;
    for (const [p, d, lo, hi] of [[a.x, dx, c.minX, c.maxX], [a.z, dz, c.minZ, c.maxZ]]) {
      if (Math.abs(d) < 1e-6) { if (p < lo || p > hi) { t0 = 2; break; } continue; }
      let ta = (lo - p) / d, tb = (hi - p) / d; if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) break;
    }
    if (t0 <= t1 && t0 < 1) return true;
  }
  return false;
}
function enemyMove(e, dx, dz) {
  const p = e.holder.position, r = .4; let moved = false;
  const free = (x, z) => { if (blocked(x, z, r)) return false; if ((x - P.x) ** 2 + (z - P.z) ** 2 < 1.1) return false; for (const o of soldiers.list) { if (o !== e && (x - o.holder.position.x) ** 2 + (z - o.holder.position.z) ** 2 < .75) return false; } return true; };
  if (free(p.x + dx, p.z)) { p.x += dx; moved = Math.abs(dx) > 1e-5 || moved; }
  if (free(p.x, p.z + dz)) { p.z += dz; moved = Math.abs(dz) > 1e-5 || moved; }
  return moved;
}
const enemyCtx = {
  player: P, dt: 0, now: 0, losClear: (a, b) => !segBlocked(a, b), move: enemyMove,
  findCover: (e) => {
    const p = e.holder.position; let best = null, bd = 14;
    for (const c of colliders) {
      if (c.h < 1.3 || c.maxX - c.minX > 30 || c.maxZ - c.minZ > 30) continue;
      const cx = (c.minX + c.maxX) / 2, cz = (c.minZ + c.maxZ) / 2, hx = (c.maxX - c.minX) / 2 + .9, hz = (c.maxZ - c.minZ) / 2 + .9;
      for (let k = 0; k < 12; k++) {
        const a = k / 12 * Math.PI * 2, x = cx + Math.cos(a) * hx, z = cz + Math.sin(a) * hz;
        if (blocked(x, z, .45)) continue;
        const d = Math.hypot(x - p.x, z - p.z); if (d > bd) continue;
        if (segBlocked(new THREE.Vector3(x, 1.45, z), P)) { best = new THREE.Vector3(x, 0, z); bd = d; }
      }
    }
    return best;
  },
  onShoot: (e, hit, dist) => {
    SFX.playEnemyShot(dist);
    const from = new THREE.Vector3(); e.gun.userData.muzzle.getWorldPosition(from);
    const to = P.clone().add(new THREE.Vector3(0, -.2, 0));
    if (!hit) to.add(new THREE.Vector3((Math.random() - .5) * 2.4, (Math.random() - .3) * 1.4, (Math.random() - .5) * 2.4));
    tracer(from, from.clone().lerp(to, .85));
    if (hit) hurt(4 + Math.random() * 5);
  },
};
function spawnWave() {
  if (!soldiers) return; soldiers.clear();
  const n = Math.min(5 + wave, 10);
  for (let i = 0; i < n; i++) {
    let x = 0, z = 0;
    for (let k = 0; k < 40; k++) {
      const lane = (i % 5) - 2; x = lane * 4 + (Math.random() - .5) * 2.5; z = -10 - Math.floor(i / 5) * 7 - Math.random() * 6;
      if (!blocked(x, z, .6) && soldiers.list.every(o => o.holder.position.distanceTo(new THREE.Vector3(x, 0, z)) > 1.4)) break;
    }
    soldiers.spawn(x, z);
  }
  say('WAVE ' + wave, 1200);
}

// ---------- input ----------
$('startBtn').addEventListener('click', () => {
  if ($('startBtn').disabled) return;
  started = true; $('menu').style.display = 'none'; resetPlayer(); SFX.initAudio(); say('MISSION START');
  if (highGfx && !composer) setupComposer();
  try { renderer.domElement.requestPointerLock?.(); } catch (_) { }
});
renderer.domElement.addEventListener('click', () => { if (started && !locked) { try { renderer.domElement.requestPointerLock?.(); } catch (_) { } } });
document.addEventListener('pointerlockchange', () => locked = document.pointerLockElement === renderer.domElement);
document.addEventListener('mousemove', e => { if (!started || !locked) return; yaw -= e.movementX * .002; pitch -= e.movementY * .002; pitch = Math.max(-.72, Math.min(.72, pitch)); swayX += e.movementX * .00012; swayY += e.movementY * .00012; });
document.addEventListener('mousedown', e => { if (e.button === 0 && started) fire(); });
document.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'Space' && started && grounded) { verticalVelocity = 7.2; grounded = false; e.preventDefault(); }
  if (e.code === 'KeyR') reload(); if (e.code === 'KeyH') heal();
  if (e.code === 'KeyG' && started) { highGfx = !highGfx; if (highGfx && !composer) setupComposer(); say(highGfx ? 'HIGH GRAPHICS' : 'FAST GRAPHICS'); }
  if (/^Digit[1-6]$/.test(e.code)) { wi = +e.code.slice(-1) - 1; reloading = false; rebuildWeapon(); hud(); }
});
document.addEventListener('keyup', e => keys[e.code] = false);

// ---------- loop ----------
const tmp = new THREE.Vector3();
let prev = performance.now(), idleT = 0;
camera.position.set(0, 2.2, 14); camera.lookAt(0, 1.4, -10);
function loop(t) {
  requestAnimationFrame(loop);
  const dt = Math.min(.033, (t - prev) / 1000); prev = t;
  if (started) {
    updateMovement(dt);
    recoil = THREE.MathUtils.damp(recoil, 0, 10, dt); shake = THREE.MathUtils.damp(shake, 0, 4, dt);
    const bobY = -Math.abs(Math.sin(stride)) * bobAmp + bobAmp * .5, bobX = Math.cos(stride) * bobAmp * .5;
    const sh = shake * .06;
    camera.rotation.set(pitch + recoil * .6 + (Math.random() - .5) * sh, yaw, roll + bobX * .15, 'YXZ');
    const sx = bobX + (Math.random() - .5) * sh;
    camera.position.set(P.x + Math.cos(yaw) * sx, P.y + bobY - landDip, P.z + Math.sin(yaw) * sx);
    swayX = THREE.MathUtils.damp(swayX, 0, 6, dt); swayY = THREE.MathUtils.damp(swayY, 0, 6, dt);
    tmp.copy(WEAPON_REST).add(new THREE.Vector3(-swayX - bobX * .25, swayY + bobY * .35 - landDip * .3, recoil * .6));
    weaponGroup.position.lerp(tmp, .25); weaponGroup.rotation.set(recoil * 1.2, -swayX * 2, roll * .5);

    if (soldiers) { enemyCtx.dt = dt; enemyCtx.now = t; soldiers.update(enemyCtx); }
    if (playerBody) playerBody.update(P.x, P.z, yaw, Math.hypot(horizontalVelocity.x, horizontalVelocity.z), dt);

    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i]; const step = r.v.clone().multiplyScalar(dt);
      ray.set(r.m.position, r.v.clone().normalize()); ray.far = step.length() + .2;
      const targets = soldiers ? [...soldiers.hitMeshes(), ...worldMeshes] : worldMeshes;
      const h = ray.intersectObjects(targets, false)[0];
      r.m.position.add(step); r.life -= dt; r.trailT -= dt;
      if (r.trailT <= 0) { puff(r.m.position.clone(), 0xb9b2a8, .7, .7, .3); r.trailT = .03; }
      if (h || r.life <= 0) {
        const at = h ? h.point : r.m.position; explosion(at);
        if (soldiers) for (const e of [...soldiers.list]) { const d = e.holder.position.distanceTo(at); if (d < 6) { if (soldiers.damage(e, Math.max(30, 175 * (1 - d / 6)), e.holder.position.clone().sub(at).normalize())) addScore(100); } }
        if (P.distanceTo(at) < 4) hurt(18 * (1 - P.distanceTo(at) / 4));
        scene.remove(r.m); rockets.splice(i, 1); checkWave();
      }
    }
  } else if (soldiers) { // attract mode behind the menu: soldiers idle
    idleT += dt; camera.position.set(Math.sin(idleT * .05) * 6, 2.2, 14); camera.lookAt(0, 1.4, -10);
    for (const e of soldiers.list) e.mixer.update(dt);
  }

  // effects
  if (dust) { const pa = dust.geometry.attributes.position; for (let i = 0; i < pa.count; i++) { pa.setY(i, pa.getY(i) + Math.sin(t * .0004 + i) * dt * .05); pa.setX(i, pa.getX(i) + dt * .08); if (pa.getX(i) > 23) pa.setX(i, -23); } pa.needsUpdate = true; }
  if (flashT > 0) { flashT -= dt; muzzleFlash.material.opacity = 1; muzzleFlash.material.rotation = Math.random() * 6; muzzleFlash.getWorldPosition(muzzleLight.position); muzzleLight.intensity = 18; }
  else { muzzleFlash.material.opacity = 0; muzzleLight.intensity = 0; }
  boomLight.intensity = THREE.MathUtils.damp(boomLight.intensity, 0, 6, dt);
  for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i]; f.life -= dt; const k = 1 - f.life / f.max; f.s.scale.setScalar(f.size * (.4 + k * .9)); f.s.position.y += f.rise * dt; f.s.material.opacity = .8 * (1 - k); if (f.life <= 0) { scene.remove(f.s); f.s.material.dispose(); fx.splice(i, 1); } }
  for (let i = tracers.length - 1; i >= 0; i--) { const tr = tracers[i]; tr.life -= dt; if (tr.life <= 0) { scene.remove(tr.l); tr.l.geometry.dispose(); tracers.splice(i, 1); } }
  if (hitT > 0) { hitT -= dt; $('hitmark').style.opacity = 1; } else $('hitmark').style.opacity = 0;

  if (highGfx && composer && started) composer.render(dt); else renderer.render(scene, camera);
}
requestAnimationFrame(loop);
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); if (composer) { composer.setSize(innerWidth, innerHeight); } });

// Enemy vehicles: an attack helicopter that circles and strafes, and a tank that drives on wide streets.
// Original procedural models. Both can be destroyed; rockets do the most damage.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { NavGrid } from './nav.js';

const std = o => new THREE.MeshStandardMaterial({ roughness: .55, metalness: .35, ...o });
let MATS = null;
function mats(desert) {
  if (MATS && MATS.desert === desert) return MATS;
  MATS = {
    desert,
    hull: std({ color: desert ? 0x8b7a55 : 0x4b5640, roughness: .6, metalness: .3 }),
    hullDark: std({ color: desert ? 0x5e523a : 0x2f3629, roughness: .65 }),
    metal: std({ color: 0x2b2e31, roughness: .35, metalness: .85 }),
    track: std({ color: 0x1b1c1d, roughness: .85, metalness: .2 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x1a2a38, roughness: .05, metalness: .9, transparent: true, opacity: .85 }),
    rotor: std({ color: 0x1c1e20, roughness: .5, metalness: .4 }),
    blur: new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: .16, depthWrite: false, side: THREE.DoubleSide }),
    light: new THREE.MeshBasicMaterial({ color: 0xff3a2a }),
    wreck: std({ color: 0x1a1714, roughness: 1, metalness: .1 }),
  };
  return MATS;
}
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o; };

function buildHeli(M) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  // narrow tandem-seat gunship fuselage (nose toward -Z)
  const fus = new THREE.CapsuleGeometry(1.05, 4.2, 6, 16); fus.rotateX(Math.PI / 2); fus.scale(.85, 1, 1); body.add(mesh(fus, M.hull, 0, 0, 0));
  const can = new THREE.SphereGeometry(.95, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2); can.scale(.72, .75, 2.1); body.add(mesh(can, M.glass, 0, .45, -1.3));
  body.add(mesh(new THREE.BoxGeometry(.05, .5, 1.4), M.hullDark, 0, .95, -1.3));
  const boom = new THREE.CylinderGeometry(.22, .55, 5.2, 12); boom.rotateX(Math.PI / 2); body.add(mesh(boom, M.hull, 0, .25, 4.6));
  const fin = new THREE.BoxGeometry(.12, 1.9, 1.1); const f = mesh(fin, M.hull, 0, 1.1, 6.9); f.rotation.x = -.35; body.add(f);
  body.add(mesh(new THREE.BoxGeometry(2.2, .08, .6), M.hull, 0, .35, 6.4));
  const tailRotor = new THREE.Group(); for (let i = 0; i < 2; i++) { const b = mesh(new THREE.BoxGeometry(.04, 1.5, .14), M.rotor); b.rotation.x = i * Math.PI / 2; tailRotor.add(b); } tailRotor.position.set(.2, 1.4, 7.1); body.add(tailRotor);
  // engine housing, rotor mast and four blades
  body.add(mesh(new RoundedBoxGeometry(1.3, .7, 2.6, 2, .25), M.hullDark, 0, 1.05, .6));
  for (const s of [-1, 1]) body.add(mesh(new THREE.CylinderGeometry(.28, .28, .9, 12).rotateX(Math.PI / 2), M.metal, s * .72, 1.0, .9));
  body.add(mesh(new THREE.CylinderGeometry(.12, .16, .6, 10), M.metal, 0, 1.6, .3));
  const rotor = new THREE.Group(); for (let i = 0; i < 4; i++) { const b = mesh(new THREE.BoxGeometry(.32, .05, 6.4), M.rotor, 0, 0, 3.2); const arm = new THREE.Group(); arm.add(b); arm.rotation.y = i * Math.PI / 2; rotor.add(arm); }
  const disc = new THREE.Mesh(new THREE.CircleGeometry(6.4, 32).rotateX(-Math.PI / 2), M.blur); rotor.add(disc); rotor.position.set(0, 1.9, .3); body.add(rotor);
  // stub wings with rocket pods, chin gun, skids
  for (const s of [-1, 1]) {
    body.add(mesh(new THREE.BoxGeometry(1.6, .1, .8), M.hull, s * 1.4, .1, .4));
    const pod = new THREE.CylinderGeometry(.22, .22, 1.2, 10); pod.rotateX(Math.PI / 2); body.add(mesh(pod, M.metal, s * 1.95, -.15, .35));
    for (const z of [-1.2, 1.4]) body.add(mesh(new THREE.BoxGeometry(.06, .7, .06), M.metal, s * .75, -1.0, z));
    body.add(mesh(new THREE.CylinderGeometry(.05, .05, 3.6, 6).rotateX(Math.PI / 2), M.metal, s * .8, -1.35, .1));
  }
  const gun = new THREE.Group(); gun.add(mesh(new THREE.SphereGeometry(.28, 12, 10), M.metal)); gun.add(mesh(new THREE.CylinderGeometry(.05, .05, 1.1, 8).rotateX(Math.PI / 2), M.metal, 0, 0, -.55)); gun.position.set(0, -.85, -2.3); body.add(gun);
  const beacon = mesh(new THREE.SphereGeometry(.08, 8, 6), M.light, 0, .02, 7.35); body.add(beacon);
  return { root, body, rotor, tailRotor, gun, beacon };
}

function buildTank(M) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  // hull with sloped front plate (front toward -Z)
  const sh = new THREE.Shape(); sh.moveTo(-3.3, .55); sh.lineTo(-2.4, 1.55); sh.lineTo(3.1, 1.55); sh.lineTo(3.3, 1.2); sh.lineTo(3.3, .55); sh.lineTo(-3.3, .55);
  const hull = new THREE.ExtrudeGeometry(sh, { depth: 2.5, bevelEnabled: true, bevelSize: .06, bevelThickness: .06, bevelSegments: 1 }); hull.translate(0, 0, -1.25); hull.rotateY(Math.PI / 2);
  body.add(mesh(hull, M.hull));
  for (const s of [-1, 1]) {
    body.add(mesh(new RoundedBoxGeometry(.75, .95, 6.8, 2, .3), M.track, s * 1.55, .5, 0));
    body.add(mesh(new THREE.BoxGeometry(.8, .1, 6.9), M.hull, s * 1.58, 1.02, 0)); // fender
    for (let i = 0; i < 6; i++) body.add(mesh(new THREE.CylinderGeometry(.36, .36, .78, 14).rotateZ(Math.PI / 2), M.metal, s * 1.55, .42, -2.5 + i * 1));
    for (let i = 0; i < 4; i++) body.add(mesh(new THREE.BoxGeometry(.06, .4, .9), M.hullDark, s * 1.97, 1.0, -2.2 + i * 1.5)); // side skirts / storage
  }
  body.add(mesh(new THREE.BoxGeometry(2.2, .3, .9), M.hullDark, 0, 1.6, 2.8));  // engine deck
  for (let i = 0; i < 5; i++) body.add(mesh(new THREE.BoxGeometry(1.9, .04, .08), M.metal, 0, 1.78, 2.45 + i * .16));
  const turret = new THREE.Group(); turret.position.set(0, 1.55, .3); body.add(turret);
  const tsh = new THREE.Shape(); tsh.moveTo(-1.4, -1.6); tsh.lineTo(1.4, -1.6); tsh.lineTo(1.6, -.4); tsh.lineTo(1.3, 1.7); tsh.lineTo(-1.3, 1.7); tsh.lineTo(-1.6, -.4); tsh.lineTo(-1.4, -1.6);
  const tg = new THREE.ExtrudeGeometry(tsh, { depth: .85, bevelEnabled: true, bevelSize: .08, bevelThickness: .08, bevelSegments: 2 }); tg.rotateX(-Math.PI / 2); turret.add(mesh(tg, M.hull));
  turret.add(mesh(new THREE.BoxGeometry(2.3, .5, .6), M.hullDark, 0, .4, 1.9)); // bustle rack
  const mantlet = mesh(new THREE.BoxGeometry(.9, .6, .5), M.hullDark, 0, .45, -1.75); turret.add(mantlet);
  const barrel = new THREE.Group(); barrel.position.set(0, .45, -1.9); turret.add(barrel);
  barrel.add(mesh(new THREE.CylinderGeometry(.11, .14, 4.6, 14).rotateX(Math.PI / 2), M.hull, 0, 0, -2.3));
  barrel.add(mesh(new THREE.CylinderGeometry(.2, .2, .9, 14).rotateX(Math.PI / 2), M.hullDark, 0, 0, -2.4)); // fume extractor
  barrel.add(mesh(new THREE.CylinderGeometry(.17, .15, .35, 14).rotateX(Math.PI / 2), M.metal, 0, 0, -4.55));
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0, -4.8); barrel.add(muzzle);
  turret.add(mesh(new THREE.CylinderGeometry(.38, .42, .3, 14), M.hullDark, .65, 1.0, .6)); // commander cupola
  const mg = mesh(new THREE.CylinderGeometry(.035, .035, 1, 6).rotateX(Math.PI / 2), M.metal, .65, 1.3, .1); turret.add(mg);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) turret.add(mesh(new THREE.CylinderGeometry(.07, .07, .3, 8).rotateX(-.5), M.metal, s * 1.2, .9, -.9 + i * .22)); // smoke launchers
  return { root, body, turret, barrel, muzzle };
}

export class Vehicles {
  // h: { scene, colliders, bounds, desert, player(), playerAlive(), losClear(a,b), hurtPlayer(v, label), explosion(pos, big), rayWorld(o,d,far),
  //      impact(point, normal, mat), tracer(a,b), sfx, onDestroyed(v, byPlayer), passive() }
  constructor(h) { this.h = h; this.list = []; this.shells = []; this.grid = null; this.wrecks = []; }
  get alive() { return this.list.filter(v => !v.dead).length; }
  // the tank rolls over small props (lamps, barrels, palm trunks), so only larger obstacles block its grid
  tankGrid() { if (!this.grid) this.grid = new NavGrid(this.h.colliders.filter(c => c.maxX - c.minX > 1.3 || c.maxZ - c.minZ > 1.3), { ...this.h.bounds, cell: 1, radius: 1.9 }); return this.grid; }
  clear() { for (const v of this.list) { this.h.scene.remove(v.m.root); v.snd?.stop(); } for (const w of this.wrecks) this.h.scene.remove(w); this.list = []; this.wrecks = []; this.shells.length = 0; }

  spawnHeli() {
    const M = mats(this.h.desert), m = buildHeli(M); this.h.scene.add(m.root);
    const b = this.h.bounds, cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
    const v = { kind: 'heli', name: 'ATTACK HELICOPTER', m, hp: 700, max: 700, radius: 3.2, pos: new THREE.Vector3(cx, 32, b.minZ - 60), vel: new THREE.Vector3(), yaw: 0, center: new THREE.Vector3(cx, 0, cz),
      orbit: 26 + Math.random() * 6, ang: Math.random() * 6.28, dir: Math.random() < .5 ? 1 : -1, state: 'enter', t: 0, gunT: 0, burst: 0, rocketT: 6, attackT: 9, fall: null };
    v.snd = this.h.sfx.vehicleLoop?.('heli'); this.list.push(v); return v;
  }
  spawnTank(at, goal) {
    const M = mats(this.h.desert), m = buildTank(M); this.h.scene.add(m.root);
    const g = this.tankGrid(), cands = [at, ...(this.h.tankSpawns || [])];
    let c = null; for (const p of cands) { const i = g.nearestFree(g.idx(p.x, p.z)); if (i < 0) continue; const cc = g.center(i); if (!goal || g.path(cc.x, cc.z, goal.x, goal.z, 30000)) { c = cc; break; } if (!c) c = cc; }
    c = c || at;
    const v = { kind: 'tank', name: 'TANK', m, hp: 1400, max: 1400, radius: 3.4, pos: new THREE.Vector3(c.x, 0, c.z), yaw: at.face ?? 0, turretYaw: 0, path: null, pathT: 0, t: 0, shotT: 4, mgT: 2, mgBurst: 0, recoil: 0 };
    v.snd = this.h.sfx.vehicleLoop?.('tank'); this.list.push(v); return v;
  }

  // ray against vehicles (bounding spheres/boxes): returns { v, t, point } or null
  rayHit(o, d, far) {
    let best = null;
    for (const v of this.list) {
      if (v.dead) continue;
      const parts = v.kind === 'heli' ? [[v.pos, 2.1], [v.pos.clone().add(new THREE.Vector3(Math.sin(v.yaw), .2, Math.cos(v.yaw)).multiplyScalar(3.8)), 1]]
        : [[v.pos.clone().setY(1.0), 2.0], [v.pos.clone().setY(1.0).add(new THREE.Vector3(-Math.sin(v.yaw), 0, -Math.cos(v.yaw)).multiplyScalar(2.2)), 1.7], [v.pos.clone().setY(1.0).add(new THREE.Vector3(Math.sin(v.yaw), 0, Math.cos(v.yaw)).multiplyScalar(2.2)), 1.7], [v.pos.clone().setY(2.3), 1.5]];
      for (const [c, r] of parts) {
        const oc = o.clone().sub(c), b = oc.dot(d), cc = oc.lengthSq() - r * r, disc = b * b - cc; if (disc < 0) continue;
        const t = -b - Math.sqrt(disc); if (t > 0 && t < far && (!best || t < best.t)) best = { v, t, point: o.clone().addScaledVector(d, t) };
      }
    }
    return best;
  }
  blocks(x, z, r) { for (const v of this.list) if (v.kind === 'tank' && !v.dead) { const dx = x - v.pos.x, dz = z - v.pos.z, s = Math.sin(v.yaw), c = Math.cos(v.yaw), lx = dx * c - dz * s, lz = dx * s + dz * c; if (Math.abs(lx) < 2.0 + r && Math.abs(lz) < 3.4 + r) return true; } return false; }
  damage(v, amount, byPlayer, kind = 'bullet') {
    if (v.dead) return false;
    const mult = kind === 'rocket' ? (v.kind === 'tank' ? 1 : 1.2) : kind === 'splash' ? .6 : v.kind === 'tank' ? .08 : .45;
    v.hp -= amount * mult; v.flash = .1;
    if (v.hp <= 0) { this.destroy(v, byPlayer); return true; }
    return false;
  }
  splash(pos, radius, dmg, byPlayer) { for (const v of this.list) { if (v.dead) continue; const d = v.pos.distanceTo(pos) - v.radius * .6; if (d < radius) this.damage(v, dmg * (1 - Math.max(0, d) / radius), byPlayer, 'splash'); } }
  destroy(v, byPlayer) {
    v.dead = true; v.snd?.stop(); this.h.explosion(v.pos.clone().setY(v.kind === 'heli' ? v.pos.y : 1.5), true);
    if (v.kind === 'heli') v.fall = { vy: 0, spin: 2.5 + Math.random() };
    else this.toWreck(v);
    this.h.onDestroyed(v, byPlayer);
  }
  toWreck(v) {
    const M = mats(this.h.desert); v.m.root.traverse(o => { if (o.isMesh) o.material = M.wreck; });
    if (v.kind === 'tank') { v.m.turret.rotation.z = .25; v.m.turret.position.y += .2; }
    this.wrecks.push(v.m.root); this.list.splice(this.list.indexOf(v), 1);
    v.smokeT = 0; this.smoking = this.smoking || []; this.smoking.push({ p: v.pos.clone().setY(2), t: 14 });
  }

  update(dt) {
    const h = this.h, P = h.player(), alive = h.playerAlive(), passive = h.passive();
    for (const v of [...this.list]) {
      v.t += dt; v.flash = Math.max(0, (v.flash || 0) - dt);
      if (v.kind === 'heli') this.updHeli(v, dt, P, alive, passive); else this.updTank(v, dt, P, alive, passive);
      v.snd?.at(v.pos);
    }
    for (let i = this.shells.length - 1; i >= 0; i--) { const s = this.shells[i]; s.t -= dt; if (s.t <= 0) { this.shells.splice(i, 1); s.fn(); } }
    if (this.smoking) for (let i = this.smoking.length - 1; i >= 0; i--) { const s = this.smoking[i]; s.t -= dt; s.acc = (s.acc || 0) + dt; if (s.acc > .25) { s.acc = 0; h.puff(s.p.clone().add(new THREE.Vector3((Math.random() - .5), Math.random(), (Math.random() - .5))), 0x2a2622, 2.2, 2.4, 1.6); } if (s.t <= 0) this.smoking.splice(i, 1); }
  }

  updHeli(v, dt, P, alive, passive) {
    const m = v.m;
    m.rotor.rotation.y += dt * 26; m.tailRotor.rotation.x += dt * 40; m.beacon.visible = Math.sin(v.t * 6) > .6;
    if (v.dead) { // spiralling crash
      v.fall.vy -= 9 * dt; v.pos.y += v.fall.vy * dt; v.yaw += v.fall.spin * dt; m.body.rotation.z += dt * .6;
      v.pos.addScaledVector(v.vel, dt); if (v.t % .15 < dt) this.h.puff(v.pos.clone(), 0x2a2622, 2.6, 1.6, .4);
      if (v.pos.y <= 1.2) { v.pos.y = 1.2; this.h.explosion(v.pos.clone(), true); m.body.rotation.z = .5; m.rotor.visible = false; this.toWreck(v); }
      m.root.position.copy(v.pos); m.root.rotation.y = v.yaw; return;
    }
    let target;
    if (v.state === 'enter') { target = v.center.clone().add(new THREE.Vector3(Math.cos(v.ang) * v.orbit, 22, Math.sin(v.ang) * v.orbit)); if (v.pos.distanceTo(target) < 6) v.state = 'orbit'; }
    else {
      v.ang += v.dir * dt * 8 / v.orbit; v.attackT -= dt;
      target = v.center.clone().add(new THREE.Vector3(Math.cos(v.ang) * v.orbit, 20 + Math.sin(v.t * .3) * 3, Math.sin(v.ang) * v.orbit));
      if (v.state === 'attack') { // hold position at range facing the player
        const toP = new THREE.Vector3(P.x - v.pos.x, 0, P.z - v.pos.z), d = toP.length(); toP.normalize();
        target = new THREE.Vector3(P.x, 18, P.z).addScaledVector(toP, -Math.min(30, Math.max(22, d)));
        target.x = THREE.MathUtils.clamp(target.x, v.center.x - 40, v.center.x + 40); target.z = THREE.MathUtils.clamp(target.z, v.center.z - 40, v.center.z + 40);
        if (v.attackT < -9) { v.state = 'orbit'; v.attackT = 10 + Math.random() * 6; }
      } else if (v.attackT <= 0 && !passive) v.state = 'attack';
    }
    const want = target.clone().sub(v.pos), dist = want.length(), maxV = v.state === 'enter' ? 22 : v.state === 'attack' ? 9 : 13;
    want.setLength(Math.min(maxV, dist * 1.2)); v.vel.lerp(want, 1 - Math.exp(-dt * 1.2)); v.pos.addScaledVector(v.vel, dt);
    // face along travel, or at the player while attacking
    const face = v.state === 'attack' ? Math.atan2(-(P.x - v.pos.x), -(P.z - v.pos.z)) : Math.atan2(-v.vel.x, -v.vel.z);
    let dy = face - v.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); v.yaw += dy * (1 - Math.exp(-dt * 1.6));
    const fwd = new THREE.Vector3(-Math.sin(v.yaw), 0, -Math.cos(v.yaw)), right = new THREE.Vector3(Math.cos(v.yaw), 0, -Math.sin(v.yaw));
    m.body.rotation.x = THREE.MathUtils.lerp(m.body.rotation.x, -v.vel.dot(fwd) * .025, .1); m.body.rotation.z = THREE.MathUtils.lerp(m.body.rotation.z, -v.vel.dot(right) * .03 - dy * .4, .1);
    m.root.position.copy(v.pos); m.root.rotation.y = v.yaw;
    if (v.flash > 0) m.body.position.x = (Math.random() - .5) * .05; else m.body.position.x = 0;
    // weapons
    if (passive || !alive) return;
    const muzzle = new THREE.Vector3(); m.gun.getWorldPosition(muzzle); const eye = P.clone();
    const sees = v.state === 'attack' && this.h.losClear(muzzle, eye);
    m.gun.lookAt(eye);
    if (sees) {
      v.gunT -= dt;
      if (v.gunT <= 0) {
        if (v.burst <= 0) { v.burst = 12; }
        v.burst--; v.gunT = v.burst > 0 ? .08 : 1.4 + Math.random();
        const d = muzzle.distanceTo(eye), miss = .9 + d * .035, aim = eye.clone().add(new THREE.Vector3((Math.random() - .5) * miss * 2, (Math.random() - .5) * miss, (Math.random() - .5) * miss * 2));
        const dir = aim.clone().sub(muzzle).normalize(), hit = this.h.rayWorld(muzzle, dir, 90), pd = eye.clone().sub(muzzle).dot(dir), close = eye.distanceTo(muzzle.clone().addScaledVector(dir, pd));
        this.h.sfx.playHeliGun?.(v.pos, d);
        if (close < .7 && (!hit || hit.t > pd)) this.h.hurtPlayer(9, v); else if (hit) this.h.impact(hit.point, hit.normal, hit.mat);
        this.h.tracer(muzzle.clone(), hit ? hit.point : muzzle.clone().addScaledVector(dir, 80));
        if (close < 3) this.h.sfx.playWhiz?.(eye);
      }
      v.rocketT -= dt;
      if (v.rocketT <= 0) {
        v.rocketT = 7 + Math.random() * 4;
        for (let k = 0; k < 2; k++) {
          const from = m.root.localToWorld(new THREE.Vector3((k ? 1 : -1) * 1.95, -.15, -.4)), to = eye.clone().add(new THREE.Vector3((Math.random() - .5) * 5, -1.5, (Math.random() - .5) * 5));
          this.h.launchRocket(from, to.sub(from).normalize(), 38, { byPlayer: false, src: v, dmg: 55, radius: 4.5 });
        }
      }
    }
  }

  updTank(v, dt, P, alive, passive) {
    const m = v.m, g = this.tankGrid();
    const toP = new THREE.Vector3(P.x - v.pos.x, 0, P.z - v.pos.z), dist = toP.length();
    const turretPos = v.pos.clone().setY(2.6), sees = alive && this.h.losClear(turretPos, P.clone());
    // drive: follow a wide-street path toward the player, stop when close enough with a clear shot
    v.pathT -= dt;
    if (!passive && (!v.path || v.pathT <= 0)) {
      v.path = g.path(v.pos.x, v.pos.z, P.x, P.z, 30000); v.pathT = 3; v.pi = 0;
      // no wide-enough street all the way: drive to the closest reachable point on the way to the player
      for (let k = 1; k <= 6 && !v.path; k++) { const f = k / 7; v.path = g.path(v.pos.x, v.pos.z, P.x + (v.pos.x - P.x) * f, P.z + (v.pos.z - P.z) * f, 30000); }
    }
    let speed = 0;
    if (!passive && v.path && v.path.length && !(sees && dist < 34) && dist > 10) {
      let wp = v.path[Math.min(v.pi, v.path.length - 1)]; if (Math.hypot(wp.x - v.pos.x, wp.z - v.pos.z) < 1.5 && v.pi < v.path.length - 1) { v.pi++; wp = v.path[v.pi]; }
      const want = Math.atan2(-(wp.x - v.pos.x), -(wp.z - v.pos.z)); let dy = want - v.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      v.yaw += THREE.MathUtils.clamp(dy, -dt * .9, dt * .9);
      if (Math.abs(dy) < .5) { speed = 3.6; const nx = v.pos.x - Math.sin(v.yaw) * speed * dt, nz = v.pos.z - Math.cos(v.yaw) * speed * dt, pd = Math.hypot(nx - P.x, nz - P.z); if (pd > 5.5) { v.pos.x = nx; v.pos.z = nz; } else speed = 0; }
    }
    v.treadT = (v.treadT || 0) + speed * dt; m.body.position.y = Math.sin(v.treadT * 6) * .015 * (speed > 0 ? 1 : 0);
    m.root.position.copy(v.pos); m.root.rotation.y = v.yaw; v.snd?.speed?.(speed / 3.6);
    // turret aims at the player (local yaw relative to the hull)
    const aimYaw = Math.atan2(-toP.x, -toP.z) - v.yaw; let dyT = aimYaw - v.turretYaw; dyT = Math.atan2(Math.sin(dyT), Math.cos(dyT));
    if (!passive) v.turretYaw += THREE.MathUtils.clamp(dyT, -dt * .7, dt * .7);
    m.turret.rotation.y = v.turretYaw; v.recoil = Math.max(0, v.recoil - dt * 2.5); m.barrel.position.z = -1.9 + v.recoil * .4;
    m.barrel.rotation.x = THREE.MathUtils.lerp(m.barrel.rotation.x, Math.atan2(P.y - 2.6, Math.max(1, dist)) * .9, .1);
    if (passive || !sees) return;
    v.shotT -= dt; v.mgT -= dt;
    if (v.shotT <= 0 && Math.abs(dyT) < .08 && dist > 7 && dist < 46) { // main gun
      v.shotT = 4.5 + Math.random() * 1.5; v.recoil = 1;
      const mz = new THREE.Vector3(); m.muzzle.getWorldPosition(mz); const err = .6 + dist * .05;
      const aim = P.clone().add(new THREE.Vector3((Math.random() - .5) * err, -1.2 + (Math.random() - .5) * err * .4, (Math.random() - .5) * err));
      const dir = aim.sub(mz).normalize(), hit = this.h.rayWorld(mz, dir, 120), end = hit ? hit.point : mz.clone().addScaledVector(dir, 120);
      this.h.sfx.playCannon?.(v.pos, dist); this.h.puff(mz.clone(), 0xb8a890, 2.4, 1, .5); this.h.flashAt?.(mz);
      this.h.tracer(mz.clone(), end.clone());
      this.shells.push({ t: Math.max(.05, mz.distanceTo(end) / 180), fn: () => this.h.blast(end, 4.5, 70, false, v) });
    }
    if (v.mgT <= 0 && dist < 38) { // coaxial machine gun bursts
      if (!v.mgBurst) v.mgBurst = 8; v.mgBurst--; v.mgT = v.mgBurst > 0 ? .1 : 1.6 + Math.random();
      const from = m.turret.localToWorld(new THREE.Vector3(.65, 1.3, -.4)), miss = .8 + dist * .04;
      const aim = P.clone().add(new THREE.Vector3((Math.random() - .5) * miss * 2, (Math.random() - .5) * miss, (Math.random() - .5) * miss * 2)), dir = aim.sub(from).normalize();
      const hit = this.h.rayWorld(from, dir, 60), pd = P.clone().sub(from).dot(dir), close = P.distanceTo(from.clone().addScaledVector(dir, pd));
      this.h.sfx.playHeliGun?.(v.pos, dist);
      if (close < .6 && (!hit || hit.t > pd)) this.h.hurtPlayer(7, v); else if (hit) this.h.impact(hit.point, hit.normal, hit.mat);
      this.h.tracer(from, hit ? hit.point : from.clone().addScaledVector(dir, 60));
    }
  }
}

// Realistic animated enemy soldiers (rigged human model with Idle / Walk / Run clips).
import * as THREE from 'three';
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
// Gear pieces are merged into one mesh per material to cut draw calls.
function mergeByMaterial(group) {
  group.updateMatrixWorld(true);
  const byMat = new Map();
  group.traverse(o => { if (!o.isMesh) return; let g = o.geometry.clone().applyMatrix4(o.matrixWorld); if (g.index) g = g.toNonIndexed(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); (byMat.get(o.material) || byMat.set(o.material, []).get(o.material)).push(g); });
  const out = new THREE.Group(); out.position.copy(group.position); out.quaternion.copy(group.quaternion);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  for (const [mat, list] of byMat) { const g = mergeGeometries(list, false); if (!g) continue; g.applyMatrix4(inv); g.computeBoundingSphere(); out.add(new THREE.Mesh(g, mat)); }
  return out;
}

const UP = new THREE.Vector3(0, 1, 0);
const _sph = new THREE.Sphere(), _v3 = new THREE.Vector3(), _hOff = new THREE.Vector3(0, .1, .02), _far = new THREE.Vector3(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const hitMat = new THREE.MeshBasicMaterial({ visible: false });
export const DIFF = { Easy: { reaction: 1.6, acc: .55, gap: 1300, hp: .8 }, Normal: { reaction: 1, acc: 1, gap: 950, hp: 1 }, Hard: { reaction: .65, acc: 1.3, gap: 780, hp: 1.15 }, Elite: { reaction: .4, acc: 1.6, gap: 640, hp: 1.3 } };

function makePistol() {
  // Built in metres: barrel along +Z, top along +Y, grip centred at origin.
  const g = new THREE.Group();
  const poly = new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: .55, metalness: .1 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x2a2d31, roughness: .32, metalness: .9 });
  const add = (geo, m, x, y, z, rx = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = true; g.add(o); return o; };
  add(new THREE.BoxGeometry(.032, .11, .045), poly, 0, -.01, 0, -.25);           // grip
  add(new THREE.BoxGeometry(.034, .035, .19), steel, 0, .06, .06);               // slide
  add(new THREE.BoxGeometry(.03, .022, .15), poly, 0, .035, .05);                // frame
  add(new THREE.CylinderGeometry(.007, .007, .02, 8), steel, 0, .062, .16, Math.PI / 2);
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, .062, .175); g.add(muzzle);
  g.userData.muzzle = muzzle;
  return g;
}

export class SoldierSystem {
  constructor(scene, gltf, { lowSpec }) {
    this.scene = scene; this.src = gltf.scene; this.clips = gltf.animations; this.lowSpec = lowSpec;
    this.src.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
    this.list = []; this.corpses = [];
    this.flashTex = makeFlashTexture();
  }

  spawn(x, z, opts = {}) {
    const holder = new THREE.Group();
    const model = skeletonClone(this.src); model.rotation.y = Math.PI; // model faces -Z; holder +Z = forward
    holder.add(model); holder.position.set(x, 0, z);
    // slight variety in build and uniform tone
    const s = .95 + Math.random() * .1; model.scale.setScalar(s);
    model.traverse(o => {
      if (o.isMesh && o.material && o.material.name === 'VanguardBodyMat') {
        o.material = o.material.clone();
        const tones = [0xffffff, 0xd8d2c4, 0xc9d2c0, 0xbfc6cf];
        o.material.color.set(tones[Math.floor(Math.random() * tones.length)]);
      }
    });
    const mixer = new THREE.AnimationMixer(model);
    const act = {};
    for (const name of ['Idle', 'Walk', 'Run']) { const c = this.clips.find(c => c.name === name); if (c) { act[name] = mixer.clipAction(c); act[name].play(); act[name].setEffectiveWeight(0); } }
    act.Idle.setEffectiveWeight(1);
    for (const a of Object.values(act)) a.time = Math.random() * a.getClip().duration;

    const B = n => model.getObjectByName('mixamorig' + n);
    const bones = { arm: B('RightArm'), fore: B('RightForeArm'), hand: B('RightHand'), spine: B('Spine1'), neck: B('Neck'), head: B('Head'), LeftArm: B('LeftArm'), LeftForeArm: B('LeftForeArm'), LeftUpLeg: B('LeftUpLeg'), LeftLeg: B('LeftLeg'), RightUpLeg: B('RightUpLeg'), RightLeg: B('RightLeg') };

    // Pistol mounted in the right hand (bones are in centimetres -> scale 100)
    const gun = makePistol();
    const mount = new THREE.Object3D();
    mount.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0)));
    mount.position.set(0, 7, 2.5); mount.scale.setScalar(100 / s); mount.add(gun); bones.hand.add(mount);

    // Hit volumes (invisible): head sphere follows the head bone, body capsule follows the hips height
    const headHit = new THREE.Mesh(new THREE.SphereGeometry(.15, 8, 6), hitMat); headHit.userData.part = 'head';
    const bodyHit = new THREE.Mesh(new THREE.CapsuleGeometry(.27, .28, 2, 8), hitMat); bodyHit.userData.part = 'body'; bodyHit.position.y = 1.12;
    const legHit = new THREE.Mesh(new THREE.CapsuleGeometry(.22, .5, 2, 8), hitMat); legHit.userData.part = 'leg'; legHit.position.y = .47;
    holder.add(headHit, bodyHit, legHit);

    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flashTex, color: 0xffd28a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    flash.scale.setScalar(.35); gun.userData.muzzle.add(flash);

    const e = {
      holder, model, mixer, act, bones, gun, flash, headHit, bodyHit,
      hp: 100, dead: false, speed: 0, weights: { Idle: 1, Walk: 0, Run: 0 },
      lastAttack: performance.now() + Math.random() * 800, aim: 0, flinch: 0, flashT: 0,
      walkSpeed: 1.35 + Math.random() * .25, runSpeed: 3.6 + Math.random() * .6, strafe: Math.random() < .5 ? 1 : -1,
      mode: 'fight', usedCover: false, spotT: 0, reaction: .35 + Math.random() * .55, burstLeft: 0, t: 0, phase: Math.random() * 6,
      lookYaw: 0, flinchSide: 0, stagger: 0, staggerDir: new THREE.Vector3(), pref: Math.random() * 4,
    };
    headHit.userData.enemy = bodyHit.userData.enemy = legHit.userData.enemy = e; e.legHit = legHit;
    holder.traverse(o => { if (o.isMesh && o !== headHit && o !== bodyHit && o !== legHit) o.userData.enemy = e; });
    e.team = opts.team || 'def'; e.look = opts.look || 'def'; e.tier = opts.tier || 0; e.blindT = 0; e.tgt = null; e.tgtT = 0; e.eye = new THREE.Vector3();
    this.dressUp(holder, model, B, s, e.look);
    e.mag = 24; e.state = 'patrol'; e.patrol = null; e.patrolI = 0; e.role = Math.random() < .3 ? 'flanker' : Math.random() < .5 ? 'anchor' : 'rusher';
    e.crouchW = 0; e.reloadW = 0; e.reloadT = 0; e.lastSeen = null; e.lastSeenT = -1e9; e.alertT = 0; e.peekT = 0; e.hideCount = 0;
    e.meshes = []; holder.traverse(o => { if (o.isMesh && o.castShadow) e.meshes.push(o); }); e.shadowOn = true;
    this.scene.add(holder); this.list.push(e); return e;
  }

  hitMeshes(exceptTeam) { const out = []; for (const e of this.list) if (e.team !== exceptTeam) out.push(e.headHit, e.bodyHit, e.legHit); return out; }

  clear() { for (const e of [...this.list, ...this.corpses]) this.scene.remove(e.holder); this.list.length = 0; this.corpses.length = 0; }

  damage(e, amount, fromDir) {
    if (e.dead || e.protectT > 0) return false;
    e.hp -= amount; e.flinch = Math.min(1, e.flinch + .6 + amount / 120); e.flinchSide = Math.random() < .5 ? 1 : -1;
    if (fromDir) { e.staggerDir.set(fromDir.x, 0, fromDir.z).normalize(); e.stagger = Math.min(1, .4 + amount / 80); }
    if (e.state === 'hide' || e.state === 'patrol' || e.state === 'investigate') { e.state = 'engage'; e.spotT = Math.max(e.spotT, e.reaction * .6); }
    if (fromDir) { e.lastSeen = e.holder.position.clone().addScaledVector(e.staggerDir, -12); e.lastSeenT = performance.now(); }
    if (e.hp <= 0) { this.kill(e, fromDir); return true; }
    return false;
  }

  kill(e, fromDir) {
    e.dead = true; e.deathT = 0; e.aim = 0;
    const i = this.list.indexOf(e); if (i >= 0) this.list.splice(i, 1);
    this.corpses.push(e);
    // fall away from the shot
    const local = fromDir ? fromDir.clone().applyQuaternion(e.holder.quaternion.clone().invert()) : new THREE.Vector3(0, 0, -1);
    e.fallAxis = new THREE.Vector3(local.z, 0, -local.x).normalize(); if (e.fallAxis.lengthSq() < .1) e.fallAxis.set(1, 0, 0);
    e.fallQ0 = e.model.quaternion.clone();
  }

  // Tactical gear (original design): plate carrier with pouches, helmet with team light, knee pads, radio.
  dressUp(holder, model, B, s, look = 'def') {
    if (!this.gearSets) this.gearSets = {};
    if (!this.gearSets[look]) {
      const std = o => new THREE.MeshStandardMaterial(o);
      const atk = look === 'atk'; // attackers: slate-blue kit with cyan light; defenders: sand-olive kit with red light
      this.gearSets[look] = { plate: std({ color: atk ? 0x2b3d55 : 0x4b4434, roughness: .75 }), pouch: std({ color: atk ? 0x33404f : 0x3e4a38, roughness: .85 }), helmet: std({ color: atk ? 0x2a3646 : 0x46423a, roughness: .45, metalness: .25 }),
        strap: std({ color: 0x1c1f22, roughness: .8 }), light: new THREE.MeshStandardMaterial({ color: atk ? 0x06242c : 0x330a0a, emissive: atk ? 0x35d6ff : 0xff3b2f, emissiveIntensity: 2.4 }), visor: std({ color: 0x0d1418, roughness: .05, metalness: .8 }) };
    }
    const G = this.gearSets[look]; holder.updateMatrixWorld(true);
    const attach = (bone, mesh, off) => {
      const bw = new THREE.Vector3(); bone.getWorldPosition(bw); holder.worldToLocal(bw); bw.add(off);
      const target = new THREE.Matrix4().makeTranslation(bw.x, bw.y, bw.z);
      const m = bone.matrixWorld.clone().invert().multiply(holder.matrixWorld).multiply(target);
      const mount = new THREE.Object3D(); m.decompose(mount.position, mount.quaternion, mount.scale); bone.add(mount); mount.add(mesh.isGroup ? mergeByMaterial(mesh) : mesh);
      mesh.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    };
    const rb = (w, h, d, mat, r = .03) => new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, r), mat);
    // plate carrier
    const vest = new THREE.Group();
    vest.add(rb(.4, .4, .3, G.plate, .06));
    for (let i = 0; i < 3; i++) { const p = rb(.1, .12, .06, G.pouch, .02); p.position.set(-.12 + i * .12, -.08, .17); vest.add(p); }
    const radio = rb(.06, .14, .05, G.strap, .015); radio.position.set(.19, .16, .05); vest.add(radio);
    for (const x of [-.13, .13]) { const st = rb(.07, .06, .3, G.strap, .02); st.position.set(x, .22, 0); vest.add(st); }
    attach(B('Spine2'), vest, new THREE.Vector3(0, -.06, .02));
    // helmet with visor band and team light
    const helm = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.SphereGeometry(.15, 18, 10, 0, Math.PI * 2, 0, Math.PI * .55), G.helmet); helm.add(shell);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(.142, .012, 6, 24), G.strap); rim.rotation.x = Math.PI / 2; rim.position.y = -.02; helm.add(rim);
    const visor = new THREE.Mesh(new THREE.SphereGeometry(.152, 18, 6, -Math.PI * .3, Math.PI * .6, Math.PI * .5, Math.PI * .12), G.visor); helm.add(visor); visor.rotation.y = Math.PI;
    const light = new THREE.Mesh(new THREE.BoxGeometry(.05, .014, .02), G.light); light.position.set(0, .06, -.15); helm.add(light);
    attach(B('Head'), helm, new THREE.Vector3(0, .1, .0));
    // knee pads
    for (const side of ['Left', 'Right']) { const kp = rb(.12, .12, .07, G.strap, .03); attach(B(side + 'Leg'), kp, new THREE.Vector3(0, .02, .06)); }
  }

  // A sound reached the bots (gunshot or footsteps): those in range go and check it out
  hear(pos, radius, team) {
    for (const e of this.list) {
      if (team && e.team === team) continue;
      const d = e.holder.position.distanceTo(pos); if (d > radius) continue;
      if (e.state === 'patrol' || e.state === 'investigate') { e.state = 'investigate'; e.goal = new THREE.Vector3(pos.x + (Math.random() - .5) * 3, 0, pos.z + (Math.random() - .5) * 3); e.investT = 0; }
    }
  }
  alertAll(from, pos) { // spotter calls out the player's position to nearby teammates
    for (const e of this.list) {
      if (e === from || e.team !== from.team || e.holder.position.distanceTo(from.holder.position) > 40) continue;
      e.lastSeen = pos.clone(); e.lastSeenT = performance.now();
      if (e.state === 'patrol' || e.state === 'investigate') {
        if (e.role === 'flanker') { const dx = pos.x - e.holder.position.x, dz = pos.z - e.holder.position.z, side = Math.random() < .5 ? 1 : -1, d = Math.hypot(dx, dz) || 1; e.state = 'flank'; e.goal = new THREE.Vector3(pos.x - dz / d * 9 * side, 0, pos.z + dx / d * 9 * side); }
        else { e.state = 'engage'; }
      }
    }
  }

  // ctx: { player, playerSpeed, playerCrouch, dt, now, difficulty, losClear(from,to), move(e,dx,dz), steer(e,target), findCover(e), patrolPoints(e), onShoot(e, hit, dist) }
  // Pick who this bot fights: the nearest hostile it can see, else keep chasing the last one, else the nearest hostile.
  pickTarget(e, ctx) {
    e.tgtT -= ctx.dt; if (e.tgtT > 0 && e.tgt && e.tgt.alive) return e.tgt;
    e.tgtT = .25 + Math.random() * .1;
    const pos = e.holder.position; let best = null, bd = 1e9, vis = null, vd = 1e9;
    _v2.set(pos.x, 1.55 - e.crouchW * .45, pos.z);
    for (const t of ctx.targets) {
      if (!t.alive || t.team === e.team || t.ref === e) continue;
      const d = Math.hypot(t.pos.x - pos.x, t.pos.z - pos.z);
      if (d < bd) { bd = d; best = t; }
      if (d < 48 && d < vd && ctx.losClear(_v2, t.pos)) { vd = d; vis = t; }
    }
    e.tgt = vis || (e.tgt && e.tgt.alive && e.state !== 'patrol' ? e.tgt : best);
    return e.tgt;
  }

  update(ctx) {
    const { dt, now } = ctx, D = DIFF[ctx.difficulty] || DIFF.Normal;
    for (const e of this.list) {
      const pos = e.holder.position; e.t += dt;
      e.eye.set(pos.x, 1.5 - e.crouchW * .4, pos.z);
      if (ctx.frozen) { e.mixer.update(dt); for (const k of ['Idle', 'Walk', 'Run']) e.act[k].setEffectiveWeight(k === 'Idle' ? 1 : 0); continue; }
      const T = this.pickTarget(e, ctx), player = T ? T.pos : _far.set(pos.x + 999, 1.5, pos.z);
      if (e.blindT > 0) e.blindT -= dt;
      _v.set(player.x - pos.x, 0, player.z - pos.z); const dist = _v.length(); _v.normalize();
      const toPX = _v.x, toPZ = _v.z;
      // vision: cone in front (wider when alert), line of sight, range
      const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(e.holder.quaternion);
      const cone = e.state === 'patrol' ? .2 : -.4, facing = fwd.x * toPX + fwd.z * toPZ;
      _v2.set(pos.x, 1.55 - e.crouchW * .45, pos.z);
      const see = !!T && e.blindT <= 0 && dist < 48 && (facing > cone || dist < 5) && ctx.losClear(_v2, player);
      if (see) {
        if (!e.lastSeen || now - e.lastSeenT > 2500) this.alertAll(e, player);
        e.lastSeen = player.clone(); e.lastSeenT = now;
        if (e.state === 'patrol' || e.state === 'investigate' || (e.state === 'flank' && dist < 14)) e.state = 'engage';
      }
      e.spotT = see ? e.spotT + dt : Math.max(0, e.spotT - dt * 2);

      // reloading: 24-round magazines; prefer to reload behind cover
      if (e.mag <= 0 && e.reloadT <= 0) { e.reloadT = 2.3; if (see && e.state === 'engage') { const c = ctx.findCover(e); if (c) { e.state = 'cover'; e.goal = c; } } }
      if (e.reloadT > 0) { e.reloadT -= dt; if (e.reloadT <= 0) e.mag = 24; }
      // wounded: break off to cover once, then peek
      if (e.state === 'engage' && e.hp < 60 && !e.usedCover && see) { const c = ctx.findCover(e); if (c) { e.state = 'cover'; e.goal = c; e.usedCover = true; } }

      let targetSpeed = 0, dirX = toPX, dirZ = toPZ, faceX = toPX, faceZ = toPZ, wantCrouch = 0, canShoot = false;
      const goTo = (goal, speed) => { const gd = Math.hypot(goal.x - pos.x, goal.z - pos.z); if (gd < .6) return true; const st = ctx.steer(e, goal); dirX = st.x; dirZ = st.z; faceX = dirX; faceZ = dirZ; targetSpeed = speed; return false; };
      switch (e.state) {
        case 'patrol': {
          const og = ctx.patrolGoal && ctx.patrolGoal(e);
          if (og) { if (goTo(og, og.run ? e.runSpeed * .8 : e.walkSpeed * 1.2)) { faceX = og.faceX ?? Math.sin(e.t * .4 + e.phase); faceZ = og.faceZ ?? Math.cos(e.t * .4 + e.phase); wantCrouch = og.crouch ? 1 : 0; } break; }
          if (!e.patrol) e.patrol = ctx.patrolPoints(e);
          const wp = e.patrol[e.patrolI % e.patrol.length];
          if (goTo(wp, e.walkSpeed * .8)) { e.waitT = (e.waitT || 0) + dt; if (e.waitT > 2 + Math.random() * 2) { e.waitT = 0; e.patrolI++; } faceX = Math.sin(e.t * .4 + e.phase); faceZ = Math.cos(e.t * .4 + e.phase); }
          break;
        }
        case 'investigate': {
          if (Math.hypot(e.goal.x - pos.x, e.goal.z - pos.z) < 8) wantCrouch = 1; // last metres: crouch-walk in carefully
          if (goTo(e.goal, e.runSpeed * .75)) { e.investT = (e.investT || 0) + dt; faceX = Math.sin(e.t * 1.3); faceZ = Math.cos(e.t * 1.3); if (e.investT > 3.5) e.state = 'patrol'; }
          break;
        }
        case 'flank': { if (goTo(e.goal, e.runSpeed)) e.state = 'engage'; break; }
        case 'cover': {
          if (Math.hypot(e.goal.x - pos.x, e.goal.z - pos.z) < 4) wantCrouch = 1;
          if (goTo(e.goal, e.runSpeed)) { e.state = 'hide'; e.hideT = Math.max(e.reloadT, 1.6 + Math.random() * 1.6); }
          break;
        }
        case 'hide': {
          wantCrouch = 1; e.hideT -= dt; faceX = toPX; faceZ = toPZ;
          if (e.hideT <= 0) { // peek: step out to the side that has a view of the player
            const px = -toPZ, pz = toPX; let spot = null;
            for (const s of [1, -1, 1.8, -1.8]) { const c = new THREE.Vector3(pos.x + px * s * 1.3, 1.5, pos.z + pz * s * 1.3); if (ctx.losClear(c, player)) { spot = new THREE.Vector3(c.x, 0, c.z); break; } }
            if (spot && e.hideCount < 3) { e.state = 'peek'; e.goal = spot; e.coverSpot = pos.clone(); e.peekT = 1.6 + Math.random() * 1.4; e.hideCount++; } else { e.state = 'engage'; e.hideCount = 0; }
          }
          break;
        }
        case 'peek': {
          if (goTo(e.goal, e.walkSpeed * 1.4)) { e.peekT -= dt; canShoot = true; faceX = toPX; faceZ = toPZ; if (e.peekT <= 0 || e.mag <= 0) { e.state = 'cover'; e.goal = e.coverSpot; } }
          break;
        }
        default: { // engage
          if (!see) {
            if (e.lastSeen && now - e.lastSeenT < 9000) { if (goTo(e.lastSeen, e.runSpeed)) { e.state = 'investigate'; e.goal = e.lastSeen.clone(); e.investT = 0; } }
            else e.state = 'patrol';
          } else {
            const pref = e.role === 'anchor' ? 16 : e.role === 'rusher' ? 7 : 11;
            if (dist > pref + 4) { const st = ctx.steer(e, player); dirX = st.x; dirZ = st.z; targetSpeed = e.walkSpeed; }
            else if (dist < 4.5) { dirX = -toPX; dirZ = -toPZ; targetSpeed = e.walkSpeed * .8; }
            else if (e.role !== 'anchor' && Math.sin(e.t * .9 + e.phase) > .6) { dirX = -toPZ * e.strafe; dirZ = toPX * e.strafe; targetSpeed = e.walkSpeed * .7; } // strafe
            canShoot = targetSpeed < 1.2; wantCrouch = e.role === 'anchor' && dist > 12 ? 1 : 0;
          }
        }
      }
      if (e.reloadT > 0) canShoot = false;
      if (ctx.botAction && ctx.botAction(e, dt, see)) { targetSpeed = 0; wantCrouch = 1; canShoot = false; }
      if (e.blindT > 0) { canShoot = false; targetSpeed = Math.min(targetSpeed, e.walkSpeed * .5); faceX = Math.sin(e.t * 3); faceZ = Math.cos(e.t * 2.3); }
      e.speed = THREE.MathUtils.damp(e.speed, targetSpeed * (1 - e.crouchW * .5), 6, dt);
      if (e.speed > .05) { const moved = ctx.move(e, dirX * e.speed * dt, dirZ * e.speed * dt); if (!moved) ctx.move(e, -dirZ * e.strafe * e.speed * dt, dirX * e.strafe * e.speed * dt) || (e.strafe *= -1); }
      if (e.protectT > 0) { e.protectT -= dt; e.model.visible = e.protectT <= 0 || Math.floor(e.t * 12) % 2 === 0; } // spawn protection: flicker
      if (e.dashT > 0) { e.dashT -= dt; ctx.move(e, e.dashDir.x * 13 * dt, e.dashDir.z * 13 * dt); }
      if (e.stagger > 0) { ctx.move(e, e.staggerDir.x * e.stagger * dt * 3, e.staggerDir.z * e.stagger * dt * 3); e.stagger = THREE.MathUtils.damp(e.stagger, 0, 8, dt); }
      _q.setFromAxisAngle(UP, Math.atan2(faceX, faceZ)); e.holder.quaternion.slerp(_q, 1 - Math.exp(-(see ? 9 : 5) * dt));

      // animation layers: locomotion blend, crouch, aim, reload, head scan, flinch.
      // LOD: far or off-screen bots re-pose less often (the pose holds between updates).
      const camD = ctx.cam ? Math.hypot(pos.x - ctx.cam.x, pos.z - ctx.cam.z) : 0;
      const inView = !ctx.frustum || ctx.frustum.intersectsSphere(_sph.set(_v3.set(pos.x, 1, pos.z), 1.3));
      const every = !inView ? (camD < 12 ? 2 : 5) : camD > 60 ? 3 : camD > 38 ? 2 : 1;
      e.animAcc = (e.animAcc || 0) + dt; e.lodTick = (e.lodTick || 0) + 1;
      const wantShadow = camD < (ctx.shadowDist || 45); if (e.shadowOn !== wantShadow) { e.shadowOn = wantShadow; for (const m of e.meshes) m.castShadow = wantShadow; }
      const w = e.weights, sp = e.speed;
      e.crouchW = THREE.MathUtils.damp(e.crouchW, wantCrouch && sp < 2.4 ? 1 : 0, 6, dt);
      const wantAim = see && canShoot && dist < 40 ? 1 : 0;
      e.aim = THREE.MathUtils.damp(e.aim, wantAim, 7, dt);
      e.reloadW = THREE.MathUtils.damp(e.reloadW, e.reloadT > 0 ? 1 : 0, 8, dt);
      const look = see ? 0 : Math.sin(e.t * .7 + e.phase) * .55 * (1 - e.aim);
      e.lookYaw = THREE.MathUtils.damp(e.lookYaw, look, 3, dt);
      e.model.position.y = -.34 * e.crouchW;
      if (e.lodTick % every === 0) {
        const adt = e.animAcc; e.animAcc = 0;
        const tw = sp < .3 ? { Idle: 1, Walk: 0, Run: 0 } : sp < 2.4 ? { Idle: 0, Walk: 1, Run: 0 } : { Idle: 0, Walk: 0, Run: 1 };
        for (const k of ['Idle', 'Walk', 'Run']) { w[k] = THREE.MathUtils.damp(w[k], tw[k], 7, adt); e.act[k].setEffectiveWeight(w[k]); }
        e.act.Walk.timeScale = Math.max(.6, sp / 1.45); e.act.Run.timeScale = Math.max(.7, sp / 3.9);
        e.mixer.update(adt);
        if (e.crouchW > .01) { const c = e.crouchW * (sp > .3 ? .8 : 1); /* crouch-walk: walk cycle with bent knees */ for (const sd of ['Left', 'Right']) { e.bones[sd + 'UpLeg'].rotateX(-.85 * c); e.bones[sd + 'Leg'].rotateX(1.35 * c); } e.bones.spine.rotateX(.22 * c); }
        if (e.aim > .02) this.applyAim(e, player);
        if (e.reloadW > .02) { const r = e.reloadW, wob = Math.sin(e.t * 9) * .25; e.bones.arm.rotateX(.5 * r); e.bones.fore.rotateX(1.0 * r); e.bones.LeftArm.rotateX(-.5 * r); e.bones.LeftForeArm.rotateX((-1 + wob) * r); e.bones.head.rotateX(.25 * r); }
        e.bones.neck.rotateY(e.lookYaw * .4); e.bones.head.rotateY(e.lookYaw * .6); e.bones.head.rotateX(Math.sin(e.t * 1.7 + e.phase) * .025);
        if (e.flinch > .01) { e.bones.spine.rotateX(-e.flinch * .35); e.bones.spine.rotateZ(e.flinch * .15 * e.flinchSide); }
        e.holder.updateMatrixWorld(true);
        e.bones.head.getWorldPosition(_v2); e.holder.worldToLocal(_v2); e.headHit.position.copy(_v2).add(_hOff);
      }
      if (e.flinch > .01) e.flinch = THREE.MathUtils.damp(e.flinch, 0, 9, dt);
      e.bodyHit.position.y = 1.12 - e.crouchW * .34; e.legHit.position.y = .47 - e.crouchW * .2; e.legHit.scale.y = 1 - e.crouchW * .35;

      // shooting: reaction delay, short bursts, accuracy from difficulty, distance and your movement
      if (e.aim > .85 && e.spotT > e.reaction * D.reaction && e.mag > 0 && !ctx.passive) {
        const gap = e.burstLeft > 0 ? 160 + Math.random() * 90 : D.gap + Math.random() * D.gap * .8;
        if (now - e.lastAttack > gap) {
          if (e.burstLeft <= 0) e.burstLeft = 1 + Math.floor(Math.random() * 3);
          e.burstLeft--; e.mag--; e.lastAttack = now; e.flashT = .05; e.flinch += .08; e.flinchSide = 0;
          let chance = THREE.MathUtils.clamp(.62 - dist * .018, .08, .6) * D.acc * (T.speed > 3 ? .7 : 1) * (T.crouch ? .85 : 1) * (e.crouchW > .5 ? 1.1 : 1) * (e.spotT < e.reaction * D.reaction + .5 ? .5 : 1);
          ctx.onShoot(e, Math.random() < Math.min(.85, chance), dist, T);
        }
      }
      if (e.flashT > 0) { e.flashT -= dt; e.flash.material.opacity = 1; e.flash.material.rotation = Math.random() * 6; } else e.flash.material.opacity = 0;
    }

    for (let i = this.corpses.length - 1; i >= 0; i--) {
      const e = this.corpses[i]; e.deathT += dt;
      e.mixer.update(dt * Math.max(0, 1 - e.deathT * 3));
      const k = Math.min(1, e.deathT / .28), kneel = k * k * (3 - 2 * k);
      const t = Math.min(1, Math.max(0, (e.deathT - .18) / .55)), ease = t * t * (3 - 2 * t) * (1 + .08 * Math.sin(t * Math.PI));
      e.model.quaternion.copy(e.fallQ0).premultiply(_q2.setFromAxisAngle(e.fallAxis, ease * Math.PI / 2 * .98));
      e.model.position.y = -kneel * .38 * (1 - ease) + ease * .14 - e.crouchW * .34 * (1 - ease);
      for (const sd of ['Left', 'Right']) { e.bones[sd + 'UpLeg'].rotateX(-.6 * kneel * (1 - ease)); e.bones[sd + 'Leg'].rotateX(1.2 * kneel * (1 - ease)); }
      e.bones.spine.rotateX(kneel * .5 * (1 - ease)); e.bones.head.rotateX(ease * .3);
      e.bones.arm.rotateZ(ease * .6); e.bones.LeftArm.rotateZ(-ease * .6);
      e.flash.material.opacity = 0;
      if (e.deathT > 5) e.holder.position.y -= dt * .5;
      if (e.deathT > 7) { this.scene.remove(e.holder); this.corpses.splice(i, 1); }
    }
  }

  // Invisible body that only casts the player's shadow (walks/runs with the player).
  makePlayerBody() {
    const model = skeletonClone(this.src);
    model.traverse(o => { o.layers.set(1); o.castShadow = true; });
    const mixer = new THREE.AnimationMixer(model), act = {};
    for (const name of ['Idle', 'Walk', 'Run']) { act[name] = mixer.clipAction(this.clips.find(c => c.name === name)); act[name].play(); act[name].setEffectiveWeight(name === 'Idle' ? 1 : 0); }
    this.scene.add(model);
    const w = { Idle: 1, Walk: 0, Run: 0 };
    return {
      model,
      update(x, z, yaw, speed, dt) {
        model.position.set(x, 0, z); model.rotation.y = yaw;
        const tw = speed < .5 ? { Idle: 1, Walk: 0, Run: 0 } : speed < 6 ? { Idle: 0, Walk: 1, Run: 0 } : { Idle: 0, Walk: 0, Run: 1 };
        for (const k in w) { w[k] = THREE.MathUtils.damp(w[k], tw[k], 8, dt); act[k].setEffectiveWeight(w[k]); }
        act.Walk.timeScale = Math.max(.7, speed / 1.45 * .5); act.Run.timeScale = Math.max(.7, speed / 3.9 * .55);
        mixer.update(dt);
      },
    };
  }

  applyAim(e, target) {
    const { arm, fore, hand } = e.bones; const k = e.aim;
    e.holder.updateMatrixWorld(true);
    arm.getWorldPosition(_v);
    const want = _v2.set(target.x, target.y - .25, target.z).sub(_v).normalize();
    arm.getWorldQuaternion(_q);
    const cur = new THREE.Vector3(0, 1, 0).applyQuaternion(_q);
    const delta = new THREE.Quaternion().setFromUnitVectors(cur, want);
    arm.parent.getWorldQuaternion(_q2);
    const aimQ = _q2.invert().multiply(delta.multiply(_q));
    arm.quaternion.slerp(aimQ, k);
    fore.quaternion.slerp(new THREE.Quaternion(), k);
    hand.quaternion.slerp(new THREE.Quaternion(), k);
  }
}

function makeFlashTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,240,1)'); g.addColorStop(.25, 'rgba(255,210,120,.9)'); g.addColorStop(1, 'rgba(255,120,20,0)');
  x.fillStyle = g; x.beginPath();
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, r = i % 2 ? 12 : 32; x.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); }
  x.closePath(); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Realistic animated enemy soldiers (rigged human model with Idle / Walk / Run clips).
import * as THREE from 'three';
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js';

const UP = new THREE.Vector3(0, 1, 0);
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const hitMat = new THREE.MeshBasicMaterial({ visible: false });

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

  spawn(x, z) {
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
    const bones = { arm: B('RightArm'), fore: B('RightForeArm'), hand: B('RightHand'), spine: B('Spine1'), head: B('Head') };

    // Pistol mounted in the right hand (bones are in centimetres -> scale 100)
    const gun = makePistol();
    const mount = new THREE.Object3D();
    mount.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0)));
    mount.position.set(0, 7, 2.5); mount.scale.setScalar(100 / s); mount.add(gun); bones.hand.add(mount);

    // Hit volumes (invisible): head sphere follows the head bone, body capsule follows the hips height
    const headHit = new THREE.Mesh(new THREE.SphereGeometry(.15, 8, 6), hitMat); headHit.userData.part = 'head';
    const bodyHit = new THREE.Mesh(new THREE.CapsuleGeometry(.3, .75, 2, 8), hitMat); bodyHit.userData.part = 'body'; bodyHit.position.y = .85;
    holder.add(headHit, bodyHit);

    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flashTex, color: 0xffd28a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    flash.scale.setScalar(.35); gun.userData.muzzle.add(flash);

    const e = {
      holder, model, mixer, act, bones, gun, flash, headHit, bodyHit,
      hp: 100, dead: false, speed: 0, weights: { Idle: 1, Walk: 0, Run: 0 },
      lastAttack: performance.now() + Math.random() * 800, aim: 0, flinch: 0, flashT: 0,
      walkSpeed: 1.35 + Math.random() * .25, runSpeed: 3.6 + Math.random() * .6, strafe: Math.random() < .5 ? 1 : -1,
    };
    headHit.userData.enemy = bodyHit.userData.enemy = e;
    holder.traverse(o => { if (o.isMesh && o !== headHit && o !== bodyHit) o.userData.enemy = e; });
    this.scene.add(holder); this.list.push(e); return e;
  }

  hitMeshes() { const out = []; for (const e of this.list) out.push(e.headHit, e.bodyHit); return out; }

  clear() { for (const e of [...this.list, ...this.corpses]) this.scene.remove(e.holder); this.list.length = 0; this.corpses.length = 0; }

  damage(e, amount, fromDir) {
    if (e.dead) return false;
    e.hp -= amount; e.flinch = Math.min(1, e.flinch + .6 + amount / 120);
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

  // ctx: { player: Vector3, dt, now, losClear(from,to), move(e, dx, dz), onShoot(e, hit) }
  update(ctx) {
    const { dt, now, player } = ctx;
    for (const e of this.list) {
      const pos = e.holder.position;
      _v.set(player.x - pos.x, 0, player.z - pos.z); const dist = _v.length(); _v.normalize();
      _v2.set(pos.x, 1.45, pos.z);
      const see = dist < 30 && ctx.losClear(_v2, player);
      let targetSpeed = 0, dirX = _v.x, dirZ = _v.z;
      if (!see) targetSpeed = dist > 12 ? e.runSpeed : e.walkSpeed;
      else if (dist > 18) targetSpeed = e.runSpeed;
      else if (dist > 9) targetSpeed = e.walkSpeed;
      else if (dist < 5) { targetSpeed = e.walkSpeed * .8; dirX = -_v.x; dirZ = -_v.z; } // back off
      e.speed = THREE.MathUtils.damp(e.speed, targetSpeed, 6, dt);
      if (e.speed > .05) {
        const moved = ctx.move(e, dirX * e.speed * dt, dirZ * e.speed * dt);
        if (!moved) { // blocked by cover: sidestep along it
          ctx.move(e, -dirZ * e.strafe * e.speed * dt, dirX * e.strafe * e.speed * dt) || (e.strafe *= -1);
        }
      }
      // face the player smoothly
      const yaw = Math.atan2(_v.x, _v.z);
      _q.setFromAxisAngle(UP, yaw); e.holder.quaternion.slerp(_q, 1 - Math.exp(-8 * dt));

      // animation blend by ground speed
      const w = e.weights;
      const tw = e.speed < .3 ? { Idle: 1, Walk: 0, Run: 0 } : e.speed < 2.4 ? { Idle: 0, Walk: 1, Run: 0 } : { Idle: 0, Walk: 0, Run: 1 };
      for (const k of ['Idle', 'Walk', 'Run']) { w[k] = THREE.MathUtils.damp(w[k], tw[k], 7, dt); e.act[k].setEffectiveWeight(w[k]); }
      e.act.Walk.timeScale = Math.max(.6, e.speed / 1.45); e.act.Run.timeScale = Math.max(.7, e.speed / 3.9);
      e.mixer.update(dt);

      // aiming pose when standing and in sight
      const wantAim = see && dist < 24 && e.speed < 1.0 ? 1 : 0;
      e.aim = THREE.MathUtils.damp(e.aim, wantAim, 8, dt);
      if (e.aim > .02) this.applyAim(e, player);
      if (e.flinch > .01) { e.bones.spine.rotateX(-e.flinch * .35); e.flinch = THREE.MathUtils.damp(e.flinch, 0, 9, dt); }

      // hit volume follows the head
      e.holder.updateMatrixWorld(true);
      e.bones.head.getWorldPosition(_v2); e.holder.worldToLocal(_v2); e.headHit.position.copy(_v2).add(new THREE.Vector3(0, .1, .02));

      // shooting
      if (e.aim > .85 && now - e.lastAttack > 900 + Math.random() * 700) {
        e.lastAttack = now; e.flashT = .06; e.flinch += .15;
        const chance = THREE.MathUtils.clamp(.62 - dist * .022, .12, .58);
        ctx.onShoot(e, Math.random() < chance, dist);
      }
      if (e.flashT > 0) { e.flashT -= dt; e.flash.material.opacity = 1; e.flash.material.rotation = Math.random() * 6; } else e.flash.material.opacity = 0;
    }

    for (let i = this.corpses.length - 1; i >= 0; i--) {
      const e = this.corpses[i]; e.deathT += dt;
      e.mixer.update(dt * Math.max(0, 1 - e.deathT * 3));
      const t = Math.min(1, e.deathT / .55), ease = t * t * (3 - 2 * t) * (1 + .08 * Math.sin(t * Math.PI));
      e.model.quaternion.copy(e.fallQ0).premultiply(_q2.setFromAxisAngle(e.fallAxis, ease * Math.PI / 2 * .98));
      e.model.position.y = ease * .14;
      e.flash.material.opacity = 0;
      if (e.deathT > 4) e.holder.position.y -= dt * .5;
      if (e.deathT > 6) { this.scene.remove(e.holder); this.corpses.splice(i, 1); }
    }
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

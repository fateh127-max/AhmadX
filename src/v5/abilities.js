// Original operators and their abilities: smoke, mobility, heal, barrier, recon, flash and area denial.
import * as THREE from 'three';

export const ABILITIES = {
  smoke: { name: 'Veil', cd: 28, desc: 'Throw a canister that blooms into a smoke cloud for 18 s. Blocks sight lines for everyone.' },
  dash: { name: 'Slipstream', cd: 12, desc: 'Burst a few metres in the direction you are moving.' },
  heal: { name: 'Mend', cd: 30, desc: 'Restore 60 health over two seconds and patch up teammates within 8 m.' },
  barrier: { name: 'Bulwark', cd: 35, desc: 'Raise a bullet-proof energy wall in front of you for 20 s.' },
  recon: { name: 'Seeker dart', cd: 25, desc: 'Fire a dart that marks every enemy within 22 m of where it lands for 6 s, even through walls.' },
  flash: { name: 'Glare', cd: 20, desc: 'Throw a charge that bursts in the air and blinds anyone looking at it.' },
  fire: { name: 'Kindle', cd: 30, desc: 'Throw an incendiary that burns the ground for 7 s and denies the area.' },
};
export const AGENTS = [
  { id: 'vesper', name: 'Vesper', role: 'Controller', color: '#8fa8ff', bio: 'Former harbour pilot. Blinds lanes with smoke and slips through gaps.', q: 'smoke', e: 'dash' },
  { id: 'halcyon', name: 'Halcyon', role: 'Sentinel', color: '#7dffc4', bio: 'Field medic who holds ground with portable shield walls.', q: 'heal', e: 'barrier' },
  { id: 'ridge', name: 'Ridge', role: 'Initiator', color: '#ffd36b', bio: 'Recon specialist. Finds enemies first and blinds them before entry.', q: 'recon', e: 'flash' },
  { id: 'cinder', name: 'Cinder', role: 'Duelist', color: '#ff8a5c', bio: 'Breacher who burns defenders out of corners, then flashes in.', q: 'fire', e: 'flash' },
];
export const ABILITY_SVG = {
  smoke: '<svg viewBox="0 0 24 24"><circle cx="8" cy="14" r="5"/><circle cx="15" cy="11" r="6"/><circle cx="17" cy="17" r="4"/></svg>',
  dash: '<svg viewBox="0 0 24 24"><path d="M3 12l7-6v4h11v4H10v4z" transform="rotate(180 12 12)"/></svg>',
  heal: '<svg viewBox="0 0 24 24"><path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/></svg>',
  barrier: '<svg viewBox="0 0 24 24"><path d="M3 5h18v14H3zM5 7v4h6V7zm8 0v4h6V7zM5 13v4h4v-4zm6 0v4h8v-4z"/></svg>',
  recon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="1.6"/></svg>',
  flash: '<svg viewBox="0 0 24 24"><path d="M12 1l2.4 7.2L22 9l-6 4.6L18 21l-6-4.3L6 21l2-7.4L2 9l7.6-.8z"/></svg>',
  fire: '<svg viewBox="0 0 24 24"><path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-7 0 3 2 4 3 4-1-3-1-6 0-9z"/></svg>',
};

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3();
function makePuffTexture() { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const g = x.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.5, 'rgba(255,255,255,.65)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

export class AbilitySystem {
  // h: hooks { scene, colliders, soldiers(), playerTeam(), eye(), yaw(), pitch(), rayWorld, losClear, heal(n), dash(), hurtPlayer(v, by), damageBot(e, v), reveal(e, t), flashPlayer(k), sfx }
  constructor(h) {
    this.h = h; this.smokes = []; this.fires = []; this.barriers = []; this.projectiles = []; this.marks = [];
    this.cd = { q: 0, e: 0 }; this.agent = AGENTS[0]; this.castLog = {}; this.puff = makePuffTexture(); this.healLeft = 0;
    this.barrierMat = new THREE.MeshStandardMaterial({ color: 0x66d9ff, emissive: 0x1d8fb5, emissiveIntensity: 1.2, transparent: true, opacity: .42, roughness: .2, metalness: .1, side: THREE.DoubleSide, depthWrite: false });
    this.edgeMat = new THREE.MeshBasicMaterial({ color: 0xbff3ff });
    this.markMat = new THREE.SpriteMaterial({ map: this.puff, color: 0xff3030, depthTest: false, depthWrite: false, transparent: true, opacity: .95 });
  }
  setAgent(id) { this.agent = AGENTS.find(a => a.id === id) || AGENTS[0]; this.reset(); }
  reset() {
    const s = this.h.scene; for (const o of [...this.smokes, ...this.fires]) s.remove(o.g);
    for (const b of this.barriers) { s.remove(b.g); const i = this.h.colliders.indexOf(b.col); if (i >= 0) this.h.colliders.splice(i, 1); }
    for (const p of this.projectiles) s.remove(p.m); for (const m of this.marks) m.s.parent?.remove(m.s);
    this.smokes = []; this.fires = []; this.barriers = []; this.projectiles = []; this.marks = []; this.cd = { q: 0, e: 0 }; this.healLeft = 0;
  }
  state() { const a = this.agent; return [['q', 'Q', a.q], ['e', 'E', a.e]].map(([k, key, id]) => ({ key, id, name: ABILITIES[id].name, cd: this.cd[k], max: ABILITIES[id].cd })); }
  use(slot) {
    const id = this.agent[slot]; if (this.cd[slot] > 0) return false;
    const ok = this['do_' + id](); if (ok !== false) this.cd[slot] = ABILITIES[id].cd; return ok !== false;
  }
  // ---- abilities ----
  throwDir() { const y = this.h.yaw(), p = this.h.pitch() + .12; return new THREE.Vector3(-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)).normalize(); }
  get me() { return { team: this.h.playerTeam(), isPlayer: true, entry: this.h.me() }; }
  launch(kind, speed, color, onLand, airburst, from, dir) {
    from = from || this.h.eye(); dir = dir || this.throwDir();
    const m = new THREE.Mesh(this.projGeo || (this.projGeo = new THREE.SphereGeometry(.06, 8, 6)), new THREE.MeshStandardMaterial({ color, roughness: .4, metalness: .6 }));
    m.position.copy(from).addScaledVector(dir, .5); this.h.scene.add(m);
    this.projectiles.push({ m, v: dir.clone().multiplyScalar(speed), kind, onLand, airburst, t: 0 }); this.h.sfx.playThrow();
  }
  do_smoke() { this.launch('smoke', 16, 0x6b7380, p => this.spawnSmoke(p)); }
  do_flash() { const me = this.me; this.launch('flash', 18, 0xe8e2c8, p => this.popFlash(p, me), .55); }
  do_fire() { const me = this.me; this.launch('fire', 15, 0xb4442a, p => this.spawnFire(p, me)); }
  do_recon() { const me = this.me; this.launch('recon', 34, 0xffd36b, p => this.popRecon(p, me)); }
  do_dash() { this.h.dash(); this.h.sfx.playDash(); }
  do_heal() { this.healLeft = 60; this.h.sfx.playHeal(); const eye = this.h.eye(); for (const e of this.h.soldiers().list) if (e.team === this.h.playerTeam() && e.holder.position.distanceTo(_a.set(eye.x, 0, eye.z)) < 8) e.hp = Math.min(e.maxHp || 100, e.hp + 60); this.ring(eye, 0x7dffc4); }
  do_barrier() { const y = this.h.yaw(), eye = this.h.eye(); this.placeWall(eye, -Math.sin(y), -Math.cos(y), Math.max(0, eye.y - 1.7)); }
  placeWall(eye, fx, fz, base) {
    const cx = eye.x + fx * 2.6, cz = eye.z + fz * 2.6, alongX = Math.abs(fz) > Math.abs(fx); // wall faces the way you look, snapped to the street grid
    const w = 4.6, d = .3, hgt = 2.7;
    const col = alongX ? { minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, y0: base, h: base + hgt, mat: 'barrier' } : { minX: cx - d / 2, maxX: cx + d / 2, minZ: cz - w / 2, maxZ: cz + w / 2, y0: base, h: base + hgt, mat: 'barrier' };
    const g = new THREE.Group(); const wall = new THREE.Mesh(new THREE.BoxGeometry(alongX ? w : d, hgt, alongX ? d : w), this.barrierMat); g.add(wall);
    for (const sy of [-hgt / 2, hgt / 2]) { const e = new THREE.Mesh(new THREE.BoxGeometry(alongX ? w : .05, .05, alongX ? .05 : w), this.edgeMat); e.position.y = sy; g.add(e); }
    g.position.set(cx, base + hgt / 2, cz); g.scale.y = .01; this.h.scene.add(g); this.h.colliders.push(col);
    this.barriers.push({ g, col, t: 20 }); this.h.sfx.playBarrier();
  }
  spawnSmoke(p) {
    const g = new THREE.Group(), R = 4.5; g.position.copy(p); g.position.y = Math.max(p.y, 0) + 1.6;
    for (let i = 0; i < 26; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.puff, color: new THREE.Color().setHSL(.6, .06, .62 + Math.random() * .12), transparent: true, opacity: 0, depthWrite: false })); const u = Math.random() * Math.PI * 2, v = Math.acos(2 * Math.random() - 1), r = R * Math.cbrt(Math.random()) * .8; s.position.set(Math.sin(v) * Math.cos(u) * r, Math.cos(v) * r * .55, Math.sin(v) * Math.sin(u) * r); s.scale.setScalar(4 + Math.random() * 2.5); g.add(s); }
    this.h.scene.add(g); this.smokes.push({ g, c: g.position.clone(), r: R, t: 18, max: 18 }); this.h.sfx.playSmoke(g.position);
  }
  spawnFire(p, owner) {
    const g = new THREE.Group(), R = 3.4, ground = new THREE.Vector3(p.x, Math.max(0, p.y) + .03, p.z); g.position.copy(ground);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(R, 32), new THREE.MeshBasicMaterial({ color: 0xff6a1a, transparent: true, opacity: .35, depthWrite: false, blending: THREE.AdditiveBlending })); disc.rotation.x = -Math.PI / 2; g.add(disc);
    const light = new THREE.PointLight(0xff7a2a, 30, 12, 2); light.position.y = 1; g.add(light);
    const flames = []; for (let i = 0; i < 22; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.puff, color: 0xffa040, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .8 })); const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * R; s.userData = { x: Math.cos(a) * r, z: Math.sin(a) * r, ph: Math.random() * 6 }; g.add(s); flames.push(s); }
    this.h.scene.add(g); this.fires.push({ g, c: ground, r: R, t: 7, light, flames, owner: owner || this.me }); this.h.sfx.playFire(ground);
  }
  popFlash(p, owner) {
    owner = owner || this.me;
    this.h.sfx.playFlash(p);
    const flare = new THREE.PointLight(0xffffff, 400, 30, 2); flare.position.copy(p); this.h.scene.add(flare); setTimeout(() => this.h.scene.remove(flare), 120);
    for (const e of this.h.soldiers().list) {
      if (e.team === owner.team) continue;
      const d = e.eye.distanceTo(p); if (d > 28 || !this.h.losClear(e.eye, p)) continue;
      const fwd = _d.set(0, 0, 1).applyQuaternion(e.holder.quaternion), to = _a.subVectors(p, e.eye).normalize(); const facing = fwd.x * to.x + fwd.z * to.z;
      e.blindT = Math.max(e.blindT, (facing > .1 ? 3.2 : 1.2) * (1 - d / 40));
    }
    const eye = this.h.eye(), dP = eye.distanceTo(p);
    if ((owner.isPlayer || owner.team !== this.h.playerTeam()) && this.h.playerAlive() && dP < 28 && this.h.losClear(eye, p)) { const y = this.h.yaw(), f = _d.set(-Math.sin(y), 0, -Math.cos(y)), to = _a.subVectors(p, eye).normalize(); const facing = f.x * to.x + f.z * to.z + Math.max(0, to.y) * .5; if (facing > .2) this.h.flashPlayer(Math.min(1, facing * (1 - dP / 32) * 1.4)); }
  }
  popRecon(p, owner) {
    owner = owner || this.me; this.h.sfx.playRecon(); this.ring(p, 0xffd36b);
    if (!owner.isPlayer) { // a bot's dart: its team learns where the enemies near the dart are
      const found = []; const eye = this.h.eye();
      if (owner.team !== this.h.playerTeam() && this.h.playerAlive() && Math.hypot(eye.x - p.x, eye.z - p.z) < 22) found.push(eye.clone());
      for (const e of this.h.soldiers().list) if (e.team !== owner.team && e.holder.position.distanceTo(_a.set(p.x, 0, p.z)) < 22) { found.push(e.eye.clone()); if (e.team === this.h.playerTeam()) this.h.reveal(e, 0); }
      for (const f of found) for (const e of this.h.soldiers().list) if (e.team === owner.team) { e.lastSeen = f; e.lastSeenT = performance.now(); if (e.state === 'patrol' || e.state === 'investigate') e.state = 'engage'; }
      if (found.length && owner.team !== this.h.playerTeam()) this.h.spotted?.();
      return;
    }
    for (const e of this.h.soldiers().list) {
      if (e.team === owner.team || e.holder.position.distanceTo(_a.set(p.x, 0, p.z)) > 22) continue;
      this.h.reveal(e, 6);
      const s = new THREE.Sprite(this.markMat); s.scale.setScalar(.55); s.position.set(0, 2.15, 0); s.renderOrder = 20; e.holder.add(s); this.marks.push({ s, t: 6 });
    }
  }
  ring(p, color) {
    const m = new THREE.Mesh(new THREE.RingGeometry(.2, .35, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .8, side: THREE.DoubleSide, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(p.x, Math.max(.05, p.y - 1.6), p.z); this.h.scene.add(m); this.smokes.push({ g: m, ring: true, t: .8, max: .8 });
  }
  // ---- bots ----
  // Lob from a bot's eye so the projectile lands near `to` (45-ish degree arc; gravity 14 m/s²)
  lobDir(from, to, speedOut) { const dx = to.x - from.x, dz = to.z - from.z, d = Math.max(2, Math.hypot(dx, dz)), th = .62, v = Math.sqrt(d * 14 / Math.sin(2 * th)); speedOut.v = Math.min(24, v); return new THREE.Vector3(dx / d * Math.cos(th), Math.sin(th), dz / d * Math.cos(th)); }
  botCast(e, id, tgtPos) {
    const owner = { team: e.team, isPlayer: false, entry: e.entry, e }, from = e.eye.clone(), sp = {};
    this.castLog[id] = (this.castLog[id] || 0) + 1; // counted for QA
    if (id === 'smoke') { const to = from.clone().lerp(tgtPos, .55), dir = this.lobDir(from, to, sp); this.launch('smoke', sp.v, 0x6b7380, p => this.spawnSmoke(p), 0, from, dir); }
    else if (id === 'flash') { const to = from.clone().lerp(tgtPos, .7), dir = this.lobDir(from, to, sp); this.launch('flash', sp.v, 0xe8e2c8, p => this.popFlash(p, owner), Math.max(.35, Math.hypot(to.x - from.x, to.z - from.z) / (sp.v * Math.cos(.62)) * .85), from, dir); }
    else if (id === 'fire') { const dir = this.lobDir(from, tgtPos, sp); this.launch('fire', sp.v, 0xb4442a, p => this.spawnFire(p, owner), 0, from, dir); }
    else if (id === 'recon') { const dir = new THREE.Vector3().subVectors(tgtPos, from).setY(0).normalize(); dir.y = .12; dir.normalize(); this.launch('recon', 34, 0xffd36b, p => this.popRecon(p, owner), 0, from, dir); }
    else if (id === 'heal') { if (this.h.eye().distanceTo(e.eye) < 15) this.h.sfx.playHeal(); for (const o of this.h.soldiers().list) if (o.team === e.team && o.holder.position.distanceTo(e.holder.position) < 8) o.hp = Math.min(o.maxHp || 100, o.hp + 60); if (e.team === this.h.playerTeam() && this.h.eye().distanceTo(e.eye) < 8) this.h.heal(40); this.ring(e.eye, 0x7dffc4); }
    else if (id === 'barrier') { const dx = tgtPos.x - e.holder.position.x, dz = tgtPos.z - e.holder.position.z, d = Math.hypot(dx, dz) || 1; this.placeWall(e.eye, dx / d, dz / d, 0); }
    else if (id === 'dash') { const dx = tgtPos.x - e.holder.position.x, dz = tgtPos.z - e.holder.position.z, d = Math.hypot(dx, dz) || 1; e.dashDir = { x: dx / d, z: dz / d }; e.dashT = .3; this.h.sfx.playStep('sand', e.holder.position); }
  }
  // Does the segment a→b pass through a smoke cloud?
  smokeBlocks(a, b) {
    for (const s of this.smokes) {
      if (s.ring || s.t < 1) continue;
      _d.subVectors(b, a); const len = _d.length(); _d.divideScalar(len || 1);
      const t = Math.max(0, Math.min(len, _a.subVectors(s.c, a).dot(_d))); _b.copy(a).addScaledVector(_d, t);
      if (_b.distanceToSquared(s.c) < s.r * s.r * .8) return true;
    }
    return false;
  }
  update(dt) {
    const h = this.h; this.cd.q = Math.max(0, this.cd.q - dt); this.cd.e = Math.max(0, this.cd.e - dt);
    if (this.healLeft > 0) { const n = Math.min(this.healLeft, 30 * dt); this.healLeft -= n; h.heal(n); }
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i]; p.t += dt; p.v.y -= (p.kind === 'recon' ? 6 : 14) * dt;
      const step = p.v.clone().multiplyScalar(dt), len = step.length(), dir = step.clone().divideScalar(len || 1);
      const hit = h.rayWorld(p.m.position, dir, len + .05);
      if (p.airburst && p.t >= p.airburst) { p.onLand(p.m.position.clone()); h.scene.remove(p.m); this.projectiles.splice(i, 1); continue; }
      if (hit) {
        const at = hit.point.clone().addScaledVector(hit.normal, .05);
        if (p.kind === 'recon' || hit.normal.y > .6 || p.t > 3) { p.onLand(at); h.scene.remove(p.m); this.projectiles.splice(i, 1); continue; }
        p.m.position.copy(at); p.v.reflect(hit.normal).multiplyScalar(.45); continue; // bounce off walls
      }
      p.m.position.add(step);
      if (p.t > 4) { p.onLand(p.m.position.clone()); h.scene.remove(p.m); this.projectiles.splice(i, 1); }
    }
    for (let i = this.smokes.length - 1; i >= 0; i--) {
      const s = this.smokes[i]; s.t -= dt;
      if (s.ring) { const k = 1 - s.t / s.max; s.g.scale.setScalar(1 + k * 30); s.g.material.opacity = .8 * (1 - k); }
      else { const age = s.max - s.t, a = Math.min(1, age / 1.2) * Math.min(1, s.t / 2); s.g.rotation.y += dt * .05; for (const c of s.g.children) c.material.opacity = .92 * a; }
      if (s.t <= 0) { h.scene.remove(s.g); this.smokes.splice(i, 1); }
    }
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const f = this.fires[i]; f.t -= dt; const tt = performance.now() / 1000;
      f.light.intensity = 24 + Math.sin(tt * 23) * 6 + Math.random() * 6;
      for (const s of f.flames) { const u = s.userData, k = (tt * .9 + u.ph) % 1; s.position.set(u.x, k * 1.6, u.z); s.scale.setScalar(.9 * (1 - k) + .3); s.material.opacity = .85 * (1 - k) * Math.min(1, f.t); }
      for (const e of h.soldiers().list) if (e.team !== f.owner.team && Math.hypot(e.holder.position.x - f.c.x, e.holder.position.z - f.c.z) < f.r) h.damageBot(e, 32 * dt, f.owner.entry);
      const eye = h.eye(); if ((f.owner.isPlayer || f.owner.team !== h.playerTeam()) && Math.hypot(eye.x - f.c.x, eye.z - f.c.z) < f.r && eye.y - 1.7 < f.c.y + .6) h.hurtPlayer(14 * dt, f.owner.e || null);
      if (f.t <= 0) { h.scene.remove(f.g); this.fires.splice(i, 1); }
    }
    for (let i = this.barriers.length - 1; i >= 0; i--) {
      const b = this.barriers[i]; b.t -= dt; b.g.scale.y = Math.min(1, b.g.scale.y + dt * 5) * (b.t < .4 ? b.t / .4 : 1);
      this.barrierMat.opacity = .36 + Math.sin(performance.now() * .004) * .06;
      if (b.t <= 0) { h.scene.remove(b.g); const k = h.colliders.indexOf(b.col); if (k >= 0) h.colliders.splice(k, 1); this.barriers.splice(i, 1); }
    }
    for (let i = this.marks.length - 1; i >= 0; i--) { const m = this.marks[i]; m.t -= dt; if (m.t <= 0 || !m.s.parent) { m.s.parent?.remove(m.s); this.marks.splice(i, 1); } }
  }
}

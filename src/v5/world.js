// Courtyard level: same layout and colliders as v4, with realistic materials and props.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import * as T from './textures.js';

export function buildWorld(scene, { lowSpec }) {
  const colliders = [];
  const S = 512;
  const mats = {
    floor: T.pbr(T.stonePaving(lowSpec ? 512 : 1024)),
    wallSand: T.pbr(T.plaster([205, 172, 136], S, 11)),
    wallTerra: T.pbr(T.plaster([168, 104, 78], S, 12)),
    stone: T.pbr(T.sandstoneBlocks(S, 5)),
    concrete: T.pbr(T.concrete(S, 21)),
    wood: T.pbr(T.woodPlanks(S, 31)),
    woodDark: T.pbr(T.woodPlanks(S, 37, [96, 66, 40], 2)),
    barrelBlue: T.pbr(T.paintedMetal([40, 78, 118], S, 41), { metalness: .55 }),
    barrelRed: T.pbr(T.paintedMetal([140, 38, 30], S, 43), { metalness: .55 }),
    fabric: T.pbr(T.fabric([170, 52, 72], 256, 51), { side: THREE.DoubleSide }),
    fabricSand: T.pbr(T.fabric([196, 170, 120], 256, 53), { side: THREE.DoubleSide }),
    steel: new THREE.MeshStandardMaterial({ color: 0x55595e, roughness: .45, metalness: .85 }),
    shadowRecess: new THREE.MeshStandardMaterial({ color: 0x15110d, roughness: 1 }),
  };

  const add = (m) => { m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
  const solid = (x, z, w, d, h = 10) => colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, h });
  function block(x, y, z, w, h, d, mat, { tile = 2, round = 0, isSolid = false } = {}) {
    const g = round > 0 ? new RoundedBoxGeometry(w, h, d, 3, round) : new THREE.BoxGeometry(w, h, d);
    T.planarUV(g, tile, x, y + h / 2, z);
    const m = add(new THREE.Mesh(g, mat)); m.position.set(x, y + h / 2, z);
    if (isSolid) solid(x, z, w, d, y + h);
    return m;
  }

  // Ground
  const fg = new THREE.PlaneGeometry(90, 100); fg.rotateX(-Math.PI / 2); T.planarUV(fg, 3.2);
  const floor = new THREE.Mesh(fg, mats.floor); floor.position.z = -8; floor.receiveShadow = true; scene.add(floor);

  // Perimeter walls (plaster, sandstone plinth and coping, recessed windows)
  function wall(x, z, w, d, mat) {
    block(x, 0, z, w, 10, d, mat, { tile: 3, isSolid: true });
    block(x, 0, z, w + .25, 1.1, d + .25, mats.stone, { tile: 2.4 });
    block(x, 9.6, z, w + .35, .45, d + .35, mats.stone, { tile: 2.4 });
  }
  wall(0, -30, 48, 2, mats.wallTerra);
  wall(-25, -7, 2, 48, mats.wallSand);
  wall(25, -7, 2, 48, mats.wallSand);
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
    const z = -20 + i * 11, x = side * 23.97;
    const frame = block(x, 4.6, z, .12, 2.6, 1.7, mats.stone, { tile: 1.5 });
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.2), mats.shadowRecess); glass.position.set(x - side * .07, 5.9, z); glass.rotation.y = -side * Math.PI / 2; scene.add(glass);
    for (const s of [-1, 1]) { const sh = block(x - side * .1, 4.7, z + s * 1.15, .06, 2.4, .62, mats.woodDark, { tile: 1 }); sh.rotation.y = s * side * .5; }
  }

  // Cover blocks (same footprints as v4) in cast concrete with bevelled edges
  block(-14, 0, -10, 5, 3.2, 4, mats.concrete, { tile: 2.5, round: .08, isSolid: true });
  block(13, 0, -12, 6, 2.7, 4, mats.concrete, { tile: 2.5, round: .08, isSolid: true });
  block(-6, 0, 0, 4, 2.5, 3, mats.concrete, { tile: 2.5, round: .08, isSolid: true });
  block(8, 0, 3, 5, 2.8, 3, mats.concrete, { tile: 2.5, round: .08, isSolid: true });

  // Colonnade and gate (sandstone)
  for (let i = 0; i < 8; i++) {
    const x = -21 + i * 6;
    block(x, 0, -27, 1.5, .5, 1.5, mats.stone, { tile: 1.6, round: .04 });
    block(x, .5, -27, 1.1, 7, 1.1, mats.stone, { tile: 1.6 });
    block(x, 7.5, -27, 1.5, .5, 1.5, mats.stone, { tile: 1.6, round: .04 });
  }
  block(0, 8, -27, 44, .6, 1.4, mats.stone, { tile: 2 });
  block(-5.6, 0, -28, 3.4, 8, 2.2, mats.stone, { tile: 2 });
  block(5.6, 0, -28, 3.4, 8, 2.2, mats.stone, { tile: 2 });
  block(0, 6, -28, 8, 2, 2.2, mats.stone, { tile: 2 });
  const door = block(0, 0, -29, 7.8, 6, .2, mats.woodDark, { tile: 1.2 });
  door.position.z = -28.9;

  // Sagging fabric awnings with steel poles
  for (const [x, z, s, m] of [[-10, -4, 10, mats.fabric], [2, -9, 12, mats.fabricSand], [12, -2, 8, mats.fabric]]) {
    const g = new THREE.PlaneGeometry(s, 5, 24, 10); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const u = p.getX(i) / s, v = p.getY(i) / 5; p.setZ(i, Math.cos(u * Math.PI) * .28 * (1 - 4 * v * v) + Math.cos(u * Math.PI) * .08); } // +z sags downward after rotation
    g.computeVertexNormals();
    const a = new THREE.Mesh(g, m); a.rotation.x = Math.PI / 2 + .13; a.position.set(x, 7.5, z); a.castShadow = true; a.receiveShadow = true; scene.add(a);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const py = 7.5 + sz * Math.sin(.13) * 2.5 * -1;
      const pole = add(new THREE.Mesh(new THREE.CylinderGeometry(.06, .07, py, 10), mats.steel));
      pole.position.set(x + sx * (s / 2 - .1), py / 2, z + sz * 2.45);
      solid(pole.position.x, pole.position.z, .24, .24, 0);
    }
  }

  // Wooden crates
  function crate(x, y, z, size = 1.25, rot = 0) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rot;
    const body = new THREE.Mesh(T.planarUV(new THREE.BoxGeometry(size * .96, size * .96, size * .96), size * .96), mats.wood); body.position.y = size / 2; g.add(body);
    const e = .09, L = size;
    const strip = (w, h, d, px, py, pz) => { const m = new THREE.Mesh(T.planarUV(new THREE.BoxGeometry(w, h, d), .7), mats.woodDark); m.position.set(px, py, pz); g.add(m); };
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      strip(e, L, e, a * (L / 2 - e / 2), L / 2, b * (L / 2 - e / 2));
      strip(L, e, e, 0, b > 0 ? L - e / 2 : e / 2, a * (L / 2 - e / 2));
      strip(e, e, L, a * (L / 2 - e / 2), b > 0 ? L - e / 2 : e / 2, 0);
    }
    for (const a of [-1, 1]) { const d = new THREE.Mesh(new THREE.BoxGeometry(L * 1.3, e * .8, e * .5), mats.woodDark); d.position.set(0, L / 2, a * (L / 2 - .01)); d.rotation.z = Math.PI / 4; g.add(d); }
    g.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
    scene.add(g); return g;
  }
  for (const [x, z, stack, r] of [[-21.6, 5, 2, .1], [-20.2, 6.6, 1, -.2], [20.8, -18, 2, .05], [21, -16.4, 1, .3], [19.4, -18.2, 1, -.1], [-21.4, -19, 1, .2]]) {
    for (let k = 0; k < stack; k++) crate(x + (k ? .08 : 0), k * 1.25, z, 1.25, r + k * .15);
    solid(x, z, 1.5, 1.5, stack * 1.25);
  }

  // Oil drums
  function barrel(x, z, mat, tilt = 0) {
    const pts = []; const R = .3, H = .9;
    pts.push(new THREE.Vector2(0, 0), new THREE.Vector2(R - .01, 0), new THREE.Vector2(R, .02));
    for (const y of [.3, .6]) { pts.push(new THREE.Vector2(R, y - .025), new THREE.Vector2(R + .015, y), new THREE.Vector2(R, y + .025)); }
    pts.push(new THREE.Vector2(R, H - .02), new THREE.Vector2(R - .01, H), new THREE.Vector2(R - .03, H - .01), new THREE.Vector2(0, H - .01));
    const g = new THREE.LatheGeometry(pts, 28);
    const m = add(new THREE.Mesh(g, mat)); m.position.set(x, 0, z); m.rotation.y = tilt;
    solid(x, z, .7, .7, .9); return m;
  }
  barrel(-18, 12, mats.barrelBlue); barrel(-17.3, 12.6, mats.barrelRed, 1); barrel(-18.2, 13.3, mats.barrelBlue, 2);
  barrel(18, 10, mats.barrelRed); barrel(21, -4, mats.barrelBlue); barrel(21.6, -3.3, mats.barrelBlue, 1.4);

  // ---------- round 2: surroundings and detail ----------
  // Contact shadows where walls and objects meet the ground
  const edgeTex = T.contactShadow('edge'), boxTex = T.contactShadow('box');
  const shadowMat = (map) => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, color: 0xffffff });
  const edgeMat = shadowMat(edgeTex), blobMat = shadowMat(boxTex);
  function groundStrip(x, z, w, d, rotY) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), edgeMat); m.rotation.set(-Math.PI / 2, 0, rotY); m.position.set(x, .012, z); m.renderOrder = 1; scene.add(m); }
  groundStrip(-23.3, -5, 48, 1.4, Math.PI / 2);   // left wall
  groundStrip(23.3, -5, 48, 1.4, -Math.PI / 2);   // right wall
  groundStrip(0, -28.2, 48, 1.4, 0);              // back wall (colonnade side)
  function blob(x, z, w, d) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), blobMat); m.rotation.x = -Math.PI / 2; m.position.set(x, .014, z); m.renderOrder = 1; scene.add(m); }
  for (const c of colliders) { const w = c.maxX - c.minX, d = c.maxZ - c.minZ; if (w < 30 && d < 30 && w > .5) blob((c.minX + c.maxX) / 2, (c.minZ + c.maxZ) / 2, w * 1.25 + .9, d * 1.25 + .9); }

  // Town buildings beyond the walls (visible over the wall tops)
  const glass = new THREE.MeshStandardMaterial({ color: 0x1c242c, roughness: .12, metalness: .7 });
  const winGeo = new THREE.PlaneGeometry(1.3, 1.7);
  const windows = [];
  const tankMat = new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: .5 });
  const acMat = new THREE.MeshStandardMaterial({ color: 0xcfcfc8, roughness: .45, metalness: .3 });
  const houseMats = [mats.wallSand, mats.wallTerra, mats.stone];
  const R = (() => { let s = 99; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  function house(cx, cz, w, d, h, face) {
    // face: direction (+x,-x,+z,-z) the facade looks toward
    const m = block(cx, 0, cz, w, h, d, houseMats[Math.floor(R() * 3)], { tile: 3 });
    block(cx, h, cz, w + .2, .7, d + .2, mats.stone, { tile: 2 });
    const fw = face[0] !== 0 ? d : w, floors = Math.floor(h / 3.3), cols = Math.max(2, Math.floor(fw / 3.2));
    for (let f = 1; f < floors; f++) for (let k = 0; k < cols; k++) {
      if (R() < .12) continue;
      const along = -fw / 2 + (k + .5) * fw / cols, y = f * 3.3 + 1.2;
      const px = face[0] ? cx + face[0] * (w / 2 + .02) : cx + along, pz = face[1] ? cz + face[1] * (d / 2 + .02) : cz + along;
      windows.push({ px, y, pz, ry: face[0] ? face[0] * Math.PI / 2 : (face[1] > 0 ? 0 : Math.PI) });
    }
    if (R() < .8) { const t = add(new THREE.Mesh(new THREE.CylinderGeometry(.7, .7, 1.4, 16), tankMat)); t.position.set(cx + (R() - .5) * w * .5, h + .7 + .7, cz + (R() - .5) * d * .5); }
    for (let i = 0; i < 2; i++) { const a = add(new THREE.Mesh(new THREE.BoxGeometry(.9, .6, .7), acMat)); a.position.set(cx + (R() - .5) * w * .6, h + 1, cz + (R() - .5) * d * .6); }
    return m;
  }
  for (let z = -38; z < 30; z += 10 + R() * 3) { house(-33.5 - R() * 3, z, 9, 9, 12 + R() * 6, [1, 0]); house(33.5 + R() * 3, z + 2, 9, 9, 12 + R() * 6, [-1, 0]); }
  for (let x = -27; x < 30; x += 10 + R() * 3) { house(x, -38 - R() * 3, 9, 9, 12 + R() * 7, [0, 1]); if (lowSpec ? x % 2 : true) house(x + 3, 34 + R() * 3, 9, 9, 10 + R() * 6, [0, -1]); }
  const winMesh = new THREE.InstancedMesh(winGeo, glass, windows.length); const o3 = new THREE.Object3D();
  windows.forEach((w, i) => { o3.position.set(w.px, w.y, w.pz); o3.rotation.set(0, w.ry, 0); o3.updateMatrix(); winMesh.setMatrixAt(i, o3.matrix); });
  scene.add(winMesh);

  // Palm trees (bent trunks, alpha-cut fronds)
  const barkMat = T.pbr(T.bark(256));
  const frondMat = new THREE.MeshStandardMaterial({ map: T.frond(), alphaTest: .45, side: THREE.DoubleSide, roughness: .7 });
  function palm(x, z, h, lean = .6, rot = 0) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot;
    const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector3(Math.sin(t * 1.2) * lean, t * h, 0)); }
    const curve = new THREE.CatmullRomCurve3(pts);
    const trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, .22, 10), barkMat);
    const top = curve.getPoint(1); trunk.castShadow = true; g.add(trunk);
    for (let i = 0; i < 13; i++) {
      const fg = new THREE.PlaneGeometry(.9, 3.4, 1, 10); fg.translate(0, 1.7, 0);
      const p = fg.attributes.position; for (let k = 0; k < p.count; k++) { const yy = p.getY(k); p.setZ(k, -(yy * yy) * .16); }
      fg.computeVertexNormals();
      const f = new THREE.Mesh(fg, frondMat); f.castShadow = true;
      f.position.copy(top); f.rotation.set(0, i / 13 * Math.PI * 2 + Math.random() * .3, 0); f.rotateX(-(.35 + Math.random() * .5));
      g.add(f);
    }
    scene.add(g); return g;
  }
  palm(-21.2, 17.5, 8, .7, .4); solid(-21.2, 17.5, .6, .6, 0);
  palm(21, 16.5, 9, .9, 2.6); solid(21, 16.5, .6, .6, 0);
  palm(-12, -35, 14, 1, 1); palm(9, -36, 15, .8, 2); palm(-36, 0, 13, .7, 0); palm(37, -8, 14, .9, 3);

  // Sandbag positions (low cover, you can shoot over them)
  const bagGeo = new RoundedBoxGeometry(.62, .2, .34, 2, .08);
  const bagMat = T.pbr(T.fabric([170, 150, 108], 256, 71));
  const bagSpots = [];
  function sandbags(x, z, len, rotY) {
    const n = Math.round(len / .6);
    for (let r = 0; r < 3; r++) for (let i = 0; i < n - (r % 2); i++) {
      const a = -len / 2 + .3 + i * .6 + (r % 2) * .3;
      bagSpots.push({ x: x + Math.cos(rotY) * a, z: z - Math.sin(rotY) * a, y: .1 + r * .19, ry: rotY + (Math.random() - .5) * .15 });
    }
    const w = Math.abs(Math.cos(rotY)) * len + .4, d = Math.abs(Math.sin(rotY)) * len + .4;
    solid(x, z, w, d, .6);
  }
  sandbags(-12, 9, 3.6, 0); sandbags(12, 11, 3.6, 0); sandbags(-19, -14, 3, Math.PI / 2); sandbags(18.5, -6, 3, Math.PI / 2);
  const bags = new THREE.InstancedMesh(bagGeo, bagMat, bagSpots.length); bags.castShadow = bags.receiveShadow = true;
  bagSpots.forEach((b, i) => { o3.position.set(b.x, b.y, b.z); o3.rotation.set((Math.random() - .5) * .08, b.ry, (Math.random() - .5) * .08); o3.updateMatrix(); bags.setMatrixAt(i, o3.matrix); });
  scene.add(bags);

  // Overhead cables with bulbs between the side walls
  const cableMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: .6 });
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfff1c8, emissive: 0xffd58a, emissiveIntensity: 1.6, roughness: .3 });
  for (const z of [-17, -4, 8]) {
    const pts = []; for (let i = 0; i <= 20; i++) { const t = i / 20; pts.push(new THREE.Vector3(-23.9 + t * 47.8, 9.4 - Math.sin(t * Math.PI) * 1.8, z + Math.sin(t * Math.PI) * .3)); }
    const curve = new THREE.CatmullRomCurve3(pts);
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, .015, 5), cableMat));
    for (let i = 1; i < 16; i++) { const p = curve.getPoint(i / 16); const b = new THREE.Mesh(new THREE.SphereGeometry(.07, 8, 6), bulbMat); b.position.copy(p).y -= .1; scene.add(b); }
  }

  return { colliders, mats };
}

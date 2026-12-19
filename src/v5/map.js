// "Solenne Bay" — an original futuristic Mediterranean harbour map with sites A and B.
// North (-Z) = defenders, south (+Z) = attackers, sea to the west (-X).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import * as T from './textures.js';

const BOUNDS = { minX: -43.6, maxX: 39.6, minZ: -39.6, maxZ: 37.6 };

export const MAPS = [
  { id: 'solenne', name: 'Solenne Bay', text: 'Sunny harbour town by the sea' },
  { id: 'qasr', name: 'Qasr Dunes', text: 'Desert fort and oasis at sunset' },
];

export function buildMap(scene, { lowSpec, map = 'solenne' }) {
  const QASR = map === 'qasr';
  const colliders = [];
  const S = lowSpec ? 256 : 512;
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: .8, ...o });
  const plasterCols = { white: [233, 227, 214], cream: [234, 214, 176], ochre: [222, 168, 98], coral: [220, 124, 106], teal: [116, 180, 172], blue: [146, 184, 214], terra: [196, 124, 84] };
  const M = {
    paving: T.pbr(T.stonePaving(lowSpec ? 512 : 1024)),
    asphalt: T.pbr(T.asphalt(S)),
    concrete: T.pbr(T.concrete(S, 21)),
    stone: T.pbr(T.sandstoneBlocks(S, 5)),
    roof: T.pbr(T.roofTiles(S)),
    wood: T.pbr(T.woodPlanks(S, 31)),
    woodDark: T.pbr(T.woodPlanks(S, 37, [96, 66, 40], 2)),
    panel: T.pbr(T.metalPanels([182, 188, 194], 256), { metalness: .75 }),
    panelDark: T.pbr(T.metalPanels([70, 76, 84], 256), { metalness: .7 }),
    glass: std({ color: 0x1f2c36, roughness: .05, metalness: .9 }),
    glassClear: new THREE.MeshPhysicalMaterial({ color: 0x9fd6e8, roughness: .05, metalness: 0, transmission: 0, transparent: true, opacity: .35, side: THREE.DoubleSide }),
    steel: std({ color: 0x4d5258, roughness: .42, metalness: .9 }),
    yellow: std({ color: 0xe2a72a, roughness: .5, metalness: .5 }),
    white: std({ color: 0xf2efe8, roughness: .6 }),
    neonCyan: new THREE.MeshStandardMaterial({ color: 0x0b2b33, emissive: 0x38e8ff, emissiveIntensity: 3.2 }),
    neonCoral: new THREE.MeshStandardMaterial({ color: 0x331412, emissive: 0xff6a4d, emissiveIntensity: 3 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0xfff5dc, emissive: 0xffe2a8, emissiveIntensity: 2.4 }),
    soil: std({ color: 0x4a3626, roughness: 1 }),
    solar: std({ color: 0x14203a, roughness: .15, metalness: .8 }),
    leaves: new THREE.MeshStandardMaterial({ map: T.leaves([74, 112, 52]), alphaTest: .5, side: THREE.DoubleSide, roughness: .75 }),
    leavesDark: new THREE.MeshStandardMaterial({ map: T.leaves([46, 82, 44]), alphaTest: .5, side: THREE.DoubleSide, roughness: .75 }),
    bark: T.pbr(T.bark(256)),
    frond: new THREE.MeshStandardMaterial({ map: T.frond(), alphaTest: .45, side: THREE.DoubleSide, roughness: .7 }),
  };
  const plaster = {}; let ps = 11; for (const [k, c] of Object.entries(plasterCols)) plaster[k] = T.pbr(T.plaster(c, S, ps++));
  const shutterMats = [T.pbr(T.woodPlanks(256, 41, [52, 102, 152], 5)), T.pbr(T.woodPlanks(256, 43, [60, 128, 104], 5)), T.pbr(T.woodPlanks(256, 47, [168, 70, 56], 5))];
  const contMats = [[200, 92, 40], [38, 120, 132], [168, 46, 40], [214, 214, 206], [44, 76, 140]].map((c, i) => T.pbr(T.corrugated(c, 256, 91 + i), { metalness: .45 }));
  const stripeTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d'); for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#f4efe4' : ['#2f7fb5', '#d9583c', '#2f9a7e'][0]; x.fillRect(i * 8, 0, 8, 64); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
  const stripeTex2 = stripeTex.clone(); { const c = stripeTex2.image; const x = c.getContext('2d'); for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#f4efe4' : '#d9583c'; x.fillRect(i * 8, 0, 8, 64); } stripeTex2.needsUpdate = true; }
  M.awningBlue = std({ map: stripeTex, side: THREE.DoubleSide, roughness: .9 });
  M.awningRed = std({ map: stripeTex2, side: THREE.DoubleSide, roughness: .9 });

  // ---------- static batching: merge geometry per material ----------
  const batches = new Map();
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(1, 1, 1), tmpP = new THREE.Vector3(), tmpE = new THREE.Euler();
  function put(geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, shadow = true) {
    const g = (geo.index ? geo.toNonIndexed() : geo.clone());
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    tmpM.compose(tmpP.set(x, y, z), tmpQ.setFromEuler(tmpE.set(rx, ry, rz)), tmpS); g.applyMatrix4(tmpM);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    const key = mat.uuid + (shadow ? 's' : 'n'); if (!batches.has(key)) batches.set(key, { mat, shadow, list: [] }); batches.get(key).list.push(g);
  }
  const solid = (minX, maxX, minZ, maxZ, h, mat = 'concrete', y0 = 0) => colliders.push({ minX, maxX, minZ, maxZ, h, y0, mat });
  // axis-aligned box with world-space UVs
  function box(x, y, z, w, h, d, mat, { tile = 2, col = null, round = 0 } = {}) {
    const g = round > 0 ? new RoundedBoxGeometry(w, h, d, 2, round) : new THREE.BoxGeometry(w, h, d);
    T.planarUV(g, tile, x, y + h / 2, z); put(g, mat, x, y + h / 2, z);
    if (col) solid(x - w / 2, x + w / 2, z - d / 2, z + d / 2, y + h, col, y);
  }
  const instances = new Map(); // instanced repeats (windows, shutters, bags…)
  function inst(name, geo, mat, x, y, z, ry = 0, rx = 0, sx = 1, sy = 1, sz = 1) {
    if (!instances.has(name)) instances.set(name, { geo, mat, list: [] });
    instances.get(name).list.push([x, y, z, rx, ry, sx, sy, sz]);
  }

  // ---------- ground ----------
  const ground = (x0, x1, z0, z1, mat, tile, y = 0) => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-Math.PI / 2); T.planarUV(g, tile, (x0 + x1) / 2, 0, (z0 + z1) / 2); put(g, mat, (x0 + x1) / 2, y, (z0 + z1) / 2, 0, 0, 0, false); };
  if (!QASR) {
  ground(-44, 48, -48, 48, M.paving, 2.4);
  ground(-34, -22, 6, 37, M.asphalt, 4, .005);   // A main street
  ground(20, 30, 6, 37, M.asphalt, 4, .005);     // B main street
  ground(-44, -22, -30, 6, M.concrete, 5, .006); // harbour apron at A
  // lane markings
  for (let z = 9; z < 36; z += 4) { box(-28, .006, z, .18, .002, 2, M.white, { tile: 1 }); box(25, .006, z, .18, .002, 2, M.white, { tile: 1 }); }
  // quay edge and harbour wall into the sea
  box(-44.4, -1.6, -5, .8, 1.62, 90, M.concrete, { tile: 2 });
  for (let z = -36; z <= 30; z += 6) { const b = new THREE.CylinderGeometry(.18, .22, .55, 12); T.planarUV(b, .5); put(b, M.steel, -43.6, .275, z); }
  }

  // ---------- buildings ----------
  const R = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  const winGlass = new THREE.PlaneGeometry(1.1, 1.5), sill = new THREE.BoxGeometry(1.5, .12, .25), lintel = new THREE.BoxGeometry(1.5, .16, .12);
  const shutter = new THREE.BoxGeometry(.58, 1.55, .05), acGeo = new THREE.BoxGeometry(.85, .6, .45);
  T.planarUV(shutter, .6); T.planarUV(acGeo, .8);
  function facadeWindows(x0, x1, z0, z1, h, face, opts) {
    // face: 'n','s','e','w'
    const horiz = face === 'n' || face === 's', len = horiz ? x1 - x0 : z1 - z0;
    const cols = Math.max(1, Math.floor(len / 3.4)), floors = Math.floor((h - 1) / 3.2);
    const ry = { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 }[face];
    const nx = face === 'e' ? 1 : face === 'w' ? -1 : 0, nz = face === 's' ? 1 : face === 'n' ? -1 : 0;
    const shMat = opts.shutters;
    for (let f = 1; f <= floors; f++) for (let k = 0; k < cols; k++) {
      if (R() < .1) continue;
      const a = (horiz ? x0 : z0) + (k + .5) * len / cols, y = f * 3.2 + .3;
      const px = horiz ? a : (nx > 0 ? x1 : x0), pz = horiz ? (nz > 0 ? z1 : z0) : a;
      const off = (d) => [px + nx * d, pz + nz * d];
      let [gx, gz] = off(.02); inst('glass', winGlass, M.glass, gx, y, gz, ry);
      [gx, gz] = off(.12); inst('sill', sill, M.stone, gx, y - .82, gz, ry);
      [gx, gz] = off(.06); inst('lintel', lintel, M.stone, gx, y + .83, gz, ry);
      if (shMat && R() < .85) {
        const open = R() < .6, ang = open ? 1.2 : 0;
        for (const s of [-1, 1]) {
          const side = horiz ? [s * .84, 0] : [0, s * .84], [sx, sz] = off(.06 + (open ? .25 : 0));
          inst('sh' + shMat.uuid, shutter, shMat, sx + side[0], y, sz + side[1], ry + s * ang * (horiz ? 1 : 1));
        }
      }
      if (opts.balcony && f >= 2 && k % 2 === 0 && R() < .5) { // small balcony with railing
        const [bx, bz] = off(.55);
        box(bx, y - 1.05, bz, horiz ? 2 : 1.1, .14, horiz ? 1.1 : 2, M.stone, { tile: 1 });
        const [rx, rz] = off(1.08); box(rx, y - .9, rz, horiz ? 2 : .05, .9, horiz ? .05 : 2, M.steel, { tile: 1 });
      }
      if (R() < .12) { const [ax, az] = off(.25); inst('ac', acGeo, M.white, ax, y - .5, az, ry); }
    }
  }
  function building(x0, x1, z0, z1, h, { color = 'white', faces = 'nsew', shutters = true, balcony = true, roof = 'flat', neon = null, glassTower = false } = {}) {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const body = glassTower ? M.panel : plaster[color];
    box(cx, 0, cz, w, h, d, body, { tile: 3, col: glassTower ? 'metal' : 'plaster' });
    box(cx, 0, cz, w + .24, .7, d + .24, M.stone, { tile: 2 });                    // plinth
    if (roof === 'flat') {
      box(cx, h, cz, w + .3, .6, d + .3, M.stone, { tile: 2 });                    // parapet cap
      if (R() < .8) { const g = new THREE.CylinderGeometry(.75, .75, 1.5, 16); T.planarUV(g, 1); put(g, M.white, cx + (R() - .5) * w * .5, h + 1.35, cz + (R() - .5) * d * .5); }
      for (let i = 0; i < 2; i++) { const g = acGeo.clone(); put(g, M.white, cx + (R() - .5) * w * .6, h + .9, cz + (R() - .5) * d * .6); }
    } else { // pitched terracotta roof
      const span = Math.min(w, d) + .8, len = Math.max(w, d) + .8, alongX = w >= d;
      const geo = new THREE.CylinderGeometry(span / Math.sqrt(3), span / Math.sqrt(3), len, 3, 1);
      geo.rotateX(-Math.PI / 2); geo.scale(1, .4, 1); if (alongX) geo.rotateY(Math.PI / 2); // flat base, ridge on top
      geo.computeBoundingBox(); const by = geo.boundingBox.min.y;
      T.planarUV(geo, 1.6); put(geo, M.roof, cx, h - by, cz);
    }
    if (glassTower) { // curtain-wall bands
      for (let y = 3; y < h - 1; y += 3.2) { box(cx, y, cz, w + .06, 1.8, d + .06, M.glass, { tile: 3 }); }
    } else for (const f of faces) facadeWindows(x0, x1, z0, z1, h, f, { shutters: shutters ? shutterMats[Math.floor(R() * 3)] : null, shIdx: 0, balcony });
    if (neon) { // LED strip along the base of the facing side
      const [f, mat] = neon; const y = 3.05;
      if (f === 'n' || f === 's') box(cx, y, f === 's' ? z1 + .08 : z0 - .08, w - .4, .08, .06, mat, { tile: 1 });
      else box(f === 'e' ? x1 + .08 : x0 - .08, y, cz, .06, .08, d - .4, mat, { tile: 1 });
    }
  }

  if (!QASR) {
  // Perimeter
  building(-44, -22, -48, -28, 13, { color: 'cream', roof: 'flat' });
  building(-8, 8, -52, -40, 15, { color: 'white', glassTower: true });
  building(20, 48, -48, -30, 12, { color: 'ochre' });
  building(40, 48, -30, 8, 11, { color: 'white', neon: ['w', M.neonCyan] });
  building(-44, 44, 38, 46, 11, { color: 'terra', roof: 'pitched' });
  // West harbour warehouse
  building(-44, -34, 8, 35, 8, { color: 'blue', faces: 'e', shutters: false, balcony: false, roof: 'pitched' });
  // Blocks between lanes
  building(-22, -8, 8, 17, 10, { color: 'coral', neon: ['e', M.neonCoral] });
  building(-22, -8, 19, 35, 12, { color: 'white' });
  building(8, 20, 8, 13, 9, { color: 'teal', roof: 'pitched' });
  building(8, 20, 15, 35, 12, { color: 'cream', neon: ['w', M.neonCyan] });
  building(30, 44, 8, 35, 10, { color: 'ochre', roof: 'pitched' });
  building(-22, -8, -18, 2, 9, { color: 'ochre', neon: ['n', M.neonCoral] });
  building(8, 20, -20, 0, 9, { color: 'coral' });
  building(-22, -8, -44, -30, 12, { color: 'teal' });
  building(8, 20, -44, -30, 12, { color: 'white', roof: 'pitched' });
  // Distant skyline (no collision, outside the bounds)
  for (let i = 0; i < 14; i++) { const x = 60 + R() * 60, z = -90 + i * 13, h = 14 + R() * 30; const tower = R() < .35; box(x, 0, z, 10 + R() * 6, h, 10 + R() * 6, tower ? M.panel : plaster[Object.keys(plaster)[i % 7]], { tile: 4 }); if (tower) box(x, 2, z, 10.5, h - 4, 3, M.glass, { tile: 4 }); }
  for (let i = 0; i < 10; i++) { const x = -40 + i * 10, z = -70 - R() * 25, h = 16 + R() * 26; box(x, 0, z, 9, h, 9, R() < .4 ? M.panel : plaster.white, { tile: 4 }); }

  }
  // ---------- props ----------
  function crate(x, y, z, s = 1.2, ry = 0) {
    box(x, y, z, s * .96, s * .96, s * .96, M.wood, { tile: s });
    const e = .08;
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      put(new THREE.BoxGeometry(e, s, e), M.woodDark, x + a * (s / 2 - e / 2), y + s / 2, z + b * (s / 2 - e / 2));
      put(new THREE.BoxGeometry(s, e, e), M.woodDark, x, y + (b > 0 ? s - e / 2 : e / 2), z + a * (s / 2 - e / 2));
      put(new THREE.BoxGeometry(e, e, s), M.woodDark, x + a * (s / 2 - e / 2), y + (b > 0 ? s - e / 2 : e / 2), z);
    }
    solid(x - s / 2, x + s / 2, z - s / 2, z + s / 2, y + s, 'wood', y);
  }
  function container(x, z, along = 'x', color = 0, y = 0) {
    const L = 6.06, W = 2.44, H = 2.59, w = along === 'x' ? L : W, d = along === 'x' ? W : L;
    const g = new THREE.BoxGeometry(w, H, d); T.planarUV(g, 1.5); put(g, contMats[color % contMats.length], x, y + H / 2, z);
    // frame rails and door bars
    for (const a of [-1, 1]) for (const yy of [0, H - .1]) {
      if (along === 'x') put(new THREE.BoxGeometry(L + .02, .12, .12), M.steel, x, y + yy + .06, z + a * (W / 2));
      else put(new THREE.BoxGeometry(.12, .12, L + .02), M.steel, x + a * (W / 2), y + yy + .06, z);
    }
    for (let k = 0; k < 4; k++) { const off = -.9 + k * .6; if (along === 'x') put(new THREE.CylinderGeometry(.03, .03, H - .3, 6), M.steel, x + L / 2 + .04, y + H / 2, z + off); else put(new THREE.CylinderGeometry(.03, .03, H - .3, 6), M.steel, x + off, y + H / 2, z + L / 2 + .04); }
    solid(x - w / 2, x + w / 2, z - d / 2, z + d / 2, y + H, 'metal', y);
  }
  function stairs(x0, x1, z0, z1, dir, height, mat = M.concrete) {
    // dir: which way you walk going UP ('n' = toward -z, 's' = +z, 'e' = +x, 'w' = -x)
    const rise = .3, n = Math.ceil(height / rise), horiz = dir === 'e' || dir === 'w';
    const run = (horiz ? x1 - x0 : z1 - z0) / n;
    for (let i = 0; i < n; i++) {
      const top = Math.min(height, (i + 1) * rise);
      let a0, a1;
      if (dir === 's') { a0 = z0 + i * run; a1 = a0 + run; } else if (dir === 'n') { a1 = z1 - i * run; a0 = a1 - run; }
      else if (dir === 'e') { a0 = x0 + i * run; a1 = a0 + run; } else { a1 = x1 - i * run; a0 = a1 - run; }
      if (horiz) box((a0 + a1) / 2, 0, (z0 + z1) / 2, a1 - a0, top, z1 - z0, mat, { tile: 1.5, col: 'concrete' });
      else box((x0 + x1) / 2, 0, (a0 + a1) / 2, x1 - x0, top, a1 - a0, mat, { tile: 1.5, col: 'concrete' });
    }
    // side rails
    const along = horiz ? [x0, x1] : [z0, z1];
    for (const s of horiz ? [z0, z1] : [x0, x1]) {
      const len = along[1] - along[0], ang = Math.atan2(height, len) * (dir === 'n' || dir === 'w' ? -1 : 1);
      const g = new THREE.BoxGeometry(horiz ? Math.hypot(len, height) : .05, .05, horiz ? .05 : Math.hypot(len, height));
      if (horiz) put(g, M.steel, (x0 + x1) / 2, height / 2 + 1, s, 0, 0, ang); else put(g, M.steel, s, height / 2 + 1, (z0 + z1) / 2, -ang, 0, 0);
    }
  }
  function platform(x0, x1, z0, z1, y, { rails = '', pillars = true, mat = M.concrete } = {}) {
    const t = .3, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    box(cx, y - t, cz, x1 - x0, t, z1 - z0, mat, { tile: 2, col: 'concrete' });
    for (const r of rails) {
      if (r === 'n' || r === 's') { const z = r === 's' ? z1 - .03 : z0 + .03; box(cx, y, z, x1 - x0, 1.0, .06, M.steel, { tile: 1, col: 'metal' }); box(cx, y + .98, z, x1 - x0, .06, .1, M.steel, { tile: 1 }); }
      else { const x = r === 'e' ? x1 - .03 : x0 + .03; box(x, y, cz, .06, 1.0, z1 - z0, M.steel, { tile: 1, col: 'metal' }); box(x, y + .98, cz, .1, .06, z1 - z0, M.steel, { tile: 1 }); }
    }
    if (pillars) for (let x = x0 + .3; x <= x1 - .2; x += Math.max(3.5, (x1 - x0 - .6) / Math.max(1, Math.round((x1 - x0) / 5)))) for (const z of [z0 + .3, z1 - .3]) box(x, 0, z, .3, y - t, .3, M.steel, { tile: 1, col: 'metal' });
  }
  function planter(x, z, w, d, tree = 'olive') {
    box(x, 0, z, w, .55, d, M.concrete, { tile: 1.5, col: 'concrete', round: .05 });
    box(x, .45, z, w - .2, .12, d - .2, M.soil, { tile: 1 });
    if (tree === 'olive') olive(x, z, 1); else if (tree === 'palm') palm(x, z, 7 + R() * 3); else if (tree === 'cypress') cypress(x, z); else bush(x, z, w, d);
  }
  function olive(x, z, s = 1) {
    const pts = []; for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push(new THREE.Vector3(Math.sin(t * 2.4) * .3 * s, .5 + t * 2.4 * s, Math.cos(t * 1.7) * .15)); }
    put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, .16 * s, 8), M.bark, x, 0, z);
    for (let i = 0; i < 7; i++) { const g = new THREE.IcosahedronGeometry((.8 + R() * .5) * s, 1); const p = g.attributes.position; for (let k = 0; k < p.count; k++) p.setXYZ(k, p.getX(k) * (1 + (R() - .5) * .3), p.getY(k) * .75, p.getZ(k) * (1 + (R() - .5) * .3)); g.computeVertexNormals(); put(g, i % 2 ? M.leaves : M.leavesDark, x + (R() - .5) * 1.6 * s, (2.6 + R() * .9) * s, z + (R() - .5) * 1.6 * s); }
  }
  function cypress(x, z) { put(new THREE.CylinderGeometry(.12, .16, 1.2, 8), M.bark, x, 1.1, z); for (let i = 0; i < 3; i++) { const g = new THREE.ConeGeometry(.9 - i * .18, 3.2 - i * .4, 10, 4); put(g, M.leavesDark, x, 2.6 + i * 1.3, z); } }
  function bush(x, z, w, d) { for (let i = 0; i < 4; i++) { const g = new THREE.IcosahedronGeometry(.5 + R() * .3, 1); g.scale(1, .7, 1); put(g, M.leaves, x + (R() - .5) * (w - .8), .8, z + (R() - .5) * (d - .8)); } }
  function palm(x, z, h) {
    const lean = .5 + R() * .5, rot = R() * 6;
    const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector3(Math.cos(rot) * Math.sin(t * 1.2) * lean, t * h, Math.sin(rot) * Math.sin(t * 1.2) * lean)); }
    const curve = new THREE.CatmullRomCurve3(pts); put(new THREE.TubeGeometry(curve, 20, .2, 10), M.bark, x, 0, z);
    const top = curve.getPoint(1);
    for (let i = 0; i < 12; i++) {
      const fg = new THREE.PlaneGeometry(.9, 3.4, 1, 8); fg.translate(0, 1.7, 0);
      const p = fg.attributes.position; for (let k = 0; k < p.count; k++) { const yy = p.getY(k); p.setZ(k, -(yy * yy) * .16); }
      fg.rotateX(-(.4 + R() * .5)); fg.rotateY(i / 12 * Math.PI * 2 + R() * .3); fg.computeVertexNormals();
      put(fg, M.frond, x + top.x, top.y, z + top.z);
    }
  }
  function lamp(x, z, ry = 0) {
    put(new THREE.CylinderGeometry(.07, .1, 5, 10), M.steel, x, 2.5, z);
    const ax = Math.sin(ry) * .7, az = Math.cos(ry) * .7;
    put(new THREE.BoxGeometry(.08, .08, 1.4), M.steel, x + ax * .5, 5, z + az * .5, 0, ry, 0);
    put(new THREE.BoxGeometry(.5, .06, .18), M.lamp, x + ax, 4.95, z + az, 0, ry + Math.PI / 2, 0, false);
    solid(x - .15, x + .15, z - .15, z + .15, 5, 'metal');
  }
  function stall(x, z, color = 0, ry = 0) {
    const along = Math.abs(Math.sin(ry)) > .5;
    box(x, 0, z, along ? 1.2 : 3, .95, along ? 3 : 1.2, M.wood, { tile: 1, col: 'wood' });
    for (const a of [-1.4, 1.4]) for (const b of [-.55, .55]) { const px = along ? x + b : x + a, pz = along ? z + a : z + b; put(new THREE.CylinderGeometry(.04, .04, 2.4, 6), M.steel, px, 1.2, pz); }
    const g = new THREE.PlaneGeometry(along ? 1.8 : 3.4, along ? 3.4 : 1.8, 6, 6); g.rotateX(-Math.PI / 2 + (along ? 0 : .25)); if (along) g.rotateZ(.25);
    put(g, color ? M.awningRed : M.awningBlue, x, 2.45, z);
    for (let i = 0; i < 9; i++) inst('fruit' + (i % 3), new THREE.SphereGeometry(.09, 8, 6), [std({ color: 0xf0a020 }), std({ color: 0xc8322a }), std({ color: 0x7ab648 })][i % 3], x + (along ? (R() - .5) * .8 : (R() - .5) * 2.4), 1.02, z + (along ? (R() - .5) * 2.4 : (R() - .5) * .8));
  }
  function sign(x, y, z, w, h, ry, tex, emissive = false) {
    const mat = emissive ? new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 1.6, transparent: true }) : new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: .8, polygonOffset: true, polygonOffsetFactor: -2 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m;
  }
  function groundDecal(x, z, w, d, tex, ry = 0, opacity = .85) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: tex, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, roughness: .9 }));
    m.rotation.set(-Math.PI / 2, 0, ry); m.position.set(x, .02, z); m.receiveShadow = true; scene.add(m);
  }
  function cable(a, b, sag = 1.2, bulbs = 0) {
    const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new THREE.Vector3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * sag, a.z + (b.z - a.z) * t)); }
    const c = new THREE.CatmullRomCurve3(pts); put(new THREE.TubeGeometry(c, 24, .015, 4), M.steel, 0, 0, 0, 0, 0, 0, false);
    for (let i = 1; i < bulbs; i++) { const p = c.getPoint(i / bulbs); inst('bulb', new THREE.SphereGeometry(.07, 8, 6), M.lamp, p.x, p.y - .1, p.z); }
  }
  function sandbags(x, z, len, alongX = true) {
    const geo = new RoundedBoxGeometry(.62, .2, .34, 2, .08), mat = T.pbr(T.fabric([170, 150, 108], 128, 71));
    const n = Math.round(len / .6);
    for (let r = 0; r < 3; r++) for (let i = 0; i < n - (r % 2); i++) { const a = -len / 2 + .3 + i * .6 + (r % 2) * .3; inst('bag', geo, mat, alongX ? x + a : x, .1 + r * .19, alongX ? z : z + a, (alongX ? 0 : Math.PI / 2) + (R() - .5) * .15); }
    solid(alongX ? x - len / 2 : x - .2, alongX ? x + len / 2 : x + .2, alongX ? z - .2 : z - len / 2, alongX ? z + .2 : z + len / 2, .6, 'sand');
  }

  if (!QASR) {
  // ---------- Attacker spawn (south plaza) ----------
  { // fountain
    const g = new THREE.CylinderGeometry(2, 2.2, .7, 32); T.planarUV(g, 1.5); put(g, M.stone, 0, .35, 29);
    const w = new THREE.CylinderGeometry(1.85, 1.85, .05, 32); put(w, new THREE.MeshStandardMaterial({ color: 0x2a8aa0, roughness: .05, metalness: .2 }), 0, .66, 29);
    const c = new THREE.CylinderGeometry(.35, .5, 1.6, 16); T.planarUV(c, 1); put(c, M.stone, 0, 1.1, 29);
    solid(-2.1, 2.1, 26.9, 31.1, .7, 'stone');
    planter(-6, 33, 1.6, 1.6, 'palm'); planter(6, 33, 1.6, 1.6, 'palm');
    lamp(-7.5, 27, Math.PI / 2); lamp(7.5, 27, -Math.PI / 2);
    sign(0, 6.2, 34.98 + .02, 7, 1.4, Math.PI, T.signTexture('ATTACKERS', { fg: '#ffb27a', glow: '#ff7a3c', font: '900 80px Inter, Arial' }), true);
  }
  // ---------- A main street ----------
  crate(-32.8, 0, 24); crate(-32.8, 1.2, 24); crate(-31.6, 0, 24.3); container(-31.6, 14, 'z', 1);
  crate(-23.4, 0, 18.5, 1.2); sandbags(-25, 10, 3, true);
  lamp(-33.5, 30, Math.PI / 2); lamp(-22.6, 20, -Math.PI / 2); lamp(-33.5, 10, Math.PI / 2);
  sign(-21.99 + -.01, 4.2, 26, 4, 1.6, -Math.PI / 2, T.signTexture(['A  ◀'], { fg: '#ffffff', font: '900 96px Inter, Arial', bg: 'rgba(20,40,60,.85)' }));
  // ---------- A site: harbour docks ----------
  container(-30, -14, 'x', 0);   // climbable via the stairs
  stairs(-27, -23.2, -15.1, -12.9, 'w', 2.59, M.panelDark);          // metal stairs up onto the stack
  container(-38, -4, 'z', 2); container(-26, -22, 'x', 4); container(-31, 4, 'x', 1);
  container(-39.5, -22, 'z', 3); container(-39.5, -22, 'z', 0, 2.59); container(-39.5, -16, 'z', 4);
  crate(-35, 0, -10); crate(-35, 0, -8.8); crate(-34.6, 1.2, -9.4);
  crate(-24, 0, -6, 1.3); crate(-24, 1.3, -6, 1.1);
  for (const [x, z] of [[-41.5, -28], [-41.5, -10.5]]) { box(x, 0, z, 1, 16, 1, M.yellow, { tile: 2, col: 'metal' }); }
  box(-41.5, 16, -19.25, 1.2, 1.4, 19, M.yellow, { tile: 2 }); box(-48, 16.2, -19.25, 14, .9, 1.2, M.yellow, { tile: 2 }); // crane
  cable(new THREE.Vector3(-52, 16, -19.25), new THREE.Vector3(-52, 6, -19.25), 0, 0);
  groundDecal(-32, -10, 7, 7, T.signTexture('A', { w: 256, h: 256, fg: 'rgba(255,214,90,.9)', font: '900 230px Inter, Arial' }), 0);
  sign(-22.02, 3.4, -24, 3, 3, -Math.PI / 2, T.graffiti(0, 3)); sign(-33.9, 2.6, 20, 5, 2.5, Math.PI / 2, T.graffiti(1, 5));
  { // moored boat
    box(-49, -1.6, -2, 2.6, 1.5, 7.5, M.white, { tile: 2, round: .4 });
    box(-49, -.35, -2, 2.64, .14, 7.54, M.neonCoral, { tile: 1 });
    box(-49, -.1, -3, 1.9, 1.3, 2.4, M.panel, { tile: 1 }); box(-49, .5, -3, 1.95, .5, 2.45, M.glass, { tile: 1 });
  }
  // ---------- A link corridors ----------
  crate(-12, 0, 3.2); crate(-18, 0, 4.4, 1.1); planter(-15, -26, 2, 2, 'olive'); crate(-20.5, 0, -21, 1.3); crate(-20.5, 1.3, -21, 1.2);
  cable(new THREE.Vector3(-22, 8, 4), new THREE.Vector3(-8, 8, 4), 1.1, 9);
  // ---------- Mid: market street with a heaven balcony ----------
  stall(-6, -3, 0, Math.PI / 2); stall(6, 3, 1, Math.PI / 2); stall(-6, 4.5, 1, Math.PI / 2);
  planter(0, 0, 2.4, 2.4, 'olive');
  planter(0, 16, 1.6, 4, 'bush'); planter(0, -12, 1.6, 3, 'bush');
  crate(4, 0, -8); crate(-4.6, 0, 11);
  platform(-8, -2.6, -24, -19, 3.2, { rails: 'se' });
  stairs(-6.6, -4, -28.8, -24, 's', 3.2);
  for (const z of [-15, 8, 22]) cable(new THREE.Vector3(-8, 8.5, z), new THREE.Vector3(8, 8.5, z), 1.3, 10);
  lamp(-7.4, 12, Math.PI / 2); lamp(7.4, -10, -Math.PI / 2); lamp(7.4, 25, -Math.PI / 2);
  sign(-7.98, 5, 12, 4, 1.2, Math.PI / 2, T.signTexture('MERCATO', { fg: '#7af0ff', glow: '#1ec8ff', font: '900 84px Inter, Arial' }), true);
  sign(7.99, 3, 20, 4, 2, -Math.PI / 2, T.graffiti(2, 7)); sign(-7.99, 2.8, -10, 4.5, 2.2, Math.PI / 2, T.graffiti(3, 9));
  // ---------- B main street ----------
  container(28.5, 22, 'z', 4); crate(21, 0, 28); crate(21, 0, 29.2); sandbags(25, 12, 3, true);
  lamp(29.4, 30, -Math.PI / 2); lamp(20.6, 16, Math.PI / 2);
  sign(20.01, 4.2, 26, 4, 1.6, Math.PI / 2, T.signTexture(['▶  B'], { fg: '#ffffff', font: '900 96px Inter, Arial', bg: 'rgba(20,40,60,.85)' }));
  sign(29.99, 2.6, 18, 5, 2.5, -Math.PI / 2, T.graffiti(4, 11));
  // ---------- B site: tech plaza with balcony ----------
  platform(36.4, 40, -24, -4, 3.4, { rails: 'w' });
  stairs(37, 39.6, -4, 1.2, 'n', 3.4);
  { // solar canopy (overhead shade)
    for (const [x, z] of [[24, -18], [32, -18], [24, -10], [32, -10]]) box(x, 0, z, .25, 3.6, .25, M.steel, { tile: 1, col: 'metal' });
    put(new THREE.BoxGeometry(10, .12, 10), M.solar, 28, 3.75, -14, .12, 0, 0);
  }
  { // holo kiosk
    const g = new THREE.CylinderGeometry(1.3, 1.3, 2.4, 24, 1, true); T.planarUV(g, 1.5); put(g, M.glassClear, 26, 1.2, -2, 0, 0, 0, false);
    box(26, 0, -2, 1.1, 1.0, .6, M.panelDark, { tile: 1 }); box(26, 1.0, -2, .9, .7, .08, M.neonCyan, { tile: 1 });
    const r = new THREE.CylinderGeometry(1.6, 1.6, .2, 24); put(r, M.panel, 26, 2.5, -2);
    box(26, 2.6, -2, 2.2, .06, .06, M.neonCyan, { tile: 1 });
    solid(24.7, 27.3, -3.3, -.7, 2.6, 'glass');
  }
  planter(22.5, -24, 2, 3, 'cypress'); planter(34, -27, 3, 1.6, 'bush'); planter(33, 2, 2, 2, 'olive');
  crate(29, 0, -6); crate(30.2, 0, -6); crate(29.6, 1.2, -6); container(24, -27.5, 'x', 2);
  box(31, 0, -21.5, 3, 1.1, .5, M.concrete, { tile: 1.5, col: 'concrete', round: .05 });
  groundDecal(28.5, -14, 7, 7, T.signTexture('B', { w: 256, h: 256, fg: 'rgba(120,235,255,.9)', font: '900 230px Inter, Arial' }), 0);
  sign(39.98, 6.5, -14, 6, 1.4, -Math.PI / 2, T.signTexture('SOLENNE TECH', { fg: '#ffffff', glow: '#38e8ff', font: '900 70px Inter, Arial' }), true);
  // ---------- Defender spawn (north) ----------
  box(-6, 0, -37, 1.2, 4.2, 1.2, M.panelDark, { tile: 1, col: 'metal' }); box(6, 0, -37, 1.2, 4.2, 1.2, M.panelDark, { tile: 1, col: 'metal' });
  box(0, 4.2, -37, 13.2, .7, 1.2, M.panelDark, { tile: 1 }); box(0, 4.3, -36.38, 11, .14, .06, M.neonCyan, { tile: 1 });
  sign(0, 5.7, -36.35, 6, 1.1, 0, T.signTexture('DEFENDERS', { fg: '#9ff3ff', glow: '#38e8ff', font: '900 80px Inter, Arial' }), true);
  planter(-4, -32, 1.6, 1.6, 'cypress'); planter(4, -32, 1.6, 1.6, 'cypress');
  // ---------- B link corridors ----------
  crate(14, 0, 3); planter(14, -25, 2, 2, 'olive'); crate(19, 0, -28.5);
  cable(new THREE.Vector3(8, 8, 3), new THREE.Vector3(20, 8, 3), 1, 8);

  } else qasrLayout();


  // ---------- "Qasr Dunes": an original desert fort and oasis at sunset ----------
  // Same frame as Solenne Bay: attackers south (+Z), defenders north (-Z), site A west, site B east.
  function qasrLayout() {
    const Q = {
      sand: T.pbr(T.plaster([214, 182, 132], S, 71)),
      dirt: T.pbr(T.plaster([176, 136, 94], S, 73)),
      mud: T.pbr(T.plaster([198, 150, 104], S, 75)),
      sandy: T.pbr(T.plaster([224, 194, 146], S, 77)),
      clay: T.pbr(T.plaster([182, 112, 74], S, 79)),
      rose: T.pbr(T.plaster([212, 150, 122], S, 81)),
      dark: std({ color: 0x1b130d, roughness: .95 }),
      water: new THREE.MeshStandardMaterial({ color: 0x2b8f8c, roughness: .04, metalness: .15, normalMap: T.waterNormal(128), normalScale: new THREE.Vector2(.35, .35) }),
      tentA: T.pbr(T.fabric([168, 52, 44], 128, 83)), tentB: T.pbr(T.fabric([214, 196, 160], 128, 85)), tentC: T.pbr(T.fabric([42, 84, 120], 128, 87)),
      brass: std({ color: 0xb8893a, roughness: .35, metalness: .85 }),
    };
    Q.water.normalMap.repeat.set(3, 3);
    // ground: sand everywhere, packed dirt lanes, stone floors on the sites
    ground(-56, 56, -56, 56, Q.sand, 3); ground(-420, 420, -420, 420, Q.sand, 8, -.03);
    ground(-35, -22, 9, 37, Q.dirt, 4, .004); ground(20, 30, 9, 37, Q.dirt, 4, .004); ground(-10, 10, 9, 37, Q.dirt, 4, .004);
    ground(-43.6, -22, -31, 9, M.stone, 3, .006); ground(20, 39.6, -30, 9, M.paving, 2.4, .006);
    ground(-12, 10, -30, 0, Q.dirt, 4, .005);

    const crenGeo = new THREE.BoxGeometry(.6, .6, .6); T.planarUV(crenGeo, .6);
    const beamGeo = new THREE.CylinderGeometry(.09, .1, .55, 7); beamGeo.rotateX(Math.PI / 2); T.planarUV(beamGeo, .4);
    const winGeo = new THREE.PlaneGeometry(.8, 1.15), frameGeo = new THREE.BoxGeometry(1.05, .12, .14);
    // mud-brick building: crenellated parapet, wooden roof beams poking out, small dark windows
    function mud(x0, x1, z0, z1, h, { color = 'mud', faces = 'nsew', crenel = true, beams = true, win = true } = {}) {
      const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, body = Q[color];
      box(cx, 0, cz, w, h, d, body, { tile: 3, col: 'plaster' });
      box(cx, 0, cz, w + .2, .5, d + .2, M.stone, { tile: 2 });
      box(cx, h, cz, w + .14, .35, d + .14, body, { tile: 2 });
      const edges = [[x0, z0, x1, z0, 'n'], [x0, z1, x1, z1, 's'], [x0, z0, x0, z1, 'w'], [x1, z0, x1, z1, 'e']];
      for (const [ax, az, bx, bz, f] of edges) {
        const len = Math.hypot(bx - ax, bz - az), nx = f === 'e' ? 1 : f === 'w' ? -1 : 0, nz = f === 's' ? 1 : f === 'n' ? -1 : 0;
        if (crenel) for (let t = .4; t < len - .2; t += 1.25) inst('cren' + color, crenGeo, body, ax + (bx - ax) * t / len, h + .65, az + (bz - az) * t / len);
        if (!faces.includes(f)) continue;
        if (beams) for (let t = .7; t < len - .4; t += 1.4) inst('beam', beamGeo, M.woodDark, ax + (bx - ax) * t / len + nx * .25, h - .55, az + (bz - az) * t / len + nz * .25, f === 'e' || f === 'w' ? Math.PI / 2 : 0);
        if (win) for (let y = 3.4; y < h - 1.2; y += 3.2) for (let t = 1.6; t < len - 1; t += 3.1) {
          if (R() < .25) continue;
          const px = ax + (bx - ax) * t / len, pz = az + (bz - az) * t / len, ry = { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 }[f];
          inst('qwin', winGeo, Q.dark, px + nx * .02, y, pz + nz * .02, ry);
          inst('qlintel', frameGeo, M.woodDark, px + nx * .07, y + .64, pz + nz * .07, ry);
        }
      }
    }
    // wall with round-topped arches (gates and colonnades); colliders on the piers and the band above
    function archWall(cx, cz, len, h, thick, along, n, mat, { ow = len / n * .6, oh = Math.min(h - .8, 3) } = {}) {
      const sh = new THREE.Shape(); sh.moveTo(-len / 2, 0); sh.lineTo(len / 2, 0); sh.lineTo(len / 2, h); sh.lineTo(-len / 2, h); sh.lineTo(-len / 2, 0);
      const step = len / n, r = ow / 2, spring = oh - r;
      for (let i = 0; i < n; i++) {
        const c = -len / 2 + step * (i + .5), hole = new THREE.Path();
        hole.moveTo(c - r, 0); hole.lineTo(c + r, 0); hole.lineTo(c + r, spring); hole.absarc(c, spring, r, 0, Math.PI, false); hole.lineTo(c - r, 0);
        sh.holes.push(hole);
      }
      const g = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false, curveSegments: 10 }); g.translate(0, 0, -thick / 2);
      if (along === 'z') g.rotateY(Math.PI / 2);
      T.planarUV(g, 2, cx, h / 2, cz); put(g, mat, cx, 0, cz);
      const seg = (a0, a1, y0, y1) => along === 'x' ? solid(cx + a0, cx + a1, cz - thick / 2, cz + thick / 2, y1, 'stone', y0) : solid(cx - thick / 2, cx + thick / 2, cz + a0, cz + a1, y1, 'stone', y0);
      for (let i = 0; i <= n; i++) { const a = -len / 2 + step * i; seg(i ? a - (step - ow) / 2 : a, i < n ? a + (step - ow) / 2 : a, 0, h); }
      seg(-len / 2, len / 2, oh, h);
    }
    function ruin(x, z, along, len, heights) { // broken wall: segments of uneven height
      const n = heights.length, seg = len / n;
      heights.forEach((hh, i) => { const a = -len / 2 + seg * (i + .5); box(along === 'x' ? x + a : x, 0, along === 'x' ? z : z + a, along === 'x' ? seg : .7, hh, along === 'x' ? .7 : seg, Q.sandy, { tile: 2, col: 'stone' }); });
      for (let i = 0; i < 5; i++) { const g = new THREE.DodecahedronGeometry(.18 + R() * .22, 0); T.planarUV(g, .5); put(g, Q.sandy, x + (R() - .5) * (along === 'x' ? len : 2.4), .12, z + (R() - .5) * (along === 'x' ? 2.4 : len), R() * 3, R() * 3, 0); }
    }
    function column(x, z, h = 4.2, broken = false) {
      const hh = broken ? h * (.35 + R() * .3) : h, g = new THREE.CylinderGeometry(.32, .38, hh, 14); T.planarUV(g, 1); put(g, Q.sandy, x, hh / 2 + .3, z);
      box(x, 0, z, 1, .3, 1, M.stone, { tile: 1 }); if (!broken) box(x, hh + .3, z, .95, .32, .95, M.stone, { tile: 1 });
      solid(x - .45, x + .45, z - .45, z + .45, hh + .6, 'stone');
    }
    function barrel(x, z, y = 0) { const g = new THREE.CylinderGeometry(.42, .38, 1.05, 14); T.planarUV(g, .8); put(g, M.woodDark, x, y + .525, z); for (const yy of [.2, .85]) { const r = new THREE.TorusGeometry(.42, .025, 4, 18); r.rotateX(Math.PI / 2); put(r, M.steel, x, y + yy, z); } solid(x - .42, x + .42, z - .42, z + .42, y + 1.05, 'wood', y); }
    function urn(x, z, s = 1) { const pts = [[0, 0], [.22, 0], [.34, .25], [.36, .5], [.26, .78], [.13, .9], [.16, 1.02], [0, 1.02]].map(([a, b]) => new THREE.Vector2(a * s, b * s)); const g = new THREE.LatheGeometry(pts, 14); T.planarUV(g, .6); put(g, Q.clay, x, 0, z); solid(x - .35 * s, x + .35 * s, z - .35 * s, z + .35 * s, 1 * s, 'stone'); }
    function canopy(x, z, w, d, mat, h = 2.7) { // fabric shade on four poles (only the poles block)
      for (const a of [-1, 1]) for (const b of [-1, 1]) { const px = x + a * (w / 2 - .1), pz = z + b * (d / 2 - .1); put(new THREE.CylinderGeometry(.05, .06, h, 6), M.woodDark, px, h / 2, pz); solid(px - .08, px + .08, pz - .08, pz + .08, h, 'wood'); }
      const g = new THREE.PlaneGeometry(w + .3, d + .3, 6, 6); g.rotateX(-Math.PI / 2); const p = g.attributes.position; for (let k = 0; k < p.count; k++) p.setY(k, -Math.cos(p.getX(k) / (w + .3) * Math.PI) * .18 - .1); g.computeVertexNormals();
      put(g, mat, x, h + .15, z);
    }
    function tent(x, z, w, d, mat) { // bedouin tent: pitched cloth roof, closed back, open front facing the plaza
      const geo = new THREE.CylinderGeometry(d / Math.sqrt(3), d / Math.sqrt(3), w, 3, 1, true); geo.rotateZ(Math.PI / 2); geo.scale(1, .55, 1); geo.computeBoundingBox();
      T.planarUV(geo, 1.2); put(geo, mat, x, -geo.boundingBox.min.y, z);
      box(x, 0, z + d / 2 - .1, w, 1.4, .08, mat, { tile: 1.2 }); solid(x - w / 2, x + w / 2, z + d / 2 - .3, z + d / 2, 1.6, 'fabric');
      for (const a of [-1, 1]) { put(new THREE.CylinderGeometry(.05, .05, 2.2, 6), M.woodDark, x + a * (w / 2 - .1), 1.1, z - d / 2 + .2); solid(x + a * (w / 2 - .1) - .08, x + a * (w / 2 - .1) + .08, z - d / 2 + .12, z - d / 2 + .28, 2.2, 'wood'); }
      for (let i = 0; i < 2; i++) inst('rug', new THREE.BoxGeometry(1.6, .03, 1), [Q.tentA, Q.tentC][i], x + (i - .5) * 1.8, .015, z - .3, R() * .3);
    }
    function well(x, z, r = 1.2) {
      const g = new THREE.CylinderGeometry(r, r + .1, .9, 24, 1, true); T.planarUV(g, 1.2); put(g, M.stone, x, .45, z);
      const t = new THREE.TorusGeometry(r, .14, 6, 24); t.rotateX(Math.PI / 2); put(t, M.stone, x, .9, z);
      put(new THREE.CircleGeometry(r - .05, 24).rotateX(-Math.PI / 2), Q.dark, x, .5, z, 0, 0, 0, false);
      for (const a of [-1, 1]) put(new THREE.BoxGeometry(.14, 2.2, .14), M.woodDark, x + a * r, 1.1, z);
      put(new THREE.CylinderGeometry(.06, .06, 2 * r + .3, 8).rotateZ(Math.PI / 2), M.woodDark, x, 2.1, z);
      solid(x - r - .1, x + r + .1, z - r - .1, z + r + .1, .9, 'stone');
    }
    function oasisPalm(x, z, h = 7) { palm(x, z, h); solid(x - .22, x + .22, z - .22, z + .22, 4, 'wood'); }

    // ----- perimeter fort walls (outside the playable bounds) -----
    mud(-52, 50, -52, -44.5, 12, { color: 'mud', faces: 's' }); mud(-52, 50, 38, 47, 10, { color: 'clay', faces: 'n' });
    mud(-54, -43.6, -44.5, 38, 11, { color: 'mud', faces: 'e' }); mud(39.6, 50, -44.5, 38, 11, { color: 'sandy', faces: 'w' });
    for (const [x, z] of [[-48, -48], [45, -48], [-48, 42], [45, 42]]) { box(x, 0, z, 7, 17, 7, Q.mud, { tile: 3 }); for (let a = 0; a < 4; a++) inst('crenmud', crenGeo, Q.mud, x + [-2.6, 2.6, 0, 0][a], 17.3, z + [0, 0, -2.6, 2.6][a]); }
    // ----- blocks between the lanes -----
    mud(-22, -10, 9, 34, 9, { color: 'mud' });
    mud(10, 20, 9, 34, 8.5, { color: 'sandy' });
    mud(-43.6, -35, 9, 34, 7, { color: 'clay', faces: 'e' });
    mud(30, 39.6, 9, 34, 9, { color: 'rose', faces: 'w' });
    mud(-22, -12, -21, -11.5, 8, { color: 'sandy' }); mud(-22, -12, -8.5, 0, 8, { color: 'sandy' });
    box(-17, 3.4, -10, 10, 4.6, 3.2, Q.sandy, { tile: 3, col: 'plaster' });       // bridge room over the A link passage
    mud(10, 20, -22, -12.5, 8.5, { color: 'mud' }); mud(10, 20, -9.5, -1, 8.5, { color: 'mud' });
    box(15, 3.4, -11, 10, 5.1, 3.2, Q.mud, { tile: 3, col: 'plaster' });          // bridge room over the B link passage
    mud(-22, -10, -44.5, -30, 11, { color: 'clay' }); mud(10, 20, -44.5, -30, 11, { color: 'clay' });
    mud(-43.6, -22, -44.5, -31, 12, { color: 'mud', faces: 's' }); mud(20, 39.6, -44.5, -30, 12, { color: 'rose', faces: 's' });
    // distant dunes and mesas beyond the walls
    const duneMat = Q.sand;
    for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, r = 95 + R() * 50, g = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(22 + R() * 30, 5 + R() * 9, 14 + R() * 18); T.planarUV(g, 6); put(g, duneMat, Math.cos(a) * r, -.5, Math.sin(a) * r, 0, a, 0, false); }
    for (let i = 0; i < 6; i++) { const a = -2.2 + i * .5, r = 190 + R() * 40; box(Math.cos(a) * r, 0, Math.sin(a) * r, 30 + R() * 30, 22 + R() * 22, 26 + R() * 20, Q.clay, { tile: 8 }); }

    // ----- attackers: caravan camp (south) -----
    well(0, 25.5);
    tent(-8.2, 34.4, 5, 4, Q.tentA); tent(8.2, 34.4, 5, 4, Q.tentB);
    oasisPalm(-9, 29.2, 8); oasisPalm(9, 29.6, 7.5);
    barrel(-3.8, 36.6); barrel(-2.9, 36.9); crate(3.6, 0, 36.6, 1.1);
    lamp(-9.4, 21, Math.PI / 2); lamp(9.4, 19, -Math.PI / 2);
    sign(0, 6.2, 37.98, 7, 1.4, Math.PI, T.signTexture('ATTACKERS', { fg: '#ffb27a', glow: '#ff7a3c', font: '900 80px Inter, Arial' }), true);
    // ----- mid lane (south): spice market -----
    stall(-8.3, 22, 1, Math.PI / 2);
    canopy(8, 27, 2.8, 3.6, Q.tentA); urn(8.4, 25.6); urn(7.6, 28.4, .8);
    barrel(-8.6, 13); barrel(8.8, 14.2); crate(-8.4, 0, 30.6, 1.2);
    for (const z of [12, 20, 28]) cable(new THREE.Vector3(-10, 7.5, z), new THREE.Vector3(10, 7.5, z), 1.1, 9);
    // ----- A main street -----
    canopy(-24, 20, 3, 3, Q.tentB); crate(-24, 0, 20, 1.1); urn(-25.2, 18.9);
    barrel(-34, 27); barrel(-34, 26.1); crate(-33.6, 0, 14.5, 1.3); crate(-33.6, 1.3, 14.5, 1.1);
    ruin(-28.5, 11.5, 'x', 4, [1.1, 1.4, 1]);
    oasisPalm(-23.4, 31, 7);
    lamp(-34.6, 32, Math.PI / 2); lamp(-22.6, 12, -Math.PI / 2);
    sign(-22.02, 4.2, 25, 4, 1.6, -Math.PI / 2, T.signTexture(['A  ◀'], { fg: '#ffffff', font: '900 96px Inter, Arial', bg: 'rgba(60,34,20,.85)' }));
    // ----- B main street -----
    canopy(28, 16, 3, 3, Q.tentC); barrel(28, 16);
    crate(21, 0, 27, 1.2); crate(21, 0, 28.2, 1.2); crate(21, 1.2, 27.6, 1);
    urn(29, 30); urn(28.6, 31, .8);
    lamp(29.4, 24, -Math.PI / 2); lamp(20.6, 13, Math.PI / 2);
    sign(20.02, 4.2, 26, 4, 1.6, Math.PI / 2, T.signTexture(['▶  B'], { fg: '#ffffff', font: '900 96px Inter, Arial', bg: 'rgba(60,34,20,.85)' }));
    // ----- crossing between the halves (z 0..9) -----
    ruin(-17, 4.5, 'x', 4, [1.2, 1.6]); crate(15, 0, 4, 1.2); crate(16.2, 0, 4.4, 1); barrel(-3, 2.4);
    oasisPalm(-27, 4, 8.5); oasisPalm(25, 3.5, 7);
    // ----- mid: the oasis -----
    { const x0 = -4.5, x1 = 2.5, z0 = -16.5, z1 = -11.5, t = .5, h = .55;
      box((x0 + x1) / 2, 0, z0 + t / 2, x1 - x0, h, t, M.stone, { tile: 1, col: 'stone' }); box((x0 + x1) / 2, 0, z1 - t / 2, x1 - x0, h, t, M.stone, { tile: 1, col: 'stone' });
      box(x0 + t / 2, 0, (z0 + z1) / 2, t, h, z1 - z0 - 2 * t, M.stone, { tile: 1, col: 'stone' }); box(x1 - t / 2, 0, (z0 + z1) / 2, t, h, z1 - z0 - 2 * t, M.stone, { tile: 1, col: 'stone' });
      put(new THREE.PlaneGeometry(x1 - x0 - 2 * t, z1 - z0 - 2 * t).rotateX(-Math.PI / 2), Q.water, (x0 + x1) / 2, .38, (z0 + z1) / 2, 0, 0, 0, false);
      solid(x0 + t, x1 - t, z0 + t, z1 - t, .55, 'stone');
      for (const [x, z, hh] of [[-6.2, -18, 8], [4.2, -18.4, 7], [-6.4, -9.6, 7.5], [4.6, -9.8, 8.5], [-1, -19.5, 6.5]]) oasisPalm(x, z, hh);
      bush(-6, -14, 1.6, 2); bush(4.4, -14, 1.6, 2);
    }
    ruin(-7, -25, 'x', 4, [1.3, 1.1, 1.5]); ruin(6, -23.5, 'z', 3.6, [1.2, 1.4]); crate(-10.6, 0, -4, 1.2); barrel(8.8, -27);
    // ----- A site: the ruined fort courtyard -----
    platform(-43.4, -37.2, -30.6, -24, 3.4, { rails: 's', mat: M.stone });
    stairs(-37.2, -33.6, -27.6, -25.4, 'w', 3.4, M.stone);
    for (const [x, z] of [[-31.4, -19], [-27.4, -19], [-31.4, -11.5], [-27.4, -11.5]]) column(x, z, 4.4, R() < .4);
    ruin(-35.5, -13, 'z', 6, [2.6, 1.5, 2.2]); ruin(-25.5, -23.5, 'x', 5, [1.2, 2.4, 1.6]); ruin(-29, -5.5, 'x', 4, [1.1, 1.3]);
    crate(-39, 0, -8.5, 1.3); crate(-39, 1.3, -8.5, 1.1); crate(-40.3, 0, -9, 1.2);
    barrel(-40.5, -18); barrel(-40.4, -17.1); urn(-23.8, -9.5); urn(-23.4, -10.6, .8);
    groundDecal(-29.4, -15.2, 6, 6, T.signTexture('A', { w: 256, h: 256, fg: 'rgba(255,214,90,.9)', font: '900 230px Inter, Arial' }), 0);
    sign(-43.58, 3.2, -14, 4, 4, Math.PI / 2, T.graffiti(1, 13));
    // ----- B site: the caravanserai -----
    archWall(35.6, -16, 20, 3.4, .5, 'z', 5, Q.rose);
    platform(35.35, 39.6, -26, -6, 3.4, { rails: 'w', pillars: false, mat: M.stone });
    stairs(36.2, 39.4, -6, -1.6, 'n', 3.4, M.stone);
    stall(25.8, -19, 0, 0); stall(31.5, -7.5, 1, 0);
    box(26.5, 0, -13, 3, 1.2, 3, M.stone, { tile: 1.5, col: 'stone' }); put(new THREE.PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2), Q.water, 26.5, 1.05, -13, 0, 0, 0, false);
    crate(33, 0, -20.5, 1.2); crate(34.2, 0, -20.5, 1.2); crate(33.6, 1.2, -20.5, 1.1);
    barrel(23.6, -6.5); barrel(24.5, -7.2); box(31, 0, -25, 4, 1.1, .6, M.stone, { tile: 1.5, col: 'stone' });
    oasisPalm(22.6, -26, 7.5);
    groundDecal(30.4, -13, 6, 6, T.signTexture('B', { w: 256, h: 256, fg: 'rgba(120,235,255,.9)', font: '900 230px Inter, Arial' }), 0);
    sign(39.58, 6.4, -16, 7, 1.4, -Math.PI / 2, T.signTexture('CARAVANSERAI', { fg: '#ffe2b0', glow: '#ff9a3c', font: '900 64px Inter, Arial' }), true);
    // ----- defenders: fort gate (north) -----
    archWall(0, -38.6, 18, 6.5, 1, 'x', 1, Q.mud, { ow: 10.8, oh: 5.4 });
    sign(0, 5.9, -38.05, 6, 1.1, 0, T.signTexture('DEFENDERS', { fg: '#9ff3ff', glow: '#38e8ff', font: '900 80px Inter, Arial' }), true);
    oasisPalm(-8, -32.5, 7); oasisPalm(8, -32, 7.5); barrel(-16.6, -26.4); crate(16.6, 0, -26.4, 1.2);
    lamp(-9.4, -28, Math.PI / 2); lamp(9.4, -28, -Math.PI / 2);
  }

  // ---------- flush batches and instances ----------
  for (const { mat, shadow, list } of batches.values()) {
    const g = mergeGeometries(list, false); if (!g) continue; g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.castShadow = shadow; m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix(); scene.add(m);
  }
  const o3 = new THREE.Object3D();
  for (const [name, { geo, mat, list }] of instances) {
    const im = new THREE.InstancedMesh(geo, mat, list.length); im.castShadow = name !== 'glass' && name !== 'bulb'; im.receiveShadow = true;
    list.forEach(([x, y, z, rx, ry, sx, sy, sz], i) => { o3.position.set(x, y, z); o3.rotation.set(rx, ry, 0); o3.scale.set(sx, sy, sz); o3.updateMatrix(); im.setMatrixAt(i, o3.matrix); });
    im.computeBoundingSphere(); scene.add(im);
  }

  if (QASR) return {
    colliders, bounds: BOUNDS, name: 'Qasr Dunes',
    spawns: { attack: new THREE.Vector3(0, 0, 34), defend: [[0, -35], [-4, -36], [4, -36], [-14, -25], [14, -25], [-32, -26], [-38, -12], [28, -26], [34, -28], [0, -21], [-2, -31], [2, -27]] },
    sites: { A: { x: -29.5, z: -15, hx: 7, hz: 9 }, B: { x: 30, z: -13, hx: 7.5, hz: 9 } },
    holds: [{ x: -32, z: -22, site: 'A' }, { x: -37, z: -6.5, site: 'A' }, { x: 29, z: -21, site: 'B' }, { x: 34, z: -4, site: 'B' }, { x: -2, z: -21, site: 'mid' }],
    labels: [{ text: 'A', x: -29.5, z: -12 }, { text: 'B', x: 30, z: -13 }, { text: 'OASIS', x: -1, z: -21, color: 'rgba(200,220,235,.55)' }],
  };
  const spawns = {
    attack: new THREE.Vector3(0, 0, 35),
    defend: [[0, -34], [-4, -35], [4, -35], [-12, -27], [12, -27], [-30, -20], [-36, -8], [26, -20], [34, -8], [0, -14], [-2, -30], [2, -26]],
  };
  return {
    colliders, bounds: BOUNDS, spawns, name: 'Solenne Bay',
    sites: { A: { x: -31, z: -15, hx: 7, hz: 9 }, B: { x: 32, z: -14, hx: 7.5, hz: 10 } },
    holds: [{ x: -30, z: -20, site: 'A' }, { x: -35.5, z: -8.5, site: 'A' }, { x: 28, z: -19, site: 'B' }, { x: 34.5, z: -7, site: 'B' }, { x: -4, z: -16, site: 'mid' }],
    labels: [{ text: 'A', x: -31, z: -12 }, { text: 'B', x: 30, z: -14 }, { text: 'MID', x: -5, z: -21, color: 'rgba(200,220,235,.55)' }],
  };
}

// Procedural PBR textures for AhmadX (original code, no third-party images).
// Each generator returns { map, normalMap, roughnessMap } as tileable CanvasTextures.
import * as THREE from 'three';

let maxAniso = 4;
export function setMaxAnisotropy(v) { maxAniso = Math.min(8, v || 4); }

// ---------- noise helpers (tileable) ----------
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function hash2(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const fade = t => t * t * (3 - 2 * t);
// value noise on a lattice of size `p` (wraps, so result tiles over [0,1))
function vnoise(u, v, p, seed) {
  const x = u * p, y = v * p;
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = fade(x - xi), yf = fade(y - yi);
  const x0 = ((xi % p) + p) % p, y0 = ((yi % p) + p) % p, x1 = (x0 + 1) % p, y1 = (y0 + 1) % p;
  const a = hash2(x0, y0, seed), b = hash2(x1, y0, seed), c = hash2(x0, y1, seed), d = hash2(x1, y1, seed);
  return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
}
function fbm(u, v, base, oct, seed, gain = 0.5) {
  let amp = 1, sum = 0, norm = 0, p = base;
  for (let i = 0; i < oct; i++) { sum += vnoise(u, v, p, seed + i * 17) * amp; norm += amp; amp *= gain; p *= 2; }
  return sum / norm;
}
const clamp01 = x => x < 0 ? 0 : x > 1 ? 1 : x;
const lerp = (a, b, t) => a + (b - a) * t;

// ---------- canvas assembly ----------
function finish(n, color, height, rough, strength = 2.2, repeat = 1) {
  const mk = (fill, srgb) => {
    const c = document.createElement('canvas'); c.width = c.height = n;
    const ctx = c.getContext('2d'); const img = ctx.createImageData(n, n); fill(img.data); ctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAniso; t.repeat.set(repeat, repeat);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true; return t;
  };
  const map = mk(d => { for (let i = 0; i < n * n; i++) { d[i * 4] = color[i * 3]; d[i * 4 + 1] = color[i * 3 + 1]; d[i * 4 + 2] = color[i * 3 + 2]; d[i * 4 + 3] = 255; } }, true);
  const normalMap = mk(d => {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const l = height[y * n + ((x - 1 + n) % n)], r = height[y * n + ((x + 1) % n)];
      const u = height[((y - 1 + n) % n) * n + x], dn = height[((y + 1) % n) * n + x];
      let nx = (l - r) * strength, ny = (dn - u) * strength, nz = 1;
      const len = Math.hypot(nx, ny, nz); nx /= len; ny /= len; nz /= len;
      const i = (y * n + x) * 4; d[i] = (nx * .5 + .5) * 255; d[i + 1] = (ny * .5 + .5) * 255; d[i + 2] = (nz * .5 + .5) * 255; d[i + 3] = 255;
    }
  }, false);
  const roughnessMap = mk(d => { for (let i = 0; i < n * n; i++) { const g = clamp01(rough[i]) * 255; d[i * 4] = g; d[i * 4 + 1] = g; d[i * 4 + 2] = g; d[i * 4 + 3] = 255; } }, false);
  return { map, normalMap, roughnessMap };
}

function setCol(col, i, r, g, b) { col[i * 3] = r < 0 ? 0 : r > 255 ? 255 : r; col[i * 3 + 1] = g < 0 ? 0 : g > 255 ? 255 : g; col[i * 3 + 2] = b < 0 ? 0 : b > 255 ? 255 : b; }

// Running-bond blocks: returns per-pixel { id, edge distance } helpers. Tiles exactly.
function blockLayout(rows, minW, maxW, seed) {
  const R = rng(seed), layout = [];
  for (let r = 0; r < rows; r++) {
    const ws = []; let sum = 0;
    while (sum < 1 - minW * .6) { const w = lerp(minW, maxW, R()); ws.push(w); sum += w; }
    const k = 1 / sum, edges = [0]; let acc = 0; for (const w of ws) { acc += w * k; edges.push(acc); }
    edges[edges.length - 1] = 1; layout.push({ edges, offset: R() });
  }
  return (u, v) => {
    const rf = v * rows, r = Math.min(rows - 1, Math.floor(rf)), L = layout[r];
    let uu = (u + L.offset) % 1; let j = 1; while (j < L.edges.length - 1 && uu > L.edges[j]) j++;
    const x0 = L.edges[j - 1], x1 = L.edges[j];
    const dx = Math.min(uu - x0, x1 - uu), dy = Math.min(rf - r, r + 1 - rf) / rows;
    return { id: r * 101 + j, dx, dy, d: Math.min(dx, dy) };
  };
}

// ---------- materials ----------
export function stonePaving(n = 1024) {
  const col = new Uint8ClampedArray(n * n * 3), h = new Float32Array(n * n), ro = new Float32Array(n * n);
  const blocks = blockLayout(7, .16, .32, 7);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, i = y * n + x, b = blocks(u, v);
    const g = fbm(u, v, 16, 5, 3), fine = fbm(u, v, 128, 2, 9), jit = hash2(b.id, 7, 1);
    const bevel = clamp01((b.d - 0.004) / 0.012);
    const chip = fbm(u, v, 48, 3, 21) > .66 && b.d < .02 ? 1 : 0;
    const stone = bevel * (1 - chip * .7);
    h[i] = stone * .55 + g * .3 + fine * .15;
    const tone = lerp(.82, 1.08, jit) * lerp(.9, 1.06, g) * lerp(.94, 1.04, fine);
    const gr = .55 + g * .2;
    const r = lerp(118 * gr, 196 * tone, stone), gg = lerp(104 * gr, 176 * tone, stone), bb = lerp(86 * gr, 142 * tone, stone);
    const dirt = clamp01((fbm(u, v, 6, 4, 33) - .55) * 2.2) * .22;
    setCol(col, i, r * (1 - dirt), gg * (1 - dirt), bb * (1 - dirt * 1.2));
    ro[i] = lerp(.97, .78 + fine * .14, stone);
  }
  return finish(n, col, h, ro, 3.0);
}

export function plaster(base = [201, 166, 130], n = 512, seed = 11) {
  const col = new Uint8ClampedArray(n * n * 3), h = new Float32Array(n * n), ro = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, i = y * n + x;
    const blot = fbm(u, v, 4, 5, seed), grain = fbm(u, v, 96, 3, seed + 5), trowel = fbm(u * 1, v, 10, 4, seed + 9);
    const crack = Math.abs(fbm(u, v, 8, 5, seed + 40) - .5) < .006 ? 1 : 0;
    const patch = clamp01((fbm(u, v, 5, 4, seed + 60) - .7) * 6);
    h[i] = trowel * .45 + grain * .35 - crack * .5 - patch * .25;
    const t = lerp(.86, 1.08, blot) * lerp(.95, 1.03, grain);
    const r = base[0] * t, g = base[1] * t, b = base[2] * t;
    // exposed underlying layer in worn patches
    setCol(col, i, lerp(r, r * .78, patch) - crack * 40, lerp(g, g * .72, patch) - crack * 40, lerp(b, b * .66, patch) - crack * 40);
    ro[i] = .86 + grain * .12;
  }
  return finish(n, col, h, ro, 2.0);
}

export function sandstoneBlocks(n = 512, seed = 5) {
  const col = new Uint8ClampedArray(n * n * 3), h = new Float32Array(n * n), ro = new Float32Array(n * n);
  const blocks = blockLayout(4, .3, .55, seed);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, i = y * n + x, b = blocks(u, v);
    const g = fbm(u, v, 12, 5, seed + 1), strata = Math.sin((v * 40 + fbm(u, v, 6, 3, seed + 2) * 6)) * .5 + .5;
    const edge = clamp01((b.d - .003) / .015), jit = hash2(b.id, 3, seed);
    h[i] = edge * .6 + g * .3 + strata * .1;
    const t = lerp(.85, 1.07, jit) * lerp(.9, 1.05, g) * lerp(.96, 1.02, strata);
    setCol(col, i, lerp(150, 222 * t, edge), lerp(128, 190 * t, edge), lerp(100, 148 * t, edge));
    ro[i] = lerp(.95, .8 + g * .12, edge);
  }
  return finish(n, col, h, ro, 2.6);
}

export function concrete(n = 512, seed = 21) {
  const col = new Uint8ClampedArray(n * n * 3), h = new Float32Array(n * n), ro = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, i = y * n + x;
    const g = fbm(u, v, 6, 5, seed), fine = fbm(u, v, 128, 2, seed + 3);
    const pore = hash2(x, y, seed) > .985 ? 1 : 0;
    const seam = Math.abs(((v * 2) % 1) - .5) > .497 ? 1 : 0; // formwork joints
    const streak = clamp01((fbm(u * 1, v * .15, 24, 3, seed + 7) - .55) * 3) * .25;
    h[i] = g * .4 + fine * .3 - pore * .6 - seam * .5;
    const t = lerp(.84, 1.06, g) * lerp(.95, 1.03, fine) * (1 - streak) * (1 - pore * .35) * (1 - seam * .25);
    setCol(col, i, 158 * t, 154 * t, 146 * t);
    ro[i] = .82 + fine * .15;
  }
  return finish(n, col, h, ro, 2.2);
}

export function woodPlanks(n = 512, seed = 31, tint = [150, 104, 62], planks = 4) {
  const col = new Uint8ClampedArray(n * n * 3), h = new Float32Array(n * n), ro = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, i = y * n + x;
    const pf = u * planks, pi = Math.floor(pf), pu = pf - pi;
    const seam = Math.min(pu, 1 - pu) < .02 ? 1 : 0;
    const off = hash2(pi, 1, seed);
    const warp = fbm((u + off) % 1, v, 3, 3, seed + pi) * 4;
    const ring = Math.sin((pu * 9 + warp + off * 20) * Math.PI) * .5 + .5;
    const grain = vnoise(u, v, 4, seed + 2) * .3 + fbm(u, (v + off) % 1, 64, 2, seed + 4) * .2;
    const knot = clamp01(1 - Math.hypot((pu - .5) * 3, ((v + off) % 1 - .5) * 1.2) * 1.8) * (hash2(pi, 9, seed) > .5 ? 1 : 0);
    h[i] = ring * .3 + grain * .4 - seam * .8 - knot * .2;
    const t = lerp(.72, 1.05, ring * .6 + grain) * lerp(.85, 1.1, off) * (1 - knot * .45) * (1 - seam * .5);
    setCol(col, i, tint[0] * t, tint[1] * t, tint[2] * t);
    ro[i] = .68 + grain * .2 + seam * .2;
  }
  return finish(n, col, h, ro, 2.4);
}

export function paintedMetal(base = [46, 84, 120], n = 512, seed = 41) {
  const col = new Uint8ClampedArray(n * n * 3), h = new Float32Array(n * n), ro = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, i = y * n + x;
    const rust = clamp01((fbm(u, v, 8, 5, seed) - .58) * 5), fine = fbm(u, v, 96, 2, seed + 1);
    const scratch = Math.abs(vnoise(u * 1, v, 64, seed + 5) - .5) < .01 && fine > .5 ? 1 : 0;
    h[i] = fine * .2 + rust * .3;
    const t = lerp(.9, 1.05, fine);
    setCol(col, i, lerp(base[0] * t, 110 * t, rust) + scratch * 60, lerp(base[1] * t, 62 * t, rust) + scratch * 60, lerp(base[2] * t, 34 * t, rust) + scratch * 60);
    ro[i] = lerp(.45 + fine * .1, .92, rust);
  }
  return finish(n, col, h, ro, 1.6);
}

export function fabric(base = [168, 52, 70], n = 256, seed = 51) {
  const col = new Uint8ClampedArray(n * n * 3), h = new Float32Array(n * n), ro = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, i = y * n + x;
    const weave = (Math.sin(u * Math.PI * 128) * Math.sin(v * Math.PI * 128)) * .5 + .5;
    const fade2 = fbm(u, v, 4, 4, seed), dirt = clamp01((fbm(u, v, 6, 4, seed + 3) - .6) * 3) * .3;
    h[i] = weave * .5 + fade2 * .2;
    const t = lerp(.8, 1.06, fade2) * lerp(.92, 1.04, weave) * (1 - dirt);
    setCol(col, i, base[0] * t, base[1] * t, base[2] * t);
    ro[i] = .92;
  }
  return finish(n, col, h, ro, 1.2);
}

// Planar UVs in world units so texture density matches object size.
export function planarUV(geom, tile = 2, ox = 0, oy = 0, oz = 0) {
  const p = geom.attributes.position, n = geom.attributes.normal, uv = geom.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + ox, y = p.getY(i) + oy, z = p.getZ(i) + oz;
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    if (ax >= ay && ax >= az) uv.setXY(i, z / tile, y / tile);
    else if (ay >= az) uv.setXY(i, x / tile, z / tile);
    else uv.setXY(i, x / tile, y / tile);
  }
  uv.needsUpdate = true; return geom;
}

export function pbr(set, opts = {}) {
  return new THREE.MeshStandardMaterial({ map: set.map, normalMap: set.normalMap, roughnessMap: set.roughnessMap, roughness: 1, metalness: 0, ...opts });
}

export function bark(n = 256, seed = 61) {
  const col = new Uint8ClampedArray(n * n * 3), h = new Float32Array(n * n), ro = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, i = y * n + x;
    const ring = Math.abs(Math.sin((v * 14 + fbm(u, v, 4, 3, seed) * .8) * Math.PI));
    const fib = fbm(u, v, 32, 3, seed + 2);
    h[i] = ring * .6 + fib * .4;
    const t = lerp(.55, 1.05, ring * .7 + fib * .3);
    setCol(col, i, 128 * t, 108 * t, 84 * t);
    ro[i] = .9;
  }
  return finish(n, col, h, ro, 2.4);
}

// Palm frond with alpha (leaflets along a central rib). Not tileable; use on a strip.
export function frond() {
  const W = 128, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  for (let i = 0; i < 70; i++) {
    const t = i / 70, y = 20 + t * (H - 40), len = (W / 2 - 4) * Math.sin(Math.PI * Math.min(1, t * 1.15 + .05)) * (.8 + Math.random() * .25);
    const g = 70 + Math.random() * 40;
    x.strokeStyle = `rgb(${40 + Math.random() * 25},${g + 30},${30 + Math.random() * 15})`; x.lineWidth = 3 + Math.random() * 2;
    for (const s of [-1, 1]) { x.beginPath(); x.moveTo(W / 2, y); x.quadraticCurveTo(W / 2 + s * len * .5, y + 6, W / 2 + s * len, y + 22 + Math.random() * 10); x.stroke(); }
  }
  x.strokeStyle = '#6d6a3a'; x.lineWidth = 4; x.beginPath(); x.moveTo(W / 2, 0); x.lineTo(W / 2, H); x.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; return t;
}

// Soft contact shadow for the ground under walls and objects.
export function contactShadow(kind = 'box') {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  if (kind === 'edge') { const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
  else { for (let i = 0; i < 24; i++) { x.fillStyle = 'rgba(0,0,0,.035)'; x.fillRect(4 + i * 1.6, 4 + i * 1.6, 120 - i * 3.2, 120 - i * 3.2); } }
  return new THREE.CanvasTexture(c);
}

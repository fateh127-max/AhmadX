// Ground-level navigation grid with A* path finding for bots.
export class NavGrid {
  constructor(colliders, { minX, maxX, minZ, maxZ, cell = 1, radius = .45 }) {
    Object.assign(this, { minX, maxX, minZ, maxZ, cell });
    this.w = Math.ceil((maxX - minX) / cell); this.h = Math.ceil((maxZ - minZ) / cell);
    this.block = new Uint8Array(this.w * this.h);
    for (const c of colliders) {
      if ((c.y0 || 0) > 1.7 || c.h < .45) continue; // overhead platforms and flat decals don't block
      const x0 = Math.floor((c.minX - radius - minX) / cell), x1 = Math.floor((c.maxX + radius - minX) / cell);
      const z0 = Math.floor((c.minZ - radius - minZ) / cell), z1 = Math.floor((c.maxZ + radius - minZ) / cell);
      for (let z = Math.max(0, z0); z <= Math.min(this.h - 1, z1); z++) for (let x = Math.max(0, x0); x <= Math.min(this.w - 1, x1); x++) this.block[z * this.w + x] = 1;
    }
  }
  idx(x, z) { const gx = Math.floor((x - this.minX) / this.cell), gz = Math.floor((z - this.minZ) / this.cell); if (gx < 0 || gz < 0 || gx >= this.w || gz >= this.h) return -1; return gz * this.w + gx; }
  free(i) { return i >= 0 && !this.block[i]; }
  center(i) { return { x: this.minX + (i % this.w + .5) * this.cell, z: this.minZ + (Math.floor(i / this.w) + .5) * this.cell }; }
  nearestFree(i) {
    if (this.free(i)) return i; if (i < 0) return -1;
    const cx = i % this.w, cz = Math.floor(i / this.w);
    for (let r = 1; r < 8; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { const x = cx + dx, z = cz + dz; if (x >= 0 && z >= 0 && x < this.w && z < this.h && !this.block[z * this.w + x]) return z * this.w + x; }
    return -1;
  }
  // Returns an array of {x,z} waypoints (smoothed) or null
  path(ax, az, bx, bz, maxNodes = 6000) {
    const s = this.nearestFree(this.idx(ax, az)), g = this.nearestFree(this.idx(bx, bz));
    if (s < 0 || g < 0) return null; if (s === g) return [this.center(g)];
    const W = this.w, n = W * this.h;
    const gScore = new Float32Array(n).fill(Infinity), came = new Int32Array(n).fill(-1), closed = new Uint8Array(n);
    const open = [s]; gScore[s] = 0; const gx = g % W, gz = Math.floor(g / W);
    const hf = i => { const dx = Math.abs(i % W - gx), dz = Math.abs(Math.floor(i / W) - gz); return Math.max(dx, dz) + .414 * Math.min(dx, dz); };
    const f = new Float32Array(n).fill(Infinity); f[s] = hf(s);
    let iter = 0;
    while (open.length && iter++ < maxNodes) {
      let bi = 0; for (let k = 1; k < open.length; k++) if (f[open[k]] < f[open[bi]]) bi = k;
      const cur = open[bi]; open[bi] = open[open.length - 1]; open.pop();
      if (cur === g) break; if (closed[cur]) continue; closed[cur] = 1;
      const cx = cur % W, cz = Math.floor(cur / W);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue; const x = cx + dx, z = cz + dz; if (x < 0 || z < 0 || x >= W || z >= this.h) continue;
        const ni = z * W + x; if (this.block[ni] || closed[ni]) continue;
        if (dx && dz && (this.block[cz * W + x] || this.block[z * W + cx])) continue; // no corner cutting
        const ng = gScore[cur] + (dx && dz ? 1.414 : 1);
        if (ng < gScore[ni]) { gScore[ni] = ng; came[ni] = cur; f[ni] = ng + hf(ni); open.push(ni); }
      }
    }
    if (came[g] < 0) return null;
    const raw = []; for (let i = g; i >= 0 && i !== s; i = came[i]) raw.push(i); raw.reverse();
    // string-pull: keep only points where straight line is blocked
    const pts = raw.map(i => this.center(i)), out = []; let anchor = this.center(s), k = 0;
    while (k < pts.length) { let j = pts.length - 1; while (j > k && !this.lineFree(anchor, pts[j])) j--; out.push(pts[j]); anchor = pts[j]; k = j + 1; }
    return out;
  }
  lineFree(a, b) {
    const d = Math.hypot(b.x - a.x, b.z - a.z), steps = Math.ceil(d / (this.cell * .5));
    for (let i = 1; i <= steps; i++) { const t = i / steps; if (!this.free(this.idx(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t))) return false; }
    return true;
  }
}

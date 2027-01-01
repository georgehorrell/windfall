// Buildings: streams per-cell meshes from the worker and shades them. Two materials: solid surfaces (photo-scanned texture arrays)
// and detail (glass with rooms behind it, doors, shop signs), both MeshStandardMaterial so the light module's sky, fog and shadows apply.
import { free, letGo, letGoData } from '../core/letgo.js';
import * as THREE from 'three';
import { opaqueMaterial, detailMaterial } from './buildings.shade.js';
import { cellKey, toCell } from '../core/geo.js';

async function pixels(url, w, h) {
  const im = new Image(); im.src = url; await im.decode(); const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data; c.width = c.height = 1; return d;
}
const LAYERS = 12;
function arrays(alb, nrm, n, m) {
  // colour with roughness in alpha at n px, normals as two channels at m px
  const A = new Uint8Array(alb.buffer, alb.byteOffset, alb.length), N = new Uint8Array(m * m * LAYERS * 2), k = n / m;
  for (let l = 0; l < LAYERS; l++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = ((l * n + y) * n + x) * 4; A[i + 3] = nrm[i + 2]; }
  for (let l = 0; l < LAYERS; l++) for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { let r = 0, g = 0; for (let b = 0; b < k; b++) for (let a = 0; a < k; a++) { const i = ((l * n + y * k + b) * n + x * k + a) * 4; r += nrm[i]; g += nrm[i + 1]; } const o = ((l * m + y) * m + x) * 2; N[o] = r / k / k; N[o + 1] = g / k / k; }
  const mk = (d, s, f, an) => { const t = new THREE.DataArrayTexture(d, s, s, LAYERS); t.format = f; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = an; t.needsUpdate = true; return t; };
  const a = mk(A, n, THREE.RGBAFormat, 6); a.colorSpace = THREE.SRGBColorSpace; return [a, mk(N, m, THREE.RGFormat, 4)];
}
const SHOPDAY = 7;   // lamps in shop windows by day, from street photographs: the displays read clearly against the pavement
export async function create(ctx) {
  const low = ctx.quality.tier === 0, n = low ? 256 : 512, m = ctx.quality.tier > 1 ? 512 : 256, B = 'assets/buildings/';
  const [alb, nrm, sg, dp] = await Promise.all([pixels(B + 'albedo.webp', n, n * LAYERS), pixels(B + 'nrm.webp', n, n * LAYERS), pixels(B + 'signs.webp', 1536, 3072), pixels(B + 'display.webp', 1024, 2048)]);
  const [tA, tN] = arrays(alb, nrm, n, m);
  const rg = new Uint8Array(1536 * 3072 * 2); for (let i = 0, j = 0; j < rg.length; i += 4, j += 2) { rg[j] = sg[i]; rg[j + 1] = sg[i + 1]; }
  const tS = new THREE.DataTexture(rg, 1536, 3072, THREE.RGFormat); const p5 = new Uint16Array(1024 * 2048); for (let i = 0, j = 0; j < p5.length; i += 4, j++) { const t = ((j & 1) ^ (j >> 10 & 1)) * 3; p5[j] = Math.min(255, dp[i] + t) >> 3 << 11 | Math.min(255, dp[i + 1] + (t >> 1)) >> 2 << 5 | Math.min(255, dp[i + 2] + t) >> 3; }
  const tD = new THREE.DataTexture(p5, 1024, 2048, THREE.RGBFormat, 'UNSIGNED_SHORT_5_6_5'); tD.internalFormat = 'RGB565'; // three has no name for this type, but looks unknown ones up on the context
  for (const t of [tS, tD]) { t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; }
  for (const t of [tA, tN, tS, tD]) letGoData(t); free(nrm, sg, dp);
  const U = { tA: { value: tA }, tN: { value: tN }, tS: { value: tS }, tD: { value: tD }, uWet: { value: 0 }, uNight: { value: 0 }, uLit: { value: 0 }, uShop: { value: 1 }, uTime: { value: 0 }, uGW: { value: .05 }, uGS: { value: .1 }, uOn: { value: 0 } };
  const solid = opaqueMaterial(U), detail = detailMaterial(U);
  const wk = ctx.worker('world/buildings.worker.js'), wait = new Map(); let id = 0; const stats = { cells: 0, ms: 0, max: 0, tris: 0, bytes: 0 };
  wk.onmessage = e => { const f = wait.get(e.data.id); wait.delete(e.data.id); f && f(e.data.err ? { err: e.data.err } : e.data.r); };
  wk.onerror = e => { ctx.warn('buildings.worker', new Error(e.message + ' ' + e.filename + ':' + e.lineno)); for (const f of wait.values()) f(null); wait.clear(); };
  wk.postMessage({ base: new URL('./', document.baseURI).href });
  const attrs = s => { const A = { position: new THREE.BufferAttribute(s.p, 3), normal: new THREE.BufferAttribute(s.nr, 4, true), aUv: new THREE.BufferAttribute(s.uv, 2), aC: new THREE.BufferAttribute(s.c, 4, true), aD: new THREE.BufferAttribute(s.d, 4) }; if (s.s) A.aS = new THREE.BufferAttribute(s.s, 2); for (const k in s) if (s[k] && s[k].byteLength) stats.bytes += s[k].byteLength; stats.tris += s.i.length / 3; letGo(A.normal, A.aUv, A.aC, A.aD, A.aS); return A; };
  /* One mesh for each square of a cell, all on the same vertex buffers with an index of their own, so what is behind the camera costs nothing. Triangles are sorted by size in the worker:
     faces under a pixel wide are left out by distance, and the shadow maps leave out the smallest too. */
  const eye = new THREE.Vector3(), mid = new THREE.Vector3();
  const mesh = (A, i, q, mat, cast) => {
    const g = new THREE.BufferGeometry(); for (const k in A) g.setAttribute(k, A[k]); g.setIndex(new THREE.BufferAttribute(i.subarray(q[0], q[0] + q[3]), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(q[4], q[5], q[6]), q[7]); g.setDrawRange(0, q[3]);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = cast; if (!cast) return m;
    m.onBeforeRender = (r, s, cam) => { const d = (mid.copy(g.boundingSphere.center).applyMatrix4(m.matrixWorld).distanceTo(eye.setFromMatrixPosition(cam.matrixWorld)) - q[7]) * 1.8 / cam.projectionMatrix.elements[5]; g.setDrawRange(0, d > 70 ? q[1] : d > 14 ? q[2] : q[3]); };
    m.onBeforeShadow = (r, o, c, sc) => g.setDrawRange(0, sc.right - sc.left < 120 ? q[2] : q[1]);   // the sharp map near the bus also needs window reveals, or sun leaks in round the glass
    m.onAfterShadow = () => g.setDrawRange(0, q[3]); return m;
  };
  const feet = new Map();
  return {
    name: 'buildings', materials: { solid, detail }, uniforms: U, stats,
    async loadCell(cx, cy, lod) {
      const r = await new Promise(f => { wait.set(++id, f); wk.postMessage({ id, cx, cy, lod }); }); if (!r) return null; if (r.err) throw new Error(r.err); stats.cells++; stats.ms += r.ms; stats.max = Math.max(stats.max, r.ms);
      const G = new THREE.Group(); G.name = 'buildings ' + cellKey(cx, cy); G.userData.lists = [r.O, r.G].flatMap(s => [s.p, s.nr, s.uv, s.c, s.d, s.s, s.i]); G.position.set((cx + .5) * 250, 0, -(cy + .5) * 250);
      const A = attrs(r.O); for (const q of r.O.parts) G.add(mesh(A, r.O.i, q, solid, true)); if (r.G.i.length) { const B = attrs(r.G); for (const q of r.G.parts) G.add(mesh(B, r.G.i, q, detail, false)); }
      G.traverse(o => { o.matrixAutoUpdate = false; o.updateMatrix(); });
      feet.set(cellKey(cx, cy), r.poly.map(q => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < q.length; i += 2) { x0 = Math.min(x0, q[i]); x1 = Math.max(x1, q[i]); y0 = Math.min(y0, q[i + 1]); y1 = Math.max(y1, q[i + 1]); } return { q, x0, y0, x1, y1 }; })); return G;
    },
    unloadCell(cx, cy, o) { if (o?.userData.lists) { free(...o.userData.lists); o.userData.lists = null; } if (!ctx.stream.cells.has(cellKey(cx, cy))) feet.delete(cellKey(cx, cy)); },
    /* true when (x, y) is inside a building footprint; only cells that are loaded answer */
    blockedAt(x, y) { for (const m of ['riverside_ferry', 'riverside_river']) if (ctx.mods[m]?.blockedAt?.(x, y)) return true;
      const c = toCell(x), d = toCell(y);
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) {
        const px = x - (c + i) * 250, py = y - (d + j) * 250; if (px < -60 || py < -60 || px > 310 || py > 310) continue; const F = feet.get(cellKey(c + i, d + j)); if (!F) continue;
        for (const f of F) { if (px < f.x0 || px > f.x1 || py < f.y0 || py > f.y1) continue; const q = f.q; let on = false; for (let a = 0, b = q.length - 2; a < q.length; b = a, a += 2) if (q[a + 1] > py !== q[b + 1] > py && px < (q[b] - q[a]) * (py - q[a + 1]) / (q[b + 1] - q[a + 1]) + q[a]) on = !on; if (on) return true; }
      }
      return false;
    },
    update(dt, time) {
      const e = ctx.state.env, h = e.hour, n = e.night || 0; U.uWet.value = e.wet || 0; U.uTime.value = time; U.uNight.value = n;
      const dull = e.weather === 'clear' ? 0 : .12, late = h > 22.5 || h < 5.5 ? .16 : h > 21 ? .42 : h > 15.5 ? .62 : h < 8.5 ? .4 : .12;
      const Lt = ctx.mods.light, gl = Lt && Lt.glow; U.uGW.value = gl && gl.window !== undefined ? gl.window : .1 + n * .6; U.uGS.value = gl && gl.shop !== undefined ? gl.shop : .2 + n * .8; U.uGS.value *= 1 + SHOPDAY * (1 - n) ** 3; U.uOn.value = Lt && Lt.on !== undefined ? Lt.on : n;
      U.uLit.value = Math.max(dull, Math.min(1, n * 1.4 + (h > 15.4 && h < 22 ? .12 : 0)) * late); U.uShop.value = h > 6.8 && h < 18.6 ? .95 : h >= 18.6 && h < 23 ? .55 : .22;
    },
  };
}

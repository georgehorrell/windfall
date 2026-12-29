/* One baked ground cell -> vertex arrays. Pure data in, typed arrays out: runs in ground.worker.js, or on the main thread if that cannot start. */
import { CELL } from '../core/geo.js';
const MAGIC = 0x32444E47, Q = 256;
export function decode(buf) {
  const h = new Uint32Array(buf, 0, 11), f = new Float32Array(buf, 44, 2), B = new Uint8Array(buf); if (h[0] !== MAGIC) throw new Error('ground cell format');
  let o = 52; const u1 = n => { const a = B.subarray(o, o + n); o += n; return a; };
  const d16 = n => { const a = new Int16Array(n); let v = 0; for (let i = 0; i < n; i++) { const q = B[o + i] | B[o + n + i] << 8; v += q >> 1 ^ -(q & 1); a[i] = v; } o += 2 * n; return a; };
  const e16 = n => { const a = d16(n); return new Uint16Array(a.buffer); }, hw = n => { const a = new Uint16Array(n); let m = 0; for (let i = 0; i < n; i++) { const v = m - (B[o + i] | B[o + n + i] << 8); if (v === m) m++; a[i] = v; } o += 2 * n; return a; };
  const [, nv, nl, nk, nb, wv, wi, dv, di, wb] = h, c = { level: [f[0], f[1]] };
  c.x = d16(nv); c.y = d16(nv); c.kind = u1(nv); c.up = u1(nv); c.ang = u1(nv); c.tint = u1(nv); c.land = hw(nl); c.kerb = e16(nk); c.bank = e16(nb);
  c.wx = d16(wv); c.wy = d16(wv); c.wl = u1(wv); c.wi = hw(wi); c.dx = d16(dv); c.dy = d16(dv); c.dm = u1(dv); c.du = u1(dv); c.dv = u1(dv); c.da = u1(dv); c.di = hw(di);
  c.ras = u1(250000); c.web = B.subarray(o, o + wb); return c;
}


/* The ground in three levels of detail over one set of vertices: whole quarters (125 m) near the bus; quarters with everything within 0.4 m drawn together, kerb faces
   closed up; and the whole cell at 1 m. Vertices on the edges of a quarter stay, so that levels meet without a gap. index parts are [first, count]. */
function detail(d, g, n, nb) {
  const { P, N, K, I } = g, nl = d.land.length, H = CELL / 2, idx = [], full = [[], [], [], []], mid = [[], [], [], []], far = [], px = [], pn = [], pk = []; let top = P.length / 3;
  const quad = (a, b, c) => (P[3 * a] + P[3 * b] + P[3 * c] >= 0 ? 1 : 0) + (P[3 * a + 2] + P[3 * b + 2] + P[3 * c + 2] >= 0 ? 2 : 0);
  for (let i = 0; i < I.length; i += 3) full[quad(I[i], I[i + 1], I[i + 2])].push(I[i], I[i + 1], I[i + 2]);
  const coarse = (G, put) => {
    const rep = new Int32Array(n), seen = new Map(), made = new Map(), order = [];
    for (let i = 0; i < n; i++) if (d.kind[i] === 2) order.push(i); for (let i = 0; i < n; i++) if (d.kind[i] !== 2) order.push(i);      // the line of the kerb leads
    for (const i of order) {
      const x = P[3 * i], z = P[3 * i + 2], edge = Math.abs(x) < .01 || Math.abs(z) < .01 || Math.abs(x) > H - .01 || Math.abs(z) > H - .01, k = edge ? 'e' + d.x[i] + ',' + d.y[i] : Math.floor((x + H) / G) * 8192 + Math.floor((z + H) / G);
      const r = seen.get(k); if (r === undefined) seen.set(k, rep[i] = i); else rep[i] = r;
    }
    const vert = (i) => {                                          // vertex i carried to the place of its group
      const r = rep[i]; if (r === i) return i; const k = r * 16777216 + (K[4 * i] << 16 | K[4 * i + 1] << 8 | K[4 * i + 2]); let v = made.get(k);
      if (v === undefined) { v = top++; made.set(k, v); px.push(P[3 * r], P[3 * r + 1], P[3 * r + 2]); pn.push(N[4 * r], N[4 * r + 1], N[4 * r + 2], N[4 * r + 3]); pk.push(K[4 * i], K[4 * i + 1], K[4 * i + 2], K[4 * i + 3]); } return v;
    };
    for (let i = 0; i < nl; i += 3) {
      const a = I[i], b = I[i + 1], c = I[i + 2], ra = rep[a], rb = rep[b], rc = rep[c]; if (ra === rb || rb === rc || ra === rc) continue;
      if ((P[3 * rb] - P[3 * ra]) * (P[3 * rc + 2] - P[3 * ra + 2]) - (P[3 * rb + 2] - P[3 * ra + 2]) * (P[3 * rc] - P[3 * ra]) >= -1e-4) continue;      // folded over
      put(vert(a), vert(b), vert(c));
    }
    for (let i = nl; i < nl + 3 * nb; i += 3) put(I[i], I[i + 1], I[i + 2]);
  };
  coarse(.4, (a, b, c) => mid[quadAt(a, b, c)].push(a, b, c)); coarse(1, (a, b, c) => far.push(a, b, c));
  function quadAt(a, b, c) { const X = v => v * 3 < P.length ? P[3 * v] : px[3 * v - P.length], Z = v => v * 3 < P.length ? P[3 * v + 2] : px[3 * v - P.length + 2]; return (X(a) + X(b) + X(c) >= 0 ? 1 : 0) + (Z(a) + Z(b) + Z(c) >= 0 ? 2 : 0); }
  const cat = (T, a, b) => { const o = new T(a.length + b.length); o.set(a); o.set(b, a.length); return o; }, parts = { full: [], mid: [], far: null }, lay = a => { const r = [idx.length, a.length]; for (const v of a) idx.push(v); return r; };
  for (let q = 0; q < 4; q++) parts.full.push(lay(full[q])); for (let q = 0; q < 4; q++) parts.mid.push(lay(mid[q])); parts.far = lay(far);
  const ball = [0, 1, 2, 3].map(q => { let a = 1e9, b = -1e9; for (const v of full[q]) { const y = P[3 * v + 1]; if (y < a) a = y; if (y > b) b = y; } if (a > b) a = b = 0; return [q & 1 ? H / 2 : -H / 2, (a + b) / 2, q & 2 ? H / 2 : -H / 2, Math.hypot(H / 2, H / 2, (b - a) / 2) + 8]; });
  return { P: cat(Float32Array, P, px), N: cat(Int8Array, N, pn), K: cat(Uint8Array, K, pk), I: new (top > 65535 ? Uint32Array : Uint16Array)(idx), parts, ball };
}
export function build(d, cx, cy, height) {
  const X0 = (cx + .5) * CELL, Y0 = (cy + .5) * CELL, n = d.x.length, nk = d.kerb.length, nb = d.bank.length, T = n + 2 * (nk + nb), P = new Float32Array(3 * T), N = new Int8Array(4 * T), K = new Uint8Array(4 * T);
  const z0 = height(X0, Y0), I = new (T > 65535 ? Uint32Array : Uint16Array)(d.land.length + 3 * (nk + nb)); I.set(d.land);
  for (let i = 0; i < n; i++) {
    const lx = d.x[i] / Q, ly = d.y[i] / Q, x = X0 + lx, y = Y0 + ly;
    P[3 * i] = lx; P[3 * i + 1] = height(x, y) + d.up[i] * .01 - z0; P[3 * i + 2] = -ly;
    const gx = (height(x + 4, y) - height(x - 4, y)) / 8, gy = (height(x, y + 4) - height(x, y - 4)) / 8, q = 127 / Math.hypot(gx, gy, 1); N[4 * i] = -gx * q; N[4 * i + 1] = q; N[4 * i + 2] = gy * q;
    K[4 * i] = d.kind[i]; K[4 * i + 1] = d.ang[i]; K[4 * i + 2] = d.tint[i];
  }
  let o = n, q = d.land.length;                                  // o next vertex, q next index
  const wall = (L, len, kind, bottom) => {
    for (let e = 0; e < len; e += 2) {
      const a = L[e], b = L[e + 1], dx = d.x[b] - d.x[a], dy = d.y[b] - d.y[a], l = Math.hypot(dx, dy) || 1, nx = dy / l * 127, ny = -dx / l * 127, an = Math.round(((Math.atan2(dy, dx) + Math.PI) % Math.PI) / Math.PI * 64) % 64;
      for (let v = 0; v < 4; v++) { const s = v === 0 || v === 3 ? a : b, t = o + v; P[3 * t] = P[3 * s]; P[3 * t + 1] = v < 2 ? bottom(s) : P[3 * s + 1]; P[3 * t + 2] = P[3 * s + 2]; N[4 * t] = nx; N[4 * t + 2] = -ny; K[4 * t] = kind; K[4 * t + 1] = an; K[4 * t + 2] = d.tint[s]; K[4 * t + 3] = 1; }
      I[q++] = o; I[q++] = o + 1; I[q++] = o + 2; I[q++] = o; I[q++] = o + 2; I[q++] = o + 3; o += 4;
    }
  };
  wall(d.bank, nb, 11, () => d.level[0] - .6 - z0); wall(d.kerb, nk, 2, s => P[3 * s + 1] - d.up[s] * .01);
  const out = { z0, level: d.level, ras: d.ras.slice(), web: d.web.slice(), ground: detail(d, { P, N, K, I }, n, nb) };
  let m = d.dx.length;
  if (m) {
    const P = new Float32Array(3 * m), N = new Int8Array(4 * m), K = new Uint8Array(4 * m);
    for (let i = 0; i < m; i++) {
      const lx = d.dx[i] / Q, ly = d.dy[i] / Q, x = X0 + lx, y = Y0 + ly, z = height(x, y), q = Math.max(0, height(x + 6, y) + height(x - 6, y) - 2 * z, height(x, y + 6) + height(x, y - 6) - 2 * z) * .5;   // where the road dips, its flat triangles lie above the true surface
      P[3 * i] = lx; P[3 * i + 1] = z + .005 + q + (d.da[i] & 31) * .01 - z0; P[3 * i + 2] = -ly; N[4 * i + 1] = 127; K[4 * i] = d.dm[i]; K[4 * i + 1] = d.du[i]; K[4 * i + 2] = d.dv[i]; K[4 * i + 3] = d.da[i];
    }
    out.decal = { P, N, K, I: d.di };
  }
  m = d.wx.length;
  if (m) {
    const P = new Float32Array(3 * m), N = new Int8Array(4 * m);
    for (let i = 0; i < m; i++) { P[3 * i] = d.wx[i] / Q; P[3 * i + 1] = d.level[d.wl[i]] - z0; P[3 * i + 2] = -d.wy[i] / Q; N[4 * i + 1] = 127; }
    out.water = { P, N, I: d.wi };
  }
  return out;
}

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
const out = { z0, level: d.level, ras: d.ras.slice(), web: d.web.slice(), ground: { P, N, K, I } };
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

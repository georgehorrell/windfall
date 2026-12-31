// Mesh building blocks for the buildings worker: growing vertex streams, wall-aligned frames, boxes, walls with openings, windows.
// Lengths in metres. A Frame sits on a wall: u runs left to right as seen from outside, v is up from the building's ground level, d is out of the wall.
export const L = { STOCK: 0, RED: 1, ORANGE: 2, BROWN: 3, PLASTER: 4, PEBBLE: 5, RAG: 6, SLATE: 7, CLAY: 8, FELT: 9, CONC: 10, ASHLAR: 11 };
export const W = { SASH11: 0, SASH22: 1, SASH66: 2, EDW: 3, CASE30: 4, UPVC: 5, MODERN: 6, SHOP: 7, DOORVIC: 8, DOOR30: 9, DOORGLASS: 10, GARAGE: 11, STEEL: 12, BALU: 13, ROOFLIGHT: 14, LEADED: 15, SIGN: 16, ICON: 17, DOORMOD: 18, AWNING: 19, LANCET: 20, POSTER: 21 };
/* solid material: layer, sRGB tint (170 = as photographed), base grime 0..255, roughness override 0..255 (0 = from the texture), seed */
export const mat = (l, r = 170, g = r, b = r, gr = 0, ro = 0, sd = 0) => ({ l, r, g, b, gr, ro, sd });
export const paint = (c, ro = 120, gr = 0, sd = 0) => mat(L.PLASTER, c[0] * .833, c[1] * .833, c[2] * .833, gr, ro, sd);
const grow = (a, n) => { const b = new a.constructor(Math.max(n, a.length * 2)); b.set(a); return b; };
export class Stream {
  constructor(glass) { this.n = 0; this.m = 0; this.glass = glass; this.p = new Float32Array(3 * 8192); this.nr = new Int8Array(4 * 8192); this.uv = new Float32Array(2 * 8192); this.c = new Uint8Array(4 * 8192); this.d = new Uint8Array(4 * 8192); if (glass) this.s = new Float32Array(2 * 8192); this.i = new Uint32Array(6 * 4096); this.t = new Uint8Array(2 * 4096); this.q = 0; this.k = -1; }
  room(v, k) {
    const n = this.n + v; if (n * 3 > this.p.length) { this.p = grow(this.p, n * 3); this.nr = grow(this.nr, n * 4); this.uv = grow(this.uv, n * 2); this.c = grow(this.c, n * 4); this.d = grow(this.d, n * 4); if (this.s) this.s = grow(this.s, n * 2); }
    this.q = 0; if (this.m + k > this.i.length) { this.i = grow(this.i, this.m + k); this.t = grow(this.t, this.i.length); }
  }
  vert(x, y, z, nx, ny, nz, u, v, c0, c1, c2, c3, d0, d1, d2, d3) {
    const n = this.n++, a = n * 3, b = n * 4, e = n * 2; this.p[a] = x; this.p[a + 1] = y; this.p[a + 2] = z; this.nr[b] = nx * 127; this.nr[b + 1] = ny * 127; this.nr[b + 2] = nz * 127;
    this.uv[e] = u; this.uv[e + 1] = v; this.c[b] = c0 < 0 ? 0 : c0 > 255 ? 255 : c0; this.c[b + 1] = c1 < 0 ? 0 : c1 > 255 ? 255 : c1; this.c[b + 2] = c2 < 0 ? 0 : c2 > 255 ? 255 : c2; this.c[b + 3] = c3; this.d[b] = d0; this.d[b + 1] = d1; this.d[b + 2] = d2; this.d[b + 3] = d3; return n;
  }
  /* how small the next triangles are: 0 always drawn, 1 left out far away, 2 left out past the near houses. w = narrow side in metres; k overrides */
  size(w, a, b) { this.q = this.k >= 0 ? this.k : w < a ? 2 : w < b ? 1 : 0; }
  tri(a, b, c) { this.t[this.m / 3] = this.q; this.i[this.m++] = a; this.i[this.m++] = b; this.i[this.m++] = c; }
  /* streams cut to length; the triangles sorted into N x N squares of the cell, and inside a square by size. parts: [first index, end of size 0, 1, 2, centre x y z, radius] */
  done(N = 1) {
    const n = this.n, T = this.m / 3, I = this.i, P = this.p, key = new Uint16Array(T), at = new Uint32Array(N * N * 3 + 1), k = N / 250, parts = [];
    for (let t = 0; t < T; t++) { const a = I[3 * t] * 3, b = I[3 * t + 1] * 3, c = I[3 * t + 2] * 3, x = Math.floor(((P[a] + P[b] + P[c]) / 3 + 125) * k), z = Math.floor(((P[a + 2] + P[b + 2] + P[c + 2]) / 3 + 125) * k); const y = x + z; if (y !== y) { key[t] = 65535; continue; } at[(key[t] = ((z < 0 ? 0 : z >= N ? N - 1 : z) * N + (x < 0 ? 0 : x >= N ? N - 1 : x)) * 3 + this.t[t]) + 1]++; }
    for (let i = 0; i < N * N * 3; i++) at[i + 1] += at[i]; const e = at.slice(), i = new (n < 65536 ? Uint16Array : Uint32Array)(at[N * N * 3] * 3);
    for (let t = 0; t < T; t++) { if (key[t] === 65535) continue; const o = e[key[t]]++ * 3; i[o] = I[3 * t]; i[o + 1] = I[3 * t + 1]; i[o + 2] = I[3 * t + 2]; }
    for (let q = 0; q < N * N; q++) { const s = at[q * 3] * 3, z = at[q * 3 + 3] * 3; if (z === s) continue; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let j = s; j < z; j++) for (let a = 0; a < 3; a++) { const v = P[i[j] * 3 + a]; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; } parts.push([s, at[q * 3 + 1] * 3 - s, at[q * 3 + 2] * 3 - s, z - s, (lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2]); }
    return { p: P.slice(0, n * 3), nr: this.nr.slice(0, n * 4), uv: this.uv.slice(0, n * 2), c: this.c.slice(0, n * 4), d: this.d.slice(0, n * 4), s: this.s ? this.s.slice(0, n * 2) : null, i, parts };
  }
}
/* free quad in three.js space, corners anticlockwise from outside; uv in metres */
export function quad3(o, a, b, c, d, m, uv, ao = 255) {
  const e0 = b[0] - a[0], e1 = b[1] - a[1], e2 = b[2] - a[2], f0 = d[0] - a[0], f1 = d[1] - a[1], f2 = d[2] - a[2]; let x = e1 * f2 - e2 * f1, y = e2 * f0 - e0 * f2, z = e0 * f1 - e1 * f0;
  if (x * x + y * y + z * z < 1e-10) { const g0 = c[0] - a[0], g1 = c[1] - a[1], g2 = c[2] - a[2]; x = e1 * g2 - e2 * g1; y = e2 * g0 - e0 * g2; z = e0 * g1 - e1 * g0; }
  const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; o.room(4, 6); const n = o.n, P = [a, b, c, d];
  for (let i = 0; i < 4; i++) { const p = P[i]; o.vert(p[0], p[1], p[2], x, y, z, uv[2 * i], uv[2 * i + 1], m.r, m.g, m.b, ao.length ? ao[i] : ao, m.l, m.gr, m.sd, m.ro); }
  o.size(Math.min(Math.max(Math.hypot(e0, e1, e2), Math.hypot(c[0] - d[0], c[1] - d[1], c[2] - d[2])), Math.max(Math.hypot(f0, f1, f2), Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]))), .28, .36); o.tri(n, n + 1, n + 2); o.tri(n, n + 2, n + 3);
}
/* a plane of any outline (points in three.js space, anticlockwise from outside), mapped along its own slope */
export function plane3(o, pts, m, ao = 255, lift = 0) {
  let x = 0, y = 0, z = 0; const n = pts.length; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]); }
  const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; let tx = z, tz = -x, tl = Math.hypot(tx, tz); if (tl < .02) { tx = 1; tz = 0; tl = 1; } tx /= tl; tz /= tl; const bx = y * tz, by = z * tx - x * tz, bz = -y * tx;
  o.room(n, n * 3); const s = o.n;
  for (const p of pts) o.vert(p[0] + x * lift, p[1] + y * lift, p[2] + z * lift, x, y, z, p[0] * tx + p[2] * tz, p[0] * bx + p[1] * by + p[2] * bz, m.r, m.g, m.b, ao, m.l, m.gr, m.sd, m.ro);
  const t = ear(pts, x, y, z); for (let i = 0; i < t.length; i += 3) o.tri(s + t[i], s + t[i + 1], s + t[i + 2]);
}
export function ear(P, nx, ny, nz) {
  const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), k = ay >= ax && ay >= az ? 1 : ax > az ? 0 : 2, sg = [nx, ny, nz][k] > 0 ? 1 : -1, U = k === 1 ? 2 : k === 0 ? 1 : 0, V = k === 1 ? 0 : k === 0 ? 2 : 1, n = P.length, I = [], out = [];
  if (n === 3) return [0, 1, 2]; for (let i = 0; i < n; i++) I.push(i);
  const cr = (a, b, c) => sg * ((P[b][U] - P[a][U]) * (P[c][V] - P[a][V]) - (P[b][V] - P[a][V]) * (P[c][U] - P[a][U])); let guard = 0;
  while (I.length > 3 && guard++ < 4000) {
    let hit = -1, best = -1e9;
    for (let i = 0; i < I.length; i++) {
      const a = I[(i + I.length - 1) % I.length], b = I[i], c = I[(i + 1) % I.length], ar = cr(a, b, c); if (ar < -1e-7) continue; let ok = true;
      for (const q of I) if (q !== a && q !== b && q !== c && cr(a, b, q) > 1e-7 && cr(b, c, q) > 1e-7 && cr(c, a, q) > 1e-7) { ok = false; break; }
      if (ok) { hit = i; break; } if (ar > best) best = ar;
    }
    if (hit < 0) hit = 0; out.push(I[(hit + I.length - 1) % I.length], I[hit], I[(hit + 1) % I.length]); I.splice(hit, 1);
  }
  out.push(I[0], I[1], I[2]); return out;
}
/* square-section beam between two points */
export function beam(o, a, b, w, h, m, ao = 255) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1e-3, L3 = Math.hypot(dx, dy, dz), sx = -dz / l * w / 2, sz = dx / l * w / 2, P = (p, s, t) => [p[0] + sx * s, p[1] + t, p[2] + sz * s];
  const a0 = P(a, -1, 0), a1 = P(a, 1, 0), a2 = P(a, 1, h), a3 = P(a, -1, h), b0 = P(b, -1, 0), b1 = P(b, 1, 0), b2 = P(b, 1, h), b3 = P(b, -1, h);
  quad3(o, a1, b1, b2, a2, m, [0, 0, L3, 0, L3, h, 0, h], ao); quad3(o, b0, a0, a3, b3, m, [0, 0, L3, 0, L3, h, 0, h], ao); quad3(o, a2, b2, b3, a3, m, [0, 0, L3, 0, L3, w, 0, w], ao); quad3(o, a0, b0, b1, a1, m, [0, 0, L3, 0, L3, w, 0, w], ao * .5);
  quad3(o, a0, a1, a2, a3, m, [0, 0, w, 0, w, h, 0, h], ao); quad3(o, b1, b0, b3, b2, m, [0, 0, w, 0, w, h, 0, h], ao);
}
export class Frame {
  constructor(o, g, x, y, z, ux, uz) { const l = Math.hypot(ux, uz) || 1; this.o = o; this.g = g; this.x = x; this.y = y; this.z = z; this.ux = ux / l; this.uz = uz / l; this.nx = -this.uz; this.nz = this.ux; this.uo = 0; }
  at(u, v, d) { return [this.x + this.ux * u + this.nx * d, this.y + v, this.z + this.uz * u + this.nz * d]; }
  /* a frame starting at (u, d) whose u axis is turned by ang (radians, anticlockwise seen from above) */
  turn(u, d, ang) { const c = Math.cos(ang), s = Math.sin(ang), p = this.at(u, 0, d), f = new Frame(this.o, this.g, p[0], this.y, p[2], this.ux * c + this.uz * s, this.uz * c - this.ux * s); f.uo = this.uo + u; return f; }
  span(u0, d0, u1, d1) { const p = this.at(u0, 0, d0), q = this.at(u1, 0, d1), f = new Frame(this.o, this.g, p[0], this.y, p[2], q[0] - p[0], q[2] - p[2]); f.len = Math.hypot(u1 - u0, d1 - d0); f.uo = this.uo + u0; return f; }
  put(o, u, v, d, nu, nv, nd, tu, tv, m, ao) { o.vert(this.x + this.ux * u + this.nx * d, this.y + v, this.z + this.uz * u + this.nz * d, this.ux * nu + this.nx * nd, nv, this.uz * nu + this.nz * nd, tu, tv, m.r, m.g, m.b, ao, m.l, m.gr, m.sd, m.ro); }
  rect(u0, u1, v0, v1, d, m, a0 = 255, a1 = a0, turnTex = false) {
    if (u1 - u0 < .002 || v1 - v0 < .002) return; const o = this.o, n = o.n, s = this.uo + (m.sd || 0) * .37; o.room(4, 6);
    if (turnTex) { this.put(o, u0, v0, d, 0, 0, 1, v0, s + u0, m, a0); this.put(o, u1, v0, d, 0, 0, 1, v0, s + u1, m, a0); this.put(o, u1, v1, d, 0, 0, 1, v1, s + u1, m, a1); this.put(o, u0, v1, d, 0, 0, 1, v1, s + u0, m, a1); }
    else { this.put(o, u0, v0, d, 0, 0, 1, s + u0, v0, m, a0); this.put(o, u1, v0, d, 0, 0, 1, s + u1, v0, m, a0); this.put(o, u1, v1, d, 0, 0, 1, s + u1, v1, m, a1); this.put(o, u0, v1, d, 0, 0, 1, s + u0, v1, m, a1); }
    o.size(Math.min(u1 - u0, v1 - v0), .09, .17); o.tri(n, n + 1, n + 2); o.tri(n, n + 2, n + 3);
  }
  /* face across the wall at u; dir +1 faces +u */
  side(u, v0, v1, d0, d1, dir, m, a0 = 255, a1 = a0) {
    if (d1 - d0 < .002 || v1 - v0 < .002) return; const o = this.o, n = o.n, s = this.uo + (m.sd || 0) * .37 + u; o.room(4, 6); const A = dir > 0 ? d1 : d0, B = dir > 0 ? d0 : d1, aA = dir > 0 ? a1 : a0, aB = dir > 0 ? a0 : a1;
    this.put(o, u, v0, A, dir, 0, 0, s + A, v0, m, aA); this.put(o, u, v0, B, dir, 0, 0, s + B, v0, m, aB); this.put(o, u, v1, B, dir, 0, 0, s + B, v1, m, aB); this.put(o, u, v1, A, dir, 0, 0, s + A, v1, m, aA); o.size(Math.min(d1 - d0, v1 - v0), .28, .36); o.tri(n, n + 1, n + 2); o.tri(n, n + 2, n + 3);
  }
  level(v, u0, u1, d0, d1, up, m, a0 = 255, a1 = a0) {
    if (u1 - u0 < .002 || d1 - d0 < .002) return; const o = this.o, n = o.n, s = this.uo; o.room(4, 6); const A = up > 0 ? d1 : d0, B = up > 0 ? d0 : d1, aA = up > 0 ? a1 : a0, aB = up > 0 ? a0 : a1;
    this.put(o, u0, v, A, 0, up, 0, s + u0, A, m, aA); this.put(o, u1, v, A, 0, up, 0, s + u1, A, m, aA); this.put(o, u1, v, B, 0, up, 0, s + u1, B, m, aB); this.put(o, u0, v, B, 0, up, 0, s + u0, B, m, aB); o.size(Math.min(u1 - u0, d1 - d0), .28, .36); o.tri(n, n + 1, n + 2); o.tri(n, n + 2, n + 3);
  }
  /* box on the wall; f lists faces: F front, L left, R right, T top, B below, K back */
  box(u0, u1, v0, v1, d0, d1, m, f = 'FLRTB', ao = 255) {
    for (const c of f) c === 'F' ? this.rect(u0, u1, v0, v1, d1, m, ao) : c === 'L' ? this.side(u0, v0, v1, d0, d1, -1, m, ao) : c === 'R' ? this.side(u1, v0, v1, d0, d1, 1, m, ao) : c === 'T' ? this.level(v1, u0, u1, d0, d1, 1, m, ao) : c === 'B' ? this.level(v0, u0, u1, d0, d1, -1, m, ao * .6) : this.back(u0, u1, v0, v1, d0, m, ao);
  }
  back(u0, u1, v0, v1, d, m, ao = 255) { const o = this.o, n = o.n, s = this.uo; o.room(4, 6); this.put(o, u1, v0, d, 0, 0, -1, s + u1, v0, m, ao); this.put(o, u0, v0, d, 0, 0, -1, s + u0, v0, m, ao); this.put(o, u0, v1, d, 0, 0, -1, s + u0, v1, m, ao); this.put(o, u1, v1, d, 0, 0, -1, s + u1, v1, m, ao); o.size(Math.min(u1 - u0, v1 - v0), .28, .36); o.tri(n, n + 1, n + 2); o.tri(n, n + 2, n + 3); }
  /* polygon in the wall plane: [u, v, ...] anticlockwise */
  poly(q, d, m, ao = 255) { const o = this.o, n = o.n, k = q.length / 2; o.room(k, k * 3); const s = this.uo + (m.sd || 0) * .37, P = []; for (let i = 0; i < k; i++) { this.put(o, q[2 * i], q[2 * i + 1], d, 0, 0, 1, s + q[2 * i], q[2 * i + 1], m, ao); P.push([q[2 * i], q[2 * i + 1], 0]); } const t = ear(P, 0, 0, 1); for (let i = 0; i < t.length; i += 3) o.tri(n + t[i], n + t[i + 1], n + t[i + 2]); }
  /* detail quad: windows, doors, signs. c = frame colour (sRGB 0..255), a and b are free bytes for the shader */
  glass(u0, u1, v0, v1, d, type, c, seed, a = 0, b = 0, d1 = d, code = 0) {
    const o = this.g, n = o.n, w = u1 - u0, h = v1 - v0; if (w < .02 || h < .02) return; if (o.office && !b && (type === W.MODERN || type === W.STEEL)) b = 1; o.room(4, 6);
    const V = (u, v, e, tu, tv) => { const i = o.vert(this.x + this.ux * u + this.nx * e, this.y + v, this.z + this.uz * u + this.nz * e, this.nx, 0, this.nz, tu, tv, c[0], c[1], c[2], 255, type, seed & 255, a, b); o.s[2 * i] = w; o.s[2 * i + 1] = code || h; };
    V(u0, v0, d, 0, 0); V(u1, v0, d, w, 0); V(u1, v1, d1, w, h); V(u0, v1, d1, 0, h); o.tri(n, n + 1, n + 2); o.tri(n, n + 2, n + 3);
  }
  /* wall with rectangular openings cut out; darkens under the eaves when soft is set */
  wall(u0, u1, v0, v1, m, holes = [], soft = 0) {
    const o = this.o, k = o.k; o.k = 0; const vs = new Set([v0, v1]); if (soft && v1 - v0 > 1.4) vs.add(v1 - .55); const H = holes.filter(h => h.u1 > u0 && h.u0 < u1 && h.v1 > v0 && h.v0 < v1);
    for (const h of H) { if (h.v0 > v0) vs.add(h.v0); if (h.v1 < v1) vs.add(h.v1); } const V = [...vs].sort((a, b) => a - b);
    for (let i = 0; i + 1 < V.length; i++) {
      const a = V[i], b = V[i + 1]; if (b - a < .004) continue; const mid = (a + b) / 2, K = H.filter(h => h.v0 < mid && h.v1 > mid).sort((p, q) => p.u0 - q.u0); let u = u0;
      const s = soft && b === v1 && b - a < .8, a0 = 255, a1 = s ? 255 * (1 - soft) : 255; for (const h of K) { if (h.u0 > u) this.rect(u, h.u0, a, b, 0, m, a0, a1); u = Math.max(u, h.u1); } if (u < u1) this.rect(u, u1, a, b, 0, m, a0, a1);
    }
    o.k = k;
  }
  /* reveals round an opening, going in by dep */
  reveal(u0, u1, v0, v1, dep, m, sill = true) { const o = this.o, k = o.k; o.k = 1; this.side(u0, v0, v1, -dep, 0, 1, m, 75, 205); this.side(u1, v0, v1, -dep, 0, -1, m, 75, 205); this.level(v1, u0, u1, -dep, 0, -1, m, 40, 120); if (sill) this.level(v0, u0, u1, -dep, 0, 1, m, 150, 255); o.k = k; }
}

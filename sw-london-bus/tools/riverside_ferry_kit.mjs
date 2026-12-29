/* Mesh kit for tools/riverside_ferry_bake.mjs: wall, roof and window helpers on top of the buildings module's streams, and a stream of small painted things (signs, tables, fences, leaves). */
import fs from 'fs'; import zlib from 'zlib';
import { L, W, Stream, Frame, mat, paint, plane3, quad3, beam } from '../game/world/buildings.mesh.js';
export { L, W, mat, paint, plane3, quad3, beam, Frame };
const tj = JSON.parse(fs.readFileSync(new URL('../game/data/terrain.json', import.meta.url))), tb = zlib.gunzipSync(fs.readFileSync(new URL('../game/data/terrain.i16.gz', import.meta.url))), H16 = new Int16Array(tb.buffer.slice(tb.byteOffset, tb.byteOffset + tb.length));
export const height = (x, y) => { const cl = (v, m) => Math.max(0, Math.min(m, v)), u = cl((x - tj.x0) / tj.step, tj.width - 1.001), v = cl((tj.y1 - y) / tj.step, tj.height - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * tj.width + i, w = tj.width; return ((H16[k] * (1 - a) + H16[k + 1] * a) * (1 - b) + (H16[k + w] * (1 - a) + H16[k + w + 1] * a) * b) * tj.scale; };
export const rng = s => { let a = s >>> 0 || 1; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
/* same colour rule as the buildings worker, so brick here sits with brick there */
const MEAN = [[112, 84, 58], [124, 63, 45], [146, 72, 47], [112, 79, 58], [206, 203, 197], [196, 188, 172], [140, 131, 112], [96, 98, 101], [124, 78, 62], [112, 111, 108], [170, 167, 160], [193, 184, 165]], LIT = [[.84, .775, .74], [.82, .9, .66], [.86, .86, .68], [.84, .82, .72]];
export const tint = (k, c0, gr = 120, sd = 0, ro = 0) => { const l0 = c0[0] * .3 + c0[1] * .59 + c0[2] * .11, q = k === L.STOCK && l0 > 84 ? (84 + (l0 - 84) * .4) / l0 : 1, c = k === L.STOCK ? c0.map(v => (l0 + (v - l0) * .94) * q) : c0, M = MEAN[k], e = i => 170 * (k < 4 ? LIT[k][i] : 1) * c[i] / M[i]; return mat(k, e(0), e(1), e(2), gr, ro, sd); };

/* ---- painted things: position, normal, sheet uv, colour (a = 255: multiply by the sheet and cut out), surface (roughness, metal, glow, leaf) */
const S = 1024; export const R = { board: [0, 0, 384, 256], hang: [384, 0, 192, 256], pike: [576, 0, 128, 192], chalk: [704, 0, 128, 192], menu: [832, 0, 96, 128], open: [928, 0, 96, 128], shop: [576, 192, 448, 64], long: [0, 256, 640, 64], kettle: [640, 256, 160, 64], road: [800, 256, 224, 64], gable: [0, 320, 640, 64], scallop: [0, 384, 512, 128], flake: [512, 384, 512, 128], privet: [0, 512, 256, 256], laurel: [256, 512, 256, 256], ivy: [512, 512, 256, 256], flower: [768, 512, 256, 256], sprig: [0, 768, 256, 256], bush: [256, 768, 256, 256], grass: [512, 768, 256, 256], shrub: [768, 768, 256, 256] };
export class Props {
  constructor(X0, Y0) { this.X0 = X0; this.Y0 = Y0; this.P = []; this.N = []; this.U = []; this.C = []; this.M = []; this.I = []; this.n = 0; }
  v(p, n, u, v, c, m) { this.P.push(p[0], p[1], p[2]); this.N.push(n[0] * 127, n[1] * 127, n[2] * 127, 0); this.U.push(u, v); this.C.push(c[0], c[1], c[2], c[3] || 0); this.M.push(...m); return this.n++; }
  /* corners anticlockwise from outside, three.js cell space; r = sheet region or null; both: seen from both sides */
  quad(a, b, c, d, col, m, r = null, nrm = null, flip = false) {
    let n = nrm; if (!n) { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(...n) || 1; n = n.map(v => v / l); }
    const q = r ? [(r[0] + 1.5) / S, (r[1] + 1.5) / S, (r[0] + r[2] - 1.5) / S, (r[1] + r[3] - 1.5) / S] : [0, 0, 0, 0], C = [col[0], col[1], col[2], r ? 255 : 0], [x0, x1] = flip ? [q[2], q[0]] : [q[0], q[2]], o = this.n, N = i => Array.isArray(n[0]) ? n[i] : n;
    this.v(a, N(0), x0, q[3], C, m); this.v(b, N(1), x1, q[3], C, m); this.v(c, N(2), x1, q[1], C, m); this.v(d, N(3), x0, q[1], C, m); this.I.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  tri(a, b, c, col, m) { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1, k = n.map(v => v / l), C = [...col.slice(0, 3), 0], o = this.n; this.v(a, k, 0, 0, C, m); this.v(b, k, 0, 0, C, m); this.v(c, k, 0, 0, C, m); this.I.push(o, o + 1, o + 2); }
  /* box in a frame G: u0..u1, v0..v1, d0..d1 */
  box(G, u0, u1, v0, v1, d0, d1, col, m, f = 'FLRTBK') { const p = (u, v, d) => G.at(u, v, d), q = (...a) => this.quad(...a, col, m); for (const c of f) c === 'F' ? q(p(u0, v0, d1), p(u1, v0, d1), p(u1, v1, d1), p(u0, v1, d1)) : c === 'K' ? q(p(u1, v0, d0), p(u0, v0, d0), p(u0, v1, d0), p(u1, v1, d0)) : c === 'L' ? q(p(u0, v0, d0), p(u0, v0, d1), p(u0, v1, d1), p(u0, v1, d0)) : c === 'R' ? q(p(u1, v0, d1), p(u1, v0, d0), p(u1, v1, d0), p(u1, v1, d1)) : c === 'T' ? q(p(u0, v1, d1), p(u1, v1, d1), p(u1, v1, d0), p(u0, v1, d0)) : q(p(u0, v0, d0), p(u1, v0, d0), p(u1, v0, d1), p(u0, v0, d1)); }
  /* bar with n sides between two points */
  bar(a, b, r, col, m, n = 4, r1 = r, cap = false) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, w = d.map(v => v / l), h = Math.abs(w[1]) > .9 ? [1, 0, 0] : [0, 1, 0]; let s = [w[1] * h[2] - w[2] * h[1], w[2] * h[0] - w[0] * h[2], w[0] * h[1] - w[1] * h[0]]; const k = Math.hypot(...s); s = s.map(v => v / k); const t = [w[1] * s[2] - w[2] * s[1], w[2] * s[0] - w[0] * s[2], w[0] * s[1] - w[1] * s[0]], D = i => { const e = (i + .5) / n * Math.PI * 2, c = Math.cos(e), f = Math.sin(e); return [s[0] * c + t[0] * f, s[1] * c + t[1] * f, s[2] * c + t[2] * f]; }, A = (p, v, q) => [p[0] + v[0] * q, p[1] + v[1] * q, p[2] + v[2] * q];
    for (let i = 0; i < n; i++) { const e = D(i), f = D(i + 1), N = n < 6 ? null : [e, f, f, e]; this.quad(A(a, e, r), A(a, f, r), A(b, f, r1), A(b, e, r1), col, m, null, N); if (cap) this.tri(A(b, e, r1), A(b, f, r1), b, col, m); }
  }
  disc(c, r, y, col, m, n = 10) { for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832; this.tri([c[0], y, c[2]], [c[0] + Math.cos(b) * r, y, c[2] + Math.sin(b) * r], [c[0] + Math.cos(a) * r, y, c[2] + Math.sin(a) * r], col, m); } }
  /* a leaf card standing at p, facing a (radians), leaning */
  card(p, w, h, a, r, col, lean = 0, up = .5, flip = false) { const c = Math.cos(a), s = Math.sin(a), x = -s * w / 2, z = c * w / 2, lx = c * lean, lz = s * lean, n = (() => { const v = [c * (1 - up), up, s * (1 - up)], l = Math.hypot(...v); return v.map(t => t / l); })(); this.quad([p[0] + x, p[1], p[2] + z], [p[0] - x, p[1], p[2] - z], [p[0] - x + lx, p[1] + h, p[2] - z + lz], [p[0] + x + lx, p[1] + h, p[2] + z + lz], col, [200, 0, 0, 255], r, n, flip); }
}
export const LEAF = [200, 0, 0, 255], PAINT = [105, 0, 0, 0], MATT = [205, 0, 0, 0], WOOD = [190, 0, 0, 0], METAL = [90, 160, 0, 0], ALU = [62, 235, 0, 0], GLOW = [150, 0, 255, 0], SIGN = [215, 0, 70, 0];

export class Site {
  constructor(cx, cy, lod) { this.cx = cx; this.cy = cy; this.lod = lod; this.X0 = (cx + .5) * 250; this.Y0 = (cy + .5) * 250; this.o = new Stream(false); this.g = new Stream(true); this.p = new Props(this.X0, this.Y0); this.seed = 7; }
  at(x, y, z) { return [x - this.X0, z, -(y - this.Y0)]; }
  sd() { return this.seed = this.seed * 29 + 17 & 255; }
  /* frame along a -> b with outside on the right hand */
  line(x0, y0, x1, y1, z) { const p = this.at(x0, y0, z), f = new Frame(this.o, this.g, p[0], z, p[2], x1 - x0, -(y1 - y0)); f.len = Math.hypot(x1 - x0, y1 - y0); return f; }
  /* frame at a point, u along ang (degrees) */
  spot(x, y, ang, z) { const a = ang * Math.PI / 180; return this.line(x, y, x + Math.cos(a), y + Math.sin(a), z); }
  slab(pts, lift, m, thick = 0, tri = 3) { // paving draped over the ground
    const cells = grid(pts, tri), z = (x, y) => height(x, y) + lift; for (const q of cells) plane3(this.o, q.map(([x, y]) => this.at(x, y, z(x, y))), m);
    if (thick) for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / tri)); for (let k = 0; k < n; k++) { const p = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], q = [a[0] + (b[0] - a[0]) * (k + 1) / n, a[1] + (b[1] - a[1]) * (k + 1) / n], l = Math.hypot(q[0] - p[0], q[1] - p[1]); quad3(this.o, this.at(...p, z(...p) - thick), this.at(...q, z(...q) - thick), this.at(...q, z(...q)), this.at(...p, z(...p)), m, [0, 0, l, 0, l, thick, 0, thick]); } }
  }
}
/* polygon (anticlockwise, any shape) cut into squares of side s, so it can follow the ground */
export function grid(P, s) {
  let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } if (a < 0) P = P.slice().reverse();
  const xs = P.map(p => p[0]), ys = P.map(p => p[1]), out = [], T = triangles(P);
  const clip = (Q, k, v, sg) => { const r = []; for (let i = 0; i < Q.length; i++) { const p = Q[i], q = Q[(i + 1) % Q.length], dp = (p[k] - v) * sg, dq = (q[k] - v) * sg; if (dp >= 0) r.push(p); if (dp * dq < 0) { const t = dp / (dp - dq); r.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } } return r; };
  for (const t of T) for (let x = Math.floor(Math.min(...t.map(p => p[0])) / s) * s; x < Math.max(...t.map(p => p[0])); x += s) for (let y = Math.floor(Math.min(...t.map(p => p[1])) / s) * s; y < Math.max(...t.map(p => p[1])); y += s) { let q = clip(t, 0, x, 1); if (q.length > 2) q = clip(q, 0, x + s, -1); if (q.length > 2) q = clip(q, 1, y, 1); if (q.length > 2) q = clip(q, 1, y + s, -1); if (q.length > 2) { let A = 0; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; A += a[0] * b[1] - b[0] * a[1]; } if (A > .02) out.push(q); } }
  return out;
}
function triangles(P) { const I = P.map((_, i) => i), out = [], cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); let g = 0; while (I.length > 3 && g++ < 999) { let ok = false; for (let i = 0; i < I.length; i++) { const a = P[I[(i + I.length - 1) % I.length]], b = P[I[i]], c = P[I[(i + 1) % I.length]]; if (cr(a, b, c) <= 1e-6) continue; if (I.some(k => { const p = P[k]; return p !== a && p !== b && p !== c && cr(a, b, p) > 1e-6 && cr(b, c, p) > 1e-6 && cr(c, a, p) > 1e-6; })) continue; out.push([a, b, c]); I.splice(i, 1); ok = true; break; } if (!ok) break; } out.push(I.map(i => P[i])); return out; }

/* ---- walls with windows. A Face collects openings along a frame, then lays the wall round them */
export class Face {
  constructor(s, F, o = {}) { this.s = s; this.F = F; this.len = F.len; this.h = []; this.o = { wall: null, trim: paint([238, 236, 228], 130, 60), frame: [240, 239, 234], type: W.SASH11, dep: .11, head: 0, sill: 1, ...o }; }
  /* head: 0 none, 1 stone lintel, 2 red brick arch, 3 painted surround, 5 red flat arch with keystone */
  win(uc, w, v0, v1, o = {}) {
    const { F, s } = this, q = { ...this.o, ...o }, u0 = uc - w / 2, u1 = uc + w / 2; if (s.lod) { F.glass(u0, u1, v0, v1, .03, q.type, q.frame, s.sd()); return this; }
    F.glass(u0, u1, v0, v1, -q.dep, q.type, q.frame, s.sd()); F.reveal(u0, u1, v0, v1, q.dep, q.reveal || q.wall, true); this.h.push({ u0, u1, v0, v1 });
    if (q.sill) F.box(u0 - .08, u1 + .08, v0 - .1, v0, -.04, .07, q.trim, 'FLRTB');
    if (q.head === 1) F.box(u0 - .13, u1 + .13, v1, v1 + .2, 0, .03, q.trim, 'FLRB'); else if (q.head === 2 || q.head === 5) { F.rect(u0 - .1, u1 + .1, v1, v1 + .25, .006, RED, 245, 245, true); if (q.head === 5) F.poly([uc - .09, v1 - .02, uc + .09, v1 - .02, uc + .13, v1 + .32, uc - .13, v1 + .32], .03, q.trim); }
    else if (q.head === 3) { F.box(u0 - .16, u1 + .16, v1, v1 + .17, 0, .035, q.trim, 'FLRB'); F.box(u0 - .16, u0, v0 - .1, v1, 0, .035, q.trim, 'FLR'); F.box(u1, u1 + .16, v0 - .1, v1, 0, .035, q.trim, 'FLR'); }
    return this;
  }
  door(uc, w, v0, v1, o = {}) { const { F, s } = this, q = { type: W.DOORVIC, colour: [28, 32, 36], fan: 0, dep: .2, ...o }, u0 = uc - w / 2, u1 = uc + w / 2, d = s.lod ? -.03 : q.dep; F.glass(u0, u1, v0, v1, -d, q.type, q.colour, q.seed ?? s.sd(), q.fan * 100); if (!s.lod) { F.reveal(u0, u1, v0, v1, q.dep, q.reveal || this.o.wall, true); this.h.push({ u0, u1, v0, v1 }); } return this; }
  hole(u0, u1, v0, v1) { this.h.push({ u0, u1, v0, v1 }); return this; }
  done(v0, v1, m = this.o.wall, soft = .3, u0 = 0, u1 = this.len) { this.F.wall(u0, u1, v0, v1, m, this.h, this.s.lod ? 0 : soft); return this; }
}
export const RED = tint(L.ORANGE, [168, 84, 56], 60, 11), SLATE = mat(L.SLATE, 158, 160, 166, 0, 0, 21), LEAD = paint([112, 118, 124], 120, 40, 5);
/* arch in a rectangular opening: fills the corners and lays a ring of voussoirs. kind 'round' or 'point' */
export function arch(F, u0, u1, sp, m, ring, w = .2, kind = 'round', n = 8, d = .02) {
  const c = (u0 + u1) / 2, r = (u1 - u0) / 2, P = (k, e = 0) => { const t = k / n; if (kind === 'round') return [c - Math.cos(t * Math.PI) * (r + e), sp + Math.sin(t * Math.PI) * (r + e)]; const Rr = 2 * r * .92, off = Rr - r; if (t <= .5) { const a = t * 2 * Math.acos(off / Rr); return [c + off - Math.cos(a) * (Rr + e), sp + Math.sin(a) * (Rr + e)]; } const a = (1 - t) * 2 * Math.acos(off / Rr); return [c - off + Math.cos(a) * (Rr + e), sp + Math.sin(a) * (Rr + e)]; };
  const top = P(n / 2)[1], h = n / 2, A = [u0, top], B = [u1, top]; for (let k = 0; k < h; k++) { const a = P(k), b = P(k + 1), e = P(n - k), f = P(n - k - 1); F.poly([...a, ...b, ...A], 0, m); F.poly([...f, ...e, ...B], 0, m); }
  for (let k = 0; k < n; k++) { const a = P(k), b = P(k + 1), e = P(k + 1, w), f = P(k, w); F.poly([...f, ...a, ...b, ...e], d, ring); }
  return top;
}
/* roofs on a centred frame F (F.at(u, v, d)) */
export function gable(s, F, u0, u1, d0, d1, v, rise, m, over = .25, ends = null) { // ridge along u
  const c = (d0 + d1) / 2, k = rise / ((d1 - d0) / 2), a0 = d0 - over, a1 = d1 + over, ve = v - over * k, l = Math.hypot((a1 - a0) / 2, rise + over * k), n = u1 - u0;
  quad3(s.o, F.at(u0, ve, a1), F.at(u1, ve, a1), F.at(u1, v + rise, c), F.at(u0, v + rise, c), m, [0, 0, n, 0, n, l, 0, l]); quad3(s.o, F.at(u1, ve, a0), F.at(u0, ve, a0), F.at(u0, v + rise, c), F.at(u1, v + rise, c), m, [0, 0, n, 0, n, l, 0, l]);
  if (!s.lod) beam(s.o, F.at(u0, v + rise - .03, c), F.at(u1, v + rise - .03, c), .26, .1, mat(L.CLAY, 120, 116, 118));
}
export function hip(s, F, u0, u1, d0, d1, v, rise, m, over = .3, ridge = null) { // ridge along the longer side unless given
  u0 -= over; u1 += over; d0 -= over; d1 += over; const cu = (u0 + u1) / 2, cd = (d0 + d1) / 2, lu = (u1 - u0) / 2, ld = (d1 - d0) / 2, r = ridge ?? Math.max(0, lu - ld), A = F.at(cu - r, v + rise, cd), B = F.at(cu + r, v + rise, cd), q = F.at(u0, v, d1), w = F.at(u1, v, d1), e = F.at(u1, v, d0), t = F.at(u0, v, d0);
  if (r > .05) { plane3(s.o, [q, w, B, A], m); plane3(s.o, [e, t, A, B], m); } else { plane3(s.o, [q, w, A], m); plane3(s.o, [e, t, A], m); } plane3(s.o, [w, e, B], m); plane3(s.o, [t, q, A], m);
  if (!s.lod) { const cl = mat(L.CLAY, 120, 112, 112); for (const [a, b] of [[q, A], [t, A], [w, B], [e, B], ...(r > .05 ? [[A, B]] : [])]) beam(s.o, [a[0], a[1] - .02, a[2]], [b[0], b[1] - .02, b[2]], .2, .09, cl); }
}
export function stack(s, F, u, d, v0, v1, w, t, m, pots = 2, pc = [168, 96, 66]) { // chimney
  F.box(u - w / 2, u + w / 2, v0, v1 - .35, d - t / 2, d + t / 2, m, 'FLRK'); F.box(u - w / 2 - .06, u + w / 2 + .06, v1 - .35, v1 - .12, d - t / 2 - .06, d + t / 2 + .06, m, 'FLRKTB'); F.box(u - w / 2, u + w / 2, v1 - .12, v1, d - t / 2, d + t / 2, mat(L.CONC, 140, 136, 130), 'FLRKT');
  if (s.lod) return; for (let i = 0; i < pots; i++) { const x = u + (i - (pots - 1) / 2) * w / pots; s.p.bar(F.at(x, v1 - .02, d), F.at(x, v1 + .5, d), .13, pc, MATT, 6, .1); }
}
/* canted bay on a wall: [sill, head] for each floor */
export function bay(s, F, uc, w, dep, floors, bot, o) {
  const a = uc - w / 2, b = uc + w / 2, k = o.splay ?? .75, P = [[a, 0], [a + dep * k, dep], [b - dep * k, dep], [b, 0]], post = o.post, type = o.type ?? W.SASH11, fr = o.frame || [240, 239, 234]; let v = bot;
  for (let i = 0; i < 3; i++) { const G = F.span(...P[i], ...P[i + 1]), l = G.len; v = bot; for (const [s0, s1] of floors) { G.rect(0, l, v, s0, 0, v === bot ? o.base : o.apron || o.base); const n = i === 1 && l > 1.35 ? 2 : 1, pw = .1, cw = (l - pw * 2 - (n - 1) * .1) / n;
    if (s.lod) { G.rect(0, l, s0, s1, 0, post); G.glass(pw, l - pw, s0, s1, .02, type, fr, s.sd()); } else { G.box(0, pw, s0, s1, -.05, 0, post, 'FR'); G.box(l - pw, l, s0, s1, -.05, 0, post, 'FL'); for (let q = 0; q < n; q++) { const u = pw + q * (cw + .1); G.glass(u, u + cw, s0 + .02, s1, -.05, type, fr, s.sd()); if (q) G.box(u - .1, u, s0, s1, -.05, 0, post, 'FLR'); } G.box(-.03, l + .03, s0 - .07, s0 + .02, -.05, .06, post, 'FTB'); G.box(-.05, l + .05, s1 + .16, s1 + .26, 0, .09, post, 'FTB'); }
    G.rect(0, l, s1, s1 + .24, .01, post); v = s1 + .24; } G.rect(0, l, v, v + .02, 0, post); }
  if (o.roof) { const O = P.map(p => [uc + (p[0] - uc) * 1.05, p[1] ? p[1] + .1 : 0]), t = v, r = o.rise ?? .55; for (let i = 0; i < 3; i++) { const p = O[i], q = O[i + 1]; plane3(s.o, [F.at(p[0], t, p[1]), F.at(q[0], t, q[1]), F.at(uc + (q[0] - uc) * .6, t + r, 0), F.at(uc + (p[0] - uc) * .6, t + r, 0)], o.roof); } }
  return v;
}
/* lapped boards */
export function boards(F, u0, u1, v0, v1, m, step = .2, d = 0, holes = [], top = null, vary = null) { const m0 = m; for (let v = v0; v < v1 - .02; v += step) { const e = Math.min(v1, v + step); if (vary) { const k = vary((v - v0) / (v1 - v0)); m = { ...m0, r: m0.r * k, g: m0.g * k, b: m0.b * (k * .7 + .3 * k * k) }; } let a = u0, b = u1; if (top) { [a, b] = top(e, v); if (b - a < .05) continue; } const H = holes.filter(h => h.v0 < e - .01 && h.v1 > v + .01).sort((p, q) => p.u0 - q.u0); let u = a; for (const h of [...H, { u0: b, u1: b }]) { if (h.u0 - u > .02) { const n = u, w = Math.min(h.u0, b); quad3(F.o, F.at(n, v, d + .035), F.at(w, v, d + .035), F.at(w, e, d), F.at(n, e, d), m, [n, v, w, v, w, e, n, e], [255, 255, 176, 176]); F.level(v, n, w, d, d + .035, -1, m, 20, 30); } u = Math.max(u, h.u1); } } }
/* hedge: a lumpy leaf block with sprigs along its top and faces */
export function hedge(s, pts, h, t, kind = 'privet', o = {}) {
  const r = rng(Math.round(pts[0][0] * 71 + pts[0][1] * 13)), reg = R[kind], g = s.p, col = o.col || [250, 250, 240], card = o.card || (kind === 'laurel' ? R.sprig : R.bush), st = o.step || .8;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], l = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(l / st)), rows = Math.max(1, Math.round(h / st)), nx = -(y1 - y0) / l, ny = (x1 - x0) / l, z = (x, y) => height(x, y) + .08, J = {};
    const P = (k, q, sd) => { const key = k + ',' + q + ',' + sd; if (J[key]) return J[key]; const f = k / n, x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f, w = (t / 2) * (q === rows ? .82 : 1) * (.88 + r() * .24) * sd, v = q === 0 ? -.1 : h * q / rows * (q === rows ? .92 + r() * .16 : 1); return J[key] = s.at(x + nx * w, y + ny * w, z(x, y) + v); };
    for (let k = 0; k < n; k++) { for (let q = 0; q < rows; q++) { const sh = q === 0 ? .72 : 1, c = col.map(v => v * sh * (.85 + r() * .25)), up = q === rows - 1 ? .35 : .05, N = sd => [nx * sd * (1 - up), up, -ny * sd * (1 - up)]; g.quad(P(k + 1, q, 1), P(k, q, 1), P(k, q + 1, 1), P(k + 1, q + 1, 1), c, LEAF, reg, N(1), r() < .5); g.quad(P(k, q, -1), P(k + 1, q, -1), P(k + 1, q + 1, -1), P(k, q + 1, -1), c, LEAF, reg, N(-1), r() < .5); } g.quad(P(k, rows, -1), P(k + 1, rows, -1), P(k + 1, rows, 1), P(k, rows, 1), col.map(v => v * 1.05), LEAF, reg, [0, 1, 0], r() < .5); }
    for (const k of [0, n]) { const q0 = P(k, 0, 1), q1 = P(k, 0, -1), q2 = P(k, rows, -1), q3 = P(k, rows, 1); k ? g.quad(q1, q0, q3, q2, col, LEAF, reg) : g.quad(q0, q1, q2, q3, col, LEAF, reg); }
    if (!s.lod && !o.clip) { const m = Math.round(l / (o.gap || .55)); for (let k = 0; k < m; k++) { const f = (k + r()) / m, x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f, e = (r() - .5) * t, S = (o.sprig || .55) * (.7 + r() * .7); g.card(s.at(x + nx * e, y + ny * e, z(x, y) + h * (.78 + r() * .16)), S, S, r() * 6.28, card, col, (r() - .5) * .3, .6, r() < .5); if (h > 1) { const sd = r() < .5 ? 1 : -1; g.card(s.at(x + nx * sd * t * .42, y + ny * sd * t * .42, z(x, y) + r() * h * .7), S * 1.2, S * 1.1, Math.atan2(-ny * sd, nx * sd), card, col.map(v => v * .85), .25, .3, r() < .5); } } }
  }
}
/* loose shrub of crossed cards */
export function shrub(s, x, y, w, h, reg = R.bush, col = [220, 220, 220], n = 5, z = null) { const r = rng(Math.round(x * 91 + y * 37)), b = z ?? height(x, y) + .06; for (let i = 0; i < n; i++) { const a = i / n * 3.1416 + r() * .4, e = w * .18; s.p.card(s.at(x + (r() - .5) * e, y + (r() - .5) * e, b - .05), w * (.8 + r() * .4), h * (.75 + r() * .4), a, reg, col.map(v => v * (.8 + r() * .3)), (r() - .5) * .2, .55, r() < .5); } }
export function wallrun(s, pts, h, m, o = {}) { // garden wall with coping, following the ground
  const cop = o.cope || mat(L.CONC, 150, 146, 138), t = o.t || .23; for (let i = 0; i + 1 < pts.length; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], l = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(l / 5)); for (let k = 0; k < n; k++) { const a = [x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n], b = [x0 + (x1 - x0) * (k + 1) / n, y0 + (y1 - y0) * (k + 1) / n], za = height(...a), zb = height(...b), p = (q, z) => s.at(q[0], q[1], z), D = (z, e) => { }; beam(s.o, p(a, za - .4), p(b, zb - .4), t, h + .4, m); beam(s.o, p(a, za + h), p(b, zb + h), t + .1, .07, cop); } }
  if (o.piers) for (const [x, y] of o.piers) { const F = s.spot(x, y, o.ang || 0, height(x, y)); F.box(-.22, .22, -.3, h + (o.up ?? .25), -.22, .22, m, 'FLRK'); F.box(-.27, .27, h + (o.up ?? .25), h + (o.up ?? .25) + .1, -.27, .27, cop, 'FLRKTB'); }
}

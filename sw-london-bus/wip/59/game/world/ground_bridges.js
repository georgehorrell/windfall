/* Bridges. The terrain grid already carries every deck, so roads and footways cross by themselves; this adds what you see: arches, spandrels, parapets, girders. */
import * as THREE from 'three';
import { Line, CELL, toCell, cellKey } from '../core/geo.js';
import { slices } from '../core/later.js';
const STONE = 13, BRICK = 14, CONC = 12, STEEL = 15, PAINT = 18, GRASS = 9;
/* pts: deck centreline (m); e: centre to the inner face of the parapet; river bridges: from, to = where the water lies along pts, n arches, w water level; ends: where the parapets on the left and on the right stop short of the end of pts, starts: where they begin */
const RIVER = [
  { name: 'Richmond Bridge', pts: [1561, 2990, 1611.5, 3038, 1651.4, 3074, 1664.7, 3086.7], e: 6.1, from: 14, to: 120, n: 5, water: 3.72, wall: STONE, trim: STONE, tint: 205, rail: 'balusters' },
  { name: 'Kingston Bridge', pts: [1396.2, -2094.2, 1418.1, -2093, 1539.8, -2109.7, 1546.1, -2110.1, 1569.2, -2109], e: 10.8, from: 52, to: 138, n: 5, water: 4.44, wall: STONE, trim: STONE, tint: 190, rail: 'balusters' },
  { name: 'Hampton Court Bridge', pts: [-812.2, -2872.3, -817.3, -2889.3, -871.3, -3005.3, -876.3, -3018.3], e: 9.4, starts: [3.8, 0], ends: [128, 126], from: 18, to: 122, n: 3, water: 4.34, wall: BRICK, trim: STONE, tint: 150, rail: 'balusters' },
  { name: 'Kew Bridge', pts: [2972.1, 6470, 2973.4, 6317, 2977.5, 6163.2], e: 8, from: 66, to: 178, n: 3, water: 1.72, wall: STONE, trim: STONE, tint: 150, rail: 'solid' },
];
/* road over railway or stream: brick parapets, or a riveted girder (rail). sides: 1 left, -1 right, 0 both */
const OVER = [
  { pts: [-26.5, 2219.6, -20.9, 2211.7, -1.5, 2184.3], e: 6.1, h: 1.3, side: 1 }, { pts: [-6.9, 2181.2, -20.7, 2200.4, -31.7, 2215.8], e: 4.55, h: 1.3, side: 1 },
  { pts: [-1122.3, 481.8, -1133.3, 509.5], e: 6.1, h: 1.3, side: 1 }, { pts: [-649.8, 297.8, -629.9, 303.6], e: 6.25, h: 1.3 }, { pts: [-2351.4, -206.1, -2351, -217.4, -2350.2, -223.4], e: 6.1, h: 1.3 }, { pts: [-2239.3, 3499.4, -2239.5, 3526.9], e: 6.25, h: 1.35 },
  { pts: [2122, 3730.3, 2127.5, 3720, 2132.7, 3710.2, 2138.7, 3694.8, 2142.5, 3682.3, 2147, 3664.8], e: 6.1, h: 1.3 }, { pts: [2187.8, -3947.4, 2187.3, -3942.3, 2183.8, -3917.9], e: 7.7, h: 1.35 }, { pts: [6120.7, 4078, 6128.6, 4087.7, 6155.2, 4118.6], e: 6.7, h: 1.05, rail: 'riveted' },
  { pts: [-1973.3, -874.9, -1970.4, -855.6], e: 6.1, h: 1.05 }, { pts: [-2178.6, -820.6, -2156.2, -834.9], e: 6.1, h: 1.05 },
];
/* railway over road: x, y of the crossing, h = the way the railway runs, half the clear width between abutments, half-width of the deck */
const RAIL = [{ x: -582, y: 1666, h: 1.5708, half: 7.6, dw: 4.6, len: 80 }, { x: 1864, y: -1893, h: -.17, half: 7.6, dw: 8, len: 60 }, { x: 2058, y: -1917, h: -.16, half: 7.9, dw: 7, len: 46 }, { x: 1203, y: -1690, h: -.5, half: 7.4, dw: 5, len: 60 }];

export function createBridges(ctx, material) {
  const height = ctx.data.height, by = new Map(), add = (x, y, f) => { const k = cellKey(toCell(x), toCell(y)); if (!by.has(k)) by.set(k, []); by.get(k).push(f); };
  function Mesher(X0, Y0) {
    const P = [], N = [], K = [], I = []; const m = {
      quad(a, b, c, d, kind, tint = 128, ang = null) {                 // anticlockwise seen from outside, world x, y, z
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const l = Math.hypot(...n) || 1; n = n.map(t => t / l); const o = P.length / 3, side = Math.abs(n[2]) < .7;
        const h = ang ?? (side ? Math.atan2(n[0], -n[1]) : Math.atan2(u[1], u[0])), q = Math.round(((h % Math.PI + Math.PI) % Math.PI) / Math.PI * 64) % 64;
        for (const p of [a, b, c, d]) { P.push(p[0] - X0, p[2], Y0 - p[1]); N.push(n[0], n[2], -n[1]); K.push(kind, q, tint, side ? 1 : 0); }
        I.push(o, o + 1, o + 2, o, o + 2, o + 3);
      },
      /* box along a->b (x, y, z of its base centre line), half-width t, height h */
      beam(a, b, t, h0, h1, kind, tint, caps = true) {
        const d = Math.atan2(b[1] - a[1], b[0] - a[0]), nx = -Math.sin(d) * t, ny = Math.cos(d) * t, p = (q, s, z) => [q[0] + nx * s, q[1] + ny * s, q[2] + z];
        m.quad(p(a, -1, h0), p(b, -1, h0), p(b, -1, h1), p(a, -1, h1), kind, tint); m.quad(p(b, 1, h0), p(a, 1, h0), p(a, 1, h1), p(b, 1, h1), kind, tint); m.quad(p(a, -1, h1), p(b, -1, h1), p(b, 1, h1), p(a, 1, h1), kind, tint);
        if (caps) { m.quad(p(a, 1, h0), p(a, -1, h0), p(a, -1, h1), p(a, 1, h1), kind, tint); m.quad(p(b, -1, h0), p(b, 1, h0), p(b, 1, h1), p(b, -1, h1), kind, tint); }
      },
      *done() {
        const g = new THREE.BufferGeometry(); yield; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); yield; g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); yield; g.setAttribute('gk', new THREE.BufferAttribute(new Uint8Array(K), 4)); yield; g.setIndex(I); yield; g.computeBoundingSphere();
        const o = new THREE.Mesh(g, material); o.castShadow = o.receiveShadow = true; o.name = 'bridge'; return o;
      },
    }; return m;
  }
  const deck = (L, s, off) => { const p = L.at(s), h = L.smoothHeading(s, 3), x = p.x - Math.sin(h) * off, y = p.y + Math.cos(h) * off; return [x, y, height(x, y) + .12]; };
  /* drawn up bit by bit: every yield is a place where build() may stop until the next frame */
  function* parapet(m, L, a, b, off, kind, trim, h, tint, style, detail) {
    const n = Math.max(1, Math.round((b - a) / 3.2));
    for (let i = 0; i < n; i++) {
      yield; const s0 = a + (b - a) * i / n, s1 = a + (b - a) * (i + 1) / n, p = deck(L, s0, off), q = deck(L, s1, off);
      if (style === 'balusters') {
        m.beam(p, q, .2, -.15, .2, trim, tint, false); m.beam(p, q, .22, .84, 1.02, trim, tint + 20, false);
        const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(u[0], u[1]), at = t => [p[0] + u[0] * t / l, p[1] + u[1] * t / l, p[2] + u[2] * t / l]; m.beam(at(-.3), at(.3), .24, -.1, 1.08, trim, tint + 10);
        if (detail) for (let t = .52; t < l - .4; t += .27) { m.beam(at(t - .05), at(t + .05), .05, .2, .34, trim, tint, false); m.beam(at(t - .075), at(t + .075), .075, .34, .6, trim, tint); m.beam(at(t - .045), at(t + .045), .045, .6, .84, trim, tint, false); }
        else m.beam(p, q, .05, .2, .84, trim, tint - 60, false);
      } else { m.beam(p, q, .2, -.3, h - .12, kind, tint, i === 0 || i === n - 1); m.beam(p, q, .25, h - .12, h, trim, 150, i === 0 || i === n - 1); }
    }
  }
  /* riveted girder in grey paint, a flat flange on top, pale patches of newer paint in the fields between the stiffeners, and square mesh in a steel frame above it (Barnes, photographs of 2026) */
  function* riveted(m, L, off, h, sg) {
    const n = Math.round(L.length / 2.05), w = .008; let bar = 0; for (let i = 0; i < n; i++) {
      yield; const p = deck(L, L.length * i / n, off), q = deck(L, L.length * (i + 1) / n, off), u = [0, 1, 2].map(k => q[k] - p[k]), l = Math.hypot(u[0], u[1]), nx = u[1] / l * sg, ny = -u[0] / l * sg, at = (t, o = 0, z = 0) => [p[0] + u[0] * t / l + nx * o, p[1] + u[1] * t / l + ny * o, p[2] + u[2] * t / l + z];
      m.beam(p, q, .1, -.3, h - .05, PAINT, 96, i === 0 || i === n - 1); m.beam(p, q, .2, h - .05, h, PAINT, 120); m.beam(at(0, .1), at(l, .1), .05, h - .17, h - .05, PAINT, 108, false); m.beam(at(-.13, .13), at(.13, .13), .035, -.05, h - .05, PAINT, 84);
      const v = (i * 7919 % 13) / 13, a = .19 + .06 * v, b = l - .18 - .1 * (1 - v), z0 = .08 + .07 * v, z1 = h - .2 - .06 * (1 - v), c = .07, f = .112, T = 128 + Math.round(40 * v), Q = (t0, t1, y0, y1) => sg > 0 ? m.quad(at(t0, f, y0), at(t1, f, y0), at(t1, f, y1), at(t0, f, y1), PAINT, T) : m.quad(at(t1, f, y0), at(t0, f, y0), at(t0, f, y1), at(t1, f, y1), PAINT, T);
      if (i % 5 !== 3) { Q(a + c, b - c, z0, z1); Q(a, a + c, z0 + c, z1 - c); Q(b - c, b, z0 + c, z1 - c); }
      m.beam(at(-.035), at(.035), .035, h, h + .58, PAINT, 96); for (const z of [h + .04, h + .55]) m.beam(p, q, .02, z, z + .035, PAINT, 96, false);
      for (let z = h + .15; z < h + .5; z += .1) m.beam(p, q, w, z - w, z + w, PAINT, 104, false);
      for (let k = 1; k < 20; k++) m.beam(at(l * k / 20 - w), at(l * k / 20 + w), w, h + .06, h + .55, PAINT, 104, false);
    }
  }
  function* river(b, X0, Y0, lod) {
    const L = new Line(b.pts), m = Mesher(X0, Y0), e = b.e + .22, S = (b.to - b.from), pier = b.n > 3 ? 3.2 : 4.2, span = (S - pier * (b.n - 1)) / b.n, wb = b.water - 1.2;
    const end = sg => b.ends ? b.ends[sg > 0 ? 0 : 1] : L.length;
    for (const sg of [1, -1]) yield* parapet(m, L, b.starts ? b.starts[sg > 0 ? 0 : 1] : 0, end(sg), sg * e, b.wall, b.trim, 1.02, b.tint, b.rail, !lod);
    const soffit = s => {                                               // height of the arch above s, or null inside a pier
      const t = s - b.from; if (t < 0 || t > S) return null; const k = Math.floor(t / (span + pier)), u = t - k * (span + pier); if (u >= span) return null;
      const top = deck(L, b.from + k * (span + pier) + span / 2, 0)[2] - 1.35, sp = b.water + .9, c = 2 * u / span - 1; return sp + (top - sp) * Math.sqrt(Math.max(0, 1 - c * c));
    };
    const cut = [Math.max(0, b.from - 14)], hi = Math.min(L.length, b.to + 14); 
    for (let k = 0; k < b.n; k++) { const s0 = b.from + k * (span + pier); for (let i = 0; i <= 14; i++) cut.push(s0 + span * (.5 - .5 * Math.cos(Math.PI * i / 14))); } cut.push(hi); cut.sort((x, y) => x - y);
    const at = (s, off, z) => { const p = deck(L, s, off); return [p[0], p[1], z === undefined ? p[2] - .1 : z]; };
    for (let i = 0; i + 1 < cut.length; i++) {
      yield; const a = cut[i], c = cut[i + 1]; if (c - a < .01) continue; const open = soffit((a + c) / 2) !== null, za = open ? soffit(a + .001) ?? b.water + .9 : wb, zc = open ? soffit(c - .001) ?? b.water + .9 : wb;
      m.quad(at(c, e, zc), at(a, e, za), at(a, e), at(c, e), b.wall, b.tint); m.quad(at(a, -e, za), at(c, -e, zc), at(c, -e), at(a, -e), b.wall, b.tint);
      if (open) {
        m.quad(at(a, e, za), at(c, e, zc), at(c, -e, zc), at(a, -e, za), b.trim, 90);
        for (const sg of [1, -1]) { const o = sg * (e + .12), p = [at(a, o, za), at(c, o, zc), at(c, o, zc + .55), at(a, o, za + .55)]; sg > 0 ? m.quad(p[1], p[0], p[3], p[2], b.trim, b.tint + 25) : m.quad(...p, b.trim, b.tint + 25); }      // voussoir ring
      }
    }
    for (let k = 0; k < b.n; k++) for (const s of [b.from + k * (span + pier), b.from + k * (span + pier) + span]) { const q = at(s, e, wb), r = at(s, -e, wb), t = b.water + .92, up = p => [p[0], p[1], t]; s === b.from + k * (span + pier) ? m.quad(r, q, up(q), up(r), b.trim, 110) : m.quad(q, r, up(r), up(q), b.trim, 110); }
    for (let k = 0; k + 1 < b.n; k++) for (const sg of [1, -1]) {                                     // cutwaters
      const s0 = b.from + k * (span + pier) + span, z = b.water + 1.5, a = at(s0, sg * e, wb), c = at(s0 + pier, sg * e, wb), t = at(s0 + pier / 2, sg * (e + pier * .62), wb), U = p => [p[0], p[1], z], top = at(s0 + pier / 2, sg * e, z + 1.6);
      if (sg > 0) { m.quad(t, a, U(a), U(t), b.trim, b.tint); m.quad(c, t, U(t), U(c), b.trim, b.tint); m.quad(U(t), U(a), top, top, b.trim, b.tint); m.quad(U(c), U(t), top, top, b.trim, b.tint); }
      else { m.quad(a, t, U(t), U(a), b.trim, b.tint); m.quad(t, c, U(c), U(t), b.trim, b.tint); m.quad(U(a), U(t), top, top, b.trim, b.tint); m.quad(U(t), U(c), top, top, b.trim, b.tint); }
    }
    for (const sg of [1, -1]) for (let s = 0; s < end(sg) - .1; s += 6, yield) m.beam(at(s, sg * (e + .1)), at(Math.min(end(sg), s + 6), sg * (e + .1)), .22, -.32, -.02, b.trim, b.tint + 15, false);             // string course
    return yield* m.done();
  }
  function* over(b, X0, Y0) {
    const L = new Line(b.pts), m = Mesher(X0, Y0); for (const sg of b.side ? [b.side] : [1, -1]) {
      if (b.rail === 'riveted') yield* riveted(m, L, sg * (b.e + .22), b.h, sg); else yield* parapet(m, L, -0, L.length, sg * (b.e + .22), BRICK, STONE, b.h, 90, 'solid', true);
      for (const [s, f] of [[0, -1], [L.length, 1]]) { const p = deck(L, s, sg * (b.e + .22)), h = L.smoothHeading(s, 3); m.beam([p[0] - .35 * Math.cos(h), p[1] - .35 * Math.sin(h), p[2]], [p[0] + .35 * Math.cos(h), p[1] + .35 * Math.sin(h), p[2]], .36, -.4, b.h + .2, BRICK, 110); }
    } return yield* m.done();
  }
  function* rail(b, X0, Y0) {
    const m = Mesher(X0, Y0), c = Math.cos(b.h), s = Math.sin(b.h), at = (u, v, z) => [b.x + c * u - s * v, b.y + s * u + c * v, z], zr = height(b.x, b.y), so = zr + 5.05, top = so + 1.25, H = b.half, D = b.dw;
    for (const sg of [1, -1]) {
      const v = sg * D; m.beam(at(-H - .6, v, 0), at(H + .6, v, 0), .22, so, top + .75, STEEL, 128);                               // plate girders with stiffeners
      for (let u = -H; u <= H; u += 1.5) m.beam(at(u - .05, v + sg * .3, 0), at(u + .05, v + sg * .3, 0), .1, so + .05, top + .7, STEEL, 150);
      m.beam(at(-H - .6, v, 0), at(H + .6, v, 0), .34, so - .04, so + .06, STEEL, 170); m.beam(at(-H - .6, v, 0), at(H + .6, v, 0), .34, top + .72, top + .8, STEEL, 170);
      for (const e of [1, -1]) { const u = e * (H + .7); m.beam(at(u - .7 * e, v, 0), at(u + 2.2 * e, v, 0), .5, zr - .6, top + 1.05, BRICK, 60); m.beam(at(u - .75 * e, v, 0), at(u + 2.25 * e, v, 0), .56, top + 1.05, top + 1.2, STONE, 130); }
    }
    m.quad(at(-H, -D, so), at(-H, D, so), at(H, D, so), at(H, -D, so), CONC, 40);                                                 // underside
    for (const e of [1, -1]) {
      yield; const u = e * H, a = at(u, -D, zr - .6), d = at(u, D, zr - .6), A = at(u, -D, so + .3), E = at(u, D, so + .3); e < 0 ? m.quad(a, d, E, A, BRICK, 70) : m.quad(d, a, A, E, BRICK, 70);
      const n = Math.ceil(b.len / 10) + 1, T = i => i < 2 ? i * .035 : .035 + .965 * (i - 1) / (n - 1); for (let i = 0; i < n; i++) {                                                                  // embankment running down into the terrain
        const u0 = e * (H + 1 + (b.len - H) * T(i)), u1 = e * (H + 1 + (b.len - H) * T(i + 1)), f = t => { const g = height(...at(e * (H + 1 + (b.len - H) * t), 0, 0)); const k = t * t * (3 - 2 * t); return top * (1 - k) + (g - .3) * k; };
        const z0 = f(T(i)), z1 = f(T(i + 1)), w0 = D + 1.4 * Math.max(0, z0 - zr + 1.5), w1 = D + 1.4 * Math.max(0, z1 - zr + 1.5), lo = zr - 1.5, W = i ? w0 : D + .2;
        const Q = (a, b, c, d, k, t) => e > 0 ? m.quad(a, b, c, d, k, t) : m.quad(b, a, d, c, k, t);
        Q(at(u0, -D, z0), at(u1, -D, z1), at(u1, D, z1), at(u0, D, z0), 7, 60); Q(at(u0, -W, lo), at(u1, -w1, lo), at(u1, -D, z1), at(u0, -D, z0), GRASS, 90); Q(at(u1, w1, lo), at(u0, W, lo), at(u0, D, z0), at(u1, D, z1), GRASS, 90);
      }
    }
    return yield* m.done();
  }
  for (const b of RIVER) add(b.pts[0] * .5 + b.pts[b.pts.length - 2] * .5, b.pts[1] * .5 + b.pts[b.pts.length - 1] * .5, (X, Y, l) => river(b, X, Y, l));
  for (const b of OVER) add(b.pts[0], b.pts[1], (X, Y, l) => l ? null : over(b, X, Y)); for (const b of RAIL) add(b.x, b.y, (X, Y) => rail(b, X, Y));
  return { RAIL, async build(cx, cy, lod) { const out = [], rest = slices(ctx); for (const f of by.get(cellKey(cx, cy)) || []) { const g = f((cx + .5) * CELL, (cy + .5) * CELL, lod); if (!g) continue; for (;;) { const r = g.next(); if (r.done) { out.push(r.value); break; } const w = rest(); if (w) await w; } } return out; } };
}

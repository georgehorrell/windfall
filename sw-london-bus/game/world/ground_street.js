/* What stands on the refuges: lit keep-left bollards and blue discs, placed by tools/net_survey.py from photographs. One small mesh per cell. */
import * as THREE from 'three';
import { CELL, toCell, cellKey } from '../core/geo.js';
const YEL = [.95, .72, .03], WHT = [.88, .88, .84], BLU = [.02, .13, .5], GRY = [.33, .35, .36], DRK = [.05, .05, .055], RED = [.55, .012, .02];
/* GIVE WAY in strokes: x, y in letter widths and heights */
const GL = { G: [[1, .8, .5, 1], [.5, 1, 0, .7], [0, .7, 0, .3], [0, .3, .5, 0], [.5, 0, 1, .2], [1, .2, 1, .48], [1, .48, .55, .48]], I: [[.5, 0, .5, 1]], V: [[0, 1, .5, 0], [.5, 0, 1, 1]], E: [[0, 0, 0, 1], [0, 1, 1, 1], [0, .5, .8, .5], [0, 0, 1, 0]], W: [[0, 1, .25, 0], [.25, 0, .5, .8], [.5, .8, .75, 0], [.75, 0, 1, 1]], A: [[0, 0, .5, 1], [.5, 1, 1, 0], [.2, .4, .8, .4]], Y: [[0, 1, .5, .5], [1, 1, .5, .5], [.5, .5, .5, 0]] };

export function createStreet(ctx, U, list) {
  const height = ctx.data.height, by = new Map(); for (const q of list) { const k = cellKey(toCell(q[0]), toCell(q[1])); if (!by.has(k)) by.set(k, []); by.get(k).push(q); }
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: 0 });
  mat.onBeforeCompile = s => { s.uniforms.uNight = U.uNight;
    s.vertexShader = 'attribute float em; varying float vEm;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvEm = em;');
    s.fragmentShader = 'uniform float uNight; varying float vEm;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vEm * (.06 + .9 * uNight);'); };
  function build(cx, cy) {
    const L = by.get(cellKey(cx, cy)); if (!L) return null; const X0 = (cx + .5) * CELL, Y0 = (cy + .5) * CELL, P = [], N = [], C = [], E = [], I = [];
    const face = (p, n, c, e) => { const o = P.length / 3; for (const q of p) { P.push(q[0] - X0, q[2], Y0 - q[1]); N.push(n[0], n[2], -n[1]); C.push(...c); E.push(e); } for (let i = 2; i < p.length; i++) I.push(o, o + i - 1, o + i); };
    for (const [x, y, h, len, , lit, sign] of L) {
      const c = Math.cos(h), s = Math.sin(h);
      for (const d of len ? [-1, 1] : [-1]) {                                                                             // no length: a post on the footway, or the bollard on a dome
        const u0 = len ? d * (len / 2 - .55) : 0, ex = x + c * u0, ey = y + s * u0, z = height(ex, ey) + .12, n = [c * d, s * d], r = [-n[1], n[0]];                // n faces the drivers coming this way, r is their right
        const at = (f, a, v) => [ex + n[0] * f + r[0] * a, ey + n[1] * f + r[1] * a, z + v];
        const box = (f0, f1, a, v0, v1, col, e, tp = a) => {                                                            // f along n, half-width a at the foot and tp at the head
          face([at(f1, -a, v0), at(f1, a, v0), at(f1, tp, v1), at(f1, -tp, v1)], [n[0], n[1], 0], col, e); face([at(f0, a, v0), at(f0, -a, v0), at(f0, -tp, v1), at(f0, tp, v1)], [-n[0], -n[1], 0], col, e);
          face([at(f1, a, v0), at(f0, a, v0), at(f0, tp, v1), at(f1, tp, v1)], [r[0], r[1], 0], col, e); face([at(f0, -a, v0), at(f1, -a, v0), at(f1, -tp, v1), at(f0, -tp, v1)], [-r[0], -r[1], 0], col, e); face([at(f1, -tp, v1), at(f1, tp, v1), at(f0, tp, v1), at(f0, -tp, v1)], [0, 0, 1], col, e);
        };
        const strip = (a, b, w, f, v, col, e) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, i = -(b[1] - a[1]) / L * w / 2, j = (b[0] - a[0]) / L * w / 2; face([[a[0] - i, a[1] - j], [b[0] - i, b[1] - j], [b[0] + i, b[1] + j], [a[0] + i, a[1] + j]].map(q => at(f, -q[0], v + q[1])).reverse(), [n[0], n[1], 0], col, e); };
        const plate = (f, v, R, e, col) => face(Array.from({ length: 24 }, (_, i) => at(f, Math.cos(i / 12 * Math.PI) * R, v + Math.sin(i / 12 * Math.PI) * R)), [n[0], n[1], 0], col, e);
        const around = (f, v, R, e) => { plate(f, v, R, e, WHT); plate(f + .004, v, R * .93, e, BLU);                       // blue disc, three arrows clockwise
          for (let j = 0; j < 3; j++) { const p = (g, q) => [Math.cos(g) * q * R, Math.sin(g) * q * R], g0 = Math.PI * (2 / 3 * j + .5); for (let i = 0; i < 5; i++) strip(p(g0 - i * .25, .56), p(g0 - (i + 1.05) * .25, .56), R * .17, f + .008, v, WHT, e);
            const g1 = g0 - 1.25, t = [p(g1, .3), p(g1, .82), p(g1 - .55, .56)]; face(t.map(q => at(f + .009, -q[0], v + q[1])).reverse(), [n[0], n[1], 0], WHT, e); face(t.map(q => at(f + .009, -q[0], v + q[1])), [n[0], n[1], 0], WHT, e); } };
        const yieldTo = (f, v, W, e) => { const T = (k, g, col) => face([[-W / 2, W * .289], [W / 2, W * .289], [0, -W * .577]].map(q => at(g, q[0] * k, v + q[1] * k)).reverse(), [n[0], n[1], 0], col, e); T(1, f, RED); T(.62, f + .004, WHT);
          const word = (w, y0, H) => [...w].forEach((ch, i) => { const wd = H * .62, st = H * .86, x0 = (i - (w.length - 1) / 2) * st - wd / 2; for (const q of GL[ch]) strip([x0 + q[0] * wd, y0 + q[1] * H], [x0 + q[2] * wd, y0 + q[3] * H], H * .17, f + .008, v, DRK, 0); }); word('GIVE', W * .065, W * .09); word('WAY', -W * .06, W * .09); };
        if (!len) {
          if (sign === 9) { box(-.09, .09, .09, -.12, .78, WHT, 0); box(-.091, .091, .091, .5, .66, DRK, 0); continue; }        // the concrete bollard on the dome at Broad Street
          const H = sign === 3 ? 2.95 : 2.55; box(-.035, .035, .035, -.12, H + .1, GRY, 0);
          if (sign === 3) { yieldTo(.05, 2.72, .6, .12); around(.05, 2.18, .24, .12); } else around(.05, 2.4, .3, .12);
          const bk = (R, v) => face(Array.from({ length: 20 }, (_, i) => at(.042, -Math.cos(i / 10 * Math.PI) * R, v + Math.sin(i / 10 * Math.PI) * R)), [-n[0], -n[1], 0], GRY, 0); if (sign === 3) { bk(.24, 2.18); face([[-.3, .173], [.3, .173], [0, -.346]].map(q => at(.042, q[0], 2.72 + q[1])), [-n[0], -n[1], 0], GRY, 0); } else bk(.3, 2.4);
          continue;
        }
        const disc = (f, v, R, e) => { const ring = (q, g) => Array.from({ length: 20 }, (_, i) => at(g, Math.cos(i / 10 * Math.PI) * q, v + Math.sin(i / 10 * Math.PI) * q)), nn = [n[0], n[1], 0];
          face(ring(R, f), nn, WHT, e); face(ring(R * .93, f + .004), nn, BLU, e);
          const ar = q => q.map(([i, j]) => at(f + .008, (j + i) * .7071 * R, v + (j - i) * .7071 * R));                                        // j runs up the arrow's tail, so its point is down and to the left
          face(ar([[-.1, -.12], [.1, -.12], [.1, .5], [-.1, .5]]), nn, WHT, e); face(ar([[0, -.62], [.34, -.1], [-.34, -.1]]), nn, WHT, e); };
        if (lit === 2 || lit === 1 && d < 0) {
          box(-.13, .13, .2, 0, .1, DRK, 0); box(-.12, .12, .19, .1, .62, YEL, 1); box(-.12, .12, .19, .62, 1.0, WHT, 1, .17); box(-.1, .1, .17, 1.0, 1.06, WHT, 1, .1); disc(.125, .78, .145, 1.2);
        }
        if (sign) { const q = -.5; box(q - .035, q + .035, .035, 0, 2.75, GRY, 0); sign === 2 ? around(q + .05, 2.45, .3, .25) : disc(q + .05, 2.45, .3, .25); face(Array.from({ length: 20 }, (_, i) => at(q + .045, -Math.cos(i / 10 * Math.PI) * .3, 2.45 + Math.sin(i / 10 * Math.PI) * .3)), [-n[0], -n[1], 0], GRY, 0); }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('em', new THREE.Float32BufferAttribute(E, 1)); g.setIndex(I); g.computeBoundingSphere();
    const o = new THREE.Mesh(g, mat); o.castShadow = o.receiveShadow = true; o.name = 'refuges'; return o;
  }
  return { build };
}

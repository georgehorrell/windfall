/* What stands on the refuges: lit keep-left bollards and blue discs, placed by tools/net_survey.py from photographs. One small mesh per cell. */
import * as THREE from 'three';
import { CELL, toCell, cellKey } from '../core/geo.js';
const YEL = [.95, .72, .03], WHT = [.88, .88, .84], BLU = [.02, .13, .5], GRY = [.33, .35, .36], DRK = [.05, .05, .055];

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
      for (const d of [-1, 1]) {
        const u0 = d * (len / 2 - .55), ex = x + c * u0, ey = y + s * u0, z = height(ex, ey) + .12, n = [c * d, s * d], r = [-n[1], n[0]];                // n faces the drivers coming this way, r is their right
        const at = (f, a, v) => [ex + n[0] * f + r[0] * a, ey + n[1] * f + r[1] * a, z + v];
        const box = (f0, f1, a, v0, v1, col, e, tp = a) => {                                                            // f along n, half-width a at the foot and tp at the head
          face([at(f1, -a, v0), at(f1, a, v0), at(f1, tp, v1), at(f1, -tp, v1)], [n[0], n[1], 0], col, e); face([at(f0, a, v0), at(f0, -a, v0), at(f0, -tp, v1), at(f0, tp, v1)], [-n[0], -n[1], 0], col, e);
          face([at(f1, a, v0), at(f0, a, v0), at(f0, tp, v1), at(f1, tp, v1)], [r[0], r[1], 0], col, e); face([at(f0, -a, v0), at(f1, -a, v0), at(f1, -tp, v1), at(f0, -tp, v1)], [-r[0], -r[1], 0], col, e); face([at(f1, -tp, v1), at(f1, tp, v1), at(f0, tp, v1), at(f0, -tp, v1)], [0, 0, 1], col, e);
        };
        const disc = (f, v, R, e) => { const ring = (q, g) => Array.from({ length: 20 }, (_, i) => at(g, Math.cos(i / 10 * Math.PI) * q, v + Math.sin(i / 10 * Math.PI) * q)), nn = [n[0], n[1], 0];
          face(ring(R, f), nn, WHT, e); face(ring(R * .93, f + .004), nn, BLU, e);
          const ar = q => q.map(([i, j]) => at(f + .008, (j + i) * .7071 * R, v + (j - i) * .7071 * R));                                        // j runs up the arrow's tail, so its point is down and to the left
          face(ar([[-.1, -.12], [.1, -.12], [.1, .5], [-.1, .5]]), nn, WHT, e); face(ar([[0, -.62], [.34, -.1], [-.34, -.1]]), nn, WHT, e); };
        if (lit === 2 || lit === 1 && d < 0) {
          box(-.13, .13, .2, 0, .1, DRK, 0); box(-.12, .12, .19, .1, .62, YEL, 1); box(-.12, .12, .19, .62, 1.0, WHT, 1, .17); box(-.1, .1, .17, 1.0, 1.06, WHT, 1, .1); disc(.125, .78, .145, 1.2);
        }
        if (sign) { const q = -.5; box(q - .035, q + .035, .035, 0, 2.75, GRY, 0); disc(q + .05, 2.45, .3, .25); face(Array.from({ length: 20 }, (_, i) => at(q + .045, -Math.cos(i / 10 * Math.PI) * .3, 2.45 + Math.sin(i / 10 * Math.PI) * .3)), [-n[0], -n[1], 0], GRY, 0); }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('em', new THREE.Float32BufferAttribute(E, 1)); g.setIndex(I); g.computeBoundingSphere();
    const o = new THREE.Mesh(g, mat); o.castShadow = o.receiveShadow = true; o.name = 'refuges'; return o;
  }
  return { build };
}

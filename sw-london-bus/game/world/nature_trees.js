// Unpacks trees.bin (written by tools/nature_trees.py): two mesh levels per species, wood and twig cards in one geometry.
// aux = (1 card / 0 bark, ambient occlusion, sway, phase). uv: cards in the 4x4 card sheet; bark in the 6-strip sheet, v runs on.
import * as THREE from 'three';
/* near: a second file with the shapes marked `later`, or nothing: those then borrow the plainer mesh until trees_near arrives */
export function decodeTrees(buf, near) {
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  return head.species.map((s, si) => ({ name: s.name, h: s.h, w: s.w, lods: s.lods.map((l, k) => {
    if (l.later && !near) return k; if (near && !l.later) return null; const [src, o] = near ? [near, 0] : [buf, 4 + n];
    const g = new THREE.BufferGeometry(), un = (at, n, k, T) => { const r = new T(n * k), b = new Uint8Array(src, o + at, n * k * 2); for (let c = 0; c < k; c++) { let v = 0; const q = c * n * 2; for (let i = 0; i < n; i++) { const z = b[q + i] | b[q + n + i] << 8; v = v + (z & 1 ? -(z + 1 >> 1) : z >> 1) << 16 >> 16; r[i * k + c] = v; } } return r; };
    const P = un(l.p, l.nv, 3, Int16Array), U = un(l.u, l.nv, 2, Int16Array), N = un(l.n, l.nv, 3, Int8Array), A = un(l.a, l.nv, 4, Uint8Array), I = un(l.i, l.ni, 1, Uint16Array), p = new Float32Array(l.nv * 3), u = new Float32Array(l.nv * 2);
    for (let i = 0; i < p.length; i++) { p[i] = P[i] * l.sc; N[i] = Math.round(N[i] * 127 / 31); }
    for (let i = 0; i < l.nv; i++) { const k = A[4 * i]; u[2 * i] = U[2 * i] / 4096; u[2 * i + 1] = U[2 * i + 1] / (k ? 4096 : 256); A[4 * i] = k * 255; A[4 * i + 1] = A[4 * i + 1] * 255 / 31; if (k && (si === 10 || si === 14)) A[4 * i + 1] = 97 + A[4 * i + 1] * .62; /* needles: dark green inside, not black */ A[4 * i + 2] = A[4 * i + 2] * 255 / 31; A[4 * i + 3] *= 17; }
    /* the bark strips are mirrored where they go round more than once; the two columns either side of a fold had the same u, which smeared that face into rings */
    for (let i = 0; i < l.ni; i += 6) { const a = I[i], b = I[i + 1]; if (b !== a + 1 || A[4 * a] || A[4 * b] || Math.abs(u[2 * a] - u[2 * b]) > .004) continue; const c = Math.floor(u[2 * b] * 6), f = u[2 * b] * 6 - c, t = f > .5 ? Math.min(.965, f + .16) : Math.max(.035, f - .16), w = (c + t) / 6; for (const v of [b, I[i + 4]]) u[2 * v] = w; }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); g.setAttribute('aux', new THREE.BufferAttribute(A, 4, true));
    g.setIndex(new THREE.BufferAttribute(I, 1)); g.userData.shared = true; return g;
  }) })).map(s => { s.lods = s.lods.map(g => g === 0 ? Object.assign(new THREE.BufferGeometry().copy(s.lods[1]), { userData: { shared: true, later: true } }) : g); return s; });
}

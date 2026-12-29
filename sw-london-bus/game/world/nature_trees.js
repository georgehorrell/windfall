// Unpacks trees.bin (written by tools/nature_trees.py): two mesh levels per species, wood and twig cards in one geometry.
// aux = (1 card / 0 bark, ambient occlusion, sway, phase). uv: cards in the 4x4 card sheet; bark in the 6-strip sheet, v runs on.
import * as THREE from 'three';
export function decodeTrees(buf) {
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), o = 4 + n;
  return head.species.map(s => ({ name: s.name, h: s.h, w: s.w, lods: s.lods.map(l => {
    const g = new THREE.BufferGeometry(), un = (at, n, k, T) => { const r = new T(n * k), b = new Uint8Array(buf, o + at, n * k * 2); for (let c = 0; c < k; c++) { let v = 0; const q = c * n * 2; for (let i = 0; i < n; i++) { const z = b[q + i] | b[q + n + i] << 8; v = v + (z & 1 ? -(z + 1 >> 1) : z >> 1) << 16 >> 16; r[i * k + c] = v; } } return r; };
    const P = un(l.p, l.nv, 3, Int16Array), U = un(l.u, l.nv, 2, Int16Array), N = un(l.n, l.nv, 3, Int8Array), A = un(l.a, l.nv, 4, Uint8Array), I = un(l.i, l.ni, 1, Uint16Array), p = new Float32Array(l.nv * 3), u = new Float32Array(l.nv * 2);
    for (let i = 0; i < p.length; i++) { p[i] = P[i] * l.sc; N[i] = Math.round(N[i] * 127 / 31); }
    for (let i = 0; i < l.nv; i++) { const k = A[4 * i]; u[2 * i] = U[2 * i] / 4096; u[2 * i + 1] = U[2 * i + 1] / (k ? 4096 : 256); A[4 * i] = k * 255; A[4 * i + 1] = A[4 * i + 1] * 255 / 31; A[4 * i + 2] = A[4 * i + 2] * 255 / 31; A[4 * i + 3] *= 17; }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); g.setAttribute('aux', new THREE.BufferAttribute(A, 4, true));
    g.setIndex(new THREE.BufferAttribute(I, 1)); g.userData.shared = true; return g;
  }) }));
}

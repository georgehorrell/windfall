// Unpacks trees.bin (written by tools/nature_trees.py): two mesh levels per species, wood and twig cards in one geometry.
// aux = (1 card / 0 bark, ambient occlusion, sway, phase). uv: cards in the 4x4 card sheet; bark in the 6-strip sheet, v runs on.
import * as THREE from 'three';
export function decodeTrees(buf) {
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), o = 4 + n;
  return head.species.map(s => ({ name: s.name, h: s.h, w: s.w, lods: s.lods.map(l => {
    const g = new THREE.BufferGeometry(), P = new Int16Array(buf, o + l.p, l.nv * 3), U = new Int16Array(buf, o + l.u, l.nv * 2), A = new Uint8Array(buf, o + l.a, l.nv * 4), p = new Float32Array(l.nv * 3), u = new Float32Array(l.nv * 2);
    for (let i = 0; i < p.length; i++) p[i] = P[i] * l.sc;
    for (let i = 0; i < l.nv; i++) { u[2 * i] = U[2 * i] / 32767; u[2 * i + 1] = U[2 * i + 1] / (A[4 * i] > 127 ? 32767 : 1024); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, o + l.n, l.nv * 3), 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); g.setAttribute('aux', new THREE.BufferAttribute(A, 4, true));
    g.setIndex(new THREE.BufferAttribute(l.nv < 65536 ? new Uint16Array(buf, o + l.i, l.ni) : new Uint32Array(buf, o + l.i, l.ni), 1)); g.userData.shared = true; return g;
  }) }));
}

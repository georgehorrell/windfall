/* Big streamed meshes (a whole cell of buildings) are far larger than the near shadow box and often half behind the camera. This sorts the triangles of such
   a mesh into tiles once, in place, and then: the near shadow map draws only the tiles it touches, without the triangles too small to matter, through light
   stand-ins that share every buffer; and each view draws only the run of tiles it can see. No extra GPU memory. */
import * as THREE from 'three';
const G = 7, SMALL = .45, m4 = new THREE.Matrix4(), fr = new THREE.Frustum(), sp = new THREE.Sphere();
export const NEAR_LAYER = 4;
export function tile(mesh, isNear) {
  const g = mesh.geometry, ix = g.index, P = g.attributes.position; if (!ix || ix.count < 45000 || !P || P.isInterleavedBufferAttribute || g.groups.length || g.drawRange.count !== Infinity) return false;
  const I = ix.array, n = ix.count / 3 | 0, p = P.array, st = P.itemSize, k = P.normalized ? 1 / 32767 : 1; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (let i = 0; i < p.length; i += st) { const x = p[i], z = p[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  const kx = G / (x1 - x0 + 1e-3), kz = G / (z1 - z0 + 1e-3), key = new Uint8Array(n), cnt = new Uint32Array(G * G * 2 + 1), lim = (SMALL / k) ** 2;
  const B = Array.from({ length: G * G }, () => [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]);
  for (let t = 0; t < n; t++) {
    const a = I[t * 3] * st, b = I[t * 3 + 1] * st, c = I[t * 3 + 2] * st, ax = p[a], ay = p[a + 1], az = p[a + 2], bx = p[b], by = p[b + 1], bz = p[b + 2], cx = p[c], cy = p[c + 1], cz = p[c + 2];
    const q = Math.min(G - 1, ((ax + bx + cx) / 3 - x0) * kx | 0) * G + Math.min(G - 1, ((az + bz + cz) / 3 - z0) * kz | 0), e = Math.max((ax - bx) ** 2 + (ay - by) ** 2 + (az - bz) ** 2, (cx - bx) ** 2 + (cy - by) ** 2 + (cz - bz) ** 2, (ax - cx) ** 2 + (ay - cy) ** 2 + (az - cz) ** 2);
    key[t] = q * 2 + (e < lim ? 1 : 0); cnt[key[t] + 1]++; const o = B[q];
    o[0] = Math.min(o[0], ax, bx, cx); o[1] = Math.min(o[1], ay, by, cy); o[2] = Math.min(o[2], az, bz, cz); o[3] = Math.max(o[3], ax, bx, cx); o[4] = Math.max(o[4], ay, by, cy); o[5] = Math.max(o[5], az, bz, cz);
  }
  for (let i = 1; i < cnt.length; i++) cnt[i] += cnt[i - 1];
  const at = cnt.slice(), src = I.slice(); for (let t = 0; t < n; t++) { const o = at[key[t]]++ * 3; I[o] = src[t * 3]; I[o + 1] = src[t * 3 + 1]; I[o + 2] = src[t * 3 + 2]; } ix.needsUpdate = true;
  const T = []; for (let q = 0; q < G * G; q++) {
    const s = cnt[q * 2], mid = cnt[q * 2 + 1], e = cnt[q * 2 + 2]; if (e === s) continue; const o = B[q], S = new THREE.Sphere(new THREE.Vector3((o[0] + o[3]) / 2, (o[1] + o[4]) / 2, (o[2] + o[5]) / 2).multiplyScalar(k), Math.hypot(o[3] - o[0], o[4] - o[1], o[5] - o[2]) / 2 * k); T.push({ s: s * 3, e: e * 3, S });
    if (mid === s) continue; const d = new THREE.BufferGeometry(); d.attributes = g.attributes; d.index = ix; d.setDrawRange(s * 3, (mid - s) * 3); d.boundingSphere = S; d.userData = g.userData;
    const c = new THREE.Mesh(d, mesh.material); c.name = 'shadow tile'; c.castShadow = true; c.layers.set(NEAR_LAYER); c.matrixAutoUpdate = false; c.customDepthMaterial = mesh.customDepthMaterial; c.raycast = () => {}; mesh.add(c);
  }
  mesh.updateMatrixWorld(true);
  const run = cam => { m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(m4, cam.coordinateSystem, cam.reversedDepth); let a = -1, b = 0; for (const t of T) if (fr.intersectsSphere(sp.copy(t.S).applyMatrix4(mesh.matrixWorld))) { if (a < 0) a = t.s; b = t.e; } g.setDrawRange(Math.max(0, a), b - Math.max(0, a)); };
  const all = () => g.setDrawRange(0, Infinity), r0 = mesh.onBeforeRender, r1 = mesh.onAfterRender;
  mesh.onBeforeRender = function (r, s, c, ...x) { r0.call(this, r, s, c, ...x); run(c); }; mesh.onAfterRender = function (...x) { all(); r1.apply(this, x); };
  mesh.onBeforeShadow = (r, o, c, sc) => { if (isNear(sc)) g.setDrawRange(0, 0); }; mesh.onAfterShadow = all; return true;
}

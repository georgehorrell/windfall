// Trees, hedges, garden walls, shrubs, litter. Trees are kept as plain records per cell and dealt out to three levels of detail around the camera; everything else is built per cell in nature_garden.js.
import * as THREE from 'three';
import { gz, once } from '../core/data.js';
import { tex } from '../core/assets.js';
import { cellKey, CELL, rng } from '../core/geo.js';
import { decodeTrees } from './nature_trees.js';
import { create as createGarden } from './nature_garden.js';
import { N, RANGE, treeMaterial, treeDepth, farMaterial, farDepth } from './nature_mat.js';
const CAP = [40, 90], FAR = 5200, A = 'assets/nature/';
/* leaf colour spread per species: how far single trees drift towards green, straw or brown */
const HUE = [[.96, 1, .8], [1.08, 1, .9], [.9, .92, .95], [1.12, .93, .8]];
export async function create(ctx) {
  const root = new THREE.Group(); root.name = 'nature'; ctx.scene.add(root); root.matrixAutoUpdate = false;
  const [cards, bark, barkN, far, farN, bin, index] = await Promise.all([tex(A + 'cards.webp', { repeat: false }), tex(A + 'bark.webp'), tex(A + 'bark_n.webp', { srgb: false }), tex(A + 'far.webp', { repeat: false, aniso: 1 }), tex(A + 'far_n.webp', { srgb: false, repeat: false, aniso: 1 }), gz(A + 'trees.bin.gz'), fetch('data/nature/index.json').then(r => r.json())]);
  Object.assign(N.cards, { value: cards }); N.bark.value = bark; N.barkN.value = barkN; N.far.value = far; N.farN.value = farN; bark.anisotropy = barkN.anisotropy = 6;
  const have = new Set(index), sp = decodeTrees(bin), cells = new Map(), Rn = [0, 0], Rm = [0, 0], V4 = () => new THREE.Vector4(), uf = [V4(), V4(), V4()]; let tier = -1, dirty = true;
  const ranges = () => { if (tier === ctx.quality.tier) return; tier = ctx.quality.tier; const [a, b] = RANGE[tier] || RANGE[1]; Rn.splice(0, 2, ...a); Rm.splice(0, 2, ...b); uf[0].set(0, .001, ...a); uf[1].set(...a, ...b); uf[2].set(...b, 0, 0); dirty = true; };
  /* ---- mesh levels */
  const mats = [treeMaterial(uf[0]), treeMaterial(uf[1])], depth = treeDepth(), sets = [];
  for (const s of sp) s.lods.forEach((g, lod) => {
    const n = CAP[lod], m = new THREE.InstancedMesh(g, mats[lod], n); m.name = 'tree ' + s.name + lod; m.frustumCulled = false; m.count = 0; m.visible = false; m.castShadow = m.receiveShadow = true; m.customDepthMaterial = depth; m.matrixAutoUpdate = false;
    const e = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2), t = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); for (const a of [m.instanceMatrix, e, t]) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iE', e); g.setAttribute('iT', t); root.add(m); (sets[lod] ||= []).push({ m, e, t });
  });
  /* ---- far cards, and the same trees again as casters for the wide shadow cascade (layer 3) */
  const card = (mat, cap) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const at = ['iA', 'iB', 'iT'].map(k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }); g.instanceCount = 0; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.matrixAutoUpdate = false; root.add(m); return { m, g, at }; };
  const farM = card(farMaterial(uf[2]), FAR); farM.m.receiveShadow = true; farM.m.renderOrder = -5; farM.m.name = 'trees far';
  const cast = card(new THREE.MeshBasicMaterial(), 1500); cast.m.castShadow = true; cast.m.customDepthMaterial = farDepth(); cast.m.layers.set(3); cast.m.name = 'trees far shadow';
  /* ---- records */
  const mk = (d, cx, cy) => d.t.map(t => { const x = cx * CELL + t[0] / 10, y = cy * CELL + t[1] / 10, S = sp[t[2]], r = rng(t[4] * 7919 + t[0] * 31 + t[1]), sc = t[3] / 100, b = t[5] / 256 * Math.PI * 2, k = t[5] >= 0 ? t[6] / 10 : 0, h = HUE[r() * 4 | 0], v = .84 + r() * .3, yaw = r() * 6.2832;
    const m = new THREE.Matrix4().makeRotationY(yaw); const wx = sc * (.93 + r() * .14); m.scale(new THREE.Vector3(wx, sc, wx)); const z = ctx.data.height(x, y) - .04; m.setPosition(x, z, -y);
    return { x, z, y: -y, s: t[2], sc, yaw, m: m.elements, ex: Math.cos(b) * k, ey: -Math.sin(b) * k, c: [h[0] * v, h[1] * v, h[2] * v, .85 + r() * .3], w: S.w, h: S.h, d: 0 }; });
  const data = (cx, cy) => { const k = cellKey(cx, cy); return have.has(k) ? once(`data/nature/${k}.json.gz`) : Promise.resolve(null); };
  ranges(); let garden = null; try { garden = createGarden(ctx, N); } catch (e) { ctx.warn('garden', e); }
  const at = new THREE.Vector3(1e9, 0, 0), dir = new THREE.Vector3(), was = new THREE.Vector3(), pool = [];
  function deal() {
    const c = ctx.camera, p = c.getWorldPosition(at), n0 = sets[0].map(() => 0), n1 = sets[1].map(() => 0); c.getWorldDirection(dir); was.copy(dir); const near = [], b = ctx.state.bus; pool.length = 0;
    for (const L of cells.values()) for (const t of L) { const dx = t.x - p.x, dz = t.y - p.z; t.d = Math.sqrt(dx * dx + dz * dz + (t.z + 3 - p.y) ** 2); if (t.d < 440) { pool.push(t); if (t.d < Rm[1] + 3) { t.f = dx * dir.x + dz * dir.z; near.push(t); } } }
    near.sort((a, q) => a.d - q.d);
    const put = (S, n, t, cap) => { if (n >= cap) return n; const o = S[t.s]; o.m.instanceMatrix.array.set(t.m, n * 16); o.e.array[n * 2] = t.ex; o.e.array[n * 2 + 1] = t.ey; o.t.array.set(t.c, n * 4); return n + 1; };
    for (const t of near) { if (t.d < Rn[1] + 3) n0[t.s] = put(sets[0], n0[t.s], t, CAP[0]); if (t.d > Rn[0] - 3) n1[t.s] = put(sets[1], n1[t.s], t, CAP[1]); }
    sets.forEach((S, l) => S.forEach((o, i) => { const n = (l ? n1 : n0)[i]; o.m.count = n; o.m.visible = n > 0; if (n) for (const [a, k] of [[o.m.instanceMatrix, 16], [o.e, 2], [o.t, 4]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * k); a.needsUpdate = true; } }));
    pool.sort((a, q) => q.d - a.d); let n = 0, k = 0; const F = farM.at.map(a => a.array), C = cast.at.map(a => a.array);
    const row = (T, i, t) => { i *= 4; T[0][i] = t.x; T[0][i + 1] = t.z; T[0][i + 2] = t.y; T[0][i + 3] = t.sc; T[1][i] = t.yaw; T[1][i + 1] = t.s; T[1][i + 2] = t.w; T[1][i + 3] = t.h * 1.01; T[2][i] = t.c[0]; T[2][i + 1] = t.c[1]; T[2][i + 2] = t.c[2]; T[2][i + 3] = 1; };
    for (let i = Math.max(0, pool.length - FAR); i < pool.length; i++) { const t = pool[i]; if (t.d < Rm[0] - 3) break; row(F, n++, t); }
    for (let i = pool.length - 1; i >= 0 && k < 1500; i--) { const t = pool[i]; if (Math.abs(t.x - b.x) < 260 && Math.abs(t.y + b.y) < 260) row(C, k++, t); }
    for (const [o, c] of [[farM, n], [cast, k]]) { o.g.instanceCount = c; o.m.visible = c > 0; for (const a of o.at) { a.clearUpdateRanges(); a.addUpdateRange(0, c * 4); a.needsUpdate = true; } }
    dirty = false;
  }
  return {
    name: 'nature',
    async loadCell(cx, cy, lod) {
      const d = await data(cx, cy); if (!d) return null; const k = cellKey(cx, cy); if (!cells.has(k)) { cells.set(k, mk(d, cx, cy)); dirty = true; }
      return garden && (d.f.length || d.s.length) ? garden.build(`../data/nature/${k}.json.gz`, cx, cy, lod) : null;
    },
    update(dt, time) {
      const e = ctx.state.env; N.uTime.value = time; N.uWet.value = e.wet; N.uSun.value.copy(e.sunDir); const w = e.weather === 'rain' ? 1.5 : e.weather === 'fog' ? .25 : e.weather === 'drizzle' ? .8 : .7; N.uWind.value.z += (w - N.uWind.value.z) * Math.min(1, dt);
      for (const k of cells.keys()) if (!ctx.stream.cells.has(k)) { cells.delete(k); dirty = true; }
      ranges(); const c = ctx.camera.matrixWorld.elements; if (dirty || (c[12] - at.x) ** 2 + (c[14] - at.z) ** 2 > 4) deal(); if (garden) garden.update(dt, time);
    },
    trees: cells, species: sp, sets, farM,
  };
}

// Trees, hedges, garden walls, shrubs, litter. Trees are kept as plain records per cell and dealt out to three levels of detail around the camera; everything else is built per cell in nature_garden.js.
import * as THREE from 'three';
import { gz, once } from '../core/data.js';
import { tex } from '../core/assets.js';
import { free, letGoOf } from '../core/letgo.js';
import { swapIn } from '../core/later.js';
import { cellKey, CELL, rng } from '../core/geo.js';
import { decodeTrees } from './nature_trees.js';
import { SUMMER } from './season.js';
import { create as createGarden } from './nature_garden.js';
import { create as createSolid } from './nature_solid.js';
import { N, RANGE, treeMaterial, treeDepth, farMaterial, farCore, farDepth } from './nature_mat.js';
const CAP = [40, 90], FAR = 5200, A = 'assets/nature/';
/* leaf colour of single trees, from dull straw to olive and brown: hue and saturation measured on crowns in photographs of 2 to 13 November (Hampton Hill, Hampton Court, Richmond). EVER: leaves that stay green. NEEDLE: conifers and cedars, darker and greyer (belt at R68 12,860 to 13,700) */
const HUE = SUMMER ? [[.70, .56, .60], [.60, .54, .60], [.68, .58, .52], [.80, .60, .54]] : [[.98, .80, 1.45], [.78, .72, 1.15], [1.1, .80, 1.35], [.62, .60, .92], [1.2, .92, 1.75], [.86, .82, 1.2], [.96, .66, .95]], GREEN = [.94, .94, .84], EVER = [[1.15, .86, 1.05], [.98, .78, .92], [1.3, .84, 1.]], NEEDLE = [[.80, .65, .80], [.70, .59, .72], [.77, .60, .82]], SX = SUMMER ? '_summer.webp' : '.webp';
export async function create(ctx) {
  const root = new THREE.Group(); root.name = 'nature'; ctx.scene.add(root); root.matrixAutoUpdate = false;
  const [cards, bark, barkN, far, farN, bin, index] = await Promise.all([tex(A + 'cards' + SX, { repeat: false }), tex(A + 'bark.webp'), tex(A + 'bark_n.webp', { srgb: false }), tex(A + 'far' + SX, { repeat: false, aniso: 1 }), tex(A + 'far_n' + SX, { srgb: false, repeat: false, aniso: 1 }), gz(A + 'trees.bin.gz'), fetch('data/nature/index.json').then(r => r.json())]);
  Object.assign(N.cards, { value: cards }); N.bark.value = bark; N.barkN.value = barkN; N.far.value = far; N.farN.value = farN; for (const t of [barkN, farN]) if (!t.isCompressedTexture) t.format = THREE.RGFormat;      // two channels, half the memory; the shader works out the third
  bark.anisotropy = barkN.anisotropy = 6;
  const have = new Set(index), sp = decodeTrees(bin), cells = new Map();
  let tier = -1, dirty = true;
  /* ---- mesh levels */
  const mat = treeMaterial(), depth = treeDepth(), sets = [];
  for (const s of sp) s.lods.forEach((g, lod) => {
    const n = CAP[lod], m = new THREE.InstancedMesh(g, mat, n); m.name = 'tree ' + s.name + lod; m.frustumCulled = false; m.count = 0; m.visible = false; m.castShadow = m.receiveShadow = true; m.customDepthMaterial = depth; m.matrixAutoUpdate = false;
    const e = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3), t = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); for (const a of [m.instanceMatrix, e, t]) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iE', e); g.setAttribute('iT', t); letGoOf(g, 'position', 'aux'); root.add(m); (sets[lod] ||= []).push({ m, e, t });
  });
  if (!sp.some(s => s.lods[0].userData.later)) free(new Uint8Array(bin)); else ctx.later('trees', async () => { const pack = await gz(A + 'trees_near.bin.gz'), more = decodeTrees(bin, pack); free(new Uint8Array(pack), new Uint8Array(bin)); await swapIn(ctx, more.map((s, i) => ({ busy: () => sets[0][i].m.count > 0, put() { const m = sets[0][i].m, o = m.geometry, g = s.lods[0]; g.setAttribute('iE', o.attributes.iE); g.setAttribute('iT', o.attributes.iT); g.userData.shared = true; letGoOf(g); for (const k of ['iE', 'iT']) o.deleteAttribute(k); o.dispose(); m.geometry = sp[i].lods[0] = g; dirty = true; } }))); });
  /* ---- far cards, and the same trees again as casters for the wide shadow cascade (layer 3) */
  const card = (mat, cap) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const at = ['iA', 'iB', 'iT'].map(k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }); g.instanceCount = 0; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.matrixAutoUpdate = false; root.add(m); return { m, g, at }; };
  const farM = card(farMaterial(), FAR); farM.m.receiveShadow = true; farM.m.renderOrder = -5; farM.m.name = 'trees far'; const core = new THREE.Mesh(farM.g, farCore()); core.name = 'trees far core'; core.frustumCulled = false; core.matrixAutoUpdate = false; core.renderOrder = 5; core.visible = false; root.add(core);
  const cast = card(new THREE.MeshBasicMaterial(), 1500); cast.m.castShadow = true; cast.m.customDepthMaterial = farDepth(); cast.m.layers.set(3); cast.m.name = 'trees far shadow';
  /* ---- records */
  /* early November street by street: photographs of 5, 7 and 15 November show planes mostly olive green yet, some half turned, few all yellow; limes further on, oaks olive to rust. By number of the species, one entry a tree */
  const TURN = SUMMER ? {} : { 0: [[.68, .77, 1.35], [.60, .70, 1.3], [.74, .80, 1.4], [.64, .69, 1.25], [.70, .82, 1.3], [.76, .79, 1.3], [.84, .83, 1.35], [.74, .74, 1.25], [1.03, .82, 1.4], [.98, .76, 1.3]], 2: [[.70, .79, 1.2], [.76, .82, 1.3], [.88, .82, 1.3], [.96, .84, 1.35], [.82, .75, 1.2], [1.1, .86, 1.4], [1.18, .92, 1.6], [.98, .80, 1.45]], 6: [[.68, .88, 1.1], [.62, .80, 1.], [.74, .88, 1.15], [.86, .86, 1.1], [.78, .74, 1.], [.92, .82, 1.2], [.98, .72, 1.], [1.1, .80, 1.1]] };
  const PLUM = [.5, .19, 1.2];      // the purple-leaved plums on the central strip at Kew
  const mk = (d, cx, cy) => d.t.map(t => { const x = cx * CELL + t[0] / 10, y = cy * CELL + t[1] / 10, S = sp[t[2]], r = rng(t[4] * 7919 + t[0] * 31 + t[1]), sc = t[3] / 100, b = t[5] / 256 * Math.PI * 2, k = t[5] >= 0 ? t[6] / 10 : 0, ever = t[2] === 10 || t[2] === 11 || t[2] === 14, C = ever && !SUMMER ? t[2] === 11 ? EVER : NEEDLE : TURN[t[2] === 1 ? 0 : t[2]] || HUE, u = C[r() * C.length | 0], h = t[8] ? PLUM : SUMMER && ever ? GREEN : u, v = .84 + r() * .3, yaw = r() * 6.2832;
    const m = new THREE.Matrix4().makeRotationY(yaw); const W = (t[7] || 100) / 100, wx = sc * (.93 + r() * .14) * W; m.scale(new THREE.Vector3(wx, sc, wx)); const z = ctx.data.height(x, y) - .04; m.setPosition(x, z, -y);
    return { x, z, y: -y, s: t[2], sc, yaw, m: m.elements, ex: Math.cos(b) * k, ey: -Math.sin(b) * k, c: [h[0] * v, h[1] * v, h[2] * v, .85 + r() * .3 + 2 * Math.round(S.w * wx * 4)], w: S.w * W, h: S.h, d: 0, L: -1, P: -1, k: 1, fi: -1, o: false, wo: false }; });
  const data = (cx, cy) => { const k = cellKey(cx, cy); return have.has(k) ? once(`data/nature/${k}.json.gz`) : Promise.resolve(null); };
  const groups = new Map(), solid = createSolid(ctx, groups); let garden = null; try { garden = createGarden(ctx, N); } catch (e) { ctx.warn('garden', e); }
  const at = new THREE.Vector3(1e9, 0, 0), dir = new THREE.Vector3(), was = new THREE.Vector3(), pool = [];
  /* Each tree has a level L (0 detailed mesh, 1 plain mesh, 2 sprite). A change of level dissolves over FADE seconds: P is the old level, k how far along.
     Only the nearest few in view get the good meshes, so a wood costs no more than a street. Trees out of view keep the plain mesh for mirrors and shadows. */
  const FADE = .45, NEAR = [[3, 13, 7, 38e3], [5, 22, 12, 62e3], [8, 38, 18, 125e3]], cost = (l, t) => sets[l][t.s].m.geometry.index.count / 3; let moving = [], meshes = [];
  function pack() {
    const n0 = sets[0].map(() => 0), n1 = sets[1].map(() => 0), put = (l, t, f) => { const N = l ? n1 : n0, n = N[t.s], o = sets[l][t.s]; if (n >= CAP[l]) return; N[t.s]++; o.m.instanceMatrix.array.set(t.m, n * 16); o.e.array[n * 3] = t.ex; o.e.array[n * 3 + 1] = t.ey; o.e.array[n * 3 + 2] = f; o.t.array.set(t.c, n * 4); };
    for (const t of meshes) { if (t.L < 2) put(t.L, t, t.k); if (t.k < 1 && t.P < 2) put(t.P, t, -t.k - .002); }
    sets.forEach((S, l) => S.forEach((o, i) => { const n = (l ? n1 : n0)[i]; o.m.count = n; o.m.visible = n > 0; if (n) for (const [a, k] of [[o.m.instanceMatrix, 16], [o.e, 3], [o.t, 4]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * k); a.needsUpdate = true; } }));
  }
  let reach = 1;                                                                                                         // fx/quality.js draws modelled trees less far on a struggling machine
  const alpha = t => t.L === 2 ? t.k : 1 - t.k;
  function fade(dt) {
    const T = farM.at[2]; let lo = 1e9, hi = -1; for (const t of moving) { t.k = Math.min(1, t.k + dt / FADE); if (t.fi >= 0) { T.array[t.fi * 4 + 3] = alpha(t); lo = Math.min(lo, t.fi); hi = Math.max(hi, t.fi); } }
    pack(); if (hi >= 0) { T.clearUpdateRanges(); T.addUpdateRange(lo * 4, (hi - lo + 1) * 4); T.needsUpdate = true; } moving = moving.filter(t => t.k < 1);
  }
  function deal() {
    const c = ctx.camera, ox = at.x, oz = at.z, p = c.getWorldPosition(at), snap = Math.hypot(p.x - ox, p.z - oz) > 25; c.getWorldDirection(dir); was.copy(dir); const near = [], b = ctx.state.bus, cone = Math.cos(Math.min(1.45, Math.atan(Math.tan(c.fov * .00873) * c.aspect) + .3)), [A, B] = (RANGE[tier] || RANGE[1]).map(v => v * reach), [na, nb, nk, most] = NEAR[tier] || NEAR[1]; pool.length = 0;
    for (const L of cells.values()) for (const t of L) { const dx = t.x - p.x, dz = t.y - p.z; t.d = Math.sqrt(dx * dx + dz * dz + (t.z + 3 - p.y) ** 2); if (t.d > 440) { t.L = -1; continue; } pool.push(t); if (t.d < B + 6) { const f = dx * dir.x + dz * dir.z, g = Math.sqrt(dx * dx + dz * dz), R = t.w * t.sc + 2; t.o = g > R && f < g * cone - R; near.push(t); } else to(t, 2, snap); }
    near.sort((a, q) => a.d - q.d); let i = 0, back = 0, sum = 0;
    for (const t of near) { if (t.o) { to(t, t.d < 36 && back++ < nk ? 1 : 2, snap || t.wo); t.wo = true; if (t.L < 2) sum += cost(1, t); continue; } t.wo = false; const L = t.L, room = sum < most * (L >= 0 && L < 2 ? 1.06 : 1) || t.d < 14; to(t, i < na + (L === 0) && t.d < A + (L === 0) * 3 ? 0 : room && i < nb + (L >= 0 && L < 2) * 3 && t.d < B + (L === 1) * 5 ? 1 : 2, snap); if (t.L < 2) sum += cost(t.L, t); i++; }
    meshes = near.filter(t => t.L < 2 || t.k < 1); pack(); moving = pool.filter(t => t.k < 1);
    pool.sort((a, q) => q.d - a.d); let n = 0, k = 0; const F = farM.at.map(a => a.array), C = cast.at.map(a => a.array);
    const row = (T, i, t, w) => { i *= 4; T[0][i] = t.x; T[0][i + 1] = t.z; T[0][i + 2] = t.y; T[0][i + 3] = t.sc; T[1][i] = t.yaw; T[1][i + 1] = t.s; T[1][i + 2] = t.w; T[1][i + 3] = t.h * 1.01; T[2][i] = t.c[0]; T[2][i + 1] = t.c[1]; T[2][i + 2] = t.c[2]; T[2][i + 3] = w; };
    for (let i = Math.max(0, pool.length - FAR); i < pool.length; i++) { const t = pool[i]; t.fi = -1; if (t.L < 2 && !(t.k < 1 && t.P === 2)) continue; t.fi = n; row(F, n++, t, alpha(t)); }
    for (let i = pool.length - 1; i >= 0 && k < 1500; i--) { const t = pool[i]; if (Math.abs(t.x - b.x) < 260 && Math.abs(t.y + b.y) < 260) row(C, k++, t, 1); }
    for (const [o, c] of [[farM, n], [cast, k]]) { o.g.instanceCount = c; o.m.visible = c > 0; if (o === farM) core.visible = c > 0; for (const a of o.at) { a.clearUpdateRanges(); a.addUpdateRange(0, c * 4); a.needsUpdate = true; } }
    dirty = false;
  }
  const to = (t, L, snap) => { if (t.L === L) { if (snap) t.k = 1; return; } if (snap || t.L < 0) { t.L = t.P = L; t.k = 1; return; } if (t.k < 1 && L === t.P) t.k = 1 - t.k; else t.k = 0; t.P = t.L; t.L = L; };
  return {
    name: 'nature',
    async loadCell(cx, cy, lod) {
      const d = await data(cx, cy); if (!d) return null; const k = cellKey(cx, cy); if (!cells.has(k)) { const l = mk(d, cx, cy); cells.set(k, l); try { solid.load(k, cx, cy, l, d.f, sp); } catch (e) { ctx.warn('nature solid', e); } dirty = true; }
      const g = garden && (d.f.length || d.s.length) ? await garden.build(`../data/nature/${k}.json.gz`, cx, cy, lod) : null; if (g) { groups.set(k, g); solid.built(k); } return g;
    },
    obstaclesNear: (x, y, r, out) => solid.near(x, y, r, out), solid,
    update(dt, time) {
      const e = ctx.state.env; N.uTime.value = time; N.uWet.value = e.wet; N.uSun.value.copy(e.sunDir); const w = e.weather === 'rain' ? 1.5 : e.weather === 'fog' ? .25 : e.weather === 'drizzle' ? .8 : .7; N.uWind.value.z += (w - N.uWind.value.z) * Math.min(1, dt);
      for (const k of cells.keys()) if (!ctx.stream.cells.has(k)) { cells.delete(k); groups.delete(k); solid.drop(k); dirty = true; }
      if (tier !== ctx.quality.tier || reach !== (ctx.quality.reach ?? 1)) { tier = ctx.quality.tier; reach = ctx.quality.reach ?? 1; dirty = true; } const c = ctx.camera.matrixWorld.elements; if (dirty || (c[12] - at.x) ** 2 + (c[14] - at.z) ** 2 > 4 || -c[8] * was.x - c[10] * was.z < .985 * Math.hypot(c[8], c[10]) * Math.hypot(was.x, was.z)) deal(); if (moving.length) fade(dt); if (garden) garden.update(dt, time); solid.update(dt);
    },
    trees: cells, species: sp, sets, farM,
  };
}

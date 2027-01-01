/* Slim stand-ins for what a mirror sees. The heavy meshes (a whole 250 m cell of buildings, the bus's own outside) keep their vertex buffers;
   each stand-in only has its own short index: the 16 m tiles of street inside the mirror's view, and the few bus triangles that face it. */
const TILE = 16, W = 18, N = W * W, HALF = 144, NONE = 65535, SIZE = [.6, .25, .1, 0], C = SIZE.length, CAP = 20000, BUDGET = 1.2;   // ms of sorting per frame
import { free } from '../core/letgo.js';
export function createSlim(ctx) {
  const { THREE, scene } = ctx, src = new Map(), jobs = [], load = {}, own = new Map(), box = new THREE.Box3(), fr = new THREE.Frustum(), M4 = new THREE.Matrix4(), v = new THREE.Vector3();
  const tris = g => (g.index ? g.index.count : g.attributes.position.count) / 3;
  const standIn = (o, index) => { const g = new THREE.BufferGeometry(); for (const k in o.geometry.attributes) g.setAttribute(k, o.geometry.attributes[k]); g.setIndex(index); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); const m = new THREE.Mesh(g, o.material); m.receiveShadow = o.receiveShadow; m.castShadow = false; m.frustumCulled = false; m.renderOrder = o.renderOrder; m.visible = false; m.name = 'mirror stand-in'; m.onBeforeRender = o.onBeforeRender; m.userData.of = o; return m; };
  /* sort a cell mesh's triangles into tiles, and by size inside a tile so that distant tiles can leave out what is under a pixel, a slice per frame; slivers of building trim are dropped, they are far below a pixel */
  function* sort(e) {
    const g = e.geo, P = g.attributes.position.array, I = g.index ? g.index.array : null, n = tris(g), key = new Uint16Array(n), count = new Uint32Array((N + 1) * C + 1), lo = new Float32Array(N + 1).fill(1e9), hi = new Float32Array(N + 1).fill(-1e9), min = e.trim ? .02 * .02 : 0, sz = g.attributes.position.itemSize, nm = g.attributes.position.normalized, get = nm || g.attributes.position.isInterleavedBufferAttribute ? null : P; if (!get) { e.dead = true; return; }
    for (let t = 0; t < n; t++) {
      const a = (I ? I[3 * t] : 3 * t) * sz, b = (I ? I[3 * t + 1] : 3 * t + 1) * sz, c = (I ? I[3 * t + 2] : 3 * t + 2) * sz, ax = P[a], ay = P[a + 1], az = P[a + 2], ux = P[b] - ax, uy = P[b + 1] - ay, uz = P[b + 2] - az, wx = P[c] - ax, wy = P[c + 1] - ay, wz = P[c + 2] - az;
      const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx; if (x * x + y * y + z * z <= min) { key[t] = NONE; continue; }
      const i = Math.floor((ax + (ux + wx) / 3 + HALF) / TILE), j = Math.floor((az + (uz + wz) / 3 + HALF) / TILE), big = Math.max(Math.abs(ux), Math.abs(wx), Math.abs(uz), Math.abs(wz)) > TILE, k = big || i < 0 || j < 0 || i >= W || j >= W ? N : j * W + i;
      const w = Math.sqrt(Math.sqrt(x * x + y * y + z * z)), q = k * C + (w >= SIZE[0] ? 0 : w >= SIZE[1] ? 1 : w >= SIZE[2] ? 2 : 3); key[t] = q; count[q + 1]++; lo[k] = Math.min(lo[k], ay, ay + uy, ay + wy); hi[k] = Math.max(hi[k], ay, ay + uy, ay + wy); if ((t & 1023) === 1023) yield;
    }
    for (let k = 0; k < (N + 1) * C; k++) count[k + 1] += count[k]; const at = count.slice(), out = new (g.attributes.position.count < 65536 ? Uint16Array : Uint32Array)(3 * count[(N + 1) * C]);
    for (let t = 0; t < n; t++) { const k = key[t]; if (k !== NONE) { const q = at[k]++ * 3; out[q] = I ? I[3 * t] : 3 * t; out[q + 1] = I ? I[3 * t + 1] : 3 * t + 1; out[q + 2] = I ? I[3 * t + 2] : 3 * t + 2; } if ((t & 2047) === 2047) yield; }
    free(key); e.start = count; e.index = out; e.lo = lo; e.hi = hi; e.ready = true;
  }
  function drop(e) { version++; kept.clear(); e.dead = true; free(e.index); e.index = null; src.delete(e.geo); const G = e.group; G.of.delete(e); if (G.of.size) return; groups.delete(G.key); for (const s of Object.values(G.side)) { scene.remove(s.m); s.m.geometry.dispose(); } G.side = {}; }
  const groups = new Map(), kept = new Map(), MOVE = 1.5, TURN = .03; let ids = 0, version = 0;   // meshes that are parts of one cell share their vertices: one stand-in draws them all
  function add(o) { const geo = o.geometry; if (!geo.attributes.position) return null; const e = { o, geo, trim: /^buildings/.test(o.parent?.name || ''), id: ++ids, seen: 0 }; { const key = geo.attributes.position; let G = groups.get(key); if (!G) groups.set(key, G = { key, of: new Set(), side: {} }); G.of.add(e); e.group = G; } src.set(geo, e); const f = () => { geo.removeEventListener('dispose', f); drop(e); }; geo.addEventListener('dispose', f); e.job = sort(e); jobs.push(e); return e; }
  return {
    get pending() { return jobs.length; },
    /* register the static meshes of cells near the bus and do a little sorting */
    work(b, all, budget = BUDGET) {
      for (const c of ctx.stream?.cells?.values() || []) { const dx = Math.max(0, Math.abs(b.x - (c.cx + .5) * 250) - 125), dy = Math.max(0, Math.abs(b.y - (c.cy + .5) * 250) - 125); if (dx * dx + dy * dy > 110 * 110) continue; for (const [p, e] of c.parts) if (e.obj && /buildings|ground/.test(p.name)) e.obj.traverse(o => { if (o.isMesh && (o.layers.mask & 1) && !o.isInstancedMesh && !o.isBatchedMesh && !src.has(o.geometry)) add(o); }); }
      const t0 = performance.now(); while (jobs.length && (all || performance.now() - t0 < budget)) { const e = jobs[0]; if (e.dead || e.job.next().done) { e.job = null; jobs.shift(); version++; } }
    },
    /* before a view: go coarser when the last one was over the cap, finer again when there is plenty of room */
    begin(id) { const L = load[id] ||= { k: 1.5, n: 0 }; if (L.fresh === false) { L.n = 0; return; } /* nothing chosen anew since: the count says nothing new */ L.fresh = false; if (L.n > CAP) L.k = Math.min(12, L.k * 1.25); else if (L.n < CAP * .5 && L.k > 1) L.k = Math.max(1, L.k / 1.25); L.n = 0; }, load,
    /* put the stand-ins for this view in place of cell object `obj`; returns false if the original is to be drawn as it is */
    cell(id, obj, cam, b, show, hide) {
      /* the tiles are chosen with room to spare, so the choice holds until the bus has moved or turned a little */
      const L0 = load[id], key = id + obj.uuid; let R = kept.get(key);
      if (R && R.obj === obj && R.version === version && R.k === L0.k && Math.abs(b.x - R.x) + Math.abs(b.y - R.y) < MOVE && Math.abs(b.h - R.h) < TURN && ++R.age < 40) { let ok = true; for (const o of R.from) if (!o.visible) ok = false; if (ok) { for (const o of R.from) hide(o); for (const G of R.on) { const s = G.side[id]; s.m.material = G.o.material; show(s.m); } L0.n += R.n; return; } }
      if (!R) { if (kept.size > 60) kept.clear(); kept.set(key, R = { from: [], on: [] }); } R.obj = obj; R.version = version; R.k = L0.k; L0.fresh = true; R.x = b.x; R.y = b.y; R.h = b.h; R.age = 0; R.from.length = R.on.length = 0; const n0 = L0.n;
      fr.setFromProjectionMatrix(M4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const act = new Set();
      obj.traverse(o => {
        if (!o.isMesh || !o.visible || !(o.layers.mask & 1)) return;   // shadow-only tiles live on their own layer
        const e = src.get(o.geometry); if (!e || e.dead || !e.ready) return; hide(o); R.from.push(o); e.o = o;   // until it is sorted the real mesh is drawn, never a hole
        const px = o.matrixWorld.elements[12], py = o.matrixWorld.elements[13], pz = o.matrixWorld.elements[14], bx = b.x - px + HALF, bz = -b.y - pz + HALF, r = cam.far + TILE, i0 = Math.max(0, Math.floor((bx - r) / TILE)), i1 = Math.min(W - 1, Math.floor((bx + r) / TILE)), j0 = Math.max(0, Math.floor((bz - r) / TILE)), j1 = Math.min(W - 1, Math.floor((bz + r) / TILE)), S = e.start, list = []; let n = 0, h = 7;
        const L = load[id], use = (k, d) => { d *= L.k; const q = d > 50 ? 1 : d > 25 ? 2 : d > 11 ? 3 : 4, a = S[k * C], z = S[k * C + q]; if (z > a) { list.push(a, z); n += z - a; h = Math.imul(h ^ (k * C + q), 16777619); } };
        if (e.hi[N] >= e.lo[N]) use(N, 0); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * W + i; if (S[(k + 1) * C] === S[k * C]) continue; box.min.set(px + i * TILE - HALF - 3, py + e.lo[k] - 1, pz + j * TILE - HALF - 3); box.max.set(px + (i + 1) * TILE - HALF + 3, py + e.hi[k] + 1, pz + (j + 1) * TILE - HALF + 3); if (fr.intersectsBox(box)) use(k, box.distanceToPoint(v.setFromMatrixPosition(cam.matrixWorld))); }
        if (!n) return; L.n += n; const G = e.group; if (!act.has(G)) { act.add(G); G.runs = []; G.n = 0; G.h = 7; G.o = o; } G.runs.push(e, list); G.n += n; G.h = Math.imul(G.h ^ h ^ e.id, 16777619);
      });
      for (const G of act) {
        const { o, n, h } = G; let s = G.side[id];
        if (!s || s.cap < 3 * n) { const cap = Math.ceil(3 * n * 1.5), at = new THREE.BufferAttribute(new Uint32Array(cap), 1).setUsage(THREE.DynamicDrawUsage); if (s) { s.m.geometry.setIndex(at); s.cap = cap; s.h = null; } else { s = G.side[id] = { m: standIn(o, at), cap, h: null }; s.m.matrixAutoUpdate = false; scene.add(s.m); } }
        if (s.h !== h || s.n !== n) { const A = s.m.geometry.index; let q = 0; for (let r = 0; r < G.runs.length; r += 2) { const I = G.runs[r].index, list = G.runs[r + 1]; for (let i = 0; i < list.length; i += 2) { A.array.set(I.subarray(3 * list[i], 3 * list[i + 1]), q); q += 3 * (list[i + 1] - list[i]); } } A.clearUpdateRanges(); A.addUpdateRange(0, q); A.needsUpdate = true; s.m.geometry.setDrawRange(0, q); s.h = h; s.n = n; }
        s.m.material = o.material; s.m.matrix.copy(o.matrixWorld); s.m.matrixWorld.copy(o.matrixWorld); show(s.m); G.runs = null; R.on.push(G);
      }
      R.n = L0.n - n0;
    },
    /* the bus does not move in its own mirrors: keep only the triangles that face this one and are big enough to see */
    bus(id, root, cam, px, show, hide) {
      const list = []; root.traverseVisible(o => { if (o.isMesh && (o.layers.mask & 1) && !o.isInstancedMesh && !o.isBatchedMesh && !o.isSkinnedMesh && !o.userData.of && tris(o.geometry) > 600) list.push(o); });
      for (const o of list) {
        const key = id + o.uuid + o.geometry.uuid; let s = own.get(key);
        if (!s) {
          const g = o.geometry, P = g.attributes.position, I = g.index, n = tris(g), one = o.material.side === THREE.FrontSide, keep = [], V = new Float32Array(P.count * 3); M4.multiplyMatrices(cam.matrixWorldInverse, o.matrixWorld); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M4); V[3 * i] = v.x; V[3 * i + 1] = v.y; V[3 * i + 2] = v.z; }
          const ty = Math.tan(cam.fov * Math.PI / 360) * 1.06, tx = ty * cam.aspect * 1.06, f = px / 2 / Math.tan(cam.fov * Math.PI / 360);
          for (let t = 0; t < n; t++) {
            const ia = I ? I.getX(3 * t) : 3 * t, ib = I ? I.getX(3 * t + 1) : 3 * t + 1, ic = I ? I.getX(3 * t + 2) : 3 * t + 2, a = 3 * ia, b = 3 * ib, c = 3 * ic, za = -V[a + 2], zb = -V[b + 2], zc = -V[c + 2], near = Math.min(za, zb, zc), far = Math.max(za, zb, zc); if (far < cam.near) continue;
            const out = (k, w) => { let p = true, m = true; for (const [i, z] of [[a, za], [b, zb], [c, zc]]) { if (V[i + k] < z * w) p = false; if (V[i + k] > -z * w) m = false; } return p || m; }; if (out(0, tx) || out(1, ty)) continue;
            const ux = V[b] - V[a], uy = V[b + 1] - V[a + 1], uz = V[b + 2] - V[a + 2], wx = V[c] - V[a], wy = V[c + 1] - V[a + 1], wz = V[c + 2] - V[a + 2], nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, d = -(nx * V[a] + ny * V[a + 1] + nz * V[a + 2]); if (one && d < 0) continue;
            const z = Math.max(near, .3), long = Math.max(ux * ux + uy * uy + uz * uz, wx * wx + wy * wy + wz * wz, (ux - wx) ** 2 + (uy - wy) ** 2 + (uz - wz) ** 2); if (long * f * f < .5 * z * z) continue; keep.push(ia, ib, ic);
          }
          s = standIn(o, new THREE.BufferAttribute(new Uint32Array(keep), 1)); s.position.copy(o.position); s.quaternion.copy(o.quaternion); s.scale.copy(o.scale); s.userData.n = keep.length / 3; o.parent.add(s); own.set(key, s);
          o.geometry.addEventListener('dispose', () => { own.delete(key); s.removeFromParent(); });
        }
        hide(o); if (s.userData.n) { s.material = o.material; s.matrixWorld.copy(o.matrixWorld); show(s); }
      }
    },
    fresh() { kept.clear(); },   // for tests: choose again
    forget(id) { for (const [k, s] of own) if (k.startsWith(id)) { s.removeFromParent(); own.delete(k); } },
  };
}

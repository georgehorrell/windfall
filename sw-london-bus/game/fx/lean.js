/* Less script per frame. (1) three re-sends the draw list of every BatchedMesh each time it is drawn, changed or not: here each camera keeps its own list and it is sent only when it differs.
  
   (2) prime(object): puts a new cell's buffers on the graphics card a piece per frame, before the cell is shown. */
import * as THREE from 'three';
const B = THREE.BatchedMesh.prototype, old = B._updateDrawParameters;
if (old && !B.fxLean) { B.fxLean = true;
  B._updateDrawParameters = function (camera, ...a) {
    if (!this._visibilityChanged && !this.perObjectFrustumCulled && !this.sortObjects || a[2] && a[2] !== 'multiDraw' || a[3]) return old.call(this, camera, ...a);
    if (this.perObjectFrustumCulled || this.sortObjects) {                                                                // the list depends on who looks: one texture per camera
      if (this._indirectTexture !== this._fxCur) { if (this._fxLists) for (const t of this._fxLists.values()) if (t !== this._indirectTexture) t.dispose(); this._fxOwn = this._fxCur = this._indirectTexture; this._fxLists = new Map([[camera, this._fxOwn]]); }   // new, or made larger since
      let t = this._fxLists.get(camera); if (!t) { if (this._fxLists.size > 7) return old.call(this, camera, ...a); const o = this._fxOwn, d = new Uint32Array(o.image.data.length); t = new THREE.DataTexture(d, o.image.width, o.image.height, o.format, o.type); t.needsUpdate = true; this._fxLists.set(camera, t); }
      this._indirectTexture = this._fxCur = t;
    }
    const t = this._indirectTexture, v = t.version, r = old.call(this, camera, ...a); if (t.version === v) return r;
    const D = t.image.data, n = this._multiDrawCount; let s = t.fxSent; if (s && s.n >= n) { let i = 0; while (i < n && s.d[i] === D[i]) i++; if (i === n) { t.version = v; return r; } }
    if (!s || s.d.length < D.length) s = t.fxSent = { d: new Uint32Array(D.length), n: 0 }; s.d.set(D.subarray(0, n)); s.n = n; return r;
  };
  const dispose = B.dispose; B.dispose = function () { if (this._fxLists) for (const t of this._fxLists.values()) if (t !== this._indirectTexture) t.dispose(); this._fxLists = this._fxCur = null; return dispose.call(this); };
}
/* (3) one material on both a BatchedMesh and a plain mesh makes three work out its shader again at every switch. The batched one gets a twin: the same object underneath, live in every setting, but with its own identity. */
const plain = new WeakSet(), twins = new WeakMap(), isTwin = new WeakSet(); let nextId = 1e9;
export function untangle(m) {
  const M = m.material; if (!M || Array.isArray(M) || isTwin.has(M)) return; if (!m.isBatchedMesh) { if (!m.isInstancedMesh) plain.add(M); return; } if (!plain.has(M)) return;
  let t = twins.get(M); if (!t) { t = Object.create(M, { id: { value: nextId++ } }); isTwin.add(t); twins.set(M, t); } m.material = t;
}
/* (4) three draws every shadow with one depth material and works out its shader again whenever a batched, an instanced and a plain mesh follow each other: one each. */
const depthOf = {};
const depth = m => { const k = m.isBatchedMesh ? 'B' : m.isInstancedMesh ? m.instanceColor ? 'Ic' : 'I' : '', M = m.material; if (!k || !m.castShadow || m.customDepthMaterial || Array.isArray(M) || !M || M.alphaTest > 0 || M.alphaMap || M.displacementMap || M.clippingPlanes) return; m.customDepthMaterial = depthOf[k] ||= new THREE.MeshDepthMaterial({ name: 'shadow ' + k }); };
/* what every mesh needs before it is first drawn */
export function tidy(m) { const M = m.material; if (!M) return; untangle(m); depth(m); for (const x of Array.isArray(M) ? M : [M]) if (x.transparent && x.side === THREE.DoubleSide) x.forceSinglePass = true; }
export function createPrimer(ctx, budget = 700e3) {
  const r = ctx.renderer, queue = [], done = new WeakSet(), rt = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }), mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ fog: false, depthTest: false })), cam = new THREE.Camera(); mesh.frustumCulled = false;
  const size = g => { let n = g.index ? g.index.array.byteLength : 0; for (const k in g.attributes) { const a = g.attributes[k], d = a.isInterleavedBufferAttribute ? a.data : a; if (!done.has(d)) { done.add(d); n += d.array.byteLength; } } return n; };
  /* asks for the shaders of everything under o that has not been seen yet, without waiting; returns the materials still being built */
  const seen = new WeakSet(), like = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });      // stands in for the main picture before the first one is drawn: the shaders come out the same
  ctx.compile = o => { const T = ctx.mods.light?.post?.main || like, now = []; o.traverse(m => { if (!m.isMesh && !m.isLine && !m.isPoints) return; tidy(m); if (!seen.has(m)) { seen.add(m); now.push(m); } }); if (!T || !now.length) return []; const t = r.getRenderTarget(), tm = r.toneMapping, out = []; r.setRenderTarget(T); r.toneMapping = THREE.NoToneMapping;
    const fresh = now.filter(m => { const M = m.material; return M && !Array.isArray(M) && !r.properties.get(M).currentProgram; }); for (const m of fresh) if (!r.properties.get(m.material).currentProgram) try { r.compile(m, ctx.camera, ctx.scene); out.push(m.material); } catch (e) { ctx.warn('compile', e); } r.setRenderTarget(t); r.toneMapping = tm; return out; };
  const built = async (l, most = 1500) => { const t0 = performance.now(); while (l.length && performance.now() - t0 < most) { l = l.filter(M => { const p = r.properties.get(M).currentProgram; return p && !p.isReady(); }); if (l.length) await new Promise(ok => setTimeout(ok, 15)); } };
  /* resolves when the object may be shown; at once unless the bus is being driven */
  ctx.prime = async o => { if (ctx.phase !== 'drive' || ctx.q.has('shot') || !o) return; const all = [], l = [], t0 = performance.now(); o.traverse(m => { if (m.isMesh || m.isLine || m.isPoints) all.push(m); }); for (const m of all) { const n = seen.has(m) ? [] : ctx.compile(m); if (n.length) { l.push(...n); if (performance.now() - t0 < 1500) await new Promise(ok => setTimeout(ok, 12)); } } await buffers(o); await built(l); };   // one new shader at a time: putting its text together takes several ms too
  /* behind the loading screen: everything in the scene at once */
  /* things that turn up later in a drive (road works, rain on the windscreen, the river's white water): a module gives a function that returns one sample, or prepares something itself.
     Samples are drawn once behind the loading screen and then kept, out of the scene, because a shader is thrown away with the last material that uses it */
  const plan = [], kept = new THREE.Group(); kept.name = 'rehearsal'; ctx.rehearse = f => plan.push(f);
  ctx.rehearsed = () => { if (kept.parent) kept.parent.remove(kept); };
  ctx.ready = async () => { const l = [], all = []; if (plan.length) { for (const f of plan.splice(0)) try { const o = f(); if (o && o.isObject3D) kept.add(o); } catch (e) { ctx.warn('rehearse', e); } const b = ctx.state.bus; kept.position.set(b.x, b.z - 30, -b.y); ctx.scene.add(kept); const T = r.getRenderTarget(), tm = r.toneMapping; r.setRenderTarget(rt); r.toneMapping = THREE.NoToneMapping; r.compile(mesh, cam); r.setRenderTarget(T); r.toneMapping = tm; }
     ctx.scene.traverse(m => { if (m.isMesh || m.isLine || m.isPoints) all.push(m); }); let t = performance.now(); for (const m of all) { l.push(...ctx.compile(m)); if (performance.now() - t > 40) { await new Promise(ok => setTimeout(ok, 0)); t = performance.now(); } } await built(l, 5000); };
  const buffers = o => { const gs = []; o.traverse(m => { const g = m.geometry; if (g && g.attributes.position && !done.has(g) && !m.isBatchedMesh) { done.add(g); gs.push(g); } }); if (!gs.length) return; return new Promise(ok => { const job = { gs, ok }; queue.push(job); setTimeout(() => { job.gs.length = 0; ok(); }, 1500); }); };   // never hold a cell back for long
  return function work() {
    if (!queue.length) return; let bytes = 0; const t = r.getRenderTarget(), au = r.shadowMap.autoUpdate, ac = r.autoClear; r.shadowMap.autoUpdate = false; r.autoClear = false; r.setRenderTarget(rt);
    while (queue.length && bytes < budget) { const j = queue[0], g = j.gs.shift(); if (!g) { queue.shift(); j.ok(); continue; } bytes += size(g); const s = g.drawRange.start, c = g.drawRange.count, i = g.instanceCount; g.setDrawRange(0, 0); mesh.geometry = g; try { r.render(mesh, cam); } catch (e) { ctx.warn('prime', e); } g.setDrawRange(s, c); if (i !== undefined) g.instanceCount = i; }
    r.setRenderTarget(t); r.shadowMap.autoUpdate = au; r.autoClear = ac;
  };
}

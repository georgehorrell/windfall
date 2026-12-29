// Figures: one BatchedMesh for every person, animal and hand prop. Each instance has a row in a float texture holding its posed bones (3x4 rows) and its colours,
// so a crowd is one draw call. Poses are blended on the CPU from motion-capture clips, then reach-to-target limbs are solved, so hands meet the card reader, poles and wheel.
import * as THREE from 'three';
import { gz } from '../core/data.js';
import { tex } from '../core/assets.js';
import { clamp } from '../core/geo.js';
export const NB = 28, PEL = 0, SP1 = 1, SP2 = 2, SP3 = 3, NECK = 4, HEAD = 5, ARM = [6, 13], LEG = [20, 24];     // arm: clavicle, upper, lower, hand, fingers, finger tips, thumb. [left, right]
const COLS = 8, W = NB * 3 + COLS, DEG = Math.PI / 180;
export const PAR = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 9, 10, 9, 3, 13, 14, 15, 16, 17, 16, 0, 20, 21, 22, 0, 24, 25, 26];

/* ---- small vector maths on flat arrays */
const qm = (o, a, ai, b, bi, oi = 0) => { const ax = a[ai], ay = a[ai + 1], az = a[ai + 2], aw = a[ai + 3], bx = b[bi], by = b[bi + 1], bz = b[bi + 2], bw = b[bi + 3]; o[oi] = aw * bx + ax * bw + ay * bz - az * by; o[oi + 1] = aw * by - ax * bz + ay * bw + az * bx; o[oi + 2] = aw * bz + ax * by - ay * bx + az * bw; o[oi + 3] = aw * bw - ax * bx - ay * by - az * bz; };
const axis = (o, x, y, z, a) => { const s = Math.sin(a / 2); o[0] = x * s; o[1] = y * s; o[2] = z * s; o[3] = Math.cos(a / 2); return o; };
const t4 = new Float64Array(4), u4 = new Float64Array(4), V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const va = V(), vb = V(), vc = V(), vd = V(), ve = V(), vf = V(), vg = V(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), qa = Q(), qb = Q(), qc = Q();
const basisQ = (o, d, n) => { vf.copy(d).normalize(); vg.copy(n).addScaledVector(vf, -n.dot(vf)).normalize(); ve.crossVectors(vf, vg); m1.makeBasis(vf, vg, ve); return o.setFromRotationMatrix(m1); };

const PARS = /* glsl */`
attribute vec4 aSi; attribute vec4 aSw; attribute vec4 aMisc; uniform highp sampler2D uBones; varying vec4 vTint; varying vec3 vSurf; varying float vSlot;
mat4 figure(int row){ mat4 m = mat4(0.); for(int k = 0; k < 4; k++){ float w = aSw[k]; if(w > 0.){ int b = int(aSi[k] + .5) * 3; m[0] += w * texelFetch(uBones, ivec2(b, row), 0); m[1] += w * texelFetch(uBones, ivec2(b + 1, row), 0); m[2] += w * texelFetch(uBones, ivec2(b + 2, row), 0); } } return m; }
`;
export class Rig {
  constructor(ctx, max = 150) { this.ctx = ctx; this.max = max; this.variants = {}; this.names = []; this.clips = {}; this.free = []; this.origin = V(); this.stat = { near: 0, mid: 0, far: 0, tris: 0 }; }
  async load(extra = []) {
    const [buf, map, nrm] = await Promise.all([gz('assets/people/people.bin.gz'), tex('assets/people/atlas.webp', { repeat: false }), tex('assets/people/normal.webp', { srgb: false, repeat: false })]);
    const n = new DataView(buf).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), o0 = 4 + n, raw = new Uint8Array(buf), arr = (T, o, c, w = 1, delta = true) => {         // undo the packing in tools/people_model.py write(): columns apart, differences, low and high bytes apart
      const out = new T(c), k = T.BYTES_PER_ELEMENT, m = c / w; o += o0; for (let j = 0, q = 0; j < w; j++) { let v = 0; for (let i = 0; i < m; i++, q++) { const x = k > 1 ? raw[o + q] | raw[o + c + q] << 8 : raw[o + q]; v = delta ? v + x : x; out[i * w + j] = v; } } return out;
    };
    let nv = 0, ni = 0; const geos = [];
    for (const v of H.variants) {
      const J = new Float32Array(v.J.flat()), e = this.variants[v.name] = { ...v, meta: v, J, lod: [], id: this.names.length }; this.names.push(v.name);
      for (const l of v.lod) {
        const g = new THREE.BufferGeometry(), p = arr(Int16Array, l.p, l.nv * 3, 3), P = new Float32Array(p.length), N = arr(Int8Array, l.n, l.nv * 4, 4), ao = arr(Uint8Array, l.ao, l.nv), M = new Uint8Array(l.nv * 4); let lo = 9;
        for (let i = 0; i < p.length; i++) P[i] = p[i] * 4 / 32767; for (let i = 0; i < l.nv; i++) { M[4 * i] = Math.round(N[4 * i + 3] / 127 * 8) * 16; M[4 * i + 1] = ao[i]; lo = Math.min(lo, P[3 * i + 1]); }
        g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(arr(Uint16Array, l.uv, l.nv * 2, 2), 2, true));
        g.setAttribute('aSi', new THREE.BufferAttribute(arr(Uint8Array, l.si, l.nv * 4, 4, false), 4)); g.setAttribute('aSw', new THREE.BufferAttribute(arr(Uint8Array, l.sw, l.nv * 4, 4, false), 4, true)); g.setAttribute('aMisc', new THREE.BufferAttribute(M, 4, true)); g.setIndex(new THREE.BufferAttribute(arr(Uint16Array, l.ix, l.ni, 3), 1));
        nv += l.nv; ni += l.ni; geos.push([e, g, l.ni / 3]); if (!e.lod.length && e.sole === undefined) e.sole = v.prop || v.animal ? 0 : Math.max(-.05, Math.min(0, lo));
      }
      this.prep(e);
    }
    for (const c of H.clips) this.clips[c.name] = { ...c, q: arr(Int16Array, c.q, c.n * NB * 4, NB * 4), r: Float32Array.from(arr(Int16Array, c.r, c.n * 3, 3), v => v / 20000) };
    for (const f of extra) for (const x of f(this)) { this.variants[x.name] = x.v; x.v.id = this.names.length; this.names.push(x.name); for (const g of x.geos) { nv += g.attributes.position.count; ni += g.index.count; geos.push([x.v, g, g.index.count / 3]); } }
    const D = this.data = new Float32Array(W * this.max * 4), T = this.tex = new THREE.DataTexture(D, W, this.max, THREE.RGBAFormat, THREE.FloatType); T.needsUpdate = true;
    const mat = this.mat = new THREE.MeshStandardMaterial({ map, normalMap: nrm, normalScale: new THREE.Vector2(1, 1), roughness: 1, metalness: 0, side: THREE.DoubleSide, alphaTest: .5 });
    const U = this.U = { uBones: { value: T } };
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + PARS)
        .replace('#include <beginnormal_vertex>', /* glsl */`int figRow = int(getIndirectIndex(gl_DrawID) + .5); mat4 fig = figure(figRow); vec3 objectNormal = normalize(vec3(dot(fig[0].xyz, normal), dot(fig[1].xyz, normal), dot(fig[2].xyz, normal)));
          int slot = int(aMisc.x * 255. / 16. + .5); vTint = texelFetch(uBones, ivec2(${NB * 3} + slot, figRow), 0); if(slot == 0) vTint.rgb = vec3(1.); vTint.a = texelFetch(uBones, ivec2(${NB * 3}, figRow), 0).a; vSlot = float(slot); vSurf = vec3(aMisc.y, texelFetch(uBones, ivec2(${NB * 3}, figRow), 0).xy);`)
        .replace('#include <begin_vertex>', 'vec4 fp = vec4(position, 1.); vec3 transformed = vec3(dot(fig[0], fp), dot(fig[1], fp), dot(fig[2], fp));');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vTint; varying vec3 vSurf; varying float vSlot;')
        .replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
          if(vTint.a < .99 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) > vTint.a) discard;
          diffuseColor.rgb *= vTint.rgb; float isSkin = step(abs(vSlot - 1.), .5), isHair = step(abs(vSlot - 2.), .5), isShoe = step(6.5, vSlot);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = isSkin > .5 ? .52 : isHair > .5 ? .55 : isShoe > .5 ? .42 : .88;')
        .replace('#include <aomap_fragment>', /* glsl */`float fao = mix(.25, 1., vSurf.x); reflectedLight.indirectDiffuse *= fao; reflectedLight.indirectSpecular *= fao * fao * (isSkin > .5 ? .7 : .5); reflectedLight.directDiffuse *= mix(.45, 1., smoothstep(0., .6, vSurf.x)); reflectedLight.directSpecular *= vSurf.x;
          reflectedLight.indirectDiffuse += isSkin * diffuseColor.rgb * vec3(.10, .028, .014) * dot(reflectedLight.indirectDiffuse, vec3(1.));`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vSurf.z * vec3(.42, .58, .70) * (.25 + diffuseColor.rgb);');
    };
    const depth = new THREE.MeshDepthMaterial({ map, alphaTest: .5, side: THREE.DoubleSide }); if (THREE.RGBADepthPacking) depth.depthPacking = THREE.RGBADepthPacking;
    depth.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + PARS).replace('#include <begin_vertex>', 'mat4 fig = figure(int(getIndirectIndex(gl_DrawID) + .5)); vec4 fp = vec4(position, 1.); vec3 transformed = vec3(dot(fig[0], fp), dot(fig[1], fp), dot(fig[2], fp)); vTint = vec4(1.); vSurf = vec3(1.); vSlot = 0.;'); };
    const B = this.mesh = new THREE.BatchedMesh(this.max, nv, ni, mat); B.customDepthMaterial = depth; B.castShadow = B.receiveShadow = true; B.sortObjects = false; B.frustumCulled = false; B.name = 'people';
    for (const [e, g, t] of geos) { g.computeBoundingSphere(); g.boundingSphere.radius += .35; const id = B.addGeometry(g); B.getBoundingSphereAt(id, new THREE.Sphere()); e.lod.push({ id, tris: t }); g.dispose(); }
    for (let i = 0; i < this.max; i++) { const id = B.addInstance(geos.length ? 0 : 0); B.setVisibleAt(id, false); this.free.push(this.max - 1 - i); }
    // people in the bus hang on its body, so they move with it whatever draws when. Same buffers, own instance list
    const I = this.inside = new THREE.BatchedMesh(this.max, 3, 3, mat); I.geometry.dispose(); I.geometry = B.geometry; I._geometryInfo = B._geometryInfo; I._geometryCount = B._geometryCount; I._geometryInitialized = true; for (let i = 0; i < this.max; i++) I.setVisibleAt(I.addInstance(0), false);
    I.customDepthMaterial = depth; I.receiveShadow = true; I.sortObjects = false; I.frustumCulled = false; I.name = 'passengers';
    this.ctx.scene.add(B); return this;
  }
  /* rest-pose facts the limb solver needs */
  prep(v) {
    const J = v.J, P = i => new THREE.Vector3(J[3 * i], J[3 * i + 1], J[3 * i + 2]); v.leg = P(20).distanceTo(P(21)) + P(21).distanceTo(P(22)); if (v.prop || v.meta.prop || v.meta.animal) return;
    v.limb = [ARM, LEG].map((L, k) => L.map((b, side) => {
      const i = k ? b : b + 1, a = P(i), e = P(i + 1), w = P(i + 2), u = e.clone().sub(a), l = w.clone().sub(e), n = u.clone().cross(l); if (k) n.set(0, 0, -1); n.normalize();
      const o = { i, l1: u.length(), l2: l.length(), n, qu: basisQ(Q(), u, n).conjugate(), ql: basisQ(Q(), l, n).conjugate() };
      if (!k) { const f = P(b + 4).sub(w).normalize(), t = P(b + 6).sub(w), p = f.clone().cross(t).normalize(); if (p.z * (side ? -1 : 1) < 0) p.negate(); o.f = f; o.p = p; o.ax = f.clone().cross(p).normalize(); o.qh = basisQ(Q(), f, p).conjugate(); }
      return o;
    }));
  }
  add(name) {
    const v = this.variants[name]; if (!v || !this.free.length) return null; const row = this.free.pop();
    const f = { v, row, L: new Float32Array(NB * 4), G: new Float32Array(NB * 4), P: new Float32Array(NB * 3), R: V(), col: null, fade: 1, glow: 0, lod: -1, vis: null, age: 0 }; for (let i = 0; i < NB; i++) f.L[4 * i + 3] = 1; this.colour(f, {}); return f;
  }
  remove(f) { if (!f || f.gone) return; f.gone = true; this.hide(f); this.free.push(f.row); }
  /* cols: linear rgb per slot name */
  colour(f, c) { const o = (f.row * W + NB * 3) * 4, S = [null, c.skin || [1, 1, 1], c.hair, c.top, c.bot, c.acc, c.bag, c.shoe], D = this.data; for (let i = 1; i < 8; i++) { const k = S[i] || [.2, .2, .2], g = i === 1 ? 1 : 2.5; for (let j = 0; j < 3; j++) D[o + 4 * i + j] = k[j] * g; D[o + 4 * i + 3] = 1; } this.fx(f); }
  fx(f) { const o = (f.row * W + NB * 3) * 4, D = this.data; D[o] = f.glow; D[o + 1] = f.glow; D[o + 3] = f.fade; }
  sample(f, clip, ph, w) {
    const c = this.clips[clip]; if (!c || w <= 0) return; let t = (ph - Math.floor(ph)) * c.n, i = t | 0, j = (i + 1) % c.n; t -= i; if (i >= c.n) i = 0; const q = c.q, L = f.L, a = i * NB * 4, b = j * NB * 4;
    for (let k = 0; k < NB * 4; k += 4) {
      let bx = q[b + k], by = q[b + k + 1], bz = q[b + k + 2], bw = q[b + k + 3]; const ax = q[a + k], ay = q[a + k + 1], az = q[a + k + 2], aw = q[a + k + 3]; if (ax * bx + ay * by + az * bz + aw * bw < 0) { bx = -bx; by = -by; bz = -bz; bw = -bw; }
      let x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t, s = aw + (bw - aw) * t, n = 1 / Math.sqrt(x * x + y * y + z * z + s * s); x *= n; y *= n; z *= n; s *= n;
      if (w < 1) { const g = L[k] * x + L[k + 1] * y + L[k + 2] * z + L[k + 3] * s < 0 ? -w : w, m = 1 - w; x = L[k] * m + x * g; y = L[k + 1] * m + y * g; z = L[k + 2] * m + z * g; s = L[k + 3] * m + s * g; n = 1 / Math.sqrt(x * x + y * y + z * z + s * s); x *= n; y *= n; z *= n; s *= n; }
      L[k] = x; L[k + 1] = y; L[k + 2] = z; L[k + 3] = s;
    }
    const r = c.r, k = f.v.leg / .87, m = 1 - w, R = f.R; R.x = R.x * m + (r[3 * i] * (1 - t) + r[3 * j] * t) * k * w; R.y = R.y * m + (r[3 * i + 1] * (1 - t) + r[3 * j + 1] * t) * k * w; R.z = R.z * m + (r[3 * i + 2] * (1 - t) + r[3 * j + 2] * t) * k * w; f.lift = (f.lift || 0) * m + (c.lift[i] * (1 - t) + c.lift[j] * t) * k * w;
  }
  rest(f, w = 1) { const L = f.L; for (let k = 0; k < NB * 4; k += 4) { L[k] *= 1 - w; L[k + 1] *= 1 - w; L[k + 2] *= 1 - w; L[k + 3] = L[k + 3] * (1 - w) + w; const n = 1 / Math.hypot(L[k], L[k + 1], L[k + 2], L[k + 3]); L[k] *= n; L[k + 1] *= n; L[k + 2] *= n; L[k + 3] *= n; } f.R.multiplyScalar(1 - w); f.lift = 0; }
  /* extra rotation of a bone in its parent's frame */
  turn(f, b, x, y, z, a) { if (!a) return; axis(t4, x, y, z, a); qm(u4, t4, 0, f.L, 4 * b); f.L.set(u4, 4 * b); }
  bone(f, i) {
    const p = (f.v.par || PAR)[i], G = f.G, P = f.P, J = f.v.J; if (p < 0) { for (let k = 0; k < 4; k++) G[k] = f.L[k]; P[0] = J[0] + f.R.x; P[1] = J[1] + f.R.y; P[2] = J[2] + f.R.z; return; }
    qm(G, G, 4 * p, f.L, 4 * i, 4 * i); const x = J[3 * i] - J[3 * p], y = J[3 * i + 1] - J[3 * p + 1], z = J[3 * i + 2] - J[3 * p + 2], a = G[4 * p], b = G[4 * p + 1], c = G[4 * p + 2], w = G[4 * p + 3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x);
    P[3 * i] = P[3 * p] + x + w * tx + b * tz - c * ty; P[3 * i + 1] = P[3 * p + 1] + y + w * ty + c * tx - a * tz; P[3 * i + 2] = P[3 * p + 2] + z + w * tz + a * ty - b * tx;
  }
  fk(f) { for (let i = 0; i < NB; i++) this.bone(f, i); }
  /* shift the whole figure so the lower foot rests on the ground */
  ground(f, w = 1, floor = 0) {
    const P = f.P, J = f.v.J; let lo = 9; for (const l of LEG) for (const k of [2, 3]) lo = Math.min(lo, P[3 * (l + k) + 1] - J[3 * (l + k) + 1]);
    const d = (floor + (f.lift || 0) - lo - f.v.sole) * w; f.R.y += d; for (let i = 0; i < NB; i++) P[3 * i + 1] += d;
  }
  /* reach: limb 0 arm / 1 leg, side 0 left / 1 right. target {x,y,z} in figure space, w weight, pole = direction the elbow or knee points */
  reach(f, limb, side, x, y, z, w, pole, hand) {
    const o = f.v.limb[limb][side], i = o.i, P = f.P, G = f.G; if (w <= 0) return; const A = va.set(P[3 * i], P[3 * i + 1], P[3 * i + 2]), E = vb.set(P[3 * i + 3], P[3 * i + 4], P[3 * i + 5]), T = vc.set(P[3 * i + 6], P[3 * i + 7], P[3 * i + 8]), cur = vd.copy(E).sub(A).multiplyScalar(2).sub(T).add(A).normalize().multiplyScalar(1 - w);
    T.set(T.x + (x - T.x) * w, T.y + (y - T.y) * w, T.z + (z - T.z) * w); cur.addScaledVector(pole, w); const d = T.sub(A); let l = d.length(); const mx = (o.l1 + o.l2) * .998; if (l > mx) { d.multiplyScalar(mx / l); l = mx; } const mn = Math.abs(o.l1 - o.l2) * 1.05 + .02; if (l < mn) { d.multiplyScalar(mn / l); l = mn; }
    const c = clamp((o.l1 * o.l1 + l * l - o.l2 * o.l2) / (2 * o.l1 * l), -1, 1), s = Math.sqrt(1 - c * c), dir = d.clone().multiplyScalar(1 / l), side_ = cur.addScaledVector(dir, -cur.dot(dir)); if (side_.lengthSq() < 1e-6) side_.set(0, -1, 0); side_.normalize();
    const e = dir.clone().multiplyScalar(c * o.l1).addScaledVector(side_, s * o.l1), n = ve.crossVectors(e, d).normalize().clone(), k = d.clone().sub(e);
    qa.copy(basisQ(qc, e, n)).multiply(o.qu).normalize(); qb.copy(basisQ(qc, k, n)).multiply(o.ql).normalize(); qa.toArray(G, 4 * i); P[3 * i + 3] = A.x + e.x; P[3 * i + 4] = A.y + e.y; P[3 * i + 5] = A.z + e.z; P[3 * i + 6] = A.x + d.x; P[3 * i + 7] = A.y + d.y; P[3 * i + 8] = A.z + d.z;
    if (limb) { qb.toArray(G, 4 * i + 4); if (hand) { hand.toArray(G, 4 * i + 8); hand.toArray(G, 4 * i + 12); } else { qa.set(f.L[4 * i + 8], f.L[4 * i + 9], f.L[4 * i + 10], f.L[4 * i + 11]); qb.multiply(qa).toArray(G, 4 * i + 8); qb.toArray(G, 4 * i + 12); } this.pos(f, i + 3); return; }
    if (hand) { qc.set(G[4 * i + 8], G[4 * i + 9], G[4 * i + 10], G[4 * i + 11]).slerp(hand, w); const tw = qb.clone().conjugate().multiply(qc); const ax = vf.copy(o.f); const pr = tw.x * ax.x + tw.y * ax.y + tw.z * ax.z; qa.set(ax.x * pr, ax.y * pr, ax.z * pr, tw.w).normalize(); if (qa.w < 0) qa.set(-qa.x, -qa.y, -qa.z, -qa.w); qb.multiply(qa.slerp(ID, .5)); }
    else { qc.set(f.L[4 * i + 8], f.L[4 * i + 9], f.L[4 * i + 10], f.L[4 * i + 11]).premultiply(qb); }
    qb.toArray(G, 4 * i + 4); qc.toArray(G, 4 * i + 8); for (let j = i + 3; j < i + 6; j++) this.bone(f, j);
  }
  pos(f, i) { const p = (f.v.par || PAR)[i], J = f.v.J; va.set(J[3 * i] - J[3 * p], J[3 * i + 1] - J[3 * p + 1], J[3 * i + 2] - J[3 * p + 2]).applyQuaternion(qc.set(f.G[4 * p], f.G[4 * p + 1], f.G[4 * p + 2], f.G[4 * p + 3])); f.P[3 * i] = f.P[3 * p] + va.x; f.P[3 * i + 1] = f.P[3 * p + 1] + va.y; f.P[3 * i + 2] = f.P[3 * p + 2] + va.z; }
  /* global hand rotation that points the fingers along d with the palm facing n */
  handQ(f, side, dx, dy, dz, nx, ny, nz, out = Q()) { const o = f.v.limb[0][side]; return basisQ(out, vd.set(dx, dy, dz), va.set(nx, ny, nz)).multiply(o.qh); }
  curl(f, side, a, b = a, th = .3) { const o = f.v.limb[0][side], i = o.i + 3; for (const [k, r] of [[0, a], [1, b], [2, th]]) { axis(t4, o.ax.x, o.ax.y, o.ax.z, r); f.L.set(t4, 4 * (i + k)); } }
  /* write the posed bones: matrices that take rest positions to posed positions */
  commit(f) {
    const D = this.data, G = f.G, P = f.P, J = f.v.J; let o = f.row * W * 4;
    for (let i = 0; i < NB; i++, o += 12) {
      const x = G[4 * i], y = G[4 * i + 1], z = G[4 * i + 2], w = G[4 * i + 3], a = 1 - 2 * (y * y + z * z), b = 2 * (x * y - z * w), c = 2 * (x * z + y * w), d = 2 * (x * y + z * w), e = 1 - 2 * (x * x + z * z), g = 2 * (y * z - x * w), h = 2 * (x * z - y * w), k = 2 * (y * z + x * w), l = 1 - 2 * (x * x + y * y), X = J[3 * i], Y = J[3 * i + 1], Z = J[3 * i + 2];
      D[o] = a; D[o + 1] = b; D[o + 2] = c; D[o + 3] = P[3 * i] - (a * X + b * Y + c * Z); D[o + 4] = d; D[o + 5] = e; D[o + 6] = g; D[o + 7] = P[3 * i + 1] - (d * X + e * Y + g * Z); D[o + 8] = h; D[o + 9] = k; D[o + 10] = l; D[o + 11] = P[3 * i + 2] - (h * X + k * Y + l * Z);
    }
    this.dirty = true;
  }
  rigid(f) { if (f.still) return; f.still = true; for (let i = 0; i < NB; i++) { const o = (f.row * W + 3 * i) * 4, D = this.data; D.fill(0, o, o + 12); D[o] = D[o + 5] = D[o + 10] = 1; } this.dirty = true; }
  /* m is a Matrix4 in world space, or in the space of the bus body when inside */
  place(f, m, lod, inside = false) {
    const M = inside ? this.inside : this.mesh; if (inside) M.setMatrixAt(f.row, m); else { const e = m.elements; m2.copy(m); m2.elements[12] = e[12] - this.origin.x; m2.elements[13] = e[13] - this.origin.y; m2.elements[14] = e[14] - this.origin.z; M.setMatrixAt(f.row, m2); }
    if (f.vis && f.vis !== M) this.hide(f); const n = Math.min(lod, f.v.lod.length - 1), l = f.v.lod[n]; if (f.lod !== n || !f.vis) { f.lod = n; M.setGeometryIdAt(f.row, l.id); } if (!f.vis) { f.vis = M; M.setVisibleAt(f.row, true); } this.stat[lod ? lod > 1 ? 'far' : 'mid' : 'near']++; this.stat.tris += l.tris;
  }
  hide(f) { if (f.vis) { f.vis.setVisibleAt(f.row, false); f.vis = null; } }
  begin() { const bus = this.ctx.mods.bus, b = bus && (bus.body || bus.root && bus.root.body); if (b && this.inside.parent !== b) b.add(this.inside); const c = this.ctx.camera; c.updateWorldMatrix(true, false); this.origin.setFromMatrixPosition(c.matrixWorld).round(); this.mesh.position.copy(this.origin); this.mesh.updateMatrixWorld(); const s = this.stat; s.near = s.mid = s.far = s.tris = 0; }
  end() { if (this.dirty) { this.tex.needsUpdate = true; this.dirty = false; } }
}
const ID = new THREE.Quaternion();

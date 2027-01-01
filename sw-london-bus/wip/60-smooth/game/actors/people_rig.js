// Figures: one BatchedMesh for every person, animal and hand prop. Each instance has a row in a float texture holding its posed bones (3x4 rows) and its colours,
// so a crowd is one draw call. Poses are blended on the CPU from motion-capture clips, then reach-to-target limbs are solved, so hands meet the card reader, poles and wheel.
import * as THREE from 'three';
import { gz } from '../core/data.js';
import { tex } from '../core/assets.js';
import { clamp, hyp } from '../core/geo.js';
import { swapIn } from '../core/later.js';
import { free } from '../core/letgo.js';
export const NB = 28, PEL = 0, SP1 = 1, SP2 = 2, SP3 = 3, NECK = 4, HEAD = 5, ARM = [6, 13], LEG = [20, 24];     // arm: clavicle, upper, lower, hand, fingers, finger tips, thumb. [left, right]
const COLS = 8, NS = NB + 2, W = NS * 3 + COLS, DEG = Math.PI / 180;                       // two more rows of bones hold the forearms' roll at the wrist, see hands()
export const PAR = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 9, 10, 9, 3, 13, 14, 15, 16, 17, 16, 0, 20, 21, 22, 0, 24, 25, 26];

/* ---- small vector maths on flat arrays */
const qm = (o, a, ai, b, bi, oi = 0) => { const ax = a[ai], ay = a[ai + 1], az = a[ai + 2], aw = a[ai + 3], bx = b[bi], by = b[bi + 1], bz = b[bi + 2], bw = b[bi + 3]; o[oi] = aw * bx + ax * bw + ay * bz - az * by; o[oi + 1] = aw * by - ax * bz + ay * bw + az * bx; o[oi + 2] = aw * bz + ax * by - ay * bx + az * bw; o[oi + 3] = aw * bw - ax * bx - ay * by - az * bz; };
const axis = (o, x, y, z, a) => { const s = Math.sin(a / 2); o[0] = x * s; o[1] = y * s; o[2] = z * s; o[3] = Math.cos(a / 2); return o; };
const t4 = new Float64Array(4), u4 = new Float64Array(4), V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const va = V(), vb = V(), vc = V(), vd = V(), ve = V(), vf = V(), vg = V(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), qa = Q(), qb = Q(), qc = Q();
const sD = V(), sE = V(), sK = V(), sN = V(), sP = V(), sT = V(), sW = V(), hd = V(), hp = V(), ht = V(), wd = V(), wp = V(), off = V(), sd = V(), tg = V(), qe = Q(), qf = Q(), qh = Q();
const basisQ = (o, d, n) => { vf.copy(d).normalize(); vg.copy(n).addScaledVector(vf, -n.dot(vf)).normalize(); ve.crossVectors(vf, vg); m1.makeBasis(vf, vg, ve); return o.setFromRotationMatrix(m1); };

const PARS = /* glsl */`
attribute vec4 aSi; attribute vec4 aSw; attribute vec4 aMisc; uniform highp sampler2D uBones; varying vec4 vTint; varying vec3 vSurf; varying float vSlot;
mat4 figure(int row){ mat4 m = mat4(0.); for(int k = 0; k < 4; k++){ float w = aSw[k]; if(w > 0.){ int b = int(aSi[k] + .5) * 3; m[0] += w * texelFetch(uBones, ivec2(b, row), 0); m[1] += w * texelFetch(uBones, ivec2(b + 1, row), 0); m[2] += w * texelFetch(uBones, ivec2(b + 2, row), 0); } } return m; }
`;
/* undo the packing in tools/people_model.py write(): columns apart, differences, low and high bytes apart */
function unpack(raw, o0, T, o, c, w, delta) { const out = new T(c), k = T.BYTES_PER_ELEMENT, m = c / w; o += o0; for (let j = 0, q = 0; j < w; j++) { let v = 0; for (let i = 0; i < m; i++, q++) { const x = k > 1 ? raw[o + q] | raw[o + c + q] << 8 : raw[o + q]; v = delta ? v + x : x; out[i * w + j] = v; } } return out; }
/* one shape's lists. l.z: packed once more by tools/split_packs.mjs, a fifth smaller: whole numbers of the step they were rounded to, differences as 0 -1 1 -2 .., bones and weights a vertex at a time, corners counted back from the newest vertex */
export const lists = (raw, o0, l) => {
  if (!l.z) return { p: unpack(raw, o0, Int16Array, l.p, l.nv * 3, 3, true), n: unpack(raw, o0, Int8Array, l.n, l.nv * 4, 4, true), ao: unpack(raw, o0, Uint8Array, l.ao, l.nv, 1, true), uv: unpack(raw, o0, Uint16Array, l.uv, l.nv * 2, 2, true), si: unpack(raw, o0, Uint8Array, l.si, l.nv * 4, 4, false), sw: unpack(raw, o0, Uint8Array, l.sw, l.nv * 4, 4, false), ix: unpack(raw, o0, Uint16Array, l.ix, l.ni, 3, true) };
  const zz = (T, o, c, w, two, k) => { const out = new T(c), m = c / w; o += o0; for (let j = 0, q = o; j < w; j++) { let v = 0; for (let i = 0; i < m; i++, q++) { const x = two ? raw[q] | raw[q + c] << 8 : raw[q]; v += x >>> 1 ^ -(x & 1); out[i * w + j] = j < 3 ? v * k : v; } } return out; };
  const ix = new Uint16Array(l.ni); for (let i = 0, q = o0 + l.ix, h = 0; i < l.ni; i++, q++) { const c = raw[q] | raw[q + l.ni] << 8; ix[i] = h - c; if (!c) h++; }
  return { p: zz(Int16Array, l.p, l.nv * 3, 3, true, 5), n: zz(Int8Array, l.n, l.nv * 4, 4, false, 6), ao: unpack(raw, o0, Uint8Array, l.ao, l.nv, 1, true), uv: zz(Uint16Array, l.uv, l.nv * 2, 2, true, 1), si: raw.slice(o0 + l.si, o0 + l.si + l.nv * 4), sw: raw.slice(o0 + l.sw, o0 + l.sw + l.nv * 4), ix };
};
export class Rig {
  constructor(ctx, max = 150) { this.ctx = ctx; this.max = max; this.variants = {}; this.names = []; this.clips = {}; this.free = []; this.out = new Set(); this.origin = V(); this.stat = { near: 0, mid: 0, far: 0, tris: 0 }; }
  async load(extra = []) {
    const [buf, map, nrm] = await Promise.all([gz('assets/people/people.bin.gz'), tex('assets/people/atlas.webp', { repeat: false }), tex('assets/people/normal.webp', { srgb: false, repeat: false })]);
    const n = new DataView(buf).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), o0 = 4 + n, raw = new Uint8Array(buf), arr = (T, o, c, w = 1, delta = true) => unpack(raw, o0, T, o, c, w, delta);
    let nv = 0, ni = 0; const geos = [], late = this.late = new Map();        // late: figures whose closest shape comes in a second file; until then it is the middle one. The build writes that file (tools/split_packs.mjs)
    const shape = (l, raw, o0, low) => {
        const g = new THREE.BufferGeometry(), { p, n: N, ao, uv, si, sw, ix } = lists(raw, o0, l), P = new Float32Array(p.length), M = new Uint8Array(l.nv * 4);
        for (let i = 0; i < p.length; i++) P[i] = p[i] * 4 / 32767; for (let i = 0; i < l.nv; i++) { M[4 * i] = Math.round(N[4 * i + 3] / 127 * 8) * 16; M[4 * i + 1] = ao[i]; if (low) low(P[3 * i + 1]); }
        g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true));
        g.setAttribute('aSi', new THREE.BufferAttribute(si, 4)); g.setAttribute('aSw', new THREE.BufferAttribute(sw, 4, true)); g.setAttribute('aMisc', new THREE.BufferAttribute(M, 4, true)); g.setIndex(new THREE.BufferAttribute(ix, 1)); return g;
    };
    for (const v of H.variants) { const first = geos.length;
      const J = new Float32Array(v.J.flat()), e = this.variants[v.name] = { ...v, meta: v, J, lod: [], id: this.names.length }; this.names.push(v.name);
      for (const l of v.lod) {
        nv += l.nv; ni += l.ni; if (l.later) { late.set(v.name, { l }); geos.push([e, null, l.ni / 3, l]); continue; }
        let lo = 9; const g = shape(l, raw, o0, y => { if (y < lo) lo = y; }); geos.push([e, g, l.ni / 3]); e.sole ??= v.prop || v.animal ? 0 : Math.max(-.05, Math.min(0, lo));
      }
      this.prep(e); if (e.limb) this.hands(e, geos.slice(first).filter(q => q[1]).map(q => q[1].attributes), v.tips);
    }
    for (const c of H.clips) this.clips[c.name] = { ...c, q: arr(Int16Array, c.q, c.n * NB * 4, NB * 4), r: Float32Array.from(arr(Int16Array, c.r, c.n * 3, 3), v => v / 20000) };
    free(raw);      // everything has been copied out of the pack
    for (const f of extra) for (const x of f(this)) { this.variants[x.name] = x.v; x.v.id = this.names.length; this.names.push(x.name); for (const g of x.geos) { nv += g.attributes.position.count; ni += g.index.count; geos.push([x.v, g, g.index.count / 3]); } }
    const D = this.data = new Float32Array(W * this.max * 4), T = this.tex = new THREE.DataTexture(D, W, this.max, THREE.RGBAFormat, THREE.FloatType); T.needsUpdate = true; this.rows = new Set(); this.sent = false; T.onUpdate = () => { this.sent = true; this.rows.clear(); };
    const mat = this.mat = new THREE.MeshStandardMaterial({ map, normalMap: nrm, normalScale: new THREE.Vector2(1, 1), roughness: 1, metalness: 0, side: THREE.DoubleSide, alphaTest: .5 });
    const U = this.U = { uBones: { value: T }, uSaloon: { value: 0 } };
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + PARS)
        .replace('#include <beginnormal_vertex>', /* glsl */`int figRow = int(getIndirectIndex(gl_DrawID) + .5); mat4 fig = figure(figRow); vec3 objectNormal = normalize(vec3(dot(fig[0].xyz, normal), dot(fig[1].xyz, normal), dot(fig[2].xyz, normal)));
          int slot = int(aMisc.x * 255. / 16. + .5); vTint = texelFetch(uBones, ivec2(${NS * 3} + slot, figRow), 0); if(slot == 0) vTint.rgb = vec3(1.); vTint.a = texelFetch(uBones, ivec2(${NS * 3}, figRow), 0).a; vSlot = float(slot); vSurf = vec3(aMisc.y, texelFetch(uBones, ivec2(${NS * 3}, figRow), 0).xy);`)
        .replace('#include <begin_vertex>', 'vec4 fp = vec4(position, 1.); vec3 transformed = vec3(dot(fig[0], fp), dot(fig[1], fp), dot(fig[2], fp));')
        .replace('#include <project_vertex>', '#include <project_vertex>\nif(slot == 2) { vec4 hz = projectionMatrix * (mvPosition + vec4(0., 0., .008, 0.)); gl_Position.z = hz.z / hz.w * gl_Position.w; }');      // hair wins over the skin just under it, or foreheads break through close up
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vTint; varying vec3 vSurf; varying float vSlot; uniform float uSaloon;')
        .replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
          if(vTint.a < .99 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) > vTint.a) discard;
          diffuseColor.rgb *= vTint.rgb; float isSkin = step(abs(vSlot - 1.), .5), isHair = step(abs(vSlot - 2.), .5), isShoe = step(6.5, vSlot);`)
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nif(isSkin + isHair + isShoe < .5){ material.specularF90 = .15; material.specularColorBlended *= .6; }\nif(isHair > .5){ material.specularF90 = .25; material.specularColorBlended *= .45; }')      // cloth does not mirror a low sun along its edges as plastic would
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = isSkin > .5 ? .64 : isHair > .5 ? .74 : isShoe > .5 ? .42 : .88;')
        .replace('#include <aomap_fragment>', /* glsl */`{ float rim = smoothstep(.02, .22, dot(nonPerturbedNormal, normalize(vViewPosition))); rim = max(rim, .7 * isHair); reflectedLight.directSpecular *= rim; reflectedLight.directDiffuse *= mix(.1, 1., rim); reflectedLight.indirectSpecular *= mix(.2, 1., rim); }  /* a low sun behind an edge seen from the side: one pixel of light a hundred times brighter than the cloth, which broke into dots and flickered */
          float open = mix(vSurf.x, 1., isHair * .6), fao = mix(.25, 1., open);      /* hair lets light through: no black cuts where a lock lies over another */ reflectedLight.indirectDiffuse *= fao; reflectedLight.indirectSpecular *= fao * fao * (isSkin > .5 ? .7 : .5); reflectedLight.directDiffuse *= mix(.45, 1., smoothstep(0., .6, open)); reflectedLight.directSpecular *= vSurf.x;
          /* skin takes the sun softly: light tones do not burn out, dark ones do not turn to brick */
          { const vec3 Y = vec3(.2126, .7152, .0722); float al = dot(diffuseColor.rgb, Y); vec3 dd = reflectedLight.directDiffuse * mix(1., .58, smoothstep(.10, .30, al)); dd = mix(dd, dot(dd, Y) * vec3(1.06, 1., .90), mix(.28, .16, smoothstep(.03, .14, al))); reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, dd, isSkin); reflectedLight.directSpecular *= 1. - .5 * isSkin; }
          /* after dark the bus's own ceiling lights fall on whoever is inside it, less on the driver behind the cab door */
          if (uSaloon > .01) { vec3 iw = (vec4(-vViewPosition, 0.) * viewMatrix).xyz + cameraPosition; vec2 ir = iw.xz - fxBus.xy; vec3 il = vec3(ir.x * fxBus.z - ir.y * fxBus.w, iw.y - fxBusDim.z, ir.x * fxBus.w + ir.y * fxBus.z);
            float ii = (1. - smoothstep(fxBusDim.x - .25, fxBusDim.x - .1, abs(il.x))) * (1. - smoothstep(fxBusDim.y - .2, fxBusDim.y + .05, abs(il.z))) * step(.2, il.y) * step(il.y, fxBusDim.w); ii *= 1. - .85 * step(.3, il.z) * step(fxBusDim.x - 2.7, il.x);
            reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1., .93, .82) * uSaloon * ii * fao * (.72 + .28 * inverseTransformDirection(normal, viewMatrix).y); }
          reflectedLight.indirectDiffuse += isSkin * diffuseColor.rgb * vec3(.075, .028, .014) * dot(reflectedLight.indirectDiffuse, vec3(1.));`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vSurf.z * vec3(.42, .58, .70) * (.25 + diffuseColor.rgb);');
    };
    const depth = new THREE.MeshDepthMaterial({ map, alphaTest: .5, side: THREE.DoubleSide }); if (THREE.RGBADepthPacking) depth.depthPacking = THREE.RGBADepthPacking;
    depth.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + PARS).replace('#include <begin_vertex>', 'mat4 fig = figure(int(getIndirectIndex(gl_DrawID) + .5)); vec4 fp = vec4(position, 1.); vec3 transformed = vec3(dot(fig[0], fp), dot(fig[1], fp), dot(fig[2], fp)); vTint = vec4(1.); vSurf = vec3(1.); vSlot = 0.;'); };
    const B = this.mesh = new THREE.BatchedMesh(this.max, nv, ni, mat); B.customDepthMaterial = depth; B.castShadow = B.receiveShadow = true; B.sortObjects = false; B.frustumCulled = false; B.name = 'people';
    const put = (g, f) => { g.computeBoundingSphere(); g.boundingSphere.radius += .35; const id = f(g); B.getBoundingSphereAt(id, new THREE.Sphere()); return id; };
    geos.forEach(([e, g, t, l], i) => { const id = put(g || geos[i + 1][1], g => l ? B.addGeometry(g, l.nv, l.ni) : B.addGeometry(g)); e.lod.push({ id, tris: t }); if (l) late.get(e.name).e = e; }); for (const [, g] of geos) g?.dispose();
    if (late.size) this.ctx.later('people', async () => {
      const rig = this, raw = new Uint8Array(await gz('assets/people/people_near.bin.gz'));
      await swapIn(this.ctx, [...late.values()].map(({ l, e }) => ({ busy: () => this.showing(e), prep() { this.g ||= shape(l, raw, 0); }, put: function () { const g = this.g || shape(l, raw, 0); if (e.limb) rig.hands(e, [g.attributes], e.tips); put(g, g => B.setGeometryAt(e.lod[0].id, g)); rig.inside._visibilityChanged = true; late.delete(e.name); g.dispose(); this.g = null; } })), 4); free(raw);      // four seconds and no more: the one still being shown may be talking to the driver, and the stand-in has a rough face
    });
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
      if (!k) { const f = P(b + 4).sub(w).normalize(), t = P(b + 6).sub(w), p = f.clone().cross(t).normalize(); if (p.z * (side ? -1 : 1) < 0) p.negate(); o.side = side; o.f = f; o.p = p; o.ax = f.clone().cross(p).normalize(); o.th = o.ax.clone().multiplyScalar(side ? 1 : -1); o.qh = basisQ(Q(), f, p).conjugate(); }
      return o;
    }));
  }
  showing(v) { for (const f of this.out) if (f.v === v && f.vis && f.lod === 0) return true; return false; }
  add(name) {
    const v = this.variants[name]; if (!v || !this.free.length) return null; const row = this.free.pop();
    const f = { v, row, L: new Float32Array(NB * 4), G: new Float32Array(NB * 4), P: new Float32Array(NB * 3), R: V(), col: null, fade: 1, glow: 0, lod: -1, vis: null, age: 0 }; for (let i = 0; i < NB; i++) f.L[4 * i + 3] = 1; this.colour(f, {}); this.out.add(f); return f;
  }
  remove(f) { if (!f || f.gone) return; f.gone = true; this.out.delete(f); this.hide(f); this.free.push(f.row); }
  /* cols: linear rgb per slot name */
  colour(f, c) { this.rows.add(f.row); const o = (f.row * W + NS * 3) * 4, S = [null, c.skin || [1, 1, 1], c.hair, c.top, c.bot, c.acc, c.bag, c.shoe], D = this.data; for (let i = 1; i < 8; i++) { const k = S[i] || [.2, .2, .2], g = i === 1 ? 1 : 2.5; for (let j = 0; j < 3; j++) D[o + 4 * i + j] = k[j] * g; D[o + 4 * i + 3] = 1; } this.fx(f); }
  fx(f) { this.rows.add(f.row); const o = (f.row * W + NS * 3) * 4, D = this.data; D[o] = f.glow; D[o + 1] = f.glow; D[o + 3] = f.fade; }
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
  rest(f, w = 1) { const L = f.L; for (let k = 0; k < NB * 4; k += 4) { L[k] *= 1 - w; L[k + 1] *= 1 - w; L[k + 2] *= 1 - w; L[k + 3] = L[k + 3] * (1 - w) + w; const n = 1 / hyp(L[k], L[k + 1], L[k + 2], L[k + 3]); L[k] *= n; L[k + 1] *= n; L[k + 2] *= n; L[k + 3] *= n; } f.R.multiplyScalar(1 - w); f.lift = 0; }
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
  /* reach: limb 0 arm / 1 leg, side 0 left / 1 right. target {x,y,z} in figure space, w weight, pole = direction the elbow or knee points.
     hand: a quaternion the hand would like to have, or [roll, flex, tilt] of the wrist in radians (see wrist()). Either is kept within what a wrist can do, by swinging the elbow first.
     hold [along the fingers, out of the palm, towards the thumb]: the target is that point of the hand, not the wrist */
  reach(f, limb, side, x, y, z, w, pole, hand, hold) {
    const o = f.v.limb[limb][side], i = o.i, P = f.P, G = f.G; if (w <= 0) return;
    if (limb) {
      const A = va.set(P[3 * i], P[3 * i + 1], P[3 * i + 2]), T = vc.set(P[3 * i + 6], P[3 * i + 7], P[3 * i + 8]), cur = vd.set(P[3 * i + 3], P[3 * i + 4], P[3 * i + 5]).sub(A).multiplyScalar(2).sub(T).add(A).normalize().multiplyScalar(1 - w).addScaledVector(pole, w);
      sD.set(T.x + (x - T.x) * w, T.y + (y - T.y) * w, T.z + (z - T.z) * w).sub(A); bend(o, cur, 0); qa.copy(basisQ(qc, sE, sN)).multiply(o.qu).normalize(); qb.copy(basisQ(qc, sK, sN)).multiply(o.ql).normalize(); qa.toArray(G, 4 * i); P[3 * i + 3] = A.x + sE.x; P[3 * i + 4] = A.y + sE.y; P[3 * i + 5] = A.z + sE.z; P[3 * i + 6] = A.x + sD.x; P[3 * i + 7] = A.y + sD.y; P[3 * i + 8] = A.z + sD.z;
      qb.toArray(G, 4 * i + 4); if (hand) { hand.toArray(G, 4 * i + 8); hand.toArray(G, 4 * i + 12); } else { qa.set(f.L[4 * i + 8], f.L[4 * i + 9], f.L[4 * i + 10], f.L[4 * i + 11]); qb.multiply(qa).toArray(G, 4 * i + 8); qb.toArray(G, 4 * i + 12); } this.pos(f, i + 3); return;
    }
    // arms are solved at full weight, then every joint turns part of the way there, so nothing can fold or flip on the way
    tg.set(x - P[3 * i], y - P[3 * i + 1], z - P[3 * i + 2]); const wish = hand && hand.isQuaternion; let psi = 0, r = 0, b = 0, t = 0; if (hand && !wish) { r = hand[0]; b = hand[1]; t = hand[2]; }
    if (wish) {
      wd.copy(o.f).applyQuaternion(hand); wp.copy(o.p).applyQuaternion(hand); off.set(0, 0, 0); if (hold) { ht.copy(o.th).applyQuaternion(hand); off.addScaledVector(wd, hold[0]).addScaledVector(wp, hold[1]).addScaledVector(ht, hold[2]); }
      const c0 = strain(o, pole, 0), M = f.swing ||= [NaN, NaN, 0, 0, 0, 0, 0, 0], N = 2 + 3 * side, fresh = M[side] !== M[side]; if (c0 > 1e-6) {                   // swing the elbow to where the wrist is easiest: a look all round the first time, afterwards from where it was
        let k = M[side], best = c0; if (k !== k) { k = 0; for (let j = 1; j < 9; j++) { const u = (j + 1 >> 1) * (j & 1 ? 1 : -1), c = strain(o, pole, u * SWING); if (c < best) { best = c; k = u; } } } else if (k) best = strain(o, pole, k * SWING);
        const l = strain(o, pole, (k - 1) * SWING), h = strain(o, pole, (k + 1) * SWING), q = l - 2 * best + h; k = clamp(k + (q > 1e-9 ? clamp(.5 * (l - h) / q, -1, 1) : l < h ? -1 : l > h ? 1 : 0), -4, 4); M[side] = k; psi = k * SWING;
      } else M[side] = 0;
      sD.copy(tg).sub(off); bend(o, pole, psi); side3(o); wrist(o); if (fresh || !hold) { r = soft(WR.r, 1.08, 1.36); b = soft(WR.b, .40, .59); t = tilt(WR.t); } else { r = M[N]; b = M[N + 1]; t = M[N + 2]; }
      if (hold) for (let n = fresh ? 5 : 1; n--;) { land(o, pole, psi, r, b, t, hold); wrist(o); r += (soft(WR.r, 1.08, 1.36) - r) * .6; b += (soft(WR.b, .40, .59) - b) * .6; t += (tilt(WR.t) - t) * .6; }
      M[N] = r; M[N + 1] = b; M[N + 2] = t;
    }
    if (hold) land(o, pole, psi, r, b, t, hold); else if (!wish) { sD.copy(tg); bend(o, pole, 0); side3(o); } turnHand(o, r, b, t);
    qa.copy(basisQ(qc, sE, sN)).multiply(o.qu).normalize(); qb.copy(basisQ(qc, sK, sN)).multiply(o.ql).normalize();
    if (hand) { basisQ(qh, hd, hp).multiply(o.qh).normalize(); roll(qe, qb, qh, o.f); qb.multiply(qe.slerp(ID, .8)); } else qh.set(f.L[4 * i + 8], f.L[4 * i + 9], f.L[4 * i + 10], f.L[4 * i + 11]).premultiply(qb);
    const g = 4 * i - 4, L = f.L; qf.set(G[g], G[g + 1], G[g + 2], G[g + 3]).conjugate(); qh.premultiply(qe.copy(qb).conjugate()); qb.premultiply(qe.copy(qa).conjugate()); qa.premultiply(qf);
    for (let j = 0; j < 3; j++) { const q = j ? j > 1 ? qh : qb : qa, k = 4 * (i + j); if (w < 1) q.copy(qe.set(L[k], L[k + 1], L[k + 2], L[k + 3]).slerp(q, w)); q.toArray(L, k); }
    for (let j = i; j < i + 6; j++) this.bone(f, j);
  }
  /* six joints of an arm from i on: w of the way from the kept turns to the present ones */
  ease(f, i, from, w) { const L = f.L; for (let j = 0; j < 6; j++) { const k = 4 * (i + j); qa.set(L[k], L[k + 1], L[k + 2], L[k + 3]); qb.set(from[4 * j], from[4 * j + 1], from[4 * j + 2], from[4 * j + 3]).slerp(qa, w).toArray(L, k); } for (let j = 0; j < 6; j++) this.bone(f, i + j); }
  pos(f, i) { const p = (f.v.par || PAR)[i], J = f.v.J; va.set(J[3 * i] - J[3 * p], J[3 * i + 1] - J[3 * p + 1], J[3 * i + 2] - J[3 * p + 2]).applyQuaternion(qc.set(f.G[4 * p], f.G[4 * p + 1], f.G[4 * p + 2], f.G[4 * p + 3])); f.P[3 * i] = f.P[3 * p] + va.x; f.P[3 * i + 1] = f.P[3 * p + 1] + va.y; f.P[3 * i + 2] = f.P[3 * p + 2] + va.z; }
  /* global hand rotation that points the fingers along d with the palm facing n */
  handQ(f, side, dx, dy, dz, nx, ny, nz, out = Q()) { const o = f.v.limb[0][side]; return basisQ(out, vd.set(dx, dy, dz), va.set(nx, ny, nz)).multiply(o.qh); }
  /* fingers: a at the knuckles, b beyond them, th thumb across the palm; pinch 0..1 lays the thumb on what the fingertips carry, below 0 it reaches round to the point `over` of the hand [along, palm, thumb] */
  curl(f, side, a, b = a, th = .3, pinch = 0, over = null) {
    const o = f.v.limb[0][side], i = o.i + 3, F = f.bent ||= new Float32Array(4); F[2 * side] = a; F[2 * side + 1] = b; for (let k = 0; k < 3; k++) { axis(t4, o.ax.x, o.ax.y, o.ax.z, k ? k > 1 ? th : b : a); f.L.set(t4, 4 * (i + k)); }
    if (pinch < 0 && o.thumb) { const k = o.k; vd.copy(o.f).multiplyScalar(over[0] * k - o.tj[0]).addScaledVector(o.p, over[1] * k - o.tj[1]).addScaledVector(o.th, over[2] * k - o.tj[2]).normalize(); qa.setFromUnitVectors(o.thumb, vd).toArray(f.L, 4 * i + 8); }
    if (pinch > 0 && o.thumb) {                                        // the thumb's tip on that line, as far along as it reaches
      this.pad(f, side, a, b, 0, .014, PD); const x = PD[0] - o.tj[0], y = PD[1] - o.tj[1], z = PD[2] - o.tj[2], B = x * PD[3] + y * PD[4], C = x * x + y * y + z * z - o.tl * o.tl, u = C > 0 ? Math.max(0, B - Math.sqrt(Math.max(0, B * B - C))) : 0;
      vd.copy(o.f).multiplyScalar(x - PD[3] * u).addScaledVector(o.p, y - PD[4] * u).addScaledVector(o.th, z).normalize(); qa.setFromUnitVectors(o.thumb, vd); qb.fromArray(t4).slerp(qa, pinch).toArray(f.L, 4 * i + 8);
    }
  }
  /* The line along the last joints of the bent fingers, on the hand's own axes: out = [along, palm, thumb] of the point `back` before the fingertips and `up` off them (metres at standard size), then its direction [along, palm] */
  pad(f, side, a, b, back, up, out) {
    const o = f.v.limb[0][side], J = o.kn, x5 = o.md[0] - J[0], y5 = o.md[1] - J[1], ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(a + b), sb = Math.sin(a + b), tx = o.tip[0] - o.md[0], ty = o.tip[1] - o.md[1], l = Math.sqrt(tx * tx + ty * ty), dx = (tx * cb - ty * sb) / l, dy = (tx * sb + ty * cb) / l, t = l - back * o.k, h = up * o.k;
    out[0] = J[0] + x5 * ca - y5 * sa + dx * t - dy * h; out[1] = J[1] + x5 * sa + y5 * ca + dy * t + dx * h; out[2] = o.tip[2] * .5; out[3] = dx; out[4] = dy; return out;
  }
  /* write the posed bones: matrices that take rest positions to posed positions */
  commit(f) {
    this.rows.add(f.row); const D = this.data, G = f.G, P = f.P, J = f.v.J, arms = !!f.v.limb; let o = f.row * W * 4;
    for (let i = 0; i < (arms ? NS : NB); i++, o += 12) {
      let j = i, x = G[4 * i], y = G[4 * i + 1], z = G[4 * i + 2], w = G[4 * i + 3];
      if (i >= NB) { const h = f.v.limb[0][i - NB]; j = h.i + 1; if (f.lod === 2) { x = G[4 * j]; y = G[4 * j + 1]; z = G[4 * j + 2]; w = G[4 * j + 3]; } else { qa.set(G[4 * j], G[4 * j + 1], G[4 * j + 2], G[4 * j + 3]); roll(qb, qa, qc.set(G[4 * j + 4], G[4 * j + 5], G[4 * j + 6], G[4 * j + 7]), h.f); qa.multiply(qb.slerp(ID, .06)); x = qa.x; y = qa.y; z = qa.z; w = qa.w; } }       // the forearm as it lies near the wrist: rolled with the hand, not bent
      const a = 1 - 2 * (y * y + z * z), b = 2 * (x * y - z * w), c = 2 * (x * z + y * w), d = 2 * (x * y + z * w), e = 1 - 2 * (x * x + z * z), g = 2 * (y * z - x * w), h = 2 * (x * z - y * w), k = 2 * (y * z + x * w), l = 1 - 2 * (x * x + y * y), X = J[3 * j], Y = J[3 * j + 1], Z = J[3 * j + 2];
      if (f.bare && i < NB) { let w = 0; for (const q of f.v.limb[0]) if (i > q.i + 1 && i < q.i + 6) w = q.i + 2; if (w) { D.fill(0, o, o + 12); D[o + 3] = P[3 * w]; D[o + 7] = P[3 * w + 1]; D[o + 11] = P[3 * w + 2]; continue; } }      // other hands sit on these wrists: ours drawn together to a point
      D[o] = a; D[o + 1] = b; D[o + 2] = c; D[o + 3] = P[3 * j] - (a * X + b * Y + c * Z); D[o + 4] = d; D[o + 5] = e; D[o + 6] = g; D[o + 7] = P[3 * j + 1] - (d * X + e * Y + g * Z); D[o + 8] = h; D[o + 9] = k; D[o + 10] = l; D[o + 11] = P[3 * j + 2] - (h * X + k * Y + l * Z);
    }
    this.dirty = true;
  }
  /* once per model, on its buffers: spread the roll of the forearm between elbow and wrist, lay the splayed fingers side by side, and note where the finger and thumb tips are */
  /* tips: where finger and thumb end, worked out beforehand when the closest shape is not here yet */
  hands(v, geos, tips) {
    const J = v.J, at = (o, b, q) => { va.set(J[3 * b], J[3 * b + 1], J[3 * b + 2]).sub(q); return [va.dot(o.f), va.dot(o.p), va.dot(o.th)]; };
    for (const o of v.limb[0]) {
      const i = o.i, wr = new THREE.Vector3(J[3 * i + 6], J[3 * i + 7], J[3 * i + 8]), el = new THREE.Vector3(J[3 * i + 3], J[3 * i + 4], J[3 * i + 5]), ax = wr.clone().sub(el), len = ax.length(); ax.multiplyScalar(1 / len); o.kn = at(o, i + 3, wr); o.md = at(o, i + 4, wr); o.tj = at(o, i + 5, wr); const f = o.f, p = o.p, th = o.th, e0 = el.dot(ax), plain = v.name === 'driver', k = o.k = o.kn[0] / .11, tip = [0, 0, 0, 0], tb = [0, 0, 0, 0];
      for (const g of geos) {
        const P = g.position.array, N = g.normal.array, I = g.aSi.array, S = g.aSw.array, M = g.aMisc.array, first = !tips && g === geos[0], n = P.length / 3; if (first) { tip.fill(0); tb.fill(0); } ENDS.length = 0; const far = [0, 0, 0, 0];
        for (let c = touched(I, S, n, i + 1, i + 5), at = 0; at < c; at++) {
          const q = LIST[at]; let lo = -1, free = -1, fw = 0, tw = 0; for (let s = 0; s < 4; s++) { const b = I[4 * q + s], c = S[4 * q + s]; if (!c) free = s; else if (b === i + 1) lo = s; else if (b === i + 3 || b === i + 4) fw += c; else if (b === i + 5) tw += c; }
          let X = P[3 * q], Y = P[3 * q + 1], Z = P[3 * q + 2];
          if (lo >= 0) { const u = clamp((X * ax.x + Y * ax.y + Z * ax.z - e0) / len, 0, 1), a = 4 * q + lo, m = Math.round(S[a] * u); if (m) { if (m === S[a]) I[a] = NB + o.side; else if (free >= 0) { S[a] -= m; S[4 * q + free] = m; I[4 * q + free] = NB + o.side; } else if (u > .5) I[a] = NB + o.side; }
            if (u > .6 && !plain && M[4 * q] >> 4 !== 1) { const h = .024 * k * Math.min(1, (u - .6) / .3); P[3 * q] = X + ax.x * h; P[3 * q + 1] = Y + ax.y * h; P[3 * q + 2] = Z + ax.z * h; } }      // sleeves come down over the wrist
          if (!plain && M[4 * q] >> 4 === 1) {                         // skin
            const a = (X - wr.x) * ax.x + (Y - wr.y) * ax.y + (Z - wr.z) * ax.z; if (fw || tw || a > -.006 * k) M[4 * q + 1] = Math.max(M[4 * q + 1], 165);      // no black corners between fingers that were baked closed
            if (!fw && a > -.007 * k && a < .021 * k && tw < 60) {     // the hand ends at the wrist: carry its open edge on up the sleeve, held by the forearm, so that no gap opens when the wrist bends
              const h = a * .7 + .042 * k, c = .92, x = X - wr.x - ax.x * a, y = Y - wr.y - ax.y * a, z = Z - wr.z - ax.z * a; P[3 * q] = wr.x + ax.x * (a - h) + x * c; P[3 * q + 1] = wr.y + ax.y * (a - h) + y * c; P[3 * q + 2] = wr.z + ax.z * (a - h) + z * c; for (let s = 0; s < 4; s++) S[4 * q + s] = 0; S[4 * q] = 255; I[4 * q] = NB + o.side; continue;
            }
          }
          if (fw || tw > 200) {
            X -= wr.x; Y -= wr.y; Z -= wr.z; let x = X * f.x + Y * f.y + Z * f.z, y = X * p.x + Y * p.y + Z * p.z, z = X * th.x + Y * th.y + Z * th.z; const u = fw / 255;
            if (fw && !plain) {                                        // which finger: they leave the knuckles as four lines
              let b = 0, bd = 9; for (let s = 0; s < 4; s++) { const e = Math.abs(z - k * (FING[s][0] + FING[s][1] * Math.max(0, x / k - .105))); if (e < bd) { bd = e; b = s; } } const F = FING[b], t = u * clamp((x / k - .095) / .02, 0, 1), a = -Math.atan(F[1]) * .82 * t, c = F[2] * t, dx = x - .1 * k, dz = z - F[0] * k, C = Math.cos(a), D = Math.sin(a), cc = Math.cos(c), cs = Math.sin(c), ex = dx * C - dz * D;
              x = .1 * k + ex * cc - y * cs; y = ex * cs + y * cc; z = F[0] * k * (1 - .06 * t) + dx * D + dz * C; if (u > .9 && x > .14 * k) { ENDS.push(q, b, x, y, z); far[b] = Math.max(far[b], x); } P[3 * q] = f.x * x + p.x * y + th.x * z + wr.x; P[3 * q + 1] = f.y * x + p.y * y + th.y * z + wr.y; P[3 * q + 2] = f.z * x + p.z * y + th.z * z + wr.z;
              const X1 = N[4 * q], Y1 = N[4 * q + 1], Z1 = N[4 * q + 2], n0 = X1 * f.x + Y1 * f.y + Z1 * f.z, n1 = X1 * p.x + Y1 * p.y + Z1 * p.z, n2 = X1 * th.x + Y1 * th.y + Z1 * th.z, m0 = n0 * C - n2 * D, nx = m0 * cc - n1 * cs, ny = m0 * cs + n1 * cc, nz = n0 * D + n2 * C;
              N[4 * q] = clamp(f.x * nx + p.x * ny + th.x * nz, -127, 127); N[4 * q + 1] = clamp(f.y * nx + p.y * ny + th.y * nz, -127, 127); N[4 * q + 2] = clamp(f.z * nx + p.z * ny + th.z * nz, -127, 127);
            }
            if (first && u > .8 && z > -.006 * k && x > .165 * k) { const e = x * x * x * x * x * x * x * x; tip[0] += x * e; tip[1] += y * e; tip[2] += z * e; tip[3] += e; } if (first && tw > 200) { const e = (x + y + z) ** 12; tb[0] += x * e; tb[1] += y * e; tb[2] += z * e; tb[3] += e; }
          }
        }
        for (let b = 0; b < 4; b++) {                                    // the scanned fingers end as if sawn off: draw the last centimetre in to a rounded tip
          let y = 0, z = 0, n = 0; const l = .011 * k; for (let a = 0; a < ENDS.length; a += 5) if (ENDS[a + 1] === b && ENDS[a + 2] > far[b] - l) { y += ENDS[a + 3]; z += ENDS[a + 4]; n++; } if (n < 4) continue; y /= n; z /= n;
          for (let a = 0; a < ENDS.length; a += 5) { const c = (ENDS[a + 2] - far[b]) / l + 1; if (ENDS[a + 1] !== b || c <= 0) continue; const q = 3 * ENDS[a], w = .5 * c * c, dy = (y - ENDS[a + 3]) * w, dz = (z - ENDS[a + 4]) * w; P[q] += p.x * dy + th.x * dz; P[q + 1] += p.y * dy + th.y * dz; P[q + 2] += p.z * dy + th.z * dz; }
        }
      }
      if (tips) { const t = tips[o.side]; o.tip = t.tip; o.tl = t.tl; o.thumb = new THREE.Vector3(...t.thumb); continue; }
      o.tip = tip[3] ? tip.map(q => q / tip[3]) : [.19 * k, .033 * k, .03 * k]; const T = tb[3] ? tb.map(q => q / tb[3]) : [.1 * k, .05 * k, .087 * k]; vb.copy(o.f).multiplyScalar(T[0] - o.tj[0]).addScaledVector(o.p, T[1] - o.tj[1]).addScaledVector(o.th, T[2] - o.tj[2]); o.tl = vb.length(); o.thumb = vb.clone().normalize();
    }
  }
  rigid(f) { if (f.still) return; f.still = true; this.rows.add(f.row); for (let i = 0; i < NS; i++) { const o = (f.row * W + 3 * i) * 4, D = this.data; D.fill(0, o, o + 12); D[o] = D[o + 5] = D[o + 10] = 1; } this.dirty = true; }
  /* m is a Matrix4 in world space, or in the space of the bus body when inside */
  place(f, m, lod, inside = false) {
    const M = inside ? this.inside : this.mesh; if (inside) M.setMatrixAt(f.row, m); else { const e = m.elements; m2.copy(m); m2.elements[12] = e[12] - this.origin.x; m2.elements[13] = e[13] - this.origin.y; m2.elements[14] = e[14] - this.origin.z; M.setMatrixAt(f.row, m2); }
    if (f.vis && f.vis !== M) this.hide(f); const n = Math.min(lod, f.v.lod.length - 1), l = f.v.lod[n]; if (f.lod !== n || !f.vis) { f.lod = n; M.setGeometryIdAt(f.row, l.id); } if (!f.vis) { f.vis = M; M.setVisibleAt(f.row, true); } this.stat[lod ? lod > 1 ? 'far' : 'mid' : 'near']++; this.stat.tris += l.tris;
  }
  hide(f) { if (f.vis) { f.vis.setVisibleAt(f.row, false); f.vis = null; } }
  begin() { const bus = this.ctx.mods.bus, b = bus && (bus.body || bus.root && bus.root.body); if (b && this.inside.parent !== b) b.add(this.inside); const c = this.ctx.camera; c.updateWorldMatrix(true, false); this.origin.setFromMatrixPosition(c.matrixWorld).round(); this.mesh.position.copy(this.origin); this.mesh.updateMatrixWorld(); const s = this.stat; s.near = s.mid = s.far = s.tris = 0; }
  /* only the rows of figures that moved go to the graphics card; the first time, or when there are many, the whole table does */
  end() { if (!this.dirty) return; const T = this.tex; T.clearUpdateRanges(); if (this.sent && this.rows.size && this.rows.size <= 48) for (const r of this.rows) T.addUpdateRange(r * W * 4, W * 4); T.needsUpdate = true; this.dirty = false; }
}
const ENDS = [], PD = [0, 0, 0, 1, 0], LIST = new Uint16Array(65536);
/* the vertices that hang on bones a to b */
function touched(I, S, n, a, b) { let c = 0; for (let q = 0; q < n; q++) for (let j = 4 * q, e = j + 4; j < e; j++) if (I[j] >= a && I[j] <= b && S[j] > 0) { LIST[c++] = q; break; } return c; }
const ID = new THREE.Quaternion(), SWING = 9 * DEG, WR = { r: 0, b: 0, t: 0 };
const FING = [[.031, .26, -.02], [.0085, .06, 0], [-.012, -.17, .05], [-.031, -.36, -.12]];        // index to little finger in a hand of standard size: sideways place at the knuckle, slope outwards, extra bend
/* past a, ease towards the limit m */
const soft = (x, a, m) => { const u = Math.abs(x); return u <= a ? x : Math.sign(x) * (a + (m - a) * (1 - Math.exp((a - u) / (m - a)))); };
/* two bones to the offset sD (shortened if out of reach); the joint points along pole, swung by psi about the line to the target. Gives sE, sK (first and second bone) and sN (hinge) */
function bend(o, pole, psi, l2 = o.l2, spare = 0) {
  let l = sD.length(); const mx = spare ? Math.sqrt(o.l1 * o.l1 + l2 * l2 + 2 * o.l1 * l2 * Math.cos(spare)) : (o.l1 + l2) * .998, mn = Math.abs(o.l1 - l2) * 1.05 + .02; if (l > mx) { sD.multiplyScalar(mx / l); l = mx; } if (l < mn) { sD.multiplyScalar(mn / l); l = mn; } vf.copy(sD).multiplyScalar(1 / l);
  const c = clamp((o.l1 * o.l1 + l * l - l2 * l2) / (2 * o.l1 * l), -1, 1), s = Math.sqrt(1 - c * c); sd.copy(pole).addScaledVector(vf, -pole.dot(vf)); if (sd.lengthSq() < 1e-6) sd.set(0, -1, 0).addScaledVector(vf, vf.y); sd.normalize(); if (psi) { vg.crossVectors(vf, sd); sd.multiplyScalar(Math.cos(psi)).addScaledVector(vg, Math.sin(psi)); }
  sE.copy(vf).multiplyScalar(c * o.l1).addScaledVector(sd, s * o.l1); sK.copy(sD).sub(sE); sN.crossVectors(sE, sD).normalize();
}
const tilt = x => x > 0 ? soft(x, .15, .24) : soft(x, .28, .42);
/* the same for a point of the hand: with the wrist's angles settled, forearm and hand are one stiff piece from the elbow to that point */
function land(o, pole, psi, r, b, t, h) {
  const C = Math.cos(r), S = Math.sin(r), cb = Math.cos(b), sb = Math.sin(b), ct = Math.cos(t), st = Math.sin(t), d0 = ct * cb, d1 = ct * sb * C - st * S, d2 = ct * sb * S + st * C, p0 = -sb, p1 = cb * C, p2 = cb * S;
  const c0 = o.l2 + d0 * h[0] + p0 * h[1] + (d1 * p2 - d2 * p1) * h[2], c1 = d1 * h[0] + p1 * h[1] + (d2 * p0 - d0 * p2) * h[2], c2 = d2 * h[0] + p2 * h[1] + (d0 * p1 - d1 * p0) * h[2], l = Math.sqrt(c0 * c0 + c1 * c1 + c2 * c2), u = Math.asin(clamp(c1 / l, -1, 1)), g = Math.max(0, Math.atan2(c2, c0));
  sD.copy(tg); bend(o, pole, psi, l, Math.sqrt(u * u + g * g) + .1); sK.normalize(); vd.copy(sE).normalize(); const cs = vd.dot(sK), sn = Math.max(.05, Math.sqrt(1 - cs * cs)), x = c1 / l, y = -x * cs / sn, z = Math.sqrt(Math.max(0, 1 - x * x - y * y)); ve.crossVectors(sK, vd).normalize(); vd.addScaledVector(sK, -cs).normalize();
  sP.copy(sK).multiplyScalar(x).addScaledVector(vd, y).addScaledVector(ve, o.side ? z : -z).normalize(); sK.multiplyScalar(l).addScaledVector(sP, -c1); vf.crossVectors(sK, sP); sK.multiplyScalar(c0).addScaledVector(vf, o.side ? -c2 : c2).normalize(); sK.addScaledVector(sP, -sK.dot(sP)).normalize(); sN.copy(sP); if (o.side) sN.negate(); sD.copy(sE).addScaledVector(sK, o.l2); if (o.side) sT.crossVectors(sK, sP); else sT.crossVectors(sP, sK);
}
/* the forearm at rest between palm up and palm down: sP where the palm faces (inwards), sT where the thumb points */
const side3 = o => { sK.normalize(); sP.copy(sN); if (o.side) { sP.negate(); sT.crossVectors(sK, sP); } else sT.crossVectors(sP, sK); };
/* what the wished hand (wd fingers, wp palm) asks of the forearm: r roll (+ palm up), b bend towards the palm, t tilt towards the thumb */
function wrist(o) {
  const c = wd.dot(sK), g = wp.dot(sK) / Math.max(.05, 1 + c); vg.copy(wp).addScaledVector(wd, -g).addScaledVector(sK, -g); const a = vg.dot(sP), b = vg.dot(sT), n = Math.sqrt(a * a + b * b) || 1, C = a / n, S = b / n, p = wd.dot(sP), t = wd.dot(sT);
  WR.r = Math.atan2(S, C); WR.b = Math.atan2(p * C + t * S, c); WR.t = Math.asin(clamp(t * C - p * S, -1, 1));
}
function turnHand(o, r, b, t) { const C = Math.cos(r), S = Math.sin(r), cb = Math.cos(b), sb = Math.sin(b), ct = Math.cos(t), st = Math.sin(t); hd.copy(sK).multiplyScalar(ct * cb).addScaledVector(sP, ct * sb * C - st * S).addScaledVector(sT, ct * sb * S + st * C); hp.copy(sK).multiplyScalar(-sb).addScaledVector(sP, cb * C).addScaledVector(sT, cb * S); if (o.side) ht.crossVectors(hd, hp); else ht.crossVectors(hp, hd); }
/* how far a hand held as wished would strain this arm with the elbow swung by psi */
function strain(o, pole, psi) { sD.copy(tg).sub(off); bend(o, pole, psi); side3(o); wrist(o); const a = Math.max(0, Math.abs(WR.r) - 1), b = Math.max(0, Math.abs(WR.b) - .35), t = Math.max(0, WR.t > 0 ? WR.t - .12 : -WR.t - .25); return a * a + 2 * b * b + 2 * t * t + (a + b + t ? .02 * psi * psi : 0); }
/* the part of the turn from a to b that is about the axis */
function roll(out, a, b, ax) { out.copy(a).conjugate().multiply(b); const p = out.x * ax.x + out.y * ax.y + out.z * ax.z; out.set(ax.x * p, ax.y * p, ax.z * p, out.w); if (out.w < 0) out.set(-out.x, -out.y, -out.z, -out.w); return out.lengthSq() < 1e-9 ? out.identity() : out.normalize(); }

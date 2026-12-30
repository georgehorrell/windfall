/* Teddington Lock from Ferry Road to the Ham bank: the suspension and girder footbridges, island, lock, weir, pontoons, boats and the wood beyond.
   Structures are modelled offline (tools/riverside_river_model.mjs), banks and tree crowns come from the laser survey (tools/riverside_river_bake.py).
   Everything hangs on one home cell, in four pieces for culling. Borrows the buildings' and the ground's materials and the trees' sprite sheet, so it adds no textures. */
import * as THREE from 'three';
import { gz, gzJson } from '../core/data.js';
import { letGoOf } from '../core/letgo.js';
import { rng } from '../core/geo.js';
import { shadeGround } from './ground_shade.js';
import { farMaterial, farDepth } from './nature_mat.js';
const HOME = [2, 0], OX = 625, OY = 125, DN = 3.87, F = 'assets/riverside_river';
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
/* points along each piece; the nearest one decides how much small detail is drawn */
const SPINE = { bridge: [[545, -34], [560, -26], [573, -18], [581, 5], [589, 26], [598, 55], [607, 76], [612, 92]], marina: [[540, 0], [552, 0], [575, 24], [625, 5], [525, 48], [490, 66]], lock: [[491, 149], [447, 161], [410, 205], [345, 255], [350, 150], [495, 105]], weir: [[560, 120], [620, 95], [700, 60], [730, 10], [780, -10], [815, -40], [840, -75], [800, 10]] };

function unpack(buf) {
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), o = 4 + n;
  const p16 = ([at, len], k, f) => { const N = len / 2, n = N / k, b = new Uint8Array(buf, o + at, len), r = new Float32Array(N); for (let c = 0; c < k; c++) { let v = 0; for (let i = 0, q = c * n; i < n; i++, q++) { v = v + (b[q] | b[N + q] << 8) << 16 >> 16; r[i * k + c] = v / f; } } return r; };
  const p8 = ([at, len], T) => { const n = len / 4, b = new Uint8Array(buf, o + at, len), r = new Uint8Array(len); for (let c = 0; c < 4; c++) { let v = 0; for (let i = 0, q = c * n; i < n; i++, q++) { v = v + b[q] & 255; r[i * 4 + c] = v; } } return T ? new T(r.buffer) : r; };
  const idx = ([at, len], nv) => { const m = len / 3, b = new Uint8Array(buf, o + at, len), r = new (nv > 65535 ? Uint32Array : Uint16Array)(m); for (let i = 0; i < m; i++) { const z = b[i] | b[m + i] << 8 | b[2 * m + i] << 16; r[i] = (z >>> 1 ^ -(z & 1)) + (i % 3 ? r[i - 1] : i ? r[i - 3] : 0); } return r; };
  return { head, geom(s) { const g = new THREE.BufferGeometry(), A = (k, a, n, norm) => g.setAttribute(k, new THREE.BufferAttribute(a, n, norm)); A('position', p16(s.p, 3, 100), 3); A('normal', p8(s.nr, Int8Array), 4, true); A('aUv', p16(s.uv, 2, 50), 2); A('aC', p8(s.c), 4, true); A('aD', p8(s.d), 4); if (s.s) A('aS', p16(s.s, 2, 100), 2);
    g.setIndex(new THREE.BufferAttribute(idx(s.i, s.n), 1)); const q = s.part; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(q[4], q[5], q[6]), q[7]); g.userData.shared = true; return letGoOf(g); } };
}

export async function create(ctx) {
  const height = ctx.data.height, base = await gzJson(F + '.json.gz');
  const line = a => { const r = []; for (let i = 0; i < a.length; i += 3) r.push([a[i] / 100, a[i + 1] / 100, a[i + 2] / 100]); return r; }, near = line(base.near), far = line(base.far);
  const on = (L, x) => { if (x <= L[0][0]) return L[0]; for (let i = 0; i + 1 < L.length; i++) if (L[i + 1][0] >= x) { const t = (x - L[i][0]) / (L[i + 1][0] - L[i][0] || 1); return [x, lerp(L[i][1], L[i + 1][1], t), lerp(L[i][2], L[i + 1][2], t)]; } return L[L.length - 1]; };
  let model = null, live = 0, making = null, kit = null, solid = [];
  const tint = { uTime: { value: 0 }, uFoam: { value: null } }, lampMat = new THREE.MeshStandardMaterial({ color: 0x8c8a82, emissive: 0xffd9a0, emissiveIntensity: 0, roughness: .5 });
  const plain = () => { const m = new THREE.MeshStandardMaterial({ roughness: .8 }); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aC; varying vec3 vCol;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCol = pow( aC.rgb, vec3( 2.2 ) );'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCol;').replace('#include <map_fragment>', 'diffuseColor.rgb = vCol;'); }; m.customProgramCacheKey = () => 'riverside-plain'; return m; };

  /* ---- land: islands as surveyed, and strips along both banks that run down into whatever the terrain grid says behind them */
  function land() {
    const P = [], K = [], tri = (a, b, c, k, an = 0, ti = 128) => { for (const p of [a, b, c]) { P.push(p[0] - OX, p[2], OY - p[1]); K.push(k, an, ti, 0); } };
    for (const n in base.land) { const L = base.land[n], v = i => [L.v[3 * i] / 100, L.v[3 * i + 1] / 100, L.v[3 * i + 2] / 100]; for (let i = 0; i < L.t.length; i += 4) tri(v(L.t[i]), v(L.t[i + 1]), v(L.t[i + 2]), L.t[i + 3], n === 'apron' ? 52 : 50); }
    const strip = (L, x0, x1, sg, rows) => {                        // rows: [distance from the edge, rise over the edge or null = down to the terrain, kind up to the next row]
      const pts = [on(L, x0)]; for (const p of L) if (p[0] > x0 + .5 && p[0] < x1 - .5) pts.push(p); pts.push(on(L, x1)); const Q = []; for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 7)); for (let k = 0; k < n; k++) Q.push(a.map((v, j) => lerp(v, b[j], k / n))); } Q.push(pts[pts.length - 1]);
      const T = Q.map((p, i) => { const a = Q[Math.max(0, i - 2)], b = Q[Math.min(Q.length - 1, i + 2)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / l * sg, (b[0] - a[0]) / l * sg]; return rows.map(r => { const x = p[0] + n[0] * r[0], y = p[1] + n[1] * r[0]; return [x, y, r[1] === null ? height(x, y) - .06 : r[1] < -9 ? r[1] + 100 : p[2] + r[1]]; }); });
      for (let i = 0; i + 1 < T.length; i++) { const an = Math.round(((Math.atan2(Q[i + 1][1] - Q[i][1], Q[i + 1][0] - Q[i][0]) / Math.PI % 1) + 1) % 1 * 64) % 64; for (let j = 0; j + 1 < rows.length; j++) { const a = T[i][j], b = T[i + 1][j], c = T[i + 1][j + 1], d = T[i][j + 1], k = rows[j][2]; if (sg > 0) { tri(a, b, c, k, an); tri(a, c, d, k, an); } else { tri(b, a, d, k, an); tri(b, d, c, k, an); } } }
    };
    strip(far, 327, 491, 1, [[0, 0, 12], [.8, .02, 8], [4.6, .34, 5], [10.4, .4, 8], [34, .5, 9], [48, null, 9]]);
    strip(far, 491, 612, 1, [[0, 0, 12], [.5, 0, 9], [1.3, .02, 5], [5, .05, 9], [15, .35, 9], [32, null, 9]]); strip(far, 612, 903, 1, [[0, 0, 12], [1.2, 0, 8], [3.2, .05, 5], [6, .1, 9], [16, .45, 9], [34, null, 9]]);
    strip(near, 338, 446, -1, [[0, 0, 12], [.5, 0, 8], [4, .02, 8], [11, null, 8]]); strip(near, 446, 506, -1, [[0, 0, 8], [4, .02, 8], [10, null, 8]]); strip(near, 506, 538, -1, [[0, .1, 5], [3.4, .1, 5], [7, null, 5]]);
    strip(near, 538, 587.2, -1, [[-7.5, -96.9, 7], [-2, -95.75, 7], [1.2, -.25, 9], [4.5, 0, 8], [10, null, 8]]); strip(near, 587.2, 722, -1, [[0, 0, 4], [4.4, 0, 8], [10, null, 8]]); strip(near, 722, 900, -1, [[-3, -96.7, 9], [1.5, -.2, 9], [6, 0, 9], [14, null, 9]]);
    /* grass between the slip and the ramp, and the shoulder on its other side */
    { const S = [[542.9, -35.3, 5.12], [547.7, -31, 4.9], [550.8, -28.7, 4.62], [557, -21.2, 3.7], [563.3, -13.8, 2.65], [566, -10.6, 2.1]], R = [[546.5, -36.6, 5.3], [552.2, -31, 5.25], [555.6, -28.8, 5.2], [562.3, -24.6, 4.6], [568.3, -20.4, 3.6], [571.5, -15, 2.2]], O = [[539, -31.6, 5.25], [541.2, -24.6, 5.15], [544.6, -21, 4.9], [550.4, -14.8, 3.7], [556, -9.4, 2.6], [559, -6.5, 1.9]];
      for (let i = 0; i + 1 < S.length; i++) { const e = (p, s) => [p[0] + 1.98 * s, p[1] - 1.69 * s, p[2] + .02]; for (const [Q, s] of [[R, 1], [O, -1]]) { const a = e(S[i], s), b = e(S[i + 1], s), c = Q[i + 1], d = Q[i], k = i > 2 ? 10 : 9; if (s < 0) { tri(a, b, c, k, 0, 110); tri(a, c, d, k, 0, 110); } else { tri(b, a, d, k, 0, 110); tri(b, d, c, k, 0, 110); } } } }
    const g = new THREE.BufferGeometry(), n = P.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('gk', new THREE.BufferAttribute(new Uint8Array(K), 4)); g.computeVertexNormals(); g.userData.shared = true;
    const blank = new THREE.DataTexture(new Uint8Array([120, 128, 70, 255]), 1, 1); blank.needsUpdate = true; const U = ctx.mods.ground?.uniforms, m = U ? shadeGround(new THREE.MeshStandardMaterial(), U, blank) : new THREE.MeshStandardMaterial({ color: 0x4a5a30 }), o = new THREE.Mesh(g, m); o.receiveShadow = true; o.name = 'riverside land'; o.userData.own = [blank, m]; return o;
  }
  /* ---- white water: a sheet over each sill, then a boiling apron that thins out downstream */
  function foam(rows) {
    const P = [], N = [], U = [], I = [], r = rng(5);
    for (const [x0, y0, x1, y1, nx, ny, top, foot, L, S] of rows) {
      const l = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.ceil(l / 1.6)), D = [0, .35, .8, 1.3, 2.2, 3.6, 5.6, L * .75, L].filter((d, i) => i < 6 || d > 3.6), o = P.length / 3, w = D.length;
      for (let i = 0; i <= n; i++) for (let j = 0; j < w; j++) { const d = D[j], t = i / n, hump = j > 2 && j < w - 1 ? .24 * S * Math.exp(-(((d - 2.4) / 1.8) ** 2)) * (.3 + r()) : 0, z = j === 0 ? top + .03 : j === 1 ? top - .02 : j === 2 ? lerp(top, foot, .75) : foot + .07 + hump; P.push(x0 + (x1 - x0) * t + nx * d - OX, z, OY - (y0 + (y1 - y0) * t + ny * d)); N.push(nx * (j < 3 ? .5 : (r() - .5) * .3), .8, -ny * (j < 3 ? .5 : (r() - .5) * .3)); U.push(l * t, d, d / L, S * (i === 0 || i === n ? .5 : 1)); }
      const f = (x1 - x0) * ny - (y1 - y0) * nx > 0; for (let i = 0; i < n; i++) for (let j = 0; j + 1 < w; j++) { const a = o + i * w + j, b = a + w, c = b + 1, d = a + 1; f ? I.push(a, b, c, a, c, d) : I.push(a, c, b, a, d, c); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(U, 4)); g.setIndex(I); g.computeBoundingSphere(); g.userData.shared = true;
    const m = new THREE.MeshStandardMaterial({ color: 0xccd4d4, roughness: .75, transparent: true, depthWrite: false, side: THREE.DoubleSide }), G = ctx.mods.ground?.uniforms; if (G) tint.uFoam = G.uNoise; else { const t = new THREE.DataTexture(new Uint8Array(256 * 4).map(() => Math.random() * 255), 16, 16); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; tint.uFoam.value = t; }
    m.onBeforeCompile = s => { Object.assign(s.uniforms, tint); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aF; varying vec4 vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvF = aF;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vF; uniform sampler2D uFoam; uniform float uTime;').replace('#include <map_fragment>', `{ float d = vF.y, sheet = 1. - smoothstep( .8, 1.4, d ), t = uTime; vec2 p = vF.xy;
  float a = texture2D( uFoam, vec2( p.x * .11, p.y * .045 - t * .16 ) ).r, b = texture2D( uFoam, p * vec2( .05, .035 ) - vec2( t * .013, t * .045 ) ).g, c = texture2D( uFoam, p * .021 - vec2( 0., t * .022 ) ).b, e = texture2D( uFoam, p * .19 + vec2( t * .05, - t * .08 ) ).r;
  float fall = smoothstep( .1, .62, a ) * .5 + .5, boil = smoothstep( .0, .3, b * .55 + e * .3 + c * .35 - .12 - vF.z * .55 ) * ( 1. - smoothstep( .55, 1., vF.z ) );
  float k = mix( boil, fall, sheet ); diffuseColor.a = clamp( k * vF.w, 0., 1. ) * smoothstep( 0., .12, d + .06 ); diffuseColor.rgb *= mix( .62, 1., clamp( e * .8 + .35, 0., 1. ) ); if ( diffuseColor.a < .02 ) discard; }`); }; m.customProgramCacheKey = () => 'riverside-foam';
    const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.renderOrder = 2; o.name = 'riverside foam'; o.userData.own = [m]; return o;
  }
  /* ---- the woods, on the trees module's own sprite sheet; trees it already has stand aside for nothing: ours step back */
  const WOOD = [3, 3, 6, 2, 2, 13, 9, 9, 4, 11, 8, 3, 7, 11, 2], ISLE = [9, 9, 9, 3, 2, 6, 11, 11, 13, 9, 7], BUSH = [11, 12, 13, 9, 3, 11, 12, 6], HUE = [[.62, .8, .55], [.82, .86, .6], [.52, .66, .5], [1, .92, .7], [.72, .84, .56]];
  function woods() {
    const sp = ctx.mods.nature?.species; if (!sp) return null; const T = [], a = base.trees, top = far.reduce((q, p) => q + p[2], 0) / far.length;
    for (let i = 0; i < a.length; i += 4) {
      const x = a[i] / 10, y = a[i + 1] / 10, h = a[i + 2] / 10, bush = a[i + 3], r = rng(i * 7919 + 13), e = on(far, x), d = y - e[1], isle = d < -4, g = height(x, y), z = isle ? (x < 500 ? 5.75 : 5.6) : d < 15 ? e[2] + .2 : lerp(e[2] + .3, g, clamp((d - 15) / 18, 0, 1));
      const S = (bush ? BUSH : isle ? ISLE : WOOD), s = Math.min(sp.length - 1, S[r() * S.length | 0]), c = HUE[r() * 5 | 0], v = .72 + r() * .36, k = (h * (isle ? 1.22 : 1.12) + .8) / sp[s].h, w = sp[s].w * (bush ? 1.5 + r() * .5 : clamp(1.35 - h * .018, .9, 1.3)); T.push({ x, y: -y, z: z - (bush ? h * .16 : .15), k, yaw: r() * 6.283, s, w, h: sp[s].h * 1.01, c: [c[0] * v, c[1] * v, c[2] * v], d: 0, off: false });
    }
    const n = T.length, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.userData.shared = true;
    const at = ['iA', 'iB', 'iT'].map(k => { const b = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); return b; }), M = farMaterial(), m = new THREE.Mesh(g, M); M.depthWrite = true; M.alphaTest = .3; m.receiveShadow = true; m.renderOrder = -6; /* writes depth: otherwise the hazed trees behind the wood are painted over it, sky-coloured */ m.name = 'riverside trees'; m.frustumCulled = false;
    const c = new THREE.Mesh(g, new THREE.MeshBasicMaterial()); c.castShadow = true; c.customDepthMaterial = farDepth(); c.layers.set(3); c.frustumCulled = false; c.name = 'riverside tree shadows'; m.userData.own = [m.material]; c.userData.own = [c.material, c.customDepthMaterial]; return { T, g, at, m, c, p: new THREE.Vector3(1e9, 0, 0), sig: -1 };
  }
  /* one small piece of each, kept for good: their shaders are ready before the lock comes near and stay when it is left behind */
  ctx.rehearse?.(() => { const G = new THREE.Group(), M = farMaterial(), t = new THREE.Mesh(new THREE.PlaneGeometry(.1, .1), M); t.geometry.deleteAttribute('uv'); M.depthWrite = true; M.alphaTest = .3; t.receiveShadow = true; G.add(foam([[0, 0, 1, 0, 0, 1, 1, 0, 4, 1]]), t); return G; });
  function sortWoods(w, p) {
    const N = ctx.mods.nature?.trees; let sig = 0; if (N) for (const [k, l] of N) sig += l.length + k.length; if (sig === w.sig && (p.x - w.p.x) ** 2 + (p.z - w.p.z) ** 2 < 144) return;
    if (sig !== w.sig) { w.sig = sig; const near = []; if (N) for (const k of ['1_0', '2_0', '3_0', '3_-1', '1_1', '2_1']) for (const t of N.get(k) || []) near.push(t); for (const t of w.T) t.off = near.some(q => Math.abs(q.x - t.x) < 3.6 && Math.abs(q.y - t.y) < 3.6); }
    w.p.copy(p); for (const t of w.T) t.d = (t.x - p.x) ** 2 + (t.y - p.z) ** 2; w.T.sort((a, b) => b.d - a.d); const [A, B, C] = w.at.map(a => a.array); let n = 0;
    for (const t of w.T) { if (t.off) continue; const i = n++ * 4; A[i] = t.x; A[i + 1] = t.z; A[i + 2] = t.y; A[i + 3] = t.k; B[i] = t.yaw; B[i + 1] = t.s; B[i + 2] = t.w; B[i + 3] = t.h; C[i] = t.c[0]; C[i + 1] = t.c[1]; C[i + 2] = t.c[2]; C[i + 3] = 1; } w.g.instanceCount = n; for (const a of w.at) a.needsUpdate = true;
  }
  function lampHeads(L) {
    const g = new THREE.BufferGeometry(), P = [], N = [], I = []; for (const [x, y, z, k] of L) { const b = new THREE.BoxGeometry(...(k === 2 ? [.3, .4, .3] : [.5, .1, .24])), o = P.length / 3; for (let i = 0; i < 24; i++) { P.push(b.attributes.position.getX(i) + x - OX, b.attributes.position.getY(i) + z, b.attributes.position.getZ(i) + OY - y); N.push(b.attributes.normal.getX(i), b.attributes.normal.getY(i), b.attributes.normal.getZ(i)); } for (const v of b.index.array) I.push(v + o); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); g.userData.shared = true; const o = new THREE.Mesh(g, lampMat); o.name = 'riverside lamps'; return o;
  }
  const eye = new THREE.Vector3();
  async function make() {
    const buf = await gz(F + '_model.bin.gz'), u = unpack(buf), M = ctx.mods.buildings?.materials, own = [], obj = []; solid = u.head.solid; const pause = () => new Promise(r => setTimeout(r, 0)); let flat = null; if (!M) own.push(flat = plain());
    for (const s of u.head.sites) for (const k of ['o', 'g']) { if (!s[k]) continue; await pause(); const g = u.geom(s[k]), q = s[k].part, m = new THREE.Mesh(g, M ? k === 'o' ? M.solid : M.detail : flat), S = SPINE[s.name] || []; m.position.set(s.x - OX, 0, OY - s.y); m.receiveShadow = true; m.castShadow = k === 'o'; m.name = 'riverside ' + s.name + (k === 'g' ? ' glass' : '');
      if (k === 'o') { m.onBeforeRender = (r, sc, cam) => { eye.setFromMatrixPosition(cam.matrixWorld); let d = 1e9; for (const p of S) d = Math.min(d, Math.hypot(eye.x - p[0], eye.z + p[1], eye.y - 6)); d *= 1.8 / cam.projectionMatrix.elements[5]; g.setDrawRange(0, d > 72 ? q[1] : d > 50 ? q[2] : q[3]); }; m.onBeforeShadow = () => g.setDrawRange(0, q[1]); m.onAfterShadow = () => g.setDrawRange(0, q[3]); } obj.push(m); }
    await pause(); obj.push(land()); await pause(); obj.push(foam(u.head.foam), lampHeads(u.head.lamps)); const w = woods(); if (w) { sortWoods(w, ctx.camera.position); obj.push(w.m, w.c); }
    return { obj, own, w, lamps: u.head.lamps };
  }
  function free() { if (!kit) return; for (const o of kit.obj) { o.geometry.dispose(); for (const d of o.userData.own || []) d.dispose(); } for (const m of kit.own) m.dispose(); ctx.mods.light?.setLights?.('riverside', null); kit = null; lit = false; }
  let lit = false;
  const api = {
    name: 'riverside_river',
    async loadCell(cx, cy) {
      if (cx !== HOME[0] || cy !== HOME[1]) return null; live++; try { kit ||= await (making ||= make().finally(() => { making = null; })); } catch (e) { live--; throw e; }
      const G = new THREE.Group(); G.name = 'riverside river'; G.position.set(OX, 0, -OY); for (const o of kit.obj) { const c = o.clone(false); c.userData = {}; if (o.customDepthMaterial) c.customDepthMaterial = o.customDepthMaterial; for (const k of ['onBeforeRender', 'onBeforeShadow', 'onAfterShadow']) if (Object.hasOwn(o, k)) c[k] = o[k]; c.matrixAutoUpdate = false; c.updateMatrix(); G.add(c); if (/trees|tree sh/.test(o.name)) { c.matrix.makeTranslation(-OX, 0, OY); } }
      G.updateMatrixWorld(true); G.matrixAutoUpdate = false; return G;
    },
    unloadCell(cx, cy, obj) { if (cx === HOME[0] && cy === HOME[1] && obj && --live <= 0) { live = 0; free(); } },
    /* water past the bank, the flood wall, the bridge ramp. The slip itself stays open down to the water's edge */
    blockedAt(x, y) {
      if (x < 330 || x > 905 || y < -120 || y > 285) return false; for (const [a, b, c, d, w] of solid) { const ux = c - a, uy = d - b, t = clamp(((x - a) * ux + (y - b) * uy) / (ux * ux + uy * uy || 1), 0, 1); if (Math.hypot(x - a - ux * t, y - b - uy * t) < w) return true; }
      if (y < on(near, x)[1] + .4 || y > on(far, x)[1]) return false; const t = clamp(((x - 543) * 14 + (y + 35) * 14.5) / 406, 0, 1); return Math.hypot(x - 543 - 14 * t, y + 35 - 14.5 * t) > 2.1;
    },
    obstaclesNear(x, y, r, out = []) { if (x > 480 && x < 600 && y > -80 && y < 10) solid.forEach(([a, b, c, d, w], i) => { const cx = (a + c) / 2, cy = (b + d) / 2, l = Math.hypot(c - a, d - b); if (Math.hypot(cx - x, cy - y) < r + l / 2 && l < 40 && cy < 0) out.push({ id: 'river' + i, x: cx, y: cy, h: Math.atan2(d - b, c - a), len: l, wid: w * 2, v: 0, kind: 'wall', mass: Infinity }); }); return out; },
    update(dt, time) {
      if (!kit) return; tint.uTime.value = time % 1000; const L = ctx.mods.light, w = kit.w; lampMat.emissiveIntensity = L?.glow?.lamp ?? 0;
      if (!lit && L?.setLights) { lit = true; L.setLights('riverside', kit.lamps.map(([x, y, z, k]) => ({ x, y, reach: k === 2 ? 15 : 11, E: k === 2 ? 26 : 34, warm: k === 2 ? .8 : .5, kind: 'lamp', h: 0 }))); }
      if (w) sortWoods(w, ctx.camera.getWorldPosition(eye));
    },
    get model() { return kit; },
  };
  return api;
}

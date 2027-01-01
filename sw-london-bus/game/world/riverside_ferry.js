/* Ferry Road between the crossroads and the river: the tall houses, two riverside pubs with their terraces, the cottages, the boathouse and the flats beside it.
   Geometry comes ready made from tools/riverside_ferry_bake.mjs; walls and glass use the buildings module's own two materials, signs, tables, fences and leaves one of their own. */
import * as THREE from 'three';
import { gz } from '../core/data.js';
import { tex } from '../core/assets.js';
import { letGoOf } from '../core/letgo.js';
import { slices } from '../core/later.js';
import { cellKey, toCell } from '../core/geo.js';
const DIR = 'assets/riverside_ferry/', CELLS = new Set(['1_-1', '2_-1']);

function propsMaterial(U, map) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, map, alphaTest: .5 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aC, aM; varying vec4 vC, vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vC = aC; vS = aM;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vC, vS; uniform float uWet, uLamp;').replace('#include <map_fragment>', `
 vec4 q = texture2D( map, vMapUv ); float on = step( .5, vC.a ); vec3 pc = pow( vC.rgb, vec3( 2.2 ) ); if ( on > .5 && vS.a > .5 ) { vec2 tx = vMapUv * 1024.; float lod = .5 * log2( max( 1., max( dot( dFdx( tx ), dFdx( tx ) ), dot( dFdy( tx ), dFdy( tx ) ) ) ) ); q.a *= 1. + lod * .28; }
 diffuseColor = vec4( mix( pc, pc * q.rgb, on ), mix( 1., q.a, on ) ); diffuseColor.rgb *= 1. - .3 * uWet;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( vS.r, vS.r * .55, uWet );').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vS.g;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n if ( vS.a > .5 ) normal = normalize( vNormal );')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vS.b * uLamp * mix( 6., .9, on );');
  };
  m.customProgramCacheKey = () => 'riverside_ferry'; m.side = THREE.FrontSide; return m;
}
function leafDepth(map) { // shadows of leaves and signs keep their outline
  const m = new THREE.MeshDepthMaterial({ map, alphaTest: .5, side: THREE.DoubleSide });
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aC; varying float vK;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vK = aC.a;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vK;').replace('#include <map_fragment>', 'diffuseColor.a = vK > .5 ? texture2D( map, vMapUv ).a : 1.;'); };
  m.customProgramCacheKey = () => 'riverside_ferryD'; return m;
}
/* undo the byte planes and running differences written by the bake */
function plane(src, at, n, size, k, T) { const b = new Uint8Array(n * size), w = n / k; let o = at; for (let c = 0; c < k; c++) for (let y = 0; y < size; y++) for (let i = 0; i < w; i++) b[(i * k + c) * size + y] = src[o++]; const a = new T(b.buffer); for (let i = k; i < n; i++) a[i] += a[i - k]; return a; }

export async function create(ctx) {
  const U = { uWet: { value: 0 }, uLamp: { value: 0 } }, files = new Map();
  const [map, feet] = await Promise.all([tex(DIR + 'sheet.webp', { repeat: false, aniso: 6 }), fetch(DIR + 'footprints.json').then(r => r.json())]);
  const props = propsMaterial(U, map), depth = leafDepth(map), F = []; let own = null;
  for (const c in feet) for (const f of feet[c]) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const q = f.q; for (let i = 0; i < q.length; i += 2) { x0 = Math.min(x0, q[i]); x1 = Math.max(x1, q[i]); y0 = Math.min(y0, q[i + 1]); y1 = Math.max(y1, q[i + 1]); } F.push({ c, h: f.h, q, x0, y0, x1, y1 }); }
  /* thin and small footprints as boxes for the bus to hit; every one is immovable */
  const solid = F.map((f, i) => { const q = f.q; let L = 0, h = 0; for (let k = 0; k < q.length; k += 2) { const n = (k + 2) % q.length, l = Math.hypot(q[n] - q[k], q[n + 1] - q[k + 1]); if (l > L) { L = l; h = Math.atan2(q[n + 1] - q[k + 1], q[n] - q[k]); } } const c = Math.cos(h), s = Math.sin(h); let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let k = 0; k < q.length; k += 2) { const a = q[k] * c + q[k + 1] * s, b = -q[k] * s + q[k + 1] * c; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); } const a = (a0 + a1) / 2, b = (b0 + b1) / 2; return { id: 'ferry' + i, kind: 'wall', x: a * c - b * s, y: a * s + b * c, h, len: a1 - a0, wid: b1 - b0, v: 0, r: Math.hypot(a1 - a0, b1 - b0) / 2, mass: Infinity, cell: f.c }; });
  const live = new Map(), built = new Map(), MID = { '1_-1': [468, -62], '2_-1': [522, -66] }, has = c => { for (const k of live.values()) if (k === c) return true; return false; };
  const load = k => { if (!files.has(k)) files.set(k, gz(DIR + k + '.bin.gz').catch(e => { files.delete(k); throw e; })); return files.get(k); };
  const unpack = async (buf, lod, rest) => {
    let gap;
    const src = new Uint8Array(buf), n0 = new DataView(buf).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(src.subarray(4, 4 + n0))); let at = 4 + n0; const got = [];
    for (let l = 0; l <= lod; l++) { const e = H.lods[l], keep = l === lod, out = {}; for (const k of ['o', 'g', 'p']) { const { n, m } = e[k], S = [['position', 3, Int16Array], ['normal', 4, Int8Array], [k === 'p' ? 'uv' : 'aUv', 2, k === 'p' ? Uint16Array : Int16Array], ['aC', 4, Uint8Array], [k === 'p' ? 'aM' : 'aD', 4, Uint8Array], ...(k === 'g' ? [['aS', 2, Int16Array]] : [])], A = {}; for (const [name, c, T] of S) { const N = n * c, z = T.BYTES_PER_ELEMENT; if (keep && (gap = rest())) await gap; if (keep) A[name] = [plane(src, at, N, z, c, T), c]; at += N * z; } const T = n < 65536 ? Uint16Array : Uint32Array; if (keep && (gap = rest())) await gap; if (keep) A.index = plane(src, at, m, T.BYTES_PER_ELEMENT, 3, T); at += m * T.BYTES_PER_ELEMENT; out[k] = A; } if (keep) got.push(out); }
    return { z0: H.z0, ...got[0] };
  };
  const scaled = (a, k) => { const f = new Float32Array(a.length); for (let i = 0; i < f.length; i++) f[i] = a[i] * k; return f; };
  function geometry(A, k) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(scaled(A.position[0], 1 / 200), 3)); g.setAttribute('normal', new THREE.BufferAttribute(A.normal[0], 4, true));
    if (k === 'p') { g.setAttribute('uv', new THREE.BufferAttribute(A.uv[0], 2, true)); g.setAttribute('aC', new THREE.BufferAttribute(A.aC[0], 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(A.aM[0], 4, true)); }
    else { g.setAttribute('aUv', new THREE.BufferAttribute(scaled(A.aUv[0], 1 / 256), 2)); g.setAttribute('aC', new THREE.BufferAttribute(A.aC[0], 4, true)); g.setAttribute('aD', new THREE.BufferAttribute(A.aD[0], 4)); if (A.aS) g.setAttribute('aS', new THREE.BufferAttribute(scaled(A.aS[0], 1 / 500), 2)); }
    g.setIndex(new THREE.BufferAttribute(A.index, 1)); return letGoOf(g);
  }
  /* one building of a cell at a time, whichever level asks first; a piece per frame while driving */
  const making = new Map(), make = (key, buf) => { let p = making.get(key); if (!p) { making.set(key, p = (async () => { const rest = slices(ctx), near = await unpack(buf, 0, rest); await new Promise(r => setTimeout(r, 0)); const far = await unpack(buf, 1, rest), c = { z0: near.z0, sets: [], n: 0 }; for (const d of [near, far]) { const set = []; for (const k of ['o', 'g', 'p']) { const gap = rest(); if (gap) await gap; const g = geometry(d[k], k); g.userData.shared = true; set.push(g); } c.sets.push(set); } built.set(key, c); files.delete(key); return c; })()); p.finally(() => making.delete(key)).catch(() => {}); } return p; };
  return {
    name: 'riverside_ferry', order: 2, footprints: F, materials: { props },
    /* A cell always comes whole, the plain set and the detailed one; which is drawn goes by the distance to the buildings themselves, since they stand in the corners of their cells. */
    async loadCell(cx, cy) {
      const key = cellKey(cx, cy); if (!CELLS.has(key)) return null; const M = ctx.mods.buildings?.materials || (own ||= { solid: new THREE.MeshStandardMaterial({ color: 0xa08c70 }), detail: new THREE.MeshStandardMaterial({ color: 0x30363a, roughness: .2 }) });
      let c = built.get(key); if (!c) { const buf = await load(key); c = built.get(key) || await make(key, buf); }
      const G = new THREE.Group(); G.name = 'ferry road ' + key; G.position.set((cx + .5) * 250, c.z0, -(cy + .5) * 250); c.n++;
      c.sets.forEach((set, l) => { const s = new THREE.Group(); s.visible = l === 0; set.forEach((g, i) => { const o = new THREE.Mesh(g, i === 0 ? M.solid : i === 1 ? M.detail : props); o.receiveShadow = true; o.castShadow = i !== 1; if (i === 2) o.customDepthMaterial = depth; o.name = 'ferry ' + 'ogp'[i] + l; s.add(o); }); G.add(s); });
      G.traverse(o => { o.matrixAutoUpdate = false; o.updateMatrix(); }); G.userData.c = c; live.set(G, key); return G;
    },
    unloadCell(cx, cy, G) { if (!live.has(G)) return; live.delete(G); const k = cellKey(cx, cy), c = G.userData.c; if (--c.n <= 0 && !ctx.stream.cells.has(k)) { for (const s of c.sets) for (const g of s) g.dispose(); built.delete(k); } },
    /* true inside a building or wall of this module */
    blockedAt(x, y) { if (x < 418 || x > 705 || y < -178 || y > 16) return false; for (const f of F) { if (x < f.x0 || x > f.x1 || y < f.y0 || y > f.y1 || !has(f.c)) continue; const q = f.q; let on = false; for (let a = 0, b = q.length - 2; a < q.length; b = a, a += 2) if (q[a + 1] > y !== q[b + 1] > y && x < (q[b] - q[a]) * (y - q[a + 1]) / (q[b + 1] - q[a + 1]) + q[a]) on = !on; if (on) return true; } return false; },
    obstaclesNear(x, y, r = 20) { const o = []; if (x < 400 - r || x > 710 + r || y < -180 - r || y > 40 + r) return o; for (const s of solid) if (has(s.cell) && Math.hypot(s.x - x, s.y - y) < s.r + r) o.push(s); return o; },
    update() { const e = ctx.state.env, L = ctx.mods.light; U.uWet.value = e.wet || 0; U.uLamp.value = L && L.on !== undefined ? L.on : e.night || 0;
      const p = ctx.camera.position; for (const [G, k] of live) { const d = Math.hypot(p.x - MID[k][0], p.y - 5, -p.z - MID[k][1]), near = G.children[0].visible ? d < 230 : d < 210; G.children[0].visible = near; G.children[1].visible = !near; }
    },
  };
}

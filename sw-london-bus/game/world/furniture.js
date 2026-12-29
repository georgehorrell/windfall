// Street furniture: real models, instanced around the camera. Placement comes from net.furniture() and net.poles(); this file turns kinds into parts, deals them out by distance and drives lamps, signals and beacons.
import * as THREE from 'three';
import { cellKey, CELL, hash2 } from '../core/geo.js';
import { gzJson } from '../core/data.js';
import { MODELS, COL } from './furniture_models.js';
import { createSheet, dirH } from './furniture_signs.js';
/* model: [capacity, visible to (m), detailed to (m, 0 = one level), casts into the wide shadow cascade] */
const SPEC = { lampLed: [150, 420, 55, 1], lampOld: [100, 420, 55, 1], lampHeritage: [60, 420, 45, 1], signal: [60, 380, 60, 1], ped: [50, 200, 50, 0], button: [50, 60, 0, 0], belisha: [24, 380, 50, 1], bollard: [60, 130, 0, 0], bollardHeritage: [60, 130, 0, 0], bollardWood: [60, 130, 0, 0], rail: [80, 170, 0, 0], bin: [40, 150, 0, 0], cabinet: [40, 170, 0, 0], postbox: [16, 260, 0, 1], phone: [8, 300, 0, 1], bench: [30, 130, 0, 0], legs: [30, 60, 0, 0], post: [130, 170, 40, 0], wheelie: [90, 100, 0, 0], cycle: [70, 110, 0, 0], stop: [24, 260, 45, 1], shelter: [14, 320, 0, 1], cone: [30, 120, 0, 0], barrier: [18, 160, 0, 0], scaffold: [12, 330, 45, 1], ladder: [3, 120, 0, 0], spoil: [3, 120, 0, 0], basket: [20, 130, 0, 0], kiosk: [6, 260, 0, 1], ticket: [10, 90, 0, 0], fingerpost: [6, 110, 0, 0], flagpole: [3, 330, 0, 1], memorial: [2, 300, 0, 1], railGreen: [50, 170, 0, 0] }, PLATES = 260;
const PAINT = { black: [.012, .013, .014], blue: [.02, .07, .2], green: [.02, .1, .04], brown: [.09, .045, .02], grey: [.12, .12, .125] };
const LAMP = { slim: [.13, .145, .14], dark: [.022, .045, .037], black: [.012, .013, .014] };
export async function create(ctx) {
  const root = new THREE.Group(); root.name = 'furniture'; root.matrixAutoUpdate = false; ctx.scene.add(root); const sheet = await createSheet(ctx), works = await gzJson('assets/furniture/works.json.gz').catch(() => ({}));
  const U = { uGlow: { value: [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector3()) }, uWetF: { value: 0 }, sheet: { value: sheet.tex }, uPlate: { value: .0 } };
  const LIFT = 'attribute vec4 fin; attribute vec4 iS; attribute vec3 iC;\n', lift = '#include <begin_vertex>\ntransformed.y += fin.w * iS.w;\n';
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5 }); mat.onBeforeCompile = s => { Object.assign(s.uniforms, U);
    s.vertexShader = LIFT + 'varying vec4 vFin; varying vec4 vS; varying vec3 vIC, vL;\n' + s.vertexShader.replace('#include <begin_vertex>', lift + 'vFin = fin; vS = iS; vIC = iC; vL = position;');
    s.fragmentShader = 'varying vec4 vFin; varying vec4 vS; varying vec3 vIC, vL; uniform vec3 uGlow[ 6 ]; uniform float uWetF;\nfloat h3( vec3 p ) { p = fract( p * .3183099 + .1 ); p *= 17.; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }\nfloat n3( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3. - 2. * f ); return mix( mix( mix( h3( i ), h3( i + vec3( 1, 0, 0 ) ), f.x ), mix( h3( i + vec3( 0, 1, 0 ) ), h3( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( h3( i + vec3( 0, 0, 1 ) ), h3( i + vec3( 1, 0, 1 ) ), f.x ), mix( h3( i + vec3( 0, 1, 1 ) ), h3( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }\n' + s.fragmentShader
      .replace('#include <color_fragment>', /* paint, then rain streaks, splashed dirt near the ground, sun-bleached tops */`int ch = int( vFin.z * 16. + .5 ); vec3 base = ch == 6 ? vIC : vColor.rgb; float gr = n3( vec3( vL.x * 9., vL.y * 1.6, vL.z * 9. ) + vS.xyz * 0. ), g2 = n3( vL * 38. ), low = exp( - vL.y * 3.2 ); float dirt = clamp( low * .75 + ( gr - .55 ) * .5 + ( g2 - .5 ) * .16, 0., .8 ); diffuseColor.rgb = mix( base * ( .92 + .16 * gr ), vec3( .10, .088, .07 ), ch == 0 || ch == 6 ? dirt * .55 : 0. );`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( vFin.x + ( ch == 0 || ch == 6 ? dirt * .35 + ( gr - .5 ) * .14 : 0. ) - uWetF * .18, .04, 1. );')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFin.y * ( 1. - dirt * .5 );')
      .replace('#include <emissivemap_fragment>', 'if ( ch > 0 && ch < 6 ) { float on = ch == 1 ? vS.x : ch == 2 ? vS.y : ch == 3 ? vS.z : 1.; vec2 lz = fract( vL.yz * 62. ) - .5; float led = ch < 4 ? mix( 1., .45 + 1.1 * smoothstep( .42, .2, length( lz ) ), 1. - smoothstep( .15, .5, fwidth( vL.y * 62. ) ) ) : 1.; totalEmissiveRadiance += uGlow[ ch ] * on * led; }'); };
  const dm = new THREE.MeshDepthMaterial(); dm.onBeforeCompile = s => { s.vertexShader = LIFT + s.vertexShader.replace('#include <begin_vertex>', lift); };
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fb2ae, roughness: .05, metalness: 0, transparent: true, opacity: .17, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.6 });
  const M = {}; let draws = 0;
  const mkPool = (g, cap, far, name) => { const m = new THREE.InstancedMesh(g, mat, cap), s = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), c = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); g.setAttribute('iS', s); g.setAttribute('iC', c); for (const a of [m.instanceMatrix, s, c]) a.setUsage(THREE.DynamicDrawUsage); m.name = name; m.count = 0; m.visible = false; m.frustumCulled = false; m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = true; m.customDepthMaterial = dm; if (far) m.layers.enable(3); root.add(m); return { m, s, c, n: 0, cap, src: [] }; };
  /* geometry is made the first time a kind is seen */
  const pool = (k, far) => { const id = k + (far ? '~' : ''); return M[id] ||= mkPool(MODELS[k](far), SPEC[k][0], SPEC[k][3], id); };
  const glassPool = {}; const gpool = k => glassPool[k] ||= (() => { const m = new THREE.InstancedMesh(MODELS[k](), glass, 14); m.count = 0; m.visible = false; m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = 2; root.add(m); return { m, n: 0 }; })();
  /* plates: quads cut from the sign sheet, grey aluminium behind */
  const pg = new THREE.InstancedBufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -.5, .5, 0, -.5, -.5, 0, .5, -.5, 0, .5, .5]), 3)); pg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0]), 3)); pg.setIndex([0, 1, 2, 0, 2, 3]); pg.instanceCount = 0;
  const pa = ['iP', 'iR', 'iW'].map(k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(PLATES * 4), 4); a.setUsage(THREE.DynamicDrawUsage); pg.setAttribute(k, a); return a; });
  const pm = new THREE.MeshStandardMaterial({ roughness: .42, side: THREE.DoubleSide }); pm.onBeforeCompile = s => { Object.assign(s.uniforms, U);
    s.vertexShader = 'attribute vec4 iP, iR, iW; varying vec2 vUvP; varying float vLit;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', 'float pc = cos( iP.w ), ps = sin( iP.w ); vec3 objectNormal = vec3( pc, 0., - ps );').replace('#include <begin_vertex>', 'vec3 q = vec3( 0., position.y * iW.y, position.z * iW.x ); vec3 transformed = iP.xyz + vec3( q.z * ps, q.y, q.z * pc ); vUvP = iR.xy + vec2( .5 - position.z, .5 - position.y ) * iR.zw; vLit = iW.z;');
    s.fragmentShader = 'varying vec2 vUvP; varying float vLit; uniform sampler2D sheet; uniform vec3 uGlow[ 6 ];\n' + s.fragmentShader.replace('#include <map_fragment>', 'vec4 tp = texture2D( sheet, vUvP ); if ( tp.a < .5 ) discard; diffuseColor.rgb = gl_FrontFacing ? tp.rgb : vec3( .15, .155, .155 );').replace('#include <emissivemap_fragment>', 'if ( gl_FrontFacing ) totalEmissiveRadiance += tp.rgb * uGlow[ 5 ] * vLit;'); };
  const plates = new THREE.Mesh(pg, pm); plates.name = 'sign plates'; plates.frustumCulled = false; plates.matrixAutoUpdate = false; plates.receiveShadow = true; root.add(plates);

  /* ---- records: one item -> parts [{model, x, y, z, h, lift, c, glass}] and plates [{x, y, z, h, w, hh, rect | slot}] */
  /* streets we have photos or map points for: net's guesses there give way to the real things. Wrapped here so lamps light, and people avoid, the same posts we draw. */
  const N0 = ctx.mods.net; if (N0?.furniture && works.street) { const W = works.street, g = N0.furniture.bind(N0), Z = W.zone, R2 = W.route, near = (L, o, r) => { for (let i = 0; i < L.length; i += 2) if ((L[i] - o.x) ** 2 + (L[i + 1] - o.y) ** 2 < r * r) return true; return false; }, inZ = new Set(W.zoneDrop), inR = new Set(W.routeDrop);
    N0.furniture = async (cx, cy) => { const l = await g(cx, cy) || [], add = W.items[cellKey(cx, cy)] || []; return l.filter(o => !(inZ.has(o.kind) && near(Z, o, 18)) && !(inR.has(o.kind) && near(R2, o, 60)) && !add.some(a => (a.x - o.x) ** 2 + (a.y - o.y) ** 2 < 1)).concat(add); }; }
  const cells = new Map(), R = sheet.rects, Q = Math.PI / 2, off = (o, f, l) => [o.x + Math.cos(o.h) * f - Math.sin(o.h) * l, o.y + Math.sin(o.h) * f + Math.cos(o.h) * l];
  function expand(o) {
    const z = ctx.data.height(o.x, o.y) + .12, P = [], S = [], h = o.h || 0, seed = hash2(Math.round(o.x * 10), Math.round(o.y * 10)), p = (m, e = {}) => { P.push({ m, x: o.x, y: o.y, z, h, lift: 0, ...e }); return p; }, s = (y, w, hh, src, e = {}) => S.push({ x: o.x, y: o.y, z: z + y, h, w, hh, ...src, ...e });
    const post = (top, e) => p('post', { lift: top - 2, ...e }), front = (d, l = 0, a = h) => ({ x: o.x + Math.cos(a) * d - Math.sin(a) * l, y: o.y + Math.sin(a) * d + Math.cos(a) * l });
    switch (o.kind) {
      case 'lamp': p(o.style === 'heritage' ? 'lampHeritage' : o.style === 'old' ? 'lampOld' : 'lampLed', { lift: (o.height || 8) - 5, c: LAMP[o.style] || LAMP.slim }); if (o.basket) p('basket'); break;
      case 'kiosk': case 'ticket': case 'fingerpost': case 'flagpole': case 'memorial': p(o.kind); break;
      case 'signal': { p('signal', { sig: o.id, group: o.group }); if (o.ped) { const a = o.ph ?? h + (o.far ? -Q : Q); p('ped', { h: a, sig: o.id, group: 'p' }); p('button', { h: a }); } break; }
      case 'signalped': p('ped', { h: o.ph ?? h, sig: o.id, group: 'p' }); p('button', { h: o.ph ?? h }); break;
      case 'belisha': p('belisha', { bel: seed % 100 / 100 }); break;
      case 'bollard': p(o.style === 'heritage' ? 'bollardHeritage' : o.style === 'wood' ? 'bollardWood' : 'bollard'); break;
      case 'guardrail': { const n = Math.max(1, Math.round((o.len || 2) / 2)); for (let i = 0; i < n; i++) p(o.style === 'green' ? 'railGreen' : 'rail', front(0, (i - (n - 1) / 2) * 1.98)); break; }
      case 'bin': case 'cabinet': case 'postbox': case 'bench': p(o.kind, { sy: o.kind === 'cabinet' ? [.72, .9, 1.12][o.size ?? 1] : 1 }); break;
      case 'phone': p('phone', { glass: 'phoneGlass' }); break;
      case 'nameplate': { const e = { ...(o.post ? front(.012) : front(.03)) }; if (o.post) p('legs'); s(o.post ? .46 : .9, 1.12, .176, { slot: 'name', key: 'n' + o.text + (o.code || ''), o }, e); break; }
      case 'dirsign': { const H = dirH(o), y = 2.05 + H / 2; for (const l of [-.62, .62]) post(y + H / 2 - .06, front(-.05, l)); s(y, 1.8, H, { slot: 'dir', key: 'd' + JSON.stringify(o.lines) + o.style, o, vh: H / 1.2 }); break; }
      case 'speed': { const w = o.small ? .32 : .5; post(o.small ? 2.5 : 2.75, front(-.045)); s(o.small ? 2.3 : 2.45, w, w, { rect: R['speed' + (o.mph || 20)] || R.speed20 }); break; }
      case 'sign': { const w = o.type === 'keepleft' ? .45 : .62; const low = o.type === 'keepleft'; post(low ? 1.3 : 2.75, front(-.045)); s(low ? 1.05 : 2.42, w, w, { rect: R[o.type] || R.blank }); break; }
      case 'parksign': post(2.35, front(-.045)); s(2.12, .4, .4, /permit/i.test(o.text || 'permit') && !/\d/.test(o.text || '') ? { rect: R.bay } : { slot: 'small', key: 's' + o.text, o }); break;
      case 'wheelie': { const n = o.n || 1; for (let i = 0; i < n; i++) p('wheelie', { ...front((seed >> i & 3) * .03, (i - (n - 1) / 2) * .66), h: h + ((seed >> i * 2 & 7) - 3.5) * .035, c: PAINT[(o.cols || [])[i]] || PAINT[['black', 'blue', 'green'][i % 3]] }); break; }
      case 'cyclestand': for (let i = 0; i < (o.n || 3); i++) p('cycle', front(0, (i - ((o.n || 3) - 1) / 2) * .9)); break;
      case 'scaffold': for (let i = 0; i < o.bays; i++) p('scaffold', { ...front(0, (i - (o.bays - 1) / 2) * 2.1), z: z - .04, lift: Math.max(0, o.eaves - 4.5) }); p('ladder', { ...front(0, (o.bays - 1) * 1.05 * (seed & 1 ? 1 : -1)), z: z - .04 }); break;
      case 'dig': { p('spoil'); for (const l of [-.97, .97]) { p('barrier', front(1.02, l)); p('barrier', { ...front(-1.02, l), h: h + Math.PI }); } for (const s of [1, -1]) p('barrier', { ...front(0, s * 1.98), h: h + s * Q }); p('cone', front(1.4, 2.35)); p('cone', front(1.35, -2.4)); post(1.55, front(-.045 + 1.25, 2.9)); s(1.3, .6, .6, { rect: R.works }, front(1.25, 2.9)); break; }
      case 'cone': p('cone'); break; case 'barrier': p('barrier'); break;
      case 'pole': { // bus stop: flag towards oncoming drivers, case beneath, shelter behind
        const a = h + Math.PI, f = { h: a }; p('stop', f); const L = (d, l) => ({ x: o.x + Math.cos(a) * d + Math.sin(a) * l, y: o.y + Math.sin(a) * d - Math.cos(a) * l }), k = { slot: 'flag', key: 'f' + o.key, o };
        s(2.62, .48, .64, k, { ...L(.019, .3), h: a }); s(2.62, .48, .64, k, { ...L(-.019, .3), h }); s(1.52, .33, .46, { rect: R.timetable }, { ...L(.027, .22), h: a }); s(1.52, .33, .46, { rect: R.timetable }, { ...L(-.027, .22), h });
        if (o.shelter) { const w = o.waitArea, b = h - Q, back = Math.max(0, (w.depth || 1.6) / 2 - .72), sx = w.x - Math.cos(b) * back, sy = w.y - Math.sin(b) * back; P.push({ m: 'shelter', x: sx, y: sy, z, h: b, lift: 0, glass: 'shelterGlass' });
          const ad = R['ad' + seed % 4], fr = R['ad' + (seed >>> 3) % 4], q = (z2, d, hh, r) => S.push({ x: sx + Math.sin(b) * z2 , y: sy - Math.cos(b) * z2, z: z + 1.2, h: hh, w: .8, hh: 1.62, rect: r, lit: 1 }); q(1.95 + .055, 0, b - Q, ad); q(1.95 - .055, 0, b + Q, fr); }
        break; }
    }
    return { x: o.x, y: o.y, P, S };
  }
  async function load(cx, cy) {
    const N = ctx.mods.net; if (!N || !N.furniture) return; const k = cellKey(cx, cy); if (cells.has(k)) return; const rec = []; cells.set(k, rec); let list = [];
    try { list = await N.furniture(cx, cy) || []; } catch (e) { ctx.warn('furniture', e); } for (const o of list) rec.push(expand(o)); for (const [kind, x, y, h, a, b] of works[k] || []) rec.push(expand({ kind, x, y, h, bays: a, eaves: b })); if (N.poles) for (const p of await N.poles(cx, cy) || []) rec.push(expand({ kind: 'pole', ...p, x: p.flag ? p.flag.x : p.x, y: p.flag ? p.flag.y : p.y, routes: (p.routes || []).map(r => typeof r === 'string' ? r.replace(/-(in|out)$/, '') : r.route || r).filter((r, i, a) => a.indexOf(r) === i) })); dirty = true;
  }
  const at = new THREE.Vector3(1e9, 0, 0), live = [], mtx = new THREE.Matrix4(), qt = new THREE.Quaternion(), YA = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3(); let dirty = true;
  function deal() {
    ctx.camera.getWorldPosition(at); for (const o of Object.values(M)) { o.n = 0; o.src.length = 0; } for (const o of Object.values(glassPool)) o.n = 0; live.length = 0; const pl = [];
    for (const rec of cells.values()) for (const r of rec) { const d = Math.hypot(r.x - at.x, r.y + at.z); if (d > 430) continue; for (const p of r.P) { const sp = SPEC[p.m]; if (d < sp[1]) live.push({ p, d }); } if (d < 170) for (const s of r.S) pl.push({ s, d }); }
    live.sort((a, b) => a.d - b.d);
    for (const { p, d } of live) { const sp = SPEC[p.m], o = pool(p.m, sp[2] && d > sp[2]); if (o.n >= o.cap) continue; const i = o.n++; mtx.compose(v.set(p.x, p.z, -p.y), qt.setFromAxisAngle(YA, p.h), sc.set(1, p.sy || 1, p.sy || 1)); o.m.instanceMatrix.array.set(mtx.elements, i * 16); o.s.array[i * 4 + 3] = p.lift; if (p.c) o.c.array.set(p.c, i * 3); if (p.sig !== undefined || p.bel !== undefined) o.src.push([i, p]); if (p.glass && d < 120) { const g = gpool(p.glass); if (g.n < 14) g.m.instanceMatrix.array.set(mtx.elements, 16 * g.n++); } }
    for (const o of Object.values(M)) { o.m.count = o.n; o.m.visible = o.n > 0; if (o.n) for (const [a, k] of [[o.m.instanceMatrix, 16], [o.s, 4], [o.c, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, o.n * k); a.needsUpdate = true; } } for (const g of Object.values(glassPool)) { g.m.count = g.n; g.m.visible = g.n > 0; g.m.instanceMatrix.needsUpdate = true; }
    pl.sort((a, b) => a.d - b.d); sheet.age(); let n = 0; const [A, B, C] = pa.map(a => a.array);
    for (const { s, d } of pl) { if (n >= PLATES) break; let r = s.rect; if (!r) { if (d > 130) continue; r = sheet.slot(s.slot, s.key, s.o, d); if (!r) continue; } const i = 4 * n++; A[i] = s.x; A[i + 1] = s.z; A[i + 2] = -s.y; A[i + 3] = s.h; B[i] = r[0]; B[i + 1] = r[1]; B[i + 2] = r[2]; B[i + 3] = r[3] * (s.vh || 1); C[i] = s.w; C[i + 1] = s.hh; C[i + 2] = s.lit || 0; }
    pg.instanceCount = n; plates.visible = n > 0; for (const a of pa) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; } dirty = false;
  }
  let tick = 1; const set = (i, r, g, b, k = 1) => U.uGlow.value[i].set(r * k, g * k, b * k);
  function states(time) {
    const N = ctx.mods.net; for (const o of Object.values(M)) if (o.src.length) { for (const [i, p] of o.src) { let r = 0, a = 0, g = 0; if (p.bel !== undefined) a = (time * .75 + p.bel) % 1 < .5 ? 1 : .03; else { const s = N.signals[p.sig], q = s ? s.state(p.group) : 'r'; r = q === 'r' || q === 'ra' ? 1 : 0; a = q === 'a' || q === 'ra' ? 1 : 0; g = q === 'g' ? 1 : q === 'f' ? (p.group === 'p' && time * 1.4 % 1 < .5 ? 1 : 0) : 0; } const w = o.s.array; w[i * 4] = r; w[i * 4 + 1] = a; w[i * 4 + 2] = g; } o.s.clearUpdateRanges(); o.s.needsUpdate = true; }
  }
  return {
    name: 'furniture', sheet, pools: M, plates,
    async loadCell(cx, cy) { await load(cx, cy); return null; },
    update(dt, time) {
      const G = ctx.mods.light?.glow, e = ctx.state.env, sig = G ? Math.max(G.signal, .9) : 2; set(1, 1, .055, .02, sig); set(2, 1, .42, .03, sig); set(3, .03, 1, .42, sig * .8); const L = G ? G.lamp : e.night * 4; set(4, 1, .84, .6, L); const pn = G ? Math.min(G.sign, G.shop) * (ctx.mods.light.on ?? 0) : e.night; set(5, 1, .95, .85, pn * .8); U.uWetF.value = e.wet;
      for (const k of cells.keys()) if (!ctx.stream.cells.has(k)) { cells.delete(k); dirty = true; }
      const c = ctx.camera.matrixWorld.elements; if (dirty || (c[12] - at.x) ** 2 + (c[14] - at.z) ** 2 > 9) { deal(); tick = 1; } tick += dt; if (tick > .1) { tick = 0; states(time); } sheet.flush(ctx.renderer);
    },
  };
}

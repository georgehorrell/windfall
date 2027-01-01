// Street furniture: real models, instanced around the camera. Placement comes from net.furniture() and net.poles(); this file turns kinds into parts, deals them out by distance and drives lamps, signals and beacons.
import * as THREE from 'three';
import { cellKey, CELL, hash2 } from '../core/geo.js';
import { gzJson } from '../core/data.js';
import { MODELS, COL } from './furniture_models.js';
import { createSheet, dirH } from './furniture_signs.js';
import { Knock } from './knock.js';
import { tex } from '../core/assets.js';
/* model: [capacity, visible to (m), detailed to (m, 0 = one level), casts into the wide shadow cascade] */
const SPEC = { lampLed: [150, 420, 55, 1], lampOld: [100, 420, 55, 1], lampSwan: [40, 420, 55, 1], lampHeritage: [60, 420, 45, 1], lampWall: [24, 320, 45, 1], signal: [60, 380, 60, 1], signalB: [16, 380, 60, 1], headB: [12, 380, 60, 1], pedB: [12, 200, 50, 0], bollardLit: [8, 200, 0, 0], postboxWall: [4, 160, 0, 0], ped: [50, 200, 50, 0], button: [50, 60, 0, 0], belisha: [24, 380, 50, 1], refugepost: [8, 380, 50, 1], bollard: [60, 130, 0, 0], bollardHeritage: [60, 130, 0, 0], wand: [40, 150, 0, 0], bollardWood: [60, 130, 0, 0], rail: [80, 170, 0, 0], bin: [40, 150, 0, 0], cabinet: [40, 170, 0, 0], cabinetB: [6, 170, 0, 0], postbox: [16, 260, 0, 1], phone: [8, 300, 0, 1], bench: [30, 130, 0, 0], legs: [30, 60, 0, 0], post: [130, 170, 40, 0], wheelie: [90, 100, 0, 0], cycle: [70, 110, 0, 0], stop: [24, 260, 45, 1], shelter: [14, 320, 0, 1], cone: [30, 120, 0, 0], barrier: [18, 160, 0, 0], scaffold: [12, 330, 45, 1], ladder: [3, 120, 0, 0], spoil: [3, 120, 0, 0], basket: [30, 130, 0, 0], basketWall: [24, 150, 45, 0], kiosk: [6, 260, 0, 1], hut: [2, 300, 0, 1], ticket: [10, 90, 0, 0], fingerpost: [6, 110, 0, 0], flagpole: [3, 330, 0, 1], memorial: [2, 300, 0, 1], railGreen: [50, 170, 0, 0], railBlack: [30, 170, 0, 0], aboard: [24, 90, 0, 0], table: [20, 90, 0, 0], rack: [12, 90, 0, 0], planter: [24, 90, 0, 0], parasol: [10, 190, 30, 0] }, PLATES = 260;
/* what the bus can hit: [kind, along its front axis (m), across, height, mass kg or 0 = immovable, 'loose' | 'fixed', bends to at most] */
const BODY = { lamp: ['lamp post', .2, .2, 8, 0], signal: ['signal post', .18, .18, 3.4, 0], signalped: ['signal post', .14, .14, 2.6, 0], belisha: ['beacon post', .14, .14, 3, 0], refugepost: ['lamp post', .14, .14, 4.6, 0], postbox: ['pillar box', .5, .5, 1.6, 0], phone: ['phone kiosk', .92, .92, 2.4, 0], kiosk: ['kiosk', .32, .95, 2.9, 0], hut: ['shelter', 2.1, 2.6, 3, 0], flagpole: ['flag pole', .16, .16, 9, 0], memorial: ['memorial', 2.5, 2.5, 5, 0], scaffold: ['scaffold', 1.1, 2.1, 5, 0],
  bin: ['bin', .5, .58, 1.05, 45, 'loose'], wheelie: ['wheelie bin', .7, .56, 1.07, 20, 'loose'], aboard: ['pavement sign', .5, .62, 1.05, 11, 'loose'], table: ['cafe table and bench', .62, 1.75, .85, 24, 'loose'], rack: ['fruit crates', .62, 1.4, .85, 55, 'loose'], planter: ['plant tub', .38, .38, .8, 65, 'loose'], parasol: ['parasol', .5, .5, 2.3, 30, 'loose'], cone: ['cone', .38, .38, .75, 5, 'loose'], barrier: ['barrier', .4, 1.95, 1, 14, 'loose'], bench: ['bench', .6, 1.65, .85, 70, 'loose'],
  bollard: ['bollard', .16, .16, 1, 40, 'fixed'], wand: ['cycle lane post', .1, .1, .78, 3, 'fixed'], guardrail: ['guard rail', .07, 2, 1, 90, 'fixed'], cabinet: ['cabinet', .4, 1.22, 1.25, 130, 'fixed'], cyclestand: ['rail hoop', .75, .07, .8, 40, 'fixed'], ticket: ['ticket machine sign', .3, .36, 1.7, 90, 'fixed'], fingerpost: ['sign', .12, .12, 3, 45, 'fixed'], sign: ['sign', .1, .1, 2.6, 22, 'fixed'], dirsign: ['sign', .1, 1.4, 2.8, 50, 'fixed'], nameplate: ['sign', .07, 1.1, .6, 16, 'fixed'], pole: ['bus stop sign', .11, .11, 3, 45, 'fixed'] };
BODY.board = BODY.dirsign; BODY.speed = BODY.parksign = BODY.sign;
const PAINT = { black: [.012, .013, .014], blue: [.02, .07, .2], green: [.02, .1, .04], brown: [.09, .045, .02], grey: [.12, .12, .125] };
const LAMP = { slim: [.13, .145, .14], dark: [.022, .045, .037], black: [.012, .013, .014], rail: [.03, .034, .038], galv: [.323, .337, .332] };
export async function create(ctx) {
  const root = new THREE.Group(); root.name = 'furniture'; root.matrixAutoUpdate = false; ctx.scene.add(root); const sheet = await createSheet(ctx), works = await gzJson('assets/furniture/works.json.gz').catch(() => ({})), places = await gzJson('assets/furniture/places.json.gz').catch(() => ({}));      // places: what photographs show at single spots; there it stands in for the net's guesses
  const U = { uGlow: { value: [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector3()) }, uWetF: { value: 0 }, sheet: { value: sheet.tex }, uPlate: { value: .0 } };
  /* per item, in the batch's colour table: rgb = paint, or how bright red, amber and green are; a = lift */
  const LIFT = 'attribute vec4 fin;\n', lift = '#include <begin_vertex>\nvec4 item = getBatchingColor( getIndirectIndex( gl_DrawID ) ); transformed.y += fin.w * item.a;\n';
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5 }); mat.onBeforeCompile = s => { Object.assign(s.uniforms, U);
    s.vertexShader = LIFT + 'varying vec4 vFin; varying vec4 vS; varying vec3 vIC, vL;\n' + s.vertexShader.replace('#include <color_vertex>', 'vColor = vec4( color, 1. );').replace('#include <begin_vertex>', lift + 'vFin = fin; vS = item; vIC = item.rgb; vL = position;');
    s.fragmentShader = 'varying vec4 vFin; varying vec4 vS; varying vec3 vIC, vL; uniform vec3 uGlow[ 6 ]; uniform float uWetF;\nfloat h3( vec3 p ) { p = fract( p * .3183099 + .1 ); p *= 17.; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }\nfloat n3( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3. - 2. * f ); return mix( mix( mix( h3( i ), h3( i + vec3( 1, 0, 0 ) ), f.x ), mix( h3( i + vec3( 0, 1, 0 ) ), h3( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( h3( i + vec3( 0, 0, 1 ) ), h3( i + vec3( 1, 0, 1 ) ), f.x ), mix( h3( i + vec3( 0, 1, 1 ) ), h3( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }\n' + s.fragmentShader
      .replace('#include <color_fragment>', /* paint, then rain streaks, splashed dirt near the ground, sun-bleached tops */`int ch = int( vFin.z * 16. + .5 ); vec3 base = ch == 6 ? vIC : vColor.rgb; float gr = n3( vec3( vL.x * 9., vL.y * 1.6, vL.z * 9. ) + vS.xyz * 0. ), g2 = n3( vL * 38. ), low = exp( - vL.y * 3.2 ); float dirt = clamp( low * .75 + ( gr - .55 ) * .5 + ( g2 - .5 ) * .16, 0., .8 ); diffuseColor.rgb = mix( base * ( .92 + .16 * gr ), vec3( .10, .088, .07 ), ch == 0 || ch == 6 ? dirt * .55 : 0. );`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( vFin.x + ( ch == 0 || ch == 6 ? dirt * .35 + ( gr - .5 ) * .14 : 0. ) - uWetF * .18, .04, 1. );')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFin.y * ( 1. - dirt * .5 );')
      .replace('#include <emissivemap_fragment>', 'if ( ch > 0 && ch < 6 ) { float on = ch == 1 ? vS.x : ch == 2 ? vS.y : ch == 3 ? vS.z : 1.; vec2 lz = fract( vL.yz * 62. ) - .5; float led = ch < 4 ? mix( 1., .45 + 1.1 * smoothstep( .42, .2, length( lz ) ), 1. - smoothstep( .15, .5, fwidth( vL.y * 62. ) ) ) : 1.; totalEmissiveRadiance += uGlow[ ch ] * on * led; }'); };
  const dm = new THREE.MeshDepthMaterial(); dm.onBeforeCompile = s => { s.vertexShader = LIFT + s.vertexShader.replace('#include <begin_vertex>', lift); };
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fb2ae, roughness: .05, metalness: 0, transparent: true, opacity: .17, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.6 });
  const petals = new THREE.MeshStandardMaterial({ map: await tex('assets/furniture/flowers.webp', { repeat: false }).catch(() => null), vertexColors: true, alphaTest: .4, side: THREE.DoubleSide, roughness: 1 });
  /* all painted things are two draws: batches that skip whatever is out of view, one for what casts into the wide shadow cascade and one for the rest. Every model is made at the start, so nothing is built mid-drive */
  const M = {}, mkBatch = (wide, cap) => {
    const G = [], name = wide ? 'furniture tall' : 'furniture low'; let nv = 0, ni = 0; for (const k in SPEC) if (!!SPEC[k][3] === wide) for (const far of SPEC[k][2] ? [false, true] : [false]) { const g = MODELS[k](far); nv += g.attributes.position.count; ni += g.index.count; G.push([k, k + (far ? '~' : ''), g]); }
    const m = new THREE.BatchedMesh(cap, nv, ni, mat); m.name = name; m.sortObjects = false; m.frustumCulled = false; m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = true; m.customDepthMaterial = dm; if (wide) m.layers.enable(3); const B = { m, n: 0, cap, was: 0 }, s = new THREE.Sphere();
    for (const [k, id, g] of G) { const gid = m.addGeometry(g); m.getBoundingSphereAt(gid, s); if (/^lamp/.test(k)) { const q = m._geometryInfo[gid].boundingSphere; if (q) { q.center.y += 3.5; q.radius += 4; } } /* the shaft grows with the item */ M[id] = { b: B, gid, n: 0, cap: SPEC[k][0] }; }
    const zero = new THREE.Vector4(); for (let i = 0; i < cap; i++) { m.addInstance(0); m.setColorAt(i, zero); m.setVisibleAt(i, false); } m.visible = false; root.add(m); return B;
  }, batches = [mkBatch(true, 484), mkBatch(false, 1024)], lamps = [], item = new THREE.Vector4();
  const pool = (k, far) => M[k + (far ? '~' : '')];
  const glassPool = {}; const gpool = k => glassPool[k] ||= (() => { const m = new THREE.InstancedMesh(MODELS[k](), k === 'flowers' ? petals : glass, 14); if (k === 'flowers') m.castShadow = m.receiveShadow = true; m.count = 0; m.visible = false; m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = k === 'flowers' ? 0 : 2; root.add(m); return { m, n: 0 }; })();
  ctx.rehearse?.(() => { for (const k of ['flowers', 'phoneGlass', 'shelterGlass']) gpool(k); });      // made behind the loading screen, or the first shelter and the first flower tub build their shaders in traffic
  /* plates: quads cut from the sign sheet, grey aluminium behind */
  const pg = new THREE.InstancedBufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -.5, .5, 0, -.5, -.5, 0, .5, -.5, 0, .5, .5]), 3)); pg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0]), 3)); pg.setIndex([0, 1, 2, 0, 2, 3]); pg.instanceCount = 0;
  const pa = ['iP', 'iR', 'iW', 'iK'].map(k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(PLATES * 4), 4); a.setUsage(THREE.DynamicDrawUsage); pg.setAttribute(k, a); return a; });
  const pm = new THREE.MeshStandardMaterial({ roughness: .42, side: THREE.DoubleSide }); pm.onBeforeCompile = s => { Object.assign(s.uniforms, U);
    s.vertexShader = 'attribute vec4 iP, iR, iW, iK; varying vec2 vUvP; varying float vLit, vDark;\nvec3 tip( vec3 v ) { float a = length( iK.xyz ); if ( a < 1e-3 ) return v; vec3 k = iK.xyz / a; return v * cos( a ) + cross( k, v ) * sin( a ) + k * dot( k, v ) * ( 1. - cos( a ) ); }\n' + s.vertexShader.replace('#include <beginnormal_vertex>', 'float pc = cos( iP.w ), ps = sin( iP.w ); vec3 objectNormal = tip( vec3( pc, 0., - ps ) );').replace('#include <begin_vertex>', 'vec3 q = vec3( 0., position.y * iW.y, position.z * iW.x ); vec3 transformed = iP.xyz + tip( vec3( q.z * ps, q.y, q.z * pc ) ); vUvP = iR.xy + vec2( .5 - position.z, .5 - position.y ) * iR.zw; vLit = iW.z; vDark = iW.w;');
    s.fragmentShader = 'varying vec2 vUvP; varying float vLit, vDark; uniform sampler2D sheet; uniform vec3 uGlow[ 6 ];\n' + s.fragmentShader.replace('#include <map_fragment>', 'vec4 tp = texture2D( sheet, vUvP ); if ( tp.a < .5 ) discard; diffuseColor.rgb = gl_FrontFacing ? tp.rgb : vec3( .15, .155, .155 ) * ( 1. - vDark );').replace('#include <emissivemap_fragment>', 'if ( gl_FrontFacing ) totalEmissiveRadiance += tp.rgb * uGlow[ 5 ] * vLit;'); };
  const plates = new THREE.Mesh(pg, pm); plates.name = 'sign plates'; plates.frustumCulled = false; plates.matrixAutoUpdate = false; plates.receiveShadow = true; root.add(plates);

  /* ---- records: one item -> parts [{model, x, y, z, h, lift, c, glass}] and plates [{x, y, z, h, w, hh, rect | slot}] */
  const cells = new Map(), R = sheet.rects, Q = Math.PI / 2, off = (o, f, l) => [o.x + Math.cos(o.h) * f - Math.sin(o.h) * l, o.y + Math.sin(o.h) * f + Math.cos(o.h) * l];
  function expand(o) {
    const z = ctx.data.height(o.x, o.y) + .12, P = [], S = [], h = o.h || 0, seed = hash2(Math.round(o.x * 10), Math.round(o.y * 10)), p = (m, e = {}) => { P.push({ m, x: o.x, y: o.y, z, h, lift: 0, ...e }); return p; }, s = (y, w, hh, src, e = {}) => S.push({ x: o.x, y: o.y, z: z + y, h, w, hh, ...src, ...e });
    const post = (top, e) => p('post', { lift: top - 2, ...e }), front = (d, l = 0, a = h) => ({ x: o.x + Math.cos(a) * d - Math.sin(a) * l, y: o.y + Math.sin(a) * d + Math.cos(a) * l });
    switch (o.kind) {
      case 'lamp': p(o.style === 'wall' ? 'lampWall' : o.style === 'heritage' ? 'lampHeritage' : o.style === 'swan' ? 'lampSwan' : o.style === 'old' ? 'lampOld' : 'lampLed', { lift: (o.height || 8) - 5, c: LAMP[o.style] || LAMP.slim }); if (o.basket) p('basket'); break;
      case 'kiosk': case 'hut': case 'ticket': case 'fingerpost': case 'flagpole': case 'memorial': p(o.kind); break;
      case 'signal': { p(o.black ? 'signalB' : 'signal', { sig: o.id, group: o.group }); if (o.twin) p('headB', { ...front(0, -.44), h: h + .12, sig: o.id, group: o.group }); if (o.ped) { const a = o.ph ?? h + (o.far ? -Q : Q); p(o.black ? 'pedB' : 'ped', { h: a, sig: o.id, group: 'p' }); p('button', { h: a }); } break; }
      case 'signalped': p(o.black ? 'pedB' : 'ped', { h: o.ph ?? h, sig: o.id, group: 'p' }); p('button', { h: o.ph ?? h }); break;
      case 'belisha': p('belisha', { bel: seed % 100 / 100 }); break;
      case 'refugepost': p('refugepost'); s(2.3, .6, .6, { rect: R.keepleft }, front(.06)); break;
      case 'wand': p('wand'); break;
      case 'bollard': if (o.style === 'lit') { p('bollardLit'); if (!o.plain) for (const e of [0, Math.PI]) s(.8, .29, .29, { rect: R.keepleft }, { ...front(e ? -.135 : .135), h: h + e }); break; } p(o.style === 'heritage' ? 'bollardHeritage' : o.style === 'wood' ? 'bollardWood' : 'bollard'); break;
      case 'guardrail': { const n = Math.max(1, Math.round((o.len || 2) / 2)); for (let i = 0; i < n; i++) p(o.style === 'green' ? 'railGreen' : o.style === 'black' ? 'railBlack' : 'rail', { ...front(0, (i - (n - 1) / 2) * 1.98), c: o.style === 'dark' ? LAMP.rail : LAMP.galv }); break; }
      case 'bin': case 'cabinet': case 'postbox': case 'postboxWall': case 'bench': p(o.style === 'black' && o.kind === 'cabinet' ? 'cabinetB' : o.kind, { sy: o.kind === 'cabinet' ? [.72, .9, 1.12][o.size ?? 1] : 1 }); break;
      case 'phone': p('phone', { glass: 'phoneGlass' }); break;
      case 'nameplate': { const e = { ...(o.post ? front(.012) : front(.03)) }; if (o.post) p('legs'); s(o.post ? .46 : .9, 1.12, .176, { slot: 'name', key: 'n' + o.text + (o.code || ''), o }, e); break; }
      case 'board': { /* one-off boards: w x t metres with the lower edge at b, on n posts; art names a drawing in furniture_signs.js */
        const n = o.n ?? 2, y = o.b + o.t / 2; for (let i = 0; i < n; i++) post(o.b + o.t + (o.top || 0), front(-.045, n > 1 ? (i - .5) * (o.w - (o.inset ?? .3)) : 0)); s(y, o.w, o.t, { slot: o.strip ? 'name' : 'dir', key: 'b' + o.art, o, dark: .65 }); break; }      // a weathered back
      case 'dirsign': { const H = dirH(o), y = 2.05 + H / 2; for (const l of [-.62, .62]) post(y + H / 2 - .06, front(-.05, l)); s(y, 1.8, H, { slot: 'dir', key: 'd' + JSON.stringify(o.lines) + o.style, o, vh: H / 1.2 }); break; }
      case 'speed': { const w = o.small ? .32 : .5; post(o.small ? 2.5 : 2.75, front(-.045)); s(o.small ? 2.3 : 2.45, w, w, { rect: R['speed' + (o.mph || 20)] || R.speed20 }); break; }
      case 'sign': { const w = o.type === 'keepleft' ? .45 : .62; const low = o.type === 'keepleft'; post(low ? 1.3 : 2.75, front(-.045)); s(low ? 1.05 : 2.42, w, w, { rect: R[o.type] || R.blank }); break; }
      case 'parksign': post(2.35, front(-.045)); s(2.12, .4, .4, /permit/i.test(o.text || 'permit') && !/\d/.test(o.text || '') ? { rect: R.bay } : { slot: 'small', key: 's' + o.text, o }); break;
      case 'wheelie': { const n = o.n || 1; for (let i = 0; i < n; i++) p('wheelie', { ...front((seed >> i & 3) * .03, (i - (n - 1) / 2) * .66), h: h + ((seed >> i * 2 & 7) - 3.5) * .035, c: PAINT[(o.cols || [])[i]] || PAINT[['black', 'blue', 'green'][i % 3]] }); break; }
      case 'cyclestand': for (let i = 0; i < (o.n || 3); i++) p('cycle', front(0, (i - ((o.n || 3) - 1) / 2) * .9)); break;
      case 'scaffold': for (let i = 0; i < o.bays; i++) p('scaffold', { ...front(0, (i - (o.bays - 1) / 2) * 2.1), z: z - .04, lift: Math.max(0, o.eaves - 4.5) }); p('ladder', { ...front(0, (o.bays - 1) * 1.05 * (seed & 1 ? 1 : -1)), z: z - .04 }); break;
      case 'dig': { p('spoil'); for (const l of [-.97, .97]) { p('barrier', front(1.02, l)); p('barrier', { ...front(-1.02, l), h: h + Math.PI }); } for (const s of [1, -1]) p('barrier', { ...front(0, s * 1.98), h: h + s * Q }); p('cone', front(1.4, 2.35)); p('cone', front(1.35, -2.4)); post(1.55, front(-.045 + 1.25, 2.9)); s(1.3, .6, .6, { rect: R.works }, front(1.25, 2.9)); break; }
      case 'aboard': { p('aboard'); for (const e of [0, Math.PI]) s(.572, .54, .8, { rect: R['board' + (o.bays || 0)], lean: .198 }, { ...front(e ? -.128 : .128), h: h + e }); break; }
      case 'hanger': p('basketWall', { glass: 'flowers', z: z - .12 + (o.bays || 3.3) - 3.42 }); break;      // flowers on the wall of a pub: the rim at this height
      case 'lampplate': s(2.35, .3, .4, { rect: R.bay }, front(.075)); break;
      case 'table': case 'rack': case 'planter': case 'parasol': p(o.kind); break;
      case 'cone': p('cone'); break; case 'barrier': p('barrier'); break;
      case 'pole': { // bus stop: flag towards oncoming drivers, case beneath, shelter behind
        const a = h + Math.PI, f = { h: a }; p('stop', f); const L = (d, l) => ({ x: o.x + Math.cos(a) * d + Math.sin(a) * l, y: o.y + Math.sin(a) * d - Math.cos(a) * l }), k = { slot: 'flag', key: 'f' + o.key, o };
        s(2.62, .48, .64, k, { ...L(.019, .3), h: a }); s(2.62, .48, .64, k, { ...L(-.019, .3), h }); s(1.52, .33, .46, { rect: R.timetable }, { ...L(.027, .22), h: a }); s(1.52, .33, .46, { rect: R.timetable }, { ...L(-.027, .22), h });
        if (o.shelter) { const w = o.waitArea, b = h - Q, back = Math.max(0, (w.depth || 1.6) / 2 - .72), sx = w.x - Math.cos(b) * back, sy = w.y - Math.sin(b) * back; P.push({ m: 'shelter', x: sx, y: sy, z, h: b, lift: 0, glass: 'shelterGlass' });
          const ad = R['ad' + seed % 4], fr = R['ad' + (seed >>> 3) % 4], q = (z2, d, hh, r) => S.push({ x: sx + Math.sin(b) * z2 , y: sy - Math.cos(b) * z2, z: z + 1.2, h: hh, w: .8, hh: 1.62, rect: r, lit: 1 }); q(1.95 + .055, 0, b - Q, ad); q(1.95 - .055, 0, b + Q, fr); }
        break; }
    }
    return { x: o.x, y: o.y, P, S, U: bodies(o, P, S, z) };
  }
  /* the solid things in one item, each with the parts and plates that move with it */
  function bodies(o, P, S, z) {
    const L = [], mk = (k, q, parts, plates = [], wid) => { const B = BODY[k]; if (!B || o.style === 'wall') return; const u = { id: 'f' + k + Math.round(q.x * 20) + '_' + Math.round(q.y * 20), kind: B[0], x: q.x, y: q.y, h: q.h ?? o.h ?? 0, len: B[1], wid: wid || B[2], hgt: B[3], mass: B[4] || undefined, mode: B[5], z, parts, plates, from: { x: q.x, y: q.y, h: q.h ?? o.h ?? 0 } }; if (B[4]) for (const p of [...parts, ...plates]) p.u = u; L.push(u); return u; };
    switch (o.kind) {
      case 'wheelie': case 'cyclestand': for (const p of P) mk(o.kind, p, [p]); break;
      case 'guardrail': for (const p of P) mk('guardrail', p, [p]); break;
      case 'scaffold': for (const p of P) if (p.m === 'scaffold') mk('scaffold', { x: p.x + Math.cos(p.h) * 1.17, y: p.y + Math.sin(p.h) * 1.17, h: p.h }, []); break;
      case 'dig': for (const p of P) if (p.m === 'barrier' || p.m === 'cone') mk(p.m, p, [p]); else if (p.m === 'post') mk('sign', p, [p], S); break;
      case 'nameplate': if (o.post) mk('nameplate', o, P, S); break;
      case 'pole': { mk('pole', o, P.filter(p => p.m === 'stop'), S.filter(s => !s.lit)); const q = P.find(p => p.m === 'shelter'); if (q) L.push({ id: 'fshelter' + o.key, kind: 'shelter', x: q.x - Math.cos(q.h) * .05, y: q.y - Math.sin(q.h) * .05, h: q.h, len: 1.3, wid: 4, hgt: 2.4, mass: undefined, parts: [], plates: [] }); break; }
      default: mk(o.kind, o, P, S);
    }
    return L;
  }
  const ground = (x, y) => { const g = ctx.mods.ground?.surface?.(x, y, scr); return g && g.raw !== -1 ? g.z : ctx.data.height(x, y) + .12; }, scr = {}, stiff = [];
  const K = new Knock({ ctx, ground, blocked: (x, y) => { if (ctx.mods.buildings?.blockedAt?.(x, y)) return true; stiff.length = 0; ctx.mods.nature?.obstaclesNear?.(x, y, .3, stiff); K.grid.near(x, y, .3, stiff); for (const o of stiff) if (!o.mass && (o.x - x) ** 2 + (o.y - y) ** 2 < 9) { const c = Math.cos(o.h), s = Math.sin(o.h), a = Math.abs((x - o.x) * c + (y - o.y) * s), b = Math.abs((y - o.y) * c - (x - o.x) * s); if (a < o.len / 2 + .2 && b < o.wid / 2 + .2) return true; } return false; }, moved: draw });
  ctx.on('shift:start', () => { K.reset(); dirty = true; });
  /* pose of a part of something knocked over: turned and moved with it, tilted about its foot, resting on its edge. Leaves position in v and rotation in qt */
  const tl = new THREE.Quaternion(), ax = new THREE.Vector3();
  function pose(p, u, height) {
    const s = u.st, f = u.from, a = u.h - f.h, c = Math.cos(a), q = Math.sin(a), rx = p.x - f.x, ry = p.y - f.y, k = u.h, e = Math.abs(s.dx * Math.cos(k) + s.dy * Math.sin(k)) * u.len / 2 + Math.abs(-s.dx * Math.sin(k) + s.dy * Math.cos(k)) * u.wid / 2;
    tl.setFromAxisAngle(ax.set(-s.dy, 0, -s.dx), s.th); v.set(rx * c - ry * q, height, -(rx * q + ry * c)).applyQuaternion(tl); const g = e * (1 - Math.cos(s.th)); v.x += u.x + s.dx * g; v.z -= u.y + s.dy * g; v.y += s.z + e * Math.sin(s.th); qt.setFromAxisAngle(YA, p.h + a).premultiply(tl); return s;
  }
  function drawPart(p, o, i) { if (p.u?.st) pose(p, p.u, p.z - p.u.z); else { v.set(p.x, p.z, -p.y); qt.setFromAxisAngle(YA, p.h); } mtx.compose(v, qt, sc.set(1, p.sy || 1, p.sy || 1)); o.b.m.setMatrixAt(i, mtx); }
  function drawPlate(s, i) { const [A, , , T] = pa.map(a => a.array); if (s.u?.st) { const t = pose(s, s.u, s.z - s.u.z); A[i] = v.x; A[i + 1] = v.y; A[i + 2] = v.z; A[i + 3] = s.h + s.u.h - s.u.from.h; T[i] = -t.dy * t.th; T[i + 1] = 0; T[i + 2] = -t.dx * t.th; } else { A[i] = s.x; A[i + 1] = s.z; A[i + 2] = -s.y; A[i + 3] = s.h; const t = s.lean || 0; T[i] = Math.sin(s.h) * t; T[i + 1] = 0; T[i + 2] = Math.cos(s.h) * t; } }
  /* only the struck thing's own slots are written again */
  function draw(u) { if (dirty) return; for (const p of u.parts) if (p.n === round) drawPart(p, p.o, p.i); for (const s of u.plates) if (s.n === round) { drawPlate(s, s.i); for (const a of [pa[0], pa[3]]) { a.addUpdateRange(s.i, 4); a.needsUpdate = true; } } }
  let round = 0;
  async function load(cx, cy) {
    const N = ctx.mods.net; if (!N || !N.furniture) return; const k = cellKey(cx, cy); if (cells.has(k)) return; const rec = []; cells.set(k, rec); let list = [];
    try { list = await N.furniture(cx, cy) || []; } catch (e) { if (cells.get(k) === rec) cells.delete(k); throw e; } const own = N.placed ? null : places[k]; if (own) { list = list.filter(o => own.keep.includes(o.kind) || !own.clear.some(c => (c[0] - o.x) ** 2 + (c[1] - o.y) ** 2 < c[2] ** 2)); for (const [kind, x, y, h, e] of own.items) list.push({ kind, x, y, h, ...e }); } for (const o of list) rec.push(expand(o)); for (const [kind, x, y, h, a, b] of works[k] || []) rec.push(expand({ kind, x, y, h, bays: a, eaves: b })); if (N.poles) for (const p of await N.poles(cx, cy) || []) rec.push(expand({ kind: 'pole', ...p, x: p.flag ? p.flag.x : p.x, y: p.flag ? p.flag.y : p.y, routes: (p.routes || []).map(r => typeof r === 'string' ? r.replace(/-(in|out)$/, '') : r.route || r).filter((r, i, a) => a.indexOf(r) === i) })); if (cells.get(k) !== rec) return; for (const r of rec) for (const u of r.U) K.add(u); rec.in = true; dirty = true;
  }
  const at = new THREE.Vector3(1e9, 0, 0), live = [], mtx = new THREE.Matrix4(), qt = new THREE.Quaternion(), YA = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3(); let dirty = true;
  const pl = [];
  function deal() {
    round++; ctx.camera.getWorldPosition(at); for (const k in M) M[k].n = 0; for (const b of batches) b.n = 0; lamps.length = 0; for (const o of Object.values(glassPool)) o.n = 0; live.length = 0; pl.length = 0;
    for (const rec of cells.values()) for (const r of rec) { const d = Math.hypot(r.x - at.x, r.y + at.z); if (d > 430) continue; for (const p of r.P) { const sp = SPEC[p.m]; if (d < sp[1]) { p.d = d; live.push(p); } } if (d < 170) for (const s of r.S) { s.d = d; pl.push(s); } }
    live.sort((a, b) => a.d - b.d);
    for (const p of live) { const d = p.d; const sp = SPEC[p.m], o = pool(p.m, sp[2] && d > sp[2]), B = o.b; if (o.n >= o.cap || B.n >= B.cap) continue; o.n++; const i = B.n++; B.m.setGeometryIdAt(i, o.gid); B.m.setVisibleAt(i, true); drawPart(p, o, i); if (p.u) { p.o = o; p.i = i; p.n = round; } const c = p.c; B.m.setColorAt(i, c ? item.set(c[0], c[1], c[2], p.lift) : item.set(0, 0, 0, p.lift)); if (p.sig !== undefined || p.bel !== undefined) { p.li = i; p.lb = B.m; p.ls = -1; lamps.push(p); } if (p.glass && d < (p.glass !== 'flowers' ? 120 : petals.map ? sp[2] : 0)) { const g = gpool(p.glass); if (g.n < 14) g.m.instanceMatrix.array.set(mtx.elements, 16 * g.n++); } }
    for (const b of batches) { for (let i = b.n; i < b.was; i++) b.m.setVisibleAt(i, false); b.was = b.n; b.m.visible = b.n > 0; } for (const g of Object.values(glassPool)) { g.m.count = g.n; g.m.visible = g.n > 0; g.m.instanceMatrix.needsUpdate = true; }
    pl.sort((a, b) => a.d - b.d); sheet.age(); let n = 0; const [, B, C] = pa.map(a => a.array);
    for (const s of pl) { const d = s.d; if (n >= PLATES) break; let r = s.rect; if (!r) { if (d > 130) continue; r = sheet.slot(s.slot, s.key, s.o, d); if (!r) continue; } const i = 4 * n++; drawPlate(s, i); s.i = i; s.n = round; B[i] = r[0]; B[i + 1] = r[1]; B[i + 2] = r[2]; B[i + 3] = r[3] * (s.vh || 1); C[i] = s.w; C[i + 1] = s.hh; C[i + 2] = s.lit || 0; C[i + 3] = s.dark || 0; }
    pg.instanceCount = n; plates.visible = n > 0; for (const a of pa) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; } dirty = false;
  }
  let tick = 1; const set = (i, r, g, b, k = 1) => U.uGlow.value[i].set(r * k, g * k, b * k);
  function states(time) {
    const N = ctx.mods.net; for (const p of lamps) {
      let r = 0, a = 0, g = 0; if (p.bel !== undefined) a = (time * .75 + p.bel) % 1 < .5 ? 1 : .03; else { const s = N.signals[p.sig], q = s ? s.state(p.group) : 'r'; r = q === 'r' || q === 'ra' ? 1 : 0; a = q === 'a' || q === 'ra' ? 1 : 0; g = q === 'g' ? 1 : q === 'f' ? (p.group === 'p' && time * 1.4 % 1 < .5 ? 1 : 0) : 0; }
      const k = r + a * 2 + g * 4; if (k !== p.ls) { p.ls = k; p.lb.setColorAt(p.li, item.set(r, a, g, p.lift)); }
    }
  }
  return {
    name: 'furniture', sheet, pools: M, plates, knock: K,
    obstaclesNear: (x, y, r, out) => K.near(x, y, r, out),
    async loadCell(cx, cy) { await load(cx, cy); return null; },
    update(dt, time) {
      const G = ctx.mods.light?.glow, e = ctx.state.env, sig = G ? Math.max(G.signal, .9) : 2; set(1, 1, .055, .02, sig); set(2, 1, .42, .03, sig); set(3, .03, 1, .42, sig * .8); const L = G ? G.lamp : e.night * 4; set(4, 1, .84, .6, L); const pn = G ? Math.min(G.sign, G.shop) * (ctx.mods.light.on ?? 0) : e.night; set(5, 1, .95, .85, pn * .8); U.uWetF.value = e.wet;
      for (const k of cells.keys()) if (!ctx.stream.cells.has(k)) { const l = cells.get(k); if (l.in) for (const r of l) for (const u of r.U) K.drop(u); cells.delete(k); dirty = true; }
      const c = ctx.camera.matrixWorld.elements; if (dirty || (c[12] - at.x) ** 2 + (c[14] - at.z) ** 2 > 9) { deal(); tick = 1; } K.update(dt); K.wake(); tick += dt; if (tick > .1) { tick = 0; states(time); } sheet.flush(ctx.renderer);
    },
  };
}

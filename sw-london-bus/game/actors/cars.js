/* Vehicle models and their GPU side: every vehicle in the world is one BatchedMesh for bodies, one for glass, one InstancedMesh for contact shadows,
   and at night one for light pools and one for lamp glare. Geometry comes from tools/cars_model.py (cars.bin.gz). */
import * as THREE from 'three';
import { gz } from '../core/data.js';
import { tex } from '../core/assets.js';
import { swapIn } from '../core/later.js';

export const INST = 5;                                                 // texels per vehicle in the state texture
export const PLATES = 64;                                              // 4 x 16 grid in plates.webp: white fronts, yellow rears, then four painted signs
const Q = 1 / 4000;
export async function loadModels(url = 'assets/cars/cars.bin.gz') {
  const src = await gz(url), n = new Uint32Array(src, 0, 1)[0], head = JSON.parse(new TextDecoder().decode(new Uint8Array(src, 4, n)));
  const geo = (e, b = src, base = 4 + n) => {
    const [op, on, oc, om, ou, oi] = e.o, N = e.n, P = new Int16Array(b, base + op, N * 4), p = new Float32Array(N * 3), a = new Float32Array(N * 3), D = new Int8Array(b, base + on, N * 4), r = (e.r[0] || 0) * Q;
    for (let i = 0; i < N; i++) { p[3 * i] = P[4 * i] * Q; p[3 * i + 1] = P[4 * i + 1] * Q; p[3 * i + 2] = P[4 * i + 2] * Q; a[3 * i] = P[4 * i + 3] * Q; a[3 * i + 1] = r; a[3 * i + 2] = D[4 * i + 3]; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b, base + on, N * 4), 4, true));
    g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(b, base + oc, N * 4), 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(b, base + om, N * 4), 4, false));
    g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(b, base + ou, N * 2), 2, false)); g.setAttribute('aAxle', new THREE.BufferAttribute(a, 3));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, base + oi, e.i), 1)); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  };
  const lampsOf = g => { const p = g.attributes.position, a = g.attributes.aMat, L = {}; for (const [n, ch] of [['head', 2], ['tail', 3], ['ampL', 5], ['ampR', 6]]) for (const end of n === 'head' ? [1] : n === 'tail' ? [-1] : [1, -1]) { let c = 0, x = 0, y = 0, z = 0; for (let i = 0; i < p.count; i++) { if (Math.round(a.getW(i)) !== ch || p.getX(i) * end < .3 || (ch < 5 && p.getZ(i) > .02)) continue; c++; x += p.getX(i); y += p.getY(i); z += p.getZ(i); } if (c) L[n + (n[0] === 'a' ? end > 0 ? 'F' : 'B' : '')] = [x / c, y / c, -z / c]; } return L; };
  /* the build puts the closest bodies in a second file (tools/split_packs.mjs): until that is here the next shape stands in, in a space of the right size */
  for (const m of head.models) m.lods.forEach((l, k) => { if (l.glass) l.glass = geo(l.glass); if (l.later) { l.near = l.body; l.body = geo(m.lods[k + 1].body); return; } l.body = geo(l.body); m.lamps ||= lampsOf(l.body); });
  head.models.near = async () => { const b = await gz(url.replace('.bin', '_near.bin')); return e => geo(e, b, 0); };
  return head.models;
}

/* UK registrations by share: greys, black, white, blue, red, the rest. m = metallic flake. */
export const PAINTS = [[.17, 0x5b6066, 1], [.10, 0x3b3f44, 1], [.07, 0x8d9194, 1], [.19, 0x101113, 1], [.15, 0xe6e7e4, 0], [.06, 0xb9bcbd, 1], [.08, 0x1c3557, 1], [.045, 0x0e2036, 1], [.02, 0x4a7196, 1], [.055, 0x8d1016, 0], [.015, 0x5d1016, 1], [.015, 0x1f3b2c, 1], [.012, 0xc9b89a, 1], [.01, 0xc25a1c, 0], [.008, 0xc7b02a, 0], [.01, 0x6d7a63, 0]];
export function pickPaint(r) { let t = 0; for (const p of PAINTS) t += p[0]; r *= t; for (const p of PAINTS) if ((r -= p[0]) <= 0) return p; return PAINTS[0]; }

const VERT_PARS = `
attribute vec4 aCol; attribute vec4 aMat; attribute vec3 aAxle; uniform highp sampler2D uInst; uniform float uAO;
varying vec4 vCol; varying vec4 vMt; varying vec3 vEm; varying vec2 vPl; varying vec3 vObj; varying float vDirt;
vec4 cInst(int i,int k){ int j=i*${INST}+k, w=textureSize(uInst,0).x; return texelFetch(uInst, ivec2(j%w, j/w), 0); }
/* a cyclist's legs: two-bone reach from hip to pedal, same numbers as tools/cars_fleet.py */
void cKnee(float th, out vec2 K, out vec2 A){ const vec2 H = vec2(-.24,.98); A = vec2(-.08,.28) + .17 * vec2(cos(th), sin(th)) + vec2(-.06,.085); vec2 d = A - H; float D = length(d), a = atan(d.y, d.x) + acos(clamp(D * D / (.86 * D), -1., 1.)); K = H + .43 * vec2(cos(a), sin(a)); }
void cLeg(float roll, float part, out mat3 R, out vec3 piv, out vec3 to){
  float th = -roll * .42; bool rt = part == 5. || part == 7.; float a; vec2 K0, A0, K, A;
  if (part > 7.5) { a = th; piv = to = vec3(-.08,.28,0.); }
  else { cKnee(rt ? 3.14159 : 0., K0, A0); cKnee(rt ? th + 3.14159 : th, K, A); cKnee(0., K0, A0); vec2 H = vec2(-.24,.98);
    if (part < 5.5) { vec2 p = K0 - H, q = K - H; a = atan(q.y, q.x) - atan(p.y, p.x); piv = to = vec3(H, 0.); } else { vec2 p = A0 - K0, q = A - K; a = atan(q.y, q.x) - atan(p.y, p.x); piv = vec3(A0, 0.); to = vec3(A, 0.); } }
  float c = cos(a), s = sin(a); R = mat3(c,s,0., -s,c,0., 0.,0.,1.); }
mat3 cRot(vec4 a, float part){                                         // wheels: roll about z then steer about y (three.js axes, forward +x)
  float r = part < 2.5 ? -a.x : 0., c=cos(r), s=sin(r); mat3 R = mat3(c,s,0., -s,c,0., 0.,0.,1.);
  if (part < 1.5) { float d=cos(a.y), e=sin(a.y); R = mat3(d,0.,-e, 0.,1.,0., e,0.,d) * R; } return R; }
`;
const VERT_INIT = `
int cId = int(getIndirectIndex(gl_DrawID)); vec4 cA = cInst(cId,0), cB = cInst(cId,1), cC = cInst(cId,2), cD = cInst(cId,3), cE = cInst(cId,4);
vec3 cDn = position - cE.xyz; float cDk = cE.w > 0. ? cE.w * exp(-dot(cDn, cDn) * 5.5) : 0.;   // dent: place in the model, depth
float cPart = aAxle.z; bool cWheel = cPart > .5 && cPart < 2.5; mat3 cW = cWheel ? cRot(cA, cPart) : mat3(1.); vec3 cPv = vec3(0.), cPt = vec3(0.); if (cPart > 3.5) cLeg(cA.x, cPart, cW, cPv, cPt);
float cCp = cos(cA.z), cSp = sin(cA.z), cCr = cos(cA.w), cSr = sin(cA.w); mat3 cBody = mat3(cCp,cSp,0., -cSp,cCp,0., 0.,0.,1.) * mat3(1.,0.,0., 0.,cCr,cSr, 0.,-cSr,cCr);
float cSide = position.z < 0. ? 1. : -1.;
vec3 cPos(vec3 p){ return p; }
`;
const NORMAL_V = `vec3 objectNormal = cWheel || cPart > 3.5 ? cW * normal : cBody * normalize(normal + cDk * (cDn * 7. + 2.6 * sin(position.yzx * 31. + position.zxy * 17.)));`;
const POS_V = `
vec3 transformed = position;
if (cWheel) { float zc = cPart < 1.5 ? sign(position.z) * cHubZ * step(.4, abs(position.z)) : 0.; vec3 c = vec3(aAxle.x, aAxle.y, zc); transformed = cW * (position - c) + c; }
else if (cPart > 3.5) transformed = cW * (position - cPv) + cPt;
else { vec3 cDp = position - normalize(vec3(cE.x, .1, cE.z) + 1e-4) * cDk * (.8 + .35 * sin(position.y * 29. + position.x * 13. + position.z * 19.)); transformed = cBody * (cDp - vec3(0.,.35,0.)) + vec3(0.,.35,0.); if (cPart > 2.5 && cC.w < .5) transformed = vec3(0.,.6,0.); }
`;
/* aMat = paint mask, roughness, metalness, emissive channel */
const COLOR_V = `
vCol = vec4(pow(aCol.rgb, vec3(2.2)), aCol.a); vMt = vec4(aMat.xyz / 255., 0.); vObj = position; vDirt = cD.x; vPl = vec2(-1.); vEm = vec3(0.);
#ifdef USE_BATCHING_COLOR
vec4 cPaint = getBatchingColor(float(cId)); if (aMat.x > 127.) { vCol.rgb = cPaint.rgb; vMt.w = cD.w; }
#endif
if (cDk > .004) vCol.rgb *= 1. - min(.65, cDk * 5.) * step(.25, fract(position.y * 9. + position.x * 3.7 + position.z * 5.1));
int ch = int(aMat.w + .5);
if (ch == 1) vEm = vec3(1.,.98,.94) * cB.x; else if (ch == 2) vEm = vec3(1.,.96,.88) * cB.y; else if (ch == 3) vEm = vec3(1.,.02,.015) * cB.z; else if (ch == 4) vEm = vec3(1.,.025,.015) * max(cB.w, cB.z * .35);
else if (ch == 5) vEm = vec3(1.,.33,.02) * cC.x; else if (ch == 6) vEm = vec3(1.,.33,.02) * cC.y; else if (ch == 7) vEm = vec3(1.) * cC.z; else if (ch == 8) vEm = vec3(.35) * cB.z; else if (ch == 9) vEm = vec3(1.,.42,.06) * cD.z; else if (ch == 10) vEm = vec3(.9,.8,.6) * cD.z;
if (cE.w > .05) vEm *= smoothstep(.32, .5, length(cDn));
if (uv.x > 32000.) vPl = uv / 8191. - vec2(4., 0.); else if (uv.x > 16000.) { vec2 q = uv / 8191.; vPl = vec2((q.x - 2. + mod(cD.y, 4.)) / 4., (min(q.y, q.y >= 1.999 ? 9. : 1.) - (q.y > 1.5 ? 2. : 0.) + floor(cD.y / 4.) + (q.y > 1.5 ? 16. : 0.)) / 48.); }
`;
const FRAG_PARS = `
uniform sampler2D uPlates; uniform float uWet; varying vec4 vCol; varying vec4 vMt; varying vec3 vEm; varying vec2 vPl; varying vec3 vObj; varying float vDirt;
float cH(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float cN(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(cH(i),cH(i+vec2(1,0)),f.x), mix(cH(i+vec2(0,1)),cH(i+vec2(1,1)),f.x), f.y); }
`;
/* The sky map knows nothing of the street, so the lower part of every reflection is replaced by terraces and road lit by that same sky.
   Without this parked cars look like they stand in a field. */
const STREET = `
  float cEl = reflectVec.y, cAz = atan(reflectVec.z, reflectVec.x), cSoft = .02 + roughness * .5;
  float cHz = .13 + .20 * cN(vec2(cAz * 4.2 + cameraPosition.x * .02, cameraPosition.z * .02)) + .07 * step(.55, cN(vec2(cAz * 13., 3.)));
  vec3 cAmb = textureLod(envMap, envMapRotation * vec3(0.,1.,0.), ENVMAP_MAX_LOD).rgb, cSide = textureLod(envMap, envMapRotation * normalize(vec3(-reflectVec.x, .25, -reflectVec.z)), ENVMAP_MAX_LOD).rgb;
  vec3 cWall = cSide * vec3(.30,.255,.215) * (.55 + .7 * cN(vec2(cAz * 9., cEl * 14.))), cRoad = cAmb * mix(.13, .20, smoothstep(-.5, 0., cEl));
  float cM = 1. - smoothstep(cHz - cSoft, cHz + cSoft, cEl); envMapColor.rgb = mix(envMapColor.rgb, mix(cWall, cRoad, smoothstep(.02 + cSoft, -.03 - cSoft, cEl)), cM);
`;
function patch(mat, U, glass, hub) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS)
      .replace('void main() {', 'void main() {\n').replace('#include <uv_vertex>', '').replace('#include <color_vertex>', '')
      .replace('#include <batching_vertex>', '#include <batching_vertex>\n' + VERT_INIT.replace(/vec3 cPos.*\n/, '') + 'float cHubZ = ' + 'cD.z < -1. ? 0. : uHub;\n' + COLOR_V)
      .replace('#include <beginnormal_vertex>', NORMAL_V).replace('#include <begin_vertex>', POS_V);
    s.vertexShader = s.vertexShader.replace('uniform float uAO;', 'uniform float uHub;').replace(/attribute vec3 normal;/g, '');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_PARS)
      .replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment.replace(/(vec4 envMapColor = textureLod\( envMap, envMapRotation \* reflectVec, roughnessToMip\( roughness \) \);)/, '$1\n' + STREET))
      .replace('#include <color_fragment>', glass ? 'float cClear = step(.5, vCol.r); diffuseColor = vec4(vec3(0.), 1.);' : `
        diffuseColor.rgb = vCol.rgb; vec2 cQ = vObj.xz * vec2(3.1, 5.) + vObj.y * 4.; float cLow = smoothstep(.95, .12, vObj.y), cDt = clamp(vDirt * (cLow * (.45 + .8 * cN(cQ * 2.)) + .10 + .16 * cN(vObj.xy * 9.)), 0., .85);
        if (vPl.x >= 0.) { diffuseColor.rgb = texture2D(uPlates, vPl).rgb; cDt *= .5; }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.135, .115, .092), cDt * .8);`)
      .replace('#include <roughnessmap_fragment>', glass ? 'float roughnessFactor = .045;' : 'float roughnessFactor = mix(vMt.y, .85, cDt * (1. - .6 * uWet));')
      .replace('#include <metalnessmap_fragment>', glass ? 'float metalnessFactor = 0.;' : 'float metalnessFactor = mix(vMt.z, .55, vMt.w * vMt.x) * (1. - cDt);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vEm;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n' + (glass ? '' : `
        #ifdef USE_CLEARCOAT
        { float solid = vMt.x * (1. - vMt.w) * (1. - cDt); material.specularColor *= 1. - solid; material.specularColorBlended *= 1. - solid; }
        material.clearcoat = vMt.x * (1. - cDt); material.clearcoatRoughness = max(material.clearcoatRoughness, .03 + cDt * .3);
        #endif`))
      .replace('#include <aomap_fragment>', glass ? '' : `
        float cAO = vCol.a, cNV = saturate(dot(geometryNormal, geometryViewDir)), cSO = saturate(pow(cNV + cAO, 1.5) - 1. + cAO); cSO = min(cSO, cAO * 1.6);
        reflectedLight.indirectDiffuse *= cAO; reflectedLight.indirectSpecular *= cSO; reflectedLight.directDiffuse *= mix(1., cAO, .35); reflectedLight.directSpecular *= smoothstep(0., .35, cAO);
        #ifdef USE_CLEARCOAT
        clearcoatSpecularIndirect *= cSO;
        #endif`)
      .replace('#include <opaque_fragment>', glass ? `
        float cFr = pow(1. - saturate(dot(geometryNormal, geometryViewDir)), 5.);                     // premultiplied: reflection adds, tint covers
        gl_FragColor = vec4(totalSpecular + totalEmissiveRadiance, mix(mix(.62, .10, cClear), 1., cFr * .8));` : '#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => 'car' + glass + hub + (mat.clearcoat > 0);
}

/* depth-only pass must turn wheels too, but nobody can tell, so it stays with the stock depth material */
export class Fleet {
  constructor(ctx, models, plates, max = 420) {
    this.ctx = ctx; this.models = models; this.max = max; let v = 0, i = 0, gv = 0, gi = 0;
    for (const m of models) for (const l of m.lods) { v += l.near ? l.near.n : l.body.attributes.position.count; i += l.near ? l.near.i : l.body.index.count; if (l.glass) { gv += l.glass.attributes.position.count; gi += l.glass.index.count; } }
    const W = 64, H = Math.ceil(max * INST / W); this.inst = new Float32Array(W * H * 4); this.tex = new THREE.DataTexture(this.inst, W, H, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true;
    this.U = { uInst: { value: this.tex }, uPlates: { value: plates }, uWet: { value: 0 }, uHub: { value: .78 } };
    const hi = ctx.quality.tier > 0, Mat = hi ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
    const mb = new Mat({ color: 0xffffff }); if (hi) { mb.clearcoat = 1; mb.clearcoatRoughness = .04; } patch(mb, this.U, false, 0);
    const mg = new THREE.MeshStandardMaterial({ color: 0, transparent: true, depthWrite: false, premultipliedAlpha: true }); mg.blending = THREE.CustomBlending; mg.blendSrc = THREE.OneFactor; mg.blendDst = THREE.OneMinusSrcAlphaFactor; patch(mg, this.U, true, 0);
    const B = this.body = new THREE.BatchedMesh(max, v, i, mb), G = this.glass = new THREE.BatchedMesh(max, gv, gi, mg);
    B.castShadow = B.receiveShadow = true; B.frustumCulled = G.frustumCulled = false; G.sortObjects = true; B.sortObjects = true; B.name = 'cars'; G.name = 'cars-glass'; G.renderOrder = 3;
    /* shadows come from the far models: this batch draws nothing in the picture, only in the shadow pass */
    let cv = 0, ci = 0; const last = m => m.lods[m.lods.length - 1].body; for (const m of models) { cv += last(m).attributes.position.count; ci += last(m).index.count; }
    const C = this.cast = new THREE.BatchedMesh(max, cv, ci, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); C.castShadow = true; C.receiveShadow = C.frustumCulled = C.sortObjects = false; C.name = 'cars-shadow'; B.castShadow = false;
    const cull = C.onBeforeRender; C.onBeforeRender = function (r, scene, ...a) { if (scene) this._multiDrawCount = 0; else cull.call(this, r, scene, ...a); };
    this.cid = models.map(m => { const g = new THREE.BufferGeometry(); g.setAttribute('position', last(m).attributes.position); g.setIndex(last(m).index); return C.addGeometry(g); });
    this.gid = models.map(m => m.lods.map(l => ({ body: l.near ? B.addGeometry(l.body, l.near.n, l.near.i) : B.addGeometry(l.body), glass: l.glass ? G.addGeometry(l.glass) : -1 })));
    const late = models.flatMap((m, k) => m.lods.flatMap((l, j) => l.near ? [{ k, j, e: l.near }] : []));
    if (late.length) ctx.later('cars', async () => { const make = await models.near(); await swapIn(ctx, late.map(({ k, j, e }) => ({ busy: () => this.items.some(t => t && t.kind === k && t.lod === j), put: () => B.setGeometryAt(this.gid[k][j].body, make(e)) }))); });
    this.free = []; this.items = [];
    for (let k = 0; k < max; k++) { B.addInstance(this.gid[0][0].body); G.addInstance(this.gid[0][0].glass); C.addInstance(this.cid[0]); C.setVisibleAt(k, false); B.setVisibleAt(k, false); G.setVisibleAt(k, false); this.free.push(max - 1 - k); }
    this.group = new THREE.Group(); this.group.add(B, G, C); this.extras();
    for (const m of models) for (const l of m.lods) { l.tris = l.body.index.count / 3; l.body = l.glass = null; }
  }
  extras() {
    const max = this.max, q = new THREE.PlaneGeometry(1, 1); q.rotateX(-Math.PI / 2);
    const sh = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, uniforms: { uK: { value: .8 } },
      vertexShader: `varying vec2 v; varying vec2 vS; void main(){ v = position.xz * 2.; vec4 m = instanceMatrix * vec4(position, 1.); vS = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz)); gl_Position = projectionMatrix * modelViewMatrix * m; }`,
      fragmentShader: `varying vec2 v; varying vec2 vS; uniform float uK; void main(){ vec2 h = vS * .5, q = abs(v) * h - (h - .55); float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.); float a = smoothstep(.42, -.42, d); gl_FragColor = vec4(0., 0., 0., a * a * uK); }` });
    const S = this.blob = new THREE.InstancedMesh(q, sh, max); S.frustumCulled = false; S.renderOrder = 1; S.count = 0; this.group.add(S);
    /* pools of light on the road: two beams ahead, red wash behind */
    const pg = new THREE.PlaneGeometry(1, 1, 6, 1); pg.rotateX(-Math.PI / 2); this.poolCol = new THREE.InstancedBufferAttribute(new Float32Array(160 * 4), 4); pg.setAttribute('aC', this.poolCol);
    const pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, uniforms: {},
      vertexShader: `attribute vec4 aC; varying vec2 v; varying vec4 c; void main(){ v = uv; c = aC; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }`,
      fragmentShader: `varying vec2 v; varying vec4 c; void main(){ float x = v.x, y = (v.y - .5) * 2.; float a;
        if (c.a > .5) { float s = mix(.34, .9, x), k = mix(.30, .0, smoothstep(0., .5, x)); a = (exp(-pow((y - k) / s, 2.) * 3.) + exp(-pow((y + k) / s, 2.) * 3.)) * smoothstep(0., .10, x) * pow(1. - x, 1.7); }
        else a = pow(max(0., 1. - length(vec2(x - .0, y * .8))), 2.); a *= smoothstep(1., .8, abs(y)); gl_FragColor = vec4(c.rgb * a, 1.); }` });
    const P = this.pool = new THREE.InstancedMesh(pg, pm, 160); P.frustumCulled = false; P.renderOrder = 2; P.count = 0; this.group.add(P);
    const gg = new THREE.PlaneGeometry(1, 1); this.gP = new THREE.InstancedBufferAttribute(new Float32Array(480 * 4), 4); this.gC = new THREE.InstancedBufferAttribute(new Float32Array(480 * 3), 3); const ig = new THREE.InstancedBufferGeometry(); ig.index = gg.index; ig.attributes.position = gg.attributes.position; ig.setAttribute('aP', this.gP); ig.setAttribute('aC', this.gC); ig.instanceCount = 0;
    const gm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec4 aP; attribute vec3 aC; varying vec2 v; varying vec3 c; void main(){ v = position.xy * 2.; c = aC; vec4 p = viewMatrix * vec4(aP.xyz, 1.); float d = -p.z; p.xy += position.xy * aP.w * (1. + d * .025); p.z += .25; gl_Position = projectionMatrix * p; }`,
      fragmentShader: `varying vec2 v; varying vec3 c; void main(){ float r = length(v); float a = pow(max(0., 1. - r), 3.) * .55 + exp(-r * r * 60.) * .9; gl_FragColor = vec4(c * a, 1.); }` });
    const L = this.glare = new THREE.Mesh(ig, gm); L.frustumCulled = false; L.renderOrder = 6; this.group.add(L);
  }
  alloc(kind, paint, metallic, plate, dirt) {
    const id = this.free.pop(); if (id === undefined) return -1; const o = id * INST * 4; this.inst.fill(0, o, o + INST * 4); this.inst[o + 12] = dirt; this.inst[o + 13] = plate % PLATES; this.inst[o + 15] = metallic;
    this.body.setColorAt(id, _c.setHex(paint)); this.items[id] = { kind, lod: -1, cast: false }; this.cast.setGeometryIdAt(id, this.cid[kind]); return id;
  }
  release(id) { if (id < 0 || !this.items[id]) return; this.items[id] = null; this.body.setVisibleAt(id, false); this.glass.setVisibleAt(id, false); this.cast.setVisibleAt(id, false); this.free.push(id); }
  setCast(id, on, m) { const it = this.items[id]; if (on !== it.cast) { it.cast = on; this.cast.setVisibleAt(id, on); } if (on && m) this.cast.setMatrixAt(id, SHR.multiplyMatrices(m, IN)); }
  setMatrix(id, m) { this.body.setMatrixAt(id, m); this.glass.setMatrixAt(id, m); }
  setLod(id, lod) {
    const it = this.items[id]; if (it.lod === lod) return; it.lod = lod; if (lod < 0) { this.body.setVisibleAt(id, false); this.glass.setVisibleAt(id, false); return; }
    const g = this.gid[it.kind], q = g[Math.min(lod, g.length - 1)]; this.body.setGeometryIdAt(id, q.body); this.body.setVisibleAt(id, true); if (q.glass >= 0) this.glass.setGeometryIdAt(id, q.glass); this.glass.setVisibleAt(id, q.glass >= 0);
  }
  flush() { this.tex.needsUpdate = true; }
}
const _c = new THREE.Color(), SHR = new THREE.Matrix4(), IN = new THREE.Matrix4().makeScale(.96, .97, .94);
export async function createFleet(ctx, max) { const [m, p] = await Promise.all([loadModels(), tex('assets/cars/plates.webp', { repeat: false, aniso: 8 })]); return new Fleet(ctx, m, p, max); }

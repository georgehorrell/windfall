/* Materials for the bus. Vertex colour carries albedo x baked shade (stored as a square root) and, in alpha, roughness with a metal flag, so one material covers nearly every untextured part. */
import * as THREE from 'three';
import { tex } from '../core/assets.js';
const A = 'assets/bus/';
export async function makeMaterials(ctx) {
  const tier = ctx.quality?.tier ?? 1, lampU = { value: new Float32Array(16) }, U = { amb: { value: 1 }, ambIn: { value: .5 }, ambUp: { value: .62 }, fill: { value: new THREE.Color(0, 0, 0) }, fillUp: { value: new THREE.Color(0, 0, 0) }, fillDec: { value: new THREE.Color(0, 0, 0) }, fillCab: { value: new THREE.Color(0, 0, 0) }, wet: { value: 0 }, dirt: { value: .6 }, sky: { value: .25 } };
  const get = (f, o) => tex(A + f, o).catch(e => { ctx.warn('bus texture ' + f, e); return null; }), [paintMap, decalMap, clothMap, grain, cabDecal] = await Promise.all([get('paint.webp', { srgb: false, repeat: false, aniso: 8 }), get('decals.webp', { repeat: false, aniso: 8 }), get('cloth.webp', { aniso: 4 }), get('cabgrain.webp', { srgb: false, aniso: 4 }), get('cabdecal.webp', { repeat: false, aniso: 8 })]);
  const CODE = 'diffuseColor.rgb *= vColor.rgb * vColor.rgb;', ROUGH = 'float roughnessFactor = vColor.a < .5 ? vColor.a / .49 : (vColor.a - .51) / .49;', METAL = 'float metalnessFactor = step(vColor.a, .5);';
  const AMB = `#include <lights_fragment_end>
    reflectedLight.indirectDiffuse *= uAmb; reflectedLight.indirectSpecular *= uAmb;`, FILL = `#include <aomap_fragment>
    { vec3 wn = inverseTransformDirection(normal, viewMatrix); reflectedLight.indirectDiffuse += diffuseColor.rgb * uFill * (.80 + .20 * wn.y); }`;
  /* fr: replacements in the fragment shader; u: uniforms */
  const make = (o, fr = {}, u = {}, pars = '', vs = null, vpars = '') => {
    const m = new (o.physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)(Object.assign({ vertexColors: true, roughness: 1, metalness: 0 }, (({ physical, ...r }) => r)(o)));
    const key = JSON.stringify(fr) + pars + (vs || '') + vpars; m.customProgramCacheKey = () => 'bus' + key;
    m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + pars); for (const k in fr) s.fragmentShader = s.fragmentShader.replace(`#include <${k}>`, fr[k]); if (vs) for (const k in vs) s.vertexShader = s.vertexShader.replace(`#include <${k}>`, vs[k]); if (vpars) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + vpars); };
    return m;
  };
  const coded = { color_fragment: CODE, roughnessmap_fragment: ROUGH, metalnessmap_fragment: METAL };
  const uber = make({}, coded), inPars = 'uniform float uAmb; uniform vec3 uFill;', inner = (a, f, extra = {}, fr = {}, pars = '', u = {}) => make(extra, { ...coded, lights_fragment_end: AMB, aomap_fragment: FILL, ...fr }, { uAmb: a, uFill: f, ...u }, inPars + pars);
  const inside = inner(U.ambIn, U.fill), insideUp = inner(U.ambUp, U.fillUp), cab = inner(U.ambIn, U.fillCab);
  // cloth: moquette texture under the vertex shade
  const cl = { color_fragment: CODE, roughnessmap_fragment: ROUGH }, cloth = inner(U.ambIn, U.fill, { map: clothMap }, cl), clothUp = inner(U.ambUp, U.fillUp, { map: clothMap }, cl);
  // cab plastics: tiling grain (R height for a cheap bump, G scuffs, B dust) over the vertex colour, uv in tiles
  const cabTex = inner(U.ambIn, U.fillCab, {}, grain ? {
    normal_fragment_maps: `{ vec2 dx = dFdx(vGr), dy = dFdy(vGr); float h0 = gr.r, hx = texture2D(uGrain, vGr + dx).r, hy = texture2D(uGrain, vGr + dy).r; float fade = 1. - smoothstep(.02, .09, max(length(dx), length(dy)));
      vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); vec3 r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1); vec3 sg = sign(det) * ((hx - h0) * r1 + (hy - h0) * r2); normal = normalize(abs(det) * normal - .0011 * fade * sg); }`,
    color_fragment: 'vec3 gr = texture2D(uGrain, vGr).rgb; vec3 g2 = texture2D(uGrain, vGr * .23 + .37).rgb; ' + CODE + ' float scuff = smoothstep(.45, .9, g2.g) * .6 + smoothstep(.6, .95, gr.g) * .3; diffuseColor.rgb = mix(diffuseColor.rgb * (.86 + .28 * gr.r), vec3(.16, .155, .145), scuff * .22 + g2.b * .07);',
    roughnessmap_fragment: ROUGH + ' roughnessFactor = clamp(roughnessFactor + (g2.b - .4) * .22 + scuff * .12, .05, 1.);' } : {}, 'uniform sampler2D uGrain; varying vec2 vGr;', { uGrain: { value: grain } });
  if (grain) { const f = cabTex.onBeforeCompile; cabTex.onBeforeCompile = s => { f(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 uv; varying vec2 vGr; uniform mat3 uGrT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGr = uv;'); s.vertexShader = s.vertexShader.replace('attribute vec2 uv; ', ''); }; }
  // paint: livery in the vertices, shade / road film / gloss breakup in the map
  const paint = make({ map: paintMap, ...(tier > 1 ? { physical: true, clearcoat: .8, clearcoatRoughness: .04 } : {}) }, {
    lights_fragment_end: '#include <lights_fragment_end>\nreflectedLight.indirectSpecular *= uSky;',           // a full sky reflection washes the red out to coral
    map_fragment: 'vec3 pm = texture2D(map, vMapUv).rgb; float film = pm.g * uDirt;', color_fragment: CODE + ' diffuseColor.rgb = mix(diffuseColor.rgb * pm.r, vec3(.105, .088, .066) * (.45 + .55 * pm.r), film);',
    roughnessmap_fragment: 'float roughnessFactor = clamp((vColor.a - .51) / .49 + (pm.b - .5) * .16 + film * mix(.62, .28, uWet), .04, 1.);' }, { uDirt: U.dirt, uWet: U.wet, uSky: U.sky }, 'uniform float uDirt, uWet, uSky;');
  const decal = make({ map: decalMap, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, visible: !!decalMap }, { color_fragment: CODE, roughnessmap_fragment: ROUGH });
  const cabDecalM = inner(U.ambIn, U.fillDec, { map: cabDecal, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, visible: !!cabDecal }, { color_fragment: CODE, roughnessmap_fragment: ROUGH });
  /* glass: opacity in vertex alpha, reflections added on top at full strength */
  const glassMat = refl => make({ transparent: true, depthWrite: false, premultipliedAlpha: true, side: THREE.FrontSide }, {
    color_fragment: 'diffuseColor.rgb = vColor.rgb * vColor.rgb; diffuseColor.a = vColor.a;', roughnessmap_fragment: 'float roughnessFactor = .06;',
    opaque_fragment: `vec3 sp = min(totalSpecular, vec3(40.)) * ${refl.toFixed(2)}; gl_FragColor = vec4(totalDiffuse * diffuseColor.a + sp, clamp(diffuseColor.a + max(sp.r, max(sp.g, sp.b)) * .35, 0., 1.));`, premultiplied_alpha_fragment: '' });
  const glass = glassMat(1), screen = glassMat(1);
  // lamps: uv.x picks the intensity
  const lampMat = (o = {}) => make(o, { ...coded, emissivemap_fragment: 'totalEmissiveRadiance += (vColor.rgb * vColor.rgb + .012) * vLamp;' }, { uLamp: lampU }, 'varying float vLamp;', { begin_vertex: '#include <begin_vertex>\nvLamp = uLamp[int(uv.x * 16.)];' }, 'uniform float uLamp[16]; varying float vLamp;');
  const lamp = lampMat(), lampIn = lampMat();
  const warm = new THREE.Color(1, .93, .82);
  return {
    paint, uber, decal, glass, screen, lamp, lampIn, inside, insideUp, cab, cabTex, cabDecal: cabDecalM, cloth, clothUp, lampU, U,
    setView(c) { const cabv = c === 'cab'; screen.opacity = 1; U.ambIn.value = cabv ? .62 : .5; screen.userData.cab = cabv; },
    update(dt, dark, door) { const e = ctx.state.env; U.wet.value = e.wet || 0; U.fill.value.copy(warm).multiplyScalar(.26 + .75 * dark); U.fillUp.value.copy(warm).multiplyScalar(.20 + .52 * dark); U.fillCab.value.copy(warm).multiplyScalar(.05 + dark * (.03 + .22 * door)); U.fillDec.value.copy(warm).multiplyScalar(.05 + dark * (.13 + .16 * door)); void dt; },
  };
}

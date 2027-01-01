/* Materials for the bus. Vertex colour carries albedo x baked shade (stored as a square root) and, in alpha, roughness with a metal flag, so one material covers nearly every untextured part. */
import * as THREE from 'three';
import { tex } from '../core/assets.js';
const A = 'assets/bus/';
export async function makeMaterials(ctx) {
  const tier = ctx.quality?.tier ?? 1, lampU = { value: new Float32Array(16) }, U = { amb: { value: 1 }, ambIn: { value: .5 }, fill: { value: new THREE.Color(0, 0, 0) }, fillDec: { value: new THREE.Color(0, 0, 0) }, fillCab: { value: new THREE.Color(0, 0, 0) }, wet: { value: 0 }, dirt: { value: .7 }, sky: { value: .25 }, run: { value: new THREE.Vector4(1, 0, 0, 0) } };
  const get = (f, o) => tex(A + f, o).catch(e => { ctx.warn('bus texture ' + f, e); return null; }), [paintMap, decalMap, clothMap, grain, cabDecal] = await Promise.all([get('paint.webp', { srgb: false, repeat: false, aniso: 8 }), get('decals.webp', { repeat: false, aniso: 8 }), get('cloth.webp', { aniso: 4 }), get('cabgrain.webp', { srgb: false, aniso: 4 }), get('cabdecal.webp', { repeat: false, aniso: 8 })]);
  const CODE = 'diffuseColor.rgb *= vColor.rgb * vColor.rgb;', ROUGH = 'float roughnessFactor = vColor.a < .5 ? vColor.a / .49 : (vColor.a - .51) / .49;', METAL = 'float metalnessFactor = step(vColor.a, .5);';
  const AMB = `#include <lights_fragment_end>
    reflectedLight.indirectDiffuse *= uAmb; reflectedLight.indirectSpecular *= uAmb;`, FILL = `#include <aomap_fragment>
    { float rim = smoothstep(.02, .22, dot(nonPerturbedNormal, normalize(vViewPosition))); reflectedLight.directSpecular *= rim; reflectedLight.directDiffuse *= mix(.1, 1., rim); }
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
  const inside = inner(U.ambIn, U.fill), cab = inner(U.ambIn, U.fillCab);
  // cloth: moquette texture under the vertex shade
  const cl = { color_fragment: CODE, roughnessmap_fragment: ROUGH }, cloth = inner(U.ambIn, U.fill, { map: clothMap }, cl),
    notice = inner(U.ambIn, U.fill, { map: decalMap, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, visible: !!decalMap }, cl);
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
  /* street: the sky map has no houses in it, so the panes put a terrace, hedges and lit windows between road and sky, about 13 m off and fixed to the ground: they slide past as the bus drives. uRun: direction of the bus on the ground, height of the road, darkness */
  const STREET = `uniform vec4 uRun; float sh(float n) { return fract(sin(n * 12.9898) * 43758.547); }
    vec3 street(vec3 sp, vec3 n, vec3 vp) {
      vec3 d = -inverseTransformDirection(vp, viewMatrix), p = cameraPosition + d, r = reflect(normalize(d), inverseTransformDirection(n, viewMatrix)); float side = dot(r.xz, vec2(-uRun.y, uRun.x)); if (abs(side) < .02) return sp;
      vec3 q = p + r * min(13. / abs(side), 90.); float u = dot(q.xz, uRun.xy) + (side > 0. ? 311. : 0.), y = q.y - uRun.z, far = smoothstep(.5, .12, abs(side)); if (y < 0.) return sp;
      float c = floor(u / 9.), k = sh(c), f = u - c * 9., top = k < .22 ? 2.4 + .5 * sin(u * 1.9) + .4 * sin(u * 4.3) : 6.2 + 3.2 * sh(c + 7.), soft = .12 + .9 * far, m = 1. - smoothstep(top - soft, top + soft, y);
      vec3 wall = k < .22 || y < 1.3 ? vec3(.085, .11, .06) : mix(vec3(.34, .24, .18), vec3(.42, .40, .36), step(.6, sh(c + 3.)));
      vec2 w = vec2(fract(f / 2.25), fract((y - .5) / 2.9)); float g = (1. - far) * step(1.3, y) * step(.22, k) * smoothstep(.22, .27, w.x) * smoothstep(.78, .73, w.x) * smoothstep(.22, .26, w.y) * smoothstep(.82, .78, w.y);
      sp *= mix(vec3(1.), mix(wall, vec3(.13, .15, .17), g), m); return sp + vec3(1., .72, .40) * g * m * step(.62, sh(c * 7. + floor(f / 2.25) + 31. * floor((y - .5) / 2.9))) * uRun.w * .05;
    }`;
  const glassMat = (refl, outside) => make({ transparent: true, depthWrite: false, premultipliedAlpha: true, side: THREE.FrontSide }, {
    color_fragment: 'diffuseColor.rgb = vColor.rgb * vColor.rgb; diffuseColor.a = vColor.a;', roughnessmap_fragment: 'float roughnessFactor = .06;',
    opaque_fragment: `vec3 sp = min(totalSpecular, vec3(40.)) * ${refl.toFixed(2)}; ${outside ? 'sp = street(sp, normal, vViewPosition);' : ''} gl_FragColor = vec4(totalDiffuse * diffuseColor.a + sp, clamp(diffuseColor.a + max(sp.r, max(sp.g, sp.b)) * .35, 0., 1.));`, premultiplied_alpha_fragment: '' }, outside ? { uRun: U.run } : {}, outside ? STREET : '');
  const glass = glassMat(1, true), screen = glassMat(1);
  /* the clear screen beside the driver. What it mirrors is the dark inside of the bus, not the sky the light comes from: only where the mirrored line of sight leaves through the side windows is there a faint bright patch, cut by the pillars. Nor does the sun whiten it: it stands in the shade of the roof, and clean plastic has nothing to scatter it */
  const clear = make({ transparent: true, depthWrite: false, premultipliedAlpha: true, side: THREE.FrontSide }, {
    color_fragment: 'diffuseColor.rgb = vColor.rgb * vColor.rgb; diffuseColor.a = vColor.a * .4;', roughnessmap_fragment: 'float roughnessFactor = .06;',
    opaque_fragment: `vec3 cr = reflect(-inverseTransformDirection(normalize(vViewPosition), viewMatrix), inverseTransformDirection(normal, viewMatrix)); float cu = dot(cr.xz, uRun.xy) / max(.2, abs(dot(cr.xz, vec2(-uRun.y, uRun.x))));
      float cw = smoothstep(-.20, -.04, cr.y) * smoothstep(.36, .20, cr.y) * smoothstep(.0, .05, abs(fract(cu * .8 + .3) - .5) - .03); vec3 sp = min(reflectedLight.indirectSpecular, vec3(4.)) * (.03 + .5 * cw);
      gl_FragColor = vec4(reflectedLight.indirectDiffuse * .3 * diffuseColor.a + sp, clamp(diffuseColor.a + max(sp.r, max(sp.g, sp.b)) * .35, 0., 1.));`, premultiplied_alpha_fragment: '' }, { uRun: U.run }, 'uniform vec4 uRun;');
  // lamps: uv.x picks the intensity
  const lampMat = (o = {}) => make(o, { ...coded, emissivemap_fragment: 'totalEmissiveRadiance += (vColor.rgb * vColor.rgb + .012) * vLamp;' }, { uLamp: lampU }, 'varying float vLamp;', { begin_vertex: '#include <begin_vertex>\nvLamp = uLamp[int(uv.x * 16.)];' }, 'uniform float uLamp[16]; varying float vLamp;');
  const lamp = lampMat(), lampIn = lampMat();
  const warm = new THREE.Color(1, .93, .82);
  return {
    paint, uber, decal, glass, screen, clear, lamp, lampIn, inside, cab, cabTex, cabDecal: cabDecalM, cloth, notice, lampU, U,
    setView(c) { const cabv = c === 'cab'; screen.opacity = 1; U.ambIn.value = cabv ? .62 : .5; screen.userData.cab = cabv; },
    update(dt, dark, door) { const e = ctx.state.env, b = ctx.state.bus; U.run.value.set(Math.cos(b.h || 0), -Math.sin(b.h || 0), b.z || 0, dark); U.wet.value = e.wet || 0; U.fill.value.copy(warm).multiplyScalar(.26 + .75 * dark); U.fillCab.value.copy(warm).multiplyScalar(.05 + dark * (.03 + .22 * door)); U.fillDec.value.copy(warm).multiplyScalar(.05 + dark * (.13 + .16 * door)); void dt; },
  };
}

/* Shader extensions for the ground, road paint and water. All extend MeshStandardMaterial so light, shadow and fog are the scene's own. */
import * as THREE from 'three';
import { tex } from '../core/assets.js';
import { SUMMER } from './season.js';
/*            layer, metres per tile, roughness, normal strength,  tint r g b (linear multiplier on the photo) */
const KINDS = [
  [0, 1.5, .9, .55, .535, .585, .665],         // road: dark, close-graded, smooth
  [1, 2.6, .93, .7, .64, .685, .74],        // service road
  [1, 1.7, .8, .5, 2.05, 2.0, 1.92],      // granite kerb
  [2, 2.4, .92, .4, 1.3, 1.3, 1.31],         // concrete flags, courses of 0.6 m (tools/ground_slabs.py)
  [3, 3.6, .86, .5, 1.02, .99, .93],         // town paving
  [1, 2.3, .95, .8, .93, .95, .98],          // tarmac footway
  [4, 1.05, .9, 1.0, .74, .86, .92],       // block paviors
  [0, 1.1, .97, 1.4, 1.42, 1.3, 1.08],      // gravel
  [5, 1.7, .95, .9, .82, .8, .86],        // lawn
  [5, 2.3, .97, 1.0, .92, .84, .8],        // rough grass
  [7, 2.2, .97, 1.0, .9, .85, .8],         // earth
  [3, 2.9, .9, 1.0, .5, .5, .47],          // river wall
  [1, 3.1, .9, .6, 1.45, 1.42, 1.32],      // concrete
  [3, 3.0, .88, .8, 1.35, 1.3, 1.17],      // 13 ashlar
  [8, .75, .92, 1.0, 1.0, 1.0, 1.0],       // 14 brick wall, courses 75 mm
  [1, 2.0, .55, .3, .28, .42, .36],        // 15 painted steel
  [4, 1.2, .88, 1.2, .62, .92, 1.18],       // 16 granite setts
  [2, 2.4, .86, .3, 1.0, 1.0, 1.0],        // 17 slabs of mixed stone: grey, buff, near-black
  [1, 2.0, .6, .12, .95, 1.0, 1.05],       // 18 grey paint, its lightness by the tint alone (squared)
];
const T0 = KINDS.map(k => `vec4(${k.slice(0, 4).map(v => v.toFixed(3))})`).join(','), T1 = KINDS.map(k => `vec3(${k.slice(4).map(v => v.toFixed(3))})`).join(','), NK = KINDS.length;
/* Contrast of the photographed texture, by kind, raised to what ground-level photographs of London roads and pavements show; the mean brightness is kept. [gain, mean and variance of the layer's green] */
const GAIN = [.24, .3, 0, .95, .95, .45], MEAN = [[.1653, .18], [.1551, .078], [0.2413, 0.016], [.2736, .038]];
const T2 = KINDS.map((k, i) => { const c = GAIN[i] || 0, [m, v] = MEAN[k[0]] || [1, 0], n = 1 / (1 + c * v); return `vec2(${((1 - c) * n).toFixed(4)},${(c / m * n).toFixed(4)})`; }).join(',');
const inject = (s, at, code, before) => s.replace(`#include <${at}>`, before ? code + `\n#include <${at}>` : `#include <${at}>\n` + code);

/* July: mown lawns green with paler, drier patches; rough grass taller, straw-tipped in drifts, with white and yellow flowers that fade out before they are smaller than a pixel */
const SUMMER_GRASS = `if (k > 8.5) {
      a *= mix(vec3(1.12, 1.16, .95), vec3(1.36, 1.44, 1.04), smoothstep(.35, .72, n1.r + (n2.a - .5) * .3));
      float fp = 1. - smoothstep(.006, .03, length(fwidth(w))); if (fp > 0. && vRot.z < .5) { vec2 q = w * 7., c = floor(q); float h = fract(sin(dot(c, vec2(12.99, 78.23))) * 43758.5), r = length(fract(q) - .3 - .4 * vec2(h, fract(h * 57.3)));
        a = mix(a, fract(h * 13.7) < .6 ? vec3(.62, .62, .55) : vec3(.6, .42, .03), fp * step(1. - .14 * smoothstep(.45, .7, n1.b), h) * (1. - smoothstep(.09, .15, r))); }
    } else a *= mix(vec3(1.1, 1.14, .95), vec3(1.24, 1.28, .98), smoothstep(.45, .8, n1.r));`;
const SHEEN = '.85';                                                    // share of the dry shine against the sun taken from hard surfaces
export function shadeGround(m, U, field) {
  const F = m.userData.field = { value: field }; m.roughness = 1; m.metalness = 0; m.defines.FX_WET = 1;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, { uField: F });
    s.vertexShader = inject(inject(s.vertexShader, 'common', `
attribute vec4 gk; varying vec4 vG; varying vec3 vT; varying vec4 vUvw; varying vec2 vCell; varying vec3 vRot;
const vec4 T0[${NK}] = vec4[${NK}](${T0}); const vec3 T1[${NK}] = vec3[${NK}](${T1}); const vec2 T2[${NK}] = vec2[${NK}](${T2});`), 'begin_vertex', `
int gi = int(gk.x + .5); vec4 t0 = T0[gi]; vT = T1[gi]; vec3 gw = (modelMatrix * vec4(position, 1.)).xyz; vec2 gp = vec2(gw.x, -gw.z);
float ga = gk.y / 64. * 3.14159265; vec2 gr = vec2(cos(ga), sin(ga)); vRot = vec3(gr, gk.w);
vec2 gq = vec2(dot(gp, gr), dot(gp, vec2(-gr.y, gr.x))); if (gk.w > .5) gq.y += gw.y;
vUvw = vec4(gq, gp); vG = vec4(gk.x, gk.z / 255., t0.x, t0.w); vCell = vec2(position.x, -position.z) / 256. + .5; vRough0 = t0.z; vScale = 1. / t0.y; vCon = T2[gi];`);
    s.vertexShader = s.vertexShader.replace('varying vec3 vRot;', 'varying vec3 vRot; varying float vRough0; varying float vScale; varying vec2 vCon;');
    s.fragmentShader = inject(s.fragmentShader, 'common', `
uniform highp sampler2DArray uAlb; uniform highp sampler2DArray uNrm; uniform sampler2D uNoise, uField; uniform float uWet, uRain, uTime, uNight;
varying vec4 vG; varying vec3 vT; varying vec4 vUvw; varying vec2 vCell; varying vec3 vRot; varying float vRough0; varying float vScale; varying vec2 vCon;
float gRough; vec3 gN; float gFlat; float gSoft, gBlade;`)
      .replace('#include <map_fragment>', `
{ float k = floor(vG.x + .5), L = floor(vG.z + .5); vec2 w = vUvw.zw, uv = vUvw.xy * vScale; bool road = k < 1.5, grass = k > 7.5 && k < 10.5;
  vec4 f = texture2D(uField, vCell); float d = (f.r * 255. - 128.) / 16., wear = f.g * 2. - 1.; float leaf = f.b;
  vec4 n1 = texture2D(uNoise, w * .0061), n2 = texture2D(uNoise, (road ? vUvw.xy * vec2(.018, .11) : w * .047) + .37);      // on a road, stains are drawn out along the lane
  vec3 a = texture(uAlb, vec3(uv, L)).rgb; vec3 nr = texture(uNrm, vec3(uv, L)).rgb;
  if (road || grass) { vec2 u2 = mat2(.8, .6, -.6, .8) * uv * .43 + .31; a = mix(a, texture(uAlb, vec3(u2, L)).rgb, smoothstep(.35, .65, n2.g) * .75); }
  a *= vT * (vCon.x + vCon.y * a.g); float ro = vRough0 * (.86 + .28 * nr.z), nk = vG.w;
  float m = (n1.b - .5) * .9 + (n2.r - .5) * .35;
  if (road) {
    a *= .66 + .415 * vG.y; a *= 1. + m * .34 + (n2.g - .5) * .5;                              // streets were resurfaced in different years
    a *= 1. + wear * .45; ro -= max(wear, 0.) * .2;
    if (vG.y < .002) a *= vec3(1.3, 1.08, .95);
    float g = (1. - smoothstep(.02, .55, d + (n2.b - .5) * .35)); a = mix(a, a * vec3(.42, .39, .34), g * .85);      // silt along the channel
  } else if (grass) {
    a = mix(a, a * vec3(1.25, 1.1, .85), smoothstep(.4, .9, n1.r + (n2.g - .5) * .5) * .6); a *= .78 + .5 * n2.b;
${SUMMER ? SUMMER_GRASS : 'if (k > 8.5) a = mix(a, a * vec3(.75, .8, .7), (1. - smoothstep(.3, .5, n1.g)));'}
    if (k > 8.5 && vG.y < .002) { a = mix(a, dot(a, vec3(.35, .5, .15)) * vec3(2.0, 1.76, .88), .72); leaf *= .45; }      // long grass gone to straw
  } else {
    a *= 1. + m * .45; a *= .82 + .3 * vG.y;
    if (k > 2.5 && k < 4.5 || k == 13.) { vec2 sl = floor(uv * vec2(3.2, 8.6)); if (k < 3.5) { float c = floor(uv.x * 4.), y = uv.y + fract(mod(c, 4.) * .7), r = fract(y); sl = vec2(c, floor(y) * 3. + step(.375, r) + step(.6875, r)); } float h = fract(sin(dot(sl, vec2(41.3, 289.1))) * 9173.7); a *= k == 4. ? .93 + .14 * h : .8 + .36 * h * h + .1 * h; if (k == 4.) a *= vec3(1.13, 1.1, 1.06); }
    if (abs(k - 2.) < .5 && vG.y < .002) a *= vec3(.4, .38, .35);
    if (abs(k - 2.) < .5 && abs(vG.y - .0078) < .002) a *= vec3(.62, .635, .65);      // dark grey granite
    if (abs(k - 5.) < .5 && abs(vG.y - .0039) < .002) a *= vec3(.66, .65, .64);      // tarmac footway as dark as the road
    if (abs(k - 5.) < .5 && abs(vG.y - .0078) < .002) a *= vec3(1.32, 1.05, .9);      // reddish brown tarmac
    if (abs(k - 6.) < .5 && vG.y < .002) a = dot(a, vec3(.45, .4, .15)) * vec3(2.4, 1.78, 1.04);      // buff blocks beside a cycle track
    if (abs(k - 6.) < .5 && abs(vG.y - .0118) < .002) a = dot(a, vec3(.45, .4, .15)) * vec3(1.5, 1.38, 1.2);      // grey-brown blocks (Rocks Lane)
    if (abs(k - 6.) < .5 && abs(vG.y - .0196) < .002) a = dot(a, vec3(.45, .4, .15)) * vec3(.86, .74, .62);      // oil-dark brown blocks of the bus stand in Lower Mortlake Road
    if (k > 17.5) a = vT * vG.y * vG.y * (.85 + .15 * a.g / .16) * (1. + m * .3);
    else if (k > 16.5) {                                                       // courses of 0.3 m, slabs of three lengths, each of its own stone
      vec2 q = vUvw.xy; float c = floor(q.y / .3), h0 = fract(sin(c * 78.23) * 437.5), len = h0 < .4 ? .45 : h0 < .8 ? .6 : .9; float u = q.x / len + h0 * 7.3; vec2 id = vec2(floor(u), c); float h = fract(sin(dot(id, vec2(41.3, 289.1))) * 9173.7), g = a.g / .27;
      vec3 st = h < .05 ? vec3(.11, .112, .12) : h < .19 ? vec3(.24, .235, .235) : h < .62 ? vec3(.36, .345, .32) : vec3(.385, .32, .255); vec2 e = min(fract(vec2(u, q.y / .3)), 1. - fract(vec2(u, q.y / .3))) * vec2(len, .3); float px = max(length(fwidth(q)), .002), far = smoothstep(.12, .5, px);
      st *= mix(1., .55, (1. - smoothstep(.004, .004 + px, min(e.x, e.y))) * min(1., .012 / px)); a = mix(st, vec3(.32, .285, .245), far) * mix(1., g, .35) * (1. + m * .3); }
    if (abs(k - 16.) < .5) a = dot(a, vec3(.25, .65, .1)) * vec3(1.28, 1.25, 1.2);              // the photograph under it is of red blocks; setts are grey
    if (k < 5.5) { a = mix(a, a * vec3(.62, .62, .56), smoothstep(.52, .8, n2.g) * (k == 4. ? .4 : .75)); }
  }
  if (abs(k - 2.) < .5) { float s = abs(fract(vUvw.x / .915) - .5); a *= mix(.35, 1., (1. - smoothstep(.485, .5, s))); float h = fract(sin(floor(vUvw.x / .915) * 12.98) * 437.5); a *= (.82 + .3 * h) * vec3(.97, 1., 1.04); if (vRot.z > .5) a *= .8; }
  // fallen leaves
  gBlade = grass && k < 9.5 ? 1. : 0.; gSoft = grass ? 1. : 0.;
  ${SUMMER ? 'leaf = 0.;' : ''}
  float drift = smoothstep(.38, .62, n1.r + (n2.b - .5) * .3);                   // swept off the lanes by traffic; elsewhere they lie in drifts
  float ld = (road ? 0. : smoothstep(.58, 1., leaf) * .75) + leaf * (road ? .8 * (1. - smoothstep(.3, .95, d + (n2.b - .5) * .4)) + .03 : grass ? .85 : .05 + .22 * drift + .5 * (1. - smoothstep(.12, .7, abs(d) + (n2.b - .5) * .35))) + (road ? (1. - smoothstep(.05, .7, d)) * (.12 + leaf * .7) : grass ? .1 + leaf * .25 : 0.) + (n2.a - .5) * .5 * step(.02, leaf) * (road ? 1. - smoothstep(.4, 1., d) : grass ? 1. : .35);
  if (ld > .06 && vRot.z < .5 && k < 12.5) { vec2 lu = w / 1.35; float op = texture(uNrm, vec3(lu, 6.)).b, cut = 1. - texture2D(uNoise, w * .31).r * ld * 1.5; float q = smoothstep(cut, cut + .12, op); vec3 lc = texture(uAlb, vec3(lu, 6.)).rgb * vec3(.62, .62, .42); a = mix(a, lc * (.5 + .7 * n2.b), q); ro = mix(ro, .85, q); nk = mix(nk, .3, q); gSoft = max(gSoft, q); gBlade *= 1. - q; }
  // rain: dark, glossy, then standing water where it cannot drain
  float por = road ? .5 : grass ? .72 : .55; a *= mix(1., por, uWet); ro = mix(ro, ro * (road ? .34 : grass ? .8 : .5), uWet);
  gFlat = 0.;
  if (uWet > .01 && vRot.z < .5) { float low = ((road ? n2.g : n2.r) - .5) * 1.1 + (n1.a - .5) * .9 + (road ? (1. - smoothstep(.1, 1.3, d)) * .34 - wear * .3 : grass ? -1. : -.08) - (nr.x + nr.y - 1.) * .1;
    float px = length(fwidth(w)), e = .05 + px * .35, q = low - .30 - (1. - uWet) * .55, p = smoothstep(-e, e, q) * (1. - smoothstep(.15, .7, px) * .6); p *= smoothstep(.25, .5, uWet); ro = mix(ro, ro * .6, smoothstep(-.35, 0., q) * uWet); gFlat = p; a *= 1. - .45 * p; ro = mix(ro, .055, p); }
  gRough = clamp(ro, .05, 1.); vec2 nx = (nr.xy * 2. - 1.) * nk * (1. - gFlat);
  float pr = 1. - smoothstep(.008, .035, length(fwidth(w))); if (uRain > .02 && gFlat > .05 && pr > .0) { vec2 r = w * 5.; vec2 c = floor(r); float h = fract(sin(dot(c, vec2(12.99, 78.23))) * 43758.5), t = fract(uTime * 1.3 + h); vec2 e = fract(r) - .5; float q = length(e); nx += e / max(q, .02) * sin((q - t * .5) * 45.) * (1. - smoothstep(.0, .09, abs(q - t * .5))) * (1. - t) * .35 * uRain * gFlat * pr; }
  gN = vec3(nx.x * vRot.x - nx.y * vRot.y, 0., -(nx.x * vRot.y + nx.y * vRot.x));
  diffuseColor.rgb = max(a, vec3(.004)); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(gN, 0.)).xyz);')
      /* Dry ground seen against a low sun. At grazing angles the direct shine of these smooth normals runs to full strength and turned lawns to sand. Blades and leaves scatter it: grass goes brighter and yellower instead;
         tarmac and slabs keep the pale sheen photographs show, at about SHEEN of its strength. Wet ground is left alone. */
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
#if NUM_DIR_LIGHTS > 0
{ float ag = 1. - smoothstep(-.8, .2, dot(geometryViewDir, directionalLights[0].direction)), dry = 1. - smoothstep(.05, .5, uWet);
  reflectedLight.directSpecular *= 1. - ag * dry * mix(${SHEEN}, .96, gSoft); reflectedLight.directDiffuse *= 1. + ag * dry * gBlade * vec3(.5, .4, .05); }
#endif
  reflectedLight.indirectDiffuse *= mix(vec3(1.06, 1., .84), vec3(1.), gSoft);      // hard ground in shade under a clear sky: photographs balance most of the blue out`);
    m.userData.shader = s;
  };
  m.customProgramCacheKey = () => 'ground15' + SUMMER; return m;
}

/* mode: 0 white, 1 yellow, 2 patch, 3 tar, 4 cover, 5 round cover, 6 gully, 7 buff blisters, 8 red blisters, 9 buff surfacing, 10 stud, 11 maroon lane surfacing, 12 red route lines, 13 rainbow crossing, 14 fresh yellow (box junctions, bus stops on red routes), 15 pale green cycle box, 16 pale edge course */
export async function shadeDecals(ctx, U) {
  const iron = await tex('assets/ground/iron.webp', { repeat: false, aniso: 4 }), m = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 }); m.roughness = 1; m.defines.FX_WET = 1;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, { uIron: { value: iron } });
    s.vertexShader = inject(inject(s.vertexShader, 'common', 'attribute vec4 dk; varying vec4 vD; varying vec2 vW;'), 'begin_vertex', `
vec3 gw = (modelMatrix * vec4(position, 1.)).xyz; vW = vec2(gw.x, -gw.z); vD = vec4(dk.x, dk.y / 255., dk.z / 255., floor(dk.w / 32.) / 7.);`);
    s.fragmentShader = inject(s.fragmentShader, 'common', `
uniform highp sampler2DArray uAlb, uNrm; uniform sampler2D uNoise, uIron; uniform float uWet; varying vec4 vD; varying vec2 vW; float gRough;`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
#if NUM_DIR_LIGHTS > 0
{ float ag = 1. - smoothstep(-.8, .2, dot(geometryViewDir, directionalLights[0].direction)); reflectedLight.directSpecular *= 1. - ag * (1. - smoothstep(.05, .5, uWet)) * (vD.x < .5 ? .3 : vD.x < 1.5 ? .7 : ${SHEEN}); }
#endif`)
      .replace('#include <map_fragment>', `
{ float k = floor(vD.x + .5); vec4 n1 = texture2D(uNoise, vW * .11), n2 = texture2D(uNoise, vW * .9); vec3 a = vec3(1.), g = texture(uAlb, vec3(vW / 1.9, 0.)).rgb; float al = 1., ro = .7, r = vD.w;
  if (k < 1.5 || (k > 13.5 && k < 14.5)) {                                                         // thermoplastic: cracked, scuffed, thin over the stones
    float lum = g.r / .16; a = k < .5 ? vec3(.62, .61, .57) : mix(vec3(.49, .43, .25), vec3(.44, .35, .14), fract(r * 3.7) * .6 + n1.a * .4); if (k > 13.5) a = vec3(.62, .31, .03); a *= .72 + .28 * smoothstep(.2, .8, n1.r); a *= .9 + .12 * lum;
    float w = k < .5 ? .08 + (1. - r) * .2 + (n1.g - .5) * .3 + max(n1.b - .55, 0.) * .4 : .12 + (1. - r) * .16 + (n1.g - .5) * .5 + max(n1.b - .55, 0.) * .7; al = smoothstep(w - .1, w + .1, n2.g * .55 + n1.b * .3 + .32 / max(lum, .5) * .55); if (k > .5) al = max(al, .42); ro = .62;
  } else if (k < 2.5) { float h = fract(r * 5.3); a = texture(uAlb, vec3(vW / 1.6, h > .5 ? 1. : 0.)).rgb * .545 * (.62 + .42 * r) * mix(vec3(1.), vec3(.95, .97, 1.02), h); a *= .9 + .2 * n1.r; al = .8 - .25 * smoothstep(.45, .75, n1.g); ro = .95; }
  else if (k < 3.5) { a = vec3(.02, .02, .021); float q = texture2D(uNoise, vW * .31).b; al = smoothstep(.12, .3, n2.r * .7 + n1.g * .3) * (.2 + .6 * smoothstep(.46, .62, q * .6 + n1.r * .4)); ro = .93; }      // tar joints: dull, dark, and only here and there
  else if (k < 8.5) { float t = k > 6.5 ? 3. : k - 4.; vec2 uv = vD.yz; if (k > 6.5) uv = fract(vD.yz * vec2(2., 2.)); uv = clamp(uv, .004, .996); vec4 q = textureGrad(uIron, (uv + vec2(mod(t, 2.), floor(t / 2.))) * .5, dFdx(vD.yz) * .5, dFdy(vD.yz) * .5); a = q.rgb; al = q.a; ro = .5;
    if (k > 6.5) { a *= k > 7.5 ? vec3(.5, .2, .16) : vec3(.95, .8, .5); a *= .75 + .4 * n1.r; ro = .85; al = 1.; } else { a = mix(a, a * vec3(1.35, .95, .65), smoothstep(.5, .8, n1.b)); a *= .8 + .4 * n1.g; } }
  else if (k > 15.5) { a = (r > .9 ? vec3(.25, .185, .118) : vec3(.215, .21, .195)) * (.72 + .45 * n1.r) * (.85 + .3 * n2.g); al = .96 - .3 * smoothstep(.7, .9, n2.g * .6 + n1.b * .4); ro = .9; }      // course of pale stone flush with the road
  else if (k > 14.5) { a = texture(uAlb, vec3(vW / 1.9, 0.)).rgb * .35 + vec3(.15, .2, .165) * (.8 + .3 * n1.r); al = .93 - .4 * smoothstep(.6, .85, n2.g * .6 + n1.b * .4); ro = .88; }      // pale green cycle box, worn
  else if (k > 12.5) { float b = floor(clamp(vD.y, 0., .999) * 6.); a = b < .5 ? vec3(.5, .035, .04) : b < 1.5 ? vec3(.7, .2, .03) : b < 2.5 ? vec3(.68, .47, .06) : b < 3.5 ? vec3(.06, .25, .085) : b < 4.5 ? vec3(.03, .1, .36) : vec3(.13, .055, .24); a *= .8 + .25 * n1.r; al = .95 - .3 * smoothstep(.55, .85, n2.g * .55 + n1.b * .45); ro = .66; }      // rainbow crossing
  else if (k > 11.5) { a = vec3(.74, .085, .08) * (.84 + .16 * smoothstep(.2, .8, n1.r)); float w = .27 + (1. - r) * .3 + (n1.g - .5) * .5 + max(n1.b - .55, 0.) * .7; al = smoothstep(w - .1, w + .1, n2.g * .55 + n1.b * .3 + .27); ro = .62; }      // red route lines
  else if (k > 10.5) { a = texture(uAlb, vec3(vW / 1.9, 0.)).rgb * vec3(1.25, .62, .56) * (.85 + .3 * n1.r); al = .9 - .35 * smoothstep(.6, .85, n2.g * .6 + n1.b * .4); ro = .88; }      // maroon lane surfacing, worn
  else { a = k > 9.5 ? vec3(.5) : vec3(.35, .27, .16); }
  a *= mix(1., k < 1.5 ? .82 : .55, uWet); ro = mix(ro, ro * .4, uWet);
  gRough = clamp(ro, .06, 1.); diffuseColor = vec4(a, al); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n  reflectedLight.indirectDiffuse *= vec3(1.06, 1., .84);');
  };
  m.customProgramCacheKey = () => 'grounddecal12'; return m;
}

export function shadeWater(m, U) {
  m.color.set(0x1b2016); m.roughness = .08; m.defines.FX_WET = 1; m.metalness = 0;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = inject(inject(s.vertexShader, 'common', 'varying vec2 vW;'), 'begin_vertex', 'vec3 gw = (modelMatrix * vec4(position, 1.)).xyz; vW = gw.xz;');
    s.fragmentShader = inject(s.fragmentShader, 'common', 'uniform sampler2D uNoise; uniform float uTime, uRain; varying vec2 vW;')
      .replace('#include <normal_fragment_maps>', `{ vec2 p = vW; float t = uTime;
  vec2 a = texture2D(uNoise, p * .021 + vec2(t * .004, t * .002)).rg - .5, b = texture2D(uNoise, p * .06 - vec2(t * .007, -t * .009)).gb - .5, c = texture2D(uNoise, p * .23 + vec2(t * .021, t * .013)).rg - .5;
  float px = length(fwidth(p)); vec2 n = a * .05 + b * .09 / (1. + px * 2.) + c * (.08 + .2 * uRain) / (1. + px * 9.); normal = normalize(normal + (viewMatrix * vec4(n.x, 0., n.y, 0.)).xyz); }`)
      /* What the river mirrors. Near the horizon that is the far bank and its trees, not the bright sky; and ripples tilt the surface, so that even far water returns about half of what a flat mirror would. */
      .replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps.replace('#if defined( FX_WET )', `{ vec3 rd = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix); float up = rd.y + (texture2D(uNoise, vW * vec2(.011, .013)).r - .5) * .12;
  radiance = mix(radiance * vec3(.10, .115, .075), radiance * vec3(.80, .92, 1.), smoothstep(.06, .34, up)); }
#if defined( FX_WET )`) + '\n radiance *= .55;\n');
  };
  m.customProgramCacheKey = () => 'water2'; return m;
}

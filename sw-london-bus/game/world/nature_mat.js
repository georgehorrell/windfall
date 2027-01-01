// Materials for vegetation. Wood and twig cards share one material (aux.x tells them apart); far trees are lit impostors.
import { SUMMER } from './season.js';
import * as THREE from 'three';
export const N = { uTime: { value: 0 }, uWind: { value: new THREE.Vector4(.8, .6, .5, 0) }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uWet: { value: 0 }, cards: { value: null }, bark: { value: null }, barkN: { value: null }, far: { value: null }, farN: { value: null },
  /* brings the distant picture of each species to the mean colour of its model, measured on renders at 15 and 40 m with the sun before and behind (order of trees.bin) */
  uGain: { value: new Float32Array(SUMMER ? [1.08,1.08,0.66,1.08,1.08,0.66,1.08,1.08,0.66,1.08,1.08,0.66,1.08,1.08,0.66,1.08,1.08,0.66,1.08,1.08,0.66,1.08,1.08,0.66,1.08,1.08,0.66,1.08,1.08,0.66,0.72,0.92,0.50,1.00,1.07,0.69,1.08,1.08,0.66,1.08,1.08,0.66,0.42,0.61,0.50] : [1.11,1.09,0.60, 1.07,1.06,0.80, 1.38,1.24,0.64, 1.16,1.15,0.76, 1.26,1.06,0.50, 1.17,1.17,0.82, 1.08,1.02,0.57, 1.25,1.14,0.58, 1.10,0.93,0.50, 1.21,1.12,0.50, 0.72,0.92,0.50, 1.00,1.07,0.69, 1.16,1.14,1.02, 1.32,1.21,0.67, 0.42,0.61,0.50]) } };
export const RANGE = [[15, 41], [23.5, 62], [35, 82]];      // by quality tier, metres: detailed mesh up to, plain mesh up to; sprites beyond
const after = (s, inc, add) => s.replace(`#include <${inc}>`, `#include <${inc}>\n${add}`), swap = (s, inc, by) => s.replace(`#include <${inc}>`, by);
/* leaves are lit through by bending their normals to the sun; seen against it, that made the shine run to full strength and hedges and trees looked frosted, so it fades out there */
export const GLINT = '\n#if NUM_DIR_LIGHTS > 0\nglint = smoothstep( -.75, .25, dot( geometryViewDir, directionalLights[ 0 ].direction ) );\n#endif\n';
export const WIND = /* glsl */`
uniform float uTime; uniform vec4 uWind;
vec3 windAt( vec3 w, float sway, float flutter, float ph ) {
  float g = .55 + .45 * sin( uTime * .43 + w.x * .021 + w.z * .017 ), s = sin( uTime * 1.25 + w.x * .09 + w.z * .07 ) + .4 * sin( uTime * 2.7 + w.z * .2 + ph * 3. );
  vec3 d = vec3( uWind.x, 0., uWind.y ) * ( .35 + .65 * g ) * s * sway * uWind.z;
  float f = uTime * ( 4.3 + ph * 2.5 ) + ph * 40.; return d + vec3( sin( f ), sin( f * 1.31 + 1. ), cos( f * .87 ) ) * flutter * .035 * uWind.z * g;
}
`;
const VTX = /* glsl */`
attribute vec4 aux; attribute vec3 iE; attribute vec4 iT; varying vec2 vQ; varying vec4 vA; varying vec4 vT; varying float vUp, vCut;
` + WIND;
/* branches never reach low over the carriageway: buses trim them. What hangs too low there is left out, card by card at a slightly different line (pushing it back drew the leaves into streaks) */
const MOVE = /* glsl */`
vQ = uv; vA = aux; vT = iT; vT.w = mod( iT.w, 2. ); vUp = position.y; vCut = -1.;
#ifdef USE_INSTANCING
{ vec3 o = instanceMatrix[ 3 ].xyz; vec3 w = ( instanceMatrix * vec4( transformed, 1. ) ).xyz, r = w - o; float k = length( iE.xy );
  if ( k > 0. ) { vec2 e = iE.xy / k; float q = dot( r.xz, e ), lim = k + .1 + max( 0., r.y - 4.6 - .5 * aux.w ) * 2.2; vCut = q - lim; }
  float s = instanceMatrix[ 1 ].y; r += windAt( w, aux.z * 1.1, aux.x * smoothstep( .05, .6, aux.z ), aux.w );
  mat3 m = mat3( instanceMatrix ); transformed = ( r * m ) / vec3( dot( m[ 0 ], m[ 0 ] ), dot( m[ 1 ], m[ 1 ] ), dot( m[ 2 ], m[ 2 ] ) ); }      // width and height have their own scale
#endif
`;
export const COVER = /* glsl */`
float mipOf( vec2 t ) { vec2 a = dFdx( t ), b = dFdy( t ); return max( 0., .5 * log2( max( dot( a, a ), dot( b, b ) ) ) ); }
float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( .06711056, .00583715 ) ) ) ); }
`;
/* alpha to coverage wants the alpha channel; the light module keeps the distance to the eye there. Solid texels carry the distance, edges their coverage. */
export const ALPHA_OUT = /* glsl */`
#if defined( USE_FOG ) && ! defined( TONE_MAPPING )
gl_FragColor.a = diffuseColor.a > .97 ? max( 1., length( fxVw ) ) : diffuseColor.a;
#else
gl_FragColor.a = diffuseColor.a;
#endif
`;
/* thin leaves let light through: a face turned away from the sun is lit as if it were turned towards it, only weaker */
export const THROUGH = /* glsl */`
#if NUM_DIR_LIGHTS > 0
{ float l = dot( normal, directionalLights[ 0 ].direction ); if ( l < .25 ) normal = normalize( normal + directionalLights[ 0 ].direction * ( .25 - l ) * THRU ); }
#endif
`;
/* a leaf is so matt that the sky mirrored in it is the sky light it already has: that one is used again instead of reading the sky a second time */
const MATT = leaf => { const C = THREE.ShaderChunk.lights_fragment_maps, a = 'irradiance += getIBLIrradiance( geometryNormal );', b = 'getIBLRadiance( geometryViewDir, geometryNormal, material.roughness )';
  return C.includes(a) && C.includes(b) ? C.replace(a, 'vec3 leafSky = getIBLIrradiance( geometryNormal ); irradiance += leafSky;').replace(b, leaf ? `( ${leaf} ? leafSky * RECIPROCAL_PI : ${b} )` : 'leafSky * RECIPROCAL_PI') : C; };
export function treeMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: .9, side: THREE.DoubleSide, alphaToCoverage: true });
  m.defines.THRU = '1.'; m.onBeforeCompile = s => {
    Object.assign(s.uniforms, N);
    s.vertexShader = VTX + 'varying float vFade; uniform vec3 uSun;\n' + after(s.vertexShader, 'begin_vertex', MOVE + '\nvFade = 1.;\n#ifdef USE_INSTANCING\nvFade = iE.z;\n#endif\n')
      .replace('#include <shadowmap_vertex>', '#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0\nworldPosition.xyz += uSun * step( .5, aux.x ) * ( floor( iT.w * .5 ) * .25 + 1. );      // leaves are not shaded by the leaves right before them: the crown keeps one colour near and far\n#endif\n#include <shadowmap_vertex>');
    let f = 'varying vec2 vQ; varying vec4 vA, vT; varying float vFade, vUp, vCut; uniform sampler2D cards, bark, barkN; uniform float uWet;\n' + COVER + s.fragmentShader;
    f = swap(f, 'map_fragment', /* glsl */`
      if ( vCut > 0. ) discard; float isCard = step( .5, vA.x ), lodC = max( 0., mipOf( vQ * 1280. ) - 0.6 ); float birch = step( .5, vQ.x ) * step( vQ.x, .6667 ) * ( 1. - isCard ), foot = birch * step( vUp, .75 + .45 * sin( vQ.x * 113. ) * sin( vQ.y * 9. + vQ.x * 40. ) + .25 * sin( vQ.y * 31. ) );      // an old birch is black and cracked at the foot: the oak strip, darkened
      vec2 qb = vQ - vec2( foot * .33333, 0. ); vec4 tc = vec4( 0. ), tb = vec4( 0. ); vec3 nb = vec3( 0., 0., 1. );
      if ( isCard > .5 ) tc = texture2D( cards, vQ, -0.6 ); else { tb = texture2D( bark, qb ); nb = vec3( texture2D( barkN, qb ).xy * 2. - 1., 0. ); tb.rgb *= mix( vec3( 1. ), vec3( .5, .47, .45 ), foot ); tb.rgb = mix( tb.rgb, vec3( .085, .042, .03 ), birch * ( 1. - foot ) * smoothstep( .12, .3, vA.z ) * .85 );      // and red-brown in the thin twigs
      tb.rgb *= mix( vec3( 1. ), vec3( .66, .63, .58 ), step( .8333, vQ.x ) * ( 1. - isCard ) );      // maple and chestnut bark is a darker grey-brown in the photographs
      nb.z = sqrt( max( 0., 1. - dot( nb.xy, nb.xy ) ) ); }
      float thin = step( vQ.y, .25 ) * step( vQ.x, .5 ) + step( .25, vQ.y ) * step( vQ.y, .5 ) * step( .75, vQ.x ), ca = tc.a * ( 1. + thin * lodC * .3 ) - ( 1. - thin ) * .045 * min( lodC, 2. ), cw = max( fwidth( ca ) * .6, .02 ); ca = clamp( ( ca - .42 ) / cw + .5, 0., 1. );
      float n0 = ign( gl_FragCoord.xy ); if ( vFade < 0. ? n0 < - vFade : n0 > vFade ) discard;      // coming in: grows with the fade; going out: the same dots, taken away
      tc.r *= 1. + step( tc.g * .75, tc.r ) * ( .3 * smoothstep( .35, .95, vA.w ) - .1 );      // a crown turns branch by branch
      float core = isCard * step( vA.y, .15 ); if ( core > .5 && n0 > ( length( vViewPosition ) - 11. ) * .1 ) discard; float rim = smoothstep( .1, .5, length( fract( vQ * 4. ) - .5 ) ) * core; if ( rim > .3 && ign( floor( vQ * 220. ) ) < ( rim - .3 ) * 1.2 ) discard; tc.rgb = mix( tc.rgb, mix( vec3( .125, .135, .014 ), vec3( .05, .066, .02 ), step( .75, vQ.x ) ) * clamp( dot( tc.rgb, vec3( .3, .6, .1 ) ) * 32. - .15, .3, 2.1 ) * ( 1. + .5 * rim ), core );      // the heart of a crown: leaves of its own colour, in the shade. Who stands under the tree looks through between the branches
      vec3 leaf = tc.rgb * vT.rgb * 1.1; diffuseColor.rgb = mix( tb.rgb * mix( 1., .62, uWet ) * vT.w, leaf * mix( 1., .82, uWet ), isCard ); diffuseColor.a = mix( 1., ca, isCard ); if ( diffuseColor.a < .06 ) discard;`);
    f = swap(f, 'roughnessmap_fragment', 'float roughnessFactor = mix( mix( .92, .62, uWet ), mix( .74, .45, uWet ), isCard );');
    f = after(f, 'normal_fragment_begin', `if ( isCard > .5 ) { normal = normalize( vNormal ); ${THROUGH} nonPerturbedNormal = normal; }
      else { vec3 q0 = dFdx( - vViewPosition ), q1 = dFdy( - vViewPosition ); vec2 s0 = dFdx( vQ * vec2( 6., 1. ) ), s1 = dFdy( vQ * vec2( 6., 1. ) ); vec3 P = cross( q1, normal ), Q = cross( normal, q0 ), T = P * s0.x + Q * s1.x, B = P * s0.y + Q * s1.y; float dt = max( dot( T, T ), dot( B, B ) ); if ( dt > 0. ) { float k = inversesqrt( dt ); normal = normalize( T * k * nb.x * 1.2 - B * k * nb.y * 1.2 + normal * max( nb.z, .3 ) ); } }`);
    f = swap(f, 'aomap_fragment', 'float glint = 1.;' + GLINT + 'float ao = mix( vA.y, .12 + .16 * rim, core ); reflectedLight.indirectDiffuse *= mix( ao, .5 + .95 * ao, isCard ); reflectedLight.indirectSpecular *= ao * ao * ( isCard > .5 ? .35 : .8 ); reflectedLight.directDiffuse *= mix( 1., ao, mix( .35, .7, isCard ) ); reflectedLight.directSpecular *= mix( .6, .25 * glint, isCard );');
    f = f.replace('#include <lights_fragment_maps>', MATT('isCard > .5')); s.fragmentShader = after(f, 'dithering_fragment', ALPHA_OUT);
  }; m.customProgramCacheKey = () => 'treeC11'; return m;
}
export function treeDepth() {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); m.onBeforeCompile = s => { Object.assign(s.uniforms, N);
    s.vertexShader = VTX + after(s.vertexShader, 'begin_vertex', MOVE); s.fragmentShader = 'varying vec2 vQ; varying vec4 vA; varying float vCut; uniform sampler2D cards;\n' + swap(s.fragmentShader, 'map_fragment', 'if ( vCut > 0. || vA.x > .5 && texture2D( cards, vQ ).a < .4 ) discard;'); };
  m.customProgramCacheKey = () => 'treeD4'; return m;
}
/* far trees. iA: x, y, z, scale. iB: yaw, species, half width, height */
const COLS = 136 / 2048, IMP = /* glsl */`
attribute vec4 iA, iB; attribute vec4 iT; varying vec2 vU0, vU1; varying float vMix; varying vec4 vT; varying vec3 vR, vC; varying float vFade; uniform vec3 uGain[ 15 ];
void imp( vec2 to, out vec3 p ) {
  vec3 right = vec3( to.y, 0., - to.x ); float c = cos( iB.x ), s = sin( iB.x ), a = atan( to.x * s + to.y * c, to.x * c - to.y * s ) / 1.5707963; a = mod( a + 4., 4. );
  float v0 = floor( a ), v1 = mod( v0 + 1., 4. ); vMix = smoothstep( .3, .7, a - v0 ); vec2 q = vec2( ( iB.y + .5 + position.x * .5 ) * ${COLS.toFixed(8)}, ( 1. - position.y ) * .25 ); vU0 = q + vec2( 0., v0 * .25 ); vU1 = q + vec2( 0., v1 * .25 );
  vT = vec4( iT.rgb * uGain[ int( iB.y + .5 ) ], iT.w ); vR = right; vC = vec3( to.x, 0., to.y ); p = iA.xyz + right * position.x * iB.z * iA.w + vec3( 0., position.y * iB.w * iA.w, 0. );
}
`;
/* the pattern is bent and turned, or its repeat shows as a grid of dots. Leaves for the far crowns: the picture of a far tree is only some 220 texels high, so up to 100 m its crown takes leaf clusters from the twig sheet, laid on in metres and mirrored so that it runs on */
const LEAFY = /* glsl */`
vec4 leafAt( vec2 m, float tile, float px ) { vec2 u = abs( fract( m * .5 ) * 2. - 1. ) * vec2( .56, .5 ) + vec2( .22, .2 ), o = vec2( mod( floor( tile + .5 ), 4. ), floor( ( tile + .5 ) / 4. ) ); return textureLod( cards, ( o + u ) * .25, max( 0., log2( px * 180. ) + .3 ) ); }
`;
export function farMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: .95, transparent: true, depthWrite: false, side: THREE.DoubleSide }); m.defines.THRU = '1.';
  m.onBeforeCompile = s => { Object.assign(s.uniforms, N);
    s.vertexShader = IMP + 'uniform vec3 uSun; varying vec3 vD;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed; { vec2 to = normalize( cameraPosition.xz - iA.xz ); imp( to, transformed ); vFade = iT.w; if ( vFade <= 0. ) transformed = vec3( 0., -1e4, 0. ); } vD = vec3( position.x * iB.z * iA.w + iA.x * .37, position.y * iB.w * iA.w + iA.z * .37, iB.y > 13.5 || abs( iB.y - 10. ) < .5 ? 8. : abs( iB.y - 11. ) < .5 ? 9. : 4. );')
      .replace('#include <shadowmap_vertex>', '#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0\nworldPosition.xyz += uSun * ( iB.z * iA.w + 1. );\n#endif\n#include <shadowmap_vertex>');
    let f = 'varying vec2 vU0, vU1; varying float vMix, vFade; varying vec4 vT; varying vec3 vR, vC, vD; uniform sampler2D far, farN, cards; uniform float uWet;\n' + COVER + LEAFY + s.fragmentShader;
    f = swap(f, 'map_fragment', 'vec4 t0 = vMix < .999 ? texture2D( far, vU0, -.8 ) : vec4( 0. ), t1 = vMix > .001 ? texture2D( far, vU1, -.8 ) : vec4( 0. ); float a0 = t0.a * ( 1. - vMix ), a1 = t1.a * vMix; vec4 t = vec4( ( t0.rgb * a0 + t1.rgb * a1 ) / max( a0 + a1, 1e-3 ), a0 + a1 ); float lodF = mipOf( vU0 * vec2( 1792., 896. ) ); t.a = clamp( t.a * ( 1.12 + .1 * lodF ), 0., 1. ); if ( t.a < .015 ) discard; float mx = max( t.r, t.g ), leafy = smoothstep( .3, .55, ( mx - t.b ) / max( mx, .01 ) ); t.rgb = mix( vec3( dot( t.rgb, vec3( .3, .55, .15 ) ) ), t.rgb, 1. - .24 * leafy ); float px = max( length( dFdx( vD.xy ) ), length( dFdy( vD.xy ) ) ); float near = clamp( 1.6 - px * 16., 0., 1. ); leafy *= min( 1., near * 2.5 ); if ( leafy > .02 ) { vec2 lw = vD.xy + .45 * vec2( sin( vD.y * .57 + 1.3 * sin( vD.x * .31 ) ), sin( vD.x * .49 + 1.4 * sin( vD.y * .27 ) ) ); vec4 d0 = leafAt( vec2( .82 * lw.x + .57 * lw.y, .82 * lw.y - .57 * lw.x ) / 1.13, vD.z, px / 1.13 ), d1 = leafAt( vec2( .39 * lw.x - .92 * lw.y, .39 * lw.y + .92 * lw.x ) / 2.7 + .31, vD.z, px / 2.7 ); float d2 = .62 + .38 * sin( vD.x * .83 + 2.1 * sin( vD.y * .37 ) ) * sin( vD.y * .71 + 1.7 * sin( vD.x * .41 ) ), d = d0.a * .4 + d1.a * .35 + d2 * .25; t.a = clamp( ( t.a + ( d - .5 ) * 1.3 * ( 1. - t.a ) * leafy - .5 ) * ( 1. + 1.6 * near * leafy ) + .5, 0., 1. ); float hue = vD.z > 6. ? .12 : .3; float gap = smoothstep( .35, 1., near ); vec3 lf = mix( vec3( mix( .78, .46, gap ) ), 1.08 + .16 * gap - hue + d0.rgb / max( dot( d0.rgb, vec3( .4, .5, .1 ) ), .02 ) * hue, d0.a ); t.rgb *= mix( vec3( 1. ), lf * mix( .76 + .3 * d1.a + .3 * d2, .62 + .52 * d1.a + .3 * d2, gap ), leafy ); } t.a *= vFade; if ( t.a < .015 ) discard; diffuseColor = vec4( t.rgb * vT.rgb * mix( 1., .8, uWet ), t.a );');
    f = after(f, 'normal_fragment_begin', `{ vec3 n = vec3( ( vMix < .001 ? texture2D( farN, vU0 ).xy : vMix > .999 ? texture2D( farN, vU1 ).xy : mix( texture2D( farN, vU0 ).xy, texture2D( farN, vU1 ).xy, vMix ) ) * 2. - 1., 0. ); n.z = sqrt( max( 0., 1. - dot( n.xy, n.xy ) ) ); normal = normalize( ( viewMatrix * vec4( vR * n.x + vec3( 0., n.y, 0. ) + vC * n.z, 0. ) ).xyz ); ${THROUGH} }`);
    f = swap(f, 'aomap_fragment', 'float glint = 1.;' + GLINT + 'reflectedLight.indirectDiffuse *= 1.12; reflectedLight.indirectSpecular *= .3; reflectedLight.directDiffuse *= .7; reflectedLight.directSpecular *= .3 * glint;');
    f = f.replace('#include <lights_fragment_maps>', MATT(''));
    s.fragmentShader = f; }; m.customProgramCacheKey = () => 'far19'; return m;
}
const MIPOF = 'float mipOf( vec2 t ) { vec2 a = dFdx( t ), b = dFdy( t ); return max( 0., .5 * log2( max( dot( a, a ), dot( b, b ) ) ) ); }\n';
/* The closed heart of every far crown, depth only and drawn first: in a wood or behind houses most far trees are covered, and without this they were all lit one over the other. The soft edges stay with farMaterial. Closed is where farMaterial draws it solid, so its rule for that is repeated here. */
export function farCore() {
  const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2, fog: false }); m.onBeforeCompile = s => { Object.assign(s.uniforms, N);
    s.vertexShader = IMP + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed; imp( normalize( cameraPosition.xz - iA.xz ), transformed ); if ( iT.w < .999 ) transformed = vec3( 0., -1e4, 0. );');
    s.fragmentShader = 'varying vec2 vU0, vU1; varying float vMix; uniform sampler2D far;\n' + MIPOF + swap(s.fragmentShader, 'map_fragment', 'if ( ( texture2D( far, vU0, -.8 ).a * ( 1. - vMix ) + texture2D( far, vU1, -.8 ).a * vMix ) * ( 1.12 + .1 * mipOf( vU0 * vec2( 1792., 896. ) ) ) < 1. ) discard;'); };
  m.customProgramCacheKey = () => 'farC2'; return m;
}
/* the wide shadow cascade sees each tree as one card turned to the sun */
export function farDepth() {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); m.onBeforeCompile = s => { Object.assign(s.uniforms, N);
    s.vertexShader = IMP + 'uniform vec3 uSun;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed; vFade = 1.; imp( normalize( uSun.xz + vec2( 1e-4, 0. ) ), transformed );');
    s.fragmentShader = 'varying vec2 vU0, vU1; varying float vMix; uniform sampler2D far;\n' + swap(s.fragmentShader, 'map_fragment', 'if ( ( vMix < .5 ? texture2D( far, vU0 ).a : texture2D( far, vU1 ).a ) < .3 ) discard;'); };
  m.customProgramCacheKey = () => 'farD3'; return m;
}

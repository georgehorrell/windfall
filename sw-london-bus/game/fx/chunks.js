/* Shader patches shared by every built-in three.js material. Import before any material is compiled.
   Uniform objects in `U` are shared by reference: change .value once and every material sees it. */
import * as THREE from 'three';
const C = THREE.ShaderChunk;
export const U = {
  fxAtm: { value: null },                                     // clear-air + weather sky radiance, x = azimuth from the sun 0..180, y = sqrt(elevation / 90)
  fxSun: { value: new THREE.Vector4(1, 0, 0, 0) },            // unit vector to the sun on the ground plane (x, z), 1 = patches active, how much darker the far land is than the horizon
  fxFog: { value: new THREE.Vector4(3e-4, 1 / 300, 0, 1) },   // extinction per metre, 1 / scale height, ground height, streaming-edge fade on/off
  fxEdge: { value: new THREE.Vector4(0, 0, 300, 430) },       // streaming focus x, z, fade start, fade end
  fxLamp: { value: null },                                    // lamp light map: E, E * warmth, E * dir.x, E * dir.z
  fxLampAt: { value: new THREE.Vector4(0, 0, 1 / 256, 0) },   // centre x, z, 1 / size, gain (0 = off)
  fxBus: { value: new THREE.Vector4(0, 0, 1, 0) },            // bus x, z, cos h, sin h
  fxBusDim: { value: new THREE.Vector4(5.5, 1.27, 0, 4.4) },  // half length, half width, floor y, height
  fxBeam: { value: new THREE.Vector4(0, 0, 0, 0) },           // own headlamps: gain, front offset, lamp height, spare
};
/* Lit parts (roughness etc) are untouched; these three functions are available to any material that includes <common>. */
const FN = /* glsl */`
#ifndef FX_FN
#define FX_FN
uniform sampler2D fxAtm; uniform vec4 fxSun, fxFog, fxEdge;
vec3 fxSkyAt( vec3 d ) {
  vec2 h = normalize( d.xz + vec2( 1e-5, 0. ) ); float a = acos( clamp( dot( h, fxSun.xy ), - 1., 1. ) ) * .31830989, e = sqrt( clamp( asin( clamp( d.y, 0., 1. ) ) * .63661977, 0., 1. ) );
  return texture2D( fxAtm, ( vec2( a, e ) * 31. + .5 ) / 32. ).rgb;
}
/* rgb = light scattered in, a = how much of the scene is hidden. rel = world position minus camera */
vec4 fxHaze( vec3 rel, vec3 cam ) {
  float d = length( rel ), k = rel.y * fxFog.y, g = abs( k ) < 1e-3 ? 1. - k * .5 : ( 1. - exp( - k ) ) / k;
  float od = fxFog.x * d * g * exp( - max( 0., cam.y - fxFog.z ) * fxFog.y ), a = 1. - exp( - od );
  a = 1. - ( 1. - a ) * ( 1. - fxFog.w * smoothstep( fxEdge.z, fxEdge.w, distance( cam.xz + rel.xz, fxEdge.xy ) ) );
  vec3 dir = rel / max( d, 1e-3 ); float dn = 1. - fxSun.w * smoothstep( .004, - .02, dir.y ); dir.y = max( dir.y, .012 );   /* after dark the land is darker than the glow above it */
  return vec4( fxSkyAt( dir ) * dn, a );
}
#endif
`;
C.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying vec3 fxVw;\n#endif\n';
C.fog_vertex = '#ifdef USE_FOG\n vFogDepth = - mvPosition.z; fxVw = ( vec4( mvPosition.xyz, 0. ) * viewMatrix ).xyz;\n#endif\n';
C.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; varying float vFogDepth; varying vec3 fxVw;\n #ifdef FOG_EXP2\n uniform float fogDensity;\n #else\n uniform float fogNear, fogFar;\n #endif\n' + FN + '#endif\n';
/* Fog goes on in linear light, before tone mapping. Materials that never reach opaque_fragment (custom shaders) get it from fog_fragment instead. */
const FOG = /* glsl */`
#if defined( USE_FOG ) && ! defined( FX_FOGGED )
#define FX_FOGGED
  if ( fxSun.z > .5 ) { vec4 fxH = fxHaze( fxVw, cameraPosition ); gl_FragColor.rgb = mix( gl_FragColor.rgb, fxH.rgb, fxH.a ); }
#endif
`;
/* The opaque pass stores the distance to the eye in alpha (metres): reflections and contact shading read it, no depth texture needed. */
C.opaque_fragment = C.opaque_fragment + '\n' + FOG + '#if defined( OPAQUE ) && defined( USE_FOG ) && ! defined( TONE_MAPPING )\n gl_FragColor.a = length( fxVw );\n#endif\n';
C.fog_fragment = FOG;

/* ---- sun: three maps (still and near, still and far, moving) from three directional lights that share one direction; only the first adds light ---- */
const DIR0 = C.lights_fragment_begin.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'), DIR1 = C.lights_fragment_begin.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
const SUN = /* glsl */`
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
  directLight.color = directionalLights[ 0 ].color; directLight.direction = directionalLights[ 0 ].direction; directLight.visible = true;
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 3
  if ( receiveShadow && directLight.color.r > 1e-4 && dot( geometryNormal, directLight.direction ) > 0. ) {
    vec2 fxA = abs( vDirectionalShadowCoord[ 0 ].xy - .5 ), fxB = abs( vDirectionalShadowCoord[ 1 ].xy - .5 ); float fxN = 1. - smoothstep( .44, .49, max( fxA.x, fxA.y ) ), fxF = 1. - smoothstep( .42, .49, max( fxB.x, fxB.y ) ), fxS = 1.;
    if ( fxN < 1. && fxF > 0. ) fxS = mix( 1., getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, 1., directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] ), fxF );
    if ( fxN > 0. ) fxS = mix( fxS, getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, 1., directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] ), fxN );
    vec2 fxC = abs( vDirectionalShadowCoord[ 2 ].xy - .5 ); if ( fxS > .01 && max( fxC.x, fxC.y ) < .495 ) fxS *= getShadow( directionalShadowMap[ 2 ], directionalLightShadows[ 2 ].shadowMapSize, 1., directionalLightShadows[ 2 ].shadowBias, directionalLightShadows[ 2 ].shadowRadius, vDirectionalShadowCoord[ 2 ] );   /* bus, cars, people */
    directLight.color *= fxS;
  }
  #elif defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 1
  directLight.color *= receiveShadow ? getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, 1., directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] ) : 1.;
  #endif
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
`;
/* ---- night: street lamps, headlamps and shop spill from the lamp map, plus the bus's own dipped beams ---- */
const NIGHT = /* glsl */`
#if defined( RE_Direct ) && ! defined( FX_NO_LAMPS )
  if ( fxLampAt.w > 0. ) {
#ifdef STANDARD
    float fxRo = material.roughness; material.roughness = max( fxRo, .30 );                       /* one light stands for many: keep its glint broad */
#endif
    vec3 fxW = ( vec4( - vViewPosition, 0. ) * viewMatrix ).xyz + cameraPosition; vec2 fxP = ( fxW.xz - fxLampAt.xy ) * fxLampAt.z + .5;
    vec2 fxR = fxW.xz - fxBus.xy; vec3 fxL = vec3( fxR.x * fxBus.z - fxR.y * fxBus.w, fxW.y - fxBusDim.z, fxR.x * fxBus.w + fxR.y * fxBus.z );
    float fxIn = step( abs( fxL.x ), fxBusDim.x - .12 ) * step( abs( fxL.z ), fxBusDim.y - .10 ) * step( .25, fxL.y ) * step( fxL.y, fxBusDim.w - .15 );
    /* light that has bounced off lit streets plus town glow, so nothing outdoors at night is ever black */
    float fxB = 2.;
    if ( fxP.x > 0. && fxP.x < 1. && fxP.y > 0. && fxP.y < 1. ) {
      vec4 m = texture2D( fxLamp, fxP ); float fxQ = max( m.x, 1e-4 ); vec2 q = m.zw / fxQ; float up = sqrt( max( .06, 1. - dot( q, q ) ) );
      float hy = fxW.y - fxBusDim.z, edge = smoothstep( 0., .06, min( min( fxP.x, 1. - fxP.x ), min( fxP.y, 1. - fxP.y ) ) );
      fxB += edge * ( 1.7 * min( textureLod( fxLamp, fxP, 0. ).x, 1.6 ) );
      directLight.color = mix( vec3( .86, .95, 1.12 ), vec3( 1.22, .92, .60 ), clamp( m.y / fxQ, 0., 1. ) ) * m.x * fxLampAt.w * edge * ( 1. - .74 * smoothstep( 6., 13., hy ) ) * ( 1. - .9 * fxIn ) / max( up, .3 );
      vec3 fxD = normalize( vec3( q.x, up, q.y ) ); directLight.direction = normalize( ( viewMatrix * vec4( fxD, 0. ) ).xyz ); directLight.visible = true;
      RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    }
#ifdef STANDARD
    material.roughness = max( fxRo, .62 );
#endif
    reflectedLight.indirectDiffuse += vec3( 1.10, .97, .80 ) * fxB * .05 * fxLampAt.w * ( 1. - fxIn ) * ( .75 - .25 * clamp( inverseTransformDirection( geometryNormal, viewMatrix ).y, -1., 1. ) ) * RECIPROCAL_PI * diffuseColor.rgb;
    if ( fxBeam.x > 0. && fxL.x > fxBeam.y ) {
      vec3 b = vec3( fxL.x - fxBeam.y + .05, fxL.y - fxBeam.z, fxL.z ); float a = b.z / b.x, e = b.y / b.x, cut = - .012 + .16 * clamp( - a - .02, 0., .16 );
      float I = ( exp( - a * a * 14. ) * exp( - pow2( ( e - cut + .035 ) * 13. ) ) + .20 * exp( - a * a * 2.2 ) * exp( - pow2( min( 0., e + .10 ) * 4. ) ) ) * ( 1. - smoothstep( cut - .006, cut + .014, e ) ) + .006 * exp( - a * a * 3. );
      directLight.color = vec3( .97, .98, 1.04 ) * fxBeam.x * I / dot( b, b ) * smoothstep( 0., .6, b.x ); directLight.direction = normalize( ( viewMatrix * vec4( - ( b.x * fxBus.z + b.z * fxBus.w ), - b.y, b.x * fxBus.w - b.z * fxBus.z, 0. ) ).xyz );
      RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    }
#ifdef STANDARD
    material.roughness = fxRo;
#endif
  }
#endif
`;
C.lights_fragment_begin = C.lights_fragment_begin.slice(0, DIR0) + '\n' + SUN + '\n' + NIGHT + '\n' + C.lights_fragment_begin.slice(DIR1);
C.lights_pars_begin += '\nuniform sampler2D fxLamp; uniform vec4 fxLampAt, fxBus, fxBusDim, fxBeam;\n';

/* ---- wet-road reflections: define FX_WET on a MeshStandardMaterial and its mirror term looks into the last frame first ---- */
export const R = { fxHist: { value: null }, fxHistVP: { value: new THREE.Matrix4() }, fxHistEye: { value: new THREE.Vector4(0, 0, 0, 0) }, fxHistNight: { value: 0 } };
export const REFLECT = /* glsl */`
#ifndef FX_REFLECT
#define FX_REFLECT
uniform sampler2D fxHist; uniform mat4 fxHistVP; uniform vec4 fxHistEye; uniform float fxHistNight;
/* five taps, each limited, so a thin branch or a lamp against the sky smears instead of sparkling */
vec3 fxSoft( vec2 uv, float lod ) { vec2 o = exp2( lod ) * .75 / vec2( textureSize( fxHist, 0 ) ); vec3 m = vec3( fxHistEye.w );
  return ( min( textureLod( fxHist, uv, lod ).rgb, m ) * 2. + min( textureLod( fxHist, uv + vec2( 0., o.y * 2. ), lod ).rgb, m ) + min( textureLod( fxHist, uv - vec2( 0., o.y * 2. ), lod ).rgb, m ) + min( textureLod( fxHist, uv + vec2( o.x, 0. ), lod ).rgb, m ) + min( textureLod( fxHist, uv - vec2( o.x, 0. ), lod ).rgb, m ) ) / 6.; }
/* wp: world position, r: world mirror direction, rough: 0 mirror .. 1. Returns rgb and confidence (0 when the ray leaves the screen or is hidden). */
vec4 fxReflect( vec3 wp, vec3 r, float rough ) {
  if ( fxHistEye.w < .5 || r.y < .002 ) return vec4( 0. );
  float t = .4, last = 0.;                                                                       /* no per-pixel jitter: against thin branches it turns into speckle */
  for ( int i = 0; i < FX_STEPS; i ++ ) {
    vec3 p = wp + r * t; vec4 c = fxHistVP * vec4( p, 1. ); if ( c.w < .05 ) break; vec2 uv = c.xy / c.w * .5 + .5; if ( uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1. ) break;
    float d = distance( p, fxHistEye.xyz ), s = textureLod( fxHist, uv, 1.5 ).a;
    if ( s < d && s > d - ( t - last ) * 1.6 - .4 ) {
      float a = last, b = t; for ( int k = 0; k < 4; k ++ ) { float m = ( a + b ) * .5; p = wp + r * m; c = fxHistVP * vec4( p, 1. ); uv = c.xy / c.w * .5 + .5; if ( textureLod( fxHist, uv, 1.5 ).a < distance( p, fxHistEye.xyz ) ) b = m; else a = m; }
      vec2 e = smoothstep( vec2( 0. ), vec2( .08, .1 ), min( uv, 1. - uv ) ); float lod = clamp( 1.1 + log2( 1. + rough * 46. * b / ( 1. + d * .3 ) ), 0., 4. );
      return vec4( fxSoft( uv, max( lod, 2. ) ), e.x * e.y * ( 1. - smoothstep( .35, .6, rough ) ) * ( 1. - smoothstep( .05, .16, abs( textureLod( fxHist, uv, 2.5 ).a - d ) / ( d + 2. ) ) ) );   /* where the blurred distance disagrees with ours the ray hit a twig, a leaf or an edge: leave that to the sky */
    }
    last = t; t *= FX_GROW;
  }
  return vec4( 0. );
}
#endif
`;
C.envmap_physical_pars_fragment += '\n#ifdef FX_WET\n' + REFLECT.replace('FX_REFLECT\n#define FX_REFLECT', 'FX_REFLECT\n#define FX_REFLECT\n#define FX_STEPS 14\n#define FX_GROW 1.42') + '#endif\n';
C.lights_fragment_maps += /* glsl */`
#if defined( FX_WET ) && defined( RE_IndirectSpecular )
  { vec3 fxWp = ( vec4( - vViewPosition, 0. ) * viewMatrix ).xyz + cameraPosition, fxRd = inverseTransformDirection( reflect( - geometryViewDir, normalize( mix( nonPerturbedNormal, geometryNormal, .07 ) ) ), viewMatrix );   /* mostly the smooth surface, or gravel turns lamps into sparkle */
    if ( material.roughness < .6 ) { vec4 fxr = fxReflect( fxWp, normalize( fxRd ), material.roughness ); 
      /* lamps and shop windows are drawn dimmer than life so that they keep their colour; on wet ground after dark their mirror image gets that back */
      float fxm = max( fxr.r, max( fxr.g, fxr.b ) ); fxr.rgb *= max( 1., min( 1. + fxHistNight * smoothstep( .06, .5, fxm ), 1.6 / max( fxm, 1e-3 ) ) ); fxr.rgb *= min( 1., 2.4 / max( fxm, 1e-3 ) ); radiance = mix( radiance, fxr.rgb, fxr.a ); } }
#endif
`;

/* ---- one tone curve for the direct path (tier 0) and the post chain ---- */
export const TONE = /* glsl */`
vec3 fxTone( vec3 c, vec3 g ) {
  const mat3 A = mat3( .842479062253094, .0423282422610123, .0423756549057051, .0784335999999992, .878468636469772, .0784336, .0792237451477643, .0791661274605434, .879142973793104 );
  const mat3 B = mat3( 1.19687900512017, - .0528968517574562, - .0529716355144438, - .0980208811401368, 1.15190312990417, - .0980434501171241, - .0990297440797205, - .0989611768448433, 1.15107367264116 );
  c = A * max( c, vec3( 0. ) ); c = clamp( ( log2( max( c, vec3( 1e-10 ) ) ) + 12.47393 ) / 16.5, 0., 1. );
  vec3 x2 = c * c, x4 = x2 * x2; c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + .4298 * x2 + .1191 * c - .00232;
  /* natural grade on top of plain AgX. g = toe, contrast, colour: the toe takes away the grey veil and eases to black instead of cutting off, so dark things keep their shape */
  c = max( c, vec3( 0. ) ); c = ( c - g.x * ( 1. - exp( - c / max( g.x, 1e-4 ) ) ) ) / ( 1. - g.x ); c = pow( max( c, vec3( 0. ) ), vec3( g.y, g.y, g.y - .01 ) ) * vec3( 1.088, 1.09, 1.092 ); c = mix( vec3( dot( c, vec3( .2126, .7152, .0722 ) ) ), c, g.z );
  c = B * c; return pow( clamp( c, 0., 1. ), vec3( 2.2 ) );
}
`;
C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace(/vec3 CustomToneMapping\(\s*vec3 color\s*\)\s*\{[^}]*\}/, TONE + 'vec3 CustomToneMapping( vec3 color ) { return fxTone( color * toneMappingExposure, vec3( .035, 1.27, 1.05 ) ); }');
if (!C.tonemapping_pars_fragment.includes('fxTone( color')) console.error('[light] tone mapping chunk changed in three.js');

/* every built-in material instance clones its uniforms: hand it the shared objects instead */
const clone = THREE.UniformsUtils.clone;
THREE.UniformsUtils.clone = src => { const d = clone(src); if (src.fogColor || src.diffuse) { Object.assign(d, U); Object.assign(d, R); } return d; };

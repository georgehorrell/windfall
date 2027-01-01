// Front boundaries and planting: material and meshes. The geometry is built in nature.worker.js by nature_garden_build.js.
import * as THREE from 'three';
import { tex } from '../core/assets.js';
import { letGoOf } from '../core/letgo.js';
import { slices } from '../core/later.js';
import { CELL } from '../core/geo.js';
import { SUMMER } from './season.js';
import { WIND, COVER, ALPHA_OUT, THROUGH, GLINT } from './nature_mat.js';
/* leaves in shade: a hedge there is .37 as bright as the shaded pavement beside it in the photographs of 2026 (it was .2), and green, not blue */
export function create(ctx, N) {
  const G = { garden: { value: null }, hedgeA: { value: null }, hedgeB: { value: null } }; Promise.all([['garden', 'garden'], ['hedgeA', 'hedge_a'], ['hedgeB', 'hedge_b']].map(([k, f]) => tex('assets/nature/' + f + '.webp', { aniso: 6 }).then(t => { G[k].value = t; }).catch(e => ctx.warn('garden sheet ' + f, e)))).then(() => { mat.visible = true; });      // hedges: privet 2 x 2 m, laurel 3 x 3 m
  /* rubble: stones of all sizes in dark joints, a few nearly black, one with lichen here and there. In metres, no picture needed */
  const STONES = /* glsl */`
vec2 h2( vec2 p ) { vec3 q = fract( p.xyx * vec3( .1031, .1030, .0973 ) ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.xx + q.yz ) * q.zy ); }
vec3 stones( vec2 m ) {
  vec2 p = m * vec2( 7.4, 12.5 ); p += .3 * sin( p.yx * 1.1 + 1.3 ) + .12 * sin( p.yx * 3.7 ); vec2 c = floor( p ), f = p - c, id = c; float a = 9., b = 9.;
  for ( int j = -1; j <= 1; j ++ ) for ( int i = -1; i <= 1; i ++ ) { vec2 g = vec2( float( i ), float( j ) ), r = g + h2( c + g ) * .95 - f; float d = dot( r, r ) * ( .7 + .6 * h2( c + g + 3.1 ).x ); if ( d < a ) { b = a; a = d; id = c + g; } else if ( d < b ) b = d; }
  float e = sqrt( b ) - sqrt( a ), w = max( length( dFdx( m ) ), length( dFdy( m ) ) ) * 10.; vec2 h = h2( id + 7.7 ); float n = h2( floor( m * 70. ) ).x * .6 + h2( floor( m * 31. ) ).y * .4, k = 1. - min( 1., w * 1.6 );
  vec3 s = mix( vec3( .20, .175, .145 ), vec3( .40, .36, .29 ), h.x * h.x ); if ( h.y > .94 ) s = vec3( .085, .08, .08 ); else if ( h.y < .07 ) s = vec3( .47, .46, .41 );
  s *= 1. + ( n - .5 ) * .55 * k; s = mix( s, s * .42 + vec3( .012, .010, .007 ), 1. - smoothstep( - .02 - w * .4, .26 + w, e + ( n - .5 ) * .16 * k ) ); s *= .8 + .4 * h2( floor( m * vec2( 1.3, 2.1 ) + n * .3 ) ).x * .5 + .1;
  return mix( s, vec3( .215, .19, .155 ), smoothstep( .5, 1.7, w ) );
}
/* flint: rounded nodules of 7 to 12 cm, cream to grey, some nearly black, standing out of wide pale mortar; flintH is the height for the relief */
float flintH = -1.;
vec3 flint( vec2 m ) {
  vec2 p = m * vec2( 9.2, 11. ); p += .22 * sin( p.yx * 1.3 + .7 ); vec2 c = floor( p ), f = p - c, id = c; float a = 9., b = 9.;
  for ( int j = -1; j <= 1; j ++ ) for ( int i = -1; i <= 1; i ++ ) { vec2 g = vec2( float( i ), float( j ) ), h = h2( c + g ), r = g + .12 + h * .76 - f; float t = ( h.x - .5 ) * 1.1; r += r.yx * t * vec2( .5, .5 ); float d = dot( r, r ) * ( .75 + .5 * h.y ); if ( d < a ) { b = a; a = d; id = c + g; } else if ( d < b ) b = d; }
  float w = max( length( dFdx( m ) ), length( dFdy( m ) ) ) * 11., k = 1. - min( 1., w * 1.4 ), n = h2( floor( m * 80. ) ).x * .5 + h2( floor( m * 33. ) ).y * .5, q = sqrt( a ), gap = min( sqrt( b ) - q, ( .62 - q ) * 1.6 ) + ( n - .5 ) * .07 * k, in1 = smoothstep( .05 - w * .3, .15 + w * .5, gap ); vec2 h = h2( id + 5.3 );
  vec3 s = mix( vec3( .27, .26, .235 ), vec3( .66, .62, .54 ), h.x ); if ( h.y > .91 ) s = vec3( .045, .047, .055 ) * ( 1. + h.x ); else if ( h.y < .14 ) s = vec3( .70, .68, .62 );
  s *= 1. + ( n - .5 ) * .4 * k; flintH = in1 * ( .55 + .45 * smoothstep( .0, .5, gap ) ) * k; s *= mix( 1., .72 + .28 * smoothstep( .08, .34, gap ), k );
  return mix( mix( vec3( .33, .31, .27 ) * ( .9 + .2 * n ) * mix( 1., .66 + .34 * smoothstep( .12, -.12, gap ), k ), s, in1 ), vec3( .37, .35, .305 ), smoothstep( .5, 1.6, w ) );
}
/* the park bank: the same stones, darker and wetter in the joints, with crusts of rust-coloured and yellow-green lichen a hand to an arm across, so that it reads as rough stone from the road too */
vec3 mossy( vec2 m ) {
  float k = 1. - min( 1., max( length( dFdx( m ) ), length( dFdy( m ) ) ) * 22. ), l = sin( m.x * 5.3 + 1.9 * sin( m.y * 8.7 + m.x * 1.3 ) ) * sin( m.y * 12.1 + 2.1 * sin( m.x * 6.1 ) ) + ( h2( floor( m * 24. ) ).x - .5 ) * .9 * k; vec3 s = stones( m ); float g = dot( s, vec3( .4 ) );
  s = s * ( .62 + 1.2 * s ); s = mix( vec3( dot( s, vec3( .3, .55, .15 ) ) ), s, .55 ) * vec3( 1.18, 1.1, 1.06 ); s *= .95 + .22 * sin( m.x * 3.1 + 2. * sin( m.y * 5. ) ) * sin( m.x * 1.7 + m.y * 9. );
  return mix( mix( s, vec3( .38, .28, .2 ) * ( .5 + 1.6 * g ), smoothstep( .42, .66, l ) * .5 ), vec3( .25, .25, .14 ) * ( .35 + 1.9 * g ), smoothstep( .48, .74, - l ) * .5 );
}
`;
  const mat = new THREE.MeshStandardMaterial({ roughness: .9, side: THREE.DoubleSide, alphaToCoverage: true }); mat.visible = false; mat.defines.THRU = '.9';
  /* brick walls, tint in gamma space: brought to the hue of the walls in the survey photographs, in sun: green to red .73, blue to red .43 for stock, .53 and .34 for red brick (thirteen walls in twelve photographs) */
  const VS = 'const vec3 WR = vec3( 1., 1.31, 1.53 ), WS = vec3( 1.12, 1.235, 1.31 );\nattribute vec4 aux, tint; varying vec2 vQ; varying vec4 vA; varying vec3 vT;\n' + WIND, MV = 'vQ = uv; vA = aux; vT = tint.rgb * ( aux.x > .015 || uv.y > .5 ? vec3( 1. ) : uv.y < .25 ? WR : WS ); if ( aux.x > .9 ) transformed += windAt( ( modelMatrix * vec4( transformed, 1. ) ).xyz, aux.z * .06, aux.z * 2., aux.w );\n';
  mat.onBeforeCompile = s => { Object.assign(s.uniforms, N, G); s.vertexShader = VS + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + MV);
    let f = 'varying vec2 vQ; varying vec4 vA; varying vec3 vT; uniform sampler2D cards, garden, hedgeA, hedgeB; uniform float uWet;\n' + COVER + STONES + s.fragmentShader;
    f = f.replace('#include <map_fragment>', `float isCard = step( .9, vA.x ), plain = step( .25, vA.x ) - isCard, lodC = mipOf( vQ * 1280. ), band = floor( vQ.y * 4. ); float hg = step( .015, vA.x ) * step( vA.x, .1 ); vec2 q0x = dFdx( vQ ), q0y = dFdy( vQ ); vec4 tc = vec4( 0., 0., 0., 1. ); vec3 tg = vec3( .1 ); if ( isCard > .5 ) tc = textureGrad( cards, vQ, q0x, q0y ); else if ( hg > .5 ) tg = vA.x > .05 ? textureGrad( hedgeB, vQ / 3., q0x / 3., q0y / 3. ).rgb : textureGrad( hedgeA, vQ * .5, q0x * .5, q0y * .5 ).rgb; else if ( vA.x > .1 && vA.x < .25 ) tg = vA.x > .2 ? flint( vQ * 4. ) : vA.x > .19 ? mossy( vQ * 4. ) : stones( vQ * 4. ); else if ( plain < .5 ) tg = textureGrad( garden, vQ, q0x, q0y ).rgb; float thin = step( vQ.y, .25 ) * step( vQ.x, .5 ) + step( .25, vQ.y ) * step( vQ.y, .5 ) * step( .75, vQ.x ), ca = tc.a * ( 1. + thin * lodC * .3 ) - ( 1. - thin ) * .045 * min( lodC, 2. ), cw = max( fwidth( ca ) * .6, .02 ); ca = clamp( ( ca - .42 ) / cw + .5, 0., 1. ); float leafy = max( isCard, max( hg, step( 1.5, band ) * ( 1. - plain ) ) ), lum = flintH < 0. ? dot( tg, vec3( .4 ) ) : flintH * 1.3;
      if ( isCard > .5 && vA.x < .935 ) tc.rgb = dot( tc.rgb, vec3( .3, .6, .1 ) ) * vec3( 1.9, 1.5, .85 );      // grass gone to straw
      vec3 tn = pow( vT, vec3( 2.2 ) ); diffuseColor.rgb = isCard > .5 ? tc.rgb * tn * ( vA.x < .97 ? 2.9 : 1.85 ) : plain > .5 ? tn : tg * tn * ( leafy > .5 ? 1.9 : 1. ); if ( leafy > .5 ) diffuseColor.rgb = mix( vec3( dot( diffuseColor.rgb, vec3( .3, .55, .15 ) ) ), diffuseColor.rgb, isCard > .5 ? .72 : .42 ) * vec3( 1.12, 1., .66 ); diffuseColor.rgb *= mix( 1., leafy > .5 ? .84 : .66, uWet ); diffuseColor.a = mix( 1., ca, isCard ); if ( diffuseColor.a < .06 ) discard;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = leafy > .5 ? mix( .62, .36, uWet ) : mix( .9, .5, uWet );')
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\nif ( leafy > .5 ) { normal = normalize( vNormal ) * ( isCard > .5 ? 1. : faceDirection ); ${THROUGH} } if ( isCard + plain < .5 ) { vec3 q0 = dFdx( - vViewPosition ), q1 = dFdy( - vViewPosition ), r1 = cross( q1, normal ), r2 = cross( normal, q0 ); float dt = dot( q0, r1 ), k = ( leafy > .5 ? .022 : .009 ) * ( 1. - smoothstep( 10., 45., vViewPosition.z ) ); vec3 gr = sign( dt ) * ( dFdx( lum ) * r1 + dFdy( lum ) * r2 ) * k; gr *= min( 1., .35 * abs( dt ) / max( length( gr ), 1e-9 ) ); normal = normalize( abs( dt ) * normal - gr ); }`)
      .replace('#include <aomap_fragment>', 'float glint = 1.;' + GLINT + 'reflectedLight.indirectDiffuse *= leafy > .5 ? mix( .3, 1., vA.y ) * ( isCard > .5 ? vec3( 1.3, 1.4, 1.15 ) : vec3( 2.7, 3.3, 1.6 ) ) : vec3( vA.y ); reflectedLight.indirectSpecular *= vA.y * ( leafy > .5 ? .35 : .8 ); reflectedLight.directSpecular *= leafy > .5 ? .5 * glint : 1.; reflectedLight.directDiffuse *= mix( 1., vA.y, .4 );').replace('#include <dithering_fragment>', '#include <dithering_fragment>\n' + ALPHA_OUT); s.fragmentShader = f; };
  mat.customProgramCacheKey = () => 'garden18';
  const dm = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); dm.onBeforeCompile = s => { Object.assign(s.uniforms, N); s.vertexShader = VS + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + MV); s.fragmentShader = 'varying vec2 vQ; varying vec4 vA; uniform sampler2D cards;\n' + s.fragmentShader.replace('#include <map_fragment>', 'if ( vA.x > .9 && texture2D( cards, vQ ).a < .4 ) discard;'); }; dm.customProgramCacheKey = () => 'gardenD2';
  /* ---- meshes: a near cell comes as four quarters, each detailed (within 14 to 34 m of the camera) and plain; a far cell as one plain mesh */
  const w = ctx.worker('world/nature.worker.js'), wait = new Map(), near = new Set(); let id = 0; w.onmessage = e => { const f = wait.get(e.data.id); wait.delete(e.data.id); if (e.data.err) ctx.warn('garden worker', new Error(e.data.err)); if (f) f(e.data.parts); }; w.onerror = e => { ctx.warn('garden worker', new Error(e.message)); for (const f of wait.values()) f([]); wait.clear(); };
  const NH = 53, box = new THREE.Box3(), cam = new THREE.Vector3();
  function mesh(p, X0, Y0) { const g = new THREE.BufferGeometry(), f = (k, a, n, z) => g.setAttribute(k, new THREE.BufferAttribute(a, n, z)); f('position', p.P, 3); f('normal', p.N, 3, true); f('uv', p.U, 2); f('aux', p.A, 4, true); f('tint', p.C, 4, true); g.setIndex(new THREE.BufferAttribute(p.I, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); letGoOf(g, 'position', 'normal'); const m = new THREE.Mesh(g, mat); m.position.set(X0, 0, -Y0); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = dm; m.matrixAutoUpdate = false; m.updateMatrix(); return m; }
  async function build(url, cx, cy, lod) {
    const X0 = cx * CELL + CELL / 2, Y0 = cy * CELL + CELL / 2, h = new Float32Array(NH * NH); for (let j = 0; j < NH; j++) for (let i = 0; i < NH; i++) h[j * NH + i] = ctx.data.height(X0 - 130 + i * 5, Y0 - 130 + j * 5);
    const k = ++id, parts = await new Promise(ok => { wait.set(k, ok); w.postMessage({ id: k, url, h, jobs: (lod ? [[-1, 0]] : [[0, 1], [0, 0], [1, 1], [1, 0], [2, 1], [2, 0], [3, 1], [3, 0]]).map(([q, det]) => [q, det + (SUMMER ? 2 : 0)]) }, [h.buffer]); });
    if (!parts.length) return null; const G2 = new THREE.Group(); G2.name = 'garden ' + cx + '_' + cy; G2.matrixAutoUpdate = false; const rest = slices(ctx);
    for (const p of parts) { const gap = rest(); if (gap) await gap; const m = mesh(p, X0, Y0); m.userData.q = p.q; m.userData.det = p.det; G2.add(m); } if (!lod) { G2.userData.pairs = [0, 1, 2, 3].map(q => G2.children.filter(m => m.userData.q === q).sort((a, b) => b.userData.det - a.userData.det)).filter(a => a.length); near.add(G2); pick(G2); } return G2;
  }
  function pick(g) { ctx.camera.getWorldPosition(cam); for (const p of g.userData.pairs) { if (p.length < 2) { p[0].visible = true; continue; } const m = p[1]; box.copy(p[0].geometry.boundingBox).translate(m.position); const d = box.distanceToPoint(cam) < [13, 20, 32][ctx.quality.tier] + (p[0].visible ? 5 : 0); p[0].visible = d; m.visible = !d; } }
  let t = 0; const last = new THREE.Vector3(); return { build, update(dt) { const e = ctx.camera.matrixWorld.elements, mv = Math.abs(e[12] - last.x) + Math.abs(e[14] - last.z); if ((t += dt) < .2 && mv < 4) return; t = 0; last.set(e[12], 0, e[14]); for (const g of near) { if (!g.parent && g.userData.was) near.delete(g); else { g.userData.was ||= !!g.parent; pick(g); } } }, mat };
}

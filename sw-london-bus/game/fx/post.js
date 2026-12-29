/* Frame output. Tier 0: one plain half-float target and the final pass. Tier 1 and 2: half-float MSAA target, half-size history (reflections, contact shading, bloom source), small bloom chain, one final pass. */
import * as THREE from 'three';
import { R, TONE } from './chunks.js';
const VS = 'varying vec2 q; void main() { q = position.xy * .5 + .5; gl_Position = vec4( position.xy, 0., 1. ); }', HF = THREE.HalfFloatType;
export function createPost(ctx) {
  const r = ctx.renderer, tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))); tri.frustumCulled = false; tri.matrixAutoUpdate = false; const cam = new THREE.Camera(), sz = new THREE.Vector2();
  const M = (uniforms, fragmentShader, defines = {}) => new THREE.ShaderMaterial({ uniforms, defines, vertexShader: VS, fragmentShader: 'precision highp float; varying vec2 q;\n' + fragmentShader, depthTest: false, depthWrite: false, toneMapped: false });
  const RT = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: HF, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, ...o });
  const copy = M({ t: { value: null }, px: { value: new THREE.Vector2() } }, `uniform sampler2D t; uniform vec2 px; void main() { vec4 a = texture2D( t, q + px * vec2( .5, .5 ) ), b = texture2D( t, q + px * vec2( -.5, .5 ) ), c = texture2D( t, q + px * vec2( .5, -.5 ) ), d = texture2D( t, q - px * .5 ); vec4 s = min( ( a + b + c + d ) * .25, vec4( 60000. ) ); s.a = min( min( a.a, b.a ), min( c.a, d.a ) ); gl_FragColor = s; }`);
  const down = M({ t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } }, `uniform sampler2D t; uniform vec2 px; uniform float first; vec4 k( vec2 o ) { vec4 c = min( texture2D( t, q + o * px ), vec4( 40. ) ); float w = first > .5 ? 1. / ( 1. + max( c.r, max( c.g, c.b ) ) * .25 ) : 1.; return vec4( c.rgb * w, w ); }
    void main() { vec4 s = k( vec2( 0. ) ) * 4. + ( k( vec2( 1., 1. ) ) + k( vec2( -1., 1. ) ) + k( vec2( 1., -1. ) ) + k( vec2( -1. ) ) ) * 2. + k( vec2( 2., 0. ) ) + k( vec2( -2., 0. ) ) + k( vec2( 0., 2. ) ) + k( vec2( 0., -2. ) ); gl_FragColor = vec4( s.rgb / s.a, 1. ); }`);
  const up = M({ t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, `uniform sampler2D t; uniform vec2 px; uniform float k; void main() { vec3 s = texture2D( t, q ).rgb * 4.; for ( int i = 0; i < 4; i ++ ) { vec2 o = i == 0 ? vec2( 1., 0. ) : i == 1 ? vec2( -1., 0. ) : i == 2 ? vec2( 0., 1. ) : vec2( 0., -1. ); s += texture2D( t, q + o * px ).rgb * 2.; } s += texture2D( t, q + px ).rgb + texture2D( t, q - px ).rgb + texture2D( t, q + px * vec2( 1., -1. ) ).rgb + texture2D( t, q + px * vec2( -1., 1. ) ).rgb; gl_FragColor = vec4( s / 16. * k, 1. ); }`);
  up.transparent = true; up.blending = THREE.CustomBlending; up.blendSrc = THREE.OneFactor; up.blendDst = THREE.OneFactor;
  const aoM = M({ t: { value: null }, tanv: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() }, lodK: { value: 0 } }, /* contact shading from the distance channel */`uniform sampler2D t; uniform vec2 tanv, px; uniform float lodK;
    vec3 P( vec2 u ) { return normalize( vec3( ( u * 2. - 1. ) * tanv, -1. ) ) * textureLod( t, u, 0. ).a; } vec3 PL( vec2 u, float l ) { return normalize( vec3( ( u * 2. - 1. ) * tanv, -1. ) ) * textureLod( t, u, l ).a; }
    void main() { vec3 p = P( q ); float d = length( p ); if ( d > 110. || d < .9 ) { gl_FragColor = vec4( 1. ); return; }
      vec3 a = P( q + vec2( px.x, 0. ) ) - p, b = p - P( q - vec2( px.x, 0. ) ), c = P( q + vec2( 0., px.y ) ) - p, e = p - P( q - vec2( 0., px.y ) ); vec3 n = normalize( cross( abs( a.z ) < abs( b.z ) ? a : b, abs( c.z ) < abs( e.z ) ? c : e ) );
      float R = .55 + d * .012, s = R / ( -p.z * tanv.y * 2. ), phi = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ) * 6.2832, o = 0.; s = min( s, .16 ); float lod = clamp( log2( s / px.y ) * lodK - 2., 0., 3. );
      for ( int i = 0; i < TAPS; i ++ ) { float f = ( float( i ) + .5 ) / float( TAPS ), g = phi + float( i ) * 2.399963; vec3 v = PL( q + vec2( cos( g ) * tanv.y / tanv.x, sin( g ) ) * sqrt( f ) * s, lod ) - p; float l = dot( v, v ), h = dot( v, n ) - .012 * d * .25 - .012; o += max( 0., h ) / ( sqrt( l ) + .02 ) * max( 0., 1. - l / ( R * R * 1.8 ) ); }
      gl_FragColor = vec4( clamp( 1. - o / float( TAPS ) * 2.1, 0., 1. ) ); gl_FragColor.rgb = vec3( mix( gl_FragColor.r, 1., smoothstep( 60., 110., d ) ) ); }`, { TAPS: 8 });
  const fin = M({ t: { value: null }, b: { value: null }, ao: { value: null }, aoOn: { value: 0 }, px: { value: new THREE.Vector2() }, apx: { value: new THREE.Vector2() }, exp: { value: 1 }, bloom: { value: .05 }, sharp: { value: .12 }, time: { value: 0 }, vig: { value: .22 }, asp: { value: 2 }, grain: { value: 1 }, sat: { value: 1 }, grade: { value: new THREE.Vector3(.035, 1.27, 1.05) } }, TONE + `
    uniform sampler2D t, b, ao; uniform vec2 px, apx; uniform float exp, bloom, sharp, time, vig, asp, aoOn, grain, sat; uniform vec3 grade;
    void main() { vec4 c0 = texture2D( t, q ); vec3 c = c0.rgb;
      if ( sharp > 0. ) { vec3 n = texture2D( t, q + vec2( px.x, 0. ) ).rgb + texture2D( t, q - vec2( px.x, 0. ) ).rgb + texture2D( t, q + vec2( 0., px.y ) ).rgb + texture2D( t, q - vec2( 0., px.y ) ).rgb, hi = c; c = max( c * .5, c + ( c - n * .25 ) * sharp * 2. / ( 1. + 4. * max( c.g, n.g * .25 ) ) ); c = min( c, hi * 1.6 ); }
      if ( aoOn > 0. ) { float a = ( texture2D( ao, q + apx * vec2( 1., .5 ) ).r + texture2D( ao, q + apx * vec2( -.5, 1. ) ).r + texture2D( ao, q + apx * vec2( -1., -.5 ) ).r + texture2D( ao, q + apx * vec2( .5, -1. ) ).r ) * .25; c *= mix( vec3( 1. ), vec3( a ), aoOn ); }
      c = mix( c, texture2D( b, q ).rgb, bloom ); vec2 v = ( q - .5 ) * vec2( min( asp, 1.9 ) / 1.9, 1. ); c *= exp * ( 1. - vig * smoothstep( .12, .75, dot( v, v ) * 1.7 ) );
      c = max( mix( vec3( dot( c, vec3( .2126, .7152, .0722 ) ) ), c, sat ), vec3( 0. ) ); c = fxTone( c, grade ); c = mix( c * 12.92, 1.055 * pow( max( c, vec3( .0031308 ) ), vec3( 1. / 2.4 ) ) - .055, step( .0031308, c ) );
      vec3 h = fract( vec3( gl_FragCoord.xyx + time * 61.7 ) * vec3( .1031, .1030, .0973 ) ); h += dot( h, h.yxz + 33.33 ); vec3 g = fract( ( h.xxy + h.yxx ) * h.zyx ) - .5; float lu = dot( c, vec3( .3, .6, .1 ) );
      c += g / 255. * 1.6 + g.x * grain * .018 * ( 1. - lu ) * smoothstep( 0., .15, lu ); gl_FragColor = vec4( c, 1. ); }`);
  let main = null, hist = null, aoT = null, chain = [], key = '';
  const bytes = () => { let n = 0; if (main) { n += main.width * main.height * (8 + (main.samples || 0) * 12); if (hist) n += hist.width * hist.height * 8 * 1.33; if (aoT) n += aoT.width * aoT.height * 4; for (const c of chain) n += c.width * c.height * 8; } return n; };
  function size(scale, tier) {
    r.getDrawingBufferSize(sz); const w = Math.max(64, Math.round(sz.x * scale / 2) * 2), h = Math.max(64, Math.round(sz.y * scale / 2) * 2), k = w + 'x' + h + 't' + tier; if (k === key) return; key = k;
    for (const t of [main, hist, aoT, ...chain]) if (t) t.dispose(); main = hist = aoT = null; chain = [];
    main = RT(w, h, { depthBuffer: true, resolveDepthBuffer: false, samples: tier ? 4 : 0 }); main.texture.name = 'main'; if (tier < 1) return;
    hist = RT(w >> 1, h >> 1, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); aoT = RT(w >> 1, h >> 1, { type: THREE.UnsignedByteType, format: THREE.RedFormat });
    for (let i = 0, a = w >> 2, b = h >> 2; i < 5 && b > 6; i++, a >>= 1, b >>= 1) chain.push(RT(a, b));
  }
  /* Phones and Apple chips draw in tiles: whatever a target held is read back before a pass and written out after it unless told otherwise. After the multisampled picture is resolved nobody needs its samples or its depth (three only says so on Oculus), and a pass that covers its whole target never needs what was there. */
  const gl = r.getContext(), blit = gl.blitFramebuffer, C0 = [gl.COLOR_ATTACHMENT0], CD = [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT], CV = [gl.COLOR, gl.DEPTH, gl.STENCIL];
  gl.blitFramebuffer = function (...a) { blit.apply(gl, a); if (P.discard && a[8] === gl.COLOR_BUFFER_BIT) gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, CD); };
  const pass = (m, t) => { tri.material = m; r.setRenderTarget(t); if (P.discard && m !== up) gl.invalidateFramebuffer(gl.FRAMEBUFFER, t ? C0 : CV); r.render(tri, cam); };
  const P = { sat: 1, grade: new THREE.Vector3(.035, 1.27, 1.05), bloom: .012, vig: .2, grain: 1, ao: .85, sharp: .1, enabled: true, discard: true };
  function render(exposure, scale, tier, time) {
    const S = ctx.scene, C = ctx.camera; r.toneMappingExposure = exposure;
    if (!P.enabled) { R.fxHistEye.value.w = 0; r.toneMapping = THREE.CustomToneMapping; r.setRenderTarget(null); r.render(S, C); return; }
    size(scale, tier); r.toneMapping = THREE.NoToneMapping; r.setRenderTarget(main); r.render(S, C); const ac = r.autoClear, sm = r.shadowMap.autoUpdate; r.autoClear = false; r.shadowMap.autoUpdate = false; if (tier > 0) {
    copy.uniforms.t.value = main.texture; copy.uniforms.px.value.set(1 / main.width, 1 / main.height); pass(copy, hist); R.fxHist.value = hist.texture; R.fxHistVP.value.multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse); const e = C.matrixWorld.elements; R.fxHistEye.value.set(e[12], e[13], e[14], 4.5)   /* w: brightest reflection let through, 0 = no history */;
    if (P.ao > .01) { aoM.uniforms.t.value = hist.texture; const p = C.projectionMatrix.elements; aoM.uniforms.tanv.value.set(1 / p[0], 1 / p[5]); aoM.uniforms.px.value.set(1 / hist.width, 1 / hist.height); pass(aoM, aoT); }
    for (let i = 0; i < chain.length; i++) { const s = i ? chain[i - 1] : hist; down.uniforms.t.value = s.texture; down.uniforms.first.value = i ? 0 : 1; down.uniforms.px.value.set(1 / s.width, 1 / s.height); pass(down, chain[i]); }
    for (let i = chain.length - 1; i > 0; i--) { up.uniforms.t.value = chain[i].texture; up.uniforms.px.value.set(1 / chain[i].width, 1 / chain[i].height); up.uniforms.k.value = .85; pass(up, chain[i - 1]); } } else R.fxHistEye.value.w = 0;
    const u = fin.uniforms; u.t.value = main.texture; u.b.value = tier ? chain[0].texture : null; u.ao.value = tier ? aoT.texture : null; u.aoOn.value = tier && P.ao > .01 ? P.ao : 0; if (tier) u.apx.value.set(1 / aoT.width, 1 / aoT.height); u.px.value.set(1 / main.width, 1 / main.height); u.exp.value = exposure; u.bloom.value = tier ? P.bloom : 0; u.sharp.value = P.sharp + Math.min(.3, (1 - scale) * .3); u.time.value = time % 7; u.vig.value = P.vig; u.asp.value = main.width / main.height; u.grain.value = P.grain; u.sat.value = P.sat; u.grade.value.copy(P.grade);
    up.uniforms.k.value = 1; pass(fin, null); r.autoClear = ac; r.shadowMap.autoUpdate = sm;
  }
  return { render, P, bytes, aoM, fin, get main() { return main; }, get hist() { return hist; }, get aoT() { return aoT; }, get chain() { return chain; } };
}

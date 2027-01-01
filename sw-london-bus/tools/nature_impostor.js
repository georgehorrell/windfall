/* Page half of nature_impostor.mjs: draws every tree model from four sides, flat-lit colour and then normals, 4x oversized. */
import * as THREE from 'three';
import { decodeTrees } from '/game/world/nature_trees.js';
const TW = 136, TH = 256, K = 4, r = new THREE.WebGLRenderer({ preserveDrawingBuffer: true }), T = new THREE.TextureLoader(), A = '/game/assets/nature/';
const [cards, bark, buf] = await Promise.all([T.loadAsync(A + (location.search === '?summer' ? 'cards_summer.webp' : 'cards.webp')), T.loadAsync(A + 'bark.webp'), fetch(A + 'trees.bin.gz').then(async q => new Response(new Blob([await q.arrayBuffer()]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())]);
for (const t of [cards, bark]) { t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
const sp = decodeTrees(buf), mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { cards: { value: cards }, bark: { value: bark }, mode: { value: 0 } },
  vertexShader: 'attribute vec4 aux; varying vec2 q; varying vec4 a; varying vec3 n; void main() { q = uv; a = aux; n = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }',
  fragmentShader: 'uniform sampler2D cards, bark; uniform float mode; varying vec2 q; varying vec4 a; varying vec3 n; void main() { vec4 c = a.x > .5 ? texture2D( cards, q ) : vec4( texture2D( bark, q ).rgb, 1. ); if ( c.a < .45 ) discard; vec3 m = normalize( n ); float ao = a.y; if ( a.x > .5 && c.r > c.g * .87 ) c.r *= pow( 1. + .3 * smoothstep( .35, .95, a.w ) - .1, .4545 ); if ( a.x > .5 && a.y < .15 ) { float rim = smoothstep( .1, .5, length( fract( q * 4. ) - .5 ) ); c.rgb = pow( mix( vec3( .125, .135, .014 ), vec3( .05, .066, .02 ), step( .75, q.x ) ) * clamp( dot( pow( c.rgb, vec3( 2.2 ) ), vec3( .3, .6, .1 ) ) * 32. - .15, .3, 2.1 ) * ( 1. + .5 * rim ), vec3( .4545 ) ); ao = .12 + .16 * rim; } gl_FragColor = mode < .5 ? vec4( c.rgb * mix( .42, 1.12, ao ), 1. ) : vec4( m * .5 + .5, 1. ); }' });
const rt = new THREE.WebGLRenderTarget(TW * K, TH * K, { depthBuffer: true }), scene = new THREE.Scene(), px = new Uint8Array(TW * K * TH * K * 4); r.setClearColor(0, 0);
window.bake = (i, v, mode) => {
  const s = sp[i], h = s.h, w = s.w, c = new THREE.OrthographicCamera(-w, w, h * 1.01, 0, .1, 200), a = v * Math.PI / 2, m = new THREE.Mesh(s.lods[0], mat); m.frustumCulled = false; scene.clear(); scene.add(m);
  c.position.set(Math.cos(a) * 60, 0, Math.sin(a) * 60); c.lookAt(0, 0, 0); mat.uniforms.mode.value = mode; r.setRenderTarget(rt); r.clear(); r.render(scene, c); r.readRenderTargetPixels(rt, 0, 0, TW * K, TH * K, px);
  let s2 = ''; for (let k = 0; k < px.length; k += 32768) s2 += String.fromCharCode.apply(null, px.subarray(k, k + 32768)); return btoa(s2);
};
window.info = { n: sp.length, TW, TH, K }; document.title = 'BAKE READY';

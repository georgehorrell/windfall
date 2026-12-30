/* The sky: scattering table + ray-marched cloud rows baked by tools/light_sky.py, combined here for any hour and weather. */
import * as THREE from 'three';
import { U } from './chunks.js';
import { gz } from '../core/data.js';
const N = 32, LUX = 128000, lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lum = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
const LAT = 51.43 * Math.PI / 180, DEC = -15.8 * Math.PI / 180, NOON = 11.75;                                           // first week of November
export function sunAt(hour) {
  const H = (hour - NOON) * Math.PI / 12, el = Math.asin(Math.sin(LAT) * Math.sin(DEC) + Math.cos(LAT) * Math.cos(DEC) * Math.cos(H));
  const az = Math.PI + Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(LAT) - Math.tan(DEC) * Math.cos(LAT)); return { el, az };
}
/* ov: overcast amount, dark: how thick the deck is, vis: extinction per metre, H: fog scale height, hide: how far fog hides the sky */
export const WEATHER = {
  clear: { ov: 0, dark: 1, ext: .00026, H: 400, hide: 0, wet: .04, rain: 0 },
  overcast: { ov: 1, dark: 1, ext: .00024, H: 400, hide: 0, wet: .12, rain: 0 },
  drizzle: { ov: 1, dark: .72, ext: .0009, H: 500, hide: .25, wet: .72, rain: .3 },
  rain: { ov: 1, dark: .5, ext: .0010, H: 600, hide: .4, wet: 1, rain: 1 },
  fog: { ov: 1, dark: .8, ext: .0135, H: 60, hide: 1, wet: .35, rain: 0 },
};
export async function createSky(ctx) {
  const dir = 'assets/sky/', meta = await (await fetch(dir + 'sky.json')).json(), raw = new Uint16Array(await gz(dir + 'atm.bin'));
  const L = new THREE.TextureLoader(), maps = await Promise.all([0, 1, 2].map(async i => { const t = await L.loadAsync(dir + 'clouds' + i + '.webp'); t.format = THREE.RedFormat; t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.userData.bytes = t.image.width * t.image.height; return t; }));
  const rowLen = 13 + N * N * 3, tab = new Float32Array(raw.length); for (let i = 0; i < raw.length; i++) tab[i] = THREE.DataUtils.fromHalfFloat(raw[i]);
  const atmData = new Uint16Array(N * N * 4), atm = new THREE.DataTexture(atmData, N, N, THREE.RGBAFormat, THREE.HalfFloatType); atm.minFilter = atm.magFilter = THREE.LinearFilter; atm.needsUpdate = true; U.fxAtm.value = atm;
  const u = {
    fxAtm: U.fxAtm, fxSun: U.fxSun, c0: { value: maps[0] }, c1: { value: maps[1] }, c2: { value: maps[2] }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, rows: { value: new THREE.Vector4() }, flip: { value: 1 }, sTint: { value: new THREE.Vector3() }, hTint: { value: new THREE.Vector3() }, aTint: { value: new THREE.Vector3() }, oTint: { value: new THREE.Vector3() },
    mixv: { value: new THREE.Vector3() }, disc: { value: new THREE.Vector3() }, ground: { value: new THREE.Vector3() }, night: { value: new THREE.Vector4() }, envMix: { value: .5 },
  };
  const S = meta.scale.map(v => v.toFixed(5));
  const frag = envPass => /* glsl */`
    precision highp float; varying vec3 vD; uniform sampler2D fxAtm, c0, c1, c2; uniform vec4 fxSun, rows, night; uniform vec3 sunDir, sTint, hTint, aTint, oTint, mixv, disc, ground; uniform float flip, envMix;
    float row( float k, float u, float v ) { float r = mod( k, 3. ); vec2 p = vec2( u, ( r + clamp( v, ${(.75 / meta.h).toFixed(6)}, ${(1 - .75 / meta.h).toFixed(6)} ) ) / 3. ); float s = k < 2.5 ? texture2D( c0, p ).r : k < 5.5 ? texture2D( c1, p ).r : texture2D( c2, p ).r; return s * s; }
    vec3 air( vec3 d ) { vec2 h = normalize( d.xz + vec2( 1e-5, 0. ) ); float a = acos( clamp( dot( h, fxSun.xy ), -1., 1. ) ) * .31830989, e = sqrt( clamp( asin( clamp( d.y, 0., 1. ) ) * .63661977, 0., 1. ) ); return texture2D( fxAtm, ( vec2( a, e ) * 31. + .5 ) / 32. ).rgb; }
    float hash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * .1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
    float star( vec3 d ) { vec3 a = abs( d ); vec2 p = a.y > a.x && a.y > a.z ? d.xz / a.y : a.x > a.z ? d.yz / a.x + 3. : d.xy / a.z + 7.; p *= 90.; vec2 c = floor( p ), f = p - c - .5; float h = hash( c ); vec2 o = vec2( hash( c + 3.1 ), hash( c + 7.7 ) ) * .7 - .35; return h > .985 ? smoothstep( .10, .02, length( f - o ) ) * pow( ( h - .985 ) / .015, 3. ) : 0.; }
    void main() {
      vec3 d = normalize( vD ); float up = max( d.y, 0. ); vec3 dd = vec3( d.x, max( d.y, .012 ), d.z ), L = air( normalize( dd ) );
      float el = asin( min( up, 1. ) ) * .63661977, v = pow( el, ${(1 / 1.7).toFixed(5)} ), az = atan( d.x, - d.z ) * .15915494; az = flip * az;
      float low = smoothstep( .004, .035, up );
      vec3 fair = L, dull = L;
      ${envPass ? '' : 'float sd = dot( d, sunDir ), g = smoothstep( .999985, .999991, sd );'}
      if ( mixv.x < 1. ) { float A = row( 5., az, v ) * ${S[5]}, T = row( 6., az, v ), s = mix( row( rows.x, az, v ) * rows.z, row( rows.y, az, v ) * rows.w, mixv.y ); T = mix( 1., T, low ); vec3 cl = s * mix( sTint, hTint, smoothstep( .1, .5, T ) ) + A * aTint;
        ${envPass ? '' : 'fair += disc * g + night.w * star( d ) * smoothstep( .05, .4, d.y );'} fair = fair * T + cl * low; }
      if ( mixv.x > 0. ) { float A = row( 7., az, v ) * ${S[7]}, T = row( 8., az, v ); float lump = mix( ${(.355).toFixed(3)}, A + T * .16, mixv.z ); ${envPass ? '' : 'lump = max( .12, .355 + ( lump - .355 ) * 1.8 );'} vec3 deck = oTint * lump * ( ${envPass ? '.72 + .5' : '.62 + .7'} * up ) / .355; dull = mix( L, deck, low ); }
      L = mix( fair, dull, mixv.x ); L *= 1. - fxSun.w * smoothstep( .004, - .02, d.y );
      ${envPass ? 'L = mix( ground, L, smoothstep( -.02, .02, d.y ) ); L = mix( L, vec3( dot( L, vec3( .2126, .7152, .0722 ) ) ) * vec3( 1.06, 1., .90 ), envMix );' : ''}
      gl_FragColor = vec4( L, 20000. );
      ${envPass ? '' : '#include <tonemapping_fragment>\n#include <colorspace_fragment>\n'}
    }`;
  const vert = 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1. ); gl_Position = p.xyww; }';
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: vert, fragmentShader: frag(false), side: THREE.BackSide, depthWrite: false, fog: false });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), mat); dome.frustumCulled = false; dome.renderOrder = 900; dome.name = 'sky'; dome.matrixAutoUpdate = false; dome.raycast = () => {}; dome.castShadow = false;
  dome.geometry.userData.shared = true; ctx.scene.add(dome);
  /* reflections and ambient: the same sky drawn to a small equirectangular target, then prefiltered into a cube that is reused */
  const pm = new THREE.PMREMGenerator(ctx.renderer), eq = new THREE.WebGLRenderTarget(1024, 512, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }); eq.texture.mapping = THREE.EquirectangularReflectionMapping; eq.texture.wrapS = THREE.RepeatWrapping;
  const eqMat = new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 q; void main() { q = position.xy; gl_Position = vec4( position.xy, 0., 1. ); }',
    fragmentShader: frag(true).replace('varying vec3 vD;', 'varying vec2 q;').replace('normalize( vD )', 'vec3( cos( q.y * 1.57079633 ) * cos( q.x * 3.14159265 ), sin( q.y * 1.57079633 ), cos( q.y * 1.57079633 ) * sin( q.x * 3.14159265 ) )') });
  const tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), eqMat); tri.frustumCulled = false; const cam = new THREE.Camera();
  let env = null; const now = { lumE: 1 }, st = { el: 0, az: 0, sun: [0, 0, 0], sky: [0, 0, 0], Eh: 0, wb: [1, 1, 1], unit: 1 };
  const row = new Float32Array(rowLen);
  function update(hour, w) {                                                                                             // w: blended weather values
    const p = sunAt(hour), deg = p.el * 180 / Math.PI; let e = 0; while (e < meta.nel - 2 && tab[(e + 1) * rowLen] < deg) e++;
    const a = tab[e * rowLen], b = tab[(e + 1) * rowLen], t = clamp((deg - a) / (b - a), 0, 1), dayl = deg < -18 ? 0 : 1; for (let i = 1; i < rowLen; i++) row[i] = 2 ** lerp(tab[e * rowLen + i], tab[(e + 1) * rowLen + i], t) * dayl;
    const tw = clamp((1.5 - deg) / 6, 0, 1), cool = tw * tw * (3 - 2 * tw), TW = [-.52, -.03, .13];                       // the table is short of ozone blue once the sun is down
    for (let c = 0; c < 3; c++) { row[10 + c] *= 1 + TW[c] * cool; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) row[13 + (j * N + i) * 3 + c] *= 1 + TW[c] * cool * (.25 + .75 * Math.min(1, j / 14 + i / 40)); }
    const sunR = [row[1], row[2], row[3]], skyE = [row[10], row[11], row[12]], sh = Math.max(0, Math.sin(p.el));
    /* city glow keeps a floor under the night sky, warm near the horizon */
    const glow = 1.5 / LUX * (1 + w.ov * .35), clearE = [0, 1, 2].map(i => sunR[i] * sh + skyE[i]), ovE = clearE.map((c, i) => (lum(clearE) * .8 + c * .2) * [.97, 1, 1.05][i] * .26 * w.dark);
    const sunK = Math.pow(1 - w.ov, 2.2), E = [0, 1, 2].map(i => lerp(sunR[i] * sh * sunK + skyE[i], ovE[i], w.ov) + glow * Math.PI * .3 * [1, .9, .82][i]);
    /* what the eye settles to: half the horizontal light, half what falls on upright things, plus lamps after dark */
    const night = 1 - clamp((Math.log10(lum(E) * LUX) - .9) / 2.5, 0, 1), street = 5 * night, Em = (.5 * lum(E) + .5 * (lum(sunR) * sunK * .4 + lerp(lum(skyE), lum(ovE), w.ov) * .5)) * LUX + street;
    const target = Math.pow(Em / 14000, .24), unit = target * Math.PI / Em;                                              // scene radiance per cd/m2; white paper reads `target`
    const mean = [0, 1, 2].map(i => E[i] + sunR[i] * sunK * .4), ml = lum(mean), wbk = .42 * (1 - night) + .1 * night, wb = mean.map(c => Math.pow(ml / Math.max(c, 1e-9), wbk)), k = LUX * unit;   // unit irradiance of the table is LUX
    const g = i => k * wb[i]; const dir = u.sunDir.value.set(Math.cos(p.el) * Math.sin(p.az), Math.sin(p.el), -Math.cos(p.el) * Math.cos(p.az)); const hl = Math.hypot(dir.x, dir.z) || 1; U.fxSun.value.set(dir.x / hl, dir.z / hl, 1, .88 * night * night * (1 - w.hide));
    const deckL = ovE.map((c, i) => (c / Math.PI + glow * [1.2, 1.04, .94][i]) * g(i));
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const s = 13 + (j * N + i) * 3, o = (j * N + i) * 4, el = j / (N - 1), haz = Math.exp(-el * el * 90 / 9), near = w.ov;
      for (let c = 0; c < 3; c++) { const g0 = (row[s + c] + glow * [.92, .85, .84][c] * (.35 + 1. * haz)) * g(c) * (1 + haz * [.03, -.035, .02][c]), f = deckL[c] * (.80 + .35 * el * (1 - w.hide)); atmData[o + c] = THREE.DataUtils.toHalfFloat(Math.min(60, lerp(g0, f, near))); } atmData[o + 3] = 15360; }
    atm.needsUpdate = true;
    const hh = NOON + Math.abs(hour - NOON), hs = meta.hours; let q = 0; while (q < 3 && hs[q + 1] < hh) q++;
    u.rows.value.set(q, q + 1, meta.scale[q], meta.scale[q + 1]); u.mixv.value.set(w.ov, clamp((hh - hs[q]) / (hs[q + 1] - hs[q]), 0, 1), 1 - w.hide); u.flip.value = hour < NOON ? -1 : 1;
    const zen = [0, 1, 2].map(i => row[13 + ((N - 1) * N + 8) * 3 + i] * .6 + skyE[i] / Math.PI * .5 + sunR[i] * sh * .15 / Math.PI + glow * [.56, .5, .46][i]);
    u.sTint.value.set(row[4] * g(0), row[5] * g(1), row[6] * g(2)); u.hTint.value.set(row[7] * g(0), row[8] * g(1), row[9] * g(2)); u.aTint.value.set(zen[0] * g(0) * 1.25, zen[1] * g(1) * 1.25, zen[2] * g(2) * 1.25);
    u.oTint.value.fromArray(deckL); u.disc.value.set(sunR[0] * g(0), sunR[1] * g(1), sunR[2] * g(2)).multiplyScalar(deg > -1 ? 2200 : 0); u.night.value.set(0, 0, 0, .012 * night * (1 - w.ov) * (deg < -9 ? 1 : 0));
    u.envMix.value = lerp(.62, .25, cool) * (1 - w.ov * .6);
    u.ground.value.set(E[0] * g(0) * .13 / Math.PI, E[1] * g(1) * .125 / Math.PI, E[2] * g(2) * .115 / Math.PI);
    st.el = deg; st.az = p.az; for (let i = 0; i < 3; i++) { st.sun[i] = sunR[i] * g(i) * sunK; st.sky[i] = E[i] * g(i); st.wb[i] = wb[i]; } st.Eh = lum(E) * LUX; st.unit = unit; st.night = night; st.target = target; st.dir = dir; st.lumSky = lerp(lum(skyE), lum(ovE), w.ov) * k; return st;
  }
  function bakeEnv() {
    const r = ctx.renderer, rt = r.getRenderTarget(), ac = r.autoClear, sm = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.autoClear = false; r.setRenderTarget(eq); r.render(tri, cam); r.setRenderTarget(rt);
    env = pm.fromEquirectangular(eq.texture, env); r.setRenderTarget(rt); r.autoClear = ac; r.shadowMap.autoUpdate = sm; ctx.scene.environment = env.texture; now.lumE = st.lumSky || 1e-6; now.el = st.el;
  }
  return { update, bakeEnv, state: st, baked: now, dome, maps, get env() { return env; }, eq };
}

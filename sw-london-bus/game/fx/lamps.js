/* Night light without real lights: a top-down map of street lamps, vehicle headlamps and shop spill around the bus, drawn each frame with two or three
   instanced quads batches and sampled by every material (see chunks.js). Values are lux / 20 on level ground. */
import * as THREE from 'three';
import { U } from './chunks.js';
const SIZE = 288, RES = 448, MAX = 420;
export function createLamps(ctx) {
  const rt = new THREE.WebGLRenderTarget(RES, RES, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }); U.fxLamp.value = rt.texture; U.fxLampAt.value.set(0, 0, 1 / SIZE, 0);
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-SIZE / 2, SIZE / 2, SIZE / 2, -SIZE / 2, -1, 1); cam.matrixAutoUpdate = false;
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const A = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); A.setUsage(THREE.DynamicDrawUsage); B.setUsage(THREE.DynamicDrawUsage); g.setAttribute('a', A); g.setAttribute('b', B);
  /* a: x, z, reach, E. b: warmth, kind (0 lamp, 1 beam, 2 window), heading cos, sin */
  const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, uniforms: { at: U.fxLampAt },
    vertexShader: `attribute vec4 a, b; varying vec2 p; varying vec4 vb; varying vec2 ve; uniform vec4 at; void main() { p = position.xy * a.z; if ( b.y > .5 ) p.x += a.z * .92; vb = b; ve = vec2( a.w, a.z ); vec2 w = a.xy + vec2( p.x * b.z + p.y * b.w, - p.x * b.w + p.y * b.z ); gl_Position = vec4( ( w - at.xy ) * at.z * 2., 0., 1. ); }`,
    fragmentShader: `precision highp float; varying vec2 p; varying vec4 vb; varying vec2 ve; void main() { float r = length( p ), E, edge = 1. - smoothstep( .75, 1., r / ve.y ); vec2 d; float hd;
      if ( vb.y < .5 ) { float H = ve.y * .263; float c = H / sqrt( r * r + H * H ); E = c * c * c * c * ( 1. + 1.1 * smoothstep( .2, 1.1, r / ( H * 1.3 ) ) * c ) * edge; d = - p / sqrt( r * r + H * H ); }
      else if ( vb.y < 1.5 ) { float x = max( p.x, .05 ), q = p.y / ( .75 + x * .24 ), n = smoothstep( .3, 4.5, x ) / ( 1. + x * x * .012 ); E = exp( - q * q * 1.3 ) * n * ( 1. - smoothstep( ve.y * 1.2, ve.y * 1.9, x ) ) * step( 0., p.x ); d = - normalize( vec2( x, p.y ) + 1e-4 ) * .93; }
      else { float x = p.x, q = p.y / ( ve.y * .5 + max( x, 0. ) * .55 ); E = exp( - q * q * 1.6 ) * smoothstep( -.5, .3, x ) / ( 1. + x * x * .16 ) * ( 1. - smoothstep( ve.y * .9, ve.y * 1.8, x ) ); d = vec2( -1., 0. ) * .8; }
      E *= ve.x; vec2 w = vec2( d.x * vb.z + d.y * vb.w, - d.x * vb.w + d.y * vb.z ); gl_FragColor = vec4( E, E * vb.x, E * w ); }` });
  const quads = new THREE.Mesh(g, mat); quads.frustumCulled = false; scene.add(quads);
  const sets = new Map(); let cellSig = '', dirty = false, furn = [], cars = [];
  /* rows: {x, y, reach, E (lux below), warm 0..1, kind 'lamp' | 'beam' | 'window', h (heading, for beam and window: the way the light goes)} in world metres */
  const setLights = (key, rows) => rows && rows.length ? sets.set(key, rows) : sets.delete(key);
  const cellLamps = new Map(), WARM = { led: .7, old: 1, heritage: .72 };
  function gather(bx, by) {                                                                                              // net.furniture may answer at once or later
    const N = ctx.mods.net; if (!N || !N.furniture) return; const cx = Math.floor(bx / 250), cy = Math.floor(by / 250), sig = cx + '_' + cy; if (sig !== cellSig) { cellSig = sig; dirty = true; for (const k of cellLamps.keys()) { const [a, b] = k.split('_').map(Number); if (Math.abs(a - cx) > 2 || Math.abs(b - cy) > 2) cellLamps.delete(k); } }
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const k = (cx + i) + '_' + (cy + j); if (cellLamps.has(k)) continue; cellLamps.set(k, []);
      Promise.resolve().then(() => N.furniture(cx + i, cy + j)).then(list => { const out = []; for (const f of list || []) if (/^lamp|streetlight/i.test(f.kind)) { const arm = f.arm > 0 ? +f.arm : f.style === 'heritage' ? 0 : 1.2, H = f.height || 8, h = f.h || 0, w = f.warm ?? WARM[f.style] ?? .45; out.push({ x: f.x + Math.cos(h) * arm, y: f.y + Math.sin(h) * arm, reach: H * 3.8, E: f.lux ?? (f.style === 'heritage' ? 27 : 38), warm: w, kind: 'lamp', h: 0 }); } if (list && list.length) { cellLamps.set(k, out); dirty = true; } else setTimeout(() => cellLamps.delete(k), 700); })   // nothing yet can mean the road data is still loading: ask again
      .catch(() => { setTimeout(() => cellLamps.delete(k), 4000); }); }
    if (dirty) { dirty = false; furn = [...cellLamps.values()].flat(); }
  }
  let n = 0; const put = r => { if (n >= MAX) return; const o = n * 4, h = r.h || 0; A.array[o] = r.x; A.array[o + 1] = -r.y; A.array[o + 2] = r.reach; A.array[o + 3] = r.E / 20; B.array[o] = r.warm ?? .6; B.array[o + 1] = r.kind === 'beam' ? 1 : r.kind === 'window' ? 2 : 0; B.array[o + 2] = Math.cos(h); B.array[o + 3] = Math.sin(h); n++; };
  const tmp = { kind: 'beam', warm: .3 };
  function update(gain, unit) {                                                                                          // gain 0..1: how far the lamps are switched on
    const b = ctx.state.bus, at = U.fxLampAt.value; if (gain <= .001) { at.w = 0; return; }
    const tx = SIZE / RES, cx = Math.round((b.x + Math.cos(b.h) * 60) / tx) * tx, cy = Math.round((b.y + Math.sin(b.h) * 60) / tx) * tx; at.set(cx, -cy, 1 / SIZE, gain * unit * 20);
    gather(b.x, b.y); n = 0; for (const r of furn) if (Math.abs(r.x - cx) < 165 && Math.abs(r.y - cy) < 165) put(r);
    for (const rows of sets.values()) for (const r of rows) if (Math.abs(r.x - cx) < 160 && Math.abs(r.y - cy) < 160) put(r);
    const T = ctx.mods.traffic; if (T && T.obstaclesNear) { try { cars = T.obstaclesNear(cx, cy, 130) || []; } catch { cars = []; } for (const c of cars) if ((c.v > .3 || c.lights) && (c.len || 0) > 2.5 && !c.parked) { const k = (c.len || 4) * .48; tmp.x = c.x + Math.cos(c.h) * k; tmp.y = c.y + Math.sin(c.h) * k; tmp.h = c.h; tmp.reach = 15; tmp.E = 14; tmp.warm = (Math.abs(Math.round((c.len || 4) * 37)) % 3) ? .12 : .7; put(tmp); } }
    A.needsUpdate = B.needsUpdate = true; g.instanceCount = n;
    const r = ctx.renderer, old = r.getRenderTarget(), ac = r.autoClear, cc = r.getClearColor(col), ca = r.getClearAlpha(), sm = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.autoClear = false; r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(true, false, false); r.render(scene, cam); r.setRenderTarget(old); r.setClearColor(cc, ca); r.autoClear = ac; r.shadowMap.autoUpdate = sm;
  }
  const col = new THREE.Color();
  const prepare = () => { const r = ctx.renderer, old = r.getRenderTarget(); r.setRenderTarget(rt); r.compile(scene, cam); r.setRenderTarget(old); };      // in daylight nothing is drawn, so the shader would otherwise be built at dusk
  return { update, prepare, setLights, rt, get count() { return n; } };
}

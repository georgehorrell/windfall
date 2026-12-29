/* Render sheet for the vehicles: node tools/shot.mjs out.png "k=hatch&v=34,rear,side,front" --dir . --page tools/cars_view.html
   k kinds (comma list or all), v views, night=1, lod=0..3, paint=hex, bin=path */
import * as THREE from 'three';
import { INST, loadModels, Fleet, pickPaint, PAINTS } from '../game/actors/cars.js';
import { tex } from '../game/core/assets.js';
const q = new URLSearchParams(location.search), night = q.get('night') === '1', W = innerWidth, H = innerHeight;
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(W, H); document.body.append(r.domElement); r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = night ? 1.1 : 1.05; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
const S = new THREE.Scene(), env = new THREE.Scene();
const sun = new THREE.Vector3(-.55, .30, .62).normalize();
env.add(new THREE.Mesh(new THREE.SphereGeometry(100, 48, 32), new THREE.ShaderMaterial({ side: 2, uniforms: { s: { value: sun }, n: { value: night ? 1 : 0 } }, vertexShader: 'varying vec3 v; void main(){ v=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec3 v; uniform vec3 s; uniform float n; float h(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);} float no(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
  void main(){ vec3 d=normalize(v); float e=max(d.y,0.); vec3 c=mix(vec3(1.05,.95,.82),vec3(.22,.38,.70),pow(e,.45)); float k=no(d*vec3(3,9,3))*.6+no(d*vec3(8,22,8))*.4; c=mix(c,vec3(1.15,1.1,1.05),smoothstep(.45,.75,k)*.7); float a=max(dot(d,s),0.); c+=vec3(1.,.8,.5)*(pow(a,30.)*1.2+pow(a,900.)*14.); if(d.y<0.) c=vec3(.16,.155,.15); c=mix(c,vec3(.010,.013,.022)+vec3(.05,.03,.012)*exp(-e*5.),n); gl_FragColor=vec4(c,1.); }` })));
const pm = new THREE.PMREMGenerator(r); S.environment = pm.fromScene(env, 0, .1, 200).texture; S.background = new THREE.Color(night ? 0x0b0d11 : 0xa9b4bd);
const L = new THREE.DirectionalLight(0xffdfb0, night ? 0 : 3.4); L.position.copy(sun).multiplyScalar(30); L.castShadow = true; L.shadow.mapSize.set(2048, 2048); Object.assign(L.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, far: 80 }); L.shadow.normalBias = .03; S.add(L, L.target);
if (night) { const p = new THREE.PointLight(0xffd9a8, 60, 40); p.position.set(3, 6, 4); S.add(p); }
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5b5a58, roughness: .9 })); ground.receiveShadow = true; S.add(ground);
const base = q.get('bin') || '/game/assets/cars/cars.bin.gz', ms = await loadModels(base), F = new Fleet({ quality: { tier: 1 } }, ms, await tex('/game/assets/cars/plates.webp', { repeat: false, aniso: 8 }), 64); S.add(F.group); F.U.uHub.value = .78;
let ks = q.get('k') === 'all' || !q.get('k') ? ms.map(m => m.name) : q.get('k').split(','), vs = (q.get('v') || '34,rear').split(','), cols = +(q.get('cols') || Math.ceil(Math.sqrt(ks.length * vs.length * .8))), rows = Math.ceil(ks.length * vs.length / cols), w = W / cols, h = H / rows; r.setScissorTest(true); r.autoClear = false; r.clear();
const M4 = new THREE.Matrix4(), lod = +(q.get('lod') || 0), pc = q.get('paint'), P = PAINTS; let n = 0;
for (const k of ks) for (const v of vs) {
  const i = ms.findIndex(m => m.name === k), m = ms[i], p = P[(n * 5 + 2) % P.length], id = F.alloc(i, pc ? parseInt(pc, 16) : p[1], pc ? +(q.get('met') || 0) : p[2], n * 7 + 3, +(q.get('dirt') || .35)); F.setMatrix(id, M4.identity()); F.setLod(id, lod); const o = id * INST * 4;
  F.inst[o + 1] = v === '34' ? .35 : 0; F.inst[o + 4] = 3; F.inst[o + 5] = night ? 14 : 0; F.inst[o + 6] = night ? 1.6 : 0; F.inst[o + 7] = night ? 5 : 0; F.inst[o + 8] = night ? 5 : 0; F.inst[o + 11] = 1; F.inst[o + 14] = night ? 2 : 0; F.flush();
  F.blob.count = 1; F.blob.setMatrixAt(0, M4.makeScale(m.len + .5, 1, m.wid + .6)); F.blob.instanceMatrix.needsUpdate = true; M4.identity();
  const c = new THREE.PerspectiveCamera(v === 'eye' ? 50 : 24, w / h, .1, 200), D = m.len * 1.05 / Math.tan(12 * Math.PI / 180) / Math.min(1.9, w / h) * .62 + 1, y = m.ht * .48;
  const a = { 34: [35, 9], rear: [148, 9], side: [90, 3], front: [2, 4], back: [179, 4], top: [60, 40], off: [-40, 10], close: [40, 6] }[v] || v.split('_').map(Number), t = a[0] * Math.PI / 180, e = a[1] * Math.PI / 180; const DD = v === 'close' ? D * .45 : D;
  c.position.set(Math.cos(t) * Math.cos(e) * DD, y + Math.sin(e) * DD, -Math.sin(t) * Math.cos(e) * DD); c.lookAt(v === 'close' ? m.len * .3 : 0, y, v === 'close' ? -.5 : 0); if (v === 'eye') { c.position.set(m.len / 2 + 2, 1.7, -m.wid / 2 - 1.6); c.lookAt(0, .7, 0); }
  const x0 = (n % cols) * w, y0 = H - (Math.floor(n / cols) + 1) * h; r.setViewport(x0, y0, w, h); r.setScissor(x0, y0, w, h); r.render(S, c); F.release(id); n++;
}
document.title = 'SHOT READY';

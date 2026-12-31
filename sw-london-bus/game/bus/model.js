/* The bus: loads the baked parts and animates them from ctx.state.bus. Geometry comes from tools/bus_model.py, dimensions and anchors from tools/bus_spec.py (assets/bus/bus.json).
   API: root (road plane, carries the wheels; the drive module places it), body (springs, carries everything else), anchors, dims, mirrors {L, R, saloon} (plane, normal towards the driver, uv 0..1 with v up),
   windscreen (mesh in plain bus coordinates, uv 0..1 across the glass), setView(view), setBlind(route, dest), dash {canvas, texture}, lamps (intensity per lamp).
   setView: 'cab' | 'chase' | 'road' | 'seat' (a passenger's seat, see anchors.seatCam) | 'mirror' (outside seen from a wing mirror) | 'saloon' (from the saloon mirror) */
import * as THREE from 'three';
import { gltf, tex } from '../core/assets.js';
import { clamp, damp } from '../core/geo.js';
import { makeMaterials } from './model_mat.js';
import { makeDisplays } from './model_dash.js';
const A = 'assets/bus/', V3 = THREE.Vector3, M4 = THREE.Matrix4;
const LAMP = { head: 0, drl: 1, indL: 2, indR: 3, tail: 4, brake: 5, rev: 6, side: 7, low: 8, cab: 10, stop: 11, bell: 12, btnF: 13, btnC: 14, warn: 15 };
const json = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };

/* undo mesh quantisation so parts can be merged or batched */
function plain(mesh, keepUv = false) {
  mesh.updateWorldMatrix(true, false); const g = new THREE.BufferGeometry(), s = mesh.geometry;
  for (const [k, n] of [['position', 3], ['normal', 3], ['color', 4], ...(keepUv ? [['uv', 2]] : [])]) {
    const a = s.attributes[k], f = k === 'color' ? new Uint8Array(s.attributes.position.count * 4) : new Float32Array(s.attributes.position.count * n);
    if (a) for (let i = 0; i < a.count; i++) for (let j = 0; j < n; j++) f[i * n + j] = k === 'color' ? Math.round(a.getComponent(i, j) * 255) : a.getComponent(i, j);
    g.setAttribute(k, new THREE.BufferAttribute(f, n, k === 'color'));
  }
  g.setIndex(new THREE.BufferAttribute(Uint32Array.from(s.index.array), 1)); g.applyMatrix4(mesh.matrixWorld); return g;
}
/* the parts of a mesh that lie wholly inside a box of the bus, moved: the driver's seat is baked at the back of its rails */
function slide(mesh, lo, hi, dx) {
  const g = mesh.geometry, A = g.attributes.position, n = A.count, I = g.index.array, up = new Int32Array(n).map((_, i) => i), v = new V3(), inv = mesh.matrix.clone().invert(), at = new Map(), P = new Float32Array(3 * n); const top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(A, i).applyMatrix4(mesh.matrix).toArray(P, 3 * i); const k = Math.round(P[3 * i] * 2e3) + ',' + Math.round(P[3 * i + 1] * 2e3) + ',' + Math.round(P[3 * i + 2] * 2e3), o = at.get(k); if (o === undefined) at.set(k, i); else up[top(i)] = top(o); }
  for (let k = 0; k < I.length; k += 3) { const a = top(I[k]); up[top(I[k + 1])] = a; up[top(I[k + 2])] = a; } const out = new Uint8Array(n); for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) if (P[3 * i + j] < lo[j] || P[3 * i + j] > hi[j]) out[top(i)] = 1;
  const B = new THREE.BufferAttribute(new Float32Array(3 * n), 3); let moved = 0; for (let i = 0; i < n; i++) { const on = !out[top(i)]; moved += on; v.fromArray(P, 3 * i); if (on) v.x += dx; v.applyMatrix4(inv); B.setXYZ(i, v.x, v.y, v.z); } mesh.geometry = g.clone().setAttribute('position', B); return moved;
}
function flipped(g) { const q = g.clone().scale(-1, 1, 1), i = q.index.array; for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t; } return q; }
class Batch {                                                        // many rigid moving parts, one draw
  constructor(parts, material, name) { this.parts = parts; let v = 0, i = 0; const G = new Map(); for (const p of parts) if (!G.has(p.g)) { G.set(p.g, -1); v += p.g.attributes.position.count; i += p.g.index.count; }
    const m = this.mesh = new THREE.BatchedMesh(parts.length, v, i, material); m.name = name; m.sortObjects = false; m.perObjectFrustumCulled = false; m.frustumCulled = false;
    for (const g of G.keys()) G.set(g, m.addGeometry(g)); for (const p of parts) p.id = m.addInstance(G.get(p.g)); }
  set(k, mat) { const p = this.parts.find(p => p.k === k); if (p) this.mesh.setMatrixAt(p.id, mat); }
  show(k, on) { for (const p of this.parts) if (p.k.startsWith(k)) this.mesh.setVisibleAt(p.id, on); }
}

export async function create(ctx) {
  const maybe = p => p.catch(() => null);
  const [spec, ex, G, GM, GI, GC] = await Promise.all([json(A + 'bus.json'), json(A + 'bus_ext.json'), gltf(A + 'bus_ext.glb'), gltf(A + 'bus_mov.glb'), maybe(gltf(A + 'bus_int.glb')), maybe(gltf(A + 'bus_cab.glb'))]);
  const D = spec.dims, AN = spec.anchors, root = new THREE.Group(); root.name = 'bus'; root.rotation.order = 'YXZ'; ctx.scene.add(root); const body = new THREE.Group(); body.name = 'busBody'; root.add(body);
  const M = await makeMaterials(ctx), disp = makeDisplays(ctx, M), lampU = M.lampU, find = (g, n) => g && g.scene.getObjectByName(n);
  const put = (g, n, mat, o = {}) => { const m = find(g, n); if (!m) return null; m.updateWorldMatrix(true, false); const q = new THREE.Mesh(m.geometry, mat); q.name = n; q.applyMatrix4(m.matrixWorld); q.castShadow = !!o.cast; q.receiveShadow = o.recv !== false; if (o.order) q.renderOrder = o.order; body.add(q); return q; };
  const sets = { ext: [], cab: [], low: [], glass: [], mir: [], shell: [], roof: [], dash: [] }, put2 = (set, ...a) => { const m = put(...a); if (m) sets[set].push(m); return m; };

  // ---- outside
  put2('ext', G, 'paint', M.paint); put2('ext', G, 'trim', M.uber); put2('ext', G, 'lamps', M.lamp, { recv: false });
  put2('mir', G, 'mirh', M.uber); put2('shell', G, 'mirs', M.uber); put2('ext', G, 'decals', M.decal, { recv: true, order: 1 });
  const dm = disp.build(spec, ex, GC); put2('ext', G, 'led', disp.ledMat, { recv: false });
  put2('ext', G, 'glass', M.glass, { recv: false, order: 6 }); const windscreen = new THREE.Mesh(plain(find(G, 'windscreen'), true), M.screen); windscreen.name = 'windscreen'; windscreen.renderOrder = 7; body.add(windscreen); sets.glass.push(windscreen);
  const cm = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }), caster = put(G, 'caster', cm, { cast: true, recv: false }); if (caster) caster.renderOrder = -1;
  // ---- moving parts
  const g = n => plain(find(GM, n)), wF = g('wheelF'), wR = g('wheelR'), lf = g('leaf'), lfG = g('leafGlass'), lc = g('leafC'), lcG = g('leafCGlass'), wp = g('wiper');
  const wheels = new Batch([{ k: 'w0', g: wF }, { k: 'w1', g: wF }, { k: 'w2', g: wR }, { k: 'w3', g: wR }], M.uber, 'wheels'), leaves = [];
  // each leaf: jamb x, opening middle, side (+1 = the leaf nearer the front)
  for (const [d, [a, b], gg, gl] of [[0, [3.48, 4.66], lf, lfG], [1, [-.92, .36], lc, lcG]]) for (const sd of [1, -1]) leaves.push({ d, sd, jamb: sd > 0 ? b : a, w: (b - a) / 2, g: sd > 0 ? gg : flipped(gg), gl: sd > 0 ? gl : flipped(gl) });
  const steerG = GC && find(GC, 'steer') ? plain(find(GC, 'steer')) : null, pedG = GC && find(GC, 'pedal') ? plain(find(GC, 'pedal')) : null;
  const birdG = GC && find(GC, 'bird') ? plain(find(GC, 'bird')) : null, nod = { x: 0, z: 0, vx: 0, vz: 0 };
  const mov = new Batch([...leaves.map((l, i) => ({ k: 'l' + i, g: l.g })), { k: 'p0', g: wp }, { k: 'p1', g: wp }, ...(steerG ? [{ k: 's', g: steerG }] : []), ...(pedG ? [{ k: 'q0', g: pedG }, { k: 'q1', g: pedG }] : []), ...(birdG ? [{ k: 'b', g: birdG }] : [])], M.uber, 'movers');
  const movG = new Batch(leaves.map((l, i) => ({ k: 'l' + i, g: l.gl })), M.glass, 'doorGlass'); movG.mesh.renderOrder = 6; wheels.mesh.castShadow = true; wheels.mesh.receiveShadow = mov.mesh.receiveShadow = true;
  root.add(wheels.mesh); body.add(mov.mesh, movG.mesh); sets.ext.push(wheels.mesh);
  // ---- inside
  for (const [set, n, mat] of [['low', 'lower', M.inside], ['low', 'seatsL', M.cloth], ['low', 'lampsIn', M.lampIn]]) put2(set, GI, n, mat, { recv: true });
  put2('low', GI, 'notices', M.notice, { order: 1 });
  put2('low', GI, 'ledIn', disp.ledMat, { recv: false });
  for (const [n, mat] of [['cab', M.cab], ['cabdecal', M.cabDecal], ['cablamps', M.lampIn]]) put2('cab', GC, n, mat);
  put2('dash', GC, 'cabtex', M.cabTex); put2('roof', GC, 'cabroof', M.cabTex);
  { const d = AN.driver, f = d.floor; let k = 0; for (const n of ['cab', 'cabtex']) for (const m of body.children) if (m.name === n) k += slide(m, [d.x - .50, f - .01, d.z - .34], [d.x + .30, 2.12, d.z + .33], .22); if (!k) ctx.warn?.('bus', 'driver seat not found, left where it is'); body.userData.seatMoved = k; }
  if (disp.clusterMat) { put2('cab', GC, 'cluster', disp.clusterMat, { recv: false }); put2('cab', GC, 'etm', disp.etmMat, { recv: false }); }
  put2('cab', GC, 'cabglass', M.screen, { recv: false, order: 8 });
  for (const m of dm) { body.add(m.mesh); sets[m.set].push(m.mesh); }
  // ---- mirror glass
  const mirrors = {}, mm = new THREE.MeshStandardMaterial({ color: 0xaab4ba, metalness: 1, roughness: .04 });
  const quad = (w, h, r) => { const s = new THREE.Shape(), x = w / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y); const q = new THREE.ShapeGeometry(s, 5), p = q.attributes.position, u = q.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / w + .5, p.getY(i) / h + .5); return q; };
  for (const [k, e] of Object.entries({ ...ex.mirrors, ...(GC && find(GC, 'cab')?.userData.mirrors || {}) })) { const q = mirrors[k] = new THREE.Mesh(quad(e.w, e.h, .035), mm); q.name = 'mirror' + k; q.applyMatrix4(new M4().fromArray(e.m)); q.translateZ(.004); body.add(q); }
  if (!mirrors.saloon) { const q = mirrors.saloon = new THREE.Mesh(quad(.36, .16, .03), mm); q.position.set(...AN.mirrorSaloon); q.lookAt(...AN.eye); body.add(q); }

  let view = '';
  function setView(c) {
    if (c === 'upper') c = 'seat'; if (c === view) return; view = c; const cab = c === 'cab', seat = c === 'seat', near = cab || seat, out = c === 'chase' || c === 'road' || c === 'mirror', sal = c === 'saloon';
    const on = (k, v) => { for (const m of sets[k]) m.visible = v; };
    on('ext', out); on('cab', near); on('low', c !== 'mirror'); on('roof', near || sal || c === 'chase' || c === 'road'); on('dash', near || c === 'chase' || c === 'road'); on('shell', seat || c === 'chase' || c === 'road'); on('mir', near || c === 'chase' || c === 'road'); on('glass', !sal && c !== 'mirror'); movG.mesh.visible = true; mov.mesh.visible = c !== 'mirror';
    for (const k in mirrors) mirrors[k].visible = k === 'saloon' ? cab : cab || c === 'chase' || c === 'road'; M.setView(c);
  }
  // ---- motion
  const m = new M4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new V3(), one = new V3(1, 1, 1); let roll = 0, steer = 0, wipe = 0, wipeOn = 0, blink = 0, last = null, doorF = 0, revT = 0; const T = { r: new M4() }; const L = lampU.value; let br = 0, th = 0;
  const comp = (x, y, z, rx, ry, rz, o = 'YXZ') => m.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, o)), one);
  const DMAX = .82, ease = t => t * t * (3 - 2 * t);
  function leafAt(i, t) {                                            // glider: each leaf swings through a quarter turn and ends beside its jamb, inside
    const l = leaves[i], a = ease(t) * 1.50, s = l.sd, mx = l.jamb - s * l.w / 2, x = l.jamb - s * (Math.cos(a) * l.w / 2 + Math.sin(a) * .035), z = -1.262 + Math.sin(a) * l.w / 2 + .02 * ease(Math.min(1, t * 6)); void mx;
    comp(x, 0, z, 0, Math.PI - s * a, 0); mov.set('l' + i, m); movG.set('l' + i, m);
  }
  function update(dt, time) {
    const b = ctx.state.bus, env = ctx.state.env, drv = ctx.mods.drive; if (!drv || !drv.update) { root.position.set(b.x, b.z, -b.y); root.rotation.set(b.roll || 0, b.h, b.pitch || 0, 'YXZ'); }
    if (b.cam !== last) { last = b.cam; setView(b.cam); }
    const k = Math.min(1, dt); void k; roll = b.odo !== undefined ? -(b.odo / D.wheelRadius) % (Math.PI * 2) : roll - b.v * dt / D.wheelRadius; steer = damp(steer, b.steer || 0, 18, dt);
    for (let i = 0; i < 4; i++) {
      const f = i < 2 ? 1 : -1, sd = i & 1 ? 1 : -1, lk = f > 0 ? (b.lock ?? steer * DMAX) : 0; m.compose(p.set(f * D.wheelbase / 2, D.wheelRadius, sd * D.track / 2), q.setFromEuler(e.set(0, lk + (sd < 0 ? Math.PI : 0), 0, 'YXZ')), one);
      m.multiply(T.r.makeRotationZ(sd > 0 ? roll : -roll)); wheels.set('w' + i, m);
    }
    doorF = damp(doorF, b.doors || 0, 14, dt); for (let i = 0; i < 4; i++) leafAt(i, i < 2 ? doorF : (b.doorRear ?? doorF));
    if (steerG) { T.s ||= new M4().fromArray(find(GC, 'cab').userData.steer); T.r.makeRotationZ(steer * 9.2); m.multiplyMatrices(T.s, T.r); mov.set('s', m); }
    if (pedG) { th = damp(th, b.throttle || 0, 12, dt); br = damp(br, b.brake || 0, 12, dt); comp(4.52, .80, .80, 0, 0, .62 - th * .32); mov.set('q0', m); comp(4.52, .80, .52, 0, 0, .62 - br * .34); mov.set('q1', m); }
    if (birdG) { const h = Math.min(dt, .05), B = find(GC, 'cab').userData.bird, n = 2, ax = (b.lonG || 0) * 3.4 + (b.pitch || 0) * 2, az = (b.latG || 0) * 3.4; for (let i = 0; i < n; i++) { const d = h / n; nod.vx += ((ax - nod.x) * 190 - nod.vx * 2.6) * d; nod.x += nod.vx * d; nod.vz += ((az - nod.z) * 170 - nod.vz * 2.6) * d; nod.z += nod.vz * d; } comp(B[0], B[1], B[2], clamp(-nod.z, -.7, .7), .25, clamp(-nod.x, -.7, .7), 'XYZ'); mov.set('b', m); }
    // wipers: parked flat towards the nearside, 110 degrees of sweep; drive owns the phase so the cleared arcs match
    const w = b.wipers || 0; if (b.wipe !== undefined) wipe = b.wipe; else if (w || wipe > .001) { wipeOn = (wipeOn + dt / (w === 2 ? 1.25 : 3.1)) % 1; wipe = wipeOn < .5 ? wipeOn * 2 : 2 - wipeOn * 2; if (!w && wipe < .03) wipe = wipeOn = 0; }
    for (let i = 0; i < 2; i++) { m.multiplyMatrices((T.wf ||= wiperFrames())[i], T.r.makeRotationZ(-1.535 + wipe * 1.92)); mov.set('p' + i, m); }
    // lamps
    blink = b.ind ? blink + dt : 0; const fl = b.ind && (blink * 1.45) % 1 < .52 ? 1 : 0, night = env.night || 0, braking = b.braking ?? (b.brake > .05), sh = ctx.state.shift, set = (n, v, r = 30) => { L[LAMP[n]] = damp(L[LAMP[n]], v, r, dt); };
    const hl = b.headlights ? 1 : 0; revT = b.reversing || b.gear === 'R' || b.v < -.05 ? 1 : 0; set('head', hl * 26); set('drl', hl && night > .4 ? 5 : 9); set('indL', b.ind > 0 && fl ? 16 : 0, 40); set('indR', b.ind && b.ind !== 1 && fl ? 16 : 0, 40); set('tail', hl * 3.2); set('brake', braking || b.handbrake && b.v < .1 && b.brake > .02 ? 16 : hl * 1.2); set('rev', revT * 10); set('side', hl * 2);
    const dark = clamp(Math.max(night, (env.weather === 'fog' || env.weather === 'rain' ? .35 : 0)), 0, 1); set('low', 2.6 + 2.4 * dark, 3); set('cab', view === 'cab' ? (b.doors > .1 ? 1.5 * dark : 0) : dark * .4, 4); set('stop', sh && sh.bell ? 7 : 0, 25); set('bell', .8 + dark); set('btnF', b.doors > .5 ? 4 : .5); set('btnC', b.doors > .5 ? 4 : .5); set('warn', b.handbrake ? 5 : 0);
    M.update(dt, dark, doorF); disp.update(dt, time, view);
  }
  function wiperFrames() { return AN.wipers.map((w, i) => { const f = ex.wipers && ex.wipers[i]; return f ? new M4().fromArray(f) : new M4().compose(new V3(...w), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)), one); }); }
  setView('chase');
  const api = { root, body, anchors: AN, dims: D, mirrors, windscreen, dash: disp.dash, setBlind: disp.setBlind, setView, get view() { return view; }, lamps: L, LAMP, parts: sets, materials: M, update };
  const blindFor = r => { const R = ctx.data?.routes?.[r]; if (R) disp.setBlind(R.route, R.to || ''); };
  ctx.on?.('bus:placed', e => blindFor(e.route)); ctx.on?.('shift:start', e => blindFor(e && e.shift ? e.shift.route : ctx.state.shift?.route)); return api;
}

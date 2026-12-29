/* Wrists of every arm pose: node tools/hands_test.mjs [--v] [pose ...]
   Poses every figure (small to tall) with every entry of ARMS on both sides over a spread of targets and moments, and works out from the bones alone what the wrist is asked to do:
   flex (bend towards or away from the palm), tilt (sideways, + towards the thumb), roll (of the forearm from thumb-up, + palm up) and, where the hand has to touch something, how far it misses.
   Also changes from pose to pose and looks for jumps. Fails (exit 1) on anything beyond LIM. */
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import * as THREE from 'three';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../game'), D = 180 / Math.PI, LIM = { flex: 35, thumb: 15, little: 25, roll: 80, miss: .010, deep: .008, step: 14 };
globalThis.fetch = async u => { const f = path.join(ROOT, u); return fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response(null, { status: 404 }); }; globalThis.self = globalThis;
THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture(); 
const { Rig, ARM } = await import('../game/actors/people_rig.js'), { ARMS, pose, propMatrix } = await import('../game/actors/people_pose.js');
const args = process.argv.slice(2), verbose = args.includes('--v'), only = args.filter(a => ARMS[a]), t0 = Date.now();
const rig = await new Rig({ scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), mods: {}, state: { bus: {} } }).load(), V = () => new THREE.Vector3(), S = V(), E = V(), W = V(), u = V(), k = V(), n = V(), p0 = V(), t0_ = V(), d = V(), p = V(), a = V(), d0 = V(), q = new THREE.Quaternion(), m = new THREE.Matrix4();
/* independent of the solver: rest axes of the hand turned by the hand bone, against the line elbow to wrist and the plane of the elbow */
function measure(f, s) {
  const i = 3 * (ARM[s] + 1), o = f.v.limb[0][s], g = 4 * (ARM[s] + 3); S.fromArray(f.P, i); E.fromArray(f.P, i + 3); W.fromArray(f.P, i + 6); u.copy(E).sub(S).normalize(); k.copy(W).sub(E).normalize(); q.fromArray(f.G, g); d.copy(o.f).applyQuaternion(q); p.copy(o.p).applyQuaternion(q); n.crossVectors(u, k); const bent = n.length(); n.normalize();
  p0.copy(n).multiplyScalar(s ? -1 : 1); if (s) t0_.crossVectors(k, p0); else t0_.crossVectors(p0, k); const flex = Math.asin(Math.max(-1, Math.min(1, -p.dot(k)))), pr = p.clone().addScaledVector(k, Math.sin(flex)).normalize(), roll = Math.atan2(pr.dot(t0_), pr.dot(p0)), th = s ? k.clone().cross(pr) : pr.clone().cross(k), tilt = Math.asin(Math.max(-1, Math.min(1, d.dot(th))));
  return { flex: flex * D, tilt: tilt * D, roll: roll * D, whole: Math.acos(Math.min(1, d.dot(k))) * D, bent };
}
const PEOPLE = ['kid', 'pupil_g', 'parka_w', 'old_w', 'hoodie_w', 'puffer_w', 'coat_w', 'puffer_m', 'suit_m', 'rower_m', 'fan_m', 'old_m'].filter(v => rig.variants[v]), PROP = { phone: 'phone', call: 'phone', card: 'card', note: 'note', tap: 'card', carry: 'cup', umbrella: 'umbrella', stick: 'stick', oar: 'oar', oarup: 'oarup' };
const figure = v => { const f = rig.add(v); return { f, sp: 0, sit: 0, seat: null, it: 1, idle: 'idle_a', gait: 'walk_a', seed: 1.3, stickLen: 1, mv: 0, props: [], arms: [0, 1].map(() => ({ name: null, want: null, w: 0 })), holds: [null, null] }; };
/* where the hand has to be: [kind of miss]. h is the figure's size against 1.75 m */
const reader = (h, s) => { const o = []; for (const x of [.36, .40, .44]) for (const z of [-.06, .04, .12]) for (const y of [1.06, 1.10]) o.push([x * (.55 + .45 * Math.min(1, h)), y, s ? z : -z]); return o; };      // boarders come closer when they are small, see jobStep
const overhead = (h, s) => { const o = []; for (const x of [.0, .18, .32]) for (const z of [.02, .16, .30]) o.push([x * h, 1.60 * Math.max(.93, h), (s ? 1 : -1) * (z + .10)]); return o; }, upright = (h, s) => { const o = []; for (const x of [.16, .30, .42]) for (const z of [0, .18, .34]) for (const y of [1.0, 1.2]) o.push([x * h, y * h, (s ? 1 : -1) * z]); return o; };
const rows = {}, bad = [], note = (name, r, who) => { const w = rows[name] ||= { flex: 0, thumb: -99, little: 99, r0: 999, r1: -999, miss: 0, n: 0 }; w.n++; w.flex = Math.max(w.flex, Math.abs(r.flex)); w.thumb = Math.max(w.thumb, r.tilt); w.little = Math.min(w.little, r.tilt); if (r.bent > .12) { w.r0 = Math.min(w.r0, r.roll); w.r1 = Math.max(w.r1, r.roll); } if (r.miss) w.miss = Math.max(w.miss, r.miss); if (r.deep !== undefined) w.deep = Math.max(w.deep ?? -9, r.deep);
  const e = .5; if (Math.abs(r.flex) > LIM.flex + e || r.tilt > LIM.thumb + e || r.tilt < -LIM.little - e || r.bent > .12 && Math.abs(r.roll) > LIM.roll + e || r.miss > LIM.miss || r.deep > LIM.deep) bad.push(`${name} ${who}: flex ${r.flex.toFixed(0)} tilt ${r.tilt.toFixed(0)} roll ${r.roll.toFixed(0)}${r.deep !== undefined ? ' fingertips ' + (r.deep * 1000).toFixed(0) + ' mm into the reader' : ''}${r.miss ? ' miss ' + (r.miss * 1000).toFixed(0) + ' mm' : ''}`); };
for (const v of PEOPLE) {
  const h = rig.variants[v].h / 1.75;
  for (const name of only.length ? only : Object.keys(ARMS)) for (const s of [0, 1]) {
    if (name === 'wheel') continue; const i0 = 3 * (ARM[s] + 1), R0 = rig.variants[v].limb[0][s], can = t => Math.hypot(t[0] - sh[0], t[1] - sh[1], t[2] - (s ? 1 : -1) * sh[2]) < (R0.l1 + R0.l2) * .93 + .06 * h, sh = [.02, rig.variants[v].J[i0 + 1], rig.variants[v].J[3 * 14 + 2]];
    const targets = name === 'tap' ? reader(h, s) : name === 'strap' ? overhead(h, s).filter(can) : name === 'pole' ? upright(h, s).filter(can) : [null], times = name === 'wave' || name === 'sing' || name === 'beckon' || name === 'hail' ? [1, 1.17, 1.34, 1.5, 1.7] : [1];
    for (const t of targets) for (const time of times) for (const sit of name === 'lap' ? [1] : name === 'phone' || name === 'carry' ? [0, 1] : [0]) for (const thing of name === 'tap' ? ['card', 'phone'] : [PROP[name]]) for (const walk of name === 'stick' ? [0, .3, .6, .9] : [0]) {
      const P = figure(v), f = P.f; if (sit) { P.seat = { y: .44 }; P.sit = 1; } if (t) { P.target = t; P.holds[s] = t; } if (walk) { P.sp = .8; P.mv = 1; f.ph = walk; } if (thing) P.props.push({ kind: thing, side: s }); P.arms[s].want = name; pose(rig, P, 1e-4, time); const r = measure(f, s), o = f.v.limb[0][s];
      if (t) {
        const g = f.P, i = 3 * (ARM[s] + 3); W.fromArray(g, i);
        if (name === 'tap') { propMatrix(rig, f, s, thing, m); if (thing === 'card') a.set(.0775, 0, 0); else a.set(.002 * o.k, .095, 0); a.applyMatrix4(m); r.miss = a.distanceTo(d.set(...t)); const g = rig.pad(f, s, f.bent[2 * s], f.bent[2 * s + 1], .004, -.006, []); d0.copy(o.f).applyQuaternion(q); a.copy(W).addScaledVector(d0, g[0]).addScaledVector(p, g[1]); r.deep = -((a.x - t[0]) * -.862 + (a.y - t[1]) * .507); }
        else { const [x, y] = name === 'pole' ? [.078, .034] : [.090, .026]; a.copy(W).addScaledVector(d, x * h).addScaledVector(p, y * h); r.miss = a.distanceTo(d.set(...t)); }
      }
      note(name, r, `${v} ${s ? 'right' : 'left'}${t ? ' at ' + t.map(x => x.toFixed(2)) : ''}${thing && name === 'tap' ? ' ' + thing : ''}`); rig.remove(f);
    }
  }
}
/* hands on a rim 45 cm across, leaning like the bus's, anywhere within 35 degrees of ten to two. (The driver in the cab has hands of his own, in people_hands.js; this pose stays for anybody else at a wheel) */
if (!only.length || only.includes('wheel')) for (const v of ['driver', 'suit_m', 'coat_w']) if (rig.variants[v]) for (let turn = -35; turn <= 35; turn += 7) {
  const P = figure(v), tl = 38 / D, Z = V().set(-Math.sin(tl), Math.cos(tl), 0), X = V().set(0, 0, 1), Y = V().crossVectors(Z, X), h = rig.variants[v].h / 1.75; P.seat = { y: .44 }; P.sit = 1; P.grip = [0, 1].map(s => {
    const T = ((s ? 28 : 152) + turn) / D, C = Math.cos(T), N = Math.sin(T), c = X.clone().multiplyScalar(C).addScaledVector(Y, N), tx = X.clone().multiplyScalar(-N).addScaledVector(Y, C).multiplyScalar(s ? 1 : -1), dd = c.clone().multiplyScalar(-.42).addScaledVector(tx, .62).addScaledVector(Z, -.52).normalize(), nn = c.clone().multiplyScalar(-.75).addScaledVector(Z, -.62).normalize(), w = c.clone().multiplyScalar(.227).addScaledVector(dd, -.082).addScaledVector(nn, -.03).add(V().set(.33 * h, .78 * h, 0)); return { x: w.x, y: w.y, z: w.z, d: dd.toArray(), n: nn.toArray(), g: 1.3 }; });
  for (const s of [0, 1]) P.arms[s].want = 'wheel'; pose(rig, P, 1e-4, 1); for (const s of [0, 1]) { const r = measure(P.f, s), G = P.grip[s]; W.fromArray(P.f.P, 3 * (ARM[s] + 3)).addScaledVector(d, .078).addScaledVector(p, .028); r.miss = Math.hypot(W.x - G.x - G.d[0] * .078 - G.n[0] * .028, W.y - G.y - G.d[1] * .078 - G.n[1] * .028, W.z - G.z - G.d[2] * .078 - G.n[2] * .028); note('wheel', r, `${v} ${s ? 'right' : 'left'} turned ${turn}`); } rig.remove(P.f);
}
/* from pose to pose at 30 frames a second: no hand may fold on the way or jump */
let worst = 0, worstAt = ''; if (!only.length) {
  const seq = [null, 'card', 'tap', 'pockets', null, 'phone', 'tap', null, 'strap', null, 'pole', null, 'pockets', 'hail', 'pockets', 'beckon', null, 'note', null, 'call', 'phone', 'lap', 'phone', null, 'carry', 'wave', null];
  for (const v of ['kid', 'coat_w', 'suit_m']) for (const s of [0, 1]) { const P = figure(v), h = rig.variants[v].h / 1.75; P.target = [.40 * (.55 + .45 * Math.min(1, h)), 1.08, .03]; P.holds[s] = null; const last = new THREE.Quaternion(), now = new THREE.Quaternion(); let first = true;
    for (const w of seq) { P.arms[s].want = w; P.props = PROP[w] ? [{ kind: PROP[w], side: s }] : []; P.holds[s] = w === 'pole' ? [.3 * h, 1.1 * h, (s ? 1 : -1) * .2] : null; for (let j = 0; j < 14; j++) { pose(rig, P, 1 / 30, 1 + j / 30); const r = measure(P.f, s); r.miss = 0; if (w || j < 11) { now.fromArray(P.f.G, 4 * (ARM[s] + 3)); const st = now.angleTo(last) * D; if (!first && st > worst) { worst = st; worstAt = `${v} ${s} to ${w} frame ${j}`; } first = false; last.copy(now); if (r.whole > 48) bad.push(`change ${v} ${s} to ${w} frame ${j}: wrist ${r.whole.toFixed(0)}`); } else last.fromArray(P.f.G, 4 * (ARM[s] + 3)); } } rig.remove(P.f); }
}
console.log('pose        flex   to thumb  to little  roll          misses by   cases'); for (const [k, r] of Object.entries(rows)) console.log(k.padEnd(10), r.flex.toFixed(0).padStart(5), r.thumb.toFixed(0).padStart(9), r.little.toFixed(0).padStart(10), (r.r0 > 900 ? 'arm straight' : `${r.r0.toFixed(0)}..${r.r1.toFixed(0)}`).padStart(13), (r.miss * 1000).toFixed(1).padStart(9) + ' mm', String(r.n).padStart(7));
if (!only.length) console.log(`largest turn of a hand in one frame of 1/30 s: ${worst.toFixed(0)} degrees (${worstAt})`); if (worst > 40) bad.push('hand jumps: ' + worstAt);
for (const b of bad.slice(0, verbose ? 999 : 12)) console.log('BAD', b); console.log(bad.length ? `${bad.length} failures` : 'all within limits', `in ${((Date.now() - t0) / 1000).toFixed(1)} s`); process.exit(bad.length ? 1 : 0);

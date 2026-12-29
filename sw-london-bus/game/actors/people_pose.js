// Turns what a person is doing (speed, seat, what each arm is up to, where they look) into bones. Clips first, then limbs are reached to their targets.
import * as THREE from 'three';
import { clamp, damp, wrapAngle } from '../core/geo.js';
import { ARM, LEG, HEAD, NECK, SP1, SP2, SP3 } from './people_rig.js';
const ID = new THREE.Quaternion(), hq = new THREE.Quaternion(), hq2 = new THREE.Quaternion(), pole = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), M = new THREE.Matrix4();
/* Each arm pose: (o, S shoulder, k size, s +1 right / -1 left, person, time) -> wrist x y z; e elbow direction; d finger direction; n palm direction; g finger curl; look = nod in radians */
const T = { x: 0, y: 0, z: 0, e: [0, -1, 0], d: [1, 0, 0], n: [0, -1, 0], g: .5, th: .3, free: false };
const put = (x, y, z, e, d, n, g = .5, th = .3) => { T.x = x; T.y = y; T.z = z; T.e = e; T.d = d; T.n = n; T.g = g; T.th = th; T.free = !d; };
export const ARMS = {
  phone: (S, k, s) => put(S.x + .25 * k, S.y - .20 * k, s * .045 * k, [-.25, -1, s * .28], [.30, .93, -s * .22], [-.92, .34, -s * .1], .75, .5),
  call: (S, k, s, p, t, f) => put(f.P[15] + .025 * k, f.P[16] + .000 * k, f.P[17] + s * .125 * k, [.25, -1, s * .55], [-.10, .97, -s * .12], [.12, .1, -s], .95, .3),
  hail: (S, k, s, p, t) => { const q = p.aim ?? s * .35, C = Math.cos(q), N = Math.sin(q); put(S.x + C * .50 * k, S.y + (.03 + .015 * Math.sin(t * 3)) * k, S.z + N * .50 * k, [0, -1, 0], [C, .12, N], [.1, -1, 0], .12, .1); },
  wave: (S, k, s, p, t) => { const w = Math.sin(t * 9 + p.seed) * .11; put(S.x + .20 * k, S.y + .30 * k, S.z + s * (.14 + w) * k, [-.1, -1, s * .7], [0, 1, s * w * 3], [1, 0, 0], .12, .05); },
  tap: (S, k, s, p) => { const q = p.target; put(q[0] - .13 * k, q[1] + .055, q[2], [-.1, -1, s * .5], [.93, -.32, 0], [-.3, -.95, 0], .45, .5); },
  pole: (S, k, s, p) => { const q = p.target; put(q[0] - .055 * k, q[1], q[2] + s * .035, [0, -1, s * .4], [.75, .2, -s * .6], [.55, 0, -s * .82], 1.25, .6); },
  strap: (S, k, s) => put(S.x + .06 * k, S.y + .47 * k, S.z + s * .02, [.4, -.3, s], [0, 1, 0], [.5, 0, -s], 1.3, .6),
  pockets: (S, k, s, p, t, f) => put(f.P[0] + .055 * k, f.P[1] + .075 * k, f.P[2] + s * .165 * k, [-.75, -.4, s * .75], [.55, -.72, -s * .42], [-.2, -.3, -s], .4, .3),
  umbrella: (S, k, s) => put(S.x + .20 * k, S.y - .26 * k, S.z - s * .06 * k, [-.3, -1, s * .25], [.75, .55, -s * .4], [.2, .1, -s], 1.35, .7),
  stick: (S, k, s, p, t, f) => put(S.x + (.13 + .17 * Math.sin((f.ph || 0) * 2 * Math.PI + (s > 0 ? 2.4 : -.7)) * p.mv) * k, .885 * p.stickLen, S.z + s * .09 * k, [-.6, -1, s * .2], [.62, -.72, 0], [0, -.4, -s], 1.2, .6),
  lead: (S, k, s) => put(S.x + .16 * k, S.y - .43 * k, S.z + s * .05 * k, [-.6, -1, s * .3], [.75, -.55, 0], [0, 0, -s], 1.3, .6),
  carry: (S, k, s) => put(S.x + .19 * k, S.y - .29 * k, S.z - s * .02 * k, [-.35, -1, s * .3], [.93, .22, -s * .28], [0, .2, -s], .85, .5),
  note: (S, k, s, p) => put(S.x + .42 * k, S.y - .16 * k, S.z - s * .10 * k, [0, -1, s * .4], [.93, .18, -s * .2], [0, -.5, -s], .5, .75),
  card: (S, k, s) => put(S.x + .24 * k, S.y - .30 * k, S.z - s * .08 * k, [-.3, -1, s * .4], [.9, .15, -s * .4], [0, -1, 0], .55, .6),
  oar: (S, k, s) => put(S.x + .19 * k, S.y - .02 * k, S.z + s * .01 * k, [.35, -1, s * .15], [.1, .95, -s * .3], [-.4, .1, -s * .9], 1.2, .6),
  oarup: (S, k, s) => put(S.x + .24 * k, S.y - .10 * k, S.z + s * .10 * k, [-.1, -1, s * .4], [.6, .5, -s * .5], [.1, 0, -s], 1.3, .6),
  lap: (S, k, s, p, t, f) => { const l = LEG[s > 0 ? 1 : 0], P = f.P, u = .60; put(P[3 * l] + (P[3 * l + 3] - P[3 * l]) * u, P[3 * l + 1] + (P[3 * l + 4] - P[3 * l + 1]) * u + .082 * k, P[3 * l + 2] * .72, [-.45, -.75, s * .8], [.88, -.12, -s * .45], [.1, -1, 0], .32, .25); },
  bag: (S, k, s) => put(S.x + .10 * k, S.y - .02 * k, S.z - s * .035 * k, [.1, -1, s * .35], [-.4, .75, -s * .4], [-.75, -.3, 0], 1.2, .4),
  sing: (S, k, s, p, t) => put(S.x + .10 * k, S.y + (.47 + .05 * Math.sin(t * 5.2 + p.seed)) * k, S.z + s * (.16 + .04 * Math.sin(t * 2.6 + p.seed)) * k, [0, -.4, s], [0, 1, s * .2], [1, 0, 0], 1.2, .5),
  beckon: (S, k, s, p, t) => put(S.x + .34 * k, S.y + (-.10 + .03 * Math.sin(t * 1.3 + p.seed)) * k, S.z + s * .12 * k, [-.1, -1, s * .4], [.8, .5, s * .1], [-.2, .9, -s * .3], .25, .1),
  wheel: (S, k, s, p) => { const q = p.grip[s > 0 ? 1 : 0]; put(q.x, q.y, q.z, [-.12, -1, s * .72], q.d, q.n, q.g, .4); },
};
const NOD = { phone: -.42, note: 0, card: -.35, tap: -.25 };
export function setArm(p, side, name) { p.arms[side].want = name ? ARMS[name] ? name : 'carry' : null; }
/* props sit in the hand; returns a matrix in figure space */
export function propMatrix(rig, f, side, kind, out) {
  const o = f.v.limb[0][side], i = 3 * ARM[side] + 9, G = f.G, q = hq2.set(G[4 * (ARM[side] + 3)], G[4 * (ARM[side] + 3) + 1], G[4 * (ARM[side] + 3) + 2], G[4 * (ARM[side] + 3) + 3]), d = a.copy(o.f).applyQuaternion(q), n = b.copy(o.p).applyQuaternion(q), k = f.v.h / 1.75, s = side ? 1 : -1;
  const gx = f.P[i] + d.x * .085 * k + n.x * .028, gy = f.P[i + 1] + d.y * .085 * k + n.y * .028, gz = f.P[i + 2] + d.z * .085 * k + n.z * .028, X = c;
  if (kind === 'phone') { X.copy(n).negate(); d.addScaledVector(X, -d.dot(X)).normalize(); const z = new THREE.Vector3().crossVectors(X, d); out.makeBasis(X, d, z); }
  else if (kind === 'card') { n.addScaledVector(d, -n.dot(d)).normalize(); const z = new THREE.Vector3().crossVectors(d, n); out.makeBasis(d, n, z); }
  else if (kind === 'oar') { X.set(-.94, .30, s * .10).normalize(); const y = new THREE.Vector3(0, 1, 0).addScaledVector(X, -X.y).normalize(); out.makeBasis(X, y, new THREE.Vector3().crossVectors(X, y)); }
  else if (kind === 'oarup') { out.makeBasis(X.set(0, 1, 0), a.set(-1, 0, 0), b.set(0, 0, 1)); }
  else if (kind === 'umbrella') { const y = new THREE.Vector3(-.10, 1, -s * .10).normalize(), z = new THREE.Vector3(1, 0, 0).cross(y).normalize(); out.makeBasis(X.crossVectors(y, z), y, z); }
  else if (kind === 'stick') { const y = new THREE.Vector3(f.P[i] - f.P[9] > .2 ? .12 : -.1, 1, 0).normalize(); out.makeBasis(X.set(y.y, -y.x, 0), y, new THREE.Vector3(0, 0, 1)); }
  else out.identity();
  out.setPosition(gx, gy, gz); return out;
}
export function pose(rig, p, dt, time) {
  const f = p.f, v = f.v, k = v.h / 1.75, sp = Math.abs(p.sp || 0);
  // legs: walk or run clip at the speed of travel, melting into an idle when they stop
  p.mv = damp(p.mv, sp > .12 ? 1 : 0, 9, dt); const run = p.runw = damp(p.runw || 0, sp > 2.25 ? 1 : 0, 6, dt), G = rig.clips[p.gait] || rig.clips.walk_a, R = rig.clips[p.jog ? 'jog' : 'run'] || G;
  const st = (G.stride * (1 - run) + R.stride * run) * v.leg * clamp(.72 + .28 * sp / (G.stride * v.leg / G.dur), .55, 1.25); f.ph = ((f.ph || 0) + (p.sp || 0) * dt / st + 1) % 1; p.it += dt;
  const idle = rig.clips[p.idle] || rig.clips.idle_a || G; f.R.set(0, 0, 0); f.lift = 0; rig.sample(f, idle.name, p.it / idle.dur, 1); calm(f); if (p.mv > .004) { if (run < .99) rig.sample(f, G.name, f.ph, p.mv); if (run > .01) rig.sample(f, R.name, f.ph, p.mv * run); }
  const sw = p.sit = damp(p.sit, p.seat ? 1 : 0, 4.5, dt), sit = sw * sw * (3 - 2 * sw); let nod = p.nod || 0; for (let s = 0; s < 2; s++) if (p.arms[s].name) nod += (NOD[p.arms[s].name] || 0) * p.arms[s].w;
  p.nodd = damp(p.nodd || 0, nod, 5, dt); const J = v.J;
  if (sit > .003) {
    const L4 = 4 * NECK; void L4; rig.rest(f, sit * .97); for (const l of LEG) { rig.turn(f, l, 0, 0, 1, 1.42 * sit); rig.turn(f, l + 1, 0, 0, 1, -1.42 * sit); }
    rig.turn(f, SP1, 0, 0, 1, (.10 + (p.slump || 0)) * sit); rig.turn(f, SP2, 0, 0, 1, -.06 * sit); rig.turn(f, SP3, 0, 0, 1, (-.10 - (p.slump || 0) * .7) * sit); const br = Math.sin(time * 1.5 + p.seed) * .008; rig.turn(f, SP3, 0, 0, 1, br * sit);
  }
  if (p.crouch) rig.turn(f, SP1, 0, 0, 1, -.35 * p.crouch);
  if (p.sway) { rig.turn(f, SP1, 1, 0, 0, p.sway * .6); rig.turn(f, SP2, 1, 0, 0, p.sway * .4); }
  if (p.tip) { rig.turn(f, SP1, 0, 0, 1, -p.tip * .6); rig.turn(f, SP2, 0, 0, 1, -p.tip * .4); }
  // head: glance towards the look target, eased
  const lk = p.look; let y = 0; if (lk) y = clamp(wrapAngle(Math.atan2(-(lk.z ?? 0), lk.x)), -1.25, 1.25); p.yaw = damp(p.yaw || 0, y, 4, dt); const W = lk || Math.abs(p.yaw) > .01 ? 1 : 0;
  if (W || p.nodd) { rig.turn(f, SP3, 0, 1, 0, p.yaw * .18); rig.turn(f, NECK, 0, 1, 0, p.yaw * .32); rig.turn(f, HEAD, 0, 1, 0, p.yaw * .5); rig.turn(f, NECK, 0, 0, 1, p.nodd * .5); rig.turn(f, HEAD, 0, 0, 1, p.nodd * .5); }
  for (let s = 0; s < 2; s++) { const A = p.arms[s]; if (A.name !== A.want) { A.w -= dt * (A.fast || 4); if (A.w <= 0 || !A.name) { A.w = 0; A.name = A.want; } } else if (A.name) A.w = Math.min(1, A.w + dt * (A.fast || 3.2)); const e = A.name ? A.w * A.w * (3 - 2 * A.w) : 0; A.e = e; if (e > 0) { ARMS[A.name](a.set(0, 0, 0), k, s ? 1 : -1, p, time, f); rig.curl(f, s, .5 + (T.g - .5) * e, .5 + (T.g - .5) * e, .2 + (T.th - .2) * e); } else rig.curl(f, s, .48 + .25 * run, .62 + .3 * run, .3); }
  rig.fk(f); if (sit < 1) rig.ground(f, 1 - sit);
  if (sit > .003) { const Y = (p.seat ? p.seatY = p.seat.y : p.seatY || .45) + .095 * k, dy = (Y - f.P[1]) * sit, dx = (-J[0] - .03 - f.R.x) * sit; for (let i = 0; i < f.P.length; i += 3) { f.P[i] += dx; f.P[i + 1] += dy; } for (let s = 0; s < 2; s++) { const l = LEG[s], sd = s ? 1 : -1; rig.reach(f, 1, s, f.P[0] + (.45 + (p.feet || 0)) * k, J[3 * (l + 2) + 1], sd * .10 * k, sit, pole.set(.9, .8, sd * .12), ID); } }
  if (p.lift) for (let i = 1; i < f.P.length; i += 3) f.P[i] += p.lift;
  for (let s = 0; s < 2; s++) { const A = p.arms[s]; if (!A.name || !(A.e > 0)) continue; const i = 3 * (ARM[s] + 1); a.set(f.P[i], f.P[i + 1], f.P[i + 2]); ARMS[A.name](a, k, s ? 1 : -1, p, time, f); rig.handQ(f, s, ...T.d, ...T.n, hq); rig.reach(f, 0, s, T.x, T.y, T.z, A.e, pole.set(...T.e), hq); }
  rig.commit(f);
}
/* the recorded waiting is by somebody restless; keep the rhythm, lose most of the lean */
const CALM = [0, .75, 1, .7, 2, .7, 3, .7, 4, .55, 5, .5, 20, .6, 21, .5, 22, .6, 24, .6, 25, .5, 26, .6];
function calm(f) { const L = f.L; f.R.x *= .4; f.R.z *= .4; for (let q = 0; q < CALM.length; q += 2) { const i = 4 * CALM[q], k = 1 - CALM[q + 1], w = L[i + 3] < 0 ? -1 : 1; let x = L[i] * w * k, y = L[i + 1] * w * k, z = L[i + 2] * w * k, u = L[i + 3] * w * k + CALM[q + 1]; const n = 1 / Math.hypot(x, y, z, u); L[i] = x * n; L[i + 1] = y * n; L[i + 2] = z * n; L[i + 3] = u * n; } }
export const figureMatrix = (x, y, z, h, out = M) => { const C = Math.cos(h), S = Math.sin(h); return out.set(C, 0, S, x, 0, 1, 0, y, -S, 0, C, z, 0, 0, 0, 1); };       // three.js position, heading h

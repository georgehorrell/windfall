// Turns what a person is doing (speed, seat, what each arm is up to, where they look) into bones. Clips first, then limbs are reached to their targets.
import * as THREE from 'three';
import { clamp, damp, wrapAngle, hyp } from '../core/geo.js';
import { ARM, LEG, HEAD, NECK, SP1, SP2, SP3 } from './people_rig.js';
const ID = new THREE.Quaternion(), hq = new THREE.Quaternion(), hq2 = new THREE.Quaternion(), pole = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), M = new THREE.Matrix4();
/* Each arm pose: (S shoulder, k size, s +1 right / -1 left, person, time, figure, rig). Where: the wrist, or with hold the point of the hand given there (along the fingers, out of the palm, towards the thumb).
   e elbow direction. Hand: put() takes the wrist's own angles, so it is natural whatever the arm does: r roll of the forearm (0 thumb up, + palm up, - palm down), b bend towards the palm, t tilt towards the thumb.
   face() takes a direction in space instead, fingers d and palm n, for things that stand still: the rig keeps it within what a wrist can do. fist(): g knuckles, g2 beyond them, th thumb across, pin thumb laid on what the fingers carry, or -1 thumb round to the point over */
const T = { x: 0, y: 0, z: 0, e: [0, -1, 0], a: [0, 0, 0], d: [1, 0, 0], n: [0, -1, 0], q: false, h: [0, 0, 0], hold: null, g: .3, g2: .3, th: .2, pin: 0, over: null };
const at = (x, y, z, ex, ey, ez) => { T.x = x; T.y = y; T.z = z; T.e[0] = ex; T.e[1] = ey; T.e[2] = ez; T.hold = null; T.q = false; };
const put = (r, b, t) => { T.a[0] = r; T.a[1] = b; T.a[2] = t; };
const face = (dx, dy, dz, nx, ny, nz) => { T.q = true; T.d[0] = dx; T.d[1] = dy; T.d[2] = dz; T.n[0] = nx; T.n[1] = ny; T.n[2] = nz; };
const fist = (g, g2, th = .2, pin = 0) => { T.g = g; T.g2 = g2; T.th = th; T.pin = pin; };
const about = (g, g2, over) => { T.g = g; T.g2 = g2; T.pin = -1; T.over = over; }, BAR = [.066, .089, .073], RING = [.107, .054, .041], CUP = [.036, .151, .062], holds = (p, s, kind) => { for (const q of p.props) if (q.kind === kind && q.side === (s > 0 ? 1 : 0)) return true; return false; };          // closed round a pole, a thin loop or a cup, the thumb over the fingertips; the numbers were fitted so that skin meets metal
const hold = (f, p, t) => { T.h[0] = f; T.h[1] = p; T.h[2] = t; T.hold = T.h; };
/* the hand closes round something that runs along t (the way the thumb end of the fist points), square to the forearm as it comes from the elbow */
const round = (S, k, s, tx, ty, tz) => {
  const l = .265 * k / hyp(T.e[0], T.e[1], T.e[2]); let x = T.x - S.x - T.e[0] * l, y = T.y - S.y - T.e[1] * l, z = T.z - S.z - T.e[2] * l; const c = x * tx + y * ty + z * tz, n = 1 / (hyp(x - c * tx, y - c * ty, z - c * tz) || 1); x = (x - c * tx) * n; y = (y - c * ty) * n; z = (z - c * tz) * n; face(x, y, z, s * (ty * z - tz * y), s * (tz * x - tx * z), s * (tx * y - ty * x));
};
export const BAGS = { coat_w: 1, hoodie_w: 1, old_w: 1, office_w: -1, old_w2: -1 };        // who has a bag over which shoulder: that arm lies along the front of it
const gp = [0, 0, 0, 1, 0], NEAR = [-.85, .5, 0];
export const ARMS = {
  phone: (S, k, s) => { at(S.x + .235 * k, S.y - .215 * k, S.z - s * .015 * k, -.25, -1, s * .32); put(1.05, .14, -.02); fist(.30, .36, .2, .75); },
  call: (S, k, s, p, t, f) => { at(f.P[15] + .020 * k, f.P[16] + .005 * k, f.P[17] + s * .102 * k, .5, -1, s * .5); hold(.105 * k, .032 * k, 0); face(-.22, 1, -s * .06, .1, 0, -s); fist(.24, .34, .2, .5); },
  hail: (S, k, s, p, t) => { const q = p.aim ?? s * .35, C = Math.cos(q), N = Math.sin(q); at(S.x + C * .47 * k, S.y + (.02 + .015 * Math.sin(t * 3)) * k, S.z + N * .47 * k, 0, -1, s * .35); put(-.75, -.16, 0); fist(.10, .10, .05); },
  wave: (S, k, s, p, t) => { const w = Math.sin(t * 9 + p.seed) * .11; at(S.x + .20 * k, S.y + .27 * k, S.z + s * (.22 + w) * k, -.1, -1, s * .7); put(-.1, -.12, s * w * .8); fist(.10, .12, .05); },
  /* a card or phone on the bent fingers with the thumb on it, laid against the reader (point p.target, which looks along p.targetN) */
  tap: (S, k, s, p, t, f, rig) => {
    const q = p.target, N = p.targetN || NEAR, ph = p.props.length && p.props[p.props.length - 1].kind === 'phone'; at(q[0], q[1], q[2], -.25, -1, s * .30); const L = f.v.limb[0][s > 0 ? 1 : 0], K = L.k, up = clamp((q[1] - .09 * k - f.v.J[3 * L.i + 1] + .262 * k) / (.24 * k), -1, 1), g = clamp(.36 - Math.asin(up), -.06, .60) / 2; fist(g * 1.1, g * .9, .2, 1); rig.pad(f, s > 0 ? 1 : 0, g * 1.1, g * .9,          // the higher the reader, the straighter the fingers
      ph ? .032 - .095 / K : .018 - .0775 / K, .010, gp); hold(gp[0], gp[1], gp[2] - (ph ? .008 * K : 0));
    let ux = -N[0] * N[1], uy = 1 - N[1] * N[1], uz = -N[2] * N[1], l = 1 / hyp(ux, uy, uz), n0 = N[0], n1 = N[1], n2 = N[2]; ux *= l; uy *= l; uz *= l; n0 = n0 * .94 + ux * .34; n1 = n1 * .94 + uy * .34; n2 = n2 * .94 + uz * .34; ux = ux * .94 - N[0] * .34; uy = uy * .94 - N[1] * .34; uz = uz * .94 - N[2] * .34;          // twenty degrees short of flat: the fingers are behind the card
    const cx = uy * n2 - uz * n1, cy = uz * n0 - ux * n2, cz = ux * n1 - uy * n0, C = .72, D = .69 * (cz * s > 0 ? -1 : 1);      // up the reader's face, leaning in from the shoulder
    ux = ux * C + cx * D; uy = uy * C + cy * D; uz = uz * C + cz * D; const c = gp[3], n = gp[4]; face(ux * c - n0 * n, uy * c - n1 * n, uz * c - n2 * n, ux * n + n0 * c, uy * n + n1 * c, uz * n + n2 * c);
  },
  /* an upright pole, the ring of a ceiling loop: p.holds[side] is the spot, in the figure's space */
  pole: (S, k, s, p, t, f) => { const q = p.holds && p.holds[s > 0 ? 1 : 0] || p.target; at(q[0], q[1], q[2], -.2, -1, s * .55); const h = f.v.limb[0][s > 0 ? 1 : 0].k; hold(.080 * h, .046 * h, 0); round(S, k, s, 0, 1, 0); about(1.46, 1.70, BAR); },
  strap: (S, k, s, p, t, f) => { const q = p.holds && p.holds[s > 0 ? 1 : 0]; if (q) at(q[0], q[1], q[2], .5, -.9, s * .55); else at(S.x + .20 * k, S.y + .30 * k, S.z + s * .10 * k, .5, -.9, s * .55); const h = f.v.limb[0][s > 0 ? 1 : 0].k; hold(.085 * h, .031 * h, 0); round(S, k, s, -1, 0, 0); about(1.50, 1.69, RING); },
  pockets: (S, k, s, p, t, f) => { at(f.P[0] + .025 * k, f.P[1] + .025 * k, f.P[2] + s * .165 * k, -1, -.35, s * .28); put(.05, .20, 0); fist(.45, .45, .1, .4); },
  /* standing with nothing to do: the arm hangs beside the thigh, a little bent, the thumb to the front; everybody's a little different, and never quite still */
  hang: (S, k, s, p, t, f) => { const o = f.v.limb[0][s > 0 ? 1 : 0], L = o.l1 + o.l2, u = Math.sin(p.seed * 7.3 + s), w = Math.sin(p.seed * 3.1 - s * 2), m = .012 * Math.sin(t * .37 + p.seed + s), bag = BAGS[f.v.name] === s; if (bag) { at(S.x + (.175 + .02 * u + m) * k, S.y - L * (.88 - .02 * w), S.z + s * .015 * k, -1, -.4, s * .4); put(-.35, .12, 0); } else { at(S.x + (.055 + .04 * u + m) * k, S.y - L * (.962 - .02 * w), S.z + s * (.078 + .018 * w) * k, -1, -.25, s * .45); put(-.28 + .12 * u, .10, 0); } fist(.22 + .12 * w, .40, .55); rest();
    const o2 = p.mate, turn = o2 ? Math.sin(t * .22 + Math.min(p.id, o2.id)) * (p.id < o2.id ? 1 : -1) : 0; if (turn > 0 && p.role === 'stand' && !bag && !o2.gone) {      // two people talking: now one, now the other, a hand lifted a little and let go again
      let g = clamp(Math.sin(t * .9 + p.seed * 5 + s * .9) * 1.8 - .55, 0, 1); g = g * g * (3 - 2 * g) * (s > 0 ? 1 : .55) * Math.min(1, turn * 4); const b = Math.sin(t * 5.1 + p.seed); T.x += (S.x + .25 * k - T.x) * g; T.y += (S.y + (-.31 + .025 * b) * k - T.y) * g; T.z += (S.z + s * .03 * k - T.z) * g; T.e[1] -= .8 * g; put(T.a[0] + 1.0 * g, .10 - .04 * b * g, 0); fist(T.g - .12 * g, .4 - .15 * g, .55 - .3 * g); rest(g); }
  },
  /* a carrier bag at the end of a straight arm, swinging a little with the step */
  shopper: (S, k, s, p, t, f) => { const o = f.v.limb[0][s > 0 ? 1 : 0], L = o.l1 + o.l2; at(S.x + (.03 + .045 * Math.sin((f.ph || 0) * 2 * Math.PI + (s > 0 ? 2.4 : -.7)) * p.mv) * k, S.y - L * .975, S.z + s * .125 * k, -1, -.25, s * .4); put(-.20, .04, 0); about(1.35, 1.45, RING); },
  umbrella: (S, k, s) => { at(S.x + .20 * k, S.y - .26 * k, S.z - s * .05 * k, -.3, -1, s * .25); put(.05, .05, .10); fist(1.15, 1.15, .5, .6); },
  stick: (S, k, s, p, t, f) => { at(S.x + (.13 + .17 * Math.sin((f.ph || 0) * 2 * Math.PI + (s > 0 ? 2.4 : -.7)) * p.mv) * k, .885 * p.stickLen, S.z + s * .09 * k, -.6, -1, s * .2); put(-.35, -.12, -.12); fist(1.0, 1.0, .4, .5); },
  lead: (S, k, s) => { at(S.x + .15 * k, S.y - .42 * k, S.z + s * .05 * k, -.6, -1, s * .3); put(.05, .08, -.05); fist(1.15, 1.15, .5, .6); },
  carry: (S, k, s, p) => { const q = Math.min(1, Math.abs(p.twist || 0) * 1.6); at(S.x + (.20 - .06 * q) * k, S.y - .29 * k, S.z - s * (.01 + .15 * q) * k, -.35, -1, s * (.3 + .3 * q)); put(.10, .04, .03); if (holds(p, s, 'cup')) about(.32, .70, CUP); else fist(.50, .85, .3, .25); },
  note: (S, k, s) => { at(S.x + .34 * k, S.y - .20 * k, S.z - s * .06 * k, -.2, -1, s * .3); put(.85, .10, .02); fist(.24, .14, .2, 1); },
  card: (S, k, s) => { at(S.x + .22 * k, S.y - .27 * k, S.z - s * .02 * k, -.3, -1, s * .3); put(.80, .12, 0); fist(.24, .12, .2, 1); },
  oar: (S, k, s) => { at(S.x + .19 * k, S.y - .02 * k, S.z + s * .01 * k, .35, -1, s * .15); put(.35, .05, .05); fist(.95, .95, .4, .5); },
  oarup: (S, k, s) => { at(S.x + .24 * k, S.y - .12 * k, S.z + s * .08 * k, -.1, -1, s * .4); put(0, .05, -.15); fist(1.1, 1.05, .5, .5); },
  /* a hand laid on the thigh: LAP says for each figure how far the wrist is above the thigh bone, clothes and all, and how much the fingers point up or down from it */
  lap: (S, k, s, p, t, f) => {
    const l = 3 * LEG[s > 0 ? 1 : 0], P = f.P, L = LAP[f.v.name] || LAP.any, u = L[2]; let x = P[l + 3] - P[l], y = P[l + 4] - P[l + 1]; const z = P[l + 5] - P[l + 2], n = 1 / (hyp(x, y) || 1), h = L[0]; at(P[l] + x * u - y * n * h, P[l + 1] + y * u + x * n * h, P[l + 2] + z * u + s * L[3], -.6, -.75, s * .7);
    x *= n; y *= n; const C = Math.cos(L[1]), D = Math.sin(L[1]), a = x * C - y * D, b = y * C + x * D; face(a, b, -s * .10, b, -a, 0); fist(.06, .12, .1, .1);
  },
  bag: (S, k, s) => { at(S.x + .10 * k, S.y - .02 * k, S.z - s * .035 * k, .1, -1, s * .35); put(.35, .12, .05); fist(1.1, 1.1, .4, .6); },
  sing: (S, k, s, p, t) => { at(S.x + .10 * k, S.y + (.43 + .05 * Math.sin(t * 5.2 + p.seed)) * k, S.z + s * (.18 + .04 * Math.sin(t * 2.6 + p.seed)) * k, 0, -.4, s); put(0, .05, 0); fist(1.2, 1.2, .5, .7); },
  beckon: (S, k, s, p, t) => { at(S.x + .33 * k, S.y + (-.12 + .03 * Math.sin(t * 1.3 + p.seed)) * k, S.z + s * .12 * k, -.1, -1, s * .4); put(1.0, .06 + .10 * Math.sin(t * 1.3 + p.seed), 0); fist(.20, .22, .1, .1); },
  /* the rim of the steering wheel: p.grip[side] is the spot on it and which way it runs there, upwards; closed round it like round a ceiling loop, looser while the hand slides */
  wheel: (S, k, s, p, t, f) => { const q = p.grip[s > 0 ? 1 : 0], o = q.open || 0; if (q.d) { at(q.w[0], q.w[1], q.w[2], -.12, -1, s * .72); hold(0, 0, 0); face(q.d[0], q.d[1], q.d[2], q.n[0], q.n[1], q.n[2]); fist(1, 1, .4); return; } at(q.x, q.y, q.z, -.12, -1, s * .72); const h = f.v.limb[0][s > 0 ? 1 : 0].k; hold(.085 * h, .031 * h, 0); round(S, k, s, q.t[0], q.t[1], q.t[2]); about(1.50 - .75 * o, 1.69 - .8 * o, RING); },
};
/* per figure: wrist above the thigh bone, tilt of the hand against it, how far down the thigh, how far out. Fitted to the clothes so that hands lie on them (skin at most 4 mm in); tools/hands_test.mjs checks it */
export const LAP = { puffer_m: [.18, -.2, .46, .015], suit_m: [.176, -.07, .499, .004], hoodie_m: [.17, -.2, .58, .003], hivis_m: [.153, -.19, .575, .022], field_m: [.18, -.34, .56, .008], gilet_m: [.18, -.2, .46, 0], parka_m: [.16, -.2, .467, .004], knit_m: [.158, -.2, .58, .006], coat_w: [.192, -.2, .411, 0], puffer_w: [.18, -.42, .589, .01], parka_w: [.176, -.35, .446, -.01], office_w: [.18, -.2, .47, .003], rain_w: [.18, -.35, .5, .002], hoodie_w: [.16, -.35, .476, .016], old_m: [.16, -.2, .505, .007], old_w: [.16, -.07, .591, .016], old_w2: [.18, -.2, .404, .006], pupil_b: [.12, -.05, .401, .021], pupil_g: [.12, -.2, .486, 0], kid: [.12, -.2, .486, .026], rower_m: [.16, -.2, .556, .026], fan_m: [.156, -.05, .5, -.008], ghost: [.192, -.05, .37, .014], jogger_w: [.16, -.35, .547, .01], fan_w: [.16, -.2, .491, .022], any: [.17, -.2, .48, .01] };
const NOD = { phone: -.42, note: 0, card: -.35, tap: -.25 };
export function setArm(p, side, name) { p.arms[side].want = name ? ARMS[name] ? name : 'carry' : null; }
const LOOSE = [-.15, .14, 0];
/* the thumb of a hand at rest lies along the forefinger, pointing down with it, not out; g 0..1: lets go of it in talk */
const REST = [.156, .026, .028], RO = [0, 0, 0], rest = (g = 0) => { RO[0] = REST[0] - .02 * g; RO[1] = REST[1] - .012 * g; RO[2] = REST[2] + .022 * g; T.pin = -1; T.over = RO; };
/* props sit in the hand; returns a matrix in figure space */
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), HX = new THREE.Vector3(1, 0, 0);
export function propMatrix(rig, f, side, kind, out) {
  const o = f.v.limb[0][side], i = ARM[side] + 3, G = f.G, q = hq2.set(G[4 * i], G[4 * i + 1], G[4 * i + 2], G[4 * i + 3]), d = a.copy(o.f).applyQuaternion(q), n = b.copy(o.p).applyQuaternion(q), th = c.copy(o.th).applyQuaternion(q), k = o.k, s = side ? 1 : -1;
  let u = .078 * k, v = .034 * k, w = 0;
  if (kind === 'phone' || kind === 'card' || kind === 'note') {        // flat things lie along the last joints of the fingers, under the thumb
    const F = f.bent, note = kind === 'note', ph = kind === 'phone'; rig.pad(f, side, F[2 * side], F[2 * side + 1], ph ? .032 : note ? -.048 : .018, ph ? .012 : .010, gp); u = gp[0]; v = gp[1]; w = gp[2] - (ph ? .008 * k : 0); X.copy(d).multiplyScalar(gp[3]).addScaledVector(n, gp[4]); Y.copy(n).multiplyScalar(gp[3]).addScaledVector(d, -gp[4]); 
    if (ph) { Y.negate(); out.makeBasis(Y, X, Z.crossVectors(Y, X)); } else if (note) { out.makeBasis(Y, Z.crossVectors(X, Y), X); u -= .03 * -gp[4]; v -= .03 * gp[3]; } else out.makeBasis(X, Y, Z.crossVectors(X, Y));
  }
  else if (kind === 'oar') { X.set(-.94, .30, s * .10).normalize(); Y.set(0, 1, 0).addScaledVector(X, -X.y).normalize(); out.makeBasis(X, Y, Z.crossVectors(X, Y)); }
  else if (kind === 'oarup') out.makeBasis(X.set(0, 1, 0), Y.set(-1, 0, 0), Z.set(0, 0, 1));
  else if (kind === 'umbrella') { Y.set(-.10, 1, -s * .10).normalize(); Z.crossVectors(HX, Y).normalize(); out.makeBasis(X.crossVectors(Y, Z), Y, Z); }
  else if (kind === 'stick') { Y.set(f.P[3 * i] - f.P[9] > .2 ? .12 : -.1, 1, 0).normalize(); out.makeBasis(X.set(Y.y, -Y.x, 0), Y, Z.set(0, 0, 1)); }
  else { out.identity(); if (kind === 'cup') { u = .086 * k; v = .065 * k; } }
  return out.setPosition(f.P[3 * i] + d.x * u + n.x * v + th.x * w, f.P[3 * i + 1] + d.y * u + n.y * v + th.y * w, f.P[3 * i + 2] + d.z * u + n.z * v + th.z * w);
}
export function pose(rig, p, dt, time) {
  const f = p.f, v = f.v, k = v.h / 1.75, sp = Math.abs(p.sp || 0), born = !f.born; f.born = true;
  for (let s = 0; s < 2; s++) { const A = p.arms[s]; if (A.name !== A.want) { A.name = A.want; A.w = born ? 1 : 0; if (!born) { A.from ||= new Float32Array(24); const i = 4 * (ARM[s] + 1); for (let j = 0; j < 24; j++) A.from[j] = f.L[i + j]; } } else if (A.w < 1) A.w = Math.min(1, A.w + dt * (A.fast || 3)); }
  // legs: walk or run clip at the speed of travel, melting into an idle when they stop
  p.mv = damp(p.mv, sp > .12 ? 1 : 0, 9, dt); const run = p.runw = damp(p.runw || 0, sp > 2.25 ? 1 : 0, 6, dt), G = rig.clips[p.gait] || rig.clips.walk_a, R = rig.clips[p.jog ? 'jog' : 'run'] || G;
  const st = (G.stride * (1 - run) + R.stride * run) * v.leg * clamp(.72 + .28 * sp / (G.stride * v.leg / G.dur), .55, 1.25); f.ph = ((f.ph || 0) + (p.sp || 0) * dt / st + 1) % 1; p.it += dt;
  const idle = rig.clips[p.idle] || rig.clips.idle_a || G; f.R.set(0, 0, 0); f.lift = 0; rig.sample(f, idle.name, idle.name === 'idle_b' ? .98 - .275 * Math.cos(p.it * 3.9 / idle.dur) : p.it / idle.dur, 1);      // idle_b: to and fro over the part where he does not wipe his nose
  calm(f); if (p.mv > .004) { if (run < .99) rig.sample(f, G.name, f.ph, p.twist ? p.mv * (1 - Math.abs(p.twist)) : p.mv);          // side on: short steps
    if (run > .01) rig.sample(f, R.name, f.ph, p.mv * run); }
  const sw = p.sit = damp(p.sit, p.seat ? 1 : 0, 4.5, dt), sit = sw * sw * (3 - 2 * sw); let nod = p.nod || 0; for (let s = 0; s < 2; s++) if (p.arms[s].name) nod += (NOD[p.arms[s].name] || 0) * p.arms[s].w;
  p.nodd = damp(p.nodd || 0, nod, 5, dt); const J = v.J;
  if (sit > .003) {
    const L4 = 4 * NECK; void L4; rig.rest(f, sit * .97); for (const l of LEG) { rig.turn(f, l, 0, 0, 1, 1.42 * sit); rig.turn(f, l + 1, 0, 0, 1, -1.42 * sit); }
    rig.turn(f, SP1, 0, 0, 1, (.10 + (p.slump || 0)) * sit); rig.turn(f, SP2, 0, 0, 1, -.06 * sit); rig.turn(f, SP3, 0, 0, 1, (-.10 - (p.slump || 0) * .7) * sit); const br = Math.sin(time * 1.5 + p.seed) * .008; rig.turn(f, SP3, 0, 0, 1, br * sit);
  }
  if (p.twist) { rig.turn(f, SP1, 0, 1, 0, p.twist * .4); rig.turn(f, SP2, 0, 1, 0, p.twist * .35); rig.turn(f, SP3, 0, 1, 0, p.twist * .25); }
  if (p.crouch) rig.turn(f, SP1, 0, 0, 1, -.35 * p.crouch);
  if (p.sway) { rig.turn(f, SP1, 1, 0, 0, p.sway * .6); rig.turn(f, SP2, 1, 0, 0, p.sway * .4); }
  if (p.tip) { rig.turn(f, SP1, 0, 0, 1, -p.tip * .6); rig.turn(f, SP2, 0, 0, 1, -p.tip * .4); }
  // head: glance towards the look target, eased
  const lk = p.look; let y = 0; if (lk) y = clamp(wrapAngle(Math.atan2(-(lk.z ?? 0), lk.x)), -1.25, 1.25); p.yaw = damp(p.yaw || 0, y, 4, dt); const W = lk || Math.abs(p.yaw) > .01 ? 1 : 0;
  if (W || p.nodd) { rig.turn(f, SP3, 0, 1, 0, p.yaw * .18); rig.turn(f, NECK, 0, 1, 0, p.yaw * .32); rig.turn(f, HEAD, 0, 1, 0, p.yaw * .5); rig.turn(f, NECK, 0, 0, 1, p.nodd * .5); rig.turn(f, HEAD, 0, 0, 1, p.nodd * .5); }
  for (let s = 0; s < 2; s++) { const A = p.arms[s]; if (A.name) { ARMS[A.name](a.set(0, 0, 0), k, s ? 1 : -1, p, time, f, rig); rig.curl(f, s, T.g, T.g2, T.th, T.pin, T.over); } else rig.curl(f, s, .16 + .5 * run, .34 + .5 * run, .24, -1, REST); }      // half closed, as a hand is when nobody thinks of it
  rig.fk(f); if (sit < 1) rig.ground(f, 1 - sit);
  if (sit > .003) { const Y = (p.seat ? p.seatY = p.seat.y : p.seatY || .45) + .095 * k, dy = (Y - f.P[1]) * sit, dx = (-J[0] - .03 - f.R.x) * sit; for (let i = 0; i < f.P.length; i += 3) { f.P[i] += dx; f.P[i + 1] += dy; } for (let s = 0; s < 2; s++) { const l = LEG[s], sd = s ? 1 : -1; rig.reach(f, 1, s, f.P[0] + (.45 + (p.feet || 0)) * k, J[3 * (l + 2) + 1], sd * .10 * k, sit, pole.set(.9, .8, sd * .12), ID); } }
  if (p.lift) for (let i = 1; i < f.P.length; i += 3) f.P[i] += p.lift;
  for (let s = 0; s < 2; s++) {
    const A = p.arms[s], i = ARM[s] + 1, free = A.name === 'pockets' && !p.inside && BAGS[f.v.name] === (s ? 1 : -1); if (A.name && !free) { a.set(f.P[3 * i], f.P[3 * i + 1], f.P[3 * i + 2]); ARMS[A.name](a, k, s ? 1 : -1, p, time, f, rig); let w = T.a; if (T.q) { a.set(T.d[0], T.d[1], T.d[2]); b.set(T.n[0], T.n[1], T.n[2]); w = rig.handQ(f, s, a.x, a.y, a.z, b.x, b.y, b.z, hq); } rig.reach(f, 0, s, T.x, T.y, T.z, 1, pole.set(T.e[0], T.e[1], T.e[2]), w, T.hold); }
    else { const w = (BAGS[f.v.name] === (s ? 1 : -1) ? 1 - run : 1 - p.mv) * (1 - sit); if (w > .01) { a.set(f.P[3 * i], f.P[3 * i + 1], f.P[3 * i + 2]); ARMS.hang(a, k, s ? 1 : -1, p, time, f, rig); rig.reach(f, 0, s, T.x, T.y, T.z, w, pole.set(T.e[0], T.e[1], T.e[2]), T.a, null); }
      const u = (1 - w) * p.mv * (1 - sit); if (u > .01 && !((p.dist || 0) > 45)) { const P = f.P, j = 3 * i, d = 3 * i + 6, mx = (P[j] + P[d]) / 2, my = (P[j + 1] + P[d + 1]) / 2, mz = (P[j + 2] + P[d + 2]) / 2; pole.set(P[j + 3] - mx - .09 * k, P[j + 4] - my - .03 * k, P[j + 5] - mz + (s ? .035 : -.035) * k); rig.reach(f, 0, s, P[d], P[d + 1], P[d + 2], u, pole.normalize(), LOOSE, null); } }      // walking: the arm swings as recorded, the hand hangs loose in line with it instead of held out flat; the man who was recorded waiting had his hands on his hips
    if (A.w < 1 && A.from) { rig.ease(f, i, A.from, A.w * A.w * (3 - 2 * A.w)); }                             // from whatever the arm was doing to what it does now, joint by joint
  }
  rig.commit(f);
}
/* the recorded waiting is by somebody restless; keep the rhythm, lose most of the lean */
const CALM = [0, .75, 1, .7, 2, .7, 3, .7, 4, .55, 5, .5, 20, .6, 21, .5, 22, .6, 24, .6, 25, .5, 26, .6];
function calm(f) { const L = f.L; f.R.x *= .4; f.R.z *= .4; for (let q = 0; q < CALM.length; q += 2) { const i = 4 * CALM[q], k = 1 - CALM[q + 1], w = L[i + 3] < 0 ? -1 : 1; let x = L[i] * w * k, y = L[i + 1] * w * k, z = L[i + 2] * w * k, u = L[i + 3] * w * k + CALM[q + 1]; const n = 1 / hyp(x, y, z, u); L[i] = x * n; L[i + 1] = y * n; L[i + 2] = z * n; L[i + 3] = u * n; } }
export const figureMatrix = (x, y, z, h, out = M) => { const C = Math.cos(h), S = Math.sin(h); return out.set(C, 0, S, x, 0, 1, 0, y, -S, 0, C, z, 0, 0, 0, 1); };       // three.js position, heading h

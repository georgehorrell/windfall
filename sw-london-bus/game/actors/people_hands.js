/* The driver's own two hands, seen only in the cab. Built by tools/people_hands.py: 21 bones an arm, one left arm stored and mirrored for the right, one draw call.
   Everything is solved on the left side of a frame whose origin is the middle of the steering wheel (axes as the bus body: x forward, y up, z right); the shader mirrors z for the right arm.
   The grip is worked out once, for places every 5 degrees along the rim: hand turned about the rim, rim lying slantwise across the palm, wrist and elbow kept inside what a body can do, then each finger
   joint closed until the skin meets the rim. Per frame only a blend between two places and one pass down the bones is left. */
import * as THREE from 'three';
import { gz } from '../core/data.js';
import { tex } from '../core/assets.js';
import { clamp, lerp } from '../core/geo.js';
const DEG = Math.PI / 180, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), S = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export const T0 = -40, T1 = 110, DT = 5, HOME = 36;                                   // places along the rim, degrees above the horizontal through the hub
const UP = 0, F1 = 1, F2 = 2, HAND = 3, TH = 6, ROW = 30;
/* one row of the table: hand quaternion 0-3, wrist 4-6, elbow 7-9, finger bends 10-21 (index, middle, ring, little x 3), spreads 22-25, thumb: three turns of the root and two bends 26-30 */
const ROWS = ROW + 1, RIM = { a: .0145, b: .0165 };

export class Hands {
  constructor() { this.dq = new Float32Array(42 * 8); this.G = Array.from({ length: 21 }, Q); this.P = Array.from({ length: 21 }, () => V()); this.row = [new Float64Array(ROWS), new Float64Array(ROWS)]; }
  async load(bus, wheel) {
    const [buf, map, nrm] = await Promise.all([gz('assets/people/hands.bin.gz'), tex('assets/people/hands_c.webp', { repeat: false, aniso: 8 }), tex('assets/people/hands_n.webp', { srgb: false, repeat: false, aniso: 4 })]);
    this.parse(buf); this.mesh = this.build(map, nrm, bus); this.setWheel(wheel.tilt, wheel.radius); return this;
  }
  parse(buf) {
    const n = new DataView(buf).getUint32(0, true), H = this.H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), o = 4 + n, nv = H.nv, at = (T, k, c) => new T(buf.slice(o + H.at[k], o + H.at[k] + c * T.BYTES_PER_ELEMENT));
    this.D = { p: at(Int16Array, 'p', nv * 3), n: at(Int8Array, 'n', nv * 3), uv: at(Uint16Array, 'uv', nv * 2), si: at(Uint8Array, 'si', nv * 4), sw: at(Uint8Array, 'sw', nv * 4), m: at(Uint8Array, 'm', nv), c: at(Uint8Array, 'c', nv * 3), ix: at(Uint16Array, 'ix', H.ni) }; if (H.grip) this.D.sh = at(Uint8Array, 'sh', nv);
    const d = V(...H.d), l = V(...H.l), p = V(...H.p), J = this.J = H.J.map(a => V(...a)); this.tip = H.tip.map(a => V(...a)); this.hinge = H.hinge.map(f => f.map(a => V(...a).normalize())); this.ax = { d, l, p }; this.q0 = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(d, l, p)).invert();
    this.fd = J[3].clone().sub(J[1]).normalize(); this.ud = J[1].clone().sub(J[0]).normalize(); this.Lf = J[3].distanceTo(J[1]); this.Lu = J[1].distanceTo(J[0]); this.shade = new Uint8Array(nv * 4).fill(255); for (let i = 0; i < nv; i++) this.shade[2 * i + 1] = 0; return this;
  }
  /* skin points used to feel for the rim, grouped by bone, relative to the bone's joint */
  samples() {
    const { D, H, J } = this, p = this.ax.p;
    const T = Array.from({ length: 21 }, () => []), P = [], a = V(), n = V(), nail = H.nail.map(x => V(...x));
    for (let i = 0; i < H.skin; i++) {
      const b = D.si[4 * i]; if (D.sw[4 * i] < 140) { if (b < HAND) continue; } a.set(D.p[3 * i], D.p[3 * i + 1], D.p[3 * i + 2]).divideScalar(40000); n.set(D.n[3 * i], D.n[3 * i + 1], D.n[3 * i + 2]).normalize();
      if (b >= TH) { const f = (b - TH) / 3 | 0, dn = (b - TH) % 3 || f === 0 ? -n.dot(nail[f]) : n.dot(p); if (dn > -.15 && D.sw[4 * i] > 150) T[b].push(a.clone().sub(J[b])); if (f && (b - TH) % 3 === 0 && n.dot(p) > .35) P.push(a.clone()); } else if (b >= HAND && n.dot(p) > .35) P.push(a.clone());
    }
    const few = L => L.filter((_, i) => i % Math.ceil(L.length / 40) === 0); this.touch = T.map(L => L.length ? few(L) : L); this.palm = P.filter((_, i) => i % Math.ceil(P.length / 90) === 0);
  }
  build(map, nrm, bus) {
    const { D, H } = this, nv = H.nv, g = new THREE.BufferGeometry(), two = (T, a, w, f) => { const r = new T(a.length * 2); r.set(a); r.set(a, a.length); if (f) f(r); return r; }, pos = new Float32Array(nv * 6); for (let i = 0; i < nv * 3; i++) pos[i] = pos[nv * 3 + i] = D.p[i] / 40000;
    const n4 = (a, w) => { const r = new a.constructor(nv * 4); for (let i = 0; i < nv; i++) for (let k = 0; k < w; k++) r[4 * i + k] = a[w * i + k]; return r; }, c = n4(D.c, 3); for (let i = 0; i < nv; i++) c[4 * i + 3] = D.m[i] * 60;
    const nn = new Int8Array(nv * 6), ix = new Uint16Array(H.ni * 2); nn.set(D.n); nn.set(D.n, nv * 3); for (let i = 0; i < H.ni; i += 3) { ix[i] = D.ix[i]; ix[i + 1] = D.ix[i + 1]; ix[i + 2] = D.ix[i + 2]; ix[H.ni + i] = D.ix[i] + nv; ix[H.ni + i + 1] = D.ix[i + 2] + nv; ix[H.ni + i + 2] = D.ix[i + 1] + nv; }
    // hands and cuffs first, then the sleeves: from outside only the first part is drawn, on the wrists of the seated figure
    { const N = H.ni * 2, own = t => { for (let k = 0; k < 3; k++) if (D.si[4 * (ix[t + k] % nv)] < F2) return false; return true; }, a = [], z = []; for (let t = 0; t < N; t += 3) (own(t) ? a : z).push(ix[t], ix[t + 1], ix[t + 2]); this.short = a.length; ix.set(a); ix.set(z, a.length); }
    const A = (k, a, w, z) => g.setAttribute(k, new THREE.BufferAttribute(a, w, z)); A('position', pos, 3); A('normal', nn, 3, true); A('uv', two(Uint16Array, D.uv), 2, true); A('aSi', two(Uint8Array, D.si), 4); A('aSw', two(Uint8Array, D.sw), 4, true); A('aCol', two(Uint8Array, c), 4, true); A('aShade', this.shade, 2, true); g.setIndex(new THREE.BufferAttribute(ix, 1));
    const U = this.U = { uB: { value: this.dq }, uOpen: { value: new THREE.Vector2() }, uOver: { value: 0 }, uAmb: bus?.U?.ambIn || { value: .62 }, uFill: bus?.U?.fillCab || { value: new THREE.Color(.05, .0465, .041) } };
    const PARS = /* glsl */`attribute vec4 aSi; attribute vec4 aSw; attribute vec4 aCol; attribute vec2 aShade; uniform vec4 uB[84]; uniform vec2 uOpen; uniform float uOver; varying vec4 vCol; varying float vShade; varying vec2 vRaw;
      vec3 turn(vec4 q, vec3 v){ return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }`;
    const m = this.mat = new THREE.MeshStandardMaterial({ map, normalMap: nrm, normalScale: new THREE.Vector2(1.3, 1.3), roughness: 1, metalness: 0 }); m.customProgramCacheKey = () => 'hands';
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + PARS)
        .replace('#include <beginnormal_vertex>', /* glsl */`int arm = aShade.y > .5 ? 42 : 0; float side = aShade.y > .5 ? -1. : 1.; vec4 qr = vec4(0.), qd = vec4(0.), q0 = uB[(arm + 2 * int(aSi.x + .5))];
          for(int k = 0; k < 4; k++){ float w = aSw[k]; if(w > 0.){ int b = arm + 2 * int(aSi[k] + .5); vec4 r = uB[b]; if(dot(r, q0) < 0.) w = -w; qr += w * r; qd += w * uB[b + 1]; } } float ql = 1. / length(qr); qr *= ql; qd *= ql;
          vec3 objectNormal = turn(qr, normal); objectNormal.z *= side; vCol = aCol; vShade = aCol.a < .4 ? mix(aShade.x, max(aShade.x, .84), aShade.y > .5 ? uOpen.y : uOpen.x) : aShade.x; vRaw = uv;`)
        .replace('#include <begin_vertex>', 'vec3 transformed = turn(qr, position) + 2. * (qr.w * qd.xyz - qd.w * qr.xyz + cross(qr.xyz, qd.xyz)); transformed.z *= side;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nif(uOver > 0. && aCol.a > .4 && aCol.a < .6){ vec4 cz = projectionMatrix * (mvPosition + vec4(0., 0., uOver, 0.)); gl_Position.z = cz.z / cz.w * gl_Position.w; }');      // on the figure two layers of coat lie on each other: this one always wins, or they show through in patches
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vCol; varying float vShade; varying vec2 vRaw; uniform float uAmb; uniform vec3 uFill;')
        .replace('#include <map_fragment>', /* glsl */`float mt = vCol.a * 4.25, cloth = step(1.5, mt), isNail = (1. - cloth) * smoothstep(.5, .9, mt), skin = 1. - cloth; vec3 col = vCol.rgb * vCol.rgb;
          if(cloth > .5){ vec2 w = vec2(vRaw.x * 180., vRaw.y * 700.); float fd = 1. - smoothstep(.25, .8, max(length(dFdx(w)), length(dFdy(w)))); float tw = sin((w.x + w.y) * 6.2832) * .5 + .5; col *= mix(1., .8 + .4 * tw, fd * (mt > 2.5 ? .0 : 1.)); diffuseColor.rgb = col; } else diffuseColor *= texture2D(map, vMapUv);`)
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nif(cloth > .5){ material.specularF90 = .15; material.specularColorBlended *= .6; }')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = cloth > .5 ? .92 : mix(.50, .26, isNail);')
        .replace('#include <normal_fragment_maps>', 'if(cloth < .5){\n#include <normal_fragment_maps>\n}')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= uAmb; reflectedLight.indirectSpecular *= uAmb;')
        .replace('#include <aomap_fragment>', /* glsl */`{ float rim = smoothstep(.02, .22, dot(nonPerturbedNormal, normalize(vViewPosition))); reflectedLight.directSpecular *= rim; reflectedLight.directDiffuse *= mix(.1, 1., rim); } { vec3 wn = inverseTransformDirection(normal, viewMatrix); reflectedLight.indirectDiffuse += diffuseColor.rgb * uFill * (.80 + .20 * wn.y); float sh = vShade * vShade;
          reflectedLight.indirectDiffuse *= mix(vec3(sh), pow(vec3(sh + .001), vec3(.74, 1., 1.05)), skin); reflectedLight.indirectSpecular *= sh * sh * mix(.35, .8, skin); reflectedLight.directDiffuse *= mix(.35, 1., sh); reflectedLight.directSpecular *= sh * mix(.4, 1., skin); }`);
    };
    const M = new THREE.Mesh(g, m); M.name = 'driverHands'; g.boundingSphere = new THREE.Sphere(V(-.15, .05, 0), .75); M.receiveShadow = true; M.castShadow = false; M.visible = false; return M;
  }

  /* ---- the wheel. tilt in radians, radius to the middle of the rim */
  setWheel(tilt, R) { this.R = R; this.X = V(0, 0, 1); this.N = V(-Math.sin(tilt), Math.cos(tilt), 0); this.Y = V().crossVectors(this.N, this.X); const g = this.H.grip, n = this.H.nv;
    if (g && Math.abs(g.tilt - tilt) < 1e-4 && Math.abs(g.R - R) < 1e-4) { this.tab = Float64Array.from(g.tab, v => v / 1e4); for (let i = 0; i < n; i++) this.shade[2 * i] = this.shade[2 * (n + i)] = this.D.sh[i]; }          // worked out ahead by tools/people_hands.py
    else { this.samples(); this.table(); this.shadeAt(HOME); }
    if (this.mesh) this.mesh.geometry.attributes.aShade.needsUpdate = true; }
  dist(q) { const a = q.z, b = q.x * this.Y.x + q.y * this.Y.y, c = q.x * this.N.x + q.y * this.N.y, r = Math.hypot(a, b) - this.R, k = Math.hypot(r / RIM.a, c / RIM.b); return k < 1e-6 ? -RIM.a : (k - 1) * Math.hypot(r, c) / k; }
  /* the hand on the rim for four numbers: turn about the rim, slant of the rim across the palm, wrist extension, wrist bend towards the little finger */
  place(t, x, out) {
    const [phi, al, ext, dev] = x, c = Math.cos(t), s = Math.sin(t), { X, Y, N } = this, o = out; o.R.set(0, 0, 0).addScaledVector(X, -c).addScaledVector(Y, s); o.T.set(0, 0, 0).addScaledVector(X, s).addScaledVector(Y, c);
    o.p.copy(o.R).multiplyScalar(-Math.cos(phi)).addScaledVector(N, -Math.sin(phi)); o.b.crossVectors(o.T, o.p); const ca = Math.cos(al), sa = Math.sin(al); o.l.copy(o.T).multiplyScalar(ca).addScaledVector(o.b, -sa); o.d.copy(o.T).multiplyScalar(sa).addScaledVector(o.b, ca);
    o.q.setFromRotationMatrix(o.m.makeBasis(o.d, o.l, o.p)).multiply(this.q0); o.c.copy(o.R).multiplyScalar(this.R);
    o.f.copy(o.d).multiplyScalar(Math.cos(dev) * Math.cos(ext)).addScaledVector(o.l, Math.sin(dev) * Math.cos(ext)).addScaledVector(o.p, Math.sin(ext)); return o;
  }
  /* slide the hand along the palm's direction until the skin of the palm rests on the rim */
  seat(o) { let a = .0, b = .075; const q = V(), test = h => { let m = 9; for (const s of this.palm) { q.copy(s).applyQuaternion(o.q).add(o.c).addScaledVector(o.d, -CD).addScaledVector(o.p, -h); const d = this.dist(q); if (d < m) m = d; } return m; }; for (let i = 0; i < 12; i++) { const h = (a + b) / 2; if (test(h) > -.0022) b = h; else a = h; } o.h = b; o.w.copy(o.c).addScaledVector(o.d, -CD).addScaledVector(o.p, -b); o.e.copy(o.w).addScaledVector(o.f, -this.Lf); return o; }
  pron(o) { const u = V().copy(o.e).sub(SH).normalize(), a = u.negate().addScaledVector(o.f, -u.dot(o.f)).normalize(), l = V().copy(o.l).addScaledVector(o.f, -o.l.dot(o.f)).normalize(); return Math.atan2(V().crossVectors(l, a).dot(o.f), a.dot(l)) / DEG; }
  cost(o, x, near) {
    const e = x[2] / DEG, u = x[3] / DEG, al = x[1] / DEG, over = (v, m, w) => { v = Math.abs(v) - m; return v > 0 ? v * v * w : 0; }; let c = (e - 8) ** 2 * .02 + over(e, 20, 1) + (u - 8) ** 2 * .02 + over(u - 4, 14, 1) + (al - 27) ** 2 * .02 + over(al - 23, 15, 1);
    o.w.copy(o.c).addScaledVector(o.d, -CD).addScaledVector(o.p, -.022); o.e.copy(o.w).addScaledVector(o.f, -this.Lf); c += o.e.distanceToSquared(ELB) * 900 + over((o.e.distanceTo(SH) - .30) * 100, 4, 1) + over(this.pron(o), 70, .3);
    for (let i = 0; i < 6; i++) { const k = .25 + i * .15, d = this.dist(QV.copy(o.w).addScaledVector(o.f, -this.Lf * k)) - lerp(.036, .050, k) - .004; if (d < 0) c += d * d * 4e5; }          // the sleeve stays off the rim
    if (near) for (let i = 0; i < 4; i++) c += ((x[i] - near[i]) / DEG) ** 2 * .03; return c;
  }
  table() {
    const n = (T1 - T0) / DT + 1, tab = this.tab = new Float64Array(n * ROWS), o = this.o = { R: V(), T: V(), p: V(), b: V(), l: V(), d: V(), f: V(), c: V(), w: V(), e: V(), q: Q(), m: new THREE.Matrix4(), h: 0 }, X = new Array(n), i0 = Math.round((HOME - T0) / DT), solve = (i, x, near) => { const t = (T0 + i * DT) * DEG; return X[i] = nelder(x, y => this.cost(this.place(t, y, o), y, near), near ? 90 : 400, .12); };
    let best = null; for (const phi of [.2, .7, 1.2]) for (const u of [0, .3]) { const x = solve(i0, [phi, .5, .1, u]), c = this.cost(this.place(HOME * DEG, x, o), x); if (!best || c < best.c) best = { c, x }; } X[i0] = best.x; for (let i = i0 + 1; i < n; i++) solve(i, X[i - 1], X[i - 1]); for (let i = i0 - 1; i >= 0; i--) solve(i, X[i + 1], X[i + 1]);
    const Y = X.map((x, i) => x.map((_, k) => { let s = 0, w = 0; for (let j = -2; j <= 2; j++) { const q = X[clamp(i + j, 0, n - 1)], g = Math.exp(-j * j / 2); s += q[k] * g; w += g; } return s / w; })); this.info = []; let th = [0, 0, 0, .1, .1];
    const raw = []; for (let i = 0; i < n; i++) { this.seat(this.place((T0 + i * DT) * DEG, Y[i], o)); const r = new Float64Array(ROWS); o.q.toArray(r, 0); o.w.toArray(r, 4); o.e.toArray(r, 7); this.wrap(r); raw.push(r); this.info.push({ t: T0 + i * DT, turn: Y[i][0] / DEG, slant: Y[i][1] / DEG, ext: Y[i][2] / DEG, dev: Y[i][3] / DEG, bend: Math.acos(clamp(o.f.dot(o.d), -1, 1)) / DEG, pron: this.pron(o), elbow: o.e.toArray(), wrist: o.w.toArray() }); }
    for (let i = i0; i < n; i++) th = this.thumb(raw[i], th, (T0 + i * DT) * DEG, i === i0); th = Array.from(raw[i0].subarray(26, 31)); for (let i = i0 - 1; i >= 0; i--) th = this.thumb(raw[i], th, (T0 + i * DT) * DEG);
    for (let i = 0; i < n; i++) for (let k = 0; k < ROWS; k++) { let s = 0, w = 0; if (k < 10) s = raw[i][k], w = 1; else for (let j = -1; j <= 1; j++) { const g = j ? .35 : 1; s += raw[clamp(i + j, 0, n - 1)][k] * g; w += g; } tab[i * ROWS + k] = s / w; }
    for (let i = 1; i < n; i++) { let d = 0; for (let k = 0; k < 4; k++) d += tab[i * ROWS + k] * tab[(i - 1) * ROWS + k]; if (d < 0) for (let k = 0; k < 4; k++) tab[i * ROWS + k] *= -1; }
  }
  /* close the fingers: all joints turn together, and a joint stops when anything beyond it touches */
  wrap(r) {
    const RATE = [.75, 1.05, .62], LIM = [82 * DEG, 100 * DEG, 58 * DEG], q = V(), pw = V(...this.H.p).applyQuaternion(QA.fromArray(r, 0)), w0 = V(r[4], r[5], r[6]);
    for (let f = 1; f < 5; f++) {
      r[22 + f - 1] = [0, .05, .02, -.02, -.06][f]; const a = [0, 0, 0], open = [1, 1, 1], b = TH + 3 * f, k = 10 + 3 * (f - 1);
      for (let step = 0; step < 150 && (open[0] || open[1] || open[2]); step++) {
        for (let j = 0; j < 3; j++) if (open[j]) { a[j] += RATE[j] * 1.1 * DEG; if (a[j] > LIM[j]) { a[j] = LIM[j]; open[j] = 0; } r[k + j] = a[j]; } this.fk(r, f);
        for (let j = 2; j >= 0; j--) { let hit = 0; for (const s of this.touch[b + j]) { q.copy(s).applyQuaternion(this.G[b + j]).add(this.P[b + j]); if (this.dist(q) < -.0009) { hit = 1; break; } if (j === 2 && step > 40 && q.sub(w0).dot(pw) < .012 && q.dot(q) < .0225) { hit = 2; break; } } if (hit) for (let i = 0; i <= j; i++) open[i] = 0; if (hit === 2) open[2] = 0; }
      }
    }
  }
  /* the thumb lies along the rim, pad down */
  thumb(r, x0, t, first) {
    const T = V(), R = V(), pad = V(), q = V(), d = V(), cost = x => {
      for (let i = 0; i < 5; i++) r[26 + i] = x[i]; this.fk(r, 0); let c = 0; const m = [9, 9, 9]; for (let j = 0; j < 3; j++) for (const s of this.touch[TH + j]) { const e = this.dist(q.copy(s).applyQuaternion(this.G[TH + j]).add(this.P[TH + j])); if (e < m[j]) m[j] = e; }
      c += Math.max(0, -.0008 - m[2]) ** 2 * 6e6 + Math.max(0, m[2] + .0004) ** 2 * 2.5e6 + Math.max(0, -.0008 - m[1]) ** 2 * 6e6 + Math.max(0, m[1] - .003) ** 2 * 2e5 + Math.max(0, -.003 - m[0]) ** 2 * 3e6;
      pad.copy(this.tip[0]).lerp(this.J[TH + 2], .45).sub(this.J[TH + 2]).applyQuaternion(this.G[TH + 2]).add(this.P[TH + 2]); this.near(pad, q); R.copy(q).normalize(); T.crossVectors(R, this.N); if (T.dot(this.Y) * Math.cos(t) + T.dot(this.X) * Math.sin(t) < 0) T.negate();            // the rim's direction and its middle where the thumb lies
      pad.sub(q).normalize(); c += (1 - pad.dot(this.N) * .82 + pad.dot(R) * .57) * 5;
      d.copy(this.tip[0]).sub(this.J[TH + 2]).normalize().applyQuaternion(this.G[TH + 2]); c += (1 - d.dot(T)) * 14; const u = V(...this.H.nail[0]).applyQuaternion(this.G[TH + 2]); c += (1 - u.dot(this.N)) * 1.2;            // along the rim, nail towards the driver
      c += x[0] * x[0] * 2 + x[1] * x[1] * 2 + x[2] * x[2] * 3.5 + (x[3] - .15) ** 2 * 3 + (x[4] - .2) ** 2 * 3; const ov = (v, a, b) => v < a ? (a - v) ** 2 * 200 : v > b ? (v - b) ** 2 * 200 : 0; return c + ov(x[0], -.75, .75) + ov(x[1], -.75, .75) + ov(x[2], -.6, .6) + ov(x[3], -.12, .8) + ov(x[4], -.25, 1.1);
    };
    let x = nelder(x0, cost, first ? 500 : 110, .15); if (first) for (const s of [[.5, 0, 0, .2, .3], [-.5, 0, 0, .2, .3], [0, .5, 0, .2, .3], [0, -.5, 0, .2, .3]]) { const y = nelder(s, cost, 400, .2); if (cost(y) < cost(x)) x = y; } this.thumbCost = cost(x); return x;
  }
  hang(b, p) { const { J, G, P } = this; P[b].copy(J[b]).sub(J[p]).applyQuaternion(G[p]).add(P[p]); }
  /* bones from a row. only: just that finger (while solving) */
  fk(r, only = -1) {
    const { G, P, hinge } = this; G[HAND].fromArray(r, 0).normalize(); P[HAND].set(r[4], r[5], r[6]);
    if (only < 0) {
      const e = VA.set(r[7], r[8], r[9]), f = VB.copy(P[HAND]).sub(e).normalize(), u = VC.copy(e).sub(SH).normalize(); QA.copy(G[HAND]); QB.setFromUnitVectors(VD.copy(this.fd).applyQuaternion(QA), f).multiply(QA);        // the hand's own turn with the wrist straightened
      G[UP].setFromUnitVectors(this.ud, u); QA.setFromUnitVectors(VD.copy(this.fd).applyQuaternion(G[UP]), f).multiply(G[UP]); G[F1].copy(QA).slerp(QB, .3); G[F2].copy(QA).slerp(QB, .8); P[F1].copy(e); P[F2].copy(e).addScaledVector(f, this.Lf / 2); P[UP].copy(e).addScaledVector(u, -this.Lu);
    }
    for (let b = 4; b < 6; b++) { const k = b - 3; QA.setFromAxisAngle(hinge[2 + k][0], (r[10 + 3 * (k + 1)] || 0) * (k === 1 ? .07 : .14)); G[b].copy(G[HAND]).multiply(QA); this.hang(b, HAND); }
    for (let f = 0; f < 5; f++) {
      if (only >= 0 && f !== only) continue; const b = TH + 3 * f, p = f < 3 ? HAND : f + 1;
      if (!f) { G[b].copy(G[HAND]).multiply(QA.setFromAxisAngle(this.ax.p, r[26])).multiply(QA.setFromAxisAngle(this.ax.l, r[27])).multiply(QA.setFromAxisAngle(this.ax.d, r[28])); this.hang(b, HAND); G[b + 1].copy(G[b]).multiply(QA.setFromAxisAngle(hinge[0][1], r[29])); this.hang(b + 1, b); G[b + 2].copy(G[b + 1]).multiply(QA.setFromAxisAngle(hinge[0][2], r[30])); this.hang(b + 2, b + 1); continue; }
      const k = 10 + 3 * (f - 1); G[b].copy(G[p]).multiply(QA.setFromAxisAngle(this.ax.p, r[21 + f])).multiply(QA.setFromAxisAngle(hinge[f][0], r[k])); this.hang(b, p); for (let j = 1; j < 3; j++) { G[b + j].copy(G[b + j - 1]).multiply(QA.setFromAxisAngle(hinge[f][j], r[k + j])); this.hang(b + j, b + j - 1); }
    }
  }
  /* dual quaternions of one arm for the shader: rest position -> posed position */
  commit(arm) { const D = this.dq; for (let b = 0, o = arm * 168; b < 21; b++, o += 8) { const q = this.G[b], t = VA.copy(this.J[b]).applyQuaternion(q).negate().add(this.P[b]); D[o] = q.x; D[o + 1] = q.y; D[o + 2] = q.z; D[o + 3] = q.w; D[o + 4] = .5 * (t.x * q.w + t.y * q.z - t.z * q.y); D[o + 5] = .5 * (-t.x * q.z + t.y * q.w + t.z * q.x); D[o + 6] = .5 * (t.x * q.y - t.y * q.x + t.z * q.w); D[o + 7] = -.5 * (t.x * q.x + t.y * q.y + t.z * q.z); } }
  /* the grip at a place on the rim (degrees), blended from the table into row r */
  at(t, r) { const f = clamp((t - T0) / DT, 0, (T1 - T0) / DT - .001), i = f | 0, k = f - i, a = i * ROWS, T = this.tab; for (let j = 0; j < ROWS; j++) r[j] = T[a + j] * (1 - k) + T[a + ROWS + j] * k; return r; }
  /* t: place in degrees, open 0 closed .. 1 let go, lift: metres off the rim, live: small idle movement (radians) */
  outside(on) { this.U.uOver.value = on ? .014 : 0; this.mesh.geometry.setDrawRange(0, on ? this.short : Infinity); }
  /* elbow: where it really is [x, y, z of the wheel's frame, left side], if the arm belongs to somebody */
  pose(arm, t, open, live, time, elbow = null) {
    const r = this.at(t, this.row[arm]); if (elbow) { VA.set(elbow[0] - r[4], elbow[1] - r[5], elbow[2] - r[6]).setLength(this.Lf); r[7] = r[4] + VA.x; r[8] = r[5] + VA.y; r[9] = r[6] + VA.z; } QC.fromArray(r, 0).normalize(); if (this.U) this.U.uOpen.value.setComponent(arm, open);
    if (open > 0) {
      const p = VE.copy(this.ax.p).applyQuaternion(QC), l = VF.copy(this.ax.l).applyQuaternion(QC), k = S(.30, 1, open) * .030; for (let j = 0; j < 3; j++) { const m = -p.getComponent(j) * k; r[4 + j] += m; r[7 + j] += m * .4; }
      QC.premultiply(QD.setFromAxisAngle(l, -open * .05)); QC.toArray(r, 0);
      for (let f = 0; f < 4; f++) { const o = S(0, .62, open - f * .04); r[10 + 3 * f] = lerp(r[10 + 3 * f], r[10 + 3 * f] * .35 + .10, o); r[11 + 3 * f] = lerp(r[11 + 3 * f], .62 + f * .05, o); r[12 + 3 * f] = lerp(r[12 + 3 * f], .30, o); } r[26] += .10 * open; r[29] -= .04 * open;          // the thumb only swings a little: straightened, its tip would dig into the rim
    }
    if (live) for (let f = 0; f < 4; f++) { const w = Math.sin(time * (.43 + f * .07) + f * 1.9 + arm * 2.3) * Math.sin(time * .19 + f + arm); r[10 + 3 * f] -= Math.max(0, w) * live * .05; r[11 + 3 * f] -= Math.max(0, w) * live * .03; } if (live) r[30] += Math.sin(time * .37 + arm * 1.7) * .02 * live;
    this.fk(r); this.commit(arm);
  }
  /* soft shade between the fingers, under the palm and inside the cuff: every vertex against the bones as capsules and against the rim, once, for the home grip */
  shadeAt(t) {
    const { D, H, G, P } = this, r = this.at(t, new Float64Array(ROWS)); this.fk(r); this.commit(0); const C = [], rad = [.011, .0098, .0098, .0095, .0083]; for (let f = 0; f < 5; f++) for (let j = 0; j < 3; j++) { const b = TH + 3 * f + j, e = j < 2 ? P[b + 1].clone() : this.tip[f].clone().sub(this.J[b]).applyQuaternion(G[b]).add(P[b]); C.push({ b, a: P[b].clone(), e, r: rad[f] * (j ? .92 : 1) }); }
    const w = P[HAND]; for (const f of [2, 4]) C.push({ b: HAND, a: w.clone(), e: P[TH + 3 * f].clone(), r: .014 }); const v = V(), n = V(), c = V(), q = Q(), k = V();
    for (let i = 0; i < H.nv; i++) {
      const b = D.si[4 * i]; q.copy(G[b]); v.set(D.p[3 * i], D.p[3 * i + 1], D.p[3 * i + 2]).divideScalar(40000).sub(this.J[b]).applyQuaternion(q).add(P[b]); n.set(D.n[3 * i], D.n[3 * i + 1], D.n[3 * i + 2]).normalize().applyQuaternion(q); let a = 1;
      if (D.m[i] < 2) for (const s of C) { if (s.b === b || Math.abs(s.b - b) === 1 && b >= TH && (Math.min(s.b, b) - TH) % 3 < 2 || s.b === HAND && b < TH || s.b === HAND && (b - TH) % 3 === 0) continue; k.copy(s.e).sub(s.a); const h = clamp(c.copy(v).sub(s.a).dot(k) / k.lengthSq(), 0, 1); c.copy(s.a).addScaledVector(k, h).sub(v); const d = c.length(), R = s.r, nl = n.dot(c) / d, x = Math.min(1, R / d); a *= 1 - clamp(.5 + .5 * nl, 0, 1) * x * x * (nl > -.2 ? .85 : .3); }
      this.near(v, c).sub(v); const d = Math.max(1e-4, c.length()), nl = n.dot(c) / d, x = Math.min(1, .0155 / d); a *= 1 - clamp(nl + .15, 0, 1) * x * x * .95; if (D.m[i] >= 2) a = .25 + .75 * S(-.9, .8, n.y); if (D.m[i] === 3) a *= .9; this.shade[2 * i] = this.shade[2 * (H.nv + i)] = Math.round(Math.sqrt(clamp(a, .04, 1)) * 255);
    }
  }
  near(q, out) { const a = q.z, b = q.x * this.Y.x + q.y * this.Y.y, r = Math.hypot(a, b) || 1; return out.set(0, 0, 0).addScaledVector(this.X, a / r * this.R).addScaledVector(this.Y, b / r * this.R); }
}
const CD = .080, SH = V(-.47, .20, -.20), ELB = V(-.30, -.02, -.27), QV = V(), VA = V(), VB = V(), VC = V(), VD = V(), VE = V(), VF = V(), QA = Q(), QB = Q(), QC = Q(), QD = Q();
/* Nelder-Mead, small and good enough */
function nelder(x0, f, it, step) {
  const n = x0.length; let S = [{ x: [...x0], c: f(x0) }]; for (let i = 0; i < n; i++) { const x = [...x0]; x[i] += step; S.push({ x, c: f(x) }); }
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k); for (let t = 0; t < it; t++) { S.sort((a, b) => a.c - b.c); const w = S[n], c = S[0].x.map((_, i) => { let s = 0; for (let j = 0; j < n; j++) s += S[j].x[i]; return s / n; }), tr = k => { const x = mix(c, w.x, k); return { x, c: f(x) }; }; const r = tr(-1); if (r.c < S[0].c) { const e = tr(-2); S[n] = e.c < r.c ? e : r; } else if (r.c < S[n - 1].c) S[n] = r; else { const q = tr(r.c < w.c ? -.5 : .5); if (q.c < Math.min(w.c, r.c)) S[n] = q; else for (let j = 1; j <= n; j++) { S[j].x = mix(S[0].x, S[j].x, .5); S[j].c = f(S[j].x); } } }
  S.sort((a, b) => a.c - b.c); f(S[0].x); return S[0].x;
}

// The bus as a physical object. No three.js and no DOM in here, so tools/drive_test.mjs runs exactly the same code.
// Reference point: on the ground midway along the wheelbase. Heading anticlockwise from east. Left is positive for steer, yaw and lateral g.
// pitch > 0 = nose up (three rotation.z), roll > 0 = leaning to the right / offside (three rotation.x).
import { clamp, wrapAngle } from '../core/geo.js';
/* the bus as built (assets/bus/bus.json, which wins if it differs; tools/drive_test.mjs stops if it does). Shared by the driving and the traffic. mirrorX: glass ahead of the reference point, mirrorWidth: from tip to tip; mirrors only meet what is as tall as TALL */
export const DIMS = { length: 10.8, width: 2.55, height: 3.2, wheelbase: 5.6, frontOverhang: 2.65, rearOverhang: 2.55, track: 2.12, mirrorWidth: 3.05, mirrorX: 5.78 };
export const TALL = /van|lorry|truck|tipper|delivery|bus|lamp|post|pole|sign|tree|wall|shelter/, isTall = o => TALL.test(o.kind || '') && !(o.hgt < 2);
export const G = 9.81, MPH = .44704, H = 1 / 60;
export const DMAX = .73;                                            // 42 degrees at the front axle: 21 m kerb to kerb circle
const RATIO = [0, 700, 395, 262, 188, 139, 106], F0 = 27500, P0 = 178000, ALAT = 3.1, REV = 5 * MPH;                         // 5 mph backwards
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/* what full stick asks for: grip- and comfort-limited at speed, full lock when crawling */
export const lockAt = (v, L) => Math.min(DMAX, Math.atan(ALAT * L / Math.max(1, v * v)) * 1.05 + .012);
/* pedal to deceleration, m/s2. Half pedal is a comfortable 2, the floor is an emergency stop */
export const brakeDecel = p => 1.2 * p + 1.6 * p * p + 2.6 * p * p * p;
export function brakePedal(a) { let lo = 0, hi = 1; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; brakeDecel(m) < a ? lo = m : hi = m; } return hi; }
/* Hills. Up: the drive gives the climb back while crawling, so the trigger pulls away as on the flat, and a quarter of it at speed, where the bus does slow down.
   Down: any real press of the brake first takes up the slope, all of it near walking pace, two thirds at speed: the same press stops the bus a little later than on the flat. Both as a share of the slope's pull, 0..1 */
export const climbHelp = (T, av) => smooth(.03, .16, T) * (1 - .75 * smooth(2, 8, av));
export const brakeHelp = (p, av) => smooth(.02, .14, p) * (1 - .35 * smooth(2, 8, av));

const tex = (x, y) => Math.sin(x * 2.9 + y * 1.7) * Math.sin(y * 3.3 - x * 1.1) * .0035 + Math.sin(x * .83 - y * .61) * .004 + Math.sin(x * 11 + y * 7.3) * Math.sin(y * 13 - x * 5) * .0014;

export class Sim {
  constructor(dims) { this.dims = { ...DIMS }; for (const k in dims || {}) if (typeof dims[k] === 'number' && dims[k] > 0) this.dims[k] = dims[k]; const d = this.dims; if (!dims || !dims.rearOverhang) d.rearOverhang = d.length - d.wheelbase - d.frontOverhang; this.load = 0; this.place(0, 0, 0, 0); }
  place(x, y, h, z) {
    Object.assign(this, { x, y, h, z, v: 0, a: 0, ax: 0, ay: 0, yaw: 0, delta: 0, thr: 0, brk: 0, pitch: 0, roll: 0, vz: 0, vp: 0, vr: 0, gear: 1, shift: 0, rpm: 650, loadE: 0, air: 9.6, pump: false, hand: true, hold: true, odo: 0, drag: 0, kneel: 0, settle: 0, wz: null, kinds: ['road', 'road', 'road', 'road'], brkCmd: 0, vs: 0, wk: 0, rev: false });
  }
  wheel(i, out = {}, inset = 0) { const d = this.dims, f = (i < 2 ? 1 : -1) * d.wheelbase / 2, l = (i & 1 ? -1 : 1) * (d.track / 2 - inset), c = Math.cos(this.h), s = Math.sin(this.h); out.x = this.x + c * f - s * l; out.y = this.y + s * f + c * l; return out; }   // FL FR RL RR
  local(f, l, out = {}) { const c = Math.cos(this.h), s = Math.sin(this.h); out.x = this.x + c * f - s * l; out.y = this.y + s * f + c * l; return out; }
  /* vs, wk: sideways slide (m/s, + left) and extra spin (rad/s) after a knock; the tyres scrub both off. rev: drive backwards */
  /* i: {delta (wanted road-wheel angle), throttle, brake, lock (doors open: no drive, brakes on), rev}; surf(x, y) -> {z, kind}; full = also sample the ground this step */
  step(i, surf, full = true) {
    const d = this.dims, L = d.wheelbase, m = 12000 + 75 * this.load, v = this.v, dir = i.rev ? -1 : 1; this.rev = !!i.rev;
    // steering: road wheels chase the target at a rate that falls with speed
    const lim = lockAt(v, L), want = clamp(i.delta, -DMAX, DMAX), own = i.own || 0, home = want * this.delta >= 0 && Math.abs(want) < Math.abs(this.delta), rate = .78 / (1 + Math.max(0, v - 2) * .16) * (1 - own * (home ? .45 * smooth(5, .5, Math.abs(v)) : .25 * smooth(3, 0, Math.abs(v))));   // own: how much the player has the wheel. It is heavy at a crawl, and hardly comes back by itself
    const dd = clamp((want - this.delta) * 9, -rate, rate); this.delta += dd * H; this.lock = lim;
    // pedals: the air and the torque both take a moment
    const T = i.lock ? 0 : clamp(i.throttle, 0, 1), B = i.lock ? Math.max(.4, i.brake) : clamp(i.brake, 0, 1);
    this.thr += (T - this.thr) * (1 - Math.exp(-H / (T > this.thr ? .28 : .1)));
    const pb = this.brk; this.brk += (B - this.brk) * (1 - Math.exp(-H / (B > this.brk ? .16 : .1)));
    if (T > .22 && !i.lock && this.hand && !i.keepHand) this.hand = false;
    const grade = this.wz ? clamp(((this.wz[0] + this.wz[1]) - (this.wz[2] + this.wz[3])) / 2 / L, -.15, .15) : 0, slope = -G * Math.sin(Math.atan(grade));
    const climb = Math.max(0, -dir * slope), fall = Math.max(0, (v ? Math.sign(v) : dir) * slope), up8 = Math.min(1, climb / .75), dn8 = this.thr < .06 ? Math.min(1, fall / .75) : 0;   // up8, dn8: 1 on an 8% hill
    // gearbox: hangs on to a lower gear uphill, and down a hill off the throttle
    const g0 = this.gear, up = 1330 + 620 * this.thr + 240 * up8 + 380 * dn8, dn = [0, 0, 690, 820][Math.min(3, this.gear)] + 220 * this.thr + (this.gear > 2 ? 150 * (up8 + dn8) : 0), av = Math.abs(v);
    if (this.shift > 0) this.shift -= H; else { if (this.gear < 6 && !i.rev && av * RATIO[this.gear] > up) this.gear++; else if (this.gear > 1 && av * RATIO[this.gear] < dn) this.gear--; if (this.gear !== g0) this.shift = .32; }
    const slip = 650 + this.thr * 620 * (1 - Math.min(1, av / 3)), rt = Math.max(650, slip, av * RATIO[this.gear]);
    this.rpm += (rt - this.rpm) * (1 - Math.exp(-H / .13));
    // forces
    const dip = this.shift > 0 ? .72 : 1, drive = Math.min(F0, P0 / Math.max(1, av)) * Math.pow(this.thr, 1.15) * dip * (i.rev ? .5 * clamp((REV * (.35 + .65 * this.thr) - av) / .5, 0, 1) : 1);
    const engine = this.thr < .06 ? .42 * smooth(1.2, 5, av) : 0;    // engine braking / retarder, m/s2
    const roll = .075 + .0011 * av * av * 14000 / m * .35 + this.drag + (i.rev ? av > REV ? 1.2 : 0 : v < 0 ? 1.5 : 0), soft = this.brk < .8 ? .5 + .5 * smooth(0, 1.4, av) : 1;
    const brakes = brakeDecel(this.brk) * soft + fall * brakeHelp(this.brk, av) + (this.hand ? 2.6 : 0);
    const push = dir * (drive / m + climb * climbHelp(this.thr, av)) + slope;
    let nv, res = roll + engine + brakes;
    if (av < .04 && T < .04 && B < .5) this.hold = true;             // halt brake: she stays where she stops, on any gradient
    if (this.hold && T > .04 && !i.lock && push * dir > roll) this.hold = false;
    if (av < 1e-4 && (this.hold || Math.abs(push) <= res)) nv = 0;
    else { if (this.hold && av < .04) nv = 0; else { nv = v + push * H; const r = res * H; nv = Math.abs(nv) <= r ? 0 : nv - Math.sign(nv) * r; if (dir * v >= 0 && dir * nv < 0) { nv = 0; this.hold = true; } } }   // out of breath on a hill: she stops and holds, never rolls back
    const a = (nv - v) / H; this.v = nv; this.a += (a - this.a) * (1 - Math.exp(-H / .06)); this.grade = grade;
    // bicycle about the rear axle, with a little understeer and yaw lag
    const yr = nv * Math.tan(this.delta) / (L * (1 + .0022 * nv * nv)); this.yaw += (yr - this.yaw) * (1 - Math.exp(-H * (3 + 14 / (1 + av * .25)))); if (av < .3) this.yaw = yr;
    const hm = this.h + this.yaw * H / 2, rx = this.x - Math.cos(this.h) * L / 2 + Math.cos(hm) * nv * H, ry = this.y - Math.sin(this.h) * L / 2 + Math.sin(hm) * nv * H;
    this.h = wrapAngle(this.h + this.yaw * H); this.x = rx + Math.cos(this.h) * L / 2; this.y = ry + Math.sin(this.h) * L / 2;
    if (this.vs || this.wk) { this.x -= Math.sin(this.h) * this.vs * H; this.y += Math.cos(this.h) * this.vs * H; this.h = wrapAngle(this.h + this.wk * H); this.vs -= Math.sign(this.vs) * Math.min(Math.abs(this.vs), 6.5 * H); this.wk -= Math.sign(this.wk) * Math.min(Math.abs(this.wk), 2.2 * H); }
    this.odo += nv * H;
    this.ax += (clamp(a / G, -1.2, 1.2) - this.ax) * (1 - Math.exp(-H / .12)); this.ay += (nv * this.yaw / G - this.ay) * (1 - Math.exp(-H / .12));
    this.loadE += (Math.min(1, this.thr * (1 + .5 * up8)) * (this.shift > 0 ? .55 : 1) - this.loadE) * (1 - Math.exp(-H / .1));
    // air system
    this.air -= Math.max(0, this.brk - pb) * .32; if (this.air < 8.2) this.pump = true; if (this.pump) { this.air += H * .16 * this.rpm / 900; if (this.air > 10) { this.pump = false; this.purged = (this.purged || 0) + 1; } } this.air = Math.max(5, this.air);
    // ground under each wheel, then the body on its springs
    const wz = this.wz || (this.wz = [0, 0, 0, 0].map((_, k) => { const p = this.wheel(k); return surf(p.x, p.y).z; })), wt = this.wt || (this.wt = wz.slice()), p = W;
    let hit = 0;
    if (full && av > .001 || !this.sampled) { this.sampled = true; for (let k = 0; k < 4; k++) { this.wheel(k, p); let s = surf(p.x, p.y); const was = this.kinds[k]; if (soft_(s.kind)) { const z = s.z, kd = s.kind; this.wheel(k, p, .2); s = surf(p.x, p.y); if (soft_(s.kind)) { s.z = z; s.kind = kd; } }   // the kerb raster is 0.5 m: only believe a kerb the whole tyre is over
      if (s.kind !== was) { if (soft_(s.kind) && !soft_(was)) hit = Math.max(hit, k < 2 ? 1 : .8); this.kinds[k] = s.kind; } wt[k] = s.z + (av > .05 ? tex(p.x, p.y) * (soft_(s.kind) ? 2 : 1) : 0); } }
    for (let k = 0; k < 4; k++) wz[k] += clamp(wt[k] - wz[k], -1.6 * H, 1.6 * H) + (Math.abs(wt[k] - wz[k]) > .5 ? wt[k] - wz[k] : 0);
    const zg = (wz[0] + wz[1] + wz[2] + wz[3]) / 4, pg = ((wz[0] + wz[1]) - (wz[2] + wz[3])) / 2 / L, rg = ((wz[0] + wz[2]) - (wz[1] + wz[3])) / 2 / d.track;
    const kn = this.kneel, vg = this.zg === undefined ? 0 : clamp((zg - this.zg) / H, -1, 1); this.zg = zg; this.pg = pg; this.rg = rg;
    if (Math.abs(this.z - zg) > 1) { this.z = zg; this.vz = 0; this.pitch = pg; this.roll = rg; }
    this.vz += (-95 * (this.z - (zg - kn * .045)) - 8.6 * (this.vz - vg)) * H; this.z += this.vz * H;
    const pt = pg + clamp(this.a, -6, 4) * .0085 - kn * .009, rl = rg + this.ay * G * .015 - kn * .026;
    this.vp += (-58 * (this.pitch - pt) - 6.2 * this.vp) * H; this.pitch += this.vp * H;
    this.vr += (-34 * (this.roll - rl) - 4.4 * this.vr) * H; this.roll += this.vr * H;
    return hit;                                                     // > 0: a wheel has just gone up a kerb
  }
}
const W = {}, soft_ = k => k === 'foot' || k === 'grass' || k === 'garden' || k === 'water';

/* Oriented boxes {x, y, h, len, wid}: null when apart, else {nx, ny, d} pushing a out of b. */
export function overlap(a, b) {
  const ca = Math.cos(a.h), sa = Math.sin(a.h), cb = Math.cos(b.h), sb = Math.sin(b.h), dx = a.x - b.x, dy = a.y - b.y; let best = 1e9, nx = 0, ny = 0;
  for (let k = 0; k < 4; k++) {
    const ux = k === 0 ? ca : k === 1 ? -sa : k === 2 ? cb : -sb, uy = k === 0 ? sa : k === 1 ? ca : k === 2 ? sb : cb;
    const ra = (Math.abs(ux * ca + uy * sa) * a.len + Math.abs(-ux * sa + uy * ca) * a.wid) / 2, rb = (Math.abs(ux * cb + uy * sb) * b.len + Math.abs(-ux * sb + uy * cb) * b.wid) / 2;
    const q = dx * ux + dy * uy, d = ra + rb - Math.abs(q); if (d <= 0) return null; if (d < best) { best = d; const g = q < 0 ? -1 : 1; nx = ux * g; ny = uy * g; }
  }
  return { nx, ny, d: best };
}

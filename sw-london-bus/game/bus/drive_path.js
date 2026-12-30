// Where the bus ought to be: the reference path (drive line + pulling into stops + passing parked cars), a small predictive
// steering controller used by both lane help and the autopilot, and the autopilot's right foot.
import { clamp, wrapAngle } from '../core/geo.js';
import { smooth, lockAt, DMAX, brakeDecel, brakeHelp, climbHelp, G, MPH } from './drive_sim.js';
const isPerson = k => /person|\bped|people|child|runner|walk/.test(k || '');   // not a moped
export class Track {
  constructor(route, dims) { this.nc = new Map(); this.vc = new Map(); this.surf = null; this.r = route; this.line = route.drive; this.d = dims; this.kerb = new Map(); this.avoid = []; this.dock = null; this.dockW = 0; this.user = 0; this.d1 = 0; this.d2 = 0; this.kc = new Map(); }
  /* distance from the drive line to the left and right kerb at s; 9 = no kerb within reach */
  kerbs(s, surf) {
    const k = Math.round(clamp(s, 0, this.line.length)); let e = this.kerb.get(k); if (e) return e; e = [9, 9];
    if (surf) {
      const p = this.line.at(k), h = this.line.smoothHeading(k, 2.5), nx = -Math.sin(h), ny = Math.cos(h), z = surf(p.x, p.y);
      if (!z.kind) return e; const at = o => surf(p.x + nx * o, p.y + ny * o).kind, edge = (o, g) => { for (; o < 6.5; o += .2) if (!road(at(o * g))) return o - .1; return 9; };
      if (road(z.kind)) { e[0] = edge(.3, 1); e[1] = edge(.3, -1); }
      else for (let o = .2; o < 1.7; o += .2) if (road(at(o)) && road(at(o + .6))) { e[0] = edge(o + .2, 1); e[1] = .1 - o; break; }      // the line runs over an island: keep left of it
    }
    this.kerb.set(k, e); return e;
  }
  tightAhead(s) { for (let d = -8; d < 14; d += 2) if (Math.abs(this.curv(s + d)) > .05) return true; return false; }
  bendAt(s) { let m = 0; for (let d = -4; d < 16; d += 2) { const c = this.curv(s + d); if (Math.abs(c) > Math.abs(m)) m = c; } return m; }
  curv(s) { const k = Math.round(s / 2); let c = this.kc.get(k); if (c === undefined) { const L = this.line; c = wrapAngle(L.smoothHeading(k * 2 + 3.5, 2.5) - L.smoothHeading(k * 2 - 3.5, 2.5)) / 7; this.kc.set(k, c); } return c; }
  /* where the line runs too near a kerb or island for the wheels, move over; smooth along the road */
  /* how many metres the bus can go on this lock before a wheel or a corner meets a kerb or a post, up to far */
  clearFor(sim, to, surf, far = 10) {
    const D = this.d, wb = D.wheelbase, tw = D.track / 2 + .16, bw = D.width / 2 + .06, q = {}, v = Math.max(1.5, Math.abs(sim.v)), rate = .7 / (1 + Math.max(0, v - 2) * .16) / v; let x = sim.x - Math.cos(sim.h) * wb / 2, y = sim.y - Math.sin(sim.h) * wb / 2, h = sim.h, d = sim.delta;
    for (let k = 1; k <= far; k++) {
      d += clamp(to - d, -rate, rate); const dh = Math.tan(d) / (wb * (1 + .0022 * v * v)); x += Math.cos(h + dh / 2); y += Math.sin(h + dh / 2); h += dh; const C = Math.cos(h), S = Math.sin(h);
      for (let i = 0; i < 4; i++) { const f = i < 2 ? wb : 0, l = i & 1 ? tw : -tw; if (off_(surf(x + C * f - S * l, y + S * f + C * l, q).kind)) return k - 1; }
      for (const e of this.edge || []) { const o = e.o; if (o.mode === 'loose') continue; const dx = o.x - x, dy = o.y - y, f = dx * C + dy * S, l = Math.abs(dy * C - dx * S), r = Math.max(o.len || .2, o.wid || .2) / 2; if (f > -D.rearOverhang - r && f < wb + D.frontOverhang + r && l < bw + Math.min(r, .3)) return k - 1; }
    }
    return far;
  }
  nudge(s) {
    const k = Math.floor(s), t = s - k; return this.nud(k) * (1 - t) + this.nud(k + 1) * t;
  }
  nud(k) {
    let v = this.nc.get(k); if (v !== undefined) return v; if (!this.surf) return 0; let sum = 0, w = 0, sure = true;
    const near = q => { let u = this.vc.get(q); if (u === undefined) { const e = this.kerbs(q, this.surf); if (!this.kerb.has(clamp(q, 0, Math.round(this.line.length)))) { sure = false; return 0; } const M = 1.72, l = Math.max(0, M - e[0]), r = Math.max(0, M - e[1]); u = l && r ? (e[0] - e[1]) / 2 : r - l; this.vc.set(q, u); } return u; };
    let J = 6; for (let d = -12; d <= 6; d += 2) if (Math.abs(this.curv(k + d)) > .04) J = 3;                    // on the straight the nose is at an island well before the middle is
    for (let d = -6; d <= 6; d++) { let m = 0; for (let j = -J; j <= 6; j++) { const u = near(k + d + j); if (j > J && u * this.curv(k + d) <= 0) continue; if (Math.abs(u) > Math.abs(m)) m = u; } const g = 7 - Math.abs(d); sum += m * g; w += g; }
    v = clamp(sum / w, -1.9, 1.9); if (sure) this.nc.set(k, v); return v;
  }
  /* swing out for a tight corner so that the back wheels clear the inside kerb, as far as there is road on the outside */
  wide(s) {
    if (!this.surf) return 0; const k = Math.round(s); let v = (this.wc ||= new Map()).get(k); if (v !== undefined) return v; let m = 0, w = 0; for (let d = -8; d <= 8; d++) { const g = 9 - Math.abs(d); m += g * this.curv(k + d); w += g; } const q = m / w * 13; v = Math.abs(q) < .25 ? 0 : -.4 * clamp(q, -1, 1);
    if (v) { let room = 9; for (let d = 0; d <= 10; d += 2) { room = Math.min(room, this.kerbs(k + d, this.surf)[v < 0 ? 1 : 0] - 1.72); if (!this.kerb.has(clamp(k + d, 0, Math.round(this.line.length)))) return 0; } v = Math.sign(v) * clamp(room, 0, Math.abs(v)); } this.wc.set(k, v); return v;
  }
  /* lateral shift wanted at s, before the player's own offset */
  shift(s) {
    let o = this.nudge(s) + this.wide(s); const k = this.dock;
    if (k && this.dockW > 0) o += (k.off - o) * this.dockW * smooth(k.a - k.inn, k.a, s) * (1 - smooth(k.b, k.b + 20, s));
    let m = 0; for (const q of this.avoid) { const w = smooth(q.a - 17, q.a - 6.5, s) * (1 - smooth(q.b + 6.5, q.b + 17, s)); m = q.off < 0 ? Math.min(m, q.off * w) : Math.max(m, q.off * w); }
    if (m) o = m < 0 ? Math.min(o, m) : m; if (!this.edge?.length) return o;
    const i = Math.floor(s), t = s - i, a = this.room(i), b = this.room(i + 1), lo = a[0] + (b[0] - a[0]) * t, hi = a[1] + (b[1] - a[1]) * t; return lo > hi ? (lo + hi) / 2 : clamp(o, lo, hi);
  }
  /* how far right and left the middle of the bus may be at s for its whole side to clear the posts: in a bend the body points where the back axle goes, so the nose runs wide */
  room(s) {
    let e = this.rooms.get(s); if (e) return e; e = [-9, 9]; this.rooms.set(s, e);
    for (let d = -3; d <= 8; d++) { const q = this.beside(s + d), g = d < 0 ? -.1 * (d + 1) : .1 * d; e[0] = Math.max(e[0], q[0] - g); e[1] = Math.min(e[1], q[1] + g); } return e;
  }
  beside(s) {
    let e = this.sides.get(s); if (e) return e; e = [-9, 9]; this.sides.set(s, e); const L = this.line, at = clamp(s, 0, L.length), p = L.at(at), h = L.smoothHeading(Math.max(0, at - this.d.wheelbase / 2), 2), c = Math.cos(h), q = Math.sin(h), w = this.d.width / 2 + .22 + Math.min(.25, 1.6 * Math.abs(this.curv(at)));
    for (const g of this.edge) { const o = g.o, dx = o.x - p.x, dy = o.y - p.y, f = dx * c + dy * q, l = dy * c - dx * q, a = (o.h || 0) - h, ca = Math.abs(Math.cos(a)), sa = Math.abs(Math.sin(a)), len = o.len || .3, wid = o.wid || .3; if (Math.abs(f) > this.d.length / 2 + .5 + (len * ca + wid * sa) / 2) continue; const n = w + (len * sa + wid * ca) / 2; if (l > 0) e[1] = Math.min(e[1], l - n); else e[0] = Math.max(e[0], l + n); }
    return e;
  }
  setDock(st, surf, front) {                                        // front = distance from the reference point to the front door
    let kl = 9; const at = st.s - front; for (let s = at - 4; s <= st.s + 1; s += 1) kl = Math.min(kl, this.kerbs(s, surf)[0]);
    let off = kl < 9 ? kl - this.d.width / 2 - .3 : 0;
    if (kl >= 9 && st.kx !== undefined) { const n = this.line.nearest(st.kx, st.ky, st.s, 20); off = clamp(n.off - this.d.width / 2 - .3, 0, 3.4); }
    off = clamp(off, -.6, 3.6); this.dock = { i: st.i, off, a: at - 3, b: at + 1.5, inn: 15 + Math.abs(off) * 6 }; return this.dock;
  }
  /* Best road-wheel angle now. Two-step plan (this half, next half) over the next few metres, improved from last time's answer. */
  steer(sim, s, surf, v = Math.max(1.5, sim.v)) {
    const ds = v > 9 ? 1.5 : 1, tight = this.tightAhead(s), N = tight ? 8 : clamp(Math.round((6.5 + v * 1.05) / ds), 8, 18), n = N * ds + 9 | 0, L = this.line, D = this.d, s0 = s - 4, X = this.X ||= new Float64Array(80), Y = this.Y ||= new Float64Array(80), KL = this.KL ||= new Float64Array(80), KR = this.KR ||= new Float64Array(80), HX = this.HX ||= new Float64Array(80), HY = this.HY ||= new Float64Array(80), p = {};
    for (let i = 0; i <= n; i++) {
      const q = s0 + i, h = L.smoothHeading(q, 2), k = this.kerbs(q, surf), o = clamp(this.shift(q) + this.user, -7, 7); L.at(q, p); const over = q < 0 ? q : q > L.length ? q - L.length : 0;
      HX[i] = Math.cos(h); HY[i] = Math.sin(h); X[i] = p.x - HY[i] * o + HX[i] * over; Y[i] = p.y + HX[i] * o + HY[i] * over; KL[i] = k[0] - o; KR[i] = k[1] + o;
    }
    if (tight) for (const e of this.seen || []) if (!e.person && e.still && Math.abs(e.off - this.shift(e.s)) - e.ho > .9 && e.s > s - 6 && e.s < s0 + n + 4) { const mg = e.post ? .08 : .3, mid = this.shift(e.s); for (let i = Math.max(0, Math.floor(e.s - e.hs - s0 - 1)); i <= Math.min(n, Math.ceil(e.s + e.hs - s0 + 1)); i++) { if (e.off < mid) KR[i] = Math.min(KR[i], -(e.off + e.ho) - mg + mid + this.user); else KL[i] = Math.min(KL[i], e.off - e.ho - mg - mid - this.user); } }   // in a tight corner, whoever is waiting for us counts as a kerb
    const wb = D.wheelbase, lock = lockAt(v, wb), rate = .7 / (1 + Math.max(0, v - 2) * .16) * ds / v, hw = D.track / 2 + .18;
    const lat = (i, x, y) => (x - X[i]) * -HY[i] + (y - Y[i]) * HX[i], walk = (i, x, y) => { while (i < n && (x - X[i]) * HX[i] + (y - Y[i]) * HY[i] > .5) i++; return i; };
    const run = (a, b, lim = 1e18) => {
      let x = sim.x - Math.cos(sim.h) * wb / 2, y = sim.y - Math.sin(sim.h) * wb / 2, h = sim.h, d = sim.delta, im = 0, ir = 0, iF = 0, c = 1.2 * (a - b) ** 2 + .5 * (a - sim.delta) ** 2;
      for (let k = 0; k < N && c < lim; k++) {
        d += clamp((k < N / 2 ? a : b) - d, -rate, rate); const dh = ds * Math.tan(d) / (wb * (1 + .0022 * v * v)); x += Math.cos(h + dh / 2) * ds; y += Math.sin(h + dh / 2) * ds; h += dh;
        const C = Math.cos(h), S = Math.sin(h), mx = x + C * wb / 2, my = y + S * wb / 2; im = walk(im, mx, my); ir = walk(ir, x, y); iF = walk(iF, x + C * wb, y + S * wb);
        const e = lat(im, mx, my), he = HX[im] * S - HY[im] * C, w = k > N * .7 ? 1.4 : 1; c += w * (e * e + 1.5 * he * he) + .12 * w * e ** 4;
        if (tight && surf) for (const l of LAT) { const q = l * hw; if (off_(surf(x - S * q, y + C * q).kind)) c += Math.abs(l) > 1.1 ? 4.5 : 15; const X2 = x + C * wb - S * q, Y2 = y + S * wb + C * q; if (off_(surf(X2, Y2).kind)) c += Math.abs(l) > 1.1 ? 3 : 12; }
        const r = lat(ir, x, y), f = lat(iF, x + C * wb, y + S * wb);   // keep every wheel off the kerbs, rear nearside above all
        let t = r + hw + .27 - KL[ir]; if (t > 0) c += 24 * t * t; t = -r + hw + .27 - KR[ir]; if (t > 0) c += 24 * t * t; t = f + hw + .27 - KL[iF]; if (t > 0) c += 24 * t * t; t = -f + hw + .27 - KR[iF]; if (t > 0) c += 24 * t * t;
      }
      return c;
    };
    let a = clamp(this.d1, -lock, lock), b = clamp(this.d2, -lock, lock), best = run(a, b);
    for (let st = Math.min(.16, lock * .5); st > .004; st *= .5) for (let g = 0; g < 2; g++) for (const [da, db] of DIRS) { const A = clamp(a + da * st, -lock, lock), B = clamp(b + db * st, -lock, lock), c = run(A, B, best); if (c < best - 1e-9) { best = c; a = A; b = B; break; } }
    this.d1 = a; this.d2 = b; this.cost = best / N; return a;
  }
  /* obstacles -> route coordinates; builds the list of parked things to pass */
  scan(list, s, now) {
    const out = [], L = this.line, hw = this.d.width / 2; this.avoid.length = 0; this.edge = []; this.rooms = new Map(); this.sides = new Map();
    for (const o of list) {
      if (o.mode === 'loose') { this.edge.push({ o }); continue; }      // a bin gives way: go round it if there is room, never wait for it
      const n = L.nearest(o.x, o.y, s, 55), ds = n.s - s; if (Math.abs(n.off) > 11 || ds < -14) continue;
      if (n.s >= s + 54 || n.s <= 0) continue;
      const rel = (o.h || 0) - L.smoothHeading(n.s), c = Math.abs(Math.cos(rel)), q = Math.abs(Math.sin(rel)), person = isPerson(o.kind), len = o.len || .5, wid = o.wid || .5;
      const post = !!o.post, e = { o, post, s: n.s, off: n.off, hs: (len * c + wid * q) / 2, ho: (len * q + wid * c) / 2, v: (o.v || 0) * Math.cos(rel), person, still: Math.abs(o.v || 0) < .2 }; out.push(e);
      const fixed = !person && e.still && (post || o.parked || /^(parked|skip|barrier|cone|works)/.test(o.kind || '') || this.waits && this.waits.get(o.id ?? o) > 45);
      e.fixed = fixed; if (!fixed) continue; if (post) { this.edge.push(e); continue; }
      const base = this.dockAt(n.s), need = hw + e.ho + (post ? .32 : .55);
      if (Math.abs(e.off - base) < need) { const right = e.off - need, left = e.off + need, kl = this.kerbs(n.s, null); if (right < 0 && (e.off > -1.2 || kl[1] < 9 && -right + hw > kl[1])) { if (right > -5.5) this.avoid.push({ a: e.s - e.hs, b: e.s + e.hs, off: right }); } else if (left > 0 && left < 3) this.avoid.push({ a: e.s - e.hs, b: e.s + e.hs, off: left }); }
    }
    return this.seen = out;
  }
  dockAt(s) { const k = this.dock; return k && this.dockW > .5 && s > k.a - 6 && s < k.b + 6 ? k.off : 0; }
}
const LAT = [1, 1.25, -1, -1.25], off_ = k => k === 'foot' || k === 'grass' || k === 'garden' || k === 'water';
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]], road = k => k === 'road' || k === 'deck';

/* The speed the autopilot wants now. Returns {v, why}; every hazard becomes "be at speed u in d metres". */
export function wantSpeed(tr, sim, s, o) {
  const front = tr.d.wheelbase / 2 + tr.d.frontOverhang, A = o.decel || 1.15; let v = Math.min(o.limit * MPH * .97, o.cruise || 99), why = 'limit', slow = false;
  const cap = (d, u, w) => { const q = Math.sqrt(u * u + 2 * A * Math.max(0, d)); if (q < v) { v = q; why = w; slow = d > .3 && q > u + .1; } };
  for (let d = 0; d < 60; d += 2) { const k = Math.max(Math.abs(tr.curv(s + d)), Math.abs(tr.curv(s + d + 2.5)) * .9); if (k > .004) cap(d - 1, Math.max(1.9, Math.sqrt((k > .06 ? .95 : 1.35) / k)), 'bend'); }
  for (const [d, m] of o.limits || []) cap(d, m * MPH, 'limit');
  if (o.stopAt !== null && o.stopAt !== undefined) cap(o.stopAt - s, 0, 'stop');
  if (o.signal && o.signal.dist - front > -1.5 && o.signal.state !== 'g') { const d = o.signal.dist - front - 2; if (o.signal.state !== 'a' || d > sim.v * sim.v / 2 / 2.4) cap(d, 0, 'signal'); }
  if (o.crossing) cap(o.crossing - front - 1.6, 0, 'crossing');
  const hw = tr.d.width / 2; let block = null, cg = 1e9;
  for (const e of tr.seen || []) {
    const lane = tr.shift(e.s) + tr.user, gap = e.s - e.hs - s - front, side = Math.abs(e.off - lane) - e.ho - hw; if (e.s < s - 1 || gap < -front) continue;
    if (e.person) {                                                  // only someone ahead, in the road and in the way of the body, or walking into it
      if (gap < -.4 || gap > 30 || o.ignore && o.ignore(e.o)) continue; const k = o.surf ? o.surf(e.o.x, e.o.y).kind : '', on = !k || k === 'road' || k === 'deck', to = (e.o.v || 0) * Math.sin(e.o.h - tr.line.smoothHeading(e.s)) * (e.off > lane ? -1 : 1);
      if (side < (on ? .3 + clamp(to, 0, 1.4) * 1.1 : .02) && gap < cg) { cg = gap; block = e.o; } if (block === e.o) cap(gap - 2, 0, 'person'); continue;
    }
    if (e.v < -1 && side < .25 && tr.avoid.some(a => a.a > s - 4)) { const a = tr.avoid.find(a => a.a > s - 4); cap(a.a - s - front - 7, 0, 'oncoming'); continue; }
    if (e.fixed && gap < 32 && gap > -1 && Math.abs(e.off - (o.off || 0)) - e.ho - hw < (e.post ? .02 : .15)) cap(gap - 1.2, gap < 5 ? .9 : 2.5, 'blocked');   // not round it yet: ease up
    if (side < (e.post ? 0 : /cycl|moped/.test(e.o.kind || '') ? e.v > .4 ? .45 : .22 : .12) && !(e.fixed && tr.avoid.length && side > -.05)) cap(gap - 2.4 - (e.v > 1 ? .5 * e.v : 0), Math.max(0, e.v), e.v < .3 ? 'blocked' : 'follow');
  }
  return { v, why, a: slow ? -A : 0, person: why === 'person' ? block : null };
}
const solve = (f, y) => { let lo = 0, hi = 1; for (let i = 0; i < 11; i++) { const m = (lo + hi) / 2; f(m) < y ? lo = m : hi = m; } return hi; };
/* pedals for an acceleration demand */
export function pedals(sim, want, dt, hold, ff = 0) {
  const e = want - sim.v; let a = clamp(e * 1.25 + ff * clamp(1 - e / .8, 0, 1), e < -2.8 ? -4.5 : -2.3, 1.6); if (want < .25 && sim.v < .6) return { throttle: 0, brake: hold ? .45 : .35 };
  const g = -(sim.grade || 0) * G, need = a - g + .1;
  if (a > -.25 && need > 0) { const f = Math.min(27500, 178000 / Math.max(1, sim.v)) / (12000 + 75 * sim.load), up = Math.max(0, -g); return { throttle: solve(T => f * Math.pow(T, 1.15) + up * climbHelp(T, sim.v), need), brake: 0 }; }
  return { throttle: 0, brake: a < -.3 && -a + g > .45 ? solve(p => brakeDecel(p) + Math.max(0, g) * brakeHelp(p, sim.v), -a + g - .45) : 0 };
}
export { isPerson };

// Where the bus ought to be: the reference path (drive line + pulling into stops + passing parked cars), a small predictive
// steering controller used by both lane help and the autopilot, and the autopilot's right foot.
import { clamp, wrapAngle } from '../core/geo.js';
import { smooth, isTall, lockAt, DMAX, brakeDecel, brakeHelp, climbHelp, G, MPH } from './drive_sim.js';
const isPerson = k => /person|\bped|people|child|runner|walk/.test(k || '');   // not a moped
const ENDS = [[1, 1.27], [1, .6], [1, 0], [1, -.6], [1, -1.27], [-1, 1.27], [-1, -1.27]];      // the ends hang over: front and back, across the bus
/* what does the queue this car stands in wait for? Follow it to the front: 'red', 'claim' or 'yield' (a give-way line), or '' if it waits for us or for nothing we know */
const front = o => { let n = 0; while (o && n++ < 20) { if (o.id === 'bus') return ''; if (/^(red|claim|yield)$/.test(o.reason)) return o.reason !== 'red' && o.ex === 'bus' ? '' : o.reason; if (!o.lead || o.lead === o) return ''; o = o.lead; } return ''; };
export const atRed = o => front(o) === 'red', atLine = o => /claim|yield/.test(front(o));
export class Track {
  constructor(route, dims) { this.round = new Map(); this.own = false; this.nc = new Map(); this.vc = new Map(); this.surf = null; this.r = route; this.line = route.drive; this.d = dims; this.kerb = new Map(); this.avoid = []; this.dock = null; this.dockW = 0; this.user = 0; this.turns = 0; this.d1 = 0; this.d2 = 0; this.kc = new Map(); }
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
  /* metres until the body touches someone at x, y with half their width r, if the bus goes on along its line from where it stands now; null when it passes clear.
     Not the same as being near the line: out of a tight turn the nose runs metres wide of it */
  meets(sim, s, x, y, r, far = 14) {
    const L = this.line, D = this.d, wb = D.wheelbase / 2, at = k => { const q = clamp(s + k, 0, L.length), p = L.at(q), h = L.smoothHeading(q, 2) - this.curv(q) * wb, o = clamp(this.shift(q) + this.user, -7, 7), n = L.smoothHeading(q, 2); return [p.x - Math.sin(n) * o, p.y + Math.cos(n) * o, h]; }, a = at(0), ex = sim.x - a[0], ey = sim.y - a[1], eh = wrapAngle(sim.h - a[2]);
    for (let k = 0; k <= far; k += .5) { const g = Math.max(0, 1 - k / 6), q = k ? at(k) : a, h = q[2] + eh * g, C = Math.cos(h), S = Math.sin(h), dx = x - q[0] - ex * g, dy = y - q[1] - ey * g, f = dx * C + dy * S, l = Math.abs(dy * C - dx * S); if (f < wb + D.frontOverhang + r && f > -wb - D.rearOverhang - r && l < D.width / 2 + r) return k; }
    return null;
  }
  /* where the middle of the wheelbase and the heading will be k metres on, along our line from where the bus stands now */
  poses(sim, s, from, to, step) {
    const L = this.line, wb = this.d.wheelbase / 2, at = k => { const q = clamp(s + k, 0, L.length), p = L.at(q), n = L.smoothHeading(q, 2), o = clamp(this.shift(q) + this.user, -7, 7); return [p.x - Math.sin(n) * o, p.y + Math.cos(n) * o, n - this.curv(q) * wb]; }, a = at(0), ex = sim.x - a[0], ey = sim.y - a[1], eh = wrapAngle(sim.h - a[2]), out = [];
    for (let k = from; k <= to; k += step) { const g = Math.max(0, 1 - k / 6), q = at(k); out.push({ k, x: q[0] + ex * g, y: q[1] + ey * g, h: q[2] + eh * g }); } return out;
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
  /* how far left the middle of the bus must keep, at least, so that whoever waits in the middle of the oncoming lane isn't touched: only as far as our own kerb allows */
  clearOf(s) { const k = Math.floor(s), t = s - k; return this.clr(k) * (1 - t) + this.clr(k + 1) * t; }
  clr(k) {
    let v = (this.lc ||= new Map()).get(k); if (v !== undefined) return v; const o = (this.lq ||= new Map()).get(k); if (o && o.n > this.turns) return o.v; let sum = 0, w = 0, sure = true;
    for (let d = -4; d <= 4; d++) { let m = -.6; for (let j = -6; j <= 4; j++) { const u = this.need(k + d + j); if (u === null) sure = false; else if (u > m) m = u; } m = Math.max(-.6, Math.min(m, this.kerbs(k + d, this.surf)[0] - 1.72)); const g = 5 - Math.abs(d); sum += m * g; w += g; }
    v = sum / w; if (sure) this.lc.set(k, v); else this.lq.set(k, { v, n: this.turns + 30 }); return v;      // streets still loading: ask again in a second or so
  }
  need(k) {
    let u = (this.on ||= new Map()).get(k); if (u !== undefined) return u; const N = this.net && this.net(); if (!N || !N.lanesNear || !this.surf || k < 0 || k > this.line.length) return N ? -.6 : null;
    const e = this.kerbs(k, this.surf); if (!this.kerb.has(k)) return null; const D = this.d, p = this.line.at(k), h = this.line.smoothHeading(k, 2) - this.curv(k) * D.wheelbase / 2, C = Math.cos(h), S = Math.sin(h), near = N.lanesNear(p.x, p.y, 9); if (!near.length) return null; u = -.6;      // in a bend the nose points outwards, where they wait
    for (const l of near) { if (l.kind !== 'road') continue; const n = l.line.nearest(p.x, p.y); if (Math.cos(l.line.at(n.s).h - h) > -.3) continue; for (let i = 0; i <= 14; i++) { const g = l.line.at(clamp(n.s - 10.5 + i * 1.5, 0, l.line.length)), dx = g.x - p.x, dy = g.y - p.y, f = dx * C + dy * S, a = dy * C - dx * S; if (a < 0 && f > -D.wheelbase / 2 - D.rearOverhang - .3 && f < D.wheelbase / 2 + D.frontOverhang + .3) u = Math.max(u, D.width / 2 + ROOM + a); } }
    u = clamp(Math.min(u, e[0] - 1.72), -.6, 1.3); this.on.set(k, u); return u;
  }
  /* swing out for a tight corner so that the back wheels clear the inside kerb, as far as there is road on the outside */
  wide(s) {
    if (!this.surf) return 0; const k = Math.round(s); let v = (this.wc ||= new Map()).get(k); if (v !== undefined) return v; let m = 0, w = 0; for (let d = -8; d <= 8; d++) { const g = 9 - Math.abs(d); m += g * this.curv(k + d); w += g; } const q = m / w * 13; v = Math.abs(q) < .25 ? 0 : -.4 * clamp(q, -1, 1);
    if (v) { let room = 9; for (let d = 0; d <= 10; d += 2) { room = Math.min(room, this.kerbs(k + d, this.surf)[v < 0 ? 1 : 0] - 1.72); if (!this.kerb.has(clamp(k + d, 0, Math.round(this.line.length)))) return 0; } v = Math.sign(v) * clamp(room, 0, Math.abs(v)); } this.wc.set(k, v); return v;
  }
  /* lateral shift wanted at s, before the player's own offset */
  shift(s) {
    let o = this.nudge(s) + this.wide(s); const k = this.dock, c = this.clearOf(s), o0 = o; o += Math.max(0, c - o) * smooth(-.6, -.2, c); const way = o - o0;      // way: how far we give way to the oncoming lane
    if (k && this.dockW > 0) o += (this.dockOff(k, s) - o) * this.dockW * smooth(k.a - k.inn, k.a, s) * (1 - smooth(k.b, k.b + 20, s));
    if (this.arms?.length) { let lo = -9, hi = 9; for (const q of this.arms) { const w = smooth(q.a - 14, q.a, s) * (1 - smooth(q.b, q.b + 12, s)); if (w <= 0) continue; if (q.right) lo = Math.max(lo, q.lim - 1.5 * (1 - w)); else hi = Math.min(hi, q.lim + 1.5 * (1 - w)); }      // the mirrors past a van: keep off it, or go through the middle, but not over the kerb
      if (lo > o || hi < o) { const e = this.surf ? this.kerbs(Math.round(s), this.surf) : [9, 9]; o = lo > hi ? (lo + hi) / 2 : lo > o ? Math.max(o, Math.min(lo, e[0] - 1.5)) : Math.min(o, Math.max(hi, 1.5 - e[1])); } }
    let m = 0; for (const q of this.avoid) { const w = smooth(q.a - 17, q.a - 6.5, s) * (1 - smooth(q.b + 6.5, q.b + 17, s)); m = q.off < 0 ? Math.min(m, q.off * w) : Math.max(m, q.off * w); }
    if (m) o = m < 0 ? Math.min(o, m) : m; if (!this.edge?.length) return o;
    const i = Math.floor(s), t = s - i, a = this.room(i), b = this.room(i + 1), lo = a[0] + (b[0] - a[0]) * t; let hi = a[1] + (b[1] - a[1]) * t; if (way > 0) hi = Math.max(Math.min(hi, o0), hi - (.4 + Math.min(.6, 8 * Math.max(0, -this.curv(s)))) * Math.min(1, way * 2));      // ... but the mirror still has to pass the post
    return lo > hi ? (lo + hi) / 2 : clamp(o, lo, hi);
  }
  /* how far right and left the middle of the bus may be at s for its whole side to clear the posts: in a bend the body points where the back axle goes, so the nose runs wide */
  room(s) {
    let e = this.rooms.get(s); if (e) return e; e = [-9, 9]; this.rooms.set(s, e);
    for (let d = -3; d <= 8; d++) { const q = this.beside(s + d), g = d < 0 ? -.1 * (d + 1) : .1 * d; e[0] = Math.max(e[0], q[0] - g); e[1] = Math.min(e[1], q[1] + g); } return e;
  }
  beside(s) {
    let e = this.sides.get(s); if (e) return e; e = [-9, 9]; this.sides.set(s, e); const L = this.line, at = clamp(s, 0, L.length), p = L.at(at), h = L.smoothHeading(Math.max(0, at - this.d.wheelbase / 2), 2), c = Math.cos(h), q = Math.sin(h), k = this.curv(at), w = this.d.width / 2 + .22 + Math.min(.25, 1.6 * Math.abs(k));      // the mirror at the nose, on the outside of a bend, needs more
    for (const g of this.edge) { const o = g.o, dx = o.x - p.x, dy = o.y - p.y, f = dx * c + dy * q, l = dy * c - dx * q, a = (o.h || 0) - h, ca = Math.abs(Math.cos(a)), sa = Math.abs(Math.sin(a)), len = o.len || .3, wid = o.wid || .3; if (Math.abs(f) > this.d.length / 2 + .5 + (len * ca + wid * sa) / 2) continue; const n = w + (len * sa + wid * ca) / 2 + (f > 2 && l * k < 0 ? Math.min(.3, 4 * Math.abs(k)) : 0); if (l > 0) e[1] = Math.min(e[1], l - n); else e[0] = Math.max(e[0], l + n); }
    return e;
  }
  setDock(st, surf, front) {                                        // front = distance from the reference point to the front door
    const at = st.s - front, D = this.d, W = D.width / 2 + GAP, L = this.line, o0 = L.at(clamp(at, 0, L.length)), h0 = L.smoothHeading(at, 4), C = Math.cos(h0), S = Math.sin(h0), pt = [], tab = []; let off = 0, m = 0, q = null;
    /* lie along the kerb, not along the lane, and straight as a bus is. The ground is known in squares of half a metre, so the kerb comes in steps: the straight line through their middle is the kerb; where it really juts out, keep clear of that */
    for (let s = Math.floor(at - D.wheelbase / 2 - D.rearOverhang); s <= at + D.wheelbase / 2 + D.frontOverhang + .2; s += .5) { const k = this.edgeAt(s, surf); if (k > 6.4) continue; const p = L.at(clamp(s, 0, L.length)), h = L.smoothHeading(s, 2.5), x = p.x - Math.sin(h) * k - o0.x, y = p.y + Math.cos(h) * k - o0.y; pt.push([x * C + y * S, y * C - x * S]); }
    if (pt.length > 9) { let X = 0, Y = 0, XX = 0, XY = 0, low = 0; const n = pt.length; for (const [x, y] of pt) { X += x; Y += y; XX += x * x; XY += x * y; } m = clamp((n * XY - X * Y) / (n * XX - X * X), -.14, .14); q = (Y - m * X) / n; for (let i = 1; i < n - 1; i++) low = Math.min(low, (pt[i - 1][1] + pt[i][1] + pt[i + 1][1] - m * (pt[i - 1][0] + pt[i][0] + pt[i + 1][0])) / 3 - q); q += Math.min(0, low + .1) - W; m -= TILT; if (q < -.6 || q > 3.6) { q = clamp(q, -.6, 3.6); m = 0; } off = q; }
    else if (st.kx !== undefined) { const n = L.nearest(st.kx, st.ky, st.s, 20); off = clamp(n.off - W, 0, 3.4); }
    for (let i = 0; i <= 16; i++) { if (q === null) { tab.push(off); continue; } const s = clamp(at - 9 + i, 0, L.length), p = L.at(s), h = L.smoothHeading(s, 2.5), x = (p.x - o0.x) * C + (p.y - o0.y) * S, y = (p.y - o0.y) * C - (p.x - o0.x) * S, d = h - h0; tab.push(clamp((q + m * x - y) / Math.max(.8, Math.cos(d) + m * Math.sin(d)), -.8, 3.8)); }
    this.dock = { i: st.i, off, tab, h: h0 + Math.atan(m), W: q === null ? 0 : W, at, a: at - 6.5 + clamp((off - .5) * 4, 0, 3.5), b: at + 1.5, inn: 15 + Math.abs(off) * 6 }; return this.dock;
  }
  dockOff(k, s) { const u = clamp(s - k.at + 9, 0, 15.999), i = u | 0; return k.tab[i] + (k.tab[i + 1] - k.tab[i]) * (u - i); }
  /* the left kerb at s to the centimetre; 9 = none */
  edgeAt(s, surf) {
    const p = this.line.at(clamp(s, 0, this.line.length)), h = this.line.smoothHeading(s, 2.5), nx = -Math.sin(h), ny = Math.cos(h), on = o => road(surf(p.x + nx * o, p.y + ny * o).kind); if (!on(0)) return 9;
    let o = .2; while (o < 6.5 && on(o)) o += .2; if (o >= 6.5) return 9; let a = o - .2, b = o; for (let i = 0; i < 5; i++) { const c = (a + b) / 2; if (on(c)) a = c; else b = c; } return a;
  }
  /* Best road-wheel angle now. Two-step plan (this half, next half) over the next few metres, improved from last time's answer. */
  steer(sim, s, surf, v = Math.max(1.5, sim.v)) {
    this.turns++; if (this.lq?.size > 400) this.lq.clear();
    const ds = v > 9 ? 1.5 : 1, tight = this.tightAhead(s), N = tight ? 8 : clamp(Math.round((6.5 + v * 1.05) / ds), 8, 18), n = N * ds + 9 | 0, L = this.line, D = this.d, s0 = s - 4, X = this.X ||= new Float64Array(80), Y = this.Y ||= new Float64Array(80), KL = this.KL ||= new Float64Array(80), KR = this.KR ||= new Float64Array(80), HX = this.HX ||= new Float64Array(80), HY = this.HY ||= new Float64Array(80), p = {}, zone = this.dock && this.dock.W && this.dockW > .95 && s > this.dock.a - 1 && s < this.dock.b + 1 ? this.dock : null;      // alongside, the kerb is the fitted line
    for (let i = 0; i <= n; i++) {
      const q = s0 + i, h = L.smoothHeading(q, 2), k = this.kerbs(q, surf), o = clamp(this.shift(q) + this.user, -7, 7); L.at(q, p); const over = q < 0 ? q : q > L.length ? q - L.length : 0;
      HX[i] = Math.cos(h); HY[i] = Math.sin(h); X[i] = p.x - HY[i] * o + HX[i] * over; Y[i] = p.y + HX[i] * o + HY[i] * over; const al = zone && q > zone.at - 8 && q < zone.at + 6; if (al) { HX[i] = Math.cos(zone.h); HY[i] = Math.sin(zone.h); } KL[i] = al ? zone.W : k[0] - o; KR[i] = k[1] + o;
    }
    if (tight) for (const e of this.seen || []) if (!e.person && e.still && Math.abs(e.off - this.shift(e.s)) - e.ho > .9 && e.s > s - 6 && e.s < s0 + n + 4) { const mg = e.post ? .08 : .3, mid = this.shift(e.s); for (let i = Math.max(0, Math.floor(e.s - e.hs - s0 - 1)); i <= Math.min(n, Math.ceil(e.s + e.hs - s0 + 1)); i++) { if (e.off < mid) KR[i] = Math.min(KR[i], -(e.off + e.ho) - mg + mid + this.user); else KL[i] = Math.min(KL[i], e.off - e.ho - mg - mid - this.user); } }   // in a tight corner, whoever is waiting for us counts as a kerb
    const IS = this.own && v < 9 ? (this.islands || []).filter(q => Math.abs(q[0] - sim.x) < 22 && Math.abs(q[1] - sim.y) < 22) : [], PO = this.own && v < 7 ? (this.seen || []).filter(e => (e.post || e.person && e.still && IS.some(q => { const x = e.o.x - q[0], y = e.o.y - q[1], C = Math.cos(q[2]), S = Math.sin(q[2]); return Math.abs(x * C + y * S) < q[3] / 2 + .5 && Math.abs(-x * S + y * C) < q[4] / 2 + .4; })) && Math.hypot(e.o.x - sim.x, e.o.y - sim.y) < 19) : [], nose = D.wheelbase + (D.frontOverhang || 2.65), tail = nose - D.length;      // posts and bollards on islands: the overhanging ends must miss them, not only the wheels
    const wb = D.wheelbase, lock = lockAt(v, wb), rate = .7 / (1 + Math.max(0, v - 2) * .16) * ds / v, hw = D.track / 2 + .18, mL = zone ? .1 : .27;
    const lat = (i, x, y) => (x - X[i]) * -HY[i] + (y - Y[i]) * HX[i], walk = (i, x, y) => { while (i < n && (x - X[i]) * HX[i] + (y - Y[i]) * HY[i] > .5) i++; return i; };
    const run = (a, b, lim = 1e18) => {
      let x = sim.x - Math.cos(sim.h) * wb / 2, y = sim.y - Math.sin(sim.h) * wb / 2, h = sim.h, d = sim.delta, im = 0, ir = 0, iF = 0, c = 1.2 * (a - b) ** 2 + .5 * (a - sim.delta) ** 2;
      for (let k = 0; k < N && c < lim; k++) {
        d += clamp((k < N / 2 ? a : b) - d, -rate, rate); const dh = ds * Math.tan(d) / (wb * (1 + .0022 * v * v)); x += Math.cos(h + dh / 2) * ds; y += Math.sin(h + dh / 2) * ds; h += dh;
        const C = Math.cos(h), S = Math.sin(h), mx = x + C * wb / 2, my = y + S * wb / 2; im = walk(im, mx, my); ir = walk(ir, x, y); iF = walk(iF, x + C * wb, y + S * wb);
        const e = lat(im, mx, my), he = HX[im] * S - HY[im] * C, w = k > N * .7 ? 1.4 : 1; c += w * (e * e + 1.5 * he * he) + .12 * w * e ** 4;
        if (tight && surf) for (const l of LAT) { const q = l * hw; if (off_(surf(x - S * q, y + C * q).kind)) c += Math.abs(l) > 1.1 ? 4.5 : 15; const X2 = x + C * wb - S * q, Y2 = y + S * wb + C * q; if (off_(surf(X2, Y2).kind)) c += Math.abs(l) > 1.1 ? 3 : 12; }
        for (const e of PO) { const dx = e.o.x - x, dy = e.o.y - y, F = dx * C + dy * S; if (F > nose + .15 || F < tail - .15) continue; const o = 1.275 + (e.person ? 1.1 : .1) + (e.o.wid || .2) / 2 - Math.abs(-dx * S + dy * C); if (o > 0) c += (e.person ? 400 : 30) * o * o; }
        for (const q of IS) for (const [F, o] of ENDS) { const u = F > 0 ? nose : tail, dx = x + C * u - S * o - q[0], dy = y + S * u + C * o - q[1], ch = Math.cos(q[2]), sh = Math.sin(q[2]), g = Math.min(q[3] / 2 + .05 - Math.abs(dx * ch + dy * sh), q[4] / 2 + .05 - Math.abs(-dx * sh + dy * ch)); if (g > 0) c += 150 * g * g; }
        const r = lat(ir, x, y), f = lat(iF, x + C * wb, y + S * wb);   // keep every wheel off the kerbs, rear nearside above all
        let t = r + hw + mL - KL[ir]; if (t > 0) c += 24 * t * t; t = -r + hw + .27 - KR[ir]; if (t > 0) c += 24 * t * t; t = f + hw + mL - KL[iF]; if (t > 0) c += 24 * t * t; t = -f + hw + .27 - KR[iF]; if (t > 0) c += 24 * t * t;
      }
      return c;
    };
    let a = clamp(this.d1, -lock, lock), b = clamp(this.d2, -lock, lock), best = run(a, b);
    for (let st = Math.min(.16, lock * .5); st > .004; st *= .5) for (let g = 0; g < 2; g++) for (const [da, db] of DIRS) { const A = clamp(a + da * st, -lock, lock), B = clamp(b + db * st, -lock, lock), c = run(A, B, best); if (c < best - 1e-9) { best = c; a = A; b = B; break; } }
    this.d1 = a; this.d2 = b; this.cost = best / N; return a;
  }
  /* how fast and which way somebody on foot really goes, from where they have been: who jumps clear of the bus says "standing" */
  pace(o, e, t) {
    e.mv = Math.abs(o.v || 0); e.mh = o.h || 0; if (t === undefined) return; const M = this.paces ||= new WeakMap(), q = M.get(o); if (!q || !(t - q.t < .5) || t < q.t) { M.set(o, { x: o.x, y: o.y, t, vx: 0, vy: 0 }); return; }
    const d = t - q.t; if (d > .03) { const X = (o.x - q.x) / d, Y = (o.y - q.y) / d; if (Math.hypot(X, Y) > 7) q.vx = q.vy = 0; else { q.vx += (X - q.vx) * .5; q.vy += (Y - q.vy) * .5; } q.x = o.x; q.y = o.y; q.t = t; } const v = Math.hypot(q.vx, q.vy); if (v > e.mv + .4) { e.mv = v; e.mh = Math.atan2(q.vy, q.vx); e.still = false; }
  }
  /* obstacles -> route coordinates; builds the list of parked things to pass */
  scan(list, s, now) {
    const out = [], L = this.line, hw = this.d.width / 2; this.avoid.length = 0; this.arms = []; this.edge = []; this.rooms = new Map(); this.sides = new Map();
    for (const o of list) {
      if (o.mode === 'loose') { this.edge.push({ o }); continue; }      // a bin gives way: go round it if there is room, never wait for it
      const n = L.nearest(o.x, o.y, s, 55), ds = n.s - s; if (Math.abs(n.off) > 11 || ds < -14) continue;
      if (n.s >= s + 54 || n.s <= 0) continue;
      const rel = (o.h || 0) - L.smoothHeading(n.s), c = Math.abs(Math.cos(rel)), q = Math.abs(Math.sin(rel)), person = isPerson(o.kind), len = o.len || .5, wid = o.wid || .5;
      const post = !!o.post, e = { o, post, s: n.s, off: n.off, hs: (len * c + wid * q) / 2, ho: (len * q + wid * c) / 2, v: (o.v || 0) * Math.cos(rel), person, still: Math.abs(o.v || 0) < .2 }; if (person) this.pace(o, e, now); out.push(e);
      if (this.own && !post && !person && (e.still || Math.abs(o.v) < 4 && Math.abs(e.s - s) < 16) && isTall(o) && Math.abs(e.off) < 6 && Math.abs(e.off - this.dockAt(n.s)) - e.ho - hw > -.25) { const right = e.off < this.dockAt(n.s), k = this.d.mirrorWidth / 2 + .22 + e.ho, X = this.d.mirrorX, sw = -this.curv(Math.max(0, n.s - X)) * (X * this.d.wheelbase + X * X) / 2; this.arms.push({ a: e.s - e.hs - 6.2, b: e.s + e.hs - 3, right, lim: (right ? e.off + k : e.off - k) - sw });      }      // sw: in a bend the nose runs wide
      const told = this.own && o.scripted && o.hold && o.noPass && !(this.waits && this.waits.get(o.id ?? o) > 150);      // part of a story and not over yet (road works at red, a lorry stuck): wait in front of it, do not go round. Two and a half minutes is longer than any of them lasts: then it is an obstacle like any other
      const fixed = !person && e.still && !told && (this.round.has(o.id ?? o) || post || o.parked || /^(parked|skip|barrier|cone|works)/.test(o.kind || '') || this.waits && this.waits.get(o.id ?? o) > (atRed(o) ? 150 : atLine(o) ? 75 : 45));
      e.told = told; e.fixed = fixed; if (!fixed) continue; if (post) { this.edge.push(e); continue; }
      const base = this.dockAt(n.s), need = hw + e.ho + (post ? .32 : .55);
      if (Math.abs(e.off - base) < need) { const right = e.off - need, left = e.off + need, kl = this.kerbs(n.s, null); if (right < 0 && (e.off > -1.2 || kl[1] < 9 && -right + hw > kl[1])) { if (right > -5.5) this.avoid.push({ a: e.s - e.hs, b: e.s + e.hs, off: right }); } else if (left > 0 && left < 3) this.avoid.push({ a: e.s - e.hs, b: e.s + e.hs, off: left }); }
    }
    return this.seen = out;
  }
  dockAt(s) { const k = this.dock; return k && this.dockW > .5 && s > k.a - 6 && s < k.b + 6 ? k.off : 0; }
}
const ROOM = 1.3;      // m from our side to the middle of the oncoming lane: half a car and a hand's breadth
const TILT = .03;       // she comes to rest a touch nose in: aim that much out
const GAP = .22;      // m between the bus and the kerb at a stop
const LAT = [1, 1.25, -1, -1.25], off_ = k => k === 'foot' || k === 'grass' || k === 'garden' || k === 'water';
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]], road = k => k === 'road' || k === 'deck';

/* what it takes to be down to speed u in d metres, if that is more than easy braking; else 0 */
export const firm = (v, u, d) => { const n = v > u ? (v * v - u * u) / 2 / Math.max(.35, d) : 0; return n > 1.4 ? Math.min(4.5, n * 1.1) : 0; };
/* The speed the autopilot wants now. Returns {v, why}; every hazard becomes "be at speed u in d metres". */
export function wantSpeed(tr, sim, s, o) {
  const front = tr.d.wheelbase / 2 + tr.d.frontOverhang, A = o.decel || 1.15; let v = Math.min(o.limit * MPH * .97, o.cruise || 99), why = 'limit', slow = 0;
  let who = null, cur = null;
  const cap = (d, u, w, D = A, B) => { const q = Math.sqrt(u * u + 2 * D * Math.max(0, d)); if (q < v) { v = q; why = w; who = cur; slow = B ? sim.v > .5 ? B : 0 : d > .3 && q > u + .1 ? D : 0; } };
  for (let d = 0; d < 60; d += 2) { const k = Math.max(Math.abs(tr.curv(s + d)), Math.abs(tr.curv(s + d + 2.5)) * .9); if (k > .004) cap(d - 1, Math.max(1.9, Math.sqrt((k > .06 ? .95 : 1.35) / k)), 'bend'); }
  for (const [d, m] of o.limits || []) cap(d, m * MPH, 'limit');
  if (o.stopAt !== null && o.stopAt !== undefined) cap(o.stopAt - s, 0, 'stop');
  if (o.signal) cap(o.signal.dist - front - o.signal.gap, 0, 'signal', o.signal.A, o.signal.B);      // only when the driver has decided to stop
  if (o.crossing) cap(o.crossing - front - 1.6, 0, 'crossing');
  const hw = tr.d.width / 2; let block = null, cg = 1e9, hard = 0;
  for (const e of tr.seen || []) { cur = e;
    const lane = tr.shift(e.s) + tr.user, gap = e.s - e.hs - s - front, side = Math.abs(e.off - lane) - e.ho - hw; if (e.s < s - 1 || gap < -front) continue;
    if (e.person) {                                                  // only someone ahead, in the road and in the way of the body, or walking into it
      if (gap > 30) continue; if (o.ignore && o.ignore(e.o)) { const q = gap < 8 ? tr.meets(sim, s, e.o.x, e.o.y, .5, 6) : null; if (q !== null) { if (q < cg) { cg = q; block = e.o; } cap(0, .7, 'person'); cap(q - 1.6, 0, 'person'); } else if (gap < 8 && tr.meets(sim, s, e.o.x, e.o.y, .8, 4) !== null) cap(0, .7, 'person'); continue; }      // waited, tooted: past them at a crawl where there is room, up to them and no further where there is not
      const k = o.surf ? o.surf(e.o.x, e.o.y).kind : '', on = !k || k === 'road' || k === 'deck';
      const mv = e.mv, H = e.mh; if (gap < 14 && sim.v >= 0) {      // out of a tight turn the nose runs wide of the line: would the body itself touch them, where they are or where they will be by then?
        const T = clamp((gap + 1) / Math.max(1.5, sim.v), .4, 2.5), w = mv * T, rd = f => { const z = o.surf ? o.surf(e.o.x + Math.cos(H) * w * f, e.o.y + Math.sin(H) * w * f).kind : ''; return !z || z === 'road' || z === 'deck'; }; let q = tr.meets(sim, s, e.o.x, e.o.y, on ? .55 : .3);      // on an island or the kerb: only if the body would brush them; a hand's breadth past them at walking pace
        if (!on && q === null && tr.meets(sim, s, e.o.x, e.o.y, .75, 6) !== null) cap(0, 1.3, 'person');
         if (w > .2) for (const f of on ? [.35, .7, 1] : [.3, .5]) { if (!on && !rd(f)) continue; const u = tr.meets(sim, s, e.o.x + Math.cos(H) * w * f, e.o.y + Math.sin(H) * w * f, .55); if (u !== null && (q === null || u < q)) q = u; }
        if (q !== null) { if (q - 1 < cg) { cg = q - 1; block = e.o; } cap(q - (on && e.still ? 2.6 : 1), 0, 'person'); } }
      if (gap < -.4) continue; const to = mv * Math.sin(H - tr.line.smoothHeading(e.s)) * (e.off > lane ? -1 : 1);
      if (side < (on ? .3 + clamp(to, 0, 1.4) * 1.1 : .02) && gap < cg) { cg = gap; block = e.o; } if (block === e.o) cap(gap - (on && e.still ? 3.4 : 2), 0, 'person');      // somebody who stands there: far enough off to get round them
      continue;
    }
    if (!e.post && Math.abs(e.o.v || 0) < 1.5 && gap < 34 && gap > -1.5 && isTall(e.o)) { const m = side + hw - tr.d.mirrorWidth / 2; if (m < .22) cap(gap - 3, m < .06 ? .7 : 1.8, 'squeeze'); }      // as tall as a mirror and standing that close: slow down in good time, the look at the swept path reaches only 6 m
    if (e.v < -1 && side < .25 && tr.avoid.some(a => a.a > s - 4)) { const a = tr.avoid.find(a => a.a > s - 4); cap(a.a - s - front - 7, 0, 'oncoming'); continue; }
    if (e.told && side < .3 && gap > -1) cap(gap - 7, 0, 'blocked');      // far enough off to pull out once the way is free
    if (e.fixed && gap < 32 && gap > -1 && Math.abs(e.off - (e.post ? lane + ((o.off || 0) - tr.shift(s)) * Math.max(.2, 1 - gap / 9) : o.off || 0)) - e.ho - hw < (e.post ? .02 : .15)) cap(gap - 1.2, gap < 5 ? .9 : 2.5, 'blocked');   // not round it yet: ease up
    if (side < (e.post ? 0 : /cycl|moped/.test(e.o.kind || '') ? e.v > .4 ? .45 : .22 : .12) && !(e.fixed && tr.avoid.length && side > -.05)) { cap(gap - 2.4 - (e.v > 1 ? .5 * e.v : 0), Math.max(0, e.v), e.v < .3 ? 'blocked' : 'follow'); const n = firm(sim.v, Math.max(0, e.v), gap - 1.7); if (n > hard) hard = n;
      const short = 2.4 + .5 * e.v - gap; if (e.v > 1 && short > .5) { cap(0, Math.max(0, e.v - Math.min(2.5, .6 * short)), 'follow'); if (gap < 1.5 && sim.v > e.v - 1) hard = Math.max(hard, 2.2); } }      // somebody has just pulled in: drop back, not only keep up with them
    else if (!e.still && !e.post && e.v > .25 && e.v < 14 && gap < 26 && e.s > s + 1) {      // moving off, or over, into our lane: let them in. How soon are they in our way, at the rate they come across?
      const to = (e.o.v || 0) * Math.sin(e.o.h - tr.line.smoothHeading(e.s)) * (e.off > lane ? -1 : 1); if (to > .2 && side - .3 < to * Math.min(3, .8 + Math.max(0, gap) / Math.max(1, sim.v - e.v))) { cap(gap - 2.4 - .5 * e.v, Math.max(0, e.v - (gap < 1 ? 1.8 : 0)), 'follow'); const n = Math.max(gap < 1 && sim.v > e.v - 1 ? 2.5 : 0, firm(sim.v, e.v, gap - 1)); if (n > hard) hard = n; } }
    else if (e.still && !e.fixed && !e.post && side < .6 && Math.cos((e.o.h || 0) - tr.line.smoothHeading(e.s)) > .5) cap(gap - 1.5, 3.5, 'blocked');      // round a car that stands in our lane: slowly enough to stop if it doesn't work out
  }
  return { v, why, who, a: -Math.max(slow, hard), person: why === 'person' ? block : null };
}
const solve = (f, y) => { let lo = 0, hi = 1; for (let i = 0; i < 11; i++) { const m = (lo + hi) / 2; f(m) < y ? lo = m : hi = m; } return hi; };
/* pedals for an acceleration demand */
export function pedals(sim, want, dt, hold, ff = 0) {
  const e = want - sim.v; let a = clamp(e * 1.25 + ff * clamp(1 - e / .8, 0, 1), e < -2.8 ? -4.5 : Math.min(-2.3, ff), 1.6); if (want < .25 && sim.v < .6) return { throttle: 0, brake: hold ? .45 : .35 };
  const g = -(sim.grade || 0) * G, need = a - g + .1;
  if (a > -.25 && need > 0) { const f = Math.min(27500, 178000 / Math.max(1, sim.v)) / (12000 + 75 * sim.load), up = Math.max(0, -g); return { throttle: solve(T => f * Math.pow(T, 1.15) + up * climbHelp(T, sim.v), need), brake: 0 }; }
  return { throttle: 0, brake: a < -.3 && -a + g > .45 ? solve(p => brakeDecel(p) + Math.max(0, g) * brakeHelp(p, sim.v), -a + g - .45) : 0 };
}
export { isPerson };

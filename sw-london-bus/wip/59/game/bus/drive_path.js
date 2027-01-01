// Where the bus ought to be: the reference path (drive line + pulling into stops + passing parked cars), a small predictive
// steering controller used by both lane help and the autopilot, and the autopilot's right foot.
import { clamp, wrapAngle } from '../core/geo.js';
import { smooth, isTall, lockAt, DMAX, brakeDecel, brakeHelp, climbHelp, G, MPH } from './drive_sim.js';
const isPerson = k => /person|\bped|people|child|runner|walk/.test(k || '');   // not a moped
const ENDS = [[1, 1.27], [1, .6], [1, 0], [1, -.6], [1, -1.27], [-1, 1.27], [-1, -1.27]];      // the ends hang over: front and back, across the bus
/* what does the queue this car stands in wait for? Follow it to the front: 'red', 'claim' or 'yield' (a give-way line), or '' if it waits for us or for nothing we know */
const front = o => { let n = 0; while (o && n++ < 20) { if (o.id === 'bus') return ''; if (/^(red|claim|yield)$/.test(o.reason)) return o.reason !== 'red' && o.ex === 'bus' ? '' : o.reason; if (!o.lead || o.lead === o) return ''; o = o.lead; } return ''; };
export const atRed = o => front(o) === 'red', atLine = o => /claim|yield/.test(front(o));
/* does this car stand for somebody further on, and nobody in front of it for us? no room beyond the junction, a car turning: that dissolves without us */
export const inRow = o => { let n = 0; if (!o.lead || o.lead === o) return false; while (o && n++ < 20) { if (o.id === 'bus' || o.why === 'bus' || o.ex === 'bus') return false; if (!o.lead || o.lead === o) return true; o = o.lead; } return false; };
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
    const L = this.line, D = this.d, wb = D.wheelbase / 2, at = k => { const q = clamp(s + k, 0, L.length), p = L.at(q), h = this.bodyAt(q), o = clamp(this.shift(q) + this.user, -7, 7), n = L.smoothHeading(q, 2); return [p.x - Math.sin(n) * o, p.y + Math.cos(n) * o, h]; }, a = at(0), ex = sim.x - a[0], ey = sim.y - a[1], eh = wrapAngle(sim.h - a[2]);
    for (let k = 0; k <= far; k += .5) { const g = Math.max(0, 1 - k / 6), q = k ? at(k) : a, h = q[2] + eh * g, C = Math.cos(h), S = Math.sin(h), dx = x - q[0] - ex * g, dy = y - q[1] - ey * g, f = dx * C + dy * S, l = Math.abs(dy * C - dx * S); if (f < wb + D.frontOverhang + r && f > -wb - D.rearOverhang - r && l < D.width / 2 + r) return k; }
    return null;
  }
  /* where the middle of the wheelbase and the heading will be k metres on, along our line from where the bus stands now */
  poses(sim, s, from, to, step) {
    const L = this.line, wb = this.d.wheelbase / 2, at = k => { const q = clamp(s + k, 0, L.length), p = L.at(q), n = L.smoothHeading(q, 2), o = clamp(this.shift(q) + this.user, -7, 7); return [p.x - Math.sin(n) * o, p.y + Math.cos(n) * o, this.bodyAt(q), n - this.curv(q) * wb]; }, a = at(0), ex = sim.x - a[0], ey = sim.y - a[1], eh = wrapAngle(sim.h - a[2]), out = [];
    for (let k = from; k <= to; k += step) { const g = Math.max(0, 1 - k / 6), q = at(k), x = q[0] + ex * g, y = q[1] + ey * g, h = q[2] + eh * g; out.push({ k, x, y, h }); if (Math.abs(wrapAngle(q[3] - q[2])) > .01) out.push({ k, x, y, h: q[3] + eh * g }); } return out;      // in bends both guesses at how the body lies: whoever is in the way of either is in the way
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
    const au = !!(this.own || this.thumb); if (au !== this.lcA) { this.lcA = au; this.lc?.clear(); this.lq?.clear(); }      // with pad and keys the line stays as it always was
    let v = (this.lc ||= new Map()).get(k); if (v !== undefined) return v; const o = (this.lq ||= new Map()).get(k); if (o && o.n > this.turns) return o.v; let sum = 0, w = 0, sure = true;
    for (let d = -4; d <= 4; d++) { let m = -.6; for (let j = -6; j <= 4; j++) { const u = this.need(k + d + j); if (u === null) sure = false; else if (u > m) m = u; } let rm = 9; for (let j = au ? -12 : 0; m > -.6 && j <= (au ? 12 : 0); j += 2) rm = Math.min(rm, this.kerbs(k + d + j, this.surf)[0] - 1.72 + .1 * Math.abs(j)); m = Math.max(-.6, Math.min(m, rm));      // a side road opening is no room: the kerb is back a few metres on
      const g = 5 - Math.abs(d); sum += m * g; w += g; }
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
    let o = this.nudge(s) + this.wide(s); const k = this.dock, c = this.clearOf(s), o0 = o; o += Math.max(0, c - o) * smooth(-.6, -.2, c); if (this.trim) o *= 1 - this.trim; const way = o - o0;      // way: how far we give way to the oncoming lane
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
    const IS = (this.own || this.thumb) && v < 9 ? (this.islands || []).filter(q => Math.abs(q[0] - sim.x) < 22 && Math.abs(q[1] - sim.y) < 22) : [], PO = (this.own || this.thumb) && v < 7 ? (this.seen || []).filter(e => (e.post || e.person && e.still && IS.some(q => { const x = e.o.x - q[0], y = e.o.y - q[1], C = Math.cos(q[2]), S = Math.sin(q[2]); return Math.abs(x * C + y * S) < q[3] / 2 + .5 && Math.abs(-x * S + y * C) < q[4] / 2 + .4; })) && Math.hypot(e.o.x - sim.x, e.o.y - sim.y) < 19) : [], nose = D.wheelbase + (D.frontOverhang || 2.65), tail = nose - D.length;      // posts and bollards on islands: the overhanging ends must miss them, not only the wheels
    const wb = D.wheelbase, lock = lockAt(v, wb), rate = .7 / (1 + Math.max(0, v - 2) * .16) * ds / v, hw = D.track / 2 + .18, mL = zone ? .1 : .27;
    /* soft ground or road, by the half-metre squares the ground itself is known in: each square is asked once per plan, the several thousand looks after that cost nothing. SQ holds the plan's number: 2n = road, 2n + 1 = not */
    const SQ = this.sq ||= new Int32Array(16384), tn = this.turns * 2, gx = Math.floor(sim.x * 2) - 64, gy = Math.floor(sim.y * 2) - 64;
    const ask = (px, py, k) => { const u = off_(surf(px, py).kind) ? tn + 1 : tn; if (k >= 0) SQ[k] = u; return u; };
    const run = (a, b, lim = 1e18) => {
      let x = sim.x - Math.cos(sim.h) * wb / 2, y = sim.y - Math.sin(sim.h) * wb / 2, h = sim.h, d = sim.delta, im = 0, ir = 0, iF = 0, c = 1.2 * (a - b) ** 2 + .5 * (a - sim.delta) ** 2;
      for (let k = 0; k < N && c < lim; k++) {
        d += clamp((k < N / 2 ? a : b) - d, -rate, rate); const dh = ds * Math.tan(d) / (wb * (1 + .0022 * v * v)); x += Math.cos(h + dh / 2) * ds; y += Math.sin(h + dh / 2) * ds; h += dh;
        const C = Math.cos(h), S = Math.sin(h), mx = x + C * wb / 2, my = y + S * wb / 2, fx = x + C * wb, fy = y + S * wb;
        while (im < n && (mx - X[im]) * HX[im] + (my - Y[im]) * HY[im] > .5) im++; while (ir < n && (x - X[ir]) * HX[ir] + (y - Y[ir]) * HY[ir] > .5) ir++; while (iF < n && (fx - X[iF]) * HX[iF] + (fy - Y[iF]) * HY[iF] > .5) iF++;      // written out: as calls their numbers would be most of the waste
        const e = (mx - X[im]) * -HY[im] + (my - Y[im]) * HX[im], he = HX[im] * S - HY[im] * C, w = k > N * .7 ? 1.4 : 1; c += w * (e * e + 1.5 * he * he) + .12 * w * e ** 4;
        if (tight && surf) for (let w = 0; w < 8; w++) { const l = LAT[w >> 1], q = l * hw, fr = w & 1, px = (fr ? x + C * wb : x) - S * q, py = (fr ? y + S * wb : y) + C * q, i = Math.floor(px * 2) - gx, j = Math.floor(py * 2) - gy, k = i < 0 || j < 0 || i > 127 || j > 127 ? -1 : j * 128 + i; let u = k < 0 ? 0 : SQ[k]; if (u !== tn && u !== tn + 1) u = ask(px, py, k); if (u !== tn) c += Math.abs(l) > 1.1 ? fr ? 3 : 4.5 : fr ? 12 : 15; }
        for (const e of PO) { const dx = e.o.x - x, dy = e.o.y - y, F = dx * C + dy * S; if (F > nose + .15 || F < tail - .15) continue; const o = 1.275 + (e.person ? 1.1 : .1) + (e.o.wid || .2) / 2 - Math.abs(-dx * S + dy * C); if (o > 0) c += (e.person ? 400 : 30) * o * o; }
        for (const q of IS) for (let E = 0; E < ENDS.length; E++) { const F = ENDS[E][0], o = ENDS[E][1], u = F > 0 ? nose : tail, dx = x + C * u - S * o - q[0], dy = y + S * u + C * o - q[1], ch = Math.cos(q[2]), sh = Math.sin(q[2]), g = Math.min(q[3] / 2 + .05 - Math.abs(dx * ch + dy * sh), q[4] / 2 + .05 - Math.abs(-dx * sh + dy * ch)); if (g > 0) c += 150 * g * g; }
        const r = (x - X[ir]) * -HY[ir] + (y - Y[ir]) * HX[ir], f = (fx - X[iF]) * -HY[iF] + (fy - Y[iF]) * HX[iF];   // keep every wheel off the kerbs, rear nearside above all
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
  /* which way the body points when its middle is at s: the back axle follows the nose, so the heading trails the line's by half a wheelbase, and for some metres after a bend the nose still points outwards */
  bodyAt(s) {
    const M = this.bh ||= new Map(), k = Math.round(clamp(s, 0, this.line.length) * 2); let v = M.get(k); if (v !== undefined) return v; const L = this.line, f = 1 - Math.exp(-.5 / (this.d.wheelbase / 2)); v = L.smoothHeading(Math.max(0, k / 2 - 14), 2);
    for (let j = k - 27; j <= k; j++) v += wrapAngle(L.smoothHeading(Math.max(0, j / 2), 2) - v) * f; M.set(k, v); return v;
  }
  /* something as tall as a mirror stands there: how far out, left (+) of the line, the middle of the bus may be for the mirror just to touch it on its way by, true outline against true arc. right: it stands on our right */
  mirrorLim(o, s, hs, right) {
    const L = this.line, X = this.d.mirrorX, w = this.d.mirrorWidth / 2, C = Math.cos(o.h || 0), S = Math.sin(o.h || 0), a = (o.len || .5) / 2, b = (o.wid || .5) / 2, g = right ? 1 : -1, p = this.mp ||= {}, F = this.mf ||= [0, 0, 0, 0], Z = this.mz ||= [0, 0, 0, 0]; let lim = -9;
    for (let q = s - hs - X - 1.5; q <= s + hs - X + 1.5; q += .5) {
      const at = clamp(q, 0, L.length), h = this.bodyAt(at), c = Math.cos(h), z = Math.sin(h); L.at(at, p); const dx = o.x - p.x, dy = o.y - p.y;
      for (let i = 0; i < 4; i++) { const u = i === 0 || i === 3 ? a : -a, t = i < 2 ? b : -b, x = dx + C * u - S * t, y = dy + S * u + C * t; F[i] = x * c + y * z - X; Z[i] = (y * c - x * z) * g; }      // corners as the bus sees them: F ahead of the mirror, Z towards us
      for (let i = 0; i < 4; i++) { const j = i + 1 & 3; let f0 = F[i], f1 = F[j], z0 = Z[i], z1 = Z[j]; if (f0 > f1) { let t = f0; f0 = f1; f1 = t; t = z0; z0 = z1; z1 = t; } if (f1 < -.35 || f0 > .35) continue; const d = f1 - f0 || 1e-6; lim = Math.max(lim, z0 + (z1 - z0) * clamp((-.35 - f0) / d, 0, 1), z0 + (z1 - z0) * clamp((.35 - f0) / d, 0, 1)); }
    }
    const at = clamp(s - hs - X, 0, L.length), slip = Math.abs(wrapAngle(this.bodyAt(at) - L.smoothHeading(at, 2))); return lim < -8 ? null : (lim + w + Math.min(.16, slip * 2.2)) * g;      // coming out of a bend we are never exactly where we should be: up to 9 cm by the heading and 6 cm to the side
  }
  /* obstacles -> route coordinates; builds the list of parked things to pass */
  scan(list, s, now) {
    if (this.over) this.overAt = now; const out = [], L = this.line, hw = this.d.width / 2; this.avoid.length = 0; this.arms = []; this.edge = []; this.rooms = new Map(); this.sides = new Map();
    for (const o of list) {
      if (o.mode === 'loose') { this.edge.push({ o }); continue; }      // a bin gives way: go round it if there is room, never wait for it
      const n = L.nearest(o.x, o.y, s, 55), ds = n.s - s; if (Math.abs(n.off) > 11 || ds < -14) continue;
      if (n.s >= s + 54 || n.s <= 0) continue;
      const rel = (o.h || 0) - L.smoothHeading(n.s), c = Math.abs(Math.cos(rel)), q = Math.abs(Math.sin(rel)), person = isPerson(o.kind), len = o.len || .5, wid = o.wid || .5;
      const post = !!o.post, e = { o, post, s: n.s, off: n.off, hs: (len * c + wid * q) / 2, ho: (len * q + wid * c) / 2, v: (o.v || 0) * Math.cos(rel), person, still: Math.abs(o.v || 0) < .2 }; if (person) this.pace(o, e, now); out.push(e);
      if (this.own && !post && !person && (e.still || Math.abs(o.v) < 4 && Math.abs(e.s - s) < 16) && isTall(o) && Math.abs(e.off) < 6 && Math.abs(e.off - this.dockAt(n.s)) - e.ho - hw > -.25) { const right = e.off < this.dockAt(n.s), k = this.d.mirrorWidth / 2 + .22 + e.ho, X = this.d.mirrorX, sw = -this.curv(Math.max(0, n.s - X)) * (X * this.d.wheelbase + X * X) / 2; let lim = (right ? e.off + k : e.off - k) - sw; if (e.still) { const t = this.mirrorLim(o, n.s, e.hs, right); if (t !== null) { e.mir = t; e.mirR = right; lim = right ? Math.max(lim, t + .22) : Math.min(lim, t - .22); } } this.arms.push({ a: e.s - e.hs - 6.2, b: e.s + e.hs - 3, right, lim });      }      // sw: in a bend the nose runs wide
      if (this.own && !post && !person && !e.still && isTall(o) && e.off < 0 && e.off > -4.2 && c > .9 && !(Math.abs(o.v) < 4 && Math.abs(ds) < 16)) {      // as tall as a mirror and driving, on our right: overtaking us, or coming the other way. Lean away to where we meet, in good time
        const vb = Math.max(1, this.vel || 0), on = e.v < 0, m = on ? n.s - Math.max(0, ds) * -e.v / (vb - e.v) : n.s; if (on ? ds > -2 : ds > -12 && ds < 16) { const k = this.d.mirrorWidth / 2 + .32 + e.ho, X = this.d.mirrorX, sw = -this.curv(Math.max(0, m - X)) * (X * this.d.wheelbase + X * X) / 2; this.arms.push({ a: m - e.hs - 6.2, b: m + e.hs + (on ? 0 : 6), right: true, lim: e.off + k - sw }); } }
      const told = this.own && o.scripted && o.hold && o.noPass && !(this.waits && this.waits.get(o.id ?? o) > 150);      // part of a story and not over yet (road works at red, a lorry stuck): wait in front of it, do not go round. Two and a half minutes is longer than any of them lasts: then it is an obstacle like any other
      if (post && isTall(o) && (this.over || now - this.overAt < 8) && e.off > 0 && e.off < 3.4) { const X = this.d.mirrorX, k = this.d.mirrorWidth / 2 + .2 + e.ho; this.arms.push({ a: e.s - X - 9, b: e.s + e.hs - 3, right: false, lim: e.off - k - Math.max(0, this.slant || 0) * X }); }      // steering back in after a pass: the nose points at the kerb, so the mirror reaches further
      const fixed = !person && e.still && !told && (this.round.has(o.id ?? o) || post || o.parked || /^(parked|skip|barrier|cone|works)/.test(o.kind || '') || isBike(o) && e.off > .5 && !atRed(o) && !atLine(o) && !this.queued({ o, s: e.s }) && this.waits && this.waits.get(o.id ?? o) > (o.reason === 'letby' ? .5 : 1.9) || this.waits && this.waits.get(o.id ?? o) > (atRed(o) || isBike(o) && this.queued({ o, s: e.s }) ? 150 : o.lead && o.lead.id !== 'bus' && !o.lead.parked ? 90 : atLine(o) ? 75 : 45));
      e.told = told; e.fixed = fixed; if (!fixed) continue; if (post) { this.edge.push(e); continue; }
      const base = this.dockAt(n.s), need = hw + e.ho + (post ? .32 : isBike(o) ? 1.35 + Math.min(.45, Math.abs(this.curv(n.s)) * 14) + clamp((this.curv(n.s) - .05) * 12, 0, .65) : .55);
      if (Math.abs(e.off - base) < need) { const right = e.off - need, left = e.off + need, kl = this.kerbs(n.s, null); if (right < 0 && (e.off > -1.2 || kl[1] < 9 && -right + hw > kl[1])) { if (right > -5.5) this.avoid.push({ a: e.s - e.hs, b: e.s + e.hs, off: right, bike: isBike(o) ? o : null }); } else if (left > 0 && left < 3) this.avoid.push({ a: e.s - e.hs, b: e.s + e.hs, off: left }); }
    }
    return this.seen = out;
  }
  /* somebody on a bicycle who waits in a queue, not at the kerb: we wait behind them */
  queued(e) { const o = e.o; return !!(o.lead && o.lead.id !== 'bus') || (this.seen || []).some(q => !q.person && !q.post && !isBike(q.o) && !q.o.parked && Math.abs(q.v) < 2 && q.s > e.s && q.s - q.hs < e.s + 24 && Math.abs(q.off - this.dockAt(q.s)) - q.ho < this.d.width / 2 && Math.cos((q.o.h || 0) - this.line.smoothHeading(q.s)) > .5); }
  /* does another road meet ours at s? */
  mouth(s) {
    const k = Math.round(s / 3) * 3; let v = (this.jn ||= new Map()).get(k); if (v !== undefined) return v; const N = this.net && this.net(); if (!N?.lanesNear) return false; const p = this.line.at(k), h = this.line.smoothHeading(k), near = N.lanesNear(p.x, p.y, 9); if (!near.length) return false; v = false;
    for (const l of near) { if (l.kind && l.kind !== 'road') continue; const n = l.line.nearest(p.x, p.y), g = l.line.at(n.s); if (Math.hypot(g.x - p.x, g.y - p.y) < 7 && Math.abs(Math.cos(g.h - h)) < .75) { v = true; break; } }
    for (const m of N.minis || []) if (Math.hypot(m[0] - p.x, m[1] - p.y) < 14) v = true; this.jn.set(k, v); return v;
  }
  /* out into the other lane to get by people on bicycles with room to spare: only where the road is wide and straight enough and nothing comes for as long as it takes. Called ten times a second after scan(); free = metres until something we have to stop or slow down for */
  /* round somebody who stands there with a bicycle, out over the middle: only when nobody comes for as long as it takes; else we stay behind them, in our lane */
  heldBy(s, v, off, cars, dt) {
    const hw = this.d.width / 2, L = this.line, nose = this.d.wheelbase / 2 + this.d.frontOverhang, tail = this.d.length - nose; const was = this.holds || null; let asked = false; this.holds = null; const G = this.light; if (!G || !G.go || this.lightId !== G.id) this.greenT = G && !G.go ? 0 : -1; else if (this.greenT >= 0) this.greenT += dt; this.lightId = G ? G.id : null;      // how long it has been green: -1 when we did not see it change
    for (const a of this.avoid) { if (!a.bike || a.b < s - tail) continue; const room = a.a - s - nose; if (room < 6 + v * v / 3 - .8 && !(v < 1.2 && room > 1.2 && off > a.off + .45)) continue; asked = true;      // under way: finish it
      if (G && G.s > s + nose - .5 && G.s < a.b + this.d.length + 6 && (!G.go || this.greenT > 8)) { this.holds = { id: 'light', light: true }; break; }      // it would catch us half out in the junction: behind them until it has just changed
      const near = Math.max(0, room - 5), u = Math.max(v, 3), T = 2 + (v < 1.5 ? 5 : 0) + near / u + (a.b - a.a + this.d.length + 12) / 2.2, slack = this.heldT > 60 ? .6 : 1; let kink = 0; for (let d = -15; d <= 18; d += 3) kink = Math.max(kink, Math.abs(this.curv(a.a + d))); kink = kink > .03;
      for (const c of cars) { if (c.parked || c.lout && (c.v || 0) < .6 || c.id === a.bike.id || Math.hypot(c.x - a.bike.x, c.y - a.bike.y) > 190) continue; const n = L.nearest(c.x, c.y, s + 70, 110), rel = Math.cos((c.h || 0) - L.smoothHeading(n.s));
        const F = kink && L.at(s + nose); if (kink && rel < .6 && n.s > s + 2 && (c.v || 0) > .3 && Math.hypot(c.x - F.x, c.y - F.y) < 24 && (F.x - c.x) * Math.cos(c.h) + (F.y - c.y) * Math.sin(c.h) > -2) { this.holds = c; break; }
        if (kink && rel < .6 && (c.v || 0) > .5 && n.s > s && Math.hypot(c.x - a.bike.x, c.y - a.bike.y) < 14 + c.v * T * .6 * slack && (c.x - a.bike.x) * Math.cos(c.h) + (c.y - a.bike.y) * Math.sin(c.h) < 4) { this.holds = c; break; }      // in a tight corner they come out of the side streets too: whoever drives towards it
        const w = (c.wid || 1.8) / 2; if (rel < -.3 && n.s < s + 2 && n.s > s - tail - 2 && (c.v || 0) < 1.5 && Math.abs(n.off) < 8 && n.off + w > a.off - hw - .5) { this.holds = c; break; }      // stands beside us, where we have to go
        if (rel > -.3 || n.s < s + 2) continue; const cv = c.v < 3 && G && G.go && (c.reason === 'red' || c.reason === 'lead') ? 4 : Math.max(0, c.v || 0); const in_ = Math.sin(c.h - L.smoothHeading(n.s)); if (Math.abs(n.off) > 8 || n.off + w + (n.off < -4 ? Math.min(-4 - n.off, Math.max(0, in_ * 12)) : 0) < a.off - hw - (this.heldT > 30 ? 1.1 : 1.6) - (was && was.id === c.id ? .6 : 0)) continue;      // one still turning in ends up nearer the middle
        const front = n.s - (c.len || 4.4) / 2; if (front - Math.max(cv, cv > .5 || c.reason === 'red' ? Math.min(8, cv + 2) : 0) * T * slack < a.b + (was && was.id === c.id ? 30 : 22)) { this.holds = c; break; } } if (this.holds) break; }
    if (this.holds) this.clearT = 0; else if (was && asked && (this.clearT = (this.clearT || 0) + dt) < .8) this.holds = was;      // off only when it has been clear for a moment: each false start brings us nearer to them without getting us out
    if (this.holds) { this.heldT = (this.heldT || 0) + dt; this.avoid = this.avoid.filter(a => !a.bike); } else if (v > 1.5) this.heldT = 0;
  }
  overtake(s, v, off, limit, cars, free, dt) {
    this.heldBy(s, v, off, cars, dt);
    const hw = this.d.width / 2, L = this.line, len = this.d.length, nose = this.d.wheelbase / 2 + this.d.frontOverhang, tail = len - nose, O = this.over, is = e => isBike(e.o) && e.v > .4 && e.v < 8.5 && Math.cos((e.o.h || 0) - L.smoothHeading(e.s)) > .8;
    const look = (bikes, on) => {      // null when it cannot be done from here, else how far right
      const first = bikes[0], last = bikes[bikes.length - 1], vc = Math.max(...bikes.map(e => e.v)); let off = 0; for (const e of bikes) off = Math.min(off, e.off - e.ho - hw - 1.78); if (off < -4.6 || off > -.3) return null;
      const vb = Math.min(limit, 12.5), R = last.s + last.hs + tail + 13 - s; let u = Math.max(v, 1), S = on ? 0 : 2.5 * u, T = on ? 0 : 2.5; while (S - vc * T < R && T < 20) { u = Math.min(vb, u + .09); S += u * .1; T += .1; } if (T >= 20 || S + 8 > free) return null; for (let d = 2; d < S + 6; d += 3) off = Math.min(off, this.kerbs(Math.round(s + d), this.surf)[0] - .75 - .3 - hw - 1.78); if (off < -4.6) return null;      // where the road narrows they come out: room for that too
      let own = !on;      // own: 1.5 m to spare without leaving our half of the road
      for (let d = 0; own && d < S + 12; d += 3) { const k = this.kerbs(Math.round(s + d), this.surf); if (off - hw - .2 < (k[0] - k[1]) / 2 + .1) own = false; }
      if (!on) this.overOwn = own; const far = on || own ? 0 : 30; if (S + 8 + far > free) return null; if (far) for (let d = -9; d < S + 12 + far; d += 3) if (this.mouth(s + d)) return null;
      for (let d = 2; d < S + 12; d += 3) { if (Math.abs(this.curv(s + d)) > (on ? .03 : own ? .018 : .01)) return null; const k = this.kerbs(Math.round(s + d), this.surf); if (k[1] < hw - off + .35) return null; } if (Math.abs(wrapAngle(L.smoothHeading(s + S + 30 + far) - L.smoothHeading(s))) > (far ? .3 : .7)) return null;
      for (const q of this.islands || []) if (Math.abs(q[0] - first.o.x) + Math.abs(q[1] - first.o.y) < S + 40) { const n = L.nearest(q[0], q[1], s + S / 2, S / 2 + 20); if (n.s > s - 3 && n.s < s + S + 12 && n.off > off - hw - 1.4 && n.off < 1) return null; }
      for (const c of cars) { if (bikes.some(e => e.o === c || e.o.id === c.id)) continue; const reach = S + T * limit + 40 + far; if (Math.abs(c.x - first.o.x) + Math.abs(c.y - first.o.y) > 1.5 * reach) continue; const n = L.nearest(c.x, c.y, s + reach / 2, reach / 2 + 25), rel = Math.cos((c.h || 0) - L.smoothHeading(n.s)), cv = (c.v || 0) * rel, w = (c.wid || 1.8) / 2 + ((c.len || 4.4) / 2 - (c.wid || 1.8) / 2) * Math.sqrt(1 - rel * rel), dist = Math.hypot(c.x - L.at(n.s).x, c.y - L.at(n.s).y); if (dist > 9 || n.s >= s + reach + 20) continue;
        const inway = n.off < off + hw + w + .5 && n.off > off - hw - w - .5; if (c.parked || cv > -.3 && Math.abs(c.v || 0) < .3) { if ((inway || !c.parked && rel > .5 && Math.abs(n.off) < hw + w) && n.s > s + (inway ? -3 : 3) && n.s - (c.len || 4.4) / 2 < s + S + 14) return null; continue; }
        if (rel < 0) { if (n.s > s - 4 && n.s - Math.max(-cv, limit * .9) * T < s + S + 12 + (far && 40) && n.off < (own ? off - hw - .3 + w : hw + .5)) return null; }      // it comes towards us
        else if (n.s > s + 3 ? n.s + cv * T < s + S + 14 && Math.abs(n.off) < 4 : n.s > s - 28 && n.off < off / 2 && cv > v - 1) return null; }      // one ahead we would only come up behind; one behind already coming past us
      return off; };
    if (O) {
      const B = this.seen.filter(e => O.ids.has(e.o.id)); if (B.length) { O.a = Math.min(...B.map(e => e.s - e.hs)); O.b = Math.max(...B.map(e => e.s + e.hs)); O.v = Math.max(...B.map(e => e.v)); } else { O.a += O.v * dt; O.b += O.v * dt; } O.t += dt;
      if (B.length) { const need = Math.min(...B.map(e => e.off - e.ho - hw - 1.78)), lim = Math.max(-9, ...this.seen.filter(e => e.o.parked && !e.post && e.off < -1 && e.s + e.hs > s - tail && e.s - e.hs < s + nose + 25).map(e => e.off + e.ho + hw + .35));
        if (need < lim && !O.end && s - tail < O.b) O.drop = true; O.off = Math.max(lim, need < O.off ? Math.max(need, O.off - .09) : need > O.off + 1.2 ? Math.min(-.3, O.off + .7 * dt) : O.off); if (B.every(e => e.off > 4.5)) O.end = true; }      // no further out than the cars parked opposite allow; back in as they move away from us; off the road altogether: over
      const past = s - tail > O.b + (O.hurry ? 3 : 5), early = s + nose < O.a + .5; if (past) O.end = true; else if (early && !O.end && (O.q = (O.q || 0) + dt) > .3) { O.q = 0; const B2 = B.filter(is).sort((a, b) => a.s - b.s); if (B.length && (!B2.length || look(B2, true) === null)) O.drop = true; }
      const near = O.b + tail + 5 - s;      // metres of the whole pass still to go before we turn in again
      if (!O.end && !O.drop && s + nose > O.a - 6 && (O.w = (O.w || 0) + dt) > .15) { O.w = 0; const u = Math.max(4, v), S = (near > 0 ? near * Math.max(v, O.v + 2) / Math.max(2, Math.min(limit, v + 1) - O.v) : 0) + 3 * u, T = S / u, by = s - tail > O.b + .5; for (const c of cars) { if (O.ids.has(c.id) || Math.hypot(c.x - this.line.at(clamp(s, 0, L.length)).x, c.y - this.line.at(clamp(s, 0, L.length)).y) > 150) continue; const n = L.nearest(c.x, c.y, s + 60, 95), rel = Math.cos((c.h || 0) - L.smoothHeading(n.s)); if (rel > .5 && (c.v || 0) > .5 || n.s < s + nose || n.s - s > 130 || n.off > hw + .4 || n.off < O.off - hw - 1.4) continue; const cv = Math.max(0, -(c.v || 0) * rel), g = n.s - (c.len || 4.4) / 2 - s - nose;
        if (g < S + cv * T + 6) { if (by) O.hurry = true; else O.drop = true; break; } } }      // something comes, or stands in the way: past them already, then in at once, else brake and drop in behind them again
      if (O.drop && !O.end && s - tail > O.b + .5) { O.drop = false; O.hurry = O.end = true; }      // they are behind us by now
      if (O.drop && s + nose < O.a - 1.5 - Math.max(0, v - O.v + .3) ** 2 / 5) O.end = O.gone = true; if (O.t > 30 && !O.drop) O.end = true; const beside = this.seen.some(e => !isBike(e.o) && !e.person && !e.post && !e.fixed && !e.o.parked && e.off > off && e.s + e.hs > s - tail - .5 && e.s - e.hs < s + nose + .3 && e.off - off - e.ho - hw < .8 || isBike(e.o) && e.s + e.hs > s - tail - 1.2 && e.s - e.hs < s + nose + .8 && Math.abs(e.off - off) - e.ho - hw < 2);  O.side = beside ? Math.min(9, ...this.seen.filter(e => is(e) && e.s + e.hs > s - tail - 1.2 && e.s - e.hs < s + nose + .8).map(e => Math.abs(e.off - off) - e.ho - hw)) : 9;      // never in on somebody beside us, whatever else: they go by first
      if (!(O.end && beside)) O.k = clamp(O.k + (O.end ? O.drop || O.hurry ? -.9 : -.45 : .5) * dt, 0, 1); if (O.end && O.k <= 0 && !beside && off > this.shift(s) - .45) { this.over = null; if (O.gone) this.overT = 3; } else if (O.k > 0 || beside) this.avoid.push({ a: Math.min(O.a, s + 6), b: Math.max(O.b + 5, s), off: O.end && beside ? Math.min(off, O.off * O.k * O.k * (3 - 2 * O.k)) : O.off * O.k * O.k * (3 - 2 * O.k), over: true }); return;
    }
    if ((this.overT = (this.overT ?? 0) - dt) > 0 || v < .8 && !this.seen.length) return; this.overT = .4;
    const all = this.seen.filter(e => is(e) && e.s > s && Math.abs(e.off - this.shift(e.s)) - e.ho - hw < 1.5 && e.off > -1).sort((a, b) => a.s - b.s); if (!all.length || all[0].s - all[0].hs - s - nose > 24 || all[0].s - s - nose < 1) return;
    const G = [all[0]]; for (const e of all.slice(1)) if (e.s - G[G.length - 1].s < 20) G.push(e); if (G.length > 4) return; const w = look(G, false); if (w !== null) this.over = { own: this.overOwn, ids: new Set(G.map(e => e.o.id)), off: w, k: 0, t: 0, a: G[0].s - G[0].hs, b: G[G.length - 1].s, v: G[0].v };
  }
  dockAt(s) { const k = this.dock; return k && this.dockW > .5 && s > k.a - 6 && s < k.b + 6 ? k.off : 0; }
}
const isBike = o => /^cyclist/.test(o.kind || '');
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
  if (tr.over?.drop && !tr.over.end) { cap(0, 0, 'oncoming'); }      // back in behind them
  if (tr.over?.end && tr.over.side < 1.3) cap(0, 0, 'cyclist beside');      // half in and somebody comes up on the inside: stand until they are by
  if (tr.over?.drop && tr.over.end) cap(tr.over.a - s - tr.d.wheelbase / 2 - tr.d.frontOverhang - 2, Math.max(0, tr.over.v - .3), 'follow');      // and not up beside them while we steer in
  const hw = tr.d.width / 2; let block = null, cg = 1e9, hard = 0;
  for (const e of tr.seen || []) { cur = e; if (e.o.turnOf === 'bus') continue;      // it stands and lets us by: only its true outline counts, which the look at the swept path sees to
   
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
    if (!e.post && Math.abs(e.o.v || 0) < 1.5 && gap < 34 && gap > -1.5 && isTall(e.o)) { let m = side + hw - tr.d.mirrorWidth / 2; if (e.mir !== undefined) { const u = tr.shift(Math.max(0, e.s - tr.d.mirrorX)) + tr.user; m = Math.min(m, e.mirR ? u - e.mir : e.mir - u); } if (m < .22) cap(gap - 3, m < .06 ? .7 : 1.8, 'squeeze'); }      // as tall as a mirror and standing that close: slow down in good time, the look at the swept path reaches only 6 m
    if (tr.own && !e.post && !e.person && !e.still && isTall(e.o) && e.off < (o.off || 0) && e.s - s < 30 && e.s + e.hs > s + tr.d.mirrorX - .5 && Math.abs(Math.cos((e.o.h || 0) - tr.line.smoothHeading(e.s))) > .9) { const m = Math.abs(e.off - (o.off || 0)) - e.ho - tr.d.mirrorWidth / 2; if (m < .2) cap(gap - 3, m < .06 ? 2 : 4, 'squeeze'); if (m < .1 && e.v > .2 && e.v < sim.v + 1.5 && e.s - e.hs > s + tr.d.mirrorX - .4) { const room = e.s - e.hs - s - tr.d.mirrorX - .5 + e.v * e.v / 9; cap(gap - 3, 0, 'squeeze', 2, clamp(sim.v * sim.v / 2 / Math.max(.3, room), 1.2, 3.2)); } }      // the same while it is driving: slower until we have leaned away
    if (tr.own && !e.post && !e.o.parked && gap > -.5 && gap < 60 && (o.off || 0) < tr.shift(s) - .5 && Math.cos((e.o.h || 0) - tr.line.smoothHeading(e.s)) < -.5 && Math.abs(e.off - (o.off || 0)) - e.ho - hw < .35 && !tr.avoid.some(a => !a.over)) {      // we are out in the other lane and somebody faces us: stop far enough short of where they will stand to steer back in
      const w = Math.max(0, -e.v), d = gap - w * .7 - w * w / 6 - 4 - 7 * clamp(-(o.off || 0) / 2.2, 0, 1); cap(d, d < 0 && sim.v < 2 && gap > ((o.off || 0) < -1.9 ? 8 : 2.5) && !(tr.over && !tr.over.end) ? 1.2 : 0, 'oncoming'); if (d < 0 && sim.v > 1) hard = 4.5; else { const n = firm(sim.v, 0, d); if (n > hard) hard = n; } }
    if (e.v < -1 && side < .25 && tr.avoid.some(a => !a.over && a.a > s - 4)) { const a = tr.avoid.find(a => !a.over && a.a > s - 4); cap(a.a - s - front - 7, 0, 'oncoming'); continue; }
    if (e.told && side < .3 && gap > -1) cap(gap - 7, 0, 'blocked');      // far enough off to pull out once the way is free
    if (e.fixed && gap < 32 && gap > -1 && Math.abs(e.off - (e.post ? lane + ((o.off || 0) - tr.shift(s)) * Math.max(.2, 1 - gap / 9) : o.off || 0)) - e.ho - hw < (e.post ? .02 : .15)) cap(gap - 1.2, gap < 5 ? .9 : 2.5, 'blocked');   // not round it yet: ease up
    /* somebody on a bicycle, and we not yet beside them: past them with 1.5 m between us or not at all; past one who stands, at walking pace with a metre */
    const bike = !e.post && isBike(e.o) && e.v > -.4 && gap > -.3 && !(tr.over && !tr.over.end && tr.over.ids.has(e.o.id)), wide = bike ? e.v > .4 ? 1.5 : 1 : 0; if (isBike(e.o) && e.v > -.4 && e.v <= .4 && side < 1.5 && gap < 30 && gap > -tr.d.length - .5) cap(gap - 3, 2, 'squeeze');
    if (tr.over && !tr.over.end && tr.over.ids.has(e.o.id)) { if (gap > -.3 && Math.abs(e.off - (o.off || 0)) - e.ho - hw < 1.42) cap(gap - .8, Math.max(0, e.v), 'follow'); continue; }      // going by them: not level with them before we are far enough out
    if (bike && e.v <= .4 && e.off > (o.off || 0) && Math.abs(e.off - (o.off || 0)) - e.ho - hw < 1.05 + Math.min(.4, Math.abs(tr.curv(e.s)) * 12)) cap(gap - (gap < 1.2 ? .3 : .8), gap < 1.2 && (gap > .3 || Math.abs(e.off - (o.off || 0)) - e.ho - hw > .95) ? .4 : 0, 'squeeze');      // stopped level with them by a car in a bend, with the metre there: creep on, the rest comes with the lock; not level with them before the metre is there
    if (side < (e.post ? 0 : wide || (/cycl|moped/.test(e.o.kind || '') ? e.v > .4 ? .45 : .22 : .12)) && !(e.fixed && tr.avoid.length && side > (wide ? wide - .1 : -.05))) { if (bike && e.v <= .4 && tr.holds && sim.v > .1 && sim.v < 1.8 && gap < 6) hard = Math.max(hard, 1.6); cap(gap - (bike && e.v <= .4 && !tr.queued(e) ? 6 : 2.4) - (e.v > 1 ? .5 * e.v : 0), Math.max(0, e.v), e.v < .3 ? 'blocked' : 'follow'); const n = firm(sim.v, Math.max(0, e.v), gap - 1.7); if (n > hard) hard = n;
      const short = 2.4 + .5 * e.v - gap; if (e.v > 1 && short > .5) { cap(0, Math.max(0, e.v - Math.min(2.5, .6 * short)), 'follow'); if (gap < 1.5 && sim.v > e.v - 1) hard = Math.max(hard, 2.2); } }      // somebody has just pulled in: drop back, not only keep up with them
    else if (!e.still && !e.post && e.v > .25 && e.v < 14 && gap < 26 && e.s > s + 1) {      // moving off, or over, into our lane: let them in. How soon are they in our way, at the rate they come across?
      const to = (e.o.v || 0) * Math.sin(e.o.h - tr.line.smoothHeading(e.s)) * (e.off > lane ? -1 : 1); if (to > .2 && side - .3 < to * Math.min(3, .8 + Math.max(0, gap) / Math.max(1, sim.v - e.v))) { cap(gap - 2.4 - .5 * e.v, Math.max(0, e.v - (gap < 1 ? 1.8 : 0)), 'follow'); const n = Math.max(gap < 1 && sim.v > e.v - 1 ? 2.5 : 0, firm(sim.v, e.v, gap - 1)); if (n > hard) hard = n; } }
    else if (e.still && !e.fixed && !e.post && side < .6 && Math.cos((e.o.h || 0) - tr.line.smoothHeading(e.s)) > .5) cap(gap - 1.5, 3.5, 'blocked');      // round a car that stands in our lane: slowly enough to stop if it doesn't work out
  }
  if (tr.over?.drop && !tr.over.end && sim.v > .3) hard = Math.max(hard, sim.v > tr.over.v - 1 ? 3.4 : 2); return { v, why, who, a: -Math.max(slow, hard), person: why === 'person' ? block : null };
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

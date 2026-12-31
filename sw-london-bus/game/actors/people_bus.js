// Passengers: waiting at the stop, filing on past the card reader to a seat, riding along, getting off by the centre door. Anyone inside lives in the space of the bus body.
import * as THREE from 'three';
import { clamp, damp, wrapAngle, hyp } from '../core/geo.js';
const v = new THREE.Vector3(), FALL = { doorFront: { x: 4.07, y: .33, z: -1.275 }, doorRear: { x: -.28, y: .33, z: -1.275 }, readerCard: [3.98, 1.36, -.06], driver: { x: 3.72, y: 1.17, z: .62 }, path: { front: [[4.07, .33, -1.6], [4.07, .33, -.62], [3.2, .33, -.05], [1, .33, 0], [-.9, .33, 0], [-1.25, .56, 0], [-4.2, .56, 0]], rear: [[-.28, .33, 0], [-.28, .33, -1.6]] }, seats: [], stand: [{ x: 1.75, y: .33, z: .05, h: 0 }, { x: .7, y: .33, z: .02, h: 0 }, { x: -1.7, y: .56, z: 0, h: 0 }] };
/* what standing passengers can hold, as built in tools/bus_int.py: upright poles [x, z, floor] and the loops hanging from the two ceiling rails */
const POLES = [[3.32, -.30, .33], [3.36, -1.10, .33], [2.22, -.26, .33], [1.32, -.26, .33], [.50, -.30, .33], [.44, -1.06, .33], [-1, -.30, .33], [-1.02, -1.06, .33], [.62, .46, .33], [-.42, .46, .33], [-1.9, .29, .56], [-2.72, -.29, .56], [-3.5, .29, .56], [-4.28, -.29, .56]], LOOPS = [];
for (let x = -3.9; x < 3.1; x += .78) { LOOPS.push([x, -.29], [x, .30]); }
/* Past the cab the gangway is a hand's breadth over a foot wide: the driver's door on one side (z .02), the pole at x 3.32 on the other. People go through there side on, arms in. */
const PASS = [[3.80, .33, -.37], [3.52, .33, -.225], [3.28, .33, -.205], [3.02, .33, -.14]], squeeze = x => { const u = clamp((x > 3.4 ? 3.95 - x : x - 2.86) / .32, 0, 1); return u * u * (3 - 2 * u); };
const TOUCH = [.04, .054, -.021];                                      // from the reader's anchor to the upper half of its yellow face, which looks along (0, .5, -.85)
export class Riders {
  constructor(W) { Object.assign(this, { W, waiting: new Map(), aboard: [], job: null, off: [], leaving: new Set(), sync: 0, ghosts: 0, taken: new Set(), rest: new Set() }); const on = (e, f) => W.ctx.on(e, f); on('bus:placed', () => { if (!W.ctx.state.keepRiders) this.reset(); }); on('stop:depart', () => this.cancel()); on('shift:end', () => this.cancel()); }
  get A() { const b = this.W.ctx.mods.bus, a = b && b.anchors; if (!a) return FALL; if (this._a !== a) { this._a = a; const m = this._m = { ...FALL, ...a, path: { ...FALL.path, ...a.path } };
      m.stand = (m.stand || []).map(q => POLES.some(o => Math.abs(o[2] - q.y) < .3 && hyp(o[0] - q.x, o[1] - q.z) < .2) && Math.abs(q.x - .55) < .01 ? { ...q, x: .32, z: .28 } : q); /* that place has a pole through the middle of it */ } return this._m; }
  onStreet() { let n = 0; const b = this.W.ctx.state.bus; for (const l of this.waiting.values()) for (const p of l) if (hyp(p.x - b.x, p.y - b.y) < 110) n++; return n; }
  reset() { for (const l of this.waiting.values()) for (const p of l) this.W.remove(p); this.waiting.clear(); for (const p of [...this.aboard, ...this.off, ...this.leaving, ...(this.job ? this.job.list : [])]) this.W.remove(p); if (this.job && this.job.now) this.W.remove(this.job.now); this.aboard.length = 0; this.off.length = 0; this.leaving.clear(); this.job = null; this.taken.clear(); this.sync = 0; this.fillNow = true; }
  stop(i, route) {
    const c = this.W.ctx, sh = c.state.shift, r = route || sh && (sh.route && sh.route.id || sh.route) || c.q.get('route') || 'R68-in', net = c.mods.net; let s = null; try { s = net && net.stops && (net.stops(r) || [])[i]; } catch (e) { c.warn('people stops', e); } if (s && s.waitArea) return s;
    const R = c.data.routes[r], q = R && R.stops[i]; if (!q) return null; const a = q.s ?? 0, p = R.drive.at(a), h = R.drive.smoothHeading(a), k = 3.6, x = p.x - Math.sin(h) * k, y = p.y + Math.cos(h) * k; return { s: a, x, y, h, flag: { x, y, h }, waitArea: { x: x - Math.cos(h) * 1.5, y: y - Math.sin(h) * 1.5, h, len: 5, depth: 1.4 } };
  }
  /* ---- at the stop */
  spots(st, n) { const a = st.waitArea, C = Math.cos(a.h), S = Math.sin(a.h), o = [], R = this.W.R, L = Math.max(a.len || 4, 3), D = Math.max(.3, (a.depth || 1.4) - .5), col = Math.max(2, Math.floor(L / .85)), row = Math.max(1, Math.round(D / .75) + 1); for (let i = 0; i < col; i++) for (let j = 0; j < row; j++) { const u = (i + .5) / col * L - L / 2 + (R() - .5) * .3, w = row > 1 ? (j / (row - 1) - .5) * D + (R() - .5) * .22 : (R() - .5) * .3; o.push({ x: a.x + C * u - S * w, y: a.y + S * u + C * w, k: R() * 1.1 - u / L * .7 }); } o.sort((p, q) => p.k - q.k); while (o.length < n) { const q = o[o.length % (col * row)]; o.push({ x: q.x - C * (L * .55 + R()), y: q.y - S * (L * .55 + R()), k: 0 }); } return o; }
  spawnWaiting(i, n, route) {
    const W = this.W, st = this.stop(i, route); if (!st || !(n > 0)) return []; const old = this.waiting.get(i) || [], cap = [7, 11, 14][W.ctx.quality.tier] ?? 11, m = Math.min(n, cap - old.length), sp = this.spots(st, old.length + m), l = old; l.stop = st; l.unseen = (l.unseen || 0) + n - Math.max(0, m); const late = m > 1 && W.R() < .24;
    for (let k = 0; k < m; k++) {
      const p = W.make(); if (!p) { l.unseen++; continue; } const q = sp[old.length + k - 0] || sp[k]; p.role = 'wait'; p.x = p.hx = q.x; p.y = p.hy = q.y; p.z = W.z(p.x, p.y); p.h = p.hh = st.h - Math.PI / 2 - W.R() * .8 + .15; p.stopI = i; const r = W.R();
      const K = this.kerbside(p.x, p.y), Q = this.apart(l, p, K[0], K[1]); p.x = p.hx = Q[0]; p.y = p.hy = Q[1]; const far = late && k === m - 1 && this.lateSpot(st);
      if (far) { p.late = true; p.x = p.hx = far[0]; p.y = p.hy = far[1]; p.z = W.z(p.x, p.y); p.hh = p.h = Math.atan2(st.y - p.y, st.x - p.x); }
      else if (W.rain() > .12 && W.R() < .55 && !st.shelter) W.give(p, 'umbrella', 1, 'umbrella'); else if (r < .34) W.give(p, 'phone', 1, 'phone'); else if (r < .42) W.give(p, 'cup', 1, 'carry'); else if (r < .47) W.give(p, 'phone', 1, 'call'); else if (r < .78) { W.setArm(p, 0, 'pockets'); W.setArm(p, 1, 'pockets'); } p.pocket = r >= .47 && r < .78; l.push(p);
    }
    this.waiting.set(i, l); return l;
  }
  loaded(x, y) { const g = this.W.ctx.mods.ground; return !g || !g.ready || g.ready(x, y); }
  /* a waiting place that is off the road and clear of the traffic lanes */
  kerbside(x, y) { const C = this.W.crowd; return this.tight(x, y) && C && C.footing(x, y, 5) || [x, y]; }
  /* room to stand: nobody else of the queue within arm's reach, or the nearest free spot up to 4 m off */
  apart(l, me, x, y) {
    const C = this.W.crowd, near = (u, v) => { let d = 9; for (const q of l) if (q !== me && !q.late) d = Math.min(d, hyp(q.hx - u, q.hy - v)); return d; }; let b = near(x, y), at = [x, y]; if (b >= .8 || !C) return at;
    for (let k = .4; k <= 4; k += .4) { const n = Math.ceil(k * 7), a0 = this.W.R() * 6.28; for (let i = 0; i < n; i++) { const u = x + Math.cos(a0 + i / n * 6.283) * k, v = y + Math.sin(a0 + i / n * 6.283) * k, d = near(u, v); if (d <= b || this.tight(u, v) || C.hard(u, v)) continue; b = d; at = [u, v]; if (b >= .8) return at; } }
    return at;
  }
  tight(x, y) { const C = this.W.crowd; return this.W.road(x, y) || !!C && (C.lane(x, y) < 1.7 || C.swept(x, y, .3)); }
  /* where somebody late for the bus starts from: on a footway some way off, never in the carriageway (the road may bend away from the line of the stop). Null when there is no such place */
  lateSpot(st) {
    const W = this.W, C = W.crowd, s0 = W.R() < .5 ? -1 : 1, d0 = 17 + W.R() * 5; if (!C) return null;
    for (const d of [d0, d0 - 3, d0 + 3, d0 - 6]) for (const s of [s0, -s0]) { const f = C.nearest(st.x + Math.cos(st.h) * d * s, st.y + Math.sin(st.h) * d * s, 7); if (!f) continue; const a = C.line(f.L).at(f.s); if (!this.loaded(a.x, a.y) || C.hard(a.x, a.y)) continue; const n = Math.ceil(hyp(a.x - st.x, a.y - st.y)); let wet = 0; for (let i = 1; i < n; i++) if (W.road(a.x + (st.x - a.x) * i / n, a.y + (st.y - a.y) * i / n)) wet++; if (wet < 3) return [a.x, a.y]; }   // and the run to the stop does not go through the road
    return null;
  }
  board(i, cb) { const l = this.waiting.get(i) || []; this.waiting.delete(i); const J = this.need(); J.stop = i; J.cb = cb; J.unseen = l.unseen || 0; J.st = l.stop || this.stop(i); J.t = 0; const d = this.world(this.A.path.front[0]); for (const p of l) { this.lower(p); p.role = 'queue'; p.count = true; p.k = p.late ? 99 : hyp(p.x - d.x, p.y - d.y); J.list.push(p); } J.list.sort((a, b) => (b.first || 0) - (a.first || 0) || a.k - b.k); }
  need() { return this.job ||= { list: [], now: null, t: 0, gap: 0, stop: null, cb: null, unseen: 0, wait: 0 }; }
  /* a scripted figure: comes to the platform, faces the driver and waits there until released */
  boardActor(p, stop) { const J = this.need(); this.lower(p); p.role = 'queue'; p.extra = true; p.count = false; p.first = p.talk ? 2 : 1; p.scripted = false; J.list.push(p); J.list.sort((a, b) => (b.first || 0) - (a.first || 0)); return p; }
  cancel() { const J = this.job; if (!J) return; this.job = null; for (const p of J.list) this.stranded(p); if (J.now) { const p = J.now; if (p.inside) this.toSeat(p); else this.stranded(p); } }
  stranded(p) { const W = this.W; this.lower(p); p.role = 'wait'; W.take(p, 'card'); for (const s of [0, 1]) if (p.arms[s].want === 'card' || p.arms[s].want === 'tap') W.setArm(p, s, null); if (p.runner && !p.told) { p.told = true; } p.out = null; this.rest.add(p); p.restT = 4 + W.R() * 5; p.look = null; p.sp = p.v = 0; if (!p.told && !p.arms[0].want && W.R() < .4) W.setArm(p, 0, 'beckon'); }
  /* ---- frames of reference */
  world(q) { const B = this.W.body(), b = this.W.ctx.state.bus; if (B) { v.set(q[0], q[1], q[2]).applyMatrix4(B.matrixWorld); return { x: v.x, y: -v.z, z: v.y }; } const C = Math.cos(b.h), S = Math.sin(b.h); return { x: b.x + C * q[0] + S * q[2], y: b.y + S * q[0] - C * q[2], z: b.z + q[1] }; }
  enter(p) { v.set(p.x, p.z, -p.y); if (this.W.inv) v.applyMatrix4(this.W.inv); p.bx = v.x; p.by = v.y; p.bz = v.z; p.bh = wrapAngle(p.h - this.W.ctx.state.bus.h); p.inside = true; p.look = null; }
  leave(p) { const q = this.world([p.bx, p.by, p.bz]); p.x = q.x; p.y = q.y; p.z = q.z; p.h = wrapAngle(p.bh + this.W.ctx.state.bus.h); p.inside = false; }
  aisle(x) { const f = this.A.path.front, n = f.length; if (x >= f[2][0]) return f[2]; for (let i = 2; i < n - 1; i++) if (x >= f[i + 1][0]) { const t = (x - f[i + 1][0]) / (f[i][0] - f[i + 1][0] || 1); return [x, f[i + 1][1] + (f[i][1] - f[i + 1][1]) * t, f[i + 1][2] + (f[i][2] - f[i + 1][2]) * t]; } return [x, f[n - 1][1], f[n - 1][2]]; }
  walkIn(p, q, vel, dt, near = .05) { const dx = q[0] - p.bx, dz = q[2] - p.bz, d = hyp(dx, dz), dy = q[1] - p.by; if (d < near) { p.by = q[1]; return true; } const st = Math.min(d, vel * dt), h = Math.atan2(-dz, dx); p.bh = wrapAngle(p.bh + clamp(wrapAngle(h + (p.skew || 0) - p.bh), -8 * dt, 8 * dt)); p.bx += dx / d * st; p.bz += dz / d * st; p.by += dy * Math.min(1, st / d); p.sp = vel; return false; }
  /* ---- places */
  choose(p) {
    const W = this.W, A = this.A, free = (A.seats || []).filter(s => !this.taken.has(s) && !s.cam && !(s.tip && W.R() < .7)), old = p.meta.old, up = !old && (p.meta.kid ? .7 : .42) > W.R() && (A.path.stairs || []).length > 2; let l = free.filter(s => (s.deck || 0) === (up ? 1 : 0)); if (!up && !old && l.length < 9 && W.R() < .55 || !l.length) l = [];
    if (!l.length) { const s = (A.stand || []).filter(s => !this.taken.has(s)); if (s.length) { const q = W.pick(s); this.taken.add(q); p.place = q; p.stands = true; return; } l = free; } if (!l.length) { p.place = { x: -1.5 + W.R() * 3, y: .33, z: (W.R() - .5) * .3, h: 0 }; p.stands = true; return; }
    const cost = s => (old ? Math.abs(s.x - 2) : 0) + W.R() * 5 + (this.beside(s) ? 5 : 0); let b = l[0], bc = 1e9; for (const s of l) { const c = cost(s); if (c < bc) { bc = c; b = s; } } this.taken.add(b); p.place = b; p.stands = false;
  }
  beside(s) { for (const q of this.taken) if (q !== s && q.deck === s.deck && Math.abs(q.x - s.x) < .3 && Math.abs(q.z - s.z) < .6) return true; return false; }
  route(p) {
    const A = this.A, s = p.place, o = [], x0 = p.bx; if (x0 > 3.5) o.push(...PASS); if ((s.deck || 0) && A.path.stairs) { for (const q of A.path.stairs) o.push(q); const y = A.path.stairs[A.path.stairs.length - 1][1]; o.push([s.x + .1, y, 0]); return o; }
    const f = A.path.front; if (x0 > f[2][0] && x0 <= 3.5) o.push(f[2]); const a = Math.min(f[2][0], x0), dir = s.x < a ? -1 : 1; for (const q of dir < 0 ? f.slice(3) : f.slice(3).reverse()) if ((q[0] - a) * dir > .1 && (s.x - q[0]) * dir > .1) o.push(q); o.push(this.aisle(s.x + (s.h ? 0 : .12))); return o;
  }
  toSeat(p) { if (!p.place) this.choose(p); p.role = 'aisle'; p.pts = this.route(p); p.pt = 0; p.pT = 0; if (!this.aboard.includes(p)) this.aboard.push(p); }
  settle(p) {
    const W = this.W, s = p.place, r = W.R(); p.role = 'ride'; p.bx = s.x + (p.stands ? 0 : .06); p.bz = s.z; p.by = p.stands ? s.y : s.y - .44; p.bh = s.h || 0; p.thin = false; p.skew = p.twist = 0; p.look = null; p.sp = 0; p.away = 0; W.take(p, 'card'); W.take(p, 'umbrella'); W.take(p, 'oarup'); W.take(p, 'stick'); W.take(p, 'note'); W.take(p, 'cup'); W.take(p, 'shopper'); for (const a of [0, 1]) if (['shopper', 'umbrella', 'pockets', 'tap', 'card', 'note', 'beckon', 'carry', 'stick', 'pole'].includes(p.arms[a].want)) W.setArm(p, a, null);
    if (p.stands) { p.seat = null; const [a, b] = this.grips(p), s = b && (!a || b.c < a.c - .03) && !p.props.length ? 1 : 0; if (p.grips[s]) W.setArm(p, s, p.grips[s].name); if (p.props.some(q => q.kind === 'phone')) W.setArm(p, 1, 'phone'); else if (r < .5 && !s && !p.props.length) W.give(p, 'phone', 1, 'phone'); return; } p.seat = { y: .44 }; p.slump = r * .12; p.feet = (W.R() - .5) * .08; W.setArm(p, 0, 'lap'); if (p.props.some(q => q.kind === 'phone')) W.setArm(p, 1, 'phone'); else if (r < .42) W.give(p, 'phone', 1, 'phone'); else W.setArm(p, 1, 'lap'); p.winT = W.R() * 6;
  }
  /* the nearest thing each hand of a standing passenger can take hold of without stretching: {name, at in the bus} or null */
  grips(p) {
    const C = Math.cos(p.bh), S = Math.sin(p.bh), k = p.scale, J = p.f.v.J, L = p.f.v.limb[0]; p.grips = [0, 1].map(s => {
      const i = 3 * L[s].i, sx = J[i] * k, sy = J[i + 1] * k, sz = J[i + 2] * k, R = (L[s].l1 + L[s].l2) * k, sg = s ? 1 : -1; let best = null, bc = .22;
      const go = (name, x, y, z) => { const dx = x - p.bx, dz = z - p.bz, X = dx * C - dz * S - sx, Z = (dx * S + dz * C - sz) * sg, Y = y - p.by - sy, d = hyp(X, Y, Z); if (X < -.02 || Z < -.20 || d > R * .93 + .05 || d < R * .5 || name === 'pole' && hyp(dx, dz) < .25 * Math.max(.8, p.f.v.h * k / 1.75)) return; const c = Math.abs(d - R * .82) + Math.max(0, -Z) + Math.max(0, .10 - X) * .5 + (name === 'strap' ? .02 : 0); if (c < bc) { bc = c; best = { name, at: [x, y, z], c }; } };
      const bell = p.by + 1.22; let y = p.by + sy - .20 * k; if (Math.abs(y - bell) < .11) y = bell + (y > bell ? .11 : -.11); for (const q of POLES) if (Math.abs(q[2] - p.by) < .3) go('pole', q[0], y, q[1]); for (const q of LOOPS) go('strap', q[0], 1.948, q[1]); return best;
    }); p.holds ||= [null, null]; this.holding(p); return p.grips;
  }
  holding(p) { const C = Math.cos(p.bh), S = Math.sin(p.bh); for (let s = 0; s < 2; s++) { const g = p.grips[s]; if (!g) { p.holds[s] = null; continue; } const o = p.holds[s] ||= [0, 0, 0], dx = g.at[0] - p.bx, dz = g.at[2] - p.bz; o[0] = (dx * C - dz * S) / p.scale; o[1] = (g.at[1] - p.by) / p.scale; o[2] = (dx * S + dz * C) / p.scale; } }
  /* side on past the cab, chest to the driver, eyes on the way ahead */
  slip(p) {
    const w = squeeze(p.bx); if (!w) { if (p.thin) { p.thin = false; p.skew = p.twist = 0; p.look = null; for (const s of [0, 1]) if (p.arms[s].want === 'pockets' && !(s && p.away > 0)) this.W.setArm(p, s, null); } return; }
    const t = 1.4 * w; if (!p.thin) { p.thin = true; p.look = { x: 1, z: 0 }; } for (let s = 0; s < 2; s++) if (!p.arms[s].want) this.W.setArm(p, s, 'pockets'); p.skew = t * .55; p.twist = t * .45; if (p.look) { p.look.x = Math.cos(t * .8); p.look.z = Math.sin(t * .8); }
  }
  /* a cup goes over to the left hand, the right one is for the card */
  freeHand(p) { for (const q of p.props) if (q.kind === 'shopper' && q.side) { q.side = 0; this.W.setArm(p, 0, 'shopper'); if (p.arms[1].want === 'shopper') this.W.setArm(p, 1, null); } else if (q.kind === 'cup' && q.side) { q.side = 0; this.W.setArm(p, 0, 'carry'); if (p.arms[1].want === 'carry') this.W.setArm(p, 1, null); } }
  drop(p) { if (p.place) this.taken.delete(p.place); p.place = null; const i = this.aboard.indexOf(p); if (i >= 0) this.aboard.splice(i, 1); }
  /* ---- getting off */
  alight(n, cb) {
    const W = this.W, r = this.A.doorRear; this.offCb = cb; this.offT = 0; const l = this.aboard.filter(p => !p.extra && p.role !== 'aisle' || p.extra && p.role === 'ride' && W.R() < .15).sort((a, b) => (b.up || 0) - (a.up || 0) || this.cost(a, r) - this.cost(b, r));
    for (let i = 0; i < n; i++) { let p = l[i]; if (!p || (p.place && p.place.deck && !p.up)) { const q = l.pop(); if (q) { this.drop(q); W.remove(q); } p = W.make(); if (!p) { this.ghosts++; continue; } p.inside = true; const s = this.A.path.front.at(-1); p.bx = s[0]; p.by = s[1]; p.bz = s[2]; p.bh = 0; } this.drop(p); this.sendOff(p, i); }
  }
  cost(p, r) { const s = p.place || { x: p.bx, deck: 0 }; return (s.deck ? 40 : 0) + Math.abs(s.x - r.x) + (p.stands ? -2 : 0); }
  sendOff(p, i) { const W = this.W, R = this.A.path.rear; W.take(p, 'phone'); W.setArm(p, 0, null); W.setArm(p, 1, null); p.seat = null; p.role = 'off'; p.tip = p.sway = 0; p.grab = undefined; p.hold = .15 + i * .35 + (p.sit > .5 ? .55 : 0); p.pT = 0; const a = this.aisle(p.bx), o = p.by > 1.6 ? [] : [a], x1 = R[0][0]; for (const q of this.A.path.front.slice(3)) if ((q[0] - p.bx) * (x1 - q[0]) > .05) o.push(q); if (p.bx < x1) o.sort((a, b) => a[0] - b[0]); p.pts = [...o, [x1 + (i % 2 ? .22 : -.22), R[0][1], R[0][2]], [x1 + (i % 2 ? .22 : -.22), R[0][1], -.75], [x1 + (i % 2 ? .22 : -.22), R[1][1], R[1][2] + .1]]; p.pt = 0; p.doorPt = p.pts.length - 2; this.off.push(p); }
  /* a bang: everybody aboard is thrown the way the bus was going; those standing grab hold */
  jolt(e) {
    const W = this.W, b = W.ctx.state.bus, J = Math.abs(e.impulse), dv = clamp(Number.isFinite(J) ? J / 12000 : Math.abs(e.speed || 0) * .12, 0, .8); if (dv < .02) return; const C = Math.cos(b.h), S = Math.sin(b.h), n = Number.isFinite(e.nx) && Number.isFinite(e.ny), F = n ? e.nx * C + e.ny * S : 1, R = n ? e.nx * S - e.ny * C : 0, L = this.lu ||= { f: 0, r: 0, vf: 0, vr: 0 };
    L.vf = clamp(L.vf + F * dv * 6, -3.2, 3.2); L.vr = clamp(L.vr + R * dv * 6, -3.2, 3.2); if (dv > .1) for (const p of this.aboard) if (p.role === 'ride' && p.stands) { const s = !p.arms[0].want ? 0 : !p.arms[1].want ? 1 : -1; if (s >= 0 && p.grab === undefined && p.grips && p.grips[s]) { W.setArm(p, s, p.grips[s].name); p.arms[s].fast = 4; p.grab = s; } p.grabT = 2.5 + W.R() * 3; }
  }
  /* ---- frame */
  update(dt) {
    const W = this.W, c = W.ctx, b = c.state.bus, doors = b.doors || 0, rear = b.doorRear ?? doors, A = this.A;
    for (const [i, l] of this.waiting) { const s = l.stop, d = hyp(b.x - s.x, b.y - s.y); if (d > 170 && l.near) { for (const p of l) W.remove(p); this.waiting.delete(i); continue; } if (d < 120) l.near = true; if (d < 150) for (const p of l) this.waitStep(p, l, d, dt, b); }
    for (const p of [...this.rest]) { if (p.gone) { this.rest.delete(p); continue; } if (W.crowd.dodge(p, dt, b) || W.crowd.offRoad(p, dt)) continue; p.sp = 0; if ((p.restT -= dt) < 0) { this.rest.delete(p); W.setArm(p, 0, null); W.crowd.adopt(p); } }
    if (this.job) try { this.jobStep(this.job, dt, b, doors, A); } catch (e) { c.warn('people board', e); this.cancel(); }
    // aboard
    const sway = clamp((b.v || 0) * (b.v || 0) * Math.tan(b.lock || 0) / 5.6 / 9, -.3, .3), surge = clamp(-(b.a || 0) / 12, -.25, .25); this.sw = damp(this.sw || 0, sway, 4, dt); this.su = damp(this.su || 0, surge, 5, dt); const L = this.lu ||= { f: 0, r: 0, vf: 0, vr: 0 }, h = Math.min(dt, .05); L.vf += (-70 * L.f - 8 * L.vf) * h; L.vr += (-70 * L.r - 8 * L.vr) * h; L.f += L.vf * h; L.r += L.vr * h;
    for (const p of [...this.aboard]) {
      if (p.gone) { this.drop(p); continue; } if (p.role === 'aisle') { p.pT += dt; this.slip(p); if (p.away > 0 && (p.away -= dt) <= 0) { W.take(p, 'card'); if (p.arms[1].want === 'pockets') W.setArm(p, 1, null); } const q = p.pts[p.pt], up = q && Math.abs(q[1] - p.by) > .25; if (!q || p.pT > 26) this.settle(p); else if (this.ahead(p) && p.pT < 12) p.sp = 0; else if (this.walkIn(p, q, up ? .72 : p.meta.old ? .7 : p.thin ? .85 : 1.02, dt, .09)) p.pt++; }
      else if (p.role === 'ride') { const k = Math.cos(p.bh), s = Math.sin(p.bh); p.sway = (this.sw * k + this.su * s) * (p.stands ? .8 : .45) + (L.r * k + L.f * s) * (p.stands ? 1.1 : .6); p.tip = (L.f * k - L.r * s) * (p.stands ? 1.2 : .7) + (p.stands ? this.su * k * .5 : 0); if (p.stands && p.place) { p.bx = p.place.x + L.f * .22; p.bz = p.place.z + L.r * .12; if (p.grips) this.holding(p); if (p.grabT > 0 && (p.grabT -= dt) <= 0 && p.grab !== undefined) { if (['strap', 'pole'].includes(p.arms[p.grab].want)) W.setArm(p, p.grab, null); p.grab = undefined; } } if (!p.stands) p.slump = damp(p.slump, .05 + (p.seed % 1) * .1 - this.su * k * .5, 3, dt); if ((p.winT = (p.winT || 0) - dt) < 0) { p.winT = 4 + W.R() * 9; const side = Math.sign(p.bz || 1); p.look = W.R() < .45 ? { x: .4, z: side } : null; } }
      else if (p.role === 'talk') { p.sp = 0; p.pT += dt; const h = Math.atan2(-(A.driver.z - p.bz), A.driver.x - p.bx); p.bh = wrapAngle(p.bh + wrapAngle(h - p.bh) * Math.min(1, dt * 6)); p.nod = .10 + Math.sin(p.pT * 2.1) * .05 * Math.sin(p.pT * .7); if (p.released || p.pT > 60) { p.nod = 0; W.take(p, 'note'); if (!p.props.length) W.setArm(p, 1, null); this.toSeat(p); } }
    }
    this.offStep(dt, b, rear, A); if ((this.sync -= dt) <= 0) { this.sync = 1.5; this.match(b, doors); }
    const sh = c.state.shift; if (sh && sh.bell && !this.bell) { const l = this.aboard.filter(p => p.role === 'ride' && !p.extra && !(p.place && p.place.deck)); for (const p of l.sort((a, b) => this.cost(a, A.doorRear) - this.cost(b, A.doorRear)).slice(0, 1 + (W.R() * 2 | 0))) this.getUp(p); } this.bell = !!(sh && sh.bell);
  }
  getUp(p) { p.tip = 0; p.grab = undefined; const s = (this.A.stand || []).filter(q => !this.taken.has(q) && Math.abs(q.x - this.A.doorRear.x) < 1.2); if (!s.length) return; const W = this.W; this.taken.delete(p.place); p.place = s[0]; this.taken.add(s[0]); p.stands = true; p.up = 1; p.seat = null; W.take(p, 'phone'); W.setArm(p, 0, null); W.setArm(p, 1, null); p.role = 'aisle'; p.pts = [this.aisle(p.bx), this.aisle(s[0].x)]; p.pt = 0; p.pT = 0; p.by = this.aisle(p.bx)[1]; }
  ahead(p) { const h = p.bh - (p.skew || 0), C = Math.cos(h), S = -Math.sin(h); for (const q of this.aboard) if (q !== p && q.role === 'aisle' && Math.abs(q.by - p.by) < .5) { const dx = q.bx - p.bx, dz = q.bz - p.bz, u = dx * C + dz * S; if (u > .05 && u < .55 && Math.abs(-dx * S + dz * C) < .35) return true; } return false; }
  lower(p) { if (p.arms[0].want === 'hail') this.W.setArm(p, 0, p.pocket ? 'pockets' : null); }   // the arm that hailed the bus comes down again
  waitStep(p, l, d, dt, b) {
    const W = this.W, s = l.stop; if (d > 52 || d < 9 || Math.abs(b.v) < 1 || (s.x - b.x) * Math.cos(b.h) + (s.y - b.y) * Math.sin(b.h) < -2) this.lower(p); if (!p.zs || d < 60 && !p.zs2) { p.z = W.z(p.x, p.y); p.zs = true; if (d < 60) p.zs2 = true; }
    if (!p.sure && this.loaded(p.hx, p.hy)) { p.sure = true; if (this.tight(p.hx, p.hy)) { const q = this.apart(l, p, ...this.kerbside(p.hx, p.hy)), far = d > 45 || !W.seen(p.x, p.y, p.z); p.hx = q[0]; p.hy = q[1]; if (far) { p.x = q[0]; p.y = q[1]; p.z = W.z(p.x, p.y); } else p.back = true; } }   // placed before the ground there had loaded
    if (W.crowd.dodge(p, dt, b)) { p.back = true; return; }
    if (p.back && d < 16 && Math.abs(b.v) < 2) { p.sp = p.v = 0; return; } if (p.back) { if (W.crowd.goTo(p, p.hx, p.hy, 1, dt, .1)) { p.back = false; } return; } p.sp = p.v = 0; p.h = wrapAngle(p.h + wrapAngle(p.hh - p.h) * Math.min(1, dt * 3));
    const u = (s.x - b.x) * Math.cos(b.h) + (s.y - b.y) * Math.sin(b.h), coming = d < 75 && u > -2 && d > 3; if (coming) { const a = wrapAngle(Math.atan2(b.y - p.y, b.x - p.x) - p.h); p.look = { x: Math.cos(a), z: -Math.sin(a) }; if (d < 55 && !l.hailed && Math.abs(b.v) > 2 && !p.late) { l.hailed = p; } if (l.hailed === p) { const on = d < 52 && d > 9 && Math.abs(b.v) > 1; p.aim = clamp(-a, -.9, .9) * .5; W.setArm(p, 0, on ? 'hail' : p.pocket ? 'pockets' : null); } if (d < 26 && p.pocket !== undefined && W.R() < dt * .4) { W.take(p, 'phone'); if (p.arms[1].want === 'phone' || p.arms[1].want === 'call') W.setArm(p, 1, null); } }
    else if ((p.lookT = (p.lookT ?? W.R() * 9) - dt) < 0) { p.lookT = 3 + W.R() * 9; const a = wrapAngle(s.h + Math.PI - p.h); p.look = W.R() < .45 ? { x: Math.cos(a), z: -Math.sin(a) } : null; }
  }
  jobStep(J, dt, b, doors, A) {
    const W = this.W, F = A.path.front, open = doors > .8 && Math.abs(b.v) < .3; J.t += dt; J.gap -= dt; J.shut = doors < .3 ? (J.shut || 0) + dt : 0; if (Math.abs(b.v) > .6 || J.open && J.shut > .5) return this.cancel(); if (open) J.open = true; const st = J.st, line = J.list, dir = J.dir ||= line.length ? Math.sign(line.reduce((s, p) => { v.set(p.x, p.z, -p.y); if (W.inv) v.applyMatrix4(W.inv); return s + (p.late ? 0 : v.x - F[0][0]); }, 0)) || 1 : 1;
    let k = 0; for (const p of [...line]) {                              // shuffle up in a file beside the door
      if (p.gone) { line.splice(line.indexOf(p), 1); continue; } const i = k++, slot = this.world([F[0][0] + (i ? dir * (.35 + .62 * (i - 1) + .3) : 0), 0, F[0][2] - .45 - (i ? .15 + (i % 2) * .16 : 0)]);
      if (p.late && open && !p.runner) { p.runner = true; p.jog = false; W.ctx.emit('runner', { person: p }); } const run = p.runner && hyp(slot.x - p.x, slot.y - p.y) > 1.6; if (p.late && !p.runner) continue; p.look = null;
      if (W.crowd.goTo(p, slot.x, slot.y, run ? 3.3 : (p.wait = (p.wait ?? i * .12) - dt) < 0 ? Math.min(1.25, p.pace) : .01, dt, .1)) { const q = this.world([F[1][0], 0, F[1][2]]), h = i ? Math.atan2(this.world(F[0]).y - p.y, this.world(F[0]).x - p.x) : Math.atan2(q.y - p.y, q.x - p.x); p.h = wrapAngle(p.h + wrapAngle(h - p.h) * Math.min(1, dt * 6)); if (i < 2 && !p.props.some(q => q.kind === 'card' || q.kind === 'phone') && !p.first) { W.take(p, 'umbrella'); this.freeHand(p); W.give(p, 'card', 1, 'card'); } }
    }
    const n = J.now; if (!n) { const p = line[0], o = this.world([F[0][0], 0, F[0][2] - .45]); if (open && J.gap <= 0 && p && !(p.late && !p.runner)) { J.wait += dt; if (hyp(o.x - p.x, o.y - p.y) < .3 || J.wait > (p.runner ? 11 : 4)) { if (J.wait > 4 && !p.runner) { p.x = o.x; p.y = o.y; } line.shift(); J.now = p; J.wait = 0; p.phase = 0; p.pT = 0; p.ground = null; this.enter(p); W.take(p, 'umbrella'); this.freeHand(p); if (!p.first && !p.props.some(q => q.kind === 'card' || q.kind === 'phone')) W.give(p, 'card', 1, 'card'); } } else if (open && !line.length && J.unseen > 0 && J.gap <= 0) { J.unseen--; J.gap = 1.6; this.tapped(J, { id: 0 }); } else if (!line.length && !J.unseen && J.t > 2 && open) this.job = null; return; }
    n.pT += dt; if (n.phase === 0) { const late = n.pT > 5, R = A.readerCard, T = n.talk ? [F[1][0] + .34, F[1][1], F[1][2] + .16] : [R[0] + TOUCH[0] + .04, F[1][1], R[2] + TOUCH[2] - .40 * (.55 + .45 * Math.min(1, n.f.v.h * n.scale / 1.75))]; if (this.walkIn(n, T, n.meta.old ? .75 : 1.12, dt, .07) || late) { if (late) { n.bx = T[0]; n.bz = T[2]; } n.by = F[1][1]; if (n.talk) { n.role = 'talk'; n.pT = 0; n.sp = 0; this.aboard.push(n); J.now = null; J.gap = .5; return; } n.phase = 1; n.pT = 0; n.sp = 0; } else if (n.bz > A.doorFront.z - .25) n.by = damp(n.by, F[1][1], 9, dt); else n.by = n.ground ??= n.by; }
    else if (n.phase === 1) {
      n.sp = 0; const R = A.readerCard, rx = R[0] + TOUCH[0], ry = R[1] + TOUCH[1], rz = R[2] + TOUCH[2], hw = Math.atan2(-(rz - n.bz), rx - n.bx); n.bh = wrapAngle(n.bh + wrapAngle(hw - n.bh) * Math.min(1, dt * 7));
      const X = rx - n.bx, Z = rz - n.bz, C = Math.cos(n.bh), S = Math.sin(n.bh); n.target = [(X * C - Z * S) / n.scale, (ry - n.by) / n.scale, (X * S + Z * C) / n.scale]; n.targetN = [.862 * S, .507, -.862 * C]; if (!n.extra || n.first) W.setArm(n, 1, 'tap'); n.arms[1].fast = 2.6; if (n.pT > .50 && !n.did) { n.did = true; if (n.count) this.tapped(J, n); } if (n.pT > .76) { n.arms[1].fast = 0; n.phase = 2; if (n.props.some(q => q.kind === 'card')) { n.away = .75; /* the card goes back in the pocket on the way down the bus */ W.setArm(n, 1, 'pockets'); } else W.setArm(n, 1, null); this.toSeat(n); J.now = null; J.gap = .05 + W.R() * .4; }
    }
  }
  tapped(J, p) { const W = this.W; W.ctx.emit('passenger:board', { person: p }); if (J.cb) try { J.cb(p); } catch (e) { W.ctx.warn('board cb', e); } }
  offStep(dt, b, rear, A) {
    const W = this.W; this.offGap = (this.offGap || 0) - dt; if (this.ghosts && rear > .8 && this.offGap <= 0) { this.ghosts--; this.offGap = 1.1; this.done({ id: 0 }); }
    for (const p of [...this.off]) {
      if (p.gone) { this.off.splice(this.off.indexOf(p), 1); this.done(p); continue; } p.pT += dt; if ((p.hold -= dt) > 0) { p.sp = 0; continue; } const q = p.pts[p.pt];
      if (p.pt === p.doorPt && !(rear > .8 && Math.abs(b.v) < .4) || p.pt === p.doorPt && this.offGap > 0) { p.sp = 0; if (p.pT > 40) { this.off.splice(this.off.indexOf(p), 1); this.choose(p); this.toSeat(p); } continue; }
      if (p.pt >= p.doorPt && !p.gate) { p.gate = true; this.offGap = .85; } let blocked = false; if (p.pt < p.doorPt) for (const o of this.off) if (o !== p && o.pt > p.pt - 1 && this.off.indexOf(o) < this.off.indexOf(p) && hyp(o.bx - p.bx, o.bz - p.bz) < .5) blocked = true; if (blocked && p.pT < 9) { p.sp = 0; continue; }
      if (p.pt === p.pts.length - 1) { const g = this.world([q[0], 0, q[2]]); v.set(g.x, W.z(g.x, g.y), -g.y); if (W.inv) v.applyMatrix4(W.inv); if (p.bz < A.doorRear.z + .1) p.by = damp(p.by, v.y, 9, dt); const y = p.by, r = this.walkIn(p, [q[0], p.by, q[2]], 1, dt, .08); p.by = y; if (r || p.pT > 30) { this.off.splice(this.off.indexOf(p), 1); this.leave(p); this.done(p); const C = Math.cos(b.h), S = Math.sin(b.h), o = this.world([q[0] + (W.R() - .5) * 1.6, 0, q[2] - .9 - W.R() * .5]); p.tx = o.x; p.ty = o.y; p.pT = 0; this.leaving.add(p); void C; void S; } continue; }
      if (this.walkIn(p, q, 1.05, dt, .08)) p.pt++;
    }
    for (const p of [...this.leaving]) { if (p.gone) { this.leaving.delete(p); continue; } p.pT += dt; if (Math.abs(b.v) > .3 && W.crowd.dodge(p, dt, b)) continue; if (W.crowd.goTo(p, p.tx, p.ty, 1.15, dt, .12) || p.pT > 5) { this.leaving.delete(p); if (W.rain() > .12 && W.R() < .5) W.give(p, 'umbrella', 1, 'umbrella'); W.crowd.adopt(p); } }
  }
  done(p) { this.W.ctx.emit('passenger:alight', { person: p }); if (this.offCb) try { this.offCb(p); } catch (e) { this.W.ctx.warn('alight cb', e); } }
  /* keep the number of figures in step with the shift's own count */
  match(b, doors) {
    const W = this.W, sh = W.ctx.state.shift, n = sh ? sh.aboard : null; if (this.job && this.job.cb || this.off.length || doors > .05 || !(this.A.seats || []).length) return; const cap = [12, 24, 34][W.ctx.quality.tier] ?? 24, want = Math.min(cap, typeof n === 'number' ? n : Array.isArray(n) ? n.length : 9), have = this.aboard.filter(p => !p.extra);
    for (let i = have.length; i < want && W.rig.free.length > 10; i++) { const p = W.make(); if (!p) break; p.inside = true; this.choose(p); this.aboard.push(p); p.bx = p.place.x; p.by = .33; p.bz = p.place.z; p.bh = p.place.h || 0; this.settle(p); p.sit = p.seat ? 1 : 0; if (!this.fillNow && i > have.length + 5) break; } this.fillNow = false;
    for (let i = have.length - 1; i >= want; i--) { const p = have[i]; if (p.role !== 'ride') continue; this.drop(p); W.remove(p); }
  }
}

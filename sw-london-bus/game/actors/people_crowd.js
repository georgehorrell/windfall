// Pedestrians: footway lines from tools/people_paths.py (the carriageway is on the right of each line), density by street and hour, crossings, dogs, joggers, couples, people standing about.
import { Line, clamp, damp, wrapAngle, toCell, hyp } from '../core/geo.js';
const G = 100, key = (a, b) => a * 4096 + b, RAD = { bench: .85, phone: .65, postbox: .42, cabinet: .6, bin: .4, wheelie: .5, cyclestand: .8, nameplate: .3, dirsign: .4 };
const HOUR = [.06, .04, .03, .03, .04, .10, .28, .62, .95, .75, .72, .85, 1, .98, .88, 1, .98, 1, .95, .72, .55, .45, .36, .2, .06];
const KEEP = 1.7, ROOM = 2.6;                                         // nobody stands nearer than KEEP to the middle of a lane, and walkers like ROOM when the pavement has it
const AT = {}, TWICK = [222, 1945];
export class Crowd {
  constructor(W, data, riders) {
    Object.assign(this, { W, riders, paths: [], cells: new Map(), ends: new Map(), furn: new Map(), cross: null, t: 0, lx: 1e9, ly: 1e9, near: [], want: 0, walkers: new Set(), busy: new Set() });
    for (const [busy, closed, a] of data || []) {
      const p = new Float32Array(a.length); let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; p[i] = x / 10; p[i + 1] = y / 10; } const L = { i: this.paths.length, busy, closed, p, line: null, len: 0 }; for (let i = 2; i < p.length; i += 2) L.len += hyp(p[i] - p[i - 2], p[i + 1] - p[i - 1]); this.paths.push(L);
      const seen = new Set(); for (let i = 0; i < p.length; i += 2) { const n = i + 2 < p.length ? Math.ceil(hyp(p[i + 2] - p[i], p[i + 3] - p[i + 1]) / 60) : 1; for (let j = 0; j < n; j++) { const t = j / n, k = key(Math.floor((p[i] + (i + 2 < p.length ? (p[i + 2] - p[i]) * t : 0)) / G) + 2000, Math.floor((p[i + 1] + (i + 2 < p.length ? (p[i + 3] - p[i + 1]) * t : 0)) / G) + 2000); if (!seen.has(k)) { seen.add(k); (this.cells.get(k) || this.cells.set(k, []).get(k)).push(L); } } }
      if (!closed) for (const e of [0, 1]) { const q = e ? p.length - 2 : 0, k = key(Math.floor(p[q] / 4) + 9000, Math.floor(p[q + 1] / 4) + 9000); (this.ends.get(k) || this.ends.set(k, []).get(k)).push([L, e, p[q], p[q + 1]]); }
    }
  }
  line(L) { return L.line || (L.line = this.trimmed(new Line(L.p))); }
  /* a line that doubles back at the edge of a lane (round the nose of a corner) is cut short there, by as little as takes it clear */
  trimmed(l) {
    for (let i = 1, k = 0; i < l.p.length / 2 - 1 && k < 6; i++) {
      const a = l.at(l.d[i] - .05), c = l.at(l.d[i] + .05); if (Math.cos(a.h - c.h) > .3 || this.lane(l.p[2 * i], l.p[2 * i + 1]) >= KEEP + .2) continue; const S = l.d[i]; let best = this.lane(l.p[2 * i], l.p[2 * i + 1]) + .2, cut = null;
      for (let u = .5; u <= 6; u += .5) for (let v = .5; v <= 6; v += .5) { if (S - u < .5 || S + v > l.length - .5) continue; const p = l.at(S - u), x = p.x, y = p.y, q = l.at(S + v), D = hyp(q.x - x, q.y - y); if (D > .8 * (u + v)) continue; let g = 9; for (let j = 0; j <= 4 && g > best; j++) { const X = x + (q.x - x) * j / 4, Y = y + (q.y - y) * j / 4; g = j && j < 4 && (this.W.road(X, Y) || this.W.blocked(X, Y)) ? 0 : Math.min(g, this.lane(X, Y)); } g = Math.min(g, KEEP + .3) - .02 * (u + v); if (g > best) { best = g; cut = [S - u, S + v, x, y, q.x, q.y]; } }
      if (!cut) continue; const P = []; for (let j = 0; j < l.p.length / 2; j++) if (l.d[j] < cut[0]) P.push(l.p[2 * j], l.p[2 * j + 1]); i = P.length / 2; P.push(cut[2], cut[3], cut[4], cut[5]); for (let j = 0; j < l.p.length / 2; j++) if (l.d[j] > cut[1]) P.push(l.p[2 * j], l.p[2 * j + 1]); l = new Line(new Float32Array(P)); k++;
    } return l;
  }
  pathsNear(x, y, r) { const o = new Set(); for (let i = Math.floor((x - r) / G); i <= Math.floor((x + r) / G); i++) for (let j = Math.floor((y - r) / G); j <= Math.floor((y + r) / G); j++) for (const l of this.cells.get(key(i + 2000, j + 2000)) || []) o.add(l); return [...o]; }
  nearest(x, y, r = 6) { let b = null, d = r; for (const L of this.pathsNear(x, y, r)) { const n = this.line(L).nearest(x, y), q = Math.abs(n.off); if (q < d) { d = q; b = { L, s: n.s, off: n.off }; } } return b; }
  link(L, e) { const p = L.p, q = e ? p.length - 2 : 0, x = p[q], y = p[q + 1], a = Math.floor(x / 4) + 9000, b = Math.floor(y / 4) + 9000, o = []; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [M, f, u, v] of this.ends.get(key(a + i, b + j)) || []) if (M !== L && hyp(u - x, v - y) < 3.2) o.push([M, f]); return o.length ? this.W.pick(o) : null; }
  poles(x, y) {                                                        // street furniture as discs, by 250 m cell
    const net = this.W.ctx.mods.net; if (!net || !net.furniture) return []; const k = toCell(x) + '_' + toCell(y); let f = this.furn.get(k); if (f) return f; f = new Map(); this.furn.set(k, f);
    Promise.resolve(net.furniture(toCell(x), toCell(y))).then(l => { for (const q of l || []) { const add = (x, y, r) => { const c = key(Math.floor(x / 4) & 4095, Math.floor(y / 4) & 4095); (f.get(c) || f.set(c, []).get(c)).push([x, y, r]); }; if (q.kind === 'guardrail') { const n = Math.ceil((q.len || 2) / .5); for (let i = 0; i <= n; i++) { const t = (i / n - .5) * (q.len || 2); add(q.x - Math.sin(q.h) * t, q.y + Math.cos(q.h) * t, .15); } } else add(q.x, q.y, RAD[q.kind] || .22); } }).catch(e => this.W.ctx.warn('people furniture', e)); return f;
  }
  hard(x, y, r = .26) {                                                  // a wall, the road or a post here?
    if (this.W.road(x, y) || this.W.blocked(x, y)) return true; const f = this.poles(x, y); if (!f.get) return false;
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const q of f.get(key(Math.floor(x / 4) + i & 4095, Math.floor(y / 4) + j & 4095)) || []) if ((q[0] - x) ** 2 + (q[1] - y) ** 2 < (q[2] + r) ** 2) return true; return false;
  }
  folk(p, x, y, r = .52) { p ||= {}; for (const q of this.W.people) if (q !== p && !q.inside && !q.gone && q !== p.mate && p !== q.mate && q !== p.dog && q.owner !== p && !q.air && (q.x - x) ** 2 + (q.y - y) ** 2 < r * r) return q; return null; }
  /* metres from the middle of the nearest traffic lane; 9 when there is none within 4 m */
  lane(x, y) { const N = this.W.ctx.mods.net; let g = 9; if (N && N.lanesNear) for (const l of N.lanesNear(x, y, 4) || []) { const n = l.line.nearest(x, y); if (n.s > .01 && n.s < l.line.length - .01) g = Math.min(g, Math.abs(n.off)); } return g; }
  /* would a bus on its route touch somebody here: its nose and mirrors sweep over the corner of a tight turn, well away from the middle of the lane */
  swept(x, y, more = .4) {
    const D = this.W.ctx.data.routes; for (const k in D) { const l = D[k].drive, n = l.nearest(x, y); if (Math.abs(n.off) > 5) continue;
      for (let d = -8; d <= 8; d += 1) { const p = l.at(n.s + d), X = x - p.x, Y = y - p.y, a = l.smoothHeading(n.s + d - 2, 2), c = l.smoothHeading(n.s + d + 2, 2), k = Math.atan2(Math.sin(c - a), Math.cos(c - a)) / 4, h = l.smoothHeading(n.s + d, 2.7) - Math.atan(2.7 * k), C = Math.cos(h), S = Math.sin(h), u = X * C + Y * S, w = Math.abs(Y * C - X * S); if (u > -5.3 && u < 5.8 && w < (u > 5 ? 1.8 : 1.55) + more) return true; } } return false;
  }
  /* the nearest place to stand: off the carriageway, with a little room to the kerb, and KEEP from any lane; failing that, just off the carriageway; null when there is none near */
  footing(x, y, far = 9, more = .4) { return this.spot(x, y, far, true, more) || this.spot(x, y, far, false); }
  spot(x, y, far, keep, more = .4) { const ok = (x, y) => !this.hard(x, y) && !this.W.road(x + .4, y) && !this.W.road(x - .4, y) && !this.W.road(x, y + .4) && !this.W.road(x, y - .4) && !(keep && (this.lane(x, y) < KEEP + .1 || this.swept(x, y, more))); for (let r = 0; r <= far; r += .5) for (let i = 0, n = r ? 16 : 1; i < n; i++) { const X = x + Math.cos(i / n * 6.2832) * r, Y = y + Math.sin(i / n * 6.2832) * r; if (ok(X, Y)) return [X, Y]; } return null; }
  /* nobody lingers in the road: off it by the shortest way. True while walking there */
  offRoad(p, dt) {
    if (!p.out) { if ((p.outT = (p.outT ?? this.W.R() * .5) - dt) > 0) return false; p.outT = .5; const wet = this.W.road(p.x, p.y); if (!wet && !(p.role === 'wait' && this.lane(p.x, p.y) < KEEP)) return false; const q = wet ? this.footing(p.x, p.y) : this.spot(p.x, p.y, 5, true); if (!q) return false; p.out = [q[0], q[1], 0]; }
    p.out[2] += dt; if (!this.goTo(p, p.out[0], p.out[1], 1.35, dt, .1) && p.out[2] < 12) return true; p.out = null; if (p.L && p.role === 'walk') { const n = this.line(p.L).nearest(p.x, p.y, p.s, 12); p.s = n.s; p.lat = p.latW = clamp(n.off, -9, 9); p.tick = 0; } return false;
  }
  /* ---- who is about */
  hourly(h) { const i = Math.floor(h), t = h - i; return (HOUR[i] * (1 - t) + HOUR[i + 1] * t) * (this.match() ? 1.8 : 1); }
  match() { const c = this.W.ctx, s = c.state.shift, b = c.state.bus; return !!(s && s.match) && hyp(b.x - TWICK[0], b.y - TWICK[1]) < 1100; }                 // a match day, and near enough to the ground
  fan() { return this.match() && this.W.R() < .45 ? this.W.pick(this.W.ready(['fan_m', 'fan_w'])) || null : null; }
  retarget(first) {
    const b = this.W.ctx.state.bus, x = b.x, y = b.y, R = 105, h = this.W.hour(); let sum = 0; this.near = []; for (const L of this.pathsNear(x, y, R)) { let n = 0; const P = L.p, l = P.length / 2; let m = 0; for (let i = 0; i < l; i += Math.max(1, l >> 4)) { n++; if (hyp(P[2 * i] - x, P[2 * i + 1] - y) < R) m++; } if (!m) continue; const w = L.busy / 100 * L.len * Math.max(.15, m / n); sum += w; this.near.push([L, w, sum]); }
    const cap = [24, 42, 60][this.W.ctx.quality.tier] ?? 42; this.sum = sum; this.want = Math.min(cap - Math.min(18, this.riders.onStreet()), Math.round(sum * .072 * this.hourly(h) * (this.W.rain() > .4 ? .7 : 1) + 2)); if (this.near.length && first) for (let i = 0; i < this.want * 5 && this.count() < this.want; i++) this.spawn(true);
  }
  count() { let n = 0; for (const p of this.walkers) if (!p.gone && !p.owner) n++; return n; }
  spawn(first) {
    const W = this.W, b = W.ctx.state.bus; if (!this.near.length || W.rig.free.length < 24) return; const r = W.R() * this.sum; let L = this.near[0][0]; for (const q of this.near) if (q[2] >= r) { L = q[0]; break; }
    const l = this.line(L), s = W.R() * l.length, q = l.at(s), d = hyp(q.x - b.x, q.y - b.y); if (d > 112 || d < (first ? 7 : 30)) return; const g = W.ctx.mods.ground; if (g && g.ready && !g.ready(q.x, q.y)) return;
    if (!first && d < 85 && W.seen(q.x, q.y, W.z(q.x, q.y))) return; if (this.hard(q.x, q.y, .1) || this.folk(null, q.x, q.y, 1.2)) return;
    const h = W.hour(), res = L.busy < 30, k = W.R(), day = h > 7 && h < 19.5; let p;
    if (k < (res ? .09 : .035) && day && W.rig.variants.jogger_w) { p = W.make(W.R() < .6 ? 'jogger_w' : 'rower_m'); if (!p) return; p.jog = true; p.pace = 2.7 + W.R() * .5; }
    else if (k > .86 && L.busy > 45 && !W.rain()) { p = W.make(); if (!p) return; return this.stand(p, L, s, W.R() < .5); }
    else p = W.make(this.fan()); if (!p) return; this.join(p, L, s, W.R() < .5 ? 1 : -1); if (!first) { p.alpha = 0; }
    if (p.jog) return p;
    if (W.rain() > .12 && W.R() < .62 && !p.meta.kid) W.give(p, 'umbrella', 1, 'umbrella'); else this.habit(p);
    if (k > .55 && k < .74 || p.meta.kid) { const c = day && !p.meta.kid && !p.meta.old && W.rig.variants.kid && W.R() < .32, m = W.make(c ? 'kid' : p.meta.kid ? W.pick(W.ready(W.PUPIL)) : p.meta.old ? W.pick(W.ready(W.OLD)) : null); if (m) { this.walkers.add(m); m.mate = p; p.mate = m; m.role = 'mate'; m.side = W.R() < .5 ? 1 : -1; m.alpha = p.alpha; p.pace = Math.min(p.pace, m.pace * (c ? 1.35 : 1.05)); m.x = p.x; m.y = p.y; m.h = p.h; if (!c) this.habit(m, .5); } }
    else if (k > .76 && k < (res ? .94 : .82) && W.rig.variants.dog && !p.meta.kid && day) { W.actors.dogFor(p); }
    return p;
  }
  habit(p, k = 1) { const W = this.W, r = W.R() / k; if (p.meta.old && p.name === 'old_m') { W.give(p, 'stick', 1, 'stick'); return; } if (r < .11) W.give(p, 'phone', 1, 'phone'); else if (r < .16) W.give(p, 'phone', 1, 'call'); else if (r < .25) W.give(p, 'cup', 1, 'carry'); else if (r < .48) { W.setArm(p, 0, 'pockets'); W.setArm(p, 1, 'pockets'); } }
  join(p, L, s, dir) { const l = this.line(L), q = l.at(s); p.role = 'walk'; p.L = L; p.s = s; p.dir = dir; p.lat = p.latW = 0; p.bias = dir * (.12 + this.W.R() * .22); p.vt = p.pace; p.x = q.x; p.y = q.y; p.z = this.W.z(q.x, q.y); p.h = q.h + (dir < 0 ? Math.PI : 0); p.tick = this.W.R() * .3; p.xcool = this.W.R() * 6; this.walkers.add(p); }
  adopt(p) { const n = this.nearest(p.x, p.y, 9); if (!n) { p.role = 'leave'; p.leaveT = 0; this.walkers.add(p); return; } const x = p.x, y = p.y, z = p.z, h = p.h; this.join(p, n.L, n.s, this.W.R() < .5 ? 1 : -1); p.lat = clamp(n.off, -9, 9); p.x = x; p.y = y; p.z = z; p.h = h; p.free = false; }
  stand(p, L, s, chat) {
    const W = this.W, l = this.line(L), q = l.at(s); let o = 0; while (o < 1.8 && !this.hard(q.x - Math.sin(q.h) * (o + .5), q.y + Math.cos(q.h) * (o + .5))) o += .2; for (const ds of chat ? [0, .95] : [0]) { const a = l.at(s + ds), k = chat ? o - .15 : o, X = a.x - Math.sin(a.h) * k, Y = a.y + Math.cos(a.h) * k; if (this.lane(X, Y) < KEEP || this.swept(X, Y)) { this.join(p, L, s, W.R() < .5 ? 1 : -1); return p; } }      // too narrow to stand about here: walk on
    const put = (p, ds, dl, h) => { const a = l.at(s + ds); p.role = 'stand'; p.x = a.x - Math.sin(a.h) * dl; p.y = a.y + Math.cos(a.h) * dl; p.h = h; p.z = W.z(p.x, p.y); p.stay = 25 + W.R() * 90; p.L = L; this.walkers.add(p); };
    if (chat) { const m = W.make(); put(p, 0, o - .1, q.h + (W.R() - .5) * .5); if (!m) return p; put(m, .95, o - .15, q.h + Math.PI + (W.R() - .5) * .5); m.mate = p; p.mate = m; p.look = m.look = { x: 1, z: 0 }; this.habit(m, .7); } else { put(p, 0, o, q.h - Math.PI / 2 + (W.R() - .5) * .9); const r = W.R(); if (r < .5) W.give(p, 'phone', 1, 'phone'); else if (r < .65) W.give(p, 'cup', 1, 'carry'); else if (r < .8) W.give(p, 'phone', 1, 'call'); else { W.setArm(p, 0, 'pockets'); W.setArm(p, 1, 'pockets'); } } return p;
  }
  /* ---- frame */
  update(dt) {
    const W = this.W, b = W.ctx.state.bus; this.t -= dt; const jump = hyp(b.x - this.lx, b.y - this.ly) > 160;
    if (jump) { const g = W.ctx.mods.ground; if (!g || !g.ready || g.ready(b.x, b.y)) { this.lx = b.x; this.ly = b.y; for (const p of [...this.walkers]) if (hyp(p.x - b.x, p.y - b.y) > 120) this.drop(p); this.retarget(true); this.t = 1; } }
    else if (this.t <= 0) { this.t = .5; this.lx = b.x; this.ly = b.y; this.retarget(false); if (this.count() < this.want) { this.spawn(false); this.spawn(false); } }
    for (const c of this.busy) c.busy = false; this.busy.clear();
    for (const p of [...this.walkers]) {
      if (p.gone) { this.walkers.delete(p); continue; } const d = hyp(p.x - b.x, p.y - b.y); if (d > 135 || d > 60 && this.count() > this.want + 6 && !W.seen(p.x, p.y, p.z)) { this.drop(p); continue; }
      if (p.alpha !== undefined && p.role !== 'leave') { p.alpha += dt * 1.4; if (p.alpha >= 1) p.alpha = undefined; }
      try { this.step(p, dt, b); } catch (e) { W.ctx.warn('ped', e); this.drop(p); }
    }
  }
  drop(p) { this.walkers.delete(p); if (p.dog) this.W.remove(p.dog); const m = p.mate; if (m) { m.mate = null; if (m.role === 'mate') { this.walkers.delete(m); this.W.remove(m); } } this.W.remove(p); }
  /* move towards a point; true when there */
  goTo(p, x, y, v, dt, near = .06) {
    const dx = x - p.x, dy = y - p.y, d = hyp(dx, dy); if (d < near) { p.sp = p.v = 0; return true; } const st = Math.min(d, v * dt), h = Math.atan2(dy, dx), t = Math.abs(wrapAngle(h - p.h)); p.h = wrapAngle(p.h + clamp(wrapAngle(h - p.h), -7 * dt, 7 * dt)); const k = t > 1.6 ? .25 : 1; p.x += dx / d * st * k; p.y += dy / d * st * k; p.sp = p.v = v * k; p.mh = h; p.z = damp(p.z, this.W.z(p.x, p.y), 14, dt); return false;
  }
  /* stay out of the way of the bus. Returns true while it takes over the figure */
  /* touched by the bus: a stagger, or a sit-down on the pavement, then up again and a look at the driver. c = { nx, ny, speed } */
  hit(p, c) {
    if (p.fall || p.animal || p.inside || p.ghostly) return; const b = this.W.ctx.state.bus; let nx = c.nx, ny = c.ny; if (!Number.isFinite(nx) || !Number.isFinite(ny) || !(hyp(nx, ny) > .1)) { const w = -(p.x - b.x) * Math.sin(b.h) + (p.y - b.y) * Math.cos(b.h), sg = w < 0 ? -1 : 1; nx = -Math.sin(b.h) * sg; ny = Math.cos(b.h) * sg; }
    const v = Math.abs(c.speed || 0), down = v > 1.6 && !p.seat; p.fall = { t: 0, nx, ny, v: clamp(.9 + v * .35, .9, 2.6), down, end: down ? 3.6 + this.W.R() : 1.1, up: false }; p.leap = 0; p.lift = 0; p.v = 0;
  }
  tumble(p, dt) {
    const F = p.fall, W = this.W, b = W.ctx.state.bus; F.t += dt; const v = F.v * Math.max(0, 1 - F.t / .65), x = p.x + F.nx * v * dt, y = p.y + F.ny * v * dt; if (!W.blocked(x, y)) { p.x = x; p.y = y; }
    p.h = wrapAngle(p.h + clamp(wrapAngle(Math.atan2(-F.ny, -F.nx) - p.h), -9 * dt, 9 * dt)); p.sp = -v; p.v = 0; p.crouch = F.down ? 0 : .5 * Math.sin(Math.PI * clamp(F.t / .9, 0, 1)); if (F.down) { if (F.t > .22 && F.t < F.end - 1.3) p.seat = F.seat ||= { y: .02 }; else if (F.seat && p.seat === F.seat) p.seat = null; }
    const a = wrapAngle(Math.atan2(b.y - p.y, b.x - p.x) - p.h); p.look = { x: Math.cos(a), z: -Math.sin(a) }; p.z = damp(p.z, W.z(p.x, p.y), 14, dt);
    if (F.t > F.end) { p.fall = null; p.crouch = 0; p.dodging = .3; p.aware = 2; if (p.seat === F.seat) p.seat = null; } if (p.L && p.role === 'walk') { const n = this.line(p.L).nearest(p.x, p.y, p.s, 12); p.s = n.s; p.lat = n.off; } return true;
  }
  /* everybody near turns to see what the bang was */
  gasp(x, y, who) { for (const p of this.W.people) { if (p.inside || p.animal || p === who || p.fall) continue; const d = hyp(p.x - x, p.y - y); if (d < 32) p.gawk = { x, y, wait: .12 + d * .012 + this.W.R() * .35, t: 2 + this.W.R() * 2.5 + (d < 14 ? 1.2 : 0), stop: d < 15 && !p.jog && this.W.R() < .75 }; } }
  /* how near the side of the bus will come, and on which side of it we are then, as it turns on its present lock over the next `far` metres: out of a tight turn the nose sweeps metres wide of the wheels */
  sweep(u, w, b, far) {
    const k = Math.tan(b.lock || 0) / 5.35; let m = 9, side = w; for (let d = 0; d <= far; d += .5) { const a = k * d, U = u + 2.675, C = Math.cos(a), S = Math.sin(a), X = Math.abs(a) < 1e-4 ? d : S / k, Y = Math.abs(a) < 1e-4 ? 0 : (1 - C) / k, x = U - X, y = w - Y, f = x * C + y * S - 2.675, l = y * C - x * S; if (f > -5.2 && f < 5.5 && Math.abs(l) - 1.275 < m) { m = Math.abs(l) - 1.275; side = l; } }
    return [m, side];
  }
  dodge(p, dt, b) {
    if (p.fall) return this.tumble(p, dt);
    const C = Math.cos(b.h), S = Math.sin(b.h), dx = p.x - b.x, dy = p.y - b.y, u = dx * C + dy * S, w0 = -dx * S + dy * C, g0 = Math.abs(w0) - 1.275, v = Math.abs(b.v), shut = Math.max(b.doors || 0, b.doorRear || 0) < .3; let w = u > 3 ? w0 - clamp(Math.tan(b.lock || 0) * Math.min(u, 16) ** 2 / 11.2, -6, 6) : w0, g = Math.abs(w) - 1.275; if ((v > .6 && b.v > 0 || v < .3 && shut) && Math.abs(b.lock || 0) > .08 && u > -4 && u < 14 && Math.abs(w0) < 9) { const q = this.sweep(u, w0, b, Math.min(9, 1 + v * 1.8)); if (q[0] < g) { g = q[0]; w = q[1]; } } p.aware = Math.max(0, (p.aware || 0) - dt);    // doors shut: about to pull away, so keep well back
    const walks = p.role === 'cross' && p.cross && p.cross.on && u - 5.4 > 1.2 + v * .8 + v * v / 6;   // the bus is slowing for them: no need to jump
    if (!walks && u > -7 && u < 7.5 + v * 1.8 && g < 1.05 && (v > .6 || g < (shut ? .95 : .22) && u < (shut ? 8 : 5.7) && u > -6.2)) {
      const hot = g < .6 && v > .6 || g < .05 || p.role === 'cross' && p.cross && p.cross.on && g < .85, sg = (g0 < .3 && u < 6.5 ? w0 : w) >= 0 ? 1 : -1; let vo = hot ? 3.4 : 1.15, nx = -S * sg, ny = C * sg; if (this.W.blocked(p.x + nx * .4, p.y + ny * .4)) { vo = hot && g < 0 ? 3.4 : 0; } p.x += nx * vo * dt; p.y += ny * vo * dt; if (g0 < .05 && u < 5.6 && u > -5.6) { p.x += nx * (.05 - g0) * Math.min(1, dt * 14); p.y += ny * (.05 - g0) * Math.min(1, dt * 14); }
      const face = hot ? Math.atan2(ny, nx) : Math.atan2(-ny, -nx); p.h = wrapAngle(p.h + clamp(wrapAngle(face - p.h), -9 * dt, 9 * dt)); p.sp = hot ? 3 : vo ? -1.1 : 0; p.v = 0; p.dodging = .55; if (hot && !p.leap && g < .3) p.leap = .42; p.look = { x: 1, z: 0 }; p.aware = 1.6;
    } else if (!((p.dodging = (p.dodging || 0) - dt) > 0)) { p.lift = 0; p.leap = 0; if (v > 2.5 && u > 4 && u < 10 + v * 3 && g < 2.2 && p.role !== 'ride') { const a = wrapAngle(Math.atan2(-dy, -dx) - p.h); p.look = { x: Math.cos(a), z: -Math.sin(a) }; p.aware = .5; } return false; } else if (p.dodging < .4) p.sp = p.v = 0;
    if (p.leap > 0) { p.leap -= dt; p.lift = Math.max(0, Math.sin(Math.PI * clamp(p.leap / .42, 0, 1))) * .24; if (p.leap <= 0) { p.leap = -1; p.lift = 0; } } p.z = damp(p.z, this.W.z(p.x, p.y), 14, dt); if (p.L && p.role === 'walk') { const n = this.line(p.L).nearest(p.x, p.y, p.s, 12); p.s = n.s; p.lat = n.off; } return true;
  }
  /* metres from the side of the bus, along the way it is steering; 9 when it is not near. Mirrors reach .3 and the nose swings wider than the wheels */
  beside(x, y, b) { const C = Math.cos(b.h), S = Math.sin(b.h), dx = x - b.x, dy = y - b.y, u = dx * C + dy * S, w = -dx * S + dy * C; if (u < -7 || u > 8 + Math.abs(b.v) * 2) return 9; return Math.min(u < 6.5 ? Math.abs(w) : 9, Math.abs(u > 3 ? w - clamp(Math.tan(b.lock || 0) * Math.min(u, 16) ** 2 / 11.2, -6, 6) : w)) - 1.275; }
  /* look where we are going */
  ahead(p, l) {
    const W = this.W;
    p.tick = .22 + W.R() * .08; const fast = p.vt > 2, at = (d, lat) => { const q = l.at(clamp(p.s + p.dir * d, 0, l.length)); return [q.x - Math.sin(q.h) * lat, q.y + Math.cos(q.h) * lat]; }, g0 = Math.min(this.lane(...at(.75, p.bias)), this.lane(...at(1.6, p.bias))), base = p.bias + clamp(ROOM - g0, 0, 1.05), B = W.ctx.state.bus, near = hyp(p.x - B.x, p.y - B.y) < 26 && Math.abs(B.v) > .3; let best = null, bc = 1e9;
    for (const o of [0, .35, -.35, .7, -.7, 1.05, -1.05, 1.5]) { const lat = base + o; let c = Math.abs(o) + Math.abs(lat - p.lat) * .25; if (c >= bc) continue; for (const d of fast ? [1.4, 3] : [.75, 1.6]) { const [x, y] = at(d, lat); if (this.hard(x, y)) { c += 9; break; } if (g0 < ROOM) c += Math.max(0, ROOM - .3 - this.lane(x, y)) * 1.5; if (near && this.beside(x, y, B) < 1.15) c += 2; const f = this.folk(p, x, y, .56); if (f) c += f.role === 'walk' && f.dir === p.dir && Math.abs(f.v) > .3 ? .8 : 3; } if (c < bc) { bc = c; best = lat; } }
    p.latW = best ?? p.latW; if (bc >= 9) for (const lat of [2.2, 3, 3.8, 4.6]) if (!this.hard(...at(.2, lat)) && !this.hard(...at(fast ? 1.4 : .75, lat))) { p.latW = lat; bc = 3; break; }   // this stretch of the line lies in the road: walk further in
    const [x, y] = at(.5, p.latW), f = this.folk(p, x, y, .46); p.vt = bc >= 9 ? 0 : f ? Math.min(p.pace, Math.max(0, f.dir === p.dir ? f.v * .95 : .25)) : p.pace * (p.mate && p.mate.lag ? .7 : 1); p.stuck = p.vt < .1 ? (p.stuck || 0) + .25 : 0; if (p.stuck > 2.6) { p.dir *= -1; p.bias = -p.bias; p.stuck = 0; p.latW = p.bias; }
    if (p.xcool <= 0 && !p.jog && !p.dog) this.maybeCross(p);
  }
  step(p, dt, b) {
    const W = this.W; if (p.scripted) return; if (this.dodge(p, dt, b)) return; if (p.gawk && p.gawk.stop && !(this.lane(p.x, p.y) < KEEP) && p.gawk.wait <= 0 && p.role === 'walk') { p.sp = p.v = damp(p.v || 0, 0, 7, dt); return; } if (p.aware <= 0 && p.look && p.role === 'walk') p.look = null;
    if (p.role !== 'cross' && p.role !== 'mate' && this.offRoad(p, dt)) return; if (p.role === 'mate') return this.mate(p, dt); if (p.role === 'cross') return this.crossing(p, dt, b);
    if (p.role === 'leave') { p.leaveT += dt; p.alpha = clamp(1.6 - p.leaveT * .5, 0, 1); this.goTo(p, p.x + Math.cos(p.h) * 2, p.y + Math.sin(p.h) * 2, .8, dt); if (p.alpha <= 0) this.drop(p); return; }
    if (p.role === 'stand') { p.sp = p.v = 0; p.stay -= dt; if (p.stay < 0 && !p.mate) { W.take(p); W.setArm(p, 1, null); this.adopt(p); } else if (!p.mate && W.R() < dt * .12) p.look = W.R() < .5 ? null : { x: .6, z: W.R() - .5 }; return; }
    const l = this.line(p.L); p.tick -= dt; p.xcool -= dt;
    if (p.tick <= 0) this.ahead(p, l);
    p.v = damp(p.v, p.vt, 4, dt); p.sp = p.v; p.s += p.dir * p.v * dt; const dl = clamp(p.latW - p.lat, -1, 1); p.lat += clamp(dl * 2.2, -.75, .75) * dt * clamp(p.v, .3, 1);
    if (p.s < 0 || p.s > l.length) { const e = p.s < 0 ? 0 : 1; if (p.L.closed) p.s = (p.s + l.length) % l.length; else { const n = this.link(p.L, e); if (n) { const [M, f] = n, m = this.line(M); p.L = M; p.s = f ? m.length - .01 : .01; p.dir = f ? -1 : 1; p.bias = p.dir * Math.abs(p.bias); const q = m.at(p.s); p.lat = clamp((p.x - q.x) * -Math.sin(q.h) + (p.y - q.y) * Math.cos(q.h), -2, 2); } else { p.dir *= -1; p.bias = -p.bias; p.s = clamp(p.s, 0, l.length); p.latW = p.bias; } } }
    const M = this.line(p.L), q = M.at(p.s, AT), nx = q.x - Math.sin(q.h) * p.lat, ny = q.y + Math.cos(q.h) * p.lat, dx = nx - p.x, dy = ny - p.y, d = hyp(dx, dy), mx = (p.v * 1.6 + .5) * dt, k = d > mx ? mx / d : 1; p.x += dx * k; p.y += dy * k; if (d > .001 && p.v > .15) { p.mh = Math.atan2(dy, dx); p.h = wrapAngle(p.h + clamp(wrapAngle(p.mh - p.h) * Math.min(1, dt * 7), -5 * dt, 5 * dt)); } p.z = damp(p.z, W.z(p.x, p.y), 14, dt);
  }
  mate(p, dt) {
    const m = p.mate; if (!m || m.gone) { p.role = 'leave'; p.leaveT = 0; return; } if (m.role !== 'walk') { const s = p.side; p.lag = false; this.goTo(p, m.x - Math.sin(m.h) * s * .6 - Math.cos(m.h) * .15, m.y + Math.cos(m.h) * s * .6 - Math.sin(m.h) * .15, 1.4, dt, .25); if (!p.sp) p.h = damp(p.h, p.h + wrapAngle(m.h - p.h), 4, dt); return; }
    p.tick = (p.tick || 0) - dt; if (p.tick <= 0) { p.tick = .3; const t = s => { const x = m.x + Math.cos(m.h) * .6 - Math.sin(m.h) * s * .62, y = m.y + Math.sin(m.h) * .6 + Math.cos(m.h) * s * .62; return !this.hard(x, y) && !this.folk(m, x, y, .5); }; const c = p.f.v.name === 'kid'; p.file = t(p.side) ? 0 : t(-p.side) && !c ? (p.side *= -1, 0) : 1; p.look = this.W.R() < .3 ? { x: .5, z: -p.side } : null; }
    const s = p.side * (p.file ? .12 : .60), bk = p.file ? -.95 : .02, x = m.x + Math.cos(m.h) * bk - Math.sin(m.h) * s, y = m.y + Math.sin(m.h) * bk + Math.cos(m.h) * s, d = hyp(x - p.x, y - p.y), a = (x - p.x) * Math.cos(m.h) + (y - p.y) * Math.sin(m.h); p.lag = a > .9; const v = clamp(m.v + a * 1.3, 0, m.v + 1.2), k = Math.min(1, dt * 2.2); p.x += Math.cos(m.h) * v * dt + (x - p.x - Math.cos(m.h) * a) * k; p.y += Math.sin(m.h) * v * dt + (y - p.y - Math.sin(m.h) * a) * k; if (d > 6) { p.x = x; p.y = y; } p.v = p.sp = v; p.h = wrapAngle(p.h + wrapAngle(m.h - p.h) * Math.min(1, dt * 6)); p.z = damp(p.z, this.W.z(p.x, p.y), 14, dt);
  }
  /* ---- crossings */
  maybeCross(p) {
    const W = this.W, net = W.ctx.mods.net; p.xcool = .9; if (!net || !net.crossings) return; if (!this.cross) { this.cross = new Map(); for (const c of net.crossings) { const X = -Math.sin(c.h) * c.len / 2, Y = Math.cos(c.h) * c.len / 2; for (const s of [1, -1]) { const k = key(Math.floor((c.x + X * s) / 8) + 9000 & 4095, Math.floor((c.y + Y * s) / 8) + 9000 & 4095); (this.cross.get(k) || this.cross.set(k, []).get(k)).push([c, s, c.x + X * s, c.y + Y * s]); } } }
    const a = Math.floor(p.x / 8) + 9000, b = Math.floor(p.y / 8) + 9000; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [c, s, x, y] of this.cross.get(key(a + i & 4095, b + j & 4095)) || []) if (hyp(x - p.x, y - p.y) < 3) {
      p.xcool = 14; if (W.R() > .42) return; const f = (W.R() - .5) * (c.width - .9), ux = -Math.sin(c.h) * s, uy = Math.cos(c.h) * s, ox = Math.cos(c.h) * f, oy = Math.sin(c.h) * f; const edge = (k, o) => { for (let d = o; d < o + 3; d += .5) { const X = c.x + k * ux * (c.len / 2 + d) + ox, Y = c.y + k * uy * (c.len / 2 + d) + oy; if (!W.road(X, Y)) return [X, Y]; } return null; }, A = edge(1, .95), B = edge(-1, 1.1); if (!A || !B) return;   // both ends off the carriageway, or not at all
      p.role = 'cross'; p.cross = { c, ax: A[0], ay: A[1], bx: B[0], by: B[1], on: false, t: 0, at: false }; return;
    }
  }
  /* on a crossing and not yet in front of the bus: let it go by if its driver could no longer stop, or it is just pulling away */
  yields(p, X, b) {
    const v = Math.abs(b.v); if (v < .25) return false; const C = Math.cos(b.h), S = Math.sin(b.h), dx = p.x - b.x, dy = p.y - b.y, u = dx * C + dy * S; if (u < -6.5 || u > 40) return false;
    const w = -dx * S + dy * C - (u > 3 ? clamp(Math.tan(b.lock || 0) * Math.min(u, 16) ** 2 / 11.2, -6, 6) : 0), to = -(X.bx - p.x) * S + (X.by - p.y) * C; if (w * to >= 0 || Math.abs(w) < 2.2 || Math.abs(w) > 4.2) return false; return b.v < 0 || u - 5.4 < 2.5 + v * .5 + v * v / 5;
  }
  /* the bus: far enough off to stop without a jolt, or standing, and its nose not already across the way over */
  gives(X, b) {
    const C = Math.cos(b.h), S = Math.sin(b.h), v = Math.abs(b.v), at = (x, y) => [(x - b.x) * C + (y - b.y) * S, Math.abs(-(x - b.x) * S + (y - b.y) * C)], [u, w] = at((X.ax + X.bx) / 2, (X.ay + X.by) / 2); if (u < -6.5 || w > hyp(X.ax - X.bx, X.ay - X.by) / 2 + 1.3) return true; const n = u - 5.4; return v < .15 ? n > .3 : n > 4 + v * .8 + v * v / 3.4;
  }
  clear(c, b, X) {                                                       // nothing bearing down on the crossing
    const T = this.W.ctx.mods.traffic, bad = (x, y, h, v, len) => { if (Math.abs(v) < .9) return false; const dx = c.x - x, dy = c.y - y, u = dx * Math.cos(h) + dy * Math.sin(h), w = Math.abs(-dx * Math.sin(h) + dy * Math.cos(h)); return u > -len / 2 - 1 && u - len / 2 < 4 + v * 2.2 && w < c.len / 2 + 1.5; };
    if (!this.gives(X, b)) return false; if (T && T.obstaclesNear) for (const o of T.obstaclesNear(c.x, c.y, 26) || []) if (!o.parked && bad(o.x, o.y, o.h, o.v || 0, o.len || 4.4)) return false; return true;
  }
  crossing(p, dt, b) {
    const X = p.cross, c = X.c; X.t += dt; c.busy = true; this.busy.add(c);
    if (!X.on) {
      if (!X.at) { X.at = this.goTo(p, X.ax, X.ay, p.pace, dt, .12) || X.t > 5; return; } p.sp = p.v = 0; const h = Math.atan2(X.by - X.ay, X.bx - X.ax); p.h = wrapAngle(p.h + clamp(wrapAngle(h - p.h), -4 * dt, 4 * dt)); p.look = { x: .35, z: Math.sin(X.t * .9) };
      const st = c.kind === 'signal' && c.state ? c.state() : 'g'; X.hold = (X.hold || 0) + dt; if (X.hold > .7 && (c.kind === 'signal' ? st === 'g' : true) && this.clear(c, b, X)) { X.on = true; X.t = 0; p.look = null; } else if (X.t > 60 || Math.abs(b.v) < .15 && !this.gives(X, b) && (X.shut = (X.shut || 0) + dt) > 5) { p.role = 'walk'; p.look = null; p.xcool = 20; this.adopt(p); } return;
    }
    if (this.yields(p, X, b)) { X.t -= dt; X.wait = true; p.sp = p.v = 0; const a = wrapAngle(Math.atan2(b.y - p.y, b.x - p.x) - p.h); p.look = { x: Math.cos(a), z: -Math.sin(a) }; return; } if (X.wait) { X.wait = false; p.look = null; }
    const st = c.kind === 'signal' && c.state ? c.state() : 'g'; if (this.goTo(p, X.bx, X.by, Math.max(1.15, p.pace) * (st !== 'g' ? 1.35 : 1.05), dt, .15) || X.t > Math.max(25, c.len / .8)) { p.cross = null; this.adopt(p); p.xcool = 25; }
  }
}

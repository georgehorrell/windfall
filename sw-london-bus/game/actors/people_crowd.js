// Pedestrians: footway lines from tools/people_paths.py (the carriageway is on the right of each line), density by street and hour, crossings, dogs, joggers, couples and small groups, people standing about, at shop windows and at cafe tables.
import { Line, clamp, damp, wrapAngle, toCell, hyp } from '../core/geo.js';
const G = 100, key = (a, b) => a * 4096 + b, RAD = { bench: .85, phone: .65, postbox: .42, cabinet: .6, bin: .4, wheelie: .5, cyclestand: .8, nameplate: .3, dirsign: .4 }, WARES = { aboard: .4, rack: .7, planter: .35, table: .4 };
const FAR = 190, SIGHT = 150, BACK = 45, SIDE = 45;                     // metres of the bus's way ahead that people fill; nearer than SIGHT nobody may turn up in plain view; how far they reach behind it and to either side
const HOUR = [.06, .04, .03, .03, .04, .10, .28, .62, .95, .75, .72, .85, 1, .98, .88, 1, .98, 1, .95, .72, .55, .45, .36, .2, .06];
const KEEP = 1.7, ROOM = 2.6;                                         // nobody stands nearer than KEEP to the middle of a lane, and walkers like ROOM when the pavement has it
const CROSS = .25;                                                      // how many of those who pass a crossing want over; more join when somebody is waiting already, so that people go over together
const AT = {}, TWICK = [222, 1945];
/* Line.nearest for somebody close to the line: how far along, or -1 when it is more than 5 m away. Runs of 16 pieces that lie further off are passed over whole; looking along every route in full for each place somebody might stand took many ms at a bus stop */
const boxes = new WeakMap();
function along(l, x, y) {
  const p = l.p, N = 16, n = l.n - 1; let b = boxes.get(l), best = 1e18, s = -1;
  if (!b) { boxes.set(l, b = new Float64Array(Math.ceil(n / N) * 4)); for (let k = 0; k * N < n; k++) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = k * N; i <= Math.min(n, k * N + N); i++) { const u = p[2 * i], v = p[2 * i + 1]; if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; } b[4 * k] = x0 - 5.1; b[4 * k + 1] = y0 - 5.1; b[4 * k + 2] = x1 + 5.1; b[4 * k + 3] = y1 + 5.1; } }
  for (let k = 0; k < b.length; k += 4) if (x > b[k] && y > b[k + 1] && x < b[k + 2] && y < b[k + 3]) for (let i = k / 4 * N, e = Math.min(n, i + N); i < e; i++) { const ax = p[2 * i], ay = p[2 * i + 1], dx = p[2 * i + 2] - ax, dy = p[2 * i + 3] - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1e-9), 0, 1), q = (x - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2; if (q < best) { best = q; s = l.d[i] + t * (l.d[i + 1] - l.d[i]); } }
  return Math.sqrt(best) > 5 ? -1 : s;
}
export class Crowd {
  constructor(W, data, riders, works) {
    Object.assign(this, { forced: new Set(), tally: { flee: 0, force: 0, thru: 0, out: 0 }, W, riders, paths: [], cells: new Map(), ends: new Map(), furn: new Map(), cross: null, t: 0, lx: 1e9, ly: 1e9, near: [], want: 0, walkers: new Set(), busy: new Set(), way: [], route: null, wares: new Map(), tables: new Map(), bark: new Map(), cap: 0 });
    W.ctx.on('bus:placed', e => { this.route = e && e.route || this.route; });
    for (const k in works || {}) for (const [kind, x, y, h] of works[k]) if (WARES[kind]) { const c = key(Math.floor(x / 4) & 4095, Math.floor(y / 4) & 4095); for (const o of kind === 'table' ? [-.6, 0, .6] : [0]) (this.wares.get(c) || this.wares.set(c, []).get(c)).push([x - Math.sin(h) * o, y + Math.cos(h) * o, WARES[kind]]); if (kind === 'table') { const g = key(Math.floor(x / G) + 2000, Math.floor(y / G) + 2000); (this.tables.get(g) || this.tables.set(g, []).get(g)).push({ x, y, h, by: 0 }); } }
    for (const [busy, closed, a, shops] of data || []) {
      const p = new Float32Array(a.length); let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; p[i] = x / 10; p[i + 1] = y / 10; } const L = { i: this.paths.length, busy, closed, shops, p, line: null, len: 0 }; for (let i = 2; i < p.length; i += 2) L.len += hyp(p[i] - p[i - 2], p[i + 1] - p[i - 1]); this.paths.push(L);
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
    Promise.resolve(net.furniture(toCell(x), toCell(y))).then(l => { for (const q of l || []) { const add = (x, y, r) => { const c = key(Math.floor(x / 4) & 4095, Math.floor(y / 4) & 4095); (f.get(c) || f.set(c, []).get(c)).push([x, y, r]); }; if (q.kind === 'guardrail') { const n = Math.ceil((q.len || 2) / .5); for (let i = 0; i <= n; i++) { const t = (i / n - .5) * (q.len || 2); add(q.x - Math.sin(q.h) * t, q.y + Math.cos(q.h) * t, .15); } } else if (q.kind === 'cyclestand') { const n = q.n || 3; for (let i = 0; i < n; i++) { const t = (i - (n - 1) / 2) * .9; add(q.x - Math.sin(q.h) * t, q.y + Math.cos(q.h) * t, .5); } } else add(q.x, q.y, RAD[q.kind] || .22); } }).catch(e => this.W.ctx.warn('people furniture', e)); return f;
  }
  hard(x, y, r = .26) {                                                  // a wall, the road or a post here?
    if (this.W.road(x, y) || this.W.water(x, y) || this.W.blocked(x, y)) return true; if (this.trunk(x, y, r)) return true; const f = this.poles(x, y), near = k => { const a = f.get ? f.get(k) : null, b = this.wares.get(k); return a ? b ? a.concat(b) : a : b || []; };
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const q of near(key(Math.floor(x / 4) + i & 4095, Math.floor(y / 4) + j & 4095))) if ((q[0] - x) ** 2 + (q[1] - y) ** 2 < (q[2] + r) ** 2) return true; return false;
  }
  trunk(x, y, r) {                                                       // the trunks, garden walls, fences and hedges around, by 16 m squares, asked for again every few seconds as cells come and go
    const k = key(Math.floor(x / 16) & 4095, Math.floor(y / 16) & 4095); let l = this.bark.get(k); if (!l) { const s = this.W.ctx.mods.nature?.solid; l = []; if (s && s.near) for (const o of s.near((Math.floor(x / 16) + .5) * 16, (Math.floor(y / 16) + .5) * 16, 17, []) || []) if (o.kind === 'tree') l.push([o.x, o.y, o.len / 2]); else if (o.len) l.push([o.x, o.y, o.len / 2, o.wid / 2, Math.cos(o.h), Math.sin(o.h)]); this.bark.set(k, l); }
    for (const q of l) { const dx = x - q[0], dy = y - q[1]; if (q.length < 4) { if (dx * dx + dy * dy < (q[2] + r) ** 2) return true; } else if (Math.abs(dx * q[4] + dy * q[5]) < q[2] + .1 && Math.abs(dy * q[4] - dx * q[5]) < q[3] + .15) return true; } return false;      // garden walls, fences and hedges: only just clear, the lines run close by them
  }
  folk(p, x, y, r = .52) { p ||= {}; for (const q of this.W.people) if (q !== p && !q.inside && !q.gone && q !== p.mate && p !== q.mate && q !== p.dog && q.owner !== p && !q.air && (q.x - x) ** 2 + (q.y - y) ** 2 < r * r) return q; return null; }
  /* metres from the middle of the nearest traffic lane; 9 when there is none within 4 m */
  lane(x, y) { const N = this.W.ctx.mods.net; let g = 9; if (N && N.lanesNear) for (const l of N.lanesNear(x, y, 4) || []) { const n = l.line.nearest(x, y); if (n.s > .01 && n.s < l.line.length - .01) g = Math.min(g, Math.abs(n.off)); } return g; }
  /* would a bus on its route touch somebody here: its nose and mirrors sweep over the corner of a tight turn, well away from the middle of the lane */
  swept(x, y, more = .4) {
    const D = this.W.ctx.data.routes; for (const k in D) { const l = D[k].drive, at = along(l, x, y); if (at < 0) continue;
      for (let d = -8; d <= 8; d += 1) { const p = l.at(at + d), X = x - p.x, Y = y - p.y, a = l.smoothHeading(at + d - 2, 2), c = l.smoothHeading(at + d + 2, 2), k = Math.atan2(Math.sin(c - a), Math.cos(c - a)) / 4, h = l.smoothHeading(at + d, 2.7) - Math.atan(2.7 * k), C = Math.cos(h), S = Math.sin(h), u = X * C + Y * S, w = Math.abs(Y * C - X * S); if (u > -5.3 && u < 5.8 && w < (u > 5 ? 1.8 : 1.55) + more) return true; } } return false;
  }
  /* the nearest place to stand: off the carriageway, with a little room to the kerb, and KEEP from any lane; failing that, just off the carriageway; null when there is none near */
  footing(x, y, far = 9, more = .4) { return this.spot(x, y, far, true, more) || this.spot(x, y, far, false); }
  spot(x, y, far, keep, more = .4) { const ok = (x, y) => !this.hard(x, y) && !this.W.road(x + .4, y) && !this.W.road(x - .4, y) && !this.W.road(x, y + .4) && !this.W.road(x, y - .4) && !(keep && (this.lane(x, y) < KEEP + .1 || this.swept(x, y, more))); for (let r = 0; r <= far; r += .5) for (let i = 0, n = r ? 16 : 1; i < n; i++) { const X = x + Math.cos(i / n * 6.2832) * r, Y = y + Math.sin(i / n * 6.2832) * r; if (ok(X, Y)) return [X, Y]; } return null; }
  /* nobody lingers in the road: off it by the shortest way. True while walking there */
  offRoad(p, dt) {
    if (!p.out) { if ((p.outT = (p.outT ?? this.W.R() * .5) - dt) > 0) return false; p.outT = .5; const wet = this.W.road(p.x, p.y); if (!wet && !(p.role === 'wait' && this.lane(p.x, p.y) < KEEP)) return false; const q = wet ? this.footing(p.x, p.y) : this.spot(p.x, p.y, 5, true); if (!q) return false; p.out = [q[0], q[1], 0]; }
    p.out[2] += dt; if (!this.goTo(p, p.out[0], p.out[1], 1.35, dt, .1) && p.out[2] < 12) return true; p.out = null; if (p.L && p.role === 'walk') { const n = this.line(p.L).nearest(p.x, p.y, p.s, 12); p.s = n.s; p.lat = p.latW = clamp(n.off, -9, 9); p.tick = 0; } return false;
  }
  /* across the line at s (left +): the footway there, from a to b, and how far in anybody may be moved: to its middle when it is narrower than 4 m. null where there is none beside the line */
  strip(l, s) {
    const q = l.at(clamp(s, 0, l.length)), nx = -Math.sin(q.h), ny = Math.cos(q.h), dry = o => !this.W.road(q.x + nx * o, q.y + ny * o) && !this.W.water(q.x + nx * o, q.y + ny * o); let a = 0, b; if (dry(0)) while (a > -2.4 && dry(a - .2)) a -= .2; else do { a += .2; if (a > 3) return null; } while (!dry(a));
    b = Math.max(0, a); while (b < 5 && dry(b + .2)) b += .2; const mid = (a + b) / 2; return { a, b, mid, lim: b - a < 4 ? mid : b - .2 };
  }
  /* an island between two lanes: nobody starts there, and whoever comes to it goes on across */
  isle(L) { return L.isle ??= L.len < 25 && !L.closed && !this.link(L, 0) && !this.link(L, 1); }
  /* ---- nobody holds up the bus. Watches where people really are, whatever they mean to do: in the road or in front of the standing bus without getting anywhere (3 s, on a crossing 12), or there for 15 s in all, and they are sent off it (flee); whoever is still there 7 s later is walked off by force(), straight through anything, before the driver begins to creep; the very last resort, 17 s after that, is to take them out if nobody can see it, and else to let the bus by (thru). tally counts all of it */
  guard(dt, b) {
    if ((this.gT = (this.gT || 0) - dt) > 0) return; const e = .25; this.gT = Math.max(0, this.gT + e); const W = this.W, C = Math.cos(b.h), S = Math.sin(b.h), still = Math.abs(b.v) < .5, late = (this.wait || 0) >= 7.5; let any = false;      // late: the driver has stood for them so long that he will soon begin to creep
    for (const p of [...W.people]) {
      if (p.inside || p.gone || p.air || p.ghostly || p.role === 'queue' || p.role === 'sit' || p.scripted && !p.owner || p.owner && (p.owner.inside || p.owner.role === 'queue' || p.owner.scripted) || this.riders.leaving.has(p)) { p.held = p.gt = 0; continue; }
      const dx = p.x - b.x, dy = p.y - b.y, u = dx * C + dy * S, w0 = -dx * S + dy * C; if (Math.abs(u) > 60 || Math.abs(w0) > 60) { p.held = p.gt = 0; p.gx = undefined; p.thru = false; continue; } if (p.thru && (u < -8 || u > 30)) p.thru = false;
      if (p.gx === undefined || hyp(p.x - p.gx, p.y - p.gy) > .3) { p.gx = p.x; p.gy = p.y; p.gt = 0; } else p.gt += e;
      const w = Math.abs(w0 - (u > 3 ? clamp(Math.tan(b.lock || 0) * Math.min(u, 16) ** 2 / 11.2, -6, 6) : 0)), near = still && u > 4 && u < 13 && Math.min(w, Math.abs(w0)) < 2, wet = (near || p.gt >= 2) && W.road(p.x, p.y), way = near && (wet || Math.min(w, Math.abs(w0)) < 1.45); if (way) any = true; p.held = way ? (p.held || 0) + e : Math.max(0, (p.held || 0) - e);
      const m = p.role === 'mate' ? p.mate : p, on = !!(m && m.role === 'cross' && m.cross && m.cross.on); const N = this.tally; if (p.flee) { p.flee.age = (p.flee.age || 0) + e; if (p.flee.there && !way || p.flee.age < (late ? 1.5 : 7) && !p.flee.there) continue; if (p.flee.there) { this.forced.delete(p); p.flee = { ...this.aside(p, b), age: Math.max(7, p.flee.age) }; } if (!this.forced.has(p)) { this.forced.add(p); N.force++; } if (p.flee.age < 24) continue; } else if (p.heel > 0) { p.heel -= e; if (!way || p.held < (late ? 5.5 : 11)) continue; p.flee = { ...this.aside(p, b), age: 7 }; this.forced.add(p); N.force++; continue; } else { if (!((wet || way) && p.gt >= (on && !(late && way) ? 12 : 3) || p.held > 15)) continue; if (p.owner) { p.heel = 20; p.held = 4; continue; } p.flee = this.refuge(p, b) || this.aside(p, b); N.flee++; continue; }
      if (p.thru || !wet && !way) continue; if (!p.owner && p.role !== 'wait' && this.walkers.has(p) && this.unseen(p.x, p.y)) { N.out++; this.drop(p); } else { N.thru++; p.thru = true; }
    }
    this.wait = any ? (this.wait || 0) + e : 0;
  }
  /* the nearest place off the road, not through the bus and not where it will sweep */
  refuge(p, b) {
    const C = Math.cos(b.h), S = Math.sin(b.h), loc = (x, y) => [(x - b.x) * C + (y - b.y) * S, -(x - b.x) * S + (y - b.y) * C], [u0, w0] = loc(p.x, p.y), ok = (x, y, r) => { if (this.hard(x, y, .2) || this.W.road(x + .25, y) || this.W.road(x - .25, y) || this.W.road(x, y + .25) || this.W.road(x, y - .25)) return false; const [u, w] = loc(x, y); for (let i = 1; i <= 12; i++) { const U = u0 + (u - u0) * i / 12, V = w0 + (w - w0) * i / 12; if (Math.abs(U) < 5.75 && Math.abs(V) < 1.6) return false; } for (let d = .5; d < r; d += .5) if (this.W.blocked(p.x + (x - p.x) * d / r, p.y + (y - p.y) * d / r)) return false; return true; };
    for (const more of [.3, 0, null]) for (let r = .3; r < 16; r += .4) for (let i = 0; i < 20; i++) { const x = p.x + Math.cos(i * .31416) * r, y = p.y + Math.sin(i * .31416) * r; if (ok(x, y, r) && (more === null || !this.swept(x, y, more))) return { x, y, t: 0, hold: 0, there: false }; } return null;
  }
  /* clear of the bus's side, whatever is there */
  aside(p, b) { const C = Math.cos(b.h), S = Math.sin(b.h), u = (p.x - b.x) * C + (p.y - b.y) * S, w = -(p.x - b.x) * S + (p.y - b.y) * C, at = k => ({ x: b.x + C * u - S * 2.5 * k, y: b.y + S * u + C * 2.5 * k, t: 0, hold: 0, there: false }), k = w < 0 ? -1 : 1, A = at(k), B = at(-k); return this.W.road(A.x, A.y) && !this.W.road(B.x, B.y) ? B : A; }
  force(dt) { for (const p of this.forced) { const F = p.flee; if (!F || p.gone || p.inside || F.there) { this.forced.delete(p); if (p.owner) p.flee = null; continue; } const dx = F.x - p.x, dy = F.y - p.y, d = hyp(dx, dy), s = Math.min(d, 1.5 * dt); if (d < .1) { F.there = true; p.sp = p.v = 0; continue; } p.x += dx / d * s; p.y += dy / d * s; p.sp = p.v = 1.5; p.mh = Math.atan2(dy, dx); p.h = wrapAngle(p.h + clamp(wrapAngle(p.mh - p.h), -7 * dt, 7 * dt)); p.z = damp(p.z, this.W.foot(p.x, p.y), 14, dt); } }
  flee(p, dt, b) {
    if (this.forced.has(p)) return true; const F = p.flee; F.t += dt; p.leap = p.lift = 0; p.dodging = 0; if (!F.there) { if (this.goTo(p, F.x, F.y, 1.5, dt, .1)) F.there = true; return true; }
    p.sp = p.v = 0; F.hold += dt; const dx = b.x - p.x, dy = b.y - p.y, a = wrapAngle(Math.atan2(dy, dx) - p.h); p.look = { x: Math.cos(a), z: -Math.sin(a) }; p.z = damp(p.z, this.W.foot(p.x, p.y), 14, dt); if (F.hold < 1 || F.hold < 20 && hyp(dx, dy) < 22 && -dx * Math.cos(b.h) - dy * Math.sin(b.h) > -7) return true;
    p.flee = null; p.look = null; p.held = 0; if (p.role === 'wait') { p.hx = p.x; p.hy = p.y; } else if (p.role === 'cross' || p.role === 'walk') { p.cross = null; this.adopt(p); p.xcool = 10; } return true;
  }
  /* ---- who is about */
  hourly(h) { const i = Math.floor(h), t = h - i; return (HOUR[i] * (1 - t) + HOUR[i + 1] * t) * (this.match() ? 1.8 : 1); }
  match() { const c = this.W.ctx, s = c.state.shift, b = c.state.bus; return !!(s && s.match) && hyp(b.x - TWICK[0], b.y - TWICK[1]) < 1100; }                 // a match day, and near enough to the ground
  fan() { return this.match() && this.W.R() < .45 ? this.W.pick(this.W.ready(['fan_m', 'fan_w'])) || null : null; }
  /* who belongs in the picture: along the bus's own way, round its bends, FAR ahead and a little behind; every footway there gets its share, so nobody is spent on streets that are never seen */
  zone(x, y, m = 0) { const w = this.way, r = (SIDE + m) ** 2; for (let i = 0; i < w.length; i += 2) if ((w[i] - x) ** 2 + (w[i + 1] - y) ** 2 < r) return true; return false; }
  survey() { const b = this.W.ctx.state.bus, D = this.W.ctx.data.routes[this.route]?.drive, w = this.way; w.length = 0; for (let d = -BACK; d <= FAR; d += 18) { const s = b.s + d; if (D && s > 0 && s < D.length) { const q = D.at(s, AT); w.push(q.x, q.y); } else if (d <= 0 || !D) w.push(b.x + Math.cos(b.h) * d, b.y + Math.sin(b.h) * d); } }
  retarget(first) {
    const W = this.W, f = .072 * this.hourly(W.hour()) * (W.rain() > .4 ? .7 : 1), T = W.ctx.quality.tier, cap = (this.cap = [24, 60, 80][T] ?? 60) - Math.min(18, this.riders.onStreet()), have = new Map(), lines = new Set(); let sum = 0; this.survey(); this.near = []; this.sum = 0; if (this.barkT = !this.barkT) this.bark.clear();
    for (const p of [...this.walkers]) { if (p.gone || p.owner) continue; const o = p.L ? p : p.mate; if (!this.zone(p.x, p.y, 15) && this.unseen(p.x, p.y, 220) && !(p.mate && p.role === 'mate')) { this.drop(p); continue; } if (o && o.L) have.set(o.L, (have.get(o.L) || 0) + 1); }
    for (let i = 0; i < this.way.length; i += 6) for (const L of this.pathsNear(this.way[i], this.way[i + 1], SIDE)) if (!this.isle(L)) lines.add(L); const all = [];
    for (const L of lines) { const P = L.p, l = P.length / 2; let n = 0, m = 0; for (let i = 0; i < l; i += Math.max(1, l >> 4)) { n++; if (this.zone(P[2 * i], P[2 * i + 1])) m++; } if (m) { const w = L.busy / 100 * L.len * m / n * f; sum += w; all.push([L, w]); } }
    const k = Math.min(1, cap / (sum || 1)); this.want = Math.round(Math.min(sum, cap)); for (const [L, w] of all) { const d = w * k - (have.get(L) || 0); if (d > 0) { this.sum += d; this.near.push([L, d, this.sum]); } }
    if (this.near.length && first) for (let i = 0; i < this.want * 5 && this.count() < this.want; i++) this.spawn(true); this.cafe(first);
  }
  /* out of the picture, behind a house, or too far off to be noticed */
  unseen(x, y, far = SIGHT) { const W = this.W, e = W.ctx.camera.position, dx = x - e.x, dy = y + e.z, d = hyp(dx, dy), z = W.foot(x, y); if (d > far || !W.seen(x, y, z, 2)) return true; for (let i = 3; i < d - 1; i += 2) if (e.y + (z + 1.8 - e.y) * i / d < z + 4.5 /* a lens up high looks over the roofs */ && W.blocked(e.x + dx * i / d, -e.z + dy * i / d)) return true; return false; }
  count() { let n = 0; for (const p of this.walkers) if (!p.gone && !p.owner && p.role !== 'sit') n++; return n; }
  spawn(first) {
    const W = this.W, b = W.ctx.state.bus; if (!this.near.length || W.rig.free.length < 24) return; const r = W.R() * this.sum; let L = this.near[0][0]; for (const q of this.near) if (q[2] >= r) { L = q[0]; break; }
    const l = this.line(L), s = W.R() * l.length, q = l.at(s), d = hyp(q.x - b.x, q.y - b.y); if (!this.zone(q.x, q.y) || d < (first ? 7 : 25)) return; const g = W.ctx.mods.ground; if (g && g.ready && !g.ready(q.x, q.y)) return;
    if (!first && !this.unseen(q.x, q.y)) return; if (this.hard(q.x, q.y, .1) || this.folk(null, q.x, q.y, 1.2)) return;
    const h = W.hour(), res = L.busy < 12, town = L.busy > 25, k = W.R(), day = h > 7 && h < 19.5; let p;
    if (k < (res ? .09 : .035) && day && W.rig.variants.jogger_w) { p = W.make(W.R() < .6 ? 'jogger_w' : 'rower_m'); if (!p) return; p.jog = true; p.pace = 2.7 + W.R() * .5; }
    else if (k > .78 && town && !W.rain()) { p = W.make(); if (!p) return; return k < .87 ? this.stand(p, L, s, true) : this.window(p, L, s, first) || this.stand(p, L, s, W.R() < .5); }
    else p = W.make(this.fan()); if (!p) return; this.join(p, L, s, W.R() < .5 ? 1 : -1); if (!first) { p.alpha = 0; }
    if (p.jog) return p;
    if (W.rain() > .12 && W.R() < .62 && !p.meta.kid) W.give(p, 'umbrella', 1, 'umbrella'); else this.habit(p);
    if (k > (town ? .4 : .55) && k < .74 || p.meta.kid) { this.company(p, W.R() < .5 ? 1 : -1, day); if (town && k > .64 && k < .74 && p.mate) this.company(p, -p.mate.side, false); }      // two, and in the shopping streets sometimes three
    else if (k > .75 && k < (res ? .94 : .78) && W.rig.variants.dog && !p.meta.kid && day) { W.actors.dogFor(p); }
    return p;
  }
  /* guests at the cafe tables, facing each other; out of sight they come and go, in sight they stay */
  cafe(first) {
    const W = this.W, h = W.hour(), open = h > 8.5 && h < 21 && W.rain() < .1 ? .75 * Math.min(1, this.hourly(h)) : 0, most = [4, 10, 16][W.ctx.quality.tier] ?? 10; let n = 0; for (const p of this.walkers) if (p.role === 'sit') { if (p.gone) continue; n++; } if (!open) return;
    for (let i = 0, seen = new Set(); i < this.way.length; i += 6) for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) { const g = key(Math.floor(this.way[i] / G) + a + 2000, Math.floor(this.way[i + 1] / G) + c + 2000); if (seen.has(g)) continue; seen.add(g);
      for (const T of this.tables.get(g) || []) { const taken = T.on && !T.on.gone; if (taken || n >= most || !this.zone(T.x, T.y)) continue; if (T.dice === undefined || T.dice > open && W.R() < .01) T.dice = W.R(); if (T.dice > open || !first && !this.unseen(T.x, T.y) || W.rig.free.length < 24) continue; const e0 = W.R() < .5 ? 1 : -1, two = W.R() < .55;
        for (const e of two ? [e0, -e0] : [e0]) { const x = T.x + Math.sin(T.h) * e * .62, y = T.y - Math.cos(T.h) * e * .62; if (this.lane(x, y) < KEEP) break; const p = W.make(W.pick(W.ready(W.ADULT))); if (!p) break; p.role = 'sit'; p.x = x; p.y = y; p.z = W.foot(x, y); p.h = Math.atan2(T.y - y, T.x - x); p.seat = { y: .464 }; p.sit = 1; W.setArm(p, 0, 'lap'); W.setArm(p, 1, 'lap'); p.look = { x: 1, z: two ? 0 : W.R() - .5 }; this.walkers.add(p); T.on = p; n++; } } }
  }
  other(...n) { const l = this.W.ready(this.W.ADULT).filter(q => !n.includes(q)); return l.length ? this.W.pick(l) : null; }        // no two of a kind side by side
  company(p, side, day) { const W = this.W, c = day && !p.meta.kid && !p.meta.old && W.rig.variants.kid && W.R() < .32, m = W.make(c ? 'kid' : p.meta.kid ? W.pick(W.ready(W.PUPIL)) : p.meta.old ? W.pick(W.ready(W.OLD)) : this.other(p.name, p.mate && p.mate.name)); if (!m) return; this.walkers.add(m); m.mate = p; if (p.mate) p.third = m; else p.mate = m; m.role = 'mate'; m.side = side; m.alpha = p.alpha; p.pace = Math.min(p.pace, m.pace * (c ? 1.35 : 1.05)); m.x = p.x; m.y = p.y; m.z = p.z; m.h = p.h; if (!c) this.habit(m, .5); }
  /* one or two at a shop window (paths.json.gz says where along the line there are shops): the wall of a house on the left of the line, nothing put out in front of it */
  window(p, L, s, first) {
    const c = L.shops && L.shops.filter(q => Math.abs(q - s) < 25); if (!c || !c.length) return null; s = this.W.pick(c) + (this.W.R() - .5) * 2;
    const W = this.W, l = this.line(L), two = W.R() < .5, at = []; for (const ds of two ? [0, .72] : [0]) { const a = l.at(s + ds), nx = -Math.sin(a.h), ny = Math.cos(a.h); let o = 0; while (o < 4.5 && !this.hard(a.x + nx * (o + .5), a.y + ny * (o + .5))) o += .15; const x = a.x + nx * o, y = a.y + ny * o; if (o >= 4.5 || !W.blocked(a.x + nx * (o + .75), a.y + ny * (o + .75)) || this.lane(x, y) < KEEP || this.folk(p, x, y, .6) || !first && !this.unseen(x, y)) return null; at.push([x, y, a.h + Math.PI / 2]); }
    if (at[1] && hyp(at[0][0] - at[1][0], at[0][1] - at[1][1]) > 1.1) at.pop(); at.forEach(([x, y, h], i) => { const q = i ? W.make(this.other(p.name)) : p; if (!q) return; q.role = 'stand'; q.x = x; q.y = y; q.z = W.foot(x, y); q.h = h + (W.R() - .5) * .35; q.stay = 12 + W.R() * 40; q.L = L; q.look = { x: 1, z: (W.R() - .5) * .5 }; this.walkers.add(q); if (i) this.habit(q, .6); else if (W.R() < .5) { W.setArm(q, 0, 'pockets'); W.setArm(q, 1, 'pockets'); } }); return p;
  }
  habit(p, k = 1) { const W = this.W, r = W.R() / k; if (p.meta.old && p.name === 'old_m') { W.give(p, 'stick', 1, 'stick'); return; } if (r < .11) W.give(p, 'phone', 1, 'phone'); else if (r < .16) W.give(p, 'phone', 1, 'call'); else if (r < .23) W.give(p, 'cup', 1, 'carry'); else if (r < .38 && !p.meta.kid && !p.meta.sport && (p.L && p.L.busy > 25 || r < .27)) { const s = W.BAGS[p.name] === 1 ? 0 : 1; W.give(p, 'shopper', s, 'shopper', W.pick(W.SHOPPER)); } else if (r < .56) { W.setArm(p, 0, 'pockets'); W.setArm(p, 1, 'pockets'); } }
  join(p, L, s, dir) { const l = this.line(L), q = l.at(s); p.role = 'walk'; p.L = L; p.s = s; p.dir = dir; p.lat = p.latW = 0; p.bias = dir * (.12 + this.W.R() * .22); p.vt = p.pace; p.x = q.x; p.y = q.y; p.z = this.W.foot(q.x, q.y); p.h = q.h + (dir < 0 ? Math.PI : 0); p.tick = this.W.R() * .3; p.xcool = this.W.R() * 6; this.walkers.add(p); }
  adopt(p) { if (p.arms?.[0]?.want === 'hail') this.W.setArm(p, 0, null); const n = this.nearest(p.x, p.y, 9); if (!n) { p.role = 'leave'; p.leaveT = 0; this.walkers.add(p); return; } const x = p.x, y = p.y, z = p.z, h = p.h; this.join(p, n.L, n.s, this.W.R() < .5 ? 1 : -1); p.lat = clamp(n.off, -9, 9); p.x = x; p.y = y; p.z = z; p.h = h; p.free = false; }
  stand(p, L, s, chat) {
    const W = this.W, l = this.line(L), q = l.at(s); let o = 0; while (o < 1.8 && !this.hard(q.x - Math.sin(q.h) * (o + .5), q.y + Math.cos(q.h) * (o + .5))) o += .2; for (const ds of chat ? [0, .95] : [0]) { const a = l.at(s + ds), k = chat ? o - .15 : o, X = a.x - Math.sin(a.h) * k, Y = a.y + Math.cos(a.h) * k; if (this.lane(X, Y) < KEEP || this.swept(X, Y) || this.hard(X, Y, .3)) { this.join(p, L, s, W.R() < .5 ? 1 : -1); return p; } }      // too narrow to stand about here: walk on
    const put = (p, ds, dl, h) => { const a = l.at(s + ds); p.role = 'stand'; p.x = a.x - Math.sin(a.h) * dl; p.y = a.y + Math.cos(a.h) * dl; p.h = h; p.z = W.foot(p.x, p.y); p.stay = 25 + W.R() * 90; p.L = L; this.walkers.add(p); };
    if (chat) { const m = W.make(this.other(p.name)); put(p, 0, o - .1, q.h + (W.R() - .5) * .5); if (!m) return p; put(m, .95, o - .15, q.h + Math.PI + (W.R() - .5) * .5); m.mate = p; p.mate = m; p.look = m.look = { x: 1, z: 0 }; this.habit(m, .7); } else { put(p, 0, o, q.h - Math.PI / 2 + (W.R() - .5) * .9); const r = W.R(); if (r < .5) W.give(p, 'phone', 1, 'phone'); else if (r < .65) W.give(p, 'cup', 1, 'carry'); else if (r < .8) W.give(p, 'phone', 1, 'call'); else { W.setArm(p, 0, 'pockets'); W.setArm(p, 1, 'pockets'); } } return p;
  }
  /* ---- frame */
  update(dt) {
    const W = this.W, b = W.ctx.state.bus; this.t -= dt; const jump = hyp(b.x - this.lx, b.y - this.ly) > 160;
    if (jump) { const g = W.ctx.mods.ground; if (!g || !g.ready || g.ready(b.x, b.y)) { this.lx = b.x; this.ly = b.y; for (const p of [...this.walkers]) if (hyp(p.x - b.x, p.y - b.y) > 120) this.drop(p); this.retarget(true); this.t = 1; } }
    else if (this.t <= 0) { this.t = .5; this.lx = b.x; this.ly = b.y; this.retarget(false); if (this.count() < this.want) { for (let i = 0; i < 14 && this.count() < this.want; i++) this.spawn(false); } }
    for (const c of this.busy) c.busy = false; this.busy.clear(); this.guard(dt, b); if (this.forced.size) this.force(dt);
    for (const p of [...this.walkers]) {
      if (p.gone) { this.walkers.delete(p); continue; } 
      if (p.alpha !== undefined && p.role !== 'leave') { p.alpha += dt * 1.4; if (p.alpha >= 1) p.alpha = undefined; }
      try { this.step(p, dt, b); } catch (e) { W.ctx.warn('ped', e); this.drop(p); }
    }
  }
  drop(p) { this.walkers.delete(p); if (p.dog) this.W.remove(p.dog); const m = p.mate; const n = p.third; if (m) { m.mate = null; if (m.third === p) m.third = null; if (m.role === 'mate') { this.walkers.delete(m); this.W.remove(m); } } if (n && n.mate === p) { this.walkers.delete(n); this.W.remove(n); } this.W.remove(p); }
  /* move towards a point; true when there */
  goTo(p, x, y, v, dt, near = .06) {
    const dx = x - p.x, dy = y - p.y, d = hyp(dx, dy); if (d < near) { p.sp = p.v = 0; return true; } const st = Math.min(d, v * dt), h = Math.atan2(dy, dx), t = Math.abs(wrapAngle(h - p.h)); p.h = wrapAngle(p.h + clamp(wrapAngle(h - p.h), -7 * dt, 7 * dt)); const k = t > 1.6 ? .25 : 1; p.x += dx / d * st * k; p.y += dy / d * st * k; p.sp = p.v = v * k; p.mh = h; p.z = damp(p.z, this.W.foot(p.x, p.y), 14, dt); return false;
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
    const a = wrapAngle(Math.atan2(b.y - p.y, b.x - p.x) - p.h); p.look = { x: Math.cos(a), z: -Math.sin(a) }; p.z = damp(p.z, W.foot(p.x, p.y), 14, dt);
    if (F.t > F.end) { p.fall = null; p.crouch = 0; p.dodging = .3; p.aware = 2; if (p.seat === F.seat) p.seat = null; } if (p.L && p.role === 'walk') { const n = this.line(p.L).nearest(p.x, p.y, p.s, 12); p.s = n.s; p.lat = n.off; } return true;
  }
  /* everybody near turns to see what the bang was */
  gasp(x, y, who) { for (const p of this.W.people) { if (p.inside || p.animal || p === who || p.fall) continue; const d = hyp(p.x - x, p.y - y); if (d < 32) p.gawk = { x, y, wait: .12 + d * .012 + this.W.R() * .35, t: 2 + this.W.R() * 2.5 + (d < 14 ? 1.2 : 0), stop: d < 15 && !p.jog && this.W.R() < .75 }; } }
  /* how near the side of the bus will come, and on which side of it we are then, as it turns on its present lock over the next `far` metres: out of a tight turn the nose sweeps metres wide of the wheels */
  sweep(u, w, b, far) {
    const k = Math.tan(b.lock || 0) / 5.35; let m = 9, side = w; for (let d = 0; d <= far; d += .5) { const a = k * d, U = u + 2.675, C = Math.cos(a), S = Math.sin(a), X = Math.abs(a) < 1e-4 ? d : S / k, Y = Math.abs(a) < 1e-4 ? 0 : (1 - C) / k, x = U - X, y = w - Y, f = x * C + y * S - 2.675, l = y * C - x * S; if (f > -5.2 && f < 5.5 && Math.abs(l) - 1.275 < m) { m = Math.abs(l) - 1.275; side = l; } }
    return [m, side];
  }
  /* the ground the bus will cover in the next two seconds: [x, y, cos, sin, seconds] of its middle every half metre or so. On the autopilot along the route, where it follows it; by hand on the present lock. Once a frame */
  course(b) {
    const T = this.rt ||= {}, W = this.W, c = W.ctx; if (T.f === W.frame && T.f !== undefined && T.x === b.x) return T.P; T.f = W.frame; T.x = b.x; const v = Math.max(.6, Math.abs(b.v)), far = 2 + v * 1.8, n = Math.min(16, Math.ceil(far / .7)), P = T.P = [], A = c.mods.drive && c.mods.drive.auto; let l = null, m = null;
    if (A && A.on) { const sh = c.state.shift, r = sh && (sh.route && sh.route.id || sh.route) || b.route, d = c.data.routes[r]; l = d && d.drive; if (l) { m = l.nearest(b.x, b.y, Number.isFinite(b.s) ? b.s : null, 40); if (Math.abs(m.off) > 2.5 || Math.abs(wrapAngle(l.smoothHeading(m.s) - b.h)) > .9) l = null; } }
    const k = Math.tan(b.lock || 0) / 5.35, h0 = l ? wrapAngle(b.h - this.along(l, m.s)) : 0;
    for (let i = 0; i <= n; i++) {
      const d = far * i / n; let x, y, h; if (l) { const q = l.at(m.s + d), a = l.smoothHeading(m.s + d); x = q.x - Math.sin(a) * m.off; y = q.y + Math.cos(a) * m.off; h = this.along(l, m.s + d) + h0 * Math.max(0, 1 - d / 6); }
      else { const a = k * d, X = Math.abs(a) < 1e-4 ? d : Math.sin(a) / k, Y = Math.abs(a) < 1e-4 ? 0 : (1 - Math.cos(a)) / k, C = Math.cos(b.h), S = Math.sin(b.h), rx = b.x - C * 2.675, ry = b.y - S * 2.675; h = b.h + a; x = rx + C * X - S * Y + Math.cos(h) * 2.675; y = ry + S * X + C * Y + Math.sin(h) * 2.675; }
      P.push([x, y, Math.cos(h), Math.sin(h), d / v]);
    } return P;
  }
  /* which way the body points at s: the wheels follow the line, the nose looks into the bend */
  along(l, s) { const k = wrapAngle(l.smoothHeading(s + 2, 2) - l.smoothHeading(s - 2, 2)) / 4; return l.smoothHeading(s, 2.7) - Math.atan(2.7 * k); }
  /* how near the bus comes in that time to somebody who goes (vx, vy) for at most `far` metres: 9 = never near. until: only so many seconds ahead */
  clearOf(P, x, y, vx = 0, vy = 0, far = 5, until = 9) { let m = 9; const sp = hyp(vx, vy) || 1; for (const q of P) { if (q[4] > until) break; const t = Math.min(q[4], far / sp), dx = x + vx * t - q[0], dy = y + vy * t - q[1], u = Math.abs(dx * q[2] + dy * q[3]) - 5.45, w = Math.abs(dy * q[2] - dx * q[3]) - 1.275, g = u > 0 && w > 0 ? hyp(u, w) : Math.max(u, w); if (g < m) m = g; } return m; }
  /* how far to the left (+) of the middle of its way */
  sideOf(P, x, y) { let m = 1e9, s = 0; for (const q of P) { const dx = x - q[0], dy = y - q[1], u = Math.abs(dx * q[2] + dy * q[3]); if (u < m) { m = u; s = dy * q[2] - dx * q[3]; } } return s; }
  /* which way to make room, [x, y], or null to stay put. On the footway: along it or back from the kerb, never down into the road, unless that is all that is left. In the road: the shortest way out that the bus does not reach first, and no turning round halfway */
  wayOut(p, b, P, sp, until) {
    const W = this.W, wet = W.road(p.x, p.y), s0 = wet ? this.sideOf(P, p.x, p.y) : 0, stay = this.clearOf(P, p.x, p.y, 0, 0, 5, until), go = road => { let best = null, top = Math.min(stay, .9) + .08; for (let i = 0; i < 16; i++) {
      const a = i * .3927, X = Math.cos(a), Y = Math.sin(a); if (W.blocked(p.x + X * .4, p.y + Y * .4) || W.water(p.x + X * .4, p.y + Y * .4)) continue; if (!road && (W.road(p.x + X * .15, p.y + Y * .15) || W.road(p.x + X * .5, p.y + Y * .5) || W.road(p.x + X, p.y + Y))) continue;
      let out = 9; if (wet) for (let d = .6; d < 6; d += .9) if (!W.road(p.x + X * d, p.y + Y * d)) { out = d; break; } const free = this.clearOf(P, p.x, p.y, X * sp, Y * sp, wet ? Math.min(6, out + .5) : 2.5, until); let q = Math.min(free, .9); if (wet) { q += out < 9 ? .4 - out * .06 : 0; const r = Math.min(out, 3); if (Math.abs(s0) > .35 && this.sideOf(P, p.x + X * r, p.y + Y * r) * s0 < 0) q -= .55; } if (p.dodging > 0 && p.way !== undefined) q += .3 * Math.cos(a - p.way); if (q > top) { top = q; best = [X, Y, a, free]; }
    } return best; };
    let D = go(wet); if (!wet && stay < .1 && (!D || D[3] < .05)) { const E = go(true); if (E && E[3] > (D ? D[3] : stay) + .1) D = E; } if (D) p.way = D[2]; return D;
  }
  dodge(p, dt, b) {
    if (p.fall) return this.tumble(p, dt); if (p.flee && Math.abs(b.v) < 1.5) return this.flee(p, dt, b);
    const C = Math.cos(b.h), S = Math.sin(b.h), dx = p.x - b.x, dy = p.y - b.y, u = dx * C + dy * S, w0 = -dx * S + dy * C, g0 = Math.abs(w0) - 1.275, v = Math.abs(b.v), shut = Math.max(b.doors || 0, b.doorRear || 0) < .3; p.aware = Math.max(0, (p.aware || 0) - dt); let w = w0, g = g0, P = null, until = 9; const by = u > -7 && u < 9 + v * 1.8 && Math.abs(w0) < 12;
    if (by && v > .6 && b.v > 0) { P = this.course(b); until = this.W.road(p.x, p.y) ? 9 : 1.3; g = this.clearOf(P, p.x, p.y, 0, 0, 5, until); }      // under way: by the ground it will cover; on the footway there is time, buses keep to the road
    else if (by) { w = u > 3 ? w0 - clamp(Math.tan(b.lock || 0) * Math.min(u, 16) ** 2 / 11.2, -6, 6) : w0; g = Math.abs(w) - 1.275; if (v < .3 && shut && Math.abs(b.lock || 0) > .08 && u > -4 && u < 14 && Math.abs(w0) < 9) { const q = this.sweep(u, w0, b, 1 + v * 1.8); if (q[0] < g) { g = q[0]; w = q[1]; } } }      // doors shut: about to pull away, so keep well back
    const over = p.role === 'cross' ? p : p.role === 'mate' && p.mate, walks = p.role === 'cross' && p.cross && p.cross.on && u - 5.4 > 1.2 + v * .8 + v * v / 6 || v < 1 && (u > 5.4 && this.W.road(p.x, p.y) || (u > 5.4 || g0 > .05) && !!(over && over.cross && over.cross.on));   // the bus is slowing for them: no need to jump. Or it stands or crawls: whoever is in the road in front of it walks on, never back
    if (by && !walks && g < 1.05 && (P || u < 7.5 + v * 1.8 && (v > .6 || g < (shut ? .95 : .22) && u < (shut ? 8 : 5.7) && u > -6.2))) {
      const hot = g < .6 && v > .6 || g < .05 || p.role === 'cross' && p.cross && p.cross.on && g < .85; const go = hot || P && this.W.road(p.x, p.y); let vo = hot ? 3.4 : go ? 2.2 : 1.15, nx, ny; const side = (g0 < .3 && u < 6.5 ? w0 : w) >= 0 ? 1 : -1;
      if (P) { const D = this.wayOut(p, b, P, vo, until); if (D) { nx = D[0]; ny = D[1]; } else { vo = 0; nx = -S * side; ny = C * side; } }
      else { nx = -S * side; ny = C * side; if (this.W.blocked(p.x + nx * .4, p.y + ny * .4) || this.W.water(p.x + nx * .4, p.y + ny * .4)) vo = hot && g < 0 ? 3.4 : 0; if (!(hot && g < .2) && !this.W.road(p.x, p.y) && this.W.road(p.x + nx * .4, p.y + ny * .4)) vo = 0; }
      p.x += nx * vo * dt; p.y += ny * vo * dt; if (g0 < .05 && u < 5.6 && u > -5.6) { const m = (.05 - g0) * Math.min(1, dt * 14) * (w0 >= 0 ? 1 : -1); p.x -= S * m; p.y += C * m; }      // the side of the bus itself pushes them off
      const face = go && vo ? Math.atan2(ny, nx) : Math.atan2(-ny, -nx); p.h = wrapAngle(p.h + clamp(wrapAngle(face - p.h), -9 * dt, 9 * dt)); p.sp = go && vo ? Math.min(vo, 3) : vo ? -1.1 : 0; p.v = vo; if (vo) p.mh = Math.atan2(ny, nx); p.dodging = .55; if (hot && vo && !p.leap && g < .3) p.leap = .42; p.look = { x: 1, z: 0 }; p.aware = 1.6;
    } else if (!((p.dodging = (p.dodging || 0) - dt) > 0)) { p.lift = 0; p.leap = 0; if (v > 2.5 && u > 4 && u < 10 + v * 3 && g < 2.2 && p.role !== 'ride') { const a = wrapAngle(Math.atan2(-dy, -dx) - p.h); p.look = { x: Math.cos(a), z: -Math.sin(a) }; p.aware = .5; } return false; } else if (p.dodging < .4) p.sp = p.v = 0;
    if (p.leap > 0) { p.leap -= dt; p.lift = Math.max(0, Math.sin(Math.PI * clamp(p.leap / .42, 0, 1))) * .24; if (p.leap <= 0) { p.leap = -1; p.lift = 0; } } p.z = damp(p.z, this.W.foot(p.x, p.y), 14, dt); if (p.L && p.role === 'walk') { const n = this.line(p.L).nearest(p.x, p.y, p.s, 12); p.s = n.s; p.lat = n.off; } return true;
  }
  /* metres from the side of the bus, along the way it is steering; 9 when it is not near. Mirrors reach .3 and the nose swings wider than the wheels */
  beside(x, y, b) { const C = Math.cos(b.h), S = Math.sin(b.h), dx = x - b.x, dy = y - b.y, u = dx * C + dy * S, w = -dx * S + dy * C; if (u < -7 || u > 8 + Math.abs(b.v) * 2) return 9; return Math.min(u < 6.5 ? Math.abs(w) : 9, Math.abs(u > 3 ? w - clamp(Math.tan(b.lock || 0) * Math.min(u, 16) ** 2 / 11.2, -6, 6) : w)) - 1.275; }
  /* look where we are going */
  ahead(p, l) {
    const W = this.W;
    p.tick = .22 + W.R() * .08; const fast = p.vt > 2, at = (d, lat) => { const q = l.at(clamp(p.s + p.dir * d, 0, l.length)); return [q.x - Math.sin(q.h) * lat, q.y + Math.cos(q.h) * lat]; }, g0 = Math.min(this.lane(...at(.75, p.bias)), this.lane(...at(1.6, p.bias))), Z = g0 < ROOM ? this.strip(l, p.s + p.dir * .75) : null, base = Math.min(p.bias + clamp(ROOM - g0, 0, 1.05), Z ? Math.max(Z.lim, Math.min(p.bias, Z.b)) : 9), B = W.ctx.state.bus, near = hyp(p.x - B.x, p.y - B.y) < 26 && Math.abs(B.v) > .3; let best = null, bc = 1e9;
    for (const o of [0, .35, -.35, .7, -.7, 1.05, -1.05, 1.5]) { const lat = base + o; let c = Math.abs(o) + Math.abs(lat - p.lat) * .25; if (c >= bc) continue; for (const d of fast ? [1.4, 3] : [.75, 1.6]) { const [x, y] = at(d, lat); if (this.hard(x, y)) { c += 9; break; } if (g0 < ROOM) c += Math.max(0, ROOM - .3 - this.lane(x, y)) * 1.5; if (near && this.beside(x, y, B) < 1.15) c += 2; const f = this.folk(p, x, y, .56); if (f) c += f.role === 'walk' && f.dir === p.dir && Math.abs(f.v) > .3 ? .8 : 3; } if (c < bc) { bc = c; best = lat; } }
    p.latW = best ?? p.latW; if (bc >= 9) { const A = this.strip(l, p.s + p.dir * .2), E = this.strip(l, p.s + p.dir * (fast ? 1.4 : .75)); if (A && E) for (const lat of [Math.min(A.lim, E.lim), 2.2, 3, 3.8, 4.6]) if (lat <= Math.min(A.lim, E.lim) && !this.hard(...at(.2, lat)) && !this.hard(...at(fast ? 1.4 : .75, lat))) { p.latW = lat; bc = 3; break; } }   // this stretch of the line lies in the road: walk further in
    const [x, y] = at(.5, p.latW), f = this.folk(p, x, y, .46); p.vt = bc >= 9 ? 0 : f ? Math.min(p.pace, Math.max(0, f.dir === p.dir ? f.v * .95 : .25)) : p.pace * (p.mate && p.mate.lag ? .7 : 1); p.stuck = p.vt < .1 ? (p.stuck || 0) + .25 : 0; if (p.stuck > 2.6) { p.dir *= -1; p.bias = -p.bias; p.stuck = 0; p.latW = p.bias; }
    if ((p.xcool <= 0 || this.isle(p.L) && p.xcool < 23) && !p.jog && !p.dog) this.maybeCross(p);
  }
  step(p, dt, b) {
    const W = this.W; if (p.scripted) return; if (p.role === 'sit') { p.sp = p.v = 0; return; } if (this.dodge(p, dt, b)) return; if (p.flee) { this.flee(p, dt, b); return; } if (p.gawk && p.gawk.stop && !(this.lane(p.x, p.y) < KEEP) && p.gawk.wait <= 0 && p.role === 'walk') { p.sp = p.v = damp(p.v || 0, 0, 7, dt); return; } if (p.aware <= 0 && p.look && p.role === 'walk') p.look = null;
    if (p.role !== 'cross' && !(p.role === 'mate' && p.mate && p.mate.role === 'cross' && p.mate.cross.on) && this.offRoad(p, dt)) return; if (p.role === 'mate') return this.mate(p, dt); if (p.role === 'cross') return this.crossing(p, dt, b);
    if (p.role === 'leave') { p.leaveT += dt; p.alpha = clamp(1.6 - p.leaveT * .5, 0, 1); this.goTo(p, p.x + Math.cos(p.h) * 2, p.y + Math.sin(p.h) * 2, .8, dt); if (p.alpha <= 0) this.drop(p); return; }
    if (p.role === 'stand') { p.sp = p.v = 0; p.stay -= dt; if (p.stay < 0 && !p.mate) { W.take(p); W.setArm(p, 1, null); this.adopt(p); } else if (!p.mate && W.R() < dt * .12) p.look = W.R() < .5 ? null : { x: .6, z: W.R() - .5 }; return; }
    const l = this.line(p.L); p.tick -= dt; p.xcool -= dt;
    if (p.tick <= 0) this.ahead(p, l);
    p.v = damp(p.v, p.vt, 4, dt); p.sp = p.v; p.s += p.dir * p.v * dt * clamp(1.25 - (p.gap || 0), 0, 1);      /* the line waits for whoever is still turning, or on the way across from the last one */ const dl = clamp(p.latW - p.lat, -1, 1); p.lat += clamp(dl * 2.2, -.75, .75) * dt * clamp(p.v, .3, 1);
    if (p.s < 0 || p.s > l.length) { const e = p.s < 0 ? 0 : 1; if (p.L.closed) p.s = (p.s + l.length) % l.length; else { const n = this.link(p.L, e); if (n) { const [M, f] = n, m = this.line(M); p.L = M; p.s = f ? m.length - .01 : .01; p.dir = f ? -1 : 1; p.bias = p.dir * Math.abs(p.bias); const N = m.nearest(p.x, p.y).s; p.s = f ? clamp(N, Math.max(0, m.length - 4), p.s) : clamp(N, p.s, Math.max(p.s, Math.min(4, m.length)));      /* on from where they are, not back to where the next line begins */ const q = m.at(p.s); p.lat = clamp((p.x - q.x) * -Math.sin(q.h) + (p.y - q.y) * Math.cos(q.h), -2, 2); } else { p.dir *= -1; p.bias = -p.bias; p.s = clamp(p.s, 0, l.length); p.latW = p.bias; } } }
    const M = this.line(p.L), q = M.at(p.s, AT); if ((W.road(q.x - Math.sin(q.h) * p.lat, q.y + Math.cos(q.h) * p.lat) || W.water(q.x - Math.sin(q.h) * p.lat, q.y + Math.cos(q.h) * p.lat)) && !W.road(p.x, p.y)) { const Z = this.strip(M, p.s), t = Z ? Z.b - Z.a < .6 ? Z.mid : clamp(p.lat, Z.a + .2, Math.max(Z.a + .2, Z.lim)) : p.lat; p.lat += clamp(t - p.lat, -1.2 * dt, 1.2 * dt); p.latW = t; p.edge = (p.edge || 0) + dt; p.s -= p.dir * p.v * dt; p.v = p.sp = 0; if (p.edge > 2.5) { p.edge = 0; p.dir *= -1; p.bias = -p.bias; } return; } p.edge = 0;      /* not a foot over the kerb: a step in, or back */
    const nx = q.x - Math.sin(q.h) * p.lat, ny = q.y + Math.cos(q.h) * p.lat, dx = nx - p.x, dy = ny - p.y, d = hyp(dx, dy), mx = (p.v * 1.2 + .2) * dt * (d > .05 ? clamp(.35 + Math.cos(Math.atan2(dy, dx) - p.h), .1, 1) : 1), k = d > mx ? mx / d : 1; p.x += dx * k; p.y += dy * k; p.gap = d * (1 - k); p.sp = damp(p.wsp ?? p.v, Math.min(d, mx) / dt, 10, dt); p.wsp = p.sp; if (d > .001 && p.v > .15) { p.mh = Math.atan2(dy, dx); p.h = wrapAngle(p.h + clamp(wrapAngle(p.mh - p.h) * Math.min(1, dt * 7), -5 * dt, 5 * dt)); } p.z = damp(p.z, W.foot(p.x, p.y), 14, dt);
  }
  mate(p, dt) {
    const m = p.mate; if (!m || m.gone) { p.role = 'leave'; p.leaveT = 0; return; } if (m.role !== 'walk') { const s = p.side; p.lag = false; let x = m.x - Math.sin(m.h) * s * .6 - Math.cos(m.h) * .15, y = m.y + Math.cos(m.h) * s * .6 - Math.sin(m.h) * .15; if (!(m.cross && m.cross.on) && this.W.road(x, y)) { x = m.x - Math.cos(m.h) * .8; y = m.y - Math.sin(m.h) * .8; if (this.W.road(x, y) || this.W.water(x, y)) { x = p.x; y = p.y; } } this.goTo(p, x, y, 1.4, dt, .25); if (!p.sp) p.h = damp(p.h, p.h + wrapAngle(m.h - p.h), 4, dt); return; }
    p.tick = (p.tick || 0) - dt; if (p.tick <= 0) { p.tick = .3; const t = s => { for (const d of [0, .7]) { const x = m.x + Math.cos(m.h) * d - Math.sin(m.h) * s * .8, y = m.y + Math.sin(m.h) * d + Math.cos(m.h) * s * .8; if (this.hard(x, y)) return false; } return !this.folk(m, m.x + Math.cos(m.h) * .6 - Math.sin(m.h) * s * .62, m.y + Math.sin(m.h) * .6 + Math.cos(m.h) * s * .62, .5); }; const c = p.f.v.name === 'kid'; p.file = t(p.side) ? 0 : t(-p.side) && !c ? (p.side *= -1, 0) : 1; p.look = this.W.R() < .3 ? { x: .5, z: -p.side } : null; }
    const s = p.side * (p.file ? .12 : .60), bk = p.file ? m.third === p ? -1.75 : -.95 : m.third === p ? -.18 : .02, x = m.x + Math.cos(m.h) * bk - Math.sin(m.h) * s, y = m.y + Math.sin(m.h) * bk + Math.cos(m.h) * s, d = hyp(x - p.x, y - p.y), a = (x - p.x) * Math.cos(m.h) + (y - p.y) * Math.sin(m.h); p.lag = a > .9; const w = m.sp ?? m.v, v = clamp(w + a * 1.3, 0, w + .9), k = Math.min(1, dt * 2.2); { const ex = Math.cos(m.h) * v * dt + (x - p.x - Math.cos(m.h) * a) * k, ey = Math.sin(m.h) * v * dt + (y - p.y - Math.sin(m.h) * a) * k, e = hyp(ex, ey), l = (w * 1.2 + .5) * dt, g = e > l ? l / e : 1; p.x += ex * g; p.y += ey * g; } if (d > 6) { p.x = x; p.y = y; } if (this.W.road(p.x, p.y) && !this.W.road(m.x, m.y)) { p.file = 1; p.tick = 1.2; p.x += (m.x - p.x) * Math.min(1, dt * 5); p.y += (m.y - p.y) * Math.min(1, dt * 5); }      // the kerb came closer: fall in behind
    p.v = p.sp = v; p.h = wrapAngle(p.h + wrapAngle(m.h - p.h) * Math.min(1, dt * 6)); p.z = damp(p.z, this.W.foot(p.x, p.y), 14, dt);
  }
  /* ---- crossings */
  maybeCross(p) {
    const W = this.W, net = W.ctx.mods.net; p.xcool = .9; if (!net || !net.crossings) return; if (!this.cross) { this.cross = new Map(); for (const c of net.crossings) { const X = -Math.sin(c.h) * c.len / 2, Y = Math.cos(c.h) * c.len / 2; for (const s of [1, -1]) { const k = key(Math.floor((c.x + X * s) / 8) + 9000 & 4095, Math.floor((c.y + Y * s) / 8) + 9000 & 4095); (this.cross.get(k) || this.cross.set(k, []).get(k)).push([c, s, c.x + X * s, c.y + Y * s]); } } }
    const a = Math.floor(p.x / 8) + 9000, b = Math.floor(p.y / 8) + 9000; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [c, s, x, y] of this.cross.get(key(a + i & 4095, b + j & 4095)) || []) if (hyp(x - p.x, y - p.y) < 3) {
      const isle = p.L && this.isle(p.L); if (isle && p.over === c) continue; p.xcool = 14; const L = p.L ? p.L.busy : 60; if (!isle && W.R() > (c.busy ? .3 : CROSS * clamp(60 / Math.max(L, 1), .5, 2.5))) return;      /* the busier the footway, the fewer of them: as many a minute as before */ const f = (W.R() - .5) * (c.width - .9), ux = -Math.sin(c.h) * s, uy = Math.cos(c.h) * s, ox = Math.cos(c.h) * f, oy = Math.sin(c.h) * f; const edge = (k, o) => { for (let d = o; d < o + 3; d += .5) { const X = c.x + k * ux * (c.len / 2 + d) + ox, Y = c.y + k * uy * (c.len / 2 + d) + oy; if (!W.road(X, Y)) return [X, Y]; } return null; }, A = edge(1, .95); let B = edge(-1, 1.1), w = c; if (!A) return;   // both ends off the carriageway, or not at all
      if (!B || !this.nearest(B[0], B[1], 3.2)) { const o = this.half(c, s); if (o) { w = o.w; B = [o.x, o.y]; } else if (!B || !this.nearest(B[0], B[1], 6)) return; }
      p.role = 'cross'; p.cross = { c: w, ax: A[0], ay: A[1], bx: B[0], by: B[1], on: false, t: 0, at: false }; return;
    }
  }
  /* one half of a way over whose middle has no footway to stand on: the half beyond it, both as one, and where it comes ashore */
  half(c, s) {
    const m = c.halves || (c.halves = {}); if (m[s] !== undefined) return m[s]; const W = this.W, X = c.x + Math.sin(c.h) * s * c.len / 2, Y = c.y - Math.cos(c.h) * s * c.len / 2; let best = null, d0 = 6;
    for (const o of W.ctx.mods.net.crossings) if (o !== c && o.kind === c.kind && o.signal === c.signal && Math.abs(Math.sin(o.h - c.h)) < .35) for (const k of [1, -1]) { const ex = -Math.sin(o.h) * k, ey = Math.cos(o.h) * k, d = hyp(o.x - ex * o.len / 2 - X, o.y - ey * o.len / 2 - Y); if (d < d0 && ex * Math.sin(c.h) * s - ey * Math.cos(c.h) * s > 0) for (let q = .95; q < 4; q += .5) { const x = o.x + ex * (o.len / 2 + q), y = o.y + ey * (o.len / 2 + q); if (!W.road(x, y) && this.nearest(x, y, 3.2)) { d0 = d; best = { o, x, y }; break; } } }
    if (!best) return null;                                              /* asked again: the street beyond may not be loaded yet */ const o = best.o, w = { x: (c.x + o.x) / 2, y: (c.y + o.y) / 2, h: c.h, width: Math.min(c.width, o.width), len: c.len + o.len + d0, kind: c.kind, signal: c.signal, state: () => c.state() === 'g' ? o.state() : c.state(), get busy() { return c.busy; }, set busy(v) { c.busy = o.busy = v; } }; return m[s] = { w, x: best.x, y: best.y };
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
  /* the way over when the bus stands across it: round its nose, or its tail if that is nearer. [x, y] of the next corner, or null when nothing is in the way */
  round(p, X, b) {
    if (Math.abs(b.v) > 1) return null; const C = Math.cos(b.h), S = Math.sin(b.h), at = (x, y) => [(x - b.x) * C + (y - b.y) * S, -(x - b.x) * S + (y - b.y) * C], [u, w] = at(p.x, p.y), [U, V] = at(X.bx, X.by); if (Math.abs(u) > 12 || Math.abs(w) > 6) return null;
    let hit = false; for (let i = 1; i < 24 && !hit; i++) { const a = u + (U - u) * i / 24, c = w + (V - w) * i / 24; hit = Math.abs(a) < 5.8 && Math.abs(c) < 1.6; } if (!hit) return null;
    const k = u > -1 ? 6.2 : -6.2, side = w >= 0 ? 1 : -1, o = Math.abs(u) < 5.9 ? side * Math.max(1.9, Math.min(Math.abs(w), 2.4)) : -side * 2, F = side * V < 0 || Math.abs(u) < 5.9 ? o : side * 2; return [b.x + C * k - S * F, b.y + S * k + C * F];
  }
  crossing(p, dt, b) {
    const X = p.cross, c = X.c; X.t += dt; c.busy = true; this.busy.add(c);
    if (!X.on) {
      if (!X.at) { X.at = this.goTo(p, X.ax, X.ay, p.pace, dt, .12) || X.t > 5; return; } p.sp = p.v = 0; const h = Math.atan2(X.by - X.ay, X.bx - X.ax); p.h = wrapAngle(p.h + clamp(wrapAngle(h - p.h), -4 * dt, 4 * dt)); p.look = { x: .35, z: Math.sin(X.t * .9) };
      const st = c.kind === 'signal' && c.state ? c.state() : 'g'; X.hold = (X.hold || 0) + dt; if (X.hold > .7 && (c.kind === 'signal' ? st === 'g' : true) && this.clear(c, b, X)) { X.on = true; X.t = 0; p.look = null; } else if (X.t > (c.kind === 'signal' ? 130 : 60) || Math.abs(b.v) < .15 && !this.gives(X, b) && (X.shut = (X.shut || 0) + dt) > 5) { p.role = 'walk'; p.look = null; p.xcool = 20; this.adopt(p); } return;
    }
    if (this.yields(p, X, b)) { X.t -= dt; X.wait = true; p.sp = p.v = 0; const a = wrapAngle(Math.atan2(b.y - p.y, b.x - p.x) - p.h); p.look = { x: Math.cos(a), z: -Math.sin(a) }; return; } if (X.wait) { X.wait = false; p.look = null; } const R = this.round(p, X, b); if (R) { this.goTo(p, R[0], R[1], Math.max(1.15, p.pace), dt, .02); return; }
    const st = c.kind === 'signal' && c.state ? c.state() : 'g'; if (this.goTo(p, X.bx, X.by, Math.max(1.15, p.pace) * (st !== 'g' ? 1.35 : 1.05), dt, .15) || X.t > Math.max(25, c.len / .8)) { p.cross = null; p.over = c; this.adopt(p); p.xcool = 25; }
  }
}

/* Moving traffic with no rendering in it, so tools/cars_simcheck.mjs can run it headless.
   Every vehicle follows a chain of net lanes with both axles on the line.
   Ahead of it lies a corridor. Whatever stands in the corridor (vehicles, the bus, people, scripted blockers) is followed with the Intelligent Driver Model.
   At junctions a vehicle must hold a claim on its turn lane before it crosses the line. */
import { sat } from './traffic_phys.js';
import { clamp, wrapAngle, rng, hash2, damp, hyp } from '../core/geo.js';

export const KINDS = {                                                 // share on the road, wheelbase, power, name in cars.bin
  supermini: [15], hatch: [19], suvs: [15], suvl: [9], estate: [7], saloon: [8], evx: [9], taxi: [3.5], van: [6.5], delivery: [3], tipper: [1.4], lorry: [.9], moped: [2.6, 2], cyclist: [3.2, 1], cyclist2: [1.9, 1], bus: [.9],
};
const MPH = .44704, G = 24, V2 = { x: 0, y: 0, h: 0, s: 0 };
const key = (x, y) => Math.floor(x / G) * 4096 + Math.floor(y / G);

export class Hash {
  constructor() { this.m = new Map(); this.used = []; }
  add(o) { const k = key(o.x, o.y); let a = this.m.get(k); if (a) { if (!a.length) this.used.push(a); a.push(o); } else { this.m.set(k, a = [o]); this.used.push(a); } }
  del(o, k = key(o.x, o.y)) { const a = this.m.get(k), i = a ? a.indexOf(o) : -1; if (i >= 0) a.splice(i, 1); }
  clear() { for (const a of this.used) a.length = 0; this.used.length = 0; if (this.m.size > 3000) this.m.clear(); }
  near(x, y, r, out = []) { const a = Math.floor((x - r) / G), b = Math.floor((x + r) / G), c = Math.floor((y - r) / G), d = Math.floor((y + r) / G); for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) { const l = this.m.get(i * 4096 + j); if (l) for (const o of l) { const R = r + o.len / 2; if ((o.x - x) ** 2 + (o.y - y) ** 2 < R * R) out.push(o); } } return out; }
}
/* gap between two oriented rectangles is overkill for driving; is there overlap? (separating axis) */
export function overlap(a, b, m = 0) {
  const dx = b.x - a.x, dy = b.y - a.y;
  for (const [p, q] of [[a, b], [b, a]]) {
    const c = Math.cos(p.h), s = Math.sin(p.h), C = Math.abs(Math.cos(q.h - p.h)), S = Math.abs(Math.sin(q.h - p.h));
    if (Math.abs(dx * c + dy * s) > p.len / 2 + (q.len * C + q.wid * S) / 2 + m || Math.abs(-dx * s + dy * c) > p.wid / 2 + (q.len * S + q.wid * C) / 2 + m) return false;
  } return true;
}
/* comfortable speed along a lane, from its bends */
function caps(l) {
  if (l._cap) return l._cap; const n = Math.max(1, Math.ceil(l.line.length / 5)), c = new Float32Array(n + 1), L = l.line, lim = l.limit * MPH;
  for (let i = 0; i <= n; i++) {
    const s = Math.min(L.length, i * 5), w = 4, a = Math.max(0, s - w), b = Math.min(L.length, s + w); if (b - a < 1) { c[i] = lim; continue; }
    const k = Math.abs(wrapAngle(L.smoothHeading(b, 1.2) - L.smoothHeading(a, 1.2))) / (b - a); c[i] = Math.min(lim, Math.max(2.6, Math.sqrt(2.1 / Math.max(k, 1e-4))));
  }
  l._len = L.length; return l._cap = c;
}

/* side roads with cars parked down them leave one running lane for both directions: whoever is in there first has it */
function narrow(l, net) {
  if (l._opp !== undefined) return l._opp; l._opp = null; if (l.kind !== 'road' || l.oneway || l.line.length < 8) return null; const o1 = {}, L = l.line; let b = 2.3;
  for (const u of [.25, .5, .75]) { const p = L.at(L.length * u, o1), h = L.smoothHeading(L.length * u, 3); for (const o of net.lanesNear(p.x, p.y, 4)) { if (o === l || o.kind !== 'road') continue; const q = o.line.nearest(p.x, p.y), d = hyp(q.x - p.x, q.y - p.y); if (d < b && Math.cos(o.line.smoothHeading(q.s, 3) - h) < -.8) { b = d; l._opp = o; } } }
  return l._opp;
}

/* turn lanes whose swept paths come too close, wider than the crossing test in the net */
function conf(t, net) {
  if (t._cf) return t._cf; const out = new Set(t.conflicts), L = t.line, m = L.at(L.length / 2, {}), P = []; for (let s = 0; s <= L.length; s += 1.2) { const p = L.at(s, {}); P.push(p.x, p.y); }
  for (const o of net.lanesNear(m.x, m.y, L.length / 2 + 6)) { if (o.kind !== 'turn' || o === t || o.from === t.from || out.has(o.id)) continue; let hit = false; for (let s = 0; s <= o.line.length && !hit; s += 1.2) { const p = o.line.at(s, {}); for (let i = 0; i < P.length; i += 2) if ((P[i] - p.x) ** 2 + (P[i + 1] - p.y) ** 2 < 3.4) { hit = true; break; } } if (hit) out.add(o.id); }
  return t._cf = [...out];
}

/* does a parked car leave the lanes beside it passable? Moves it up to 25 cm towards its kerb if that is all it takes. */
export function clearOfLanes(net, o, want = 1.12) {
  for (let pass = 0; pass < 2; pass++) {
    const c = Math.cos(o.h), s = Math.sin(o.h); let worst = 9, wx = 0, wy = 0;
    for (const l of net.lanesNear(o.x, o.y, o.len / 2 + 2)) for (const a of [-1, 0, 1]) for (const b of [-1, 1]) { const x = o.x + c * a * o.len / 2 - s * b * o.wid / 2, y = o.y + s * a * o.len / 2 + c * b * o.wid / 2, q = l.line.nearest(x, y); if (!(q.s > .05 && q.s < l.line.length - .05)) continue; const d = Math.abs(q.off); if (d < worst) { worst = d; const p = l.line.at(q.s, {}), e = l.line.nearest(o.x, o.y).off < 0 ? -1 : 1; wx = -Math.sin(p.h) * e; wy = Math.cos(p.h) * e; } }
    if (worst >= want) return true; if (pass || worst < want - .25) return worst >= .86; o.x += wx * (want - worst); o.y += wy * (want - worst);
  }
  return true;
}
/* the bus's body when the middle of its wheelbase is at s on its drive line */
export function busPose(D, s, off, b, o) {
  const f = D.at(Math.min(D.length, s + 2.9), V3), fx = f.x, fy = f.y, g = D.at(Math.max(0, s - 2.9), V3), h = Math.atan2(fy - g.y, fx - g.x), mid = b.mid || 0, c = Math.cos(h), q = Math.sin(h);
  o.x = (fx + g.x) / 2 + c * mid - q * off; o.y = (fy + g.y) / 2 + q * mid + c * off; o.h = h; o.len = b.len; o.wid = b.wid; o.s = s; return o;
}
const V3 = {}, V4 = {}, V5 = {}, SA = {}, SB = {}, PR = {}, OLD = {};
const inRect = (r, x, y, m) => { const dx = x - r.x, dy = y - r.y, c = r.c, s = r.q; return Math.abs(dx * c + dy * s) < r.len / 2 + m && Math.abs(-dx * s + dy * c) < r.wid / 2 + m; };

export class Sim {
  /* env: {net, bus() -> obstacle|null, busAhead() -> [{x,y,t}...], people(x,y,r) -> [], blocks: Set of static obstacles, emit(name, data)} dims: name -> {len, wid, wb, front} */
  constructor(env, dims, seed = 7) { this.env = env; this.net = env.net; this.dims = dims; this.v = []; this.hash = new Hash(); this.R = rng(seed); this.time = 0; this.claims = new Map(); this.begs = new Map(); this.byLane = new Map(); this.nid = 1; this.tick = 0; this.stats = { spawned: 0, resolved: 0, red: 0, reversed: 0, ghosted: 0 }; this.names = Object.keys(KINDS).filter(k => dims[k]); this.sum = this.names.reduce((a, k) => a + KINDS[k][0], 0); }
  pick(hour = 12, cls = 3) { for (let t = 0; t < 6; t++) { let r = this.R() * this.sum, k; for (k of this.names) if ((r -= KINDS[k][0]) <= 0) break; if (k === 'bus' && cls > 3) continue; if ((hour < 6.5 || hour > 21) && /tipper|lorry|cyclist2/.test(k)) continue; if (hour > 19 && k === 'tipper') continue; return k; } return 'hatch'; }
  nextLane(l, v) {                                                     // weighted choice at the end of a lane
    const N = this.net.lanes, opt = []; let sum = 0;
    for (const id of l.next) { const n = N.get(id); if (!n) continue; if (l.kind === 'road' && !(n.to === undefined || N.get(n.to))) continue; const to = n.to !== undefined ? N.get(n.to) : n; let w = 1;
      if (n.turn === 's') w = 5; else if (n.turn === 'u') w = .0001; else if (n.turn === 'r') w = 1.1; if (to) { if (to.route) w *= 2.2; if (to.name && to.name === l.name) w *= 2; if (v && v.big && !to.route) w *= .02; const op = narrow(to, this.net); if (op) { w *= .5; if (this.held1(op)) w *= .02; } if (!to.next.length) w *= .02; if (n.turn && n.from === n.to) w = 1e-6; if (!l.ring && l._len < 25 && to._len < 25 && this.fromRing(l) && this.toRing(to)) w = 1e-6; } opt.push([n, w]); sum += w; }
    if (!sum) return null;
    if (l.ring && opt.length > 1) { const on = o => { const t = N.get(o[0].to); return !!t && t.ring; }, C = opt.filter(on), E = opt.filter(o => !on(o)); if (C.length && E.length) { let n = 0; if (v) { const P = [...(v.hist || [])].reverse().concat(v.lane, v.path), i = P.lastIndexOf(l); for (let k = i < 0 ? P.length - 1 : i; k >= 0 && (P[k].ring || P[k].kind === 'turn'); k--) if (P[k].ring) n++; }      // drivers leave a roundabout after an exit or two
      const lit = l.signals && l.signals.length || l.name === 'Manor Circus', p = lit ? (n < 2 ? .75 : n < 4 ? .9 : .99) : n < 2 ? .4 : n < 4 ? .65 : .97, a = E.reduce((q, o) => q + o[1], 0), b = C.reduce((q, o) => q + o[1], 0); for (const o of E) o[1] *= p / a; for (const o of C) o[1] *= (1 - p) / b; sum = 1; } }
    let r = this.R() * sum; for (const [n, w] of opt) if ((r -= w) <= 0) return n; return opt[opt.length - 1][0];
  }
  after(o, v, c) { const i = o.path.indexOf(v.lane), j = o.path.indexOf(typeof c === 'object' ? c : this.net.lanes.get(c)); return o.lane !== v.lane && i >= 0 && j > i; }      // o has to come through v's lane first, so what it claims beyond that does not hold v up
  fromRing(l) { return (l.prev || (l.from !== undefined && this.net.lanes.get(l.from)?.ring ? [l.id] : _none)).some(id => { const t = this.net.lanes.get(id), f = t && this.net.lanes.get(t.from); return !!f && f.ring; }); }
  toRing(l) { return l.next.length > 0 && l.next.every(id => { const t = this.net.lanes.get(id), f = t && this.net.lanes.get(t.to); return !!f && f.ring; }); }
  loop(l) {                                                            // the roundabout that lane l belongs to: its lanes, and how many vehicles may be on it so that one gap always stays open
    if (l._loop && l._loop.t > this.time - 6) return l._loop; const N = this.net.lanes, set = new Set([l]), q = [l]; let slots = 0;
    while (q.length && set.size < 200) { const a = q.pop(); if (a._len === undefined) caps(a); for (const id of [...a.next, ...(a.prev || (a.from !== undefined ? [a.from] : _none))]) { const n = N.get(id); if (!n || set.has(n)) continue; if (n.kind === 'turn') { const f = N.get(n.from), to = N.get(n.to); if (!f || !to || !f.ring || !to.ring) continue; } else if (!n.ring) continue; set.add(n); q.push(n); } }
    let round = 0; for (const a of set) { if (a._len === undefined) caps(a); round += a._len; if (a.ring) slots += Math.max(1, Math.floor(a._len / 7.5)); } const o = { t: this.time, set, litCap: Math.max(2, Math.floor(round / 7.5 * .65)), cap: Math.max(1, Math.min(slots - 1, Math.floor(slots * .8))) }; for (const a of set) a._loop = o; return o;
  }
  mayEnter(v, t, full) {                                                     // onto a roundabout only while it keeps a gap, and only when the way out has room
    const to = this.net.lanes.get(t.to), from = this.net.lanes.get(t.from); if (!to || !to.ring || !from || from.ring) return true; const L = this.loop(to), lit = t.yield === 'signal', asks = lit ? _noMap : this.asks ||= new Map(), mine = asks.get(v); if (lit); else if (mine) mine.t = this.time; else asks.set(v, { t: this.time, on: this.time, arm: from.id }); for (const [o, q] of asks) { if (this.time - q.t > 1) { asks.delete(o); continue; } if (o !== v && q.arm !== from.id && L.set.has(o.path[0] && this.net.lanes.get(o.path[0].to)) && this.time - q.on > (mine ? this.time - mine.on : 0) + 8) { v.blk = o; return false; } } const seen = new Set(), size = o => o.len > 8 ? 2 : o.two ? .5 : 1; let n = 0;
    for (const a of L.set) { for (const o of this.byLane.get(a) || _none) if (o !== v) seen.add(o); for (const o of this.claims.get(a.id) || _none) if (o !== v) seen.add(o); if (a.ring) for (const id of a.prev) for (const o of this.claims.get(id) || _none) if (o !== v) seen.add(o); }
    for (const o of seen) n += size(o); if (n && n + size(v) > (lit ? L.litCap : L.cap)) { v.blk = seen.values().next().value; return false; } if (full) return true;
    for (let j = v.path.indexOf(t) + 1; j < 24; j++) { let r = v.path[j]; if (!r) { r = this.nextLane(v.path[j - 1], v); if (!r) break; caps(r); v.path.push(r); } if (L.set.has(r) || r.kind === 'turn') continue; for (const o of this.byLane.get(r) || _none) if (o !== v && o.v < 1.6 && o.s - o.len / 2 < v.len + 2.5) { v.blk = o; return false; } break; }
    return true;
  }
  held1(op, v) { if (!op) return false; if (this.byLane) for (const o of this.byLane.get(op) || _none) if (o !== v) return true; for (const id of op.prev || _none) { const c = this.claims.get(id); if (c && c.size) return true; } return false; }
  spawn(kind, lane, s, o = {}) {
    const d = this.dims[kind]; if (!d) return null; const op = narrow(lane, this.net); if (op && (this.held1(op) || this.v.some(q => q.lane === op))) return null; if (!o.scripted && this.v.length > 12) { let n = 0; for (const q of this.byLane?.get(lane) || _none) if (q.still > 10) n++; for (const id of lane.next || _none) { const t = this.net.lanes.get(id), to = t && this.net.lanes.get(t.to); if (to) for (const q of this.byLane?.get(to) || _none) if (q.still > 10) n++; } if (n > 3) return null; } const p = lane.line.at(s), h = lane.line.smoothHeading(s, 3), q = this.R;
    const v = { id: 'v' + this.nid, nid: this.nid++, kind, x: p.x, y: p.y, h, len: d.len, wid: d.wid, wb: d.wb, R: d.R || .33, two: KINDS[kind] && KINDS[kind][1] || 0, big: d.len > 5.5, v: 0, a: 0, parked: false, lane, s, path: [], hist: [], lat: 0, latT: 0, ind: 0, brake: false, steer: 0, roll: q() * 6, t: 0, still: 0, wait: 0, claim: null, shift: null, pf: .90 + q() * .16, polite: q() < .62, T: .9 + q() * .7, acc: d.len > 5.5 ? 1.1 : 1.5 + q() * .6, honk: 0, why: '', owe: 0, lazy: 0, tk: null, tt: 0, sq: null, rev: 0, revs: 0, hi: 2, lo: -9, latR: undefined, lead: null, gap: 1e9, look: 0, reason: '', stuck: 0, phys: null, shunted: 0, turnIn: 0, yielding: 0, inWay: 0, gr: 0, hug: 0, stops: 0, mass: 0, hit: null, push: null, dent: null, by: null, deep: 0, ghost: null, gt: 0, ex: '', rep: null, go: null, ran: null, prevLane: null, gone: false, dead: false, hold: false, hz: false, shove: false, beside: false, honked: false, top: 0, bias: 0, z: 0, zf: 0, zr: 0, pitch: 0, lean: 0, gpu: -1, lod: -1, ...o };
    if (v.two === 1) { v.acc = 1; v.top = 4.2 + q() * 2.6; } v.bias = v.two ? Math.max(0, lane.width / 2 - (v.two === 1 ? .75 : 1.2)) : (q() - .5) * .3; v.lat = v.latT = v.bias;
    v.x += -Math.sin(h) * v.lat; v.y += Math.cos(h) * v.lat; v.v = o.v ?? lane.limit * MPH * .7; this.v.push(v); this.hash.add(v); this.extend(v); this.stats.spawned++; return v;
  }
  remove(v) { this.drop(v); const i = this.v.indexOf(v); if (i >= 0) this.v.splice(i, 1); v.dead = true; if (this.onRemove) this.onRemove(v); }
  extend(v) { let L = v.lane._len ?? (caps(v.lane), v.lane._len), d = L - v.s; let l = v.lane; for (const p of v.path) { caps(p); d += p._len; l = p; } while (d < 90 && v.path.length < 9) { const n = this.nextLane(l, v); if (!n) break; caps(n); v.path.push(n); d += n._len; l = n; } }
  drop(v) { if (v.claim) { for (const c of v.claim) { const s = this.claims.get(c.id); if (s) { s.delete(v); if (!s.size) this.claims.delete(c.id); } } v.claim = null; } }

  lapse(v) { for (let i = v.claim.length - 1; i >= 0; i--) { const c = v.claim[i]; if (c === v.lane || c === v.prevLane && v.s < v.len / 2 + .5) continue; v.claim.splice(i, 1); const s = this.claims.get(c.id); if (s) { s.delete(v); if (!s.size) this.claims.delete(c.id); } v.noClaim = this.time + 1.5; } }      // a claim lapses while its holder is not moving
  /* may v enter turn lane t now? eta: seconds until it gets there */
  free(v, t, eta, dist) {
    const N = this.net.lanes, mine = v.claim; let run = 0;
    const begs = v.wait > 9;
    for (const id of conf(t, this.net)) {
      const c = N.get(id); if (!c) continue; const cl = this.claims.get(id);
      if (cl) for (const o of cl) if (o !== v && !(o.lead === v && o.still > 5) && !(mine && mine.includes(c)) && !this.after(o, v, c)) { v.why = 'claim'; v.blk = o; return false; }
      if (t.yield === 'signal' && c.yield === 'signal' && c.signal && t.signal && c.signal.id === t.signal.id && (c.signal.group !== t.signal.group)) continue;
      const pr = c.prio - t.prio, ring = t.yield === 'ring', far = dist > (c.yield === 'oncoming' && c.signal ? 1.5 + v.v * v.v / 5 : 7); if (pr < 0 || pr === 0 && !(t.turn === 'r' && c.turn !== 'r') && !ring) { if (!(this.begs.get(id) && far && v.polite)) continue; }
      if (pr <= 0 && !ring && this.begs.get(id) && far && v.polite && v.wait < 4) { v.why = 'courtesy'; return false; }
      const from = N.get(c.from); if (!from) continue; const need = (3.2 + t._len / 5 + v.len / 6) * (begs ? .62 : 1);
      for (const o of this.byLane.get(from) || []) { if (o === v || o.lane === v.lane || o.path[0] !== c || o.why === 'courtesy' && o.v < .6) continue; const d = from._len - o.s - o.len / 2; if (o.still > 1.5 && d > 2.5 || o.still > 6) continue; if (d / Math.max(o.v, 2.5) < need) { v.why = 'gap'; v.blk = o; return false; } }
      for (const pid of from.prev || []) { const p = N.get(pid); if (!p || from._len > 45) continue; for (const o of this.byLane.get(p) || []) if (o !== v && o.path[1] === c && (from._len + p._len - o.s) / Math.max(o.v, 3) < need) { v.why = 'gap'; return false; } }
    }
    if (this.sweep.length) { const L = t.line, m = v.wid / 2 + .5, bus = this.bus; if ((bus.x - v.x) ** 2 + (bus.y - v.y) ** 2 < 6400) for (let s = 0; s <= t._len; s += 2) { const a = L.at(s, V2); for (const r of this.sweep) if ((a.x - r.x) ** 2 + (a.y - r.y) ** 2 < 60 && inRect(r, a.x, a.y, m)) { if (Math.cos(a.h - r.h) > .8 && Math.cos(v.h - r.h) > .8 && (v.x - bus.x) * Math.cos(bus.h) + (v.y - bus.y) * Math.sin(bus.h) > 0) continue; if (r.t > eta + (t._len + v.len) / 4 + 2) continue; v.why = 'bus'; return false; } } }
    return true;
  }
  setback(l, g) {                                                      // stop short where the bus route or turning traffic swings across the mouth of the road
    const D = this.env.route, c = g ? g : l; if (c._bk !== undefined && c._bkFor === D) return c._bk; c._bkFor = D; c._bs = null; let back = 0; const e = g ? g.s : l._len, E = l.line.at(Math.max(0, e), {}), long = Math.min(15, e - 1);
    if (D) { const n = D.nearest(E.x, E.y), b = this.env.busBox || { len: 10.9, wid: 2.55, mid: 0 }; if (Math.abs(n.off) < 16) { const P = []; for (let w = -26; w <= 26; w += 1.3) { const s = n.s + w; if (s < 4 || s > D.length - 4) continue; if (Math.abs(wrapAngle(D.smoothHeading(s + 5) - D.smoothHeading(s - 5))) < .16) continue; const o = busPose(D, s, 0, b, {}); o.wid += .7; o.len += .5; P.push(o); const lag = { ...o, h: busPose(D, s - 3.5, 0, b, {}).h }; P.push(lag); }
      // a neighbour of the bus's own lane must also stand clear of the tail swinging out; in its own lane only what comes across counts
      let own = true; if (P.length) { const u = Math.min(30, e - 3), q = l.line.at(e - u, {}), m = D.nearest(q.x, q.y, n.s - u, 14); own = Math.abs(m.off) < 1.7 || Math.abs(m.off) > 5.5 || Math.cos(l.line.smoothHeading(e - u) - D.smoothHeading(m.s)) < .9; }
      const most = Math.max(0, e - 6.5);
      if (P.length) for (let u = 0; u < Math.min(24, e - 3); u += 1) { const q = l.line.at(e - u, V4), me = { x: q.x, y: q.y, h: l.line.smoothHeading(e - u), len: 2, wid: 1.86 }; for (const r of P) if ((!own || Math.cos(me.h - r.h) < .8) && sat(me, r, SA).d > 0) { back = Math.max(back, Math.cos(me.h - r.h) < .8 ? u + 5.6 : Math.min(u + 5.6, most)); if (back > u + 5) break; } c._bs = n.s; } } }
    for (const t of this.net.lanesNear(E.x, E.y, 14)) { if (t.kind !== 'turn' || t.from === l.id) continue; for (let u = 0; u < Math.min(7, long); u += .75) { const q = l.line.at(e - u, {}), m = t.line.nearest(q.x, q.y); if (m.s > .3 && m.s < t.line.length - .3 && Math.abs(m.off) < 1.95) back = Math.max(back, u + .75); } }
    return c._bk = back;
  }
  /* The turns from path[k] on up to the first lane long enough to wait on. A junction is taken as a whole or not at all: nobody stops half way holding a piece of it. */
  through(v, k) {
    const T = [v.path[k]]; for (let j = k + 1; j < v.path.length && T.length < 12; j++) { const r = v.path[j]; if (j === v.path.length - 1 && j < 24) { const n = this.nextLane(r, v); if (n) { caps(n); v.path.push(n); } } if (r.kind === 'turn') { T.push(r); continue; } if (r.ring || r._len >= v.len + 4) break; if (r.signals && r.signals.some(g => this.net.signals[g.id].state(g.group) === 'r')) break; } return T;
  }
  /* what is a standing vehicle waiting for? null: nothing we can name */
  // where lanes meet at an angle each of two may count as ahead of the other: then the one that is followed and does not follow is in front
  other(v) { const o = this.waitsOn(v); return o && o !== this.bus && (o.lead === v && v.lead !== o || !(Math.cos(o.h - v.h) > .6 && (o.x - v.x) * Math.cos(v.h) + (o.y - v.y) * Math.sin(v.h) > 0)) ? o : null; }      // whom v may drive past regardless: never the one ahead of it in its own queue
  waitsOn(v) { if (v.byT > this.time - .5 && v.by && !v.by.dead) return v.by; return /^(claim|gap|exit|behind|courtesy)$/.test(v.reason) && v.blk || v.lead || null; }
  busWaits() {                                                         // the vehicle that keeps the bus standing, if one does
    if (this._bw !== undefined) return this._bw; const b = this.bus; this._bw = null; if (!b || b.atStop || !((b.idle || 0) > 3) || (this.env.busStop && b.s !== undefined && this.env.busStop(b.s) < 4)) return null;
    let best = 16; const c = Math.cos(b.h), s = Math.sin(b.h), D = b.s !== undefined && this.env.route; for (const o of this.hash.near(b.x + c * 9, b.y + s * 9, 12, [])) {
      if (D) { const q = D.nearest(o.x, o.y, b.s + 9, 14), a = Math.abs(Math.cos(o.h - D.smoothHeading(q.s))), g = q.s - b.s - b.len / 2 - (a * o.len + (1 - a) * o.wid) / 2; if (q.s > b.s + 3 && Math.abs(q.off) < 1.5 + (a * o.wid + Math.sqrt(1 - a * a) * o.len) / 2 && g < best) { best = g; this._bw = o; } continue; }
      const f = (o.x - b.x) * c + (o.y - b.y) * s, l = Math.abs(-(o.x - b.x) * s + (o.y - b.y) * c), a = Math.abs(Math.cos(o.h - b.h)), g = f - b.len / 2 - (a * o.len + (1 - a) * o.wid) / 2; if (f > 3 && l < 1.6 + (a * o.wid + (1 - a) * o.len) / 2 && g < best) { best = g; this._bw = o; } } return this._bw;
  }
  rootOf(v) {
    const seen = [], b = this.bus; let q = v; while (q && (q.lane || q === b) && !seen.includes(q)) { seen.push(q); if (q === b) { q = this.busWaits(); if (!q) return { end: b, ring: null, seen: seen.filter(o => o !== b) }; continue; }
      if (q.v > .25 || q.rev || q.phys || q.hold || /^(red|zebra)$/.test(q.reason)) return { end: q, ring: null, seen: seen.filter(o => o !== b) }; q = /^(forbus|bus|yield)$/.test(q.reason) ? b : this.waitsOn(q); }
    return { end: q, bus: !!q && seen.indexOf(b) >= seen.indexOf(q), ring: q && (q.lane || q === b) ? seen.slice(seen.indexOf(q)).filter(o => o !== b) : null, seen: seen.filter(o => o !== b) };
  }
  knots() { const out = [], done = new Set(); for (const v of this.v) { if (v.still < 5 || done.has(v)) continue; const r = this.rootOf(v); for (const q of r.seen) done.add(q); if (r.ring && r.ring.length) out.push({ ring: r.ring, t: Math.min(r.bus ? this.bus.idle : 1e9, ...r.ring.map(q => q.jam || 0)) }); else if (!r.end && r.seen.length) out.push({ ring: [r.seen[r.seen.length - 1]], t: r.seen[r.seen.length - 1].jam || 0, open: true }); } return out; }
  waveOn() {                                                           // the bus and one vehicle each wait for the other: the bus stands, so the vehicle goes
    const b = this.bus, w = this.busWaits(); if (!w || !(b.idle > 9) || w.hold || w.phys || w.wave > this.time) return; const r = this.rootOf(w), e = r.end; if (e && e !== b && !(b.idle > 20 && /^(gap|claim|exit|courtesy|behind)$/.test(w.reason)) && (e !== w || /^(red|zebra)$/.test(w.reason)) && !(e.rev && e.still < 1)) return;
    if (w.byBus > this.time - 1 && !(b.idle > 25)) { w.wave = w.squeeze = 0; w.revs = Math.min(w.revs || 0, 2); if (!w.rev) this.makeWay(w); if (w.rev || !(b.idle > 13)) return; }      // nose against the bus: back off, not forward
    const q = !r.ring || !r.ring.length || r.ring.includes(w) ? w : r.ring[0]; q.rev = 0; q.stay = q.noClaim = 0; q.wave = q.pass = q.squeeze = this.time + 7; if (b.idle > 24 && !q.ghost) { q.ghost = this.other(q); if (q.ghost === b) q.ghost = null; else if (q.ghost) this.stats.ghosted++; q.gt = 0; }
    if (b.idle > 45 && !q.scripted && this.env.hidden(q)) { this.stats.taken = (this.stats.taken || 0) + 1; this.stats.resolved++; if (this.env.take) this.env.take(q); else this.remove(q); }
  }
  untangle() { this._bw = undefined; if (this.bus) this.waveOn();                                                       // the safety net: rings of waiting vehicles, and ones waiting for nothing
    for (const k of this.knots()) {
      if (!k.open) this.stats.knotMax = Math.max(this.stats.knotMax || 0, k.t); if (k.t < 5.5) continue; const R = k.ring;
      if (k.t > 9) { const h = R.find(q => !q.scripted && this.env.hidden(q)); if (h) { h.gone = true; this.stats.resolved++; continue; } }
      const p = R.find(q => q.byBus > this.time - 1); if (p) { if (k.t > 7) p.squeeze = this.time + 4; continue; }      // corner to corner with the standing bus: may brush past it
      if (R.some(q => q.pass > this.time)) continue; const q = R.slice().sort((a, b) => (a.passed || 0) - (b.passed || 0) || (b.lane.kind === 'turn') - (a.lane.kind === 'turn') || b.still - a.still)[0]; q.stay = 0; q.pass = this.time + 3; q.passed = (q.passed || 0) + 1; q.noClaim = 0; if ((q.passed > 1 || k.t > 8.5) && !q.ghost) { q.ghost = this.other(q); if (q.ghost) this.stats.ghosted++; q.gt = 0; if (q.ghost && q.ghost.id === 'bus') q.ghost = null; }
    }
  }
  first(v, t, k) {                                                     // nobody between v and the line who has not got the junction yet
    for (let i = -1; i < k; i++) { const l = i < 0 ? v.lane : v.path[i], L = this.byLane.get(l); if (L) for (const o of L) if (o !== v && (i >= 0 || o.s > v.s) && (o.v < 1.5 || !(o.claim && o.claim.length)) && !(o.two === 1 && v.shift)) { v.why = 'behind'; v.blk = o; return false; } } return true;
  }
  exitClear(v, t) {                                                    // is there room beyond the junction?
    let need = v.len + 2.5, i = v.path.indexOf(t), l = v.path[i + 1]; if (!l) return true; const op = narrow(l, this.net); if (op && t.turn !== 'u' && v.sq !== op && this.held1(op, v)) { const w = this.byLane.get(op) || _none; if (v.wait > 5 && w.length && w.every(o => o.still > 5 && op._len - o.s < 40)) { v.sq = op; v.latT = v.bias + this.room(v, 1.15); return true; } if (v.wait > 3 && v.rep !== v.lane) { v.rep = v.lane; v.path.length = i; this.extend(v); } v.ex = 'narrow'; return false; } let d = 0;
    { let used = 0, slow = false; for (const o of this.byLane.get(l) || _none) if (o !== v) { used += o.len + 2.2; if (o.v < 3) { slow = true; v.blk = o; } } for (const p of l.prev || _none) for (const o of this.claims.get(p) || _none) if (o !== v && o.lane !== l && !this.after(o, v, p)) { used += o.len + 2.2; if (o.v < 1.6 || l._len < 25) { slow = true; v.blk = o; } } if (slow && used + need > l._len + 1) { v.ex = 'full'; return false; } }      // room already spoken for
    for (let k = i + 1; k < v.path.length && d < need; k++) { l = v.path[k]; for (const o of this.byLane.get(l) || []) if (o !== v && d + o.s - o.len / 2 < need && o.v < 1.6) { v.ex = o.id; v.blk = o; return false; } d += l._len; } 
    for (const o of this.near) if (o.id === 'bus' && o.v < .6 && l) { const q = v.path[i + 1].line.nearest(o.x, o.y); if (Math.abs(q.off) < 2 && q.s - o.len / 2 < need && q.s > 0) { v.ex = 'bus'; return false; } }
    return true;
  }
  /* everything the bus's body will cover in the next few seconds, as a row of rectangles with the time it gets there */
  plan() {
    this._due = undefined;
    const b = this.bus, D = this.env.route, out = this.sweep = []; if (!b || b.atStop && b.v < .3 || b.idle > 7 && b.v < .12 && !b.pullOut) return; const v0 = Math.max(0, b.v), go = Math.max(v0, 2.2), look = clamp(16 + v0 * 4.2, 20, 48);
    const add = (o, d) => { o.d = d; o.t = v0 > 2.2 ? v0 > 9 ? d / v0 : (Math.sqrt(v0 * v0 + 1.8 * d) - v0) / .9 : d < 1 ? 0 : d / (v0 * .5 + go * .5); o.c = Math.cos(o.h); o.q = Math.sin(o.h); o.len = b.len; o.wid = b.wid; out.push(o); };
    let on = false; if (D) { const n = D.nearest(b.rx ?? b.x, b.ry ?? b.y, b.s, 40); on = Math.abs(n.off) < 4.5 && Math.cos(D.smoothHeading(n.s) - b.h) > .75;
      if (on) { let end = look; for (const v of this.v) { if ((v.x - b.x) ** 2 + (v.y - b.y) ** 2 > 2500 || v.v > 1 || Math.cos(v.h - b.h) < .3) continue; const m = D.nearest(v.x, v.y, n.s + 20, 32); if (Math.abs(m.off - n.off) < 1.7 && m.s > n.s && Math.cos(v.h - D.smoothHeading(m.s)) > .7) end = Math.min(end, Math.max(0, m.s - v.len / 2 - n.s - b.len / 2)); } const g = this.env.busStop ? this.env.busStop(n.s) : 1e9; end = Math.min(end, Math.max(0, g)); const he = wrapAngle(b.h - busPose(D, n.s, 0, b, V5).h); for (let d = 0; d <= end; d += 1.6) { const o = busPose(D, n.s + d, n.off * Math.exp(-d / 12), b, {}), e = he * Math.exp(-d / 9), mid = b.mid || 0; o.x += (Math.cos(o.h + e) - Math.cos(o.h)) * mid; o.y += (Math.sin(o.h + e) - Math.sin(o.h)) * mid; o.h += e; add(o, d); } } }
    // and where the wheels are pointing right now, in case the driver has other ideas
    const k = Math.tan(b.lock || 0) / 5.8; if (!on || v0 > 1.5) { let x = b.x, y = b.y, h = b.h; const L = on ? v0 * 1.5 : Math.max(6, v0 * 3); for (let d = 0; d <= L; d += 1.2) { add({ x, y, h }, d); h += k * 1.2; x += Math.cos(h) * 1.2; y += Math.sin(h) * 1.2; } }
  }
  followed(v) { const b = this.bus; if (!b || !v.lane.route || (b.x - v.x) ** 2 + (b.y - v.y) ** 2 > 1200) return false; const q = v.lane.line.nearest(b.x, b.y); return Math.abs(q.off) < 1.6 && q.s > .5 && q.s < v.s - 5; }      // is the bus behind it in the same lane?
  busDue(s) {                                                          // is the bus about to come round that bend?
    const b = this.bus; if (!b || b.s === undefined || b.atStop && b.v < .3 || b.idle > 7 && b.v < .12 && !b.pullOut) return false; const d = s - b.s; if (d < -14 || d > 60) return false; const q = this._due ??= this.env.busStop ? this.env.busStop(b.s) : 1e9; return q > d - 14;
  }
  /* how far along its path may v go before it is in the bus's way? 1e9 = all clear */
  yieldTo(v, pts, n) {
    v.inWay = 0; const b = this.bus, sw = this.sweep; if (!b || !sw.length || v.wave > this.time) return 1e9; const bx = b.x - v.x, by = b.y - v.y; if (bx * bx + by * by > 4900) return 1e9;
    const c = Math.cos(v.h), s = Math.sin(v.h), nose = v.len / 2, bc = Math.cos(b.h), bs = Math.sin(b.h), fwd = -(bx * bc + by * bs), side = Math.abs(bx * bs - by * bc), same = Math.cos(v.h - b.h);
    if (same > .6 && fwd < -b.len / 2 + 1 && side < 6) return 1e9;                             // behind it: ordinary following
    if (same > -.3 && v.lane.kind === 'turn' && (b.idle || 0) > 1.5 && fwd > (b.len + v.len) / 2 - .6) return 1e9;      // already in the junction ahead of a standing bus: clear it
    if (this.followed(v)) return 1e9;                                    // drive on, however wide the bus swings
    let inNow = null; for (const r of sw) if ((r.x - v.x) ** 2 + (r.y - v.y) ** 2 < 90 && sat(v, r, SA).d > -.12) { inNow = r; v.deep = SA.d; break; }
    // (inWay 3: side by side in the next lane, so roll on and edge away)
    if (inNow) { const a = Math.cos(v.h - inNow.h); v.inWay = a < -.3 ? 2 : 1; const off = -(v.x - inNow.x) * inNow.q + (v.y - inNow.y) * inNow.c; if (a > .5) { if (same > .6 && side < 1.9 && fwd > (b.len + v.len) / 2 - .6 && b.v < 5) return 1e9; if (fwd > 1.5 && v.v > Math.max(.8, b.v - 1.5) && !(v.lead && v.lead !== b && v.gap < 4)) return 1e9; if (v.two === 1 && fwd > 0 || b.v < (Math.abs(off) < 1.25 ? 2 : .5) && fwd > (b.len + v.len) / 2 - .6) return 1e9; if (Math.abs(off) < 1.25 && (v.v > .3 || fwd > b.len / 2 + v.len / 2 + 4)) return 1e9; if (Math.abs(off) > 1.25 && v.deep < .06 && !v.shift && !v.tk) { this.sides(v); const r = off > 0 ? Math.min(.6, v.hi - v.bias) : Math.max(-.6, v.lo - v.bias); if (Math.abs(r) > .15 && r * off > 0) { v.inWay = 3; v.gr = 1; v.latT = v.bias + r; return 1e9; } } v.inWay = 0; return fwd > b.len / 2 + v.len / 2 + 14 && v.v > b.v ? 1e9 : 0; } if (a >= -.3) { const idle = b.v < .3 && (b.idle || 0) > 2.5, away = (v.x - inNow.x) * c + (v.y - inNow.y) * s > .5; if (idle || away || v.deep > .6 && v.v > .8 && inNow.t > 1 || v.deep > 1.4 && inNow.t > 2.5) return 1e9; v.inWay = 0; return 0; } }
    let q0 = -1, q1 = 0, tb = 1e9, along = 0; const m = v.wid / 2 + (v.two === 1 ? .55 : .38);
    for (let j = 0; j < n; j++) { const x = pts[3 * j], y = pts[3 * j + 1], q = pts[3 * j + 2]; let h = false; for (const r of sw) { if ((r.x - x) ** 2 + (r.y - y) ** 2 > 60 || !inRect(r, x, y, m)) continue; h = true; tb = Math.min(tb, r.t); if (q0 < 0) { const i = j < n - 1 ? j : j - 1; along = Math.cos(Math.atan2(pts[3 * i + 4] - pts[3 * i + 1], pts[3 * i + 3] - pts[3 * i]) - r.h); } break; } if (h) { if (q0 < 0) q0 = q; q1 = q; } else if (q0 >= 0) break; }
    if (q0 < 0) return 1e9; const D = q0 - nose, vv = Math.max(v.v, 1.2), tIn = Math.max(0, D) / vv, tOut = (Math.max(0, q1 + nose)) / Math.max(v.v + 1, 3);
    if (along > .5 ? tb > tIn + 3.2 && (v.v > b.v - 1 || tb > tIn + 6) : tb > tOut + (along < -.3 ? 2.6 : 2)) return 1e9;
    if (inNow && along < -.3) return Math.max(0, D); return D - (along < -.5 ? 3 : along > .5 ? .6 : 1.2);
  }
  update(dt, focus, hour = 12) {
    this.time += dt; const S = this; for (const a of this.byLane.values()) { a.length = 0; _spare.push(a); } this.byLane.clear(); this.hash.clear(); this.busPts = this.env.busAhead() || [];
    for (const v of this.v) { this.hash.add(v); let a = this.byLane.get(v.lane); if (!a) this.byLane.set(v.lane, a = _spare.pop() || []); a.push(v); }
    const bus = this.bus = this.env.bus(); this.people = this.env.people ? this.env.people(focus.x, focus.y, 90) : [];
    this.plan();
    for (const [k, t] of this.begs) if (t < this.time) this.begs.delete(k);
    for (let i = this.v.length - 1; i >= 0; i--) { const v = this.v[i]; if (v.phys) continue; if (v.hold) { this.held(v, dt); continue; }
      // decisions are taken a few times a second, movement every frame
      v.owe += dt; const dx = v.x - focus.x, dy = v.y - focus.y;
      const every = v.t < .2 ? 0 : dx * dx + dy * dy > 14400 ? .13 : .05;
      const n = every ? Math.max(1, Math.round(every / dt)) : 1;
      if ((this.tick + v.nid) % n && v.owe < .25) {
        this.move(v, v.v * dt, dt);
        continue;
      }
      const d = v.owe;
      v.owe = 0;
      v.lazy = Math.max(0, d - dt);
      this.drive(v, d, bus, hour);
    }
    this.tick++; if (this.tick % 15 === 0) this.untangle();
  }
  held(v, dt) { v.v = 0; v.a = 0; v.still += dt; v.brake = true; }

  drive(v, dt, bus) {
    v.t += dt; if (v.meet) this.meeting(v, dt);
    if (v.rev) { v.rev = Math.min(v.rev, Math.max(0, this.behind(v, 16))); v.v = damp(v.v, v.rev > 1 ? -1.3 : -.5, 2, dt); v.a = 0; v.brake = false; v.rev += v.v * dt; v.still = 0; if (v.rev <= 0) { v.rev = 0; v.v = 0; if (v.forBus) { v.forBus = false; v.stay = this.time + 14; } if (v.lead && v.lead.lane) { v.tk = null; v.lead.tk = null; } } this.move(v, v.v * (dt - v.lazy), dt - v.lazy); v.revT = v.v ? 0 : (v.revT || 0) + dt; if (v.revT > (v.meet ? 6 : 1.5)) { v.rev = v.revT = 0; v.forBus = false; } return; }      // cannot get back: give it up, or nobody would ever see it standing
    this.extend(v); const lane = v.lane, N = this.net.lanes; let A = v.acc, stop = 1e9, why = '';
    // ---- speed wanted: limit and bends ahead
    let lim = Math.min(lane.limit * MPH * v.pf, v.top || 99), vc = 99; { let d = -v.s, l = lane, k = 0; const see = 6 + v.v * v.v / 3; for (;;) { const c = l._cap || caps(l), i0 = Math.max(0, Math.floor(-d / 5)); for (let i = i0; i < c.length; i++) { const q = Math.max(0, d + i * 5); if (q > see) break; vc = Math.min(vc, Math.sqrt(c[i] * c[i] * 1.02 + 2 * 1.3 * q)); } d += l._len; if (d > see || k >= v.path.length) break; l = v.path[k++]; } }
    let want = Math.max(1.4, Math.min(lim, vc)); if (v.shift) want = Math.min(want, 7); if (v.tk) want = Math.min(want, 4.2); if (v.sq) { if (lane._opp === v.sq) want = Math.min(want, 2.6); else if (lane.kind === 'road' && v.path[1] && v.path[1]._opp !== v.sq) { v.sq = null; if (!v.shift && !v.tk) v.latT = v.bias; } } const f = v.v / want; _f[0] = A * (1 - f * f * f * f); if (f > 1) _f[0] = Math.max(_f[0], -1.6);
    let atRed = false; _f[1] = v.v; _f[2] = A; _f[3] = f; _f[4] = v.T;
    const nose = v.len / 2, brakeD = v.v * v.v / (2 * 2.4) + 3;
    // ---- lines ahead: signals, zebras, junction entry
    let d = -v.s, l = lane, k = -1; const look = Math.max(14, brakeD + 14); v.ind = v.hz ? 2 : 0; let claimAt = null;
    for (;;) {
      if (l.kind === 'road') {
        if (l.signals) for (const g of l.signals) { const D = d + g.s - this.setback(l, g) - nose; const Dr = d + g.s - nose; if (Dr < -.8 || D > look + 25) continue; const st = this.net.signals[g.id].state(g.group), T = D > -.5 ? D : Dr;
          if (st === 'g' && D > -.5 && D - T < .1 && g._bs != null && g._bk > 2 && this.busDue(g._bs) && !this.followed(v)) { follow(Math.max(0, D) + .3, 0, .5, .8); why = why || 'forbus'; continue; }
          const bk = g._bk || 0, L0 = bk > 2 && v.lead;                 // keep the bus's swing clear: cross the held-back line only when there is room to go right through
          if (st === 'g' && D > -.5 && L0 && L0.lane && L0.v < 2.5 && Math.cos(L0.h - v.h) > .3 && hyp(L0.x - v.x, L0.y - v.y) < Dr + v.len / 2 + L0.len + 4) { follow(Math.max(0, D) + .3, 0, .5, .8); why = why || 'forbus'; continue; }
          if (bk > 2 && D < -.5 && Dr > 0 && st !== 'g' && v.go !== g) { if (st === 'a' && Dr / Math.max(v.v, 2.5) < 2.6 && !(L0 && L0.v < 2)) v.go = g; else { follow(.2, 0, .5, .8); why = why || 'red'; continue; } }
          if (st === 'a' && Dr <= v.v * v.v / 6.5) v.go = g; else if (st === 'g' || v.go === g && st === 'r' && (Dr > v.v * v.v / 9 + .15 || v.v < 1.5 && Dr > -.35)) v.go = null; if (st === 'r' && Dr < 0 && Dr > -.7 && v.v > .6 && v.ran !== g) { v.ran = g; this.stats.red++; if (this.env.onRed) this.env.onRed(v, g, Dr); }
          if ((st === 'r' || st === 'a') && v.go !== g || st === 'ra') { if (Dr > -.35) { if (st === 'ra' && v.v >= .5) continue; follow(T + .3, 0, .5, .8); why = why || 'red'; atRed = true; } } }
        for (const c of l.crossings) { const X = this.net.crossings[c.id]; if (!X || X.kind !== 'zebra' && X.signal !== null) continue; const D = d + c.s - X.width / 2 - 1.2 - nose; if (X.busy && D > -.6 && D < look + 10 && (D > v.v * v.v / 7 || v.v < .5)) { follow(D + .4, 0, .6, .9); why = why || 'zebra'; } }
      } else if (!(v.claim && v.claim.includes(l)) && l !== lane) {
        const pl = k > 0 ? v.path[k - 1] : lane, D0 = d - nose - .3, sg = pl.kind === 'road' && pl.signals && pl.signals.length ? pl.signals[pl.signals.length - 1] : null, sb = pl.kind !== 'road' ? 0 : sg ? sg._bk > 2 && D0 - sg._bk > -.5 ? sg._bk : 0 : this.setback(pl), D = D0 - sb; if (D > look) break;
        if (l.turn === 'l' || l.turn === 'r') { if (!v.ind && D < 38) v.ind = l.turn === 'l' ? 1 : -1; }
        const eta = Math.max(0, D) / Math.max(v.v, 2); let ok = false;
        if (atRed && v.claim && v.still > .5 && v.claim.some(c => c !== lane && c !== v.prevLane)) { this.lapse(v); v.noClaim = 0; }
        // still out beside somebody at the line: let them go first, but whoever has its nose in front may not wait for ever, since the other will not start before it does
        const out = v.beside && v.lat < v.latT - 1 && !(v.pass > this.time); if (out && !atRed && !claimAt && D < 3 && v.v < .4) v.outT = (v.outT || 0) + dt; else if (!out || v.v > 1) v.outT = 0;
        const held = out && !(v.outT > 3 && this.noseAhead(v) || v.outT > 8); if (held && !atRed && !claimAt) v.why = 'beside';
        if (D < brakeD + 5 && !claimAt && !atRed && !held && this.first(v, l, k)) { if (v.why === 'beside') v.why = ''; this.near = bus ? [bus] : []; const T = this.through(v, k), pass = v.pass > this.time; let run = 0; v.blk = null; ok = pass || !(v.noClaim > this.time); if (ok && !pass) for (const t of T) { if (!(v.claim && v.claim.includes(t)) && !this.free(v, t, eta + run / 5, D + run)) { ok = false; break; } run += t._len; }
          if (ok && !pass && !(T.every(t => !conf(t, this.net).length) && !narrow(v.path[k + 1] || l, this.net)) && !(this.exitClear(v, T[T.length - 1]) && T.every(t => this.mayEnter(v, t)))) { v.why = 'exit'; ok = false; }
          if (ok && pass && !T.every(t => this.mayEnter(v, t, true))) { v.why = 'exit'; ok = false; }      // not even the safety net fills a roundabout
          if (!ok && !v.why) v.why = 'claim';
          if (ok) for (const t of T) { if (v.claim && v.claim.includes(t)) continue; (v.claim ||= []).push(t); let s = this.claims.get(t.id); if (!s) this.claims.set(t.id, s = new Set()); s.add(v); } }
        if (!ok && l.yield === 'ring' && D < 3 && k === 0 && pl === lane) { const q = (this.asks ||= new Map()).get(v); if (q) q.t = this.time; else this.asks.set(v, { t: this.time, on: this.time, arm: lane.id }); }
        if (!ok) { claimAt = l; if (D < look) { const slow = l.yield === 'give' || l.yield === 'ring'; follow(Math.max(D, 0) + .25, 0, .5, slow ? 1 : .7); if (D < brakeD + 3) why = why || v.why; } }
      }
      if (l !== lane && (l.turn === 'l' || l.turn === 'r') && d < 40 && !v.ind) v.ind = l.turn === 'l' ? 1 : -1;
      d += l._len; if (d > look + 25 || ++k >= v.path.length) break; l = v.path[k];
    }
    if (v.still > 4 && v.claim && v.claim.length && lane.kind === 'road' && v.prevLane && !v.claim.includes(v.prevLane)) this.drop(v);
    if (lane.kind === 'turn' && (lane.turn === 'l' || lane.turn === 'r') && !v.ind) v.ind = lane.turn === 'l' ? 1 : -1;
    // ---- waiting at a junction for ages: others notice
    if (claimAt && v.v < .4 && (v.why === 'gap' || v.why === 'claim' || v.why === 'bus' || v.why === 'exit')) { v.wait += dt; if (v.wait > 4 && claimAt.yield === 'oncoming' && claimAt.signal) this.begs.set(claimAt.id, this.time + 1.5);      // turning right at the lights with a queue behind: somebody oncoming lets it go
      if (v.wait > 14) for (const t of v.path.includes(claimAt) ? this.through(v, v.path.indexOf(claimAt)) : [claimAt]) for (const c of conf(t, this.net)) this.begs.set(c, this.time + 1.5); } else if (v.v > 1) v.wait = 0;
    // ---- whatever is in the corridor
    const R = Math.max(16, v.v * 3.4 + 16), objs = this.hash.near(v.x + Math.cos(v.h) * R * .5, v.y + Math.sin(v.h) * R * .5, R * .62 + 6, _near); let lead = null, leadGap = 1e9;
    if (bus) objs.push(bus); for (const b of this.env.blocks) if ((b.x - v.x) ** 2 + (b.y - v.y) ** 2 < (R + b.len) ** 2) objs.push(b); for (const b of this.people) if ((b.x - v.x) ** 2 + (b.y - v.y) ** 2 < R * R) objs.push(b);
    const pts = this.corridor(v, R), n = this.np;
    for (const o of objs) {
      if (o === v || o === v.ghost || v.sq && o.lane === v.sq) continue; if (o === bus && v.squeeze > this.time && bus.v < .3 && Math.cos(o.h - v.h) < .8) continue; if (o === bus && v.two && bus.idle > 3 && Math.cos(o.h - v.h) > .7 && (v.x - o.x) * Math.cos(o.h) + (v.y - o.y) * Math.sin(o.h) > -o.len / 4) continue;      // a bike beside a standing bus rides on past it
      const dx = o.x - v.x, dy = o.y - v.y, ca = Math.cos(v.h), sa = Math.sin(v.h); if (dx * ca + dy * sa < -o.len / 2 - .5 && o.len < 7) continue; if (o.lane === v.lane && v.lane && !v.shift && !o.shift && !o.rev && (o.s < v.s || o.s === v.s && o.nid > v.nid) && Math.abs(o.s - v.s) < 2.5 && Math.abs(o.lat - v.lat) < 1.2) continue;
      const cs = Math.cos(o.h), sn = Math.sin(o.h), m = Math.max(1, Math.round(o.len / Math.max(1.1, o.wid))), r = o.wid / 2, soft = o.person ? .35 : o === bus ? .28 : .16, W = v.wid / 2 + r + soft; let best = 1e9;
      const infl = o === bus && bus.pullOut && v.polite && !v.shift ? 1.5 : 0;
      for (let i = 0; i < m; i++) { const u = m === 1 ? 0 : (i / (m - 1) - .5) * (o.len - o.wid), cx = o.x + cs * u + sn * infl * .5, cy = o.y + sn * u - cs * infl * .5, WW = (W + infl * .5) ** 2; for (let j = 0; j < n; j++) { const q = pts[3 * j + 2]; if (q > best) break; const ex = pts[3 * j] - cx, ey = pts[3 * j + 1] - cy, e2 = ex * ex + ey * ey; if (e2 < WW) { const t = j < n - 1 ? j : j - 1, tx = (pts[3 * t + 3] - pts[3 * t]) / 1.25, ty = (pts[3 * t + 4] - pts[3 * t + 1]) / 1.25, g = q - ex * tx - ey * ty - r; if (g > nose - 1) best = Math.min(best, g); break; } } }
      if (best < 1e9) {
        let gap = best - nose; const al = Math.cos(o.h - v.h), vo = (o.v || 0) * al;
        if (al < -.3 && o.shift) gap -= 7; else if (al < -.3 && (o.v || 0) > .3) gap *= .5;                                         // closing head on
        if (gap < leadGap) { leadGap = gap; lead = o; } follow(gap, Math.max(0, vo), o.person ? 2.2 : v.shift && v.shift.o === o ? .5 : o === bus ? (bus.atStop ? 6 : 2.8) : o.hz || o.block ? 6 : 1.8 + (v.id.charCodeAt(1) % 5) * .15); 
      }
    }
    const yd = this.yieldTo(v, pts, n);
    if ((yd < .4 || v.inWay === 2 && yd < 4) && v.v < .3 && bus && bus.v > .4 && v.two !== 1 && !v.rev && !v.phys) this.nipBack(v);
    if (yd < 1e8) { v.yielding = 1; if (yd < .4) { _f[0] = Math.min(_f[0], v.v > .3 ? -5.5 : -1); } else follow(yd, 0, .3, .5); why = why || 'yield'; if (v.shift && v.shift.o !== bus) { v.shift = null; v.latT = v.bias; } } else v.yielding = 0;
    if (v.inWay === 2) this.giveRoom(v, dt); else if (v.inWay === 0 && v.gr) { v.gr = 0; if (!v.tk && !v.shift && !v.sq) v.latT = v.bias; }
    if (v.two === 1 && bus) this.hugKerb(v, bus, dt, lower);
    if (v.shift && v.shift.o === bus && bus.v > .4) { const c = Math.cos(bus.h), s = Math.sin(bus.h), f = (v.x - bus.x) * c + (v.y - bus.y) * s; if (f < bus.len / 2 + v.len / 2 && v.v < bus.v + 4) { const w = Math.max(0, bus.v - 3.5); if (v.v > w) _f[0] = Math.min(_f[0], -3); why = why || 'dropback'; } }
    if (v.stay > this.time && bus && (bus.x - v.x) ** 2 + (bus.y - v.y) ** 2 < 900) { _f[0] = Math.min(_f[0], -1); why = why || 'forbus'; }
    this.sides(v); v.beside = v.latT - v.lat > .4 && this.beside(v, objs); v.lead = lead; v.gap = leadGap; this.tuck(v, lead, leadGap, dt);
    if (lead && leadGap < 8 && !why) why = 'lead';
    this.passing(v, lead, leadGap, dt, bus, why);
    // ---- courtesy to a stag party of one: nobody sits for ever
    v.still = v.v < .25 ? v.still + dt : 0; v.jam = v.still && why !== 'red' && why !== 'zebra' ? (v.jam || 0) + dt : 0; v.reason = why; if (v.claim && v.still > 4 && !(v.pass > this.time)) this.lapse(v); v.stuck = v.still && why !== 'red' && !(lead && lead.stuck === 0) ? (v.stuck || 0) + dt : 0; if (v.still > 1.5 && (this.faces(v) || v.still > 2.5 && this.pinned(v))) this.makeWay(v); if (v.still > 3 && v.lat < -1.2 && !v.two && !v.rev && lead && !(v.revs > 6)) { v.shift = null; v.latT = v.bias; if (this.backOff(v, 16, true)) this.stats.reversed++; } if (v.still > 6 && why !== 'red') this.unjam(v, lead, dt, why); else if (v.still === 0 && v.ghost && (++v.gt > 90)) v.ghost = null;
    if (v.still > 7 && lead && lead.id === 'bus' && !v.honked && this.R() < dt * .02) { v.honked = true; this.env.emit('honk', { x: v.x, y: v.y, id: v.id }); }
    // ---- move
    _f[0] = clamp(_f[0], -6.5, 3); v.a = damp(v.a, _f[0], _f[0] < v.a ? 12 : 5, dt); if (v.v < .3 && _f[0] < .05) { v.v = Math.max(0, v.v - 2 * dt); if (v.v < .06) v.v = 0; v.a = Math.min(v.a, 0); } else v.v = Math.max(0, v.v + v.a * dt);
    v.brake = v.a < -.55 || v.v < .15 && v.still < 25; this.move(v, v.v * (dt - v.lazy), dt - v.lazy);
  }
  aim(v) { const hi = v.hi ?? 2, lo = v.shift ? -9 : v.lo ?? -9; if (v.beside) return Math.min(v.lat, hi); return lo > hi ? (lo + hi) / 2 : clamp(v.latT, lo, hi); }
  nipBack(v) {                                                          // stopped with a corner where the bus is about to swing: back up a little, if that gets clear of it
    let need = 0; const c = Math.cos(v.h), s = Math.sin(v.h); for (const back of [0, 1.7, 2.8, 4]) { PR.x = v.x - c * back; PR.y = v.y - s * back; PR.h = v.h; PR.len = v.len; PR.wid = v.wid; let hit = false; for (const r of this.sweep) if (r.t > .5 && (r.x - PR.x) ** 2 + (r.y - PR.y) ** 2 < 120 && sat(PR, r, SA).d > -.35) { hit = true; break; } if (!hit) { need = back; break; } }
    if (need && this.behind(v, need + 1) >= need && this.backOff(v, need + .1, true)) { v.forBus = true; this.stats.reversed++; if (v.claim) this.lapse(v); }
  }
  noseAhead(v) { const c = Math.cos(v.h), s = Math.sin(v.h); for (const o of this.hash.near(v.x, v.y, 8, [])) { if (o === v || Math.cos(o.h - v.h) < .5) continue; const dx = o.x - v.x, dy = o.y - v.y; if (Math.abs(dy * c - dx * s) < 3.5 && dx * c + dy * s + o.len / 2 > v.len / 2) return false; } return true; }
  beside(v, objs) {                                                    // is somebody in the way of moving back in?
    const c = Math.cos(v.h), s = Math.sin(v.h); for (const o of objs) { if (o === v || Math.cos(o.h - v.h) < .5 && !o.person) continue; const dx = o.x - v.x, dy = o.y - v.y, f = dx * c + dy * s, l = -dx * s + dy * c; if (l > .3 && l < (o.wid + v.wid) / 2 + v.latT - v.lat && Math.abs(f) < (o.len + v.len) / 2 + (o.id === 'bus' ? 2 + o.v : 1)) return true; } return false;
  }
  corridor(v, R) {                                                     // points along the path ahead from the middle of the vehicle: x, y, distance
    const o = _pts; let m = 0; let l = v.lane, s = v.s, k = 0, q = 0, lat = v.lat; const latT = this.aim(v), span = Math.max(5, Math.abs(latT - lat) * 2.1), st = 1.25;
    while (q < R && m < 897) { if (s > l._len) { s -= l._len; l = v.path[k++]; if (!l) break; if (!l._cap) caps(l); continue; } l.line.at(s, V2); const e = Math.min(1, q / span), la = lat + (latT - lat) * e; o[m++] = V2.x - Math.sin(V2.h) * la; o[m++] = V2.y + Math.cos(V2.h) * la; o[m++] = q; s += st; q += st; }
    this.np = m / 3; return o;
  }
  /* pull out round something that is not going to move: a bus at its stop, a hazard-lit car, a slow cyclist */
  passing(v, lead, gap, dt, bus) {
    if (v.shift) {
      const o = v.shift.o, c = Math.cos(v.h), s = Math.sin(v.h), rel = (o.x - v.x) * c + (o.y - v.y) * s; v.shift.t += dt;
      if (rel > (o.len + v.len) / 2 && v.path[0] && v.path[0].kind === 'turn' && v.path[0].turn !== 's' && v.lane._len - v.s < rel + 10 || v.lane.kind === 'turn' && v.lane.turn === 'u' && rel > 0) { v.shift = null; v.latT = v.bias; return; }
      if (o.v > 1.2 && o.two !== 1 && rel > -2) { v.shift = null; v.latT = v.bias; v.look = -3; v.ind = 1; return; }
      if (lead && lead !== o && Math.cos(lead.h - v.h) < -.3 && gap < 26 && rel > (o.len + v.len) / 2 + .5) { v.shift = null; v.latT = v.bias; v.look = -4; v.ind = 0; return; }
      if (rel < -(o.len + v.len) / 2 - (o.two ? 2 : .8) || o.dead || v.shift.t > 45) { v.shift = null; v.latT = v.bias; v.ind = v.two === 1 ? 0 : 1; } else if (rel > v.len / 2 + o.len / 2 - 2 && v.two !== 1) v.ind = -1; else v.ind = 0;
      return;
    }
    if (bus && lead !== bus && !(lead && (lead.block || lead.hz)) && (bus.x - v.x) ** 2 + (bus.y - v.y) ** 2 < 2500 || v.yielding || v.hug) return;
    if (!lead || lead.parked && !lead.hz && false) return; const slow = (lead.v || 0) < .4 ? 1 : lead.two === 1 && v.two !== 1 && lead.v < v.lane.limit * MPH * .72 ? 2 : 0; if (!slow || gap > 16 || lead.person) return;
    const al = Math.cos((lead.h || 0) - v.h); let ok = false;
    if (lead === bus) ok = !bus.pullOut && bus.v < .2 && (bus.atStop && v.two === 1 || (bus.idle || 0) > 50); else if (lead.block) ok = !lead.noPass; else if (lead.hz) ok = true; else if (slow === 2) ok = al > .7; else if (lead.two === 1) ok = lead.still > 2; else if (lead.hold) ok = true;
    if (!ok || v.lane.kind === 'turn') return; v.look = (v.look || 0) + dt; if (v.look < (slow === 2 ? .3 : 1.4 + (v.polite ? 1 : 0))) return;
    // room: to the end of the lane, past any line, and nothing coming the other way
    const c = Math.cos(v.h), s = Math.sin(v.h), rel = (lead.x - v.x) * c + (lead.y - v.y) * s, side = -(lead.x - v.x) * s + (lead.y - v.y) * c, need = rel + lead.len / 2 + v.len / 2 + 9; { let D = -v.s, l = v.lane, k = 0; for (;;) { for (const g of l.signals || _none) if (D + g.s > 0 && D + g.s < need + 6) return; for (const x of l.crossings) if (D + x.s > -2 && D + x.s < need + 6) return; D += l._len; if (D > need) break; l = v.path[k++]; if (!l || l.kind === 'turn' && (l.turn !== 's' || conf(l, this.net).length)) return; } }
    const L = v.lane.line.nearest(lead.x, lead.y, v.s + rel, 25), half = lead.wid / 2 * Math.abs(al) + lead.len / 2 * Math.abs(Math.sin((lead.h || 0) - v.h)), right = L.off - half - v.wid / 2 - (lead.two === 1 ? 1.05 : .6); if (right > v.lat - .1) { v.latT = Math.min(v.latT, right); v.shift = { o: lead, t: 0 }; return; }
    for (const o of this.v) { if (o === v || o === lead) continue; const ex = o.x - v.x, ey = o.y - v.y, f = ex * c + ey * s; if (f > rel - 2 && f < need + 9 && o.v < 2 && Math.abs(-ex * s + ey * c) < 2.2 && Math.cos(o.h - v.h) > .6) return; }   // nowhere to pull back in
    const out = -right, w = v.lane.width; if (out > 4.2) return; let sp = Math.max(5, Math.min(8, v.v + 3)), T = need / sp + 1.5; if (slow === 2) T = (need - lead.v * 2) / Math.max(1.6, sp - lead.v) + 2.5, sp = 8;
    if (out > w / 2 - v.wid / 2 + .35) {                                 // using the other side of the road: nothing may be coming
      const reach = need + T * 11, coming = o => { if (o === v || o === lead) return false; const ex = o.x - v.x, ey = o.y - v.y, f = ex * c + ey * s, l = Math.abs(-ex * s + ey * c); if (f < 0 || f > reach + o.len || l > 5 + f * .16) return false; const a = Math.cos(o.h - v.h); return a < -.2 ? (o.v > .3 || f < need + 30) : f < need + 2 && -ex * s + ey * c < v.lat - .8 && l < out + 2; };
      for (const o of this.v) if (coming(o)) return; if (bus && bus !== lead && coming(bus)) return; for (const o of this.env.blocks) if (coming(o)) return;
    }
    v.latT = right; v.shift = { o: lead, t: 0 }; v.look = 0;
  }
  /* somebody coming the other way and not enough road for two: ease in to the left, slowly, both of them */
  sides(v) {                                                           // how far the lane position may go right and left before it meets a parked car
    let hi = 2, lo = -9; const near = this.env.parked; if (near) { const c = Math.cos(v.h), s = Math.sin(v.h), R = 7 + v.v; for (const o of near(v.x + c * R * .5, v.y + s * R * .5, R)) { const dx = o.x - v.x, dy = o.y - v.y, f = dx * c + dy * s; if (f < -v.len / 2 - o.len / 2 - .5 || f > R + 3) continue; const p = this.offAt(v, o); if (p === null) continue; const a = Math.abs(Math.cos(o.h - v.h)), w = o.wid / 2 * a + o.len / 2 * Math.sqrt(1 - a * a) + v.wid / 2 + .1; if (p > 0) hi = Math.min(hi, p - w); else lo = Math.max(lo, p + w); } }
    v.hi = hi; v.lo = lo;
  }
  offAt(v, o) { let l = v.lane, best = null, s = v.s; for (let k = 0; k < 3 && l; k++) { const q = l.line.nearest(o.x, o.y, k ? 0 : s, 40); if (q.s > .05 && q.s < l.line.length - .05 && (best === null || Math.abs(q.off) < Math.abs(best))) best = q.off; l = v.path[k]; } return best !== null && Math.abs(best) < 5 ? best : null; }
  room(v, want) { this.sides(v); return clamp(v.hi - v.bias, 0, Math.min(want, 1.15)); }
  giveRoom(v, dt) {                                                    // caught in the bus's path nose to nose: pull well in, and if that will not do, back up
    v.gr = (v.gr || 0) + dt; if (!v.shift) { this.sides(v); v.latT = v.bias + clamp(v.hi - v.bias, 0, .9); } if (v.gr > 1.6 && v.v < .4 && !v.rev) this.backOff(v, 16);
  }
  hugKerb(v, bus, dt, cap) {                                           // a cyclist who hears the bus coming holds the kerb, and stops if it is close behind
    const c = Math.cos(v.h), s = Math.sin(v.h), f = -((bus.x - v.x) * c + (bus.y - v.y) * s), l = Math.abs((bus.x - v.x) * -s + (bus.y - v.y) * c), same = Math.cos(bus.h - v.h);
    if (same < .5 || bus.v < 1.5 || f < -bus.len / 2 - 2 || f > 34 || l > 6) { if (v.hug) { v.hug = 0; if (!v.shift) v.latT = v.bias; } return; }
    v.hug = 1; if (v.shift) { v.shift = null; } const w = v.lane.kind === 'road' ? v.lane.width / 2 : 1.4; v.latT = Math.max(v.bias, w - .42); if (f < bus.len / 2 + 1 && v.lane.kind === 'road') cap(v.v > .1 ? -1.6 : 0); else if (f < 22) cap(v.v > 3 ? -.6 : .8);   // alongside: stop and let it by; behind: ride on steadily, never brake in front of it
  }
  tuck(v, lead, gap, dt) {
    const c = Math.cos(v.h), s = Math.sin(v.h);
    if (v.tk) { const o = v.tk, rel = (o.x - v.x) * c + (o.y - v.y) * s; v.tt += dt; if (o.dead || rel < -(o.len + v.len) / 2 - .5 || v.tt > 30) { v.tk = null; if (!v.shift) v.latT = v.bias; } return; }
    if (!lead || v.shift || v.two || lead.two || lead.person || lead.block || lead.id === 'bus' || gap > 24 || Math.cos(lead.h - v.h) > -.7) return;
    const dx = lead.x - v.x, dy = lead.y - v.y, sep = Math.abs((-dx * s + dy * c) * .5 + (dx * Math.sin(lead.h) - dy * Math.cos(lead.h)) * -.5), need = (v.wid + lead.wid) / 2 + .3 - Math.min(sep, 1.9); if (need <= 0) return;
    const a = this.room(v, need), b = lead.tk === v ? lead.latT - lead.bias : this.room(lead, need), t = a + b > need ? need * a / (a + b) : a; v.tk = lead; v.tt = 0; v.latT = v.bias + t;
    if (lead.tk !== v && !lead.shift && lead.lane) { lead.tk = v; lead.tt = 0; lead.latT = lead.bias + Math.min(b, Math.max(0, need - t)); }
  }
  /* nose to nose all the same: the one with room behind backs off, then both tuck in */
  behind(v, most = 9) {
    const c = Math.cos(v.h), s = Math.sin(v.h); let free = Math.min(most, v.s + (v.hist[0] ? v.hist[0]._len || 0 : 0) - v.wb / 2 - .5); const all = this.hash.near(v.x - c * (most - 2), v.y - s * (most - 2), most + 4, []); if (this.env.parked) for (const o of this.env.parked(v.x - c * (most - 2), v.y - s * (most - 2), most + 4)) all.push(o); if (this.bus) all.push(this.bus);
    for (const o of all) { if (o === v || o === v.lead && o !== this.bus) continue; const dx = o.x - v.x, dy = o.y - v.y, f = -(dx * c + dy * s), l = Math.abs(-dx * s + dy * c); if (f > 0 && l < (o.wid + v.wid) / 2 + .4) free = Math.min(free, f - (o.len + v.len) / 2 - 1.2); }
    for (const o of this.people || _none) { const dx = o.x - v.x, dy = o.y - v.y, f = -(dx * c + dy * s); if (f > 0 && f < 12 && Math.abs(-dx * s + dy * c) < 2) return 0; } return free;
  }
  backOff(v, most = 9, bus) { if (v.rev || !bus && v.lane.kind !== 'road' || !bus && v.s < 6 || v.revs > (bus ? 8 : 2)) return false; const free = this.behind(v, most); if (free < (bus ? 1.6 : 3)) return false; v.rev = free; v.revs = (v.revs || 0) + 1; v.still = 0; return true; }
  /* a vehicle that met the bus nose to nose and is let go: s metres along lane, lat to the left of it, somewhere to reverse to */
  release(v, lat) {
    let l = v.lane, d = v.s; while (d < 45 && l) { const t = (l.prev || _none).map(id => this.net.lanes.get(id)).filter(q => q && this.net.lanes.get(q.from)).sort((a, b) => (b.turn === 's') - (a.turn === 's') || !!b.route - !!a.route)[0]; if (!t) break; const r = this.net.lanes.get(t.from); caps(t); caps(r); v.hist.push(t, r); d += t._len + r._len; l = r; }
    v.prevLane = v.hist[0]; v.lat = lat; v.latT = v.bias; if (lat < -1.2) { v.latR = lat; v.revs = -6; v.meet = true; this.hash.add(v); this.backOff(v, 20, true); }
  }
  /* let go after meeting the bus: until it is back on its own side it reverses whenever somebody faces it, and those close behind make room */
  meeting(v, dt) {
    if (v.lat > -.4 && !v.rev || v.t > 90) { v.meet = false; return; }
    v.mt = (v.mt || 0) - dt; if (v.mt > 0) return;
    if (v.rev) { if (v.byT > this.time - .3 && v.by && v.by.lane && !v.by.rev && !v.by.scripted) { this.makeWay(v.by); v.by.forBus = false; v.mt = 1; } return; }
    if (v.v > .3) return; const c = Math.cos(v.h), s = Math.sin(v.h), near = this.hash.near(v.x + c * 12, v.y + s * 12, 18, []); if (this.bus) near.push(this.bus);
    if (near.some(o => { if (o === v || Math.cos(o.h - v.h) > -.3) return false; const dx = o.x - v.x, dy = o.y - v.y, a = dx * c + dy * s; return a > 0 && a < 26 && Math.abs(dy * c - dx * s) < 2.6; })) { this.makeWay(v); v.forBus = false; v.mt = 1; }
  }
  pinned(v) {                                                         // beside or across the nose of a bus that wants to go, and neither can
    const b = this.bus; if (!b || v.rev || v.wave > this.time || v.two === 1 || b.atStop || !((b.idle || 0) > 2) || !(v.lead === b || v.byBus > this.time - 1)) return false; if (Math.cos(b.h - v.h) > .7 && !(v.byBus > this.time - 1)) return false;
    return (this._due ??= this.env.busStop ? this.env.busStop(b.s) : 1e9) > 4;
  }
  faces(v) {                                                          // standing nose to nose with a bus that is trying to get by
    const b = this.bus; if (!b || v.rev || v.wave > this.time || v.two === 1 || !((b.idle || 0) > 1.5 || b.v < 1.6 && b.s !== undefined) || b.atStop || b.idle > 40) return false; const dx = v.x - b.x, dy = v.y - b.y, c = Math.cos(b.h), s = Math.sin(b.h), f = dx * c + dy * s, l = -dx * s + dy * c;
    return f > 0 && f < (b.len + v.len) / 2 + 6 && Math.abs(l) < 3.2 && Math.cos(b.h - v.h) < -.3 && (this._due ??= this.env.busStop ? this.env.busStop(b.s) : 1e9) > 4;
  }
  makeWay(v) {                                                         // back away, the ones behind first
    const line = [v]; for (let k = 0; k < 14; k++) { const q = this.v.find(o => o.lead === line[k] && Math.cos(o.h - line[k].h) > .3); if (!q || line.includes(q)) break; line.push(q); }
    for (let k = line.length - 1; k >= 0; k--) if (!line[k].rev && this.backOff(line[k], 12, true)) { this.stats.reversed++; line[k].forBus = true; if (line[k].claim) this.lapse(line[k]); }
  }
  unjam(v, lead, dt, why) {
    const S = this.stats;
    if (lead && lead.lead === v && !v.ghost && !v.rev && !lead.rev && lead.still > 4) { v.tk = lead.tk = null; if (this.backOff(v)) { S.reversed++; return; } if (this.env.hidden(v) || v.id > lead.id && v.still > 40) { v.ghost = lead; v.gt = 0; S.resolved++; S.ghosted++; } return; }           // nose to nose, or each in the other's way
    if (v.still > 20 && lead && lead.parked && !lead.alarmed && !v.ghost) { v.ghost = lead; v.gt = 0; S.resolved++; return; }
    if (why === 'claim' && v.still > 12) { const t = v.path.find(l => l.kind === 'turn' && !(v.claim && v.claim.includes(l))); if (t) { for (const id of conf(t, this.net)) { const c = this.claims.get(id); if (c) for (const o of c) if (o.still > 8 && o.v < .1 && o.lane !== this.net.lanes.get(id)) this.drop(o); } } }
    if (v.still > 32 && lead && lead.id !== 'bus' && !lead.person && !lead.block && !lead.hold) { let r = lead, n = 0; while (r && r.lead && n++ < 30 && r !== v) r = r.lead; const legit = r && (r.reason === 'red' || r.id === 'bus' || r.reason === 'zebra' || r.person || r.block || r.hold); if (!legit) { if (this.env.hidden(v)) { S.resolved++; v.gone = true; } else if (v.still > 45 && r === v && !v.ghost) { v.ghost = lead; v.gt = 0; S.resolved++; } } }
    if (v.still > 25 && this.env.hidden(v) && v.by && !why) { S.resolved++; v.gone = true; }
    if (v.still > 75 && this.env.hidden(v) && why !== 'red') { S.resolved++; v.gone = true; }
    if (v.still > 60 && (why === 'exit' || why === 'gap' || why === 'bus') && !v.shove) { v.shove = true; v.still = 10; }
  }
  /* last line of defence: never take a step that puts this vehicle (further) into another one or into the bus */
  blocked(v, ds) {
    const c = Math.cos(v.h), s = Math.sin(v.h), dl = clamp(this.aim(v) - v.lat, -1, 1) * Math.min(.05, Math.abs(ds) * .5), g = ds + Math.sign(ds) * .1; PR.x = v.x + c * g - s * dl; PR.y = v.y + s * g + c * dl; PR.h = v.h + (v.steer || 0) * ds / v.wb; PR.len = v.len; PR.wid = v.wid;
    const try1 = (o, m) => { if (o === v || o === v.ghost || o.dead) return false; if (v.still > 4 && o !== this.bus && o.still > 4 && o.lane && this.waitsOn(o) === v && (o.lead === v && v.lead !== o || !(Math.cos(o.h - v.h) > .5 && (o.x - v.x) * c + (o.y - v.y) * s > -.2) && !(this.waitsOn(v) === o && v.byT > this.time - .5 && o.byT > this.time - .5 && o.id < v.id))) m = -.6; if (v.still > 3 && o !== this.bus && (o.two === 1 || v.two === 1) && (v.x - o.x) * c + (v.y - o.y) * s > 0 && Math.cos(o.h - v.h) > .6) return false; const d = sat(PR, o, SA).d; return d > -m && d > sat(v, o, SB).d + 1e-4; };
    const B0 = this.bus, away = ds > 0 && B0 && offNose(v, B0, v.h) && sat(v, B0, SB).d > -.02;      // touching, ahead of the bus and driving away from it: let it
    if (this.bus && !away && try1(this.bus, v.squeeze > this.time ? -Math.max(.3, sat(v, this.bus, SB).d + .15) : Math.cos(this.bus.h - v.h) > .7 && (v.x - this.bus.x) * c + (v.y - this.bus.y) * s > 0 ? 0 : v.two === 1 ? .04 : this.bus.v < .5 ? .32 : .18)) { v.byBus = this.time; return true; } for (const o of this.hash.near(v.x, v.y, v.len / 2 + 1.2, _n2)) if (try1(o, v.still > 9 && this.env.hidden(v) ? -.4 : -.1)) { v.by = o; v.byT = this.time; return true; } for (const o of this.env.blocks) if ((o.x - v.x) ** 2 + (o.y - v.y) ** 2 < 144 && try1(o, .04)) return true; return false;
  }
  move(v, ds, dt) {
    const b = this.bus, near = b && ds && (b.x - v.x) ** 2 + (b.y - v.y) ** 2 < 144, ox = v.x, oy = v.y, oh = v.h, os = v.s, ol = v.lat, or = v.latR, was = near ? sat(v, b, SB).d : 0, lane0 = v.lane; if (near) { OLD.x = ox; OLD.y = oy; OLD.two = v.two; }
    if (ds && this.blocked(v, ds)) { ds = 0; v.v = 0; v.a = 0; v.stops = (v.stops || 0) + 1; }
    v.s += ds; while (v.s < 0 && ds < 0 && v.hist[0]) { v.path.unshift(v.lane); v.lane = v.hist.shift(); if (v.lane._len === undefined) caps(v.lane); v.s += v.lane._len; v.prevLane = v.hist[0]; } while (v.s > v.lane._len) { const n = v.path.shift(); if (!n) { v.s = v.lane._len; v.gone = true; break; } v.s -= v.lane._len; v.prevLane = v.lane; v.hist.unshift(v.lane); if (v.hist.length > 4) v.hist.pop(); v.lane = n; v.path.length < 2 && this.extend(v); if (v.two || true) { const nb = v.two ? Math.max(0, n.width / 2 - (v.two === 1 ? .75 : 1.2)) : v.bias; v.bias = nb; if (!v.shift && !v.sq && !v.tk) v.latT = nb; } }
    if (v.claim && v.claim.length) for (let i = v.claim.length - 1; i >= 0; i--) { const c = v.claim[i]; if (c !== v.lane && !v.path.includes(c)) { if (!(v.lane.kind === 'road' && v.s < v.len / 2 + .5 && v.prevLane === c)) { v.claim.splice(i, 1); const s = this.claims.get(c.id); if (s) { s.delete(v); if (!s.size) this.claims.delete(c.id); } } } }
    const rate = Math.min(1.7, .48 * Math.abs(v.v) + .02) * dt; v.lat += clamp(this.aim(v) - v.lat, -rate, rate);
    // both axles on the path
    let l = v.lane, s = v.s + v.wb / 2, k = 0; while (s > l._len && v.path[k]) { s -= l._len; l = v.path[k++]; if (!l._cap) caps(l); }
    l.line.at(s, V2); const fx = V2.x - Math.sin(V2.h) * v.lat, fy = V2.y + Math.cos(V2.h) * v.lat, fh = l.line.smoothHeading(s, 1.5); l = v.lane; s = v.s - v.wb / 2; k = 0; while (s < 0 && v.hist[k]) { l = v.hist[k++]; s += l._len; }
    let bx = 0, by = 0; if (s < 0) { bx = Math.cos(l.line.at(0, V2).h) * s; by = Math.sin(V2.h) * s; } l.line.at(s, V2); const lr = v.latR = damp(v.latR ?? v.lat, v.lat, Math.min(6, Math.abs(v.v) / v.wb), dt), gx = V2.x + bx - Math.sin(V2.h) * lr, gy = V2.y + by + Math.cos(V2.h) * lr, h = Math.atan2(fy - gy, fx - gx);
    v.steer = damp(v.steer, clamp(wrapAngle(fh - h) * 1.6, -.6, .6), 8, dt); v.turnIn = v.turnIn ? damp(v.turnIn, 0, Math.min(3, Math.abs(v.v) * .6), dt) : 0; v.h = h + v.turnIn; v.x = (fx + gx) / 2; v.y = (fy + gy) / 2; v.roll += ds / v.R;
    if (near && v.lane === lane0 && !(ds > 0 && was > -.02 && offNose(OLD, b, oh))) { const d = sat(v, b, SA).d; if (d > (v.squeeze > this.time ? Math.max(.3, was + .15) : v.two === 1 ? -.03 : Math.cos(b.h - v.h) > .7 && (v.x - b.x) * Math.cos(v.h) + (v.y - b.y) * Math.sin(v.h) > 0 ? 0 : -.25) && d > was + 1e-5) { v.x = ox; v.y = oy; v.h = oh; v.s = os; v.lat = ol; v.latR = or; v.v = 0; v.a = 0; v.byBus = this.time; } }      // whatever the path says, never a step closer to the bus than a hand's breadth
  }
}
/* is v ahead of the bus and heading away from it? Then it may always drive on, even while touching. */
const offNose = (v, b, h) => { const c = Math.cos(b.h - h), f = (v.x - b.x) * Math.cos(b.h) + (v.y - b.y) * Math.sin(b.h); return c > .7 && f > (v.two ? -.25 : .3) * b.len || c > .3 && f > .45 * b.len; };
const _spare = [], _noMap = new Map(), _none = [], _near = [], _n2 = [], _pts = new Float64Array(900), _f = new Float64Array(5);      // _f: acceleration so far, speed, own acceleration, share of the wanted speed to the 4th, headway
function follow(gap, vl, s0 = 2, T = _f[4]) { const V = _f[1], A = _f[2], f = _f[3], ss = s0 + Math.max(0, V * T + V * (V - vl) / (2 * Math.sqrt(A * 2))), g = Math.max(gap, .15), a = A * (1 - Math.min(1, f * f * f * f) - (ss / g) * (ss / g)); if (a < _f[0]) { _f[0] = a; return true; } return false; }
const lower = a => { if (a < _f[0]) _f[0] = a; };
const _origNear = Hash.prototype.near; Hash.prototype.near = function (x, y, r, out) { if (out) out.length = 0; return _origNear.call(this, x, y, r, out || []); };

/* Moving traffic with no rendering in it, so tools/cars_simcheck.mjs can run it headless.
   Every vehicle follows a chain of net lanes with both axles on the line.
   Ahead of it lies a corridor. Whatever stands in the corridor (vehicles, the bus, people, scripted blockers) is followed with the Intelligent Driver Model.
   At junctions a vehicle must hold a claim on its turn lane before it crosses the line. */
import { sat } from './traffic_phys.js';
import { clamp, wrapAngle, rng, hash2, damp } from '../core/geo.js';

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
  for (const u of [.25, .5, .75]) { const p = L.at(L.length * u, o1), h = L.smoothHeading(L.length * u, 3); for (const o of net.lanesNear(p.x, p.y, 4)) { if (o === l || o.kind !== 'road') continue; const q = o.line.nearest(p.x, p.y), d = Math.hypot(q.x - p.x, q.y - p.y); if (d < b && Math.cos(o.line.smoothHeading(q.s, 3) - h) < -.8) { b = d; l._opp = o; } } }
  return l._opp;
}

/* how many ways out a roundabout has, going round from lane l; 0 if it does not close */
function ringArms(l, N) {
  if (l._arms !== undefined) return l._arms; let c = l, n = 0; for (let i = 0; i < 40; i++) { if (c.next.length > 1) n++; let q = null; for (const id of c.next) { const t = N.get(id), o = t && N.get(t.to); if (o && o.ring) { q = o; break; } } if (!q) return 0; if (q === l) return l._arms = n; c = q; } return l._arms = 0;
}

/* turn lanes whose swept paths come too close, wider than the crossing test in the net */
function conf(t, net) {
  if (t._cf) return t._cf; const out = new Set(t.conflicts), L = t.line, m = L.at(L.length / 2, {}), P = []; for (let s = 0; s <= L.length; s += 1.2) { const p = L.at(s, {}); P.push(p.x, p.y); }
  for (const o of net.lanesNear(m.x, m.y, L.length / 2 + 6)) { if (o.kind !== 'turn' || o === t || o.from === t.from || out.has(o.id)) continue; let hit = false; for (let s = 0; s <= o.line.length && !hit; s += 1.2) { const p = o.line.at(s, {}); for (let i = 0; i < P.length; i += 2) if ((P[i] - p.x) ** 2 + (P[i + 1] - p.y) ** 2 < 3.4) { hit = true; break; } } if (hit) out.add(o.id); }
  return t._cf = [...out];
}

/* does a parked car leave the lanes beside it passable? */
export function clearOfLanes(net, o, wid = 1.86) {
  const c = Math.cos(o.h), s = Math.sin(o.h), P = [[o.len / 2, o.wid / 2], [o.len / 2, -o.wid / 2], [-o.len / 2, o.wid / 2], [-o.len / 2, -o.wid / 2], [0, o.wid / 2], [0, -o.wid / 2]].map(([a, b]) => [o.x + c * a - s * b, o.y + s * a + c * b]);
  for (const l of net.lanesNear(o.x, o.y, o.len / 2 + 2)) for (const p of P) { const q = l.line.nearest(p[0], p[1]); if (q.s > .05 && q.s < l.line.length - .05 && Math.abs(q.off) < wid / 2 - .07) return false; }
  return true;
}

/* the bus's body when the middle of its wheelbase is at s on its drive line */
export function busPose(D, s, off, b, o) {
  const f = D.at(Math.min(D.length, s + 2.9), V3), fx = f.x, fy = f.y, g = D.at(Math.max(0, s - 2.9), V3), h = Math.atan2(fy - g.y, fx - g.x), mid = b.mid || 0, c = Math.cos(h), q = Math.sin(h);
  o.x = (fx + g.x) / 2 + c * mid - q * off; o.y = (fy + g.y) / 2 + q * mid + c * off; o.h = h; o.len = b.len; o.wid = b.wid; o.s = s; return o;
}
const V3 = {}, V4 = {}, SA = {}, SB = {}, PR = {}, PO = {};
const inRect = (r, x, y, m) => { const dx = x - r.x, dy = y - r.y, c = r.c, s = r.q; return Math.abs(dx * c + dy * s) < r.len / 2 + m && Math.abs(-dx * s + dy * c) < r.wid / 2 + m; };

/* Lights in bends so tight that the bus needs the other lane: how far before the signal cars stop, by lane: [m, x, y of the signal]. From the ground the bus really sweeps, not from its route line, as its body turns in later (tools/cars_setback.mjs):
   Richmond Road leaves .4 m beside the mirrors of a bus next to a van; Hill Street .15 m, there is no room for more. The painted lines go with them. */
const BACK = { 5726: [12, 1282, 2754], 5189: [11, 1669, 3260] };
export class Sim {
  /* env: {net, bus() -> obstacle|null, busAhead() -> [{x,y,t}...], people(x,y,r) -> [], blocks: Set of static obstacles, emit(name, data)} dims: name -> {len, wid, wb, front} */
  constructor(env, dims, seed = 7) { this.env = env; this.net = env.net; this.dims = dims; this.v = []; this.hash = new Hash(); this.R = rng(seed); this.time = 0; this.claims = new Map(); this.begs = new Map(); this.byLane = new Map(); this.nid = 1; this.tick = 0; this.stats = { spawned: 0, resolved: 0, red: 0, reversed: 0, ghosted: 0 }; this.names = Object.keys(KINDS).filter(k => dims[k]); this.sum = this.names.reduce((a, k) => a + KINDS[k][0], 0); }
  pick(hour = 12, cls = 3) { for (let t = 0; t < 6; t++) { let r = this.R() * this.sum, k; for (k of this.names) if ((r -= KINDS[k][0]) <= 0) break; if (k === 'bus' && cls > 3) continue; if ((hour < 6.5 || hour > 21) && /tipper|lorry|cyclist2/.test(k)) continue; if (hour > 19 && k === 'tipper') continue; return k; } return 'hatch'; }
  nextLane(l, v) {                                                     // weighted choice at the end of a lane
    const N = this.net.lanes, opt = []; let sum = 0; const arms = l.ring && l.next.length > 1 ? ringArms(l, N) : 0;
    for (const id of l.next) { const n = N.get(id); if (!n) continue; if (l.kind === 'road' && !(n.to === undefined || N.get(n.to))) continue; const to = n.to !== undefined ? N.get(n.to) : n; let w = 1;
      if (n.turn === 's') w = 5; else if (n.turn === 'u') w = .0001; else if (n.turn === 'r') w = 1.1; if (to) { if (to.route) w *= 2.2; if (to.name && to.name === l.name) w *= 2; if (v && v.big && !to.route) w *= .02; const op = narrow(to, this.net); if (op) { w *= .5; if (this.held1(op)) w *= .02; } if (!to.next.length) w *= .15; } if (arms && to && to.ring) { w = v && v.rx >= arms - 2 ? 1e-6 : 2.2; } opt.push([n, w]); sum += w; }
    if (!sum) return null; let r = this.R() * sum, g = opt[opt.length - 1][0]; for (const [n, w] of opt) if ((r -= w) <= 0) { g = n; break; } if (arms && v) { const to = N.get(g.to); v.rx = to && to.ring ? (v.rx || 0) + 1 : 0; } return g;
  }
  held1(op, v) { if (!op) return false; if (this.byLane) for (const o of this.byLane.get(op) || _none) if (o !== v) return true; for (const id of op.prev || _none) { const c = this.claims.get(id); if (c && c.size) return true; } return false; }
  spawn(kind, lane, s, o = {}) {
    const d = this.dims[kind]; if (!d) return null; const op = narrow(lane, this.net); if (op && (this.held1(op) || this.v.some(q => q.lane === op))) return null; const p = lane.line.at(s), h = lane.line.smoothHeading(s, 3), q = this.R;
    const v = { id: 'v' + this.nid, nid: this.nid++, kind, x: p.x, y: p.y, h, len: d.len, wid: d.wid, wb: d.wb, R: d.R || .33, two: KINDS[kind] && KINDS[kind][1] || 0, big: d.len > 5.5, v: 0, a: 0, parked: false, lane, s, path: [], hist: [], lat: 0, latT: 0, ind: 0, brake: false, steer: 0, roll: q() * 6, t: 0, still: 0, wait: 0, claim: null, shift: null, pf: .90 + q() * .16, polite: q() < .62, T: .9 + q() * .7, acc: d.len > 5.5 ? 1.1 : 1.5 + q() * .6, honk: 0, why: '', owe: 0, lazy: 0, tk: null, tt: 0, sq: null, rev: 0, revs: 0, hi: 2, lo: -9, latR: undefined, lead: null, gap: 1e9, look: 0, reason: '', stuck: 0, phys: null, shunted: 0, turnIn: 0, yielding: 0, inWay: 0, gr: 0, hug: 0, stops: 0, mass: 0, hit: null, push: null, dent: null, by: null, ghost: null, gt: 0, ex: '', rep: null, go: null, ran: null, prevLane: null, gone: false, dead: false, hold: false, hz: false, shove: false, beside: false, honked: false, top: 0, bias: 0, z: 0, zf: 0, zr: 0, pitch: 0, lean: 0, gpu: -1, lod: -1, ...o };
    if (v.two === 1) { v.acc = 1; v.top = 4.2 + q() * 2.6; } v.bias = v.two ? Math.max(0, lane.width / 2 - (v.two === 1 ? .75 : 1.2)) : (q() - .5) * .3; v.lat = v.latT = v.bias;
    v.x += -Math.sin(h) * v.lat; v.y += Math.cos(h) * v.lat; v.v = o.v ?? lane.limit * MPH * .7; this.v.push(v); this.hash.add(v); this.extend(v, true); this.stats.spawned++; return v;
  }
  remove(v) { this.drop(v); const i = this.v.indexOf(v); if (i >= 0) this.v.splice(i, 1); v.dead = true; if (this.onRemove) this.onRemove(v); }
  extend(v, fresh = false) { let L = v.lane._len ?? (caps(v.lane), v.lane._len), d = L - v.s; let l = v.lane; for (const p of v.path) { caps(p); d += p._len; l = p; } while (d < 90 && v.path.length < 9) { if ((fresh || d > 45) && l.rank && l.next.length < l.rank.length) break; /* the map beyond is still loading: choose when all ways on are known */ const n = this.nextLane(l, v); if (!n) break; caps(n); v.path.push(n); d += n._len; l = n; } }
  unclaim(v, l) { const i = v.claim ? v.claim.indexOf(l) : -1; if (i < 0) return; v.claim.splice(i, 1); const s = this.claims.get(l.id); if (s) { s.delete(v); if (!s.size) this.claims.delete(l.id); } }   // a car waiting at a red light keeps nothing beyond it
  drop(v) { if (v.claim) { for (const c of v.claim) { const s = this.claims.get(c.id); if (s) { s.delete(v); if (!s.size) this.claims.delete(c.id); } } v.claim = null; } }

  /* may v enter turn lane t now? eta: seconds until it gets there */
  free(v, t, eta, dist) {
    if (v.after > this.time) { v.why = 'claim'; return false; } const N = this.net.lanes, mine = v.claim; let run = 0;
    const begs = v.wait > 9;
    for (const id of conf(t, this.net)) {
      const c = N.get(id); if (!c) continue; const cl = this.claims.get(id);
      if (cl) for (const o of cl) if (o !== v && !(mine && mine.includes(c))) { v.why = 'claim'; return false; }
      if (t.yield === 'signal' && c.yield === 'signal' && c.signal && t.signal && c.signal.id === t.signal.id && (c.signal.group !== t.signal.group)) continue;
      const pr = c.prio - t.prio, ring = t.yield === 'ring'; if (pr < 0 || pr === 0 && !(t.turn === 'r' && c.turn !== 'r') && !ring) { if (!(this.begs.get(id) && dist > 7 && v.polite)) continue; }
      if (pr <= 0 && !ring && this.begs.get(id) && dist > 7 && v.polite) { v.why = 'courtesy'; return false; }
      const from = N.get(c.from); if (!from) continue; const need = (3.2 + t._len / 5 + v.len / 6) * (begs ? .62 : 1);
      for (const o of this.byLane.get(from) || []) { if (o === v || o.path[0] !== c) continue; const d = from._len - o.s - o.len / 2; if (ring && c.yield === 'ring' && c.to === t.to && v.lane.id === t.from) { const w = v.wait - o.wait, e = v.lane._len - v.s - v.len / 2 - d; if (w > 8 || w >= -8 && (e < -.5 || e <= .5 && v.nid < o.nid)) continue; }   // two entry lanes that merge: who has waited clearly longer goes first, else the nearer to the line, level ones by number: never undecided
        if (o.still > 1.5 && d > 2.5 || o.still > 6) continue; if (d / Math.max(o.v, 2.5) < need) { v.why = 'gap'; return false; } }
      for (const pid of from.prev || []) { const p = N.get(pid); if (!p || from._len > 45) continue; for (const o of this.byLane.get(p) || []) if (o !== v && o.path[1] === c && (from._len + p._len - o.s) / Math.max(o.v, 3) < need) { v.why = 'gap'; return false; } }
    }
    if (this.sweep.length) { const L = t.line, m = v.wid / 2 + .5, bus = this.bus; if ((bus.x - v.x) ** 2 + (bus.y - v.y) ** 2 < 6400) for (let s = 0; s <= t._len; s += 2) { const a = L.at(s, V2); for (const r of this.sweep) if ((a.x - r.x) ** 2 + (a.y - r.y) ** 2 < 60 && inRect(r, a.x, a.y, m)) { if (Math.cos(a.h - r.h) > .8 && Math.cos(v.h - r.h) > .8 && (v.x - bus.x) * Math.cos(bus.h) + (v.y - bus.y) * Math.sin(bus.h) > 0) continue; if (r.t > eta + (t._len + v.len) / 4 + 2) continue; v.why = 'bus'; return false; } } }
    return true;
  }
  setback(l, g) {                                                      // stop short where the bus route or turning traffic swings across the mouth of the road
    const D = this.env.route, c = g ? g : l; if (c._bk !== undefined && c._bkFor === D) return c._bk; c._bkFor = D; let back = 0; const e = g ? g.s : l._len, E = l.line.at(Math.max(0, e), {}), long = Math.min(15, e - 1);
    if (D) { const n = D.nearest(E.x, E.y), b = this.env.busBox || { len: 10.9, wid: 2.55, mid: 0 }; if (Math.abs(n.off) < 16) { const P = []; for (let w = -26; w <= 26; w += 1.3) { const s = n.s + w; if (s < 4 || s > D.length - 4) continue; if (Math.abs(wrapAngle(D.smoothHeading(s + 5) - D.smoothHeading(s - 5))) < .16) continue; const o = busPose(D, s, 0, b, {}); o.wid += .7; o.len += .5; P.push(o); }
      if (P.length) for (let u = 0; u < Math.min(24, e - 3); u += 1) { const q = l.line.at(e - u, V4), me = { x: q.x, y: q.y, h: l.line.smoothHeading(e - u), len: 2, wid: 1.86 }; for (const r of P) if (Math.cos(me.h - r.h) < .8 && sat(me, r, SA).d > 0) { back = u + 1.6; break; } } } }
    for (const t of this.net.lanesNear(E.x, E.y, 14)) { if (t.kind !== 'turn' || t.from === l.id) continue; for (let u = 0; u < Math.min(7, long); u += .75) { const q = l.line.at(e - u, {}), m = t.line.nearest(q.x, q.y); if (m.s > .3 && m.s < t.line.length - .3 && Math.abs(m.off) < 1.95) back = Math.max(back, u + .75); } }
    if (g && BACK[l.id] && Math.hypot(E.x - BACK[l.id][1], E.y - BACK[l.id][2]) < 6) back = Math.max(back, BACK[l.id][0]);
    return c._bk = back;
  }
  first(v, t, k) {                                                     // nobody between v and the line who has not got the junction yet
    for (let i = -1; i < k; i++) { const l = i < 0 ? v.lane : v.path[i], L = this.byLane.get(l); if (L) for (const o of L) if (o !== v && (i >= 0 || o.s > v.s) && (o.v < 1.5 || !(o.claim && o.claim.length)) && !(o.two === 1 && v.shift)) { v.why = 'behind'; return false; } } return true;
  }
  exitClear(v, t) {                                                    // is there room beyond the junction?
    let need = v.len + 2.5, i = v.path.indexOf(t), l = v.path[i + 1]; if (!l) return true; const op = narrow(l, this.net); if (op && t.turn !== 'u' && v.sq !== op && this.held1(op, v)) { const w = this.byLane.get(op) || _none; if (v.wait > 5 && w.length && w.every(o => o.still > 5 && op._len - o.s < 40)) { v.sq = op; v.latT = v.bias + this.room(v, 1.15); return true; } if (v.wait > 3 && v.rep !== v.lane) { v.rep = v.lane; v.path.length = i; this.extend(v); } v.ex = 'narrow'; return false; } let d = 0;
    for (let k = i + 1; k < v.path.length && d < need; k++) { l = v.path[k]; for (const o of this.byLane.get(l) || []) if (o !== v && d + o.s - o.len / 2 < need && o.v < 1.6) { v.ex = o.id; return false; } d += l._len; } 
    for (const o of this.near) if (o.id === 'bus' && o.v < .6 && l) { const q = v.path[i + 1].line.nearest(o.x, o.y); if (Math.abs(q.off) < 2 && q.s - o.len / 2 < need && q.s > 0) { v.ex = 'bus'; return false; } }
    return true;
  }
  /* everything the bus's body will cover in the next few seconds, as a row of rectangles with the time it gets there */
  plan() {
    const b = this.bus, D = this.env.route, out = this.sweep = []; if (!b || b.atStop && b.v < .3 || b.idle > 7 && !b.pullOut) return; const v0 = Math.max(0, b.v), go = Math.max(v0, 2.2), look = clamp(26 + v0 * 4.2, 34, 54);
    const add = (o, d) => { o.d = d; o.t = v0 > 2.2 ? d / v0 : d < 1 ? 0 : d / (v0 * .5 + go * .5); o.c = Math.cos(o.h); o.q = Math.sin(o.h); o.len = b.len; o.wid = b.wid; out.push(o); };
    let on = false; if (D) { const n = D.nearest(b.rx ?? b.x, b.ry ?? b.y, b.s, 40); on = Math.abs(n.off) < 4.5 && Math.cos(D.smoothHeading(n.s) - b.h) > .75;
      if (on) { let end = look; for (const v of this.v) { if ((v.x - b.x) ** 2 + (v.y - b.y) ** 2 > 2500 || v.v > 1 || Math.cos(v.h - b.h) < .3) continue; const m = D.nearest(v.x, v.y, n.s + 20, 32); if (Math.abs(m.off - n.off) < 1.7 && m.s > n.s && Math.cos(v.h - D.smoothHeading(m.s)) > .7) end = Math.min(end, Math.max(0, m.s - v.len / 2 - n.s - b.len / 2)); } const g = this.env.busStop ? this.env.busStop(n.s) : 1e9; end = Math.min(end, Math.max(0, g)); for (let d = 0; d <= end; d += 1.6) add(busPose(D, n.s + d, n.off * Math.exp(-d / 12), b, {}), d); } }
    // and where the wheels are pointing right now, in case the driver has other ideas
    const k = Math.tan(b.lock || 0) / 5.8; if (!on || v0 > 1.5) { let x = b.x, y = b.y, h = b.h; const L = on ? v0 * 1.5 : Math.max(6, v0 * 3); for (let d = 0; d <= L; d += 1.2) { add({ x, y, h }, d); h += k * 1.2; x += Math.cos(h) * 1.2; y += Math.sin(h) * 1.2; } }
  }
  /* how far along its path may v go before it is in the bus's way? 1e9 = all clear */
  yieldTo(v, pts, n) {
    v.inWay = 0; const b = this.bus, sw = this.sweep; if (!b || !sw.length || v.fav > this.time && b.v < 1 || v.thin > this.time && b.v < .3) return 1e9; if (v.finish) { if (v.shift && b.v < 1) return 1e9; if (!v.shift) v.finish = false; }      // finishing the overtaking beside a bus that stands and waits for us
    const bx = b.x - v.x, by = b.y - v.y; if (bx * bx + by * by > 4900) return 1e9;
    const c = Math.cos(v.h), s = Math.sin(v.h), nose = v.len / 2, bc = Math.cos(b.h), bs = Math.sin(b.h), fwd = -(bx * bc + by * bs), side = Math.abs(bx * bs - by * bc), same = Math.cos(v.h - b.h);
    if (same > .6 && fwd < -b.len / 2 + 1 && side < 6) return 1e9;                             // behind it: ordinary following
    if (same > .6 && b.v < 2.5 && side < 5 && fwd - v.len / 2 > b.len / 2 - .6) return 1e9; if (same > .6 && side < 5 && v.v > b.v - 1.5 && fwd - v.len / 2 - b.len / 2 > 2 + .6 * b.v) return 1e9;      // past its nose already: it is behind us now, so on we go. So too when well ahead and no slower: braking there only got us wedged beside it
    let inNow = null; for (const r of sw) if ((r.x - v.x) ** 2 + (r.y - v.y) ** 2 < 90 && sat(v, r, SA).d > -.12) { inNow = r; break; }
    if (inNow) { const a = Math.cos(v.h - inNow.h); v.inWay = a < -.3 ? 2 : 1; if (a > .5) return 1e9;
      if (a >= -.3) {                                                  // our nose is in its path, crossways. Out the other side if there is time; if not, and it is only the nose, stay: it used to drive on in front of the bus
        if (b.v > .1) { let t0 = 1e9, deep = 0, out = 0; for (const r of sw) { if ((r.x - v.x) ** 2 + (r.y - v.y) ** 2 < 90) { const z = sat(v, r, SA).d; if (z > -.12) { t0 = Math.min(t0, r.t); deep = Math.max(deep, z); } } for (let j = 0; j < n; j++) if (pts[3 * j + 2] > out && (r.x - pts[3 * j]) ** 2 + (r.y - pts[3 * j + 1]) ** 2 < 60 && inRect(r, pts[3 * j], pts[3 * j + 1], v.wid / 2 + .38)) out = pts[3 * j + 2]; }
          if (deep < 1.3 && t0 < (out + nose) / Math.max(v.v + 1, 3) + 1.5) { v.poke = this.time; v.deep = deep; return 0; } }
        return 1e9; }
      if (this.outOf(v, pts, n, b)) return 1e9; }
    let q0 = -1, q1 = 0, tb = 1e9, along = 0; const m = v.wid / 2 + (v.two === 1 ? .55 : .38);
    for (let j = 0; j < n; j++) { const x = pts[3 * j], y = pts[3 * j + 1], q = pts[3 * j + 2]; let h = false; for (const r of sw) { if ((r.x - x) ** 2 + (r.y - y) ** 2 > 60 || !inRect(r, x, y, m)) continue; h = true; tb = Math.min(tb, r.t); if (q0 < 0) { const i = j < n - 1 ? j : j - 1; along = Math.cos(Math.atan2(pts[3 * i + 4] - pts[3 * i + 1], pts[3 * i + 3] - pts[3 * i]) - r.h); } break; } if (h) { if (q0 < 0) q0 = q; q1 = q; } else if (q0 >= 0) break; }
    if (q0 < 0) return 1e9; const D = q0 - nose, vv = Math.max(v.v, 1.2), tIn = Math.max(0, D) / vv, tOut = (Math.max(0, q1 + nose)) / Math.max(v.v + 1, 3);
    const full = along <= .5 && !inNow && v.lead && v.lead !== b && v.lead.lane && v.lead.v < 2.2 && v.gap < q1 + nose + 1.5;      // no room to get out the other side behind the one in front
    if (!full && (along > .5 ? tb > tIn + 3.2 && (v.v > b.v - 1 || tb > tIn + 6) : tb > tOut + (along < -.3 ? 2.6 : 2))) return 1e9;
    if (inNow && along < -.3) return Math.max(0, D); return D - (along < -.5 ? 3 : along > .5 ? .6 : 1.2);
  }
  /* the bus has stopped and waits, a car in front of it waits for the bus: after a moment the nearest one goes, one at a time, as if waved across */
  wave(b, dt) {
    if (!b || b.atStop || b.pullOut || b.v > .8) { this.bst = 0; return; } if (b.v < .35) this.bst = (this.bst || 0) + dt; if (!(this.bst > 1.5) || this.waved > this.time) return;
    const c = Math.cos(b.h), s = Math.sin(b.h); let best = null, bd = 1e9; for (const v of this.v) { const dx = v.x - b.x, dy = v.y - b.y; if (dx * dx + dy * dy > 230 || !v.yielding || v.v > .3 || v.still < .4 || v.two || v.phys || v.fav > this.time - 6 || dx * c + dy * s < 1 || Math.cos(v.h - b.h) < -.6 || v.lead && v.gap < 4) continue; if (v.yd < bd) { bd = v.yd; best = v; } }
    if (best) { best.fav = this.time + 5; this.waved = this.time + 3; this.stats.waved = (this.stats.waved || 0) + 1; }
  }
  /* bodies that overlap, at any speed: a collision is only reported from .5 m/s, a touch at a standstill went unseen */
  touching(b) {
    for (const v of this.hash.near(b.x, b.y, 12, _n2)) { const d = sat(v, b, SA).d; if (d > .03 && !v.tb && !v.dead) { v.tb = true; this.stats.touch = (this.stats.touch || 0) + 1; this.env.emit('traffic:touch', { id: v.id, kind: v.kind, deep: d, v: v.v, busV: b.v, s: b.s, x: v.x, y: v.y, lane: v.lane && v.lane.id }); } else if (d < -.1) v.tb = false; }
  }
  /* already turned in and coming towards the bus with a flank still over its line: does simply driving on clear it? Stopping there would leave both standing */
  outOf(v, pts, n, b) {
    const deep = (x, y, h) => { PO.x = x; PO.y = y; PO.h = h; PO.len = v.len; PO.wid = v.wid; let d = -9; for (const r of this.sweep) if ((r.x - x) ** 2 + (r.y - y) ** 2 < 90) { const z = sat(PO, r, SA).d; if (z > d) d = z; } return d; };
    const d0 = deep(v.x, v.y, v.h);
    for (let j = 1; j < n - 1; j++) { const q = pts[3 * j + 2]; if (q < .8) continue; if (q > 9) break; const d = deep(pts[3 * j], pts[3 * j + 1], Math.atan2(pts[3 * j + 4] - pts[3 * j + 1], pts[3 * j + 3] - pts[3 * j])); if (d > d0 + .1) return false; if (d < -.12) return true; }
    return false;
  }
  update(dt, focus, hour = 12) {
    this.time += dt; const S = this; this.byLane.clear(); this.hash.clear(); this.busPts = this.env.busAhead() || [];
    for (const v of this.v) { this.hash.add(v); let a = this.byLane.get(v.lane); if (!a) this.byLane.set(v.lane, a = []); a.push(v); }
    const bus = this.bus = this.env.bus(); this.people = this.env.people ? this.env.people(focus.x, focus.y, 90) : [];
    this.plan(); this.wave(bus, dt); if (bus && this.tick % 6 === 0) this.touching(bus);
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
    this.tick++;
  }
  /* a vehicle the story has put across our way and now lets go: lat to the left of its lane's middle. It backs up, swings to its own side and drives past */
  release(v, lat) {
    let l = v.lane, d = v.s; while (d < 30 && l && v.hist.length < 4) { const t = (l.prev || _none).map(id => this.net.lanes.get(id)).filter(Boolean).sort((a, b) => (b.turn === 's') - (a.turn === 's') || !!b.route - !!a.route)[0]; if (!t) break; caps(t); v.hist.push(t); d += t._len; const q = this.net.lanes.get(t.from); if (!q) break; caps(q); v.hist.push(q); d += q._len; l = q; }
    v.lat = v.latF = v.latR = lat; v.latT = v.bias; if (lat < v.bias - .8) { v.meet = true; v.revs = -6; v.rev = this.behind(v, 13); }
  }
  held(v, dt) { v.v = 0; v.a = 0; v.still += dt; v.brake = true; }

  drive(v, dt, bus) {
    if (v.meet && !v.rev) { if (v.lat > v.bias - .5 || v.t > 90) { v.meet = false; v.keep = 0; } else if (v.v < .3 && v.still > 1) { const q = this.behind(v, 12); if (q > 1.5) v.rev = q; } }
    v.t += dt; if (v.rev) { v.rev = Math.min(v.rev, Math.max(0, this.behind(v, 16))); v.v = damp(v.v, v.rev > 1 ? -1.3 : -.5, 2, dt); v.a = 0; v.brake = false; v.rev += v.v * dt; v.still = 0; if (v.rev <= 0) { v.rev = 0; v.v = 0; if (v.lead && v.lead.lane) { v.tk = null; v.lead.tk = null; } } this.move(v, v.v * (dt - v.lazy), dt - v.lazy); return; }
    this.extend(v); const lane = v.lane, N = this.net.lanes; let A = v.acc, stop = 1e9, why = '';
    // ---- speed wanted: limit and bends ahead
    let lim = Math.min(lane.limit * MPH * v.pf, v.top || 99), vc = 99; { let d = -v.s, l = lane, k = 0; const see = 6 + v.v * v.v / 3; for (;;) { const c = l._cap || caps(l), i0 = Math.max(0, Math.floor(-d / 5)); for (let i = i0; i < c.length; i++) { const q = Math.max(0, d + i * 5); if (q > see) break; vc = Math.min(vc, Math.sqrt(c[i] * c[i] * 1.02 + 2 * 1.3 * q)); } d += l._len; if (d > see || k >= v.path.length) break; l = v.path[k++]; } }
    let want = Math.max(1.4, Math.min(lim, vc)); if (v.shift) want = Math.min(want, 7); if (v.tk) want = Math.min(want, 4.2); if (v.sq) { if (lane._opp === v.sq) want = Math.min(want, 2.6); else if (lane.kind === 'road' && v.path[1] && v.path[1]._opp !== v.sq) { v.sq = null; if (!v.shift && !v.tk) v.latT = v.bias; } } const f = v.v / want; let acc = A * (1 - f * f * f * f); if (f > 1) acc = Math.max(acc, -1.6);
    const follow = (gap, vl, s0 = 2, T = v.T) => { const ss = s0 + Math.max(0, v.v * T + v.v * (v.v - vl) / (2 * Math.sqrt(A * 2))), g = Math.max(gap, .15), a = A * (1 - Math.min(1, f * f * f * f) - (ss / g) * (ss / g)); if (a < acc) { acc = a; return true; } return false; };
    const nose = v.len / 2, brakeD = v.v * v.v / (2 * 2.4) + 3;
    // ---- lines ahead: signals, zebras, junction entry
    let d = -v.s, l = lane, k = -1; const look = Math.max(14, brakeD + 14); v.ind = v.hz ? 2 : 0; let claimAt = null, red = false;
    for (;;) {
      if (l.kind === 'road') {
        if (l.signals) for (const g of l.signals) { const D = d + g.s - this.setback(l, g) - nose; const Dr = d + g.s - nose; if (Dr < -.8 || D > look + 25) continue; const st = this.net.signals[g.id].state(g.group), T = D > -.5 ? D : Dr;
          if (st === 'a' && Dr <= v.v * v.v / 6.5) v.go = g; else if (st === 'g' || v.go === g && st === 'r' && Dr > v.v * v.v / 7 + .6) v.go = null; if (st === 'r' && Dr < 0 && Dr > -.7 && v.v > .6 && v.ran !== g) { v.ran = g; this.stats.red++; }
          if ((st === 'r' || st === 'a') && v.go !== g || st === 'ra') { if (Dr > -.35) { if (st === 'ra' && v.v >= .5) continue; follow(T + .3, 0, .5, .8); why = why || 'red'; red = true; } } }
        for (const c of l.crossings) { const X = this.net.crossings[c.id]; if (!X || X.kind !== 'zebra' && X.signal !== null) continue; const D = d + c.s - X.width / 2 - 1.2 - nose; if (X.busy && D > -.6 && D < look + 10 && (D > v.v * v.v / 7 || v.v < .5)) { follow(D + .4, 0, .6, .9); why = why || 'zebra'; } }
      } else if ((red && v.v < .5 && l !== lane && this.unclaim(v, l), !(v.claim && v.claim.includes(l))) && l !== lane) {
        const pl = k > 0 ? v.path[k - 1] : lane, D = d - nose - .3 - (pl.kind === 'road' && !(pl.signals && pl.signals.length) ? this.setback(pl) : 0); if (D > look) break;
        if (l.turn === 'l' || l.turn === 'r') { if (!v.ind && D < 38) v.ind = l.turn === 'l' ? 1 : -1; }
        const eta = Math.max(0, D) / Math.max(v.v, 2); let ok = false;
        if (D < brakeD + 5 && !claimAt && !red && this.first(v, l, k)) { this.near = bus ? [bus] : []; ok = this.free(v, l, eta, D) && (conf(l, this.net).length < 1 && !narrow(v.path[k + 1] || l, this.net) || this.exitClear(v, l) || (v.why = 'exit', false)); if (ok) { (v.claim ||= []).push(l); let s = this.claims.get(l.id); if (!s) this.claims.set(l.id, s = new Set()); s.add(v); } }
        if (!ok) { claimAt = l; if (D < look) { const slow = l.yield === 'give' || l.yield === 'ring'; follow(Math.max(D, 0) + .25, 0, .5, slow ? 1 : .7); if (D < brakeD + 3) why = why || v.why; } }
      }
      if (l !== lane && (l.turn === 'l' || l.turn === 'r') && d < 40 && !v.ind) v.ind = l.turn === 'l' ? 1 : -1;
      d += l._len; if (d > look + 25 || ++k >= v.path.length) break; l = v.path[k];
    }
    if (v.still > 4 && v.claim && v.claim.length && lane.kind === 'road' && !v.claim.includes(v.prevLane)) this.drop(v);      // also one that appeared on this lane and so has no lane before it: it used to keep the junction shut through its whole red light
    if (lane.kind === 'turn' && (lane.turn === 'l' || lane.turn === 'r') && !v.ind) v.ind = lane.turn === 'l' ? 1 : -1;
    // ---- waiting at a junction for ages: others notice
    if (claimAt && v.v < .4 && (v.why === 'gap' || v.why === 'claim' || v.why === 'bus' || v.why === 'exit')) { v.wait += dt; if (v.wait > 14) for (const c of conf(claimAt, this.net)) this.begs.set(c, this.time + 1.5); } else if (v.v > 1) v.wait = 0;
    // ---- whatever is in the corridor
    const R = Math.max(16, v.v * 3.4 + 16), objs = this.hash.near(v.x + Math.cos(v.h) * R * .5, v.y + Math.sin(v.h) * R * .5, R * .62 + 6, _near); let lead = null, leadGap = 1e9;
    if (bus) objs.push(bus); for (const b of this.env.blocks) if ((b.x - v.x) ** 2 + (b.y - v.y) ** 2 < (R + b.len) ** 2) objs.push(b); for (const b of this.people) if ((b.x - v.x) ** 2 + (b.y - v.y) ** 2 < R * R) objs.push(b);
    const pts = this.corridor(v, R), n = pts.length / 3;
    for (const o of objs) {
      if (o === v || o === v.ghost || v.sq && o.lane === v.sq || v.finish && o === bus && bus.v < 1) continue; const dx = o.x - v.x, dy = o.y - v.y, ca = Math.cos(v.h), sa = Math.sin(v.h); if (dx * ca + dy * sa < -o.len / 2 - .5 && o.len < 7) continue;
      const cs = Math.cos(o.h), sn = Math.sin(o.h), m = Math.max(1, Math.round(o.len / Math.max(1.1, o.wid))), r = o.wid / 2, soft = o.person ? .35 : o === bus ? (v.thin > this.time && bus.v < .3 ? .06 : .28) : .16, W = v.wid / 2 + r + soft; let best = 1e9;
      const infl = o === bus && bus.pullOut && v.polite && !v.shift && Math.cos(v.h - bus.h) > .5 ? 1.5 : 0;   // room to pull out: from those coming up behind, not from those coming the other way
      for (let i = 0; i < m; i++) { const u = m === 1 ? 0 : (i / (m - 1) - .5) * (o.len - o.wid), cx = o.x + cs * u + sn * infl * .5, cy = o.y + sn * u - cs * infl * .5, WW = (W + infl * .5) ** 2; for (let j = 0; j < n; j++) { const q = pts[3 * j + 2]; if (q > best) break; const ex = pts[3 * j] - cx, ey = pts[3 * j + 1] - cy, e2 = ex * ex + ey * ey; if (e2 < WW) { const t = j < n - 1 ? j : j - 1, tx = (pts[3 * t + 3] - pts[3 * t]) / 1.25, ty = (pts[3 * t + 4] - pts[3 * t + 1]) / 1.25, g = q - ex * tx - ey * ty - r; if (g > nose - 1) best = Math.min(best, g); break; } } }
      if (best < 1e9) {
        let gap = best - nose; const al = Math.cos(o.h - v.h), vo = (o.v || 0) * al;
        if (al < -.3 && o.shift) gap -= 7; else if (al < -.3 && (o.v || 0) > .3) gap *= .5;                                         // closing head on
        if (gap < leadGap) { leadGap = gap; lead = o; } follow(gap, Math.max(0, vo), o.keep && al > .5 ? o.keep : o.person ? 2.2 : v.shift && v.shift.o === o ? .5 : o === bus ? (bus.atStop ? 6 : 2.8) : o.hz || o.block ? 6 : 1.8 + (v.id.charCodeAt(1) % 5) * .15); 
      }
    }
    const yd = v.yd = this.yieldTo(v, pts, n); if (yd < 1e8) { v.yielding = 1; if (yd < .4) { acc = Math.min(acc, v.v > .3 ? -5.5 : -1); } else follow(yd, 0, .3, .5); why = why || 'yield'; if (v.shift && v.shift.o !== bus) { v.shift = null; v.latT = v.bias; } } else v.yielding = 0;
    if (v.inWay === 2) this.giveRoom(v, dt); else if (v.inWay === 0 && v.gr) { v.gr = 0; if (!v.tk && !v.shift && !v.sq) v.latT = v.bias; }
    if (v.two === 1 && bus) this.hugKerb(v, bus, dt, a => { if (a < acc) acc = a; });
    if (v.shift && v.shift.o === bus && bus.v > .4) { const c = Math.cos(bus.h), s = Math.sin(bus.h), f = (v.x - bus.x) * c + (v.y - bus.y) * s; if (f < bus.len / 2 + v.len / 2 && v.v < bus.v + 4 && !(bus.v < 5 && this.alongside(v, bus) > 0 && this.wayPast(v, bus))) { const w = Math.max(0, bus.v - 3.5); if (v.v > w) acc = Math.min(acc, -3); why = why || 'dropback'; } }
    this.sides(v); v.beside = v.latT - v.lat > .4 && this.beside(v, objs); v.lead = lead; v.gap = leadGap; this.tuck(v, lead, leadGap, dt);
    if (lead && leadGap < 8 && !why) why = 'lead';
    if (v.back && !v.rev) v.back = false; if (bus && bus.v <= .1 && !bus.atStop && v.still > 2 && !(v.fav > this.time) && v.poke > this.time - 8 && !v.two) { v.poke = 0; v.back = true; const need = v.deep + .6; if (this.behind(v, need) > need - .2) { v.rev = need; v.still = 0; this.stats.drew = (this.stats.drew || 0) + 1; } else v.back = false; }      // the bus has stopped for our nose: draw it back in
    if (lead === bus && bus && v.still > 3 && bus.v < .1 && !bus.atStop && Math.abs(Math.cos(v.h - bus.h)) < .5 || v.thin > this.time && bus && bus.v < .3 && (bus.x - v.x) ** 2 + (bus.y - v.y) ** 2 < 130) v.thin = this.time + 4;      // half across in front of a bus that has stopped for us: on past it, close if need be
    this.passing(v, lead, leadGap, dt, bus, why);
    // ---- courtesy to a stag party of one: nobody sits for ever
    v.still = v.v < .25 ? v.still + dt : 0; v.reason = why; v.stuck = v.still && why !== 'red' && !(lead && lead.stuck === 0) ? (v.stuck || 0) + dt : 0; if (v.still > 6 && why !== 'red') this.unjam(v, lead, dt, why); else if (v.still === 0 && v.ghost && (++v.gt > 90) && !(v.gs && !v.ghost.dead && sat(v, v.ghost, SA).d > -.15)) { v.ghost = null; v.gs = false; } if (v.gs && v.ghost && v.v > 1.2) { v.v = 1.2; v.a = Math.min(v.a, 0); }
    if (v.still > 7 && lead && lead.id === 'bus' && !v.honked && this.R() < dt * .02) { v.honked = true; this.env.emit('honk', { x: v.x, y: v.y, id: v.id }); }
    // ---- move
    acc = clamp(acc, -6.5, 3); v.a = damp(v.a, acc, acc < v.a ? 12 : 5, dt); if (v.v < .3 && acc < .05) { v.v = Math.max(0, v.v - 2 * dt); if (v.v < .06) v.v = 0; v.a = Math.min(v.a, 0); } else v.v = Math.max(0, v.v + v.a * dt);
    v.brake = v.a < -.55 || v.v < .15 && v.still < 25; this.move(v, v.v * (dt - v.lazy), dt - v.lazy);
  }
  aim(v) { const hi = v.hi ?? 2, lo = v.shift ? -9 : v.lo ?? -9; const w = lo > hi ? (lo + hi) / 2 : clamp(v.latT, lo, hi); return v.beside || w > v.lat && !v.two && this.bus && this.alongside(v, this.bus) > 0 ? Math.min(v.lat, hi) : w; }      // level with the bus nobody moves over towards it, whatever the reason
  beside(v, objs) {                                                    // is somebody in the way of moving back in?
    const c = Math.cos(v.h), s = Math.sin(v.h); for (const o of objs) { if (o === v || Math.cos(o.h - v.h) < .5 && !o.person) continue; const dx = o.x - v.x, dy = o.y - v.y, f = dx * c + dy * s, l = -dx * s + dy * c; if (l > .3 && l < (o.wid + v.wid) / 2 + v.latT - v.lat && Math.abs(f) < (o.len + v.len) / 2 + (o.id === 'bus' ? 2 + o.v : 1)) return true; } return false;
  }
  corridor(v, R) {                                                     // points along the path ahead from the middle of the vehicle: x, y, distance
    const o = _pts; o.length = 0; let l = v.lane, s = v.s, k = 0, q = 0, lat = v.lat; const latT = this.aim(v), span = Math.max(5, Math.abs(latT - lat) * 2.1), st = 1.25;
    while (q < R) { if (s > l._len) { s -= l._len; l = v.path[k++]; if (!l) break; if (!l._cap) caps(l); continue; } l.line.at(s, V2); const e = Math.min(1, q / span), la = lat + (latT - lat) * e; o.push(V2.x - Math.sin(V2.h) * la, V2.y + Math.cos(V2.h) * la, q); s += st; q += st; }
    return o;
  }
  /* pull out round something that is not going to move: a bus at its stop, a hazard-lit car, a slow cyclist */
  passing(v, lead, gap, dt, bus, why) {
    // left standing half beside the bus, each waiting for the other: with the road clear all the way past, finish the overtaking; if not, and there is room behind, back out and let the bus go
    if (v.finish && !v.shift) v.finish = false; if (v.finish && v.v < .1 && v.still > 2.5 && !v.rev && bus && bus.v < .2 && this.behind(v, 3) > 1.8) { v.rev = 1.6; v.still = 0; v.latT = Math.min(v.latT, v.lat - .3); this.stats.nudged = (this.stats.nudged || 0) + 1; return; }      // wedged against its flank: back a little, straighten, on
    if (v.out && this.alongside(v, bus) < 0) { v.out = false; v.latT = v.bias; }
    if (bus && !v.two && v.v < .3 && bus.v < .2 && (!bus.atStop || bus.pullOut) && v.still > 3 && (bus.idle || 0) > 3 && !v.finish && (lead === bus || !lead || why === 'dropback' || why === 'yield')) { const a = this.alongside(v, bus);
      if (a > 0) { if (this.wayPast(v, bus)) { v.latT = Math.min(v.lat, this.offAt(v, bus) - bus.wid / 2 - v.wid / 2 - .6); v.shift = { o: bus, t: 0 }; v.look = 0; v.finish = true; this.stats.finished = (this.stats.finished || 0) + 1; return; }
        if (v.still > 4 && a < 1.3) { const need = a * bus.len + 2.5; if (this.behind(v, need) > need - .5 && this.backOff(v, need)) { v.shift = null; v.latT = v.lat; v.out = true; this.stats.backed = (this.stats.backed || 0) + 1; return; } } } }
    if (v.shift) {
      const o = v.shift.o, c = Math.cos(v.h), s = Math.sin(v.h), rel = (o.x - v.x) * c + (o.y - v.y) * s; v.shift.t += dt;
      if (o.v > 1.2 && o.two !== 1 && rel > -2 && !(o === bus && o.v < 5 && this.alongside(v, o) > 0 && this.wayPast(v, o))) { v.shift = null; v.latT = v.bias; v.look = -3; v.ind = 1; return; }
      if (lead && lead !== o && Math.cos(lead.h - v.h) < -.3 && gap < 26 && rel > (o.len + v.len) / 2 + .5) { v.shift = null; v.latT = v.bias; v.look = -4; v.ind = 0; return; }
      if (rel < -(o.len + v.len) / 2 - (o.two ? 2 : .8) - (o === bus ? 1.2 * Math.max(0, o.v) : 0) || o.dead || v.shift.t > 45) { v.shift = null; v.latT = v.bias; v.ind = v.two === 1 ? 0 : 1; } else if (rel > v.len / 2 + o.len / 2 - 2 && v.two !== 1) v.ind = -1; else v.ind = 0;
      return;
    }
    if (bus && lead !== bus && bus.v > .5 && (bus.x - v.x) ** 2 + (bus.y - v.y) ** 2 < 2500 || v.yielding || v.hug) return;
    if (!lead || lead.parked && !lead.hz && false) return; const slow = (lead.v || 0) < .4 ? 1 : lead.two === 1 && v.two !== 1 && lead.v < v.lane.limit * MPH * .72 ? 2 : 0; if (!slow || gap > 16 || lead.person) return;
    const al = Math.cos((lead.h || 0) - v.h); let ok = false;
    if (lead === bus) ok = bus.atStop && !bus.pullOut && bus.v < .2; else if (lead.block) ok = !lead.noPass; else if (lead.hz) ok = true; else if (slow === 2) ok = al > .7; else if (lead.two === 1) ok = lead.still > 2; else if (lead.hold) ok = true;
    if (!ok || v.lane.kind === 'turn') return; v.look = (v.look || 0) + dt; if (v.look < (slow === 2 ? .3 : 1.4 + (v.polite ? 1 : 0))) return;
    // room: to the end of the lane, past any line, and nothing coming the other way
    const c = Math.cos(v.h), s = Math.sin(v.h), rel = (lead.x - v.x) * c + (lead.y - v.y) * s, side = -(lead.x - v.x) * s + (lead.y - v.y) * c, need = rel + lead.len / 2 + v.len / 2 + 9; { let D = -v.s, l = v.lane, k = 0; for (;;) { for (const g of l.signals || _none) if (D + g.s > 0 && D + g.s < need + 6) return; for (const x of l.crossings) if (D + x.s > -2 && D + x.s < need + 6) return; D += l._len; if (D > need) break; l = v.path[k++]; if (!l || l.kind === 'turn' && (l.turn !== 's' || conf(l, this.net).length)) return; } }
    const L = v.lane.line.nearest(lead.x, lead.y, v.s + rel, 25), half = lead.wid / 2 * Math.abs(al) + lead.len / 2 * Math.abs(Math.sin((lead.h || 0) - v.h)), right = L.off - half - v.wid / 2 - (lead.two === 1 ? 1.05 : .6); if (right > v.lat - .1) { v.latT = Math.min(v.latT, right); v.shift = { o: lead, t: 0 }; return; }
    const out = -right, w = v.lane.width; if (out > 4.2) return; let sp = Math.max(5, Math.min(8, v.v + 3)), T = need / sp + 1.5; if (slow === 2) T = (need - lead.v * 2) / Math.max(1.6, sp - lead.v) + 2.5, sp = 8;
    if (out > w / 2 - v.wid / 2 + .35) {                                 // using the other side of the road: nothing may be coming
      const reach = need + T * 11, coming = o => { if (o === v || o === lead) return false; const ex = o.x - v.x, ey = o.y - v.y, f = ex * c + ey * s, l = Math.abs(-ex * s + ey * c); if (f < 0 || f > reach + o.len || l > 5 + f * .16) return false; const a = Math.cos(o.h - v.h); return a < -.2 ? (o.v > .3 || f < need + 6) : f < need + 2 && -ex * s + ey * c < v.lat - .8 && l < out + 2; };
      for (const o of this.v) if (coming(o)) return; if (bus && bus !== lead && coming(bus)) return; for (const o of this.env.blocks) if (coming(o)) return;
    }
    v.latT = right; v.shift = { o: lead, t: 0 }; v.look = 0;
  }
  /* how far our nose is along the bus we are passing: 0 = level with its tail, 1 = with its nose, more = beyond; -1 = not beside it */
  alongside(v, bus) { if (!bus) return -1; const c = Math.cos(bus.h), s = Math.sin(bus.h), dx = v.x - bus.x, dy = v.y - bus.y, f = dx * c + dy * s, l = -dx * s + dy * c; return Math.cos(v.h - bus.h) > .7 && l < -1 && l > -6 && f - v.len / 2 < bus.len / 2 + .5 ? Math.max(-1, (f + v.len / 2 + bus.len / 2) / bus.len) : -1; }
  /* nobody coming on the whole stretch until we are back in front of the bus, however fast they are */
  wayPast(v, bus) {
    const c = Math.cos(v.h), s = Math.sin(v.h), rel = (bus.x - v.x) * c + (bus.y - v.y) * s, need = Math.max(0, rel + (bus.len + v.len) / 2 + 3 + 2 * bus.v), T = need / 5 + (v.v < 2 ? 2 : 1), coming = o => { if (o === v || o === bus) return false; const ex = o.x - v.x, ey = o.y - v.y, f = ex * c + ey * s, l = Math.abs(-ex * s + ey * c); if (f < 0 || l > 4 + f * .16) return false; const a = Math.cos(o.h - v.h); return a < -.2 ? f < need + 5 + Math.max(o.v || 0, 3) * T : l < 1.6 && (o.v || 0) < 2 && f < need + 2; };
    { let D = -v.s, l = v.lane, k = 0; while (l && D < need) { for (const g of l.signals || _none) if (D + g.s > 0 && D + g.s < need + 2) return false; D += l._len; l = v.path[k++]; } }      // a light so near that we might have to stop beside it
    for (const o of this.v) if (coming(o)) return false; for (const o of this.env.blocks) if (coming(o)) return false; return true;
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
    v.hug = 1; if (v.shift) { v.shift = null; } const w = v.lane.kind === 'road' ? v.lane.width / 2 : 1.4; v.latT = Math.max(v.bias, w - .42); if (f < 22) cap(v.v > 2.2 ? -1.6 : f < 14 ? -1.2 : 0);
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
    const c = Math.cos(v.h), s = Math.sin(v.h); let free = Math.min(most, v.s + (v.meet || v.back ? v.hist.reduce((q, l) => q + l._len, 0) : 0) - v.wb / 2 - .5); const all = this.hash.near(v.x - c * (most - 2), v.y - s * (most - 2), most + 4, []); if (this.bus) all.push(this.bus);
    for (const o of all) { if (o === v) continue; const dx = o.x - v.x, dy = o.y - v.y, f = -(dx * c + dy * s), l = Math.abs(-dx * s + dy * c); if (o === this.bus && l > (o.wid + v.wid) / 2 + .1 && this.alongside(v, o) > 0) continue; if (f > 0 && l < (o.wid + v.wid) / 2 + .4) free = Math.min(free, f - (o.len + v.len) / 2 - 1.2); }
    for (const o of this.people || _none) { const dx = o.x - v.x, dy = o.y - v.y, f = -(dx * c + dy * s); if (f > 0 && f < 12 && Math.abs(-dx * s + dy * c) < 2) return 0; } return free;
  }
  backOff(v, most = 9) { if (v.rev || v.lane.kind !== 'road' || v.s < 6 || v.revs > 2) return false; const free = this.behind(v, most); if (free < 3) return false; v.rev = free; v.revs = (v.revs || 0) + 1; v.still = 0; return true; }
  inFront(v) { const b = this.bus; if (!b) return false; const dx = v.x - b.x, dy = v.y - b.y, c = Math.cos(b.h), s = Math.sin(b.h), f = dx * c + dy * s; return f > 0 && f < 25 && Math.abs(dy * c - dx * s) < 6; }
  /* one stands in the junction and cannot get on for o, and o waits for that very junction (or both wait for the same few metres): after a long wait o goes back a little, or if it has no room v goes past it at walking pace. Never one that queues ahead on v's own way */
  knot(v, lead, why) {
    if (v.lane.kind !== 'turn' || v.two || v.ghost && why !== 'claim' || v.rev || v.phys || v.still < 45 || why && why !== 'lead' && why !== 'claim' && why !== 'behind') return false; let o = lead;
    if (why === 'claim' || !o) { o = v.by && !v.by.dead && Math.hypot(v.by.x - v.x, v.by.y - v.y) < 9 ? v.by : null; const t = v.path.find(l => l.kind === 'turn' && !(v.claim && v.claim.includes(l))); if (t && why === 'claim') for (const id of conf(t, this.net)) for (const q of this.claims.get(id) || _none) if (q !== v && q.still > 45 && Math.hypot(q.x - v.x, q.y - v.y) < 16) o = q; }
    if (!o || !o.lane || o.id === 'bus' || o.two || o.phys || o.hold || o.block || o.rev || o.still < 45 || o.lane === v.lane || v.path.includes(o.lane) || o.reason && o.reason !== 'claim' && o.reason !== 'red' && o.reason !== 'lead' && o.reason !== 'behind') return false; for (let q = o, n = 0; q && n++ < 12; q = q.lead) if (q.id === 'bus' || q.person) return false;
    const S = this.stats; S.knots = (S.knots || 0) + 1; this.drop(o); o.after = this.time + 9; o.back = true; const room = this.behind(o, 7); if (room > 3) { o.rev = room; o.still = 0; S.reversed++; } else { o.back = false; v.ghost = o; v.gs = true; v.gt = 0; S.resolved++; S.ghosted++; } return true;
  }
  unjam(v, lead, dt, why) {
    const S = this.stats; if (this.knot(v, lead, why)) return;
    if (lead && lead.lead === v && !v.ghost && !v.rev && !lead.rev && lead.still > 4) { v.tk = lead.tk = null; if (this.backOff(v)) { S.reversed++; return; } if (this.env.hidden(v) || v.id > lead.id && v.still > 40) { v.ghost = lead; v.gt = 0; S.resolved++; S.ghosted++; } return; }           // nose to nose, or each in the other's way
    if (lead && lead.by === v && !lead.reason && !lead.lead && lead.lane && !lead.ghost && !v.rev && !lead.rev && lead.still > 8 && v.still > 8 && lead.v < .1) { if (this.backOff(v)) { S.reversed++; return; } if (!v.two && !lead.two && Math.min(v.still, lead.still) > (this.inFront(v) ? 21 : 15)) { lead.ghost = v; lead.gs = true; lead.gt = 0; S.resolved++; S.ghosted++; return; } }           // one follows the other, and that one is stuck against its corner: the one in front goes, at walking pace, later if the bus stands right behind
    if (v.still > 20 && lead && lead.parked && !lead.alarmed && !v.ghost) { v.ghost = lead; v.gt = 0; S.resolved++; return; }
    if (why === 'claim' && v.still > 25) { const t = v.path.find(l => l.kind === 'turn' && !(v.claim && v.claim.includes(l))); if (t) { for (const id of conf(t, this.net)) { const c = this.claims.get(id); if (c) for (const o of c) if (o.still > 15 && o.v < .1 && o.lane !== this.net.lanes.get(id)) this.drop(o); } } }
    if (v.still > 32 && lead && lead.id !== 'bus' && !lead.person && !lead.block && !lead.hold) { let r = lead, n = 0; while (r && r.lead && n++ < 30 && r !== v) r = r.lead; const legit = r && (r.reason === 'red' || r.id === 'bus' || r.reason === 'zebra' || r.person || r.block || r.hold); if (!legit) { if (this.env.hidden(v)) { S.resolved++; v.gone = true; } else if (v.still > 45 && r === v && !v.ghost) { v.ghost = lead; v.gt = 0; S.resolved++; } } }
    if (v.still > 25 && this.env.hidden(v) && v.by && !why) { S.resolved++; v.gone = true; }
    if (v.still > 75 && this.env.hidden(v) && why !== 'red') { S.resolved++; v.gone = true; }
    if (v.still > 60 && (why === 'exit' || why === 'gap' || why === 'bus') && !v.shove) { v.shove = true; v.still = 10; }
  }
  /* last line of defence: never take a step that puts this vehicle (further) into another one or into the bus */
  blocked(v, ds) {
    const c = Math.cos(v.h), s = Math.sin(v.h), dl = clamp(this.aim(v) - v.lat, -1, 1) * Math.min(.05, Math.abs(ds) * .5), g = ds + Math.sign(ds) * .1; PR.x = v.x + c * g - s * dl; PR.y = v.y + s * g + c * dl; PR.h = v.h + (v.steer || 0) * ds / v.wb; PR.len = v.len; PR.wid = v.wid;
    const try1 = (o, m) => { if (o === v || o === v.ghost || o.dead) return false; const d = sat(PR, o, SA).d; return d > -m && d > sat(v, o, SB).d + 1e-4; };
    if (this.bus && try1(this.bus, v.thin > this.time ? .02 : .12)) return true; for (const o of this.hash.near(v.x, v.y, v.len / 2 + 1.2, _n2)) if (try1(o, -.1 - clamp((v.still - 9) * .02, 0, .3))) { v.by = o; return true; } for (const o of this.env.blocks) if ((o.x - v.x) ** 2 + (o.y - v.y) ** 2 < 144 && try1(o, .04)) return true; return false;
  }
  move(v, ds, dt) {
    if (ds && this.blocked(v, ds)) { ds = 0; v.v = 0; v.a = 0; v.stops = (v.stops || 0) + 1; }
    v.s += ds; while ((v.meet || v.back) && v.s < 0 && v.hist.length) { v.path.unshift(v.lane); v.lane = v.hist.shift(); caps(v.lane); v.s += v.lane._len; }
    while (v.s > v.lane._len) { const n = v.path.shift(); if (!n) { v.s = v.lane._len; v.gone = true; break; } v.s -= v.lane._len; v.prevLane = v.lane; v.hist.unshift(v.lane); if (v.hist.length > 4) v.hist.pop(); v.lane = n; v.path.length < 2 && this.extend(v); if (v.two || true) { const nb = v.two ? Math.max(0, n.width / 2 - (v.two === 1 ? .75 : 1.2)) : v.bias; v.bias = nb; if (!v.shift && !v.sq && !v.tk) v.latT = nb; } }
    if (v.claim && v.claim.length) for (let i = v.claim.length - 1; i >= 0; i--) { const c = v.claim[i]; if (c !== v.lane && !v.path.includes(c)) { if (!(v.lane.kind === 'road' && v.s < v.len / 2 + .5 && v.prevLane === c)) { v.claim.splice(i, 1); const s = this.claims.get(c.id); if (s) { s.delete(v); if (!s.size) this.claims.delete(c.id); } } } }
    const rate = Math.abs(v.v) < .05 ? 0 : Math.min(1.7, .48 * Math.abs(v.v) + .02) * dt;      /* a standing car does not move sideways: it used to turn into the side of a bus that stood beside it, 2 cm a second */ v.lat += clamp(this.aim(v) - v.lat, -rate, rate);
    // both axles on the path
    let l = v.lane, s = v.s + v.wb / 2, k = 0; while (s > l._len && v.path[k]) { s -= l._len; l = v.path[k++]; if (!l._cap) caps(l); }
    const back = v.meet && ds < 0, lf = back ? v.latF = damp(v.latF ?? v.lat, v.lat, Math.min(6, Math.abs(v.v) / v.wb), dt) : v.lat; if (back) v.latR = v.lat;   /* going backwards the tail leads */
    l.line.at(s, V2); const fx = V2.x - Math.sin(V2.h) * lf, fy = V2.y + Math.cos(V2.h) * lf, fh = l.line.smoothHeading(s, 1.5); l = v.lane; s = v.s - v.wb / 2; k = 0; while (s < 0 && v.hist[k]) { l = v.hist[k++]; s += l._len; }
    let bx = 0, by = 0; if (s < 0) { bx = Math.cos(l.line.at(0, V2).h) * s; by = Math.sin(V2.h) * s; } l.line.at(s, V2); const lr = v.latR = damp(v.latR ?? v.lat, v.lat, Math.min(6, Math.abs(v.v) / v.wb), dt), gx = V2.x + bx - Math.sin(V2.h) * lr, gy = V2.y + by + Math.cos(V2.h) * lr, h = Math.atan2(fy - gy, fx - gx);
    v.steer = damp(v.steer, clamp(wrapAngle(fh - h) * 1.6, -.6, .6), 8, dt); v.turnIn = v.turnIn ? damp(v.turnIn, 0, Math.min(3, Math.abs(v.v) * .6), dt) : 0; v.h = h + v.turnIn; v.x = (fx + gx) / 2; v.y = (fy + gy) / 2; v.roll += ds / v.R;
  }
}
const _none = [], _near = [], _n2 = [], _pts = [];
const _origNear = Hash.prototype.near; Hash.prototype.near = function (x, y, r, out) { if (out) out.length = 0; return _origNear.call(this, x, y, r, out || []); };

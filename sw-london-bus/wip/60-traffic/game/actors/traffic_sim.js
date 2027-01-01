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

/* empties an array and keeps its memory: length = 0 gives it back and the next push has to ask for it again */
const empty = a => { while (a.length) a.pop(); };

export class Hash {
  constructor() { this.m = new Map(); this.used = []; }
  add(o) { const k = key(o.x, o.y); let a = this.m.get(k); if (a) { if (!a.length) this.used.push(a); a.push(o); } else { this.m.set(k, a = [o]); this.used.push(a); } }
  del(o, k = key(o.x, o.y)) { const a = this.m.get(k), i = a ? a.indexOf(o) : -1; if (i >= 0) a.splice(i, 1); }
  clear() { for (const a of this.used) empty(a); empty(this.used); if (this.m.size > 3000) this.m.clear(); }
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
const face0 = (S, v, lead) => S.out && lead && lead === S.bus && Math.cos(v.h - lead.h) < -.5;      // nobody squeezes past a bus that is out in the lane
function narrow(l, net) {
  if (l._opp !== undefined) return l._opp; l._opp = null; if (l.kind !== 'road' || l.oneway || l.line.length < 8) return null; const o1 = {}, L = l.line; let b = 2.3;
  for (const u of [.25, .5, .75]) { const p = L.at(L.length * u, o1), h = L.smoothHeading(L.length * u, 3); for (const o of net.lanesNear(p.x, p.y, 4)) { if (o === l || o.kind !== 'road') continue; const q = o.line.nearest(p.x, p.y), d = Math.hypot(q.x - p.x, q.y - p.y); if (d < b && Math.cos(o.line.smoothHeading(q.s, 3) - h) < -.8) { b = d; l._opp = o; } } }
  return l._opp;
}

/* how many ways out a roundabout has, going round from lane l; 0 if it does not close */
function ringArms(l, N) {
  if (l._arms !== undefined) return l._arms; let c = l, n = 0; for (let i = 0; i < 40; i++) { if (c.next.length > 1) n++; let q = null; for (const id of c.next) { const t = N.get(id), o = t && N.get(t.to); if (o && o.ring) { q = o; break; } } if (!q) return 0; if (q === l) return l._arms = n; c = q; } return l._arms = 0;
}

/* what it takes to keep behind something gap metres ahead that does vl; acc if that is less */
function brakeFor(v, A, f, acc, gap, vl, s0, T) { const ss = s0 + Math.max(0, v.v * T + v.v * (v.v - vl) / (2 * Math.sqrt(A * 2))), g = Math.max(gap, .15), a = A * (1 - Math.min(1, f * f * f * f) - (ss / g) * (ss / g)); return a < acc ? a : acc; }
/* how far along the path o is, taken as a row of m circles; 1e9 if it is not in the way */
function reach(pts, n, o, m, r, W, infl, cs, sn, nose) {
  let best = 1e9; for (let i = 0; i < m; i++) { const u = m === 1 ? 0 : (i / (m - 1) - .5) * (o.len - o.wid), cx = o.x + cs * u + sn * infl * .5, cy = o.y + sn * u - cs * infl * .5, WW = (W + infl * .5) ** 2; for (let j = 0; j < n; j++) { const q = pts[3 * j + 2]; if (q > best) break; const ex = pts[3 * j] - cx, ey = pts[3 * j + 1] - cy, e2 = ex * ex + ey * ey; if (e2 < WW) { const t = j < n - 1 ? j : j - 1, tx = (pts[3 * t + 3] - pts[3 * t]) / 1.25, ty = (pts[3 * t + 4] - pts[3 * t + 1]) / 1.25, g = q - ex * tx - ey * ty - r; if (g > nose - 1) best = Math.min(best, g); break; } } }
  return best;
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

/* which way the bus points when the middle of its wheelbase is at s on its drive line: the rear axle rolls after it, so in a bend the body lags behind the line (20 degrees in the tightest),
   and its front corner swings out by as much as 2.5 m. One value every half metre, worked out once for each line */
function trail(D) {
  const n = Math.ceil(D.length * 2) + 1, H = new Float32Array(n); let a = D.at(0, V3), x = a.x, y = a.y, h = D.smoothHeading(0);
  for (let i = 0; i < n; i++) { H[i] = h; const p = D.at(Math.min(D.length, (i + 1) / 2), V3), dx = p.x - x, dy = p.y - y, l = Math.hypot(dx, dy); if (l > .01) h += (dy * Math.cos(h) - dx * Math.sin(h)) / 2.9; x = p.x; y = p.y; }
  return D._trail = H;
}
/* the bus's body at s on its drive line, off metres to the left of it */
export function busPose(D, s, off, b, o) {
  const H = D._trail || trail(D), i = clamp(s * 2, 0, H.length - 1.001), k = i | 0, h = H[k] + (H[k + 1] - H[k]) * (i - k), p = D.at(clamp(s, 0, D.length), V3), t = D.smoothHeading(clamp(s, 0, D.length)), mid = b.mid || 0;
  o.x = p.x + Math.cos(h) * mid - Math.sin(t) * off; o.y = p.y + Math.sin(h) * mid + Math.cos(t) * off; o.h = h; o.len = b.len; o.wid = b.wid; o.s = s; return o;
}
const V3 = {}, V4 = {}, SA = {}, SB = {}, PR = {}, PO = {}, ARM = { x: 0, y: 0, h: 0, len: .8, wid: 3.05 };
const inRect = (r, x, y, m) => { const dx = x - r.x, dy = y - r.y, c = r.c, s = r.q; return Math.abs(dx * c + dy * s) < r.len / 2 + m && Math.abs(-dx * s + dy * c) < r.wid / 2 + m; };

/* Lights in bends so tight that the bus needs the other lane: how far before the signal cars stop, by lane: [m, x, y of the signal]. From the ground the bus really sweeps, not from its route line, as its body turns in later (tools/cars_setback.mjs):
   Richmond Road leaves .4 m beside the mirrors of a bus next to a van; Hill Street .15 m, there is no room for more. The painted lines go with them. */
const BACK = { 5726: [12, 1282, 2754], 5189: [11, 1669, 3260] };
const PW = {};
export class Sim {
  /* env: {net, bus() -> obstacle|null, busAhead() -> [{x,y,t}...], people(x,y,r) -> [], blocks: Set of static obstacles, emit(name, data)} dims: name -> {len, wid, wb, front} */
  constructor(env, dims, seed = 7) { this.cut = 1e9; this.cap = a => { if (a < this.cut) this.cut = a; }; this.env = env; this.net = env.net; this.dims = dims; this.v = []; this.hash = new Hash(); this.R = rng(seed); this.time = 0; this.claims = new Map(); this.begs = new Map(); this.urge = new Map(); this.byLane = new Map(); this.nid = 1; this.tick = 0; this.end = null; this.ring = false; this.trying = false; this.giver = null; this.stats = { spawned: 0, resolved: 0, red: 0, reversed: 0, ghosted: 0 }; this.names = Object.keys(KINDS).filter(k => dims[k]); this.sum = this.names.reduce((a, k) => a + KINDS[k][0], 0); }
  pick(hour = 12, cls = 3) { for (let t = 0; t < 6; t++) { let r = this.R() * this.sum, k; for (k of this.names) if ((r -= KINDS[k][0]) <= 0) break; if (k === 'bus' && cls > 3) continue; if ((hour < 6.5 || hour > 21) && /tipper|lorry|cyclist2/.test(k)) continue; if (hour > 19 && k === 'tipper') continue; return k; } return 'hatch'; }
  /* a lane may be closed while the player drives certain routes, because their line sweeps across it (closed: in the net). n is a turn lane */
  shut(l) { return !!(l && l.closed && l.closed.includes(this.env.routeId)); }
  barred(l, n, to, v) {
    const N = this.net.lanes; if (this.shut(to) || to && to.closed && v && v.big) return true;
    if (n.turn !== 's' && to) for (const id of to.prev || _none) { const t = N.get(id), f = t && t !== n && t.from !== undefined ? N.get(t.from) : null; if (f && f.closed && f !== l && t.turn === n.turn && !this.shut(f)) return true; }      // there is a lane of its own for this turn
    if (v && v.big && n.turn === 'l' && l.next.length > 1) { const e = n.line.at(n.line.length, V4); for (const q of this.net.lanesNear(e.x, e.y, 9)) if (q.closed && !this.shut(q)) return true; }      // a long vehicle would swing into the queue there
    return false;
  }
  nextLane(l, v) {                                                     // weighted choice at the end of a lane
    const N = this.net.lanes, opt = []; let sum = 0; const arms = l.ring && l.next.length > 1 ? ringArms(l, N) : 0;
    for (const id of l.next) { const n = N.get(id); if (!n) continue; if (l.kind === 'road' && !(n.to === undefined || N.get(n.to))) continue; const to = n.to !== undefined ? N.get(n.to) : n; if (l.kind === 'road' && this.barred(l, n, to, v)) continue; let w = 1;
      if (n.turn === 's') w = 5; else if (n.turn === 'u') w = .0001; else if (n.turn === 'r') w = 1.1; if (to) { if (to.route) w *= 2.2; if (to.name && to.name === l.name) w *= 2; if (v && v.big && !to.route) w *= .02; const op = narrow(to, this.net); if (op) { w *= .5; if (this.held1(op)) w *= .02; } if (!to.next.length) w *= .15; if (to.left != null && to.next.some(q => N.get((N.get(q) || _none).to)?.name === 'Clifford Avenue')) w *= 1.7; }      // the South Circular: the longer queue stands in the right lane
      if (to && to.closed) w *= .22; if (arms && to && to.ring) { w = v && v.rx >= arms - 2 ? 1e-6 : 2.2; } opt.push([n, w]); sum += w; }
    if (!sum) return null; let r = this.R() * sum, g = opt[opt.length - 1][0]; for (const [n, w] of opt) if ((r -= w) <= 0) { g = n; break; } if (arms && v) { const to = N.get(g.to); v.rx = to && to.ring ? (v.rx || 0) + 1 : 0; } return g;
  }
  held1(op, v) { if (!op) return false; if (this.byLane) for (const o of this.byLane.get(op) || _none) if (o !== v) return true; for (const id of op.prev || _none) { const c = this.claims.get(id); if (c && c.size) return true; } return false; }
  spawn(kind, lane, s, o = {}) {
    const d = this.dims[kind]; if (!d || this.shut(lane) && !o.force) return null; const op = narrow(lane, this.net); if (op && !o.force && (this.held1(op) || this.v.some(q => q.lane === op))) return null; const p = lane.line.at(s), h = lane.line.smoothHeading(s, 3), q = this.R;
    const v = { id: 'v' + this.nid, nid: this.nid++, kind, x: p.x, y: p.y, h, len: d.len, wid: d.wid, wb: d.wb, R: d.R || .33, two: KINDS[kind] && KINDS[kind][1] || 0, big: d.len > 5.5, v: 0, a: 0, parked: false, lane, s, path: [], hist: [], lat: 0, latT: 0, leans: 0, rel: false, turnOf: null, owait: 0, swaps: 0, cour: 0, cour0: -99, tall: (d.ht || 0) > 1.95, ind: 0, brake: false, steer: 0, roll: q() * 6, t: 0, still: 0, wait: 0, claim: null, shift: null, pf: .90 + q() * .16, polite: q() < .62, T: .9 + q() * .7, acc: d.len > 5.5 ? 1.1 : 1.5 + q() * .6, honk: 0, why: '', owe: 0, lazy: 0, tk: null, tt: 0, sq: null, rev: 0, revs: 0, hi: 2, lo: -9, latR: NaN, lead: null, gap: 1e9, look: 0, reason: '', stuck: 0, phys: null, shunted: 0, turnIn: 0, yielding: 0, inWay: 0, gr: 0, hug: 0, stops: 0, mass: 0, hit: null, push: null, dent: null, by: null, ghost: null, gt: 0, ex: '', rep: null, go: null, ran: null, prevLane: null, gone: false, dead: false, px: p.x, py: p.y, pt: 0, go1: 0, go2: 0, chk: 0, part: 0, mg: 0, mgX: 0, hold: false, hz: false, shove: false, beside: false, honked: false, top: 0, bias: 0, z: 0, zf: 0, zr: 0, pitch: 0, lean: 0, gpu: -1, lod: -1,
      /* every field a car ever gets is here from birth: cars that grow fields in different orders are different types to the engine, which then throws its fast version of drive() away over and over. NaN stands for 'not yet' and behaves like undefined in every comparison */
      yd: NaN, dbT: NaN, goT: NaN, revT: NaN, out: false, yT: 0, slip: NaN, slipD: 0, slipOn: false, nose: NaN, fav: NaN, thin: NaN, poke: NaN, deep: 0, hitB: NaN, gave: 0, latF: NaN, kbAt: -9, kb: 0, kbs: 0, hugT: 0, tail: 0, loAt: NaN, askT: 0, dbx: undefined, dby: 0, db2: false, back: false, meet: undefined, keep: 0, went: null, lets: null, lout: null, finish: false, gs: false, tb: false, offL: null, rx: 0,
      scripted: false, force: false, noPass: false, paint: undefined, metal: undefined, plate: undefined, dirt: undefined, dirty: undefined, phase: undefined, late: undefined, mesh: undefined, mesh2: undefined, cell: undefined, lit: undefined, sev: undefined, restT: undefined, waitFor: undefined, honkAt: undefined, honkT: undefined, alarm: undefined, alarmT: undefined, off: undefined, ...o };
    if (v.two === 1) { v.acc = 1; v.top = 4.2 + q() * 2.6; } v.bias = v.two ? Math.max(0, lane.width / 2 - (v.two === 1 ? .75 : 1.2)) : (q() - .5) * .3; v.lat = v.latT = v.bias;
    v.x += -Math.sin(h) * v.lat; v.y += Math.cos(h) * v.lat; v.v = o.v ?? lane.limit * MPH * .7; v.pt = this.time; v.px = v.x; v.py = v.y; this.v.push(v); this.hash.add(v); this.extend(v, true); this.stats.spawned++; return v;
  }
  remove(v) { this.drop(v); const i = this.v.indexOf(v); if (i >= 0) this.v.splice(i, 1); v.dead = true; if (this.onRemove) this.onRemove(v); }
  extend(v, fresh = false) { let L = v.lane._len ?? (caps(v.lane), v.lane._len), d = L - v.s; let l = v.lane; for (const p of v.path) { caps(p); d += p._len; l = p; } while (d < 90 && v.path.length < 9) { if ((fresh || d > 45) && l.rank && l.next.length < l.rank.length) break; /* the map beyond is still loading: choose when all ways on are known */ const n = this.nextLane(l, v); if (!n) break; caps(n); v.path.push(n); d += n._len; l = n; } }
  unclaim(v, l) { const i = v.claim ? v.claim.indexOf(l) : -1; if (i < 0) return; v.claim.splice(i, 1); const s = this.claims.get(l.id); if (s) { s.delete(v); if (!s.size) this.claims.delete(l.id); } }   // a car waiting at a red light keeps nothing beyond it
  drop(v) { if (v.claim) { for (const c of v.claim) { const s = this.claims.get(c.id); if (s) { s.delete(v); if (!s.size) this.claims.delete(c.id); } } v.claim = null; } }

  /* may v enter turn lane t now? eta: seconds until it gets there */
  /* o holds the junction but has stood in it for 8 s, and so has v, which waits for it: nobody would ever decide. If o's body is clear of v's way, v goes, one car every 4 s, and whoever could not use its turn waits 20 s for the next. If the bus waits for v, a few metres forward will do */
  stale(v, t, o) {
    if (v.lane.kind !== 'turn' || !(v.still > 8 && o.still > 8) || o.v > .05 || o.rev || o.phys || this.went > this.time && this.goer !== v) return false;
    const L = t.line, r = v.wid / 2 + .35, u0 = Math.max(0, L.nearest(v.x, v.y).s + 1), B = this.bus, w = this.wf, enough = B && B.waitsFor === v.id && w && w.id !== null && this.time - w.t > 12 ? u0 + v.len / 2 + 2.5 : 1e9; for (const q of this.hash.near(v.x, v.y, t._len + 12, [])) { if (q === v || q.parked) continue; if (q.v > .3 && q.lane && q.lane.kind === 'turn') return false; const c = Math.cos(q.h), s = Math.sin(q.h); for (let u = u0; u <= t._len && u < enough; u += 1) { const a = L.at(u, V4), dx = a.x - q.x, dy = a.y - q.y; if (Math.abs(dx * c + dy * s) < q.len / 2 + r && Math.abs(-dx * s + dy * c) < q.wid / 2 + r) return false; } }
    if (this.goer !== v || !(this.went > this.time)) { if (v.goT > this.time - 20) return false; v.goT = this.time; this.goer = v; this.went = this.time + 4; this.stats.decided = (this.stats.decided || 0) + 1; } return true;
  }
  free(v, t, eta, dist) {
    if (v.go1 || v.go2) return true; if (v.after > this.time) { v.why = 'claim'; return false; } const N = this.net.lanes, mine = v.claim; let run = 0;
    const begs = v.wait > 9;
    /* lets someone go who has waited long: decided on the way to the line and then kept to, for 6 s at most. It used to lapse 7 m before the line, still rolling: ten cars in a row slowed down for a right turn and drove on all the same, a whole green long */
    const nice = v.polite && (v.cour > this.time ? this.time - v.cour0 < 6 && dist > v.v * v.v / 6 - .3 : dist > 7 && this.time - v.cour0 > 20);
    /* and somebody who has waited 25 s is let go by everybody who can still stop, from both sides at once, for up to 12 s: turning right out of a side road into two full lanes it took the polite ones on either side at the same moment, and that could last for minutes */
    const urged = this.urge.size > 0 && (v.cour > this.time ? this.time - v.cour0 < 12 && dist > v.v * v.v / 6 - .3 : dist > Math.max(2, v.v * v.v / 5) && this.time - v.cour0 > 20);
    for (const id of conf(t, this.net)) {
      const c = N.get(id); if (!c) continue; const cl = this.claims.get(id);
      if (cl) for (const o of cl) if (o !== v && !(mine && mine.includes(c)) && !this.stale(v, t, o)) { v.why = 'claim'; return false; }
      if (t.yield === 'signal' && c.yield === 'signal' && c.signal && t.signal && c.signal.id === t.signal.id && (c.signal.group !== t.signal.group)) continue;
      const pr = c.prio - t.prio, ring = t.yield === 'ring'; if (pr < 0 || pr === 0 && !(t.turn === 'r' && c.turn !== 'r') && !ring) { if (!(this.begs.get(id) && nice || urged && this.urge.get(id))) continue; }
      if (pr <= 0 && !ring && (this.begs.get(id) && nice || urged && this.urge.get(id))) { if (!(v.cour > this.time)) v.cour0 = this.time; v.cour = this.time + .5; v.why = 'courtesy'; return false; }
      const from = N.get(c.from); if (!from) continue; const need = (3.2 + t._len / 5 + v.len / 6) * (begs ? .62 : 1);
      for (const o of this.byLane.get(from) || []) { if (o === v || o.path[0] !== c) continue; const d = from._len - o.s - o.len / 2; if (ring && c.yield === 'ring' && c.to === t.to && v.lane.id === t.from) { const w = v.wait - o.wait, e = v.lane._len - v.s - v.len / 2 - d; if (w > 8 || w >= -8 && (e < -.5 || e <= .5 && v.nid < o.nid)) continue; }   // two entry lanes that merge: who has waited clearly longer goes first, else the nearer to the line, level ones by number: never undecided
        if (o.still > 1.5 && d > 2.5 || o.still > 6 || o.cour > this.time && o.v < 2.5) continue; if (d / Math.max(o.v, 2.5) < need) { v.why = 'gap'; return false; } }
      for (const pid of from.prev || []) { const p = N.get(pid); if (!p || from._len > 45) continue; for (const o of this.byLane.get(p) || []) if (o !== v && o.path[1] === c && (from._len + p._len - o.s) / Math.max(o.v, 3) < need) { v.why = 'gap'; return false; } }
    }
    if (this.sweep.length && !(v.fav > this.time && this.bus.v < 1)) { const L = t.line, m = v.wid / 2 + .5, bus = this.bus, ahead = Math.cos(v.h - bus.h) > .8 && (v.x - bus.x) * Math.cos(bus.h) + (v.y - bus.y) * Math.sin(bus.h) > (bus.len + v.len) / 2, R0 = this.env.route, lag = (v.x - bus.x) * Math.cos(bus.h) + (v.y - bus.y) * Math.sin(bus.h) - (bus.len + v.len) / 2,
      fits = !R0 || lag > Math.max(0, bus.v - Math.max(v.v, 2)) ** 2 / 4 + Math.max(0, bus.v - Math.max(v.v, 2)) * 2 + 4 || Math.abs(R0.nearest(v.x, v.y, bus.s, 90).off) < 1.5, nl = t.turn === 's' ? 0 : v.len / 2 - .2;      /* fits: joining in front of it, is there room at the speed it comes? Or already on its line. nl: in a bend the nose reaches further out than the middle */      // all of it in front of our nose and going our way: a short join between two lanes may point askew
      if ((bus.x - v.x) ** 2 + (bus.y - v.y) ** 2 < 6400) for (let s = 0; s <= t._len; s += 2) { const a = L.at(s, V2); for (const r of this.sweep) if ((a.x - r.x) ** 2 + (a.y - r.y) ** 2 < 60 && (inRect(r, a.x, a.y, m) || nl && inRect(r, a.x + Math.cos(a.h) * nl, a.y + Math.sin(a.h) * nl, .7))) { if (fits && (Math.cos(a.h - r.h) > .8 || t.turn === 's' && ahead) && Math.cos(v.h - r.h) > .8 && (v.x - bus.x) * Math.cos(bus.h) + (v.y - bus.y) * Math.sin(bus.h) > 0) continue; if (r.t > eta + (t._len + v.len) / 4 + 2) continue; v.why = 'bus'; return false; } } }
    return true;
  }
  /* giving way with the bus close behind and coming the same way: wait at the line, not three metres over it, where the nose is beside the line of the bus */
  atLine(v, l, D) {
    if (l.yield !== 'ring' && l.yield !== 'give' || D < v.v * v.v / 7 - .2 || v.go1 || v.go2) return false; const b = this.bus, R = this.env.route; if (!R || (b.x - v.x) ** 2 + (b.y - v.y) ** 2 > 4900 || Math.cos(b.h - v.h) < .7 || (v.x - b.x) * Math.cos(b.h) + (v.y - b.y) * Math.sin(b.h) < 0) return false;
    if (l._rtFor !== R) { l._rtFor = R; const e = l.line.at(l._len, {}), n = R.nearest(e.x, e.y); l._rt = Math.abs(n.off) < 2.5; } return l._rt;
  }
  /* out of a side road or into a roundabout, slowly, with the bus coming past: the turn was promised to us when the bus was still far off. If we are not in its way yet and would be in a moment, it goes first */
  busPast(v, bus, pts, n, nose) {
    if (bus.v < 1.5 || v.go1 || v.go2 || v.fav > this.time || v.rev || bus.waitsFor === v.id) return false; const on = v.lane.kind === 'turn', t = on ? v.lane : v.path[0]; if (!t || t.yield !== 'ring' && t.yield !== 'give' || !on && v.lane._len - v.s - nose > 8) return false;
    const c = Math.cos(bus.h), z = Math.sin(bus.h), lag = (v.x - bus.x) * c + (v.y - bus.y) * z - (bus.len + v.len) / 2, dv = Math.max(0, bus.v - Math.max(v.v, 2)); if (lag > dv * dv / 4 + dv * 2 + 4 || lag < -bus.len - v.len) return false;
    const m = v.wid / 2 + .15, stop = nose + v.v * v.v / 5 + .3, x0 = v.x - Math.cos(v.h) * v.len / 2, y0 = v.y - Math.sin(v.h) * v.len / 2; let later = false;
    for (const r of this.sweep) { if (r.t > 6) continue; if (inRect(r, x0, y0, m) || inRect(r, v.x, v.y, m)) return false; for (let j = 0; j < n; j++) { const q = pts[3 * j + 2]; if (q > nose + 9) break; if (later && q > stop) break; if (inRect(r, pts[3 * j], pts[3 * j + 1], m)) { if (q <= stop) return false; later = true; } } }
    return later;
  }
  setback(l, g, tall) {                                                      // stop short where the bus route or turning traffic swings across the mouth of the road
    const D = this.env.route, c = g ? g : l; if (c._bk !== undefined && c._bkFor === D) return tall ? c._bkT : c._bk; c._bkFor = D; let back = 0, hi = 0;      /* hi: for a van, a lorry, a bus: wider, and as high as the mirrors */
    const e = g ? g.s : l._len, E = l.line.at(Math.max(0, e), {}), long = Math.min(15, e - 1);
    if (D) { const n = D.nearest(E.x, E.y), b = this.env.busBox || { len: 10.9, wid: 2.55, mid: 0 }; if (Math.abs(n.off) < 16) { const P = []; for (let w = -26; w <= 26; w += 1.3) { const s = n.s + w; if (s < 4 || s > D.length - 4) continue; const bend = Math.abs(wrapAngle(D.smoothHeading(s + 5) - D.smoothHeading(s - 5))); if (bend < .05) continue; const o = busPose(D, s, 0, b, {}); o.sharp = bend >= .16; o.wid += .7; o.len += .5; P.push(o); }
      if (P.length) for (let u = 0; u < Math.min(24, e - 3); u += 1) { const q = l.line.at(e - u, V4), me = { x: q.x, y: q.y, h: l.line.smoothHeading(e - u), len: 2, wid: 1.86 }; for (const r of P) if (r.sharp && Math.cos(me.h - r.h) < .8 && sat(me, r, SA).d > 0) { back = u + 1.6; break; }
        me.wid = 2.36; for (const r of P) { r.wid += .1; const in1 = Math.cos(me.h - r.h) < .8 && sat(me, r, SA).d > 0; r.wid -= .1; if (in1) { hi = u + 1.6; break; } } } } }
    for (const t of this.net.lanesNear(E.x, E.y, 14)) { if (t.kind !== 'turn' || t.from === l.id) continue; for (let u = 0; u < Math.min(7, long); u += .75) { const q = l.line.at(e - u, {}), m = t.line.nearest(q.x, q.y); if (m.s > .3 && m.s < t.line.length - .3 && Math.abs(m.off) < 1.95) back = Math.max(back, u + .75); } }
    if (g && BACK[l.id] && Math.hypot(E.x - BACK[l.id][1], E.y - BACK[l.id][2]) < 6) back = Math.max(back, BACK[l.id][0]);
    c._bkT = Math.max(back, Math.min(hi, back + 5)); c._bk = back; return tall ? c._bkT : back;
  }
  first(v, t, k) {                                                     // nobody between v and the line who has not got the junction yet
    for (let i = -1; i < k; i++) { const l = i < 0 ? v.lane : v.path[i], L = this.byLane.get(l); if (L) for (const o of L) if (o !== v && (i >= 0 || o.s > v.s) && (o.v < 1.5 || !(o.claim && o.claim.length)) && !(o.two === 1 && v.shift)) { v.why = 'behind'; return false; } } return true;
  }
  exitClear(v, t) {                                                    // is there room beyond the junction?
    let need = v.len + 2.5, i = v.path.indexOf(t), l = v.path[i + 1]; if (!l) return true; const op = narrow(l, this.net); if (op && t.turn !== 'u' && v.sq !== op && this.held1(op, v)) { const w = this.byLane.get(op) || _none; if (v.wait > 5 && w.length && w.every(o => o.still > 5 && op._len - o.s < 40)) { v.sq = op; v.latT = v.bias + this.room(v, 1.15); return true; } if (v.wait > 3 && v.rep !== v.lane) { v.rep = v.lane; v.path.length = i; this.extend(v); } v.ex = 'narrow'; return false; } let d = 0;
    for (let k = i + 1; k < v.path.length && d < need; k++) { l = v.path[k]; if (v.wait < 40) for (const g of l.signals || _none) if (d + g.s < need && this.net.signals[g.id].state(g.group) !== 'g') { v.ex = 'red'; return false; } /* red so close behind the junction that our tail would stand in it */ for (const o of this.byLane.get(l) || []) if (o !== v && d + o.s - o.len / 2 < need && o.v < 1.6) { v.ex = o.id; return false; } d += l._len; } 
    for (const o of this.near) if (o.id === 'bus' && o.v < .6 && l) { const q = v.path[i + 1].line.nearest(o.x, o.y); if (Math.abs(q.off) < 2 && q.s - o.len / 2 < need && q.s > 0) { v.ex = 'bus'; return false; } }
    return true;
  }
  /* everything the bus's body will cover in the next few seconds, as a row of rectangles with the time it gets there */
  plan() {
    const b = this.bus, D = this.env.route, out = this.sweep = []; this.out = false; if (!b) return; { const n = D && D.nearest(b.rx ?? b.x, b.ry ?? b.y, b.s, 40); this.out = (b.idle || 0) < (b.out ? 40 : 20) && (!!b.out || !!n && n.off < -1.2 && n.off > -6 && Math.cos(D.smoothHeading(n.s) - b.h) > .9); }      // out: over in the oncoming lane, to pass a cyclist or by mistake
    if (!this.out && (b.atStop && b.v < .3 || b.idle > 7 && !b.pullOut)) return; const v0 = Math.max(0, b.v), go = Math.max(v0, 2.2), look = clamp(26 + v0 * 4.2, 34, 54);
    const add = (o, d) => { o.d = d; o.t = v0 > 2.2 ? d / v0 : d < 1 ? 0 : d / (v0 * .5 + go * .5); o.c = Math.cos(o.h); o.q = Math.sin(o.h); o.len = b.len; o.wid = b.wid; out.push(o); };
    let on = false; if (D) { const n = D.nearest(b.rx ?? b.x, b.ry ?? b.y, b.s, 40); if (!(this.time - (this.offT ?? -9) < .3)) { this.coming = n.off < 0 && n.off - (this.offP ?? n.off) > .05; this.offP = n.off; this.offT = this.time; }      // on its way back in
      on = Math.abs(n.off) < (this.out ? 6 : 4.5) && Math.cos(D.smoothHeading(n.s) - b.h) > .75;
      if (on) { let end = look; for (const v of this.v) { if ((v.x - b.x) ** 2 + (v.y - b.y) ** 2 > 2500 || v.v > 1 || Math.cos(v.h - b.h) < .3) continue; const m = D.nearest(v.x, v.y, n.s + 20, 32); if (Math.abs(m.off - n.off) < 1.7 && m.s > n.s && Math.cos(v.h - D.smoothHeading(m.s)) > .7) end = Math.min(end, Math.max(0, m.s - v.len / 2 - n.s - b.len / 2)); } const g = this.env.busStop ? this.env.busStop(n.s) : 1e9; end = Math.min(end, Math.max(0, g)); for (let d = 0; d <= end; d += 1.6) add(busPose(D, n.s + d, this.offIn(n.off, d), b, {}), d); } }
    // and where the wheels are pointing right now, in case the driver has other ideas
    const k = Math.tan(b.lock || 0) / 5.8; if (!on || v0 > 1.5) { let x = b.x, y = b.y, h = b.h; const L = on ? v0 * 1.5 : Math.max(6, v0 * 3); for (let d = 0; d <= L; d += 1.2) { add({ x, y, h, w: on }, d); h += k * 1.2; x += Math.cos(h) * 1.2; y += Math.sin(h) * 1.2; } }
  }
  offIn(off, d) { return this.out ? (this.bus.out ? Math.min(off, -3) : off) * Math.exp(-Math.max(0, d - (this.coming ? 0 : 24)) / 12) : off * Math.exp(-d / 12); }      // how far beside its line the bus will be d metres on: back in soon, but out in the other lane it stays there for a while
  /* how far along its path may v go before it is in the bus's way? 1e9 = all clear */
  yieldTo(v, pts, n) {
    v.inWay = 0; const b = this.bus, sw = this.sweep; if (!b || !sw.length || v.fav > this.time && b.v < 1 || v.thin > this.time && b.v < .3) return 1e9; if (v.finish) { if (v.shift && b.v < 1) return 1e9; if (!v.shift) v.finish = false; }      // finishing the overtaking beside a bus that stands and waits for us
    const bx = b.x - v.x, by = b.y - v.y; if (bx * bx + by * by > 4900) return 1e9;
    const c = Math.cos(v.h), s = Math.sin(v.h), nose = v.len / 2, bc = Math.cos(b.h), bs = Math.sin(b.h), fwd = -(bx * bc + by * bs), side = Math.abs(bx * bs - by * bc), same = Math.cos(v.h - b.h);
    if (same > .6 && fwd < -b.len / 2 + 1 && side < 6) return 1e9;                             // behind it: ordinary following
    if (same > .6 && b.v < 2.5 && side < 5 && fwd - v.len / 2 > b.len / 2 - .6) return 1e9; { const dv = Math.max(0, b.v - Math.max(v.v, 2)), lag = fwd - v.len / 2 - b.len / 2; if (same > .6 && side < 5 && (v.v > b.v - 1.5 && lag > 2 + .6 * b.v || lag > dv * dv / 4 + dv * 2 + 4)) return 1e9; }      // past its nose already: it is behind us now, so on we go. So too when well ahead and no slower: braking there only got us wedged beside it
    let inNow = null; for (const r of sw) if ((r.x - v.x) ** 2 + (r.y - v.y) ** 2 < 90 && sat(v, r, SA).d > -.12) { inNow = r; break; }
    if (inNow) { const a = Math.cos(v.h - inNow.h); v.inWay = a < -.3 ? 2 : 1; if (a > .5) return 1e9;
      if (a >= -.3) {                                                  // our nose is in its path, crossways. Out the other side if there is time; if not, and it is only the nose, stay: it used to drive on in front of the bus
        if (b.v > .1) { let t0 = 1e9, deep = 0, out = 0; for (const r of sw) { if ((r.x - v.x) ** 2 + (r.y - v.y) ** 2 < 90) { const z = sat(v, r, SA).d; if (z > -.12) { t0 = Math.min(t0, r.t); deep = Math.max(deep, z); } } for (let j = 0; j < n; j++) if (pts[3 * j + 2] > out && (r.x - pts[3 * j]) ** 2 + (r.y - pts[3 * j + 1]) ** 2 < 60 && inRect(r, pts[3 * j], pts[3 * j + 1], v.wid / 2 + .38)) out = pts[3 * j + 2]; }
          if (deep < 1.3 && t0 < (out + nose) / Math.max(v.v + 1, 3) + 1.5) { v.poke = this.time; v.deep = deep; return 0; } }
        return 1e9; }
      if (this.outOf(v, pts, n, b)) return 1e9; }
    let q0 = -1, q1 = 0, tb = 1e9, along = 0, real = false; const m = v.wid / 2 + (v.two === 1 ? .55 : .38);
    for (let j = 0; j < n; j++) { const x = pts[3 * j], y = pts[3 * j + 1], q = pts[3 * j + 2]; let h = false; for (const r of sw) { if ((r.x - x) ** 2 + (r.y - y) ** 2 > 60 || !inRect(r, x, y, m) || r.w && q > 3 * Math.max(v.v, 2)) continue; h = true; tb = Math.min(tb, r.t); if (q0 < 0) { const i = j < n - 1 ? j : j - 1; along = Math.cos(Math.atan2(pts[3 * i + 4] - pts[3 * i + 1], pts[3 * i + 3] - pts[3 * i]) - r.h); } if (along < -.5 && !real) real = sw.some(k => (k.x - x) ** 2 + (k.y - y) ** 2 < 60 && !(k.w && q > 3 * Math.max(v.v, 2)) && inRect(k, x, y, v.wid / 2 + .25)); break; } if (h) { if (q0 < 0) q0 = q; q1 = q; } else if (q0 >= 0) break; }
    if (q0 < 0) return 1e9; v.yT = along < -.3 ? tb : 0; if (along < -.5 && !real && !inNow && !v.two) { v.slip = this.time; v.slipD = Math.max(0, q0 - nose - 2); return this.bodyTo(v, pts, n); }
    const D = q0 - nose, vv = Math.max(v.v, 1.2), tIn = Math.max(0, D) / vv, tOut = (Math.max(0, q1 + nose)) / (v.lane.kind === 'road' && v.lane._len - v.s < q1 + nose && !(v.claim && v.claim.length) ? 2.2 : Math.max(v.v + 1, 3));      /* over its line: it will have to slow down there first */
    if (along > .5 ? tb > tIn + 3.2 && (v.v > b.v - 1 || tb > tIn + 6) : tb > tOut + (along < -.3 ? 2.6 : 2)) return 1e9;
    if (inNow && along < -.3) return Math.max(0, D); return D - (along < -.5 ? 3 : along > .5 ? .6 : 1.2);
  }
  /* squeezing past the bus: how far can the whole body go before some corner of it is where the bus swings round? In a tight bend the middle of the lane says nothing */
  bodyTo(v, pts, n) {
    let d0 = -9, last = 0; PO.len = v.len; PO.wid = v.wid;
    for (let j = -1; j < n - 1; j++) { const q = j < 0 ? 0 : pts[3 * j + 2]; if (j >= 0 && q < last + .6) continue; if (q > 16) break; if (j < 0) { PO.x = v.x; PO.y = v.y; PO.h = v.h; } else { PO.x = pts[3 * j]; PO.y = pts[3 * j + 1]; PO.h = Math.atan2(pts[3 * j + 4] - PO.y, pts[3 * j + 3] - PO.x); }
      let d = -9; for (const r of this.sweep) if (!r.w && (r.x - PO.x) ** 2 + (r.y - PO.y) ** 2 < 90) { const z = sat(PO, r, SA).d; if (z > d) d = z; }
      if (j < 0) d0 = d; if (d > -.38) { if (d0 > -.38) { if (d < d0 - .08) return 1e9; if (d > d0 + .05 || q > 4) return 0; } else return Math.max(0, last - .2); } last = q; }
    return 1e9;
  }
  /* does v, driving on along its path, get past the bus where it stands? */
  pastBus(v, b) {
    if (v.lane.kind !== 'turn' && !(v.path[0] && v.path[0].kind === 'turn')) return false; let l = v.lane, s = v.s, k = 0; const c = Math.cos(b.h), n = Math.sin(b.h);
    for (let q = 0; q < 18; q += 1) { while (s > l._len) { s -= l._len; l = v.path[k++]; if (!l) return true; } const p = l.line.at(s, V4); PW.x = p.x - Math.sin(p.h) * v.lat; PW.y = p.y + Math.cos(p.h) * v.lat; PW.h = l.line.smoothHeading(s); PW.len = v.len; PW.wid = v.wid; if (sat(PW, b, SA).d > -.14) return false; if ((PW.x - b.x) * c + (PW.y - b.y) * n < -b.len / 2) return true; s += 1; }
    return true;
  }
  /* the bus has stood for 8 s because of one car that stands across its way with its nose against the bus, or for 14 s because of one that lets it go first or is stuck behind others (it may still leave forwards): it draws back as far as it can, once more if that was not enough. Goes by what the bus says it waits for, not by where its body ought to be */
  /* for how long the bus has waited for others without getting on by more than a metre and a half. Creeping does not count as getting on */
  waited(b) { const w = this.wf || (this.wf = { id: null, x: 0, y: 0, t: 0, last: 0 }); if (!b || !b.waitsFor || (b.serving ?? b.atStop)) { if (w.id !== null && this.time - w.last > 2) w.id = null; return 0; } w.last = this.time; if (w.id === null || (b.x - w.x) ** 2 + (b.y - w.y) ** 2 > 2.2) { w.id = b.waitsFor; w.x = b.x; w.y = b.y; w.t = this.time; } return this.time - w.t; }
  unlock(b) {
    const W = this.waited(b), idle = b ? Math.max(b.idle || 0, W) : 0;
    if (!b || !b.waitsFor || (b.serving ?? b.atStop) || b.v > (W > 8 ? .6 : .1) || !(idle > 8)) return; const v = this.v.find(q => q.id === b.waitsFor); if (!v || v.turnOf || v.two || v.v > (W > 8 ? .6 : .1) || v.still < 6 && !(W > 10) || v.rev || v.phys || v.shift || v.hold || v.reason === 'red' || v.reason === 'zebra' || v.lead && v.lead.id !== 'bus' && idle < 14 || idle < 14 && (v.reason === 'bus' || v.reason === 'yield') && !(v.hitB > this.time - 1) || v.fav > this.time || Math.cos(v.h - b.h) > ((v.x - b.x) * Math.cos(b.h) + (v.y - b.y) * Math.sin(b.h) < b.len / 2 ? (idle > 14 ? 2 : .96) : v.lane.kind === 'turn' && v.hitB > this.time - 1 ? .9 : .7) || Math.cos(v.h - b.h) < -.85 && !(W > 12 && (v.lane.kind === 'turn' || v.reason === 'claim' || v.lead && v.lead.id === 'bus'))) return;
    if (idle > 20 && (!v.db2 || W > 20 && !(v.dbT > this.time - 6))) { v.db2 = true; v.dbT = this.time; const c = Math.cos(v.h), s = Math.sin(v.h); v.dbx = undefined; for (const o of this.hash.near(v.x - c * 9, v.y - s * 9, 14, [])) if (o !== v && !o.parked && Math.cos(o.h - v.h) > .5 && (v.x - o.x) * c + (v.y - o.y) * s > 0) o.dbx = undefined; } for (const need of idle < 12 ? [4.5] : [4.5, 3, 2, 1.2]) if (this.drawBack(v, need, 0)) { v.gave = this.time + 14; v.fav = 0; if (v.lane.kind === 'road') this.drop(v); if (Math.cos(v.h - b.h) < -.6) { v.latT = v.bias + this.room(v, .7); } this.stats.unlocked = (this.stats.unlocked || 0) + 1; return; }
  }
  /* a car that got stuck past its line, standing where the bus has to go: it draws back, and those behind it make room, then it waits until the bus is by */
  poses(b, D, n) { const P = []; for (let d = 1; d <= 46; d += 1.4) { if (n.s + d > D.length - 4) break; const p = busPose(D, n.s + d, this.offIn(n.off, d), b, {}); p.d = d; P.push(p); } return P; }
  clearMouth(b) {
    this.unlock(b); const D = this.env.route; if (!D || !b || (b.serving ?? b.atStop)) return; const n = D.nearest(b.rx ?? b.x, b.ry ?? b.y, b.s, 40); if (Math.abs(n.off) > 4.5) return; let P = null;
    for (const v of this.v) {
      if (v.v > .1 || v.still < 4 || v.rev || v.two || v.phys || v.shift || v.meet || v.turnOf || v.fav > this.time || (v.x - b.x) ** 2 + (v.y - b.y) ** 2 > 2500) continue; const l = v.lane; if (!(v.hitB > this.time - 1) && (l.kind === 'road' ? l._len - v.s > 14 : v.s > 9 || l.kind !== 'turn')) continue;
      if (!P) P = this.poses(b, D, n);
      let first = 99; const deep = r => { let m = -9; PW.x = v.x - Math.cos(v.h) * r; PW.y = v.y - Math.sin(v.h) * r; PW.h = v.h; PW.len = v.len; PW.wid = v.wid; for (const p of P) { if ((p.x - PW.x) ** 2 + (p.y - PW.y) ** 2 > 90 || Math.cos(p.h - v.h) > .6) continue; p.len = b.len; p.wid = b.wid; const z = sat(PW, p, SA).d; if (z > -.45 && p.d < first) first = p.d; m = Math.max(m, z); } return m; };
      if (deep(0) < -.45 || b.v < .5 && first > 12 || b.v < .35 && !(v.fav > this.time - 12) && this.pastBus(v, b)) continue; let need = .5; while (need < 7 && deep(need) > -.8) need += .5; if (need >= 7) continue;
      if (this.drawBack(v, need, 0)) { v.gave = this.time + 14; if (Math.cos(v.h - b.h) < -.6) v.latT = v.bias + this.room(v, .5); if (v.lane.kind === 'road') this.drop(v); this.stats.cleared = (this.stats.cleared || 0) + 1; }
    }
  }
  drawBack(v, need, n) {                                               // true once it is on its way
    if (v.dbx !== undefined && Math.hypot(v.x - v.dbx, v.y - v.dby) < 6) return false;      // once at any one place
    const c = Math.cos(v.h), s = Math.sin(v.h); for (const o of this.hash.near(v.x - c * 9, v.y - s * 9, 15, [])) { if (o === v || o.parked) continue; const dx = o.x - v.x, dy = o.y - v.y, a = -(dx * c + dy * s); if (a > 0 && a < 16 && Math.abs(-dx * s + dy * c) < (o.two ? 2.2 : 1.9) && (o.v > .5 || o.two && a - (o.len + v.len) / 2 < need + 1)) return false; }      // somebody coming up behind, or a bike there: stay
    for (const o of this.people) { const dx = o.x - v.x, dy = o.y - v.y, a = -(dx * c + dy * s); if (a > 0 && a < v.len / 2 + need + 3 && Math.abs(-dx * s + dy * c) < v.wid / 2 + 2) return false; }
    v.back = true; const free = this.behind(v, need + 2); if (free > need - .2) { v.dbx = v.x; v.dby = v.y; v.rev = need; v.still = 0; return true; } v.back = false; if (n > 4) return false;
    let f = null, fd = 14; for (const o of this.hash.near(v.x - c * 6, v.y - s * 6, 12, [])) { if (o === v || !o.lane || Math.cos(o.h - v.h) < .5) continue; const dx = o.x - v.x, dy = o.y - v.y, a = -(dx * c + dy * s); if (a > 0 && a < fd && Math.abs(-dx * s + dy * c) < (v.meet ? 2.7 : 1.9)) { fd = a; f = o; } }
    if (f && !f.rev && !f.two && !f.phys && !f.shift && f.v < .1 && f.still > 1) this.drawBack(f, need - Math.max(0, free) + .3, n + 1) && (f.gave = this.time + 6, f.lane.kind === 'road' && this.drop(f)); return false;
  }
  /* the bus has stopped and waits, a car in front of it waits for the bus: after a moment the nearest one goes, one at a time, as if waved across */
  wave(b, dt) {
    if (!b || (b.serving ?? b.atStop) || b.pullOut || b.v > .8) { this.bst = 0; return; } if (b.v < .35) this.bst = (this.bst || 0) + dt; if (!(this.bst > 1.5) || this.waved > this.time) return;
    const c = Math.cos(b.h), s = Math.sin(b.h); let best = null, bd = 2e9; for (const v of this.v) { const dx = v.x - b.x, dy = v.y - b.y; if (dx * dx + dy * dy > 230 || !(v.yielding || v.lead === b && v.gap < 9 || v.reason === 'bus' || v.hitB > this.time - 1) || v.gave || v.v > .3 || v.still < .4 || v.two || v.phys || v.fav > this.time - 6 || dx * c + dy * s < 1 || Math.cos(v.h - b.h) < -.6 && !this.pastBus(v, b) || v.lead && v.lead !== b && v.gap < 4) continue; if (v.yd < bd) { bd = v.yd; best = v; } }
    if (best) { best.fav = this.time + 5; if (Math.cos(best.h - b.h) < -.6) best.thin = this.time + 4; this.waved = this.time + 3; this.stats.waved = (this.stats.waved || 0) + 1; }
  }
  /* bodies that overlap, at any speed: a collision is only reported from .5 m/s, a touch at a standstill went unseen */
  touching(b) {
    for (const v of this.hash.near(b.x, b.y, 12, _n2)) { const d = sat(v, b, SA).d; if (d > .03 && !v.tb && !v.dead) { v.tb = true; this.stats.touch = (this.stats.touch || 0) + 1; this.env.emit('traffic:touch', { id: v.id, kind: v.kind, deep: d, v: v.v, busV: b.v, s: b.s, x: v.x, y: v.y, lane: v.lane && v.lane.id }); } else if (d < -.1) v.tb = false; }
  }
  /* already turned in and coming towards the bus with a flank still over its line: does simply driving on clear it? Stopping there would leave both standing */
  outOf(v, pts, n, b) {
    const deep = (x, y, h) => { PO.x = x; PO.y = y; PO.h = h; PO.len = v.len; PO.wid = v.wid; let d = -9; for (const r of this.sweep) if ((r.x - x) ** 2 + (r.y - y) ** 2 < 90) { const z = sat(PO, r, SA).d; if (z > d) d = z; } return d; };
    const d0 = deep(v.x, v.y, v.h); let tb = 1e9; if (b.v > .5) for (const r of this.sweep) if (r.t < tb && (r.x - v.x) ** 2 + (r.y - v.y) ** 2 < 90) { PO.x = v.x; PO.y = v.y; PO.h = v.h; PO.len = v.len; PO.wid = v.wid; if (sat(PO, r, SA).d > -.3) tb = r.t; }      // when the bus gets here, if it moves
    for (let j = 1; j < n - 1; j++) { const q = pts[3 * j + 2]; if (q < .8) continue; if (q > 9) break; const d = deep(pts[3 * j], pts[3 * j + 1], Math.atan2(pts[3 * j + 4] - pts[3 * j + 1], pts[3 * j + 3] - pts[3 * j])); if (d > d0 + .1) return false; if (d < -.12) return q / Math.max(v.v * .7 + .6, 1.5) + .6 < tb; }
    return false;
  }
  update(dt, focus, hour = 12) {
    this.time += dt; const S = this; this.byLane.clear(); this.hash.clear(); this.busPts = this.env.busAhead() || [];
    for (const v of this.v) { this.hash.add(v); let a = this.byLane.get(v.lane); if (!a) this.byLane.set(v.lane, a = []); a.push(v); }
    const bus = this.bus = this.env.bus(); this.people = this.env.people ? this.env.people(focus.x, focus.y, 90) : [];
    this.plan(); for (const v of this.v) if (v.rel) this.rightOfWay(v, bus, dt); this.wave(bus, dt); if (bus && this.tick % 9 === 0) this.clearMouth(bus); if (bus && this.tick % 6 === 0) this.touching(bus);
    for (const [k, t] of this.begs) if (t < this.time) this.begs.delete(k); for (const [k, t] of this.urge) if (t < this.time) this.urge.delete(k);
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
    v.rel = true; v.lat = v.latF = v.latR = lat; v.latT = v.bias; if (lat < v.bias - .8) { v.meet = true; v.revs = -6; v.rev = this.behind(v, 13); }
  }
  /* a vehicle the story has let go, and the bus: one of them has the right of way, once, until it has done what it has to (turnOf: 'bus' or 'it', read by the driver of the bus too).
     Room for the bus, or the bus already beside it: the bus. No room: the vehicle. Whoever has it and does not move for 8 s loses it to the other, once; after that the ordinary rules */
  rightOfWay(v, b, dt) {
    const D = this.env.route, done = () => { v.rel = false; v.turnOf = null; }; if (!b || !D || v.phys) { v.turnOf = null; return; } const n = D.nearest(b.rx ?? b.x, b.ry ?? b.y, b.s, 40), m = D.nearest(v.x, v.y, n.s + 15, 60), ds = m.s - n.s, half = (b.len + v.len) / 2;
    if (Math.abs(n.off) > 4.5 || Math.abs(m.off) > 9 || ds < -half - .5) { done(); return; } if (ds > 45 || (b.serving ?? b.atStop) && ds > half) { v.turnOf = null; v.owait = 0; return; }
    const room = () => { for (let s = Math.max(n.s, m.s - half - 2); s <= m.s + half + 2; s += 1) { const p = busPose(D, s, this.offIn(n.off, s - n.s), b, PR); if (sat(v, p, SA).d > -.32) return false; } return true; };
    if (!v.turnOf) { v.turnOf = ds < half - 1 && Math.abs(b.v) > .1 || room() ? 'bus' : 'it'; v.owait = 0; v.swaps = 0; }
    if (v.turnOf === 'it' && !v.meet && !v.rev && v.v > .5 && room()) { done(); return; }
    v.owait = (v.turnOf === 'bus' ? Math.abs(b.v) : Math.abs(v.v)) < .15 ? v.owait + dt : 0;
    if (v.owait > 8) { if (v.swaps) { done(); return; } v.swaps = 1; v.owait = 0; v.turnOf = v.turnOf === 'bus' ? 'it' : 'bus'; }
    if (v.turnOf === 'it') { v.fav = this.time + .5; if (Math.cos(v.h - b.h) < -.6) v.thin = this.time + .5; v.gave = 0; }
  }
  held(v, dt) { v.v = 0; v.a = 0; v.still += dt; v.brake = true; }

  drive(v, dt, bus) {
    if (v.gone && (v.path.length || v.s < v.lane._len - .5) && !this.env.hidden(v)) { v.gone = false; v.still = 0; }      /* it was to be taken away unseen, and has come into view first: an ordinary car again. It used to crawl on at 10 cm a second, with everybody behind it */
    if (v.turnOf === 'bus') { v.rev = 0; v.reason = 'turn'; v.lead = null; this.held(v, dt); return; }
    if (v.meet && !v.rev) { if (v.lat > v.bias - .5 || v.t > 90) { v.meet = false; v.keep = 0; } else if (v.v < .3 && v.still > 1) { const q = this.behind(v, 12); if (q > 1.5) v.rev = q; else if (v.still > 3 && this.time > (v.askT || 0)) { v.askT = this.time + 2; this.drawBack(v, 5, 0); v.back = false; } } }      // somebody has closed up behind it: they make room first
    v.t += dt; if (v.rev) { v.rev = Math.min(v.rev, Math.max(0, this.behind(v, 16))); v.v = damp(v.v, v.rev > 1 ? -1.3 : -.5, 2, dt); v.a = 0; v.brake = false; v.rev += v.v * dt; v.still = 0; if (v.rev <= 0) { v.rev = 0; v.v = 0; if (v.lead && v.lead.lane) { v.tk = null; v.lead.tk = null; } } const x0 = v.x, y0 = v.y; this.move(v, v.v * (dt - v.lazy), dt - v.lazy); if (v.rev) { if (Math.abs(v.x - x0) + Math.abs(v.y - y0) > .002) v.revT = this.time; else if (!(v.revT > this.time - 30)) v.revT = this.time; else if (v.revT < this.time - 2.5) { v.rev = 0; v.v = 0; v.gave = 0; v.revT = 0; } } return; }      // something is in the way behind: give it up
    this.extend(v); const lane = v.lane, N = this.net.lanes; let A = v.acc, stop = 1e9, why = '';
    // ---- speed wanted: limit and bends ahead
    let lim = Math.min(lane.limit * MPH * v.pf, v.top || 99), vc = 99; { let d = -v.s, l = lane, k = 0; const see = 6 + v.v * v.v / 3; for (;;) { const c = l._cap || caps(l), i0 = Math.max(0, Math.floor(-d / 5)); for (let i = i0; i < c.length; i++) { const q = Math.max(0, d + i * 5); if (q > see) break; vc = Math.min(vc, Math.sqrt(c[i] * c[i] * 1.02 + 2 * 1.3 * q)); } d += l._len; if (d > see || k >= v.path.length) break; l = v.path[k++]; } }
    let want = Math.max(1.4, Math.min(lim, vc)); if (v.shift) want = Math.min(want, 7); if (v.tk) want = Math.min(want, 4.2); if (v.sq) { if (lane._opp === v.sq) want = Math.min(want, 2.6); else if (lane.kind === 'road' && v.path[1] && v.path[1]._opp !== v.sq) { v.sq = null; if (!v.shift && !v.tk) v.latT = v.bias; } } const f = v.v / want; let acc = A * (1 - f * f * f * f); if (f > 1) acc = Math.max(acc, -1.6);
    const nose = v.len / 2, brakeD = v.v * v.v / (2 * 2.4) + 3;
    // ---- lines ahead: signals, zebras, junction entry
    let d = -v.s, l = lane, k = -1; const look = Math.max(14, brakeD + 14); v.ind = v.hz ? 2 : 0; let claimAt = null, red = false; v.why = '';      /* why it may not turn in, and only while that is so: it used to stand from the last junction, and the driver of the bus took a car in a queue for one that waits for him */
    for (;;) {
      if (l.kind === 'road') {
        if (l.signals) for (const g of l.signals) { const D = d + g.s - this.setback(l, g, v.tall) - nose; const Dr = d + g.s - nose; if (Dr < -.8 || D > look + 25) continue; const st = this.net.signals[g.id].state(g.group), T = D > -.5 ? D : Dr;
          if (st === 'a' && Dr <= v.v * v.v / 6.5) v.go = g; else if (st === 'g' || v.go === g && st === 'r' && Dr > v.v * v.v / 7 + .6) v.go = null; if (st === 'r' && Dr < 0 && Dr > -.7 && v.v > .6 && v.ran !== g) { v.ran = g; this.stats.red++; }
          if ((st === 'r' || st === 'a') && v.go !== g || st === 'ra') { if (Dr > -.35) { if (st === 'ra' && v.v >= .5) continue; acc = brakeFor(v, A, f, acc, T + .3, 0, .5, .8); why = why || 'red'; red = true; } } }
        for (const c of l.crossings) { const X = this.net.crossings[c.id]; if (!X || X.kind !== 'zebra' && X.signal !== null) continue; const D = d + c.s - X.width / 2 - 1.2 - nose; if (X.busy && D > -.6 && D < look + 10 && (D > v.v * v.v / 7 || v.v < .5)) { acc = brakeFor(v, A, f, acc, D + .4, 0, .6, .9); why = why || 'zebra'; } }
      } else if (((red && v.v < .5 || v.yielding && bus && this.atLine(v, l, d - nose - .3)) && l !== lane && this.unclaim(v, l), !(v.claim && v.claim.includes(l))) && l !== lane) {
        const pl = k > 0 ? v.path[k - 1] : lane, D = d - nose - .3 - (pl.kind === 'road' && !(pl.signals && pl.signals.length) ? this.setback(pl, undefined, v.tall) : 0); if (D > look) break;
        if (l.turn === 'l' || l.turn === 'r') { if (!v.ind && D < 38) v.ind = l.turn === 'l' ? 1 : -1; }
        const eta = Math.max(0, D) / Math.max(v.v, 2); let ok = false;
        if (D < brakeD + 5 && !claimAt && !red && (v.go1 || v.go2 || this.first(v, l, k))) { this.near = bus ? [bus] : []; ok = this.free(v, l, eta, D) && (conf(l, this.net).length < 1 && !narrow(v.path[k + 1] || l, this.net) || v.go1 || v.go2 || this.exitClear(v, l) || (v.why = 'exit', false)) && this.through(v, k, eta, D); if (ok) { (v.claim ||= []).push(l); let s = this.claims.get(l.id); if (!s) this.claims.set(l.id, s = new Set()); s.add(v); } }
        if (!ok) { claimAt = l; if (D < look) { const slow = l.yield === 'give' || l.yield === 'ring'; acc = brakeFor(v, A, f, acc, Math.max(D, 0) + .25, 0, .5, slow ? 1 : .7); if (D < brakeD + 3) why = why || v.why; } }
      }
      if (l !== lane && (l.turn === 'l' || l.turn === 'r') && d < 40 && !v.ind) v.ind = l.turn === 'l' ? 1 : -1;
      d += l._len; if (d > look + 25 || ++k >= v.path.length) break; l = v.path[k];
    }
    if (v.still > 4 && v.claim && v.claim.length && lane.kind === 'road' && !v.claim.includes(v.prevLane)) this.drop(v);      // also one that appeared on this lane and so has no lane before it: it used to keep the junction shut through its whole red light
    if (lane.kind === 'turn' && (lane.turn === 'l' || lane.turn === 'r') && !v.ind) v.ind = lane.turn === 'l' ? 1 : -1;
    // ---- waiting at a junction for ages: others notice
    if (claimAt && v.v < .4 && (v.why === 'gap' || v.why === 'claim' || v.why === 'bus' || v.why === 'exit' || red && v.wait > 0)) { v.wait += dt; if (v.wait > 14) for (const c of conf(claimAt, this.net)) this.begs.set(c, this.time + 1.5); if (v.wait > 25 && !red) { this.urge.set(claimAt.id, this.time + 1.5); if (v.part) this.urge.set(v.part, this.time + 1.5); } } else if (v.v > 1) v.wait = 0;
    // ---- whatever is in the corridor
    const face = this.out && bus && Math.cos(v.h - bus.h) < -.5 && (bus.x - v.x) ** 2 + (bus.y - v.y) ** 2 < 8100, R = Math.max(face ? 48 : 16, v.v * 3.4 + 16), objs = this.hash.near(v.x + Math.cos(v.h) * R * .5, v.y + Math.sin(v.h) * R * .5, R * .62 + 6, _near); let lead = null, leadGap = 1e9;
    if (bus) objs.push(bus); for (const b of this.env.blocks) if ((b.x - v.x) ** 2 + (b.y - v.y) ** 2 < (R + b.len) ** 2) objs.push(b); for (const b of this.people) if ((b.x - v.x) ** 2 + (b.y - v.y) ** 2 < R * R) objs.push(b);
    const pts = _pts, n = this.corridor(v, R);
    for (const o of objs) {
      if (o === v || o === v.ghost || v.go2 && this.past(v, o) || v.sq && o.lane === v.sq || v.finish && o === bus && bus.v < 1) continue; const dx = o.x - v.x, dy = o.y - v.y, ca = Math.cos(v.h), sa = Math.sin(v.h); if (dx * ca + dy * sa < -o.len / 2 - .5 && o.len < 7) continue;
      const cs = Math.cos(o.h), sn = Math.sin(o.h), m = Math.max(1, Math.round(o.len / Math.max(1.1, o.wid))), r = o.wid / 2, room2 = o.meet && Math.cos(o.h - v.h) > .5 && (v.x - o.x) * cs + (v.y - o.y) * sn + v.len / 2 < 1 - o.len / 2,      /* still behind it: it needs the room to back up. One already beside it just drives on */
        soft = room2 ? 1.4 : o.person ? .35 : o === bus ? (v.rel || v.tall && Math.cos(o.h - v.h) < -.5 ? .42 : v.thin > this.time && bus.v < .3 ? .06 : .28) :      /* its mirrors stand out 25 cm: who was let go and who is as high as they are leaves room for them, or waits until it has gone */
        o.two === 1 && !v.two && !(v.shift && v.shift.o === o) && Math.cos(o.h - v.h) > .5 ? .5 : .16, W = v.wid / 2 + r + soft; let best = 1e9;
      const infl = o === bus && bus.pullOut && bus.mergeS == null && v.polite && !v.shift && Math.cos(v.h - bus.h) > .5 ? 1.5 : 0;   // room to pull out: from those coming up behind, not from those coming the other way
      best = reach(pts, n, o, m, r, W, infl, cs, sn, nose);
      if (best < 1e9) {
        let gap = best - nose; const g0 = gap, al = Math.cos(o.h - v.h), vo = (o.v || 0) * al;
        if (al < -.3 && o.shift) gap -= 7; else if (al < -.3 && (o.v || 0) > .3 && !(face && o === bus)) gap *= .5;                                         // closing head on
        if (gap < leadGap) { leadGap = gap; lead = o; } if (face && o === bus) { if (gap > 20.5 + v.v * v.v / 7) acc = brakeFor(v, A, f, acc, gap, 0, 20, .3); else acc = Math.min(acc, v.v > .3 ? (gap < v.v * v.v / 7 + 4 ? -6 : -3.5) : -1); v.nose = gap; why = why || 'bus'; continue; } const a1 = acc; acc = brakeFor(v, A, f, acc, gap, Math.max(0, vo), room2 ? 13 : o.keep && al > .5 ? o.keep : o.person ? 2.2 : v.shift && v.shift.o === o ? .5 : o === bus ? (bus.atStop ? 6 : 2.8) : o.hz || o.block ? 6 : 1.8 + (v.id.charCodeAt(1) % 5) * .15, v.T); if (o === bus && al < -.3 && acc < -2.5 && a1 > -2.5 && g0 > v.v * v.v / 5 + bus.v * bus.v / 3 + 8) acc = -2.5; if ((o.two === 1 && vo >= v.v || o === bus && vo > v.v + .5 && al > .9) && gap > .6 && acc < -2 && a1 > -2) acc = -2;      // close behind a cyclist who is getting away from us: ease off, no more 
      }
    }
    if (v.rel && bus && bus.v < 3 && v.v > 2) { const c = Math.cos(bus.h), q = Math.sin(bus.h), dx = v.x - bus.x, dy = v.y - bus.y; if (Math.abs(dx * c + dy * q) < (bus.len + v.len) / 2 + 3 && Math.abs(dy * c - dx * q) < 5.5) acc = Math.min(acc, Math.max(-2, (2.5 - v.v) * 1.5)); }      /* let go right beside the bus: gently past it */
    const yd = v.yd = this.yieldTo(v, pts, n); const ay = acc; if (yd < 1e8) { v.yielding = 1; if (yd < .4) { acc = Math.min(acc, v.v > .3 ? -5.5 : -1); } else acc = brakeFor(v, A, f, acc, yd, 0, .3, .5); if ((v.yT > 2.5 || v.yT > 0 && bus.v < .3 && (bus.x - v.x) ** 2 + (bus.y - v.y) ** 2 > 400 || v.yT > 0 && (bus.x - v.x) ** 2 + (bus.y - v.y) ** 2 > 1225) && acc < -2.5 && ay > -2.5) acc = -2.5; else if (v.yT > 0 && yd > 2 && acc < -2.5 && ay > -2.5) acc = Math.max(acc, -Math.max(2.5, v.v * v.v / (2 * yd) * 1.15));      // no harder than it takes
     why = why || 'yield'; if (v.shift && v.shift.o !== bus) { v.shift = null; v.latT = v.bias; } } else v.yielding = 0;
    if (v.gave) { if (!bus || v.gave < this.time || (bus.x - v.x) ** 2 + (bus.y - v.y) ** 2 > 3600 || (v.x - bus.x) * Math.cos(bus.h) + (v.y - bus.y) * Math.sin(bus.h) < -bus.len / 2 || v.fav > this.time) v.gave = 0; else if (!v.rev && v.still > 5 && bus.waitsFor === v.id && (bus.idle || 0) > 5 && (Math.cos(v.h - bus.h) > .5 && (v.x - bus.x) * Math.cos(bus.h) + (v.y - bus.y) * Math.sin(bus.h) > bus.len / 2 || this.pastBus(v, bus))) { v.gave = 0; v.fav = this.time + 6; this.stats.sent = (this.stats.sent || 0) + 1; }      /* told to wait for the bus, and the bus still waits for it: then it goes */
      else { acc = Math.min(acc, v.v > .3 ? -3 : -1); why = 'bus'; } }
    if (bus && v.v < 4 && this.sweep.length && this.busPast(v, bus, pts, n, nose)) { const a = v.v > .3 ? Math.max(-2.5, -v.v * 2 - .5) : -1; if (a < acc) acc = a; why = why || 'bus'; }
    if (v.inWay === 2) this.giveRoom(v, dt); else if (v.inWay === 0 && v.gr) { v.gr = 0; if (!v.tk && !v.shift && !v.sq) v.latT = v.bias; }
    if (v.two && this.out) { this.cut = 1e9; this.keepBack(v, bus, dt, this.cap); if (this.cut < acc) acc = this.cut; }
    if (bus && (bus.v < .5 || this.out && bus.v < 6) && !v.two && v.slip !== this.time) { const c = Math.cos(bus.h), z = Math.sin(bus.h), dx = v.x - bus.x, dy = v.y - bus.y, f = dx * c + dy * z - v.len / 2 - bus.len / 2; if (f < 24 && f > -bus.len - v.len / 2 && Math.cos(v.h - bus.h) < -.95 && (dy * c - dx * z) < 0 && Math.abs(dy * c - dx * z) - (bus.wid + v.wid) / 2 < (bus.v < .5 ? .55 : 1)) { v.slip = this.time; v.slipD = Math.max(0, f - 1) + (bus.v < .5 ? 0 : 4); } }      // past a bus that stands, with little room
    if (v.slip === this.time) { v.slipOn = true; const w = Math.sqrt(10 + 3 * v.slipD); if (v.v > w) { acc = Math.min(acc, Math.max(-2, (w - v.v) * 1.2)); why = why || 'tight'; } if (!v.shift && !v.sq && bus.v > .3 && !this.leftOf(v)) v.latT = v.bias + this.room(v, .5); } else if (v.slipOn && !(this.time - v.slip < 1)) { v.slipOn = false; if (!v.shift && !v.sq && !v.tk) v.latT = v.bias; }      // past it at a walking pace, close to the kerb
    if (bus && !v.two) this.lean(v, bus);
    if (bus && !v.two) { this.cut = 1e9; if (this.letOut(v, bus, dt, this.cap)) why = why || 'letout'; if (this.cut < acc) acc = this.cut; }
    if (v.mg && (!bus || bus.mergeS == null)) v.mg = 0; if (bus && bus.mergeS != null && v.two !== 1) { this.cut = 1e9; if (this.letIn(v, bus, this.cap)) why = why || 'letout'; if (this.cut < acc) acc = this.cut; }
    if (v.two === 1 && bus) { this.cut = 1e9; this.hugKerb(v, bus, dt, this.cap); if (this.cut < acc) acc = this.cut; if (v.lets && v.lets.on && (!why || why === 'lead')) why = 'letby'; }
    if (v.shift && v.shift.o === bus && bus.v > .4) { const c = Math.cos(bus.h), s = Math.sin(bus.h), f = (v.x - bus.x) * c + (v.y - bus.y) * s; if (f < bus.len / 2 + v.len / 2 && v.v < bus.v + 4 && !(bus.v < 5 && this.alongside(v, bus) > 0 && this.wayPast(v, bus))) { const w = Math.max(0, bus.v - 3.5); if (v.v > w) acc = Math.min(acc, -3); why = why || 'dropback'; } }
    if (v.shift && v.shift.o.two === 1 && !v.two) { const o = v.shift.o, rel = (o.x - v.x) * Math.cos(v.h) + (o.y - v.y) * Math.sin(v.h), b = this.bendIn(v, 16); if (b < 1e9 && rel > -(o.len + v.len) / 2 - .6 && o.v > .3) { acc = Math.min(acc, v.v > Math.max(0, o.v - 1.5) ? -3 : 0); why = why || 'dropback'; } }      // still level with a cyclist and the bend is here: let them go first
    this.sides(v); v.beside = v.latT - v.lat > .4 && this.beside(v, objs); v.lead = v.lets && v.lets.on ? null : lead; v.gap = leadGap;      /* one who waits at the kerb to let the bus by waits for nobody in front: drive_path.js tells it from a queue by that */ this.tuck(v, lead, leadGap, dt);
    if (lead && leadGap < 8 && !why) why = 'lead';
    if (v.back && !v.rev) v.back = false; if (bus && bus.v <= .1 && !bus.atStop && v.still > 2 && !(v.fav > this.time) && v.poke > this.time - 8 && !v.two) { v.poke = 0; v.back = true; const need = v.deep + .6; if (this.behind(v, need) > need - .2) { v.rev = need; v.still = 0; this.stats.drew = (this.stats.drew || 0) + 1; } else v.back = false; }      // the bus has stopped for our nose: draw it back in
    if (lead === bus && bus && v.still > 3 && bus.v < .1 && !bus.atStop && Math.abs(Math.cos(v.h - bus.h)) < .5 || v.thin > this.time && bus && bus.v < .3 && (bus.x - v.x) ** 2 + (bus.y - v.y) ** 2 < 130) v.thin = this.time + 4;      // half across in front of a bus that has stopped for us: on past it, close if need be
    this.passing(v, lead, leadGap, dt, bus, why);
    // ---- courtesy to a stag party of one: nobody sits for ever
    v.still = v.v < .25 ? v.still + dt : 0; v.reason = why; if (why !== 'exit') v.ex = null; v.stuck = v.still && why !== 'red' && !(lead && lead.stuck === 0) ? (v.stuck || 0) + dt : 0; if (v.still > 6 && why !== 'red' && why !== 'letby' && why !== 'letout') this.unjam(v, lead, dt, why); else if (v.still === 0 && v.ghost && (++v.gt > 90) && !(v.gs && !v.ghost.dead && sat(v, v.ghost, SA).d > -.15)) { v.ghost = null; v.gs = false; } if (v.gs && v.ghost && v.v > 1.2) { v.v = 1.2; v.a = Math.min(v.a, 0); }
    if (v.still > 12 || v.go1 || v.go2) this.letLoose(v); else if (v.v > .5) { v.px = v.x; v.py = v.y; v.pt = this.time; } if ((v.go1 || v.go2) && v.v > 1.5) { v.v = 1.5; v.a = Math.min(v.a, 0); }
    if (v.still > 7 && lead && lead.id === 'bus' && !v.honked && this.R() < dt * .02) { v.honked = true; this.env.emit('honk', { x: v.x, y: v.y, id: v.id }); }
    // ---- move
    acc = clamp(acc, -6.5, 3); v.a = damp(v.a, acc, acc < v.a ? 12 : 5, dt); if (v.v < .3 && acc < .05) { v.v = Math.max(0, v.v - 2 * dt); if (v.v < .06) v.v = 0; v.a = Math.min(v.a, 0); } else v.v = Math.max(0, v.v + v.a * dt);
    v.brake = v.a < -.55 || v.v < .15 && v.still < 25; this.move(v, v.v * (dt - v.lazy), dt - v.lazy);
  }
  aim(v) { const hi = v.hi ?? 2, lo = v.shift ? -9 : v.lo ?? -9; const w = lo > hi ? (lo + hi) / 2 : clamp(v.latT, lo, hi); return v.beside || w > v.lat && !v.two && this.bus && this.alongside(v, this.bus) > 0 ? Math.min(v.lat, hi) : w; }      // level with the bus nobody moves over towards it, whatever the reason
  leftOf(v) {                                                          // a cyclist or a car next to us on the left: no pulling in
    const c = Math.cos(v.h), s = Math.sin(v.h); for (const o of this.hash.near(v.x, v.y, 12, [])) { if (o === v || o.parked) continue; const dx = o.x - v.x, dy = o.y - v.y, f = dx * c + dy * s, l = -dx * s + dy * c; if (l > .3 && l < (o.wid + v.wid) / 2 + 1.3 && Math.abs(f) < (o.len + v.len) / 2 + 4) return true; } return false;
  }
  busBeside(v, bus, out, far) {                                        // swinging out by that much on the next stretch, would we come within 60 cm of a bus coming the other way?
    if (Math.cos(v.h - bus.h) > -.7) return false; const c = Math.cos(v.h), s = Math.sin(v.h), dx = bus.x - v.x, dy = bus.y - v.y, f = dx * c + dy * s, l = dx * s - dy * c;
    return f > -(bus.len + v.len) / 2 - 1 && f < far + bus.len / 2 + Math.max(0, bus.v) * 5 && l > -1 && l < 8 && l - out - (bus.wid + v.wid) / 2 < .6;
  }
  beside(v, objs) {                                                    // is somebody in the way of moving back in?
    const c = Math.cos(v.h), s = Math.sin(v.h); for (const o of objs) { if (o === v || Math.cos(o.h - v.h) < .5 && !o.person) continue; const dx = o.x - v.x, dy = o.y - v.y, f = dx * c + dy * s, l = -dx * s + dy * c; if (l > .3 && l < (o.wid + v.wid) / 2 + v.latT - v.lat && Math.abs(f) < (o.len + v.len) / 2 + (o.id === 'bus' ? 2 + o.v : 1)) return true; } return false;
  }
  corridor(v, R) {                                                     // points along the path ahead from the middle of the vehicle: x, y, distance
    const o = _pts; let m = 0, l = v.lane, s = v.s, k = 0, q = 0, lat = v.lat; const latT = this.aim(v), span = Math.max(5, Math.abs(latT - lat) * 2.1), st = 1.25;
    while (q < R && m < 766) { if (s > l._len) { s -= l._len; l = v.path[k++]; if (!l) break; if (!l._cap) caps(l); continue; } l.line.at(s, V2); const e = Math.min(1, q / span), la = lat + (latT - lat) * e; o[m] = V2.x - Math.sin(V2.h) * la; o[m + 1] = V2.y + Math.cos(V2.h) * la; o[m + 2] = q; m += 3; s += st; q += st; }
    return m / 3;
  }
  /* a junction in two parts with no room for v to stand between them: only when the second part is free too, and then both are claimed at once. They used to take the first and wait in the middle for the second, and three or four of them shut the whole junction that way */
  through(v, k, eta, D) {
    v.part = 0; if (v.go1 || v.go2) return true; let d = D + v.path[k]._len, gap = 0, end = k;
    for (let j = k + 1; j < v.path.length; j++) { const l = v.path[j]; if (l.kind !== 'turn') { if (l.signals && l.signals.length || (gap += l._len) > v.len + 2.5) break; d += l._len; continue; } gap = 0;
      if (!(v.claim && v.claim.includes(l))) { if (!this.free(v, l, eta + (d - D) / Math.max(v.v, 4), d)) { v.part = l.id; return false; } } end = j; d += l._len; }
    for (let j = k + 1; j <= end; j++) { const l = v.path[j]; if (l.kind !== 'turn' || v.claim && v.claim.includes(l)) continue; (v.claim ||= []).push(l); let s = this.claims.get(l.id); if (!s) this.claims.set(l.id, s = new Set()); s.add(v); }
    return true;
  }
  /* metres to the next left or right turn on v's way, 1e9 if there is none within `most` (0: in one) */
  bendIn(v, most) { if (v.lane.kind === 'turn' && v.lane.turn !== 's') return 0; let d = v.lane._len - v.s; for (let k = 0; k < v.path.length && d < most; k++) { const l = v.path[k]; if (l.kind === 'turn' && l.turn !== 's') return d; d += l._len; } return 1e9; }
  /* the net under everything: whoever has not got 1.5 m further for a minute, and is not waiting for a red light, a zebra, the bus or in a queue behind such a wait, is let out. First one of them goes on, at walking pace, past the one it touches or waits for;
     if that has not helped after 20 s it is taken away where nobody sees it, and in view it drives off past everything that stands there */
  legit(v) {
    let r = v; this.ring = false; this.trying = false; for (let n = 0; r && n < 40; n++) { if (r !== v && r.go1 && this.time - r.go1 < 20) this.trying = true; if (r !== v && (!r.lane || r.id === 'bus')) return true; if (r.hold || r.phys || r.rev || r.turnOf || r.reason === 'red' && !(r.still > 75 && r.lead && r.lead.lane) /* longer than a whole round of the lights: it has had its green and could not go */ || r.reason === 'zebra' || r.reason === 'bus' || r.reason === 'yield' || r.reason === 'letby' || r.reason === 'letout' || r.ex === 'red' || r.ex === 'bus') return true;
      if (r !== v && (r.v > .5 || this.time - r.pt < 20)) return true; let q = r.lead; if (!q && typeof r.ex === 'string' && r.ex[0] === 'v') { const id = r.ex; q = this.v.find(o => o.id === id); } if (!q || q === v) { this.end = r; this.ring = !!q; return false; } r = q; }
    this.end = null; return false;
  }
  letLoose(v) {
    const t = this.time; if (v.v > .5 || (v.x - v.px) ** 2 + (v.y - v.py) ** 2 > 2.25) { v.px = v.x; v.py = v.y; v.pt = t; v.go1 = 0; if (t - v.go2 > 15) v.go2 = 0; return; }
    if (t < v.chk) return; v.chk = t + 1; const b = v.by, both = !v.reason && !v.lead && b && !b.dead && b.lane && b.by === v && !b.reason && b.v < .1 && Math.hypot(b.x - v.x, b.y - v.y) < (b.len + v.len) / 2 + 1;      /* both: corner against corner, each the only thing in the other's way */ if (t - v.pt < (both ? 15 : 25) || v.reason === 'red') return; const ok = this.legit(v); if (!both && t - v.pt < 60 && (ok || !this.ring) && !v.go1) return;      /* a ring, everyone in it standing for 20 s and more, will not undo itself: no need to wait out the minute */ if (ok) { v.pt = t - 40; v.go1 = v.go2 = 0; return; } const S = this.stats;
    if (!v.go1) {
      let o = null, d = -.2; for (const q of this.hash.near(v.x, v.y, v.len / 2 + 4, _n2)) { if (q === v || !q.lane || q.v > .3) continue; const e = sat(v, q, SA).d; if (e > d) { d = e; o = q; } } o = o || v.by && !v.by.dead && v.by.lane && v.by || this.end === v ? o || v.by || null : v.lead && v.lead.lead === v ? v.lead : null;
      if (this.ring) { if (this.trying) return; if (!o) o = v.lead && v.lead.lane ? v.lead : null; }      /* three or more, each waiting for the next: the first of them to have waited long enough goes past the one in front of it */
      if (o && o.go1 && t - o.go1 < 20) return;      /* the other one of the two is trying already */
      if (!o && !this.ring && this.end !== v) return;      /* in the queue behind the one it is about: that one is let loose, not this one */
      if (o && o.two === 1 && !v.two && !o.go1 && t - o.pt > 30 && t - v.pt < 75) return;      /* the cyclist first */
      v.go1 = t; S.loose = (S.loose || 0) + 1; if (o && o.lane) { v.ghost = o; v.gs = true; v.gt = 0; } return;
    }
    if (t - v.go1 > 20 && !v.go2) { S.resolved++; if (this.env.hidden(v)) { v.gone = true; return; } v.go2 = t; S.drove = (S.drove || 0) + 1; }
    if (v.go2 && t - v.go2 > 20) { if (this.env.hidden(v)) v.gone = true; }
  }
  /* may v, let loose, go past o as if it were not there? Only what stands, and never the bus, a person or anything put there by the story */
  past(v, o) { return v.go2 > 0 && !!o.lane && !o.hold && !o.phys && o.v < .3 && o.still > 5; }
  /* pull out round something that is not going to move: a bus at its stop, a hazard-lit car, a slow cyclist */
  passing(v, lead, gap, dt, bus, why) {
    // left standing half beside the bus, each waiting for the other: with the road clear all the way past, finish the overtaking; if not, and there is room behind, back out and let the bus go
    if (v.finish && !v.shift) v.finish = false; if (v.finish && v.v < .1 && v.still > 2.5 && !v.rev && bus && bus.v < .2 && this.behind(v, 3) > 1.8) { v.rev = 1.6; v.still = 0; v.latT = Math.min(v.latT, v.lat - .3); this.stats.nudged = (this.stats.nudged || 0) + 1; return; }      // wedged against its flank: back a little, straighten, on
    if (v.out && this.alongside(v, bus) < 0) { v.out = false; v.latT = v.bias; }
    if (bus && (!v.two || bus.waitsFor === v.id && this.wf && this.wf.id !== null && this.time - this.wf.t > 6) && v.v < .3 && bus.v < .2 && (!bus.atStop || bus.pullOut) && v.still > 3 && (bus.idle || 0) > 3 && !v.finish && (lead === bus || !lead || why === 'dropback' || why === 'yield')) { const a = this.alongside(v, bus);
      if (a > 0) { if (this.wayPast(v, bus)) { v.latT = Math.min(v.lat, this.offAt(v, bus) - bus.wid / 2 - v.wid / 2 - .95); v.shift = { o: bus, t: 0 }; v.look = 0; v.finish = true; this.stats.finished = (this.stats.finished || 0) + 1; return; }
        if (!v.two && v.still > 4 && a < 1.3) { const need = a * bus.len + 2.5; if (this.behind(v, need) > need - .5 && this.backOff(v, need)) { v.shift = null; v.latT = v.lat; v.out = true; this.stats.backed = (this.stats.backed || 0) + 1; return; } } } }
    if (v.shift) {
      const o = v.shift.o, c = Math.cos(v.h), s = Math.sin(v.h), rel = (o.x - v.x) * c + (o.y - v.y) * s; v.shift.t += dt;
      if (o.two === 1 && !v.two && rel > (o.len + v.len) / 2 - .5 && Math.min(this.bendIn(v, 30), o.lane ? this.bendIn(o, 30) : 1e9) < 1e9) { v.shift = null; v.latT = v.bias; v.look = -4; v.ind = 0; return; }      // a bend is coming, ours or theirs: stay behind until after it
      if (o.two === 1 && why === 'red' && rel > (o.len + v.len) / 2 - .5) { v.shift = null; v.latT = v.bias; v.look = -4; v.ind = 0; return; }      // a red light: behind the cyclist, not out beside them
      if (o.v > 1.2 && o.two !== 1 && rel > -2 && !(o === bus && o.v < 5 && this.alongside(v, o) > 0 && this.wayPast(v, o))) { v.shift = null; v.latT = v.bias; v.look = -3; v.ind = 1; return; }
      if (lead && lead !== o && Math.cos(lead.h - v.h) < -.3 && gap < 26 && rel > (o.len + v.len) / 2 + .5) { v.shift = null; v.latT = v.bias; v.look = -4; v.ind = 0; return; }
      if (rel < -(o.len + v.len) / 2 - (o.two ? 2 : .8) - (o === bus ? .4 * Math.max(0, o.v) + 1.5 * clamp(o.v - v.v, 0, 9) : 0) /* past the bus and faster than it: in again. By the speed of the bus alone it never came to that while the bus was pulling away behind it */ || o.dead || v.shift.t > 45) { v.shift = null; v.latT = v.bias; v.ind = v.two === 1 ? 0 : 1; } else if (rel > v.len / 2 + o.len / 2 - 2 && v.two !== 1) v.ind = -1; else v.ind = 0;
      return;
    }
    if (bus && lead !== bus && bus.v > .5 && (bus.x - v.x) ** 2 + (bus.y - v.y) ** 2 < 2500 || v.yielding || v.hug || face0(this, v, lead)) return;
    if (!lead || lead.parked && !lead.hz && false) return; const slow = (lead.v || 0) < .4 ? 1 : lead.two === 1 && v.two !== 1 && lead.v < v.lane.limit * MPH * .72 ? 2 : 0; if (!slow || gap > 16 || lead.person) return;
    const al = Math.cos((lead.h || 0) - v.h); let ok = false;
    if (lead === bus) ok = bus.atStop && !bus.pullOut && bus.v < .2; else if (lead.block) ok = !lead.noPass; else if (lead.hz) ok = true; else if (slow === 2) ok = al > .7; else if (lead.two === 1) ok = lead.still > 2; else if (lead.hold) ok = true;
    if (!ok || v.lane.kind === 'turn' && !(lead.off === true && v.lane.turn === 's')) return; v.look = (v.look || 0) + dt; if (v.look < (slow === 2 ? .3 : 1.4 + (v.polite ? 1 : 0))) return;
    // room: to the end of the lane, past any line, and nothing coming the other way. A cyclist rides on while being passed: far is where we would be back in
    const c = Math.cos(v.h), s = Math.sin(v.h), rel = (lead.x - v.x) * c + (lead.y - v.y) * s, side = -(lead.x - v.x) * s + (lead.y - v.y) * c, need = rel + lead.len / 2 + v.len / 2 + 9, own = lead.off === true && this.offAt(v, lead) !== null && this.offAt(v, lead) - lead.wid / 2 - v.wid / 2 - .6 >= v.wid / 2 - v.lane.width / 2 - .35, far = slow === 2 ? need + lead.v * ((need - lead.v * 2) / Math.max(1.6, Math.max(5, Math.min(8, v.v + 3)) - lead.v) + 2.5) : need; if (!own && v.lane.kind === 'turn') return; if (!own) { let D = -v.s, l = v.lane, k = 0; for (;;) {      /* own: past road works that are open again, without leaving our side: that may be done at a junction too */
      for (const g of l.signals || _none) if (D + g.s > 0 && D + g.s < far + (lead.two === 1 && this.net.signals[g.id].state(g.group) !== 'g' ? 40 : 6)) return; for (const x of l.crossings) if (D + x.s > -2 && D + x.s < far + 6) return; D += l._len; if (D > far + (lead.two === 1 ? 30 : 0)) break; l = v.path[k++]; if (!l) { if (D > far) break; return; } if (l.kind === 'turn' && (l.turn !== 's' || D < far && conf(l, this.net).length)) return; } if (lead.two === 1 && lead.lane && this.bendIn(lead, need + 30) < 1e9) return; }
    const L = own ? { off: this.offAt(v, lead) } : v.lane.line.nearest(lead.x, lead.y, v.s + rel, 25), half = lead.wid / 2 * Math.abs(al) + lead.len / 2 * Math.abs(Math.sin((lead.h || 0) - v.h)), right = L.off - half - v.wid / 2 - (lead.two === 1 ? 1.05 : lead === bus ? .95 : .6);      /* its mirrors stick out 30 cm */ if (bus && !v.two && right < v.lat - .15 && this.busBeside(v, bus, v.lat - right, rel + lead.len / 2 + 6)) return; if (right > v.lat - .1) { v.latT = Math.min(v.latT, right); v.shift = { o: lead, t: 0 }; return; }
    const out = -right, w = v.lane.width; if (out > 4.2) return; let sp = Math.max(5, Math.min(8, v.v + 3)), T = need / sp + 1.5; if (slow === 2) T = (need - lead.v * 2) / Math.max(1.6, sp - lead.v) + 2.5, sp = 8;
    if (out > w / 2 - v.wid / 2 + .35) {                                 // using the other side of the road: nothing may be coming
      const reach = need + T * 11, coming = o => { if (o === v || o === lead) return false; const ex = o.x - v.x, ey = o.y - v.y, f = ex * c + ey * s, l = Math.abs(-ex * s + ey * c); if (f < 0 || f > reach + o.len || l > 5 + f * .16) return false; const a = Math.cos(o.h - v.h); return a < -.2 ? (o.v > .3 || f < need + 6) : f < need + 2 && -ex * s + ey * c < v.lat - .8 && l < out + 2; };
      for (const o of this.v) { if (coming(o)) return; if (o !== v && o !== lead && !o.two && o.v < 2 && Math.cos(o.h - v.h) > .7) { const ex = o.x - v.x, ey = o.y - v.y, f = ex * c + ey * s; if (f > rel + 1 && f - o.len / 2 < need + 1 && Math.abs(-ex * s + ey * c) < 2.6) return; } }      // a queue already stands where we would have to get back in
      if (bus && bus !== lead && coming(bus)) return; for (const o of this.env.blocks) if (coming(o)) return;
    }
    v.latT = right; v.shift = { o: lead, t: 0 }; v.look = 0;
  }
  /* meeting the bus where the two lanes lie close together: over towards our own kerb in good time, as far as there is room, so that its mirrors clear us */
  lean(v, bus) {
    const free = !v.shift && !v.sq && !v.tk && !v.rev && v.meet === undefined && v.lane.kind === 'road'; let g = 9; if (!free) { v.leans = 0; return; }
    if ((v.x - bus.x) ** 2 + (v.y - bus.y) ** 2 < 4900) { PW.len = v.len; PW.wid = v.wid; for (let k = 0; k < 2; k++) {      /* where we are, and 8 m on */
      if (!k) { PW.x = v.x; PW.y = v.y; PW.h = v.h; } else { const e = Math.min(v.lane._len, v.s + 8), p = v.lane.line.at(e, V4), h = v.lane.line.smoothHeading(e); PW.x = p.x - Math.sin(h) * v.lat; PW.y = p.y + Math.cos(h) * v.lat; PW.h = h; }
      for (const r of this.sweep) if (!r.w && (r.x - PW.x) ** 2 + (r.y - PW.y) ** 2 < 80 && Math.cos(r.h - PW.h) < -.5) g = Math.min(g, -sat(PW, r, SA).d); } }
    if (g > 8) { if (v.leans > 0 && (v.leans -= .034) <= 0) { v.leans = 0; v.latT = v.bias; } return; }
    if (g > .68) { if (v.leans) v.leans = 1; return; } const to = Math.min(v.lat + .75 - g, v.bias + this.room(v, clamp(v.lane.width / 2 - v.wid / 2 - v.bias - .1, 0, .6)));      /* never over the kerb */
    if (to > v.latT + .05 && !this.leftOf(v)) { v.latT = to; v.leans = 1; } else if (v.leans) v.leans = 1;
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
    let hi = v.lets ? 6 : 2, lo = -9; const near = this.env.parked; if (near) { const c = Math.cos(v.h), s = Math.sin(v.h), R = 7 + v.v; for (const o of near(v.x + c * R * .5, v.y + s * R * .5, R)) { const dx = o.x - v.x, dy = o.y - v.y, f = dx * c + dy * s; if (f < -v.len / 2 - o.len / 2 - .5 || f > R + 3) continue; const p = this.offAt(v, o); if (p === null) continue; const a = Math.abs(Math.cos(o.h - v.h)), w = o.wid / 2 * a + o.len / 2 * Math.sqrt(1 - a * a) + v.wid / 2 + .1; if (p > 0) hi = Math.min(hi, p - w); else lo = Math.max(lo, p + w); } }
    for (const o of this.env.blocks) if (o.off === true && (o.x - v.x) ** 2 + (o.y - v.y) ** 2 < 400) { const f = (o.x - v.x) * Math.cos(v.h) + (o.y - v.y) * Math.sin(v.h); if (f < -v.len / 2 - o.len / 2 - .5) continue; const p = this.offAt(v, o); if (p !== null && p > 0) hi = Math.min(hi, p - o.wid / 2 - v.wid / 2 - .2); }      // road works that are open again: past them on their right
    if (v.lane.left != null && !v.lets) hi = Math.min(hi, Math.max(.25, v.bias));      // another lane going our way on the left: that is no room to move into
    v.hi = hi; v.lo = lo;
  }
  offAt(v, o) { let l = v.lane, best = null, s = v.s; for (let k = 0; k < 3 && l; k++) { const q = l.line.nearest(o.x, o.y, k ? 0 : s, 40); if (q.s > .05 && q.s < l.line.length - .05 && (best === null || Math.abs(q.off) < Math.abs(best))) best = q.off; l = v.path[k]; } return best !== null && Math.abs(best) < 5 ? best : null; }
  room(v, want) { this.sides(v); return clamp(v.hi - v.bias, 0, Math.min(want, 1.15)); }
  giveRoom(v, dt) {                                                    // caught in the bus's path nose to nose: pull well in, and if that will not do, back up
    v.gr = (v.gr || 0) + dt; if (!v.shift) { this.sides(v); v.latT = v.bias + clamp(v.hi - v.bias, 0, .9); } if (v.gr > 1.6 && v.v < .4 && !v.rev && !(this.out && Math.cos(v.h - this.bus.h) < -.5 && v.nose > 11)) this.backOff(v, 16);
  }
  /* the bus wants over into the lane on its right, out of a bus lane (mergeS: where on its route it starts to move over). One driver there lets it in: the first who can do it by easing off, and everybody in front of that one drives on past */
  letIn(v, bus, cap) {
    const c = Math.cos(bus.h), s = Math.sin(bus.h); let G = this.giver; if (bus.ind !== -1) return false;
    if (G && (G.m !== bus.mergeS || this.time - G.seen > 1)) { for (const o of this.v) o.mg = 0; G = this.giver = null; }      /* over, or it has gone another way */
    const room = (d, bv) => { const k = clamp(bv / 6, 0, 1); return 3 * k - (clamp(d + 6, 0, 30) + bus.len / 2) * (1 - k); };      /* behind the tail of a bus that is moving; while it stands, a nose no further than where the bus starts to move over is in nobody's way */
    if (!G) {
      const d = Math.max(0, bus.mergeS - bus.s - bus.len / 2), t = Math.sqrt(bus.v * bus.v + 2 * d) - bus.v + 2, vb = bus.v + t * .5; let best = null, bg = 1e9; if (t > 11) return false;
      for (const o of this.v) { if (o.two === 1 || o.phys || o.hold || o.rev || o.lane.kind !== 'road' || Math.cos(o.h - bus.h) < .9) continue; const l = -(o.x - bus.x) * s + (o.y - bus.y) * c; if (l > -2 || l < -6.5) continue;
        const g = -((o.x - bus.x) * c + (o.y - bus.y) * s) - (bus.len + o.len) / 2; if (g > 60 || g >= bg) continue; if (o.mgX === bus.mergeS || 2 * (room(0, vb) + .8 * Math.min(o.v, vb) - g - (vb - o.v) * t) / (t * t) > 1.8) continue; best = o; bg = g; }
      if (!best) return false; G = this.giver = { v: best, m: bus.mergeS, seen: this.time }; this.stats.letIn = (this.stats.letIn || 0) + 1; }
    if (G.v !== v) return false; G.seen = this.time; const g = -((v.x - bus.x) * c + (v.y - bus.y) * s) - (bus.len + v.len) / 2, e = g - room(bus.mergeS - bus.s, bus.v) - .8 * v.v; const left = bus.mergeS + 6 - bus.s - ((v.x - bus.x) * c + (v.y - bus.y) * s + v.len / 2), past = g > 1;      /* metres to where it stops at the latest, until the bus has gone past */
    if (!past && v.v * v.v / 5 > left + 1 || !v.mg && e < -1.5 && (v.v < .5 || bus.v < .5 && v.v * v.v / 3.6 > e + .8 * v.v + 1.5 + v.v * v.v / 3.6)) { for (const o of this.v) o.mg = 0; v.mgX = bus.mergeS; this.giver = null; return false; }      /* too far forward already: on past it, the next one then */ { const mg = v.mg || e > -1.5 ? 1 : 0; for (const o of this.v) { const l = -(o.x - bus.x) * s + (o.y - bus.y) * c; o.mg = mg && (o === v || l < -2 && l > -6.5 && Math.cos(o.h - bus.h) > .7 && (o.x - v.x) * c + (o.y - v.y) * s < -(o.len + v.len) * .4) ? 1 : 0; } }      /* mg: read by the driver of the bus, who need not look out for this one, nor for those queueing behind it */
    cap(v.v < .3 && e < 0 ? -1 : e < 1 ? clamp((e - 1) * .25 + (Math.max(0, bus.v - 1) - v.v) * .8, -2, 0) : clamp(e * .25 + (bus.v - v.v) * .8, -2, 3)); if (!past) cap(left < .5 ? (v.v > .3 ? -2.5 : -1) : Math.min(3, Math.max(-2.5, (Math.sqrt(3 * left) - v.v) * 1.5))); return e < 12;
  }
  letOut(v, bus, dt, cap) {
    let w = v.lout; const c = Math.cos(bus.h), s = Math.sin(bus.h), f = (v.x - bus.x) * c + (v.y - bus.y) * s - v.len / 2;
    if (!w) {
      if (!((bus.idle || 0) > 10) || bus.ind !== -1 || bus.serving || this.env.busStop && this.env.busStop(bus.s) < 40) return false; { const D = this.env.route; if (D && Math.cos(D.smoothHeading(Math.min(D.length - 1, bus.s + 32)) - D.smoothHeading(bus.s)) < .8) return false; } const l = v.lane;
      if (f < 40 || f > 100 || Math.cos(v.h - bus.h) > -.8 || Math.abs((v.x - bus.x) * -s + (v.y - bus.y) * c) > 8 || l.kind !== 'road' || v.v < 2 || v.shift || v.loAt === bus.s) return false;
      const d = f - bus.len / 2 - 34; if (d < v.v * v.v / 2.6 + 2) return false; v.loAt = bus.s; if (!v.polite || this.R() > .6 || l._len - v.s - v.len / 2 < d + 1 || this.v.some(o => o.lout)) return false;      // asked once; and never so that it stands in a junction
      w = v.lout = { t: 0, x: v.x + Math.cos(v.h) * d, y: v.y + Math.sin(v.h) * d }; this.stats.letOut = (this.stats.letOut || 0) + 1; }
    w.t += dt; if (f + v.len < -bus.len / 2 || w.t > 45 || w.t > 18 && bus.v < .3 && !bus.out || bus.serving || (bus.ind !== -1 && !bus.out && bus.v < .3)) { v.lout = null; return false; }
    const d = (w.x - v.x) * Math.cos(v.h) + (w.y - v.y) * Math.sin(v.h); if (d < .4) cap(v.v > .3 ? -1.6 : -1); else cap(clamp((Math.sqrt(2.2 * d) - v.v) * 1.5, -2, 2)); return true;
  }
  turnOff(v) {
    const N = this.net.lanes, D = this.env.route; v.offL = v.lane; if (v.lane.ring) return; for (const id of v.lane.next) { const t = N.get(id), to = t && N.get(t.to); if (!to || t.turn !== 'l' || t.yield === 'ring' || to.line.length < 40 || !to.next.length) continue; const q = to.line.at(20, V2), n = D && D.nearest(q.x, q.y, this.bus.s + 60, 120); if (!n || Math.abs(n.off) < 12) continue; const o = v.path[0]; if (v.claim && v.claim.includes(o)) this.unclaim(v, o); v.path.length = 0; caps(t); v.path.push(t); this.extend(v); this.stats.turnedOff = (this.stats.turnedOff || 0) + 1; return; }
  }
  letBy(v, bus, dt, cap, f, l, same, c, s) {                           // a cyclist with the bus close behind for a minute pulls in at the next good place, waits at the kerb until its tail is past, and rides on
    if (same < .5 || f < -bus.len / 2 - 2 || f > 60) v.tail = 0; else if (f > bus.len / 2 && f < bus.len / 2 + 22 && l < 6 && v.v > 1) v.tail = (v.tail || 0) + dt;
    if (!v.lets && v.tail > 25 && v.lane.kind === 'road' && v.offL !== v.lane && v.path[0] && v.path[0].turn !== 'l' && v.lane._len - v.s > 14 && v.lane._len - v.s < 90) this.turnOff(v);
    if (!v.lets && v.tail > 60 && v.lane.kind === 'road' && this.env.letby) for (const [x, y, h] of this.env.letby) { const d = (x - v.x) * c + (y - v.y) * s; if (d < 9 || d > 45 || Math.cos(h - v.h) < .9) continue; const q = v.lane.line.nearest(x, y, v.s + d, 30); if (q.s < v.s + 8 || q.s > v.lane._len - 3 || q.off < -.2 || q.off > 5 || Math.hypot(v.lane.line.at(q.s, V2).x - x, v.lane.line.at(q.s, V2).y - y) > Math.abs(q.off) + .5) continue; if (v.lets && d > v.lets.d) continue; if (this.v.some(o => o !== v && o.two && (o.x - x) ** 2 + (o.y - y) ** 2 < 9)) continue; v.lets = { x, y, d, off: q.off, lane: v.lane, t: 0, on: 0 }; v.shift = null; }
    const w = v.lets; if (!w) return false; w.t += dt; const d = (w.x - v.x) * c + (w.y - v.y) * s;
    if (f < -bus.len / 2 - v.len / 2 - .5 || same < .5 || f > 70 || v.lane !== w.lane || !w.on && w.t > 25 || w.on > 40 && f > bus.len / 2 + (bus.v < .3 && !bus.out ? 3 : 6)) { v.lets = null; v.tail = 0; v.hugT = 0; v.hug = 0; v.latT = v.bias; return false; }
    v.hug = 1; if (d < 16) v.latT = w.off; if (w.on || d < .5) { w.on += dt; cap(v.v > .3 ? -2 : -1); } else cap(clamp((Math.sqrt(1.6 * d) + .3 - v.v) * 1.5, -2.2, 2)); return true;
  }
  keepBack(v, bus, dt, cap) {                                          // the bus is out in the other lane and will come back in: nobody on two wheels comes up on its inside
    const c = Math.cos(v.h), s = Math.sin(v.h), dx = v.x - bus.x, dy = v.y - bus.y, f = dx * c + dy * s, l = Math.abs(-dx * s + dy * c); if (Math.cos(bus.h - v.h) < .7 || l > 7 || f > -1) return;
    if (this.time - (v.kbAt ?? -9) > 3) v.kb = v.kbs = 0; v.kbAt = this.time; const gap = -f - (bus.len + v.len) / 2, side = l - (bus.wid + v.wid) / 2; if (gap > 18) return;
    if (gap > -.8) { if (v.kb > 40) return; if (v.v < .5) v.kb += dt; const w = Math.sqrt(2.4 * Math.max(0, gap - 2)) + Math.max(0, bus.v) * .8; if (v.v > w) cap(Math.max(-4, (w - v.v) * 2)); }      // behind its tail: stay there
    else if (bus.v > 1 || side < .6) { if (v.kbs > 8) return; v.kbs += dt; cap(v.v > .3 ? -1.8 : -.5); }      // beside its rear half: ease off and let it in
  }
  hugKerb(v, bus, dt, cap) {                                           // a cyclist who hears the bus coming holds the kerb, and stops if it is close behind
    const c = Math.cos(v.h), s = Math.sin(v.h), f = -((bus.x - v.x) * c + (bus.y - v.y) * s), l = Math.abs((bus.x - v.x) * -s + (bus.y - v.y) * c), same = Math.cos(bus.h - v.h); if (this.letBy(v, bus, dt, cap, f, l, same, c, s)) return;
    if (same < .5 || bus.v < 1.5 || f < -bus.len / 2 - 2 || f > 34 || l > 6) { if (v.hug) { v.hug = 0; if (!v.shift) v.latT = v.bias; } if (f < -bus.len / 2 - 2 || f > 34 || same < .5) v.hugT = 0; return; }
    v.hug = 1; if (v.shift) { v.shift = null; } const w = v.lane.kind === 'road' ? v.lane.width / 2 : 1.4; v.latT = Math.max(v.bias, w - .42); if (f < 22 && f > bus.len / 2 + 1) { v.hugT = (v.hugT || 0) + dt; if (v.hugT > 7) { if (v.hugT > 67) v.hugT = 0; return; } }      // it has had its chance to come by and stays behind: ride on at our own pace, and offer again later
    if (f > bus.len / 2 + 1) { if (v.v < 2.6) return; const D = this.env.route, n = D && D.nearest(v.x, v.y, bus.s, 60); if (!n || Math.abs(n.off) < 1.275 + v.wid / 2 + 1.5) return; }      // ease off for it, never stop, and only where it can go by with 1.5 m to spare
    if (f < 22) cap(v.v > 2.2 ? -1.6 : f < 14 ? -1.2 : 0);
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
    const c = Math.cos(v.h), s = Math.sin(v.h), g = ds + Math.sign(ds) * .1, dl = clamp(this.aim(v) - v.lat, -1, 1) * Math.min(.05, Math.abs(v.shift && v.shift.o === this.bus && ds > 0 && v.v < 1 ? g : ds) * .5); PR.x = v.x + c * g - s * dl; PR.y = v.y + s * g + c * dl; PR.h = v.h + (v.steer || 0) * ds / v.wb; PR.len = v.len; PR.wid = v.wid;
    const try1 = (o, m) => { if (o === v || o === v.ghost || o.dead || v.go2 && this.past(v, o)) return false; const d = sat(PR, o, SA).d; return d > -m && d > sat(v, o, SB).d + 1e-4; };
    const b = this.bus, tall = v.tall; if (b && tall) { ARM.x = b.x + Math.cos(b.h) * 5.3; ARM.y = b.y + Math.sin(b.h) * 5.3; ARM.h = b.h; }      // its two mirrors: 1.52 m out, above the cars and right in the way of a van, a lorry or another bus
    if (b && (try1(b, v.thin > this.time ? .02 : .12) || tall && try1(ARM, .12))) { v.hitB = this.time; return true; } for (const o of this.hash.near(v.x, v.y, v.len / 2 + 1.2, _n2)) if (try1(o, -.1 - clamp((v.still - 9) * .02, 0, .3))) { v.by = o; return true; } for (const o of this.env.blocks) if ((o.x - v.x) ** 2 + (o.y - v.y) ** 2 < 144 && try1(o, .04)) return true; return false;
  }
  move(v, ds, dt) {
    if (ds && this.blocked(v, ds)) { ds = 0; v.v = 0; v.a = 0; v.stops = (v.stops || 0) + 1; }
    v.s += ds; while ((v.meet || v.back) && v.s < 0 && v.hist.length) { v.path.unshift(v.lane); v.lane = v.hist.shift(); caps(v.lane); v.s += v.lane._len; }
    while (v.s > v.lane._len) { const n = v.path.shift(); if (!n) { v.s = v.lane._len; v.gone = true; break; } v.s -= v.lane._len; v.prevLane = v.lane; v.hist.unshift(v.lane); if (v.hist.length > 4) v.hist.pop(); v.lane = n; v.path.length < 2 && this.extend(v); if (v.two || true) { const nb = v.two ? Math.max(0, n.width / 2 - (v.two === 1 ? .75 : 1.2)) : v.bias; v.bias = nb; if (!v.shift && !v.sq && !v.tk) v.latT = nb; } }
    if (v.claim && v.claim.length) for (let i = v.claim.length - 1; i >= 0; i--) { const c = v.claim[i]; if (c !== v.lane && !v.path.includes(c)) { if (!(v.lane.kind === 'road' && v.s < v.len / 2 + .5 && v.prevLane === c)) { v.claim.splice(i, 1); const s = this.claims.get(c.id); if (s) { s.delete(v); if (!s.size) this.claims.delete(c.id); } } } }
    const rate = Math.abs(v.v) < .05 ? 0 : Math.min(1.7, .48 * Math.abs(v.v) + .02) * dt;      /* a standing car does not move sideways: it used to turn into the side of a bus that stood beside it, 2 cm a second */ v.lat += clamp(this.aim(v) - v.lat, -rate, rate);
    // both axles on the path
    let l = v.lane, s = v.s + v.wb / 2, k = 0; while (s > l._len && v.path[k]) { s -= l._len; l = v.path[k++]; if (!l._cap) caps(l); }
    const back = v.meet && ds < 0, lf = back ? v.latF = damp(v.latF === v.latF ? v.latF : v.lat, v.lat, Math.min(6, Math.abs(v.v) / v.wb), dt) : v.lat; if (back) v.latR = v.lat;   /* going backwards the tail leads */
    l.line.at(s, V2); const fx = V2.x - Math.sin(V2.h) * lf, fy = V2.y + Math.cos(V2.h) * lf, fh = l.line.smoothHeading(s, 1.5); l = v.lane; s = v.s - v.wb / 2; k = 0; while (s < 0 && v.hist[k]) { l = v.hist[k++]; s += l._len; }
    let bx = 0, by = 0; if (s < 0) { bx = Math.cos(l.line.at(0, V2).h) * s; by = Math.sin(V2.h) * s; } l.line.at(s, V2); const lr = v.latR = damp(v.latR === v.latR ? v.latR : v.lat, v.lat, Math.min(6, Math.abs(v.v) / v.wb), dt), gx = V2.x + bx - Math.sin(V2.h) * lr, gy = V2.y + by + Math.cos(V2.h) * lr, h = Math.atan2(fy - gy, fx - gx);
    v.steer = damp(v.steer, clamp(wrapAngle(fh - h) * 1.6, -.6, .6), 8, dt); v.turnIn = v.turnIn ? damp(v.turnIn, 0, Math.min(3, Math.abs(v.v) * .6), dt) : 0; v.h = h + v.turnIn; v.x = (fx + gx) / 2; v.y = (fy + gy) / 2; v.roll += ds / v.R;
  }
}
const _none = [], _near = [], _n2 = [], _n3 = [], _n4 = [], _pts = new Float64Array(768);
const _origNear = Hash.prototype.near; Hash.prototype.near = function (x, y, r, out) { if (out) empty(out); return _origNear.call(this, x, y, r, out || []); };

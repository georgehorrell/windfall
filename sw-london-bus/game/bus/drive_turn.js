/* Turning right at lights across the traffic coming the other way: wait inside the junction, short of its lanes, until there is time to clear.
   holdS: route position where the front stops; null when there is nothing to wait for or once the bus has set off. */
import { overlap } from './drive_sim.js';
import { wrapAngle } from '../core/geo.js';
/* has stood for three seconds because there is no room for it beyond the junction */
const held = c => c.reason === 'exit' && (c.v || 0) < .2 && (c.still || 0) > 3;
export class RightTurn {
  constructor(net, front, len, wid) { this.net = net; this.front = front; this.len = len; this.wid = wid; this.known = new Map(); this.clear(); }
  clear() { this.at = null; this.holdS = null; this.gone = false; this.t = this.free = 0; this.why = null; }
  /* where the lanes from ahead cross our way, for the line at route position q */
  plan(id, L, q, sig) {
    const key = id + ':' + q.toFixed(1); if (this.known.has(key)) return this.known.get(key); let out = null; const h0 = L.smoothHeading(Math.max(0, q - 5)), dh = wrapAngle(L.smoothHeading(Math.min(L.length, q + 45)) - h0);
    if (dh < -.6 && dh > -2.6) { const lanes = new Map(); let any = false; for (const d of [5, 15, 25]) { const p = L.at(Math.min(L.length, q + d)); for (const l of this.net.lanesNear(p.x, p.y, 22)) { any = true; if (l.kind === 'turn' && (l.turn === 's' || l.turn === 'l') && Math.cos(l.line.smoothHeading(0) - h0) < -.6 && this.along(l, sig)) lanes.set(l.id, l); } }
      if (!any) return null;      // not loaded yet
      const at = new Map(); let first = 1e9, last = -1; for (const [k, l] of lanes) { let a = 1e9, z = -1; const n = Math.ceil(l.line.length / .8); for (let i = 0; i <= n; i++) { const u = Math.min(l.line.length, i * .8), p = l.line.at(u), m = L.nearest(p.x, p.y, q + 18, 24); if (l.turn === 's' && Math.abs(m.off) < 3.2 && m.s > q + .5 && m.s < q + 34) first = Math.min(first, m.s); if (Math.abs(m.off) < this.wid / 2 + 1.35 && m.s > q + .5 && m.s < q + 34 && Math.abs(wrapAngle(L.smoothHeading(m.s) - h0)) < 1.9) { a = Math.min(a, u); z = Math.max(z, u); if (l.turn === 's') last = Math.max(last, m.s); } } if (z >= 0) at.set(k, { a, z }); }
      if (last > 0 && wrapAngle(L.smoothHeading(first) - h0) > -1.1) out = { hold: Math.max(q - .3, first - 1), end: last + 1, at }; }
    this.known.set(key, out); return out; }
  /* does this lane get its green together with us? A road without a light always does */
  along(l, sig) { let p = sig && this.net.lane(l.from); for (let i = 0; i < 3 && p; i++) { const g = (p.signals || []).find(k => k.id === sig.id); if (g) return g.group === sig.group; const t = p.line.length > 40 ? null : this.net.lane((p.prev || [])[0]); p = t && this.net.lane(t.from); } return true; }
  /* does a standing car touch the ground our body covers through the turn? */
  inWay(c, L, s, P) { const m = L.at(P.hold); if (Math.hypot(c.x - m.x, c.y - m.y) > 24 || Math.cos(c.h - L.smoothHeading(s)) > .5) return false; const o = { x: c.x, y: c.y, h: c.h, len: c.len, wid: c.wid }; for (let u = s + 1; u < P.end + this.len / 2 + 3; u += 1) { const p = L.at(Math.min(L.length, u)); if (Math.hypot(p.x - c.x, p.y - c.y) < 10 && overlap({ x: p.x, y: p.y, h: L.smoothHeading(u), len: this.len, wid: this.wid + 1 }, o)) return true; } return false; }
  /* metres until this car's nose is in our way: null when it does not come that way or is past */
  far(c, P) { const l = c.lane; if (!l) return null; let k = P.at.get(l.id); if (k) return c.s - c.len / 2 > k.z ? null : { d: k.a - c.s - c.len / 2, in: true }; let acc = (l._len ?? l.line.length) - c.s; for (const p of c.path || []) { k = P.at.get(p.id); if (k) return { d: acc + k.a - c.len / 2, line: acc - c.len / 2 }; acc += p._len ?? p.line?.length ?? 0; if (acc > 90) break; } return null; }
  update(id, L, s, v, q, sig, cars, seen, dt) {
    const f = s + this.front; if (q !== null && (!this.at || Math.abs(this.at.q - q) > 1) && q - f < 45 && q - f > -1) { const P = this.plan(id, L, q, sig); if (P) { this.clear(); this.at = { ...P, q }; } }
    const P = this.at; if (!P) return null; if (s - this.len / 2 > P.end || f < P.q - 60) { this.clear(); return null; }
    if (f > P.hold + 1.5) this.gone = true; if (this.gone) { this.holdS = null; return null; }
    if (v < .3 && P.hold - f < 3) this.t += dt; const way = P.end + this.len - f, T = v > 2 ? way / Math.min(5, v + .7) : Math.max(0, 3.2 - v) / .8 + Math.max(0, way - 6) / 4.2; let who = null; const halt = new Map(); for (const c of cars) if ((c.reason === 'red' && (c.v || 0) < 1 || held(c)) && c.lane) halt.set(c.lane.id, Math.max(halt.get(c.lane.id) ?? -1, c.s));      // whoever queues behind a car that is held there is not coming either
    const slack = this.t > 20 ? .7 : 1.5;
    for (const c of cars) { const g = this.far(c, P); if (!g) continue; const w = c.v || 0; if (w < .4 && (!g.in && (c.reason === 'red' || c.lout || held(c) && g.line > 1) || c.yielding && g.d > .3) || !g.in && w < 3 && (halt.get(c.lane.id) ?? -1) > c.s) continue; if (g.line !== undefined && c.reason === 'red' && g.line > w * w / 7 + 1) continue; const t = w > 1 ? g.d / w : Math.sqrt(Math.max(0, g.d) * 1.4); if (t < T + slack) { who = c; break; } }
    if (!who && this.t < 40 && (P.hold - f < 12)) for (const c of cars) if ((c.v || 0) < .5 && this.inWay(c, L, s, P)) { who = c; break; }      // it stands so far forward that we would not get round it: let it go first
    if (!who) for (const e of seen || []) if (!e.person && !e.post && !e.o.parked && e.v < 1 && e.s > P.end - 2 && e.s - e.hs < P.end + this.len + 2 && Math.abs(e.off) < 1.6) { who = e.o; break; }      // no room to get clear beyond
    this.why = who; this.free = who ? 0 : this.free + dt; if (!who && this.free > .4 && P.hold - f < 6) { this.gone = true; this.holdS = null; } else this.holdS = P.hold; return this.holdS; }
}

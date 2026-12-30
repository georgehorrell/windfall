// The driver's hands on the wheel. They go round with the rim, and one at a time let go, slide back along it and take a new grip: pull and push, as it is taught. The hands themselves are in people_hands.js.
import { Hands, HOME } from './people_hands.js';
import { clamp, damp, lerp } from '../core/geo.js';
/* degrees up the rim from a quarter to three: a hand lets go at LO or HI and never passes LOW or TOP (just short of 11 and 1 o'clock), so the speedometer stays in sight */
const DEG = Math.PI / 180, LO = -14, HI = 50, TOP = 52, LOW = -21, GAP = 121, REST = [HOME + 3, HOME - 3], ease = x => x * x * (3 - 2 * x), S = (a, b, x) => ease(clamp((x - a) / (b - a), 0, 1));
export class Driver {
  constructor(W) { this.W = W; this.hands = null; this.busy = false; this.rot = 0; this.last = 0; this.rate = 0; this.idle = 0; this.arm = [0, 1].map(s => ({ t: REST[s], u: -1, from: 0, to: 0, dur: 1, slip: 0 })); this.ready(); }
  ready() { const m = this.W.ctx.mods.bus; if (!this.busy && m && m.body && m.anchors && m.anchors.wheel) this.load(m); }
  load(bus) { this.busy = true; const A = bus.anchors; new Hands().load(bus.materials, { tilt: (A.wheelTilt ?? 38) * DEG, radius: A.wheelRadius ?? .225 }).then(h => { h.mesh.position.set(A.wheel[0], A.wheel[1], A.wheel[2]); bus.body.add(h.mesh); this.hands = h; }).catch(e => this.W.ctx.warn('driver hands', e)); }
  update(dt, time) {
    const ctx = this.W.ctx, b = ctx.state.bus, ph = ctx.phase; if (!this.busy) { this.ready(); return; }
    const H = this.hands; if (!H) return; const on = b.cam === 'cab' && ph !== 'title' && ph !== 'menu'; H.mesh.visible = on; if (!on) return;
    this.rot = damp(this.rot, (b.steer || 0) * 9.2, 18, dt); const d = (this.rot - this.last) / DEG; this.last = this.rot;            // same as the wheel in bus/model.js
    if (dt > 0) this.step(dt, d); const calm = clamp(1 - Math.abs(this.rate) / 40, 0, 1);
    for (let s = 0; s < 2; s++) { const a = this.arm[s], u = a.u, open = u < 0 ? a.slip : Math.max(a.slip, S(0, .30, u) * (1 - S(.70, 1, u))); H.pose(s, a.t, open, u < 0 ? calm : 0, time); }
  }
  /* d: degrees the rim turned this frame, anticlockwise */
  step(dt, d) {
    this.rate = damp(this.rate, d / dt, 12, dt); const fast = clamp(Math.abs(this.rate) / 260, 0, 1); this.idle = Math.abs(this.rate) < 6 ? this.idle + dt : 0;
    for (let s = 0; s < 2; s++) {
      const a = this.arm[s], o = this.arm[1 - s], w = s ? d : -d; let slip = 0;
      if (a.u >= 0) { a.u += dt / a.dur; a.t += clamp(lerp(a.from, a.to, S(.24, .84, a.u)) - a.t, -900 * dt, 900 * dt); if (a.u >= 1) a.u = -1; }
      else {
        a.t += w; const out = a.t < LO || a.t > HI, back = this.idle > .8 && Math.abs(a.t - REST[s]) > 11;
        if ((out || back) && o.u < 0) { const v = s ? this.rate : -this.rate; a.u = 0; a.from = a.t = clamp(a.t, LOW, TOP); a.to = Math.abs(v) < 25 ? REST[s] : v < 0 ? Math.min(46, GAP - o.t) : -2; a.dur = back ? .85 : lerp(.66, .40, fast); }
        else if (a.t < LOW || a.t > TOP) { a.t = clamp(a.t, LOW, TOP); slip = .16; }                                      // both hands at the end of their reach: the rim runs through a loosened grip
      }
      a.want = slip;
    }
    // room for two thumbs at the top: a hand on its way there stops short of the other; if both hold on, the one going up lets the rim slip through
    const [l, r] = this.arm, over = l.t + r.t - GAP; if (over > 0) { const up = a => a.u >= 0 && a.to > a.from, a = up(l) ? l : up(r) ? r : l.u >= 0 ? r : r.u >= 0 ? l : d < 0 ? l : r; a.t -= over; if (a.u < 0) a.want = .16; }
    for (const a of this.arm) a.slip = damp(a.slip, a.want, a.want ? 20 : 7, dt);
  }
}

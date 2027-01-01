// The driver's hands on the wheel. They go round with the rim, and one at a time let go, slide back along it and take a new grip: pull and push, as it is taught. The hands themselves are in people_hands.js.
import { Hands, HOME } from './people_hands.js';
import { clamp, damp, lerp } from '../core/geo.js';
const UNIFORM = { top: 0x121826, bot: 0x15181f, acc: 0x10151f, shoe: 0x121314 }, WHO = ['suit_m'], SIZE = 1.06, FWD = .22, NEAR = 14;      // the seat comes forward by as much in bus/model.js: further back the arms do not reach the rim
/* degrees up the rim from a quarter to three: a hand lets go at LO or HI and never passes LOW or TOP (just short of 11 and 1 o'clock), so the speedometer stays in sight */
const DEG = Math.PI / 180, LO = -14, HI = 50, TOP = 52, LOW = -21, GAP = 121, REST = [HOME + 3, HOME - 3], ease = x => x * x * (3 - 2 * x), S = (a, b, x) => ease(clamp((x - a) / (b - a), 0, 1));
export class Driver {
  constructor(W) { this.W = W; this.hands = null; this.busy = false; this.rot = 0; this.last = 0; this.rate = 0; this.idle = 0; this.arm = [0, 1].map(s => ({ t: REST[s], u: -1, from: 0, to: 0, dur: 1, slip: 0 })); this.ready(); }
  ready() { const m = this.W.ctx.mods.bus; if (!this.busy && m && m.body && m.anchors && m.anchors.wheel) this.load(m); }
  load(bus) { this.busy = true; const A = bus.anchors; new Hands().load(bus.materials, { tilt: (A.wheelTilt ?? 38) * DEG, radius: A.wheelRadius ?? .225 }).then(h => { h.mesh.position.set(A.wheel[0], A.wheel[1], A.wheel[2]); bus.body.add(h.mesh); this.hands = h; }).catch(e => this.W.ctx.warn('driver hands', e)); }
  /* before the figures of a frame are placed: in the cab the camera sits where the figure's head is, in the automatic views as well, so not one frame of it there */
  show() { const c = this.W.ctx, ph = c.phase; this.inCab = c.state.bus.cam === 'cab' && ph !== 'title' && ph !== 'menu'; if (this.inCab) { if (this.man) this.man.hidden = true; } else if (this.hands) this.sitIn(); }
  update(dt, time) {
    const ctx = this.W.ctx, b = ctx.state.bus; if (!this.busy) { this.ready(); return; }
    const H = this.hands; if (!H) return; const on = this.inCab;
    const m = !on && this.man && !this.man.hidden ? this.man : null, near = !!m && (m.dist ?? 99) < NEAR; H.mesh.visible = on || near; if (near !== this.near) H.outside(this.near = near); if (m) m.f.bare = near;      // close up the figure wears the cab's hands, further off its own
    this.rot = damp(this.rot, (b.steer || 0) * 9.2, 18, dt); const d = (this.rot - this.last) / DEG; this.last = this.rot;            // same as the wheel in bus/model.js
    if (dt > 0) this.step(dt, d); const calm = clamp(1 - Math.abs(this.rate) / 40, 0, 1);
    for (let s = 0; s < 2; s++) { const a = this.arm[s], u = a.u, open = u < 0 ? a.slip : Math.max(a.slip, S(0, .30, u) * (1 - S(.70, 1, u))); if (on) H.pose(s, a.t, open, u < 0 ? calm : 0, time); else if (m) { this.grip(s, a.t, open, near); if (near) H.pose(s, a.t, open, 0, time, this.elbow(s)); } }
    if (!on && this.man) this.glance(dt, b, time);
  }
  /* ---- the driver as everybody else sees them: a figure like the passengers, in uniform. The hands go where the pair in the cab would, wrists as worked out there */
  sitIn() {
    const W = this.W, A = W.ctx.mods.bus.anchors.driver; let p = this.man; if (p && !p.gone) { p.hidden = false; return; }
    if (!A) return; const n = this.who ||= WHO[W.R() * WHO.length | 0]; if (!W.ready([n]).length) return; p = W.make(n, { cols: UNIFORM }); if (!p) return; if (p.name !== p.f.v.name) { W.remove(p); return; }
    p.role = 'driver'; p.inside = true; p.scale = SIZE; p.slump = -.05; p.bx = A.x + FWD; p.by = A.floor; p.bz = A.z; p.bh = 0; p.seat = { y: (A.y - A.floor) / SIZE }; p.sit = 1; p.feet = .02; p.idle = 'idle_a'; p.grip = [0, 1].map(() => ({ x: 0, y: 0, z: 0, t: [0, 1, 0], open: 0 })); W.setArm(p, 0, 'wheel'); W.setArm(p, 1, 'wheel'); this.man = p;
  }
  /* side 0 left, 1 right; t degrees up the rim from a quarter to three: the spot on the rim and its direction there, in the figure's space */
  elbow(s) { const p = this.man, f = p.f, i = 3 * (f.v.limb[0][s].i + 1), w = this.W.ctx.mods.bus.anchors.wheel, e = this.el ||= [0, 0, 0]; e[0] = p.bx + f.P[i] * SIZE - w[0]; e[1] = p.by + f.P[i + 1] * SIZE - w[1]; e[2] = (p.bz + f.P[i + 2] * SIZE - w[2]) * (s ? -1 : 1); return e; }
  grip(s, t, open, near) {
    const p = this.man, g = p.grip[s], N = this.W.ctx.mods.bus.anchors, w = N.wheel, R = N.wheelRadius ?? .225, T = (N.wheelTilt ?? 38) * DEG, m = s ? 1 : -1, C = Math.cos(t * DEG), S = Math.sin(t * DEG), c = Math.cos(T), q = Math.sin(T), off = open * .02, r = R + off;
    g.x = (w[0] - p.bx + r * S * c - off * q) / SIZE; g.y = (w[1] - p.by + r * S * q + off * c) / SIZE; g.z = (w[2] - p.bz + r * C * m) / SIZE; g.t[0] = C * c; g.t[1] = C * q; g.t[2] = -S * m; g.open = open; if (!near) { g.d = null; return; }
    const H = this.hands, h = H.at(t, this.row ||= new Float64Array(31)), l = 1 / Math.hypot(h[0], h[1], h[2], h[3]), x = h[0] * l, y = h[1] * l, z = h[2] * l, u = h[3] * l, turn = (v, o) => { const a = 2 * (y * v.z - z * v.y), b = 2 * (z * v.x - x * v.z), e = 2 * (x * v.y - y * v.x); o[0] = v.x + u * a + y * e - z * b; o[1] = v.y + u * b + z * a - x * e; o[2] = -m * (v.z + u * e + x * b - y * a); return o; };
    g.d = turn(H.ax.d, g.D ||= [0, 0, 0]); turn(H.ax.p, g.n ||= [0, 0, 0]); g.w ||= [0, 0, 0]; g.w[0] = (w[0] - p.bx + h[4]) / SIZE; g.w[1] = (w[1] - p.by + h[5]) / SIZE; g.w[2] = (w[2] - p.bz - m * h[6]) / SIZE;
  }
  /* into the bend, to the door while it is open, now and then to a mirror */
  glance(dt, b, time) {
    const p = this.man; this.lookT = (this.lookT ?? 3) - dt; if (this.lookT < 0) { this.to = this.to ? 0 : Math.sin(time * 7.3) > 0 ? .55 : -.5; this.lookT = this.to ? .9 : 4 + 4 * Math.abs(Math.sin(time * 3.1)); }
    const a = (b.doors || 0) > .5 ? 1.0 : Math.abs(b.lock || 0) > .12 ? clamp((b.lock || 0) * 1.3, -.7, .7) : this.to || 0; p.look = { x: Math.cos(a), z: -Math.sin(a) };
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

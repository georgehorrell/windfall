/* Driving by thumb. A thumb on glass knows 'pressed' and 'not pressed', sees late and lets go often; a bus wants gentle pedals. This stands between the touch pedals and the bus:
   Go    pulls away smoothly, settles at the speed limit, and eases for a tight bend. Only a held Go is held back; nothing here ever adds speed the player did not ask for, but for the last metres to a flag.
   Brake is firm but not harsh. Coming up to a stop or a red light it brakes just enough to end up there. For anybody or anything in the way it brakes as hard as it takes.
   Neither pedal, coming up to the next stop: the bus rolls out and comes to rest at the flag. Hold Go to drive on past.
   Pads and keyboards never come through here. */
import { clamp } from '../core/geo.js';
import { brakePedal } from './drive_sim.js';
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const EASY = 2.15, MOST = 5.2;
/* tight corners slower still: at 12 m radius the front wheels run a metre wide of the line, and there is a kerb */
const bend = (curv, d, v) => { const k = Math.max(.004, Math.abs(curv(d)), Math.abs(curv(d + 1.5)) * .95); return Math.sqrt((1.25 - .55 * smooth(.05, .08, k)) / k + 1.5 * Math.max(0, d - v * .4)); };
export class TouchPedals {
  constructor() { this.clear(); }
  clear() { this.go = 0; this.a = 0; this.roll = false; this.out = { throttle: 0, brake: 0, roll: false }; }
  /* what it takes, m/s2, not to run into anything ahead */
  danger(seen, s, off, v, front) {
    let need = 0; for (const e of seen || []) { const gap = e.s - (e.hs || 0) - s - front; if (gap < -1 || gap > 45 || Math.abs(e.off - off) - (e.ho || .3) > 1.45) continue; const dv = v - Math.max(0, e.v || 0); if (dv > .3) need = Math.max(need, dv * dv / 2 / Math.max(.3, gap - 1)); } return need;
  }
  /* c: v, s, off, front, limit m/s, limitAt(d) m/s, curv(d) 1/m, stop: metres to the flag or null, line: metres to a red light or null, seen */
  step(T, B, c, dt) {
    const v = Math.max(0, c.v), o = this.out, drag = .42 * smooth(1.2, 5, v) + .08; let want = 0, thr = 0; o.roll = false;
    if (B > .05) {
      this.go = 0; want = .75 + (EASY - .75) * clamp((B - .18) / .6, 0, 1);
      for (const d of [c.stop, c.line]) if (d !== null && d > .2) { const need = v * v / 2 / Math.max(.25, d - .1 - v * .12); if (need > .55 && need < 2.5) want = need; }
      const k = this.danger(c.seen, c.s, c.off, v, c.front); if (k > 1.5) want = Math.max(want, Math.min(MOST, k * 1.3)); if (c.line !== null) { const k = v * v / 2 / Math.max(.3, c.line - .3); if (k >= 2.5) want = Math.max(want, Math.min(4.5, k * 1.1)); }
      if (v < .5) want = Math.max(want, 1);
      this.a = want > 2.6 ? want : Math.min(want, Math.max(this.a, .7) + 3.6 * dt);
    } else if (T > .05) {
      let top = c.limit - .1; for (let d = 0; d <= 36; d += 3) { top = Math.min(top, Math.sqrt(c.limitAt(d) ** 2 + 1.4 * Math.max(0, d - v * .4)), bend(c.curv, d, v)); }
      const e = top - v; const near = c.stop !== null && c.stop > -2 && c.stop < 7 && v < 3; this.go = Math.min(T, near ? Math.max(this.go, .16) + .5 * dt : Math.max(this.go, .24) + 1.5 * dt);      // a dab of Go beside the flag moves her up a little; holding it drives on
      thr = Math.min(this.go, .6 + .4 * smooth(2.5, 7, v) + Math.min(.4, Math.max(0, c.grade || 0) * 6), clamp(.3 + e * .8, 0, 1));
      this.a = e < -.5 ? Math.min(1.5, (-.5 - e) * 1.2 + .1) : 0; if (this.a) thr = 0; want = this.a ? this.a + drag : 0; this.a = want;
    } else {
      this.go = 0; const d = c.stop; let a = 0;
      if (d !== null && d <= .3 && d > -2.4 && v > .02 && v < 3) { o.roll = true; a = 1.3; } else if (d !== null && d > .15 && d < 48 && v > .25) { const need = v * v / 2 / Math.max(.2, d - .1 - v * .15); this.roll = this.roll ? need < 2.9 : need < 2.5; if (this.roll) { o.roll = true; if (need > drag * .9) a = need; else if (v < Math.min(1.5 + .1 * d, 6) && need < drag * .6) thr = clamp((Math.min(1.5 + .1 * d, 6) - v) * .5 + .1, .08, .3); } } else this.roll = false;
      this.a = a > 0 ? Math.min(a, Math.max(this.a, .5) + 3.2 * dt) : 0;
    }
    o.throttle = thr; o.brake = this.a > drag ? brakePedal(this.a - drag * (v > .3 ? 1 : 0)) : B > .05 ? .08 : 0; return o;
  }
}

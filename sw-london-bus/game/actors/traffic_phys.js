/* What happens to a vehicle that gets hit: slides on its tyres, spins, rocks on its springs, shunts its neighbours, stops with the hazards on.
   No three.js here, so tools/cars_phystest.mjs can run it in node. World: x east, y north, h anticlockwise. */
const G = 9.81, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const MASS = { supermini: 1080, hatch: 1320, suvs: 1420, suvl: 1950, estate: 1560, saloon: 1560, evx: 1980, taxi: 2230, van: 2100, delivery: 2700, tipper: 3300, lorry: 7600, moped: 210, cyclist: 95, cyclist2: 95, bus: 12500 };

/* two oriented rectangles: depth d (negative = gap along the best axis) and unit normal from a to b */
export function sat(a, b, out = {}) {
  const dx = b.x - a.x, dy = b.y - a.y; let best = 1e9, nx = 0, ny = 0;
  for (let k = 0; k < 4; k++) {
    const p = k < 2 ? a : b, q = k < 2 ? b : a, h = p.h + (k & 1 ? Math.PI / 2 : 0), ax = Math.cos(h), ay = Math.sin(h), t = dx * ax + dy * ay, e = q.h - h;
    const d = (k & 1 ? p.wid : p.len) / 2 + (Math.abs(Math.cos(e)) * q.len + Math.abs(Math.sin(e)) * q.wid) / 2 - Math.abs(t); if (d < best) { best = d; const s = t < 0 ? -1 : 1; nx = ax * s; ny = ay * s; }
  }
  out.d = best; out.nx = nx; out.ny = ny; return out;
}
const inside = (o, x, y, m = 0) => { const c = Math.cos(o.h), s = Math.sin(o.h), dx = x - o.x, dy = y - o.y; return Math.abs(dx * c + dy * s) < o.len / 2 + m && Math.abs(-dx * s + dy * c) < o.wid / 2 + m; };
/* where two rectangles touch: the middle of the corners that lie in the other one */
function contact(a, b) {
  let n = 0, X = 0, Y = 0; for (const [p, q] of [[a, b], [b, a]]) { const c = Math.cos(p.h), s = Math.sin(p.h); for (const i of [-1, 1]) for (const j of [-1, 1]) { const x = p.x + c * i * p.len / 2 - s * j * p.wid / 2, y = p.y + s * i * p.len / 2 + c * j * p.wid / 2; if (inside(q, x, y, .06)) { X += x; Y += y; n++; } } }
  return n ? [X / n, Y / n] : [(a.x + b.x) / 2, (a.y + b.y) / 2];
}
const inertia = o => o.mass * (o.len * o.len + o.wid * o.wid) / 12;
const S = {}, S2 = {};

/* env: near(x, y, r) -> obstacles, solid(x, y) -> bool (walls), rnd(), start(o), moved(o), rest(o, seconds), emit(name, data) */
export class Bodies {
  constructor(env) { this.env = env; this.live = new Set(); const B = this; this.hit = function (e) { B.strike(this, e); }; this.push = function (dx, dy, x, y) { return B.shove(this, dx, dy, x, y); }; }
  adopt(o) { const m = MASS[o.kind]; if (!m) return o; o.mass = m; o.hit = this.hit; o.push = this.push; return o; }
  wake(o) {
    let p = o.phys; if (!p) { p = o.phys = { vx: Math.cos(o.h) * (o.v || 0), vy: Math.sin(o.h) * (o.v || 0), w: 0, t: 0, idle: 0, roll: 0, rv: 0, pitch: 0, pv: 0, sev: 0, two: !!o.two, wob: 0 }; this.live.add(o); if (this.env.start) this.env.start(o); }
    p.idle = 0; return p;
  }
  strike(o, e) {
    const p = this.wake(o), m = o.mass, I = inertia(o), rx = e.x - o.x, ry = e.y - o.y, two = p.two; let dx = (e.jx || 0) / m, dy = (e.jy || 0) / m; const q = Math.hypot(dx, dy), top = two ? 2.2 : 11; if (!isFinite(q)) return; if (q > top) { dx *= top / q; dy *= top / q; }
    p.vx += dx; p.vy += dy; p.w = clamp(p.w + (two ? .15 : .85) * m * (rx * dy - ry * dx) / I, two ? -.5 : -2.6, two ? .5 : 2.6); p.t = 0; const sev = Math.min(q, top); p.sev = Math.max(p.sev, sev);
    const c = Math.cos(o.h), s = Math.sin(o.h); if (two) p.wob = 1; else { p.rv += clamp(-(-dx * s + dy * c) * .55, -1.6, 1.6); p.pv += clamp((dx * c + dy * s) * .28, -.9, .9); }
    if (!two && sev > .5) this.damage(o, clamp(rx * c + ry * s, -o.len / 2, o.len / 2), clamp(-rx * s + ry * c, -o.wid / 2, o.wid / 2), Math.min(.26, .035 + sev * .035));
    if (this.env.struck) this.env.struck(o, sev);
  }
  damage(o, x, y, depth) { const d = o.dent; if (!d || depth > d.depth) o.dent = { x, y, z: .58, depth }; }
  /* the bus is still leaning on it: give way by that much, taking neighbours along; returns the overlap that is left */
  shove(o, dx, dy, x, y, depth = 0) {
    const want = Math.hypot(dx, dy); if (!(want > 1e-5)) return 0; const p = this.wake(o), step = Math.min(want, .6), ux = dx / want, uy = dy / want; let ok = step;
    const X = o.x, Y = o.y, H = o.h; o.x += ux * step; o.y += uy * step; if (x !== undefined && !p.two) o.h += clamp(((x - X) * uy - (y - Y) * ux) * step / (o.len * o.len) * 3, -.05, .05);
    if (this.walled(o)) { o.x = X; o.y = Y; o.h = H; return want; }
    for (const n of this.env.near(o.x, o.y, o.len / 2 + 1)) { if (n === o || n.person) continue; sat(o, n, S); if (S.d <= .001) continue; const nx = S.nx, ny = S.ny, d = S.d; if (nx * ux + ny * uy < .05) continue; const [cx, cy] = contact(o, n), rest = n.push && depth < 3 ? this.shove(n, nx * d, ny * d, cx, cy, depth + 1) : d; if (rest > .001) { o.x -= nx * rest; o.y -= ny * rest; ok -= rest * Math.max(0, nx * ux + ny * uy); } }
    const along = p.vx * ux + p.vy * uy; if (along < 0) { p.vx -= ux * along; p.vy -= uy * along; }
    if (this.env.moved) this.env.moved(o); return Math.max(0, want - Math.max(0, ok));
  }
  walled(o) { const f = this.env.solid; if (!f) return false; const c = Math.cos(o.h), s = Math.sin(o.h); for (const i of [-1, 0, 1]) for (const j of [-1, 1]) if (f(o.x + c * i * o.len / 2 - s * j * o.wid / 2, o.y + s * i * o.len / 2 + c * j * o.wid / 2)) return true; return false; }
  step(dt) { if (!this.live.size) return; const n = Math.min(6, Math.max(1, Math.ceil(dt / .017))); for (let i = 0; i < n; i++) for (const o of [...this.live]) this.one(o, dt / n); }
  one(o, dt) {
    const p = o.phys; if (!p || o.dead) { this.live.delete(o); return; } p.t += dt; const m = o.mass; let c = Math.cos(o.h), s = Math.sin(o.h), vl = p.vx * c + p.vy * s, vt = -p.vx * s + p.vy * c;
    // tyres: parked cars have the handbrake on the rear wheels, drivers are on the brake within half a second; sideways always scrubs
    const ml = o.parked || o.block ? .42 : p.two ? .35 : p.t < .45 ? .12 : .62, mt = p.two ? .5 : .82, wet = this.env.wet ? 1 - .3 * this.env.wet() : 1, L0 = vl, T0 = vt, sp = Math.hypot(vl, vt), k = sp > .01 ? 1 / Math.hypot(vl / sp, vt / sp) : 1;
    vl -= Math.sign(vl) * Math.min(Math.abs(vl), ml * wet * G * dt * k); vt -= Math.sign(vt) * Math.min(Math.abs(vt), mt * wet * G * dt * k); const al = mt * wet * G * (o.wb || 1.2) * .5 * m / inertia(o); p.w -= Math.sign(p.w) * Math.min(Math.abs(p.w), al * dt);
    p.vx = vl * c - vt * s; p.vy = vl * s + vt * c; const x = o.x, y = o.y, h = o.h; o.x += p.vx * dt; o.y += p.vy * dt; o.h += p.w * dt; o.v = vl; o.a = 0; o.roll = (o.roll || 0) + (o.parked ? 0 : vl * dt / (o.R || .33));
    // springs
    if (p.two) { p.wob = Math.max(0, p.wob - dt * .55); o.lean = .16 * p.wob * Math.sin(p.t * 7.5) + .10 * (1 - p.wob); o.steer = .35 * p.wob * Math.sin(p.t * 7.5 + 1); }
    else { const w = 11, z = .22; p.rv += (-w * w * p.roll - 2 * z * w * p.rv + (vt - T0) / dt * .55) * dt; p.pv += (-w * w * p.pitch - 2 * z * w * p.pv - (vl - L0) / dt * -.32) * dt; p.roll = clamp(p.roll + p.rv * dt, -.11, .11); p.pitch = clamp(p.pitch + p.pv * dt, -.06, .06); o.lean = p.roll; o.pitch = p.pitch; }
    if (this.walled(o)) { o.x = x; o.y = y; o.h = h; const hard = Math.hypot(p.vx, p.vy); if (hard > 1.2) this.damage(o, Math.sign(vl) * o.len / 2 * (Math.abs(vl) > Math.abs(vt) ? 1 : .3), Math.sign(vt) * o.wid / 2, .06); p.vx *= -.12; p.vy *= -.12; p.w *= -.2; }
    for (const n of this.env.near(o.x, o.y, o.len / 2 + 1)) {
      if (n === o || n.person || n.soft) continue; sat(o, n, S2); if (S2.d <= .002) continue; const nx = S2.nx, ny = S2.ny, d = S2.d, [cx, cy] = contact(o, n), N = n.phys, fixed = !(n.mass < 1e7);
      const rx = cx - o.x, ry = cy - o.y, qx = cx - n.x, qy = cy - n.y, nvx = N ? N.vx : Math.cos(n.h) * (n.v || 0), nvy = N ? N.vy : Math.sin(n.h) * (n.v || 0), nw = N ? N.w : 0, rel = (p.vx - p.w * ry - nvx + nw * qy) * nx + (p.vy + p.w * rx - nvy - nw * qx) * ny;
      if (rel > 0) { const a = rx * ny - ry * nx, b = qx * ny - qy * nx, J = 1.15 * rel / (1 / m + a * a / inertia(o) + (fixed ? 0 : 1 / n.mass + b * b / inertia(n))); p.vx -= J * nx / m; p.vy -= J * ny / m; p.w = clamp(p.w - J * a / inertia(o), -2.6, 2.6);
        if (!fixed && n.hit && (rel > .15 || N)) n.hit({ x: cx, y: cy, nx, ny, jx: J * nx, jy: J * ny, speed: rel }); if (rel > 1.4 && !p.two) { const C = Math.cos(o.h), D = Math.sin(o.h); this.damage(o, clamp(rx * C + ry * D, -o.len / 2, o.len / 2), clamp(-rx * D + ry * C, -o.wid / 2, o.wid / 2), Math.min(.2, .03 + rel * .02)); } }
      const share = fixed || !n.push ? 1 : clamp(n.mass / (n.mass + m), .15, .85), rest = share < 1 ? this.shove(n, nx * d * (1 - share), ny * d * (1 - share), cx, cy, 1) : 0; const X = o.x, Y = o.y; o.x -= nx * (d * share + rest); o.y -= ny * (d * share + rest); if (this.walled(o)) { o.x = X; o.y = Y; }
    }
    if (this.env.moved) this.env.moved(o);
    const slow = Math.hypot(p.vx, p.vy) < .04 && Math.abs(p.w) < .03; p.idle = slow ? p.idle + dt : 0; if (p.idle > .9 && Math.abs(p.roll) < .004 && Math.abs(p.rv) < .03 && p.wob === 0) { o.v = 0; if (!p.two) { o.lean = 0; o.pitch = 0; } o.phys = null; this.live.delete(o); if (this.env.rest) this.env.rest(o, p.sev); }
  }
}

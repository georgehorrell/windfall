/* Things at the roadside the bus can touch: a grid of them, and the motion of those it knocks over ("Impacts" in CONTRACT.md). Used by furniture.js and nature.js; no three.js here.
   A unit: {id, kind, x, y, h, len, wid, hgt, v} and, if it gives way, mass (kg) and mode:
     'loose'  stands on the ground: skids, tips, comes to rest on its side
     'fixed'  set in the ground: bends over at the foot, and flat if the bus goes over it
   Without mass it never moves. A struck unit gets u.st = {th tilt, dx, dy towards, ...} and `soft`, which tells the drive module to pass over it. */
const G = 9.81, S = 8, MU = .55;
export class Grid {
  constructor() { this.m = new Map(); }
  key(x, y) { return Math.floor(x / S) * 65536 + Math.floor(y / S); }
  add(u) { const k = u.gk = this.key(u.x, u.y); let l = this.m.get(k); if (!l) this.m.set(k, l = []); l.push(u); }
  del(u) { const l = this.m.get(u.gk), i = l ? l.indexOf(u) : -1; if (i >= 0) { l[i] = l[l.length - 1]; l.pop(); if (!l.length) this.m.delete(u.gk); } }
  near(x, y, r, out = []) { const a = Math.floor((x - r - 4) / S), b = Math.floor((x + r + 4) / S), c = Math.floor((y - r - 4) / S), d = Math.floor((y + r + 4) / S); for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) { const l = this.m.get(i * 65536 + j); if (l) for (const u of l) { const q = r + Math.max(u.len, u.wid) / 2; if ((u.x - x) ** 2 + (u.y - y) ** 2 < q * q) out.push(u); } } return out; }
}
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export class Knock {
  /* ground(x, y) -> z, blocked(x, y) -> true where a loose thing cannot go, moved(u): redraw it */
  constructor({ ctx, ground, blocked, moved }) { Object.assign(this, { ctx, ground, blocked, moved }); this.grid = new Grid(); this.kept = new Map(); this.live = new Set(); this.b = { x: 0, y: 0, c: 1, s: 0, v: 0, L: 5.3, W: 1.28 }; this.q = []; }
  add(u) { u.v = 0; if (u.mass) { u.hit = e => this.hit(u, e); const k = this.kept.get(u.id); if (k) { u.home = { x: u.x, y: u.y, h: u.h }; Object.assign(u, k.at); u.st = k.st; u.soft = true; if (!k.st.rest) this.live.add(u); } } this.grid.add(u); return u; }
  drop(u) { this.grid.del(u); if (u.st) { this.kept.set(u.id, { at: { x: u.x, y: u.y, h: u.h }, st: u.st }); u.st.rest = true; u.v = 0; this.live.delete(u); } }
  /* roadside things are off the road, so a long look ahead (r over 20) need not hear of them */
  near(x, y, r, out = []) { return r > 20 ? out : this.grid.near(x, y, r, out); }
  hit(u, { nx = 1, ny = 0, jx = 0, jy = 0, x = u.x, y = u.y, speed = 1 } = {}) {
    const n = Math.hypot(nx, ny) || 1; nx /= n; ny /= n; let s = u.st;
    if (!s) { u.home = { x: u.x, y: u.y, h: u.h }; s = u.st = { th: 0, om: 0, dx: nx, dy: ny, vx: 0, vy: 0, w: 0, to: 0, z: u.z ?? this.ground(u.x, u.y), tip: false, rest: false }; }
    s.rest = false; u.soft = true; this.live.add(u);
    if (u.mode === 'fixed') { s.to = Math.max(s.to, clamp(.12 + speed * .3, .2, 1.46)); s.om = Math.max(s.om, Math.min(9, speed * 1.6 / Math.max(.8, u.hgt))); }
    else {
      const top = Math.min(12, speed * 1.2 + .3); let vx = jx / u.mass, vy = jy / u.mass; const v = Math.hypot(vx, vy); if (v > top) { vx *= top / v; vy *= top / v; } s.vx += vx; s.vy += vy;
      s.w = clamp(s.w + ((x - u.x) * ny - (y - u.y) * nx) * -speed * 1.5, -7, 7); if (speed > 1.1 && !s.tip) { s.tip = true; s.dx = nx; s.dy = ny; s.om = Math.min(5, speed * .7); }
    }
  }
  reset() { this.kept.clear(); this.live.clear(); for (const l of [...this.grid.m.values()]) for (const u of [...l]) if (u.st) { this.grid.del(u); u.st = null; u.soft = false; u.v = 0; Object.assign(u, u.home); this.grid.add(u); this.moved(u); } }
  /* where a thing is in the bus's own frame; true when it overlaps the body */
  under(u, m = 0) { const b = this.b, dx = u.x - b.x, dy = u.y - b.y; b.lx = dx * b.c + dy * b.s; b.ly = -dx * b.s + dy * b.c; const a = u.h - b.h, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); b.ax = b.L + (u.len * c + u.wid * s) / 2 + m - Math.abs(b.lx); b.ay = b.W + (u.len * s + u.wid * c) / 2 + m - Math.abs(b.ly); return b.ax > 0 && b.ay > 0; }
  update(dt) {
    dt = Math.min(dt, .05); if (!(dt > 0)) return; const p = this.ctx.state.bus, b = this.b, D = this.ctx.mods.bus?.dims; if (!p) return; if (D) { b.L = D.length / 2; b.W = D.width / 2; b.mid = (D.frontOverhang - D.rearOverhang) / 2; }
    b.h = p.h; b.c = Math.cos(p.h); b.s = Math.sin(p.h); b.x = p.x + b.c * (b.mid || 0); b.y = p.y + b.s * (b.mid || 0); b.v = p.v || 0;
    /* leaned on too gently to count as an impact: it still has to give way */
    if (Math.abs(b.v) > .02) { this.q.length = 0; for (const u of this.grid.near(b.x, b.y, b.L + 1, this.q)) if (u.mass && !u.st && this.under(u, -.05)) { const end = b.ax < b.ay, k = end ? Math.sign(b.lx) : Math.sign(b.ly) || 1; this.hit(u, { nx: end ? b.c * k : -b.s * k, ny: end ? b.s * k : b.c * k, speed: Math.min(1, Math.abs(b.v)) }); } }
    for (const u of this.live) { try { this.step(u, u.st, dt); } catch (e) { this.live.delete(u); this.ctx.warn('knock', e); } this.moved(u); }
  }
  step(u, s, dt) {
    const b = this.b, on = this.under(u, u.mode === 'fixed' ? .05 : 0);
    if (u.mode === 'fixed') {
      if (on) { s.to = u.flat || 1.5; s.om = Math.max(s.om, 5); }
      for (let i = 0; i < 2; i++) { const h = dt / 2; s.om += ((s.to - s.th) * 120 - s.om * 8) * h; s.th += s.om * h; if (s.th > 1.52) { s.th = 1.52; s.om *= -.25; } if (s.th < 0) { s.th = 0; s.om = 0; } }
      if (!on && Math.abs(s.om) < .03 && Math.abs(s.to - s.th) < .006) { s.th = s.to; s.om = 0; this.sleep(u, s); } return;
    }
    let v = Math.hypot(s.vx, s.vy); if (v > 0) { const k = Math.max(0, v - MU * G * dt) / v; s.vx *= k; s.vy *= k; } s.w *= Math.exp(-3.5 * dt);
    if (on) {                                                        // the bus is on it: out by the nearest side, never inside
      const lead = b.lx * b.v > 0 && b.ax < 1.2 && b.ay > .4, end = b.ax < b.ay || lead, k = end ? Math.sign(b.lx) || 1 : Math.sign(b.ly) || 1, nx = end ? b.c * k : -b.s * k, ny = end ? b.s * k : b.c * k, d = Math.min(end ? b.ax : b.ay, .25 + Math.abs(b.v) * dt * 1.5), X = u.x + nx * d, Y = u.y + ny * d;
      if (!this.blocked(X, Y)) { this.shift(u, X, Y); const want = end ? Math.abs(b.v) * 1.04 : .6, now = s.vx * nx + s.vy * ny; if (now < want) { s.vx += nx * (want - now); s.vy += ny * (want - now); } }
      if (end) { const side = Math.sign(b.ly) || 1, a = .25 + Math.abs(b.v) * .4 - (s.vy * b.c - s.vx * b.s) * side; if (a > 0) { s.vx -= b.s * side * a; s.vy += b.c * side * a; } }      // and it works its way off the front
    }
    const X = u.x + s.vx * dt, Y = u.y + s.vy * dt; if (this.blocked(X, Y)) { s.vx *= -.2; s.vy *= -.2; } else this.shift(u, X, Y);
    const a = s.w * dt; u.h += a; if (s.tip) { const c = Math.cos(a), q = Math.sin(a), x = s.dx * c - s.dy * q; s.dy = s.dx * q + s.dy * c; s.dx = x; if (s.th < Math.PI / 2 || s.om < 0) { s.om += 1.4 * G / u.hgt * Math.max(.25, Math.sin(s.th)) * dt; s.th += s.om * dt; if (s.th >= Math.PI / 2) { s.th = Math.PI / 2; s.om = s.om > .8 ? -s.om * .28 : 0; } } }
    const z = this.ground(u.x, u.y); s.z += (z - s.z) * Math.min(1, dt * 14); v = u.v = Math.hypot(s.vx, s.vy);
    if (!on && v < .04 && Math.abs(s.w) < .05 && (!s.tip || s.th >= Math.PI / 2 && s.om === 0) && Math.abs(z - s.z) < .004) { s.vx = s.vy = s.w = 0; this.sleep(u, s); }
  }
  shift(u, x, y) { u.x = x; u.y = y; if (this.grid.key(x, y) !== u.gk) { this.grid.del(u); this.grid.add(u); } }
  sleep(u, s) { s.rest = true; u.v = 0; this.live.delete(u); }
}
/* the bus may come back over something that lies still: it has to be woken for that */
Knock.prototype.wake = function () { const b = this.b; if (Math.abs(b.v) < .02) return; this.q.length = 0; for (const u of this.grid.near(b.x, b.y, b.L + 1, this.q)) if (u.st && u.st.rest && this.under(u, -.03) && (u.mode === 'loose' || u.st.th < (u.flat || 1.5) - .05)) { u.st.rest = false; this.live.add(u); } };

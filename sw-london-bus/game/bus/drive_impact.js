/* What happens when the bus touches something. Rigid-body impulse at the contact point with real masses, tyre-limited slide and spin for the bus
   (sim.vs, sim.wk), a short crush for things that do not move, and positions put right without ever adding speed. No three.js here: tools/drive_test.mjs runs it.
   Obstacles: {x, y, h, len, wid, v, kind, mass?, hit?(e), push?(dx, dy, x, y) -> overlap not taken}. No mass, or no hit and push: it does not move. */
import { clamp } from '../core/geo.js';
import { overlap, H } from './drive_sim.js';
const REST = .15, MU = .35, SLOP = .004, G = 9.81, TALL = /van|lorry|truck|tipper|delivery|bus|lamp|post|pole|sign|tree|wall|shelter/;
const crushOf = v => Math.min(.42, .05 + .04 * v), LEFT = .02, SPREAD = 6;       // how far things give way at v m/s; all but LEFT springs back; a blow lasts SPREAD steps
export function createImpact({ sim, emit, now, person, width, length, mid, front }) {
  const touch = new Map(), me = { x: 0, y: 0, h: 0, len: length, wid: width }, mir = { x: 0, y: 0, h: 0, len: .22, wid: .28 }, box = {}, clip = new Map(); let scr = null, wallT = -9, share = 1; const pend = [];
  const mass = () => 12000 + 75 * (sim.load || 0), inertia = m => m * (length * length + width * width) / 12;
  const body = () => { const c = Math.cos(sim.h), s = Math.sin(sim.h); me.x = sim.x + c * mid; me.y = sim.y + s * mid; me.h = sim.h; return me; };
  const within = (o, x, y, m) => { const c = Math.cos(o.h), s = Math.sin(o.h), dx = x - o.x, dy = y - o.y; return Math.abs(dx * c + dy * s) < o.len / 2 + m && Math.abs(-dx * s + dy * c) < o.wid / 2 + m; };
  /* middle of the corners of each that lie in the other; failing that, the nearest point of the bus to the thing */
  function point(a, b, out) {
    let n = 0, X = 0, Y = 0; for (const [p, q] of [[a, b], [b, a]]) { const c = Math.cos(p.h), s = Math.sin(p.h); for (const i of [-.5, .5]) for (const j of [-.5, .5]) { const x = p.x + c * i * p.len - s * j * p.wid, y = p.y + s * i * p.len + c * j * p.wid; if (within(q, x, y, .05)) { X += x; Y += y; n++; } } }
    if (n) { out.x = X / n; out.y = Y / n; } else { const c = Math.cos(a.h), s = Math.sin(a.h), dx = b.x - a.x, dy = b.y - a.y, f = clamp(dx * c + dy * s, -a.len / 2, a.len / 2), l = clamp(-dx * s + dy * c, -a.wid / 2, a.wid / 2); out.x = a.x + c * f - s * l; out.y = a.y + s * f + c * l; } return out;
  }
  /* velocity of the bus at a world point: rolling, plus the yaw, plus any sideways slide */
  function velAt(x, y, o) { const c = Math.cos(sim.h), s = Math.sin(sim.h), w = sim.yaw + sim.wk, l = sim.yaw * sim.dims.wheelbase / 2 + sim.vs; o.x = c * sim.v - s * l - w * (y - sim.y); o.y = s * sim.v + c * l + w * (x - sim.x); return o; }
  function velOf(o, x, y, r) { const p = o.phys; if (p) { r.x = p.vx - (p.w || 0) * (y - o.y); r.y = p.vy + (p.w || 0) * (x - o.x); } else { r.x = Math.cos(o.h || 0) * (o.v || 0); r.y = Math.sin(o.h || 0) * (o.v || 0); } return r; }
  function kick(jx, jy, x, y) {                                      // impulse on the bus, kg m/s
    const m = mass(), c = Math.cos(sim.h), s = Math.sin(sim.h), f = (jx * c + jy * s) / m, l = (-jx * s + jy * c) / m; sim.v += f; sim.vs = clamp(sim.vs + l, -3, 3); sim.wk = clamp(sim.wk + ((x - sim.x) * jy - (y - sim.y) * jx) / inertia(m), -.8, .8);
    // the body goes on where it was going: nose down when stopped, leaning towards what was hit
    sim.vp = clamp(sim.vp + f * .085, -.55, .55); sim.vr = clamp(sim.vr + l * .2, -.55, .55); sim.vz -= Math.min(.12, Math.abs(f) * .012);
  }
  const A = {}, B = {}, C = {};
  /* n points from the bus to the thing, d is the overlap */
  function solve(o, key, nx, ny, d, at, fixed) {
    const t = now(); let k = touch.get(key); const fresh = !k; if (fresh) touch.set(key, k = { t, t0: t, hit: false, allow: 0, a: 0, side: 0, told: false }); k.t = t;
    velAt(at.x, at.y, A); velOf(o, at.x, at.y, B); const rx = at.x - sim.x, ry = at.y - sim.y, M = mass(), I = inertia(M), un = rx * ny - ry * nx, ut = rx * nx + ry * ny, tx = -ny, ty = nx, qx = at.x - o.x, qy = at.y - o.y, ours = A.x * nx + A.y * ny;
    const om = fixed ? Infinity : o.mass, oi = fixed ? Infinity : om * ((o.len || .5) ** 2 + (o.wid || .5) ** 2) / 12, on = qx * ny - qy * nx, eff = 1 / (1 / M + un * un / I + (fixed ? 0 : 1 / om + on * on / oi)); let rel = (A.x - B.x) * nx + (A.y - B.y) * ny; const slide = (A.x - B.x) * tx + (A.y - B.y) * ty, effT = 1 / (1 / M + ut * ut / I + (fixed ? 0 : 1 / om));
    // something that drives into us, or brushes along us while we hold our line, is not our doing: no shove, no blame
    if (Math.abs(o.v || 0) > .3 && !o.phys && !k.hit && ours < .3) return false;
    const again = k.hit && !fixed && rel > 3 && t - k.last > .8, first = (!k.hit || again) && rel > .25;
    if (first) {
      k.hit = true; k.last = t; k.v0 = rel; const J = (1 + (fixed ? .05 : REST)) * rel * eff, jt = -Math.sign(slide) * Math.min(MU * J, Math.abs(slide) * effT); k.told = true;
      if (fixed) { give(k, rel); } else { const jx = J * nx + jt * -tx, jy = J * ny + jt * -ty; pend.push([-jx / SPREAD, -jy / SPREAD, at.x - sim.x, at.y - sim.y, SPREAD]); k.soft = t + SPREAD * H; try { o.hit({ x: at.x, y: at.y, nx, ny, jx, jy, speed: rel }); } catch { /* its owner's problem */ } }
      tell(o, at, nx, ny, rel, J, slide);
      if (!fixed) rel = 0;
    }
    let left = d;
    if (!fixed) {                                                    // pushing it along: its tyres drag on us
      if (!o.push) left = 0; else if (d > SLOP) { let r; try { r = o.push(nx * d, ny * d, at.x, at.y); } catch { r = d; } left = Number.isFinite(r) ? clamp(r, 0, d) : d; }
      const p = o.phys, f = (nx * Math.cos(sim.h) + ny * Math.sin(sim.h)) * Math.sign(sim.v || 1);
      if (left < .02) {
        if (p && k.hit && !first && rel > 0) { if (k.soft > t) return false; const J = Math.min(rel * eff, M * 45 * H); kick(-J * nx, -J * ny, at.x, at.y); p.vx += J * nx / om; p.vy += J * ny / om; }      // carried along at our speed; its tyres slow us both
        else if (f > .3 && ours > .05) sim.v -= Math.sign(sim.v) * Math.min(Math.abs(sim.v), .5 * G * om / M * f * H); rub(k, at, slide, t); return false; }        // it gave way; otherwise it is wedged against something: the two crumple, and we stop within that
      if ((!k.allow || rel > k.gv + .6) && !first && rel > .4) { const had = k.allow; give(k, rel, Math.min(d, .25)); const J = rel * M; if (rel > .8 && !(had && k.jt > t - .5)) k.jt = t, emit('jolt', { x: at.x, y: at.y, nx, ny, speed: rel, impulse: J, strength: clamp(Math.sqrt(J / 60000), .12, 1), kind: o.kind }); }
    }
    if (rel > 0) {                                                   // immovable: brake over the crush distance, then hold
      const eF = 1 / (1 / M + un * un / I), soft = k.allow && d < k.allow && rel > .4, J = soft ? Math.min(rel, k.a * H * 1.02 / share) * eF : (k.allow && o.kind !== 'wall' ? Math.min(rel, Math.max(k.a, 60) * H) : rel) * eF, jt = -Math.sign(slide) * Math.min(.22 * J, Math.abs(slide) * effT); kick(-J * nx + jt * tx, -J * ny + jt * ty, at.x, at.y);
    }
    const over = left - Math.max(SLOP, rel > .4 ? k.allow : Math.min(k.allow, LEFT)), step = rel > .4 ? Math.max(0, over) : clamp(over, 0, .5 * H + Math.max(0, over - .45)); sim.x -= nx * step; sim.y -= ny * step;
    rub(k, at, slide, t); return true;
  }
  function give(k, v, d = 0) { k.gv = v; k.allow = d + crushOf(v); k.a = v * v / 2 / crushOf(v); }
  function tell(o, at, nx, ny, speed, J, slide) { if (o.kind === 'wall') { if (now() - wallT < .6) return; wallT = now(); } emit('collision', { kind: o.kind || 'object', speed, obstacle: o, x: at.x, y: at.y, z: sim.z + .9, nx, ny, impulse: J, strength: clamp(Math.sqrt(J / 26000), .12, 1), scrape: Math.abs(slide) > speed * 1.5 && Math.abs(slide) > 1 }); }
  function rub(k, at, slide, t) {
    const v = Math.abs(slide); if (v < .5) { k.side = 0; return; } k.side += H; if (k.side < .05) return;
    if (!scr) { scr = { t, x: at.x, y: at.y }; emit('scrape', { x: at.x, y: at.y, z: sim.z + .9, speed: v, on: true }); } scr.t = t; scr.x = at.x; scr.y = at.y;
    if (!k.told && k.side > .3) { k.told = true; if (Math.abs(sim.v) > .5 && k.o) emit('collision', { kind: k.o.kind || 'object', speed: Math.min(1, v * .15), obstacle: k.o, x: at.x, y: at.y, z: sim.z + .9, nx: 0, ny: 0, impulse: 300, strength: .2, scrape: true }); }
  }
  const moves = o => o.hit && o.push && o.mass < 1e7;
  const api = {
    touch, get scraping() { return !!scr; }, reset() { touch.clear(); pend.length = 0; clip.clear(); if (scr) { emit('scrape', { x: scr.x, y: scr.y, z: sim.z, speed: 0, on: false }); scr = null; } },
    /* one fixed step against a list of obstacles and wall contacts [{x, y, nx, ny, d}]; returns what blocks the way we are going, or null */
    step(near, walls) {
      const t = now(); let block = null; share = Math.max(1, walls.length); for (let i = pend.length; i--;) { const q = pend[i]; kick(q[0], q[1], sim.x + q[2], sim.y + q[3]); if (--q[4] <= 0) pend.splice(i, 1); }      // the blow lasts a tenth of a second, not one step
      const dir = sim.v < -.02 || sim.rev ? -1 : 1, ahead = (nx, ny) => (nx * Math.cos(sim.h) + ny * Math.sin(sim.h)) * dir > .35;
      for (const o of near) {
        if (o.soft) continue; const a = body(); box.x = o.x; box.y = o.y; box.h = o.h || 0; box.len = o.len || .5; box.wid = o.wid || .5; const R = 6.2 + (box.len + box.wid) / 2; if ((box.x - a.x) ** 2 + (box.y - a.y) ** 2 > R * R) continue;
        const key = o.id ?? o, c = overlap(a, box); if (!c) { if (!person(o)) mirrors(o, key, t); continue; }
        const nx = -c.nx, ny = -c.ny, at = point(a, box, C); if (person(o)) { someone(o, key, nx, ny, c.d, at, t); continue; }
        const k = touch.get(key), light = o.hit && !o.push && o.mass < 400; if (light && k && k.hit) { k.t = t; continue; }   // knocked down: we go over it
        if (solve(o, key, nx, ny, c.d, at, !(light || moves(o))) && ahead(nx, ny)) block = o; const q = touch.get(key); if (q) q.o = o;
      }
      for (const w of walls) { const o = { kind: 'wall', v: 0, x: w.x, y: w.y, h: 0 }; if (solve(o, 'wall' + w.i, w.nx, w.ny, w.d, w, true) && ahead(w.nx, w.ny)) block = o; }
      for (const [k, q] of touch) if (t - q.t > 1.2) touch.delete(k);
      if (scr && t - scr.t > .3) { emit('scrape', { x: scr.x, y: scr.y, z: sim.z, speed: 0, on: false }); scr = null; }
      return block;
    },
  };
  function someone(o, key, nx, ny, d, at, t) {
    velAt(at.x, at.y, A); const v = A.x * nx + A.y * ny; let k = touch.get(key); if (!k) touch.set(key, k = { t, hit: false }); k.t = t; if (v < .15) { if (o.push) try { o.push(nx * d, ny * d, at.x, at.y); } catch { /* */ } return; }
    if (!k.hit && !(clip.get(key) > t)) { k.hit = true; if (v > .8) { clip.set(key, t + 6); const J = v * (o.mass || 75) * 1.1; if (o.hit) try { o.hit({ x: at.x, y: at.y, nx, ny, jx: J * nx, jy: J * ny, speed: v }); } catch { /* */ } emit('collision', { kind: o.kind && /^person/.test(o.kind) ? o.kind : 'person', speed: v, obstacle: o, x: at.x, y: at.y, z: sim.z + 1, nx, ny, impulse: J, strength: .3, scrape: false }); } }
    if (o.push) try { o.push(nx * Math.min(d, .2), ny * Math.min(d, .2), at.x, at.y); } catch { /* */ } sim.v -= Math.sign(sim.v) * Math.min(Math.abs(sim.v), 5 * H);
  }
  /* the mirror arms stick out ahead of the body, at the height of a van's roof */
  function mirrors(o, key, t) {
    if (Math.abs(sim.v) < .6 || !TALL.test(o.kind || '') || o.hgt < 2 || clip.get(key) > t) return; const c = Math.cos(sim.h), s = Math.sin(sim.h);
    for (const l of [1, -1]) { const f = front + .06, w = l * (width / 2 + .12); mir.x = sim.x + c * f - s * w; mir.y = sim.y + s * f + c * w; mir.h = sim.h; if (!overlap(mir, box)) continue; velAt(mir.x, mir.y, A); velOf(o, mir.x, mir.y, B); const v = Math.hypot(A.x - B.x, A.y - B.y); if (v < .6 || Math.abs(o.v || 0) > .3 && !o.phys && Math.abs(sim.yaw) < .05) return; clip.set(key, t + 6); sim.vr = clamp(sim.vr + l * .02, -.42, .42);
      emit('collision', { kind: 'mirror', speed: Math.min(v, 2), obstacle: o, x: mir.x, y: mir.y, z: sim.z + 2.4, nx: -s * l, ny: c * l, impulse: 60 + 12 * v, strength: .25, scrape: false, mirror: l > 0 ? 'L' : 'R' }); return; }
  }
  return api;
}

/* The shots for the title screen and for watching: which one next, how long, and whether the place is fit to stand in.
   A shot either rides with the bus (moving: metres ahead, to the left and up from its middle) or stands in the street (still: world points).
   Every candidate is tried along the next eight seconds of road before it is used: no walls, trunks, hedges, leaves, posts or vehicles at the lens, and the bus in sight.
   While it runs the same tests go on a little ahead of it, so a cut comes before the lens meets anything. If nothing fits, the cab always does. */
import { clamp, lerp, wrapAngle } from '../core/geo.js';
const sm = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
/* u 0..1 -> [ahead, left, up, target ahead, left, up, field of view across]; H is the height of the bus */
const RIDE = {
  track: (u, H) => [lerp(19, 14, u), lerp(-3.4, -4.3, u), lerp(2.2, 2.6, u), 1.5, 0, .55 * H, 56],
  lead: (u, H) => [lerp(12, 17, u), lerp(1.6, .6, u), lerp(1.5, 2.4, u), 2, 0, .5 * H, 58],
  side: (u, H) => [lerp(5, -2, u), lerp(-6.6, -7.6, u), 2.3, lerp(1.2, -.4, u), 0, .5 * H, 74],
  low: (u, H) => [lerp(12, 16, u), -3.1, .75, 2.4, 0, .52 * H, 60],
  crane: (u, H) => [lerp(-15, -10.5, u), lerp(-2, -4, u), lerp(H + 5.2, H + 1.2, u), 6, 0, 1.6, 66],
  high: (u, H) => [lerp(25, 15, u), lerp(-4.5, -2.5, u), lerp(10, 6.5, u), lerp(-2, 1, u), 0, 1.2, 60],
  tail: (u, H) => [lerp(-10.5, -13.5, u), lerp(-3.2, -2.2, u), lerp(1.5, 2.6, u), 1, 0, .5 * H, 62],
};
/* people getting on and off, seen from the pavement, from across it, from above, and from the driver's seat */
const DOOR = [[11.5, 3, 1.62, 3.9, 1.3, 1.35, 52], null, [-3.5, 3.6, 1.66, 4.6, 1.5, 1.3, 56], [6.2, 6.6, 1.68, 3.7, 1.1, 1.4, 62], null, [13.5, -4.2, 4.8, 2.2, .8, 1.1, 50]];
const BAG = ['road', 'track', 'cab', 'crane', 'mast', 'side', 'seat', 'low', 'road', 'high', 'tail', 'lead'], CAR = 1.62;

export function createShots(ctx, drive) {
  const b = ctx.state.bus, W = { k: 'cab', P: [0, 0, 0], A: [0, 0, 0], f: 60, cut: false }, tmp = [], H = () => drive.dims?.height || 3.2, F = () => drive.front || 5.33;
  let shot = null, bag = [], t = 0, ch = 0, doorN = Math.random() * 6 | 0, tick = 0, shutT = 0, lastK = '', stats = { shots: 0, cuts: 0, bad: 0, none: 0, by: {} };
  const rand = Math.random, blocked = (x, y) => !!ctx.mods.buildings?.blockedAt?.(x, y);
  const ground = (x, y) => { const g = ctx.mods.ground?.surface?.(x, y); return g && g.z !== undefined ? g : { z: ctx.data.height(x, y), kind: '' }; };
  const inBox = (o, x, y, m) => { const dx = x - o.x, dy = y - o.y, c = Math.cos(o.h || 0), s = Math.sin(o.h || 0); return Math.abs(dx * c + dy * s) < (o.len || .5) / 2 + m && Math.abs(dy * c - dx * s) < (o.wid || .5) / 2 + m; };
  const tallOf = o => ctx.mods.traffic?.dims?.[o.kind]?.ht || (/bus|lorry|truck/.test(o.kind || '') ? 4.3 : /van|ambul/.test(o.kind || '') ? 2.6 : CAR);
  const local = (x, y, h, f, l) => { const c = Math.cos(h), s = Math.sin(h); return [x + c * f - s * l, y + s * f + c * l]; };
  /* where the bus will be in so many seconds, near enough */
  function ahead(sec, v) { const L = drive.route?.drive; if (!L || Math.abs(b.off) > 8) return { x: b.x + Math.cos(b.h) * v * sec, y: b.y + Math.sin(b.h) * v * sec, h: b.h, z: b.z }; const s = clamp(b.s + v * sec, 0, L.length - 1), p = L.at(s), h = L.smoothHeading(s), o = sec ? drive.track?.shift?.(s) || 0 : 0; return sec ? { x: p.x - Math.sin(h) * o, y: p.y + Math.cos(h) * o, h, z: ctx.data.height(p.x, p.y) } : { x: b.x, y: b.y, h: b.h, z: b.z }; }
  /* what is wrong with a lens at (x, y), z metres above the sea, in `sec` seconds */
  function fault(x, y, z, sec = 0, still = false) {
    const up = z - ctx.data.height(x, y); if (up < .35) return 'ground';
    for (const [dx, dy] of [[0, 0], [.7, 0], [-.7, 0], [0, .7], [0, -.7]]) if (blocked(x + dx, y + dy)) return 'wall';
    for (const [n, m] of [['nature', .55], ['furniture', .4]]) { tmp.length = 0; const l = ctx.mods[n]?.obstaclesNear?.(x, y, 1.6, tmp) || tmp; for (const o of l) if (up < (o.hgt || 3) + .35 && inBox(o, x, y, m)) return n; }
    const T = ctx.mods.nature?.trees; if (T && up > 1.9) for (const l of T.values()) for (const q of l) { const dx = q.x - x, dy = -q.y - y; if (dx > 9 || dx < -9 || dy > 9 || dy < -9) continue; const r = q.w * q.sc * .95 + .4, hi = q.h * q.sc, w = z - q.z; if (dx * dx + dy * dy < r * r && w > hi * .22 && w < hi + .5) return 'leaves'; }
    const cars = ctx.mods.traffic?.obstaclesNear?.(x, y, 9 + sec * 12) || []; for (const o of cars) { const v = o.parked ? 0 : o.v || 0, q = v && sec ? { x: o.x + Math.cos(o.h) * v * sec, y: o.y + Math.sin(o.h) * v * sec, h: o.h, len: o.len, wid: o.wid } : o; if (up < tallOf(o) + .35 && inBox(q, x, y, .6)) return 'vehicle'; }
    if (up < 2.2) for (const o of ctx.mods.people?.obstaclesNear?.(x, y, 1.3) || []) if (Math.hypot(o.x - x, o.y - y) < (still ? 1.1 : .7)) return 'person';
    return null;
  }
  /* is there a wall, or something tall right in front of the lens, between it and the target: 0 no, 1 yes, 2 close to the lens */
  function hidden(x, y, up, tx, ty) {
    const d = Math.hypot(tx - x, ty - y), n = Math.max(2, Math.ceil(d / 1.2)); for (let i = 1; i < n; i++) if (blocked(lerp(x, tx, i / n), lerp(y, ty, i / n))) return 1;
    const T = ctx.mods.nature?.trees, zc = ctx.data.height(x, y) + up, zt = b.z + 1.6; if (T) for (const l of T.values()) for (const q of l) {                         // through the crown of a tree
      const ex = q.x - x, ey = -q.y - y, f = (ex * (tx - x) + ey * (ty - y)) / (d * d); if (f < .06 || f > .92) continue; const r = q.w * q.sc * .75, mx = ex - (tx - x) * f, my = ey - (ty - y) * f; if (mx * mx + my * my > r * r) continue; const w = lerp(zc, zt, f) - q.z, hi = q.h * q.sc; if (w > hi * .25 && w < hi) return 1; }
    if (up > 3.4) return 0; const near = []; ctx.mods.nature?.obstaclesNear?.(lerp(x, tx, .3), lerp(y, ty, .3), Math.min(9, d * .35), near); ctx.mods.furniture?.obstaclesNear?.(lerp(x, tx, .3), lerp(y, ty, .3), Math.min(9, d * .35), near); for (const o of ctx.mods.traffic?.obstaclesNear?.(x, y, 9) || []) if (tallOf(o) > up - .3) near.push(o);
    for (const o of near) if ((o.hgt || 2) > up - .2 && Math.max(o.len || 0, o.wid || 0) > .35) for (let q = .6; q < d - 2.5 && q < 14; q += .5) if (inBox(o, x + (tx - x) * q / d, y + (ty - y) * q / d, .05)) return q < 6 ? 2 : 1; return 0;
  }
  function rideFits(k) {
    const v = b.v < 1 && b.doors > .01 ? 0 : lerp(b.v, 6, .4); let p0 = null;
    for (const [sec, u] of [[0, 0], [1.2, .12], [2.5, .25], [4, .4], [6, .6], [8, .8]]) { const q = ahead(sec, v), r = RIDE[k](u, H()), [x, y] = local(q.x, q.y, q.h, r[0], r[1]), why = fault(x, y, q.z + r[2], Math.min(sec, 3)); if (why && !(why === 'person' && sec) && !(sec > 4 && why !== 'wall')) return why; if (sec < 5 && hidden(x, y, r[2], q.x, q.y)) return 'hidden'; p0 ||= [x, y]; }
    return null;
  }
  /* somewhere on the pavement ahead for the bus to come past; `high` stands on a mast */
  function stand(high) {
    const L = drive.route?.drive; if (!L || Math.abs(b.off) > 6) return null; const from = clamp(18 + b.v * 2.4, 18, 44); let best = null, bs = -1e9;
    for (const d of [0, 8, -5, 16]) for (const side of [1, -1]) for (const o of high ? [4.5, 6, 8, 10] : [3.7, 4.4, 5.4, 6.8, 8.5, 11]) {
      const s = b.s + from + d; if (s > L.length - 3) continue; const p = L.at(s), h = L.smoothHeading(s), sh = drive.track?.shift?.(s) || 0, x = p.x - Math.sin(h) * o * side, y = p.y + Math.cos(h) * o * side, g = ground(x, y), up = high ? lerp(6, 8.5, rand()) : 1.62;
      let q = (g.kind === 'foot' ? 10 : g.kind === 'grass' ? 8 : g.kind === 'garden' ? 0 : g.kind ? (high ? 1 : -30) : -4) + rand() * 5 - Math.abs(o - 5.5) * .4; if (o - sh * side < 2.7 || q < bs) continue;
      if (fault(x, y, g.z + up, 0, true)) continue; let hid = 0; for (const e of [-26, -14, -6, 6, 16]) { const a = L.at(clamp(s + e, 0, L.length - 1)); hid += hidden(x, y, up, a.x, a.y) * (e < 0 ? 2 : 1); } if (hid > 1) continue; q -= hid * 5; if (q > bs) { bs = q; best = { x, y, z: g.z + up, s }; }
    }
    return best;
  }
  const setStill = (o) => Object.assign(o, { still: true });
  function make(k) {
    if (k === 'cab' || k === 'seat') return { k, len: 11 + rand() * 4 };
    if (k === 'road' || k === 'mast') { const p = stand(k === 'mast'); return p && setStill({ k, len: 17, p, s: p.s, mast: k === 'mast' }); }
    return rideFits(k) ? null : { k, len: k === 'side' ? 9 : 9 + rand() * 4 };
  }
  function begin(s) { shot = s; shot.t = 0; W.cut = true; W.k = s.k; lastK = s.k; ch = b.h; stats.shots++; stats.by[s.k] = (stats.by[s.k] || 0) + 1; }
  function next(o) {
    const indoors = k => k === 'cab' || k === 'seat'; if (!bag.length) { bag = [...BAG]; for (let i = bag.length; i-- > 1;) { const j = rand() * (i + 1) | 0;[bag[i], bag[j]] = [bag[j], bag[i]]; } }
    for (let i = 0; i < bag.length; i++) { const k = bag[i]; if (k === lastK || indoors(k) && (o.title || indoors(lastK) || b.reversing)) continue; const s = make(k); if (s) { bag.splice(i, 1); return begin(s); } stats.bad++; }
    bag.length = 0; stats.none++; for (const k of ['crane', 'high', 'track', 'tail']) if (k !== lastK) { const s = make(k); if (s) return begin(s); } if (o.title) return begin({ k: 'crane', len: 4 }); begin({ k: lastK === 'cab' ? 'seat' : 'cab', len: 9 });
  }
  /* a shot of the doors, held until they shut and the bus is away. It creeps in a little, so the picture is not a photograph */
  function doors(o) {
    for (let i = 0; i < DOOR.length; i++) {
      const d = DOOR[doorN++ % DOOR.length]; if (!d) { if (o.title) continue; return begin({ k: 'cab', len: 99, door: true }); }
      const [x, y] = local(b.x, b.y, b.h, d[0], d[1]), [ax, ay] = local(b.x, b.y, b.h, d[3], d[4]), z = d[2] > 3 ? b.z + d[2] : ground(x, y).z + d[2]; if (fault(x, y, z, 0, true) || hidden(x, y, d[2], ax, ay)) continue;
      return begin(setStill({ k: 'doors', len: 99, door: true, p: { x, y, z }, a: { x: ax, y: ay, z: b.z + d[5] }, f: d[6] }));
    }
    begin(o.title ? { k: 'crane', len: 99, door: true } : { k: 'cab', len: 99, door: true });
  }
  function update(dt, o) {
    W.cut = false; t += dt; tick++; if (shot) shot.t += dt; const open = b.doors > .05, talk = !o.title && !!ctx.state.talk; shutT = open ? 0 : shutT + dt;
    if (!shot) open ? doors(o) : next(o);
    else if (talk && !(shot.k === 'cab')) begin({ k: 'cab', len: 99, talk: true, door: open });                                        // somebody has a question for the driver
    else if (talk) { shot.talk = true; shot.len = shot.t + 2.5; }
    else if (shot.talk && shot.t > shot.len) { shot.talk = false; shot.len = open ? 99 : shot.t; shot.door = open; }
    else if (open && !shot.door && !shot.talk && shot.t > 2.5 && Math.abs(b.v) < .2) doors(o);
    else if (shot.door) { if (!open && (b.v > 1.4 || shutT > 5)) { shot.door = false; shot.len = shot.t + (shot.k === 'cab' ? 5 : 1.2); } }
    else if (shot.t > shot.len && !o.look) { const st = drive.auto?.stopIn?.() ?? 1e9; if (!(st < 30 && b.v < 7 && shot.t < shot.len + 12)) next(o); }                   // nearly at a stop: wait for the doors
    /* is the lens still in the clear, now and shortly */
    if (!W.cut && tick % 5 === 0 && shot.k !== 'cab' && shot.k !== 'seat') {
      let why = fault(W.P[0], W.P[1], W.P[2]); if (why === 'person') why = shot.still ? null : why;
      if (!why && !shot.still) { const q = ahead(.7, b.v), r = RIDE[shot.k](clamp((shot.t + .7) / Math.min(shot.len, 14), 0, 1), H()), [x, y] = local(q.x, q.y, q.h, r[0], r[1]); why = fault(x, y, q.z + r[2], .7); }
      if (!why && !shot.door) { shot.hid = hidden(W.P[0], W.P[1], W.P[2] - ctx.data.height(W.P[0], W.P[1]), b.x, b.y) ? (shot.hid || 0) + 1 : 0; if (shot.hid > 14) why = 'hidden'; }
      if (why) { stats.cuts++; stats[why] = (stats[why] || 0) + 1; shot.door && open ? doors(o) : next(o); }
    }
    if (shot.k === 'road' || shot.k === 'mast') { const past = b.s - shot.s; if (!W.cut && past > (shot.mast ? 34 : 26) && !o.look) next(o); }
    const s = shot; if (s.k === 'cab' || s.k === 'seat') return W;
    if (s.k === 'doors') { const c = .1 * sm(s.t / 22), z = s.a; W.P = [lerp(s.p.x, z.x, c), lerp(s.p.y, z.y, c), lerp(s.p.z, z.z, c * .5)]; W.A = [z.x, z.y, z.z]; W.f = s.f; return W; }
    if (s.still) { const d = Math.hypot(s.p.x - b.x, s.p.y - b.y), [ax, ay] = local(b.x, b.y, b.h, lerp(1, 3.2, clamp((d - 6) / 25, 0, 1)), 0); W.P = [s.p.x + Math.sin(t * .9) * .012, s.p.y, s.p.z + Math.sin(t * 1.3) * .01]; W.A = [ax, ay, b.z + .42 * H()]; W.f = s.mast ? lerp(80, 40, sm(d / 45)) : lerp(82, 34, sm(d / 42)); return W; }
    ch += wrapAngle(b.h - ch) * (1 - Math.exp(-dt * 1.6)); const r = RIDE[s.k](sm(clamp(s.t / Math.min(s.len, 14), 0, 1)) * .5 + clamp(s.t / Math.min(s.len, 14), 0, 1) * .5, H()), [x, y] = local(b.x, b.y, ch, r[0], r[1]), [ax, ay] = local(b.x, b.y, ch, r[3], r[4]);
    W.P = [x, y, Math.max(b.z + r[2], ctx.data.height(x, y) + .6)]; W.A = [ax, ay, b.z + r[5]]; W.f = r[6]; return W;
  }
  return { update, fault, hidden, stats, reset() { shot = null; }, get shot() { return shot; } };
}

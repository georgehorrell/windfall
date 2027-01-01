/* Trunks, garden walls, fences and hedges as things the bus can touch (see knock.js). Fences and hedges are part of the cell's mesh: a struck length is
   turned over in place, vertex by vertex, and stays down for the shift. */
import { CELL } from '../core/geo.js';
import { Knock } from './knock.js';
export const PANEL = 3.5;                                           // a fence comes down a panel at a time; nature_garden_build.js cuts its rails to match
export function create(ctx, groups) {
  const K = new Knock({ ctx, ground: (x, y) => ctx.data.height(x, y) + .1, blocked: () => false, moved: u => bend(u) }), cells = new Map();
  /* girth of each species at breast height, from its mesh */
  const girth = g => { const P = g.attributes.position.array, A = g.attributes.aux.array; let r = .08; for (let i = 0; i < P.length / 3; i++) if (A[4 * i] < 9 && P[3 * i + 1] > .7 && P[3 * i + 1] < 1.7) r = Math.max(r, Math.min(.6, Math.hypot(P[3 * i], P[3 * i + 2]))); return r; };
  function load(k, cx, cy, trees, F, sp) {
    if (cells.has(k)) return; const L = []; cells.set(k, L); sp.forEach(s => { s.girth ??= girth(s.lods[1]); });
    for (const t of trees) { const d = sp[t.s].girth * t.sc * 1.8; L.push({ id: 't' + Math.round(t.x * 10) + '_' + Math.round(t.y * 10), kind: 'tree', x: t.x, y: -t.y, h: 0, len: d, wid: d, hgt: 6 }); }
    F.forEach((a, fi) => {
      if (a[0] === 12 && a[2] === 8 || a[0] === 21) return;      // the low edging of a raised bed is a kerb: a bus swings over it
      const ty = a[0] === 15 ? 4 : a[0], h = a[1] / 10, soft = ty === 2 || ty === 4 || ty === 5, max = ty === 4 ? PANEL : soft ? 1.6 : 7;
      for (let i = 3; i + 3 < a.length; i += 2) {
        const ax = cx * CELL + a[i] / 10, ay = cy * CELL + a[i + 1] / 10, bx = cx * CELL + a[i + 2] / 10, by = cy * CELL + a[i + 3] / 10, l = Math.hypot(bx - ax, by - ay); if (l < .2) continue; const n = Math.max(1, Math.ceil(l / max)), q = Math.atan2(by - ay, bx - ax);
        for (let j = 0; j < n; j++) { const t = (j + .5) / n, u = { id: `g${k}_${fi}_${i}_${j}`, x: ax + (bx - ax) * t, y: ay + (by - ay) * t, h: q, len: l / n, wid: ty === 4 ? .1 : ty === 2 ? .8 : ty === 5 ? 1.05 : ty === 13 ? .9 : ty === 14 ? 1.1 : .24, hgt: h, cell: k, kind: soft ? ty === 4 ? 'fence' : 'hedge' : h > 1.9 ? 'wall' : 'brickwork' }; if (soft) { u.mode = 'fixed'; u.mass = ty === 4 ? 70 : 260; u.flat = ty === 4 ? 1.5 : 1.3; } L.push(u); }
      }
    });
    for (const u of L) K.add(u);
  }
  function drop(k) { const L = cells.get(k); if (!L) return; for (const u of L) { u.grip = null; K.drop(u); } cells.delete(k); }
  /* vertices of one mesh that belong to a struck length, with where they stood */
  function grip(u, m) {
    const g = m.geometry, P = g.attributes.position.array, N = g.attributes.normal.array, c = Math.cos(u.h), s = Math.sin(u.h), X = m.position.x - u.x, Y = -m.position.z - u.y, H = u.len / 2 + .05, W = u.wid / 2 + .3, I = [];
    for (let i = 0; i < P.length; i += 3) { const x = P[i] + X, y = Y - P[i + 2], t = x * c + y * s; if (t < -H || t > H) continue; const l = y * c - x * s; if (l < W && l > -W) I.push(i); }
    const o = new Float32Array(I.length * 6); I.forEach((i, k) => { for (let j = 0; j < 3; j++) { o[k * 6 + j] = P[i + j]; o[k * 6 + 3 + j] = N[i + j]; } }); return { m, I, o, X, Y, lo: I[0] ?? 0, hi: (I[I.length - 1] ?? -1) + 3 };
  }
  function bend(u) {
    const G = groups.get(u.cell); if (!G || !u.st && !u.grip) return; u.grip ||= new Map(); const s = u.st, th = s ? s.th : 0, C = Math.cos(th), S = Math.sin(th), dx = s ? s.dx : 1, dy = s ? s.dy : 0; if (s) s.z = ctx.data.height(u.x, u.y) + .1;
    for (const m of G.children) {
      let q = u.grip.get(m); if (!q) u.grip.set(m, q = grip(u, m)); if (!q.I.length) continue; const { I, o } = q, g = m.geometry, P = g.attributes.position, N = g.attributes.normal, z0 = ctx.data.height(u.x, u.y) + .1;
      for (let k = 0; k < I.length; k++) {
        const i = I[k], e = k * 6, x = o[e] + q.X, y = q.Y - o[e + 2], z = o[e + 1] - z0, a = x * dx + y * dy, b = Math.max(0, z), r = a * C + b * S - a; P.array[i] = o[e] + r * dx; P.array[i + 2] = o[e + 2] - r * dy; P.array[i + 1] = z < 0 ? o[e + 1] : z0 + Math.max(.02, b * C - a * S);
        const nx = o[e + 3], ny = o[e + 4], nz = -o[e + 5], na = nx * dx + nz * dy, nr = na * C + ny * S - na; N.array[i] = nx + nr * dx; N.array[i + 1] = ny * C - na * S; N.array[i + 2] = o[e + 5] - nr * dy;
      }
      for (const A of [P, N]) { A.addUpdateRange(q.lo, q.hi - q.lo); A.needsUpdate = true; }
    }
    if (!s) u.grip = null;
  }
  /* a mesh built again (other detail, or the cell came back) starts upright */
  const built = k => { const L = cells.get(k); if (L) for (const u of L) if (u.st) { u.grip = null; bend(u); } };
  ctx.on('shift:start', () => K.reset());
  return { load, drop, built, knock: K, update(dt) { K.update(dt); K.wake(); }, near: (x, y, r, out) => K.near(x, y, r, out) };
}

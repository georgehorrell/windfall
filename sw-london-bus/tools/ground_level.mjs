/* How far the drawn ground lies from the height the game uses, along each route and 1.2 m either side: node tools/ground_level.mjs [ids] [--cell=/another/ground_cell.js]
   Every metre: the triangle under the point (nearest level of detail) against height(x, y) plus the lift baked into its corners. Also counts triangles and looks for paint under the road. */
import fs from 'fs'; import zlib from 'zlib'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const G = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../game'), A = process.argv.slice(2), alt = A.find(a => a.startsWith('--cell=')), ids = A.filter(a => !a.startsWith('--')); if (!ids.length) ids.push('R68-in', 'R68-out', '33-in', '33-out');
globalThis.fetch = async u => { const f = path.join(G, String(u).split('?')[0]); if (!fs.existsSync(f)) return { ok: false, status: 404 }; const b = fs.readFileSync(f); return { ok: true, status: 200, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
const { loadBase } = await import('../game/core/data.js'), { decode, build } = await import(alt ? pathToFileURL(path.resolve(alt.slice(7))).href : '../game/world/ground_cell.js'), data = await loadBase(() => {}), H = data.height, C = new Map(), S = { cells: 0, tris: 0, ms: 0, worst: 0, bytes: 0, paint: 0, under: 0, low: 0 };
function cell(cx, cy) {
  const k = cx + '_' + cy; if (C.has(k)) return C.get(k); const f = path.join(G, 'data/ground', k + '.bin.gz'); if (!fs.existsSync(f)) return C.set(k, null), null;
  const z = zlib.gunzipSync(fs.readFileSync(f)), t = performance.now(), o = build(decode(z.buffer.slice(z.byteOffset, z.byteOffset + z.length)), cx, cy, H), dt = performance.now() - t; S.ms += dt; S.worst = Math.max(S.worst, dt); S.cells++;
  const { P, K, N, I, parts } = o.ground, B = new Map(); S.bytes += P.byteLength + N.byteLength + K.byteLength + I.byteLength;
  for (const [a, n] of parts.full) { S.tris += n / 3; for (let i = a; i < a + n; i += 3) { const T = [I[i], I[i + 1], I[i + 2]]; if (K[4 * T[0] + 3]) continue; const X = T.map(v => P[3 * v]), Z = T.map(v => P[3 * v + 2]);
    for (let u = Math.floor(Math.min(...X) / 4); u <= Math.max(...X) / 4; u++) for (let v = Math.floor(Math.min(...Z) / 4); v <= Math.max(...Z) / 4; v++) { const q = u * 1000 + v, l = B.get(q); l ? l.push(T) : B.set(q, [T]); } } }
  const c = { P, B, z0: o.z0, X: (cx + .5) * 250, Y: (cy + .5) * 250 }; C.set(k, c);
  if (o.decal) { const d = o.decal; for (let i = 0; i < d.I.length; i += 3) { const m = j => (d.P[3 * d.I[i] + j] + d.P[3 * d.I[i + 1] + j] + d.P[3 * d.I[i + 2] + j]) / 3, g = under(c, m(0), m(2)); if (!g) continue; S.paint++; const e = m(1) - g.y; if (e < .001) S.under++; S.low = Math.min(S.low, e); } }
  return c;
}
function under(c, x, z) {
  let best = null; const P = c.P; for (const t of c.B.get(Math.floor(x / 4) * 1000 + Math.floor(z / 4)) || []) {
    const [a, b, d] = t, ax = P[3 * a], az = P[3 * a + 2], bx = P[3 * b] - ax, bz = P[3 * b + 2] - az, dx = P[3 * d] - ax, dz = P[3 * d + 2] - az, w = bx * dz - bz * dx; if (Math.abs(w) < 1e-7) continue;
    const u = ((x - ax) * dz - (z - az) * dx) / w, v = (bx * (z - az) - bz * (x - ax)) / w; if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue; const y = P[3 * a + 1] + u * (P[3 * b + 1] - P[3 * a + 1]) + v * (P[3 * d + 1] - P[3 * a + 1]); if (!best || y > best.y) best = { y, t, u, v }; } return best;
}
for (const id of ids) {
  const D = data.routes[id].drive, top = []; let n = 0, sum = 0, over = 0, none = 0;
  for (let s = 3; s < D.length - 3; s++) { const p = D.at(s, {}), h = D.smoothHeading(s); let e = 0; for (const o of [-1.2, 0, 1.2]) {
    const x = p.x - Math.sin(h) * o, y = p.y + Math.cos(h) * o, c = cell(Math.floor(x / 250), Math.floor(y / 250)), g = c && under(c, x - c.X, c.Y - y); if (!g) { none++; continue; }
    const lift = v => c.P[3 * v + 1] + c.z0 - H(c.X + c.P[3 * v], c.Y - c.P[3 * v + 2]), l = g.t.map(lift), q = g.y + c.z0 - H(x, y) - (l[0] + g.u * (l[1] - l[0]) + g.v * (l[2] - l[0])); n++; sum += Math.abs(q); if (Math.abs(q) > .02) over++; if (Math.abs(q) > Math.abs(e)) e = q; } top.push([e, s]); }
  top.sort((a, b) => Math.abs(b[0]) - Math.abs(a[0])); const seen = []; for (const [e, s] of top) if (seen.length < 6 && !seen.some(q => Math.abs(q[1] - s) < 40)) seen.push([e, s]);
  console.log(id, 'largest', (Math.abs(top[0][0]) * 100).toFixed(1), 'cm, average', (sum / n * 100).toFixed(2), 'cm, over 2 cm', (over / n * 100).toFixed(1) + '%, no ground', none, '|', seen.map(([e, s]) => `s ${s}: ${(e * 100).toFixed(1)}`).join(', '));
}
console.log('cells', S.cells, 'triangles', S.tris, 'MB', (S.bytes / 1e6).toFixed(1), 'build ms average', (S.ms / S.cells).toFixed(0), 'worst', S.worst.toFixed(0), '| paint pieces', S.paint, 'under the road', S.under, 'lowest', (S.low * 100).toFixed(1), 'cm');

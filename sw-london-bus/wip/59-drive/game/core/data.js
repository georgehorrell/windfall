import { Line, CELL, cellKey, toCell, clamp } from './geo.js';
const cache = new Map();
const ahead = new Map();
/* core/early.js: start the download now; the first gz(url) collects it */
export const early = url => { if (asked.has(url)) return; const p = fetch(url).then(async r => ({ ok: r.ok, status: r.status, b: await r.arrayBuffer() })); p.catch(() => {}); ahead.set(url, p); return p; }, asked = new Set();
export const uncollected = () => [...ahead.keys()];
export async function gz(url) {
  const a = ahead.get(url); ahead.delete(url); asked.add(url); const e = a && await a.catch(() => null), r = e && e.ok ? e : await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  const b = new Uint8Array(r.b || await r.arrayBuffer());
  if (b[0] !== 0x1f || b[1] !== 0x8b) return b.buffer;            // the server already unpacked it
  return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
export const gzJson = async url => JSON.parse(new TextDecoder().decode(await gz(url)));
export const once = (url, f = gzJson) => { if (!cache.has(url)) { const p = f(url); cache.set(url, p); p.catch(() => cache.delete(url)); } return cache.get(url); };

/* the ground's height grid. The build stores it as differences to both neighbours, low and high bytes apart: a third of the size */
export const terrain = tj => once('data/terrain.i16.gz', async u => { const b = await gz(u); if (!tj.packed) return new Int16Array(b); const W = tj.width, n = W * tj.height, s = new Uint8Array(b), H = new Int16Array(n);
  for (let i = 0; i < n; i++) { const z = s[i] | s[n + i] << 8, up = i >= W, l = i % W; H[i] = (z >>> 1 ^ -(z & 1)) + (l ? H[i - 1] : 0) + (up ? H[i - W] : 0) - (l && up ? H[i - W - 1] : 0); } return H; });

export async function loadBase(progress) {
  let n = 0; const step = p => p.then(v => (progress(++n / 4), v));
  const tjson = fetch('data/terrain.json').then(r => r.json()), [routes, tj, H, drives] = await Promise.all([
    step(gzJson('data/routes.json.gz')), step(tjson), step(tjson.then(terrain)),
    step(gzJson('data/drives.json.gz').catch(() => null))]);
  const W = tj.width, HH = tj.height, st = tj.step;
  // Bare ground, bilinear. Everything baked offline uses exactly this function on exactly this grid.
  const height = (x, y) => {
    const u = clamp((x - tj.x0) / st, 0, W - 1.001), v = clamp((tj.y1 - y) / st, 0, HH - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * W + i;
    return ((H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + W] * (1 - a) + H[k + W + 1] * a) * b) * tj.scale;
  };
  const R = {};
  for (const r of routes) {
    const id = r.route + '-' + r.dir, line = new Line(r.line.map(v => v / 10));
    const dr = drives && drives[id];                               // lane-true path from the net bake: {line:[dm...], limit:[[s_dm, mph]...], stops:[s_dm...]}
    let drive;
    if (dr) drive = new Line(dr.line.map(v => v / 10));
    else { const q = []; for (let i = 0; i < line.n; i++) { const h = line.smoothHeading(line.d[i], 5); q.push(line.p[2 * i] - Math.sin(h) * 1.75, line.p[2 * i + 1] + Math.cos(h) * 1.75); } drive = new Line(q); }
    let last = 0;
    const stops = r.stops.map(([name, letter, x, y, s], i) => {
      const ds = dr ? dr.stops[i] / 10 : drive.nearest(x / 10, y / 10, line.at(s / 10).s, 80).s; last = Math.max(last, ds);
      return { i, name, letter, x: x / 10, y: y / 10, s: last };   // s is along `drive`
    });
    const limits = dr ? dr.limit.map(([s, m]) => [s / 10, m]) : [[0, 20]];
    R[id] = { id, route: r.route, dir: r.dir, to: r.to, line, drive, stops, limits, moves: dr?.moves,      // lane changes [from, to, 1 left | -1 right] in metres
      limitAt(s) { let m = limits[0][1]; for (const [a, v] of limits) { if (a > s) break; m = v; } return m; } };
  }
  return { routes: R, height, origin: tj.origin };
}

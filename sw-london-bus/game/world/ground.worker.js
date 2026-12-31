import { gz } from '../core/data.js';
import { steadyFetch } from '../core/fetch.js';
import { decode, build } from './ground_cell.js';
let H = null;
steadyFetch();   // a worker has its own fetch
onmessage = async e => {
  const { id, url, cx, cy, grid } = e.data;
  if (grid) { const { W, HH, x0, y1, st, scale } = grid, G = grid.H, c = (v, b) => v < 0 ? 0 : v > b ? b : v; H = (x, y) => { const u = c((x - x0) / st, W - 1.001), v = c((y1 - y) / st, HH - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * W + i; return ((G[k] * (1 - a) + G[k + 1] * a) * (1 - b) + (G[k + W] * (1 - a) + G[k + W + 1] * a) * b) * scale; }; return; }
  try { const o = build(decode(await gz(url)), cx, cy, H), t = [o.ras.buffer, o.web.buffer]; for (const p of [o.ground, o.decal, o.water]) if (p) for (const k in p) if (p[k].buffer) t.push(p[k].buffer); postMessage({ id, o }, t); }
  catch (err) { postMessage({ id, err: String(err && err.message || err) }); }
};

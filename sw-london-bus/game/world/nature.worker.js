// Garden meshes off the main thread. In: {id, url, heights (N x N at 5 m from -5), jobs [[quad, detail]...]}. Out: {id, parts}.
import { gzJson } from '../core/data.js';
import { steadyFetch } from '../core/fetch.js';
import { build } from './nature_garden_build.js';
steadyFetch();   // a worker has its own fetch
const N = 53, cache = new Map();
onmessage = async e => {
  const { id, url, h, jobs } = e.data;
  try {
    if (!cache.has(url)) { const p = gzJson(url); cache.set(url, p); p.catch(() => cache.delete(url)); if (cache.size > 60) cache.delete(cache.keys().next().value); } const d = await cache.get(url);
    const height = (x, z) => { const u = Math.min(N - 1.001, Math.max(0, (x + 130) / 5)), v = Math.min(N - 1.001, Math.max(0, (130 - z) / 5)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * N + i; return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + N] * (1 - a) + h[k + N + 1] * a) * b; };
    const parts = jobs.map(([q, det]) => { const p = d.f.length || d.s.length ? build(d, height, q, det) : null; return p && { q, det, ...p }; }).filter(Boolean); postMessage({ id, parts }, parts.flatMap(p => [p.P.buffer, p.N.buffer, p.U.buffer, p.A.buffer, p.C.buffer, p.I.buffer]));
  } catch (err) { postMessage({ id, parts: [], err: String(err && err.stack || err) }); }
};

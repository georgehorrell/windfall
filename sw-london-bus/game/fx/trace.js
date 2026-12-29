/* What each frame was spent on. Runs only with ?perf (or tools/perf_drive.mjs): times every module's update, the parts of the drawing, uploads and shader builds,
   and keeps the worst frames with their cause. text() is the report the player can paste. */
export function createTrace(ctx) {
  const r = ctx.renderer, gl = r.getContext(), now = () => performance.now(), worst = []; let cur = {}, t0 = 0, prev = 0, frames = 0, sum = 0, cpuSum = 0, over12 = 0, over20 = 0, over33 = 0, over50 = 0, notes = [], depth = 0, avg = {}, hist = new Uint32Array(101), chist = new Uint32Array(101);
  const add = (k, ms) => { cur[k] = (cur[k] || 0) + ms; };
  const timed = (o, n, k, f) => { const old = o && o[n]; if (typeof old !== 'function') return; o[n] = function (...a) { const t = now(); if (!t0) t0 = t; depth++; try { return old.apply(this, a); } finally { depth--; const d = now() - t; add(k, d); if (f) f(d, a); } }; };
  let bytes = 0; const size = v => v && v.byteLength || (v && v.width ? v.width * v.height * 4 : typeof v === 'number' ? 0 : 0);
  for (const [n, i] of [['bufferData', 1], ['bufferSubData', 2], ['texImage2D', 8], ['texSubImage2D', 8], ['texSubImage3D', 10], ['compressedTexSubImage2D', 7], ['compressedTexSubImage3D', 9]]) timed(gl, n, 'upload', (d, a) => { bytes += a.length > i && n.startsWith('buffer') && a[4] ? a[4] * a[i].BYTES_PER_ELEMENT : size(a[i] ?? a[a.length - 1]); });
  timed(gl, 'generateMipmap', 'upload'); for (const n of ['compileShader', 'linkProgram', 'getProgramParameter', 'getProgramInfoLog', 'getShaderInfoLog', 'getActiveUniform', 'getUniformLocation']) timed(gl, n, 'shaders', d => { if (n === 'linkProgram') notes.push('new shader'); else if (d > 3) notes.push(n + ' ' + d.toFixed(0)); });
  const hook = () => { for (const k in ctx.mods) { const m = ctx.mods[k]; if (m && m.update && k !== 'light') timed(m, 'update', k); } const L = ctx.mods.light; timed(L, 'update', 'light'); timed(ctx.stream, 'update', 'stream'); const S = ctx.scene, A = S.add; S.add = function (...o) { if (o[0] && ctx.stream && /[_ ]-?\d+_-?\d+|^$/.test(o[0].name || '')) notes.push('cell ' + (o[0].name || o[0].children[0]?.name || '?')); return A.apply(this, o); }; };
  ctx.on('ready', hook);
  /* called at the end of a frame; live: count it */
  function end(live) {
    const t1 = now(), cpu = t0 ? t1 - t0 : 0, interval = prev ? t1 - prev : 0; prev = t1; t0 = 0;
    let known = 0; const c = cur; for (const k in c) if (k !== 'upload' && k !== 'shaders') known += c[k]; if (bytes > 1e5) notes.push((bytes / 1e6).toFixed(1) + ' MB up'); const rest = Math.max(0, cpu - known); if (rest > 0) c.draw = rest;
    api.last = { cpu, interval, parts: Object.entries(c).sort((a, b) => b[1] - a[1]), notes: [...new Set(notes)] };
    if (live) { frames++; sum += interval; cpuSum += cpu; hist[Math.min(100, interval | 0)]++; chist[Math.min(100, cpu | 0)]++; if (cpu > 12) over12++; if (interval > 20) over20++; if (interval > 34) over33++; if (interval > 50) over50++; for (const k in c) avg[k] = (avg[k] || 0) + c[k];
      const cost = Math.max(cpu, interval > 34 ? interval * .8 : 0); if (cost > 9 && (worst.length < 40 || cost > worst[worst.length - 1].cost)) { const b = ctx.state.bus; worst.push({ cost, interval, cpu, s: b.s, cam: b.cam, parts: Object.entries(c).filter(e => e[1] > .8).sort((a, b) => b[1] - a[1]).slice(0, 5).map(e => e[0] + ' ' + e[1].toFixed(1)), notes: [...new Set(notes)].slice(0, 7) }); worst.sort((a, b) => b.cost - a.cost); worst.length = Math.min(40, worst.length); } }
    cur = {}; notes.length = 0; bytes = 0;
  }
  const pc = (h, p) => { let n = 0, a = 0; for (const v of h) n += v; for (let i = 0; i < 101; i++) { a += h[i]; if (a >= n * p) return i; } return 100; };
  const reset = () => { frames = sum = cpuSum = over12 = over20 = over33 = over50 = 0; avg = {}; hist.fill(0); chist.fill(0); worst.length = 0; };
  function text(extra = '') {
    const L = ctx.mods.light, i = r.info.render, e = gl.getExtension('WEBGL_debug_renderer_info'), f = n => n.toFixed(1), N = Math.max(1, frames);
    return ['Riverside Buses performance report', navigator.userAgent, `GPU ${e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)}`, `screen ${innerWidth}x${innerHeight} @${devicePixelRatio}, drawing ${r.domElement.width}x${r.domElement.height} x${ctx.quality.scale}, tier ${ctx.quality.tier}, step ${ctx.quality.step ?? 0}`,
      `${frames} frames, ${f(1000 * N / Math.max(1, sum))} fps average, frame ms median ${pc(hist, .5)} / 95% ${pc(hist, .95)} / 99% ${pc(hist, .99)}`, `script ms average ${f(cpuSum / N)}, 95% ${pc(chist, .95)}, 99% ${pc(chist, .99)}; over 12 ms ${over12}; frames slower than 20 ms ${over20}, 34 ms ${over33}, 50 ms ${over50}`,
      'script by part: ' + Object.entries(avg).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => k + ' ' + (v / N).toFixed(2)).join(', '), `last frame ${i.calls} calls, ${(i.triangles / 1000).toFixed(0)}k triangles, ${r.info.programs.length} programs`, extra,
      'worst frames:', ...worst.slice(0, 15).map(w => `  s ${w.s.toFixed(0)} ${w.cam}: frame ${f(w.interval)} script ${f(w.cpu)} | ${w.parts.join(', ')}${w.notes.length ? ' | ' + w.notes.join('; ') : ''}${w.interval > 34 && w.cpu < w.interval * .5 ? ' | waiting for the graphics chip or a task between frames' : ''}`)].filter(Boolean).join('\n');
  }
  const api = { last: null, end, text, reset, worst, add, get frames() { return frames; }, stats: () => ({ frames, over12, over33, avg: Object.fromEntries(Object.entries(avg).map(([k, v]) => [k, +(v / Math.max(1, frames)).toFixed(3)])), cpu: cpuSum / Math.max(1, frames), p95: pc(chist, .95), p99: pc(chist, .99) }) };
  return api;
}

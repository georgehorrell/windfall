/* Does anything build a shader while the bus is being driven? Drives a whole route with every scripted event put on the road or the pavement once, and lists each shader program made after the first second.
   "waited" = the frame stood still for it (asked for the result before it was ready, more than 1 ms); "ready" = built in the background and finished before use.
   node tools/shader_sweep.mjs [--route R68-in] [--from 0] [--to end] [--cruise 14] [--fps 30] [--hour 15] [--weather clear] [--tier 2] [--stops: call at every stop] [--noevents] [--every 150: metres between events] [--change: evening, rain and fog on the way] [--dir game] [--max 1500] */
import { serve } from './serve.mjs'; import { createRequire } from 'module';
const { chromium } = createRequire('/')('playwright'), a = process.argv, g = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; }, has = k => a.includes('--' + k);
const sv = await serve(0, g('dir', 'game')), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 1 }), seen = new Set();
p.on('console', m => { const t = m.text().slice(0, 300); if (m.type() === 'error' && !seen.has(t)) { seen.add(t); console.log('!', t); } }); p.on('pageerror', e => console.log('PAGEERROR', e.message));
await p.addInitScript(() => {
  const G = HTMLCanvasElement.prototype.getContext, W = window.__sh = { P: new Map(), n: 0, list: [] };
  HTMLCanvasElement.prototype.getContext = function (t, ...x) { const c = G.call(this, t, ...x); if (t !== 'webgl2' || !c || c.__no) return c; c.__no = 1;
    for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'blitFramebuffer', 'clear', 'generateMipmap']) c[n] = () => {};
    const E = c.getExtension; let par = null; c.getExtension = function (n) { const e = E.call(c, n); if (e && /multi_draw/.test(n)) for (const k in e) if (typeof e[k] === 'function') e[k] = () => {}; return e; };
    par = E.call(c, 'KHR_parallel_shader_compile'); W.parallel = !!par; const L = c.linkProgram, Q = c.getProgramParameter;
    c.linkProgram = pr => { const r = { n: ++W.n, t: performance.now(), f: W.frame || 0, s: W.s || 0, what: W.cur || W.job || '', wait: null }; W.P.set(pr, r); W.list.push(r); return L.call(c, pr); };
    c.getProgramParameter = (pr, k) => { const r = W.P.get(pr); if (!r || r.wait !== null || par && k === par.COMPLETION_STATUS_KHR) return Q.call(c, pr, k); const ok = par && Q.call(c, pr, par.COMPLETION_STATUS_KHR), t = performance.now(), v = Q.call(c, pr, k); r.wait = ok ? 0 : performance.now() - t; r.age = t - r.t; r.used = W.frame; r.by = W.cur || ''; return v; };
    return c; };
});

const tier = g('tier'), id = g('route', 'R68-in');
await p.goto(`http://127.0.0.1:${sv.port}/index.html?perf&noscale&hour=${g('hour', 15)}&weather=${g('weather', 'clear')}${tier ? '&tier=' + tier : ''}&${g('q', '')}`); await p.waitForFunction(() => { if (window.__bus && __bus.phase === 'title') dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter' })); return window.__started; }, null, { timeout: 240000, polling: 1000 });
const info = await p.evaluate(async ([id, from, cruise, stops, every, events, change]) => {
  const c = __bus, r = c.data.routes[id], W = __sh, R = c.renderer, n = r.stops.length - 1, D = r.drive.len ?? r.drive.length ?? r.stops[n].s; const start = Math.max(from, 0); let i = Math.max(0, r.stops.findIndex(x => x.s > start) - 1);
  const before = W.n;  await c.mods.game.startShift({ route: id, from: i, to: n, s: start || undefined }); R.setAnimationLoop(null); c.mods.drive.setCam('cab'); Object.assign(c.mods.drive.auto, { on: true, stops, target: null, cruise });
  const rb = R.renderBufferDirect; R.renderBufferDirect = function (cam, s, g, m, o, x) { W.cur = `${o.name || '?'} < ${o.parent?.name || ''} ${m.type}${m.name ? ' "' + m.name + '"' : ''}${o.isBatchedMesh ? ' batched' : o.isInstancedMesh ? ' instanced' : ''} into ${R.getRenderTarget()?.texture?.name || 'target ' + (R.getRenderTarget()?.width || 0)}`; const v = rb.call(this, cam, s, g, m, o, x); W.cur = ''; return v; };
  const co = R.compile; R.compile = function (o, ...x) { W.cur = `background: ${o.name || '?'} < ${o.parent?.name || ''} < ${o.parent?.parent?.name || ''} ${o.material?.type}${o.material?.name ? ' "' + o.material.name + '"' : ''}${o.isBatchedMesh ? ' batched' : o.isInstancedMesh ? ' instanced' : ''}`; const v = co.call(this, o, ...x); W.cur = ''; return v; };
  const E = await import('./play/lines_encounters.js'), todo = []; for (const e of E.ENCOUNTERS) { const k = e.at === 'road' ? 'road ' + e.kind : e.actor ? 'stop ' + e.actor : null; if (k && !todo.includes(k)) todo.push(k); } for (const k of ['school', 'satnav']) todo.push('road ' + k);
  todo.push('horn', 'chase view', 'cab view', 'left mirror knock', 'person runs'); if (!events) todo.length = 0; const all = todo.slice(), live = []; let at = start + 120, wx = 0; const done = [];
  W.step = d => { W.frame = (W.frame || 0) + 1; W.time = (W.time || 0) + d; const b = c.state.bus; W.s = b.s;
    if (todo.length && b.s > at) { at = b.s + every; const k = todo.shift(), [w, kind] = k.split(' '); W.job = k; W.cur = 'placing ' + k; let h = null; try {
      if (w === 'road') h = c.mods.traffic.spawnScripted(kind, { route: id, s: b.s + 75, hold: true }); else if (w === 'stop') { h = c.mods.people.actor(kind, { route: id, s: b.s + 60, off: 5 }); }
      else if (k === 'chase view') c.mods.drive.setCam('chase'); else if (k === 'cab view') c.mods.drive.setCam('cab'); else if (w === 'horn') b.horn = true; } catch (x) { c.warn('sweep ' + k, x); } W.cur = ''; done.push(k + (h || !/^(road|stop)/.test(k) ? '' : ' FAILED')); if (h) live.push({ h, s: b.s, k }); }
    for (let j = live.length; j--;) { const q = live[j]; if (/^road/.test(q.k) && !q.free && b.s > q.s + 45) { q.free = true; try { q.h.release(); setTimeout(() => q.h.remove(), 300); } catch (x) { c.warn('sweep release', x); } } if (b.s > q.s + 200) { try { if (/^stop/.test(q.k)) q.h.remove(); } catch (x) { c.warn('sweep remove', x); } live.splice(j, 1); } }
    if (change) { const u = b.s / D, e = c.state.env, k = u > .85 ? 4 : u > .65 ? 3 : u > .45 ? 2 : u > .25 ? 1 : 0; if (k !== wx) { wx = k; if (k === 1) e.weather = 'rain'; if (k === 2) e.hour = 17; if (k === 3) e.hour = 20; if (k === 4) e.weather = 'fog'; done.push(`${e.weather} ${e.hour} h at s ${b.s.toFixed(0)}`); } }
    c.step(d); return [b.s, W.n]; };
  return { D, before, begun: W.n, parallel: W.parallel, all, end: r.stops[n].s, start: c.state.bus.s, done: (W.done = done, 0) };
}, [id, +g('from', 0), +g('cruise', 14), has('stops'), +g('every', 150), !has('noevents'), has('change')]);
const fps = +g('fps', 30), to = Math.min(+g('to', 1e9), info.end - 30), t0 = Date.now(); let s = info.start, still = 0, first = 0, resets = 0, last = Date.now(), f = 0;
while (s < to && Date.now() - t0 < +g('max', 1500) * 1000) {
  const [q, n] = await p.evaluate(d => __sh.step(d), 1 / fps); if (++f === fps) first = n; still = Math.abs(q - s) < .01 ? still + 1 : 0; s = q; if (still > fps * (has('stops') ? 40 : 12)) { resets++; await p.evaluate(() => __bus.mods.drive.reset(__bus.state.bus.s + 25)); still = 0; }
  if (Date.now() - last > 60000) { last = Date.now(); console.error(`  s ${s.toFixed(0)}, ${n - first} new`); }
}
const r = await p.evaluate(() => ({ kinds: __bus.renderer.info.programs.map(p => p.name + ' ' + p.usedTimes), unused: __sh.list.filter(x => x.wait === null).length, list: __sh.list, done: __sh.done, n: __sh.n, progs: __bus.renderer.info.programs.length })), late = r.list.filter(x => x.n > first), start = r.list.filter(x => x.n > info.begun && x.n <= first), stuck = late.filter(x => x.wait > 1);
console.log(`${id} from ${info.start.toFixed(0)} to ${s.toFixed(0)} of ${info.end.toFixed(0)} m, ${f} frames, ${((Date.now() - t0) / 1000).toFixed(0)} s, ${resets} resets; background compiling ${info.parallel ? 'available' : 'NOT available here'}\nbefore the shift ${info.before} programs, at its start ${info.begun}, after the first second ${first}, at the end ${r.n}\nMADE AFTER THE FIRST SECOND: ${late.length}, of which waited for: ${stuck.length} (${stuck.reduce((q, x) => q + x.wait, 0).toFixed(0)} ms)`);
for (const x of [...(start.length ? ['  in the first second:'] : []), ...start, ...(late.length ? ['  later:'] : []), ...late]) console.log(typeof x === 'string' ? x : `  s ${x.s.toFixed(0)} ${x.wait === null ? 'never used' : `${x.wait > 1 ? 'WAITED' : 'ready'} (${x.wait.toFixed(1)} ms, ${x.age.toFixed(0)} ms after it was asked for)`} | ${x.what}${x.by && x.by !== x.what ? ' | first used by ' + x.by : ''}`);
if (has('all')) console.log(`never used: ${r.unused}; in use: ${r.kinds.join(', ')}`);
console.log(`events (${r.done.length} of ${info.all.length}): ${r.done.join(', ')}`); await b.close(); sv.close(); process.exit(late.length ? 1 : 0);

/* Watch mode in the real page without drawing: node tools/watch_test.mjs --route R68-in [--trips 1 | --hours 3] [--hour 15.25 --weather clear --dir game --max 9000]
   Reports every stop called at, encounters answered, recoveries, camera cuts, camera faults (lens in a wall, leaves, vehicle), and memory after each trip. */
import { serve } from './serve.mjs'; import { createRequire } from 'module';
const { chromium } = createRequire('/')('playwright'); const a = process.argv, g = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; };
const sv = await serve(0, g('dir', 'game')), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
const p = await b.newPage({ viewport: { width: 320, height: 148 } }), seen = new Set(), log = m => { if (!seen.has(m) && seen.size < 60) { seen.add(m); console.log('!', m.slice(0, 500)); } };
p.on('console', m => m.type() === 'error' && log(m.text())); p.on('pageerror', e => log('PAGEERROR ' + e.message));
const route = g('route', 'R68-in'); await p.goto(`http://127.0.0.1:${sv.port}/index.html?shot&nearonly&route=${route}&from=0&to=3`); await p.waitForFunction(() => document.title === 'SHOT READY', null, { timeout: 400000, polling: 500 });
await p.evaluate(async o => {
  const c = window.__bus, w = window.__w = { ev: [], trips: [], cur: null, camBad: {}, jump: 0, doorCuts: 0, open: 0, n: 0, kinds: {}, store0: JSON.stringify(localStorage) }; c.renderer.render = () => {}; if (c.mods.light) c.mods.light.render = () => {};
  const T = () => Math.round(c.time); c.on('shift:start', d => { const s = d.shift; w.cur = { route: s.route, t: c.time, stops: [], to: s.to }; w.trips.push(w.cur); w.ev.push([T(), 'START', s.route, 'watch ' + s.watch]); });
  c.on('auto:stop', d => w.cur && w.cur.stops.push(d.stop)); c.on('shift:end', () => { w.cur.end = c.time; });
  for (const e of ['stop:missed', 'collision', 'kerb', 'redlight', 'offroute', 'score', 'recover', 'encounter']) c.on(e, d => w.ev.push([T(), e, JSON.stringify(d && { ...d, obstacle: undefined, person: undefined })?.slice(0, 150)]));
  c.on('dialog', d => { w.d = T(); w.ev.push([T(), 'dialog', d.id, d.choices.length]); }); c.on('dialog:choice', d => w.ev.push([T(), 'choice', d.id, d.index, 'after ' + (T() - w.d) + ' s']));
  await c.mods.game.startShift({ route: o.route, watch: true, instant: true, hour: o.hour, weather: o.weather });
}, { route, hour: +g('hour', 15.25), weather: g('weather', 'clear') });
const trips = g('hours', 0) ? 1e9 : +g('trips', 1), max = g('hours', 0) ? g('hours', 0) * 3600 : +g('max', 9000), t0 = Date.now(); let t = 0, done = 0, still = 0, last = -1;
const mem = () => p.evaluate(() => { gc(); gc(); const m = performance.memory, c = window.__bus, i = c.renderer.info.memory; return `heap ${(m.usedJSHeapSize / 1e6).toFixed(0)} MB, geometries ${i.geometries}, textures ${i.textures}, scene ${(() => { let n = 0; c.scene.traverse(() => n++); return n; })()}, page nodes ${document.querySelectorAll('*').length}`; });
for (; t < max && done < trips;) {
  const r = await p.evaluate(async () => {
    const c = window.__bus, w = window.__w, S = c.mods.drive.cams.shots, q = performance.now(); let k = 0; for (let i = 0; i < 300; i++) {
      if (c.hold) { c.step(1 / 30); await new Promise(r => setTimeout(r, 20)); w.lp = null; continue; } c.step(1 / 30); k++; const m = c.camera.position, s = S.shot;
      { const d = c.mods.drive, f = c.state.bus.s + d.front, g = d.route && c.mods.net.nextSignal(d.route.id, f), o = w.sg; if (o && o.r === d.route?.id && (!g || g.s > o.s + .5) && f >= o.s && f < o.s + 3 && o.state === 'r') w.ev.push([Math.round(c.time), 'RED LIGHT', o.id, 's ' + o.s.toFixed(0), 'v ' + c.state.bus.v.toFixed(1), JSON.stringify(w.hist.slice(-90).filter((_, i) => i % 10 === 0))]); w.sg = g && { s: g.s, id: g.id, state: g.state, r: d.route.id }; (w.hist ||= []).push([+(g ? g.s - f : -1).toFixed(1), g?.state, +c.state.bus.v.toFixed(1), d.want?.why, +(d.want?.v || 0).toFixed(1)]); if (w.hist.length > 400) w.hist.splice(0, 200); }
      if (s !== w.ls) { w.n++; w.ls = s; w.kinds[s?.k] = (w.kinds[s?.k] || 0) + 1; if (c.state.bus.doors > .5) w.doorCuts++; } else if (w.lp && Math.hypot(m.x - w.lp[0], m.z - w.lp[1]) > 1.6) { w.jump++; } w.lp = [m.x, m.z];
      if (i % 10 === 0 && s && s.k !== 'cab' && s.k !== 'seat') { const f = S.fault(m.x, -m.z, m.y); if (f) { const e = s.k + ' ' + f; w.camBad[e] = (w.camBad[e] || 0) + 1; } }
      if (i % 30 === 29) await new Promise(r => setTimeout(r, 0));
    } const b = c.state.bus, s = c.state.shift; w.step = (performance.now() - q) / 300; return { k, s: b.s, v: b.v, next: s.next, ph: c.phase, ev: w.ev.splice(0), done: w.trips.filter(x => x.end).length, why: c.mods.drive.want?.why, step: w.step };
  });
  t += r.k / 30; if (a.includes('--v')) for (const e of r.ev) console.log('  ', ...e); else for (const e of r.ev) if (!/score|dialog/.test(e[1]) && !(e[1] === 'encounter' && /false/.test(e[2]))) console.log('  ', ...e);
  still = Math.abs(r.s - last) < .5 ? still + 10 : 0; last = r.s; if (still >= 60 && still % 30 === 0) console.log('STANDING', still, 's at', r.s.toFixed(0), r.why, 'next', r.next);
  if (Math.round(t / 10) % 60 === 0) console.log(`t${t.toFixed(0)} s${r.s.toFixed(0)} next${r.next} ${r.ph} step ${r.step.toFixed(1)}ms`);
  if (r.done > done) { done = r.done; console.log(await p.evaluate(() => { const w = window.__w, x = w.trips.filter(x => x.end).at(-1), miss = []; for (let i = 0; i <= x.to; i++) if (!x.stops.includes(i)) miss.push(i); return `TRIP ${x.route}: ${Math.round(x.end - x.t)} s, ${new Set(x.stops).size} of ${x.to + 1} stops, not called at: ${miss.join(',') || 'none'}`; }), '|', await mem()); }
}
console.log(await p.evaluate(() => { const w = window.__w, c = window.__bus; return JSON.stringify({ shots: w.n, kinds: w.kinds, cutsWithDoorsOpen: w.doorCuts, jumps: w.jump, camBad: w.camBad, stats: c.mods.drive.cams.shots.stats, log: c.mods.game.watch.log, best: localStorage.getItem('riverside-bus:best'), storageSame: w.store0 === JSON.stringify(localStorage) }); }));
console.log('done', t.toFixed(0), 's in', ((Date.now() - t0) / 1000).toFixed(0), 's real', await mem()); await b.close(); sv.close(); process.exit(0);

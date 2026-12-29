/* The play test with a flight recorder for traffic: every collision, block or light run prints what the vehicles near the bus did in the seconds before.
   node tools/cars_playcheck.mjs [--from 19 --to 26 --route R68-in --hour 15 --max 1500 --trace 1]   Last line: a JSON summary. */
import { serve } from './serve.mjs'; import { createRequire } from 'module';
const { chromium } = createRequire('/')('playwright'); const a = process.argv, g = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; };
const sv = await serve(0, g('dir', 'game')), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 320, height: 148 } }), seen = new Set(), log = m => { if (!seen.has(m) && seen.size < 60) { seen.add(m); console.log('!', m.slice(0, 600)); } };
p.on('console', m => m.type() === 'error' && log(m.text())); p.on('pageerror', e => log('PAGEERROR ' + e.message)); p.on('response', r => r.status() >= 400 && log(r.status() + ' ' + r.url()));
await p.goto(`http://127.0.0.1:${sv.port}/index.html?shot&nearonly&route=${g('route', 'R68-in')}&from=${g('from', 19)}&to=${g('to', 26)}&hour=${g('hour', 15)}&weather=${g('weather', 'clear')}`);
await p.waitForFunction(() => document.title === 'SHOT READY', null, { timeout: 240000, polling: 500 });
await p.evaluate(() => {
  const c = window.__bus; c.renderer.render = () => {}; if (c.mods.light) c.mods.light.render = () => {}; if (c.mods.drive) c.mods.drive.auto = true;
  const T = c.mods.traffic, rec = window.__rec = [], hits = window.__hits = [], vv = window.__vv = new Map(), step0 = c.step; window.__stat = { cars: 0, bus: 0, held: 0 };
  const box = o => ({ id: o.id, k: o.kind, x: +o.x.toFixed(1), y: +o.y.toFixed(1), h: +o.h.toFixed(2), v: +(o.v || 0).toFixed(1), why: o.reason, w2: o.why, ln: o.lane && o.lane.kind + ' ' + o.lane.id + ' ' + (o.lane.turn || '') + ' ' + (o.lane.yield || ''), sh: o.shift && o.shift.o.id, tk: o.tk && o.tk.id, g: o.ghost && o.ghost.id, lat: o.lat && +o.lat.toFixed(1), lt: o.latT && +o.latT.toFixed(1), rel: rel(o) });
  const rel = o => { const b = c.state.bus, dx = o.x - b.x, dy = o.y - b.y, q = Math.cos(b.h), s = Math.sin(b.h); return [+(dx * q + dy * s).toFixed(1), +(-dx * s + dy * q).toFixed(1)]; };
  let n = 0; c.step = function (dt) { const r = step0.apply(this, arguments); if (++n % 10 === 0) { const b = c.state.bus; rec.push([+c.time.toFixed(1), +b.s.toFixed(0), +b.v.toFixed(1), +b.off.toFixed(1), +b.x.toFixed(1), +b.y.toFixed(1), T.vehicles().filter(v => (v.x - b.x) ** 2 + (v.y - b.y) ** 2 < 1600).map(box)]); if (rec.length > 24) rec.shift(); if (T.overlaps) for (const [a, o] of T.overlaps()) { const k = a.id + o.id; if (!vv.has(k)) vv.set(k, [Math.round(c.time), a.kind, o.kind, box(a), box(o)]); } if (c.mods.drive.auto && b.v < .1 && !b.doors && !b.handbrake) window.__stat.held += 1 / 3; } return r; };
  c.on('collision', d => { const o = d.obstacle || {}, id = o.id; const mine = T.obstaclesNear(o.x || 0, o.y || 0, 3).some(q => q.id === id); hits.push({ t: Math.round(c.time), kind: d.kind, speed: +d.speed.toFixed(1), id, traffic: mine, trail: mine ? rec.slice(-18).map(r => [...r.slice(0, 4), r[6].find(v => v.id === id)]).filter((_, i) => i % 2) : box({ ...o, h: o.h || 0 }) }); });
  c.on('recover', d => hits.push({ t: Math.round(c.time), kind: 'recover', s: d.s, traffic: true, near: rec[rec.length - 1] }));
  window.__ev = []; for (const e of ['stop:arrive', 'stop:depart', 'stop:missed', 'collision', 'kerb', 'redlight', 'offroute', 'dialog', 'shift:end', 'runner']) c.on(e, d => window.__ev.push([Math.round(c.time), e, JSON.stringify(d && { ...d, obstacle: undefined, person: undefined, shift: undefined }, (k, v) => v && typeof v === 'object' && v.isObject3D ? 'obj' : v)?.slice(0, 160)]));
});
let last = -1, still = 0, t = 0; const max = +g('max', 1500), t0 = Date.now();
for (; t < max;) {
  const r = await p.evaluate(async () => { const c = window.__bus; const q = performance.now(); let w = 0; for (let i = 0; i < 150; i++) { const s = performance.now(); c.step(1 / 30); w = Math.max(w, performance.now() - s); if (i % 30 === 29) await new Promise(r => setTimeout(r, 0)); } const b = c.state.bus, s = c.state.shift || {}; return { s: b.s, v: b.v, phase: c.phase, next: s.next, score: s.score, mood: s.mood, late: s.late, ab: s.aboard, ms: (performance.now() - q) / 150, w, ev: window.__ev.splice(0), txt: c.phase === 'report' ? document.getElementById('ui').innerText.slice(0, 900) : '' }; });
  t += 5; for (const e of r.ev) console.log('  ', ...e);
  if (t % 30 === 0) console.log(`t${t} s${r.s.toFixed(0)} v${r.v.toFixed(1)} next${r.next} score${r.score} mood${Math.round(r.mood)} late${Math.round(r.late)} aboard${r.ab} step ${r.ms.toFixed(1)}ms worst ${r.w.toFixed(0)}ms`);
  still = Math.abs(r.s - last) < .5 ? still + 5 : 0; last = r.s; if (still === 90) console.log('STUCK 90 s at', r.s.toFixed(0));
  if (r.phase === 'report') { console.log('REPORT after', t, 's\n' + r.txt); break; }
}
const R = await p.evaluate(() => ({ hits: window.__hits, vv: [...window.__vv.values()], stat: window.__stat, sim: window.__bus.mods.traffic.sim && window.__bus.mods.traffic.sim.stats }));
if (g('trace', 0) != 0) { for (const h of R.hits) { console.log('HIT', h.t, h.kind, h.speed ?? '', h.id ?? '', 'traffic', h.traffic, h.s ?? ''); if (h.trail) for (const r of [].concat(h.trail)) console.log('    ', JSON.stringify(r)); if (h.near) { console.log('    ', JSON.stringify(h.near.slice(0, 6))); for (const v of h.near[6]) if (Math.abs(v.rel[0]) < 26 && Math.abs(v.rel[1]) < 9) console.log('      ', JSON.stringify(v)); } } for (const h of R.vv) console.log('VV', JSON.stringify(h)); }
console.log(JSON.stringify({ hour: g('hour', 15), t, busHits: R.hits.filter(h => h.traffic && h.kind !== 'recover').length, otherHits: R.hits.filter(h => !h.traffic).length, recovers: R.hits.filter(h => h.kind === 'recover').length, vehicleHits: R.vv.length, heldSeconds: Math.round(R.stat.held), sim: R.sim }));
console.log('done', ((Date.now() - t0) / 1000).toFixed(0) + 's real'); await b.close(); sv.close(); process.exit(0);

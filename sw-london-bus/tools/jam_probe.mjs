/* Drives a whole shift in the real page with every module on, no drawing, autopilot at the wheel; prints progress, errors and the report.
   node tools/play_test.mjs [--from 19 --to 26 --route R68-in --dir dist --hour 15 --weather clear --max 1500] */
import { serve } from './serve.mjs'; import { createRequire } from 'module';
const { chromium } = createRequire('/')('playwright'); const a = process.argv, g = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; };
const sv = await serve(0, g('dir', 'game')), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 320, height: 148 } }), seen = new Set(), log = m => { if (!seen.has(m) && seen.size < 60) { seen.add(m); console.log('!', m.slice(0, 600)); } };
p.on('console', m => m.type() === 'error' && log(m.text())); p.on('pageerror', e => log('PAGEERROR ' + e.message)); p.on('response', r => r.status() >= 400 && log(r.status() + ' ' + r.url()));
await p.goto(`http://127.0.0.1:${sv.port}/index.html?shot&nearonly&route=${g('route', 'R68-in')}&from=${g('from', 19)}&to=${g('to', 26)}&hour=${g('hour', 15)}&weather=${g('weather', 'clear')}`);
await p.waitForFunction(() => document.title === 'SHOT READY', null, { timeout: 240000, polling: 500 });
await p.evaluate(() => {
  const c = window.__bus; c.renderer.render = () => {}; if (c.mods.light) c.mods.light.render = () => {}; if (c.mods.drive) c.mods.drive.auto = true;
  window.__ev = []; for (const e of ['stop:arrive', 'stop:depart', 'stop:missed', 'collision', 'kerb', 'redlight', 'offroute', 'dialog', 'shift:end', 'runner']) c.on(e, d => window.__ev.push([Math.round(c.time), e, JSON.stringify(d && { ...d, obstacle: undefined, person: undefined, shift: undefined }, (k, v) => v && typeof v === 'object' && v.isObject3D ? 'obj' : v)?.slice(0, 160)]));
});
let last = -1, still = 0, t = 0; const max = +g('max', 1500), t0 = Date.now();
for (; t < max;) {
  const r = await p.evaluate(async () => { const c = window.__bus; const q = performance.now(); let w = 0; for (let i = 0; i < 150; i++) { const s = performance.now(); c.step(1 / 30); w = Math.max(w, performance.now() - s); if (i % 30 === 29) await new Promise(r => setTimeout(r, 0)); } const b = c.state.bus, s = c.state.shift || {}; return { s: b.s, v: b.v, phase: c.phase, next: s.next, score: s.score, mood: s.mood, late: s.late, ab: s.aboard, ms: (performance.now() - q) / 150, w, ev: window.__ev.splice(0), txt: c.phase === 'report' ? document.getElementById('ui').innerText.slice(0, 900) : '' }; });
  t += 5; for (const e of r.ev) console.log('  ', ...e);
  if (t % 30 === 0) console.log(`t${t} s${r.s.toFixed(0)} v${r.v.toFixed(1)} next${r.next} score${r.score} mood${Math.round(r.mood)} late${Math.round(r.late)} aboard${r.ab} step ${r.ms.toFixed(1)}ms worst ${r.w.toFixed(0)}ms`);
  still = Math.abs(r.s - last) < .5 ? still + 5 : 0; last = r.s; if (still === 90) console.log('STUCK 90 s at', r.s.toFixed(0));
  if (still === 40 || still === 120 || still === 240) console.log('JAM', t, await p.evaluate(() => { const c = window.__bus, b = c.state.bus, C = Math.cos(b.h), S = Math.sin(b.h), N = c.mods.net, A = c.mods.drive.autopilot || c.mods.drive.auto; const f = o => { const dx = o.x - b.x, dy = o.y - b.y; return { k: o.kind, id: o.id, a: +(dx * C + dy * S).toFixed(1), l: +(-dx * S + dy * C).toFixed(1), v: +(o.v || 0).toFixed(1), dh: Math.round(((o.h - b.h) * 180 / Math.PI + 540) % 360 - 180), pk: o.parked ? 1 : undefined, len: o.len && +o.len.toFixed(1), n: o.name || o.role || o.src }; }; const out = { pos: [b.x, b.y, b.h].map(v => +v.toFixed(2)), off: b.off, why: (c.mods.drive.pilot || c.mods.drive.info || {}).why || (typeof A === 'object' ? A.why : A) }; for (const m of ['traffic', 'people', 'script']) { const q = c.mods[m]; out[m] = q && q.obstaclesNear ? q.obstaclesNear(b.x, b.y, 30).map(f).filter(o => o.a > -9 && o.a < 32 && Math.abs(o.l) < 9) : null; } const g = N.nextSignal && N.nextSignal(c.state.shift.route, b.s + 3); out.sig = g && { d: +(g.s - b.s).toFixed(1), st: g.state }; return JSON.stringify(out); }));
  if (r.phase === 'report') { console.log('REPORT after', t, 's\n' + r.txt); break; }
}
console.log('done', ((Date.now() - t0) / 1000).toFixed(0) + 's real'); await b.close(); sv.close(); process.exit(0);

/* Lights turning amber in front of the autopilot: node tools/amber_test.mjs [--dir game] [--at R68-in:80,R68-out:9574,33-in:6040]
   Puts the bus at a distance and speed as the light turns amber (3 s, then red 12 s), other traffic hidden. Expects one decision, no crossing on red, no standing over the line, no harsh braking on amber. */
import { serve } from './serve.mjs'; import { createRequire } from 'module';
const { chromium } = createRequire('/')('playwright'); const a = process.argv, g = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; };
const sv = await serve(0, g('dir', 'game')), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 320, height: 148 } }); p.on('pageerror', e => console.log('PAGEERROR', e.message)); let bad = 0, n = 0;
await p.goto(`http://127.0.0.1:${sv.port}/index.html?shot&nearonly&route=R68-in&from=0&to=3`); await p.waitForFunction(() => document.title === 'SHOT READY', null, { timeout: 400000, polling: 500 });
for (const at of g('at', 'R68-in:80,R68-out:9574,33-in:6040').split(',')) {
  const [route, s0] = at.split(':'); console.log('==', route, s0);
  const info = await p.evaluate(async ([route, s0]) => { const c = window.__bus; c.renderer.render = () => {}; if (c.mods.light) c.mods.light.render = () => {};
    await c.mods.game.startShift({ route, watch: true, instant: true, hour: 15.25, weather: 'clear' }); for (const m of ['traffic', 'people', 'script']) { const o = c.mods[m]; if (o) { o.obstaclesNear = () => []; if (m !== 'people') o.update = () => {}; } }
    const N = c.mods.net, g = N.nextSignal(route, +s0 - 6), q = N.signals[g.id], real = q.state.bind(q), L = window.L = { g, t: null, first: 'a' }; q.state = k => { if (k !== g.group || L.t === null) return k === g.group ? 'g' : real(k); const u = c.time - L.t; return L.first === 'r' ? (u < 12 ? 'r' : u < 14 ? 'ra' : 'g') : u < 0 ? 'g' : u < 3 ? 'a' : u < 15 ? 'r' : u < 17 ? 'ra' : 'g'; };
    c.mods.drive.reset(g.s - 46); for (let i = 0; i < 400 && (i < 20 || c.hold); i++) { c.step(1 / 60); await new Promise(r => setTimeout(r, 20)); } return { s: g.s, hold: !!c.hold }; }, [route, s0]);
  console.log(JSON.stringify(info)); const cases = []; for (const d of [5, 10, 15, 25, 40]) for (const v of [2, 5, 9]) cases.push([d, v, 'a']); for (const f of ['a', 'r']) for (const d of [.5, 0, -.5]) for (const v of [0, 2, 5]) if (f === 'a' || v === 0) cases.push([d, v, f]);
  for (const [d, v, first] of cases) {
    const r = await p.evaluate(async ([d, v, first]) => { const c = window.__bus; while (c.hold) { c.step(1 / 60); await new Promise(r => setTimeout(r, 20)); } const D = c.mods.drive, b = c.state.bus, sim = D.sim, L = window.L, g = L.g; L.t = null; L.first = 'a'; D.reset(g.s - D.front - d); for (let i = 0; i < 8; i++) c.step(1 / 60); const fast = v > (D.want?.v ?? 99) + 1.5 && v > 0; if (fast) v = Math.round(D.want.v * 10) / 10; L.first = first; D.auto.stops = false; D.auto.target = null; c.mods.game.watch && 0;
      D.reset(g.s - D.front - d); c.step(1 / 60); D.sim.hold = v === 0; sim.v = v; b.v = v; L.t = c.time; const s1 = b.s; let pv = null, dec = [], peak = 0, peakR = 0, cross = null, stand = 0, over = 0, stop = null, q = [], st0 = b.s + D.front - g.s;
      for (let i = 0; i < 60 * 24; i++) { c.step(1 / 60); const f = b.s + D.front - g.s, t = c.time - L.t, s = c.mods.net.signals[g.id].state(g.group), S = D.signal; if (s === 'a' && S && Math.abs(S.s - g.s) < .5 && !S.over && S.dec) { const k = S.dec.go ? 'go' : 'stop'; if (dec.at(-1) !== k) dec.push(k); }
        q.push(sim.v); if (q.length > 12) { const A = (q[q.length - 13] - sim.v) / .2; if (i > 14) { if (s === 'a') peak = Math.max(peak, A); else if (s === 'r') peakR = Math.max(peakR, A); } }
        if (cross === null && f >= 0) cross = i < 2 || st0 > -.03 ? 'start' : s + '@' + t.toFixed(1); if (sim.v < .1 && f >= 0 && f < 6) over += 1 / 60; if (sim.v < .1 && f < 0 && s === 'r') stop = -f; if (f > 12) break; if (i % 60 === 0) await new Promise(r => setTimeout(r, 0)); }
      return { fast, v, dec, cross, peak: +peak.toFixed(1), peakR: +peakR.toFixed(1), over: +over.toFixed(1), stop: stop && +stop.toFixed(2), start: +(-st0).toFixed(2), why: D.want?.why, end: +(b.s + D.front - g.s).toFixed(1) }; }, [d, v, first]);
    const f = []; if (r.dec.length > 1) f.push('CHANGED'); if (/^r@/.test(r.cross || '')) f.push('RED'); { if (r.over > 2.5) f.push('STANDS OVER'); if (r.peakR > 2.6 || r.peak > 2.6) f.push('HARSH'); if (r.end < 5) f.push('NOT AWAY'); } n++; if (f.length) bad++;
    console.log(`${first} d ${String(d).padStart(4)} v ${v} | ${r.dec.join('>') || '-'} | crossed ${r.cross} | rest ${r.stop ?? '-'} m | brake ${r.peak} amber ${r.peakR} red | over ${r.over} s | ${f.length ? f.join(', ') + ' ' + JSON.stringify(r) : 'ok'}${r.fast ? ` (at ${r.v} m/s, all the bend allows)` : ''}`);
  }
}
console.log(bad ? `${bad} of ${n} FAILED` : `all ${n} good`); await b.close(); sv.close(); process.exit(0);

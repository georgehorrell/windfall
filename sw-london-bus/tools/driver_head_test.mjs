/* Nobody looks out from inside the driver's head: node tools/driver_head_test.mjs [--dir game] [--pic out.png]
   Watches with the automatic views and cuts between cab, seat and outside many times. On every single frame seen from the cab the driver's figure has to be hidden and the cab's hands shown; from outside the figure has to be there. */
import { serve } from './serve.mjs'; import { createRequire } from 'module'; const { chromium } = createRequire('/')('playwright');
const a = process.argv, g = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; };
const sv = await serve(0, g('dir', 'game')), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true }); let bad = 0;
p.on('pageerror', e => { bad++; console.log('PAGEERROR', e.message); });
await p.goto(`http://127.0.0.1:${sv.port}/index.html?nosw`); await p.waitForFunction(() => document.querySelector('#loading.ready'), null, { timeout: 500000, polling: 500 });
const r = await p.evaluate(async () => {
  const c = window.__bus, L = c.mods.light, draw = L.render, D = c.mods.people.driver, V = c.mods.drive.cams, nap = t => new Promise(q => setTimeout(q, t)); c.renderer.setAnimationLoop(null); window.__draw = draw; const out = { cab: 0, outside: 0, cuts: 0, faults: [] }; let last = '', look = false;
  L.render = () => { if (!look || !D.man || !D.hands) return; const k = c.state.bus.cam, seen = !!D.man.f.vis, hands = D.hands.mesh.visible; if (k !== last) { out.cuts++; last = k; } if (k === 'cab') { out.cab++; if (seen || !hands) out.faults.push([k, 'figure ' + seen, 'hands ' + hands, c.state.watch?.cam]); } else if (k === 'road' || k === 'chase') { out.outside++; out.shown = (out.shown || 0) + seen; } };
  const steps = async (n, f) => { for (let i = 0; i < n; i++) { c.step(1 / 30); if (i % 10 === 9 || c.hold) await nap(c.hold ? 25 : 0); if (f && f()) return true; } return !f; };
  c.mods.game.act.watch({ route: 'R68-in', from: 0, hour: 13, weather: 'clear' }); if (!await steps(6000, () => c.phase === 'drive' && !c.hold && c.state.shift)) return { why: 'watching never began' }; if (!await steps(3000, () => D.man && D.hands && !D.man.gone)) return { why: 'no driver figure' }; look = true;
  for (let n = 0; n < 12; n++) { c.state.talk = () => null; await steps(8); c.state.talk = null; await steps(100, () => c.state.bus.cam !== 'cab'); for (const v of ['chase', 'cab', 'road', 'cab', 'seat', 'auto']) { V.set(v); await steps(4); } }
  c.state.talk = () => null; await steps(6); look = false; return out;
});
if (g('pic')) { await p.addStyleTag({ content: '#ui,#loading,body>div{visibility:hidden!important} canvas{visibility:visible!important}' }); await p.evaluate(() => { window.__bus.mods.light.render = window.__draw; window.__bus.step(1 / 30); window.__bus.step(1 / 30); }); await p.screenshot({ path: g('pic'), timeout: 200000 }); }
if (r.why || r.faults.length || r.cab < 100 || r.outside < 50 || r.shown < r.outside * .9) bad++; console.log(bad ? 'FAIL' : 'ok', JSON.stringify({ ...r, faults: r.faults?.length, first: r.faults?.slice(0, 4) })); await b.close(); sv.close(); process.exit(bad ? 1 : 0);

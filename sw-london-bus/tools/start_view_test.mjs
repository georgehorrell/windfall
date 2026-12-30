/* Does a shift start in the chosen view? node tools/start_view_test.mjs [--dir game --by touch,pad --routes R68,33 --views cab,chase,seat]
   From the title through the menus, by touch and by controller, on both routes, with each view setting, and "Drive from here" out of watch mode. The title's shots run on while the streets load, as for a player. Fails unless the view is the chosen one 10 s after the start, all the way through. */
import { serve } from './serve.mjs'; import { createRequire } from 'module';
const { chromium } = createRequire('/')('playwright'); const a = process.argv, g = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; };
const sv = await serve(0, g('dir', 'game')), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), PAD = { A: 0, B: 1, menu: 9, up: 12, down: 13, left: 14, right: 15 }; let bad = 0, n = 0;
for (const by of g('by', 'touch,pad').split(',')) {
  const p = await b.newPage({ viewport: { width: 844, height: 390 }, hasTouch: by === 'touch' }); p.on('pageerror', e => { bad++; console.log('PAGEERROR', e.message); });
  await p.addInitScript(() => { window.__pad = { index: 0, id: 'pad', mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => window.__usePad ? [window.__pad] : []; });
  const steps = n => p.evaluate(async n => { const c = window.__bus; for (let i = 0; i < n; i++) { c.step(1 / 30); if (i % 10 === 9 || c.hold) await new Promise(r => setTimeout(r, c.hold ? 20 : 0)); } }, n);
  const press = async k => { await p.evaluate(k => { window.__usePad = true; window.__pad.buttons[k] = { pressed: true, value: 1 }; }, PAD[k]); await steps(2); await p.evaluate(k => { window.__pad.buttons[k] = { pressed: false, value: 0 }; }, PAD[k]); await steps(3); };
  const at = () => p.evaluate(() => document.querySelector('.screen:not(.out) .focus')?.dataset.f), here = f => p.evaluate(f => !!document.querySelector(`.screen:not(.out) [data-f="${f}"]`), f), settle = async () => { await p.waitForTimeout(350); await steps(4); };
  async function pick(f, ok = true) {                                // touch: tap it. Controller: walk the focus there, then A
    if (!await here(f)) throw new Error('not on this screen: ' + f);
    if (by === 'touch') { const q = await p.locator(`.screen:not(.out) [data-f="${f}"]`).last().boundingBox(); await p.touchscreen.tap(q.x + q.width / 2, q.y + q.height / 2); await settle(); return; }
    for (const way of ['down', 'down', 'down', 'down', 'down', 'right', 'right', 'right', 'down', 'up', 'up', 'up', 'up', 'up', 'left', 'left', 'left', 'right', 'right', 'right']) { if (await at() === f) break; await press(way); } if (await at() !== f) throw new Error('focus never got to ' + f + ', it is on ' + await at()); if (ok) { await press('A'); await settle(); }
  }
  const until = async (f, max = 6000) => { for (let i = 0; i < max; i += 20) { if (await p.evaluate(f)) return true; await steps(20); } return false; };
  await p.goto(`http://127.0.0.1:${sv.port}/index.html?nosw`, { timeout: 300000 }); await p.waitForFunction(() => document.querySelector('#loading.ready'), null, { timeout: 500000, polling: 500 });
  await p.evaluate(() => { const c = window.__bus; c.renderer.setAnimationLoop(null); if (c.mods.light) c.mods.light.render = () => {}; c.on('phase', e => { if (e.phase === 'drive') window.__t = c.time; }); });
  if (by === 'touch') { await p.touchscreen.tap(200, 200); await steps(3); } else await press('A'); await p.waitForTimeout(1200); await steps(10);
  const check = async (name, want) => {
    n++; let r = 'never started'; if (await until(() => window.__bus.phase === 'drive' && !window.__bus.hold && !window.__bus.state.watch)) { r = await p.evaluate(async () => { const c = window.__bus, b = c.state.bus, seen = [], t0 = c.time; for (let i = 0; i < 900 && c.time - t0 < 10; i++) { c.step(1 / 30); if (seen.at(-1) !== b.cam) seen.push(b.cam); if (i % 10 === 9) await new Promise(r => setTimeout(r, 0)); } return { seen, phase: c.phase, route: c.state.shift?.route, moved: c.time - t0 }; }); }
    const ok = r.seen && r.seen.length === 1 && r.seen[0] === want && r.phase === 'drive' && r.moved >= 9.9; if (!ok) bad++; console.log(ok ? 'ok  ' : 'BAD ', by.padEnd(5), name.padEnd(24), 'chosen', want.padEnd(5), '| seen', r.seen ? r.seen.join(' > ') + ' | ' + r.route : r);
  };
  const home = async () => { await p.evaluate(() => { window.__bus.mods.game.act.quit(); }); await until(() => window.__bus.phase === 'title' && !window.__bus.hold); await p.waitForTimeout(500); await steps(10); };
  const choose = async (f, what) => { if (!await here(f)) return; await pick(f); };
  for (const view of g('views', 'cab,chase,seat').split(',')) {
    await p.evaluate(v => { window.__bus.settings.cam = v; }, view);
    for (const route of g('routes', 'R68,33').split(',')) try {
      if (route === 'R68') await pick('p0');
      else { await pick('all'); for (let i = 0; i < 6; i++) { if (await p.evaluate(() => /^33/.test(document.querySelector('.screen:not(.out) [data-f=Route] .r-val')?.textContent || ''))) break; await pick('Route'); } await pick('go'); }
      await choose('go'); await check(route + ' from the title', view); if (!(await p.evaluate(() => window.__bus.state.shift?.route || '')).startsWith(route)) { bad++; console.log('BAD  wrong route'); } await home();
    } catch (e) { n++; bad++; console.log('BAD ', by, route, view, e.message.slice(0, 200)); await home(); }
    try { await pick('watch'); await until(() => window.__bus.phase === 'drive' && !window.__bus.hold && window.__bus.state.watch); await p.waitForTimeout(400); await steps(90); if (by === 'touch') { await p.touchscreen.tap(400, 200); await steps(3); const q = await p.locator('[data-btn=menu]').last().boundingBox(); await p.touchscreen.tap(q.x + q.width / 2, q.y + q.height / 2); await settle(); } else { await press('menu'); await settle(); } await pick('here'); await check('drive from here', view); await home(); }
    catch (e) { n++; bad++; console.log('BAD ', by, 'drive from here', view, e.message.slice(0, 200)); await home(); }
  }
  await p.close();
}
console.log(bad ? `${bad} FAILED of ${n} starts` : `all ${n} starts good`); await b.close(); sv.close(); process.exit(bad ? 1 : 0);

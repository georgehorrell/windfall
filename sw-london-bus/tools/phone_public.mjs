/* Phone link over the real public services (PeerJS and the MQTT brokers): time to connect, input delay, recovery. Pairs by reading the QR code off the screen.
   In a folder outside the repo: npm i jsqr pngjs      then: node tools/phone_public.mjs /that/folder */
import { serve } from './serve.mjs'; import { createRequire } from 'module'; import path from 'path';
const lib = createRequire(path.resolve(process.argv[2]) + '/x.js'), { chromium } = createRequire('/')('playwright'), jsQR = lib('jsqr'), { PNG } = lib('pngjs');
const sv = await serve(), prox = process.env.HTTPS_PROXY, sleep = ms => new Promise(r => setTimeout(r, ms)), pct = (l, q) => Math.round([...l].sort((a, b) => a - b)[Math.floor((l.length - 1) * q)]);
const b = await chromium.launch({ ...(prox ? { proxy: { server: prox, bypass: '127.0.0.1,localhost' } } : {}), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
const init = net => { if (net) window.BUS_NET = net; window.__gp = { id: 'pad', index: 0, mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; if (/pad\.html/.test(location.href)) navigator.getGamepads = () => [window.__gp];
  window.__pcs = []; const R = RTCPeerConnection; window.RTCPeerConnection = class extends R { constructor(...a) { super(...a); window.__pcs.push(this); } }; };
const on = (p, f, ms = 40000) => p.waitForFunction(f, null, { timeout: ms, polling: 25 }).then(() => true, () => false), live = () => window.__bus.mods.remote.status === 'connected';
const timed = async (n, p, f, t0) => console.log(`  ${n}: ${await on(p, f) ? Date.now() - t0 + ' ms' : 'FAILED'}`);
for (const [name, net] of [['all services', null], ['relay only', { peer: false }]]) {
  console.log(name); const gc = await b.newContext({ viewport: { width: 1280, height: 720 } }), g = await gc.newPage(), pc = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }); g.on('pageerror', e => console.log('  game error', e.message));
  await g.addInitScript(init, net); await g.goto(`http://127.0.0.1:${sv.port}/index.html?skip=light,ground,buildings,nature,furniture,bus,traffic,people,sound,script`); await on(g, () => document.querySelector('#loading.ready'), 90000); await g.keyboard.press('Enter'); await on(g, () => document.querySelector('.title [data-f=phone]'));
  let t = Date.now(); await g.click('.title [data-f=phone]'); await timed('game ready for a phone', g, () => window.__bus.mods.remote.status === 'waiting', t);
  let p; for (let i = 0; i < 4; i++) {
    if (i) { await p.close(); await g.click('[data-f=ph-new]'); await on(g, () => window.__bus.mods.remote.status === 'waiting'); } await sleep(700);
    const png = PNG.sync.read(await g.locator('.ph-qr').screenshot()), q = jsQR(new Uint8ClampedArray(png.data), png.width, png.height); if (!q) throw new Error('QR not readable');
    t = Date.now(); p = await pc.newPage(); await p.addInitScript(init, net); await p.goto(q.data); await p.tap('#start'); await timed('scan to connected', g, live, t); await sleep(400);
    if (!net) await timed('scan to direct', p, () => /^Connected,? ?\d* ?m?s?$/.test(document.getElementById('state').textContent), t); await sleep(300);
  }
  await g.evaluate(() => { window.__bus.mods.game.startShift({ route: 'R68-in', from: 19, to: 26, instant: true }); }); await on(g, () => window.__bus.phase === 'drive' && !window.__bus.mods.input.menuOpen); await sleep(1500);
  await g.evaluate(() => { window.__x = []; const f = () => { window.__x.push([performance.timeOrigin + performance.now(), window.__bus.mods.input.axes.lookX]); requestAnimationFrame(f); }; f(); }); const f0 = Date.now(), sent = [];
  for (let i = 0; i < 100; i++) { sent.push(await p.evaluate(i => { __gp.axes[2] = .15 + i * .008; return [performance.timeOrigin + performance.now(), (Math.round((.15 + i * .008) * 127) / 127 - .12) / .88 - .003]; }, i)); await sleep(80 + i % 7 * 5); } await sleep(900);
  const x = await g.evaluate(() => window.__x), lat = sent.map(([t, v]) => (x.find(y => y[0] > t && y[1] >= v) || [Infinity])[0] - t); console.log(`  stick to game: median ${pct(lat, .5)} ms, 95% ${pct(lat, .95)} ms, worst ${pct(lat, 1)} ms, game at ${(x.length / (Date.now() - f0) * 1000).toFixed(0)} fps; phone shows "${await p.textContent('#state')}", via ${await g.evaluate(() => window.__bus.mods.remote.via)}`);
  const down = () => on(g, () => window.__bus.mods.remote.status === 'reconnecting', 5000), hide = h => p.evaluate(h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); }, h);
  await hide(true); await down(); await sleep(3000); t = Date.now(); await hide(false); await timed('unlock to connected', g, live, t); await sleep(2500);
  if (!net) {
    await g.evaluate(() => { const r = window.__bus.mods.remote; window.__gap = 0; let s = r.lastSeen, at = performance.now(); setInterval(() => { const n = performance.now(); if (r.lastSeen !== s) { s = r.lastSeen; at = n; } window.__gap = Math.max(window.__gap, n - at); }, 5); });
    await sleep(1500); const calm = await g.evaluate(() => { const v = window.__gap; window.__gap = 0; return v; }); t = Date.now(); await p.evaluate(() => window.__pcs.forEach(c => c.close())); await sleep(300); await timed('direct path cut, direct again', p, () => window.__pcs.at(-1).connectionState === 'connected' && /^Connected, \d/.test(document.getElementById('state').textContent), t);
    console.log(`  longest silence at the game: ${Math.round(await g.evaluate(() => window.__gap))} ms across the cut, ${Math.round(calm)} ms before it`); await sleep(500);
  }
  t = Date.now(); await p.reload(); await p.tap('#start'); await timed('page reload to connected', g, live, t); await sleep(500); await gc.close(); await pc.close();
}
await b.close(); process.exit();

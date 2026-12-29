/* Phone-as-controller test: the real game and pad.html in two browser contexts, with local stand-ins for the public services.
   In a folder outside the repo: npm i peer aedes ws      then: node tools/phone_test.mjs /that/folder [--shots dir] [--dir dist] */
import { serve } from './serve.mjs'; import { createRequire } from 'module'; import http from 'http'; import path from 'path';
const lib = createRequire(path.resolve(process.argv[2]) + '/x.js'), { chromium } = createRequire('/')('playwright');
const arg = k => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1]; }, shots = arg('--shots');
const { PeerServer } = lib('peer'), A = lib('aedes'), WS = lib('ws'), { Duplex } = await import('stream');
const PP = 19431, MP = 19432; PeerServer({ port: PP, host: '127.0.0.1', path: '/' });
const broker = A.Aedes && A.Aedes.createBroker ? await A.Aedes.createBroker() : (A.default || A)(); const hs = http.createServer(), seen = []; broker.on('publish', (p, c) => { if (c) seen.push([p.topic, Buffer.from(p.payload)]); });
new (WS.WebSocketServer || WS.Server)({ server: hs }).on('connection', w => broker.handle(WS.createWebSocketStream(w))); await new Promise(r => hs.listen(MP, '127.0.0.1', r));
const sv = await serve(0, arg('--dir') || 'game'), base = `http://127.0.0.1:${sv.port}/`;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
let bad = 0; const ok = (n, v, x = '') => { console.log((v ? 'ok   ' : 'FAIL ') + n + (x === '' ? '' : '  ' + x)); if (!v) bad++; }, sleep = ms => new Promise(r => setTimeout(r, ms));
const netFor = m => ({ peer: m === 'relay' ? false : { host: '127.0.0.1', port: PP, path: '/', secure: false, config: { iceServers: [] } }, mqtt: m === 'direct' ? null : [`ws://127.0.0.1:${MP}`] });
const mock = () => { window.__gp = null; navigator.getGamepads = () => [window.__gp]; window.__pad = () => { window.__gp = { id: 'Backbone', index: 0, mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; }; };
async function page(url, mode, size, touch) { const c = await b.newContext({ viewport: size, hasTouch: !!touch, isMobile: !!touch }), p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.addInitScript(n => { window.BUS_NET = n; }, netFor(mode)); await p.addInitScript(mock); await p.goto(base + url); return p; }
const until = (p, f, a, ms = 15000) => p.waitForFunction(f, a, { timeout: ms, polling: 30 }).then(() => true, () => false);
const st = p => p.evaluate(() => { const r = window.__bus.mods.remote, i = window.__bus.mods.input; return { status: r.status, via: r.via, dropped: r.dropped, axes: { ...i.axes }, device: i.device, phase: window.__bus.phase, v: window.__bus.state.bus.v, note: document.getElementById('ph-note')?.className }; });
const pct = (l, q) => l.sort((x, y) => x - y)[Math.floor((l.length - 1) * q)];

for (const mode of ['direct', 'relay']) {
  console.log('--- ' + mode);
  const g = await page('index.html?skip=light,ground,buildings,nature,furniture,bus,traffic,people,sound,script', mode, { width: 1280, height: 720 });
  await until(g, () => document.querySelector('#loading.ready'), null, 60000); await g.keyboard.press('Enter'); await until(g, () => document.querySelector('.title [data-f=phone]'));
  ok('nothing starts by itself', await g.evaluate(() => !window.__bus.mods.remote || window.__bus.mods.remote.status === 'off'));
  await g.click('.title [data-f=phone]'); ok('waiting', await until(g, () => window.__bus.mods.remote.status === 'waiting'));
  if (shots && mode === 'direct') { await sleep(600); await g.setViewportSize({ width: 1920, height: 1080 }); await sleep(600); await g.screenshot({ path: shots + '/host.png' }); await g.setViewportSize({ width: 1280, height: 720 }); }
  const url = await g.evaluate(() => window.__bus.mods.remote.url), hash = url.slice(url.indexOf('#'));
  const p = await page('pad.html' + hash, mode, { width: 844, height: 390 }, true); if (shots && mode === 'direct') await p.screenshot({ path: shots + '/start.png' });
  const t0 = Date.now(); await p.tap('#start'); ok('connects', await until(g, () => window.__bus.mods.remote.status === 'connected'), (Date.now() - t0) + ' ms'); await sleep(900); ok('path', (await st(g)).via === mode, (await st(g)).via);
  if (shots && mode === 'direct') await p.screenshot({ path: shots + '/nav.png' });
  // menu from the phone's own buttons
  await p.tap('.nav [data-b="1"]'); ok('phone Back leaves the page', await until(g, () => window.__bus.mods.game.menu.name === 'title'));
  await g.evaluate(() => { const s = window.__bus; s.log = []; s.on('button', e => s.log.push(e.name)); s.on('button:up', e => s.log.push('-' + e.name)); return s.mods.game.startShift({ route: 'R68-in', from: 19, to: 26, instant: true }).then?.(() => 0); });
  ok('driving', await until(g, () => window.__bus.phase === 'drive' && !window.__bus.mods.input.menuOpen)); ok('phone shows the wheel', await until(p, () => !document.body.classList.contains('menu')));
  if (shots && mode === 'direct') { await p.screenshot({ path: shots + '/touch-l.png' }); await p.setViewportSize({ width: 390, height: 844 }); await sleep(200); await p.screenshot({ path: shots + '/touch-p.png' }); await p.setViewportSize({ width: 844, height: 390 }); await sleep(200); }
  // touch: steering and pedals
  const drag = async (sel, fx, fy, tx, ty) => { const r = await p.locator(sel).boundingBox(), c = await p.context().newCDPSession(p), at = (x, y) => [{ x: r.x + r.width * x, y: r.y + r.height * y }]; await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(fx, fy) }); await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(tx, ty) }); return () => c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  let up = await drag('#steer', .5, .5, .9, .5); ok('touch steer right = negative', await until(g, () => window.__bus.mods.input.axes.steer < -.5)); await up();
  up = await drag('#pedals', .75, .5, .75, .1); ok('touch go', await until(g, () => window.__bus.mods.input.axes.throttle > .9), (await st(g)).axes.throttle.toFixed(2)); await up(); await until(g, () => window.__bus.mods.input.axes.throttle === 0);
  // Backbone
  await p.evaluate(() => window.__pad()); ok('page notices the controller', await until(p, () => document.body.classList.contains('real-pad'))); if (shots && mode === 'direct') { await p.evaluate(() => { __gp.axes[0] = -.6; __gp.buttons[7].value = .7; }); await sleep(100); await p.screenshot({ path: shots + '/real.png' }); await p.evaluate(() => { __gp.axes[0] = 0; __gp.buttons[7].value = 0; }); }
  await g.evaluate(() => { window.__x = []; window.__f = 0; const f = () => { window.__f++; window.__x.push([performance.timeOrigin + performance.now(), window.__bus.mods.input.axes.lookX]); requestAnimationFrame(f); }; f(); }); const f0 = Date.now();
  const sent = []; for (let i = 0; i < 40; i++) { sent.push(await p.evaluate(i => { __gp.axes[2] = .2 + i * .02; return [performance.timeOrigin + performance.now(), (Math.round((.2 + i * .02) * 127) / 127 - .12) / .88 - .004]; }, i)); await sleep(70 + i % 7 * 5); } await sleep(600);
  const x = await g.evaluate(() => window.__x), fps = x.length / (Date.now() - f0) * 1000, lat = sent.map(([t, v]) => (x.find(y => y[0] > t && y[1] >= v) || [NaN])[0] - t); ok('stick to game axes, every step seen', lat.every(v => v >= 0), `median ${pct([...lat], .5).toFixed(0)} ms, 95% ${pct([...lat], .95).toFixed(0)} ms, game at ${fps.toFixed(0)} fps here; phone says "${await p.textContent('#state')}"`); await p.evaluate(() => { __gp.axes[2] = 0; });
  // fast taps
  await g.evaluate(() => window.__bus.log.length = 0); for (let i = 0; i < 20; i++) { await p.evaluate(() => new Promise(r => { __gp.buttons[3].pressed = true; __gp.buttons[3].value = 1; requestAnimationFrame(() => requestAnimationFrame(() => { __gp.buttons[3].pressed = false; __gp.buttons[3].value = 0; r(); })); })); await sleep(170); }
  await sleep(500); const log = await g.evaluate(() => window.__bus.log.filter(x => x === 'Y' || x === '-Y')); ok('20 quick taps arrive once each', log.length === 40, log.length / 2 + '');
  // drop out while driving, button held
  await p.evaluate(() => { __gp.buttons[7].value = 1; __gp.axes[0] = -.8; __gp.buttons[3].pressed = true; __gp.buttons[3].value = 1; }); await until(g, () => window.__bus.mods.input.axes.throttle > .9); await sleep(1500);
  await g.evaluate(() => { const i = window.__bus.mods.input.axes, r = window.__bus.mods.remote; window.__d = { last: 0, zero: 0, brake: 0 }; const f = () => { const t = performance.now(); if (i.throttle > .5) window.__d.last = r.lastSeen; else if (!window.__d.zero && i.throttle === 0) window.__d.zero = t; if (!window.__d.brake && i.brake > .2) window.__d.brake = t; if (!window.__d.brake) requestAnimationFrame(f); }; f(); });
  const v0 = (await st(g)).v; await p.evaluate(() => { window.__raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; });       // the page freezes, as in a lock without warning
  await until(g, () => window.__d.brake); const d = await g.evaluate(() => window.__d); ok('lets go after about 300 ms', d.zero - d.last > 250 && d.zero - d.last < 450, (d.zero - d.last).toFixed(0) + ' ms; brake on at ' + (d.brake - d.last).toFixed(0) + ' ms');
  await sleep(1500); let s = await st(g); ok('neutral, gentle brake, notice', s.axes.steer === 0 && s.axes.throttle === 0 && s.axes.brake > .1 && s.axes.brake < .4 && s.status === 'reconnecting' && /on/.test(s.note), `brake ${s.axes.brake.toFixed(2)}, speed ${v0.toFixed(1)} to ${s.v.toFixed(1)}`); if (shots && mode === 'direct') await g.screenshot({ path: shots + '/lost.png' });
  ok('the bus slows', await until(g, v => window.__bus.state.bus.v < v - .5, v0, 20000)); ok('horn released', await g.evaluate(() => window.__bus.log.at(-1) === '-Y')); const n0 = await g.evaluate(() => window.__bus.log.length);
  await p.evaluate(() => { window.requestAnimationFrame = window.__raf; const k = () => { window.requestAnimationFrame(k); }; document.getElementById('useTouch').dispatchEvent(new Event('x')); }); const t1 = Date.now(); await p.reload(); await p.evaluate(() => { window.__pad(); __gp.buttons[3].pressed = true; __gp.buttons[3].value = 1; }); await p.tap('#start');
  ok('page reload reconnects', await until(g, () => window.__bus.mods.remote.status === 'connected'), (Date.now() - t1) + ' ms'); await sleep(300); ok('held button is not pressed again', await g.evaluate(n => window.__bus.log.length === n, n0)); await p.evaluate(() => { __gp.buttons[3].pressed = false; __gp.buttons[3].value = 0; });
  // lock and unlock
  const hide = h => p.evaluate(h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); }, h);
  await hide(true); ok('lock: neutral at once', await until(g, () => window.__bus.mods.remote.status === 'reconnecting', null, 1500)); await sleep(2200); const t2 = Date.now(); await hide(false); ok('unlock reconnects', await until(g, () => window.__bus.mods.remote.status === 'connected'), (Date.now() - t2) + ' ms');
  // second phone
  const p2 = await page('pad.html' + hash, mode, { width: 390, height: 844 }, true); await p2.tap('#start'); await p2.evaluate(() => { window.__pad(); __gp.buttons[7].value = 1; }); ok('second phone refused', await until(p2, () => /Another phone/.test(document.getElementById('state').textContent))); await sleep(500); s = await st(g); ok('second phone moves nothing', s.axes.throttle === 0 && s.status === 'connected');
  ok('second phone errors', !p2.errs.length, p2.errs.join()); await p2.context().close();
  // rubbish, sent by a page that knows the code
  const e = await page('pad.html', mode, { width: 390, height: 844 }, true); const before = (await st(g)).dropped;
  await e.evaluate(async ({ hash }) => { const L = await import('/play/remote-link.js').catch(() => null); if (!L) return; const link = L.makeLink('pad', await L.secrets(hash.slice(1)), await L.loadLib(), () => {}); await new Promise(r => setTimeout(r, 2500)); const G = { v: 1, k: 's', n: 'aaaaaaaaaaaa', p: 1, q: 1, a: [0, 0, 0, 0], l: 0, r: 100, h: [[1, 1]], t: 1 };
    for (const m of [null, 5, [], {}, { ...G, v: 9 }, { ...G, n: '<b>' }, { ...G, q: -1 }, { ...G, q: 1e300 }, { ...G, a: [0, 0, 0] }, { ...G, a: [null, 0, 0, 0] }, { ...G, a: ['9', 0, 0, 0] }, { ...G, r: 'NaN' }, { ...G, h: 'x' }, { ...G, h: [[2, 1], [1, 1]] }, { ...G, h: [[1, 1e9]] }, { ...G, z: 'x'.repeat(5000) }]) { link.send(m, { sure: true, relay: true }); await new Promise(r => setTimeout(r, 30)); } }, { hash });
  await sleep(400); s = await st(g); if (arg('--dir')) console.log('skip malformed messages (needs the unbundled files)'); else ok('malformed messages dropped, phone still in charge', s.dropped > before + 10 && s.status === 'connected' && s.axes.throttle === 0, (s.dropped - before) + ' dropped'); await e.context().close();
  const range = await g.evaluate(async () => { const L = await import('/play/remote-link.js'); const r = L.checkPad({ v: 1, k: 's', n: 'aaaaaaaaaaaa', p: 1, q: 1, a: [1e9, -1e9, 0, 0], l: -5, r: 1e9, h: [[1, 1]], t: 1 }); return r.a[0] === 1 && r.a[1] === -1 && r.l === 0 && r.r === 1; }).catch(() => null); if (range !== null) ok('out-of-range values clamped', range);
  if (mode === 'relay') { const code = hash.slice(1), leak = seen.filter(([t, d]) => t.includes(code) || d.includes(code) || d.includes('"v"') || !t.startsWith('riverside-bus-pad/1/')); ok('relay sees only sealed messages under our prefix', seen.length > 50 && !leak.length, seen.length + ' messages, largest ' + Math.max(...seen.map(x => x[1].length)) + ' bytes'); }
  // keyboard takes over after a loss, then a long loss pauses
  await p.evaluate(() => { __gp.buttons[7].value = 1; }); await until(g, () => window.__bus.mods.input.axes.throttle > .9); await hide(true); await sleep(900); await g.keyboard.down('KeyW'); await sleep(700); s = await st(g); ok('keyboard can take over', s.device === 'key' && s.axes.throttle > .3 && s.axes.brake === 0, JSON.stringify(s.axes)); await g.keyboard.up('KeyW');
  await hide(false); await until(g, () => window.__bus.mods.remote.status === 'connected'); await sleep(300); await p.evaluate(() => { __gp.buttons[7].value = 1; }); await until(g, () => window.__bus.mods.input.axes.throttle > .9); await p.context().close(); ok('long loss: bus stops, game pauses', await until(g, () => window.__bus.phase === 'paused', null, 30000), JSON.stringify((await st(g)).phase));
  ok('no page errors', !g.errs.length && !p.errs.length, [...g.errs, ...p.errs].join(' | ')); await g.context().close();
}
console.log(bad ? bad + ' FAILED' : 'all passed'); await b.close(); process.exit(bad ? 1 : 0);

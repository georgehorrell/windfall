import { initAssets } from './core/assets.js';
import * as THREE from 'three';
import { loadBase } from './core/data.js';
import { steadyFetch } from './core/fetch.js';
import { askEarly } from './core/early.js';
import { createLater } from './core/later.js';
import { letGoLater } from './core/letgo.js';
import { Streamer } from './core/stream.js';

const q = new URLSearchParams(location.search), only = q.get('only') && q.get('only').split(','), skip = (q.get('skip') || '').split(',');
/* Order matters: create() runs in this order and so does update(). */
const MODULES = [
  ['input', () => import('./play/input.js')],
  ['light', () => import('./fx/light.js')],
  ['ground', () => import('./world/ground.js')],
  ['net', () => import('./world/net.js')],
  ['buildings', () => import('./world/buildings.js')],
  ['nature', () => import('./world/nature.js')],
  ['furniture', () => import('./world/furniture.js')],
  ['riverside_ferry', () => import('./world/riverside_ferry.js')],
  ['riverside_river', () => import('./world/riverside_river.js')],
  ['bus', () => import('./bus/model.js')],
  ['drive', () => import('./bus/drive.js')],
  ['traffic', () => import('./actors/traffic.js')],
  ['people', () => import('./actors/people.js')],
  ['sound', () => import('./audio/sound.js')],
  ['script', () => import('./play/script.js')],
  ['game', () => import('./play/game.js')],
];
const NEEDED = new Set(['input', 'light', 'ground', 'net', 'buildings', 'bus', 'drive', 'game']);      // without one of these there is no game: say so instead of opening half of it
steadyFetch();
const DEV = q.has('dev') || q.has('shot');
const handlers = {};
const warned = new Set();
const ctx = window.__bus = {
  THREE, q, dev: DEV, mods: {}, missing: [], phase: 'boot', time: 0, quality: { tier: 1, scale: 1 },
  on(t, f) { (handlers[t] ||= []).push(f); return () => handlers[t].splice(handlers[t].indexOf(f), 1); },
  emit(t, d) { for (const f of handlers[t] || []) try { f(d); } catch (e) { ctx.warn(t, e); } },
  warn(w, e) { const k = w + (e && e.message); if (warned.has(k)) return; warned.add(k); console.error('[' + w + ']', e && e.stack || e); },
  worker: (path) => new Worker(path, { type: 'module' }),          // path relative to index.html, e.g. 'world/buildings.worker.js'
  state: {
    bus: { x: 0, y: 0, z: 0, h: 0, pitch: 0, roll: 0, v: 0, a: 0, steer: 0, throttle: 0, brake: 0, handbrake: true, gear: 'D', doors: 0, kneel: 0, ind: 0, horn: false, wipers: 0, headlights: true, s: 0, off: 0, limit: 20, cam: 'cab' },
    env: { hour: 15, weather: 'clear', wet: 0, rain: 0, night: 0, sunDir: new THREE.Vector3(.5, .4, .5), sunColor: new THREE.Color(1, 1, 1), fog: .0012 },
    shift: null,                                                   // {route, from, to, next, ...} owned by play/game.js
  },
};
createLater(ctx);
async function boot() {
  const canvas = document.getElementById('gl');
  const renderer = ctx.renderer = new THREE.WebGLRenderer({ canvas, antialias: q.get('tier') === '0' || q.has('nopost'), powerPreference: 'high-performance', preserveDrawingBuffer: q.has('shot') });
  renderer.debug.checkShaderErrors = q.has('shot') || q.has('debug');   // asking for the log makes the browser finish every shader on the spot
  initAssets(renderer); renderer.setPixelRatio(q.has('shot') ? 1 : Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight, false);
  ctx.scene = new THREE.Scene(); ctx.camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, .08, 2500); ctx.scene.add(ctx.camera);
  addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight, false); ctx.camera.aspect = innerWidth / innerHeight; ctx.camera.updateProjectionMatrix(); ctx.emit('resize'); });
  ctx.stream = new Streamer(ctx);
  const code = Promise.all(MODULES.map(async ([n, f]) => {                 // first, because the loading screen is in one of them
    if (only && !only.includes(n) || skip.includes(n)) return null;
    try { return [n, await f()]; } catch (e) { ctx.warn('import ' + n, e); return null; }
  })), game = await import('./play/game.js').catch(() => {});
  ctx.data = await loadBase(p => ctx.emit('load', { what: 'map', p }));
  if (!only) askEarly(ctx);
  const order = [];
  /* the streets around the title screen come in while the modules after them are still being made: half of that time is spent waiting for files. Parked cars wait for the bus: they keep clear of it */
  let soon; const at = !only && !q.has('shot') && game?.opening?.(ctx); if (at) { const [r, s] = at, p = r.drive.at(s), h = r.drive.smoothHeading(s); soon = setInterval(() => ctx.stream.update(p.x, p.y, h, m => m.name !== 'traffic'), 30); }
  const got = await code;
  for (const g of got) if (g) {
    try { const m = await g[1].create(ctx); ctx.mods[g[0]] = m; order.push([g[0], m]); if (m.loadCell) { m.name ||= g[0]; ctx.stream.add(m); } } catch (e) { ctx.warn('create ' + g[0], e); if (NEEDED.has(g[0]) && !DEV && !only) throw e; ctx.missing.push(g[0]); }
    ctx.emit('load', { what: g[0], p: order.length / got.length });
  }
  if (!ctx.mods.light) { ctx.scene.background = new THREE.Color(0x9fb4c4); ctx.scene.add(new THREE.HemisphereLight(0xcfdcec, 0x55504a, 2)); const s = new THREE.DirectionalLight(0xffe9c8, 3); s.position.set(1, .7, .6); ctx.scene.add(s); }
  if (!ctx.mods.drive) placeCamera();

  const frame = ctx.step = (dt) => {
    ctx.time += dt; ctx.dt = dt;
    const b = ctx.state.bus;
    for (const [n, m] of order) if (m.update) try { m.update(dt, ctx.time); } catch (e) { ctx.warn('update ' + n, e); }
    ctx.emit('later:frame');
    if (ctx.phase !== 'boot') ctx.stream.update(b.x, b.y, b.h);
    if (ctx.hold) return;                                                 // behind the loading screen there is nothing to see: leave the processor to the loading
    const L = ctx.mods.light; if (L && L.render) L.render(dt); else renderer.render(ctx.scene, ctx.camera);
  };
  clearInterval(soon); letGoLater(ctx, () => { const l = []; ctx.scene.traverse(o => { if (/^(people|cars|cars-glass|cars-shadow)$/.test(o.name)) l.push(o); }); return l; });
  ctx.phase = 'title'; ctx.emit('ready');
  if (q.has('shot')) { await shotSetup(); return; }
  let last = performance.now();
  renderer.setAnimationLoop(now => { if (ctx.quality.control?.skip(now)) return; const dt = Math.min(.05, Math.max(.001, (now - last) / 1000)); last = now; frame(dt); });
}
/* ?shot&route=R68-in&s=5150&cam=chase&hour=15&weather=drizzle : a still scene with no menus, stepped by hand with __bus.step(dt). s is along the drive line. */
async function shotSetup() {
  const r = ctx.data.routes[q.get('route') || 'R68-in'], s = +(q.get('s') || r.stops[Math.min(+(q.get('from') || 19), r.stops.length - 1)].s - 40), b = ctx.state.bus;
  if (q.has('hour')) ctx.state.env.hour = +q.get('hour'); if (q.has('weather')) ctx.state.env.weather = q.get('weather'); if (q.has('cam')) b.cam = q.get('cam');
  if (ctx.mods.game && ctx.mods.game.startShift) await ctx.mods.game.startShift({ route: r.id, from: +(q.get('from') || 19), to: +(q.get('to') || 26), s, instant: true });
  else placeBus(r, s);
  ctx.phase = 'drive';
  await ctx.stream.settle(b.x, b.y, b.h, () => {}, q.has('nearonly'));
  if (!ctx.mods.drive || q.has('eye')) placeCamera();
  ctx.step(1 / 60); ctx.step(1 / 60); if (!ctx.mods.drive || q.has('eye')) { placeCamera(); ctx.step(1 / 60); }
  document.title = 'SHOT READY';
}
const placeBus = ctx.placeBus = (r, s) => {
  const p = r.drive.at(s), b = ctx.state.bus; b.x = p.x; b.y = p.y; b.h = r.drive.smoothHeading(s); b.z = ctx.data.height(p.x, p.y); b.s = s; b.off = 0; b.v = 0;
  ctx.emit('bus:placed', { route: r.id, s });
};
/* ?eye=forward,left,up,yawDeg,pitchDeg relative to the bus */
function placeCamera() {
  const e = (q.get('eye') || '-14,3,5,0,-8').split(',').map(Number), b = ctx.state.bus, c = Math.cos(b.h), s = Math.sin(b.h);
  const x = b.x + c * e[0] - s * e[1], y = b.y + s * e[0] + c * e[1], yaw = b.h + (e[3] || 0) * Math.PI / 180, p = (e[4] || 0) * Math.PI / 180;
  ctx.camera.position.set(x, b.z + e[2], -y);
  ctx.camera.lookAt(x + Math.cos(yaw) * Math.cos(p), b.z + e[2] + Math.sin(p), -(y + Math.sin(yaw) * Math.cos(p)));
}
ctx.placeCamera = placeCamera;
boot().catch(e => { ctx.warn('boot', e); ctx.emit('fatal', e); });

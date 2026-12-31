/* The modules are made one after another and each waits for its own files. Asking for the large ones ahead, in the order they will be needed and a few at a time, lets the line work while the processor does: seconds off the start on a phone.
   Same address and options as in the module that uses it, which then gets this very copy. With ?dev a file nobody collected is named in the console. */
import { gltf, tex, unasked } from './assets.js';
import { SUMMER } from '../world/season.js';
import { early as gz, uncollected } from './data.js';
export function askEarly(ctx, atOnce = 5) {
  const SX = SUMMER ? '_summer.webp' : '.webp', N = 'assets/nature/', B = 'assets/bus/', P = 'assets/people/', no = { srgb: false }, one = { repeat: false }, both = { ...no, ...one }, pics = [];
  const T = (u, o) => () => tex(u, o, true), Z = u => () => gz(u), M = n => () => gltf(`${B}bus_${n}.glb`, true), I = n => () => new Promise(ok => { const i = new Image(); i.onload = i.onerror = ok; i.src = `assets/buildings/${n}.webp`; pics.push(i); });
  const todo = [T('assets/ground/noise.png', no), T('assets/ground/alb.webp', { srgb: true, ...one }), T('assets/ground/nrm.webp', both), T('assets/ground/iron.webp', { ...one, aniso: 4 }), I('albedo'), I('nrm'), I('signs'), I('display'),
    Z(N + 'trees.bin.gz'), T(N + 'cards' + SX, one), T(N + 'bark.webp'), T(N + 'bark_n.webp', no), T(N + 'far' + SX, { ...one, aniso: 1 }), T(N + 'far_n' + SX, { ...both, aniso: 1 }), T(N + 'garden.webp', { aniso: 6 }), Z('assets/furniture/works.json.gz'), T('assets/riverside_ferry/sheet.webp', { ...one, aniso: 6 }), Z('assets/riverside_river.json.gz'),
    M('ext'), M('mov'), M('int'), M('cab'), T(B + 'paint.webp', { ...both, aniso: 8 }), T(B + 'decals.webp', { ...one, aniso: 8 }), T(B + 'cloth.webp', { aniso: 4 }), T(B + 'cabgrain.webp', { ...no, aniso: 4 }), T(B + 'cabdecal.webp', { ...one, aniso: 8 }),
    Z('assets/cars/cars.bin.gz'), T('assets/cars/plates.webp', { ...one, aniso: 8 }), Z(P + 'people.bin.gz'), T(P + 'atlas.webp', one), T(P + 'normal.webp', both), Z(P + 'hands.bin.gz'), T(P + 'hands_c.webp', { ...one, aniso: 8 }), T(P + 'hands_n.webp', { ...both, aniso: 4 }), Z(P + 'paths.json.gz')];
  const next = async () => { for (let f; f = todo.shift();) try { await f(); } catch { /* the module that needs it reports the failure */ } }; for (let i = 0; i < atOnce; i++) next();
  ctx.on('loaded', () => { pics.length = 0; const left = [...unasked, ...uncollected()]; if (left.length && ctx.dev) ctx.warn('early', new Error('asked for early but never used: ' + left.join(', '))); });
}

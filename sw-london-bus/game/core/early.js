/* The modules are made one after another and each waits for its own files. Asking for the large ones up front lets the line work while the processor does, which takes seconds off the start on a phone.
   Same address and options as in the module that uses it, which then gets this very copy. With ?dev, ctx.mods is checked afterwards: a file nobody collected is named in the console. */
import { gltf, tex, unasked } from './assets.js';
import { early as gz, uncollected } from './data.js';
const quiet = p => p && p.catch && p.catch(() => {});                 // the module that needs it reports the failure
export function askEarly(ctx) {
  const pics = ['albedo', 'nrm', 'signs', 'display'].map(n => { const i = new Image(); i.src = `assets/buildings/${n}.webp`; return i; });
  gz('assets/nature/trees.bin.gz'); gz('assets/cars/cars.bin.gz'); gz('assets/people/people.bin.gz'); gz('assets/people/hands.bin.gz'); gz('assets/people/paths.json.gz'); gz('assets/furniture/works.json.gz'); gz('assets/riverside_river.json.gz');
  const N = 'assets/nature/', B = 'assets/bus/', P = 'assets/people/', no = { srgb: false }, one = { repeat: false };
  for (const [u, o] of [['assets/ground/noise.png', no], ['assets/ground/alb.webp', { srgb: true, ...one }], ['assets/ground/nrm.webp', { ...no, ...one }], ['assets/ground/iron.webp', { ...one, aniso: 4 }],
    [N + 'cards.webp', one], [N + 'bark.webp'], [N + 'bark_n.webp', no], [N + 'far.webp', { ...one, aniso: 1 }], [N + 'far_n.webp', { ...no, ...one, aniso: 1 }], [N + 'garden.webp', { aniso: 6 }], ['assets/riverside_ferry/sheet.webp', { ...one, aniso: 6 }],
    [B + 'paint.webp', { ...no, ...one, aniso: 8 }], [B + 'decals.webp', { ...one, aniso: 8 }], [B + 'cloth.webp', { aniso: 4 }], [B + 'cabgrain.webp', { ...no, aniso: 4 }], [B + 'cabdecal.webp', { ...one, aniso: 8 }], ['assets/cars/plates.webp', { ...one, aniso: 8 }],
    [P + 'atlas.webp', one], [P + 'normal.webp', { ...no, ...one }], [P + 'hands_c.webp', { ...one, aniso: 8 }], [P + 'hands_n.webp', { ...no, ...one, aniso: 4 }]]) quiet(tex(u, o, true));
  for (const n of ['ext', 'mov', 'int', 'cab']) quiet(gltf(`${B}bus_${n}.glb`, true));
  ctx.on('loaded', () => { pics.length = 0; const left = [...unasked, ...uncollected()]; if (left.length && ctx.dev) ctx.warn('early', new Error('asked for early but never used: ' + left.join(', '))); });
}

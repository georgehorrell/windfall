/* Run by tools/build.mjs on the built copy: moves what can wait out of the files needed before driving, and packs the rest tighter. The files in game/ stay whole, and the game reads either kind.
   people.bin.gz, cars.bin.gz, trees.bin.gz: the closest shapes go to *_near.bin.gz, fetched while driving. terrain.i16.gz: differences to both neighbours. Bus models, sky table and sound packs: gzip (GitHub does not compress these kinds).
   node tools/split_packs.mjs [dir] */
import fs from 'fs'; import path from 'path'; import zlib from 'zlib'; import { fileURLToPath } from 'url'; import * as THREE from 'three';
const D = path.resolve(process.argv[2] || 'dist'), G = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../game'), P = f => path.join(D, f), zip = b => zlib.gzipSync(b, { level: 9 }), size = f => fs.statSync(P(f)).size, say = [];
/* in reach of a player in the first minute; everyone else has the middle shape until people_near arrives, and nobody new is picked from them before that */
const FIRST = new Set(['driver', 'puffer_m', 'suit_m', 'hoodie_m', 'parka_m', 'old_m', 'puffer_w', 'coat_w', 'office_w', 'hoodie_w', 'old_w', 'pupil_b', 'pupil_g']);
function split(f, work) {
  const was = size(f), raw = zlib.gunzipSync(fs.readFileSync(P(f))), n = raw.readUInt32LE(0), H = JSON.parse(raw.subarray(4, 4 + n)), out = [[], []], at = [0, 0]; if (H.split) return;
  const add = (b, k) => { const pad = -at[k] & 3; if (pad) { out[k].push(Buffer.alloc(pad)); at[k] += pad; } const r = at[k]; out[k].push(b); at[k] += b.length; return r; }, move = (o, len, k) => add(raw.subarray(4 + n + o, 4 + n + o + len), k);
  work(H, move, add, raw.subarray(4 + n)); H.split = 1; let h = Buffer.from(JSON.stringify(H)); h = Buffer.concat([h, Buffer.alloc(-h.length & 3, 32)]); const l = Buffer.alloc(4); l.writeUInt32LE(h.length);
  const near = f.replace('.bin', '_near.bin'); fs.writeFileSync(P(f), zip(Buffer.concat([l, h, ...out[0]]))); fs.writeFileSync(P(near), zip(Buffer.concat(out[1]))); say.push(`${path.basename(f)} ${was / 1e3 | 0} -> ${size(f) / 1e3 | 0} + ${size(near) / 1e3 | 0} later`);
}
/* where finger and thumb end and how high the sole is come from the closest shape: work them out now, with the game's own code */
globalThis.fetch = async u => { const f = path.join(G, u); return fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response(null, { status: 404 }); }; globalThis.self = globalThis; THREE.TextureLoader.prototype.loadAsync = async () => new THREE.Texture();
const { Rig, lists } = await import('../game/actors/people_rig.js'), { loadModels } = await import('../game/actors/cars.js'), rig = await new Rig({ scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), mods: {}, state: { bus: {} } }).load(), cars = await loadModels();
/* a figure's lists, packed tighter: read back by lists() in actors/people_rig.js */
function tight(B, l) {
  const L = lists(B, 0, l), zz = (a, w, two, k) => { const m = a.length / w, o = Buffer.alloc(a.length * (two ? 2 : 1)); let q = 0; for (let j = 0; j < w; j++) { let v = 0; for (let i = 0; i < m; i++, q++) { const x = j < 3 ? a[i * w + j] / k : a[i * w + j], d = two ? x - v << 16 >> 16 : x - v << 24 >> 24, z = (d << 1 ^ d >> 31) & (two ? 65535 : 255); if (x !== Math.round(x)) throw new Error('not in whole steps'); v = x; o[q] = z & 255; if (two) o[a.length + q] = z >> 8; } } return o; };
  const ix = Buffer.alloc(l.ni * 2); let h = 0; L.ix.forEach((x, i) => { const c = h - x; if (c < 0) throw new Error('vertices out of order'); if (!c) h++; ix[i] = c & 255; ix[l.ni + i] = c >> 8; });
  const R = { p: zz(L.p, 3, true, 5), n: zz(L.n, 4, false, 6), ao: Buffer.from(B.subarray(l.ao, l.ao + l.nv)), uv: zz(L.uv, 2, true, 1), si: Buffer.from(L.si), sw: Buffer.from(L.sw), ix }, back = {}, all = Buffer.concat(Object.values(R)); let at = 0; for (const k in R) { back[k] = at; at += R[k].length; }
  const T = lists(all, 0, { ...back, nv: l.nv, ni: l.ni, z: 1 }); for (const k in T) for (let i = 0; i < T[k].length; i++) if (T[k][i] !== L[k][i]) throw new Error('people ' + k + ' does not come back the same'); return R;
}
split('assets/people/people.bin.gz', (H, move, add, raw) => {
  for (const v of H.variants) { const e = rig.variants[v.name]; v.lod.forEach((l, k) => { const late = !k && !FIRST.has(v.name) && !v.prop; if (late) { l.later = 1; v.sole = e.sole; if (e.limb) v.tips = e.limb[0].map(o => ({ tip: o.tip, tl: o.tl, thumb: o.thumb.toArray() })); }
    const s = Object.fromEntries(Object.entries(tight(raw, l)).map(([key, b]) => [key, add(b, late ? 1 : 0)])); Object.assign(l, s, { z: 1 }); }); }
  for (const c of H.clips) { c.q = move(c.q, c.n * 28 * 8, 0); c.r = move(c.r, c.n * 6, 0); }
});
if (/l\.later/.test(fs.readFileSync(path.join(G, 'actors/cars.js'), 'utf8'))) split('assets/cars/cars.bin.gz', (H, move) => H.models.forEach((m, i) => { if (cars[i].lamps) m.lamps = cars[i].lamps; m.lods.forEach((l, k) => { if (!k) l.later = 1; for (const e of [l.body, l.glass]) if (e) e.o = e.o.map((o, j) => move(o, j === 5 ? e.i * 2 : e.n * (j ? 4 : 8), !k && e === l.body ? 1 : 0)); }); }));
split('assets/nature/trees.bin.gz', (H, move) => H.species.forEach(s => s.lods.forEach((l, k) => { if (!k) l.later = 1; for (const [key, len] of [['p', l.nv * 6], ['n', l.nv * 6], ['u', l.nv * 4], ['a', l.nv * 8], ['i', l.ni * 2]]) l[key] = move(l[key], len, k ? 0 : 1); })));
{ const j = JSON.parse(fs.readFileSync(P('data/terrain.json'))), f = 'data/terrain.i16.gz'; if (!j.packed) { const was = size(f), b = zlib.gunzipSync(fs.readFileSync(P(f))), H = new Int16Array(b.buffer, b.byteOffset, b.length / 2), W = j.width, n = H.length, o = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) { const l = i % W, u = i >= W, d = H[i] - (l ? H[i - 1] : 0) - (u ? H[i - W] : 0) + (l && u ? H[i - W - 1] : 0) << 16 >> 16, z = (d << 1 ^ d >> 31) & 65535; o[i] = z & 255; o[n + i] = z >> 8; } fs.writeFileSync(P(f), zip(o)); j.packed = 1; fs.writeFileSync(P('data/terrain.json'), JSON.stringify(j)); say.push(`terrain ${was / 1e3 | 0} -> ${size(f) / 1e3 | 0}`); } }
{ let a = 0, c = 0; const walk = d => fs.readdirSync(P(d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]); for (const f of walk('assets')) if (/\.(glb|pack)$|\/atm\.bin$/.test(f)) { const b = fs.readFileSync(P(f)); if (b[0] === 0x1f && b[1] === 0x8b) continue; const z = zip(b); if (z.length < b.length * .97) { a += b.length; c += z.length; fs.writeFileSync(P(f), z); } } say.push(`bus models, sounds, sky ${a / 1e3 | 0} -> ${c / 1e3 | 0}`); }
console.log('kB: ' + say.join('; ')); process.exit(0);

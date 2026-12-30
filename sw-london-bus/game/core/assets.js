// Proposed replacement for core/assets.js. Same API. Uses <image>.ktx2 when the build made one (assets/ktx2.json, see tools/light_textures.mjs); in development nothing changes.
// The integrator must also call `initAssets(renderer)` once in main.js right after the renderer exists (one line: `initAssets(renderer);`), before any module is created.
import * as THREE from 'three';
import { gz } from './data.js';
import { letGoPicture } from './letgo.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
const cache = new Map(), G = new GLTFLoader(); G.setMeshoptDecoder(MeshoptDecoder);
const T = new THREE.TextureLoader(); let K = null, list = Promise.resolve(null);
export function initAssets(renderer) {
  list = fetch('assets/ktx2.json').then(r => r.ok ? r.json() : null).then(a => {
    if (!a || !a.length) return null; K = new KTX2Loader().setTranscoderPath('vendor/basis/').setWorkerLimit(2).detectSupport(renderer); G.setKTX2Loader(K); return new Set(a);
  }).catch(() => null);
}
export const pending = { total: 0, done: 0 };
const keep = (k, f) => { if (!cache.has(k)) { pending.total++; const p = f(); cache.set(k, p); p.then(() => pending.done++, () => { pending.done++; cache.delete(k); }); } return cache.get(k); };
export const unasked = new Set();                                    // files core/early.js asked for that no module has collected yet
const mark = (k, first) => first ? cache.has(k) || unasked.add(k) : unasked.delete(k);
export const gltf = (url, first) => (mark(url, first), keep(url, async () => { await list; return G.parseAsync(await gz(url), url.slice(0, url.lastIndexOf('/') + 1)); }));
/* opts: srgb (colour maps true, data maps false), repeat, aniso, flipY (default false: author UVs with v = 0 at the image top, as glTF does), raw (true: never a compressed texture, for code that reads the image) */
export function tex(url, { srgb = true, repeat = true, aniso = 4, flipY = false, raw = false } = {}, first) {
  mark(url + srgb + repeat + flipY + raw, first); return keep(url + srgb + repeat + flipY + raw, async () => {
    const have = !flipY && !raw && await list; let t = null;
    if (have && have.has(url.replace(/^\.?\//, ''))) { try { t = await K.loadAsync(url + '.ktx2'); letGoPicture(t); } catch (e) { console.warn('ktx2', url, e.message || e); } }
    if (!t) { t = await T.loadAsync(url); t.flipY = flipY; }
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.needsUpdate = true; return t;
  });
}

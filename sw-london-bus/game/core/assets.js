// Shared loading. Always go through this so textures can be swapped for GPU-compressed ones at build time and nothing loads twice.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
const cache = new Map(), G = new GLTFLoader(); G.setMeshoptDecoder(MeshoptDecoder);
const T = new THREE.TextureLoader();
export const pending = { total: 0, done: 0 };
const keep = (k, f) => { if (!cache.has(k)) { pending.total++; const p = f(); cache.set(k, p); p.then(() => pending.done++, () => { pending.done++; cache.delete(k); }); } return cache.get(k); };
export const gltf = url => keep(url, () => G.loadAsync(url));
/* opts: srgb (colour maps true, data maps false), repeat, aniso, flipY (default false: author UVs with v = 0 at the image top, as glTF does) */
export function tex(url, { srgb = true, repeat = true, aniso = 4, flipY = false } = {}) {
  return keep(url + srgb + repeat + flipY, async () => {
    const t = await T.loadAsync(url); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.flipY = flipY;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.needsUpdate = true; return t;
  });
}

/* Every surface you stand or drive on. Geometry, a kind raster and a field texture are baked per 250 m cell by tools/ground_bake.py;
   heights are added at load time (ground_cell.js, in a worker) from the same grid as ctx.data.height, so the ground can never disagree with anyone else. */
import * as THREE from 'three';
import { free, letGoOf } from '../core/letgo.js';
import { gz, terrain } from '../core/data.js';
import { tex } from '../core/assets.js';
import { CELL, cellKey, toCell } from '../core/geo.js';
import { decode, build } from './ground_cell.js';
import { createBridges } from './ground_bridges.js';
import { createStreet } from './ground_street.js';
import { shadeGround, shadeDecals, shadeWater } from './ground_shade.js';

const KIND = ['road', 'road', 'foot', 'foot', 'foot', 'foot', 'garden', 'garden', 'grass', 'grass', 'garden', 'garden', 'garden'];   // raster value -> contract kind
const LIFT = [0, 0, .12, .12, .12, .12, .12, .12, .12, .12, .12, .12, .12];

export async function create(ctx) {
  const height = ctx.data.height, cells = new Map(), have = new Set(await fetch('data/ground/index.json').then(r => r.json()).catch(() => []));
  const noise = await tex('assets/ground/noise.png', { srgb: false }), arr = async (u, srgb) => {
    const im = (await tex(u, { srgb, repeat: false })).image, cv = document.createElement('canvas'); cv.width = 512; cv.height = im.height; const n = im.height / 512;
    const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); const t = new THREE.DataArrayTexture(new Uint8Array(g.getImageData(0, 0, 512, im.height).data.buffer), 512, 512, n);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(ctx.quality.tier ? 8 : 4, ctx.renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true;
    t.onUpdate = () => { t.source.data = { width: 512, height: 512, depth: n, data: null }; t.image.data = null; }; return t;
  };
  const [alb, nrm] = await Promise.all([arr('assets/ground/alb.webp', true), arr('assets/ground/nrm.webp', false)]);
  const U = { uAlb: { value: alb }, uNrm: { value: nrm }, uNoise: { value: noise }, uWet: { value: 0 }, uRain: { value: 0 }, uTime: { value: 0 }, uNight: { value: 0 } };
  const blank = new THREE.DataTexture(new Uint8Array([60, 128, 40, 255]), 1, 1); blank.needsUpdate = true;
  const far = shadeGround(new THREE.MeshStandardMaterial(), U, blank), spare = [], waterMat = shadeWater(new THREE.MeshStandardMaterial(), U);
  const decalMat = await shadeDecals(ctx, U).catch(e => (ctx.warn('ground decals', e), null));

  const bridges = createBridges(ctx, far), street = createStreet(ctx, U, await fetch('data/ground/refuges.json').then(r => r.json()).catch(() => []));
  // ---- cell data
  let worker = null, wid = 0; const jobs = new Map();
  async function startWorker() {
    const tj = await (await fetch('data/terrain.json')).json(), H = (await terrain(tj)).slice(), w = ctx.worker('world/ground.worker.js');
    w.onmessage = e => { const j = jobs.get(e.data.id); jobs.delete(e.data.id); if (j) e.data.o ? j[0](e.data.o) : j[1](new Error(e.data.err)); };
    w.onerror = e => { ctx.warn('ground worker', e.message || e); worker = null; for (const j of jobs.values()) j[1](new Error('worker')); jobs.clear(); };
    w.postMessage({ grid: { H, W: tj.width, HH: tj.height, x0: tj.x0, y1: tj.y1, st: tj.step, scale: tj.scale } }, [H.buffer]); worker = w;
  }
  const starting = startWorker().catch(e => ctx.warn('ground worker', e));
  async function make(cx, cy) {
    const url = 'data/ground/' + cellKey(cx, cy) + '.bin.gz'; await starting;
    if (worker) try { return await new Promise((a, b) => { jobs.set(++wid, [a, b]); worker.postMessage({ id: wid, url: new URL(url, location.href).href, cx, cy }); }); } catch (e) { if (e.message !== 'worker') throw e; }
    return build(decode(await gz(url)), cx, cy, height);
  }
  function get(cx, cy) {
    const k = cellKey(cx, cy); let c = cells.get(k);
    const ask = () => { c.bad = false; c.p = (have.has(k) ? make(cx, cy).catch(e => (c.bad = true, ctx.warn('ground cell ' + k, e), null)) : Promise.resolve(null)).then(d => (c.data = d, c)); };
    if (!c) { c = { cx, cy, live: 0, data: null, geo: null }; ask(); cells.set(k, c); trim(); } else if (c.bad) ask();      // bad: a flat sheet stands in until it can be fetched
    return c.p;
  }
  function trim() { if (cells.size < 70) return; const b = ctx.state.bus; for (const [k, c] of cells) if (!c.live && Math.hypot((c.cx + .5) * CELL - b.x, (c.cy + .5) * CELL - b.y) > 1100) { cells.delete(k); if (last === c) last = null; } }

  // ---- geometry: one set per cell, shared by both levels of detail and freed when the cell goes
  function geom(p, extra) {
    const g = new THREE.BufferGeometry(), A = (n, a, s, norm) => { const t = new THREE.BufferAttribute(a, s, norm); g.setAttribute(n, t); return t; }; g.userData.shared = true;
    A('position', p.P, 3); A('normal', p.N, 4, true); if (extra) A(extra, p.K, 4); g.setIndex(new THREE.BufferAttribute(p.I, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return letGoOf(g, 'position', 'index');
  }
  /* the four quarters of a cell and the cell as a whole, all on the same buffers; pick() shows what the distance asks for */
  const shown = new Set(), NEAR = 62, WHOLE = 125, part = (g, [a, n], b) => { const q = new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(g.index); q.setDrawRange(a, n); q.boundingSphere = new THREE.Sphere(new THREE.Vector3(b[0], b[1], b[2]), b[3]); q.userData.shared = true; return q; };
  function split(d) {
    const g = geom(d, 'gk'), s = g.boundingSphere, all = [s.center.x, s.center.y, s.center.z, s.radius], o = { all: g, far: part(g, d.parts.far, all), full: d.parts.full.map((r, i) => part(g, r, d.ball[i])), mid: d.parts.mid.map((r, i) => part(g, r, d.ball[i])) };
    o.dispose = () => { for (const q of [g, o.far, ...o.full, ...o.mid]) q.dispose(); }; return o;
  }
  function pick(e) {
    const b = ctx.state.bus, x = b.x - e.X0, y = b.y - e.Y0, H = CELL / 2, gap = (v, a, c) => v < a ? a - v : v > c ? v - c : 0, k = e.far.visible ? 8 : 0, whole = Math.hypot(gap(x, -H, H), gap(y, -H, H)) > WHOLE - k; e.far.visible = whole;
    for (let i = 0; i < 4; i++) {
      const m = e.q[i]; m.visible = !whole; if (whole) continue;
      const u = i & 1 ? 0 : -H, v = i & 2 ? -H : 0, near = Math.hypot(gap(x, u, u + H), gap(y, v, v + H)) < NEAR + (m.geometry === e.g.full[i] ? 6 : 0), g = near ? e.g.full[i] : e.g.mid[i]; if (m.geometry !== g) m.geometry = g;
    }
  }
  function sheet(c) {                                              // no data here: rough grass that follows the terrain
    const X0 = (c.cx + .5) * CELL, Y0 = (c.cy + .5) * CELL, z0 = height(X0, Y0), g = new THREE.PlaneGeometry(CELL, CELL, 12, 12).rotateX(-Math.PI / 2), p = g.attributes.position, K = new Uint8Array(4 * p.count).fill(0);
    for (let i = 0; i < p.count; i++) { p.setY(i, height(X0 + p.getX(i), Y0 - p.getZ(i)) + .12 - z0); K[4 * i] = 9; K[4 * i + 2] = 128; }
    g.setAttribute('gk', new THREE.BufferAttribute(K, 4)); g.computeVertexNormals(); return { g, z0, X0, Y0 };
  }
  async function field(c) {
    if (c.field) return c.field;
    const bm = await createImageBitmap(new Blob([c.data.web], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const t = new THREE.Texture(bm); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 2; t.needsUpdate = true; t.onUpdate = () => { bm.close(); t.onUpdate = null; }; return c.field = t;
  }
  async function loadCell(cx, cy, lod) {
    const c = await get(cx, cy), X0 = (cx + .5) * CELL, Y0 = (cy + .5) * CELL, grp = new THREE.Group(), add = (g, m, n) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.name = n; grp.add(o); return o; }; let z0;
    c.live++;
    if (c.data) {
      const d = c.data; z0 = d.z0; const t = await field(c);
      if (!c.geo) { c.geo = { ground: split(d.ground), decal: d.decal && decalMat && geom(d.decal, 'dk'), water: d.water && geom(d.water) }; d.ground = d.decal = d.water = d.web = null; }
      if (!c.mat) { c.mat = spare.pop() || shadeGround(new THREE.MeshStandardMaterial(), U, t); c.mat.userData.field.value = t; }
      { const e = { X0, Y0, g: c.geo.ground, far: add(c.geo.ground.far, c.mat, 'ground'), q: c.geo.ground.full.map(g => add(g, c.mat, 'ground')) }; pick(e); shown.add(grp.userData.ground = e); } if (c.geo.water) add(c.geo.water, waterMat, 'water'); if (!lod && c.geo.decal) add(c.geo.decal, decalMat, 'paint').renderOrder = 1;
    } else { grp.userData.again = c.bad; const r = sheet(c); z0 = r.z0; add(r.g, far, 'ground'); }
    for (const b of (await bridges.build(cx, cy, lod)).concat(lod ? [] : street.build(cx, cy) || [])) { b.position.y = -z0; b.updateMatrix(); grp.add(b); }
    grp.position.set(X0, z0, -Y0); grp.updateMatrixWorld(true); grp.matrixAutoUpdate = false; for (const m of grp.children) m.matrixAutoUpdate = false;
    return grp;
  }
  function unloadCell(cx, cy, obj) {
    if (obj) shown.delete(obj.userData.ground);
    const k = cellKey(cx, cy), c = cells.get(k); if (!c || --c.live > 0) return;
    if (c.geo) { for (const q in c.geo) if (c.geo[q]) { const g = c.geo[q].all || c.geo[q]; c.geo[q].dispose(); free(g.attributes.position.array, g.index.array); } if (c.data) free(c.data.ras); spare.push(c.mat); if (c.field) c.field.dispose(); cells.delete(k); if (last === c) last = null; }
  }

  // ---- queries
  let last = null;
  const cellAt = (x, y) => { const cx = toCell(x), cy = toCell(y); if (last && last.cx === cx && last.cy === cy) return last;      // whoever takes a cell out of the list clears this too; no key is built per query
    const c = cells.get(cellKey(cx, cy)); return last = c || null; };
  function raw(x, y) { const c = cellAt(x, y); if (!c || !c.data) return -1; return c.data.ras[((y - c.cy * CELL) * 2 | 0) * 500 + ((x - c.cx * CELL) * 2 | 0)]; }
  function surface(x, y, out = {}) {
    const k = raw(x, y);
    if (k === 20) { out.kind = 'water'; out.z = last.data.level[0]; }
    else { out.kind = k < 0 ? 'grass' : KIND[k]; out.z = height(x, y) + (k < 0 ? .12 : LIFT[k]); }
    out.raw = k; return out;
  }
  return {
    name: 'ground', order: 0, loadCell, unloadCell, surface, ready: (x, y) => !!(cellAt(x, y) || {}).data, uniforms: U,
    update(dt, t) { for (const e of shown) pick(e); const e = ctx.state.env; U.uWet.value = e.wet; U.uRain.value = e.rain; U.uTime.value = t; U.uNight.value = e.night; },
  };
}

import { CELL, cellKey, toCell, hyp } from './geo.js';
/* Keeps 250 m cells around the focus loaded. A provider is { name, order, async loadCell(cx, cy, lod) -> Object3D|null, unloadCell?(cx, cy, obj) }.
   lod 0 = near (full detail), 1 = far. loadCell is called again when the lod changes; the old object stays until the new one is ready.
   A cell that could not be fetched (loadCell throws, or its object says userData.again) is asked for again after 5 s, then 10, 20, at most 40: a bus does drive through places without a signal. */
export class Streamer {
  constructor(ctx) { this.ctx = ctx; this.providers = []; this.cells = new Map(); this.near = 1; this.far = 2; this.busy = 0; this.maxBusy = 3; this.version = 0; this.stale = true; this.last = [1e9, 0, 0]; this.calls = 0; }
  add(p) { if (p) { this.providers.push(p); this.stale = true; } }
  want(x, y, h) {
    const cx = toCell(x), cy = toCell(y), out = [], ax = x + Math.cos(h) * 120, ay = y + Math.sin(h) * 120, F = this.far;
    for (let i = -F - 1; i <= F + 1; i++) for (let j = -F - 1; j <= F + 1; j++) {
      const X = (cx + i + .5) * CELL, Y = (cy + j + .5) * CELL, d = hyp(X - ax, Y - ay);
      if (d > (F + .45) * CELL) continue;
      out.push({ cx: cx + i, cy: cy + j, d, lod: d < (this.near + .1) * CELL ? 0 : 1 });
    }
    return out.sort((a, b) => a.d - b.d);
  }
  /* near: for while the game is still starting. Only the cells close by, only the providers it says yes to, and more at once */
  update(x, y, h, near = null) {
    /* nothing new to decide until the bus has moved a little or a cell has come in */
    const L = this.last; if (!near && !this.stale && ++this.calls < 30 && Math.abs(x - L[0]) + Math.abs(y - L[1]) < 4 && Math.abs(h - L[2]) < .05) return; L[0] = x; L[1] = y; L[2] = h; this.stale = false; this.calls = 0;
    const want = this.want(x, y, h), keep = new Set();
    for (const w of want) {
      const k = cellKey(w.cx, w.cy); keep.add(k); let c = this.cells.get(k);
      if (!c) this.cells.set(k, c = { cx: w.cx, cy: w.cy, parts: new Map() });
      c.lod = w.lod;
    }
    for (const [k, c] of this.cells) if (!keep.has(k)) {
      const X = (c.cx + .5) * CELL, Y = (c.cy + .5) * CELL;
      if (hyp(X - x, Y - y) > (this.far + 1.6) * CELL) { this.cells.delete(k); for (const [p, e] of c.parts) this.drop(p, c, e); }      // out of the list first: unloadCell asks whether the cell is still wanted
    }
    for (const w of want) if (!near || !w.lod) for (const p of this.providers) {
      if (this.busy >= (near ? 6 : this.maxBusy)) return; if (near && !near(p)) continue;
      const c = this.cells.get(cellKey(w.cx, w.cy)); let e = c.parts.get(p);
      if (e && e.again && !e.loading && performance.now() > e.again) e.lod = -1;
      if (e && (e.loading || e.lod === c.lod || (e.lod === 0 && c.lod === 1 && w.d < (this.near + .5) * CELL))) continue;
      if (!e) c.parts.set(p, e = { obj: null, lod: -1 });
      this.load(p, c, e, c.lod);
    }
  }
  async load(p, c, e, lod) {
    e.loading = true; this.busy++;
    let o = null, bad = false; try { o = await p.loadCell(c.cx, c.cy, lod); bad = !!o?.userData.again; } catch (err) { bad = true; this.ctx.warn(p.name, err); }
    e.fails = bad ? (e.fails || 0) + 1 : 0; e.again = bad ? performance.now() + Math.min(40, 5 * 2 ** (e.fails - 1)) * 1000 : 0;
    if (o && this.ctx.prime) await this.ctx.prime(o);   // fx/lean.js: buffers go to the graphics card a piece per frame
    this.busy--; e.loading = false; this.stale = true;
    if (e.dead || this.cells.get(cellKey(c.cx, c.cy)) !== c) { if (o) this.release(p, c, o); return; }
    if (bad && !o) { e.lod = lod; return; }                // what is there stays
    if (e.obj) this.release(p, c, e.obj);
    e.obj = o; e.lod = lod; if (o) this.ctx.scene.add(o); this.version++;
  }
  drop(p, c, e) { e.dead = true; if (e.obj) this.release(p, c, e.obj); }
  release(p, c, o) {
    this.version++; this.ctx.scene.remove(o); if (p.unloadCell) p.unloadCell(c.cx, c.cy, o);
    o.traverse(m => { if (m.isInstancedMesh) m.dispose(); if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose(); });
  }
  /* resolves when everything within `lod0` range is in */
  async settle(x, y, h, onProgress = () => {}, near = false) {
    for (;;) {
      this.update(x, y, h); let all = 0, done = 0;
      for (const w of this.want(x, y, h)) { if (near && w.lod) continue; const c = this.cells.get(cellKey(w.cx, w.cy)); for (const p of this.providers) { all++; const e = c.parts.get(p); if (e && e.lod === w.lod) done++; } }
      onProgress(all ? done / all : 1); if (done >= all) return; await new Promise(r => setTimeout(r, 30));
    }
  }
}

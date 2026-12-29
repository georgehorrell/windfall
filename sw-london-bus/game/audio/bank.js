// Sound packs baked by tools/sound_bake.py: u32 header length, JSON header, blobs. 'a' = IMA ADPCM mono (sample exact), 'm' = MP3 (long beds, decoded on demand).
const STEP = new Int32Array(89), IDX = [-1, -1, -1, -1, 2, 4, 6, 8];
{ const s = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767]; STEP.set(s); }
function adpcm(b, n, p, i, out) {
  for (let k = 0; k < n; k++) {
    const c = k & 1 ? b[k >> 1] >> 4 : b[k >> 1] & 15, st = STEP[i]; let e = st >> 3; if (c & 4) e += st; if (c & 2) e += st >> 1; if (c & 1) e += st >> 2;
    p += c & 8 ? -e : e; p = p > 32767 ? 32767 : p < -32768 ? -32768 : p; i += IDX[c & 7]; i = i < 0 ? 0 : i > 88 ? 88 : i; out[k] = p / 32768;
  }
}
const breathe = () => new Promise(r => setTimeout(r, 0));
export class Bank {
  constructor(ac) { this.ac = ac; this.info = {}; this.buf = {}; this.raw = {}; this.wait = {}; this.failed = false; }
  async load(url) {
    const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
    const ab = await r.arrayBuffer(), hl = new DataView(ab).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 4, hl))), base = 4 + hl; let t = performance.now();
    for (const [k, e] of Object.entries(h.s)) {
      e.sr = h.sr; this.info[k] = e;
      if (e.c === 'a') { const b = this.ac.createBuffer(1, e.n, h.sr); adpcm(new Uint8Array(ab, base + e.at, e.len), e.n, e.p, e.i, b.getChannelData(0)); this.buf[k] = b; }
      else this.raw[k] = new Uint8Array(ab, base + e.at, e.len);
      if (performance.now() - t > 3) { await breathe(); t = performance.now(); }
    }
  }
  /* buffer now, or null while it is being decoded (32 kHz, whatever the hardware runs at, to save memory) */
  get(k) {
    if (this.buf[k]) return this.buf[k]; const raw = this.raw[k]; if (!raw || this.wait[k]) return null;
    this.wait[k] = new Promise(async ok => {
      const e = this.info[k], O = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext, copy = () => raw.slice().buffer, dec = (c, b) => new Promise((y, n) => { const p = c.decodeAudioData(b, y, n); if (p && p.catch) p.catch(n); });
      let b = null; try { b = await dec(new O(2, 1, e.sr), copy()); } catch { try { b = await dec(this.ac, copy()); } catch { delete this.raw[k]; } }
      if (b) this.buf[k] = b; delete this.wait[k]; ok(b);
    });
    return null;
  }
  async need(k) { this.get(k); if (this.wait[k]) await this.wait[k]; return this.buf[k] || null; }
  drop(k) { if (this.raw[k]) delete this.buf[k]; }
}

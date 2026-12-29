// World frame: metres, x east, y north. three.js frame: X = x, Y = up, Z = -y.
// heading h: radians anticlockwise from east. Models face local +X, so object.rotation.y = h. Nearside (left, doors) is local -Z.
export const CELL = 250;
export const cellKey = (cx, cy) => cx + '_' + cy;
export const toCell = v => Math.floor(v / CELL);
export const fwd = h => [Math.cos(h), Math.sin(h)];
export const left = h => [-Math.sin(h), Math.cos(h)];
export const wrapAngle = a => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
/* Math.hypot makes garbage on every call; this does not */
export const hyp = (x, y, z = 0, w = 0) => Math.sqrt(x * x + y * y + z * z + w * w);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);
export function rng(seed) { let s = seed >>> 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const hash2 = (a, b) => (Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663)) >>> 0;

const A0 = {};
/* Polyline with distance lookups. pts is flat [x0,y0,x1,y1,...] in metres. */
export class Line {
  constructor(pts) {
    this.p = pts; const n = pts.length / 2; this.n = n; this.d = new Float64Array(n);
    for (let i = 1; i < n; i++) this.d[i] = this.d[i - 1] + Math.hypot(pts[2 * i] - pts[2 * i - 2], pts[2 * i + 1] - pts[2 * i - 1]);
    this.length = this.d[n - 1];
  }
  seg(s) { let a = 0, b = this.n - 2; while (a < b) { const m = a + b + 1 >> 1; if (this.d[m] <= s) a = m; else b = m - 1; } return a; }
  at(s, out = {}) {
    s = clamp(s, 0, this.length); const i = this.seg(s), p = this.p, l = this.d[i + 1] - this.d[i] || 1, t = (s - this.d[i]) / l;
    const dx = p[2 * i + 2] - p[2 * i], dy = p[2 * i + 3] - p[2 * i + 1];
    out.x = p[2 * i] + dx * t; out.y = p[2 * i + 1] + dy * t; out.h = Math.atan2(dy, dx); out.s = s; return out;
  }
  /* heading averaged over +-w metres: use this for anything visible, the raw heading jumps at vertices */
  smoothHeading(s, w = 4) { const a = this.at(s - w, A0), x = a.x, y = a.y, b = this.at(s + w, A0); return Math.atan2(b.y - y, b.x - x); }
  /* nearest point; hint limits the search to +-win metres. off > 0 means the query is to the LEFT of the line. */
  nearest(x, y, hint = null, win = 60) {
    let i0 = 0, i1 = this.n - 2; if (hint !== null) { i0 = this.seg(Math.max(0, hint - win)); i1 = this.seg(Math.min(this.length, hint + win)); }
    let best = 1e18, bi = i0, bt = 0, bx = 0, by = 0, bs = 0; const p = this.p;
    for (let i = i0; i <= i1; i++) {
      const ax = p[2 * i], ay = p[2 * i + 1], dx = p[2 * i + 2] - ax, dy = p[2 * i + 3] - ay, l2 = dx * dx + dy * dy || 1e-9;
      const t = clamp(((x - ax) * dx + (y - ay) * dy) / l2, 0, 1), qx = ax + dx * t, qy = ay + dy * t, q = (x - qx) ** 2 + (y - qy) ** 2;
      if (q < best) { best = q; bi = i; bt = t; bx = qx; by = qy; bs = dx * (y - ay) - dy * (x - ax); }
    }
    return { s: this.d[bi] + bt * (this.d[bi + 1] - this.d[bi]), x: bx, y: by, off: Math.sqrt(best) * (bs >= 0 ? 1 : -1) };
  }
}

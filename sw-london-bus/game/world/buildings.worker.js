// Turns a cell file (tools/buildings_data.py) into two merged meshes: solid surfaces and detail (glass, doors, signs).
import { gzJson } from '../core/data.js';
import { steadyFetch } from '../core/fetch.js';
import { rng, clamp } from '../core/geo.js';
import { L, W, Stream, Frame, mat, paint, quad3, plane3, beam } from './buildings.mesh.js';
import { special } from './buildings.special.js';
import { drawFace } from './buildings.elev.js';
const VIC = 0, EDW = 1, THIRTIES = 2, POSTWAR = 3, PARADE = 4, MODERN = 5, SHED = 6, PLAIN = 7;
const hex = s => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
steadyFetch();   // a worker has its own fetch
let SIGNS = null, index = null;
const TOWNS = [['Teddington', -1700, -700, 650, 600]];   // name, world box in metres
const pick = (r, a) => a[Math.min(a.length - 1, r * a.length | 0)];
const DOORS = [[28, 44, 72], [20, 46, 36], [120, 24, 28], [24, 24, 26], [92, 110, 100], [60, 78, 96], [150, 150, 142], [230, 228, 220], [64, 30, 58], [196, 160, 60], [40, 92, 108], [80, 26, 24]];
const PASTEL = [[238, 236, 228], [236, 230, 212], [222, 226, 224], [226, 214, 196], [200, 212, 216], [228, 206, 198], [212, 220, 200], [244, 242, 238]];
const WHITE = [240, 239, 234], CREAM = [232, 224, 204], STONE = [214, 203, 178], BLACK = [28, 28, 30], LEAD = [120, 124, 130], TERRA = [176, 96, 66];
const clayOf = t => t.l === L.CLAY ? mat(L.CLAY, 98, 106, 108) : paint([86, 88, 94], 170);

const MEAN = [[112, 84, 58], [124, 63, 45], [146, 72, 47], [112, 79, 58], [206, 203, 197], [196, 188, 172], [140, 131, 112], [96, 98, 101], [124, 78, 62], [112, 111, 108], [170, 167, 160], [193, 184, 165]];
/* stock, red, orange, brown: what the tone curve and sky light do to brick on screen, taken out again (compared with street photographs against white paint) */
const LIT = [[.84, .775, .74], [.82, .9, .66], [.86, .86, .68], [.84, .82, .72]];
const WN = { stock: 0, red: 1, orange: 2, brown: 3, render: 4, pebble: 5, rag: 6, slate: 7, tile: 8, felt: 9, concrete: 10, ashlar: 11 }, WT = { sash11: W.SASH11, sash22: W.SASH22, sash66: W.SASH66, edwardian: W.EDW, casement: W.CASE30, upvc: W.UPVC, modern: W.MODERN, steel: W.STEEL, leaded: W.LEADED };
const clampM = (m, k) => ({ ...m, r: m.r * k, g: m.g * k, b: m.b * k });
const col2 = c => paint(hex(c), 190, 60);
/* the numbers the shop glass works out for itself (h11 in buildings.shade.js): shops it would leave without light by day */
const h11 = v => { let p = v * .1031 % 1; p *= p + 33.33; p *= p + p; return p % 1; }, dim = s => h11(s + 9) < .36 || h11(s + 5) > .93;
/* painted sign hung at right angles to the wall, seen from both sides */
const hangSign = (F, u, v, sz, c, sd, ic) => { const A = F.span(u, .22 + sz, u, .22), B = F.span(u, .22, u, .22 + sz), h = sz * 1.15, im = paint(BLACK, 100); for (const s of [A, B]) s.glass(0, sz, v, v + h, .03, W.ICON, c, sd, ic, 0); F.box(u - .025, u + .025, v + h + .06, v + h + .1, 0, .3 + sz, im, 'FLRTB'); F.box(u - .03, u + .03, v + h, v + h + .03, .2, .24 + sz, im, 'FLRTB'); };
/* estate agent's board on the upper wall: words and agent from the icon rows of signs.webp */
const agentBoard = (F, u, v, k, sd) => { const c = SIGNS[[12, 15, 16, 18, 13][k % 5]][2]; for (const s of [F.span(u, .7, u, .1), F.span(u, .1, u, .7)]) s.glass(0, .6, v, v + .78, .012, W.ICON, c, sd, 20 + k, 0); };
class House {
  constructor(o, g, b, cx, cy, hi) {
    this.o = o; this.g = g; [this.style, this.wallK, this.roofK, this.seed, this.z0, this.bottom, this.base, this.eaves, this.ns, this.fl, this.walls, this.roofs, this.ridges, this.ch, this.gs, this.sn, this.ov, this.plot, this.outline] = b; this.ov ||= {};
    this.z0 /= 100; this.bottom /= 10; this.base /= 10; this.eaves /= 10; this.cx = cx; this.cy = cy; this.hi = hi; this.r = rng(this.seed * 7919 + 13); this.gr = rng((this.gs | 0) * 104729 + 7);
    this.shop = this.fl & 1; this.flat = this.fl & 8; this.upper = this.fl & 16; this.rear = this.fl & 32; this.terr = this.fl & 4;
    this.hv = this.terr ? .94 + (this.seed * 37 % 101) / 101 * .12 : 1;                     // houses of one row were cleaned and pointed at different times
    const g1 = this.gr(), t = .93 + this.r() * .12, warm = (this.r() - .5) * 10, u = ((Math.imul((this.gs | 0) + 101, 2654435761) >>> 0) / 4294967296),   // yellow brick, by row of houses: a quarter cleaned, half weathered by 0 to 15 %, a quarter black with soot
      soot = this.wallK === L.STOCK ? (.84 + g1 * .2) * (u < .25 ? 1 : u < .75 ? 1 - (u - .25) * .3 : .8) : this.wallK === L.RED ? .84 + g1 * .2 : .97, k = 170 * t * soot;
    this.wall = mat(this.wallK, ...(this.wallK <= L.BROWN ? [k * 1.06 * LIT[this.wallK][0] + warm, k * 1.06 * LIT[this.wallK][1], k * 1.06 * LIT[this.wallK][2] - warm] : [k + warm, k, k - warm]), 150, 0, this.gs & 255); this.painted = false;
    if (this.wallK === L.PLASTER) { const c = pick(this.r(), PASTEL); this.wall = paint(c, 0, 140, this.seed & 255); this.painted = true; }
    else if ((this.style === VIC || this.style === EDW || this.style === PARADE) && !this.rear && this.r() < (this.style === PARADE ? .16 : .11)) { const c = pick(this.r(), PASTEL); this.wall = this.r() < .5 ? paint(c, 0, 140, this.seed & 255) : mat(this.wallK, c[0] * 1.5, c[1] * 1.55, c[2] * 1.75, 200, 0, this.gs & 255); this.wall.pb = 1; this.painted = true; }
    if (this.wallK === L.PEBBLE) { const c = 150 + this.r() * 25; this.wall = mat(L.PEBBLE, c, c - 2, c - 8, 220, 0, this.seed & 255); }
    if (this.wallK === L.CONC && this.style === MODERN) this.wall = mat(L.CONC, 130, 134, 140, 120, 0, this.gs & 255);
    const rt = .9 + this.r() * .18, rk = 170 * rt; this.roof = this.flat ? mat(L.FELT, rk * .95, rk * .95, rk * .95, 0, 0, this.seed & 255) : this.roofK === L.CLAY ? mat(L.CLAY, rk * (.74 + g1 * .2), rk * (.92 + g1 * .06), rk * (1.04 - g1 * .08), 0, 0, this.seed & 255) : mat(L.SLATE, rk, rk, rk, 0, 0, this.seed & 255);
    this.trim = this.gr() < .45 ? WHITE : this.gr() < .5 ? CREAM : STONE; this.trimM = paint(this.trim, 150, 120, this.seed & 255); this.stone = this.gr() < .5 ? this.trimM : paint(STONE, 0, 120, this.seed & 255);
    this.joinery = this.r() < .82 ? WHITE : pick(this.r(), [[34, 44, 52], [60, 74, 64], [220, 214, 198]]); this.winSeed = 0; this.poly = []; this.override();
  }
  /* facts read from photographs (schema in tools/buildings_data.py) win over anything guessed */
  tint(kind, c, gr = 150) { if (kind === 'rooftile') { const q = this.tint('tile', c, 0); return { ...q, r: q.r * .6, g: q.g * .6, b: q.b * .6 }; } const k = { stock: L.STOCK, red: L.RED, orange: L.ORANGE, brown: L.BROWN, render: L.PLASTER, pebble: L.PEBBLE, rag: L.RAG, concrete: L.CONC, ashlar: L.ASHLAR, tile: L.CLAY }[kind] ?? this.wallK, v0 = c && hex(c), l0 = v0 && (v0[0] * .3 + v0[1] * .59 + v0[2] * .11); let v = v0 && (k === L.PLASTER || kind === 'painted' ? v0 : v0.map(q => l0 + (q - l0) * (k === L.RED || k === L.ORANGE ? 1.06 : .94))); if (v && k === L.STOCK && kind !== 'painted' && l0 > 72) { const q = (72 + (l0 - 72) * .38) / l0;   // colours read from pictures sit at the middle, weathered step
 for (let i = 0; i < 3; i++) v[i] *= q; } if (v && (k === L.PLASTER || kind === 'painted')) { const hi = Math.max(...v), s = (hi - Math.min(...v)) / Math.max(hi, 1), q = 1 - .34 * Math.max(0, Math.min(1, (s - .3) / .4)); v = v.map(c => c * q); }      // strong colours were read from pictures exposed for a grey sky: in sunlight they must stay deep
 if (kind === 'painted') { const c = v || [236, 230, 216]; return mat(L.ORANGE, c[0] * .833, c[1] * .833, c[2] * .833, 150, 205, this.gs & 255); }
 if (k === L.PLASTER) return paint(v || [236, 230, 216], 0, this.style === MODERN || this.style === POSTWAR ? 70 : 125, this.seed & 255); if (!v) return mat(k, 166, 166, 166, gr, 0, this.gs & 255); const M = MEAN[k], hv = k <= L.BROWN ? this.hv : 1, e = i => 170 * hv * (k <= L.BROWN ? LIT[k][i] : 1) * v[i] / M[i], cl = Math.min(1, 255 / Math.max(e(0), e(1), e(2))); return mat(k, e(0) * cl, e(1) * cl, e(2) * cl, gr, 0, this.gs & 255); }
  override() {
    const o = this.ov, places = v => { if (Array.isArray(v.floors)) v.floors = v.floors.map(f => Array.isArray(f) ? f.map(q => typeof q === 'number' ? [q] : q) : f); }; places(o); for (const k in o.sides || {}) places(o.sides[k]);   // a bare number is a window's place along the front
    if (o.zinc) this.roof = paint([150, 155, 160], 105, 30, this.seed & 255); else if (o.roofColour && !this.flat) { const c = hex(o.roofColour), M = MEAN[this.roof.l]; this.roof = mat(this.roof.l, 170 * c[0] / M[0], 170 * c[1] / M[1], 170 * c[2] / M[2], 0, 0, this.seed & 255); } if (o.wall || o.wallColour) { const w = o.wall || Object.keys(WN)[this.wallK]; this.wall = this.tint(w, o.wallColour); this.painted = w === 'render' || w === 'painted'; } if (o.trim) { this.trim = hex(o.trim); this.trimM = this.stone = paint(this.trim, 140, 60, this.seed & 255); } if (o.joinery) this.joinery = hex(o.joinery);
    // under an open sky a real tiled roof reads far darker than the walls below it: measured on the overcast street photographs
    const rl = this.roof.l === L.CLAY ? .6 : this.roof.l === L.SLATE && this.roof.pb !== 1 ? 1.3 : 1; if (rl !== 1) { const q = this.roof, sl = rl > 1, c = [q.r * rl * (sl ? .975 : 1), q.g * rl * (sl ? .985 : 1), q.b * rl], m = Math.min(1, 255 / Math.max(...c)); this.roof = { ...q, r: c[0] * m, g: c[1] * m, b: c[2] * m }; }
    const w = o.windows; if (w) { if (w.type) this._wt = WT[w.type]; if (w.colour) this.joinery = hex(w.colour); if (w.lintel) this._ln = { none: 0, stone: 1, brick: 2, surround: 3, soldier: 4 }[w.lintel]; }
  }
  X(v) { return v / 10 - 125; } Y(v) { return -(v / 10 - 125); }
  P(x, y, z) { return [this.X(x), this.z0 + z, this.Y(y)]; }
  sd() { return (this.seed * 31 + this.winSeed++ * 67) & 255; }
  build() {
    if (this.ov.yard) return this.yard();
    if (this.hi === 2 && this.walls.length && !this.walls.some(w => w[4] >= 3)) this.hi = 0;                     // faces no street at all: outline, flat windows and roof are enough
    if (this.hi === 2 && !this.walls.some(w => w[4] === 4)) this.hi = 1;          // nothing of it faces a bus route: flat windows, plain chimneys
    const { hi } = this; let front = null, best = -1e9;
    for (const w of this.walls) { w.len = Math.hypot(w[2] - w[0], w[3] - w[1]) / 10; if (w[4] >= 3) { const s = w.len - w[6] * .02 + (w[4] === 4 ? 2 : 0); if (s > best) { best = s; front = w; } } }
    if (this.ov.fi !== undefined && this.walls[this.ov.fi]) { front = this.walls[this.ov.fi]; if (front[4] < 3) front[4] = 4; }
    this.front = front; this.wallTop = this.eaves; const parapet = this.ov.parapet !== undefined ? this.ov.parapet : this.flat && !this.upper && this.style !== SHED ? (this.style === PARADE ? .7 : this.style === POSTWAR ? .35 : this.style === MODERN ? .5 : .55) : this.flat && this.upper ? .15 : 0; this.par = parapet;
    this.walls.forEach((w, i) => { w.side = this.ov.sides && this.ov.sides[i]; this.edge(w, w === front); });
    this.roofing(); if (this.ov.dome) this.dome(this.ov.dome); for (const t of this.ov.monos || []) this.mono(t); if (hi) this.eavesTrim(); this.chimneys(); if (hi && this.plot && front) this.garden(front);
  }
  /* path from the gate to the door, and a drive or forecourt where one fits */
  garden(w) {
    const F = this.frame(w), D = this.plot[0] / 10, dz = this.plot[1] / 100, fo = this.ov.front || {}, L0 = w.len, y0 = -.02, s = this.style; if (s === SHED || D < 1) return; let [, , g0, g1] = this.plot; const walled = !(g0 === -1 && g1 === -1);
    const C = this.plot.length > 7 && this.plot.slice(4).map(v => v / 100), z = (d, u = L0 / 2) => { const t = clamp(d / D, 0, 1), e = clamp(u / L0, 0, 1); return .035 + (C ? (C[0] + (C[1] - C[0]) * e) * (1 - t) + (C[2] + (C[3] - C[2]) * e) * t : y0 + (dz - y0) * t); };
    const strip = (a, b, d0, d1, m) => { const n = Math.max(1, Math.ceil((d1 - d0) / 3)), k = C ? Math.max(1, Math.ceil((b - a) / 4)) : 1; for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const p = d0 + (d1 - d0) * i / n, q = d0 + (d1 - d0) * (i + 1) / n, s = a + (b - a) * j / k, e = a + (b - a) * (j + 1) / k; quad3(this.o, F.at(s, z(q, s), q), F.at(e, z(q, e), q), F.at(e, z(p, e), p), F.at(s, z(p, s), p), m, [s, q, e, q, e, p, s, p]); } };
    const k = fo.surface || ['block', 'slab', 'gravel', 'tarmac', 'block'][(this.seed >> 5) % 5], pm = { block: mat(L.ORANGE, 118, 108, 108, 0, 0, this.seed & 255), slab: mat(L.ASHLAR, 138, 138, 140, 0, 0, this.seed & 255), gravel: mat(L.PEBBLE, 150, 140, 120, 0, 0, 3), tarmac: mat(L.FELT, 120, 120, 122, 0, 0, 5) }, has = this.doorAt && Math.abs(this.doorAt[0].x - F.x) < .1 && Math.abs(this.doorAt[0].z - F.z) < .1, du = has ? this.doorAt[1] : L0 / 2, E = fo.end, end = u => { if (!E) return D; const v = clamp(u / L0, 0, 1) * (E.length - 1), i = Math.min(E.length - 2, Math.floor(v)), a = E[i], b = E[i + 1]; return a < 0 || b < 0 ? E[Math.round(v)] < 0 ? 0 : E[Math.round(v)] / 10 : (a + (b - a) * (v - i)) / 10; }, big = s === POSTWAR || s === MODERN || L0 > 16;
    if (!walled) { const wide = !big && (fo.drive ?? (D > 4.6 && L0 > 5.2 && (this.seed >> 3) % 10 < 5)); if (wide) { const wd = clamp(L0 * .48, 2.5, 3.2); g0 = du < L0 / 2 ? L0 - wd - .1 : .1; g1 = g0 + wd; } else { g0 = du - .65; g1 = du + .65; } } else { g0 /= 10; g1 /= 10; }
    const pathM = D < 4 && !big ? mat(L.CLAY, 96, 96, 100, 0, 90) : pm.slab, e0 = end(g0), e1 = end(g1), drive = g1 - g0 > 2 && fo.drive !== false && e0 > 2 && e1 > 2 && Math.abs(e0 - e1) < 1.2, Dd = Math.min(e0, e1), near = drive ? clamp(du, g0 + .5, g1 - .5) : clamp(du, g0, g1);
    if (drive) { strip(g0, g1, .45, Dd, pm[k]); for (const u of [g0 - .08, g1]) strip(u, u + .08, .45, Dd, mat(L.CONC, 150, 150, 150)); if (has && (du < g0 || du > g1)) strip(Math.min(du - .5, g1), Math.max(du + .5, g0), .4, 1.5, pathM); }
    else if (fo.path !== false && has && end((g0 + g1) / 2) > .7) { const c = (g0 + g1) / 2, h = big ? .8 : .5, Dp = end(c); if (Math.abs(c - du) < h + .25) strip(Math.min(c, du) - h, Math.max(c, du) + h, .3, Dp, pathM); else if (Dp > 1.4) { strip(c - h, c + h, 1.2, Dp, pathM); strip(Math.min(c, du) - h, Math.max(c, du) + h, .3, 1.35, pathM); } }
    if (!walled && D > 1.4 && fo.boundary !== 'open' && !fo.boundary) { const up = big ? .55 : .75, wm = this.painted ? mat(L.RED, 158, 158, 158, 160, 0, this.gs & 255) : this.wall, cap = paint([176, 170, 158], 0, 60); const gates = [[g0, g1], ...(this.doors || []).filter(d => Math.abs(d[0].x - F.x) < .1 && Math.abs(d[0].z - F.z) < .1 && (d[1] < g0 || d[1] > g1)).map(d => [d[1] - .65, d[1] + .65])].sort((a, b) => a[0] - b[0]), runs = []; let e = -.1; for (const [a, b] of gates) { runs.push([e, a, 1]); e = Math.max(e, b); } runs.push([e, L0 + .1, 0]);      // an opening at every door
      for (const [a, b, before] of runs) if (b - a > .4) { const h = z(D, (a + b) / 2) + up; F.box(a, b, y0 - .5 + Math.min(0, dz, ...(C || [])), h, D - .32, D - .1, wm, 'FKLR'); F.box(a - .02, b + .02, h, h + .06, D - .36, D - .06, cap, 'FKLRTB'); for (const u of before ? [b - .36] : [a]) { F.box(u, u + .36, y0 - .5 + Math.min(0, dz, ...(C || [])), h + .22, D - .39, D - .03, wm, 'FKLR'); F.box(u - .03, u + .39, h + .22, h + .3, D - .42, D, cap, 'FKLRTB'); } } }
  }
  /* a shop named after a town stands in that town only; elsewhere the next shop of the same trade takes its place */
  local(i) {
    const w = this.walls[0], x = this.cx * 250 + w[0] / 10, y = this.cy * 250 + w[1] / 10, out = k => TOWNS.some(([n, x0, y0, x1, y1]) => SIGNS[k][0].includes(n) && !(x > x0 && x < x1 && y > y0 && y < y1)); if (!out(i)) return i;
    for (let j = 1; j < 117; j++) { const k = (i + j) % 117; if (SIGNS[k][1] === SIGNS[i][1] && !out(k)) return k; } return i;
  }
  frame(w) { const f = new Frame(this.o, this.g, this.X(w[0]), this.z0, this.Y(w[1]), w[2] - w[0], -(w[3] - w[1])); f.uo = (this.seed % 17) * .3; return f; }
  edge(w, isFront) {
    this.fh0 = null; const F = this.frame(w), code = w[4], from = w[5] / 10, prof = w.length > 7 ? w.slice(7) : null, len = w.len, top = this.eaves + this.par, bot = this.upper ? this.base : code === 1 && from > this.base + .2 ? from - .3 : this.bottom;
    let lo = this.eaves; if (prof) for (let i = 1; i < prof.length; i += 2) lo = Math.min(lo, prof[i] / 10); const H = prof ? lo : top; F.len = len; const hi = this.hi === 2 ? (code === 4 ? 3 : code === 3 ? 2 : 1) : 0; this.wh = hi === 1 && w[6] && code === 1 ? 2 : hi;
    let m = this.wall; if (code <= 2 && this.painted && this.wall.pb) m = this.wall = this.wall; // whole house painted, front and flank
    if (this.ov.belfry && code >= 2) this.back(F, len, bot, H, hi, m); else if (this.ov.wharf && code >= 2 && len > 2.2) this.wharf(F, len, bot, H, hi, m); else if (code >= 3 && (len > 1.6 || w.side && w.side.face) && H - bot > 1.9) { this.street(F, len, bot, H, w, isFront, hi, m); if (isFront) this.deco(F, len, H); if (len > 3 && !this.upper) this.ground(F, len); } else if (code === 1 && !this.upper && len > 2.4 && H - from > 2.1 && this.style !== SHED && (w[6] || this.along(w))) this.over(F, len, bot, H, hi, m, from); else if (code === 2 && len > 2 && H - bot > 2 && this.style !== SHED) this.back(F, len, bot, H, hi, m); else if (code >= 3 && this.style === SHED) this.shed(F, len, bot, H, hi, m); else F.wall(0, len, bot, H, m, [], hi > 1 ? .3 : 0);
    if (prof) { const q = [0, H]; q.push(len, H); for (let i = prof.length - 2; i >= 0; i -= 2) { const z = prof[i + 1] / 10; if (z > H + .02) q.push(prof[i] / 100 * len, z); } if (q.length > 4) { const gb = code < 3 && this.ov.gableBoards; F.poly(q, 0, gb ? paint(hex(gb), 150, 60) : m); if (gb && hi) this.boards(F, q, H, paint(hex(gb).map(v => v * .62), 170)); this.gableTrim(F, len, prof, code, hi, H); } }
    if (this.ov.dado && this.ov.dado.arches && code >= 3 && !this.upper && len > 6) { const c = hex(this.ov.dado.colour), k = f => paint([c[0] * f, c[1] * f, c[2] * f], 70, 60, 5); for (const q of this.ov.dado.arches) { const u = q.at * len, r = q.w / 2, s = q.h - r, n = this.hi ? 12 : 6, y = this.bottom; for (const [g, d, m] of [[.14, .05, k(1.16)], [0, .06, k(.66)]]) { const R = r + g; F.rect(u - R, u + R, y, s, d, m); for (let i = 0; i < n; i++) { const a = Math.PI * i / n, b = Math.PI * (i + 1) / n; F.poly([u, s, u + Math.cos(a) * R, s + Math.sin(a) * R, u + Math.cos(b) * R, s + Math.sin(b) * R], d, m); } } } }
    if (this.ov.dado && code >= 3 && !this.upper) { const m = paint(hex(this.ov.dado.colour), 90, 60, this.seed & 255), t = this.ov.dado.h, q = this.doorAt && this.doorAt[0] === F ? [[this.doorAt[1] - .62, this.doorAt[1] + .62]] : [], D = [...q, ...(this.fh0 || []).filter(h => h.v0 < .5).map(h => [h.u0 - .1, h.u1 + .1])].sort((a, b) => a[0] - b[0]); let u = 0; for (const d of [...D, [len, len]]) { if (d[0] > u + .1) F.box(u, d[0], this.bottom, t, 0, .03, m, 'FT'); u = Math.max(u, d[1]); } }
    if (this.ov.deco && code >= 3 && !this.upper && len > 5) {      // 1930s flats: a deep white band between every two rows of windows, and black and white striped piers between the shops
      const o = this.ov.deco, m = paint(hex(o.colour), 130, 40, this.seed & 255); for (let i = 1; i <= this.ns; i++) F.box(0, len, this.fh(i) - .3, Math.min(this.fh(i) + .82, this.eaves + .3), 0, .07, m, 'FTB');
      if (o.stripes) { const bk = paint([24, 25, 28], 90), n = o.stripes, T = this.fh(1) - .75; for (let k = 0; k <= n; k++) { const u = clamp(len * k / n - .55, .02, len - 1.12); for (let v = 0; v * .4 < T; v++) F.box(u, u + 1.1, Math.max(v * .4 - .02, v ? 0 : this.bottom), Math.min(T, v * .4 + .4), 0, .14, v & 1 ? m : bk, 'FLR'); } }
    }
    if (this.ov.fascia && code >= 3 && !this.upper) { const f = this.ov.fascia; F.box(-.02, len + .02, f.y, f.y + f.h, 0, .09, paint(hex(f.colour), 120, 60, this.seed & 255), 'FTB'); }
    if (this.ov.inn && code >= 3 && !this.upper) this.inn(F, len, isFront);
    if (this.ov.pubfront && isFront && !this.upper) this.pubfront(F, len, hi);
    if (this.par) this.parapet(F, len, code, hi); if (this.ov.rail && this.hi && code !== 1 && len > .6) this.rail(F, len, this.eaves + this.par);
    for (const g of this.ov.worldGables || []) { const x = (g.p[0] - this.cx * 250) * 10 - w[0], y = (g.p[1] - this.cy * 250) * 10 - w[1], ux = (w[2] - w[0]) / len / 10, uy = (w[3] - w[1]) / len / 10, u = (x * ux + y * uy) / 10; if (Math.abs(y * ux - x * uy) < 9 && u > 0 && u < len && len > g.w * .5) this.attic(F, len, this.eaves, { ...g, at: u / len }); }
  }
  along(w) { const f = this.front; return f && Math.abs((w[2] - w[0]) * (f[2] - f[0]) + (w[3] - w[1]) * (f[3] - f[1])) / (100 * w.len * f.len) > .6; }
  /* wall that shows above a lower building in front of it */
  over(F, len, bot, H, hi, m, from) { const holes = [], n = Math.max(1, Math.round(len / 2.9)), ww = this.style === THIRTIES || this.style === POSTWAR ? 1.5 : 1; let i0 = 0; while (i0 < this.ns && this.fh(i0) + .55 < from) i0++; for (let k = 0; k < n; k++) this.column(F, (k + .5) * len / n, Math.min(ww, len / n - .6), H, holes, i0); F.wall(0, len, bot, H, m, holes, hi > 1 && !this.par ? .3 : 0); }
  parapet(F, len, code, hi) {
    const pc = this.ov.parapetColour && code >= 3 && paint(hex(this.ov.parapetColour), 140, 60, this.seed & 255); if (pc && !this.ov.panels) F.box(0, len, this.eaves - .1, this.eaves + this.par, 0, .03, pc, 'F');
    const t = this.eaves + this.par, dk = pc || this.style === PARADE && code >= 3 ? this.stone : this.style === MODERN ? paint([92, 94, 98], 110) : paint([188, 182, 170], 0, 80), th = .24;
    F.back(0, len, this.eaves, t, -th, this.wall, 220); if (this.hi) F.box(-.03, len + .03, t, t + .07, -th - .04, .05, dk, code >= 2 ? 'FTB' : 'FTK'); else F.level(t, 0, len, -th, 0, 1, dk);
  }
  /* the shadow lines of horizontal boards across the outline q */
  boards(F, q, H, m) {
    let top = H; for (let i = 1; i < q.length; i += 2) top = Math.max(top, q[i]); const n = q.length / 2;
    for (let v = H + .17; v < top - .12; v += .19) { const U = []; for (let i = 0; i < n; i++) { const a = q[i * 2], b = q[i * 2 + 1], j = (i + 1) % n, c = q[j * 2], d = q[j * 2 + 1]; if (b > v !== d > v) U.push(a + (c - a) * (v - b) / (d - b)); } U.sort((x, y) => x - y); for (let i = 0; i + 1 < U.length; i += 2) F.rect(U[i], U[i + 1], v, v + .028, .012, m); }
  }
  gableTrim(F, len, prof, code, hi, H) {
    if (code < 2 || this.hi < 1) return; const m = this.style === EDW || this.style === THIRTIES ? paint(this.joinery, 110) : this.trimM;
    for (let i = 0; i + 3 < prof.length; i += 2) { const a = F.at(prof[i] / 100 * len, prof[i + 1] / 10 - .14, .07), b = F.at(prof[i + 2] / 100 * len, prof[i + 3] / 10 - .14, .07); if (Math.hypot(a[0] - b[0], a[2] - b[2]) > .3) beam(this.o, a, b, .14, .24, m); }
    let pk = 0, pu = 0; for (let i = 0; i < prof.length; i += 2) if (prof[i + 1] > pk) { pk = prof[i + 1]; pu = prof[i] / 100 * len; }
    if (hi && code >= 3 && pk / 10 - H > 2 && pu > .8 && pu < len - .8) this.win(F, pu - .4, pu + .4, H + .15, H + 1.2, this.winT(), { flat: 1 });
  }
  shed(F, len, bot, H, hi, m) { const w = Math.min(len - .4, 2.35), h = []; if (w > 1.6 && H > 2) { const u = (len - w) / 2; F.glass(u, u + w, .02, 2.05, .02, W.GARAGE, pick(this.r(), DOORS.concat([WHITE, WHITE, WHITE])), this.sd()); } F.wall(0, len, bot, H, m, h, hi > 1 ? .3 : 0); }

  winT() { const s = this.style; if (this._wt === undefined) { const q = this.gr(), up = this.r() < (s === VIC ? .22 : s === EDW ? .25 : s === THIRTIES ? .5 : .12); this._wt = s === VIC ? (up ? W.UPVC : q < .55 ? W.SASH22 : W.SASH11) : s === EDW ? (up ? W.UPVC : W.EDW) : s === THIRTIES ? (up ? W.UPVC : W.CASE30) : s === PARADE ? (this.gs % 3 === 0 ? W.STEEL : q < .4 ? W.SASH66 : W.SASH11) : s === MODERN ? W.MODERN : W.UPVC; } return this._wt; }
  /* one window: glass, reveal, sill and head. o.flat = laid on the wall, no opening */
  win(F, u0, u1, v0, v1, type, o = {}) {
    const c = o.c || (type === W.MODERN ? [62, 65, 70] : type === W.STEEL ? (this.gs & 1 ? [40, 44, 46] : WHITE) : this.joinery), b = o.office ? 1 : 0;
    if (o.flat || !this.hi || this.wh < 2) { F.glass(u0, u1, v0, v1, .02, type, c, this.sd(), 0, b); if (this.hi) F.box(u0 - .06, u1 + .06, v0 - .09, v0, 0, .07, this.trimM, 'FT'); return null; }
    const dep = o.dep || (this.style === THIRTIES || this.style === POSTWAR ? .07 : .115); F.glass(u0, u1, v0, v1, -dep, type, c, this.sd(), 0, b); F.reveal(u0, u1, v0, v1, dep, o.m || (this.wall.l === L.PLASTER ? this.wall : this.wall), true);
    const s = o.sill || this.trimM, st = this.style; if (this.wh > 2 && this.wall.l < 6 && st !== MODERN && v0 > .7) F.rect(u0 - .07, u1 + .07, Math.max(this.ov.colonnade?.deep ? this.ov.colonnade.top : this.bottom, v0 - .85), v0 - .1, .005, this.wall, 255, 150);   // rain stain below the sill
    if (st === MODERN) F.box(u0 - .02, u1 + .02, v0 - .04, v0, -.05, .04, paint([92, 94, 98], 90), 'FTB'); else if (st === THIRTIES) F.box(u0 - .05, u1 + .05, v0 - .07, v0, -.03, .06, this.wall.l === L.PEBBLE ? s : mat(L.CLAY, 98, 106, 108), 'FLRTB'); else F.box(u0 - .09, u1 + .09, v0 - .1, v0, -.04, .075, s, 'FLRTB');
    if ((o.head || this.ov.heads === 'round' || this.ov.heads === 'round1' && this.ns > 2 && v0 < this.fh(2)) && !o.flat && u1 - u0 < 1.9) { const c = (u0 + u1) / 2, r = (u1 - u0) / 2, ry = Math.min(r, (v1 - v0) * .45), n = 6, bw = o.head === 'hood' ? .27 : o.head === 'brick' ? .24 : .17, rm = o.head === 'brick' ? mat(L.ORANGE, 176, 160, 156) : s, A = k => [c - Math.cos(k / n * Math.PI) * r, v1 - ry + Math.sin(k / n * Math.PI) * ry], L0 = [], R0 = []; for (let k = 0; k <= n / 2; k++) { L0.push(...A(k)); R0.push(...A(k + n / 2)); }
      F.poly([...L0, u0, v1], -.004, this.wall, 235); F.poly([...R0, u1, v1], -.004, this.wall, 235); for (let k = 0; k < n; k++) { const [a, b] = A(k), [e, f] = A(k + 1), q = 1 + bw / r, g = 1 + bw / ry, X = (p, w) => [c + (p - c) * q, v1 - ry + (w - v1 + ry) * g], [a1, b1] = X(a, b), [e1, f1] = X(e, f); F.poly([a, b, e, f, e1, f1, a1, b1], bw > .25 ? .09 : o.head === 'brick' ? .006 : .035, rm); } if (o.head !== 'brick') for (const [p, q] of [[u0 - .17, u0], [u1, u1 + .17]]) F.box(p, q, v0 - .02, v1 - ry, 0, bw > .25 ? .08 : .035, s, 'FLR'); return { u0, u1, v0, v1 }; }
    if (o.lintel !== 0) {
      const k = o.lintel || this.lintel();
      if (k === 1) { F.box(u0 - .13, u1 + .13, v1, v1 + .2, 0, .03, s, 'FLRB'); if (o.fancy) F.box(u0 - .17, u1 + .17, v1 + .2, v1 + .27, 0, .1, s, 'FLRTB'); }
      else if (k === 2) F.rect(u0 - .1, u1 + .1, v1, v1 + .24, .004, mat(L.ORANGE, 176, 160, 156), 240, 240, true);                    // rubbed red brick flat arch
      else if (k === 3) { F.box(u0 - .13, u1 + .13, v1, v1 + .18, 0, .035, s, 'FLRB'); F.box(u0 - .13, u0, v0 - .02, v1, 0, .035, s, 'FLR'); F.box(u1, u1 + .13, v0 - .02, v1, 0, .035, s, 'FLR'); }
      else if (k === 4) F.rect(u0 - .05, u1 + .05, v1, v1 + .22, .004, this.wall, 235, 235, true);
    }
    return { u0, u1, v0, v1 };
  }
  lintel() { const s = this.style; if (this._ln === undefined) this._ln = this.painted ? (s === THIRTIES || s === MODERN ? 0 : 1 + 2 * (this.gs & 1)) : s === VIC ? (this.wallK === L.STOCK ? [1, 2, 2, 1, 3, 2, 4][this.gs % 7] : [1, 3, 1, 4][this.gs % 4]) : s === EDW ? (this.gs & 1 ? 2 : 1) : s === THIRTIES ? (this.wallK === L.PEBBLE ? 0 : 4) : s === PARADE ? [1, 2, 4, 3][this.gs % 4] : s === POSTWAR ? 4 : 0; return this._ln; }

  street(F, len, bot, H, w, isFront, hi, m) {
    const fc = w.side && !isFront ? w.side.face : isFront && this.ov.face; if (fc) return drawFace(this, F, len, bot, H, hi, fc, { seed: k => { let q = (Math.round(k * 7) + this.seed * 13) & 255; for (let i = 0; i < 40 && dim(q); i++) q = q + 37 & 255; return q; }, shop: k => { const v = this.ov.shops ? this.ov.shops[Math.min(k, this.ov.shops.length - 1)] : this.sn, i = this.local(v % 1000 % SIGNS.length), t = SIGNS[i], f = this.ov.sf && this.ov.sf[k] || []; let q = (v * 13 + 5) & 255; for (let j = 0; j < 40 && dim(q); j++) q = q + 37 & 255; return { i, seed: q, kind: t[1], let: f[1] ? hex(f[1]) : t[3] }; } });
    const cw = w.side && !isFront ? w.side.curtain : isFront && this.ov.curtain; if (cw) return this.curtain(F, len, bot, H, hi, m, cw);
    if (this.ov.strip && len > 3) return this.strip(F, len, bot, H, hi, m, w, isFront);
    if (w.side && !isFront) { const ov = this.ov, v = w.side; this.ov = { ...ov, bays: v.bays || [], door: v.door, floors: v.floors, centre: null, render_band: null, panels: null, diamond: null }; this.known(F, len, bot, H, hi, v.wallColour ? this.tint(v.wall || v.finish || 'render', v.wallColour) : m, w); this.ov = ov; if (v.mural) this.mural(F, len, H); if (v.lines && hi) for (const [y, h] of v.lines.at) F.rect(0, len, y, y + h, .006, mat(L.ORANGE, 176, 160, 156)); if (v.base) F.box(0, len, bot, v.base[1], 0, .05, paint(hex(v.base[0]), 170, 50, this.seed & 255), 'FLRT'); return; }
    const s = this.style, sh = this.shop && (w[6] < 90 || this.ov.fins) && !(w.side && w.side.house && !isFront); if (sh) return this.parade(F, len, bot, H, w, hi, m, isFront); if (this.rear) return this.back(F, len, bot, H, hi, m); const ov = this.ov; if (isFront && (ov.floors || ov.bays || ov.door)) return this.known(F, len, bot, H, hi, m, w);
    if (s === POSTWAR) return this.flats(F, len, bot, H, hi, m, isFront); if (s === MODERN) return this.modern(F, len, bot, H, hi, m, isFront); if (s === PARADE) return this.parade(F, len, bot, H, w, hi, m, isFront);
    const holes = [], two = w[4] >= 3 && ov.upperWall, split = () => { this.fh0 = holes; const v = two.y || this.fh(two.from) - .1; F.wall(0, len, bot, v, m, holes); F.wall(0, len, v, H, this.tint(two.wall, two.wallColour), holes, hi > 1 ? .35 : 0); if (hi) F.box(0, len, v - .08, v + .08, 0, .07, this.trimM, 'FTB'); };
    if (!isFront && len < 3) { this.column(F, len / 2, Math.min(len - .8, 1.2), H, holes); if (two) split(); else F.wall(0, len, bot, H, m, holes, hi > 1 ? .35 : 0); return; }
    const nU = len > 9.5 && this.terr ? Math.round(len / 5.6) : len > 13 ? Math.round(len / 6.5) : 1, uw = len / nU; let band = null;
    for (let i = 0; i < nU; i++) this.unit(F, i * uw, (i + 1) * uw, H, holes, w, isFront, i, hi);
    // roughcast or tile-hung upper floor on some Edwardian and inter-war rows
    const mix = (s === EDW && this.gs % 5 === 0 || s === THIRTIES && this.gs % 3 === 0 && this.wallK === L.ORANGE) && this.ns >= 2 && !this.painted;
    if (two) split(); else if (mix) { const v = this.fh(1) - .1, up = s === THIRTIES || this.gs & 8 ? paint([232, 228, 216], 0, 60, this.seed & 255) : mat(L.PEBBLE, 176, 172, 164, 60, 0, this.seed & 255); F.wall(0, len, bot, v, m, holes); F.wall(0, len, v, H, up, holes, hi > 1 ? .35 : 0); if (hi) F.box(0, len, v - .06, v + .06, 0, .05, this.trimM, 'FTB'); }
    else F.wall(0, len, bot, H, m, holes, hi > 1 ? .35 : 0);
    if (hi > 1) { // plinth, string course, eaves detail
      if (s === VIC && this.gs % 4 === 1 && this.ns > 1) F.box(0, len, this.fh(1) - .16, this.fh(1) - .02, 0, .035, this.stone, 'FTB');
      if ((s === VIC || s === EDW) && !this.flat && this.gs % 3 !== 2) { F.box(0, len, H - .2, H - .08, 0, .05, m, 'FB'); if (this.gs % 3 === 0) for (let u = .12; u < len - .1; u += .34) F.box(u, u + .13, H - .33, H - .2, 0, .07, this.trimM, 'FLRB'); }
      if (this.terr && hi > 2 && nU === 1 && this.seed & 1) this.pipe(F, .1, H);
    }
  }
  /* a front laid out from a photograph */
  known(F, len, bot, H, hi, m, w) {
    const ov = this.ov, holes = [], bays = ov.bays || [], dr = ov.door, W0 = ov.windows || {}, t = this.winT(), busy = [];
    for (const b of bays) { const ww = Math.min(b.w || 2.5, len - .3), uc = clamp(b.at * len, ww / 2 + .1, len - ww / 2 - .1), n = Math.min(b.floors || 1, this.ns); this.bay(F, uc, ww, b.kind || 'cant', n, H, hi, b); for (let i = b.from || 0; i < n; i++) busy.push([i, uc, ww / 2 + .1]); if (b.gable) this.gablet(F, uc, Math.min(ww + .35, 4), H, b); }
    if (dr) { const uc = clamp(dr.at * len, .75, len - .75); this.door(F, uc, holes, hi, len); busy.push([0, uc, .8]); }
    for (let i = 0; i < this.ns; i++) {
      const f = this.fh(i), top = Math.min(this.fh(i + 1) - .38, H - .15), want = ov.floors && ov.floors[i], free = u => !busy.some(b => b[0] === i && Math.abs(b[1] - u) < b[2] + .35); let L0 = Array.isArray(want) ? want : null;
      if (!L0) { const n = want === undefined ? Math.max(1, Math.round(len / 2.7)) : want; L0 = []; for (let k = 0; k < n; k++) { const at = (k + .5) / n; if (want !== undefined || free(at * len)) L0.push([at]); } }
      for (const q of L0) { const ww = q[1] || W0.w || 1.05, h = q[2] || W0.h || (this.style === THIRTIES || this.style === POSTWAR ? 1.25 : 1.6), sill = q[3] ?? W0.sill ?? Math.max(.6, Math.min(.95, 2.45 - h)), uc = clamp(q[0] * len, ww / 2 + .08, len - ww / 2 - .08), v0 = f + sill, v1 = Math.min(v0 + h, top); if (v1 - v0 < .3) continue; const r = this.win(F, uc - ww / 2, uc + ww / 2, v0, v1, q[4] ? WT[q[4]] : t, { head: q[5] }); if (r) holes.push(r); if (!i && ov.basement && f > 1 && this.hi) { const b1 = f + sill - .75, b0 = .12; if (b1 - b0 > .5) { F.glass(uc - ww * .45, uc + ww * .45, b0, b1, .012, t, this.joinery, this.sd()); F.box(uc - ww * .45 - .1, uc + ww * .45 + .1, b1, b1 + .16, 0, .05, this.trimM, 'FLRTB'); for (const e of [-1, 1]) F.box(uc + e * (ww * .45 + .05) - .05, uc + e * (ww * .45 + .05) + .05, .02, b1, 0, .04, this.trimM, 'FLR'); } } }
      if (!i && ov.basement && f > 1) F.box(0, len, f - .22, f - .06, 0, .05, this.stone, 'FTB');
    }
    const up = ov.upperWall; this.fh0 = holes; if (up && up.from < this.ns) { const v = up.y || this.fh(up.from) - .1; F.wall(0, len, bot, v, m, holes); F.wall(0, len, v, H, this.tint(up.wall, up.wallColour), holes, hi > 1 ? .35 : 0); if (this.hi) F.box(0, len, v - .06, v + .06, 0, .05, this.trimM, 'FTB'); } else this.front2(F, len, bot, H, m, holes, hi > 1 ? .35 : 0);
    if (this.hi) { if (ov.band) for (let i = 1; i < this.ns; i++) F.box(0, len, this.fh(i) - .16, this.fh(i) - .02, 0, .04, ov.course ? paint(hex(ov.course), 170, 90) : this.stone, 'FTB'); if (ov.quoins) for (const e of [0, 1]) for (let v = .3, k = 0; v < H - .4; v += .3, k++) { const q = k & 1 ? .22 : .34; F.box(e ? len - q : 0, e ? len : q, v + .01, v + .29, 0, .03, this.stone, 'FLRTB'); } if (this.terr) this.pipe(F, .1, H); if (ov.pubwall && dr && this.doorAt && this.doorAt[0] === F) this.pubwall(F, len, H, holes); }
  }
  pipe(F, u, H) { const m = paint(this.gs & 1 ? BLACK : [92, 88, 82], 110); F.box(u, u + .075, .05, H - .15, .03, .105, m, 'FLR'); }
  /* floor heights: a raised ground floor in older houses */
  fh(i) { const lv = this.ov.levels; if (lv) return i < lv.length ? lv[i] : this.eaves; if (this.upper) return this.base + i * ((this.eaves - this.base) / this.ns); const g = this.shop ? 3.45 : 0; if (g) return i ? Math.min(g, this.eaves * .55) + (i - 1) * ((this.eaves - Math.min(g, this.eaves * .55)) / Math.max(1, this.ns - 1)) : 0; const f = this.ov.floor ?? (this.ov.door && this.ov.door.steps !== undefined ? .04 + this.ov.door.steps * .16 : undefined) ?? (this.style === VIC ? .22 + (this.gs % 3) * .1 : this.style === EDW ? .2 : .12); return f + i * ((this.eaves - f) / this.ns); }
  column(F, uc, ww, H, holes, from = 0, o = {}) { for (let i = from; i < this.ns; i++) { const f = this.fh(i), top = Math.min(this.fh(i + 1) - .42, f + (this.style === THIRTIES ? 2.15 : 2.42 - i * .06), H - .22), sill = f + (this.style === THIRTIES ? .92 : i ? .78 : .72); if (top - sill < .6) continue; const h = this.win(F, uc - ww / 2, uc + ww / 2, sill, top, o.t || this.winT(), o); if (h) holes.push(h); } }
  unit(F, a, b, H, holes, w, isFront, k, hi) {
    const s = this.style, uw = b - a, gs = this.gs, ns = this.ns, kerb = w[6] / 10, flip = (Math.round((this.X(w[0]) * F.ux + this.Y(w[1]) * F.uz) / Math.max(uw, 3)) + k) & 1, wt = this.winT();
    if (uw < 2.9) { this.column(F, (a + b) / 2, Math.min(1.1, uw - .7), H, holes); return; }
    const door = isFront, wide = uw > 8.2 && !this.terr, U = u => flip ? b - (u - a) : u, span = (c, ww) => [U(c) - ww / 2, U(c) + ww / 2];
    const bayOK = kerb > 2.2 && isFront && ns >= 1; let bayK = s === THIRTIES ? 2 : s === EDW ? (gs % 7 < 5 ? 2 : 1) : gs % 10 < 4 ? 1 : gs % 10 < 7 ? 2 : 0; if (!bayOK) bayK = 0; bayK = Math.min(bayK, ns);
    const list = wide ? [a + uw * .22, a + uw * .78] : [a + (uw + 1.55) / 2 + .1], mw = wide ? uw * .34 : uw - 2.15, dc = wide ? (a + b) / 2 : a + 1.05;
    if (door) this.door(F, U(dc), holes, hi, uw); else { const [p, q] = span(dc, .9), f = this.fh(0); const h = this.win(F, p, q, f + .75, Math.min(f + 2.2, H - .3), wt); if (h) holes.push(h); }
    for (const c of list) {
      const uc = U(c); let from = 0;
      if (bayK && mw > 1.7) { this.bay(F, uc, Math.min(mw + .3, s === THIRTIES ? 2.7 : 2.3), s === THIRTIES ? (gs % 4 ? 'round' : 'cant') : s === EDW ? (gs % 3 ? 'square' : 'cant') : gs % 5 ? 'cant' : 'square', bayK, H, hi); from = bayK; }
      const pair = mw > 2.2 && s !== THIRTIES && (gs >> 3) % 3; for (let i = from; i < ns; i++) this.floorWin(F, uc, i, H, holes, pair ? 2 : 1, s === THIRTIES ? Math.min(2.1, mw) : pair ? .95 : clamp(mw - .5, .9, 1.25), wt, i === 1 && gs % 5 === 2);
    }
    if (ns > 1 && uw > 3.6) for (let i = 1; i < ns; i++) this.floorWin(F, U(dc), i, H, holes, 1, s === THIRTIES ? 1.05 : .85, wt);
    if (isFront && (s === EDW || s === THIRTIES && gs % 5 < 3) && bayK === 2 && !this.flat && ns === 2 && mw > 1.7) for (const c of list) this.gablet(F, U(c), Math.min(mw + .3, 2.75), H);
  }
  floorWin(F, uc, i, H, holes, n, ww, wt, fancy) { const f = this.fh(i), t30 = this.style === THIRTIES, sill = f + (t30 ? .95 : i ? .78 : .7), top = Math.min(this.fh(i + 1) - .4, f + (t30 ? 2.15 : 2.45 - i * .08), H - .2); if (top - sill < .55) return; for (let k = 0; k < n; k++) { const c = uc + (k - (n - 1) / 2) * (ww + .32), h = this.win(F, c - ww / 2, c + ww / 2, sill, top, wt, { fancy }); if (h) holes.push(h); } }
  /* ground floor of a public house: a skin of brick or paint in front of the wall with arched openings. top; wall, colour; list of [at, width, sill, spring, rise, door]; ring, pier, band: colours; frame: joinery */
  pubfront(F, len, hi) {
    const o = this.ov.pubfront, D = .09, S = F.span(0, D, len, D), m = this.tint(o.wall || 'red', o.colour), rg = o.ring ? this.tint('orange', o.ring) : m, pr = o.pier && paint(hex(o.pier), 130, 60, this.seed & 255), fr = hex(o.frame || '#3a2a20'), T = o.top || 3.4, H = [], n = hi ? 6 : 3;
    o.list.forEach(([at, w, v0, vs, rise, door], j) => { const c = at * len, a = c - w / 2, b = c + w / 2, top = vs + rise, P = k => { const t = k / n * Math.PI / 2; return [Math.cos(t) * w / 2, vs + Math.sin(t) * rise]; }, R = k => { const t = k / n * Math.PI / 2; return [Math.cos(t) * (w / 2 + .24), vs + Math.sin(t) * (rise + .24)]; };
      H.push({ u0: a, u1: b, v0, v1: top }); for (const s of [1, -1]) { const q = []; for (let k = 0; k <= n; k++) { const t = P(k); q.push([c + s * t[0], t[1]]); } q.push([c + s * w / 2, top]); if (s > 0) q.reverse(); S.poly(q.flat(), 0, m); for (let k = 0; k < n; k++) { const [x0, y0] = P(k), [x1, y1] = P(k + 1), [X0, Y0] = R(k), [X1, Y1] = R(k + 1), q2 = [c + s * x0, y0, c + s * X0, Y0, c + s * X1, Y1, c + s * x1, y1]; S.poly(s > 0 ? q2 : [q2[6], q2[7], q2[4], q2[5], q2[2], q2[3], q2[0], q2[1]], .03, rg); } }
      if (door) { S.glass(a, b, v0, Math.min(vs, 2.3), -.06, W.DOORVIC, fr, 7 + j); S.glass(a, b, Math.min(vs, 2.3), top, -.06, W.SHOP, fr, 36, 4, 0); S.box(a, b, Math.min(vs, 2.3) - .04, Math.min(vs, 2.3) + .05, -.06, 0, paint(fr, 90), 'FTB'); } else { S.glass(a, b, v0, top, -.06, W.SHOP, fr, [36, 101, 38, 102][j & 3], 4, 0); const fm = paint(fr, 90), k = Math.max(1, Math.round(w / .95)); if (hi) { S.box(a, b, vs - .06, vs + .04, -.06, .0, fm, 'FTB'); for (let i = 1; i < k; i++) S.box(a + w * i / k - .04, a + w * i / k + .04, v0, top - .04 - (k > 1 ? rise * .25 : 0), -.06, 0, fm, 'FLR'); S.box(a - .06, b + .06, v0 - .12, v0, 0, .08, pr || fm, 'FLRTB'); } }
      if (pr) for (const s of [1, -1]) { const u = c + s * (w / 2 + .11); S.box(u - .11, u + .11, v0, vs, 0, .04, pr, 'FLR'); S.box(u - .15, u + .15, vs - .02, vs + .12, 0, .08, pr, 'FLRTB'); } });
    S.wall(0, len, this.bottom, T, m, H); S.side(0, this.bottom, T, -D, 0, -1, m); S.side(len, this.bottom, T, -D, 0, 1, m); S.box(0, len, T, T + .14, -D, .1, paint(hex(o.band || o.pier || '#3a3a3a'), 130), 'FLRTB'); if (o.foot) S.box(0, len, this.bottom, .3, 0, .03, paint(hex(o.foot), 110), 'FT');
  }
  /* stucco porch: arched opening with a moulded head and keystone, dark door set back, steps between sloping cheek walls */
  archDoor(F, uc, holes, hi) {
    const f = this.fh(0), c = hex((this.ov.door && this.ov.door.colour) || '#1c1d20'), m = paint(hex(this.ov.arch), 160, 130, this.seed & 255), R = .6, top = Math.min(f + 2.85, this.fh(1) - .3), sp = top - R, X = 1.05, D = f > .8 ? .5 : .16, yt = top + .22, n = hi > 1 ? 8 : 4, dep = .42, h = { u0: uc - R, u1: uc + R, v0: f - .02, v1: top }; holes.push(h); (this.doors ||= []).push(this.doorAt = [F, uc]);
    F.glass(uc - .49, uc + .49, f, Math.min(top, f + 2.55), -dep, W.DOORVIC, c, this.sd(), 42); for (const [a, b] of [[uc - R, uc - .49], [uc + .49, uc + R]]) F.rect(a, b, f, top, -dep, m, 130); if (top > f + 2.55) F.rect(uc - .49, uc + .49, f + 2.55, top, -dep, m, 110);
    F.side(uc - R, f, sp, -dep, D, 1, m, 70, 190); F.side(uc + R, f, sp, -dep, D, -1, m, 70, 190); F.level(f, uc - R, uc + R, -dep, D, 1, paint([150, 144, 132], 110), 120, 230);
    for (const s of [-1, 1]) F.box(s < 0 ? uc - X : uc + R, s < 0 ? uc - R : uc + X, this.bottom, yt, 0, D, m, s < 0 ? 'FL' : 'FR');
    const A = k => [uc + Math.cos(k / n * Math.PI) * R, sp + Math.sin(k / n * Math.PI) * R], B = k => [uc + Math.cos(k / n * Math.PI) * (R + .16), sp + Math.sin(k / n * Math.PI) * (R + .16)];
    for (let k = 0; k < n; k++) { const [a, b] = A(k), [e, g] = A(k + 1); F.poly([e, g, a, b, a, yt, e, yt], D, m); quad3(this.o, F.at(a, b, D), F.at(e, g, D), F.at(e, g, -dep), F.at(a, b, -dep), m, [0, 0, .2, 0, .2, 1, 0, 1], [190, 190, 70, 70]); const [p, q] = B(k), [r, t] = B(k + 1); F.poly([e, g, a, b, p, q, r, t], D + .06, m); }
    for (const s of [-1, 1]) F.box(uc + s * (R + .08) - .11, uc + s * (R + .08) + .11, sp - .14, sp, D, D + .1, m, 'FLRTB'); F.box(uc - .11, uc + .11, top - .06, yt + .02, D, D + .13, m, 'FLRTB'); F.box(uc - X - .1, uc + X + .1, yt, yt + .2, 0, D + .16, m, 'FLRTB'); F.level(yt, uc - X, uc + X, 0, D, 1, m);
    const ns = Math.max(1, Math.round(f / .18)), room = this.plot ? this.plot[0] / 10 - .5 - D : 3, tr = Math.min(.29, Math.max(.16, room / ns)), st = paint([168, 160, 146], 120, 120); for (let i = 0; i < ns; i++) F.box(uc - R - .05, uc + R + .05, this.bottom, f - i * f / ns, D + i * tr, D + (i + 1) * tr, st, 'FT', 235);
    if (f > .8) { const e = D + ns * tr; for (const s of [-1, 1]) { const u = uc + s * (R + .16), a = u - .12, b = u + .12, P = (q, d) => F.at(q, f + .55 - (d - D) / (e - D) * (f - .1), d), lo = d => q => F.at(q, this.bottom, d); plane3(this.o, [lo(D)(a), lo(e)(a), P(a, e), P(a, D)], m); plane3(this.o, [lo(e)(b), lo(D)(b), P(b, D), P(b, e)], m); quad3(this.o, P(a - .04, e), P(b + .04, e), P(b + .04, D), P(a - .04, D), m, [0, 0, .3, 0, .3, 2, 0, 2]); F.box(u - .19, u + .19, this.bottom, .95, e - .1, e + .28, m, 'FLRTK'); F.box(u - .24, u + .24, .95, 1.05, e - .15, e + .33, m, 'FLRTKB'); } }
  }
  door(F, uc, holes, hi, uw) {
    if (this.ov.arch && this.hi) return this.archDoor(F, uc, holes, hi);
    const ovd = this.ov.door || {}, s = ovd.type === 'panel' ? VIC : ovd.type === 'thirties' ? THIRTIES : ovd.type === 'modern' ? MODERN : this.style, f = this.fh(0), gs = this.gs, ww = ovd.w || (s === THIRTIES ? .98 : .92), c = ovd.colour ? hex(ovd.colour) : pick(this.r(), DOORS), t = s === VIC || s === EDW ? W.DOORVIC : s === THIRTIES ? W.DOOR30 : W.DOORMOD, fan = s === VIC || s === EDW ? .42 : 0, top = Math.min(f + 2.06 + fan, this.fh(1) - .25), u0 = uc - ww / 2, u1 = uc + ww / 2;
    if (!this.hi) { F.glass(u0, u1, f, top, .02, t, c, this.sd(), fan * 100); return; }
    (this.doors ||= []).push(this.doorAt = [F, uc]); const dep = ovd.porch === 'recess' ? .7 : ovd.porch ? .16 : s === VIC ? (gs % 3 ? .55 : .2) : s === EDW ? .7 : .45, ex = dep > .4 ? .14 : 0, h = { u0: u0 - ex, u1: u1 + ex, v0: f - .02, v1: top }; holes.push(h);
    F.glass(u0, u1, f, top, -dep, t, c, this.sd(), fan * 100); if (ex) { F.rect(u0 - ex, u0, f, top, -dep, this.trimM, 150); F.rect(u1, u1 + ex, f, top, -dep, this.trimM, 150); }
    F.side(h.u0, h.v0, h.v1, -dep, 0, 1, this.style === THIRTIES ? this.wall : this.trimM, 70, 215); F.side(h.u1, h.v0, h.v1, -dep, 0, -1, this.style === THIRTIES ? this.wall : this.trimM, 70, 215); F.level(h.v1, h.u0, h.u1, -dep, 0, -1, this.trimM, 40, 130);
    F.level(f, h.u0, h.u1, -dep, .02, 1, gs & 1 ? paint([96, 50, 40], 120) : paint([70, 70, 74], 110), 110, 230);               // quarry-tile porch floor
    F.box(h.u0 - .1, h.u1 + .1, this.bottom, f, 0, .32, this.stone, 'FLRT'); if (f > .28) F.box(h.u0 - .1, h.u1 + .1, this.bottom, f - .17, .32, .62, this.stone, 'FLRT');
    if (ovd.porch === 'columns') { const p = this.trimM, a = (h.u0 + h.u1) / 2 - 1.15, b = a + 2.3, y = Math.max(top + .15, 2.6), D = ovd.out || 1.25; F.box(a, b, y, y + .42, 0, D, p, 'FLRTB'); F.box(a - .08, b + .08, y + .42, y + .52, 0, D + .08, p, 'FLRT'); for (const u of [a + .05, a + .42, b - .64, b - .27]) F.box(u, u + .22, this.bottom, y, D - .3, D - .08, p, 'FLR'); }
    else if (hi > 1 && ovd.porch !== 'none' && ovd.porch !== 'recess' || hi > 1 && ovd.porch === 'recess' && s === VIC) {
      if (s === VIC && ovd.porch !== 'canopy') { const p = this.stone; F.box(h.u0 - .2, h.u0, f, top + .05, 0, .06, p, 'FLR'); F.box(h.u1, h.u1 + .2, f, top + .05, 0, .06, p, 'FLR'); F.box(h.u0 - .24, h.u1 + .24, top + .05, top + .3, 0, .09, p, 'FLRB'); F.box(h.u0 - .3, h.u1 + .3, top + .3, top + .39, 0, gs % 3 ? .2 : .42, p, 'FLRTB'); if (gs % 3 === 0) for (const u of [h.u0 - .2, h.u1 + .06]) F.box(u, u + .14, top - .1, top + .3, .09, .3, p, 'FLRB'); }
      else { const y = Math.min(top + .32, this.fh(1) - .1), tl = mat(L.CLAY, 104, 112, 114), d = s === EDW ? .95 : .6, a = h.u0 - .35, b = h.u1 + .35; quad3(this.o, F.at(a, y - .12, d), F.at(b, y - .12, d), F.at(b, y + .38, .02), F.at(a, y + .38, .02), tl, [0, 0, b - a, 0, b - a, d * 1.15, 0, d * 1.15]); F.box(a, b, y - .24, y - .12, 0, d - .04, paint(this.joinery, 110), 'FLRB'); if (s === EDW) for (const u of [a + .02, b - .12]) F.box(u, u + .1, this.bottom, y - .24, d - .16, d - .06, paint(this.joinery, 110), 'FLRK'); else for (const u of [a + .04, b - .12]) beam(this.o, F.at(u, y - .75, .05), F.at(u, y - .24, d - .1), .07, .07, paint(this.joinery, 110)); }
      F.box(h.u1 + (s === VIC ? .3 : .16), h.u1 + (s === VIC ? .3 : .16) + .16, f + 1.6, f + 1.84, 0, .07, paint(BLACK, 80), 'FLRTB');            // meter or letter box / lamp
    }
  }
  bay(F, uc, ww, kind, lv, H, hi, o = {}) {
    const from = o.from || 0, s = this.style, dep = o.proj ? o.proj : kind === 'round' ? .8 : kind === 'cant' ? .75 : .7, a = uc - ww / 2, b = uc + ww / 2, wt = s === THIRTIES ? this.winT() : s === EDW ? this.winT() : this.winT() === W.SASH22 ? W.SASH11 : this.winT(), P = kind === 'square' ? [[a, 0], [a, dep], [b, dep], [b, 0]] : kind === 'cant' ? [[a, 0], [a + dep * .8, dep], [b - dep * .8, dep], [b, 0]] : [[a, 0], [a + ww * .1, dep * .62], [a + ww * .32, dep], [b - ww * .32, dep], [b - ww * .1, dep * .62], [b, 0]];
    const tops = []; for (let i = 0; i < from; i++) tops.push([0, 0]); for (let i = from; i < lv; i++) { const f = this.fh(i); tops.push([f + (s === THIRTIES ? .9 : i ? .82 : .74), Math.min(f + (s === THIRTIES ? 2.15 : 2.42 - i * .1), this.fh(i + 1) - (i === lv - 1 && lv === this.ns ? .22 : .3))]); }
    const post = o.colour ? paint(hex(o.colour), 130, 40, this.seed & 255) : this.trimM, base = o.foot ? this.wall : o.panelWall ? this.tint(o.panelWall, o.panel) : o.colour ? post : this.wall, apron = o.panel ? o.panelWall ? this.tint(o.panelWall, o.panel) : paint(hex(o.panel), 210, 50) : o.colour ? post : s === THIRTIES ? (this.gs % 5 < 2 ? mat(L.CLAY, 128, 124, 122, 0, 0, this.seed & 255) : this.gs % 5 < 4 ? paint([232, 228, 216], 0, 40) : this.wall) : s === EDW && this.gs & 2 ? mat(L.CLAY, 128, 122, 120, 0, 0, this.seed & 255) : this.wall, topV = lv === this.ns ? H : Math.min(this.fh(lv) - .05, tops[lv - 1][1] + .34);
    for (let k = 0; k + 1 < P.length; k++) {
      const G = F.span(P[k][0], P[k][1], P[k + 1][0], P[k + 1][1]), l = G.len, pw = kind === 'round' ? .045 : .11, nar = l < .5;
      let v = from ? this.fh(from) + .12 : this.bottom; if (this.hi && !from && this.ov.basement && l > .9 && this.fh(0) > .8) G.glass(l * .15, l * .85, .12, this.fh(0) - .25, .012, this.winT(), this.joinery, this.sd());
      for (let i = from; i < lv; i++) {
        const [s0, s1] = tops[i]; G.rect(0, l, v, s0, 0, i ? apron : base); const n = l > 1.5 && kind !== 'round' && s !== THIRTIES ? (l > 2.2 ? 3 : 2) : 1, cw = (l - pw * 2 - (n - 1) * .1) / n;
        if (nar) G.rect(0, l, s0, s1, 0, post); else { if (this.hi) { G.box(0, pw, s0, s1, -.05, .0, post, 'FR'); G.box(l - pw, l, s0, s1, -.05, 0, post, 'FL'); for (let q = 0; q < n; q++) { const u = pw + q * (cw + .1); G.glass(u, u + cw, s0 + .02, s1, -.05, wt, this.joinery, this.sd()); if (q) G.box(u - .1, u, s0, s1, -.05, 0, post, 'FLR'); } } else { G.rect(0, l, s0, s1, 0, post); G.glass(pw, l - pw, s0, s1, .02, wt, this.joinery, this.sd()); } }
        if (this.hi) { G.box(-.03, l + .03, s0 - .07, s0 + .02, -.05, .06, post, 'FTB'); G.box(-.02, l + .02, s1, s1 + .2, -.02, .025, post, 'FB'); G.box(-.05, l + .05, s1 + .2, s1 + .28, 0, .09, post, 'FTB'); } else G.rect(0, l, s1, s1 + .28, .02, post); v = s1 + .2;
      }
      G.rect(0, l, v, topV, 0, lv === this.ns ? apron : post, 255, 200);
    }
    if (from) { const y = this.fh(from) + .12, Q = P.map(p => F.at(p[0], y, p[1])); plane3(this.o, Q.slice().reverse(), post, 120); if (this.hi) for (const u of [a + .25, b - .4]) { F.box(u, u + .15, y - .4, y, 0, .3, post, 'FLR'); } }
    if (o.top === 'pediment') { const n = 6, q = [a - .1, topV + .06, b + .1, topV + .06]; for (let k = 1; k < n; k++) q.push(b + .1 - (ww + .2) * k / n, topV + .06 + .75 * Math.sin(k / n * Math.PI)); F.poly(q, dep + .08, post); for (let k = 0; k < n; k++) { const h = i => i <= 0 || i >= n ? .06 : .06 + .75 * Math.sin(i / n * Math.PI), u = i => a - .1 + (ww + .2) * i / n; quad3(this.o, F.at(u(k), topV + h(k), dep + .1), F.at(u(k + 1), topV + h(k + 1), dep + .1), F.at(u(k + 1), topV + h(k + 1), 0), F.at(u(k), topV + h(k), 0), paint(LEAD, 120), [0, 0, 1, 0, 1, 1, 0, 1]); } }
    const pitch = lv < this.ns ? .62 : .02, rm = this.gs & 4 || lv < 1 ? paint(LEAD, 120) : this.roof.l === L.FELT ? mat(L.SLATE) : this.roof, O = P.map(p => [uc + (p[0] - uc) * 1.05, p[1] ? p[1] + .09 : 0]);
    if (o.top === 'spire') { const h = o.rise || 2.2, X = F.at(uc, topV + h, -.5), T0 = [O[0][0], -.9], T1 = [O[O.length - 1][0], -.9], R = [T0, ...O, T1]; for (let k = 0; k + 1 < R.length; k++) { const A = F.at(R[k][0], topV, R[k][1]), B = F.at(R[k + 1][0], topV, R[k + 1][1]), l = Math.hypot(R[k + 1][0] - R[k][0], R[k + 1][1] - R[k][1]); if (l > .02) quad3(this.o, A, B, X, X, this.roof, [0, 0, l, 0, l / 2, h * 1.1, l / 2, h * 1.1]); } if (this.hi) beam(this.o, F.at(uc, topV + h - .05, -.5), F.at(uc + .001, topV + h + .5, -.5), .05, .05, paint(LEAD, 120)); }
    else if (lv < this.ns) for (let k = 0; k + 1 < O.length; k++) { const p = O[k], q = O[k + 1], A = F.at(p[0], topV, p[1]), B = F.at(q[0], topV, q[1]), C = F.at(uc + (q[0] - uc) * .55, topV + pitch, .0), D = F.at(uc + (p[0] - uc) * .55, topV + pitch, .0); quad3(this.o, A, B, C, D, rm, [0, 0, 1, 0, 1, 1, 0, 1]); }
    else plane3(this.o, O.map(p => F.at(p[0], topV, p[1])), rm);
  }
  /* small front gable over a two-storey bay */
  gablet(F, uc, ww, H, o = {}) {
    const rise = ww * (o.gable === true ? .55 : .42), d0 = .82, a = uc - ww / 2, b = uc + ww / 2, back = Math.min(3.2, rise / .55 + .3), j = paint(this.joinery, 110), k = this.gs % 3, m = o.gableWall || o.colour ? paint(hex(o.gableWall || o.colour), 0, 40) : k === 0 ? paint([234, 230, 218], 0, 40) : k === 1 ? mat(L.CLAY, 128, 122, 120) : mat(L.PEBBLE, 178, 174, 166);
    const A = F.at(a, H, d0), B = F.at(b, H, d0), T = F.at(uc, H + rise, d0), Tb = F.at(uc, H + rise, -back), Ab = F.at(a, H, -.1), Bb = F.at(b, H, -.1);
    F.poly([a, H, b, H, uc, H + rise], d0 - .05, m); F.level(H, a, b, 0, d0, -1, j, 150);
    const l = Math.hypot(ww / 2, rise), O = .1; quad3(this.o, A, T, Tb, Ab, this.roof, [d0, 0, d0, l, -back, l, 0, 0].map(v => v)); quad3(this.o, T, B, Bb, Tb, this.roof, [d0, l, d0, 0, 0, 0, -back, l]);
    if (o.studs && this.hi) { const c = paint(hex(o.studs), 120, 30), z = d0 - .03, B2 = (u0, v0, u1, v1) => beam(this.o, F.at(u0, H + v0, z), F.at(u1, H + v1, z), .05, .15, c); B2(uc, .1, uc, rise - .15); B2(a + .25, .12, b - .25, .12); for (const q of [-1, 1]) B2(uc + q * .1, .2, uc + q * ww * .23, rise * .5); }
    if (this.hi) { beam(this.o, F.at(a - .08, H - .1, d0 + .03), F.at(uc, H + rise - .04, d0 + .03), .06, .2, j); beam(this.o, F.at(uc, H + rise - .04, d0 + .03), F.at(b + .08, H - .1, d0 + .03), .06, .2, j); if (k === 0 && !o.colour && this.hi > 1) for (let i = -2; i <= 2; i++) { const u = uc + i * ww * .16, h = rise * (1 - Math.abs(i) * .32) - .12; if (h > .15) F.box(u - .05, u + .05, H, H + h, d0 - .05, d0 - .02, paint([44, 38, 34], 150), 'FLR'); } beam(this.o, Tb, F.at(uc, H + rise, d0 + .04), .2, .08, clayOf(this.roof)); }
  }

  back(F, len, bot, H, hi, m) {
    if (this.ov.belfry) { this.nave(F, len, H, m); F.wall(0, len, bot, H, m, [], 0); return; }
    if (len > 5 && this.ns > 1 && !this.rear) { if (this.style === POSTWAR) return this.flats(F, len, bot, H, hi, m, false); if (this.style === MODERN) return this.modern(F, len, bot, H, hi, m, false); }
    if ((this.style === POSTWAR || this.style === MODERN) && len > 2 && len <= 5 && !this.rear) { const h = []; this.column(F, len / 2, Math.min(1.2, len - .9), H, h); F.wall(0, len, bot, H, m, h, hi && !this.par ? .3 : 0); return; }
    if (this.ns > 2 && len > 9 && !this.rear) {                 // long side of a tall block: windows stand over one another in rows
      const n = Math.max(2, Math.round(len / 3.3)), cw = len / n; for (let k = 0; k < n; k++) { const ww = [1.1, 1.1, .7, 1.5][Math.floor(this.r() * 4)], h = ww < 1 ? 1 : 1.35; if (this.r() < .1) continue; for (let i = 0; i < this.ns; i++) { const f = this.fh(i), top = Math.min(f + 2.2, H - .2, this.fh(i + 1) - .3), uc = (k + .5) * cw; if (top - h > this.base) this.win(F, uc - ww / 2, uc + ww / 2, top - h, top, this.winT(), { flat: 1 }); } }
      F.wall(0, len, bot, H, m, [], hi && !this.par ? .3 : 0); return;
    }
    const n = Math.max(1, Math.round(len / 3.9)), cw = len / n; if (H > 2.5) for (let i = 0; i < this.ns; i++) for (let k = 0; k < n; k++) { if (this.r() > (len < 5.5 ? .62 : .72)) continue; const f = this.fh(i), ww = pick(this.r(), [.9, 1.1, 1.5, .6]), h = ww < .7 ? .9 : 1.25, top = Math.min(f + 2.15, H - .2, this.fh(i + 1) - .3), uc = (k + .3 + this.r() * .4) * cw; if (uc - ww / 2 < .3 || uc + ww / 2 > len - .3 || top - h < this.base) continue; this.win(F, uc - ww / 2, uc + ww / 2, top - h, top, this.r() < .5 ? W.UPVC : this.winT(), { flat: 1 }); }
    F.wall(0, len, bot, H, m, [], hi && !this.par ? .3 : 0);
  }

  flats(F, len, bot, H, hi, m, isFront) {
    const gs = this.gs, holes = [], nU = Math.max(1, Math.round(len / 6.2)), uw = len / nU, conc = paint([206, 202, 192], 0, 120), pan = pick((gs % 97) / 97, [[214, 210, 200], [120, 140, 150], [150, 80, 60], [96, 118, 104], [226, 222, 212]]), bal = gs % 5 < 3 && this.ns > 1 && isFront && len > 9, band = gs % 4 === 0, ent = isFront ? Math.min(nU - 1, nU >> 1) : -1;
    for (let k = 0; k < nU; k++) {
      const a = k * uw, fl = k & 1, X = (p, q) => fl ? [a + uw - q, a + uw - p] : [a + p, a + q];
      for (let i = 0; i < this.ns; i++) {
        const f = this.fh(i), v1 = Math.min(f + 2.25, H - .18), v0 = v1 - 1.35;
        if (k === ent && !i) { const [p, q] = X(uw * .5 - .9, uw * .5 + .9); (this.doors ||= []).push(this.doorAt = [F, (p + q) / 2]); const h = { u0: p, u1: q, v0: f - .02, v1: f + 2.3 }; if (this.hi) { holes.push(h); F.reveal(p, q, h.v0, h.v1, .5, conc); F.glass(p, q, h.v0, h.v1, -.5, W.DOORMOD, [72, 74, 78], this.sd()); F.box(p - .4, q + .4, f + 2.4, f + 2.58, 0, 1.3, conc, 'FLRTB'); } else F.glass(p, q, h.v0, h.v1, .02, W.DOORMOD, [72, 74, 78], this.sd()); continue; }
        if (uw < 3) { const h = this.win(F, a + uw / 2 - .5, a + uw / 2 + .5, v0, v1, W.UPVC); if (h) holes.push(h); continue; }
        if (bal && i && uw > 4) {
          const [p, q] = X(.5, .5 + Math.min(2.7, uw * .5)), h = { u0: p + .1, u1: q - .1, v0: f + .03, v1: f + 2.2 }; if (this.hi) { holes.push(h); F.reveal(h.u0, h.u1, h.v0, h.v1, .09, conc, false); F.glass(h.u0, h.u1, h.v0, h.v1, -.09, W.MODERN, WHITE, this.sd()); } else F.glass(h.u0, h.u1, h.v0, h.v1, .02, W.MODERN, WHITE, this.sd());
          F.box(p, q, f - .16, f, 0, 1.15, conc, 'FLRTB'); const pm = paint(pan, 130, 0); F.box(p, q, f + .02, f + 1.02, 1.08, 1.13, pm, 'FKT'); F.box(p, p + .05, f + .02, f + 1.02, 0, 1.13, pm, 'LRT'); F.box(q - .05, q, f + .02, f + 1.02, 0, 1.13, pm, 'LRT'); if (this.hi) F.box(p - .02, q + .02, f + 1.02, f + 1.07, 1.06, 1.15, paint([70, 72, 74], 90), 'FTBK');
        } else { const [p, q] = X(uw * .1 + .2, Math.min(uw * .1 + 2.3, uw * .56)), h = this.win(F, p, q, v0, v1, W.UPVC); if (h) holes.push(h); if (gs % 5 === 1 && i) F.rect(p, q, v0 - .85, v0 - .1, .012, paint(pan, 0, 60)); }
        const [p, q] = X(uw * .68, uw * .68 + 1.05), h = this.win(F, p, q, v0 + .25, v1, W.UPVC); if (h) holes.push(h);
      }
    }
    F.wall(0, len, bot, H, m, holes, hi > 1 && !this.par ? .3 : 0); if (band && hi) for (let i = 1; i <= this.ns; i++) F.box(0, len, this.fh(i) - .2, this.fh(i) - .02, 0, .02, conc, 'FTB'); if (hi > 1) for (let k = 1; k < nU; k += 2) this.pipe(F, k * uw - .04, H);
  }
  modern(F, len, bot, H, hi, m, isFront) {
    const gs = this.gs, holes = [], nU = Math.max(1, Math.round(len / 4.1)), uw = len / nU, fr = this.ov.style ? this.joinery : gs & 1 ? [58, 61, 66] : [40, 42, 45], office = !this.ov.style && gs % 3 === 0 && this.ns > 1, clad = gs % 4 === 0 ? mat(L.BROWN, 120, 96, 80, 0, 200) : paint([86, 90, 96], 120), topClad = !this.ov.style && this.ns > 2 && gs % 3 === 1;
    if (len < 1.8) { F.wall(0, len, bot, H, m); return; } const tv = topClad ? this.fh(this.ns - 1) : 1e9;
    for (let k = 0; k < nU; k++) for (let i = 0; i < this.ns; i++) {
      const a = k * uw, f = this.fh(i), v1 = Math.min(f + 2.35, H - .2), bal = !office && (!this.ov.style || this.ov.balconies) && i && k % 2 === (gs >> 4) % 2 && uw > 3, ww = office ? uw - .7 : bal ? Math.min(2.4, uw - .8) : Math.min(1.25, uw - .7), uc = a + uw / 2 + (office || bal ? 0 : (i + k) % 2 ? .25 : -.25), v0 = office ? f + .75 : bal ? f + .04 : (gs >> 2) % 3 ? f + .85 : f + .4; if (ww < .4) continue;
      if (isFront && !i && k === (nU >> 1)) { const p = a + uw / 2 - .85, q = p + 1.7; (this.doors ||= []).push(this.doorAt = [F, p + .85]); if (this.hi) { holes.push({ u0: p, u1: q, v0: f - .02, v1: f + 2.4 }); F.reveal(p, q, f - .02, f + 2.4, .35, m); F.glass(p, q, f - .02, f + 2.4, -.35, W.DOORMOD, fr, this.sd()); F.box(p - .3, q + .3, f + 2.5, f + 2.62, 0, 1.1, clad, 'FLRTB'); } else F.glass(p, q, f, f + 2.4, .02, W.DOORMOD, fr, this.sd()); continue; }
      const h = this.win(F, uc - ww / 2, uc + ww / 2, v0, v1, W.MODERN, { c: fr, dep: .14, office }); if (h) holes.push(h);
      if (!office && !bal && !this.ov.style && gs % 5 < 2) F.rect(uc + ww / 2 + .02, uc + ww / 2 + .55, v0, v1, .012, clad, 240);
      if (bal) { const p = uc - 1.45, q = uc + 1.45; F.box(p, q, f - .2, f - .02, 0, 1.35, paint([176, 176, 174], 150), 'FLRTB'); const G = F.span(p, 1.32, q, 1.32); G.glass(0, G.len, f, f + 1.08, 0, W.BALU, fr, this.sd()); if (this.hi) { F.back(p, q, f, f + 1.08, 1.31, paint([150, 164, 166], 60)); for (const [u, dir] of [[p, 1], [q, -1]]) { const S = dir > 0 ? F.span(p, 0, p, 1.32) : F.span(q, 1.32, q, 0); S.glass(0, S.len, f, f + 1.08, 0, W.BALU, fr, this.sd()); } F.box(p - .02, q + .02, f + 1.08, f + 1.13, 1.28, 1.35, paint(fr, 80), 'FTBK'); } }
    }
    if (topClad) { F.wall(0, len, bot, tv, m, holes); F.wall(0, len, tv, H, clad, holes); } else F.wall(0, len, bot, H, m, holes);
  }

  parade(F, len, bot, H, w, hi, m, isFront) {
    const gs = this.gs, holes = [], shop = this.shop && (w[6] < 90 || this.ov.fins) && len > (this.ov.wrap || this.ov.fins ? 1.3 : 2.4), nU = this.ov.shops && isFront ? this.ov.shops.length : Math.max(1, Math.round(len / 5.6)), part = isFront && this.ov.shopTo || 1, uw = len * part / nU, off = part < 1 && this.ov.shopFrom ? len * this.ov.shopFrom : 0, g = shop ? Math.min(this.ov.sh || 3.45, H - .25) : 0; if (shop) {
      const c = isFront && this.ov.colonnade, deep = c && c.deep; if (deep) { this.arcade(F, len, bot, w, hi, c, nU); holes.push({ u0: 0, u1: len, v0: bot, v1: c.top }); }
      const main = isFront || this.ov.wrap ? 0 : 50; if (!deep) for (let i = 0; i < nU; i++) this.shopfront(F, off + i * uw, off + (i + 1) * uw, bot, g, this.sn + (this.un = (this.un ?? -1) + 1), hi, w, main ? -1 : i, isFront ? undefined : this.flank(w)); if (!deep) holes.push({ u0: off, u1: off + len * part, v0: bot, v1: g });
    }
    const OB = isFront && this.ov.bays || [], busy = []; for (const b of OB) { const fr = shop ? Math.max(1, b.from || 1) : b.from || 0, ww = Math.min(b.w || 2.5, len - .3), uc = clamp(b.at * len, ww / 2 + .1, len - ww / 2 - .1), n = Math.min(b.floors > fr ? b.floors : fr + (b.floors || 1), this.ns); if (n <= fr) continue; this.bay(F, uc, ww, b.kind || 'cant', n, H, hi, { ...b, from: fr }); for (let i = fr; i < n; i++) busy.push([i, uc, ww / 2]); if (b.gable) this.gablet(F, uc, Math.min(ww + .45, 4), H, b); }
    const taken = (i, u) => busy.some(b => b[0] === i && Math.abs(b[1] - u) < b[2] + .25);
    if (this.ov.fins) this.fins(F, len, H, holes, m); else for (let i = shop && part === 1 ? 1 : 0; i < this.ns; i++) {
      const pf = isFront && this.ov.floors && this.ov.floors[i], pw = this.ov.windows || {}; if (pf !== undefined && pf !== false && isFront && this.ov.floors) { const L0 = Array.isArray(pf) ? pf : Array.from({ length: pf }, (_, k) => [(k + .5) / pf]); for (const q of L0) { const ww = q[1] || pw.w || 1.05, h = q[2] || pw.h || 1.6, y = this.fh(i) + (q[3] ?? pw.sill ?? .8), uc = clamp(q[0] * len, ww / 2 + .08, len - ww / 2 - .08), y1 = Math.min(y + h, this.fh(i + 1) - .35, H - .15), r = y1 - y > .3 && !taken(i, uc) && this.win(F, uc - ww / 2, uc + ww / 2, y, y1, q[4] ? WT[q[4]] : this.winT(), { head: q[5] }); if (r) holes.push(r); } continue; }
      const f = this.fh(i), v0 = f + .85, v1 = Math.min(this.fh(i + 1) - .45, f + 2.45 - i * .1, H - .25); if (v1 - v0 < .6) continue; const n = Math.max(1, Math.round(len / 2.35)), cw = len / n, own = isFront && (this.ov.windows || {}).w, trip = gs % 7 === 0;
      for (let k = 0; k < n; k++) { const ww = own ? Math.min(own, cw - .5) : trip ? 1.6 : 1.02, uc = (k + .5) * cw; if (cw < ww + .3 || taken(i, uc)) continue; const h = this.win(F, uc - ww / 2, uc + ww / 2, v0, v1, this.winT(), { fancy: i === 1 && gs % 3 === 0 }); if (h) holes.push(h); }
    }
    if (isFront) this.front2(F, len, bot, H, m, holes, 0); else F.wall(0, len, bot, H, m, holes);
    if (isFront && hi && this.ov.lines) { const L0 = this.ov.lines, q = paint(hex(L0.colour), 170, 40); for (const [y, h] of L0.at) F.box(0, len, y, y + h, 0, .06, q, 'FTB'); }
    if (isFront && hi && (this.ov.brackets || this.ov.pipe)) this.pub(F, len, H, hi);
    if (isFront && hi && this.ov.pubwall) this.pubwall(F, len, H, holes);
    if (this.hi && H > 5 && !(isFront && (this.ov.mansard || this.ov.gables))) { if (gs % 3 !== 1) F.box(0, len, H - this.par - .24, H - this.par - .02, 0, .13, this.stone, 'FLRTB'); if (gs % 4 === 2 && this.ns > 2) F.box(0, len, this.fh(2) + .5, this.fh(2) + .62, 0, .05, this.stone, 'FTB'); if (gs % 5 === 0 && this.flat && len > 5) { const c = len / 2, t = H + .07; F.poly([c - 1.5, t, c + 1.5, t, c + .9, t + .75, c - .9, t + .75], -.02, m); F.box(c - .95, c + .95, t + .75, t + .85, -.2, .06, this.stone, 'FLRTB'); F.rect(c - .55, c + .55, t + .12, t + .55, 0, this.stone); } }
    if (hi > 2 && this.seed & 1) this.pipeUp(F, len - .16, g + .1, H);
  }
  /* what hangs on the wall of an old public house: copper lanterns [at, y], baskets [at, y], an empty sign bracket [at, y], little hoods over the windows, a gabled hood on the door */
  pubwall(F, len, H, holes) {
    const o = this.ov.pubwall, bk = paint([26, 26, 28], 110), cu = paint([176, 104, 66], 70), gl = paint([196, 190, 168], 60), gn = paint([52, 62, 34], 220, 60), dk = this.doorAt && this.doorAt[0] === F ? this.doorAt[1] : -9;
    if (o.hoods) for (const h of holes) { const c = (h.u0 + h.u1) / 2; if (Math.abs(c - dk) < .3) continue; quad3(this.o, F.at(h.u0 - .15, h.v1 + .1, .3), F.at(h.u1 + .15, h.v1 + .1, .3), F.at(h.u1 + .15, h.v1 + .3, .01), F.at(h.u0 - .15, h.v1 + .3, .01), bk, [0, 0, 1, 0, 1, .4, 0, .4]); F.box(h.u0 - .15, h.u1 + .15, h.v1 + .05, h.v1 + .1, 0, .3, bk, 'FLRB'); F.box(h.u0 - .1, h.u1 + .1, h.v0 - .09, h.v0, 0, .1, bk, 'FLRTB'); }
    for (const [t, y] of o.lanterns || []) { const u = t * len; F.box(u - .02, u + .02, y - .1, y - .05, 0, .3, bk, 'LRTB'); F.box(u - .1, u + .1, y, y + .36, .2, .4, gl, 'FLRB'); for (const e of [-1, 1]) F.box(u + e * .1 - .012, u + e * .1 + .012, y - .02, y + .38, .39, .41, bk, 'FLR'); F.box(u - .14, u + .14, y + .36, y + .42, .16, .44, cu, 'FLRTB'); F.box(u - .08, u + .08, y + .42, y + .56, .22, .38, cu, 'FLRT'); F.box(u - .02, u + .02, y + .56, y + .7, .28, .32, cu, 'FLR'); }
    for (const [t, y] of o.baskets || []) { const u = t * len; F.box(u - .015, u + .015, y + .5, y + .53, 0, .32, bk, 'LRTB'); F.box(u - .2, u + .2, y - .02, y + .1, .1, .5, bk, 'FLRB'); F.box(u - .17, u + .17, y + .1, y + .24, .13, .47, gn, 'FLRT'); }
    if (o.bracket) { const u = o.bracket[0] * len, y = o.bracket[1]; beam(this.o, F.at(u, y, 0), F.at(u + .001, y + .05, 1.25), .035, .035, bk); beam(this.o, F.at(u, y - 1, 0), F.at(u + .001, y, .75), .025, .025, bk); beam(this.o, F.at(u, y + 1.1, 0), F.at(u + .001, y + .04, 1.0), .02, .02, bk); }
    if (o.gable && dk > 0) { const y = o.gable, w = .85; F.poly([dk - w, y, dk + w, y, dk, y + .52], .42, bk); for (const e of [-1, 1]) { const P = [F.at(dk + e * w, y, .46), F.at(dk + e * w, y, 0), F.at(dk, y + .56, 0), F.at(dk, y + .56, .46)]; quad3(this.o, ...(e > 0 ? P : [P[1], P[0], P[3], P[2]]), bk, [0, 0, 1, 0, 1, 1, 0, 1]); F.box(dk + e * .72 - .1, dk + e * .72 + .1, .3, y, 0, .16, bk, 'FLR'); F.box(dk + e * .72 - .14, dk + e * .72 + .14, 0, .34, 0, .22, this.stone, 'FLRT'); } }
  }
  /* a public house from its photograph: deep bracketed eaves, a downpipe between the pairs of windows, its name and its sign */
  pub(F, len, H, hi) {
    const v = this.ov; if (v.brackets) { const m = paint(hex(v.brackets), 150, 40, 3); F.box(-.1, len + .1, H - .16, H + .04, 0, .5, m, 'FLRB'); F.box(0, len, H - .42, H - .16, 0, .05, m, 'FB'); for (let u = .12; u < len - .1; u += .48) { F.box(u, u + .1, H - .4, H - .16, .05, .42, m, 'FLR'); F.box(u, u + .1, H - .6, H - .4, .05, .16, m, 'FLRB'); } }
    if (v.pipe) F.box(v.pipe * len - .05, v.pipe * len + .05, 3.5, H - .2, .02, .12, paint(BLACK, 110), 'FLR');
  }
  inn(F, len, isFront) {
    const s = this.ov.inn, S = SIGNS[s.name], bd = s.board ? hex(s.board) : S[2], fg = s.letters ? hex(s.letters) : S[3], sd = this.seed & 255;      // name on the fascia, painted sign on its bracket
      if (s.y && len > 5) F.glass(s.from || 0, s.to || len, s.y, s.y + .62, .1, W.SIGN, bd, sd, s.name, S[5], .1, fg[0] * 65536 + fg[1] * 256 + fg[2]);
      if (s.hang && isFront) hangSign(F, s.hang[0] * len, s.hang[1], .85, bd, sd, s.icon || 4);
  }
  pipeUp(F, u, a, H) { F.box(u, u + .08, a, H - .1, .02, .1, paint([60, 60, 60], 110), 'FLR'); }
  /* the side of a corner shop carries the name of the shop at that corner */
  flank(w) { const S = this.ov.shops, f = this.front; if (!S || !S.length || !f) return -1; const d = (a, b, c, e) => Math.hypot(a - c, b - e), m = [(w[0] + w[2]) / 2, (w[1] + w[3]) / 2]; return d(...m, f[0], f[1]) < d(...m, f[2], f[3]) ? 0 : S.length - 1; }
  shopfront(F, a, b, bot, g, n, hi, w, k0, side) {
    const ks = side ?? k0, s0 = this.ov.shops && this.ov.shops[ks], rep = s0 >= 1000 && side === undefined, so = s0 >= 1000 ? s0 - 1000 : s0, idx = this.local(so >= 0 ? so : (n * 43) % 117), S = SIGNS[idx], kind = S[1], fin = S[5], sf = (this.ov.sf && ks >= 0 && this.ov.sf[ks]) || [], board = sf[0] ? hex(sf[0]) : S[2], blum = board[0] * .3 + board[1] * .59 + board[2] * .11, own = sf[1] ? hex(sf[1]) : !sf[0] ? S[3] : blum > 140 ? [34, 34, 38] : [240, 234, 214], let2 = sf[0] ? own : S[4], r = rng(n * 911 + (this.seed & 255)), uw = b - a, closed = S[0] === 'Lease of Life' || r() < 0, modern = fin === 2 || !(this.gs % 3) && r() < .5, LC = own[0] * 65536 + own[1] * 256 + own[2], lum = (board[0] * .3 + board[1] * .59 + board[2] * .11);
    const fr = sf[2] ? hex(sf[2]) : modern ? pick(r(), [[200, 202, 204], [58, 60, 64], [236, 236, 234]]) : lum > 190 ? [board[0] * .86, board[1] * .86, board[2] * .86] : r() < .75 || this.ov.fd && lum < 110 ? board : WHITE, fm = paint(fr, 95, 40), fd = this.ov.fd || .62, fv0 = g - .1 - fd, fv1 = g - .1, bd = this.ov.blackEdge && hex(this.ov.blackEdge), pil = bd ? .42 : .24, stall = modern ? .12 : .52, door = pick(r(), [0, 1, 1, 2]);
    const F2 = F, sd = n * 13 + 5; let seed = sd & 255; for (let k = 0; k < 40 && dim(seed); k++) seed = seed + 37 & 255;      // no shop is black by day
    if (!this.hi) { F.glass(a + pil, b - pil, .15, fv0, .02, W.SHOP, fr, seed, kind, closed); if (rep) F.rect(a, b, fv0, fv1, .06, paint(board, 110)); else F.glass(a, b, fv0, fv1, .06, W.SIGN, board, seed, idx, fin, .06, LC); F.rect(a, a + pil, bot, fv0, .02, fm); F.rect(b - pil, b, bot, fv0, .02, fm); F.rect(a, b, bot, .15, .01, fm); F.rect(a, b, fv1, g, .03, fm); return; }
    // pilasters with consoles, fascia tipped forward, cornice
    const dark = this.ov.fd && lum < 110, pm = bd ? mat(L.BROWN, 120, 116, 104, 150) : modern && !dark ? (this.wall) : lum > 190 || r() < (dark ? .4 : .5) ? this.stone : fm; for (const [p, q] of [[a, a + pil], [b - pil, b]]) { F.box(p, q, bot, fv0 + .02, -.1, .07, pm, 'FLR'); F.box(p - .0, q + .0, bot, .32, .07, .1, pm, 'FLRT'); if (bd) continue; if (!modern) { F.box(p + .02, q - .02, fv0 - .02, fv1 + .06, .05, .24, pm, 'FLRTB'); F.box(p + .05, q - .05, fv0 - .16, fv0 - .02, .05, .15, pm, 'FLRB'); } else F.box(p, q, fv0, fv1 + .04, 0, .1, pm, 'FLR'); }
    const fa = a + pil, fb = b - pil, tip = fin === 2 ? .16 : .1, tb = fin === 2 ? .22 : .16, bm = paint(board, 110); if (bd) { const bk = paint(bd, 90, 60), p = a - .05, q = b + .05; F.glass(p, q, fv0, fv1, tip, W.SIGN, board, seed, idx, fin, tip, LC); F.level(fv0, p, q, -.1, tip, -1, bk, 60, 160); F.box(p, q, fv0 - .05, fv0 + .05, 0, tip + .03, bk, 'FLRTB'); F.box(p, q, fv1 - .06, fv1 + .06, 0, tip + .06, bk, 'FLRTB'); } else if (rep) quad3(this.o, F.at(fa, fv0, tip), F.at(fb, fv0, tip), F.at(fb, fv1, tb), F.at(fa, fv1, tb), bm, [0, 0, fb - fa, 0, fb - fa, .62, 0, .62]); else F.glass(fa, fb, fv0, fv1, tip, W.SIGN, board, seed, idx, fin, tb, LC); if (!bd) { F.rect(fa, fb, fv0, fv1, 0, bm); F.level(fv0, fa, fb, -.1, tip, -1, bm, 60, 160); F.level(fv1, fa, fb, 0, tb, 1, bm); }
    if (!modern) { F.box(a, b, fv1, fv1 + .1, 0, .3, fm, 'FLRTB'); F.level(fv1 + .101, a, b, 0, .29, 1, paint(LEAD, 120)); } else F.box(a, b, fv1, g, 0, .05, fm, 'FTB'); if (!modern) F.rect(a, b, fv1 + .1, g, 0, this.wall);
    // glazing
    const D = -.12, dw = 1.0, head = 2.32, total = fb - fa; let d0 = door === 0 ? fa + .1 : door === 2 ? fb - .1 - dw : (fa + fb) / 2 - dw / 2, rec = r() < .55 && total > 3 ? .85 : .12; if (kind === 4) { rec = .3; }
    const sm = sf[3] ? paint(hex(sf[3]), 120, 60) : modern ? fm : r() < .4 ? mat(L.ORANGE, 150, 150, 150, 90) : fm, pane = (p, q) => {
      if (q - p < .25) { F.box(p, q, bot, fv0, D, D + .04, fm, 'F'); return; }
      F.box(p, q, bot, stall, D, -.02, sm, 'FT'); F.box(p, q, stall, stall + .07, D - .02, .03, fm, 'FTB'); const n2 = Math.max(1, Math.round((q - p) / (kind === 4 ? .8 : modern ? 2.4 : 1.35))), cw = (q - p) / n2, tr = (!modern || kind === 4) && fv0 > head + .2; F.glass(p, q, stall + .07, tr ? head : fv0, D, W.SHOP, fr, seed, kind, closed);
      if (tr) { F.glass(p, q, head + .06, fv0, D, kind === 4 ? W.LEADED : W.SHOP, fr, seed, kind, closed); F.box(p, q, head, head + .06, D, D + .07, fm, 'FTB'); } for (let k = 0; k <= n2; k++) { const u = clamp(p + k * cw - .025, p, q - .05); F.box(u, u + .05, stall, fv0, D, D + .06, fm, 'FLR'); }
      if (!modern && !closed && hi > 2) F.level(stall + .07, p, q, D - .5, D, 1, paint([180, 170, 150], 0), 160);
    };
    pane(fa, d0); pane(d0 + dw, fb);
    const dd = D - rec + .12; if (rec > .4) { for (const [p, q, s] of [[d0, 0, 1], [d0 + dw, 0, -1]]) { const sp = s > 0 ? .0 : 0; F.side(p + sp, bot, stall, dd, D, s, sm, 90, 220); const G = s > 0 ? F.span(p, dd, p, D) : F.span(p, D, p, dd); /* faces the doorway */ const I = s > 0 ? F.span(p, D, p, dd) : F.span(p, dd, p, D); I.glass(0, I.len, stall, fv0, 0, W.SHOP, fr, seed, kind, closed); } }
    else { F.side(d0, bot, fv0, dd, D, 1, fm, 120); F.side(d0 + dw, bot, fv0, dd, D, -1, fm, 120); }
    F.glass(d0, d0 + dw, .03, 2.12, dd, W.DOORGLASS, fr, seed, kind, closed); F.box(d0, d0 + dw, 2.12, 2.2, dd, dd + .05, fm, 'FTB'); F.glass(d0, d0 + dw, 2.2, fv0, dd, W.SHOP, fr, seed, kind, closed); F.level(.03, d0, d0 + dw, dd, .0, 1, paint([92, 90, 86], 100), 90, 230); F.box(d0, d0 + dw, bot, .03, -.05, 0, paint([92, 90, 86], 100), 'F'); F.level(fv0, fa, fb, dd, .02, -1, fm, 60);
    if (hi < 2) return;
    // goods against the shop wall, only where a photograph shows them: crates and tubs under half a metre deep
    if (this.ov.goods && k0 >= 0) { const G = [[196, 40, 36], [40, 110, 60], [36, 84, 160], [222, 160, 40], [150, 104, 62], [210, 208, 200]], gr = rng(n * 577 + 3); for (const [p, q] of [[fa, d0], [d0 + dw, fb]]) for (let u = p + .1; u + .5 < q; u += .62) { if (gr() < .3) continue; const h = .32 + gr() * .55, c = pick(gr(), G), t = pick(gr(), G); F.box(u, u + .5, bot, h, .04, .46, paint(c, 150, 60), 'FLRT'); F.box(u + .06, u + .44, h, h + .12, .1, .4, paint(t, 190, 90), 'FLRT'); } }
    // awning
    const ar = r(); if (this.ov.sf && (k0 >= 0 || this.ov.fd) ? sf[4] : !modern && ar < .3 && uw > 3.4 && kind !== 2 && kind !== 15 && w[6] > 18) { const out = this.ov.ao || 1.25, y1 = fv0 + .02, y0 = y1 - (this.ov.ad || (this.ov.fd > .7 ? .36 : .5)), c1 = paint(sf[4] ? hex(sf[4]) : lum > 190 ? let2 : board, 200), c2 = (sf[4] ? !sf[5] : r() < .5) ? c1 : paint([236, 232, 220], 200), n3 = 12, sw = (fb - fa) / n3; for (let k = 0; k < n3; k++) { const p = fa + k * sw, q = p + sw, cm = k & 1 ? c2 : c1; quad3(this.o, F.at(p, y0, out), F.at(q, y0, out), F.at(q, y1, .12), F.at(p, y1, .12), cm, [0, 0, 1, 0, 1, 1, 0, 1]); quad3(this.o, F.at(q, y0 - .01, out), F.at(p, y0 - .01, out), F.at(p, y1 - .01, .12), F.at(q, y1 - .01, .12), cm, [0, 0, 1, 0, 1, 1, 0, 1], 120); F.rect(p, q, y0 - .2, y0, out, cm); F.back(p, q, y0 - .2, y0, out - .005, cm, 150); } }
    // hanging sign
    if (bd) return;      // drawn from a photograph: no chance extras above the band
    if (r() < (kind === 4 ? 1 : .42)) { const u = r() < .5 ? a + .12 : b - .12, v = g + .15, sz = kind === 4 ? .8 : .56, ic = [1, 0, 7, 3, 4, 8, 14, 1, 13, 2, 6, 3, 5, 18, 17, 19][kind], c = kind === 4 ? board : modern ? let2 : board, A = F.span(u, .16 + sz, u, .16), B = F.span(u, .16, u, .16 + sz), im = paint(BLACK, 100); const fg = lum > 140 ? 1 : 0; A.glass(0, sz, v, v + sz, .03, W.ICON, c, seed, ic, idx); B.glass(0, sz, v, v + sz, .03, W.ICON, c, seed, ic, idx); F.box(u - .03, u + .03, v - .02, v, .16, .16 + sz, im, 'FLRTB'); F.box(u - .03, u + .03, v + sz, v + sz + .025, 0, .2 + sz, im, 'FLRTB'); F.box(u - .03, u + .03, v, v + sz, .14, .16, im, 'FK'); F.box(u - .03, u + .03, v, v + sz, .16 + sz, .18 + sz, im, 'FK'); }
    if (r() < .5) F.box(b - .3, b - .02, g + .25, g + .5, 0, .16, paint(pick(r(), [[220, 40, 36], [240, 240, 240], [250, 200, 40], [40, 90, 170]]), 90), 'FLRTB');      // alarm box
    if (kind !== 4 && (r() < .09 || this.ov.agent && k0 < 1)) agentBoard(F, r() < .5 ? a + .3 : b - .3, g + .75 + r() * .5, r() * 10 | 0, seed);
    if (!modern && r() < .35) for (let k = 0; k < 4; k++) { const u = fa + (k + .5) * total / 4; F.box(u - .015, u + .015, fv1 + .12, fv1 + .16, .28, .62, paint(BLACK, 90), 'LRTB'); F.box(u - .06, u + .06, fv1 + .02, fv1 + .16, .58, .68, paint(BLACK, 90), 'FLRTB'); }   // swan-neck lamps
  }

  roofing() {
    const rm = this.roof, front = this.front, o = this.o;
    // a part that starts above a bus (link bridge, block over a passage) has an underside and does not stand in anyone's way on the ground
    const over = this.upper && this.base >= 4.4;
    for (const f of this.roofs) { const P = [], q = []; for (let i = 0; i < f.length; i += 3) { P.push(this.P(f[i], f[i + 1], f[i + 2] / 10)); q.push(f[i] / 10, f[i + 1] / 10); } if (P.length < 3) continue; if (!(this.fl & 64) && !over) this.poly.push(q); if (over && this.hi) plane3(o, P.map(p => [p[0], this.z0 + this.base, p[2]]).reverse(), this.wall, 150); { const top = this.ov.rim && P.every(p => Math.abs(p[1] - P[0][1]) < .06); plane3(o, P, top ? mat(L.FELT, 160, 160, 160) : rm, 255); if (this.ov.zinc && this.hi && !top && P.length === 4) { const l = Math.hypot(P[1][0] - P[0][0], P[1][2] - P[0][2]), n = Math.round(l / .55), rb = paint([172, 177, 182], 95), at = (A, B, t) => A.map((v, i) => v + (B[i] - v) * t); for (let k = 1; k < n; k++) { const A = at(P[0], P[1], k / n), B = at(P[3], P[2], k / n), F = new Frame(o, this.g, P[0][0], 0, P[0][2], P[1][0] - P[0][0], P[1][2] - P[0][2]), e = .04, q = (p, s) => [p[0] + F.ux * s + F.nx * e, p[1] + e, p[2] + F.uz * s + F.nz * e]; quad3(o, q(A, -.02), q(A, .02), q(B, .02), q(B, -.02), rb, [0, 0, .1, 0, .1, 3, 0, 3]); } } } f.P = P; }
    if (this.fl & 64) { const q = [], P = []; for (const w of this.ring()) { q.push(w[0] / 10, w[1] / 10); P.push([this.X(w[0]), this.z0 + this.eaves - .02, this.Y(w[1])]); } if (P.length > 2) { if (!over) this.poly.push(q); plane3(o, P, paint(LEAD, 150), 255); } }
    if (!this.hi && this.ridges.length && !this.flat) return;
    const rg = clayOf(rm); if (rm.l === L.CLAY) { rg.r = rm.r * .92; rg.g = rm.g * .92; rg.b = rm.b * .92; rg.l = L.CLAY; }
    for (const e of this.ridges) { const a = this.P(e[0], e[1], e[2] / 10 - .05), b = this.P(e[3], e[4], e[5] / 10 - .05); beam(o, a, b, .24, .13, rg); }
    if (this.ov.belfry) this.belfry(this.ov.belfry);
    if (this.flat) { if (this.hi === 2 && this.poly[0] && this.poly[0].length > 7 && !this.upper && this.style !== SHED) this.clutter(); return; }
    if (this.upper || this.style === SHED || this.style === MODERN && !this.ov.mansard && !this.ov.dormers) return;
    // dormers and rooflights on the larger slopes
    for (const f of this.roofs) {
      if (!f.P || f.P.length < 4) continue; const P = f.P; let i0 = 0, bl = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(a[0] - b[0], a[2] - b[2]); if (Math.abs(a[1] - b[1]) < .12 && a[1] < this.z0 + this.eaves + .4 && l > bl) { bl = l; i0 = i; } } if (bl < 3.6) continue;
      const a = P[i0], b = P[(i0 + 1) % P.length], G = new Frame(o, this.g, a[0], 0, a[2], b[0] - a[0], b[2] - a[2]); let run = 0, rise = 0; for (const p of P) { const d = -((p[0] - a[0]) * G.nx + (p[2] - a[2]) * G.nz); if (d > run) { run = d; rise = p[1] - a[1]; } } const man = this.ov.mansard; if (run < (man ? .5 : 2.6) || rise < 1.3) continue; const y = a[1], sl = rise / run, isF = front && Math.abs(G.nx * (front[3] - front[1]) / 10 / front.len - 0) >= 0 && (G.nx * ((front[3] - front[1]) / 10) + G.nz * ((front[2] - front[0]) / 10)) / front.len > .7, q = this.r();
      if (man) { if (bl > 2.2 && Math.abs(P[(i0 + 2) % P.length][1] - a[1]) > 1) this.attics(G, bl, y, sl, run, rise, isF); if (!this.ov.dormers || !this.ov.dormers.front) continue; }
      const od = this.ov.dormers, nr = od ? od.rear || 0 : -1, nf = od ? od.front || 0 : -1; if (od && (isF ? nf : nr) > 1) { this._mul = (this._mul || 0); }
      const isR = front && (G.nx * ((front[3] - front[1]) / 10) + G.nz * ((front[2] - front[0]) / 10)) / front.len < -.7; if (isR && this.ns < 4 && (nr < 0 ? q < .3 : nr > 0) && rise > 2 && this.style !== PARADE) { // rear box dormer
        const ww = Math.min(bl - .9, 4.6), c = bl / 2, d = run * .16, v = y + sl * d, h = Math.min(2.1, rise - sl * d - .12), dm = pick(this.r(), [paint([98, 100, 106], 130), mat(L.CLAY, 98, 106, 108), paint([226, 224, 218], 0, 0)]), ba = d + h / sl; G.rect(c - ww / 2, c + ww / 2, v, v + h, -d, dm); G.glass(c - ww * .36, c - ww * .02, v + .5, v + h - .3, -d + .02, W.UPVC, WHITE, this.sd()); G.glass(c + ww * .08, c + ww * .34, v + .7, v + h - .3, -d + .02, W.UPVC, WHITE, this.sd());
        for (const [u, s] of [[c - ww / 2, -1], [c + ww / 2, 1]]) { const A = G.at(u, v, -d), B = G.at(u, v + h, -d), C = G.at(u, v + h, -ba); plane3(o, s < 0 ? [C, A, B] : [A, C, B], dm); } G.level(v + h, c - ww / 2 - .1, c + ww / 2 + .1, -ba, -d + .12, 1, mat(L.FELT, 150, 150, 150)); G.rect(c - ww / 2 - .1, c + ww / 2 + .1, v + h - .16, v + h, -d + .12, paint(WHITE, 130));
      } else if (isF && (nf < 0 ? q < (this.style === VIC && this.ns > 1 ? .16 : .06) : nf > 0) && rise > 1.8) { // pitched front dormer
        for (let di = 0; di < Math.max(1, nf); di++) { const c = nf > 0 ? bl * (di + .5) / nf : bl * (.35 + this.r() * .3); this.dormer(G, c, Math.min(od && od.w || 1.25, bl - .4), y, sl, run, rise, od && od.kind || 'gable'); }
      } else if (this.ov.rooflights !== undefined ? isF && this.ov.rooflights : q > .62) { const n = this.ov.rooflights || (q > .85 ? 2 : 1); for (let k = 0; k < n; k++) { const c = bl * (n === 1 ? .5 : .3 + k * .4), d = run * .42, l = .95 / Math.hypot(1, sl), ww = .72, A = G.at(c - ww / 2, y + sl * d + .09, -d), T = [A, G.at(c + ww / 2, y + sl * d + .09, -d), G.at(c + ww / 2, y + sl * (d + l) + .09, -d - l), G.at(c - ww / 2, y + sl * (d + l) + .09, -d - l)]; plane3(o, T.map(p => [p[0], p[1] - .03, p[2]]), paint([70, 72, 76], 110)); const g = this.g, N = Math.hypot(1, sl), nx = G.nx * sl / N, ny = 1 / N, nz = G.nz * sl / N; g.room(4, 6); const s0 = g.n; T.forEach((p, i) => { const v = g.vert(p[0], p[1], p[2], nx, ny, nz, i === 1 || i === 2 ? ww : 0, i > 1 ? .95 : 0, 60, 62, 66, 255, W.ROOFLIGHT, this.sd(), 0, 0); g.s[2 * v] = ww; g.s[2 * v + 1] = .95; }); g.tri(s0, s0 + 1, s0 + 2); g.tri(s0, s0 + 2, s0 + 3); } }
    }
  }
  /* a dormer on a slope of steepness sl that starts at height y on G; kind gable, box (flat lead top) or round */
  dormer(G, c, ww, y, sl, run, rise, kind, o3 = {}) {
    const o = this.o, rm = this.roof, d = Math.min(run * .2, 1), v = y + sl * d, pk = kind === 'gable' ? ww * .42 : kind === 'round' ? ww * .3 : 0, h = Math.min(o3.h || 1.3, rise - sl * d - .1 - (this.ov.mansard ? 0 : pk)), j = paint(this.joinery, 120), lead = paint([128, 132, 136], 120), ba = Math.min(run, d + h / sl), bp = Math.min(run, d + (h + pk) / sl), n = Math.max(1, Math.round((ww - .2) / .85)), cw = (ww - .24) / n; if (h < .6) return;
    G.rect(c - ww / 2, c + ww / 2, v, v + h, -d, j); for (let k = 0; k < n; k++) G.glass(c - ww / 2 + .12 + k * cw + .03, c - ww / 2 + .12 + (k + 1) * cw - .03, v + .14, v + h - .08, -d + .02, this.winT(), this.joinery, this.sd()); if (this.hi) G.box(c - ww / 2 - .05, c + ww / 2 + .05, v + .02, v + .1, -d, -d + .08, j, 'FTB');
    for (const [u, s] of [[c - ww / 2, -1], [c + ww / 2, 1]]) { const A = G.at(u, v, -d), B = G.at(u, v + h, -d), C = G.at(u, v + h, -ba); plane3(o, s < 0 ? [C, A, B] : [A, C, B], kind === 'gable' ? rm : lead, 220); }
    if (kind === 'gable') { G.poly([c - ww / 2, v + h, c + ww / 2, v + h, c, v + h + pk], -d, j); for (const s of [-1, 1]) { const u = c + s * ww / 2, E = G.at(u + s * .12, v + h - .08, -d + .16), T = G.at(c, v + h + pk + .03, -d + .16), Tb = G.at(c, v + h + pk + .03, -bp), Eb = G.at(u + s * .12, v + h - .08, -ba); plane3(o, s < 0 ? [E, T, Tb, Eb] : [T, E, Eb, Tb], rm); if (this.hi) beam(o, E, T, .05, .14, j); } }
    else if (kind === 'box') { G.level(v + h + .06, c - ww / 2 - .1, c + ww / 2 + .1, -ba, -d + .14, 1, lead); G.box(c - ww / 2 - .1, c + ww / 2 + .1, v + h - .06, v + h + .06, -ba, -d + .14, j, 'FLRB'); }
    else { const n = 6, q = [c - ww / 2, v + h, c + ww / 2, v + h], X = k => [c + Math.cos(k / n * Math.PI) * (ww / 2 + .06), v + h + Math.sin(k / n * Math.PI) * pk]; for (let k = 1; k < n; k++) q.push(...X(k)); G.poly(q, -d, j); for (let k = 0; k < n; k++) { const [a, b] = X(k), [e, f] = X(k + 1); quad3(o, G.at(e, f, -d + .12), G.at(a, b, -d + .12), G.at(a, b, -bp), G.at(e, f, -bp), lead, [0, 0, 1, 0, 1, 1, 0, 1]); } }
  }
  /* windows in the steep slope of a mansard */
  attics(G, bl, y, sl, run, rise, isF) {
    const v = this.ov, kind = v.atticKind === 'flat' ? 'box' : 'gable', put = c => this.dormer(G, c, v.zinc ? 1.35 : 1.15, y + .1, sl, run, rise, kind, { h: v.zinc ? 1.9 : 1.35 });
    if (v.atticEvery) { const n = Math.max(1, Math.round(bl / v.atticEvery)); for (let k = 0; k < n; k++) put((k + .5) * bl / n); } else if (v.atticWindows && isF) for (const a of v.atticWindows) put(a * bl);
    if (this.hi && v.atticWindows && !isF && bl > 5) for (const a of [.25, .5, .75]) put(a * bl);
  }
  /* wall with a differently finished middle part and a plain band over the shops */
  front2(F, len, bot, H, m, holes, soft) {
    this.fh0 = holes; if (this.ov.panels) return this.panels(F, len, bot, H, m, holes, soft);
    const c = this.ov.centre, b = this.ov.render_band; if (c && c.wall) { const p = c.from * len, q = c.to * len, k = this.tint(c.wall, c.wallColour), H1 = (a, b) => holes.filter(h => h.u1 > a && h.u0 < b); F.wall(0, p, bot, H, m, H1(0, p), soft); F.wall(p, q, bot, H, k, H1(p, q), soft); F.wall(q, len, bot, H, m, H1(q, len), soft); } else F.wall(0, len, bot, H, m, holes, soft);
    if (b) { const g = this.shop ? this.ov.sh || 3.45 : this.fh(1); F.box(0, len, g, g + b[1] - .15, 0, .06, paint(hex(b[0]), 180, 90, this.seed & 255), 'FLRTB'); }
  }
  /* pale strips from the shop to the roof with the windows set in them, some with a round head edged in red brick; and a pale diamond in a gable */
  panels(F, len, bot, H, m, holes, soft) {
    let u = 0; const L0 = this.ov.panels.map(p => { const a = clamp(p.at * len - p.w / 2, 0, len - p.w); return { ...p, a, b: a + p.w }; }).sort((p, q) => p.a - q.a), inn = (a, b, v0, v1) => holes.filter(h => h.u1 > a && h.u0 < b && h.v1 > v0 && h.v0 < v1);
    for (const p of L0) {
      const y0 = p.y0 ?? (this.shop ? 3.95 : this.fh(1)), y1 = H - (p.arch ? p.w / 2 : 0) - (p.top ?? .25), k = this.tint(p.wall || 'render', p.colour), e = mat(L.ORANGE, 172, 150, 146), R = p.w / 2, uc = (p.a + p.b) / 2, n = this.hi ? 8 : 5, X = (t, r) => [uc + Math.cos(t / n * Math.PI) * r, y1 + Math.sin(t / n * Math.PI) * r];
      if (p.a > u) F.wall(u, p.a, bot, H, m, inn(u, p.a, bot, H), soft); F.wall(p.a, p.b, bot, y0, m, inn(p.a, p.b, bot, y0)); F.wall(p.a, p.b, y0, y1, k, inn(p.a, p.b, y0, y1)); F.wall(p.a, p.b, y1, H, m, inn(p.a, p.b, y1, H), soft); u = p.b;
      if (p.arch) { const q = []; for (let i = 0; i <= n; i++) q.push(...X(i, R)); F.poly(q, .012, k); if (this.hi) for (let i = 0; i < n; i++) F.poly([...X(i, R), ...X(i, R + .13), ...X(i + 1, R + .13), ...X(i + 1, R)], .014, e); }
      if (this.hi && p.edge !== false) for (const [a, b] of [[p.a - .13, p.a], [p.b, p.b + .13]]) if (a > 0 && b < len) F.rect(a, b, y0, y1, .006, e);
    }
    if (u < len) F.wall(u, len, bot, H, m, inn(u, len, bot, H), soft);
    const d = this.ov.diamond; if (d) { const c = d.at * len; F.poly([c - d.w / 2, d.y, c, d.y - (d.down ?? d.w / 2), c + d.w / 2, d.y, c, d.y + d.w * .42], .03, this.tint('render', d.colour)); if (this.hi) for (const e of [-1, 1]) F.rect(c + (e < 0 ? -d.w * .1 : .03), c + (e < 0 ? -.03 : d.w * .1), d.y - .1, d.y + d.w * .2, .04, paint([176, 178, 178], 90)); }
  }
  /* flats of the 1990s: render towers either side of buff brick with a deck and white railings on every floor */
  wharf(F, len, bot, H, hi, m) {
    const k = this.ov.wharf, bk = this.tint('orange', k.brick), wh = paint(WHITE, 90), holes = [], long = len > 13, e = long ? Math.max(4.6, len * .26) : len, a = e, b = len - e, win = (c, w, v0, v1, t) => { if (hi > 1) { holes.push({ u0: c - w / 2, u1: c + w / 2, v0, v1 }); F.glass(c - w / 2, c + w / 2, v0, v1, -.09, t, WHITE, this.sd()); F.reveal(c - w / 2, c + w / 2, v0, v1, .09, m, false); } else F.glass(c - w / 2, c + w / 2, v0, v1, .02, t, WHITE, this.sd()); };
    for (let i = 0; i < this.ns; i++) { const f = this.fh(i), v1 = Math.min(f + 2.25, H - .25); for (const [p, q] of long ? [[0, a], [b, len]] : [[0, len]]) { const w = q - p; if (w > 2.6) win(p + w * .38, Math.min(1.9, w * .4), f + .95, v1, W.UPVC); if (w > 4) win(p + w * .8, .55, f + .95, v1, W.UPVC); } if (long) { const n = Math.max(1, Math.round((b - a) / 3.3)); for (let j = 0; j < n; j++) win(a + (j + .5) * (b - a) / n, j % 2 ? 1.5 : 2.2, i ? f + .06 : f + .9, v1, W.UPVC); } }
    if (!long) return F.wall(0, len, bot, H, m, holes);
    const cut = (p, q) => holes.filter(h => h.u1 > p && h.u0 < q); F.wall(0, a, bot, H, m, cut(0, a)); F.wall(a, b, bot, H, bk, cut(a, b)); F.wall(b, len, bot, H, m, cut(b, len));
    const D = k.d || 1.7, n = Math.max(2, Math.round((b - a) / 3.3)), rm = paint([232, 232, 228], 90); for (let i = 1; i < this.ns; i++) { const f = this.fh(i); F.box(a, b, f - .2, f, 0, D, wh, 'FLRTB'); if (!hi) continue; for (const v of [.5, 1]) F.box(a, b, f + v, f + v + .05, D - .07, D - .02, rm, 'FTK'); const bars = hi > 1 ? Math.round((b - a) / .24) : 0; for (let j = 1; j < bars; j++) { const u = a + (b - a) * j / bars; F.rect(u - .015, u + .015, f, f + 1, D - .04, rm); } for (const u of [a, b - .04]) F.box(u, u + .04, f + .95, f + 1.05, 0, D, rm, 'FLRT'); }
    for (let j = 0; j <= n; j++) { const u = clamp(a + (b - a) * j / n, a + .06, b - .06); F.box(u - .055, u + .055, bot, this.fh(this.ns - 1) + 1, D - .16, D - .05, wh, 'FLR'); }
  }
  /* storey with a single-pitch metal roof over a tower: q = low edge a, b, then high edge c, d (world metres); z0, z1 = heights of the two edges, tall white glazing under the high one */
  mono(t) {
    const Q = t.q.map(p => [p[0] - this.cx * 250 - 125, -(p[1] - this.cy * 250 - 125)]), y0 = this.eaves, z = [t.z0, t.z0, t.z1, t.z1], m = this.wall, rf = paint([141, 153, 166], 90, 40), fa = paint([238, 238, 234], 90), cx = (Q[0][0] + Q[2][0]) / 2, cz = (Q[0][1] + Q[2][1]) / 2;
    for (let i = 0; i < 4; i++) { const p = Q[i], q = Q[(i + 1) % 4], l = Math.hypot(q[0] - p[0], q[1] - p[1]), F = new Frame(this.o, this.g, p[0], this.z0, p[1], q[0] - p[0], q[1] - p[1]), za = z[i], zb = z[(i + 1) % 4]; F.poly([0, y0 - .02, l, y0 - .02, l, zb, 0, za], .01, m); if (i === 2 && this.hi) { const n = Math.max(2, Math.round(l / 1.6)), v0 = Math.max(this.fh(this.ns - 1) + .4, za - 4.4); for (let j = 0; j < n; j++) for (const [a, b] of [[v0, (v0 + za) / 2 - .1], [(v0 + za) / 2 + .1, za - .35]]) F.glass(.5 + (l - 1) * j / n + .05, .5 + (l - 1) * (j + 1) / n - .05, a, b, .05, W.MODERN, WHITE, this.sd()); F.box(.4, l - .4, v0 - .15, v0, 0, .1, fa, 'FTB'); } else if (this.hi && l > 3) F.glass(l * .3, l * .7, y0 + .5, Math.min(za, zb) - .5, .03, W.MODERN, WHITE, this.sd()); }
    const O = Q.map(p => { const d = Math.hypot(p[0] - cx, p[1] - cz); return [cx + (p[0] - cx) * (1 + .9 / d), cz + (p[1] - cz) * (1 + .9 / d)]; }), s = (t.z1 - t.z0) * .1, V = (i, e) => [O[i][0], this.z0 + z[i] + (i < 2 ? -s : s) + e, O[i][1]], l = 8;
    quad3(this.o, V(0, .28), V(1, .28), V(2, .28), V(3, .28), rf, [0, 0, l, 0, l, l, 0, l]); quad3(this.o, V(3, 0), V(2, 0), V(1, 0), V(0, 0), fa, [0, 0, l, 0, l, l, 0, l]); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad3(this.o, V(i, 0), V(j, 0), V(j, .28), V(i, .28), fa, [0, 0, l, 0, l, .3, 0, .3]); }
  }
  /* an office tower: bands of dark glass and panels between blank brick ends, a painted ground floor */
  curtain(F, len, bot, H, hi, m, t) {
    const gl = hex(t.glass || '#2c2b30'), sp = paint(hex(t.panel || '#3a3236'), 130, 30), fr = paint([112, 108, 112], 100), base = t.base && paint(hex(t.base), 0, 90, 3), B = [...(t.bands || [])].sort((a, b) => a[0] - b[0]), holes = []; let u = 0;
    const brick = (a, b) => { if (b - a < .05) return; const y = base ? 3 : bot; if (base) F.wall(a, b, bot, y, base, []); F.wall(a, b, y, H, m, []); if (b - a > 5 && this.hi) { const k = clampM(m, .8); for (let i = 1; i < this.ns; i++) for (const c of [.3, .7]) { const uc = a + (b - a) * c, w = (b - a) * .14, v = this.fh(i) + .5; F.rect(uc - w, uc + w, v, v + 1.7, .008, k); F.rect(uc - w, uc + w, v + 1.7, v + 1.76, .012, clampM(m, .5)); } } };
    for (const [p, q] of B) {
      const a = p * len, b = q * len, n = Math.max(1, Math.round((b - a) / 1.45)), cw = (b - a) / n; brick(u, a); u = b;
      F.rect(a, b, bot, H, -.02, sp); for (let i = 0; i < this.ns; i++) { const f = this.fh(i), v0 = f + (i ? .85 : .5), v1 = f + 2.5; for (let k = 0; k < n; k++) F.glass(a + k * cw + .05, a + (k + 1) * cw - .05, v0, v1, .01, W.MODERN, gl, this.sd(), 0, 0); if (this.hi) F.box(a, b, v1 + .02, v1 + .1, 0, .05, fr, 'FTB'); }
      if (this.hi) for (let k = 0; k <= n; k++) { const x = clamp(a + k * cw, a, b); F.box(x - .04, x + .04, bot, H, 0, .09, fr, 'FLR'); }
    }
    brick(u, len); if (this.hi) for (const [c, i] of t.windows || []) { const v = this.fh(i) + .9; F.glass(c * len - .55, c * len + .55, v, v + 1.4, .02, W.MODERN, gl, this.sd()); }
  }
  /* half-round stone porch with a ribbed dome, at a place given in world metres */
  dome(t) {
    const x = t.at[0] - this.cx * 250 - 125, z = -(t.at[1] - this.cy * 250 - 125), n = this.hi ? 12 : 8, st = this.wall, dk = paint([92, 84, 76], 190, 90, 4), dr = paint([58, 26, 26], 130), z0 = this.z0, a0 = Math.atan2(-t.to[1], t.to[0]), r = t.r, h = t.h, P = (k, R, y) => { const a = a0 - Math.PI / 2 - .25 + k / n * (Math.PI + .5); return [x + Math.cos(a) * R, z0 + y, z + Math.sin(a) * R]; };
    for (let k = 0; k < n; k++) { const l = r * 3.6 / n, q = (R0, y0, R1, y1, m) => quad3(this.o, P(k + 1, R0, y0), P(k, R0, y0), P(k, R1, y1), P(k + 1, R1, y1), m, [0, y0, l, y0, l, y1, 0, y1]); q(r, this.bottom, r, h, st); q(r + .14, h - .3, r + .14, h, st); quad3(this.o, P(k + 1, r + .14, h), P(k, r + .14, h), P(k, r - .1, h), P(k + 1, r - .1, h), st, [0, 0, l, 0, l, .2, 0, .2]); for (let i = 0; i < 4; i++) { const b = i / 4 * 1.5708, c = (i + 1) / 4 * 1.5708; q(r * .96 * Math.cos(b), h + r * .9 * Math.sin(b), r * .96 * Math.cos(c) + .01, h + r * .9 * Math.sin(c), dk); } }
    const F = new Frame(this.o, this.g, x + Math.cos(a0) * (r + .04), z0, z + Math.sin(a0) * (r + .04), Math.sin(a0), -Math.cos(a0)), w = .62, q = [-w, .02, w, .02]; for (let k = 0; k <= 8; k++) q.push(Math.cos(k / 8 * Math.PI) * w, 1.75 + Math.sin(k / 8 * Math.PI) * w); const q2 = q.map((v, i) => i % 2 ? (v > .1 ? v + .16 : v) : v * 1.3); F.poly(q2, .0, st); F.poly(q, .02, dr);
  }
  /* gables, piers, cornices, turrets and towers added to a front from photographs */
  deco(F, len, H) {
    const v = this.ov, hi = this.hi, col = (c, r = 140) => paint(hex(c), r, 60, this.seed & 255);
    if (v.cornice && hi) { const m = col(v.cornice); F.box(0, len, H - .28, H - .1, 0, .16, m, 'FLRB'); F.box(0, len, H - .1, H + .04, 0, .34, m, 'FLRTB'); for (let u = .2; u < len - .15; u += .55) F.box(u, u + .12, H - .3, H - .1, .16, .3, m, 'FLRB'); }
    const g0 = this.shop ? 3.55 : this.bottom; if (v.piers) for (const u of [0, len - .32]) { const m = col(v.piers); F.box(u, u + .32, g0, H + .5, 0, .1, m, 'FLRT'); }
    if (v.bandColour && hi) for (let y = g0 + .5; y < H - .1; y += .62) { let u = 0; const m = col(v.bandColour); for (const h of (this.fh0 || []).filter(h => h.v0 < y + .14 && h.v1 > y - .02).sort((p, q) => p.u0 - q.u0)) { if (h.u0 - .16 > u) F.rect(u, h.u0 - .16, y, y + .12, .012, m); u = Math.max(u, h.u1 + .16); } if (u < len) F.rect(u, len, y, y + .12, .012, m); }
    if (v.timber2 && hi) { const m = col(v.timber2), y0 = this.fh(2), n = Math.max(3, Math.round(len / .8)); F.box(0, len, y0 - .1, y0 + .14, 0, .1, m, 'FTB'); F.box(0, len, H - .16, H, 0, .06, m, 'FB'); for (let k = 0; k <= n; k++) { const u = clamp(k * len / n, .07, len - .07), b = (this.fh0 || []).some(h => h.v1 > y0 + .5 && u > h.u0 - .05 && u < h.u1 + .05); F.box(u - .07, u + .07, y0 + .1, b ? y0 + .7 : H - .1, 0, .03, m, 'FLR'); } }
    if (v.timber && hi) { const m = col(v.timber), y0 = this.fh(1) + .15, n = Math.max(2, Math.round(len / .62)); F.box(0, len, y0, y0 + .2, 0, .05, m, 'FTB'); F.box(0, len, H - .2, H, 0, .05, m, 'FB'); for (let k = 0; k <= n; k++) F.box(clamp(k * len / n - .07, 0, len - .14), clamp(k * len / n + .07, .14, len), y0, k % 3 ? y0 + .75 : H, 0, .02, m, 'FLR'); }
    if (v.finials && hi) { const m = col(v.finials), t = H + .07; for (const u of [.2, len - .2]) { F.box(u - .2, u + .2, H - this.par, t + .12, -.05, .12, m, 'FLRT'); const p = F.at(u, t + .12, 0); for (let k = 0; k < 6; k++) { const a = k * 1.0472, b = a + 1.0472, R = [[.07, 0], [.19, .17], [.12, .34], [0, .44]]; for (let i = 0; i < 3; i++) { const P = (A, q) => [p[0] + Math.cos(A) * q[0], p[1] + q[1], p[2] - Math.sin(A) * q[0]]; quad3(this.o, P(a, R[i]), P(b, R[i]), P(b, R[i + 1]), P(a, R[i + 1]), m, [0, 0, .1, 0, .1, .1, 0, .1]); } } } }
    if (v.veranda) this.veranda(F, len, v.veranda);
    if (v.decks) { const d = v.decks, m = paint(hex(d.colour || '#ece9e0'), 150, 60, this.seed & 255), n = Math.max(1, Math.round(len / d.every)); for (let k = 0; k < n; k++) for (let i = d.from || 1; i < this.ns; i++) { const c = (k + .5) * len / n, w = d.w / 2, y = this.fh(i); F.box(c - w, c + w, y - .16, y + .95, 0, d.d, m, hi ? 'FLRTB' : 'FLR'); F.glass(c - w + .35, c + w - .35, y + .95, y + 2.25, .03, W.STEEL ?? this.winT(), WHITE, i * 3 + k); } }
    for (const g of v.gables || []) this.attic(F, len, H, g);
    if (v.rose) this.rose(F, len, v.rose);
    if (v.rails || v.balustrade || v.lantern) this.extra(F, len, H, v);
    if (v.turret) this.turret(F, v.turret, len, H); if (v.tower) this.tower(F, v.tower, len);
  }
  /* a wall painting, our own drawing: a low sun over the river, reeds on both sides and loose flowers around */
  mural(F, len, H) {
    const c = len / 2, y0 = 2.6, P = k => paint(k, 170, 20), G = P([96, 118, 112]), Lf = [P([62, 104, 92]), P([88, 124, 98])], Fl = [P([186, 52, 60]), P([206, 96, 84]), P([52, 102, 170]), P([222, 140, 70])], n = this.hi ? 20 : 10, disc = (u, v, r, m, d, a = 0, z = 6.2832) => { const o = F.at(u, v, d); for (let k = 0; k < n; k++) { const p = a + (z - a) * k / n, q = a + (z - a) * (k + 1) / n; plane3(this.o, [F.at(u + Math.cos(p) * r, v + Math.sin(p) * r, d), F.at(u + Math.cos(q) * r, v + Math.sin(q) * r, d), o], m); } }, bar = (u, v, w, t, m, d) => F.rect(u - w / 2, u + w / 2, v, v + t, d, m);
    const R = Math.min(2.7, len * .2), cy = y0 + 3.4; disc(c, cy, R, G, .012); disc(c + R * .25, cy + R * .1, R * .42, Fl[3], .02, 0, 3.1416); for (let k = 0; k < 5; k++) { const v = cy - R * (.02 + k * .17), w = 2 * Math.sqrt(Math.max(.1, R * R - (v - cy) ** 2)); bar(c + (k & 1 ? .2 : -.15) * R, v, w * (k & 1 ? .6 : .78), .09, P([214, 222, 220]), .024); }
    const rnd = k => { const x = Math.sin(k * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); }, N = this.hi ? 64 : 24; for (let k = 0; k < N; k++) { const a = rnd(k) * 6.2832, e = 1.12 + rnd(k + 90) * .75, u = c + Math.cos(a) * R * e * 1.25, v = cy + Math.sin(a) * R * e; if (u < .5 || u > len - .5 || v > H - .5 || v < 1.2) continue; const g = Lf[k & 1], t = rnd(k + 40) * 6.28; for (const s of [0, 2.1, 4.2]) { const x = u + Math.cos(t + s) * .55, y = v + Math.sin(t + s) * .55, q = .13; plane3(this.o, [F.at(u - Math.sin(t + s) * -q, v - Math.cos(t + s) * q, .012), F.at(x, y, .012), F.at(u + Math.sin(t + s) * -q, v + Math.cos(t + s) * q, .012)], g); } if (k % 3) { const m = Fl[k % 4], r = .2 + rnd(k + 7) * .16; if (this.hi) for (let j = 0; j < 5; j++) { const b = t + j * 1.2566, o = F.at(u + Math.cos(b) * r, v + Math.sin(b) * r, .018 + j * .001), W = z => F.at(u + Math.cos(b) * r + Math.cos(z) * r * .72, v + Math.sin(b) * r + Math.sin(z) * r * .72, .018 + j * .001); for (let i = 0; i < 6; i++) plane3(this.o, [W(i * 1.0472), W(i * 1.0472 + 1.0472), o], m); } else bar(u, v - r, r * 2.4, r * 2.4, m, .018); } }
  }
  /* from photographs: curved balconies with iron rails, a balustrade over part of a front, an eight-sided louvred turret on the roof */
  extra(F, len, H, v) {
    const hi = this.hi, dk = paint([38, 40, 42], 90);
    for (const q of v.rails || []) { const N = hi ? 8 : 4, m = this.trimM, c = q.at * len, w = Math.min(q.w, len * .9) / 2, A = k => { const t = Math.PI * (1 - k / N); return [c + Math.cos(t) * w, Math.pow(Math.sin(t), .6) * q.d]; };
      for (let i = q.from || 1; i < this.ns; i++) { const y = this.fh(i), p = (a, z) => F.at(a[0], z, a[1]);
        for (let k = 0; k < N; k++) { const a = A(k), b = A(k + 1), o = F.at(c, y, 0), u = F.at(c, y - .24, 0); quad3(this.o, p(a, y - .24), p(b, y - .24), p(b, y), p(a, y), m, [0, 0, .5, 0, .5, .24, 0, .24]); plane3(this.o, [p(a, y), p(b, y), o], m); plane3(this.o, [p(b, y - .24), p(a, y - .24), u], m); if (hi) { beam(this.o, p(a, y + .98), p(b, y + .98), .05, .05, dk); beam(this.o, p(a, y + .14), p(b, y + .14), .03, .03, dk); for (let j = 0; j < 4; j++) { const e = [a[0] + (b[0] - a[0]) * j / 4, a[1] + (b[1] - a[1]) * j / 4]; beam(this.o, p(e, y), p(e, y + .98), .04, .04, dk); } } } } }
    if (v.balustrade) { const q = v.balustrade, a = q.from * len, z = q.to * len, m = paint(hex(q.colour || '#f0eee6'), 130, 50, 3), y = H + .05; F.box(a, z, y, y + .14, -.1, .26, m, 'FLRTB'); F.box(a, z, y + .82, y + .96, -.02, .2, m, 'FLRTBK'); for (const u of [a + .16, (a + z) / 2, z - .16]) F.box(u - .16, u + .16, y + .14, y + 1.02, -.04, .22, m, 'FLRTK'); if (hi) for (let u = a + .5; u < z - .4; u += .3) F.box(u - .055, u + .055, y + .14, y + .82, .03, .14, m, 'FLRK'); }
    if (v.lantern) { const q = v.lantern, c = paint(hex(q.colour || '#c9d3d6'), 130, 40, 2), n = 8, y0 = H + q.y - 1.4, R = (r, y, k) => { const a = (k + .5) / n * 6.2832, d = F.at(q.at * len + Math.cos(a) * r, y, q.d - Math.sin(a) * r); return d; }, lay = [[q.r * 1.1, y0], [q.r * 1.1, H + q.y], [q.r * 1.22, H + q.y], [q.r * .86, H + q.y + .12], [q.r * .86, H + q.y + q.h * .62], [q.r * 1.12, H + q.y + q.h * .62], [q.r * 1.08, H + q.y + q.h * .7], [q.r * .5, H + q.y + q.h * .9], [.06, H + q.y + q.h]];
      for (let k = 0; k < n; k++) for (let i = 0; i + 1 < lay.length; i++) quad3(this.o, R(lay[i][0], lay[i][1], k), R(lay[i][0], lay[i][1], k + 1), R(lay[i + 1][0], lay[i + 1][1], k + 1), R(lay[i + 1][0], lay[i + 1][1], k), i > 5 ? paint(LEAD, 120) : c, [0, 0, .8, 0, .8, .5, 0, .5]);
      if (hi) for (let k = 0; k < n; k++) { const a = R(q.r * .88, 0, k), b = R(q.r * .88, 0, k + 1); for (let y = H + q.y + .3; y < H + q.y + q.h * .58; y += .22) { const at = (p, t, o) => [p[0] + (t[0] - p[0]) * o, this.z0 + y, p[2] + (t[2] - p[2]) * o]; beam(this.o, at(a, b, .18), at(a, b, .82), .05, .1, paint([120, 128, 132], 150)); } }
      const t = F.at(q.at * len, H + q.y + q.h, q.d); beam(this.o, t, [t[0], t[1] + 1.1, t[2] + .001], .05, .05, dk); beam(this.o, [t[0] - .4, t[1] + .8, t[2]], [t[0] + .4, t[1] + .8, t[2]], .04, .12, dk); }
  }
  /* tall strips of glass between blank panels, floor after floor: shops and offices of about 1960 to 2000 */
  fins(F, len, H, holes, m) {
    const t = this.ov.fins, n = Math.max(1, Math.round(len / t.every)), y0 = this.fh(1) + (t.sill ?? .5), y1 = H - (t.top ?? .8), w = Math.min(t.w, len / n - .3), c = hex(t.colour || '#3c4148'), sp = paint(hex(t.panel || '#3a3e42'), 120, 30), fr = paint(c, 100, 20);
    if (len < 2.2 || y1 - y0 < 1) return; for (let k = 0; k < n; k++) {
      const u0 = (k + .5) * len / n - w / 2, u1 = u0 + w, q = Math.max(1, Math.round(w / 1.1)); holes.push({ u0, u1, v0: y0, v1: y1 }); if (this.hi) F.reveal(u0, u1, y0, y1, .14, m);
      for (let i = 1; i < this.ns; i++) { const a = i === 1 ? y0 : this.fh(i) + .35, b = i + 1 === this.ns ? y1 : this.fh(i + 1) - .35; F.glass(u0, u1, a, b, -.14, W.MODERN, c, this.sd(), 0, 0); if (i + 1 < this.ns) F.rect(u0, u1, b, this.fh(i + 1) + .35, -.13, sp); }
      if (this.hi) for (let j = 0; j <= q; j++) { const x = clamp(u0 + j * w / q, u0 + .03, u1 - .03); F.box(x - .03, x + .03, y0, y1, -.14, -.04, fr, 'FLR'); }
    }
  }
  /* an open arcade under the upper floors, measured from photographs: shops set back by c.deep behind columns, piers or round arches in the plane of the wall. u in metres from the left */
  arcade(F, len, bot, w, hi, c, nU) {
    const D = c.deep, Y = c.y, T = c.top, m = paint(hex(c.colour), 170, 50, this.seed & 255), st = c.stone ? paint(hex(c.stone), 150, 70, 3) : m, R = F.span(0, -D, len, -D), g = Math.min(Y - .1, 3.5), uw = len / nU;
    if (c.dark) { const n = Math.max(1, Math.round(len / 2.7)), k = paint([30, 30, 31], 110), W_ = len / n; R.rect(0, len, bot, Y, 0, k, 120); for (let i = 0; i < n; i++) { R.glass(i * W_ + .16, (i + 1) * W_ - .16, .4, 3.1, .02, W.SHOP, [30, 31, 32], this.sn * 7 + i * 5, i % 3 ? 3 : 7, 4); if (hi > 1) for (const u of [i * W_, (i + .5) * W_]) R.box(u - .05, u + .05, bot, 3.25, 0, .1, k, 'FLR'); } R.box(0, len, 3.1, 3.55, 0, .14, k, 'FB'); }
    else for (let i = 0; i < nU; i++) this.shopfront(R, i * uw, (i + 1) * uw, bot, g, this.sn + (this.un = (this.un ?? -1) + 1), hi, w, i);
    if (!c.dark) R.rect(0, len, g, Y, 0, m, 190); F.level(.03, 0, len, -D, 0, 1, paint([112, 107, 98], 200), 210); F.level(Y, 0, len, -D, -.01, -1, m, 150, 200); F.side(0, bot, Y, -D, 0, 1, m, 170); F.side(len, bot, Y, -D, 0, -1, m, 170);
    const A = c.arches || []; if (A.length) {
      const q = hi > 1 ? 14 : hi ? 9 : 6, Q = A.map(a => a.length ? { u: a[0], r: a[1], s: a[2], d: a[3] || 0 } : { u: a, r: c.r, s: c.spring, d: 0 }), X = (a, i) => { const t = Math.PI * (1 - i / q); return [a.u + Math.cos(t) * a.r, a.s + Math.sin(t) * a.r]; }, sill = a => a.d ? .55 : bot; let u = 0;
      const pier = (a, b, sp) => { F.rect(a, b, bot, T, 0, m); if (hi) { if (sp) F.box(a, b, sp - .34, sp, 0, .09, st, 'FLRTB'); F.box(a, b, bot, .42, 0, .05, m, 'FLRT'); } };
      for (const a of Q) { pier(u, a.u - a.r, c.spring); u = a.u + a.r; } pier(u, len, c.spring);
      for (const a of Q) { const z = a.d || .8, b = sill(a); F.side(a.u - a.r, b, a.s, -z, 0, 1, m, 200); F.side(a.u + a.r, b, a.s, -z, 0, -1, m, 200); if (a.d) { F.rect(a.u - a.r, a.u + a.r, bot, b, 0, m); F.level(b, a.u - a.r, a.u + a.r, -z, 0, 1, m, 200); F.rect(a.u - a.r, a.u + a.r, b, a.s + a.r, -z, m, 190); }
        for (let i = 0; i < q; i++) { const [u0, v0] = X(a, i), [u1, v1] = X(a, i + 1); F.poly([u0, v0, u1, v1, u1, T, u0, T], 0, m); quad3(this.o, F.at(u0, v0, 0), F.at(u0, v0, -z), F.at(u1, v1, -z), F.at(u1, v1, 0), m, [0, 0, .8, 0, .8, .3, 0, .3], 190); }
        if (hi && a.r > .6) { const k = a.r < 1 ? .6 : 1; F.poly([a.u - .17 * k, a.s + a.r, a.u + .17 * k, a.s + a.r, a.u + .27 * k, a.s + a.r + .62, a.u - .27 * k, a.s + a.r + .62], .05, st); } }
      if (hi > 1) { const dk = paint(hex(c.colour).map(v => v * .62), 200); for (let v = .62; v < T - .3; v += .42) { if (c.spring && v > c.spring - .4 && v < c.spring + .06) continue; let u = 0; for (const a of [...Q, null]) { const h = !a ? 0 : v < a.s ? a.r : v < a.s + a.r + .7 ? Math.sqrt(Math.max(0, (a.r + .5) ** 2 - (v - a.s) ** 2)) : 0, e = a ? a.u - h : len; if (e > u) F.rect(u, e, v, v + .035, .008, dk); if (a) u = a.u + h; } } }
      F.box(0, len, T - .3, T, 0, .16, st, 'FLRTB'); return;
    }
    // entablature with a cornice, columns and piers
    F.box(0, len, Y, T - .22, -.8, .02, m, 'FB'); F.box(0, len, Y, Y + .3, .02, .07, m, 'FTB'); F.box(0, len, T - .22, T, 0, .34, m, 'FLRTB'); F.rect(0, len, T - .06, T + .01, .35, st);
    if (hi > 1 && c.dentils) for (let u = .2; u < len - .1; u += .42) F.box(u, u + .2, T - .5, T - .24, .02, .16, m, 'FLR');
    for (const [a, b] of c.piers || []) { F.box(a, b, bot, Y, -.8, .02, m, 'FLR'); if (hi) { F.box(a - .06, b + .06, Y - .24, Y, -.8, .1, m, 'FLRB'); F.box(a - .03, b + .03, bot, .3, -.8, .06, m, 'FLRT'); } }
    const cm = c.column ? paint(hex(c.column), 150, 60, 5) : m, n = hi > 1 ? 18 : hi ? 12 : 6, d = -.42, z = c.plinth || 0; for (const u of c.cols || []) {
      const o = this.o, C0 = F.at(u, 0, d), ring = (r0, v0, r1, v1, ao = 255) => { const s = (r0 - r1) / Math.max(.02, v1 - v0), k = 1 / Math.hypot(1, s), nv = o.n; o.room(2 * n + 2, 6 * n); for (let i = 0; i <= n; i++) { const t = i / n * 6.28318, c = Math.cos(t), q = Math.sin(t), N = F.at(u + c, 0, d + q), nx = (N[0] - C0[0]) * k, nz = (N[2] - C0[2]) * k; for (const [r, v] of [[r0, v0], [r1, v1]]) { const p = F.at(u + c * r, v, d + q * r); o.vert(p[0], p[1], p[2], nx, s * k, nz, i * .2, v, cm.r, cm.g, cm.b, ao, cm.l, cm.gr, cm.sd, cm.ro); } }
        o.size(r0 * 6.28 / n, .28, .36); for (let i = 0; i < n; i++) { const a = nv + 2 * i; o.tri(a + 2, a, a + 1); o.tri(a + 2, a + 1, a + 3); } };
      if (z) F.box(u - .52, u + .52, bot, z, d - .5, d + .52, cm, 'FLRT'); if (z && hi) { ring(.5, z, .5, z + .1); ring(.5, z + .1, .44, z + .14); } const b = z ? z + (hi ? .14 : 0) : bot; ring(.43, b, .43, Y * .4); ring(.43, Y * .4, .37, Y - .3); if (hi) { ring(.41, Y - .52, .41, Y - .47); ring(.38, Y - .3, .46, Y - .24); ring(.46, Y - .24, .5, Y - .16); } F.box(u - .53, u + .53, Y - .16, Y + .01, d - .5, d + .52, cm, 'FLRB');
    }
  }
  /* a row of stone columns or round arches in front of the shops, and a flat canopy over the footway */
  ground(F, len) {
    const c = this.ov.colonnade, y = this.ov.canopy, hi = this.hi; if (y) { const m = paint(hex(y.colour || '#3a3c40'), 120, 50); F.box(.05, len - .05, y.y || 3.4, (y.y || 3.4) + (y.h || .4), 0, y.d || 1.5, m, 'FLRTB'); } if (!c || c.deep) return;
    const m = paint(hex(c.colour || '#d8cdb2'), 160, 60, this.seed & 255), Y = c.y || 3.3, n = Math.max(1, Math.round((len - .6) / c.every)), s = (len - .6) / n, D = .42; F.box(0, len, Y, Y + .5, 0, D + .06, m, 'FLRB'); F.box(0, len, Y + .5, Y + .66, 0, D + .2, m, 'FLRTB');
    for (let k = 0; k <= n; k++) {
      const x = .3 + k * s; if (c.kind === 'arch') { F.box(x - .3, x + .3, this.bottom, Y, 0, D, m, 'FLR'); if (k === n) continue; const a = x + .3, b = x + s - .3, R = (b - a) / 2, uc = (a + b) / 2, q = hi ? 10 : 6, y0 = Math.max(1.6, Y - .2 - R), X = i => { const g = Math.PI * (1 - i / q); return [uc + Math.cos(g) * R, y0 + Math.sin(g) * Math.min(R, Y - .2 - y0)]; }; for (let i = 0; i < q; i++) { const [u0, v0] = X(i), [u1, v1] = X(i + 1); F.poly([u0, v0, u1, v1, u1, Y, u0, Y], D, m); } continue; }
      const r = .25, q = hi ? 8 : 5, P = (i, rr, v) => F.at(x + Math.cos(i / q * 6.2832) * rr, v, .3 - .05 + Math.sin(i / q * 6.2832) * rr * .9), z0 = this.bottom; F.box(x - .33, x + .33, z0, .22, 0, D + .1, m, 'FLRT'); F.box(x - .33, x + .33, Y - .16, Y, 0, D + .08, m, 'FLRB');
      for (let i = 0; i < q; i++) if (Math.sin((i + .5) / q * 6.2832) > -.4) { const a = i * .2, b = a + .2; quad3(this.o, P(i + 1, r, .22), P(i, r, .22), P(i, r * .88, Y - .16), P(i + 1, r * .88, Y - .16), m, [a, 0, b, 0, b, Y, a, Y]); }
    }
  }
  /* office front with one unbroken row of windows under the eaves, over a plain brick wall; and a timber gallery */
  strip(F, len, bot, H, hi, m, w, isFront) {
    const t = this.ov.strip, c = hex(t.colour), f = this.fh(this.ns - 1) + (t.lift || 0), v0 = f + t.sill, v1 = Math.min(H - .12, v0 + t.h), fm = paint(c, 110, 30), band = mat(L.ORANGE, 170, 160, 160, 60), holes = [{ u0: .25, u1: len - .25, v0, v1 }], n = Math.max(2, Math.round((len - .5) / .82)), cw = (len - .5) / n;
    F.reveal(.25, len - .25, v0, v1, .16, m); F.glass(.25, len - .25, v0, v1, -.16, W.MODERN, c, this.sd(), 0, 0);
    if (this.hi) { for (let k = 0; k <= n; k++) { const u = .25 + k * cw; F.box(Math.max(.25, u - .06), Math.min(len - .25, u + .06), v0, v1, -.16, .02, fm, 'FLR'); } F.box(.2, len - .2, v0 - .08, v0 + .06, -.16, .06, fm, 'FTB'); F.box(.2, len - .2, v1 - .1, v1, -.16, .03, fm, 'FB'); }
    for (const [a, b] of [[v0 - .32, v0 - .09], [f - .55, f - .33]]) F.rect(0, len, a, b, .004, band);
    const k = Math.max(1, Math.round(len / 5)); for (let j = 0; j < this.ns - 1; j++) for (let i = 0; i < k; i++) { const g0 = this.fh(j) + .7 + (t.lift || 0), uc = (i + .5) * len / k, ww = Math.min(2.7, len / k - 1.1), h = { u0: uc - ww / 2, u1: uc + ww / 2, v0: g0, v1: g0 + 1.75 }; if (ww < .7) continue; holes.push(h); F.reveal(h.u0, h.u1, h.v0, h.v1, .16, m); F.glass(h.u0, h.u1, h.v0, h.v1, -.16, W.MODERN, [46, 44, 46], this.sd()); F.rect(h.u0 - .05, h.u1 + .05, h.v1, h.v1 + .23, .004, band, 255, 255, true); }
    F.wall(0, len, bot, H, m, holes, hi > 1 ? .4 : 0);
    const G = (this.ov.gallery || []).find(g => { const x = (g.p[0] - this.cx * 250) * 10 - w[0], y = (g.p[1] - this.cy * 250) * 10 - w[1], ux = (w[2] - w[0]) / len / 10, uy = (w[3] - w[1]) / len / 10, u = (x * ux + y * uy) / 10; return Math.abs(x * uy - y * ux) < 9 && u > 0 && u < len; });
    if (G) { const a = G.from * len - (G.from ? 0 : 1.2 * (G.wrapL || 0)), b = G.to * len + 1.2 * (G.wrapR || 0), D = 1.2, tm = mat(L.BROWN, 60, 56, 54, 0, 215), y = f - .1; F.box(a, b, y - .28, y, 0, D, tm, 'FLRTB'); for (const q of [.32, .68, 1.06]) F.box(a, b, y + q, y + q + .13, D - .07, D, tm, 'FKTB'); const np = Math.max(1, Math.round((b - a) / 1.5)); for (let i = 0; i <= np; i++) { const u = clamp(a + (b - a) * i / np, a, b - .13); F.box(u, u + .13, y - .28, y + 1.3, D - .02, D + .1, tm, 'FLRTBK'); if (this.hi && i % 2 === 0) beam(this.o, F.at(u + .06, y - 1.25, .04), F.at(u + .06, y - .3, D - .15), .11, .12, fm); } }
  }
  rail(F, len, y) { const m = paint([120, 126, 132], 90), d = -.18, n = Math.max(1, Math.round(len / 1.5)), bars = this.hi === 2 ? Math.round(len / .16) : 0; for (const v of [.12, .98]) F.box(0, len, y + v, y + v + .035, d, d + .035, m, 'FKT'); for (let k = 0; k <= n; k++) { const u = clamp(k * len / n, .02, len - .02); F.box(u - .02, u + .02, y, y + 1, d, d + .04, m, 'FLRK'); } for (let k = 1; k < bars; k++) { const u = k * len / bars; F.rect(u - .008, u + .008, y + .13, y + .98, d + .02, m); F.back(u - .008, u + .008, y + .13, y + .98, d + .018, m); } }
  /* lean-to roof on posts along part of a front */
  veranda(F, len, t) {
    const a = t.from * len, b = t.to * len, D = t.d, m = t.roof ? mat(L.CLAY, ...hex(t.roof)) : paint([148, 152, 154], 105, 30), rb = t.roof ? m : paint([170, 174, 176], 95), pm = paint(hex(t.colour || '#e6dcc2'), 120, 40), P = (u, d, e = 0) => F.at(u, t.y1 + (t.y0 - t.y1) * d / D + e, d), l = Math.hypot(D, t.y1 - t.y0), pe = t.end ? paint(hex(t.end), 120, 40) : pm;
    quad3(this.o, P(a, D), P(b, D), P(b, 0), P(a, 0), m, [0, 0, b - a, 0, b - a, l, 0, l]); quad3(this.o, P(b, D, -.05), P(a, D, -.05), P(a, 0, -.05), P(b, 0, -.05), pm, [0, 0, b - a, 0, b - a, l, 0, l], 120);
    if (this.hi) for (let u = a; u <= b + .01; u += (b - a) / Math.round((b - a) / .55)) beam(this.o, P(u, D, -.01), P(u, 0, -.01), .05, .05, rb);
    F.box(a, b, t.y0 - .24, t.y0 - .02, D - .14, D - .02, pm, 'FLRBK'); for (const u of [a, b]) { const s = u === a ? [P(u, 0), P(u, D), F.at(u, t.y0 - .1, D), F.at(u, t.y0 - .1, 0)] : [P(u, D), P(u, 0), F.at(u, t.y0 - .1, 0), F.at(u, t.y0 - .1, D)]; quad3(this.o, s[3], s[2], s[1], s[0], pe, [0, 0, D, 0, D, .6, 0, .6]); }
    for (let k = 0; k < t.posts; k++) { const u = a + .02 + (b - a - .18) * k / (t.posts - 1); F.box(u, u + .14, this.bottom, t.y0 - .2, D - .16, D - .02, pm, 'FLRK'); }
    if (t.deck) { // timber balcony on the same posts: floor, handrail, balusters, curved braces under the floor and the roof
      const y = t.deck, S = (d0, d1, v0, v1) => { for (const u of [a, b - .06]) F.box(u, u + .06, v0, v1, d0, d1, pm, 'LRTB'); }; F.box(a, b, y - .3, y, 0, D, pm, 'FLRTB'); F.box(a, b, y + .9, y + .98, D - .13, D - .05, pm, 'FKTB'); S(0, D - .13, y + .9, y + .98); F.box(a, b, y + .1, y + .15, D - .12, D - .06, pm, 'FKTB');
      if (this.hi) { const N = Math.round((b - a) / .17), n2 = Math.round(D / .2); for (let k = 1; k < N; k++) { const u = a + (b - a) * k / N; F.box(u - .025, u + .025, y + .12, y + .92, D - .11, D - .07, pm, this.hi > 1 ? 'FLRK' : 'FK'); } for (let k = 1; k < n2; k++) S(D * k / n2 - .025, D * k / n2 + .025, y, y + .92);
        const st = (b - a - .18) / (t.posts - 1); for (const v of [y - .3, t.y0 - .24]) for (let k = 0; k + 1 < t.posts; k++) { const u0 = a + .16 + st * k, u1 = a + .02 + st * (k + 1), r = Math.min(.55, (u1 - u0) / 2), e = r * .62; for (const [c, q] of [[u0, 1], [u1, -1]]) { beam(this.o, F.at(c, v - r, D - .09), F.at(c + q * (r - e), v - (r - e), D - .09), .05, .08, pm); beam(this.o, F.at(c + q * (r - e), v - (r - e), D - .09), F.at(c + q * r, v, D - .09), .05, .08, pm); } } }
    }
  }
  /* an open yard behind a street wall, not a building */
  yard() {
    const kind = this.ov.yard, W0 = this.walls; for (const w of W0) w.len = Math.hypot(w[2] - w[0], w[3] - w[1]) / 10; const near = w => w[4] >= 3 && w[6] < 70, bk = this.ov.yardWall ? this.tint('brown', this.ov.yardWall) : mat(L.BROWN, 150, 140, 130), cap = paint([80, 74, 68], 90); this.poly.push(this.ring().flatMap(p => [p[0] / 10, p[1] / 10]));
    for (const w of W0) {
      const F = this.frame(w), len = w.len, bot = this.bottom; F.len = len; if (len < .3) continue;
      if (!near(w)) { F.box(0, len, bot, 1.8, -.22, 0, bk, 'FTK'); continue; }
      if (kind === 'hoarding') {
        const bl = paint([34, 35, 38], 130, 40), H = 4; F.box(0, len, bot, H, -1.5, 0, bl, 'FLRTK'); F.box(0, len, H, H + .08, -.06, .1, cap, 'FTB'); if (len < 2) continue;
        const a = .3, b = len - .3, y0 = .75, y1 = 3.75, c = (b - a) / 2, sky = paint([176, 194, 206], 90), tb = paint([232, 230, 224], 90), ac = paint([206, 96, 52], 90), gr = paint([84, 124, 84], 90); F.box(a - .07, b + .07, y0 - .07, y1 + .07, 0, .05, paint([20, 20, 22], 90), 'FLRTB'); F.rect(a, b, y0, y1, .055, sky); F.rect(a, b, y0, y0 + 1, .06, tb);
        for (const [u, v, r, m] of [[a + c * .7, y0 + 1.02, .42, ac], [a + c * 1.35, y0 + .8, .3, gr]]) { const q = []; for (let k = 0; k < 10; k++) q.push(u + Math.cos(k * .6283) * r * 1.5, v + Math.sin(k * .6283) * r * .7); F.poly(q, .065, m); }
        for (let u = .7; u < len; u += 1.6) { F.box(u - .015, u + .015, H + .1, H + .14, 0, .7, cap, 'LRTB'); F.box(u - .1, u + .1, H - .02, H + .12, .6, .82, cap, 'FLRTB'); }
      } else {
        const c = 2.4, wh = paint([236, 236, 232], 120, 60), gl = [150, 178, 170]; F.box(0, c, bot, 3.5, -2.4, 0, wh, 'FLRTK'); F.glass(.7, 1.7, .05, 2.3, .02, W.DOORMOD, [230, 230, 226], 40); F.box(c, len, bot, 1.7, -.24, 0, bk, 'FTK'); F.box(c, len, 1.7, 1.78, -.3, .05, paint([112, 110, 106], 100), 'FTBK');
        const n = Math.max(1, Math.round((len - c) / 1.8)), pw = (len - c) / n, gm = paint([166, 190, 182], 40, 0); F.box(c, len, 1.78, 3.05, -.16, -.13, gm, 'FTK'); for (let k = 0; k < n; k++) F.glass(c + k * pw + .01, c + (k + 1) * pw - .01, 1.78, 3.05, -.12, W.MODERN, gl, 31 + k);
      }
    }
  }
  attic(F, len, H, g) {
    const w = Math.min(g.w, len - .1), uc = clamp(g.at * len, w / 2 + .05, len - w / 2 - .05), a = uc - w / 2, b = uc + w / 2, d = (g.proj || 0) + .05, up = g.up || 0, y = H + up, rise = g.rise ?? w * .5, wm = g.wall || g.wallColour ? this.tint(g.wall || 'red', g.wallColour) : this.wall, cm = paint(hex(g.capColour || '#ddd5c2'), 140, 60), wood = g.cap === 'wood', sh = g.shape;
    let top; if (sh === 'round') top = Array.from({ length: 9 }, (_, k) => [uc + Math.cos(k / 8 * Math.PI) * w / 2, y + Math.sin(k / 8 * Math.PI) * rise]); else if (sh === 'clip') { const c = Math.min(w * .16, 1.1); top = [[b, y], [uc + c, y + rise], [uc - c, y + rise], [a, y]]; } else if (sh === 'shaped') top = [[b, y], [b - w * .1, y + rise * .32], [b - w * .24, y + rise * .4], [uc + w * .16, y + rise * .82], [uc, y + rise], [uc - w * .16, y + rise * .82], [a + w * .24, y + rise * .4], [a + w * .1, y + rise * .32], [a, y]]; else top = [[b, y], [uc, y + rise], [a, y]];
    const low = g.low ?? (g.proj ? this.fh(1) : H - .02); F.poly([a, low, b, low, ...top.flat()], d, wm); F.side(a, low, y, g.proj ? 0 : -.4, d, -1, wm); F.side(b, low, y, g.proj ? 0 : -.4, d, 1, wm); if (g.proj) F.level(low, a, b, 0, d, -1, wm, 120);
    // the roof behind it
    const peak = y + rise, back = -(g.depth || (this.ov.mansard ? this.ov.mansard.in + 1 : 3.4)); for (let i = 0; i + 1 < top.length; i++) { const p = top[i], q = top[i + 1]; if (Math.abs(p[0] - q[0]) < .01) continue; quad3(this.o, F.at(p[0], p[1] - .04, d - .06), F.at(p[0], p[1] - .04, back), F.at(q[0], q[1] - .04, back), F.at(q[0], q[1] - .04, d - .06), sh === 'round' ? paint(LEAD, 130) : this.roof, [0, 0, 3, 0, 3, 2, 0, 2]); }
    F.side(a, H - .3, y, back, -.4, -1, wm, 220); F.side(b, H - .3, y, back, -.4, 1, wm, 220);
    if (this.hi) { for (let i = 0; i + 1 < top.length; i++) { const p = top[i], q = top[i + 1], e = wood ? .16 : .02; beam(this.o, F.at(p[0], p[1] - (wood ? .16 : .02), d + e), F.at(q[0], q[1] - (wood ? .16 : .02), d + e), wood ? .07 : .22, wood ? .22 : .1, cm); } if (!wood) for (const u of [a, b]) F.box(u - .14, u + .14, y - .22, y + .06, -.1, d + .12, cm, 'FLRTB'); F.box(a, b, H - .08, H + .06, d, d + .09, wood ? cm : this.stone, 'FTB'); const t = F.at(uc, peak + .08, d); if (wood || sh === 'shaped') beam(this.o, t, [t[0] + .001, t[1] + .45, t[2]], .07, .07, cm); }
    if (g.studs && this.hi) { const k = col2(g.studs), n = Math.round(w / .75), V = (u, v0, v1) => F.box(u - .09, u + .09, v0, v1, d, d + .04, k, 'F'); for (let i = 1; i < n; i++) { const u = a + i * w / n; V(u, low + .5, y + rise * (1 - Math.abs(u - uc) * 2 / w) - .15); } for (const v of [low + .1, low + .5, y - .1]) F.box(a, b, v, v + .2, d, d + .05, k, 'F'); }
    if (g.blind && this.hi) { const R = g.blind, c = mat(L.ORANGE, 178, 140, 128), y1 = y - .1, n = 8, X = (k, r) => [uc + Math.cos(k / n * Math.PI) * r, y1 + Math.sin(k / n * Math.PI) * r]; for (let k = 0; k < n; k++) F.poly([...X(k, R), ...X(k, R + .26), ...X(k + 1, R + .26), ...X(k + 1, R)], d + .012, c); }
    if (g.rows) for (let i = 1; i < g.rows; i++) { const [n, ww, h, s] = g.win; for (let k = 0; k < n; k++) { const v = y + s - 2.75 * i; if (this.hi) F.box(uc - ww / 2 - .08, uc + ww / 2 + .08, v - .1, v, d, d + .09, this.trimM, 'FLRTB'); F.glass(uc - ww / 2, uc + ww / 2, v, v + h, d + .02, g.wt ?? this.winT(), g.joinery ? hex(g.joinery) : this.joinery, this.sd()); } if (g.quoin && this.hi) { const q = this.tint('brown', g.quoin); for (let v = low, i = 0; v < y - .1; v += .3, i++) for (const e of [-1, 1]) { const l = i % 2 ? .34 : .18; F.rect(e < 0 ? a : b - l, e < 0 ? a + l : b, v, Math.min(v + .3, y), d + .006, q); } } }
    if (g.oculus) { const R = g.oculus, cy = y + rise * (g.oy || .36), c = (q, r) => { const P = []; for (let k = 0; k < q; k++) P.push(uc + Math.cos(k / q * 6.2832) * r, cy + Math.sin(k / q * 6.2832) * r); return P; }, n = this.hi ? 16 : 8; F.poly(c(n, R + .13), d + .02, this.trimM); F.poly(c(n, R), d + .03, g.blank ? paint([226, 222, 210], 150, 40) : paint([46, 54, 62], 40)); if (this.hi && !g.blank) { F.box(uc - R, uc + R, cy - .025, cy + .025, d + .03, d + .05, this.trimM, 'F'); F.box(uc - .025, uc + .025, cy - R, cy + R, d + .03, d + .05, this.trimM, 'F'); } }
    if (g.win && g.lunette) { const [n, ww, h, s] = g.win, v1 = (s < 0 ? y : H) + (s ?? .2) + h + .14, R = (n * ww + (n - 1) * .1) / 2 + .12, m = this.hi ? 10 : 5, P = []; for (let k = 0; k <= m; k++) P.push(uc + Math.cos(k / m * Math.PI) * R, v1 + Math.sin(k / m * Math.PI) * R * .85); F.poly(P, d + .05, this.trimM); }
    if (g.win) { const [n, ww, h, s] = g.win, v0 = (s < 0 ? y : H) + (s ?? .2), t = n * ww + (n - 1) * .1, u0 = uc - t / 2; if (this.hi) { F.box(u0 - .12, u0 + t + .12, v0 - .1, v0 + h + .14, d, d + .05, this.trimM, 'FLRTB'); F.box(u0 - .16, u0 + t + .16, v0 - .12, v0 - .02, d, d + .12, this.trimM, 'FLRTB'); } for (let k = 0; k < n; k++) F.glass(u0 + k * (ww + .1), u0 + k * (ww + .1) + ww, v0, v0 + h, d + (this.hi ? .06 : .02), g.wt ?? this.winT(), g.joinery ? hex(g.joinery) : this.joinery, this.sd());
      if (g.panel && this.hi) { const y0 = Math.max(y + .12, v0 + h + .3), q = (peak - y0) / rise; if (q > .15) F.poly([uc - w / 2 * q * .75, y0, uc + w / 2 * q * .75, y0, uc, y0 + (peak - y0) * .8], d + .012, col2(g.panel)); } }
  }
  turret(F, t, len, H) {
    const p = F.at(t.at * len, 0, -.15), n = 10, r = t.r, y0 = this.shop ? 3.6 : this.bottom, y1 = H + .25, wm = this.wall, ring = (R, y, k) => [p[0] + Math.cos(k / n * 6.2832) * R, this.z0 + y, p[2] - Math.sin(k / n * 6.2832) * R];
    for (let k = 0; k < n; k++) { const l = 6.2832 * r / n; quad3(this.o, ring(r, y0, k), ring(r, y0, k + 1), ring(r, y1, k + 1), ring(r, y1, k), wm, [k * l, y0, k * l + l, y0, k * l + l, y1, k * l, y1]); if (t.cap === 'dome') { const Q = [[r + .22, 0], [r + .22, .18], [r * .98, .3], [r * .86, t.h * .45], [r * .6, t.h * .78], [r * .3, t.h * .95], [r * .3, t.h + .25]], ld = paint([168, 174, 178], 110, 40); for (let i = 0; i + 1 < Q.length; i++) quad3(this.o, ring(Q[i][0], y1 + Q[i][1], k), ring(Q[i][0], y1 + Q[i][1], k + 1), ring(Q[i + 1][0], y1 + Q[i + 1][1], k + 1), ring(Q[i + 1][0], y1 + Q[i + 1][1], k), i < 2 ? this.trimM : ld, [0, 0, l, 0, l, .8, 0, .8]); plane3(this.o, [ring(r * .3, y1 + t.h + .25, k), ring(r * .3, y1 + t.h + .25, k + 1), [p[0], this.z0 + y1 + t.h + .3, p[2]]], ld); } else plane3(this.o, [ring(r + .15, y1, k), ring(r + .15, y1, k + 1), [p[0], this.z0 + y1 + t.h, p[2]]], this.roof); plane3(this.o, [ring(r + .15, y1, k + 1), ring(r + .15, y1, k), [p[0], this.z0 + y1, p[2]]], this.trimM, 140); if (this.shop) plane3(this.o, [ring(r, y0, k + 1), ring(r, y0, k), [p[0], this.z0 + y0 - .7, p[2]]], this.stone);
      const a = ring(r + .01, 0, k), b = ring(r + .01, 0, k + 1), G = new Frame(this.o, this.g, a[0], this.z0, a[2], b[0] - a[0], b[2] - a[2]), L2 = Math.hypot(b[0] - a[0], b[2] - a[2]); if (k % 2 === 0) for (let i = 1; i < this.ns; i++) { const f = this.fh(i); G.glass(.12, L2 - .12, f + .8, f + 2.35, .03, this.winT(), this.joinery, this.sd()); if (this.hi) G.box(.04, L2 - .04, f + .68, f + 2.45, 0, .02, this.trimM, 'F'); } }
    beam(this.o, [p[0], this.z0 + y1 + t.h - .1, p[2]], [p[0] + .001, this.z0 + y1 + t.h + .8, p[2]], .06, .06, paint(LEAD));
  }
  tower(F, t, len) {
    const w = t.w, u = clamp(t.at * len, w / 2, len - w / 2), c = [[u - w / 2, .35], [u + w / 2, .35], [u + w / 2, .35 - w], [u - w / 2, .35 - w]], wm = this.tint('stock', t.wall), rd = mat(L.RED, 150, 140, 140), wh = paint([238, 236, 228], 120), dk = paint([30, 30, 32], 120), H = t.h, cl = mat(L.CLAY, 140, 130, 126);
    for (let k = 0; k < 4; k++) { const p = c[k], q = c[(k + 1) % 4], G = F.span(p[0], p[1], q[0], q[1]); G.rect(0, w, this.bottom, H, 0, wm); for (const y of [H - 3.5, H - .7, H - 6.2]) G.box(-.04, w + .04, y, y + .24, 0, .05, rd, 'FTB'); G.box(-.25, w + .25, H - .15, H, 0, .28, paint([80, 60, 50], 120), 'FB'); const T = [G.at(-.35, H, .35), G.at(w + .35, H, .35), F.at(u, H + 2.1, .35 - w / 2)]; plane3(this.o, T, cl);
      const y = H - 2.05, n = 16, disc = (r, d, m) => { const q2 = []; for (let i = 0; i < n; i++) q2.push(w / 2 + Math.cos(i / n * 6.2832) * r, y + Math.sin(i / n * 6.2832) * r); G.poly(q2, d, m); }; if (!t.bare) { disc(1.0, .03, dk); disc(.92, .045, wh); } if (this.hi) { for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832, x = w / 2 + Math.cos(a) * .76, z = y + Math.sin(a) * .76; G.rect(x - .045, x + .045, z - .07, z + .07, .055, dk); } beam(this.o, G.at(w / 2, y, .06), G.at(w / 2 + .3, y + .42, .06), .03, .06, dk); beam(this.o, G.at(w / 2, y, .06), G.at(w / 2 - .62, y + .2, .06), .03, .05, dk); } for (const f of [1, 2]) G.glass(w / 2 - .5, w / 2 + .5, this.fh(f) + .8, this.fh(f) + 2.1, .02, W.MODERN, [70, 52, 44], this.sd()); }
    const p = F.at(u, H + 2, .35 - w / 2); beam(this.o, p, [p[0] + .001, p[1] + .9, p[2]], .07, .07, dk);
  }
  ring() { return this.outline || this.walls.map(w => [w[0], w[1]]); }
  /* square church tower with corner pinnacles, standing at p (world metres) whatever the walls are; a = its turn */
  belfry(t) {
    const w = t.w, H = t.h, a = t.a || 0, c = Math.cos(a), s = Math.sin(a), px = t.p[0] - this.cx * 250 - 125, py = t.p[1] - this.cy * 250 - 125, m = this.wall, st = paint(hex(t.colour || '#d8c9a4'), 160, 50, this.seed & 255), dk = paint([44, 44, 48], 160), P = (u, v) => [px + u * c - v * s, py + u * s + v * c];
    for (let k = 0; k < 4; k++) {
      const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]], A = P(q[k][0] * w / 2, q[k][1] * w / 2), n = q[(k + 1) % 4], B = P(n[0] * w / 2, n[1] * w / 2), F = new Frame(this.o, this.g, A[0], this.z0, -A[1], (B[0] - A[0]) / w, -(B[1] - A[1]) / w);
      F.wall(0, w, this.bottom, H, m, [], 0); for (const y of [H * .45, H * .7, H - .5]) F.box(-.08, w + .08, y, y + .25, 0, .12, st, 'FLRTB');
      for (const u of w > 5 ? [w * .33, w * .67] : [w / 2]) { F.rect(u - .5, u + .5, H - 4.4, H - 1.7, .03, dk); F.poly([u - .5, H - 1.7, u + .5, H - 1.7, u, H - .95], .03, dk); }
      F.box(0, w, H, H + .7, -.3, 0, st, 'FTK'); F.box(-.35, .35, H - .4, H + 1.4, -.35, .35, st, 'FLRTK'); const e = F.at(0, H + 3.6, 0), r = [F.at(-.3, H + 1.4, .3), F.at(.3, H + 1.4, .3), F.at(.3, H + 1.4, -.3), F.at(-.3, H + 1.4, -.3)]; for (let i = 0; i < 4; i++) plane3(this.o, [r[i], r[(i + 1) % 4], e], st);
      if (!k) { const R = [P(-w / 2, -w / 2), P(w / 2, -w / 2), P(w / 2, w / 2), P(-w / 2, w / 2)].map(v => [v[0], this.z0 + H, -v[1]]); plane3(this.o, R, dk); }
    }
  }
  /* tall pointed windows between buttresses along a church's walls */
  nave(F, len, H, m) {
    const n = Math.max(1, Math.round(len / 4.2)), cw = len / n, dk = paint([58, 60, 66], 200), st = paint(hex(this.ov.belfry.colour || '#d8c9a4'), 160, 50, 90); if (len > 3) for (let k = 0; k < n; k++) { const u = (k + .5) * cw, y0 = 1.9, y1 = H - 2.2; if (y1 - y0 < 1) break; F.poly([u - .95, y0 - .12, u + .95, y0 - .12, u + .95, y1, u, y1 + 1.5, u - .95, y1], .02, st); F.poly([u - .75, y0, u + .75, y0, u + .75, y1, u, y1 + 1.2, u - .75, y1], .04, dk); if (k) F.box(k * cw - .25, k * cw + .25, this.bottom, H - .9, 0, .55, m, 'FLRT'); }
  }
  /* great round window with tracery in a pointed stone arch, over a pair of pointed doors */
  rose(F, len, g) {
    const u = g.at * len, y = g.y, r = g.r, st = paint(hex(g.colour || '#c9b78f'), 170, 50, 77), dk = paint([40, 46, 62], 190), dr = paint(hex(g.door || '#3f7fb4'), 150), R = r + .55, top = y + R * 1.5, circ = (q, n = 20) => { const a = []; for (let i = 0; i < n; i++) a.push(u + Math.cos(i / n * 6.2832) * q, y + Math.sin(i / n * 6.2832) * q); return a; };
    const arch = (c, w, y0, y1, rise) => { const a = [c - w, y0, c + w, y0]; for (let i = 0; i <= 5; i++) { const t = i / 5; a.push(c + w * Math.max(0, Math.cos(t * 1.5708)) ** .7, y1 + rise * Math.sin(t * 1.5708)); } for (let i = 4; i >= 0; i--) { const t = i / 5; a.push(c - w * Math.max(0, Math.cos(t * 1.5708)) ** .7, y1 + rise * Math.sin(t * 1.5708)); } return a; };
    F.poly(arch(u, R, this.bottom, y, top - y), .09, st); F.poly(circ(r), .11, dk); if (!this.hi) return;
    for (let k = 0; k < 12; k++) { const a = k / 12 * 6.2832; beam(this.o, F.at(u + Math.cos(a) * r * .28, y + Math.sin(a) * r * .28, .13), F.at(u + Math.cos(a) * r, y + Math.sin(a) * r, .13), .07, .07, st); }
    for (const q of [r * .28, r * .7, r]) { const c = circ(q, 24); for (let i = 0; i < 24; i++) { const j = (i + 1) % 24; beam(this.o, F.at(c[i * 2], c[i * 2 + 1], .13), F.at(c[j * 2], c[j * 2 + 1], .13), .08, .08, st); } }
    const w = R * .36, h = Math.min(2.1, y - r - 1.3); for (const s of [-1, 1]) F.poly(arch(u + s * (w + .1), w, .1, h, .75), .12, dr);
  }
  clutter() {
    const q = this.poly[0]; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < q.length; i += 2) { x0 = Math.min(x0, q[i]); x1 = Math.max(x1, q[i]); y0 = Math.min(y0, q[i + 1]); y1 = Math.max(y1, q[i + 1]); } const A = (x1 - x0) * (y1 - y0), n = Math.min(6, A / 90 | 0);
    for (let k = 0; k < n; k++) { const x = x0 + (x1 - x0) * (.2 + this.r() * .6), y = y0 + (y1 - y0) * (.2 + this.r() * .6); if (!inside(q, x, y) || !inside(q, x + 1, y + 1) || !inside(q, x - 1, y - 1)) continue; const w = .8 + this.r() * 1.2, h = .5 + this.r() * .8, F = new Frame(this.o, this.g, x - 125 - w / 2, this.z0 + this.eaves, -(y - 125), 1, 0); F.box(0, w, 0, h, -w * .4, w * .4, this.r() < .5 ? paint([186, 188, 188], 110) : paint([150, 150, 146], 150), 'FLRTK'); }
  }
  /* overhang, gutter and fascia along the level eaves */
  eavesTrim() {
    if (this.flat || this.par > .15 && !this.ov.overhang || this.style === SHED && this.hi < 2) return; const ov = this.ov.overhang || this.style === THIRTIES ? this.ov.overhang || .38 : this.style === EDW ? .3 : .2, j = paint(this.style === VIC && this.gs & 1 ? this.trim : this.joinery, 120), gut = paint(this.r() < .55 ? BLACK : WHITE, 90);
    for (const w of this.walls) {
      if (w[4] < 1 || w.len < .5 || w[4] === 1 && w[5] === 1) continue; let z = this.eaves; if (w.length > 7) { let lo = 1e9, hi = -1e9; for (let i = 8; i < w.length; i += 2) { lo = Math.min(lo, w[i]); hi = Math.max(hi, w[i]); } if (hi - lo > 2.5) continue; z = lo / 10; }
      const F = this.frame(w); let sl = .55; for (const f of this.roofs) if (f.P) { let run = 0, rise = 0, on = 0; for (const p of f.P) { const du = (p[0] - F.x) * F.ux + (p[2] - F.z) * F.uz, d = -((p[0] - F.x) * F.nx + (p[2] - F.z) * F.nz); if (Math.abs(d) < .25 && du > -.4 && du < w.len + .4 && Math.abs(p[1] - this.z0 - z) < .3) on++; else if (d > run) { run = d; rise = p[1] - this.z0 - z; } } if (on >= 2 && run > .5) { sl = rise / run; break; } }
      const e = w[4] === 1 ? 0 : .0, a = -e, b = w.len + e, dn = sl * ov, P = [F.at(a, z - dn + .03, ov), F.at(b, z - dn + .03, ov), F.at(b, z + .03, 0), F.at(a, z + .03, 0)]; quad3(this.o, ...P, this.roof, [0, 0, b, 0, b, ov * 1.2, 0, ov * 1.2]);
      F.level(z - dn - .1, a, b, 0, ov - .02, -1, j, 90, 170); F.rect(a, b, z - dn - .1, z - dn + .02, ov - .02, j); if (this.hi === 2) F.box(a, b, z - dn - .09, z - dn + .015, ov - .02, ov + .09, gut, 'FLRB');
    }
  }
  chimneys() {
    let cn = 0; for (const c of this.ch) {
      if (this.ov.chimneys !== undefined ? cn++ >= this.ov.chimneys : this.r() < .07) continue; const [x, y, z, deg, pt, dn = 0] = c, pots = this.ov.pots || pt, a = deg * Math.PI / 180, big = this.style !== THIRTIES, l = clamp(.31 * pots + .28, .7, 3.1), t = big ? .62 : .58, h = this.ov.stack ? this.ov.stack.h : big ? 1.75 + (this.gs % 5) * .15 : 1.05, zb = z / 10 - 1.25, p = this.P(x, y, zb), F = new Frame(this.o, this.g, p[0], p[1], p[2], Math.cos(a), -Math.sin(a)); F.uo = this.seed % 7;
      const k = this.wall, m = this.ov.stack ? this.tint('red', this.ov.stack.colour) : this.painted && this.wallK === L.PLASTER ? mat(L.STOCK, 150, 150, 150, 0) : mat(this.wallK === L.PEBBLE || this.wallK === L.PLASTER ? L.ORANGE : this.wallK, k.r * .9, k.g * .88, k.b * .88, 0, 0, this.gs & 255), H = h + 1.25, B = 'FLRTK';
      F.box(-l / 2, l / 2, -dn / 10, H, -t / 2, t / 2, m, B); if (this.hi < 2) { F.box(-l / 2 + .1, l / 2 - .1, H, H + .4, -.1, .1, paint(TERRA, 200), B); continue; }
      F.box(-l / 2 - .05, l / 2 + .05, H - .3, H - .15, -t / 2 - .05, t / 2 + .05, m, 'FLRTBK'); F.box(-l / 2 - .02, l / 2 + .02, H, H + .06, -t / 2 - .02, t / 2 + .02, paint([150, 146, 138], 0), 'FLRTK');
      F.box(-l / 2 - .04, l / 2 + .04, 1.0, 1.3, -t / 2 - .02, t / 2 + .02, paint(LEAD, 140), 'FLRK');
      const n = clamp(pots, 1, 9); for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * Math.min(.36, (l - .3) / Math.max(1, n - 1)), ph = .42 + ((this.seed >> i) & 3) * .1, r0 = .12, r1 = .09, s = 5, q = F.at(u, H + .05, 0), pm = this.r() < .82 ? paint([186, 104, 72], 215) : paint([206, 178, 128], 215); for (let k = 0; k < s; k++) { const a0 = k / s * 6.2832, a1 = (k + 1) / s * 6.2832, P = (A, r, v) => [q[0] + Math.cos(A) * r, q[1] + v, q[2] - Math.sin(A) * r]; quad3(this.o, P(a0, r0, 0), P(a1, r0, 0), P(a1, r1, ph), P(a0, r1, ph), pm, [0, 0, .1, 0, .1, .4, 0, .4], [170, 170, 255, 255]); } plane3(this.o, [0, 1, 2, 3, 4].map(k => [q[0] + Math.cos(k / 5 * 6.2832) * r1, q[1] + ph, q[2] - Math.sin(k / 5 * 6.2832) * r1]), paint([30, 26, 24], 255)); }
      if (this.hi === 2 && this.r() < .42) { const am = paint([150, 152, 154], 70), q = F.at(l * .3, H, t / 2 + .03), Y = q[1], hh = 1.5 + this.r(), an = this.r() < .8 ? 2.3 : .4, dx = Math.cos(an), dz = Math.sin(an); beam(this.o, [q[0], Y - .7, q[2]], [q[0] + .001, Y + hh, q[2]], .035, .035, am); const c0 = [q[0] - dx * .15, Y + hh, q[2] - dz * .15], c1 = [q[0] + dx * .95, Y + hh, q[2] + dz * .95]; beam(this.o, c0, c1, .025, .025, am); for (let i = 0; i < 4; i++) { const k = i / 3, px = c0[0] + (c1[0] - c0[0]) * k, pz = c0[2] + (c1[2] - c0[2]) * k; beam(this.o, [px + dz * .2, Y + hh, pz - dx * .2], [px - dz * .2, Y + hh, pz + dx * .2], .012, .012, am); } }
    }
  }
}
const inside = (q, x, y) => { let c = false; for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) if (q[i + 1] > y !== q[j + 1] > y && x < (q[j] - q[i]) * (y - q[i + 1]) / (q[j + 1] - q[i + 1]) + q[i]) c = !c; return c; };

const files = new Map();
async function cell(key) { if (!files.has(key)) { if (files.size > 60) files.delete(files.keys().next().value); const p = index.has(key) ? gzJson(self.base + 'data/buildings/' + key + '.json.gz') : Promise.resolve(null); files.set(key, p); p.catch(() => files.delete(key)); } return files.get(key); }
async function make(cx, cy, lod) {
  const d = await cell(cx + '_' + cy); if (!d) return null; const t0 = performance.now(), o = new Stream(false), g = new Stream(true), poly = [];
  for (const b of d.b) try { const h = new House(o, g, b.map(v => Array.isArray(v) ? v.map(w => Array.isArray(w) ? w.slice() : w) : v), cx, cy, lod ? 0 : 2); if (typeof b[14] === 'string') special(h, b, lod); else h.build(); for (const p of h.poly) poly.push(p); } catch (e) { console.error('building ' + cx + '_' + cy, e.stack); }
  if (!o.n) return null; const O = o.done(lod ? 1 : 4), G = g.done(lod ? 1 : 2); let r = 0, y0 = 1e9, y1 = -1e9; for (let i = 0; i < O.p.length; i += 3) { r = Math.max(r, Math.hypot(O.p[i], O.p[i + 2])); y0 = Math.min(y0, O.p[i + 1]); y1 = Math.max(y1, O.p[i + 1]); }
  return { O, G, r: Math.hypot(r, (y1 - y0) / 2), ym: (y0 + y1) / 2, poly, ms: performance.now() - t0 };
}
let ready = null; const lists = () => ready ||= Promise.all([fetch(self.base + 'assets/buildings/signs.json').then(r => r.json()), fetch(self.base + 'data/buildings/index.json').then(r => r.json())]).then(([s, i]) => { SIGNS = s.map(v => [v[0], v[1], hex(v[2]), hex(v[3]), hex(v[4]), v[5]]); index = new Set(i); }).catch(e => { ready = null; throw e; });
self.onmessage = async e => {
  const m = e.data; if (m.base !== undefined) { self.base = m.base; lists().catch(() => {}); return; }
  try { await lists(); const r = await make(m.cx, m.cy, m.lod), T = []; if (r) for (const s of [r.O, r.G]) for (const k in s) if (s[k] && s[k].buffer) T.push(s[k].buffer); self.postMessage({ id: m.id, r }, T); } catch (err) { self.postMessage({ id: m.id, err: String(err && err.stack || err) }); }
};

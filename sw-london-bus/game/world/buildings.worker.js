// Turns a cell file (tools/buildings_data.py) into two merged meshes: solid surfaces and detail (glass, doors, signs).
import { gzJson } from '../core/data.js';
import { rng, clamp } from '../core/geo.js';
import { L, W, Stream, Frame, mat, paint, quad3, plane3, beam } from './buildings.mesh.js';
import { special } from './buildings.special.js';
const VIC = 0, EDW = 1, THIRTIES = 2, POSTWAR = 3, PARADE = 4, MODERN = 5, SHED = 6, PLAIN = 7;
const hex = s => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
let SIGNS = null, index = null;
const pick = (r, a) => a[Math.min(a.length - 1, r * a.length | 0)];
const DOORS = [[28, 44, 72], [20, 46, 36], [120, 24, 28], [24, 24, 26], [92, 110, 100], [60, 78, 96], [150, 150, 142], [230, 228, 220], [64, 30, 58], [196, 160, 60], [40, 92, 108], [80, 26, 24]];
const PASTEL = [[238, 236, 228], [236, 230, 212], [222, 226, 224], [226, 214, 196], [200, 212, 216], [228, 206, 198], [212, 220, 200], [244, 242, 238]];
const WHITE = [240, 239, 234], CREAM = [232, 224, 204], STONE = [214, 203, 178], BLACK = [28, 28, 30], LEAD = [120, 124, 130], TERRA = [176, 96, 66];
const clayOf = t => t.l === L.CLAY ? mat(L.CLAY, 150, 150, 150) : paint([86, 88, 94], 170);

const MEAN = [[147, 125, 95], [133, 86, 67], [149, 95, 73], [137, 107, 85], [206, 203, 197], [196, 188, 172], [140, 131, 112], [96, 98, 101], [124, 78, 62], [112, 111, 108], [170, 167, 160], [193, 184, 165]];
const WN = { stock: 0, red: 1, orange: 2, brown: 3, render: 4, pebble: 5, rag: 6, slate: 7, tile: 8, felt: 9, concrete: 10, ashlar: 11 }, WT = { sash11: W.SASH11, sash22: W.SASH22, sash66: W.SASH66, edwardian: W.EDW, casement: W.CASE30, upvc: W.UPVC, modern: W.MODERN, steel: W.STEEL, leaded: W.LEADED };
class House {
  constructor(o, g, b, cx, cy, hi) {
    this.o = o; this.g = g; [this.style, this.wallK, this.roofK, this.seed, this.z0, this.bottom, this.base, this.eaves, this.ns, this.fl, this.walls, this.roofs, this.ridges, this.ch, this.gs, this.sn, this.ov, this.plot, this.outline] = b; this.ov ||= {};
    this.z0 /= 100; this.bottom /= 10; this.base /= 10; this.eaves /= 10; this.cx = cx; this.cy = cy; this.hi = hi; this.r = rng(this.seed * 7919 + 13); this.gr = rng((this.gs | 0) * 104729 + 7);
    this.shop = this.fl & 1; this.flat = this.fl & 8; this.upper = this.fl & 16; this.rear = this.fl & 32; this.terr = this.fl & 4;
    const g1 = this.gr(), t = .93 + this.r() * .12, warm = (this.r() - .5) * 10, soot = this.wallK === L.STOCK || this.wallK === L.RED ? .84 + g1 * .2 : .97, k = 170 * t * soot;
    this.wall = mat(this.wallK, k + warm, k, k - warm, 150, 0, this.gs & 255); this.painted = false;
    if (this.wallK === L.PLASTER) { const c = pick(this.r(), PASTEL); this.wall = paint(c, 0, 210, this.seed & 255); this.painted = true; }
    else if ((this.style === VIC || this.style === EDW || this.style === PARADE) && !this.rear && this.r() < (this.style === PARADE ? .16 : .11)) { const c = pick(this.r(), PASTEL); this.wall = this.r() < .5 ? paint(c, 0, 210, this.seed & 255) : mat(this.wallK, c[0] * 1.5, c[1] * 1.55, c[2] * 1.75, 200, 0, this.gs & 255); this.wall.pb = 1; this.painted = true; }
    if (this.wallK === L.PEBBLE) { const c = 150 + this.r() * 25; this.wall = mat(L.PEBBLE, c, c - 2, c - 8, 220, 0, this.seed & 255); }
    if (this.wallK === L.CONC && this.style === MODERN) this.wall = mat(L.CONC, 130, 134, 140, 120, 0, this.gs & 255);
    const rt = .9 + this.r() * .18, rk = 170 * rt; this.roof = this.flat ? mat(L.FELT, rk * .95, rk * .95, rk * .95, 0, 0, this.seed & 255) : this.roofK === L.CLAY ? mat(L.CLAY, rk * (.86 + g1 * .2), rk * (.88 + g1 * .1), rk * .92, 0, 0, this.seed & 255) : mat(L.SLATE, rk, rk, rk, 0, 0, this.seed & 255);
    this.trim = this.gr() < .45 ? WHITE : this.gr() < .5 ? CREAM : STONE; this.trimM = paint(this.trim, 150, 60, this.seed & 255); this.stone = this.gr() < .5 ? this.trimM : paint(STONE, 0, 120, this.seed & 255);
    this.joinery = this.r() < .82 ? WHITE : pick(this.r(), [[34, 44, 52], [60, 74, 64], [220, 214, 198]]); this.winSeed = 0; this.poly = []; this.override();
  }
  /* facts read from photographs (schema in tools/buildings_data.py) win over anything guessed */
  tint(kind, c, gr = 150) { const k = { stock: L.STOCK, red: L.RED, orange: L.ORANGE, brown: L.BROWN, render: L.PLASTER, pebble: L.PEBBLE, rag: L.RAG, concrete: L.CONC, ashlar: L.ASHLAR, tile: L.CLAY }[kind] ?? this.wallK, v = c && hex(c); if (k === L.PLASTER) return paint(v || [236, 230, 216], 0, 200, this.seed & 255); if (!v) return mat(k, 166, 166, 166, gr, 0, this.gs & 255); const M = MEAN[k]; return mat(k, 170 * v[0] / M[0], 170 * v[1] / M[1], 170 * v[2] / M[2], gr, 0, this.gs & 255); }
  override() {
    const o = this.ov; if (o.wall || o.wallColour) { const w = o.wall || Object.keys(WN)[this.wallK]; this.wall = this.tint(w, o.wallColour); this.painted = w === 'render'; } if (o.trim) { this.trim = hex(o.trim); this.trimM = this.stone = paint(this.trim, 140, 60, this.seed & 255); } if (o.joinery) this.joinery = hex(o.joinery);
    const w = o.windows; if (w) { if (w.type) this._wt = WT[w.type]; if (w.colour) this.joinery = hex(w.colour); if (w.lintel) this._ln = { none: 0, stone: 1, brick: 2, surround: 3, soldier: 4 }[w.lintel]; }
  }
  X(v) { return v / 10 - 125; } Y(v) { return -(v / 10 - 125); }
  P(x, y, z) { return [this.X(x), this.z0 + z, this.Y(y)]; }
  sd() { return (this.seed * 31 + this.winSeed++ * 67) & 255; }
  build() {
    const { hi } = this; let front = null, best = -1e9;
    for (const w of this.walls) { w.len = Math.hypot(w[2] - w[0], w[3] - w[1]) / 10; if (w[4] >= 3) { const s = w.len - w[6] * .02 + (w[4] === 4 ? 2 : 0); if (s > best) { best = s; front = w; } } }
    this.front = front; this.wallTop = this.eaves; const parapet = this.ov.parapet !== undefined ? this.ov.parapet : this.flat && !this.upper && this.style !== SHED ? (this.style === PARADE ? .7 : this.style === POSTWAR ? .35 : this.style === MODERN ? .5 : .55) : this.flat && this.upper ? .15 : 0; this.par = parapet;
    for (const w of this.walls) this.edge(w, w === front);
    this.roofing(); if (hi) this.eavesTrim(); this.chimneys(); if (hi && this.plot && front) this.garden(front);
  }
  /* path from the gate to the door, and a drive or forecourt where one fits */
  garden(w) {
    const F = this.frame(w), D = this.plot[0] / 10, dz = this.plot[1] / 100, fo = this.ov.front || {}, L0 = w.len, y0 = -.02, s = this.style; if (s === SHED || D < 1) return; let [, , g0, g1] = this.plot; const walled = !(g0 === -1 && g1 === -1);
    const z = d => y0 + (dz - y0) * clamp(d / D, 0, 1) + .035, strip = (a, b, d0, d1, m) => { const n = Math.max(1, Math.ceil((d1 - d0) / 3)); for (let i = 0; i < n; i++) { const p = d0 + (d1 - d0) * i / n, q = d0 + (d1 - d0) * (i + 1) / n; quad3(this.o, F.at(a, z(q), q), F.at(b, z(q), q), F.at(b, z(p), p), F.at(a, z(p), p), m, [a, q, b, q, b, p, a, p]); } };
    const k = fo.surface || ['block', 'slab', 'gravel', 'tarmac', 'block'][(this.seed >> 5) % 5], pm = { block: mat(L.ORANGE, 118, 108, 108, 0, 0, this.seed & 255), slab: mat(L.ASHLAR, 138, 138, 140, 0, 0, this.seed & 255), gravel: mat(L.PEBBLE, 150, 140, 120, 0, 0, 3), tarmac: mat(L.FELT, 120, 120, 122, 0, 0, 5) }, du = this.doorAt && Math.abs(this.doorAt[0].x - F.x) < .1 ? this.doorAt[1] : L0 / 2, big = s === POSTWAR || s === MODERN || L0 > 16;
    if (!walled) { const wide = !big && (fo.drive ?? (D > 4.6 && L0 > 5.2 && (this.seed >> 3) % 10 < 5)); if (wide) { const wd = clamp(L0 * .48, 2.5, 3.2); g0 = du < L0 / 2 ? L0 - wd - .1 : .1; g1 = g0 + wd; } else { g0 = du - .65; g1 = du + .65; } } else { g0 /= 10; g1 /= 10; }
    const pathM = D < 4 && !big ? mat(L.CLAY, 96, 96, 100, 0, 90) : pm.slab, drive = g1 - g0 > 2 && fo.drive !== false, near = drive ? clamp(du, g0 + .5, g1 - .5) : clamp(du, g0, g1);
    if (drive) { strip(g0, g1, .45, D, pm[k]); for (const u of [g0 - .08, g1]) strip(u, u + .08, .45, D, mat(L.CONC, 150, 150, 150)); if (du < g0 || du > g1) strip(Math.min(du - .5, g1), Math.max(du + .5, g0), .4, 1.5, pathM); }
    else if (fo.path !== false) { const c = (g0 + g1) / 2, h = big ? .8 : .5; if (Math.abs(c - du) < h + .25) strip(Math.min(c, du) - h, Math.max(c, du) + h, .3, D, pathM); else { strip(c - h, c + h, 1.2, D, pathM); strip(Math.min(c, du) - h, Math.max(c, du) + h, .3, 1.35, pathM); } }
    if (!walled && D > 1.4 && fo.boundary !== 'open' && !fo.boundary) { const h = z(D) + (big ? .55 : .75), wm = this.painted ? mat(L.RED, 158, 158, 158, 160, 0, this.gs & 255) : this.wall, cap = paint([176, 170, 158], 0, 60); for (const [a, b] of [[-.1, g0], [g1, L0 + .1]]) if (b - a > .4) { F.box(a, b, y0 - .5 + Math.min(0, dz), h, D - .32, D - .1, wm, 'FKLR'); F.box(a - .02, b + .02, h, h + .06, D - .36, D - .06, cap, 'FKLRTB'); for (const u of a < g0 ? [b - .36] : [a]) { F.box(u, u + .36, y0 - .5 + Math.min(0, dz), h + .22, D - .39, D - .03, wm, 'FKLR'); F.box(u - .03, u + .39, h + .22, h + .3, D - .42, D, cap, 'FKLRTB'); } } }
  }
  frame(w) { const f = new Frame(this.o, this.g, this.X(w[0]), this.z0, this.Y(w[1]), w[2] - w[0], -(w[3] - w[1])); f.uo = (this.seed % 17) * .3; return f; }
  edge(w, isFront) {
    const F = this.frame(w), code = w[4], from = w[5] / 10, prof = w.length > 7 ? w.slice(7) : null, len = w.len, top = this.eaves + this.par, bot = this.upper ? this.base : code === 1 && from > this.base + .2 ? from - .3 : this.bottom;
    let lo = this.eaves; if (prof) for (let i = 1; i < prof.length; i += 2) lo = Math.min(lo, prof[i] / 10); const H = prof ? lo : top; F.len = len; const hi = this.hi === 2 ? (code === 4 ? 3 : code === 3 ? 2 : 1) : 0; this.wh = hi === 1 && w[6] && code === 1 ? 2 : hi;
    let m = this.wall; if (code <= 2 && this.painted && this.wall.pb) m = this.wall = this.wall; // whole house painted, front and flank
    if (code >= 3 && len > 1.6 && H - bot > 1.9) this.street(F, len, bot, H, w, isFront, hi, m); else if (code === 1 && !this.upper && len > 2.4 && H - from > 2.1 && this.style !== SHED && (w[6] || this.along(w))) this.over(F, len, bot, H, hi, m, from); else if (code === 2 && len > 2 && H - bot > 2 && this.style !== SHED) this.back(F, len, bot, H, hi, m); else if (code >= 3 && this.style === SHED) this.shed(F, len, bot, H, hi, m); else F.wall(0, len, bot, H, m, [], hi > 1 ? .3 : 0);
    if (prof) { const q = [0, H]; q.push(len, H); for (let i = prof.length - 2; i >= 0; i -= 2) { const z = prof[i + 1] / 10; if (z > H + .02) q.push(prof[i] / 100 * len, z); } if (q.length > 4) { F.poly(q, 0, m); this.gableTrim(F, len, prof, code, hi, H); } }
    if (this.par) this.parapet(F, len, code, hi);
  }
  along(w) { const f = this.front; return f && Math.abs((w[2] - w[0]) * (f[2] - f[0]) + (w[3] - w[1]) * (f[3] - f[1])) / (100 * w.len * f.len) > .6; }
  /* wall that shows above a lower building in front of it */
  over(F, len, bot, H, hi, m, from) { const holes = [], n = Math.max(1, Math.round(len / 2.9)), ww = this.style === THIRTIES || this.style === POSTWAR ? 1.5 : 1; let i0 = 0; while (i0 < this.ns && this.fh(i0) + .55 < from) i0++; for (let k = 0; k < n; k++) this.column(F, (k + .5) * len / n, Math.min(ww, len / n - .6), H, holes, i0); F.wall(0, len, bot, H, m, holes, hi > 1 && !this.par ? .3 : 0); }
  parapet(F, len, code, hi) {
    const t = this.eaves + this.par, dk = this.style === PARADE && code >= 3 ? this.stone : this.style === MODERN ? paint([92, 94, 98], 110) : paint([188, 182, 170], 0, 80), th = .24;
    F.back(0, len, this.eaves, t, -th, this.wall, 220); if (this.hi) F.box(-.03, len + .03, t, t + .07, -th - .04, .05, dk, code >= 2 ? 'FTB' : 'FTK'); else F.level(t, 0, len, -th, 0, 1, dk);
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
    const c = o.c || (type === W.MODERN ? [62, 65, 70] : type === W.STEEL ? (this.gs & 1 ? [40, 44, 46] : WHITE) : this.joinery), b = this.style === MODERN || o.office ? 1 : 0;
    if (o.flat || !this.hi || this.wh < 2) { F.glass(u0, u1, v0, v1, .02, type, c, this.sd(), 0, b); if (this.hi) F.box(u0 - .06, u1 + .06, v0 - .09, v0, 0, .07, this.trimM, 'FT'); return null; }
    const dep = o.dep || (this.style === THIRTIES || this.style === POSTWAR ? .07 : .115); F.glass(u0, u1, v0, v1, -dep, type, c, this.sd(), 0, b); F.reveal(u0, u1, v0, v1, dep, o.m || (this.wall.l === L.PLASTER ? this.wall : this.wall), true);
    const s = o.sill || this.trimM, st = this.style;
    if (st === MODERN) F.box(u0 - .02, u1 + .02, v0 - .04, v0, -.05, .04, paint([92, 94, 98], 90), 'FTB'); else if (st === THIRTIES) F.box(u0 - .05, u1 + .05, v0 - .07, v0, -.03, .06, this.wall.l === L.PEBBLE ? s : mat(L.CLAY, 150, 150, 150), 'FLRTB'); else F.box(u0 - .09, u1 + .09, v0 - .1, v0, -.04, .075, s, 'FLRTB');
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
    const s = this.style, sh = this.shop && w[6] < 90; if (sh) return this.parade(F, len, bot, H, w, hi, m, isFront); if (this.rear) return this.back(F, len, bot, H, hi, m); const ov = this.ov; if (isFront && (ov.floors || ov.bays || ov.door)) return this.known(F, len, bot, H, hi, m, w);
    if (s === POSTWAR) return this.flats(F, len, bot, H, hi, m, isFront); if (s === MODERN) return this.modern(F, len, bot, H, hi, m, isFront); if (s === PARADE) return this.parade(F, len, bot, H, w, hi, m, isFront);
    const holes = []; if (!isFront && len < 3) { this.column(F, len / 2, Math.min(len - .8, 1.2), H, holes); F.wall(0, len, bot, H, m, holes, hi > 1 ? .35 : 0); return; }
    const nU = len > 9.5 && this.terr ? Math.round(len / 5.6) : len > 13 ? Math.round(len / 6.5) : 1, uw = len / nU; let band = null;
    for (let i = 0; i < nU; i++) this.unit(F, i * uw, (i + 1) * uw, H, holes, w, isFront, i, hi);
    // roughcast or tile-hung upper floor on some Edwardian and inter-war rows
    const mix = (s === EDW && this.gs % 5 === 0 || s === THIRTIES && this.gs % 3 === 0 && this.wallK === L.ORANGE) && this.ns >= 2 && !this.painted;
    if (mix) { const v = this.fh(1) - .1, up = s === THIRTIES || this.gs & 8 ? paint([232, 228, 216], 0, 60, this.seed & 255) : mat(L.PEBBLE, 176, 172, 164, 60, 0, this.seed & 255); F.wall(0, len, bot, v, m, holes); F.wall(0, len, v, H, up, holes, hi > 1 ? .35 : 0); if (hi) F.box(0, len, v - .06, v + .06, 0, .05, this.trimM, 'FTB'); }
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
    for (const b of bays) { const ww = Math.min(b.w || 2.5, len - .3), uc = clamp(b.at * len, ww / 2 + .1, len - ww / 2 - .1), n = Math.min(b.floors || 1, this.ns); this.bay(F, uc, ww, b.kind || 'cant', n, H, hi); for (let i = 0; i < n; i++) busy.push([i, uc, ww / 2 + .1]); if (b.gable) this.gablet(F, uc, Math.min(ww + .35, 4), H); }
    if (dr) { const uc = clamp(dr.at * len, .75, len - .75); this.door(F, uc, holes, hi, len); busy.push([0, uc, .8]); }
    for (let i = 0; i < this.ns; i++) {
      const f = this.fh(i), top = Math.min(this.fh(i + 1) - .38, H - .15), want = ov.floors && ov.floors[i], free = u => !busy.some(b => b[0] === i && Math.abs(b[1] - u) < b[2] + .35); let L0 = Array.isArray(want) ? want : null;
      if (!L0) { const n = want === undefined ? Math.max(1, Math.round(len / 2.7)) : want; L0 = []; for (let k = 0; k < n; k++) { const at = (k + .5) / n; if (want !== undefined || free(at * len)) L0.push([at]); } }
      for (const q of L0) { const ww = q[1] || W0.w || 1.05, h = q[2] || W0.h || (this.style === THIRTIES || this.style === POSTWAR ? 1.25 : 1.6), sill = q[3] ?? W0.sill ?? Math.max(.6, Math.min(.95, 2.45 - h)), uc = clamp(q[0] * len, ww / 2 + .08, len - ww / 2 - .08), v0 = f + sill, v1 = Math.min(v0 + h, top); if (v1 - v0 < .3) continue; const r = this.win(F, uc - ww / 2, uc + ww / 2, v0, v1, q[4] ? WT[q[4]] : t); if (r) holes.push(r); }
    }
    const up = ov.upperWall; if (up && up.from < this.ns) { const v = this.fh(up.from) - .1; F.wall(0, len, bot, v, m, holes); F.wall(0, len, v, H, this.tint(up.wall, up.wallColour), holes, hi > 1 ? .35 : 0); if (this.hi) F.box(0, len, v - .06, v + .06, 0, .05, this.trimM, 'FTB'); } else F.wall(0, len, bot, H, m, holes, hi > 1 ? .35 : 0);
    if (this.hi) { if (ov.band) for (let i = 1; i < this.ns; i++) F.box(0, len, this.fh(i) - .16, this.fh(i) - .02, 0, .04, this.stone, 'FTB'); if (ov.quoins) for (const e of [0, 1]) for (let v = .3, k = 0; v < H - .4; v += .3, k++) { const q = k & 1 ? .22 : .34; F.box(e ? len - q : 0, e ? len : q, v + .01, v + .29, 0, .03, this.stone, 'FLRTB'); } if (this.terr) this.pipe(F, .1, H); }
  }
  pipe(F, u, H) { const m = paint(this.gs & 1 ? BLACK : [92, 88, 82], 110); F.box(u, u + .075, .05, H - .15, .03, .105, m, 'FLR'); }
  /* floor heights: a raised ground floor in older houses */
  fh(i) { if (this.upper) return this.base + i * ((this.eaves - this.base) / this.ns); const g = this.shop ? 3.45 : 0; if (g) return i ? Math.min(g, this.eaves * .55) + (i - 1) * ((this.eaves - Math.min(g, this.eaves * .55)) / Math.max(1, this.ns - 1)) : 0; const f = this.ov.floor ?? (this.ov.door && this.ov.door.steps !== undefined ? .04 + this.ov.door.steps * .16 : undefined) ?? (this.style === VIC ? .22 + (this.gs % 3) * .1 : this.style === EDW ? .2 : .12); return f + i * ((this.eaves - f) / this.ns); }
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
  door(F, uc, holes, hi, uw) {
    const ovd = this.ov.door || {}, s = ovd.type === 'panel' ? VIC : ovd.type === 'thirties' ? THIRTIES : ovd.type === 'modern' ? MODERN : this.style, f = this.fh(0), gs = this.gs, ww = s === THIRTIES ? .98 : .92, c = ovd.colour ? hex(ovd.colour) : pick(this.r(), DOORS), t = s === VIC || s === EDW ? W.DOORVIC : s === THIRTIES ? W.DOOR30 : W.DOORMOD, fan = s === VIC || s === EDW ? .42 : 0, top = Math.min(f + 2.06 + fan, this.fh(1) - .25), u0 = uc - ww / 2, u1 = uc + ww / 2;
    if (!this.hi) { F.glass(u0, u1, f, top, .02, t, c, this.sd(), fan * 100); return; }
    this.doorAt = [F, uc]; const dep = ovd.porch === 'recess' ? .7 : ovd.porch ? .16 : s === VIC ? (gs % 3 ? .55 : .2) : s === EDW ? .7 : .45, ex = dep > .4 ? .14 : 0, h = { u0: u0 - ex, u1: u1 + ex, v0: f - .02, v1: top }; holes.push(h);
    F.glass(u0, u1, f, top, -dep, t, c, this.sd(), fan * 100); if (ex) { F.rect(u0 - ex, u0, f, top, -dep, this.trimM, 150); F.rect(u1, u1 + ex, f, top, -dep, this.trimM, 150); }
    F.side(h.u0, h.v0, h.v1, -dep, 0, 1, this.style === THIRTIES ? this.wall : this.trimM, 70, 215); F.side(h.u1, h.v0, h.v1, -dep, 0, -1, this.style === THIRTIES ? this.wall : this.trimM, 70, 215); F.level(h.v1, h.u0, h.u1, -dep, 0, -1, this.trimM, 40, 130);
    F.level(f, h.u0, h.u1, -dep, .02, 1, gs & 1 ? paint([96, 50, 40], 120) : paint([70, 70, 74], 110), 110, 230);               // quarry-tile porch floor
    F.box(h.u0 - .1, h.u1 + .1, this.bottom, f, 0, .32, this.stone, 'FLRT'); if (f > .28) F.box(h.u0 - .1, h.u1 + .1, this.bottom, f - .17, .32, .62, this.stone, 'FLRT');
    if (hi > 1 && ovd.porch !== 'none' && ovd.porch !== 'recess' || hi > 1 && ovd.porch === 'recess' && s === VIC) {
      if (s === VIC && ovd.porch !== 'canopy') { const p = this.stone; F.box(h.u0 - .2, h.u0, f, top + .05, 0, .06, p, 'FLR'); F.box(h.u1, h.u1 + .2, f, top + .05, 0, .06, p, 'FLR'); F.box(h.u0 - .24, h.u1 + .24, top + .05, top + .3, 0, .09, p, 'FLRB'); F.box(h.u0 - .3, h.u1 + .3, top + .3, top + .39, 0, gs % 3 ? .2 : .42, p, 'FLRTB'); if (gs % 3 === 0) for (const u of [h.u0 - .2, h.u1 + .06]) F.box(u, u + .14, top - .1, top + .3, .09, .3, p, 'FLRB'); }
      else { const y = Math.min(top + .32, this.fh(1) - .1), tl = mat(L.CLAY, 160, 160, 160), d = s === EDW ? .95 : .6, a = h.u0 - .35, b = h.u1 + .35; quad3(this.o, F.at(a, y - .12, d), F.at(b, y - .12, d), F.at(b, y + .38, .02), F.at(a, y + .38, .02), tl, [0, 0, b - a, 0, b - a, d * 1.15, 0, d * 1.15]); F.box(a, b, y - .24, y - .12, 0, d - .04, paint(this.joinery, 110), 'FLRB'); if (s === EDW) for (const u of [a + .02, b - .12]) F.box(u, u + .1, this.bottom, y - .24, d - .16, d - .06, paint(this.joinery, 110), 'FLRK'); else for (const u of [a + .04, b - .12]) beam(this.o, F.at(u, y - .75, .05), F.at(u, y - .24, d - .1), .07, .07, paint(this.joinery, 110)); }
      F.box(h.u1 + (s === VIC ? .3 : .16), h.u1 + (s === VIC ? .3 : .16) + .16, f + 1.6, f + 1.84, 0, .07, paint(BLACK, 80), 'FLRTB');            // meter or letter box / lamp
    }
  }
  bay(F, uc, ww, kind, lv, H, hi) {
    const s = this.style, dep = kind === 'round' ? .8 : kind === 'cant' ? .75 : .7, a = uc - ww / 2, b = uc + ww / 2, wt = s === THIRTIES ? this.winT() : s === EDW ? this.winT() : this.winT() === W.SASH22 ? W.SASH11 : this.winT(), P = kind === 'square' ? [[a, 0], [a, dep], [b, dep], [b, 0]] : kind === 'cant' ? [[a, 0], [a + dep * .8, dep], [b - dep * .8, dep], [b, 0]] : [[a, 0], [a + ww * .1, dep * .62], [a + ww * .32, dep], [b - ww * .32, dep], [b - ww * .1, dep * .62], [b, 0]];
    const tops = []; for (let i = 0; i < lv; i++) { const f = this.fh(i); tops.push([f + (s === THIRTIES ? .9 : i ? .82 : .74), Math.min(f + (s === THIRTIES ? 2.15 : 2.42 - i * .1), this.fh(i + 1) - (i === lv - 1 && lv === this.ns ? .22 : .3))]); }
    const post = this.trimM, apron = s === THIRTIES ? (this.gs % 5 < 2 ? mat(L.CLAY, 165, 165, 165, 0, 0, this.seed & 255) : this.gs % 5 < 4 ? paint([232, 228, 216], 0, 40) : this.wall) : s === EDW && this.gs & 2 ? mat(L.CLAY, 165, 160, 160, 0, 0, this.seed & 255) : this.wall, topV = lv === this.ns ? H : Math.min(this.fh(lv) - .05, tops[lv - 1][1] + .34);
    for (let k = 0; k + 1 < P.length; k++) {
      const G = F.span(P[k][0], P[k][1], P[k + 1][0], P[k + 1][1]), l = G.len, pw = kind === 'round' ? .045 : .11, nar = l < .5;
      let v = this.bottom; for (let i = 0; i < lv; i++) {
        const [s0, s1] = tops[i]; G.rect(0, l, v, s0, 0, i ? apron : this.wall); const n = l > 1.5 && kind !== 'round' && s !== THIRTIES ? (l > 2.2 ? 3 : 2) : 1, cw = (l - pw * 2 - (n - 1) * .1) / n;
        if (nar) G.rect(0, l, s0, s1, 0, post); else { if (this.hi) { G.box(0, pw, s0, s1, -.05, .0, post, 'FR'); G.box(l - pw, l, s0, s1, -.05, 0, post, 'FL'); for (let q = 0; q < n; q++) { const u = pw + q * (cw + .1); G.glass(u, u + cw, s0 + .02, s1, -.05, wt, this.joinery, this.sd()); if (q) G.box(u - .1, u, s0, s1, -.05, 0, post, 'FLR'); } } else { G.rect(0, l, s0, s1, 0, post); G.glass(pw, l - pw, s0, s1, .02, wt, this.joinery, this.sd()); } }
        if (this.hi) { G.box(-.03, l + .03, s0 - .07, s0 + .02, -.05, .06, post, 'FTB'); G.box(-.02, l + .02, s1, s1 + .2, -.02, .025, post, 'FB'); G.box(-.05, l + .05, s1 + .2, s1 + .28, 0, .09, post, 'FTB'); } else G.rect(0, l, s1, s1 + .28, .02, post); v = s1 + .2;
      }
      G.rect(0, l, v, topV, 0, lv === this.ns ? apron : post, 255, 200);
    }
    const pitch = lv < this.ns ? .62 : .02, rm = this.gs & 4 || lv < 1 ? paint(LEAD, 120) : this.roof.l === L.FELT ? mat(L.SLATE) : this.roof, O = P.map(p => [uc + (p[0] - uc) * 1.05, p[1] ? p[1] + .09 : 0]);
    if (lv < this.ns) for (let k = 0; k + 1 < O.length; k++) { const p = O[k], q = O[k + 1], A = F.at(p[0], topV, p[1]), B = F.at(q[0], topV, q[1]), C = F.at(uc + (q[0] - uc) * .55, topV + pitch, .0), D = F.at(uc + (p[0] - uc) * .55, topV + pitch, .0); quad3(this.o, A, B, C, D, rm, [0, 0, 1, 0, 1, 1, 0, 1]); }
    else plane3(this.o, O.map(p => F.at(p[0], topV, p[1])), rm);
  }
  /* small front gable over a two-storey bay */
  gablet(F, uc, ww, H) {
    const rise = ww * .42, d0 = .82, a = uc - ww / 2, b = uc + ww / 2, back = Math.min(3.2, rise / .55 + .3), j = paint(this.joinery, 110), k = this.gs % 3, m = k === 0 ? paint([234, 230, 218], 0, 40) : k === 1 ? mat(L.CLAY, 165, 160, 160) : mat(L.PEBBLE, 178, 174, 166);
    const A = F.at(a, H, d0), B = F.at(b, H, d0), T = F.at(uc, H + rise, d0), Tb = F.at(uc, H + rise, -back), Ab = F.at(a, H, -.1), Bb = F.at(b, H, -.1);
    F.poly([a, H, b, H, uc, H + rise], d0 - .05, m); F.level(H, a, b, 0, d0, -1, j, 150);
    const l = Math.hypot(ww / 2, rise), O = .1; quad3(this.o, A, T, Tb, Ab, this.roof, [d0, 0, d0, l, -back, l, 0, 0].map(v => v)); quad3(this.o, T, B, Bb, Tb, this.roof, [d0, l, d0, 0, 0, 0, -back, l]);
    if (this.hi) { beam(this.o, F.at(a - .08, H - .1, d0 + .03), F.at(uc, H + rise - .04, d0 + .03), .06, .2, j); beam(this.o, F.at(uc, H + rise - .04, d0 + .03), F.at(b + .08, H - .1, d0 + .03), .06, .2, j); if (k === 0 && this.hi > 1) for (let i = -2; i <= 2; i++) { const u = uc + i * ww * .16, h = rise * (1 - Math.abs(i) * .32) - .12; if (h > .15) F.box(u - .05, u + .05, H, H + h, d0 - .05, d0 - .02, paint([44, 38, 34], 150), 'FLR'); } beam(this.o, Tb, F.at(uc, H + rise, d0 + .04), .2, .08, clayOf(this.roof)); }
  }

  back(F, len, bot, H, hi, m) {
    if (len > 5 && this.ns > 1 && !this.rear) { if (this.style === POSTWAR) return this.flats(F, len, bot, H, hi, m, false); if (this.style === MODERN) return this.modern(F, len, bot, H, hi, m, false); }
    if ((this.style === POSTWAR || this.style === MODERN) && len > 2 && len <= 5 && !this.rear) { const h = []; this.column(F, len / 2, Math.min(1.2, len - .9), H, h); F.wall(0, len, bot, H, m, h, hi && !this.par ? .3 : 0); return; }
    const n = Math.max(1, Math.round(len / 3.9)), cw = len / n; if (H > 2.5) for (let i = 0; i < this.ns; i++) for (let k = 0; k < n; k++) { if (this.r() > (len < 5.5 ? .62 : .72)) continue; const f = this.fh(i), ww = pick(this.r(), [.9, 1.1, 1.5, .6]), h = ww < .7 ? .9 : 1.25, top = Math.min(f + 2.15, H - .2, this.fh(i + 1) - .3), uc = (k + .3 + this.r() * .4) * cw; if (uc - ww / 2 < .3 || uc + ww / 2 > len - .3 || top - h < this.base) continue; this.win(F, uc - ww / 2, uc + ww / 2, top - h, top, this.r() < .5 ? W.UPVC : this.winT(), { flat: 1 }); }
    F.wall(0, len, bot, H, m, [], hi && !this.par ? .3 : 0);
  }

  flats(F, len, bot, H, hi, m, isFront) {
    const gs = this.gs, holes = [], nU = Math.max(1, Math.round(len / 6.2)), uw = len / nU, conc = paint([206, 202, 192], 0, 120), pan = pick((gs % 97) / 97, [[214, 210, 200], [120, 140, 150], [150, 80, 60], [96, 118, 104], [226, 222, 212]]), bal = gs % 5 < 3 && this.ns > 1 && isFront && len > 9, band = gs % 4 === 0, ent = isFront ? Math.min(nU - 1, nU >> 1) : -1;
    for (let k = 0; k < nU; k++) {
      const a = k * uw, fl = k & 1, X = (p, q) => fl ? [a + uw - q, a + uw - p] : [a + p, a + q];
      for (let i = 0; i < this.ns; i++) {
        const f = this.fh(i), v1 = Math.min(f + 2.25, H - .18), v0 = v1 - 1.35;
        if (k === ent && !i) { const [p, q] = X(uw * .5 - .9, uw * .5 + .9); const h = { u0: p, u1: q, v0: f - .02, v1: f + 2.3 }; if (this.hi) { holes.push(h); F.reveal(p, q, h.v0, h.v1, .5, conc); F.glass(p, q, h.v0, h.v1, -.5, W.DOORMOD, [72, 74, 78], this.sd()); F.box(p - .4, q + .4, f + 2.4, f + 2.58, 0, 1.3, conc, 'FLRTB'); } else F.glass(p, q, h.v0, h.v1, .02, W.DOORMOD, [72, 74, 78], this.sd()); continue; }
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
    const gs = this.gs, holes = [], nU = Math.max(1, Math.round(len / 4.1)), uw = len / nU, fr = gs & 1 ? [58, 61, 66] : [40, 42, 45], office = gs % 3 === 0 && this.ns > 1, clad = gs % 4 === 0 ? mat(L.BROWN, 120, 96, 80, 0, 200) : paint([86, 90, 96], 120), topClad = this.ns > 2 && gs % 3 === 1;
    if (len < 1.8) { F.wall(0, len, bot, H, m); return; } const tv = topClad ? this.fh(this.ns - 1) : 1e9;
    for (let k = 0; k < nU; k++) for (let i = 0; i < this.ns; i++) {
      const a = k * uw, f = this.fh(i), v1 = Math.min(f + 2.35, H - .2), bal = !office && i && k % 2 === (gs >> 4) % 2 && uw > 3, ww = office ? uw - .7 : bal ? Math.min(2.4, uw - .8) : Math.min(1.25, uw - .7), uc = a + uw / 2 + (office || bal ? 0 : (i + k) % 2 ? .25 : -.25), v0 = office ? f + .75 : bal ? f + .04 : (gs >> 2) % 3 ? f + .85 : f + .4; if (ww < .4) continue;
      if (isFront && !i && k === (nU >> 1)) { const p = a + uw / 2 - .85, q = p + 1.7; if (this.hi) { holes.push({ u0: p, u1: q, v0: f - .02, v1: f + 2.4 }); F.reveal(p, q, f - .02, f + 2.4, .35, m); F.glass(p, q, f - .02, f + 2.4, -.35, W.DOORMOD, fr, this.sd()); F.box(p - .3, q + .3, f + 2.5, f + 2.62, 0, 1.1, clad, 'FLRTB'); } else F.glass(p, q, f, f + 2.4, .02, W.DOORMOD, fr, this.sd()); continue; }
      const h = this.win(F, uc - ww / 2, uc + ww / 2, v0, v1, W.MODERN, { c: fr, dep: .14, office }); if (h) holes.push(h);
      if (!office && !bal && gs % 5 < 2) F.rect(uc + ww / 2 + .02, uc + ww / 2 + .55, v0, v1, .012, clad, 240);
      if (bal) { const p = uc - 1.45, q = uc + 1.45; F.box(p, q, f - .2, f - .02, 0, 1.35, paint([176, 176, 174], 150), 'FLRTB'); const G = F.span(p, 1.32, q, 1.32); G.glass(0, G.len, f, f + 1.08, 0, W.BALU, fr, this.sd()); if (this.hi) { F.back(p, q, f, f + 1.08, 1.31, paint([150, 164, 166], 60)); for (const [u, dir] of [[p, 1], [q, -1]]) { const S = dir > 0 ? F.span(p, 0, p, 1.32) : F.span(q, 1.32, q, 0); S.glass(0, S.len, f, f + 1.08, 0, W.BALU, fr, this.sd()); } F.box(p - .02, q + .02, f + 1.08, f + 1.13, 1.28, 1.35, paint(fr, 80), 'FTBK'); } }
    }
    if (topClad) { F.wall(0, len, bot, tv, m, holes); F.wall(0, len, tv, H, clad, holes); } else F.wall(0, len, bot, H, m, holes);
  }

  parade(F, len, bot, H, w, hi, m, isFront) {
    const gs = this.gs, holes = [], shop = this.shop && w[6] < 90 && len > 2.4, nU = this.ov.shops && isFront ? this.ov.shops.length : Math.max(1, Math.round(len / 5.6)), uw = len / nU, g = shop ? Math.min(3.45, H - .25) : 0; if (shop) {
      const main = isFront ? 0 : 50; for (let i = 0; i < nU; i++) this.shopfront(F, i * uw, (i + 1) * uw, bot, g, this.sn + (this.un = (this.un ?? -1) + 1), hi, w, main ? -1 : i); holes.push({ u0: 0, u1: len, v0: bot, v1: g });
    }
    for (let i = shop ? 1 : 0; i < this.ns; i++) {
      const pf = isFront && this.ov.floors && this.ov.floors[i], pw = this.ov.windows || {}; if (pf !== undefined && pf !== false && isFront && this.ov.floors) { const L0 = Array.isArray(pf) ? pf : Array.from({ length: pf }, (_, k) => [(k + .5) / pf]); for (const q of L0) { const ww = q[1] || pw.w || 1.05, h = q[2] || pw.h || 1.6, y = this.fh(i) + (q[3] ?? pw.sill ?? .8), uc = clamp(q[0] * len, ww / 2 + .08, len - ww / 2 - .08), y1 = Math.min(y + h, this.fh(i + 1) - .35, H - .15), r = y1 - y > .3 && this.win(F, uc - ww / 2, uc + ww / 2, y, y1, q[4] ? WT[q[4]] : this.winT()); if (r) holes.push(r); } continue; }
      const f = this.fh(i), v0 = f + .85, v1 = Math.min(this.fh(i + 1) - .45, f + 2.45 - i * .1, H - .25); if (v1 - v0 < .6) continue; const n = Math.max(1, Math.round(len / 2.35)), cw = len / n, trip = gs % 7 === 0;
      for (let k = 0; k < n; k++) { const ww = trip ? 1.6 : 1.02, uc = (k + .5) * cw; if (cw < ww + .3) continue; const h = this.win(F, uc - ww / 2, uc + ww / 2, v0, v1, this.winT(), { fancy: i === 1 && gs % 3 === 0 }); if (h) holes.push(h); }
    }
    F.wall(0, len, bot, H, m, holes);
    if (this.hi && H > 5) { if (gs % 3 !== 1) F.box(0, len, H - this.par - .24, H - this.par - .02, 0, .13, this.stone, 'FLRTB'); if (gs % 4 === 2 && this.ns > 2) F.box(0, len, this.fh(2) + .5, this.fh(2) + .62, 0, .05, this.stone, 'FTB'); if (gs % 5 === 0 && this.flat && len > 5) { const c = len / 2, t = H + .07; F.poly([c - 1.5, t, c + 1.5, t, c + .9, t + .75, c - .9, t + .75], -.02, m); F.box(c - .95, c + .95, t + .75, t + .85, -.2, .06, this.stone, 'FLRTB'); F.rect(c - .55, c + .55, t + .12, t + .55, 0, this.stone); } }
    if (hi > 2 && this.seed & 1) this.pipeUp(F, len - .16, g + .1, H);
  }
  pipeUp(F, u, a, H) { F.box(u, u + .08, a, H - .1, .02, .1, paint([60, 60, 60], 110), 'FLR'); }
  shopfront(F, a, b, bot, g, n, hi, w, k0) {
    const so = this.ov.shops && this.ov.shops[k0], idx = so >= 0 ? so : (n * 43) % SIGNS.length, S = SIGNS[idx], kind = S[1], fin = S[5], board = S[2], let2 = S[4], r = rng(n * 911 + (this.seed & 255)), uw = b - a, closed = S[0] === 'Lease of Life' || r() < .04, modern = fin === 2 || !(this.gs % 3) && r() < .5, LC = S[3][0] * 65536 + S[3][1] * 256 + S[3][2], lum = (board[0] * .3 + board[1] * .59 + board[2] * .11);
    const fr = modern ? pick(r(), [[200, 202, 204], [58, 60, 64], [236, 236, 234]]) : lum > 190 ? [board[0] * .86, board[1] * .86, board[2] * .86] : r() < .75 ? board : WHITE, fm = paint(fr, 95, 40), fv0 = g - .72, fv1 = g - .1, pil = .24, stall = modern ? .12 : .52, door = pick(r(), [0, 1, 1, 2]);
    const F2 = F, sd = n * 13 + 5, seed = sd & 255;
    if (!this.hi) { F.glass(a + pil, b - pil, .15, fv0, .02, W.SHOP, fr, seed, kind, closed); F.glass(a, b, fv0, fv1, .06, W.SIGN, board, seed, idx, fin, .06, LC); F.rect(a, a + pil, bot, fv0, .02, fm); F.rect(b - pil, b, bot, fv0, .02, fm); F.rect(a, b, bot, .15, .01, fm); F.rect(a, b, fv1, g, .03, fm); return; }
    // pilasters with consoles, fascia tipped forward, cornice
    const pm = modern ? (this.wall) : lum > 190 || r() < .5 ? this.stone : fm; for (const [p, q] of [[a, a + pil], [b - pil, b]]) { F.box(p, q, bot, fv0 + .02, -.1, .07, pm, 'FLR'); F.box(p - .0, q + .0, bot, .32, .07, .1, pm, 'FLRT'); if (!modern) { F.box(p + .02, q - .02, fv0 - .02, fv1 + .06, .05, .24, pm, 'FLRTB'); F.box(p + .05, q - .05, fv0 - .16, fv0 - .02, .05, .15, pm, 'FLRB'); } else F.box(p, q, fv0, fv1 + .04, 0, .1, pm, 'FLR'); }
    const fa = a + pil, fb = b - pil, tip = fin === 2 ? .16 : .1, tb = fin === 2 ? .22 : .16; F.glass(fa, fb, fv0, fv1, tip, W.SIGN, board, seed, idx, fin, tb, LC); const bm = paint(board, 110); F.level(fv0, fa, fb, -.1, tip, -1, bm, 60, 160); F.level(fv1, fa, fb, 0, tb, 1, bm);
    if (!modern) { F.box(a, b, fv1, fv1 + .1, 0, .3, fm, 'FLRTB'); F.level(fv1 + .101, a, b, 0, .29, 1, paint(LEAD, 120)); } else F.box(a, b, fv1, g, 0, .05, fm, 'FTB'); if (!modern) F.rect(a, b, fv1 + .1, g, 0, this.wall);
    // glazing
    const D = -.12, dw = 1.0, head = 2.32, total = fb - fa; let d0 = door === 0 ? fa + .1 : door === 2 ? fb - .1 - dw : (fa + fb) / 2 - dw / 2, rec = r() < .55 && total > 3 ? .85 : .12; if (kind === 4) { rec = .3; }
    const sm = modern ? fm : r() < .4 ? mat(L.ORANGE, 150, 150, 150, 90) : fm, pane = (p, q) => {
      if (q - p < .25) { F.box(p, q, bot, fv0, D, D + .04, fm, 'F'); return; }
      F.box(p, q, bot, stall, D, -.02, sm, 'FT'); F.box(p, q, stall, stall + .07, D - .02, .03, fm, 'FTB'); const n2 = Math.max(1, Math.round((q - p) / (kind === 4 ? .8 : modern ? 2.4 : 1.35))), cw = (q - p) / n2, tr = !modern || kind === 4; F.glass(p, q, stall + .07, tr ? head : fv0, D, W.SHOP, fr, seed, kind, closed);
      if (tr) { F.glass(p, q, head + .06, fv0, D, kind === 4 ? W.LEADED : W.SHOP, fr, seed, kind, closed); F.box(p, q, head, head + .06, D, D + .07, fm, 'FTB'); } for (let k = 0; k <= n2; k++) { const u = clamp(p + k * cw - .025, p, q - .05); F.box(u, u + .05, stall, fv0, D, D + .06, fm, 'FLR'); }
      if (!modern && !closed && hi > 2) F.level(stall + .07, p, q, D - .5, D, 1, paint([180, 170, 150], 0), 160);
    };
    pane(fa, d0); pane(d0 + dw, fb);
    const dd = D - rec + .12; if (rec > .4) { for (const [p, q, s] of [[d0, 0, 1], [d0 + dw, 0, -1]]) { const sp = s > 0 ? .0 : 0; F.side(p + sp, bot, stall, dd, D, s, sm, 90, 220); const G = s > 0 ? F.span(p, dd, p, D) : F.span(p, D, p, dd); /* faces the doorway */ const I = s > 0 ? F.span(p, D, p, dd) : F.span(p, dd, p, D); I.glass(0, I.len, stall, fv0, 0, W.SHOP, fr, seed, kind, closed); } }
    else { F.side(d0, bot, fv0, dd, D, 1, fm, 120); F.side(d0 + dw, bot, fv0, dd, D, -1, fm, 120); }
    F.glass(d0, d0 + dw, .03, 2.12, dd, W.DOORGLASS, fr, seed, kind, closed); F.box(d0, d0 + dw, 2.12, 2.2, dd, dd + .05, fm, 'FTB'); F.glass(d0, d0 + dw, 2.2, fv0, dd, W.SHOP, fr, seed, kind, closed); F.level(.03, d0, d0 + dw, dd, .0, 1, paint([92, 90, 86], 100), 90, 230); F.box(d0, d0 + dw, bot, .03, -.05, 0, paint([92, 90, 86], 100), 'F'); F.level(fv0, fa, fb, dd, .02, -1, fm, 60);
    if (hi < 2) return;
    // awning
    if (!modern && r() < .3 && uw > 3.4 && kind !== 2 && kind !== 15 && w[6] > 18) { const out = 1.25, y1 = fv0 + .02, y0 = y1 - .5, c1 = paint(lum > 190 ? let2 : board, 200), c2 = r() < .5 ? c1 : paint([236, 232, 220], 200), n3 = 12, sw = (fb - fa) / n3; for (let k = 0; k < n3; k++) { const p = fa + k * sw, q = p + sw, cm = k & 1 ? c2 : c1; quad3(this.o, F.at(p, y0, out), F.at(q, y0, out), F.at(q, y1, .12), F.at(p, y1, .12), cm, [0, 0, 1, 0, 1, 1, 0, 1]); quad3(this.o, F.at(q, y0 - .01, out), F.at(p, y0 - .01, out), F.at(p, y1 - .01, .12), F.at(q, y1 - .01, .12), cm, [0, 0, 1, 0, 1, 1, 0, 1], 120); F.rect(p, q, y0 - .2, y0, out, cm); F.back(p, q, y0 - .2, y0, out - .005, cm, 150); } }
    // hanging sign
    if (r() < (kind === 4 ? 1 : .42)) { const u = r() < .5 ? a + .12 : b - .12, v = g + .15, sz = kind === 4 ? .8 : .56, ic = [1, 0, 7, 3, 4, 8, 14, 1, 13, 2, 6, 3, 5, 18, 17, 19][kind], c = kind === 4 ? board : modern ? let2 : board, A = F.span(u, .16 + sz, u, .16), B = F.span(u, .16, u, .16 + sz), im = paint(BLACK, 100); const fg = lum > 140 ? 1 : 0; A.glass(0, sz, v, v + sz, .03, W.ICON, c, seed, ic, idx); B.glass(0, sz, v, v + sz, .03, W.ICON, c, seed, ic, idx); F.box(u - .03, u + .03, v - .02, v, .16, .16 + sz, im, 'FLRTB'); F.box(u - .03, u + .03, v + sz, v + sz + .025, 0, .2 + sz, im, 'FLRTB'); F.box(u - .03, u + .03, v, v + sz, .14, .16, im, 'FK'); F.box(u - .03, u + .03, v, v + sz, .16 + sz, .18 + sz, im, 'FK'); }
    if (r() < .5) F.box(b - .3, b - .02, g + .25, g + .5, 0, .16, paint(pick(r(), [[220, 40, 36], [240, 240, 240], [250, 200, 40], [40, 90, 170]]), 90), 'FLRTB');      // alarm box
    if (!modern && r() < .35) for (let k = 0; k < 4; k++) { const u = fa + (k + .5) * total / 4; F.box(u - .015, u + .015, fv1 + .12, fv1 + .16, .28, .62, paint(BLACK, 90), 'LRTB'); F.box(u - .06, u + .06, fv1 + .02, fv1 + .16, .58, .68, paint(BLACK, 90), 'FLRTB'); }   // swan-neck lamps
  }

  roofing() {
    const rm = this.roof, front = this.front, o = this.o;
    for (const f of this.roofs) { const P = [], q = []; for (let i = 0; i < f.length; i += 3) { P.push(this.P(f[i], f[i + 1], f[i + 2] / 10)); q.push(f[i] / 10, f[i + 1] / 10); } if (P.length < 3) continue; if (!(this.fl & 64)) this.poly.push(q); plane3(o, P, rm, 255); f.P = P; }
    if (this.fl & 64) { const q = [], P = []; for (const w of this.ring()) { q.push(w[0] / 10, w[1] / 10); P.push([this.X(w[0]), this.z0 + this.eaves - .02, this.Y(w[1])]); } if (P.length > 2) { this.poly.push(q); plane3(o, P, paint(LEAD, 150), 255); } }
    if (!this.hi && this.ridges.length && !this.flat) return;
    const rg = clayOf(rm); if (rm.l === L.CLAY) { rg.r = rm.r * .92; rg.g = rm.g * .92; rg.b = rm.b * .92; rg.l = L.CLAY; }
    for (const e of this.ridges) { const a = this.P(e[0], e[1], e[2] / 10 - .05), b = this.P(e[3], e[4], e[5] / 10 - .05); beam(o, a, b, .24, .13, rg); }
    if (this.flat) { if (this.hi === 2 && this.poly[0] && this.poly[0].length > 7 && !this.upper && this.style !== SHED) this.clutter(); return; }
    if (this.upper || this.style === SHED || this.style === MODERN) return;
    // dormers and rooflights on the larger slopes
    for (const f of this.roofs) {
      if (!f.P || f.P.length < 4) continue; const P = f.P; let i0 = 0, bl = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(a[0] - b[0], a[2] - b[2]); if (Math.abs(a[1] - b[1]) < .12 && a[1] < this.z0 + this.eaves + .4 && l > bl) { bl = l; i0 = i; } } if (bl < 3.6) continue;
      const a = P[i0], b = P[(i0 + 1) % P.length], G = new Frame(o, this.g, a[0], 0, a[2], b[0] - a[0], b[2] - a[2]); let run = 0, rise = 0; for (const p of P) { const d = -((p[0] - a[0]) * G.nx + (p[2] - a[2]) * G.nz); if (d > run) { run = d; rise = p[1] - a[1]; } } if (run < 2.6 || rise < 1.3) continue; const y = a[1], sl = rise / run, isF = front && Math.abs(G.nx * (front[3] - front[1]) / 10 / front.len - 0) >= 0 && (G.nx * ((front[3] - front[1]) / 10) + G.nz * ((front[2] - front[0]) / 10)) / front.len > .7, q = this.r();
      const od = this.ov.dormers, nr = od ? od.rear || 0 : -1, nf = od ? od.front || 0 : -1; if (od && (isF ? nf : nr) > 1) { this._mul = (this._mul || 0); }
      const isR = front && (G.nx * ((front[3] - front[1]) / 10) + G.nz * ((front[2] - front[0]) / 10)) / front.len < -.7; if (isR && this.ns < 4 && (nr < 0 ? q < .3 : nr > 0) && rise > 2 && this.style !== PARADE) { // rear box dormer
        const ww = Math.min(bl - .9, 4.6), c = bl / 2, d = run * .16, v = y + sl * d, h = Math.min(2.1, rise - sl * d - .12), dm = pick(this.r(), [paint([98, 100, 106], 130), mat(L.CLAY, 150, 150, 150), paint([226, 224, 218], 0, 0)]), ba = d + h / sl; G.rect(c - ww / 2, c + ww / 2, v, v + h, -d, dm); G.glass(c - ww * .36, c - ww * .02, v + .5, v + h - .3, -d + .02, W.UPVC, WHITE, this.sd()); G.glass(c + ww * .08, c + ww * .34, v + .7, v + h - .3, -d + .02, W.UPVC, WHITE, this.sd());
        for (const [u, s] of [[c - ww / 2, -1], [c + ww / 2, 1]]) { const A = G.at(u, v, -d), B = G.at(u, v + h, -d), C = G.at(u, v + h, -ba); plane3(o, s < 0 ? [C, A, B] : [A, C, B], dm); } G.level(v + h, c - ww / 2 - .1, c + ww / 2 + .1, -ba, -d + .12, 1, mat(L.FELT, 150, 150, 150)); G.rect(c - ww / 2 - .1, c + ww / 2 + .1, v + h - .16, v + h, -d + .12, paint(WHITE, 130));
      } else if (isF && (nf < 0 ? q < (this.style === VIC && this.ns > 1 ? .16 : .06) : nf > 0) && rise > 1.8) { // pitched front dormer
        for (let di = 0; di < Math.max(1, nf); di++) { const ww = 1.25, c = nf > 0 ? bl * (di + .5) / nf : bl * (.35 + this.r() * .3), d = run * .2, v = y + sl * d, h = 1.25, pk = .5, j = paint(this.joinery, 120), ba = d + h / sl, bp = Math.min(run, d + (h + pk) / sl); G.rect(c - ww / 2, c + ww / 2, v, v + h, -d, j); G.glass(c - ww / 2 + .12, c + ww / 2 - .12, v + .14, v + h - .08, -d + .02, this.winT(), this.joinery, this.sd()); G.poly([c - ww / 2, v + h, c + ww / 2, v + h, c, v + h + pk], -d, j);
        for (const [u, s] of [[c - ww / 2, -1], [c + ww / 2, 1]]) { const A = G.at(u, v, -d), B = G.at(u, v + h, -d), C = G.at(u, v + h, -ba); plane3(o, s < 0 ? [C, A, B] : [A, C, B], rm, 220); const E = G.at(u + s * .12, v + h - .06, -d + .14), T = G.at(c, v + h + pk + .02, -d + .14), Tb = G.at(c, v + h + pk + .02, -bp), Eb = G.at(u + s * .12, v + h - .06, -ba); plane3(o, s < 0 ? [E, T, Tb, Eb] : [T, E, Eb, Tb], rm); } }
      } else if (this.ov.rooflights !== undefined ? isF && this.ov.rooflights : q > .62) { const n = this.ov.rooflights || (q > .85 ? 2 : 1); for (let k = 0; k < n; k++) { const c = bl * (n === 1 ? .5 : .3 + k * .4), d = run * .42, l = .95 / Math.hypot(1, sl), ww = .72, A = G.at(c - ww / 2, y + sl * d + .09, -d), T = [A, G.at(c + ww / 2, y + sl * d + .09, -d), G.at(c + ww / 2, y + sl * (d + l) + .09, -d - l), G.at(c - ww / 2, y + sl * (d + l) + .09, -d - l)]; plane3(o, T.map(p => [p[0], p[1] - .03, p[2]]), paint([70, 72, 76], 110)); const g = this.g, N = Math.hypot(1, sl), nx = G.nx * sl / N, ny = 1 / N, nz = G.nz * sl / N; g.room(4, 6); const s0 = g.n; T.forEach((p, i) => { const v = g.vert(p[0], p[1], p[2], nx, ny, nz, i === 1 || i === 2 ? ww : 0, i > 1 ? .95 : 0, 60, 62, 66, 255, W.ROOFLIGHT, this.sd(), 0, 0); g.s[2 * v] = ww; g.s[2 * v + 1] = .95; }); g.tri(s0, s0 + 1, s0 + 2); g.tri(s0, s0 + 2, s0 + 3); } }
    }
  }
  ring() { return this.outline || this.walls.map(w => [w[0], w[1]]); }
  clutter() {
    const q = this.poly[0]; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < q.length; i += 2) { x0 = Math.min(x0, q[i]); x1 = Math.max(x1, q[i]); y0 = Math.min(y0, q[i + 1]); y1 = Math.max(y1, q[i + 1]); } const A = (x1 - x0) * (y1 - y0), n = Math.min(6, A / 90 | 0);
    for (let k = 0; k < n; k++) { const x = x0 + (x1 - x0) * (.2 + this.r() * .6), y = y0 + (y1 - y0) * (.2 + this.r() * .6); if (!inside(q, x, y) || !inside(q, x + 1, y + 1) || !inside(q, x - 1, y - 1)) continue; const w = .8 + this.r() * 1.2, h = .5 + this.r() * .8, F = new Frame(this.o, this.g, x - 125 - w / 2, this.z0 + this.eaves, -(y - 125), 1, 0); F.box(0, w, 0, h, -w * .4, w * .4, this.r() < .5 ? paint([186, 188, 188], 110) : paint([150, 150, 146], 150), 'FLRTK'); }
  }
  /* overhang, gutter and fascia along the level eaves */
  eavesTrim() {
    if (this.flat || this.style === SHED && this.hi < 2) return; const ov = this.style === THIRTIES ? .38 : this.style === EDW ? .3 : .2, j = paint(this.style === VIC && this.gs & 1 ? this.trim : this.joinery, 120), gut = paint(this.r() < .55 ? BLACK : WHITE, 90);
    for (const w of this.walls) {
      if (w[4] < 1 || w.len < .5) continue; let z = this.eaves; if (w.length > 7) { let lo = 1e9, hi = -1e9; for (let i = 8; i < w.length; i += 2) { lo = Math.min(lo, w[i]); hi = Math.max(hi, w[i]); } if (hi - lo > 2.5) continue; z = lo / 10; }
      const F = this.frame(w); let sl = .55; for (const f of this.roofs) if (f.P) { let run = 0, rise = 0, on = 0; for (const p of f.P) { const du = (p[0] - F.x) * F.ux + (p[2] - F.z) * F.uz, d = -((p[0] - F.x) * F.nx + (p[2] - F.z) * F.nz); if (Math.abs(d) < .25 && du > -.4 && du < w.len + .4 && Math.abs(p[1] - this.z0 - z) < .3) on++; else if (d > run) { run = d; rise = p[1] - this.z0 - z; } } if (on >= 2 && run > .5) { sl = rise / run; break; } }
      const e = w[4] === 1 ? 0 : .0, a = -e, b = w.len + e, dn = sl * ov, P = [F.at(a, z - dn + .03, ov), F.at(b, z - dn + .03, ov), F.at(b, z + .03, 0), F.at(a, z + .03, 0)]; quad3(this.o, ...P, this.roof, [0, 0, b, 0, b, ov * 1.2, 0, ov * 1.2]);
      F.level(z - dn - .1, a, b, 0, ov - .02, -1, j, 90, 170); F.rect(a, b, z - dn - .1, z - dn + .02, ov - .02, j); if (this.hi === 2) F.box(a, b, z - dn - .09, z - dn + .015, ov - .02, ov + .09, gut, 'FLRB');
    }
  }
  chimneys() {
    let cn = 0; for (const c of this.ch) {
      if (this.ov.chimneys !== undefined ? cn++ >= this.ov.chimneys : this.r() < .07) continue; const [x, y, z, deg, pt] = c, pots = this.ov.pots || pt, a = deg * Math.PI / 180, big = this.style !== THIRTIES, l = clamp(.34 * pots + .25, .7, 2.2), t = big ? .62 : .58, h = big ? 1.35 + (this.gs % 5) * .13 : 1.05, zb = z / 10 - 1.25, p = this.P(x, y, zb), F = new Frame(this.o, this.g, p[0], p[1], p[2], Math.cos(a), -Math.sin(a)); F.uo = this.seed % 7;
      const k = this.wall, m = this.painted && this.wallK === L.PLASTER ? mat(L.STOCK, 140, 140, 140, 0) : mat(this.wallK === L.PEBBLE || this.wallK === L.PLASTER ? L.ORANGE : this.wallK, k.r * .9, k.g * .88, k.b * .88, 0, 0, this.gs & 255), H = h + 1.25, B = 'FLRTK';
      F.box(-l / 2, l / 2, 0, H, -t / 2, t / 2, m, B); if (!this.hi) { F.box(-l / 2 + .1, l / 2 - .1, H, H + .4, -.1, .1, paint(TERRA, 200), B); continue; }
      F.box(-l / 2 - .05, l / 2 + .05, H - .3, H - .15, -t / 2 - .05, t / 2 + .05, m, 'FLRTBK'); F.box(-l / 2 - .02, l / 2 + .02, H, H + .06, -t / 2 - .02, t / 2 + .02, paint([150, 146, 138], 0), 'FLRTK');
      F.box(-l / 2 - .04, l / 2 + .04, 1.0, 1.3, -t / 2 - .02, t / 2 + .02, paint(LEAD, 140), 'FLRK');
      const n = clamp(pots, 1, 6); for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * Math.min(.36, (l - .3) / Math.max(1, n - 1)), ph = .42 + ((this.seed >> i) & 3) * .1, r0 = .12, r1 = .09, s = 5, q = F.at(u, H + .05, 0), pm = this.r() < .82 ? paint([186, 104, 72], 215) : paint([206, 178, 128], 215); for (let k = 0; k < s; k++) { const a0 = k / s * 6.2832, a1 = (k + 1) / s * 6.2832, P = (A, r, v) => [q[0] + Math.cos(A) * r, q[1] + v, q[2] - Math.sin(A) * r]; quad3(this.o, P(a0, r0, 0), P(a1, r0, 0), P(a1, r1, ph), P(a0, r1, ph), pm, [0, 0, .1, 0, .1, .4, 0, .4], [170, 170, 255, 255]); } plane3(this.o, [0, 1, 2, 3, 4].map(k => [q[0] + Math.cos(k / 5 * 6.2832) * r1, q[1] + ph, q[2] - Math.sin(k / 5 * 6.2832) * r1]), paint([30, 26, 24], 255)); }
      if (this.hi === 2 && this.r() < .45) { const am = paint([150, 152, 154], 70), q = F.at(l * .3, H, t / 2 + .03), Y = q[1], hh = 1.5 + this.r(), an = this.r() < .8 ? 2.3 : .4, dx = Math.cos(an), dz = Math.sin(an); beam(this.o, [q[0], Y - .7, q[2]], [q[0] + .001, Y + hh, q[2]], .035, .035, am); const c0 = [q[0] - dx * .15, Y + hh, q[2] - dz * .15], c1 = [q[0] + dx * .95, Y + hh, q[2] + dz * .95]; beam(this.o, c0, c1, .025, .025, am); for (let i = 0; i < 6; i++) { const k = i / 5, px = c0[0] + (c1[0] - c0[0]) * k, pz = c0[2] + (c1[2] - c0[2]) * k; beam(this.o, [px + dz * .2, Y + hh, pz - dx * .2], [px - dz * .2, Y + hh, pz + dx * .2], .012, .012, am); } }
    }
  }
}
const inside = (q, x, y) => { let c = false; for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) if (q[i + 1] > y !== q[j + 1] > y && x < (q[j] - q[i]) * (y - q[i + 1]) / (q[j + 1] - q[i + 1]) + q[i]) c = !c; return c; };

const files = new Map();
async function cell(key) { if (!files.has(key)) { if (files.size > 60) files.delete(files.keys().next().value); files.set(key, index.has(key) ? gzJson(self.base + 'data/buildings/' + key + '.json.gz') : Promise.resolve(null)); } return files.get(key); }
async function make(cx, cy, lod) {
  const d = await cell(cx + '_' + cy); if (!d) return null; const t0 = performance.now(), o = new Stream(false), g = new Stream(true), poly = [];
  for (const b of d.b) try { const h = new House(o, g, b.map(v => Array.isArray(v) ? v.map(w => Array.isArray(w) ? w.slice() : w) : v), cx, cy, lod ? 0 : 2); if (typeof b[14] === 'string') special(h, b, lod); else h.build(); for (const p of h.poly) poly.push(p); } catch (e) { console.error('building ' + cx + '_' + cy, e.stack); }
  if (!o.n) return null; const O = o.done(), G = g.done(); let r = 0, y0 = 1e9, y1 = -1e9; for (let i = 0; i < O.p.length; i += 3) { r = Math.max(r, Math.hypot(O.p[i], O.p[i + 2])); y0 = Math.min(y0, O.p[i + 1]); y1 = Math.max(y1, O.p[i + 1]); }
  return { O, G, r: Math.hypot(r, (y1 - y0) / 2), ym: (y0 + y1) / 2, poly, ms: performance.now() - t0 };
}
let ready;
self.onmessage = async e => {
  const m = e.data; if (m.base !== undefined) { self.base = m.base; ready = Promise.all([fetch(m.base + 'assets/buildings/signs.json').then(r => r.json()), fetch(m.base + 'data/buildings/index.json').then(r => r.json())]).then(([s, i]) => { SIGNS = s.map(v => [v[0], v[1], hex(v[2]), hex(v[3]), hex(v[4]), v[5]]); index = new Set(i); }); return; }
  try { await ready; const r = await make(m.cx, m.cy, m.lod), T = []; if (r) for (const s of [r.O, r.G]) for (const k in s) if (s[k]) T.push(s[k].buffer); self.postMessage({ id: m.id, r }, T); } catch (err) { self.postMessage({ id: m.id, err: String(err && err.stack || err) }); }
};

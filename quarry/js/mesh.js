'use strict';
/* Lighting and meshing. A chunk is lit and meshed from a copy of itself plus a 16-block border of its eight
   neighbours: light travels at most 15 blocks, so that border is all the centre chunk can see. */

const PW = 48, PY = PW * PW, PN = PY * (WY + 1);
const PBL = new Uint8Array(PN), PSK = new Uint8Array(PN), PBK = new Uint8Array(PN);
const LQ = new Int32Array(1 << 20), lowLit = new Int16Array(PW * PW);
const LOFF = [1, -1, PW, -PW, PY, -PY];

const FACES = [
  { n: [1, 0, 0], u: [0, 1, 0], v: [0, 0, 1], swap: true, t: 1 },
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], swap: false, t: 1 },
  { n: [0, 1, 0], u: [0, 0, 1], v: [1, 0, 0], swap: false, t: 0 },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1], swap: false, t: 2 },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], swap: false, t: 1 },
  { n: [0, 0, -1], u: [0, 1, 0], v: [1, 0, 0], swap: true, t: 1 }
];
const CORN = [[0, 0], [1, 0], [1, 1], [0, 1]];
const pidx = a => a[0] + a[2] * PW + a[1] * PY;
for (const F of FACES) { F.on = pidx(F.n); F.ou = pidx(F.u); F.ov = pidx(F.v); }

/* vertex scratch: 12 bytes each = u16 x,y,z (sixteenths of a block) + tile, corner, ao|face, sky, block light, flags */
function scratch(bytes) { const buf = new ArrayBuffer(bytes); return { buf, u16: new Uint16Array(buf), u8: new Uint8Array(buf), n: 0 }; }
let MO = scratch(1 << 20), MW = scratch(1 << 17);
function room(S, verts) {
  if ((S.n + verts) * 12 <= S.buf.byteLength) return S;
  const g = scratch(S.buf.byteLength * 2); g.u8.set(S.u8); g.n = S.n;
  if (S === MO) MO = g; else MW = g;
  return g;
}
function vtx(S, x, y, z, tile, corner, aoface, sky, blk, flags) {
  const o = S.n * 12, h = o >> 1;
  S.u16[h] = x; S.u16[h + 1] = y; S.u16[h + 2] = z;
  S.u8[o + 6] = tile; S.u8[o + 7] = corner; S.u8[o + 8] = aoface; S.u8[o + 9] = sky; S.u8[o + 10] = blk; S.u8[o + 11] = flags;
  S.n++;
}
// a free-standing box inside one cell, coordinates in sixteenths from the chunk corner
function emitBox(S, x0, y0, z0, x1, y1, z1, tSide, tTop, sky, blk, flags) {
  S = room(S, 24);
  for (let f = 0; f < 6; f++) {
    const F = FACES[f], N = F.n, U = F.u, V = F.v, ti = F.t === 1 ? tSide : tTop;
    for (let i = 0; i < 4; i++) {
      const cu = CORN[i][0], cv = CORN[i][1];
      const ox = (N[0] > 0 ? 1 : 0) + cu * U[0] + cv * V[0], oy = (N[1] > 0 ? 1 : 0) + cu * U[1] + cv * V[1], oz = (N[2] > 0 ? 1 : 0) + cu * U[2] + cv * V[2];
      let a = cu, c = cv; if (F.swap) { a = cv; c = cu; }
      vtx(S, ox ? x1 : x0, oy ? y1 : y0, oz ? z1 : z0, ti, a | ((1 - c) << 1), 3 + f * 4, sky, blk, flags);
    }
  }
}

function lightAndMesh(c) {
  /* 1. copy the 3x3 neighbourhood */
  let yTop = 0; const nbs = [];
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const n = chunkAt(c.cx + dx, c.cz + dz);
    if (!n) return false;
    nbs.push(n); if (n.top > yTop) yTop = n.top;
  }
  yTop = Math.min(WY, yTop + 1);
  const lim = (yTop + 1) * PY;
  PBL.fill(0, 0, lim); PSK.fill(0, 0, lim); PBK.fill(0, 0, lim);
  for (let k = 0; k < 9; k++) {
    const n = nbs[k], d = n.data, ox = (k % 3) * 16, oz = Math.floor(k / 3) * 16, ty = Math.min(n.top, WY);
    for (let y = 0; y < ty; y++) for (let z = 0; z < 16; z++) { const s = (y * 16 + z) * 16; PBL.set(d.subarray(s, s + 16), (y * PW + oz + z) * PW + ox); }
  }
  for (let y = 0; y < yTop; y++) for (let i = 0; i < PW; i++) {       // wall the outer ring so light never leaves the copy
    const o = y * PY; PBL[o + i] = 13; PBL[o + 47 * PW + i] = 13; PBL[o + i * PW] = 13; PBL[o + i * PW + 47] = 13;
  }

  /* 2. sky light: straight down each column, then spread sideways */
  lowLit.fill(0);
  for (let z = 1; z < 47; z++) for (let x = 1; x < 47; x++) {
    const col = z * PW + x; let p = yTop * PY + col, L = 15, y = yTop - 1;
    PSK[p] = 15; p -= PY;
    for (; y >= 0; y--, p -= PY) { const f = LFILT[PBL[p]]; if (f >= 15) break; L -= f; if (L <= 0) break; PSK[p] = L; }
    lowLit[col] = y + 1;
  }
  let tail = 0;
  for (let z = 1; z < 47; z++) for (let x = 1; x < 47; x++) {
    const col = z * PW + x, lo = lowLit[col];
    const m = Math.min(yTop, Math.max(lowLit[col - 1], lowLit[col + 1], lowLit[col - PW], lowLit[col + PW]));
    for (let y = lo; y < m; y++) if (tail < LQ.length) LQ[tail++] = y * PY + col;
  }
  flood(PSK, tail, lim);

  /* 3. block light from torches, lamps, lava, lit furnaces */
  tail = 0;
  for (let p = 0, e = yTop * PY; p < e; p++) { const em = EMIT[PBL[p]]; if (em) { PBK[p] = em; LQ[tail++] = p; } }
  if (tail) flood(PBK, tail, lim, true);

  /* keep the centre chunk's light for creatures, spawning and the solar panel */
  const had = !!c.light, lt = c.light || (c.light = new Uint8Array(CH));
  let chg = 0;                                           // which borders saw their light change: those neighbours need a new mesh too
  for (let y = 0; y < yTop; y++) for (let z = 0; z < 16; z++) {
    let p = (y * PW + 16 + z) * PW + 16, i = (y * 16 + z) * 16;
    for (let x = 0; x < 16; x++, p++, i++) {
      const v = PSK[p] << 4 | PBK[p];
      if (had && lt[i] !== v) { if (x === 0) chg |= 1; else if (x === 15) chg |= 2; if (z === 0) chg |= 4; else if (z === 15) chg |= 8; }
      lt[i] = v;
    }
  }
  if (yTop < WY) lt.fill(0xF0, yTop * 256);
  if (chg) {
    const mark = (dx, dz) => { const n = chunkAt(c.cx + dx, c.cz + dz); if (n && n.meshed) n.dirty = true; };
    if (chg & 1) mark(-1, 0); if (chg & 2) mark(1, 0); if (chg & 4) mark(0, -1); if (chg & 8) mark(0, 1);
    if ((chg & 5) === 5) mark(-1, -1); if ((chg & 6) === 6) mark(1, -1); if ((chg & 9) === 9) mark(-1, 1); if ((chg & 10) === 10) mark(1, 1);
  }

  /* 4. mesh */
  MO.n = 0; MW.n = 0;
  const cornA = [0, 0, 0, 0], cornSky = [0, 0, 0, 0], cornBlk = [0, 0, 0, 0], vx = [0, 0, 0, 0], vy = [0, 0, 0, 0], vz = [0, 0, 0, 0], vc = [0, 0, 0, 0];
  const yEnd = Math.min(yTop, c.top);
  for (let y = 0; y < yEnd; y++) for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
    const p = (y * PW + 16 + z) * PW + 16 + x, b = PBL[p];
    if (!b) continue;
    const sh = SHAPE[b];
    if (sh >= 2) {
      const sky = PSK[p] * 17, blk = PBK[p] * 17, X = x * 16, Y = y * 16, Z = z * 16;
      if (sh === 2) {
        let S = room(MO, 16); const t = TSD[b], af = 3 + 2 * 4;
        const q = (ax, az, bx, bz) => {
          vtx(S, X + ax, Y, Z + az, t, 2, af, sky, blk, 4); vtx(S, X + bx, Y, Z + bz, t, 3, af, sky, blk, 4); vtx(S, X + bx, Y + 16, Z + bz, t, 1, af, sky, blk, 4); vtx(S, X + ax, Y + 16, Z + az, t, 0, af, sky, blk, 4);
        };
        q(2, 2, 14, 14); q(14, 14, 2, 2); q(2, 14, 14, 2); q(14, 2, 2, 14);
      } else if (sh === 3) {
        emitBox(MO, X + 7, Y, Z + 7, X + 9, Y + 10, Z + 9, TSD[b], TT[b], sky, blk, 1);
      } else {
        const t = TSD[b];
        emitBox(MO, X + 5, Y + 5, Z + 5, X + 11, Y + 11, Z + 11, t, t, sky, blk, 0);
        if (ENERGY[PBL[p + 1]]) emitBox(MO, X + 11, Y + 5, Z + 5, X + 16, Y + 11, Z + 11, t, t, sky, blk, 0);
        if (ENERGY[PBL[p - 1]]) emitBox(MO, X, Y + 5, Z + 5, X + 5, Y + 11, Z + 11, t, t, sky, blk, 0);
        if (ENERGY[PBL[p + PW]]) emitBox(MO, X + 5, Y + 5, Z + 11, X + 11, Y + 11, Z + 16, t, t, sky, blk, 0);
        if (ENERGY[PBL[p - PW]]) emitBox(MO, X + 5, Y + 5, Z, X + 11, Y + 11, Z + 5, t, t, sky, blk, 0);
        if (ENERGY[PBL[p + PY]]) emitBox(MO, X + 5, Y + 11, Z + 5, X + 11, Y + 16, Z + 11, t, t, sky, blk, 0);
        if (y > 0 && ENERGY[PBL[p - PY]]) emitBox(MO, X + 5, Y, Z + 5, X + 11, Y + 5, Z + 11, t, t, sky, blk, 0);
      }
      continue;
    }
    const liquid = sh === 1, water = b === 11, flat = liquid || b === 19 || EMIT[b] > 0;
    const topH = liquid && PBL[p + PY] !== b ? 14 : 16;
    const flags = (EMIT[b] ? 1 : 0) | (water ? 2 : 0) | (b === 12 ? 8 : 0) | (b === 15 || b === 17 ? 16 : 0);
    for (let f = 0; f < 6; f++) {
      if (f === 3 && y === 0) continue;
      const F = FACES[f], q = p + F.on, nb = PBL[q];
      if (OPQ[nb] || (nb === b && (liquid || b === 19))) continue;
      const N = F.n, U = F.u, V = F.v, ti = F.t === 0 ? TT[b] : F.t === 1 ? TSD[b] : TB[b];
      for (let i = 0; i < 4; i++) {
        const cu = CORN[i][0], cv = CORN[i][1], su = cu ? F.ou : -F.ou, sv = cv ? F.ov : -F.ov;
        const s1 = q + su, s2 = q + sv, s3 = s1 + sv;
        const b1 = PBL[s1], b2 = PBL[s2], b3 = PBL[s3];
        let ao = 3;
        if (!flat) { const o1 = OPQ[b1], o2 = OPQ[b2], o3 = OPQ[b3]; ao = (o1 && o2) ? 0 : 3 - (o1 + o2 + o3); }
        const k1 = LFILT[b1] >= 15, k2 = LFILT[b2] >= 15;
        let sky = PSK[q], blk = PBK[q], cnt = 1;
        if (!k1) { sky += PSK[s1]; blk += PBK[s1]; cnt++; }
        if (!k2) { sky += PSK[s2]; blk += PBK[s2]; cnt++; }
        if (!(k1 && k2) && LFILT[b3] < 15) { sky += PSK[s3]; blk += PBK[s3]; cnt++; }
        cornA[i] = ao; cornSky[i] = Math.round(sky / cnt * 17); cornBlk[i] = Math.round(blk / cnt * 17);
        const ox = (N[0] > 0 ? 1 : 0) + cu * U[0] + cv * V[0], oy = (N[1] > 0 ? 1 : 0) + cu * U[1] + cv * V[1], oz = (N[2] > 0 ? 1 : 0) + cu * U[2] + cv * V[2];
        let a = cu, cc2 = cv; if (F.swap) { a = cv; cc2 = cu; }
        vx[i] = (x + ox) * 16; vy[i] = y * 16 + (oy ? topH : 0); vz[i] = (z + oz) * 16; vc[i] = a | ((1 - cc2) << 1);
      }
      const S = room(water ? MW : MO, 4);
      const w = i => cornA[i] * 40 + cornSky[i] + cornBlk[i];
      const st = (w(0) + w(2) < w(1) + w(3)) ? 1 : 0;        // turn the quad so the diagonal follows the light
      for (let k = 0; k < 4; k++) { const i = (k + st) & 3; vtx(S, vx[i], vy[i], vz[i], ti, vc[i], cornA[i] + f * 4, cornSky[i], cornBlk[i], flags); }
    }
  }
  uploadChunk(c, MO, MW);
  c.meshed = true; c.dirty = false;
  return true;
}
function flood(A, tail, lim) {
  let head = 0;
  while (head < tail) {
    const p = LQ[head++], L = A[p];
    if (L <= 1) continue;
    for (let k = 0; k < 6; k++) {
      const n = p + LOFF[k];
      if (n >= lim || n < 0) continue;
      const f = LFILT[PBL[n]];
      if (f >= 15) continue;
      const nl = L - 1 - f;
      if (nl > A[n]) { A[n] = nl; if (tail < LQ.length) LQ[tail++] = n; }
    }
  }
}

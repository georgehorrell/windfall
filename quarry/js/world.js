'use strict';
/* Endless world: chunk store, terrain, caves, ores, trees. Everything is a pure function of the seed and the position,
   so a chunk comes out the same whichever order chunks are built in. */

let seed = 1;
const CH = CS * CS * WY;                    // voxels per chunk; index = (y*16 + z)*16 + x
const chunks = new Map();                   // numeric key -> chunk
const edits = new Map();                    // chunk key -> Map(local index -> block id); what the player changed
const ckey = (cx, cz) => (cx + 32768) * 65536 + (cz + 32768);
let lastC = null, lastK = -1;
function chunkAt(cx, cz) {
  const k = ckey(cx, cz);
  if (k === lastK) return lastC;
  const c = chunks.get(k) || null;
  if (c) { lastK = k; lastC = c; }
  return c;
}
function getB(x, y, z) {
  if (y < 0) return 13;
  if (y >= WY) return 0;
  const c = chunkAt(x >> 4, z >> 4);
  return c ? c.data[(y * 16 + (z & 15)) * 16 + (x & 15)] : 0;
}
const loadedAt = (x, z) => !!chunkAt(x >> 4, z >> 4);
// packed light at a cell: sky in the high nibble, block light in the low one
function getLight(x, y, z) {
  if (y >= WY) return 0xF0;
  if (y < 0) return 0;
  const c = chunkAt(x >> 4, z >> 4);
  if (!c || !c.light) return 0xF0;
  return c.light[(y * 16 + (z & 15)) * 16 + (x & 15)];
}

/* ---------- climate and height ---------- */
const BIOME = { OCEAN: 0, BEACH: 1, PLAINS: 2, FOREST: 3, DESERT: 4, SNOWY: 5, MOUNTAIN: 6, PEAK: 7, RIVER: 8 };
const BIOME_NAMES = ['Ocean', 'Beach', 'Plains', 'Forest', 'Desert', 'Snowy taiga', 'Mountains', 'Snowy peaks', 'River'];
let colH = 0, colBiome = 0;
function columnInfo(x, z) {
  // bend the coordinates first so coasts, ranges and rivers wander instead of following the noise grid
  const wx = x + (fbm2(x / 170, z / 170, seed + 201, 2) - 0.5) * 110, wz = z + (fbm2(x / 170, z / 170, seed + 202, 2) - 0.5) * 110;
  const c = sfbm(wx / 430, wz / 430, seed + 11, 4);           // continent: low is sea
  const er = sfbm(wx / 330, wz / 330, seed + 61, 3);          // how rough the land is
  const hill = sfbm(wx / 280, wz / 280, seed + 23, 3);        // where the ranges are
  let h;
  if (c < 0.30) h = SEA - 4 - (0.30 - c) * 75;
  else if (c < 0.36) h = SEA - 4 + (c - 0.30) / 0.06 * 7;
  else h = SEA + 3 + (c - 0.36) * 20;
  const land = smooth(0.33, 0.42, c);
  h += (fbm2(x / 96, z / 96, seed + 71, 4) - 0.44) * (5 + 38 * smooth(0.35, 0.8, er)) * (0.25 + 0.75 * land);
  const m = smooth(0.58, 0.8, hill) * smooth(0.36, 0.5, c);
  if (m > 0) { const r = 1 - Math.abs(2 * fbm2(wx / 140, wz / 140, seed + 91, 4) - 1); h += m * (8 + r * r * 58 + (fbm2(x / 30, z / 30, seed + 93, 3) - 0.5) * 20 * r); }
  h += (vnoise2(x / 13, z / 13, seed + 83) - 0.5) * 2.4;
  // rivers: thin winding bands where a slow noise crosses its midline, cut down to sea level
  const rv = Math.abs(fbm2(wx / 300, wz / 300, seed + 131, 3) - 0.5), river = c > 0.345 && rv < 0.05;
  if (river) { const t = smooth(0.006, 0.05, rv), bed = SEA - 3.5; if (h > bed) h = bed + (h - bed) * t * t; }
  h = Math.floor(h); if (h < 3) h = 3; if (h > WY - 7) h = WY - 7;
  const temp = sfbm(x / 560, z / 560, seed + 37, 3) - Math.max(0, h - SEA - 20) * 0.006;
  const moist = sfbm(x / 400, z / 400, seed + 53, 3);
  let b;
  if (h < SEA - 1) b = (river && c > 0.37) ? BIOME.RIVER : BIOME.OCEAN;
  else if (h <= SEA + 2 && (c < 0.41 || (river && rv < 0.022))) b = BIOME.BEACH;
  else if (h > SEA + 38) b = (h > SEA + 50 || temp < 0.34) ? BIOME.PEAK : BIOME.MOUNTAIN;
  else if (temp < 0.33) b = BIOME.SNOWY;
  else if (temp > 0.69 && moist < 0.46) b = BIOME.DESERT;
  else if (moist > 0.54) b = BIOME.FOREST;
  else b = BIOME.PLAINS;
  colH = h; colBiome = b;
}

/* ---------- ores, by depth, after Minecraft's distributions scaled to this world's height ---------- */
const tri = (lo, hi, peak) => r => { const u = r(), f = (peak - lo) / (hi - lo); return u < f ? lo + Math.sqrt(u * (hi - lo) * (peak - lo)) : hi - Math.sqrt((1 - u) * (hi - lo) * (hi - peak)); };
const uni = (lo, hi) => r => lo + r() * (hi - lo);
const ORES = [
  // block, veins per chunk, vein size, height pick
  [B.coal_ore, 16, 12, tri(30, 128, 76)],
  [B.iron_ore, 9, 8, tri(20, 60, 39)],
  [B.iron_ore, 3, 4, uni(1, 66)],
  [B.iron_ore, 10, 8, tri(70, 128, 108)],       // only lands in stone that high, so mountains
  [B.copper_ore, 9, 9, tri(24, 78, 55)],
  [B.tin_ore, 6, 7, uni(12, 56)],
  [B.gold_ore, 3, 8, tri(0, 48, 24)],
  [B.redstone_ore, 3, 7, uni(1, 39)],
  [B.redstone_ore, 4, 7, tri(0, 17, 2)],
  [B.lapis_ore, 2, 6, tri(16, 48, 31)],
  [B.diamond_ore, 4, 6, r => 1 + 38 * (1 - Math.sqrt(r()))],   // densest at the bottom
  [B.emerald_ore, 9, 1, tri(68, 128, 104)]
];
function placeOres(data, cx, cz) {
  const x0 = cx * 16, z0 = cz * 16;
  for (let ncz = cz - 1; ncz <= cz + 1; ncz++) for (let ncx = cx - 1; ncx <= cx + 1; ncx++) {
    for (let oi = 0; oi < ORES.length; oi++) {
      const o = ORES[oi], id = o[0], size = o[2], r = mulberry(hashInt(ncx, ncz, seed + 7919 * (oi + 1)));
      for (let v = 0; v < o[1]; v++) {
        const vx = ncx * 16 + r() * 16, vz = ncz * 16 + r() * 16, vy = o[3](r);
        const ang = r() * Math.PI, len = size / 8, dy = (r() - 0.5) * 2, rr = 0.6 + r() * 0.6;
        if (size === 1) {
          const x = Math.floor(vx) - x0, z = Math.floor(vz) - z0, y = Math.floor(vy);
          if (x >= 0 && x < 16 && z >= 0 && z < 16 && y > 0 && y < WY) { const i = (y * 16 + z) * 16 + x; if (data[i] === 3) data[i] = id; }
          continue;
        }
        if (vx + len + 3 < x0 || vx - len - 3 > x0 + 16 || vz + len + 3 < z0 || vz - len - 3 > z0 + 16) continue;
        const sx = Math.sin(ang) * len, sz = Math.cos(ang) * len, steps = size;
        for (let s = 0; s <= steps; s++) {
          const t = s / steps, px = vx - sx + 2 * sx * t, py = vy - dy + 2 * dy * t, pz = vz - sz + 2 * sz * t;
          const rad = (Math.sin(t * Math.PI) + 1) * size / 32 * rr + 0.5, r2 = rad * rad;
          for (let y = Math.floor(py - rad); y <= py + rad; y++) {
            if (y < 1 || y >= WY) continue;
            for (let z = Math.floor(pz - rad) - z0; z <= pz + rad - z0; z++) {
              if (z < 0 || z > 15) continue;
              for (let x = Math.floor(px - rad) - x0; x <= px + rad - x0; x++) {
                if (x < 0 || x > 15) continue;
                const ex = x + x0 + 0.5 - px, ey = y + 0.5 - py, ez = z + z0 + 0.5 - pz;
                if (ex * ex + ey * ey + ez * ez > r2) continue;
                const i = (y * 16 + z) * 16 + x;
                if (data[i] === 3) data[i] = id;
              }
            }
          }
        }
      }
    }
  }
}

/* ---------- trees ---------- */
function placeTrees(data, cx, cz) {
  const x0 = cx * 16, z0 = cz * 16;
  const put = (x, y, z, id, force) => {
    x -= x0; z -= z0;
    if (x < 0 || x > 15 || z < 0 || z > 15 || y < 1 || y >= WY) return;
    const i = (y * 16 + z) * 16 + x, c = data[i];
    if (force || c === 0 || SHAPE[c] === 2) data[i] = id;
  };
  // candidates sit on a 4-block grid; look three blocks past the border so a neighbour's canopy still lands here
  for (let gz = (z0 - 4) >> 2; gz <= (z0 + 19) >> 2; gz++) for (let gx = (x0 - 4) >> 2; gx <= (x0 + 19) >> 2; gx++) {
    const roll = hash2(gx, gz, seed + 301);
    if (roll > 0.5) continue;
    const x = gx * 4 + Math.floor(hash2(gx, gz, seed + 302) * 4), z = gz * 4 + Math.floor(hash2(gx, gz, seed + 303) * 4);
    if (x < x0 - 3 || x > x0 + 18 || z < z0 - 3 || z > z0 + 18) continue;
    columnInfo(x, z);
    const h = colH, b = colBiome;
    const chance = b === BIOME.FOREST ? 0.5 : b === BIOME.SNOWY ? 0.26 : b === BIOME.PLAINS ? 0.035 : b === BIOME.MOUNTAIN ? 0.05 : 0;
    if (roll > chance) continue;
    const lx = x - x0, lz = z - z0;
    if (lx >= 0 && lx < 16 && lz >= 0 && lz < 16) { const base = data[(h * 16 + lz) * 16 + lx]; if (base !== 1 && base !== 8 && base !== 2) continue; }
    const r = hash2(gx, gz, seed + 304);
    if (b === BIOME.SNOWY || (b === BIOME.MOUNTAIN && r > 0.4)) {
      const th = 6 + Math.floor(r * 4), top = h + th;
      for (let y = h + 3; y <= top + 1; y++) {
        const d = top + 1 - y, rad = d === 0 ? 0 : (d % 2 === 1 ? 1 : 2) + (d > 5 ? 1 : 0);
        for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) if (dx * dx + dz * dz <= rad * rad + 1) put(x + dx, y, z + dz, 17);
      }
      for (let y = h + 1; y <= top; y++) put(x, y, z, 16, true);
    } else {
      const th = 4 + Math.floor(r * 3);
      for (let dy = th - 2; dy <= th + 1; dy++) {
        const rad = dy < th ? 2 : 1;
        for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) {
          if (Math.abs(dx) === rad && Math.abs(dz) === rad && hash3(x + dx, dy, z + dz, seed + 305) < 0.6) continue;
          put(x + dx, h + dy, z + dz, 15);
        }
      }
      for (let y = h + 1; y <= h + th; y++) put(x, y, z, 14, true);
    }
  }
}

/* ---------- one chunk ---------- */
const GY = WY / 4 + 1;
const cg1 = new Float32Array(25 * GY), cg2 = new Float32Array(25 * GY), cg3 = new Float32Array(25 * GY);
const ca = new Float32Array(GY), cb = new Float32Array(GY), cc = new Float32Array(GY);
function generateChunk(cx, cz) {
  const data = new Uint8Array(CH), x0 = cx * 16, z0 = cz * 16;
  // cave fields on a coarse grid, interpolated per block
  for (let gy = 0; gy < GY; gy++) for (let gz = 0; gz < 5; gz++) for (let gx = 0; gx < 5; gx++) {
    const wx = x0 + gx * 4, wy = gy * 4, wz = z0 + gz * 4, i = (gy * 5 + gz) * 5 + gx;
    cg1[i] = vnoise3(wx / 26, wy / 17, wz / 26, seed + 401);
    cg2[i] = vnoise3(wx / 26, wy / 17, wz / 26, seed + 402);
    cg3[i] = vnoise3(wx / 44, wy / 28, wz / 44, seed + 403);
  }
  let top = 0;
  const hm = new Uint8Array(256), bm = new Uint8Array(256);
  for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
    columnInfo(x0 + x, z0 + z);
    const h = colH, b = colBiome; hm[z * 16 + x] = h; bm[z * 16 + x] = b;
    const gx = x >> 2, gz = z >> 2, fx = (x & 3) / 4, fz = (z & 3) / 4;
    for (let gy = 0; gy < GY; gy++) {
      const i = (gy * 5 + gz) * 5 + gx;
      const bl = (g) => { const a = g[i] + (g[i + 1] - g[i]) * fx, c = g[i + 5] + (g[i + 6] - g[i + 5]) * fx; return a + (c - a) * fz; };
      ca[gy] = bl(cg1); cb[gy] = bl(cg2); cc[gy] = bl(cg3);
    }
    const wet = h <= SEA + 1;
    const gravelly = vnoise2((x0 + x) / 9, (z0 + z) / 9, seed + 95) > 0.7;
    for (let y = 0; y <= h; y++) {
      let id;
      const depth = h - y;
      if (y === 0 || (y < 3 && hash3(x0 + x, y, z0 + z, seed + 5) < 0.5)) id = 13;
      else if (depth > 3 + (b === BIOME.DESERT || b === BIOME.BEACH ? 4 : 0)) id = 3;
      else switch (b) {
        case BIOME.OCEAN: id = depth > 2 ? 3 : (h < SEA - 9 || gravelly ? 6 : 5); break;
        case BIOME.RIVER: id = depth > 2 ? 3 : (gravelly ? 6 : (depth === 0 ? 5 : 2)); break;
        case BIOME.BEACH: id = depth > 3 ? 7 : 5; break;
        case BIOME.DESERT: id = depth > 3 ? 7 : 5; break;
        case BIOME.SNOWY: id = depth === 0 ? 8 : 2; break;
        case BIOME.MOUNTAIN: id = gravelly && depth < 2 ? 6 : 3; break;
        case BIOME.PEAK: id = depth < 2 ? 9 : 3; break;
        default: id = depth === 0 ? 1 : 2;
      }
      if (id !== 13 && y > 1 && !(wet && depth < 6)) {
        const gy = y >> 2, fy = (y & 3) / 4;
        const a = ca[gy] + (ca[gy + 1] - ca[gy]) * fy - 0.5, c2 = cb[gy] + (cb[gy + 1] - cb[gy]) * fy - 0.5, ch = cc[gy] + (cc[gy + 1] - cc[gy]) * fy;
        const rad = 0.058 * (0.55 + 0.45 * Math.min(1, depth / 10));
        if (a * a + c2 * c2 < rad * rad || (ch > 0.735 && depth > 8)) id = y <= 9 ? 12 : 0;
      }
      data[(y * 16 + z) * 16 + x] = id;
    }
    for (let y = h + 1; y <= SEA; y++) data[(y * 16 + z) * 16 + x] = (y === SEA && b === BIOME.SNOWY || (y === SEA && bm[z * 16 + x] === BIOME.PEAK)) ? 10 : 11;
    if (h > top) top = h;
    if (SEA > top) top = SEA;
  }
  placeOres(data, cx, cz);
  placeTrees(data, cx, cz);
  // ground cover
  for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
    const h = hm[z * 16 + x], b = bm[z * 16 + x], i = (h * 16 + z) * 16 + x, above = i + 256;
    if (h + 1 >= WY || data[above] !== 0) continue;
    const r = hash2(x0 + x, z0 + z, seed + 501);
    if (data[i] === 1) {
      if (r < (b === BIOME.PLAINS ? 0.16 : 0.07)) data[above] = 30;
      else if (r < (b === BIOME.PLAINS ? 0.185 : 0.08)) data[above] = r * 1000 % 2 < 1 ? 31 : 32;
    } else if (data[i] === 5 && b === BIOME.DESERT && r < 0.005) data[above] = 33;
  }
  const c = { cx, cz, key: ckey(cx, cz), data, top: Math.min(WY, top + 14), light: null, vao: null, vbo: null, nO: 0, nW: 0, meshed: false, dirty: false };
  const ed = edits.get(c.key);
  if (ed) for (const [i, id] of ed) data[i] = id;
  refreshTop(c);
  return c;
}
function refreshTop(c) {
  let y = WY - 1;
  const d = c.data;
  outer: for (; y > 0; y--) { const o = y * 256; for (let i = 0; i < 256; i++) if (d[o + i]) break outer; }
  c.top = y + 1;
}

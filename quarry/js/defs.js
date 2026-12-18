'use strict';
/* Block, item and recipe tables, plus the noise helpers every other file shares. */

const CS = 16, WY = 128, SEA = 62;

/* ---------- noise ---------- */
function hash2(x, z, s) {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function hash3(x, y, z, s) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 1103515245) ^ Math.imul(z, 668265263) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function hashInt(a, b, c) {
  let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) | 0;
}
function vnoise2(x, z, s) {
  const x0 = Math.floor(x), z0 = Math.floor(z), fx = x - x0, fz = z - z0;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash2(x0, z0, s), b = hash2(x0 + 1, z0, s), c = hash2(x0, z0 + 1, s), d = hash2(x0 + 1, z0 + 1, s);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
function vnoise3(x, y, z, s) {
  const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z), fx = x - x0, fy = y - y0, fz = z - z0;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), uz = fz * fz * (3 - 2 * fz);
  const l = (a, b, t) => a + (b - a) * t;
  const a = l(l(hash3(x0, y0, z0, s), hash3(x0 + 1, y0, z0, s), ux), l(hash3(x0, y0, z0 + 1, s), hash3(x0 + 1, y0, z0 + 1, s), ux), uz);
  const b = l(l(hash3(x0, y0 + 1, z0, s), hash3(x0 + 1, y0 + 1, z0, s), ux), l(hash3(x0, y0 + 1, z0 + 1, s), hash3(x0 + 1, y0 + 1, z0 + 1, s), ux), uz);
  return l(a, b, uy);
}
function fbm2(x, z, s, oct) {
  let v = 0, amp = 0.5, f = 1, norm = 0;
  for (let o = 0; o < oct; o++) { v += vnoise2(x * f, z * f, s + o * 101) * amp; norm += amp; amp *= 0.5; f *= 2; }
  return v / norm;
}
// value noise bunches around 0.5; stretch it so thresholds are spread over 0..1
function sfbm(x, z, s, oct) { const v = 0.5 + (fbm2(x, z, s, oct) - 0.5) * 2.1; return v < 0 ? 0 : v > 1 ? 1 : v; }
function mulberry(a) {
  return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/* ---------- registry ---------- */
const DEF = new Array(256).fill(null);
const B = {};
function blk(id, key, name, tiles, hard, tool, tier, extra) {
  B[key] = id;
  DEF[id] = Object.assign({ id, key, name, block: true, tiles: typeof tiles === 'string' ? [tiles, tiles, tiles] : tiles, hard, tool, tier: tier || 0,
    solid: true, opaque: true, shape: 0, emit: 0, filter: 15, stack: 64 }, extra || {});
}
function itm(id, key, name, extra) { B[key] = id; DEF[id] = Object.assign({ id, key, name, block: false, stack: 64 }, extra || {}); }

// shape: 0 cube, 1 liquid, 2 cross plant, 3 torch, 4 cable
blk(1, 'grass', 'Grass', ['grass_top', 'grass_side', 'dirt'], 0.6, 'shovel', 0, { drop: 2 });
blk(2, 'dirt', 'Dirt', 'dirt', 0.5, 'shovel');
blk(3, 'stone', 'Stone', 'stone', 1.5, 'pick', 1, { drop: 4 });
blk(4, 'cobble', 'Cobblestone', 'cobble', 2, 'pick', 1);
blk(5, 'sand', 'Sand', 'sand', 0.5, 'shovel');
blk(6, 'gravel', 'Gravel', 'gravel', 0.6, 'shovel');
blk(7, 'sandstone', 'Sandstone', 'sandstone', 0.8, 'pick', 1);
blk(8, 'snowgrass', 'Snowy grass', ['snow', 'snow_side', 'dirt'], 0.6, 'shovel', 0, { drop: 2 });
blk(9, 'snow', 'Snow', 'snow', 0.2, 'shovel');
blk(10, 'ice', 'Ice', 'ice', 0.5, 'pick');
blk(11, 'water', 'Water', 'water', -1, null, 0, { solid: false, opaque: false, shape: 1, filter: 2 });
blk(12, 'lava', 'Lava', 'lava', -1, null, 0, { solid: false, opaque: false, shape: 1, emit: 15, filter: 15 });
blk(13, 'bedrock', 'Bedrock', 'bedrock', -1, null);
blk(14, 'log', 'Oak log', ['log_top', 'log', 'log_top'], 2, 'axe');
blk(15, 'leaves', 'Oak leaves', 'leaves', 0.2, null, 0, { filter: 1, drop: 0 });
blk(16, 'pinelog', 'Pine log', ['log_top', 'pinelog', 'log_top'], 2, 'axe');
blk(17, 'pineleaves', 'Pine needles', 'pineleaves', 0.2, null, 0, { filter: 1, drop: 0 });
blk(18, 'planks', 'Planks', 'planks', 2, 'axe');
blk(19, 'glass', 'Glass', 'glass', 0.3, null, 0, { opaque: false, filter: 0 });
blk(20, 'bricks', 'Stone bricks', 'bricks', 1.5, 'pick', 1);
blk(21, 'coal_ore', 'Coal ore', 'ore_coal', 3, 'pick', 1, { drop: 66 });
blk(22, 'iron_ore', 'Iron ore', 'ore_iron', 3, 'pick', 2);
blk(23, 'copper_ore', 'Copper ore', 'ore_copper', 3, 'pick', 2);
blk(24, 'tin_ore', 'Tin ore', 'ore_tin', 3, 'pick', 2);
blk(25, 'gold_ore', 'Gold ore', 'ore_gold', 3, 'pick', 3);
blk(26, 'redstone_ore', 'Redstone ore', 'ore_redstone', 3, 'pick', 3, { drop: 74, dropN: 4 });
blk(27, 'lapis_ore', 'Lapis ore', 'ore_lapis', 3, 'pick', 2, { drop: 73, dropN: 4 });
blk(28, 'diamond_ore', 'Diamond ore', 'ore_diamond', 3, 'pick', 3, { drop: 71 });
blk(29, 'emerald_ore', 'Emerald ore', 'ore_emerald', 3, 'pick', 3, { drop: 72 });
blk(30, 'tallgrass', 'Tall grass', 'tallgrass', 0, null, 0, { solid: false, opaque: false, shape: 2, filter: 0, drop: 0 });
blk(31, 'flower_red', 'Red flower', 'flower_red', 0, null, 0, { solid: false, opaque: false, shape: 2, filter: 0 });
blk(32, 'flower_yellow', 'Yellow flower', 'flower_yellow', 0, null, 0, { solid: false, opaque: false, shape: 2, filter: 0 });
blk(33, 'deadbush', 'Dead bush', 'deadbush', 0, null, 0, { solid: false, opaque: false, shape: 2, filter: 0, drop: 64 });
blk(34, 'torch', 'Torch', ['torch_top', 'torch', 'torch_top'], 0, null, 0, { solid: false, opaque: false, shape: 3, filter: 0, emit: 14 });
blk(35, 'lamp', 'Lamp', 'lamp', 0.3, null, 0, { emit: 15 });
blk(36, 'table', 'Crafting table', ['table_top', 'table_side', 'planks'], 2.5, 'axe');
blk(37, 'furnace', 'Furnace', ['furnace_top', 'furnace', 'furnace_top'], 3.5, 'pick', 1);
blk(38, 'furnace_lit', 'Furnace', ['furnace_top', 'furnace_lit', 'furnace_top'], 3.5, 'pick', 1, { emit: 13, drop: 37 });
blk(39, 'chest', 'Chest', ['chest_top', 'chest', 'chest_top'], 2.5, 'axe');
blk(40, 'casing', 'Machine casing', 'casing', 3, 'pick', 1);
blk(41, 'generator', 'Generator', ['casing', 'generator', 'casing'], 3, 'pick', 1, { energy: 1 });
blk(42, 'solar', 'Solar panel', ['solar_top', 'casing', 'casing'], 3, 'pick', 1, { energy: 1 });
blk(43, 'batbox', 'Battery box', ['batbox_top', 'batbox', 'batbox_top'], 2, 'axe', 0, { energy: 1 });
blk(44, 'cable', 'Copper cable', 'cable', 0.2, null, 0, { solid: false, opaque: false, shape: 4, filter: 0, energy: 1 });
blk(45, 'macerator', 'Macerator', ['macerator_top', 'macerator', 'casing'], 3, 'pick', 1, { energy: 1 });
blk(46, 'efurnace', 'Electric furnace', ['casing', 'efurnace', 'casing'], 3, 'pick', 1, { energy: 1 });
blk(47, 'quarry', 'Quarry', ['quarry_top', 'quarry', 'casing'], 3, 'pick', 1, { energy: 1 });

itm(64, 'stick', 'Stick');
itm(65, 'apple', 'Apple', { food: 4 });
itm(66, 'coal', 'Coal');
itm(67, 'iron_ingot', 'Iron ingot');
itm(68, 'copper_ingot', 'Copper ingot');
itm(69, 'tin_ingot', 'Tin ingot');
itm(70, 'gold_ingot', 'Gold ingot');
itm(71, 'diamond', 'Diamond');
itm(72, 'emerald', 'Emerald');
itm(73, 'lapis', 'Lapis');
itm(74, 'redstone', 'Redstone');
itm(75, 'iron_dust', 'Iron dust');
itm(76, 'copper_dust', 'Copper dust');
itm(77, 'tin_dust', 'Tin dust');
itm(78, 'gold_dust', 'Gold dust');
itm(79, 'circuit', 'Circuit');

const TOOL_TYPES = ['pick', 'axe', 'shovel', 'sword'], TOOL_NAMES = ['pickaxe', 'axe', 'shovel', 'sword'];
const MATS = ['wood', 'stone', 'iron', 'diamond'], MAT_NAMES = ['Wood', 'Stone', 'Iron', 'Diamond'], MAT_SPEED = [2, 4, 6, 8];
for (let m = 0; m < 4; m++) for (let t = 0; t < 4; t++)
  itm(96 + m * 4 + t, MATS[m] + '_' + TOOL_TYPES[t], MAT_NAMES[m] + ' ' + TOOL_NAMES[t], { stack: 1, tool: { type: TOOL_TYPES[t], tier: m + 1, speed: MAT_SPEED[m], dmg: t === 3 ? 4 + m : 2 + m } });
const toolId = (m, t) => 96 + m * 4 + t;

/* fast lookups for the hot loops */
const SOLID = new Uint8Array(256), OPQ = new Uint8Array(256), LFILT = new Uint8Array(256), EMIT = new Uint8Array(256), SHAPE = new Uint8Array(256), ENERGY = new Uint8Array(256);
for (let i = 1; i < 64; i++) { const d = DEF[i]; if (!d) continue; SOLID[i] = d.solid ? 1 : 0; OPQ[i] = d.opaque ? 1 : 0; LFILT[i] = d.filter; EMIT[i] = d.emit; SHAPE[i] = d.shape; ENERGY[i] = d.energy ? 1 : 0; }

/* ---------- recipes ---------- */
// at: 0 by hand, 1 needs a crafting table within reach
const RECIPES = [];
const rec = (out, n, at, ...ins) => RECIPES.push({ out: B[out], n, at, ins: ins.map(a => [B[a[0]], a[1]]) });
rec('planks', 4, 0, ['log', 1]);
rec('planks', 4, 0, ['pinelog', 1]);
rec('stick', 4, 0, ['planks', 2]);
rec('table', 1, 0, ['planks', 4]);
rec('torch', 4, 0, ['coal', 1], ['stick', 1]);
const MAT_ITEM = ['planks', 'cobble', 'iron_ingot', 'diamond'];
for (let m = 0; m < 4; m++) {
  rec(MATS[m] + '_pick', 1, 1, [MAT_ITEM[m], 3], ['stick', 2]);
  rec(MATS[m] + '_axe', 1, 1, [MAT_ITEM[m], 3], ['stick', 2]);
  rec(MATS[m] + '_shovel', 1, 1, [MAT_ITEM[m], 1], ['stick', 2]);
  rec(MATS[m] + '_sword', 1, 1, [MAT_ITEM[m], 2], ['stick', 1]);
}
rec('furnace', 1, 1, ['cobble', 8]);
rec('chest', 1, 1, ['planks', 8]);
rec('bricks', 4, 1, ['stone', 4]);
rec('sandstone', 1, 1, ['sand', 4]);
rec('lamp', 1, 1, ['glass', 1], ['torch', 1], ['copper_ingot', 1]);
// industrial
rec('cable', 6, 1, ['copper_ingot', 3]);
rec('casing', 1, 1, ['iron_ingot', 8]);
rec('circuit', 1, 1, ['cable', 3], ['redstone', 2], ['iron_ingot', 1]);
rec('generator', 1, 1, ['casing', 1], ['furnace', 1], ['redstone', 2]);
rec('batbox', 1, 1, ['planks', 5], ['cable', 1], ['tin_ingot', 3], ['redstone', 3]);
rec('solar', 1, 1, ['glass', 3], ['circuit', 1], ['generator', 1], ['coal', 3]);
rec('macerator', 1, 1, ['casing', 1], ['circuit', 1], ['cobble', 5]);
rec('efurnace', 1, 1, ['furnace', 1], ['circuit', 1], ['redstone', 2]);
rec('quarry', 1, 1, ['casing', 1], ['circuit', 2], ['diamond_pick', 1], ['gold_ingot', 4]);

const SMELT = {}, FUEL = {}, MACERATE = {};
const sm = (a, b) => { SMELT[B[a]] = B[b]; };
sm('iron_ore', 'iron_ingot'); sm('copper_ore', 'copper_ingot'); sm('tin_ore', 'tin_ingot'); sm('gold_ore', 'gold_ingot');
sm('iron_dust', 'iron_ingot'); sm('copper_dust', 'copper_ingot'); sm('tin_dust', 'tin_ingot'); sm('gold_dust', 'gold_ingot');
sm('sand', 'glass'); sm('cobble', 'stone'); sm('log', 'coal'); sm('pinelog', 'coal');
FUEL[B.coal] = 80; FUEL[B.log] = 15; FUEL[B.pinelog] = 15; FUEL[B.planks] = 15; FUEL[B.stick] = 5; FUEL[B.table] = 15; FUEL[B.chest] = 15;
const mc = (a, b, n) => { MACERATE[B[a]] = [B[b], n]; };
mc('iron_ore', 'iron_dust', 2); mc('copper_ore', 'copper_dust', 2); mc('tin_ore', 'tin_dust', 2); mc('gold_ore', 'gold_dust', 2);
mc('cobble', 'sand', 1); mc('stone', 'cobble', 1); mc('gravel', 'sand', 1); mc('sandstone', 'sand', 4);

/* creative palette, in pages of nine */
const PALETTE = [1, 2, 3, 4, 18, 14, 20, 19, 34, 5, 6, 7, 9, 10, 16, 15, 17, 35, 36, 37, 39, 40, 41, 42, 43, 44, 45, 46, 47, 21, 22, 23, 24, 25, 26, 27];

'use strict';
/* Every texture is painted here in code as a 16x16 tile; there are no image files. */

const TS = 16;
const TEX = { names: [], data: [] };       // tile index -> ImageData
const TID = {};                            // tile name -> index
function tile(name, fn) {
  const img = new ImageData(TS, TS);
  for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
    const c = fn(x, y), o = (y * TS + x) * 4;
    img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = c.length > 3 ? c[3] : 255;
  }
  TID[name] = TEX.names.length; TEX.names.push(name); TEX.data.push(img);
}
const mulc = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const speck = (c, amt, s) => (x, y) => mulc(c, 1 - amt / 2 + hash2(x, y, s) * amt);
const NONE = [0, 0, 0, 0];
const edge = (x, y) => x === 0 || y === 0 || x === 15 || y === 15;

(function paintAll() {
  const grass = speck([104, 168, 74], 0.28, 1), dirt = speck([126, 90, 58], 0.3, 2);
  const stone = (x, y) => mulc([128, 131, 136], (hash2(x >> 1, y >> 1, 9) > 0.86 ? 0.78 : 1) * (0.9 + hash2(x, y, 3) * 0.2));
  const snow = speck([238, 244, 250], 0.07, 40);
  tile('grass_top', grass);
  tile('grass_side', (x, y) => y < 3 + (hash2(x, 0, 7) > 0.5 ? 1 : 0) ? grass(x, y) : dirt(x, y));
  tile('dirt', dirt);
  tile('stone', stone);
  tile('cobble', (x, y) => { const cx = (x + ((y >> 2) & 1) * 2) >> 2, cy = y >> 2, e = (x + ((y >> 2) & 1) * 2) % 4 === 0 || y % 4 === 0; return e ? [78, 80, 86] : mulc([134, 136, 142], 0.78 + hash2(cx, cy, 41) * 0.36 + hash2(x, y, 42) * 0.08); });
  tile('sand', speck([222, 204, 150], 0.14, 4));
  tile('gravel', (x, y) => mulc([132, 126, 124], 0.7 + hash2(x >> 1, (y + (x >> 1)) >> 1, 43) * 0.5 + hash2(x, y, 44) * 0.1));
  tile('sandstone', (x, y) => (y === 0 || y === 5 || y === 11) ? [186, 166, 112] : mulc([214, 194, 138], 0.94 + hash2(x, y, 45) * 0.1));
  tile('snow', snow);
  tile('snow_side', (x, y) => y < 4 + (hash2(x, 0, 46) > 0.5 ? 1 : 0) ? snow(x, y) : dirt(x, y));
  tile('ice', (x, y) => (x + y) % 9 === 0 || (x - y + 16) % 13 === 0 ? [206, 232, 250] : mulc([150, 196, 238], 0.94 + hash2(x, y, 47) * 0.1));
  tile('water', (x, y) => { const c = mulc([52, 120, 190], 0.94 + hash2(x, y >> 1, 5) * 0.12); c.push(176); return c; });
  tile('lava', (x, y) => { const v = hash2(x >> 1, y >> 1, 48); return v > 0.7 ? [255, 226, 110] : mulc([240, 110, 30], 0.86 + v * 0.3); });
  tile('bedrock', speck([62, 62, 70], 0.5, 27));
  tile('log', (x, y) => mulc([104, 78, 48], 0.82 + hash2(x, 0, 11) * 0.3 + hash2(x, y, 12) * 0.08));
  tile('log_top', (x, y) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); return d > 6.6 ? mulc([92, 68, 42], 0.9 + hash2(x, y, 13) * 0.2) : mulc([166, 132, 86], (Math.floor(d) % 2 ? 0.84 : 1)); });
  tile('leaves', (x, y) => hash2(x, y, 14) > 0.8 ? [34, 86, 40] : mulc([58, 128, 54], 0.8 + hash2(x, y, 15) * 0.4));
  tile('pinelog', (x, y) => mulc([72, 54, 40], 0.8 + hash2(x, 0, 49) * 0.3 + hash2(x, y, 50) * 0.1));
  tile('pineleaves', (x, y) => hash2(x, y, 51) > 0.78 ? [20, 58, 44] : mulc([36, 92, 66], 0.8 + hash2(x, y, 52) * 0.4));
  tile('planks', (x, y) => { const row = y >> 2, seam = (row & 1) ? 4 : 12; return (y % 4 === 3 || x === seam) ? [120, 88, 50] : mulc([178, 138, 86], 0.94 + hash2(x, y, 16) * 0.12); });
  tile('glass', (x, y) => { if (edge(x, y)) return [214, 236, 240, 255]; if ((x + y === 6 || x + y === 7) && x >= 2 && x <= 5) return [238, 250, 252, 255]; return NONE; });
  tile('bricks', (x, y) => { const row = y >> 2, off = (row & 1) ? 3 : 7; return (y % 4 === 3 || x % 8 === off) ? [86, 88, 94] : mulc([138, 140, 146], 0.9 + hash2(x, y, 17) * 0.2); });
  const ore = (name, col, s) => tile('ore_' + name, (x, y) => hash2(x >> 1, y >> 1, s) > 0.74 ? mulc(col, 0.88 + hash2(x, y, s + 1) * 0.24) : stone(x, y));
  ore('coal', [38, 38, 44], 21); ore('iron', [206, 164, 134], 23); ore('copper', [216, 122, 56], 25); ore('tin', [214, 222, 226], 53);
  ore('gold', [250, 214, 70], 55); ore('redstone', [226, 36, 30], 57); ore('lapis', [44, 84, 204], 59); ore('diamond', [96, 232, 226], 61); ore('emerald', [40, 212, 96], 63);
  // plants: transparent background
  tile('tallgrass', (x, y) => { const h = 4 + Math.floor(hash2(x, 0, 65) * 10); return (y >= 16 - h && hash2(x, 1, 66) > 0.35) ? mulc([96, 166, 70], 0.75 + hash2(x, y, 67) * 0.4) : NONE; });
  const flower = (name, col) => tile(name, (x, y) => {
    if (Math.hypot(x - 7.5, y - 5.5) < 1.2) return [250, 226, 90];
    if (Math.hypot(x - 7.5, y - 5.5) < 3.2) return mulc(col, 0.85 + hash2(x, y, 68) * 0.3);
    if ((x === 7 || x === 8) && y >= 8) return [70, 140, 60];
    if (y === 11 && (x === 5 || x === 6 || x === 9 || x === 10)) return [84, 156, 66];
    return NONE;
  });
  flower('flower_red', [222, 52, 48]); flower('flower_yellow', [246, 208, 58]);
  tile('deadbush', (x, y) => { const d = Math.abs(x - 7.5); return (y > 5 && (Math.abs(d - (15 - y) * 0.6) < 0.55 || (d < 0.6 && y > 8) || (y > 9 && Math.abs(d - (15 - y) * 1.3) < 0.55))) ? [128, 96, 56] : NONE; });
  tile('torch', (x, y) => y < 3 ? [255, 236, 130] : (y < 5 ? [250, 160, 50] : mulc([138, 100, 58], 0.9 + hash2(x, y, 69) * 0.2)));
  tile('torch_top', () => [255, 240, 150]);
  tile('lamp', (x, y) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); return d > 6.6 ? [176, 122, 52] : (d < 3 ? [255, 244, 196] : [255, 214, 120]); });
  tile('table_top', (x, y) => { if (edge(x, y)) return [96, 68, 40]; return ((x >> 2) + (y >> 2)) % 2 ? [170, 130, 80] : [150, 112, 68]; });
  tile('table_side', (x, y) => { if (y < 3) return [150, 112, 68]; if (edge(x, y) || x === 7 || x === 8) return [96, 68, 40]; if (y > 4 && y < 10 && (x === 3 || x === 4 || x === 11)) return [196, 200, 206]; return mulc([178, 138, 86], 0.92 + hash2(x, y, 70) * 0.14); });
  const furnace = lit => (x, y) => { if (x >= 4 && x <= 11 && y >= 8 && y <= 13) return lit ? (y >= 10 ? [255, 170, 50] : [250, 110, 30]) : [30, 26, 26]; if (edge(x, y) || y === 6) return [78, 80, 86]; return mulc([112, 114, 120], 0.9 + hash2(x, y, 31) * 0.2); };
  tile('furnace', furnace(false)); tile('furnace_lit', furnace(true));
  tile('furnace_top', (x, y) => edge(x, y) ? [78, 80, 86] : mulc([100, 102, 108], 0.9 + hash2(x, y, 33) * 0.2));
  tile('chest', (x, y) => { if (edge(x, y) || y === 5) return [84, 58, 30]; if ((x === 7 || x === 8) && y >= 4 && y <= 7) return [214, 214, 220]; return mulc([168, 118, 56], 0.92 + hash2(x, y, 71) * 0.14); });
  tile('chest_top', (x, y) => edge(x, y) ? [84, 58, 30] : mulc([168, 118, 56], 0.92 + hash2(x, y, 72) * 0.14));
  // industrial blocks
  const casing = (x, y) => { if (edge(x, y)) return [104, 108, 116]; if ((x === 2 || x === 13) && (y === 2 || y === 13)) return [70, 74, 82]; return mulc([176, 180, 188], 0.95 + hash2(x, y, 73) * 0.08); };
  tile('casing', casing);
  tile('generator', (x, y) => { if (x >= 4 && x <= 11 && y >= 7 && y <= 12) return (y >= 10) ? [250, 150, 40] : [40, 34, 32]; if (y === 3 && x >= 3 && x <= 12) return [60, 64, 72]; return casing(x, y); });
  tile('solar_top', (x, y) => { if (edge(x, y)) return [104, 108, 116]; return (x % 5 === 0 || y % 5 === 0) ? [160, 180, 210] : mulc([28, 52, 120], 0.9 + hash2(x >> 1, y >> 1, 74) * 0.25); });
  tile('batbox', (x, y) => { if (edge(x, y)) return [84, 58, 30]; if (x >= 5 && x <= 10 && y >= 4 && y <= 11) return (y >= 9) ? [226, 60, 50] : [60, 20, 20]; return mulc([168, 118, 56], 0.92 + hash2(x, y, 75) * 0.14); });
  tile('batbox_top', (x, y) => { if (edge(x, y)) return [84, 58, 30]; if (Math.hypot(x - 7.5, y - 7.5) < 3) return [216, 126, 60]; return mulc([168, 118, 56], 0.92 + hash2(x, y, 76) * 0.14); });
  tile('cable', (x, y) => (y % 4 === 1) ? [206, 120, 60] : mulc([44, 44, 50], 0.9 + hash2(x, y, 77) * 0.2));
  tile('macerator', (x, y) => { if (x >= 3 && x <= 12 && y >= 5 && y <= 11) return ((x + y) % 3 === 0) ? [210, 214, 220] : [56, 60, 68]; return casing(x, y); });
  tile('macerator_top', (x, y) => { if (Math.hypot(x - 7.5, y - 7.5) < 5) return ((x * 3 + y) % 4 === 0) ? [210, 214, 220] : [40, 42, 48]; return casing(x, y); });
  tile('efurnace', (x, y) => { if (x >= 4 && x <= 11 && y >= 7 && y <= 12) return (y % 2) ? [255, 120, 60] : [120, 30, 20]; if (y === 3 && x >= 5 && x <= 10) return [90, 200, 240]; return casing(x, y); });
  tile('quarry', (x, y) => { if (edge(x, y)) return [40, 40, 46]; if ((x + y) % 8 < 4) return [246, 200, 40]; return [40, 40, 46]; });
  tile('quarry_top', (x, y) => { if (edge(x, y)) return [40, 40, 46]; const d = Math.hypot(x - 7.5, y - 7.5); return d < 2 ? [226, 60, 50] : (d < 5 ? [70, 74, 82] : [246, 200, 40]); });
  // creature, overlays
  const mob = (body, eye) => (x, y) => { if (edge(x, y)) return mulc(body, 0.6); if ((y >= 5 && y <= 8) && ((x >= 3 && x <= 5) || (x >= 10 && x <= 12))) return eye; if (y === 11 && x >= 5 && x <= 10) return mulc(body, 0.45); return mulc(body, 0.9 + hash2(x, y, 35) * 0.2); };
  tile('mob', mob([92, 214, 140], [18, 30, 24]));
  tile('mob_top', (x, y) => edge(x, y) ? mulc([92, 214, 140], 0.6) : mulc([92, 214, 140], 0.9 + hash2(x, y, 37) * 0.2));
  tile('mob_hurt', mob([240, 110, 100], [60, 16, 16]));
  tile('white', () => [255, 255, 255, 64]);
  tile('drill', (x, y) => (x + y) % 4 < 2 ? [255, 220, 60] : [226, 60, 50]);
  for (let s = 0; s < 4; s++) tile('crack' + s, (x, y) => hash2(x >> 1, y >> 1, 51) > 0.86 - s * 0.17 ? [16, 16, 18, 190] : NONE);

  // item icons
  tile('stick', (x, y) => (x + y === 15 || x + y === 16) && y >= 3 && y <= 12 ? mulc([150, 108, 62], x + y === 15 ? 1 : 0.75) : NONE);
  tile('apple', (x, y) => { if (x === 8 && (y === 3 || y === 4)) return [96, 66, 38]; if (y === 3 && (x === 9 || x === 10)) return [72, 150, 62]; const d = Math.hypot(x - 7.5, y - 9.5); if (d > 4.7) return NONE; return (x <= 6 && y <= 8 && d > 2) ? [244, 120, 110] : mulc([206, 48, 52], d > 3.8 ? 0.75 : 1); });
  const lump = (col, s) => (x, y) => { const d = Math.hypot((x - 7.5) * 0.9, y - 8.5) + hash2(x >> 1, y >> 1, s) * 1.6; return d > 5.2 ? NONE : mulc(col, 0.7 + hash2(x, y, s + 1) * 0.5 + (y < 7 ? 0.15 : 0)); };
  tile('coal', (x, y) => { const c = lump([58, 58, 66], 80)(x, y); return c === NONE ? c : ((x + y) % 6 === 0 ? [120, 120, 132] : c); });
  const bar = col => (x, y) => { if (y < 6 || y > 11) return NONE; const s = Math.floor((11 - y) * 0.6); if (x < 2 + s || x > 11 + s) return NONE; return mulc(col, y <= 7 ? 1.12 : (y >= 11 ? 0.7 : 0.92)); };
  tile('iron_ingot', bar([214, 216, 222])); tile('copper_ingot', bar([226, 136, 72])); tile('tin_ingot', bar([190, 206, 214])); tile('gold_ingot', bar([250, 210, 64]));
  const gem = col => (x, y) => { const d = Math.abs(x - 7.5) + Math.abs(y - 8) * 0.8; if (d > 5.6) return NONE; return mulc(col, d > 4.4 ? 0.65 : ((x + y) % 5 === 0 ? 1.25 : (x < 8 ? 1.05 : 0.88))); };
  tile('diamond', gem([96, 232, 226])); tile('emerald', gem([40, 212, 96])); tile('lapis', lump([44, 84, 204], 82));
  const dust = (col, s) => (x, y) => { const h = 4.5 - Math.abs(x - 7.5) * 0.62 + hash2(x, 0, s) * 1.2; return (y > 12 - h && y <= 12) ? mulc(col, 0.8 + hash2(x, y, s + 1) * 0.4) : NONE; };
  tile('redstone', dust([226, 36, 30], 84));
  tile('iron_dust', dust([206, 208, 214], 86)); tile('copper_dust', dust([226, 136, 72], 88)); tile('tin_dust', dust([190, 206, 214], 90)); tile('gold_dust', dust([250, 210, 64], 92));
  tile('circuit', (x, y) => { if (x < 2 || x > 13 || y < 3 || y > 12) return NONE; if ((x === 5 || x === 10) && y > 4 && y < 11) return [240, 200, 70]; if (y === 7 && x > 3 && x < 12) return [240, 200, 70]; if (x >= 7 && x <= 8 && y >= 9 && y <= 10) return [30, 30, 34]; return [36, 120, 70]; });
  // tools: one shape per type, one colour per material
  const wood = [150, 108, 62], handle = (x, y) => (x - 4 === 12 - y || x - 4 === 13 - y) && x >= 3 && x <= 10;
  const shapes = {
    pick: (x, y) => { const d = Math.hypot(x - 4, y - 12); return Math.abs(d - 10.3) < 1.25 && x >= 5 && y <= 11; },
    axe: (x, y) => x >= 8 && x <= 13 && y >= 2 && y <= 8 && Math.hypot(x - 8, y - 8) < 6.2 && !(x - 4 === 12 - y),
    shovel: (x, y) => Math.hypot(x - 11.5, y - 4.5) < 2.7
  };
  const heads = [[188, 150, 96], [150, 153, 160], [226, 230, 236], [96, 232, 226]];
  for (let m = 0; m < 4; m++) for (const t of TOOL_TYPES) tile(MATS[m] + '_' + t, (x, y) => {
    if (t === 'sword') {
      if (Math.abs((x - 4) - (12 - y)) <= 1 && x >= 6 && x <= 14) return mulc(heads[m], (x - 4) - (12 - y) === 0 ? 1.08 : 0.82);
      if (Math.abs(x - y + 1) <= 3 && x + y >= 14 && x + y <= 15) return [90, 70, 44];
      if (handle(x, y) && x <= 5) return wood;
      return NONE;
    }
    if (shapes[t](x, y)) return mulc(heads[m], 0.86 + hash2(x, y, 94) * 0.24);
    if (handle(x, y)) return mulc(wood, x - 4 === 12 - y ? 1 : 0.75);
    return NONE;
  });
})();

/* optional texture pack: tiles in js/pack.js replace the painted ones of the same name. Machines, creatures and
   anything else the pack does not cover keep their painted tiles. */
const TEXTURE_KEY = 'voxel-quarry-textures';
const packOn = typeof PACK !== 'undefined' && (() => { try { return localStorage.getItem(TEXTURE_KEY) !== 'builtin'; } catch (e) { return true; } })();
if (packOn) for (const name in PACK.tiles) {
  if (!(name in TID)) continue;
  const s = atob(PACK.tiles[name]), img = new ImageData(TS, TS);
  for (let i = 0; i < s.length && i < img.data.length; i++) img.data[i] = s.charCodeAt(i);
  TEX.data[TID[name]] = img;
}

/* tile lookups per block face, and a 2D sheet for interface icons */
const TT = new Uint8Array(64), TSD = new Uint8Array(64), TB = new Uint8Array(64);
for (let i = 1; i < 64; i++) { const d = DEF[i]; if (!d) continue; TT[i] = TID[d.tiles[0]]; TSD[i] = TID[d.tiles[1]]; TB[i] = TID[d.tiles[2]]; }
const ICON_COLS = 16;
const iconSheet = document.createElement('canvas');
iconSheet.width = ICON_COLS * TS; iconSheet.height = Math.ceil(TEX.data.length / ICON_COLS) * TS;
(function () { const g = iconSheet.getContext('2d'); TEX.data.forEach((img, i) => g.putImageData(img, (i % ICON_COLS) * TS, Math.floor(i / ICON_COLS) * TS)); })();
const ICON_FACE = { 36: 0, 42: 0, 43: 1, 45: 1, 47: 1 };   // blocks whose icon reads better from another face
function iconTile(id) { const d = DEF[id]; if (!d) return 0; if (!d.block) return TID[d.key]; return id in ICON_FACE ? TID[d.tiles[ICON_FACE[id]]] : TID[d.tiles[1]]; }
function drawIcon(canvas, id) {
  const g = canvas.getContext('2d'); g.imageSmoothingEnabled = false; g.clearRect(0, 0, canvas.width, canvas.height);
  if (!id || !DEF[id]) return;
  const ti = iconTile(id);
  g.drawImage(iconSheet, (ti % ICON_COLS) * TS, Math.floor(ti / ICON_COLS) * TS, TS, TS, 0, 0, canvas.width, canvas.height);
}

# Builds js/pack.js for Voxel Quarry from Pixel Perfection CE textures (CC BY-SA 4.0, XSSheep and contributors).
# Usage: python3 -I build_pack.py <pack textures dir> <out js>
# Each tile is 16x16 RGBA, stored as base64. A few tiles are adapted: grey foliage is tinted, animation strips are cut to
# their first frame, and textures the pack does not have (copper and tin) are recoloured from its iron ones.
from PIL import Image
import sys, os, base64, colorsys
root, out = sys.argv[1], sys.argv[2]
def load(n):
    return Image.open(os.path.join(root, n + '.png')).convert('RGBA').crop((0, 0, 16, 16))
def px(im): return [im.getpixel((i % 16, i // 16)) for i in range(256)]
def from_px(p):
    im = Image.new('RGBA', (16, 16)); im.putdata([tuple(int(max(0, min(255, round(v)))) for v in q) for q in p]); return im
def tint(im, col):
    # multiply a grey texture by a colour, keeping its shading
    p = px(im); g = [max(q[:3]) for q in p if q[3] > 0]; top = max(g) if g else 255
    return from_px([(q[0] / top * col[0], q[1] / top * col[1], q[2] / top * col[2], q[3]) for q in p])
def solid(im, back):
    # leaves are drawn as full cubes here, so holes are filled with a darker leaf colour
    return from_px([q if q[3] > 127 else back + (255,) for q in px(im)])
def recolour(im, base, hue, sat_mul=1.0, val_mul=1.0):
    # change the hue of the pixels that differ from a base texture (the ore specks), leave the stone alone
    a, b, outp = px(im), px(base), []
    for q, s in zip(a, b):
        if abs(q[0] - s[0]) + abs(q[1] - s[1]) + abs(q[2] - s[2]) < 24 or q[3] == 0: outp.append(q); continue
        h, sa, v = colorsys.rgb_to_hsv(q[0] / 255, q[1] / 255, q[2] / 255)
        r, g, bl = colorsys.hsv_to_rgb(hue, min(1, max(sa, 0.25) * sat_mul), min(1, v * val_mul))
        outp.append((r * 255, g * 255, bl * 255, q[3]))
    return from_px(outp)
def shift(im, hue, sat, val_mul=1.0):
    outp = []
    for q in px(im):
        if q[3] == 0: outp.append(q); continue
        h, s, v = colorsys.rgb_to_hsv(q[0] / 255, q[1] / 255, q[2] / 255)
        r, g, b = colorsys.hsv_to_rgb(hue, sat, min(1, v * val_mul)); outp.append((r * 255, g * 255, b * 255, q[3]))
    return from_px(outp)
def fit(im):
    # a thin sprite (the torch) stretched to fill the tile, because the game maps a whole tile onto the torch model
    return im.crop(im.getbbox()).resize((16, 16), Image.NEAREST)

T = {}
B = lambda n: load('block/' + n)
I = lambda n: load('item/' + n)
side = B('grass_block_side')
greens = [q for i, q in enumerate(px(side)) if i < 32 and q[1] > q[0] + 8 and q[1] > q[2] + 8]
GRASS = tuple(min(255, int(sum(q[k] for q in greens) / len(greens) * 1.45)) for k in range(3)) if greens else (120, 172, 78)
T['grass_top'] = tint(B('grass_block_top'), GRASS)
T['grass_side'] = side
T['dirt'] = B('dirt'); T['stone'] = B('stone'); T['cobble'] = B('cobblestone'); T['sand'] = B('sand'); T['gravel'] = B('gravel')
T['sandstone'] = B('sandstone'); T['snow'] = B('snow'); T['ice'] = B('ice'); T['bedrock'] = B('bedrock')
ov, dirt, snow = px(B('grass_block_side_overlay')), px(B('dirt')), px(B('snow'))
T['snow_side'] = from_px([snow[i] if ov[i][3] > 60 else dirt[i] for i in range(256)])
w = px(B('water_still')); T['water'] = from_px([(q[0], q[1], q[2], 176) for q in w])
T['lava'] = B('lava_still')
T['log'] = B('oak_log'); T['log_top'] = B('oak_log_top'); T['pinelog'] = B('spruce_log'); T['planks'] = B('oak_planks')
T['leaves'] = solid(tint(B('oak_leaves'), (112, 168, 62)), (40, 74, 28))
sp = B('spruce_leaves'); spp = [q for q in px(sp) if q[3] > 127]
sat = sum(colorsys.rgb_to_hsv(q[0] / 255, q[1] / 255, q[2] / 255)[1] for q in spp) / max(1, len(spp))
T['pineleaves'] = solid(sp if sat > 0.15 else tint(sp, (70, 122, 78)), (22, 48, 34))
T['glass'] = B('glass'); T['bricks'] = B('stone_bricks')
for mine, theirs in [('coal', 'coal_ore'), ('iron', 'iron_ore'), ('gold', 'gold_ore'), ('redstone', 'redstone_ore'), ('lapis', 'lapis_ore'), ('diamond', 'diamond_ore'), ('emerald', 'emerald_ore')]:
    T['ore_' + mine] = B(theirs)
T['ore_copper'] = recolour(B('iron_ore'), B('stone'), 0.06, 2.4, 1.0)
T['ore_tin'] = recolour(B('iron_ore'), B('stone'), 0.55, 0.5, 1.25)
T['tallgrass'] = tint(B('grass'), GRASS)
T['flower_red'] = B('poppy'); T['flower_yellow'] = B('dandelion'); T['deadbush'] = B('dead_bush')
torch = fit(B('torch')); T['torch'] = torch
T['torch_top'] = from_px([px(torch)[8]] * 256)
T['lamp'] = B('redstone_lamp_on')
T['table_top'] = B('crafting_table_top'); T['table_side'] = B('crafting_table_front')
T['furnace'] = B('furnace_front'); T['furnace_lit'] = B('furnace_front_on'); T['furnace_top'] = B('furnace_top')
T['chest'] = B('barrel_side'); T['chest_top'] = B('barrel_top')
for s in range(4): T['crack%d' % s] = B('destroy_stage_%d' % (1 + s * 2 + (1 if s == 3 else 0)))
# items
T['stick'] = I('stick'); T['apple'] = I('apple'); T['coal'] = I('coal'); T['iron_ingot'] = I('iron_ingot'); T['gold_ingot'] = I('gold_ingot')
T['copper_ingot'] = shift(I('iron_ingot'), 0.06, 0.62, 1.0); T['tin_ingot'] = shift(I('iron_ingot'), 0.55, 0.16, 1.12)
T['diamond'] = I('diamond'); T['emerald'] = I('emerald'); T['lapis'] = I('lapis_lazuli'); T['redstone'] = I('redstone')
dust = I('glowstone_dust')
T['gold_dust'] = shift(dust, 0.13, 0.7, 1.0); T['copper_dust'] = shift(dust, 0.06, 0.66, 0.95); T['iron_dust'] = shift(dust, 0.6, 0.06, 0.9); T['tin_dust'] = shift(dust, 0.55, 0.2, 1.0)
for mat, theirs in [('wood', 'wooden'), ('stone', 'stone'), ('iron', 'iron'), ('diamond', 'diamond')]:
    for mine, kind in [('pick', 'pickaxe'), ('axe', 'axe'), ('shovel', 'shovel'), ('sword', 'sword')]:
        T['%s_%s' % (mat, mine)] = I('%s_%s' % (theirs, kind))

with open(out, 'w') as f:
    f.write("'use strict';\n/* Block and item textures from Pixel Perfection by XSSheep and the Pixel Perfection CE contributors,\n   https://github.com/Athemis/PixelPerfectionCE, licensed CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/).\n   Adapted for this game by tools/build_pack.py: grey foliage tinted, animations cut to one frame, and copper and tin\n   recoloured from the iron textures. This file is under the same licence. Each tile is 16x16 RGBA in base64. */\n")
    f.write("const PACK = {\n  name: 'Pixel Perfection',\n  tiles: {\n")
    for k in sorted(T):
        f.write("    %s: '%s',\n" % (k, base64.b64encode(T[k].tobytes()).decode()))
    f.write("  }\n};\n")
# a preview sheet to check by eye
S = 48; names = sorted(T); cols = 16
sheet = Image.new('RGBA', (cols * S, ((len(names) + cols - 1) // cols) * S), (90, 90, 110, 255))
for i, n in enumerate(names): sheet.alpha_composite(T[n].resize((S - 4, S - 4), Image.NEAREST), ((i % cols) * S + 2, (i // cols) * S + 2))
sheet.convert('RGB').save(os.path.join(os.path.dirname(out) or '.', 'pack_preview.png'))
print(len(T), 'tiles', os.path.getsize(out), 'bytes', 'grass', GRASS)

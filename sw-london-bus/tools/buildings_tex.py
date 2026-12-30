"""Bakes the building surface arrays from CC0 photo scans (Poly Haven, ambientCG; see CREDITS.d/buildings.md).
usage: python3 tools/buildings_tex.py <dir with <asset>_{d,n,r}.jpg at 1k> game/assets/buildings
Writes albedo.webp (12 stacked 512 px layers) and nrm.webp (R,G = normal xy, OpenGL; B = roughness).
Note: layer 3 of the albedo.webp in the game (post-war brown) was corrected after this script and is not reproduced by it; keep that layer when you run it again."""
import sys, os, numpy as np
from PIL import Image
SRC, OUT = sys.argv[1:3]; N = 512
# asset, crop (x0,y0,x1,y1 as a fraction), target mean sRGB (or None), how strongly to pull towards it, contrast
L = [
 ('yellow_brick', None, (112, 84, 58), .9, 1.15),        # 0 London stock
 ('medieval_red_brick', None, (124, 63, 45), .85, 1.1),   # 1 Victorian red
 ('red_brick', None, (146, 72, 47), .85, 1.05),            # 2 Edwardian and inter-war red
 ('factory_brick', None, (112, 79, 58), .85, 1.2),        # 3 post-war brown
 ('plastered_wall', None, (206, 203, 197), 1, 1.1),      # 4 render, paint, stone trim: tinted by vertex colour
 ('Gravel037', None, (196, 188, 172), 1, .7),            # 5 pebbledash
 ('rough_block_wall', None, (142, 134, 116), .8, .9),    # 6 ragstone
 ('roof_slates_03', (0, .16, 1, 1), (92, 95, 101), .8, 1.0),   # 7 slate
 ('roof_slates_02', None, (124, 78, 62), 1, .85),        # 8 plain clay tile
 ('Asphalt031', None, (112, 111, 108), 1, .8),           # 9 felt and chippings
 ('concrete_wall_008', None, (170, 167, 160), 1, 1.0),   # 10 concrete
 ('sandstone_blocks_08', None, (196, 188, 170), .9, .8), # 11 ashlar
]
MORTAR = {0: (.24, .36, .5), 1: (.36, .5, .45), 3: (.2, .32, .5)}   # layer: saturation of pure mortar, of pure brick, how much darker
def load(a, k, crop):
    im = Image.open(f'{SRC}/{a}_{k}.jpg').convert('RGB'); w, h = im.size
    if w > h: im = Image.fromarray(np.concatenate([np.asarray(im)] * (w // h)))
    w, h = im.size
    if crop: im = im.crop((int(crop[0]*w), int(crop[1]*h), int(crop[2]*w), int(crop[3]*h)))
    a_ = np.asarray(im.resize((N, N), Image.LANCZOS), float)
    if crop:                                              # make the cut edge tile again
        b = 40; t = np.linspace(0, 1, b)[:, None, None]; a_ = a_.copy(); src = a_.copy(); a_[-b:] = src[-b:] * (1 - t) + src[:b][::-1] * t
    return a_
A = np.zeros((N * len(L), N, 3), np.uint8); R = A.copy()
for i, (a, crop, mean, k, con) in enumerate(L):
    d = load(a, 'd', crop)
    if a == 'roof_slates_02': g = d.mean(2, keepdims=True); d = g * np.array([1.16, .92, .86]) + (d - g) * .2
    if i in MORTAR:                                       # old lime mortar is grey with soot, not white: from far off it must not wash the wall out
        lo, hi, k_ = MORTAR[i]; mx = d.max(2); sat = (mx - d.min(2)) / np.maximum(mx, 1); w = np.clip((hi - sat) / (hi - lo), 0, 1) * np.clip((mx - 70) / 50, 0, 1); d = d * (1 - w[..., None] * k_)
    if i < 4: g = d.mean((0, 1)); d = g + (d - g) * np.array([1.12, 1.0, .92])
    # take out broad light and dark patches so the tile does not show at a distance
    f = np.fft.fft2(d, axes=(0, 1)); fy = np.fft.fftfreq(N)[:, None] * N; fx = np.fft.fftfreq(N)[None] * N; m = np.hypot(fx, fy); f[(m > 0) & (m < 3.5)] *= .35; d = np.fft.ifft2(f, axes=(0, 1)).real
    mu = d.mean((0, 1)); d = (d - mu) * con + mu * (1 - k) + np.array(mean) * k
    A[i*N:(i+1)*N] = np.clip(d, 0, 255)
    n = load(a, 'n', crop); r = load(a, 'r', crop)[..., 0]
    R[i*N:(i+1)*N] = np.clip(np.dstack([n[..., 0], n[..., 1], r]), 0, 255)
    print(i, a, d.mean((0, 1)).round(), 'normal', n[..., :2].std().round(1), 'rough', r.mean().round())
os.makedirs(OUT, exist_ok=True)
Image.fromarray(A).save(f'{OUT}/albedo.webp', quality=82, method=6); Image.fromarray(R).save(f'{OUT}/nrm.webp', quality=78, method=6)
for f in ('albedo', 'nrm'): print(f, os.path.getsize(f'{OUT}/{f}.webp') // 1024, 'KB')

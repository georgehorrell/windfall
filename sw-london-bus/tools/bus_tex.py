"""Textures for the bus: paint map (R shade and panel gaps, G road film, B gloss breakup), decals, moquette, plastics."""
import numpy as np, math, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy.ndimage import gaussian_filter as gf, zoom
def noise(h, w, sig, seed=0, sx=None): r = np.random.default_rng(seed).standard_normal((h, w)); n = gf(r, (sig, sx or sig), mode='wrap'); return n / n.std()
def paint(out):
    import bus_ext as E; from bus_lib import rings, polys
    W, H = 2048, 1024; Q = 2; rows = []; ss = (np.arange(W) + .5) / W * E.L; vv = 4.1 - (np.arange(H // 2) + .5) / (H // 2) * 3.9; s, v = np.meshgrid(ss, vv); X = E.SF + E.XS - s
    for k, sg in enumerate((1, -1)):
        im = Image.new('L', (W * Q, H // 2 * Q), 0); d = ImageDraw.Draw(im); pt = lambda a, b: (a * sg / E.L * W * Q, (4.1 - b) / 3.9 * H / 2 * Q)
        def line(p, w=1, c=200): d.line([pt(a, b) for a, b in p], fill=c, width=w, joint='curve')
        fx = lambda x: float(E.X(x, sg))
        for x in ((3.38, 2.16, 1.34, .0, -1.38, -2.16, -3.44, -4.84) if sg > 0 else (3.40, 2.16, 1.36, .42, -.98, -2.16, -3.44, -4.84)): line([(fx(x), .27), (fx(x), 2.33)])
        for x in (4.62, 1.7, -1.0, -3.7, -4.84): line([(fx(x), 2.33), (fx(x), 2.95)])
        for x in (4.66, 2.2, 0, -2.2, -4.7): line([(fx(x), 3.82), (fx(x), 4.2)])
        line([(fx(4.62), 2.33), (fx(-4.84), 2.33)]); line([(fx(4.62), 2.93), (fx(-4.84), 2.93)], 1, 120); line([(fx(4.62), 1.14), (fx(-4.84), 1.14)], 1, 170); line([(fx(4.66), 3.85), (fx(-4.84), 3.85)], 1, 160)
        line([(fx(2.16), .62), (fx(-2.16), .62)], 1, 170)
        line([(0, .545), (sg * 1.52, .545)], 1); line([(sg * 1.52, .27), (sg * 1.52, 1.10)]); line([(sg * .74, .545), (sg * .78, 1.03)], 1, 190); line([(sg * q, .985 + .06 * q ** 2.6) for q in np.linspace(0, 1.6, 20)], 1, 160); line([(sg * 1.62, 1.1), (sg * 1.62, 2.93)], 1, 150)
        r = lambda q, b: (sg * (E.L - q), b); line([r(0, .46), r(.86, .46), r(.86, 1.76), r(0, 1.76)]); line([r(.93, .27), r(.93, 2.93)], 1, 170); line([r(0, 2.33), r(1.3, 2.33)]); line([r(0, 2.93), r(1.3, 2.93)], 1, 140); line([r(1.24, .27), r(1.24, 3.9)], 1, 170)
        for a, b, w, h in ((-3.0, .74, .34, .30), (-1.75, .70, .34, .34), (2.1, .72, .3, .3)) if sg > 0 else ((-3.9, 1.18, .0, .0), (1.0, .70, .34, .3)):        # service flaps
            line([(fx(a), b), (fx(a - w), b), (fx(a - w), b + h), (fx(a), b + h), (fx(a), b)], 1, 190)
        gap = np.asarray(im.resize((W, H // 2), Image.BOX), float) / 255
        hole = Image.new('L', (W * Q, H // 2 * Q), 0); d2 = ImageDraw.Draw(hole)
        for p in polys(E.HOLES):
            d2.polygon([pt(a, b) for a, b in rings(p)[0]], fill=255)
        ho = np.asarray(hole.resize((W, H // 2), Image.BOX), float) / 255; near = gf(ho, 7) * (1 - ho); near1 = gf(ho, 2.2) * (1 - ho)
        n1, n2, n3 = noise(H // 2, W, 3, 1 + k), noise(H // 2, W, 22, 3 + k), noise(H // 2, W, 20, 5 + k, 1.6)
        if k: b_ = np.clip((s - .3) / 1.2, 0, 1); n1, n2, n3 = [a * b_ + o * (1 - b_) for a, o in zip((n1, n2, n3), keep)]
        keep = n1, n2, n3
        sk = np.exp(-np.maximum(v - .27, 0) / .20) * .75 + np.exp(-np.maximum(v - .27, 0) / .65) * .22
        for ax in (2.8, -2.8): sk += .5 * np.exp(-((X - (ax - .75)) / .55) ** 2 - ((v - .42) / .32) ** 2) + .22 * np.exp(-((X - ax) / .9) ** 2 - ((v - .75) / .4) ** 2)
        rear = np.clip((s - (E.L - E.SR - .1)) / .3, 0, 1); sk = sk + rear * (.42 * np.exp(-np.maximum(v - .3, 0) / .9) + .10); front = np.clip((1.5 - s) / .4, 0, 1); sk *= 1 - .45 * front
        up = np.roll(gf(ho, (9, 1.2)), 14, 0) * (1 - ho); streak = np.clip(n3 * .5 + .35, 0, 1.4) * up * .45
        mask = np.clip((1.68 - s) / .1, 0, 1) * (v > 1.0); band = (v > 2.93) & (v < 3.83); streak = streak * (1 - .85 * mask) * (1 - .6 * band); near1 = near1 * (1 - .7 * mask); g = np.clip(sk * (1 + .22 * n1 * .6 + .28 * n2) + streak * .5 + near1 * .35 * np.clip(.5 + n1 * .4, 0, 1) + .05 + .02 * n2 + gap * .25 * (sk > .12), 0, .93)
        occ = np.clip(1 - .84 * np.clip(gap * 1.5, 0, 1) - .55 * near1 - .30 * near, 0, 1) * (1 - .5 * np.exp(-np.maximum(v - .27, 0) / .06)); gl = np.clip(.5 + .09 * n2 + .06 * n1 + .1 * n3 * up, 0, 1); rows.append(np.stack([occ, g, gl], -1))
    Image.fromarray((np.concatenate(rows) * 255).round().astype('u1')).save(os.path.join(out, 'paint.webp'), quality=84, method=6)
def cloth(out):
    """moquette, our own design: river bends, oar blades and kingfisher flecks on deep green. One tile = 0.40 m"""
    N, Q = 512, 3; im = Image.new('RGB', (N * Q, N * Q), (22, 58, 52)); d = ImageDraw.Draw(im); M = N * Q
    def wrap(f):
        for ox in (-M, 0, M):
            for oy in (-M, 0, M): f(ox, oy)
    for k in range(4):
        for c, w, o in (((36, 104, 92), 60, 0), ((112, 176, 152), 12, 44), ((226, 210, 168), 7, -46)):
            wrap(lambda ox, oy: d.line([(ox + x, oy + M * (k + .5) / 4 + o * Q / 3 * 1.0 + math.sin(x / M * math.pi * 4 + (k % 2) * math.pi) * M * .045) for x in range(0, M + 1, 12)], fill=c, width=int(w * Q / 3), joint='curve'))
    def oar(x, y, a, c1, c2):
        def f(ox, oy):
            ca, sa = math.cos(a), math.sin(a); R = lambda u, v: (ox + x + (u * ca - v * sa) * Q, oy + y + (u * sa + v * ca) * Q); d.line([R(-34, 0), R(12, 0)], fill=c2, width=5 * Q); d.polygon([R(10, -5), R(20, -10), R(40, -9), R(44, 0), R(40, 9), R(20, 10), R(10, 5)], fill=c1); d.line([R(30, -9), R(30, 9)], fill=c2, width=4 * Q)
        wrap(f)
    for i in range(4):
        for j in range(4): oar(M * (i + .5 * (j % 2) + .18) / 4, M * (j + .02) / 4, .9 if (i + j) % 2 else -.9, (232, 128, 44) if (i * 3 + j) % 4 == 0 else (226, 210, 168), (196, 154, 62))
    a = np.asarray(im.resize((N, N), Image.LANCZOS), float) / 255; r = np.random.default_rng(4); y, x = np.mgrid[0:N, 0:N]
    rib = .5 + .5 * np.cos(x * math.pi / 2) * (.6 + .4 * np.cos(y * math.pi)); pile = gf(r.standard_normal((N, N)), .8, mode='wrap'); pile /= pile.std(); worn = noise(N, N, 40, 9)
    a = a * (.80 + .20 * rib + .085 * pile + .03 * worn)[..., None]; g = a.mean(-1, keepdims=True); a = g + (a - g) * .86; Image.fromarray((np.clip(a, 0, 1) * 255).astype('u1')).save(os.path.join(out, 'cloth.webp'), quality=80, method=6)
def cabgrain(out):
    """R leather-grain height, G scuffs and scratches, B dust. One tile = 0.25 m"""
    N = 512; r = np.random.default_rng(7); P = r.random((2600, 2)) * N; from scipy.spatial import cKDTree
    T = cKDTree(P, boxsize=N); y, x = np.mgrid[0:N, 0:N]; dd, _ = T.query(np.c_[x.ravel(), y.ravel()], k=2); cell = np.clip((dd[:, 1] - dd[:, 0]).reshape(N, N) / 3.2, 0, 1); h = .25 + .75 * cell ** .6; h = gf(h, .6, mode='wrap') + .05 * noise(N, N, .7, 3)
    im = Image.new('L', (N * 2, N * 2), 0); d = ImageDraw.Draw(im)
    for i in range(150):
        a = r.random() * math.pi * 2; l = r.exponential(46) + 6; cx, cy = r.random(2) * N * 2; b = a + r.normal() * .4; p = [(cx, cy), (cx + math.cos(a) * l, cy + math.sin(a) * l), (cx + math.cos(a) * l + math.cos(b) * l * .6, cy + math.sin(a) * l + math.sin(b) * l * .6)]
        for ox in (-2 * N, 0, 2 * N):
            for oy in (-2 * N, 0, 2 * N): d.line([(u + ox, v + oy) for u, v in p], fill=int(r.integers(60, 230)), width=1 if r.random() < .85 else 3)
    sc = np.asarray(im.resize((N, N), Image.BOX), float) / 255; pat = np.clip(noise(N, N, 16, 5) * .32 + .28, 0, 1); sc = np.clip(sc * 1.1 + pat * np.clip(noise(N, N, 1.2, 6) * .3 + .25, 0, 1) * .55, 0, 1); du = np.clip(.42 + .16 * noise(N, N, 34, 8) + .08 * noise(N, N, 3, 11), 0, 1)
    Image.fromarray((np.clip(np.dstack([h, sc, du]), 0, 1) * 255).astype('u1')).save(os.path.join(out, 'cabgrain.webp'), quality=82, method=6)
def build(out):
    paint(out); import bus_decal; bus_decal.draw(out); import bus_cabdecal; bus_cabdecal.draw(out)
    for f in ('cloth', 'cabgrain'):
        if f in globals(): globals()[f](out)

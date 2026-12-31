"""Paint the vegetation textures from CC0 scans (ambientCG leaf sets, bark, scattered leaves; Poly Haven bark).
   python3 -I tools/nature_tex.py <folder with the cloned zuujis-cc0 repos>   -> game/assets/nature/{cards,bark,bark_n,ground}.webp
   cards: 4x4 tiles, twig sprays with alpha, stem at the bottom centre. bark: 6 strips side by side, repeats in v. ground: 2x2 tiles, litter / drift / hedge face / grass."""
import sys, os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as ndi
SRC = sys.argv[1]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'game/assets/nature'); os.makedirs(OUT, exist_ok=True)
A = SRC + '/ambientcg-atlases/'; T = 384; SS = 4; S = T * SS

def leaves(n, rot=0, res='1K-JPG', minarea=.004):
    p = f'{A}LeafSet{n}/{res}/LeafSet{n}_{res}_'
    c = Image.open(p + 'Color.jpg').convert('RGB'); a = Image.open(p + 'Opacity.jpg').convert('L').resize(c.size)
    al = np.asarray(a); lab, k = ndi.label(ndi.binary_closing(al > 90, iterations=2)); out = []
    for i, sl in enumerate(ndi.find_objects(lab)):
        m = lab[sl] == i + 1
        if m.sum() < minarea * al.size: continue
        rgb = np.asarray(c)[sl]; aa = np.where(ndi.binary_dilation(m, iterations=2), al[sl], 0).astype(np.uint8)
        im = Image.fromarray(np.dstack([rgb, aa]), 'RGBA')
        if rot: im = im.rotate(rot, expand=True)
        out.append(im)
    return out

def tone(im, mul=(1, 1, 1), sat=1., gam=1.):
    a = np.asarray(im).astype(np.float32) / 255; c = a[..., :3]
    l = c @ np.array([.3, .59, .11], np.float32); c = l[..., None] + (c - l[..., None]) * sat; c = np.clip(c, 0, 1) ** gam * np.array(mul, np.float32)
    return Image.fromarray((np.clip(np.dstack([c, a[..., 3]]), 0, 1) * 255).astype(np.uint8), 'RGBA')

class Card:
    def __init__(s, seed): s.r = np.random.default_rng(seed); s.items = []
    def u(s, a, b): return float(s.r.uniform(a, b))
    def twig(s, x, y, ang, ln, rad, lvl, P, z=0.):
        """grow a twig in card space (x 0..1, y up 0..1), ang from vertical"""
        n = max(3, int(ln / .035)); st = ln / n; pts = [(x, y)]; a = ang; side = 1 if s.r.random() < .5 else -1; bend = s.u(-1, 1) * P['bend'] / n; nxt = P['bare'] * ln if lvl == 0 else ln * .12; d = 0
        for i in range(n):
            a += bend + s.r.normal(0, P['wig']) + P['droop'] * st * math.sin(math.pi - a if P['droop'] < 0 else a if abs(a) > .02 else .02 * side) * (1 if P['droop'] < 0 else 1)
            x += math.sin(a) * st; y += math.cos(a) * st; d += st; pts.append((x, y)); f = d / ln
            while d >= nxt:
                nxt += P['gap'][min(lvl, len(P['gap']) - 1)] * s.u(.7, 1.3); r2 = rad * (1 - .75 * f)
                if lvl < P['lv']:
                    l2 = ln * P['sub'] * (1 - .62 * f) * s.u(.6, 1.15)
                    if l2 > .03: s.twig(x, y, a + side * P['ang'] * s.u(.7, 1.25), l2, r2 * .62, lvl + 1, P, z + s.u(-1, 1))
                if P.get('leaf') and lvl >= P.get('leaflv', 1) and s.r.random() < P['dens']:
                    for q in range(P.get('per', 1)): s.leaf(x, y, a + (side if q % 2 == 0 else -side) * P['lang'] * s.u(.6, 1.3), P, z + s.u(-1.5, 1.5))
                if P.get('bud') and s.r.random() < .8: s.items.append((z, 'b', x, y, rad * 1.5))
                side = -side
        s.items.append((z, 't', pts, rad, P))
        if P.get('leaf') and lvl >= P.get('leaflv', 1) and s.r.random() < P['dens'] * 1.2: s.leaf(x, y, a, P, z + .5)
    def leaf(s, x, y, ang, P, z): s.items.append((z, 'l', x, y, ang + P.get('hang', 0) * (math.pi - ang if ang > 0 else -math.pi - ang), P['size'] * s.u(.65, 1.15), P['leaf'][int(s.r.integers(len(P['leaf'])))], s.u(.35, 1), s.u(.72, 1.12)))
    def fit(s):
        xs = [abs(q[0] - .5) for i in s.items if i[1] == 't' for q in i[2]] + [abs(i[2] - .5) + .6 * i[5] for i in s.items if i[1] == 'l']; ys = [q[1] for i in s.items if i[1] == 't' for q in i[2]] + [i[3] + .5 * i[5] for i in s.items if i[1] == 'l']
        k = min(1, .48 / max(xs), .97 / max(ys)); f = lambda x, y: (.5 + (x - .5) * k, y * k)
        for n, i in enumerate(s.items):
            i = list(i)
            if i[1] == 't': i[2] = [f(*q) for q in i[2]]; i[3] *= k
            else: i[2], i[3] = f(i[2], i[3])
            if i[1] == 'l': i[5] *= k
            s.items[n] = tuple(i)
    def paint(s):
        s.fit(); im = Image.new('RGBA', (S, S)); zs = [i[0] for i in s.items]; lo, hi = min(zs), max(zs) + 1e-6
        for it in sorted(s.items, key=lambda i: i[0]):
            sh = .62 + .38 * (it[0] - lo) / (hi - lo)
            if it[1] == 't':
                _, _, pts, rad, P = it; d = ImageDraw.Draw(im); n = len(pts) - 1; c = np.array(P['bark'], float) * sh
                for pas in range(2):
                    for i in range(n):
                        w = max(P.get('minw', 1.0) * SS, rad * S * 2 * (1 - .8 * i / n)); p, q = pts[i], pts[i + 1]
                        if pas: w *= .45
                        o = -w * .3 if pas else 0; col = tuple(int(min(255, v * (1.35 if pas else .8))) for v in c) + (255,)
                        a = (p[0] * S + o, S - p[1] * S + o, q[0] * S + o, S - q[1] * S + o); d.line(a, fill=col, width=max(1, int(round(w)))); 
                        if w > 5 and not pas: d.ellipse((a[2] - w / 2, a[3] - w / 2, a[2] + w / 2, a[3] + w / 2), fill=col)
            elif it[1] == 'b':
                _, _, x, y, r = it; r = max(r * S, 3); d = ImageDraw.Draw(im); d.ellipse((x * S - r, S - y * S - r, x * S + r, S - y * S + r), fill=(70, 50, 38, 255))
            else:
                _, _, x, y, ang, size, L, fs, b = it; h = max(8, int(size * S)); w = max(4, int(L.width / L.height * h * fs)); l = L.resize((w, h), Image.LANCZOS)
                l = Image.fromarray(np.dstack([np.clip(np.asarray(l)[..., :3] * (b * sh), 0, 255), np.asarray(l)[..., 3]]).astype(np.uint8), 'RGBA')
                big = Image.new('RGBA', (w, 2 * h)); big.paste(l, (0, 0)); big = big.rotate(-math.degrees(ang), expand=True, resample=Image.BILINEAR)
                im.alpha_composite(big, (max(0, min(S - 1, int(x * S - big.width / 2))), max(0, min(S - 1, int(S - y * S - big.height / 2))))) if x * S - big.width / 2 >= 0 and S - y * S - big.height / 2 >= 0 else None
        return im

def shrink(im, w, h):
    """premultiplied box filter, then bleed colour outward so mips do not darken"""
    a = np.asarray(im).astype(np.float32) / 255; k = a.shape[0] // h; al = a[..., 3:]; p = a[..., :3] ** 2.2 * al
    f = lambda v: v.reshape(h, k, w, k, -1).mean((1, 3)); al2 = f(al); c = f(p) / np.maximum(al2, 1e-4); return bleed(c, al2)
def bleed(c, al):
    m = al[..., 0] > .02; i = ndi.distance_transform_edt(~m, return_distances=False, return_indices=True); near = c[i[0], i[1]]
    acc = c * al; wt = al.copy()
    for s in (2, 6, 20): g = [ndi.gaussian_filter(acc[..., k], s) for k in range(3)]; w = ndi.gaussian_filter(wt[..., 0], s); mix = np.dstack(g) / np.maximum(w, 1e-5)[..., None]
    out = np.where(m[..., None], c, near * .5 + np.clip(mix, 0, 1) * .5)
    return np.dstack([np.clip(out, 0, 1) ** (1 / 2.2), al])

def refill(t):
    """thin and clear texels take the colour of the leaves nearest to them, so every mip level keeps the colour of the leaves"""
    al = t[..., 3]; c = t[..., :3] ** 2.2; m = al > .35; acc = np.zeros_like(c); wt = np.zeros_like(al)
    for s, g in ((1.2, 1.), (4, .05), (14, .002), (60, 1e-4)): wt += g * ndi.gaussian_filter(al * m, s, mode='nearest'); acc += g * np.dstack([ndi.gaussian_filter(c[..., i] * al * m, s, mode='nearest') for i in range(3)])
    b = np.clip((al - .35) / .4, 0, 1)[..., None]; return np.dstack([np.clip(c * b + acc / np.maximum(wt, 1e-9)[..., None] * (1 - b), 0, 1) ** (1 / 2.2), al])

L = lambda n, rot=0, mul=(1, 1, 1), sat=1., gam=1., **k: [tone(i, mul, sat, gam) for i in leaves(n, rot, **k)]
yellow, tan, beech, oakl = L('007', 90, (.86, .78, .6), .72), L('008', 90, (.86, .8, .66), .8), L('011', 0, (.85, .76, .64), .85), L('012', 90, (.74, .66, .52), .8)
heart = L('004', 0, (1.5, 1.25, .55), .75, .72); olive = L('006', 90, (.95, .95, .6)); mapl = L('028', 90, (.8, .75, .62), .62)
_l = lambda i: float((lambda q: (q[..., :3].mean(-1) * q[..., 3]).sum() / q[..., 3].sum())(np.asarray(i).astype(np.float32))); mapl = sorted(mapl, key=_l)[len(mapl) // 2:]      # the darkest red-brown leaves read as holes
willow = L('013', 0, (.95, 1.0, .72), .8, minarea=.002); ivy = L('017', 0, (.42, .52, .36), .9); box = L('002', 0, (.42, .55, .28), 1.05); laur = L('022', 0, (.33, .46, .2), .95); gl = L('003', 0, (.4, .5, .3)); con = L('019', 90, (.5, .62, .45), .75)
# most leaves are still on and many still green: the same scans, toned
gmap, goak, gheart, gbeech = L('028', 90, (.78, 1.06, .36), .5, .85), L('012', 90, (.68, .84, .32), .5), L('004', 0, (.72, .84, .4), .5, .85), L('011', 0, (.68, .88, .36), .45)
grey, brown, red = (112, 102, 90), (96, 80, 66), (92, 66, 58)
B = dict(bend=.5, wig=.05, droop=0., gap=[.055, .05, .06], lv=2, sub=.5, ang=.75, bare=.08, bark=grey, lang=.8, dens=0, size=.1, minw=.8)
TILES = [  # (seed, [ (x, angle, length, radius) ], params)
    ('bare', 1, [(.5, .0, .95, .0065)], dict(B, bud=1)),
    ('whip', 2, [(.5, -.22, .9, .005), (.5, .04, .97, .006), (.5, .25, .88, .005), (.5, -.45, .6, .004), (.5, .5, .62, .004)], dict(B, sub=.28, lv=1, ang=.5, gap=[.09, .08], bend=.35)),
    ('birch', 3, [(.42, .05, .97, .004), (.55, -.05, .92, .004), (.62, .1, .7, .003), (.36, -.12, .75, .003)], dict(B, sub=.34, ang=.5, gap=[.06, .07], bark=red, leaf=yellow + gheart, dens=.8, size=.062, leaflv=0, lang=1.2, hang=0, minw=.7)),
    ('gold', 4, [(.5, 0, .9, .006)], dict(B, leaf=gheart * 2 + heart + yellow[:3], dens=.9, per=2, gap=[.1, .06, .06], size=.105, hang=.12, sub=.68, ang=.85, bark=brown)),
    ('maple', 5, [(.5, 0, .88, .0065)], dict(B, leaf=gmap * 3 + mapl * 2, dens=1, per=2, size=.15, hang=.15, gap=[.095, .06, .055], sub=.64, ang=.8, bark=grey)),
    ('oak', 6, [(.5, 0, .9, .0065)], dict(B, leaf=goak * 3 + oakl * 2, dens=1, per=2, size=.068, gap=[.085, .046, .045], bark=grey, sub=.68, ang=.85)),
    ('rust', 7, [(.5, 0, .85, .009)], dict(B, leaf=gbeech * 3 + tan + beech, dens=.9, size=.17, per=3, gap=[.075, .08], lv=1, sub=.55, hang=.35, bark=brown)),
    ('willow', 8, [(.4, -.03, .97, .003), (.5, .03, .97, .003), (.6, .02, .95, .003), (.47, .12, .85, .003), (.55, -.13, .8, .003)], dict(B, lv=0, gap=[.028], leaf=willow, dens=.72, leaflv=0, size=.1, lang=.55, bark=(140, 128, 70))),
    ('conifer', 9, [(.5, 0, .82, .008)], dict(B, lv=1, gap=[.05, .05], sub=.62, ang=.8, leaf=con, dens=.9, size=.26, leaflv=0, lang=.55, bark=brown)),
    ('laurel', 10, [(.5, 0, .82, .007)], dict(B, lv=1, gap=[.06, .055], sub=.62, leaf=laur + gl, dens=1, per=2, size=.16, leaflv=0, bark=(80, 84, 52))),
    ('ivy', 11, [(.5, 0, .85, .004), (.5, .6, .6, .004), (.5, -.6, .6, .004)], dict(B, lv=1, gap=[.05, .05], sub=.5, leaf=ivy, dens=1, per=2, size=.12, leaflv=0, lang=1.2, bark=brown)),
    ('privet', 12, [(.5, 0, .85, .005), (.5, .45, .75, .004), (.5, -.45, .75, .004), (.5, .85, .5, .004), (.5, -.85, .5, .004)], dict(B, lv=1, gap=[.05, .045], sub=.42, leaf=box, dens=1, size=.11, leaflv=0, lang=.5, bark=brown)),
    ('cherry', 13, [(.5, 0, .9, .007)], dict(B, leaf=[tone(i, (.95, .66, .56)) for i in tan] + yellow[:2] + gbeech, dens=.85, size=.12, hang=.3, bark=red, gap=[.06, .06, .07])),
    ('dry', 14, [(.5, 0, .9, .006), (.5, .5, .6, .005), (.5, -.55, .6, .005)], dict(B, leaf=beech[:3] + olive * 2 + gbeech, dens=1, size=.1, gap=[.085, .055, .055], sub=.6, bark=brown)),
]
# summer: the same twigs in full leaf, dark olive greens read off street photographs of July (Kew Road, Lower Richmond Road); the bare twigs carry leaves too, so the crowns close up without new tree models
SUMMER = os.environ.get('SEASON') == 'summer'
if SUMMER:
    q = lambda L, mul, sat=1.: [tone(i, mul, sat) for i in L]; lm, pl, ok_, be = q(gheart, (.76, .97, .90), .9), q(gmap, (.60, .74, 1.05), .85), q(goak, (.62, .86, .80), 1.), q(gbeech, (.60, .88, .74), 1.)
    NEW = dict(bare=dict(leaf=be, dens=1, per=2, size=.12, hang=.15), whip=dict(leaf=pl, dens=1, size=.15, hang=.12), birch=dict(leaf=q(gheart, (.92, 1.12, .90), .9), dens=1), gold=dict(leaf=lm, dens=1), maple=dict(leaf=pl), oak=dict(leaf=ok_), rust=dict(leaf=q(gbeech, (.55, .84, .66)), dens=1), willow=dict(leaf=q(willow, (.66, .84, .8)), dens=.95), cherry=dict(leaf=q(gbeech, (.68, .86, .72)), dens=1), dry=dict(leaf=q(gbeech, (.74, 1.02, .78)) + ok_))
    TILES = [(n, sd, st, {**P, **NEW.get(n, {})}) for n, sd, st, P in TILES]
def grass(seed):
    r = np.random.default_rng(seed); im = Image.new('RGBA', (S, S)); src = []
    for n in ('001', '006'):
        p = f'{A}Foliage{n}/1K-JPG/Foliage{n}_1K-JPG_'; c = Image.open(p + 'Color.jpg').convert('RGB'); a = Image.open(p + 'Opacity.jpg').convert('L').resize(c.size); lab, k = ndi.label(np.asarray(a) > 90)
        for i, sl in enumerate(ndi.find_objects(lab)):
            if (lab[sl] == i + 1).sum() > .001 * lab.size and sl[0].stop - sl[0].start > 300: src.append(tone(Image.fromarray(np.dstack([np.asarray(c)[sl], np.where(lab[sl] == i + 1, np.asarray(a)[sl], 0)]).astype(np.uint8), 'RGBA'), (.7, .78, .5), .7))
    for i in range(70):
        b = src[int(r.integers(len(src)))]; h = int(S * r.uniform(.3, .95)); w = max(6, int(b.width / b.height * h * r.uniform(.5, .9))); b = b.resize((w, h)); q = Image.new('RGBA', (w, 2 * h)); q.paste(b, (0, 0)); q = q.rotate(float(r.normal(0, 17)), expand=True, resample=Image.BILINEAR)
        k = r.uniform(.55, 1.1); q = Image.fromarray(np.dstack([np.clip(np.asarray(q)[..., :3] * k, 0, 255), np.asarray(q)[..., 3]]).astype(np.uint8), 'RGBA'); x = int(S * r.normal(.5, .13) - q.width / 2); y = S - q.height // 2; q = q.crop((0, 0, q.width, q.height // 2)); 
        if 0 <= x < S - q.width and y - 0 >= 0: im.alpha_composite(q, (x, max(0, y)))
    return im
def shell(seed):
    """a loose clump used for shrubs and the broken outline of hedges"""
    c = Card(seed)
    for i in range(16): c.twig(.5 + c.u(-.12, .12), .02, c.u(-1.2, 1.2), c.u(.45, .85), .005, 0, dict(B, lv=1, gap=[.05, .045], sub=.35, leaf=gl + box[:2] + laur[:2], dens=1, size=.1, leaflv=0, bark=brown), c.u(-3, 3))
    return c.paint()
def main():
    W = 4 * T; sheet = np.zeros((W, W, 4), np.float32)
    for k in range(16):
        if k < 14:
            _, seed, stems, P = TILES[k]; c = Card(seed)
            for x, a, ln, rad in stems: c.twig(x, 0, a, ln, rad, 0, P, c.u(-1, 1))
            im = c.paint()
        else: im = grass(15) if k == 14 else shell(16)
        # keep a clear border so tiles never bleed into each other
        q = np.asarray(im).copy(); b = 3 * SS; q[:b, :, 3] = 0; q[:, :b, 3] = 0; q[:, -b:, 3] = 0
        t = shrink(Image.fromarray(q), T, T); y, x = k // 4 * T, k % 4 * T; sheet[y:y + T, x:x + T] = t
    # channel by channel: resizing RGBA multiplies by alpha and left the clear parts black, which the smaller mip levels drew round every twig like a pen line
    small = np.dstack([np.asarray(Image.fromarray(sheet[..., i], 'F').resize((1280, 1280), Image.LANCZOS)) for i in range(4)]); small = np.clip(small, 0, 1)
    for k in range(16): y, x = k // 4 * 320, k % 4 * 320; t = small[y:y + 320, x:x + 320]; small[y:y + 320, x:x + 320] = refill(t)
    Image.fromarray((small * 255 + .5).astype(np.uint8), 'RGBA').save(OUT + ('/cards_summer.webp' if SUMMER else '/cards.webp'), quality=74, alpha_quality=90, method=6, exact=True)
    if sys.argv[2:] == ['cards']: return
    # bark: strips 256 wide, 1024 long
    def load(p, w, h): return np.asarray(Image.open(p).convert('RGB').resize((w, h), Image.LANCZOS)).astype(np.float32) / 255
    a = SRC + '/ambientcg-materials-bark/'; H = SRC + '/polyhaven-textures-wood/'
    acg = lambda n: (a + f'Bark{n}/1K-JPG/Bark{n}_1K-JPG_Color.jpg', a + f'Bark{n}/1K-JPG/Bark{n}_1K-JPG_NormalGL.jpg'); ph = lambda n: (H + f'{n}/1k/{n}_diff_1k.jpg', H + f'{n}/1k/{n}_nor_gl_1k.jpg')
    strips = [(acg('009'), (.80, .80, .72), 1, (.02, .06, .03)), (acg('001'), (.78, .74, .68), .8, 0), (ph('bark_platanus'), (1.15, 1.1, 1.08), .7, 0), (acg('010'), None, 0, 0), (acg('014'), (.72, .66, .62), .7, 0), (ph('bark_willow_02'), (.85, .85, .82), .8, 0)]
    G = 8; w, h = 256 - 2 * G, 512; col = np.zeros((h, 256 * 6, 3), np.float32); nor = np.zeros_like(col); r = np.random.default_rng(4)
    for i, ((c, n), mul, sat, ex) in enumerate(strips):
        c, n = load(c, w, h), load(n, w, h); 
        if i == 0:   # London plane: olive and grey-brown flakes over cream, darker towards one side like the shaded trunk
            v = c.mean(2); lo, hi = np.percentile(v, 4), np.percentile(v, 96); t = np.clip((v - lo) / (hi - lo), 0, 1)[..., None]
            def bl(s, sd): q = ndi.gaussian_filter(np.random.default_rng(sd).normal(size=(h, w)), s, mode='wrap'); return q / q.std()
            f1 = ndi.gaussian_filter((bl((13, 8), 1) + bl((3, 2), 5) * .45 + (.5 - t[..., 0]) > .55).astype(float), .7, mode='wrap')[..., None]; f2 = ndi.gaussian_filter((bl((9, 6), 2) + bl((2.5, 2), 6) * .4 > 1.15).astype(float), .7, mode='wrap')[..., None]
            c = (np.array([.40, .39, .30]) * (1 - t) + np.array([.70, .67, .53]) * t); c = c * (1 - f1) + f1 * np.array([.44, .43, .34]) * (.75 + .5 * t); c = c * (1 - f2) + f2 * np.array([.40, .35, .29]) * (.8 + .4 * t)
            c *= (1 + .05 * bl(1.2, 3))[..., None]
        elif i == 3:  # birch: white with black lenticels and dark diamonds
            c = np.array([.60, .56, .49]) * (.86 + .28 * (c.mean(2, keepdims=True) / c.mean())); im = Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)); d = ImageDraw.Draw(im)
            for _ in range(170): x, y, q = r.uniform(0, w), r.uniform(0, h), r.uniform(4, 34); d.line((x, y, x + q, y + r.uniform(-1, 1)), fill=(78, 68, 60), width=int(r.integers(1, 3)))
            for _ in range(5):
                x, y, q = r.uniform(20, w - 20), r.uniform(20, h - 30), r.uniform(9, 20); d.polygon([(x - q, y), (x, y - q * .8), (x + q, y), (x, y + q * .5)], fill=(48, 41, 37))
            c = np.asarray(im.filter(ImageFilter.GaussianBlur(1.1))).astype(np.float32) / 255
        else: g = c.mean(2, keepdims=True); c = (g + (c - g) * sat) * np.array(mul)
        c = np.clip(c, 0, 1); x = i * 256; idx = np.arange(-G, w + G) % w; col[:, x:x + 256] = c[:, idx]; nor[:, x:x + 256] = n[:, idx]
    Image.fromarray((col * 255).astype(np.uint8)).resize((1152, 384), Image.LANCZOS).save(OUT + '/bark.webp', quality=82, method=6); Image.fromarray((nor * 255).astype(np.uint8)).resize((768, 256), Image.LANCZOS).save(OUT + '/bark_n.webp', quality=84, method=6)
def hedge(seed, src, size, base, n):
    """a clipped hedge face: leaves in layers from deep shade to lit tips, tiles both ways. 4 x 1 m"""
    r = np.random.default_rng(seed); W, H, k = 1024, 256, 2; im = Image.new('RGBA', (W * k, H * k), base + (255,))
    for i in range(n):
        f = i / n; b = src[int(r.integers(len(src)))]; h = max(6, int(size * 256 * k * r.uniform(.7, 1.25))); w = max(4, int(b.width / b.height * h * r.uniform(.45, 1))); q = b.resize((w, h), Image.BILINEAR).rotate(float(r.uniform(0, 360) if r.random() < .5 else r.normal(0, 45)), expand=True, resample=Image.BILINEAR)
        g = (.16 + .84 * f ** 1.5) * r.uniform(.75, 1.2); a = np.asarray(q); q = Image.fromarray(np.dstack([np.clip(a[..., :3] * g, 0, 255), a[..., 3]]).astype(np.uint8), 'RGBA'); x, y = int(r.uniform(0, W * k)), int(r.uniform(0, H * k))
        for dx in (0, -W * k):
            for dy in (0, -H * k):
                X, Y = x + dx, y + dy
                if X + q.width <= 0 or Y + q.height <= 0 or X >= W * k or Y >= H * k: continue
                im.alpha_composite(q.crop((max(0, -X), max(0, -Y), q.width, q.height)), (max(0, X), max(0, Y)))
    return np.asarray(im.convert('RGB').resize((W, H), Image.BOX))
def garden():
    """1024 x 1024, 256 px a metre, four 1 m bands that repeat in u: Victorian red brick, London stock brick, privet, laurel"""
    b = np.asarray(Image.open(OUT + '/../buildings/albedo.webp').convert('RGB')); out = np.zeros((1024, 1024, 3), np.uint8)
    for i, l in enumerate((1, 0)):
        q = b[l * 512:l * 512 + 256]; q = np.concatenate([q, q], 1).astype(float); n = ndi.gaussian_filter(np.random.default_rng(i).normal(size=(256, 1024)), (22, 30), mode='wrap'); n /= n.std(); m = ndi.gaussian_filter1d(q.mean((1, 2)), 14, mode='wrap'); q *= (m.mean() / m)[:, None, None]; q *= (1 + .07 * n)[..., None]; out[i * 256:i * 256 + 256] = np.clip(q, 0, 255)
    out[512:768] = hedge(3, [tone(i, (1.12, 1.12, 1.0), .85) for i in box + gl], .085, (13, 17, 9), 5200); out[768:] = hedge(4, laur, .15, (12, 17, 8), 2100)
    Image.fromarray(out).resize((768, 768), Image.LANCZOS).save(OUT + '/garden.webp', quality=82, method=6)
def hedges():
    """hedge_a.webp privet and box, 2 x 2 m on 1024; hedge_b.webp laurel, 3 x 3 m on 1024: leaves at their real size, tiling both ways, brought to one mean colour each"""
    def face(seed, src, m, leaf, n, mean, name):
        r = np.random.default_rng(seed); W = 2048; k = W / m; im = Image.new('RGBA', (W, W), (12, 17, 8, 255)); tuft = ndi.gaussian_filter(r.normal(size=(64, 64)), 1.6, mode='wrap'); tuft /= tuft.std()
        for i in range(n):
            f = i / n; b = src[int(r.integers(len(src)))]; h = max(8, int(leaf * k * r.uniform(.6, 1.2))); w = max(5, int(b.width / b.height * h * r.uniform(.4, 1))); q = b.resize((w, h), Image.LANCZOS).rotate(float(r.uniform(0, 360) if r.random() < .55 else r.normal(0, 50)), expand=True, resample=Image.BICUBIC); x, y = int(r.uniform(0, W)), int(r.uniform(0, W)); u = tuft[y * 64 // W, x * 64 // W]
            if f > .55 and r.random() < .3 - .3 * u: continue
            g = (.2 + .8 * min(1, f * 1.15) ** 1.3) * r.uniform(.72, 1.25) * (1 + .1 * u); a = np.asarray(q).astype(float); c = a[..., :3] * g * (np.array([1.35, 1.2, .8]) if r.random() < .05 * f else 1); q = Image.fromarray(np.dstack([np.clip(c, 0, 255), a[..., 3]]).astype(np.uint8), 'RGBA')
            for X in (x, x - W):
                for Y in (y, y - W):
                    if X + q.width > 0 and Y + q.height > 0: im.alpha_composite(q.crop((max(0, -X), max(0, -Y), q.width, q.height)), (max(0, X), max(0, Y)))
        c = (np.asarray(im.convert('RGB').resize((1024, 1024), Image.BOX)) / 255.) ** 2.2; c = c * .85 + c.mean((0, 1)) * .15; c *= np.array(mean) / c.mean((0, 1)); Image.fromarray((np.clip(c, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(OUT + '/' + name, quality=80, method=6)
    face(3, [tone(i, (1.12, 1.12, 1.0), .85) for i in box + gl], 2, .05, 26000, (.0150, .0275, .0036), 'hedge_a.webp'); face(4, laur, 3, .115, 13000, (.0108, .0320, .0018), 'hedge_b.webp')
if __name__ == '__main__':
    if len(sys.argv) < 3 or sys.argv[2] == 'hedges': hedges()
    if len(sys.argv) < 3 or sys.argv[2] == 'cards': main()
    if len(sys.argv) < 3 or sys.argv[2] == 'garden': garden()

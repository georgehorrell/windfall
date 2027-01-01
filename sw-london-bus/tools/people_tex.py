"""Texture tiles for people_model.py: crops of MakeHuman's CC0 skins, hair and clothes, plus cloth drawn here. Tinted tiles are scaled to a linear mean of REF so a tint reads as the cloth's colour."""
import numpy as np, glob
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter as gf, distance_transform_edt
from people_mh import MHDATA, CORE
REF = .40
lin = lambda s: np.where(s <= .04045, s / 12.92, ((s + .055) / 1.055) ** 2.4)
srgb = lambda l: np.where(l <= .0031308, l * 12.92, 1.055 * np.maximum(l, 1e-9) ** (1 / 2.4) - .055)
class Tile:
    def __init__(s, rgb, a=None, nrm=None, wrap=False): s.rgb = np.clip(rgb, 0, 1); s.a = np.ones(rgb.shape[:2]) if a is None else a; s.nrm = nrm if nrm is not None else np.zeros(rgb.shape[:2] + (2,)); s.h, s.w = rgb.shape[:2]
def img(path, crop=(0, 0, 1, 1), size=None):
    i = Image.open(path).convert('RGBA'); w, h = i.size; i = i.crop((round(crop[0] * w), round(crop[1] * h), round(crop[2] * w), round(crop[3] * h))); i = i.resize(size, Image.LANCZOS) if size else i; return np.asarray(i, float) / 255
def core(kind, name, suffix, crop=(0, 0, 1, 1), size=None):
    assert name in CORE; p = [f for f in glob.glob(f'{MHDATA}/proxies/{kind}/{name}/textures/*{suffix}*.png')]; return img(sorted(p)[0], crop, size)
def nmap(i): n = i[..., :2] * 2 - 1; return n * [1, 1]
def fromheight(H, px, k=1.):
    """H metres, px metres per pixel -> tangent-space normal xy (u right, v down flipped to up)"""
    gy, gx = np.gradient(H); return np.clip(np.stack([-gx / px, gy / px], -1) * k, -.9, .9)
def norm_tint(rgb, m=None, keep=.0):
    """linear, mean REF; keep = how much of the original hue spread to leave in"""
    l = lin(rgb); L = l @ [.2126, .7152, .0722]; m = np.ones(L.shape, bool) if m is None else m; mu = l[m].mean(0); g = L / L[m].mean(); c = l / (mu + 1e-4); return srgb(np.clip(REF * (g[..., None] * (1 - keep) + c * keep), 0, 1))
def noise(h, w, s, seed, wrapx=True):
    r = np.random.RandomState(seed).randn(h, w); n = gf(r, s, mode=('nearest', 'wrap') if wrapx else 'nearest'); return n / (n.std() + 1e-9)
HEAD = (.636, .172, .998, .858); HANDS = (.352, .795, .782, 1.0); FLAT = (0., .012, .66, .87)
def even(l):
    """studio photographs: blotches of colour half as strong, light skin a little deeper (low sun burnt it out), dark skin less red"""
    L = (l @ [.2126, .7152, .0722])[..., None]; m = L[L > .02].mean(); mu = l.reshape(-1, 3)[(L > .02).ravel()].mean(0) / m; c = l / (L + 1e-4); c = mu + (c - mu) * .6; g = np.array([1., 1., 1.]); k = np.clip((.22 - m) / .12, 0, 1) * .14; c = c * (1 - k) + g * k; return c * L * (.86 if m > .22 else 1)
def shoe(name, keep, size=(144, 144)):
    """leather or trainer for tinting. The sole is dark: at the toe a corner of it shows; trainers without the grime of the photographed pair"""
    d = core('clothes', name, 'diffuse', (0, 0, 1, 1), size); t, _ = recolour('clothes', name, size, keep); h, w = t.rgb.shape[:2]; y, x = np.mgrid[0:h, 0:w] / np.array([h, w]).reshape(2, 1, 1); l = lin(t.rgb); on = d[..., :3].sum(-1) > .12
    if name == 'shoes02': L = (l @ [.2126, .7152, .0722])[..., None]; b = gf(L, (1.1, 1.1, 0)); l = REF * np.clip(1 + .55 * (b / REF - 1), .45, 1.12) * np.ones(3)
    sole = (y < .30) if name == 'shoes01' else (y < .27) & (x > .25); l = np.where(sole[..., None], .05, l); t.rgb = srgb(np.clip(np.where((~on & ~sole)[..., None], .12, l), 0, 1)); return t
def skin(file, tone=(1, 1, 1), beard=0., stubble=0., scalp=None, lips=0., seed=0, size=(184, 344)):
    """head tile. The face looks along +x in the texture, chin to the right"""
    i = img(f'{MHDATA}/skins/{file}', HEAD, (size[0], size[1]))[..., :3]; l = even(lin(i)) * tone; h, w = l.shape[:2]; y, x = np.mgrid[0:h, 0:w]; u, v = x / w, y / h; r = np.random.RandomState(seed)
    # beard in tile space, measured on the photograph: nose .67, mouth .745, chin .87, ears at .21 either side; moustache, then down round the mouth and up the jaw to the ear
    q = np.abs(v - .5); top = np.interp(q, [0, .035, .06, .10, .15, .19, .21], [.700, .705, .725, .755, .715, .635, .60]); jaw = np.clip((u - top + .015) / .065, 0, 1) * np.clip((.222 - q) / .06, 0, 1) * np.clip((np.interp(q, [0, .1, .2], [.96, .92, .84]) - u) / .09, 0, 1); jaw = jaw * jaw * (3 - 2 * jaw); mouth = np.exp(-(((u - .748) / .017) ** 2 + (q / .042) ** 2) ** 2); jaw *= 1 - .97 * mouth
    n = 1 + .12 * gf(r.randn(h, w), .8) * 2; amt = np.clip(jaw * (beard * .95 + stubble * .3) * n, 0, .9)[..., None]; dark = np.array([.030, .022, .017]) if scalp is None else np.array(scalp); l = l * (1 - amt) + dark * amt
    l *= 1 + .035 * gf(r.randn(h, w, 1), (.6, .6, 0)) * 2; return Tile(srgb(np.clip(l, 0, 1)))
def skin_crop(file, crop, size, tone=(1, 1, 1)): return Tile(srgb(np.clip(even(lin(img(f'{MHDATA}/skins/{file}', crop, size)[..., :3])) * tone, 0, 1)))
def hair(name, size=(208, 208), dark=1.):
    i = core('hair', name, '', size=size); a = i[..., 3]; m = a > .5; L = lin(i[..., :3]) @ [.2126, .7152, .0722]; L = L / L[m].mean(); st = gf(np.random.RandomState(len(name)).randn(*L.shape), (9, .7)); L = np.clip(L, .02, 3) ** 1.25 * (1 + .30 * st / st.std()); L = np.clip(L, .06, 3); L = L / L[m].mean();      # locks and strands, not a cap of one colour
    rgb = srgb(np.clip(REF * .9 * L, 0, 1)); b = gf(rgb * m, 3) / (gf(m * 1., 3) + 1e-3); rgb = np.where(m, rgb, np.where(b > 0, b, .3)); return Tile(np.repeat(rgb[..., None], 3, 2), np.clip((a - .5) * 1.6 + .5, 0, 1))
def recolour(kind, name, size, keep=.6, fixed=None, crop=(0, 0, 1, 1)):
    """garment texture normalised for tinting; pixels where fixed(linear rgb) is true keep their own colour"""
    d = core(kind, name, 'diffuse', crop, size); l = lin(d[..., :3]); f = np.zeros(l.shape[:2], bool) if fixed is None else fixed(l); m = ~f & (l.sum(-1) > .004) & (d[..., 3] > .5); r = norm_tint(d[..., :3], m, keep); r[f] = d[..., :3][f]
    try: n = nmap(core(kind, name, 'normal', crop, size))
    except IndexError: n = None
    return Tile(r, None, n), f

# ---- drawn cloth. Outer garments share one layout, see people_geo.coat: torso v 0...62 (1.12 m), sleeves .65..1
W, H = 288, 384; UX = lambda deg: (.5 + deg / 360) * W; YM = lambda m: m / 1.12 * .62 * H        # degrees from the front, metres below the collar
def cloth(kind, seed=1, rows=.075):
    y, x = np.mgrid[0:H, 0:W].astype(float); u = x / W; ang = (u - .5) * 360; ym = y / H / .62 * 1.12; tor = y < .635 * H; sl = (y / H - .65) / .34; c = np.full((H, W, 3), REF); h = np.zeros((H, W)); px = 1.0 / W; rz = np.random.RandomState(seed); mul = np.ones((H, W)); fixed = {}
    seam = lambda d, w=1.2, a=.0016: a * np.exp(-(d / w) ** 2)
    def line(mask_d, w=1.1, dk=.35, dep=.0015): nonlocal h, mul; g = np.exp(-(mask_d / w) ** 2); h = h - dep * g; mul = mul * (1 - dk * g)
    big = gf(rz.randn(H, W), (16, 5), mode='wrap'); big /= big.std(); diag = gf(rz.randn(H, W), (5, 14), mode='wrap'); diag /= diag.std(); el = np.exp(-((sl - .5) / .14) ** 2) * ~tor
    if kind not in ('lycra', 'gown'):                                  # folds: long soft drags down the body, short ones across the sleeve, crowded at the elbow and above the cuff; the hollows are darker
        w1 = gf(rz.randn(H, W), (7, 26), mode='wrap'); w2 = gf(rz.randn(H, W), (26, 7), mode='wrap'); w1 /= w1.std(); w2 /= w2.std(); sk = np.roll(x * .45, 0); rg = lambda n: np.clip(1 - np.abs(n) * 1.15, 0, 1) ** 2      # ridges where the noise crosses nought: lines, not blobs
        a = {'puffer': .35, 'knit': .7, 'hoodie': 1.15, 'parka': 1.1, 'rain': 1.2, 'hivis': 1.1, 'overcoat': .6, 'wool': .6, 'blazer': .65}.get(kind, .8); body_ = .75 * rg(w2) + .6 * rg(w1) * np.exp(-((ym - .46) / .16) ** 2) + .35 * rg(w1); arm_ = rg(w1) * (.55 + 1.1 * np.exp(-((sl - .5) / .13) ** 2) + .8 * np.exp(-((sl - .9) / .10) ** 2)); f_ = gf(np.where(tor, body_, arm_) * a, 1.2); h -= (.0052 if kind == 'puffer' else .0095) * f_; mul *= 1 - (.24 if kind == 'puffer' else .38) * np.clip(f_, 0, 1.3)
    if kind != 'puffer': h += np.where(tor, .0011 * big * (.5 + ym), .0010 * diag * (.6 + 2.2 * el)) * (1.3 if kind in ('parka', 'hoodie') else .9 if kind == 'knit' else .7); mul *= 1 + .05 * np.clip(np.where(tor, big, diag), -2, 2)
    hem = lambda m, w=1.4: line(y - YM(m), w)
    if kind == 'puffer':
        ph = np.where(tor, ym, sl * .56) / rows; f = np.abs(np.sin(np.pi * ph)); p = gf(rz.randn(H, W), (3.2, 1.6), mode='wrap'); p /= p.std(); h += .011 * f ** .55 + .0016 * p * (1 - f) ** .6 + .0008 * big; mul *= .55 + .45 * np.clip(f * 2.2, 0, 1); mul *= 1 + .06 * p * (1 - f)
        line(np.where(tor, x - W / 2, 99), 1.4, .6, .003); z = np.where(tor, x - W / 2, 99); mul *= 1 + .5 * (np.abs(z) < .8) * (y % 3 < 1.5)
        for s in (-1, 1): line(np.where(tor & (np.abs(ym - .52) < .075), x - UX(s * 48) - s * (ym - .52) * 60, 99), 1.3, .5)
    if kind in ('wool', 'overcoat'):
        w = rz.randn(H, W); mul *= 1 + .10 * gf(w, .6) * 2 + .05 * ((x + y) % 4 < 2); line(np.where(tor & (ym > .24), x - UX(9), 99), 1.2, .5)
        for s in (-1, 1):
            t = np.clip(ym / .26, 0, 1); ex = UX(s * (34 - 27 * t ** .8)); line(np.where(tor & (ym < .26), x - ex, 99), 1.2, .55, .003); line(np.where(tor & (np.abs(ym - .085) < .012) & (np.abs(x - UX(s * 22)) < 7), 0, 99), 1, .5); inside = tor & (ym < .26) & (s * (x - W / 2) > 0) & (np.abs(x - W / 2) < np.abs(ex - W / 2)); h += .002 * inside; mul *= 1 - .06 * inside
            line(np.where(tor & (np.abs(x - UX(s * 46)) < 13), y - YM(.60), 99), 1.2, .5); line(np.where(tor & (np.abs(x - UX(s * 46)) < 13), y - YM(.645), 99), .9, .25)
        v = tor & (ym < .20) & (np.abs(x - W / 2) < (.20 - ym) / .20 * 13); fixed['shirt'] = v
        for m in (.29, .41, .53):
            for s in (-1, 1) if kind == 'wool' else (0,): d = np.hypot(x - UX(s * 11 if s else 0), (y - YM(m))); b = tor & (d < 2.6); mul = np.where(b, .45, mul); h += .002 * b
        line(np.where(tor & (ym > .7), np.minimum(x, W - x), 99), 1.4, .5)
    if kind in ('parka', 'rain'):
        w = gf(rz.randn(H, W), .7) * 2; mul *= 1 + .04 * w; line(np.where(tor, np.abs(x - UX(5)), 99), 1.2, .5); line(np.where(tor, np.abs(x - UX(-7)), 99), .8, .25); line(np.where(tor, y - YM(.17), 99), .9, .35); line(np.where(tor, y - YM(.44), 99), 1.1, .3)
        for s in (-1, 1):
            for m0, m1, a0, a1 in ((.50, .66, 24, 66), (.20, .30, 20, 50)):
                box = tor & (ym > m0) & (ym < m1) & (s * ang > a0) & (s * ang < a1); d = distance_transform_edt(box); h += .0025 * np.clip(d / 2, 0, 1); mul *= np.where(box & (d < 1.6), .72, 1); line(np.where(box, y - YM(m0 + .045), 99), 1, .4)
        for m in (.08, .16, .26, .36, .46, .56, .66): b = tor & (np.hypot(x - W / 2 + 1, y - YM(m)) < 1.8); mul = np.where(b, 1.5, mul)
        line(np.where(~tor, sl - .88, 9) * H * .34, 1.1, .35)
    if kind == 'hoodie':
        w = gf(rz.randn(H, W), .55) * 2; mul *= 1 + .05 * w; k = tor & (ym > .43) & (ym < .60) & (np.abs(ang) < 52 - np.clip(.52 - ym, 0, 1) * 220); d = distance_transform_edt(k); h += .003 * np.clip(d / 2, 0, 1); mul *= np.where(k & (d < 1.6), .7, 1); rib = (~tor & (sl > .9)) | (tor & (ym > .615)); h += rib * .0014 * np.sin(x * 2 * np.pi / 4); mul *= 1 - .18 * rib; line(np.where(~tor, sl - .9, 9) * H * .34, 1, .4); line(np.where(tor, y - YM(.615), 99), 1, .4)
        for s in (-1, 1): b = tor & (np.abs(x - UX(s * 8)) < 1.2) & (ym < .22); mul = np.where(b, 1.7, mul); h += .0025 * b
    if kind == 'knit': s_ = np.sin(x * 2 * np.pi / 4) * .5 + .5; h += .0012 * s_; mul *= .86 + .2 * s_ + .05 * gf(rz.randn(H, W), .6)
    if kind == 'lycra':
        w = gf(rz.randn(H, W), .7); mul *= 1 + .03 * w; p = tor & (np.abs(np.abs(ang) - 90) < 26 + 10 * np.sin(ym * 5)); mul *= np.where(p, .35, 1); line(np.where(tor & (ym < .3), x - W / 2, 99), 1, .5); b = ~tor & (sl > .60) & (sl < .68); mul = np.where(b, 1.9, mul)
    if kind == 'stripe': pass
    rgb = np.repeat(srgb(np.clip(REF * mul, 0, 1))[..., None], 3, 2)
    if 'shirt' in fixed: rgb[fixed['shirt']] = [.80, .81, .83]
    if kind == 'hivis':
        w = gf(rz.randn(H, W), .7) * 2; base = np.array([.62, .86, .02]) * (1 + .06 * w + .10 * np.clip(big, -2, 2))[..., None] * .92; navy = np.array([.012, .017, .035]); base = np.where((tor & (ym > .60)[...] | (~tor & (sl > .74)))[..., None], navy * (1 + .1 * w)[..., None], base); band = np.zeros((H, W), bool)
        for m in (.33, .47): band |= tor & (np.abs(ym - m) < .026)
        for s in (-1, 1): band |= tor & (np.abs(np.abs(ang) - 38) < 7) & (ym < .33); band |= tor & (np.abs(np.abs(ang) - 142) < 7) & (ym < .33)
        band |= ~tor & ((np.abs(sl - .42) < .045) | (np.abs(sl - .62) < .045)); d = distance_transform_edt(band); base = np.where(band[..., None], np.array([.46, .48, .50]) * (.9 + .12 * ((x + y) % 3 < 1.5))[..., None], base); base *= np.where(band & (d < 1.5), .6, 1)[..., None]; line(np.where(tor, x - W / 2, 99), 1.3, .55); rgb = srgb(np.clip(base * np.minimum(mul, 1.2)[..., None], 0, 1))
    if kind == 'blazer':                                               # Lammas Park School, invented: plain navy, small shield badge
        w = gf(rz.randn(H, W), .6) * 2; base = np.array([.014, .018, .034]) * (1 + .10 * w + .08 * np.clip(big, -2, 2))[..., None]; t = np.clip(ym / .34, 0, 1); half = 26 * (1 - t) ** .9; V = tor & (ym < .34) & (np.abs(ang) < half); shirt = np.array([.70, .72, .75]) * (1 + .04 * w)[..., None]; base = np.where(V[..., None], shirt, base); tie = V & (np.abs(ang) < 3.4 + 5 * np.clip(ym - .03, 0, 1)); st = ((x + y * 1.1) % 11 < 4)[..., None]; base = np.where(tie[..., None], np.where(st, [.42, .43, .45], [.014, .018, .040]), base)
        for s in (-1, 1):
            lap = tor & (ym < .34) & (s * ang > half) & (s * ang < half + 15 * np.sin(np.pi * np.clip(ym / .34, 0, 1) ** .6) + 3); d = distance_transform_edt(lap); h += .002 * np.clip(d / 2, 0, 1); base *= np.where(lap & (d < 1.5), 1.0, 1)[..., None]; base = np.where((lap & (d < 1.6))[..., None], [.006, .008, .015], base)
        d = np.maximum(np.abs(x - UX(38)) / 7, np.abs(y - YM(.23)) / 9 + .25 * np.abs(x - UX(38)) / 7 * (y > YM(.23))); base = np.where((tor & (d < 1))[..., None], [.45, .46, .50], base); base = np.where((tor & (d < .74))[..., None], [.015, .05, .16], base); base = np.where((tor & (d < .74) & (np.abs(x - UX(38)) < 1.3))[..., None], [.6, .55, .3], base); line(np.where(tor & (ym > .34), x - UX(3), 99), 1.1, .5)
        for m in (.37, .47): b = tor & (np.hypot(x - UX(-3), y - YM(m)) < 2.3); base = np.where(b[..., None], [.5, .5, .5], base)
        base = np.where((~tor & (np.abs(sl - .93) < .012))[..., None], [.008, .010, .019], base); rgb = srgb(np.clip(base * np.minimum(mul, 1.3)[..., None], 0, 1))
    if kind == 'gown':                                                 # Tudor: black velvet, square neck, gold and pearl edging, crimson forepart
        w = gf(rz.randn(H, W), .6) * 2; base = np.array([.030, .018, .030]) * (1 + .3 * np.clip(big, -2, 2) + .1 * w)[..., None]; fp = tor & (ym > .33) & (np.abs(ang) < 8 + 26 * (ym - .33)); dam = (np.sin(x * .7) * np.sin(y * .55) + .5 * np.sin(x * .35 + y * .4) > .25)[..., None]; base = np.where(fp[..., None], np.where(dam, [.34, .17, .05], [.20, .012, .020]), base); sq = tor & (ym < .115) & (np.abs(ang) < 30); base = np.where(sq[..., None], [.62, .60, .56], base); edge = (np.abs(distance_transform_edt(~sq) - 2) < 2.2) & ~sq & tor | (tor & (np.abs(np.abs(ang) - (9 + 26 * (ym - .33))) < 1.4) & (ym > .33)) | (tor & (np.abs(ym - .33) < .012)); base = np.where(edge[..., None], np.where((x + y) % 5 < 2, 1, 0)[..., None] * [.75, .72, .62] + [.12, .08, .02], base); base = np.where((~tor & (sl > .55))[..., None], np.where(dam, [.34, .17, .05], [.20, .012, .020]), base); base = np.where((~tor & (sl > .93))[..., None], [.7, .69, .66], base); rgb = srgb(np.clip(base * np.minimum(mul, 1.4)[..., None], 0, 1))
    return Tile(rgb, None, fromheight(gf(h, .5), px))
def small(kind, w=96, h=96, seed=4):
    y, x = np.mgrid[0:h, 0:w].astype(float); r = np.random.RandomState(seed); n = gf(r.randn(h, w), .7) * 2
    if kind in ('knit', 'scarf_gc'):
        s = np.sin(x * 2 * np.pi / 6); v = np.abs(((y + 2 * np.abs((x % 6) - 3)) % 5) - 2.5) / 2.5; H_ = .0015 * (s + v); m = .72 + .30 * (s * .5 + .5) * (.6 + .4 * v) + .06 * n; rgb = np.repeat((REF * m)[..., None], 3, 2)
        if kind == 'scarf_gc': st = (np.floor(x / w * 14) % 2 == 0)[..., None]; rgb = np.where(st, [.010, .115, .055], [.70, .66, .50]) * m[..., None] * 1.1
        return Tile(srgb(np.clip(rgb, 0, 1)), None, fromheight(H_, .004, .8))
    if kind == 'ribbed': s = np.sin(x * 2 * np.pi / 6); m = .82 + .22 * s + .05 * n; return Tile(np.repeat(srgb(np.clip(REF * m, 0, 1))[..., None], 3, 2), None, fromheight(.0018 * s, .003, .8))
    if kind == 'bag':
        m = 1 + .06 * n; H_ = np.zeros((h, w))
        for yy in (h * .16, h * .42, h * .74): g = np.exp(-((y - yy) / 1.1) ** 2); m = m * (1 - .55 * g); H_ -= .002 * g
        g = (np.abs(y - h * .185) < .8) * 1.; m = m * (1 + .5 * g); m = m * (1 - .3 * np.exp(-(np.minimum(x % (w / 2), w / 2 - x % (w / 2)) / 1.2) ** 2)); return Tile(np.repeat(srgb(np.clip(REF * m, 0, 1))[..., None], 3, 2), None, fromheight(gf(H_ + .0012 * gf(r.randn(h, w), 5) * 8, .6), .004))
    if kind == 'pleat': s = (x / w * 24) % 1; m = .62 + .5 * s ** .5 + .04 * n; return Tile(np.repeat(srgb(np.clip(REF * m, 0, 1))[..., None], 3, 2), None, fromheight(.006 * s, .02, .6))
    if kind == 'plain': m = 1 + .05 * n + .05 * gf(r.randn(h, w), 6) * 12; return Tile(np.repeat(srgb(np.clip(REF * m, 0, 1))[..., None], 3, 2), None, fromheight(.004 * gf(r.randn(h, w), 5) * 9, .006))
def legs(kind, w=128, h=192, seed=5):
    """trousers grown from the body's own legs: u around, v down the leg"""
    y, x = np.mgrid[0:h, 0:w].astype(float); r = np.random.RandomState(seed); n = gf(r.randn(h, w), .7) * 2; f = gf(r.randn(h, w), (4, 9), mode='wrap'); f /= f.std(); m = 1 + .05 * n + .07 * np.clip(f, -2, 2); return Tile(np.repeat(srgb(np.clip(REF * m, 0, 1))[..., None], 3, 2), None, fromheight(.0012 * f, .005))
def props(w=160, h=160):
    """0..1 cells of a 4 x 4 sheet: 0 note front, 1 phone screen, 2 phone back, 3 wood, 4 steel, 5 umbrella cloth, 6 cream blade, 7 card, 8 cup, 9 green, 10 leather, 11 black"""
    S = 4; im = Image.new('RGB', (w * S, h * S)); d = ImageDraw.Draw(im); c = w * S // 4; cols = {3: (150, 104, 62), 4: (165, 168, 172), 5: (120, 120, 120), 6: (232, 226, 200), 7: (40, 88, 150), 8: (238, 236, 230), 9: (12, 84, 52), 10: (92, 56, 34), 11: (16, 16, 18), 2: (22, 22, 25)}
    for k, col in cols.items(): d.rectangle([k % 4 * c, k // 4 * c, k % 4 * c + c, k // 4 * c + c], fill=col)
    d.rectangle([0, 0, c - 1, c - 1], fill=(196, 92, 84)); 
    for i in range(0, c, 5): d.line([(0, i), (c, i + 18)], fill=(214, 128, 112)); 
    d.ellipse([c * .55, c * .2, c * .92, c * .8], fill=(236, 206, 190), outline=(150, 50, 50)); d.ellipse([c * .66, c * .3, c * .81, c * .52], fill=(170, 96, 86)); d.rectangle([c * .62, c * .52, c * .85, c * .72], fill=(150, 76, 72)); d.rectangle([c * .06, c * .1, c * .42, c * .38], fill=(120, 30, 40)); 
    from PIL import ImageFont
    try: fo = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', int(c * .22))
    except OSError: fo = None
    d.text((c * .09, c * .11), '£50', fill=(250, 232, 220), font=fo); d.text((c * .08, c * .66), '£50', fill=(120, 30, 40), font=fo)
    d.rectangle([c, 0, 2 * c - 1, c - 1], fill=(238, 241, 246)); 
    for i in range(6): d.rounded_rectangle([c * (1.08 + .3 * (i % 2)), c * (.08 + .15 * i), c * (1.6 + .3 * (i % 2)), c * (.19 + .15 * i)], 6, fill=(70, 140, 235) if i % 2 else (212, 216, 222))
    a = np.asarray(im.resize((w, h), Image.LANCZOS), float) / 255; return Tile(a)

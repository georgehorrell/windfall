"""Petals and leaves of the pub baskets: python3 tools/furniture_flowers.py -> game/assets/furniture/flowers.webp   (drawn here, no source picture)
4 x 2 tiles with alpha, 128 px each: winter pansies yellow, violet, plum and white; cyclamen, ivy leaves, hanging ivy, a tuft of leaves."""
import math, os, numpy as np
from PIL import Image, ImageDraw, ImageFilter
R = np.random.default_rng(11); T, Q = 128, 4; N = T * Q; out = Image.new('RGBA', (T * 4, T * 2))
def shade(c, k): return tuple(int(max(0, min(255, v * k))) for v in c)
def blob(d, x, y, r, a, fat, col, notch=0):
    """one petal: from the middle (x, y) out to r along a, `fat` wide"""
    P = []
    for i in range(41):
        t = i / 40 * 2 * math.pi; u = .5 - .5 * math.cos(t); w = math.sin(t) * fat * (u ** .45) * .62; k = 1 - notch * math.exp(-((t - math.pi) / .35) ** 2)
        P.append((x + r * (u * k * math.cos(a) - w * math.sin(a)), y + r * (u * k * math.sin(a) + w * math.cos(a))))
    d.polygon(P, fill=col + (255,))
def pansy(d, x, y, r, tilt, c, face, eye=(236, 190, 40)):
    for a, f, k in ((-125, 1.05, .82), (-55, 1.05, .86), (165, 1., .97), (15, 1., .94), (90, 1.3, 1.05)):
        a = math.radians(a) + tilt; blob(d, x, y, r, a, f, shade(c, k), .1)
        if a - tilt > -.1: blob(d, x, y, r * .56, a, f * .8, face)
        for j in (-2, -1, 0, 1, 2): d.line([(x, y), (x + r * .8 * math.cos(a + j * .16), y + r * .8 * math.sin(a + j * .16))], fill=shade(c, k * .86) + (255,), width=2)
    d.ellipse([x - r * .1, y - r * .1, x + r * .1, y + r * .1], fill=eye + (255,))
def leaf(d, x, y, r, a, col, lobes=5):
    """ivy: lobed, with pale veins"""
    P = []
    for i in range(61):
        t = -math.pi + i / 60 * 2 * math.pi; k = .5 + .5 * abs(math.cos(t * lobes / 2)) ** .8; k *= .62 + .38 * math.cos(t / 2) ** 2; P.append((x + r * k * math.cos(t + a), y + r * k * math.sin(t + a)))
    d.polygon(P, fill=col + (255,))
    for j in (-2, -1, 0, 1, 2): b = a + j * 2 * math.pi / lobes; d.line([(x, y), (x + r * (.78 - abs(j) * .13) * math.cos(b), y + r * (.78 - abs(j) * .13) * math.sin(b))], fill=shade(col, 1.45) + (255,), width=3)
def green(): return shade(((70, 92, 44), (56, 80, 40), (86, 104, 52), (62, 84, 56), (98, 100, 50))[R.integers(5)], R.uniform(.85, 1.15))
def tile(i, f):
    im = Image.new('RGBA', (N, N)); f(ImageDraw.Draw(im)); a = np.asarray(im).astype(float); al = a[..., 3:] / 255
    col = Image.fromarray(np.dstack([a[..., :3] * al, al[..., 0] * 255]).astype('u1'), 'RGBA'); acc = np.asarray(col).astype(float); fill = acc.copy()      # colour runs on past the edge, or the smaller mips get dark rims
    for r in (6, 20, 60, 160):
        b = np.asarray(col.filter(ImageFilter.GaussianBlur(r))).astype(float); m = (fill[..., 3] < 8) & (b[..., 3] > 1); fill[m, :3] = b[m, :3] / b[m, 3:] * 255; fill[m, 3] = 255
    fill[..., :3][al[..., 0] > .5] = a[..., :3][al[..., 0] > .5]; fill[..., 3] = 255; rgb = Image.fromarray(fill.astype('u1'), 'RGBA').resize((T, T), Image.LANCZOS); rgb.putalpha(im.resize((T, T), Image.LANCZOS).getchannel('A')); out.paste(rgb, (i % 4 * T, i // 4 * T))
def cluster(c, face, k=3):
    def f(d):
        for j in range(9): a = R.uniform(0, 6.28); leaf(d, N / 2 + math.cos(a) * N * .27, N / 2 + math.sin(a) * N * .27, N * .17, a, green(), 3)
        for j in range(k): a = j * 6.28 / k + R.uniform(-.3, .3) + .5; pansy(d, N / 2 + math.cos(a) * N * .2, N / 2 + math.sin(a) * N * .2, N * R.uniform(.2, .25), R.uniform(-.4, .4), shade(c, R.uniform(.84, 1.06)), face)
    return f
def cyclamen(d):
    for j in range(5): a = R.uniform(0, 3.14); leaf(d, N / 2 + math.cos(a) * N * .25, N * .66 + math.sin(a) * N * .1, N * .19, a, green(), 3)
    for x, y in ((.3, .4), (.53, .3), (.72, .45), (.48, .56)):
        c = shade((196, 62, 112), R.uniform(.85, 1.12)); d.line([(x * N, y * N), (N / 2, N * .85)], fill=(112, 60, 52, 255), width=6)
        for a in (-150, -118, -90, -62, -30): blob(d, x * N, y * N, N * .2, math.radians(a), .62, shade(c, 1 + .1 * math.cos(a)))
        d.ellipse([x * N - 13, y * N - 9, x * N + 13, y * N + 12], fill=shade(c, .6) + (255,))
def ivy(d):
    for j in range(17): a = R.uniform(0, 6.28); r = math.sqrt(R.uniform(0, 1)) * .33; leaf(d, N * (.5 + r * math.cos(a)), N * (.5 + r * math.sin(a)), N * R.uniform(.11, .16), a, green())
def trail(d):
    for x0, l in ((.3, .8), (.5, .96), (.7, .7)):
        q = [(N * (x0 + .05 * math.sin(k * .8 + x0 * 9)), N * l * k / 12) for k in range(13)]; d.line(q, fill=(84, 70, 46, 255), width=6)
        for k, (x, y) in enumerate(q[:-1]): s = 1 if k % 2 else -1; leaf(d, x + s * N * .06, y + N * .03, N * (.105 - k * .004), math.pi / 2 - s * .7, green())
def tuft(d):
    for j in range(26): a = -math.pi / 2 + R.uniform(-1.5, 1.5); blob(d, N / 2, N * .72, N * R.uniform(.32, .6), a, .32, green())
for i, f in enumerate([cluster((226, 176, 38), (92, 34, 30)), cluster((98, 66, 150), (44, 24, 74)), cluster((122, 34, 58), (54, 16, 30)), cluster((214, 208, 196), (88, 52, 120)), cyclamen, ivy, trail, tuft]): tile(i, f)
F = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'game/assets/furniture/flowers.webp'); out.save(F, quality=82, alpha_quality=92, method=6, exact=True); print(os.path.getsize(F), 'bytes')

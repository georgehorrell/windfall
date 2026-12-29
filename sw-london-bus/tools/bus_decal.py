"""Outside graphics atlas: layout() returns {name: (u0, v0, u1, v1, w_m, h_m)}; draw(out) also writes decals.webp. Everything here is invented."""
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np, math, os, glob
W, H = 2048, 784
IN = '/usr/share/fonts/opentype/inter/Inter-%s.otf'
def F(w, s): return ImageFont.truetype(IN % w, s)
def disp(w, s):
    f = f'/usr/share/fonts/opentype/inter/InterDisplay-{w}.otf'; return ImageFont.truetype(f if os.path.exists(f) else IN % w, s)
def serif(s, b=True, i=False): return ImageFont.truetype(f"/usr/share/fonts/truetype/crosextra/Caladea-{'BoldItalic' if b and i else 'Bold' if b else 'Italic' if i else 'Regular'}.ttf", s)
CREAM, GREEN, TEAL = (239, 229, 201), (11, 68, 54), (47, 143, 120)
S = 3                                                                # supersampling
def fit(d, box, t, fn, fill, anchor='mm', lo=6):
    x0, y0, x1, y1 = box; s = int((y1 - y0) * 1.3)
    while s > lo and (d.textbbox((0, 0), t, font=fn(s))[2] > x1 - x0 or d.textbbox((0, 0), 'Hg', font=fn(s))[3] > (y1 - y0) * 1.12): s -= 1
    x = {'l': x0, 'm': (x0 + x1) / 2, 'r': x1}[anchor[0]]; d.text((x, (y0 + y1) / 2), t, font=fn(s), fill=fill, anchor=anchor[0] + 'm'); return s
def waves(d, x, y, w, h, col, n=3, lw=.16):
    for k in range(n):
        p = [(x + w * t, y + h * (k + .5) / n + math.sin(t * math.pi * 2 * 1.25 + k * .5) * h / n * .32) for t in np.linspace(0, 1, 60)]; d.line(p, fill=col, width=max(1, int(h * lw)), joint='curve')
def logo(col, col2):
    def f(d, w, h): waves(d, 0, h * .08, h * 1.15, h * .84, col2); fit(d, (h * 1.42, 0, w, h * .94), 'Riverside Buses', lambda s: disp('Bold', s), col, 'lm')
    return f
def txt(t, col, w='SemiBold', an='mm', bg=None):
    def f(d, W_, H_):
        if bg: d.rounded_rectangle((0, 0, W_ - 1, H_ - 1), H_ * .12, fill=bg)
        L = t.split('\n'); q = 999
        for i, l in enumerate(L): q = min(q, fit(ImageDraw.Draw(Image.new('L', (4, 4))), (W_ * .03, H_ * i / len(L), W_ * .97, H_ * (i + .94) / len(L)), l, lambda s: F(w, s), 0, an))
        for i, l in enumerate(L): f_ = lambda s: F(w, min(s, q)); fit(d, (W_ * .03, H_ * i / len(L), W_ * .97, H_ * (i + .94) / len(L)), l, f_, col, an)
    return f
def ad_tea(d, w, h):
    d.rectangle((0, 0, w, h), fill=(168, 41, 32)); d.rectangle((0, h * .9, w, h), fill=(236, 214, 170))
    cx, cy = h * 1.15, h * .52; d.ellipse((cx - h * .62, cy - h * .62, cx + h * .62, cy + h * .62), fill=(222, 92, 52))
    d.rounded_rectangle((cx - h * .30, cy - h * .16, cx + h * .22, cy + h * .30), h * .09, fill=(250, 246, 236)); d.arc((cx + h * .12, cy - h * .10, cx + h * .42, cy + h * .20), -95, 95, fill=(250, 246, 236), width=int(h * .06)); d.ellipse((cx - h * .30, cy - h * .21, cx + h * .22, cy - h * .11), fill=(110, 46, 18))
    for k in (-.14, 0, .14): d.line([(cx + h * (k - .04 + .035 * math.sin(t * 6)), cy - h * (.24 + t * .16)) for t in np.linspace(0, 1, 20)], fill=(255, 236, 214), width=int(h * .025))
    fit(d, (h * 2.1, h * .08, w * .60, h * .84), 'Stronger than your signal.', lambda s: serif(s), (255, 244, 224), 'lm'); fit(d, (w * .66, h * .12, w * .97, h * .58), 'PUDDLEGATE', lambda s: disp('Black', s), (255, 214, 120), 'rm'); fit(d, (w * .66, h * .56, w * .97, h * .82), 'proper tea since breakfast', lambda s: F('MediumItalic', s), (255, 236, 214), 'rm')
def ad_estate(d, w, h):
    d.rectangle((0, 0, w, h), fill=(246, 240, 226)); d.rectangle((0, 0, h * 1.5, h), fill=(24, 44, 84)); x = h * .75
    d.polygon([(x - h * .42, h * .52), (x, h * .16), (x + h * .42, h * .52)], fill=(246, 196, 72)); d.rectangle((x - h * .32, h * .5, x + h * .32, h * .84), fill=(246, 240, 226)); d.rectangle((x - h * .07, h * .6, x + h * .07, h * .84), fill=(168, 41, 32))
    fit(d, (h * 1.75, h * .08, w * .97, h * .56), '\u201cCompact\u201d means what you think it means.', lambda s: serif(s), (24, 44, 84), 'lm'); fit(d, (h * 1.75, h * .58, w * .97, h * .90), 'HOBB & DAUGHTER   honest estate agents, Teddington', lambda s: F('SemiBold', s), (168, 41, 32), 'lm')
def ad_radio(d, w, h):
    d.rectangle((0, 0, w, h), fill=(250, 205, 60)); 
    for r in range(5): d.arc((w * .86 - r * w * .06 - 30, h * .86 - r * w * .06 - 30, w * .86 + r * w * .06 + 30, h * .86 + r * w * .06 + 30), 200, 340, fill=(214, 76, 40), width=int(h * .035))
    fit(d, (w * .05, h * .06, w * .95, h * .36), 'Still behind us?', lambda s: disp('Black', s), (40, 30, 60), 'lm'); fit(d, (w * .05, h * .40, w * .62, h * .60), 'You may as well enjoy it.', lambda s: F('SemiBold', s), (40, 30, 60), 'lm'); fit(d, (w * .05, h * .64, w * .70, h * .93), 'EDDY FM 98.9', lambda s: disp('ExtraBold', s), (214, 76, 40), 'lm')
def icon_cam(d, w, h): d.rounded_rectangle((0, 0, w - 1, h - 1), h * .1, fill=(250, 214, 40)); d.rectangle((w * .2, h * .3, w * .62, h * .56), fill=(15, 15, 15)); d.polygon([(w * .62, h * .43), (w * .82, h * .28), (w * .82, h * .58)], fill=(15, 15, 15)); fit(d, (w * .1, h * .66, w * .9, h * .92), 'CCTV', lambda s: F('Bold', s), (15, 15, 15))
def icon_chair(d, w, h):
    d.rounded_rectangle((0, 0, w - 1, h - 1), h * .1, fill=(24, 74, 160)); c = (255, 255, 255); d.ellipse((w * .40, h * .12, w * .54, h * .26), fill=c); d.line([(w * .47, h * .28), (w * .48, h * .54), (w * .68, h * .54), (w * .76, h * .76)], fill=c, width=int(h * .075), joint='curve'); d.arc((w * .24, h * .40, w * .66, h * .84), 50, 260, fill=c, width=int(h * .065)); d.line([(w * .48, h * .39), (w * .64, h * .39)], fill=c, width=int(h * .06))
def btn(d, w, h): d.ellipse((2, 2, w - 3, h - 3), fill=(20, 22, 24)); d.ellipse((w * .12, h * .12, w * .88, h * .88), outline=(60, 210, 120), width=int(w * .06)); d.polygon([(w * .26, h * .5), (w * .44, h * .34), (w * .44, h * .66)], fill=(60, 210, 120)); d.polygon([(w * .74, h * .5), (w * .56, h * .34), (w * .56, h * .66)], fill=(60, 210, 120))
def finger(t):
    def f(d, w, h): fit(d, (0, 0, w, h), t, lambda s: serif(s, True, True), (16, 62, 50))
    return f
def leafy(d, w, h): d.ellipse((h * .08, h * .1, h * .9, h * .92), outline=TEAL, width=int(h * .07)); waves(d, h * .24, h * .3, h * .5, h * .4, TEAL, 2, .12); fit(d, (h * 1.15, h * .04, w, h * .5), 'Quieter. Cleaner.', lambda s: F('Bold', s), GREEN, 'lm'); fit(d, (h * 1.15, h * .5, w, h * .94), 'Still stuck behind a bin lorry.', lambda s: F('Medium', s), GREEN, 'lm')
FLEET = 'RD2417'
ITEMS = dict(                                                        # name: (metres w, h, pixels per metre, painter)
    tea=(5.2, .50, 300, ad_tea), estate=(3.35, .50, 300, ad_estate), radio=(1.20, .54, 400, ad_radio), logo=(1.75, .24, 430, logo(CREAM, (110, 196, 172))), logoG=(1.50, .21, 430, logo(GREEN, TEAL)), clean=(1.35, .17, 430, leafy),
    fleet=(.46, .10, 480, txt(FLEET, CREAM, 'Bold')), fleetG=(.46, .10, 480, txt(FLEET, GREEN, 'Bold')), plateF=(.50, .098, 560, txt('RB26 TDN', (14, 14, 14), 'Bold')), legal=(.62, .15, 620, txt('Riverside Buses Ltd, Ferry Road Garage, Teddington\nUnladen 12,480 kg   Seats 40 up, 28 down   Standing 26\nHeight 4.30 m (14 ft 1 in)   Max speed 50 mph', CREAM, 'Medium', 'lm')),
    push=(.11, .11, 900, btn), cctv=(.16, .16, 700, icon_cam), chair=(.20, .20, 700, icon_chair), clear=(.42, .10, 600, txt('Please stand clear\nof the doors', (240, 240, 236), 'SemiBold')), exit=(.46, .09, 520, txt('EMERGENCY EXIT', (250, 250, 250), 'Bold', bg=(12, 122, 62))), noentry=(.24, .10, 600, txt('Exit only', (240, 240, 236), 'Bold', bg=(170, 26, 26))),
    finger=(.85, .13, 420, finger('also available in clean')), tyre=(.16, .035, 700, txt('8.5 BAR', CREAM, 'SemiBold')), fuel=(.12, .05, 800, txt('DIESEL\nONLY', CREAM, 'Bold')), give=(.44, .13, 520, txt('Let us out?\nLovely. Thank you.', GREEN, 'Bold')), web=(.95, .10, 480, txt('riversidebuses.example', CREAM, 'SemiBold')), card=(.24, .16, 640, txt('Cards only\nNo cash, no IOUs', (250, 250, 250), 'Bold', bg=(24, 74, 160))))
def layout():
    r, x, y, row = {}, 4, 4, 0
    for k, (w, h, p, f) in sorted(ITEMS.items(), key=lambda i: -i[1][1] * i[1][2]):
        a, b = round(w * p), round(h * p)
        if x + a + 4 > W: x, y, row = 4, y + row + 8, 0
        r[k] = (x, y, a, b, w, h); x += a + 8; row = max(row, b)
    assert y + row < H, (y, row); return r
def draw(out):
    im = np.zeros((H, W, 4), float); L = layout()
    for k, (x, y, a, b, w, h) in L.items():
        t = Image.new('RGBA', (a * S, b * S), (0, 0, 0, 0)); ITEMS[k][3](ImageDraw.Draw(t), a * S, b * S); q = np.asarray(t, float) / 255; q[..., :3] *= q[..., 3:]; q = q.reshape(b, S, a, S, 4).mean((1, 3)); im[y:y + b, x:x + a] = q
    # bleed colour outwards so mip levels stay clean
    al = im[..., 3:]; rgb = im[..., :3].copy(); wgt = al.copy()
    for s in (2, 4, 8):
        ar = np.dstack([rgb, wgt]); i2 = [np.asarray(Image.fromarray(ar[..., c].astype('f')).filter(ImageFilter.BoxBlur(s)), float) if 0 else __import__('scipy.ndimage').ndimage.uniform_filter(ar[..., c], 2 * s + 1) for c in range(4)]; i2 = np.dstack(i2); m = (wgt[..., 0] < .02) & (i2[..., 3] > 1e-4); rgb[m] = i2[m][:, :3]; wgt[m] = i2[m][:, 3:]
    col = rgb / np.maximum(wgt, 1e-4); Image.fromarray((np.dstack([np.clip(col, 0, 1), al]) * 255).round().astype('u1'), 'RGBA').save(os.path.join(out, 'decals.webp'), quality=88, method=6, exact=True)
if __name__ == '__main__': import sys; draw(sys.argv[1]); print(layout())

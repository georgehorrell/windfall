"""Number plates -> game/assets/cars/plates.webp. 64 marks, white fronts on top, yellow rears below (4 columns, 32 rows).
Marks use area letters that DVLA has never issued (Q, I or Z leading pairs), so none can belong to a real car."""
import os, random
from PIL import Image, ImageDraw, ImageFilter
R = random.Random(68); W, H = 1024, 1024; cw, ch = W // 4, H // 32; S = 4
G = {}                                                                 # drawn stroke font in the proportions of UK plates (50 x 79)
def seg(*p): return p
A = {
 'A': [[(0,1),(.5,0),(1,1)],[(.2,.68),(.8,.68)]], 'B': [[(0,0),(.75,0),(.95,.12),(.95,.36),(.75,.48),(0,.48)],[(.75,.48),(1,.62),(1,.86),(.78,1),(0,1),(0,0)]], 'C': [[(1,.2),(.8,0),(.2,0),(0,.2),(0,.8),(.2,1),(.8,1),(1,.8)]], 'D': [[(0,0),(.7,0),(1,.25),(1,.75),(.7,1),(0,1),(0,0)]],
 'E': [[(1,0),(0,0),(0,1),(1,1)],[(0,.48),(.85,.48)]], 'F': [[(1,0),(0,0),(0,1)],[(0,.48),(.85,.48)]], 'G': [[(1,.2),(.8,0),(.2,0),(0,.2),(0,.8),(.2,1),(.8,1),(1,.8),(1,.55),(.6,.55)]], 'H': [[(0,0),(0,1)],[(1,0),(1,1)],[(0,.48),(1,.48)]], 'J': [[(1,0),(1,.8),(.8,1),(.2,1),(0,.8),(0,.68)]],
 'K': [[(0,0),(0,1)],[(1,0),(0,.6)],[(.35,.4),(1,1)]], 'L': [[(0,0),(0,1),(1,1)]], 'M': [[(0,1),(0,0),(.5,.6),(1,0),(1,1)]], 'N': [[(0,1),(0,0),(1,1),(1,0)]], 'O': [[(.2,0),(.8,0),(1,.2),(1,.8),(.8,1),(.2,1),(0,.8),(0,.2),(.2,0)]], 'P': [[(0,1),(0,0),(.8,0),(1,.15),(1,.4),(.8,.55),(0,.55)]],
 'Q': [[(.2,0),(.8,0),(1,.2),(1,.8),(.8,1),(.2,1),(0,.8),(0,.2),(.2,0)],[(.6,.7),(1,1)]], 'R': [[(0,1),(0,0),(.8,0),(1,.15),(1,.38),(.8,.52),(0,.52)],[(.6,.52),(1,1)]], 'S': [[(1,.2),(.8,0),(.2,0),(0,.15),(0,.33),(.2,.48),(.8,.52),(1,.67),(1,.85),(.8,1),(.2,1),(0,.8)]], 'T': [[(0,0),(1,0)],[(.5,0),(.5,1)]],
 'U': [[(0,0),(0,.8),(.2,1),(.8,1),(1,.8),(1,0)]], 'V': [[(0,0),(.5,1),(1,0)]], 'W': [[(0,0),(.22,1),(.5,.4),(.78,1),(1,0)]], 'X': [[(0,0),(1,1)],[(1,0),(0,1)]], 'Y': [[(0,0),(.5,.5),(1,0)],[(.5,.5),(.5,1)]], 'Z': [[(0,0),(1,0),(0,1),(1,1)]],
 '1': [[(.5,0),(.5,1)]], '2': [[(0,.2),(.2,0),(.8,0),(1,.2),(1,.38),(0,1),(1,1)]], '3': [[(0,.18),(.2,0),(.8,0),(1,.15),(1,.33),(.8,.47),(.4,.47)],[(.8,.47),(1,.62),(1,.85),(.8,1),(.2,1),(0,.82)]], '4': [[(.75,1),(.75,0),(0,.7),(1,.7)]], '5': [[(1,0),(.1,0),(0,.45),(.8,.42),(1,.58),(1,.85),(.8,1),(.2,1),(0,.82)]],
 '6': [[(.95,.12),(.8,0),(.2,0),(0,.2),(0,.8),(.2,1),(.8,1),(1,.85),(1,.6),(.8,.45),(0,.5)]], '7': [[(0,0),(1,0),(.35,1)]], '8': [[(.2,0),(.8,0),(.97,.15),(.97,.32),(.8,.47),(.2,.47),(.03,.32),(.03,.15),(.2,0)],[(.2,.47),(0,.62),(0,.85),(.2,1),(.8,1),(1,.85),(1,.62),(.8,.47)]], '9': [[(.05,.88),(.2,1),(.8,1),(1,.8),(1,.2),(.8,0),(.2,0),(0,.15),(0,.4),(.2,.55),(1,.5)]], '0': [[(.2,0),(.8,0),(1,.2),(1,.8),(.8,1),(.2,1),(0,.8),(0,.2),(.2,0)]]}
def mark():
    a = R.choice(['QA', 'QE', 'QK', 'ZL', 'ZR', 'QT', 'ZB', 'QX', 'ZH', 'QM']); y = R.choice(['14','15','16','17','18','19','20','21','22','23','24','25','64','65','66','67','68','69','70','71','72','73','74','75','26','76']); return a + y, ''.join(R.choice('ABCDEFGHJKLMNOPRSTUVWXY') for _ in range(3))
im = Image.new('RGB', (W * 2, H * 2)); S = 2
for i in range(64):
    l, r = mark()
    for half, bg in ((0, (233, 234, 230)), (1, (238, 190, 26))):
        w, h = cw * S, ch * S; t = Image.new('RGB', (w, h), bg); d = ImageDraw.Draw(t); u = w / 520; bar = R.random() < .55 and not half or R.random() < .5
        d.rectangle([1, 1, w - 2, h - 2], outline=(70, 70, 66), width=1); th = 60
        ev = i % 9 == 0; 
        if ev: d.rectangle([2, 2, 40 * u, h - 3], fill=(40, 140, 70))
        x = 62 if ev else 42; sy = h / 111
        for c in l + ' ' + r:
            if c == ' ': x += 33; continue
            cwid = 14 if c == '1' else 50; ox = x + (7 if c != '1' else -18)
            for p in A[c]:
                q = [((ox + (X * 36)) * u, (16 + 7 + Y * 65) * sy) for X, Y in p]; d.line(q, fill=(16, 16, 18), width=int(14 * u), joint='curve')
                for a, b in (q[0], q[-1]): e = 6.6 * u; d.rectangle([a - e, b - e, a + e, b + e], fill=(16, 16, 18))
            x += cwid + 11
        im.paste(t, ((i % 4) * cw * 2, (i // 4 + 16 * half) * ch * 2))

def cell(i, bg, lines, stripe=None):
    from PIL import ImageFont
    F = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'game/play/fonts'); c = Image.new('RGB', (1024, 512), bg); d = ImageDraw.Draw(c)
    if stripe: d.polygon([(0, 430), (1024, 330), (1024, 390), (0, 490)], fill=stripe)
    def font(px, w):
        import glob
        for f in ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'] + glob.glob('/usr/share/fonts/**/*old*.ttf', recursive=True):
            if os.path.exists(f): return ImageFont.truetype(f, px)
        return ImageFont.load_default(px)
    for t, px, y, col in lines:
        f = font(px, 700)
        while d.textlength(t, font=f) > 960: px -= 4; f = font(px, 700)
        d.text((512, y), t, font=f, fill=col, anchor='mm')
    big.paste(c, ((i % 2) * 1024, 2048 + (i // 2) * 512))
big = Image.new('RGB', (2048, 3072), (228, 229, 228)); big.paste(im, (0, 0)); im = big; H = 1536
cell(0, (228, 229, 228), [('tidemark', 210, 150, (16, 74, 92)), ('parcels, more or less on time', 58, 285, (16, 74, 92))], (226, 122, 40))
cell(1, (228, 229, 228), [('BALDRY & DAUGHTERS', 100, 130, (120, 24, 30)), ('Removals and Storage', 66, 240, (40, 40, 44)), ('Estd. in the wet summer of 1987', 40, 330, (90, 90, 92))])
cell(2, (238, 238, 234), [('PLUMB LEVEL', 130, 140, (22, 52, 104)), ('Building Services', 80, 270, (22, 52, 104)), ('Extensions  Lofts  Excuses', 54, 380, (90, 92, 96))])
cell(3, (20, 150, 140), [('nosebag', 230, 200, (250, 250, 246)), ('hot food, lukewarm by bridge', 56, 380, (250, 250, 246))])
im = im.resize((W, H), Image.LANCZOS); o = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'game/assets/cars/plates.webp'); os.makedirs(os.path.dirname(o), exist_ok=True); im.save(o, quality=88, method=6); print(o, os.path.getsize(o))

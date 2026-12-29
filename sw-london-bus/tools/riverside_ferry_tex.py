"""Sign and foliage sheet for the Ferry Road module: 1024 px, invented pub and shop names set in open fonts, leaves cut from the nature module's CC0 cards.
usage: python3 tools/riverside_ferry_tex.py <font cache dir>      (fonts from github.com/google/fonts, OFL)   writes game/assets/riverside_ferry/sheet.webp"""
import os, sys, subprocess, random, math
from PIL import Image, ImageDraw, ImageFont, ImageFilter
FD = sys.argv[1]; R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
FONTS = dict(cinzel='cinzel/Cinzel%5Bwght%5D.ttf', josefin='josefinsans/JosefinSans%5Bwght%5D.ttf', pacifico='pacifico/Pacifico-Regular.ttf')
def font(k, s, w=700):
    p = os.path.join(FD, k + '.ttf')
    if not os.path.exists(p): subprocess.run(['curl', '-sSfg', '-o', p, 'https://raw.githubusercontent.com/google/fonts/main/ofl/' + FONTS[k]], check=True)
    f = ImageFont.truetype(p, s)
    try: f.set_variation_by_axes([w])
    except Exception: pass
    return f
S = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0)); rnd = random.Random(5); Q = 3
def tile(w, h, bg=(0, 0, 0, 0)): im = Image.new('RGBA', (w * Q, h * Q), bg); return im, ImageDraw.Draw(im)
def put(im, x, y, w, h): S.paste(im.resize((w, h), Image.LANCZOS), (x, y))
def text(d, cx, cy, t, f, fill, track=0):
    if not track: d.text((cx, cy), t, font=f, fill=fill, anchor='mm'); return
    w = sum(d.textlength(c, font=f) + track for c in t) - track; x = cx - w / 2
    for c in t: d.text((x, cy), c, font=f, fill=fill, anchor='lm'); x += d.textlength(c, font=f) + track
GOLD = (226, 190, 112, 255); BLK = (22, 22, 24, 255); CR = (240, 230, 204, 255)
def leafpad(im):       # spread colour under the transparent parts so the mip levels do not go dark
    im = im.convert('RGBA'); a = im.getchannel('A'); solid = im.copy(); 
    for r in (2, 4, 8, 16, 32): b = im.filter(ImageFilter.GaussianBlur(r)); m = b.getchannel('A').point(lambda v: 255 if v > 3 else 0); base = Image.new('RGBA', im.size, (0, 0, 0, 0)); un = Image.merge('RGBA', [Image.eval(c, lambda v: v) for c in b.split()[:3]] + [m]); solid = Image.composite(solid, un, solid.getchannel('A').point(lambda v: 255 if v > 0 else 0)) if r > 2 else solid
    solid.putalpha(a); return solid
# --- arched board of the pub in Ferry Road, 0,0 384x256
W, H = 384 * Q, 256 * Q; im, d = tile(384, 256); sh = [(4, H - 4), (4, 86 * Q), (40 * Q, 86 * Q)]
for k in range(25): t = math.pi * (1 - k / 24); sh.append((W / 2 + math.cos(t) * 132 * Q, 80 * Q - math.sin(t) * 74 * Q))
sh += [(W - 40 * Q, 86 * Q), (W - 4, 86 * Q), (W - 4, H - 4)]; d.polygon(sh, fill=BLK); c = (W / 2, H * .56)
d.line([(c[0] + (x - c[0]) * .955, c[1] + (y - c[1]) * .93) for x, y in sh + [sh[0]]], fill=GOLD, width=2 * Q)
text(d, W / 2, 48 * Q, 'THE', font('cinzel', 34 * Q), CR); text(d, W / 2, 118 * Q, 'IDLE', font('cinzel', 66 * Q), CR, 6 * Q); text(d, W / 2, 192 * Q, 'OARSMAN', font('cinzel', 60 * Q), CR, 3 * Q); put(im, 0, 0, 384, 256)
# --- hanging picture, 384,0 192x256
im, d = tile(192, 256, BLK); w, h = 192 * Q, 256 * Q; d.rectangle((8 * Q, 8 * Q, w - 8 * Q, h - 8 * Q), outline=GOLD, width=2 * Q); y0, y1 = 16 * Q, 190 * Q
for y in range(y0, y1): t = (y - y0) / (y1 - y0); c = (int(70 + 160 * t), int(112 + 90 * t), int(150 + 10 * t)) if t < .55 else (int(60 - 30 * t), int(92 - 30 * t), int(104 - 20 * t)); d.line((16 * Q, y, w - 16 * Q, y), fill=c + (255,))
d.ellipse((120 * Q, 60 * Q, 146 * Q, 86 * Q), fill=(250, 226, 170, 255)); hy = int(y0 + (y1 - y0) * .55)
for x in range(16 * Q, w - 16 * Q, Q): q = 8 + 7 * math.sin(x / 40 / Q * 3) + 4 * math.sin(x / 11 / Q); d.line((x, hy - q * Q, x, hy), fill=(38, 60, 48, 255), width=Q)
d.polygon([(34 * Q, 146 * Q), (158 * Q, 146 * Q), (136 * Q, 160 * Q), (52 * Q, 160 * Q)], fill=(150, 44, 34, 255)); d.line((60 * Q, 146 * Q, 24 * Q, 172 * Q), fill=(222, 196, 140, 255), width=3 * Q); d.line((124 * Q, 146 * Q, 168 * Q, 172 * Q), fill=(222, 196, 140, 255), width=3 * Q)
d.ellipse((80 * Q, 104 * Q, 96 * Q, 120 * Q), fill=(228, 190, 160, 255)); d.pieslice((74 * Q, 98 * Q, 102 * Q, 116 * Q), 180, 360, fill=(236, 214, 150, 255)); d.polygon([(74 * Q, 148 * Q), (80 * Q, 119 * Q), (97 * Q, 119 * Q), (118 * Q, 146 * Q)], fill=(238, 234, 222, 255))
for i in range(26): x, y = rnd.uniform(20, 160) * Q, rnd.uniform(160, 188) * Q; d.line((x, y, x + rnd.uniform(8, 20) * Q, y), fill=(150, 176, 176, 255), width=Q)
text(d, w / 2, 210 * Q, 'THE IDLE', font('cinzel', 20 * Q), CR); text(d, w / 2, 232 * Q, 'OARSMAN', font('cinzel', 22 * Q), CR); put(im, 384, 0, 192, 256)
# --- hanging sign of the pub in Broom Road, 576,0 128x192; chalk board 704,0; notice 832,0; menu 928,0
im, d = tile(128, 192, (28, 42, 40, 255)); w, h = 128 * Q, 192 * Q; d.rectangle((6 * Q, 6 * Q, w - 6 * Q, h - 6 * Q), outline=GOLD, width=2 * Q)
d.ellipse((22 * Q, 62 * Q, 96 * Q, 100 * Q), fill=(196, 206, 200, 255)); d.polygon([(90 * Q, 81 * Q), (114 * Q, 62 * Q), (108 * Q, 82 * Q), (114 * Q, 100 * Q)], fill=(170, 182, 176, 255)); d.polygon([(46 * Q, 64 * Q), (66 * Q, 46 * Q), (74 * Q, 65 * Q)], fill=(150, 162, 156, 255)); d.ellipse((32 * Q, 74 * Q, 39 * Q, 81 * Q), fill=BLK); d.arc((40 * Q, 64 * Q, 58 * Q, 98 * Q), -70, 70, fill=(110, 124, 120, 255), width=2 * Q)
text(d, w / 2, 26 * Q, 'THE', font('cinzel', 15 * Q), CR); text(d, w / 2, 126 * Q, 'PATIENT', font('cinzel', 23 * Q), CR); text(d, w / 2, 156 * Q, 'PIKE', font('cinzel', 34 * Q), CR); put(im, 576, 0, 128, 192)
im, d = tile(128, 192, (92, 66, 42, 255)); d.rectangle((9 * Q, 9 * Q, 119 * Q, 183 * Q), fill=(30, 33, 32, 255)); f = font('pacifico', 19 * Q, 400)
for i, t in enumerate(['Sunday', 'roasts', 'log fire', 'dogs &', 'rowers', 'welcome']): d.text((64 * Q, (34 + i * 25) * Q), t, font=f, fill=[(244, 240, 230, 255), (250, 214, 130, 255), (240, 170, 150, 255)][i % 3], anchor='mm')
put(im, 704, 0, 128, 192); im, d = tile(96, 128, (246, 242, 230, 255)); d.rectangle((3 * Q, 3 * Q, 93 * Q, 125 * Q), outline=(120, 40, 34, 255), width=2 * Q); text(d, 48 * Q, 22 * Q, 'MENU', font('cinzel', 18 * Q), (120, 40, 34, 255))
for i in range(11): d.line((16 * Q, (40 + i * 7) * Q, (60 + rnd.uniform(0, 20)) * Q, (40 + i * 7) * Q), fill=(90, 88, 84, 255), width=2 * Q)
put(im, 832, 0, 96, 128); im, d = tile(96, 128, (24, 24, 26, 255)); d.rectangle((5 * Q, 5 * Q, 91 * Q, 123 * Q), outline=GOLD, width=Q); g = font('cinzel', 14 * Q)
for i, t in enumerate(['OPEN', 'ALL DAY', '', 'FOOD', 'RIVER', 'VIEWS*']): text(d, 48 * Q, (20 + i * 18) * Q, t, g, CR)
put(im, 928, 0, 96, 128)
# --- shop board 576,192 448x64; long pub board 0,256 640x64; caravan badge 640,256 160x64; direction plates 800,256 224x64
im, d = tile(448, 64, (236, 233, 222, 255)); text(d, 224 * Q, 33 * Q, 'KNOT TODAY CHANDLERY', font('josefin', 28 * Q), (38, 66, 92, 255), 1 * Q); put(im, 576, 192, 448, 64)
im, d = tile(640, 64); d.polygon([(10 * Q, 0), (630 * Q, 0), (630 * Q, 12 * Q), (640 * Q, 12 * Q), (640 * Q, 52 * Q), (630 * Q, 52 * Q), (630 * Q, 64 * Q), (10 * Q, 64 * Q), (10 * Q, 52 * Q), (0, 52 * Q), (0, 12 * Q), (10 * Q, 12 * Q)], fill=(28, 28, 30, 255)); text(d, 320 * Q, 34 * Q, 'THE PATIENT PIKE', font('josefin', 50 * Q), (246, 242, 230, 255), 6 * Q); put(im, 0, 256, 640, 64)
im, d = tile(160, 64); d.ellipse((2 * Q, 2 * Q, 158 * Q, 62 * Q), fill=(52, 150, 168, 255), outline=(240, 240, 236, 255), width=3 * Q); text(d, 80 * Q, 30 * Q, 'Tin Kettle', font('pacifico', 25 * Q, 400), (250, 248, 240, 255)); put(im, 640, 256, 160, 64)
im, d = tile(224, 64, (250, 250, 246, 255)); d.rectangle((2 * Q, 2 * Q, 222 * Q, 62 * Q), outline=(20, 20, 20, 255), width=2 * Q); text(d, 112 * Q, 33 * Q, 'FERRY ROAD', font('josefin', 27 * Q), (20, 20, 20, 255), 2 * Q); put(im, 800, 256, 224, 64)
# --- gable lettering 0,320 640x64: brick-side board in black and gold
im, d = tile(640, 64, (30, 30, 32, 255)); text(d, 320 * Q, 33 * Q, 'THE IDLE OARSMAN', font('cinzel', 44 * Q), GOLD, 3 * Q); put(im, 0, 320, 640, 64)
# the boathouse's bargeboard, from the photographs: round arches between pendants, a pierced drop over each pendant, curled cusps. 0,384 512x128, four bays
im, d = tile(512, 128); CM = (226, 222, 192, 255); SH = (168, 164, 126, 255); NO = (0, 0, 0, 0); d.rectangle((0, 0, 512 * Q, 104 * Q), fill=CM)
for k in range(5):
    x = k * 128 - 64; d.ellipse(((x - 47) * Q, 53 * Q, (x + 47) * Q, 183 * Q), fill=SH); d.ellipse(((x - 45) * Q, 57 * Q, (x + 45) * Q, 187 * Q), fill=NO)
for k in range(5):
    x = k * 128; d.ellipse(((x - 19) * Q, 82 * Q, (x + 19) * Q, 122 * Q), fill=CM)
    for s in (1, -1): d.ellipse(((x + s * 25 - 9) * Q, 88 * Q, (x + s * 25 + 9) * Q, 106 * Q), fill=CM)
    for g, c in ((3, SH), (0, NO)): d.polygon([(x * Q, (72 + g) * Q), ((x - 21 - g) * Q, (36 - g) * Q), (x * Q, (30 - g) * Q), ((x + 21 + g) * Q, (36 - g) * Q)], fill=c); d.ellipse(((x - 6 - g) * Q, (62 - g) * Q, (x + 6 + g) * Q, (74 + g) * Q), fill=c)
d.rectangle((0, 0, 512 * Q, 9 * Q), fill=(238, 235, 212, 255)); d.rectangle((0, 9 * Q, 512 * Q, 12 * Q), fill=SH); S.paste(leafpad(im.resize((512, 128), Image.LANCZOS)), (0, 384))
# paint flaked off weatherboards: ragged dark dashes along the grain, 512,384 512x128 = three boards
im, d = tile(512, 128); wr = random.Random(12)
for i in range(330):
    row = wr.choice([0, 1, 1, 2, 2, 2]); x = wr.gauss(256, 105); w = wr.uniform(8, 46); y = row * 42.67 + 40 - abs(wr.gauss(0, 11)); h = wr.uniform(1.2, 4.6); c = wr.choice([(62, 58, 52), (84, 80, 72), (112, 106, 94), (48, 46, 42)])
    if 4 < x - w / 2 and x + w / 2 < 508: d.polygon([((x - w / 2) * Q, y * Q), ((x - w * .2) * Q, (y - h * wr.random()) * Q), ((x + w * .3) * Q, (y - h * .5) * Q), ((x + w / 2) * Q, (y + h * .2) * Q), ((x + w * .1) * Q, (y + h) * Q), ((x - w * .3) * Q, (y + h * .6) * Q)], fill=c + (255,))
S.paste(leafpad(im.resize((512, 128), Image.LANCZOS)), (512, 384))
# --- leaves
G = Image.open(os.path.join(R, 'game/assets/nature/garden.webp')).convert('RGB'); K = Image.open(os.path.join(R, 'game/assets/nature/cards.webp')).convert('RGBA')
def bright(im, k): r = im.convert('RGBA'); q = r.split(); return Image.merge('RGBA', [c.point(lambda v, k=k: min(255, int(v * k))) for c in q[:3]] + [q[3]])
S.paste(bright(G.crop((0, 384, 192, 576)).resize((256, 256), Image.LANCZOS), 1.35), (0, 512)); S.paste(bright(G.crop((0, 576, 192, 768)).resize((256, 256), Image.LANCZOS), 1.1), (256, 512))
card = lambda c, r: K.crop((c * 320, r * 320, c * 320 + 320, r * 320 + 320)).resize((256, 256), Image.LANCZOS)
S.paste(leafpad(bright(card(2, 2), 1.35)), (512, 512))
# flower ball: laurel leaves with petunia heads, reds, pinks and a few white
im = bright(card(3, 2), 1.3).resize((256 * 2, 256 * 2)); d = ImageDraw.Draw(im); im.alpha_composite(bright(card(3, 2), 1.1).resize((512, 512)).transpose(Image.FLIP_TOP_BOTTOM)); im.alpha_composite(bright(card(1, 2), 1.2).resize((400, 400)), (56, 40))
for i in range(170):
    a, q = rnd.uniform(0, 6.28), 215 * math.sqrt(rnd.random()); x, y = 256 + q * math.cos(a), 250 + q * math.sin(a) * .95; s = rnd.uniform(9, 17); c = rnd.choice([(196, 30, 70), (214, 46, 110), (170, 18, 52), (232, 120, 160), (244, 232, 236), (150, 30, 110)]); k = rnd.uniform(.75, 1.05)
    for p in range(5): t = a + p * 1.2566; d.ellipse((x + math.cos(t) * s * .55 - s * .55, y + math.sin(t) * s * .55 - s * .55, x + math.cos(t) * s * .55 + s * .55, y + math.sin(t) * s * .55 + s * .55), fill=tuple(int(v * k) for v in c) + (255,))
    d.ellipse((x - s * .2, y - s * .2, x + s * .2, y + s * .2), fill=(96, 20, 50, 255))
S.paste(leafpad(im.resize((256, 256), Image.LANCZOS)), (768, 512))
for i, (c, r, k) in enumerate([(1, 2, 1.25), (3, 3, 1.4), (2, 3, 1.2), (1, 3, 1.1)]): S.paste(leafpad(bright(card(c, r), k)), (i * 256, 768))
S.save(os.path.join(R, 'game/assets/riverside_ferry/sheet.webp'), quality=84, method=6, exact=True); print(os.path.getsize(os.path.join(R, 'game/assets/riverside_ferry/sheet.webp')))
b = Image.new('RGBA', S.size, (110, 110, 110, 255)); b.alpha_composite(S); b.convert('RGB').save(os.path.join(FD, 'sheet.jpg'))

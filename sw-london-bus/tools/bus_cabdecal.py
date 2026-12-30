"""Cab graphics atlas: button legends, running card, notes, marks. layout() -> {name: (x, y, w, h)} in pixels."""
from PIL import Image, ImageDraw, ImageFont
import numpy as np, math, os
from bus_decal import F, disp, serif, fit, waves
W, H, S = 1024, 944, 2
WH, AM, GN, RD, BK = (236, 238, 236), (255, 176, 40), (90, 230, 140), (255, 90, 70), (18, 18, 18)
def ic(f): return f
def I_lights(d, n, c): d.arc((n*.42, n*.2, n*.9, n*.8), 90, 270, fill=c, width=n//14); d.line([(n*.66, n*.2), (n*.66, n*.8)], fill=c, width=n//14); [d.line([(n*.08, n*(.26+.16*i)), (n*.36, n*(.22+.16*i))], fill=c, width=n//14) for i in range(4)]
def I_wiper(d, n, c): d.arc((n*.08, n*.2, n*.92, n*1.1), 205, 335, fill=c, width=n//14); d.line([(n*.5, n*.86), (n*.28, n*.36)], fill=c, width=n//11); d.line([(n*.16, n*.56), (n*.84, n*.56)], fill=c, width=n//22)
def I_haz(d, n, c): d.polygon([(n*.5, n*.14), (n*.9, n*.82), (n*.1, n*.82)], outline=c, width=n//13); d.polygon([(n*.5, n*.38), (n*.7, n*.72), (n*.3, n*.72)], outline=c, width=n//16)
def I_kneel(d, n, c): d.rounded_rectangle((n*.14, n*.18, n*.86, n*.52), n*.06, outline=c, width=n//14); d.line([(n*.5, n*.58), (n*.5, n*.86)], fill=c, width=n//14); d.polygon([(n*.5, n*.94), (n*.34, n*.74), (n*.66, n*.74)], fill=c)
def I_ramp(d, n, c): d.line([(n*.1, n*.8), (n*.5, n*.8), (n*.9, n*.55)], fill=c, width=n//13); d.ellipse((n*.36, n*.08, n*.5, n*.22), fill=c); d.arc((n*.22, n*.34, n*.6, n*.72), 40, 270, fill=c, width=n//14)
def I_fan(d, n, c): [d.pieslice((n*.12, n*.12, n*.88, n*.88), a, a+42, fill=c) for a in (0, 90, 180, 270)]; d.ellipse((n*.42, n*.42, n*.58, n*.58), fill=c)
def I_door(d, n, c): d.rectangle((n*.16, n*.14, n*.84, n*.86), outline=c, width=n//14); d.line([(n*.5, n*.14), (n*.5, n*.86)], fill=c, width=n//14); d.polygon([(n*.24, n*.5), (n*.4, n*.36), (n*.4, n*.64)], fill=c); d.polygon([(n*.76, n*.5), (n*.6, n*.36), (n*.6, n*.64)], fill=c)
def I_lamp(d, n, c): d.ellipse((n*.28, n*.12, n*.72, n*.56), outline=c, width=n//14); d.rectangle((n*.4, n*.56, n*.6, n*.76), fill=c); [d.line([(n*(.5+.34*math.cos(a)), n*(.34+.34*math.sin(a))), (n*(.5+.44*math.cos(a)), n*(.34+.44*math.sin(a)))], fill=c, width=n//18) for a in (-.3, -1.1, -2.04, -2.84)]
def I_mirror(d, n, c): d.rounded_rectangle((n*.28, n*.1, n*.72, n*.72), n*.1, outline=c, width=n//14); [d.arc((n*(.2+.2*i), n*.74, n*(.36+.2*i), n*.96), 90, 270, fill=c, width=n//20) for i in range(3)]
def I_horn(d, n, c): d.polygon([(n*.2, n*.42), (n*.42, n*.42), (n*.78, n*.18), (n*.78, n*.82), (n*.42, n*.58), (n*.2, n*.58)], outline=c, width=n//14)
def I_radio(d, n, c): d.rounded_rectangle((n*.34, n*.3, n*.66, n*.9), n*.06, outline=c, width=n//14); d.line([(n*.42, n*.3), (n*.42, n*.08)], fill=c, width=n//14); [d.line([(n*.42, n*(.42+.08*i)), (n*.58, n*(.42+.08*i))], fill=c, width=n//24) for i in range(3)]
def I_fog(d, n, c): d.arc((n*.1, n*.2, n*.58, n*.8), -90, 90, fill=c, width=n//14); [d.line([(n*.62, n*(.3+.14*i)), (n*.92, n*(.3+.14*i))], fill=c, width=n//16) for i in range(4)]
ICONS = dict(lights=(I_lights, GN), fog=(I_fog, AM), wiper=(I_wiper, WH), haz=(I_haz, RD), kneel=(I_kneel, WH), ramp=(I_ramp, WH), fan=(I_fan, WH), door=(I_door, WH), lamp=(I_lamp, WH), mirror=(I_mirror, WH), horn=(I_horn, WH), radio=(I_radio, WH))
def lab(t, c=WH, bg=None, w='Bold'):
    def f(d, W_, H_):
        if bg: d.rounded_rectangle((0, 0, W_-1, H_-1), H_*.12, fill=bg)
        L = t.split('\n'); [fit(d, (W_*.05, H_*(i+.04)/len(L), W_*.95, H_*(i+.92)/len(L)), l, lambda s: F(w, s), c) for i, l in enumerate(L)]
    return f
def card(d, w, h):
    d.rectangle((0, 0, w, h), fill=(238, 234, 220)); ink = (30, 32, 44); d.rectangle((0, 0, w, h*.085), fill=(140, 14, 22)); fit(d, (w*.04, h*.01, w*.7, h*.08), 'RIVERSIDE BUSES  running card', lambda s: F('Bold', s), (239, 229, 201), 'lm'); fit(d, (w*.04, h*.10, w*.96, h*.17), 'Duty 114   R68   Garage 07:12', lambda s: F('Bold', s), ink, 'lm')
    R = [('Teddington Lock', '14:55'), ('Ferry Road', '14:56'), ('The Causeway', '14:58'), ('Broad Street', '15:01'), ('Stanley Road', '15:04'), ('Strawberry Hill', '15:07'), ('Heath Road', '15:11'), ('King Street', '15:14'), ('York Street', '15:17')]
    for i, (a, b) in enumerate(R):
        y = h*(.20+.062*i); d.line([(w*.04, y+h*.058), (w*.96, y+h*.058)], fill=(176, 172, 158), width=2); fit(d, (w*.05, y, w*.70, y+h*.055), a, lambda s: F('Medium', s), ink, 'lm'); fit(d, (w*.74, y, w*.95, y+h*.055), b, lambda s: F('SemiBold', s), ink, 'rm')
    fit(d, (w*.05, h*.79, w*.95, h*.86), 'NB: geese on Riverside.', lambda s: serif(s, True, True), (30, 60, 160), 'lm'); fit(d, (w*.05, h*.86, w*.95, h*.93), 'They will not move. You will.', lambda s: serif(s, True, True), (30, 60, 160), 'lm'); d.ellipse((w*.55, h*.55, w*.98, h*.86), outline=(150, 104, 58), width=5)
def note(d, w, h): d.rectangle((0, 0, w, h), fill=(250, 226, 92)); [fit(d, (w*.07, h*(.08+.21*i), w*.93, h*(.27+.21*i)), t, lambda s: serif(s, True, True), (34, 40, 90), 'lm') for i, t in enumerate(('Dave, the mug', 'is NOT a bin.', 'Nor is it yours.', '    Pat'))]
def ring(d, w, h): d.ellipse((w*.06, h*.06, w*.94, h*.94), outline=(74, 50, 30, 120), width=w//30); d.arc((w*.1, h*.04, w*.97, h*.92), 20, 210, fill=(74, 50, 30, 70), width=w//18)
def scr(seed, n, a):
    def f(d, w, h):
        r = np.random.default_rng(seed)
        for i in range(n): x, y = r.random(2) * (w, h); t = r.normal(.2, .35); l = r.exponential(w*.12)+4; d.line([(x, y), (x+math.cos(t)*l, y+math.sin(t)*l)], fill=(190, 188, 180, int(r.integers(20, a))), width=int(r.choice([1, 1, 2, 3])))
    return f
def dust(d, w, h):
    r = np.random.default_rng(3)
    for i in range(900): x, y = r.random(2) * (w, h); s = r.exponential(1.6)+.5; e = min(x, w-x)/w*min(y, h-y)/h*8; d.ellipse((x-s, y-s, x+s, y+s), fill=(180, 170, 150, int(min(1, e)*r.integers(20, 110))))
def ticket(d, w, h): d.rectangle((0, 0, w, h), fill=(244, 243, 238)); [d.rectangle((w*.1, h*(.1+.09*i), w*(.1+q*.8), h*(.13+.09*i)), fill=(60, 60, 66)) for i, q in enumerate((.9, .5, .7, .6, .85, .4, .9, .3))]
def reader(d, w, h): d.rounded_rectangle((0, 0, w-1, h-1), h*.1, fill=(238, 196, 30)); [d.arc((w*(.30-.07*i), h*(.24-.09*i)+h*.1, w*(.60+.07*i), h*(.64+.09*i)), -48, 48, fill=(20, 20, 20), width=w//22) for i in range(4)]; fit(d, (w*.08, h*.80, w*.92, h*.95), 'TOUCH HERE', lambda s: F('Bold', s), (20, 20, 20))
def keys(d, w, h):
    for j in range(4):
        for i in range(3): t = '123456789C0E'[j*3+i]; b = (i*w/3+w*.03, j*h/4+h*.02, (i+1)*w/3-w*.03, (j+1)*h/4-h*.02); d.rounded_rectangle(b, w*.03, fill={'C': (190, 50, 40), 'E': (40, 140, 80)}.get(t, (70, 74, 78))); fit(d, (b[0], b[1]+h*.03, b[2], b[3]-h*.03), t, lambda s: F('Bold', s), WH)
def pic(d, w, h):
    d.rectangle((0, 0, w, h), fill=(246, 244, 238)); d.rectangle((w*.06, h*.05, w*.94, h*.78), fill=(156, 196, 214)); d.polygon([(w*.06, h*.60), (w*.94, h*.54), (w*.94, h*.78), (w*.06, h*.78)], fill=(70, 120, 124)); d.polygon([(w*.18, h*.62), (w*.82, h*.62), (w*.74, h*.70), (w*.26, h*.70)], fill=(196, 74, 46)); d.ellipse((w*.36, h*.36, w*.46, h*.46), fill=(224, 176, 140)); d.rectangle((w*.36, h*.45, w*.47, h*.62), fill=(30, 50, 90)); d.ellipse((w*.56, h*.40, w*.65, h*.49), fill=(120, 76, 50)); d.rectangle((w*.555, h*.48, w*.66, h*.62), fill=(230, 180, 60)); fit(d, (w*.08, h*.80, w*.92, h*.97), 'Ham, August', lambda s: serif(s, True, True), (40, 50, 110))
ITEMS = dict(card=(300, 420, card), note=(170, 150, note), ring=(180, 180, ring), scrA=(330, 150, scr(1, 90, 130)), scrB=(220, 220, scr(2, 60, 110)), dust=(360, 180, dust), reader=(170, 200, reader), keys=(150, 180, keys), ticket=(90, 170, ticket), pic=(180, 200, pic),
    width=(330, 60, lab('WIDTH 3.05 m WITH MIRRORS', BK, (250, 206, 40))), height=(300, 92, lab('HEIGHT 3.20 m\n10 ft 6 in', WH, (178, 30, 26))), hb=(150, 44, lab('PARK BRAKE', WH, (178, 30, 26))), smile=(270, 48, lab('Smile. (Optional.)', (60, 60, 66), (238, 234, 220))), F1=(60, 32, lab('FRONT')), C1=(70, 32, lab('CENTRE')), allo=(60, 32, lab('ALL')), fleet=(180, 44, lab('RD2417', WH, (140, 14, 22))), logo=(230, 44, lambda d, w, h: (waves(d, 0, h*.1, h*1.1, h*.8, (150, 156, 156)), fit(d, (h*1.35, 0, w, h*.95), 'Riverside', lambda s: disp('Bold', s), (150, 156, 156), 'lm'))),
    **{'i_' + k: (72, 72, (lambda f, c: lambda d, w, h: f(d, w, c))(*v)) for k, v in ICONS.items()})
def layout():
    r, x, y, row = {}, 3, 3, 0
    for k, (w, h, f) in sorted(ITEMS.items(), key=lambda i: -i[1][1]):
        if x + w + 3 > W: x, y, row = 3, y + row + 6, 0
        r[k] = (x, y, w, h); x += w + 6; row = max(row, h)
    assert y + row < H, (y, row); return r
def draw(out):
    im = np.zeros((H, W, 4))
    for k, (x, y, w, h) in layout().items():
        t = Image.new('RGBA', (w*S, h*S), (0, 0, 0, 0)); ITEMS[k][2](ImageDraw.Draw(t, 'RGBA'), w*S, h*S); q = np.asarray(t, float)/255; q = q.copy(); q[..., :3] *= q[..., 3:]; im[y:y+h, x:x+w] = q.reshape(h, S, w, S, 4).mean((1, 3))
    al = im[..., 3:]; from scipy.ndimage import uniform_filter as uf; rgb, wg = im[..., :3].copy(), al.copy()
    for s in (3, 7, 15): a = np.dstack([uf(np.dstack([rgb, wg])[..., c], s) for c in range(4)]); m = (wg[..., 0] < .02) & (a[..., 3] > 1e-4); rgb[m] = a[m][:, :3]; wg[m] = a[m][:, 3:]
    Image.fromarray((np.dstack([np.clip(rgb/np.maximum(wg, 1e-4), 0, 1), al])*255).round().astype('u1'), 'RGBA').save(os.path.join(out, 'cabdecal.webp'), quality=88, method=6, exact=True)
if __name__ == '__main__': import sys; draw(sys.argv[1])

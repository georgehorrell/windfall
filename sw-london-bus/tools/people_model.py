"""Builds game/assets/people/people.bin.gz + atlas.webp + normal.webp: every pedestrian, passenger and scripted figure, in three levels of detail, with one skeleton layout, and the motion clips.
Run:  <blender python> tools/people_model.py [--only name,name] [--preview out.png]      Inputs: see people_mh.py (MakeHuman, CC0) and people_anim.py (CMU mocap)."""
import sys, os, json, gzip, struct, time; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bpy
from people_geo import *; import people_tex as T, people_anim as A
from PIL import Image
arg = lambda k, d=None: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../game/assets/people'); ONLY = arg('--only') and arg('--only').split(',')
TILES = {}
def tile(name, f): 
    if name not in TILES: TILES[name] = f()
    return name
S = {k: v + '/textures/' + f for k, (v, f) in dict(yf=('young_caucasian_female', 'young_lightskinned_female_diffuse.png'), yf2=('young_caucasian_female', 'young_lightskinned_female_diffuse2.png'), ym=('young_caucasian_male', 'young_lightskinned_male_diffuse.png'), ym2=('young_caucasian_male', 'young_lightskinned_male_diffuse2.png'),
    mf=('middleage_caucasian_female', 'middleage_lightskinned_female_diffuse.png'), mm=('middleage_caucasian_male', 'middleage_lightskinned_male_diffuse.png'), of=('old_caucasian_female', 'old_lightskinned_female_diffuse.png'), om=('old_caucasian_male', 'old_lightskinned_male_diffuse.png'), ayf=('young_asian_female', 'young_lightskinned_female_diffuse3.png'), aym=('young_asian_male', 'young_lightskinned_male_diffuse3.png'),
    amf=('middleage_asian_female', 'middleage_lightskinned_female_diffuse2.png'), amm=('middleage_asian_male', 'middleage_lightskinned_male_diffuse2.png'), bf=('young_african_female', 'young_darkskinned_female_diffuse.png'), bm=('young_african_male', 'young_darkskinned_male_diffuse.png'), bmm=('middleage_african_male', 'middleage_darkskinned_male_diffuse.png'), bmf=('middleage_african_female', 'middleage_darkskinned_female_diffuse.png'), bof=('old_african_female', 'old_darkskinned_female_diffuse.png')).items()}
SA = (.52, .40, .30); SAF = (.62, .48, .37); PALE = (.93, .90, .92)          # south Asian tones laid over the photographic skins
JEANS = (0, .55, .6, 1.)
def head_parts(b, skin, tone=(1, 1, 1), hair=None, brow='eyebrow001', beard=0., stubble=0., eyes='brown', cut=None, low=.028, flat=None, hands=True, seed=0, hairtris=None):
    t = tile(f'head_{skin}_{tone[0]}_{beard}_{stubble}', lambda: T.skin(S[skin], tone, beard, stubble, seed=seed)); ht = tile(f'hands_{skin}_{tone[0]}', lambda: T.skin_crop(S[skin], T.HANDS, (176, 84), tone)); fl = tile(f'flat_{skin}_{tone[0]}', lambda: T.skin_crop(S[skin], T.FLAT, (64, 84), tone)); J = b.J; P = []
    P.append(body_part(b, T.HEAD, t, SKIN, 1500, name='head')); yn = J[B['neck_01'], 1]
    P.append(body_part(b, T.FLAT, fl, SKIN, 110, lambda c: (c[:, 1] > yn - (flat or .05)) & (np.abs(c[:, 2]) < .13), name='neck'))
    if hands:
        P.append(body_part(b, T.HANDS, ht, SKIN, 640, lambda c: c[:, 1] > J[B['calf_l'], 1] + .08, name='hands')); wr = J[B['hand_l']], J[B['lowerarm_l']]; d = (wr[0] - wr[1]) / np.linalg.norm(wr[0] - wr[1]); L = np.linalg.norm(wr[0] - wr[1]); P.append(body_part(b, T.FLAT, fl, SKIN, 70, lambda c: (c[:, 1] > J[B['calf_l'], 1] + .08) & (((np.stack([c[:, 0], c[:, 1], -np.abs(c[:, 2])], 1)) - wr[1]) @ d > L * .72) & (np.abs(c[:, 2]) > .2), name='wrist'))
    e = tile('eye_' + eyes, lambda: T.Tile(T.core('eyes', 'Low-Poly', eyes, (0, 0, 1, 1), (56, 56))[..., :3])); P.append(asset_part(b, 'eyes', 'Low-Poly', (0, 0, 1, 1), e, SK, 120))
    br = tile(brow, lambda: T.hair(brow, (72, 40)) if False else brow_tile(brow)); P.append(calm(b, asset_part(b, 'eyebrows', brow, (0, 0, 1, 1), br, HAIR, 60, push=.0006))); P.append(lips(b))
    if hair:
        h = tile(hair, lambda: T.hair(hair)); p = asset_part(b, 'hair', hair, (0, 0, 1, 1), h, HAIR, hairtris or 1050); p = whole(p) if hair == 'short04' else p; c = np.array([J[B['head'], 0] + .005, b.eye[1] + .01, 0]); n = p.V - c; n /= np.linalg.norm(n, axis=1, keepdims=True); sg = np.sign((p.N * n).sum(1, keepdims=True)); p.N = p.N * np.where(sg == 0, 1, sg) * .45 + n * .8; p.N /= np.linalg.norm(p.N, axis=1, keepdims=True)
        if cut is not None: q = p.V[p.F].mean(1) - [c[0], b.eye[1], 0]; p = p.keep(q[:, 1] < np.array([cut(t) for t in np.arctan2(q[:, 2], q[:, 0])]) + .006); q = p.V[p.F].mean(1) - [c[0], b.eye[1], 0]; p = p.keep(np.abs(np.arctan2(q[:, 2], q[:, 0])) > 1.05)      # and no fringe under a hat
        else:                                                          # nor one over an eye: what hangs lower is combed up to the brow, never cut through the middle of a lock
            q = p.V - [c[0], b.eye[1], 0]; lo = np.interp(np.abs(q[:, 2]), [0, .048, .078], [.034, .028, -.05]); m = (q[:, 0] > .02) & (q[:, 1] < lo + .012); d = lo + .012 - q[:, 1]; k = smooth(.02, .045, q[:, 0]); y = q[:, 1] + k * np.where(m, d - .012 * (1 - np.exp(-np.maximum(d, 0) / .012)) * .5, 0); p.V = p.V.copy(); p.V[:, 1] = np.where(m, y, q[:, 1]) + b.eye[1]
        ce = np.array([J[B['head'], 0] + .010, b.eye[1] + .015, 0.]); p.V = p.V.copy()      # and no scalp through it
        for i in np.where(p.V[:, 1] > b.eye[1] + .046)[0]:
            d = p.V[i] - ce; r = np.linalg.norm(d); d = d / (r + 1e-9); h = b.skin.ray_cast(Vector(ce + d * .4), Vector(-d))[0]
            if h is not None and r < (R := np.linalg.norm(np.array(h) - ce)) + .005: p.V[i] = ce + d * (R + .005)
        P.append(p)
    return P
def whole(p):
    """only the largest piece: the loose cards of a quiff thin down to black squares on the forehead"""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components as cc
    n = p.F.max() + 1; q = np.concatenate([p.F[:, [0, 1]], p.F[:, [1, 2]]]); l = cc(coo_matrix((np.ones(len(q)), (q[:, 0], q[:, 1])), (n, n)), False)[1][p.F[:, 0]]; return p.keep(l == np.bincount(l).argmax())
def calm(b, p):
    """the brows as drawn dip hard towards the nose, a scowl on every face: most of the slope and some of the height of the arch go"""
    p.V = p.V.copy(); z = np.abs(p.V[:, 2]); y = p.V[:, 1]; a, c = np.polyfit(z, y, 1); m = y.mean(); g = m + (a * .12) * (z - z.mean()); p.V[:, 1] = g + (y - (a * z + c)) * .85 + .0012
    x0 = p.V[:, 0].copy()
    for i, q in enumerate(p.V):                                        # back on to the skin at the new height
        h = b.skin.ray_cast(Vector((q[0] + .05, q[1], q[2])), Vector((-1, 0, 0)))[0]
        if h is not None and abs(h[0] - x0[i]) < .02: p.V[i, 0] = h[0] + .0011
    return p
def lips(b):
    """a dark strip just behind the closed lips: thinned to budget they gape by a hair, and daylight showed through"""
    v = b.v; i = target('mouth/mouth-lowerlip-volume-incr')[0]; j = target('mouth/mouth-upperlip-volume-incr')[0]; y = (v[i, 1].mean() + v[j, 1].mean()) / 2; k = np.concatenate([i, j]); w = np.abs(v[k, 2]).max() * .8; G = []
    for z in np.linspace(-w, w, 5):
        h = b.skin.ray_cast(Vector((v[k, 0].max() + .05, y + .004, z)), Vector((-1, 0, 0)))[0]; x = h[0] if h is not None else v[k, 0].mean(); G.append([[x - .0065, y + .003, z], [x - .0065, y - .003, z]])
    G = np.array(G).transpose(1, 0, 2); return grid_part(G, bw(G.shape[:2], head=1), tile('lips', lambda: T.Tile(np.full((4, 4, 3), [.30, .15, .13]))), SK, 8, closed=False, name='eye')
def brow_tile(n):
    i = T.core('eyebrows', n, '', size=(80, 40)); return T.Tile(np.full(i.shape[:2] + (3,), .5), np.clip((i[..., 3] - .28) * 1.8 + .28, 0, 1))
fix_light = lambda l: (l @ np.array([.21, .72, .07])) > .10                    # shirt, tie and cuffs of the suit
fix_red = lambda l: (l[..., 0] > l[..., 1] * 1.9) | (l.sum(-1) > .75)          # striped shirt under the field jacket
def fixed_split(p, mask):
    c = p.uv.mean(1); h, w = mask.shape; f = mask[np.clip((c[:, 1] * h).astype(int), 0, h - 1), np.clip((c[:, 0] * w).astype(int), 0, w - 1)]; a = p.keep(~f); a.tris = int(p.tris * (~f).mean()) + 1; o = [a]
    if f.sum() > 3: q = p.keep(f); q.slot = SK; q.tris = int(p.tris * f.mean()) + 8; o.append(q)
    return o
def jeans(b, tris=850, push=.0, src='male_casualsuit05'):
    t = tile('jeans', lambda: T.recolour('clothes', 'male_casualsuit05', (270, 208), .3, None, JEANS)[0]); return asset_part(b, 'clothes', src, JEANS if src == 'male_casualsuit05' else (0, .39, .72, 1), t, BOT, tris, push)
def shoes(b, k, tris=360):
    n = {'brown': 'shoes01', 'black': 'shoes01', 'trainer': 'shoes02', 'trainer2': 'shoes05'}[k]; keep = {'brown': .7, 'black': .1, 'trainer': .15}.get(k, .9); t = tile('shoe_' + k, lambda: T.Tile(T.core('clothes', n, 'diffuse', size=(144, 144))[..., :3]) if keep == .9 else T.shoe(n, keep)); return asset_part(b, 'clothes', n, (0, 0, 1, 1), t, SK if keep == .9 else SHOE, tris, mask=lambda c: c[:, 1] < b.J[B['foot_l'], 1] + .045)
def suit(b, tris=2100, jacket=True):
    f = {}; 
    def mk(): t, f['m'] = T.recolour('clothes', 'male_elegantsuit01', (352, 352), .1, fix_light); return t
    t = tile('suit', mk); m = f.get('m'); m = m if m is not None else suit.m; suit.m = m; a = asset('clothes', 'male_elegantsuit01'); V = b.fit(a); y0 = b.J[B['foot_l'], 1]
    P = asset_part(b, 'clothes', 'male_elegantsuit01', (0, 0, 1, 1), t, TOP, tris); low = P.V[P.F].mean(1)[:, 1]; leg = (low < b.J[B['calf_l'], 1] + .02) | ((low < b.J[0, 1] + .02) & (np.abs(P.uv.mean(1)[:, 1] - .72) < .27) & (P.uv.mean(1)[:, 0] < .75)); q = P.keep(leg); q.slot = BOT; q.tris = int(tris * .32); o = [q]; r = P.keep(~leg); r.tris = int(tris * .68)
    return o + (fixed_split(r, m) if jacket else [])
def field(b, tris=2000):
    f = {}
    def mk(): t, f['m'] = T.recolour('clothes', 'male_casualsuit05', (352, 352), .5, lambda l: fix_red(l)); return t
    def mk2(): t = T.Tile(np.zeros((2, 2, 3))); return t
    t = tile('field', mk); field.m = f.get('m', getattr(field, 'm', None)); P = asset_part(b, 'clothes', 'male_casualsuit05', (0, 0, 1, 1), t, TOP, tris); c = P.uv.mean(1); P = P.keep(~((c[:, 0] < .6) & (c[:, 1] > .55))); P.tris = tris; return fixed_split(P, field.m)
def leggings(b, tris=600, name='plain', slot=BOT, push=.004, top=None):
    t = tile(name, lambda: T.small(name)); y1 = (top or b.J[0, 1] + .10); return body_part(b, T.FLAT, t, slot, tris, lambda c: (c[:, 1] < y1) & (c[:, 1] > b.J[B['foot_l'], 1] - .03), name='leggings', push=(push + .006 * smooth(b.J[B['foot_l'], 1] + .16, b.J[B['foot_l'], 1] + .08, b.v[:, 1:2])) * smooth(b.J[B['foot_l'], 1] + .005, b.J[B['foot_l'], 1] + .055, b.v[:, 1:2]) - .001)
def outer(b, kind, **k): return coat(b, tile(kind, lambda: T.cloth(kind)), **k)
def collar(b, c, h=.05, slot=TOP, t='plain', gap=0, r=.018, tris=170, lean=.0):
    """stand collar"""
    t = tile(t, lambda: T.small(t)); y = b.J[B['neck_01'], 1] - .012; ps = b.v[b.torso]; q = ps[np.abs(ps[:, 1] - y - .03) < .015]; cx = (q[:, 0].min() + q[:, 0].max()) / 2; rx, rz = np.ptp(q[:, 0]) / 2 + r, np.ptp(q[:, 2]) / 2 + r; tl = lambda a: -.026 * np.cos(a); th = np.linspace(-np.pi, np.pi, 26, endpoint=False)
    rows = [(0, 1.16, 1.22), (.4, 1.02, 1.02), (1, 1.0, .98), (1.05, .94, .92), (.6, .92, .90)]; P = np.array([[[cx + np.cos(a) * rx * f1, y + h * f0 * (1 - .35 * np.cos(a)) + tl(a), np.sin(a) * rz * f2] for a in th] for f0, f1, f2 in rows]); return solid(P, bw(P.shape[:2], neck_01=.35, spine_03=.65), t, slot, tris, name='collar')
def hood_down(b, c, t='plain', slot=TOP, s=1., tris=300):
    t = tile(t, lambda: T.small(t)); J = b.J; y = J[B['neck_01'], 1] + .018; th = np.linspace(np.radians(62), np.radians(298), 19); P = []; Tc = bvh(c.V, c.F)
    for j in range(9):
        a = 2 * np.pi * j / 8; row = []
        for q in th: e = np.sin((q - th[0]) / (th[-1] - th[0]) * np.pi) ** .7; R = .088 + .020 * s * e; rr = (.012 + .034 * s * e); row.append([J[B['neck_01'], 0] + .012 + np.cos(q) * (R + rr * np.cos(a)), y - .016 - .055 * s * e * (.5 - .5 * np.sin(a)) + rr * 1.15 * np.sin(a), np.sin(q) * (R + rr * np.cos(a)) * 1.03])
        P.append(row)
    P = np.array(P); return grid_part(P, bw(P.shape[:2], spine_03=.8, neck_01=.2), t, slot, tris, closed=False, name='hood')
def skirt(b, y1, y0, t, slot, tris, flare=.12, pleats=0, ease=.012):
    th = np.linspace(-np.pi, np.pi, 48, endpoint=False); tv = b.v[b.torso]; n = 12; P = []; c0 = slice_radius(tv, y1, .02, th)[0]; rp = 0; W = np.zeros((n + 1, 48, NB)); J = b.J
    for i in range(n + 1):
        y = y1 + (y0 - y1) * i / n; r = slice_radius(tv, y, .025, th, ease, c0)[1]; r = np.maximum(r, rp - .004) + (flare * (y1 - y0) / n if i > 2 else 0); rp = r; r = r + pleats * (i / n) * np.sin(th * 24) + .006 * (i / n) * np.sin(th * 5 + 1); P.append(np.stack([c0[0] + np.cos(th) * r, np.full(48, y), np.sin(th) * r], 1)); wt = smooth(-.02, .3, J[B['thigh_l'], 1] - y) * .8; L = smooth(.09, -.09, P[-1][:, 2]); kn = smooth(J[B['calf_l'], 1] + .06, J[B['calf_l'], 1] - .25, y) * .6
        W[i, :, 0] = 1 - wt; W[i, :, B['thigh_l']] = wt * L * (1 - kn); W[i, :, B['thigh_r']] = wt * (1 - L) * (1 - kn); W[i, :, B['calf_l']] = wt * L * kn; W[i, :, B['calf_r']] = wt * (1 - L) * kn
    return solid(np.array(P), W, tile(t, lambda: T.small(t)), slot, tris, name='skirt')
def beanie(b, t='knit', pom=False, slot=ACC): 
    p = [cap(b, tile(t, lambda: T.small(t)), BEAN, .011, top=.006, puff=.006, cuff=.007, slot=slot, uv=(0, 0, 1, 1), tris=460, name='beanie')]
    if pom: top = p[0].V[p[0].V[:, 1].argmax()]; p.append(ball(top + [0, .022, 0], .036, tile('knit', lambda: T.small('knit')), slot, 110, 14, 9, noise=.16, name='pom'))
    return p
BEAN = lambda t: .050 * np.cos(t) + .012 - .030 * np.abs(np.sin(t)) ** 2
CAPL = lambda t: .030 + .012 * np.cos(t)
def flatcap(b, t='plain', slot=ACC):
    def sh(P, c, th): P = P.copy(); q = P - c; fw = np.clip(q[..., 0] / .1, -1, 1.2); P[..., 1] += -.014 * (q[..., 1] > .06) + .0; P[..., 0] += .018 * np.clip(fw, 0, 1) * (q[..., 1] / .1); P[..., 2] *= 1.04; return P
    c = cap(b, tile(t, lambda: T.small(t)), CAPL, .019, puff=.013, top=-.006, slot=slot, shape=sh, name='flatcap'); f = np.linspace(-1.05, 1.05, 13); y = b.eye[1] + .046; x0 = b.J[B['head'], 0] + .01; V = c.V[(np.abs(c.V[:, 1] - y) < .012)]; G = []
    for i, (o, d) in enumerate([(0, .004), (.026, 0), (.047, -.010), (.049, -.014), (.02, -.008), (-.004, -.002)]):
        G.append([[x0 + np.cos(a) * (np.interp(abs(a), [0, 1.05], [np.abs(V[V[:, 0] > x0][:, 0] - x0).max() - .002, .085])) + o * np.cos(a * 1.35), y + d - .006 * abs(a), np.sin(a) * .083 * (1 + o * .8)] for a in f])
    G = np.array(G); return [c, grid_part(G, bw(G.shape[:2], head=1), t, slot, 90, closed=False, name='peak')]
def glasses(b, slot=SK):
    t = tile('props', T.props); o = []; e = b.eye; T_ = b.skin; cell = (3.2 / 4, 2.2 / 4, 3.8 / 4, 2.8 / 4)
    for s in (-1, 1):
        c = np.array([e[0] + .028, e[1] - .002, s * abs(e[2])]); a = np.linspace(0, 2 * np.pi, 15); P = [c + [-.010 * (np.cos(q) * .021 * s) ** 2 * 60, np.sin(q) * .0165, np.cos(q) * .023] for q in a]; o.append(tube(P, .0014, t, slot, 90, bw((15,), head=1), 4, cell, name='rim')); P = [c + [-.002, .006, s * .022], c + [-.02, .006, s * .034], c + [-.075, .004, s * .036], c + [-.105, -.012, s * .034]]; o.append(tube(P, .0016, t, slot, 24, bw((4,), head=1), 4, cell, name='arm'))
    c = np.array([e[0] + .030, e[1] + .003, 0]); z = abs(e[2]) - .022; o.append(tube([c + [0, 0, -z], c + [.003, .002, 0], c + [0, 0, z]], .0013, t, slot, 12, bw((3,), head=1), 4, cell)); return o
F = lambda n, w=1.: (n, w)
def BODY(g, age, m=.5, w=.5, h=.5, race=(0, 0, 1), face=0, p=.6):
    """macro sliders plus a repeatable handful of facial targets"""
    r = np.random.RandomState(face + 7); ex = []; q = np.random.RandomState(face + 70); n = 'expression/units/' + ('african', 'asian', 'caucasian')[int(np.argmax(race))] + '/'; kid = age < .3
    for s in ('left', 'right'): ex += [(n + f'eyebrows-{s}-inner-up', .25 + .2 * q.rand()), (n + f'eyebrows-{s}-extern-up', -.15)]
    ex += [(n + 'mouth-corner-puller', (.10 if kid else .03) + .16 * q.rand()), ('mouth/mouth-angles-up', .35 * q.rand())]
    if kid:                                                            # a child's face: big eyes, round cheeks, short nose, small chin; none of the grown-up noses and jaws below
        c = np.interp(age, [.1, .27], [1, .5])
        for s in 'lr': ex += [(f'eyes/{s}-eye-scale-incr', .55 * c), (f'cheek/{s}-cheek-volume-incr', .45 * c), (f'cheek/{s}-cheek-bones-decr', .5 * c)]
        ex += [('head/head-age-decr', .6 * c), ('head/head-fat-incr', .2 * c), ('nose/nose-scale-vert-decr', .45 * c), ('nose/nose-hump-decr', .5), ('nose/nose-point-up', .35 * c), ('nose/nose-scale-horiz-decr', .2), ('chin/chin-height-decr', .35 * c), ('chin/chin-width-decr', .3), ('mouth/mouth-scale-horiz-decr', .25)]
        return Body(gender=g, age=age, muscle=m, weight=w, height=h, prop=p, race=race, extra=[(a, k) for a, k in ex if os.path.exists(f'{MH}/targets/{a}.target') or print('no target', a)])
    for t, a in (('head/head-oval', .6), ('head/head-round', .5), ('head/head-square', .45), ('head/head-rectangular', .4), ('nose/nose-hump-incr', .7), ('nose/nose-scale-horiz-incr', .5), ('nose/nose-scale-vert-incr', .5), ('nose/nose-point-up', .5), ('nose/nose-point-down', .5), ('chin/chin-width-incr', .5), ('chin/chin-prominent-incr', .4), ('chin/chin-height-incr', .4), ('mouth/mouth-scale-horiz-incr', .5), ('mouth/mouth-scale-horiz-decr', .5), ('mouth/mouth-lowerlip-volume-incr', .5), ('ears/l-ear-scale-incr', 0), ('forehead/forehead-scale-vert-incr', .4), ('neck/neck-scale-vert-incr', .3)):
        x = r.rand(); 
        if x > .45 and a and os.path.exists(f'{MH}/targets/{t}.target'): ex.append((t, a * r.rand()))
    return Body(gender=g, age=age, muscle=m, weight=w, height=h, prop=p, race=race, extra=ex)

V_ = {}
def variant(name, **meta):
    def d(f): V_[name] = (f, meta); return f
    return d
tile('knit', lambda: T.small('knit')); tile('bag', lambda: T.small('bag')); M = dict; WHITE = (0, 0, 1)
@variant('puffer_m', sex='m', pal='puffer', bot='denim')
def _(): b = BODY(1, .56, .55, .55, .55, WHITE, 1); c = outer(b, 'puffer', ease=.034, sleeve=.027, quilt=.012, seed=2, hem=.10, flare=0); return b, head_parts(b, 'ym', hair='short02', stubble=.7, eyes='blue', brow='eyebrow003', seed=1) + [c, collar(b, c, .062, t='ribbed', r=.022), jeans(b), shoes(b, 'trainer')]
@variant('suit_m', sex='m', pal='coat', bot='suit', smart=1)
def _(): b = BODY(1, .70, .5, .6, .6, WHITE, 2); c = outer(b, 'overcoat', hem=.40, ease=.026, sleeve=.018, seed=3, flare=.06); return b, head_parts(b, 'mm', hair='short02', eyes='grey', brow='eyebrow005', beard=.12, seed=2) + [c, collar(b, c, .04, r=.02)] + suit(b, 2100, False) + [shoes(b, 'black')] + scarf(b, c, tail=.30, tris=420)
@variant('hoodie_m', sex='m', pal='hoodie', bot='denim', young=1)
def _(): b = BODY(1, .46, .6, .42, .62, (1, 0, 0), 3); c = outer(b, 'hoodie', ease=.022, sleeve=.018, seed=4, hem=.05, flare=0); return b, head_parts(b, 'bm', hair='afro01', brow='eyebrow010', seed=3) + [c, hood_down(b, c), jeans(b), shoes(b, 'trainer2')] + rucksack(b, c) + glasses(b)
@variant('hivis_m', sex='m', pal='hivis', bot='work')
def _(): b = BODY(1, .66, .7, .75, .5, WHITE, 4); c = outer(b, 'hivis', ease=.026, sleeve=.020, seed=5, hem=.07, flare=0, slot=SK); lw = lambda t: .046; return b, head_parts(b, 'mm', (.97, .88, .86), hair='short03', beard=.3, eyes='brown', seed=4, cut=BEAN) + [c, collar(b, c, .05, slot=ACC), jeans(b), shoes(b, 'brown')] + beanie(b)
@variant('field_m', sex='m', pal='field', bot='denim')
def _(): b = BODY(1, .58, .5, .5, .5, (.25, .35, .4), 5); return b, head_parts(b, 'ym2', SA, hair='short01', beard=.85, eyes='brown', brow='eyebrow009', seed=5, flat=.09) + field(b) + [jeans(b), shoes(b, 'brown')]
@variant('gilet_m', sex='m', pal='gilet', bot='chino')
def _():
    b = BODY(1, .76, .5, .68, .58, WHITE, 6); k = outer(b, 'knit', ease=.012, sleeve=.013, slot=ACC, tris=700, seed=6, hem=.04, flare=0); c = outer(b, 'puffer', sleeves=False, ease=.032, quilt=.010, seed=7, tris=1100); return b, head_parts(b, 'mm', PALE, hair='short03', eyes='lightblue', brow='eyebrow002', seed=6) + [k, c, collar(b, c, .06, r=.022), jeans(b), shoes(b, 'brown')] + glasses(b)
@variant('parka_m', sex='m', pal='parka', bot='denim')
def _(): b = BODY(1, .5, .45, .4, .48, (0, 1, 0), 7); c = outer(b, 'parka', hem=.18, ease=.030, sleeve=.024, seed=8); return b, head_parts(b, 'aym', hair='short03', brow='eyebrow006', seed=7) + [c, collar(b, c, .06), hood_down(b, c, s=1.15), jeans(b), shoes(b, 'trainer')] + rucksack(b, c)
@variant('coat_w', sex='f', pal='wool', bot='tights', smart=1)
def _(): b = BODY(0, .58, .45, .45, .6, WHITE, 8); c = outer(b, 'wool', hem=.46, ease=.022, sleeve=.017, waist=.7, seed=9, flare=.09); return b, head_parts(b, 'yf', hair='bob02', eyes='blue', brow='eyebrow011', seed=8) + [c, collar(b, c, .045), leggings(b), shoes(b, 'black')] + scarf(b, c) + handbag(b, c, 1)
@variant('puffer_w', sex='f', pal='puffer', bot='dark')
def _(): b = BODY(0, .5, .5, .55, .5, (1, 0, 0), 9); c = outer(b, 'puffer', hem=.42, ease=.030, sleeve=.023, quilt=.012, waist=.4, seed=10, flare=.02); return b, head_parts(b, 'bf', hair='afro01', brow='eyebrow012', seed=9) + [c, collar(b, c, .065, t='ribbed'), hood_down(b, c, s=.9), leggings(b), shoes(b, 'trainer')]
@variant('parka_w', sex='f', pal='parka', bot='denim', young=1)
def _(): b = BODY(0, .44, .45, .4, .45, (0, 1, 0), 10); c = outer(b, 'parka', hem=.24, ease=.028, sleeve=.022, waist=.5, seed=11); return b, head_parts(b, 'ayf', hair='bob01', brow='eyebrow011', seed=10) + [c, collar(b, c, .055), hood_down(b, c), jeans(b, push=-.002), shoes(b, 'trainer')] + rucksack(b, c, s=.92)
@variant('office_w', sex='f', pal='wool', bot='suit', smart=1)
def _(): b = BODY(0, .66, .5, .58, .45, (.3, .3, .4), 11); c = outer(b, 'overcoat', hem=.30, ease=.024, sleeve=.018, waist=.5, seed=12); return b, head_parts(b, 'mf', SAF, hair='long01', brow='eyebrow008', seed=11, flat=.09) + [c, collar(b, c, .035), leggings(b, push=.012), shoes(b, 'black')] + handbag(b, c, -1, size=(.17, .15, .055)) + scarf(b, c, tail=.42, r=.034)
@variant('jogger_w', sex='f', pal='sport', bot='dark', sport=1)
def _(): b = BODY(0, .5, .65, .35, .55, WHITE, 12); c = outer(b, 'lycra', ease=.007, sleeve=.006, slim=True, seed=13, wrinkle=.002, flare=0, tris=1500); return b, head_parts(b, 'yf2', hair='ponytail01', eyes='green', brow='eyebrow004', seed=12) + [c, collar(b, c, .035, r=.008), leggings(b, 650, push=.003), shoes(b, 'trainer2')]
@variant('rain_w', sex='f', pal='rain', bot='denim')
def _(): b = BODY(0, .76, .45, .66, .42, WHITE, 13); c = outer(b, 'rain', hem=.22, ease=.030, sleeve=.024, seed=14); return b, head_parts(b, 'mf', hair='bob01', eyes='grey', brow='eyebrow001', seed=13, hairtris=1100) + [c, collar(b, c, .055), hood_down(b, c, s=1.1), jeans(b), shoes(b, 'brown')] + glasses(b)
@variant('hoodie_w', sex='f', pal='hoodie', bot='dark', young=1)
def _(): b = BODY(0, .42, .5, .5, .5, (.4, 0, .6), 14); c = outer(b, 'hoodie', ease=.024, sleeve=.020, hem=.09, flare=0, seed=15); return b, head_parts(b, 'bmf', (1.22, 1.32, 1.42), hair='Braid01', brow='eyebrow012', seed=14) + [c, hood_down(b, c), leggings(b), shoes(b, 'trainer2')] + handbag(b, c, 1)
@variant('knit_m', sex='m', pal='puffer', bot='denim')
def _(): b = BODY(1, .62, .55, .62, .45, (.9, 0, .1), 15); c = outer(b, 'wool', hem=.16, ease=.026, sleeve=.020, seed=16, flare=.02); return b, head_parts(b, 'bmm', hair=None, beard=.95, brow='eyebrow010', seed=15) + [c, collar(b, c, .055), jeans(b), shoes(b, 'black')] + beanie(b)
@variant('old_m', sex='m', pal='old', bot='chino', old=1)
def _(): b = BODY(1, .97, .4, .5, .42, WHITE, 16); c = outer(b, 'parka', hem=.10, ease=.028, sleeve=.022, seed=17); return b, head_parts(b, 'om', hair='short04', eyes='blue', brow='eyebrow005', seed=16, cut=CAPL) + [c, collar(b, c, .045), jeans(b, push=.004), shoes(b, 'brown')] + flatcap(b) + scarf(b, c, tail=0, tris=300, r=.032) + glasses(b)
@variant('old_w', sex='f', pal='old', bot='tights', old=1)
def _(): b = BODY(0, .98, .35, .62, .35, WHITE, 17); c = outer(b, 'wool', hem=.42, ease=.028, sleeve=.022, seed=18, flare=.05); return b, head_parts(b, 'of', hair='bob02', eyes='lightblue', brow='eyebrow011', seed=17, cut=BEAN) + [c, collar(b, c, .04), leggings(b, push=.005), shoes(b, 'brown')] + beanie(b, pom=True) + scarf(b, c, tail=.3) + handbag(b, c, 1, size=(.15, .13, .06))
@variant('old_w2', sex='f', pal='old', bot='suit', old=1)
def _(): b = BODY(0, .92, .45, .72, .4, (1, 0, 0), 18); c = outer(b, 'overcoat', hem=.36, ease=.028, sleeve=.022, seed=19); return b, head_parts(b, 'bof', hair='short02', brow='eyebrow012', seed=18, cut=BEAN) + [c, collar(b, c, .045), leggings(b, push=.013), shoes(b, 'black')] + beanie(b) + handbag(b, c, -1)
@variant('pupil_b', sex='m', pal='school', bot='school', kid=1)
def _(): b = BODY(1, .27, .45, .45, .5, WHITE, 19); c = outer(b, 'blazer', ease=.020, sleeve=.017, hem=.05, seed=20, slot=SK, flare=0); return b, head_parts(b, 'yf', PALE, hair='short02', eyes='brown', brow='eyebrow006', seed=19, flat=.09) + [c, jeans(b), shoes(b, 'black')] + rucksack(b, c, s=1.0)
@variant('pupil_g', sex='f', pal='school', bot='tights', kid=1)
def _(): b = BODY(0, .255, .45, .45, .5, (.2, .3, .5), 20); c = outer(b, 'blazer', ease=.019, sleeve=.016, hem=.05, seed=21, slot=SK, flare=0); y = b.J[0, 1] + .06; return b, head_parts(b, 'yf2', SAF, hair='long01', brow='eyebrow006', seed=20, flat=.09) + [c, skirt(b, y, b.J[B['calf_l'], 1] + .07, 'pleat', ACC, 420, .22, .006), leggings(b, push=.002), shoes(b, 'black')] + rucksack(b, c, s=.95)
@variant('kid', sex='f', pal='kid', bot='dark', kid=1, small=1)
def _(): b = BODY(.3, .085, .5, .55, .5, (.2, .2, .6), 31); c = outer(b, 'puffer', ease=.022, sleeve=.018, quilt=.008, rows=.055, seed=31, hem=.05); return b, head_parts(b, 'yf', hair='short02', eyes='brown', brow='eyebrow006', seed=31, cut=BEAN) + [c, collar(b, c, .035, t='ribbed'), leggings(b, push=.006), shoes(b, 'trainer2')] + beanie(b, pom=True)
# ---- scripted figures
@variant('rower_m', sex='m', pal='rower', bot='navy', special=1)
def _(): b = BODY(1, .48, .8, .45, .68, WHITE, 21); c = outer(b, 'lycra', ease=.008, sleeve=.007, slim=True, seed=22, wrinkle=.002, flare=0, tris=1500); return b, head_parts(b, 'ym', hair='short03', eyes='blue', brow='eyebrow003', stubble=.4, seed=21) + [c, collar(b, c, .035, r=.008), leggings(b, 700, push=.003), shoes(b, 'trainer')]
@variant('fan_m', sex='m', pal='fan', bot='denim', special=1)
def _(): b = BODY(1, .64, .8, .8, .6, WHITE, 22); c = outer(b, 'parka', hem=.10, ease=.028, sleeve=.022, seed=23); gc = tile('scarf_gc', lambda: T.small('scarf_gc', 128, 96)); return b, head_parts(b, 'mm', (1.0, .84, .80), hair='short02', beard=.35, eyes='blue', brow='eyebrow002', seed=22, cut=BEAN) + [c, collar(b, c, .04), jeans(b), shoes(b, 'trainer')] + beanie(b, 'scarf_gc', True, SK) + scarf(b, c, 'scarf_gc', slot=SK, tail=.46, r=.044)
@variant('fan_w', sex='f', pal='fan', bot='denim', special=1)
def _(): b = BODY(0, .56, .6, .55, .55, WHITE, 23); c = outer(b, 'puffer', ease=.030, sleeve=.024, quilt=.012, seed=24, hem=.05); tile('scarf_gc', lambda: T.small('scarf_gc', 128, 96)); return b, head_parts(b, 'yf', (1, .9, .88), hair='long01', eyes='green', brow='eyebrow001', seed=23, cut=BEAN) + [c, collar(b, c, .05), jeans(b), shoes(b, 'brown')] + beanie(b, 'scarf_gc', True, SK) + scarf(b, c, 'scarf_gc', slot=SK, tail=.40, r=.042)
@variant('ghost', sex='f', pal='ghost', bot='dark', special=1)
def _():
    b = BODY(0, .56, .45, .4, .5, WHITE, 24); c = outer(b, 'gown', ease=.012, sleeve=.020, hem=.80, flare=.22, slim=True, waist=.8, seed=25, slot=SK, tris=2300); J = b.J; low = lambda t: .075 * np.cos(t) - .055 + .02 * np.cos(2 * t)
    vt = np.linspace(np.radians(95), np.radians(265), 13); V = np.array([[[J[B['head'], 0] + .0 + np.cos(a) * (.095 + .06 * i / 11), b.eye[1] + .03 - .50 * i / 11, np.sin(a) * (.092 + .03 * i / 11)] for a in vt] for i in range(12)]); veil = grid_part(V, bw(V.shape[:2], head=1) * np.linspace(1, .2, 12)[:, None, None] + bw(V.shape[:2], spine_03=1) * np.linspace(0, .8, 12)[:, None, None], tile('plain', lambda: T.small('plain')), ACC, 160, closed=False, name='veil')
    t = np.linspace(-1.9, 1.9, 25); e = [cap_pt(b, a, .03 + .042 * np.cos(a * .8), .022) for a in t]; bill = tube(e, .0085, tile('scarf_gold', lambda: T.Tile(np.where((np.indices((32, 32)).sum(0) % 6 < 3)[..., None], [.93, .91, .85], [.62, .45, .18]))), SK, 150, bw((25,), head=1), 6, name='billament')
    return b, head_parts(b, 'yf2', (.82, .84, .90), hair='bob01', brow='eyebrow011', eyes='grey', seed=24, flat=.16, cut=lambda t: .02) + [c, cap(b, 'plain', lambda t: .045 * np.cos(t) + .012, .014, tris=300, name='hoodcap'), bill, veil, shoes(b, 'black')]
def cap_pt(b, t, h, off):
    ce = np.array([b.J[B['head'], 0] + .010, b.eye[1] + .015, 0.]); d = np.array([np.cos(t) * .9, h / .1, np.sin(t) * .9]); d /= np.linalg.norm(d); q = b.skin.ray_cast(Vector(ce + d * .4), Vector(-d))[0]; return ce + d * (min(np.linalg.norm(np.array(q) - ce), .125) + off)
@variant('driver', sex='m', special=1, near=1)
def _():
    b = BODY(1, .6, .55, .5, .55, WHITE, 25); c = outer(b, 'knit', ease=.010, sleeve=.014, tris=2600, seed=26, hem=.03, flare=0, wrinkle=.006); ps = head_parts(b, 'ym', seed=26); h = [p for p in ps if p.name in ('hands', 'wrist')]; h = [p.keep(b.arm(p.W)[p.F].mean(1) > .5) for p in h]; h[0].tris = 2200; c = c.keep(b.arm(c.W)[c.F].mean(1) > .55); c.tris = 1500; cf = []
    for s in 'lr': e, w = b.J[B['lowerarm_' + s]], b.J[B['hand_' + s]]; d = (w - e) / np.linalg.norm(w - e); cf.append(tube([w - d * .055, w - d * .05, w - d * .012, w - d * .006, w - d * .012], [.034, .041, .041, .038, .033], tile('ribbed', lambda: T.small('ribbed')), TOP, 200, bw((5,), **{'lowerarm_' + s: 1}), 18, name='cuff'))
    return b, h + [c] + cf
# ---- hand props: one rigid bone, origin at the grip, +y up, +x away from the palm holder
def prop(name, f): V_['prop_' + name] = (f, dict(prop=1))
class _P: J = np.zeros((NB, 3)); h = 1.; W = None
R1 = lambda n: bw((n,), pelvis=1)
def cell(k): return ((k % 4 + .1) / 4, (k // 4 + .1) / 4, (k % 4 + .9) / 4, (k // 4 + .9) / 4)
PT = lambda: tile('props', T.props)
def box(c, s, k, faces=None, tris=12):
    c, s = np.array(c, float), np.array(s, float) / 2; V, Q, U = [], [], []
    for ax in range(3):
        for sg in (-1, 1):
            a, e = (ax + 1) % 3, (ax + 2) % 3; o = np.zeros(3); o[ax] = sg * s[ax]; p, q = np.eye(3)[a] * s[a], np.eye(3)[e] * s[e]; f = [c + o - p - q, c + o + p - q, c + o + p + q, c + o - p + q]; f = f if sg > 0 else f[::-1]; i = len(V); V += f; Q.append([i, i + 1, i + 2, i + 3]); x0, y0, x1, y1 = cell((faces or {}).get((ax, sg), k)); u = [[x0, y1], [x1, y1], [x1, y0], [x0, y0]]; U.append(u if sg > 0 else u[::-1])
    return Part(np.array(V), np.array(Q), np.array(U), R1(24), PT(), SK, tris, N=None, name='box')
prop('phone', lambda: (_P(), [box((0, .02, 0), (.009, .150, .072), 2, {(0, -1): 1})]))
prop('card', lambda: (_P(), [box((.035, 0, 0), (.085, .0016, .054), 7)]))
prop('note', lambda: (_P(), [grid_part(np.array([[[.03 + .012 * np.sin(j * .8), .038 - .076 * i, -.073 + .146 * j / 7] for j in range(8)] for i in range(2)]), bw((2, 8), pelvis=1), PT(), SK, 14, closed=False, uv=(.004, .004, .246, .246))]))
prop('cup', lambda: (_P(), [tube([(0, -.05, 0), (0, -.049, 0), (0, .05, 0), (0, .056, 0), (0, .057, 0)], [.002, .029, .040, .041, .002], PT(), SK, 120, R1(5), 14, cell(8)), tube([(0, -.02, 0), (0, .022, 0)], [.0345, .0385], PT(), SK, 40, R1(2), 14, cell(10))]))
def umb(open_):
    Pp = [tube([(0, -.10, 0), (0, .62, 0)], .006, PT(), SK, 24, R1(2), 6, cell(4)), tube([(0, -.10, 0), (0, -.02, 0), (0, .02, 0)], [.011, .012, .009], PT(), SK, 40, R1(3), 8, cell(11))]
    if open_:
        th = np.linspace(0, 2 * np.pi, 48, endpoint=False); G = []
        for i in range(8): r = .53 * i / 7; sc = 1 - .075 * (np.abs(np.sin(th * 4)) ** .8) * (i / 7) ** 2; G.append(np.stack([np.cos(th) * r * sc, .66 - .20 * (i / 7) ** 2 + .0 * th + .022 * np.abs(np.sin(th * 4)) * (i / 7), np.sin(th) * r * sc], 1))
        G = np.array(G); u = solid(G, bw(G.shape[:2], pelvis=1), tile('plain', lambda: T.small('plain')), ACC, 640, name='canopy'); Pp += [u, tube([(0, .62, 0), (0, .70, 0)], .004, PT(), SK, 10, R1(2), 5, cell(4))]
        for k in range(8): a = k * np.pi / 4; Pp.append(tube([(np.cos(a) * r, .655 - .20 * (r / .53) ** 2, np.sin(a) * r) for r in (.02, .2, .36, .52)], .0016, PT(), SK, 14, R1(4), 3, cell(4)))
    else: Pp.append(tube([(0, .02, 0), (0, .10, 0), (0, .5, 0), (0, .60, 0)], [.014, .030, .020, .006], tile('plain', lambda: T.small('plain')), ACC, 90, R1(4), 9))
    return _P(), Pp
def shopper():                                                         # a supermarket bag for life hanging from the hand: half full, sides sagging
    th = np.linspace(0, 2 * np.pi, 28, endpoint=False); se = lambda a, p: np.sign(a) * np.abs(a) ** p; G = []
    for y, kx, kz in ((-.135, .175, .020), (-.17, .178, .045), (-.24, .174, .068), (-.33, .168, .076), (-.42, .160, .074), (-.468, .146, .062), (-.474, .08, .03), (-.474, .002, .002)): G.append(np.stack([se(np.cos(th), .5) * kx * (1 + .02 * np.sin(5 * th + y * 30)), y + 0 * th + .006 * np.sin(3 * th + 1) * (y > -.2), se(np.sin(th), .7) * kz * (1 + .12 * np.sin(4 * th + y * 22))], 1))
    G = np.array(G); P = [solid(G, bw(G.shape[:2], pelvis=1), tile('plain', lambda: T.small('plain')), ACC, 380, name='shopper')]
    for z in (-.018, .018): P.append(tube([(-.082, -.15, z), (-.060, -.07, z * .7), (-.030, -.008, z * .2), (0, .006, 0), (.030, -.008, z * .2), (.060, -.07, z * .7), (.082, -.15, z)], .006, tile('plain', lambda: T.small('plain')), ACC, 60, R1(7), 5, flat=1.8))
    return _P(), P
prop('shopper', shopper)
prop('umbrella', lambda: umb(True)); prop('umbrella_shut', lambda: umb(False))
prop('stick', lambda: (_P(), [tube([(-.10, .012, 0), (-.05, .022, 0), (0, .012, 0), (.006, -.05, 0), (.006, -.80, 0)], [.011, .012, .012, .011, .009], PT(), SK, 90, R1(5), 7, cell(3))]))
def oar():                                                             # sculling-boat sweep oar, 3.7 m, green and cream hatchet blade
    x = np.linspace(-1.05, 2.05, 9); P = [tube([(a, 0, 0) for a in x], .020, PT(), SK, 90, R1(9), 8, cell(6)), tube([(-1.35, 0, 0), (-1.05, 0, 0)], .017, PT(), SK, 30, R1(2), 8, cell(9)), tube([(-.35, 0, 0), (-.12, 0, 0)], .027, PT(), SK, 30, R1(2), 8, cell(11))]; G = np.array([[[2.02 + .56 * i / 9, (-.13 + .25 * j / 7) * (np.sin(np.pi * min(1, .12 + i / 9 * .75)) ** .6), .02 * ((j - 3.5) / 3.5) ** 2 - .035 * (i / 9)] for j in range(8)] for i in range(10)])
    P.append(grid_part(G, bw(G.shape[:2], pelvis=1), PT(), SK, 120, closed=False, uv=cell(9), name='blade')); q = grid_part(G + [0, 0, -.006], bw(G.shape[:2], pelvis=1), PT(), SK, 120, closed=False, uv=cell(6), name='blade2', flip=True); P.append(q); return _P(), P
prop('oar', oar)
prop('lead', lambda: (_P(), [tube([(t, -.16 * np.sin(np.pi * t), 0) for t in np.linspace(0, 1, 9)], .004, PT(), SK, 60, R1(9), 4, cell(11))]))

import people_animals; people_animals.register(variant, tile, cell)
def to_mesh(V, F, uv, mat=None):
    me = bpy.data.meshes.new('m'); me.from_pydata([tuple(p) for p in V], [], [tuple(int(i) for i in f) for f in F]); l = me.uv_layers.new(name='uv'); l.data.foreach_set('uv', uv.reshape(-1, 2).astype(np.float32).ravel())
    if mat is not None:
        for i in range(int(mat.max()) + 1): me.materials.append(bpy.data.materials.new('s'))
        me.polygons.foreach_set('material_index', mat.astype(np.int32))
    return me
def decimate(V, F, uv, n, mat=None):
    if len(F) <= n: return V, F, uv, mat
    k = np.round(V / 1e-5).astype(np.int64); _, fi, inv = np.unique(k, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); F2 = inv[F]; ok = (F2[:, 0] != F2[:, 1]) & (F2[:, 1] != F2[:, 2]) & (F2[:, 0] != F2[:, 2]); V, F, uv = V[fi], F2[ok], uv[ok]; mat = mat[ok] if mat is not None else None
    me = to_mesh(V, F, uv, mat); o = bpy.data.objects.new('o', me); bpy.context.scene.collection.objects.link(o); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, n / len(me.polygons)); m.use_collapse_triangulate = True; e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); nv, nf = len(e.vertices), len(e.polygons); a = np.zeros(nv * 3); e.vertices.foreach_get('co', a); b = np.zeros(nf * 3, int); e.polygons.foreach_get('vertices', b); u = np.zeros(nf * 6); e.uv_layers[0].data.foreach_get('uv', u); mi = np.zeros(nf, int); e.polygons.foreach_get('material_index', mi)
    bpy.data.objects.remove(o); bpy.data.meshes.remove(me); return a.reshape(-1, 3), b.reshape(-1, 3), u.reshape(-1, 3, 2), mi
HS = np.random.RandomState(1).randn(28, 3); HS /= np.linalg.norm(HS, axis=1, keepdims=True)
def occlude(P, N, tree, far):
    o = np.zeros(len(P))
    for i, (p, n) in enumerate(zip(P, N)):
        d = HS * np.sign(HS @ n)[:, None]; s = Vector(p + n * .003); w = d @ n; hit_ = 0.
        for q, ww in zip(d, w):
            h = tree.ray_cast(s, Vector(q), far)
            if h[0] is None: hit_ += ww
        o[i] = hit_ / max(w.sum(), 1e-6)
    return o
def islands(F, vis, most=60):
    """faces deep in a fold count as unseen, but a small patch dropped there leaves a hole: only large hidden areas go"""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components as cc
    g = F[~vis]; n = F.max() + 1
    if not len(g): return vis
    r = np.concatenate([g[:, 0], g[:, 1]]); c = np.concatenate([g[:, 1], g[:, 2]]); l = cc(coo_matrix((np.ones(len(r)), (r, c)), (n, n)), False)[1][g[:, 0]]; out = vis.copy(); out[~vis] = np.bincount(l)[l] <= most; return out
def split(V, F, uv, N, W, ao, slot):
    """one vertex per distinct (position, uv, slot)"""
    key = np.concatenate([F.reshape(-1, 1).astype(float), np.round(uv.reshape(-1, 2) * 8192), np.repeat(slot, 3)[:, None]], 1); u, i, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); v = F.reshape(-1)[i]; return V[v], inv.reshape(-1, 3), uv.reshape(-1, 2)[i], N[v], W[v], ao[v], np.repeat(slot, 3)[i]
def build(name):
    f, meta = V_[name]; t0 = time.time(); b, parts = f(); isp = meta.get('prop')
    if not isp and not meta.get('animal'):                             # legs stop just inside a long coat or skirt, so they can never poke through it
        lo = min([p.V[b.arm(p.W) < .3][:, 1].min() for p in parts if p.name in ('coat', 'skirt') and (b.arm(p.W) < .3).any()], default=9)
        if lo < 9: parts = [p if p.slot != BOT else p.keep(p.V[p.F].mean(1)[:, 1] < lo + (.055 if lo < b.J[0, 1] - .10 else .03)) for p in parts]
        if lo < 9:                                                     # and taper inwards on the way up, clear of the cloth when the thigh lifts
            for p in parts:
                if p.slot != BOT or p.name == 'skirt': continue
                for s, sg in (('l', 1), ('r', -1)):
                    h, k = b.J[B['thigh_' + s]], b.J[B['calf_' + s]]; m = (p.V[:, 2] * h[2] > 0) & (p.V[:, 1] > lo - .05); f_ = np.clip((h[1] - p.V[m, 1]) / (h[1] - k[1]), 0, 1)[:, None]; ax = h + (k - h) * f_; g = 1 - .34 * np.clip((p.V[m, 1] - lo + .05) / .10, 0, 1)
                    p.V[m, 0] = ax[:, 0] + (p.V[m, 0] - ax[:, 0]) * g; p.V[m, 2] = ax[:, 2] + (p.V[m, 2] - ax[:, 2]) * g
    if (hat := next((p for p in parts if p.name == 'beanie'), None)):  # ears and hair under wool lie flat
        ce = np.array([b.J[B['head'], 0] + .010, b.eye[1] + .015, 0.]); H = bvh(hat.V, hat.F)
        for p in parts:
            if p.name != 'head' and p.slot != HAIR: continue
            for i in np.where(p.V[:, 1] > ce[1] - .06)[0]:
                d = p.V[i] - ce; r = np.linalg.norm(d); d = d / (r + 1e-9); h = H.ray_cast(Vector(ce), Vector(d))[0]
                if h is not None and r > (R := np.linalg.norm(np.array(h) - ce)) - .005: p.V[i] = ce + d * (R - .005)
    AV = np.concatenate([p.V for p in parts]); AF = np.concatenate([p.F + o for p, o in zip(parts, np.cumsum([0] + [len(p.V) for p in parts]))]); tree = bvh(AV, AF); out = []
    for p in parts:                                                    # drop what can never be seen, then thin to budget
        if not isp and p.name not in ('eye',) and p.slot != HAIR and len(p.F) > 200:
            c = p.V[p.F].mean(1); n = np.cross(p.V[p.F[:, 1]] - p.V[p.F[:, 0]], p.V[p.F[:, 2]] - p.V[p.F[:, 0]]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12; vis = occlude(c, n, tree, .6) > .015; vis = vis | (c[:, 1] < c[:, 1].min() + .06) if p.name in ('coat', 'skirt') else vis; vis = islands(p.F, vis); q = p.keep(vis) if vis.sum() > 8 else None
            if q is None: continue
            q.tris = p.tris if p.name in ('head', 'hands', 'coat') else max(12, int(p.tris * min(1, vis.mean() * 1.25))); p = q
        V, F, uv, _ = decimate(p.V, p.F, p.uv, p.tris); d, i = cKDTree(p.V).query(V); out.append((V, F, uv, p.N[i], p.W[i], np.full(len(F), p.slot), p.tile, p))
    AVn = np.concatenate([o[0] for o in out]); AFn = np.concatenate([o[1] + k for o, k in zip(out, np.cumsum([0] + [len(o[0]) for o in out]))]); t2 = bvh(AVn, AFn); res = []
    for V, F, uv, N, W, sl, ti, p in out: res.append((V, F, uv, N, W, np.ones(len(V)) if isp else np.clip(occlude(V, N, t2, .35) * 1.05, 0, 1), sl, ti))
    print(f'{name}: {sum(len(r[1]) for r in res)} tris, {time.time() - t0:.1f} s', {}, flush=True); return dict(name=name, b=b, meta=meta, parts=res)
def finish(m, rects, size):
    """atlas UVs, joined levels of detail"""
    X = [[], [], [], [], [], [], []]; o = 0
    for V, F, uv, N, W, ao, sl, ti in m['parts']:
        x, y, w, h = rects[ti]; u = np.clip(uv, 0, 1) if ti != 'scarfx' else uv; u = np.stack([(x + u[..., 0] * w) / size, (y + u[..., 1] * h) / size], -1)
        for k, a in enumerate((V, F + o, u, N, W, ao, sl)): X[k].append(a)
        o += len(V)
    V, F, uv, N, W, ao, sl = [np.concatenate(a) for a in X]; L = [split(V, F, uv, N, W, ao, sl)]; t = cKDTree(V); n = len(F)
    for tr in ((1500, 320) if not m['meta'].get('prop') else (max(12, n // 3), max(8, n // 10))):
        if m['meta'].get('near'): L.append(L[0]); continue
        a, f, u, s = decimate(V, F, uv, tr, sl); d, i = t.query(a, 1); L.append(split(a, f, u, N[i], W[i], ao[i], s if s is not None else sl))
    return L
def pack(size=2048, pad=4):
    """skyline packing; tiles shrink together until they fit"""
    k = 1.
    while True:
        dim = {n: (max(2, round(t.w * (k if t.w > 100 else 1))), max(2, round(t.h * (k if t.w > 100 else 1)))) for n, t in TILES.items()}; sky = np.zeros(size, int); R = {}
        for n in sorted(TILES, key=lambda n: (-dim[n][1], -dim[n][0], n)):
            w, h = dim[n][0] + 2 * pad, dim[n][1] + 2 * pad; tops = np.lib.stride_tricks.sliding_window_view(sky, w).max(1); x = int(tops.argmin()); y = int(tops[x]); sky[x:x + w] = y + h; R[n] = (x + pad, y + pad, *dim[n])
        if sky.max() <= size: break
        k *= .97
    print(f'atlas used {sky.max()} of {size}, tiles at {k:.2f}')
    for n, t in TILES.items():
        w, h = dim[n]
        if (w, h) != (t.w, t.h): rs = lambda c: np.asarray(Image.fromarray(c.astype(np.float32)).resize((w, h), Image.LANCZOS), float); t.rgb = np.stack([rs(t.rgb[..., i]) for i in range(3)], -1); t.a = np.clip(rs(t.a), 0, 1); t.nrm = np.stack([rs(t.nrm[..., i]) for i in range(2)], -1); t.w, t.h = w, h
    C = np.zeros((size, size, 4)); C[..., 3] = 1; C[..., :3] = .4; Nn = np.zeros((size, size, 2))
    for k, (x, y, w, h) in R.items():
        t = TILES[k]; e = pad; ix = np.clip(np.arange(-e, w + e), 0, w - 1); iy = np.clip(np.arange(-e, h + e), 0, h - 1); C[y - e:y + h + e, x - e:x + w + e, :3] = t.rgb[iy][:, ix]; C[y - e:y + h + e, x - e:x + w + e, 3] = t.a[iy][:, ix]; Nn[y - e:y + h + e, x - e:x + w + e] = t.nrm[iy][:, ix]
    os.makedirs(OUT, exist_ok=True); c8 = (np.clip(C, 0, 1) * 255 + .5).astype(np.uint8); Image.fromarray(c8, 'RGBA').save(OUT + '/atlas.webp', quality=82, method=6, exact=True, alpha_quality=80)
    n8 = Image.fromarray((np.clip(np.concatenate([Nn * .5 + .5, np.ones((size, size, 1))], 2), 0, 1) * 255 + .5).astype(np.uint8)).resize((size // 2, size // 2), Image.BOX); n8.save(OUT + '/normal.webp', quality=80, method=6); return {k: list(v) for k, v in R.items()}, size
def clips():
    b = BODY(1, .5); J = b.J; C = {}
    for n, p, r in (('walk_a', '007/07_01', 0), ('walk_b', '035/35_03', 0), ('walk_c', '082/82_12', 0), ('walk_d', '069/69_01', 0), ('walk_old', '091/91_21', 0), ('walk_sad', '091/91_13', 0), ('run', '035/35_20', 1), ('jog', '035/35_17', 1)): C[n] = A.cycle(p, J, run=r)
    for n, p, t in A.quiet(J): C[n] = A.idle(p, J, t, 7)
    return C
def write(models, C):
    from people_turn import turned
    head = dict(bones=BONES, parent=PARENT, variants=[], clips=[]); blob = bytearray()
    def put(a, delta=1):
        """columns apart, each as differences, 16-bit values as low bytes then high bytes: gzip then does twice as well"""
        a = a.reshape(len(a), -1); d = np.concatenate([a[:1], np.diff(a, axis=0)]) if delta else a; d = np.ascontiguousarray(d.T); raw = np.frombuffer(d.tobytes(), np.uint8); k = d.itemsize; o = len(blob); blob.extend(raw.reshape(-1, k).T.tobytes() if k > 1 else raw.tobytes()); return o
    for m in models:
        e = dict(name=m['name'], **m['meta'], **({'par': m['b'].par} if getattr(m['b'], 'par', None) else {}), h=round(float(m['b'].h), 3), J=np.round(m['b'].J, 4).tolist(), lod=[])
        for V, F, uv, N, W, ao, sl in m['L']:
            F = turned(V, F, N)[0]
            c = V[F].mean(1); c = ((c - c.min(0)) / (np.ptp(c, axis=0).max() + 1e-9) * 31).astype(int); F = F[np.lexsort((c[:, 2], c[:, 0], c[:, 1], sl[F[:, 0]]))]; _, i0 = np.unique(F, return_index=True); od = F.ravel()[np.sort(i0)]; rm = np.empty(len(V), int); rm[od] = np.arange(len(od)); F = rm[F]; V, uv, N, W, ao, sl = V[od], uv[od], N[od], W[od], ao[od], sl[od]      # draw order from the feet up, vertices in order of first use
            i = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, i, 1); w /= w.sum(1, keepdims=True); w8 = (w * 15).round().astype(int) * 17; w8[:, 0] += 255 - w8.sum(1); i[w8 == 0] = 0
            e['lod'].append(dict(nv=len(V), ni=F.size, p=put(((V / 4 * 32767 / 5).round() * 5).astype(np.int16)), n=put(np.concatenate([(N * 127 / 6).round() * 6, (sl[:, None] / 8 * 127).round()], 1).astype(np.int8)), uv=put((uv * 4095).round().astype(np.uint16) * 16), si=put(i.astype(np.uint8), 0), sw=put(w8.astype(np.uint8), 0), ao=put((ao * 15).round().astype(np.uint8) * 17), ix=put(F.astype(np.uint16))))
        head['variants'].append(e)
    for n, c in C.items(): head['clips'].append(dict(name=n, n=len(c['L']), dur=round(c['dur'], 3), stride=round(float(c['stride']), 4), q=put((c['L'] * 32767).round().astype(np.int16)), r=put((c['R'] * 20000).round().astype(np.int16)), lift=np.round(c['lift'], 4).tolist()))
    h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); raw = struct.pack('<I', len(h)) + h + bytes(blob); z = gzip.compress(raw, 9, mtime=0); open(OUT + '/people.bin.gz', 'wb').write(z); print('people.bin.gz', len(z) // 1024, 'kB from', len(raw) // 1024, 'kB; atlas', os.path.getsize(OUT + '/atlas.webp') // 1024, 'normal', os.path.getsize(OUT + '/normal.webp') // 1024)
if __name__ == '__main__':
    import pickle                                                      # --cache dir: rebuild only what --only names, take the rest from the last run
    from types import SimpleNamespace as NS
    models, cd = [], arg('--cache')
    for n in V_:
        f = cd and f'{cd}/{n}.pkl'
        if ONLY and n not in ONLY:
            if not f or not os.path.exists(f): continue
            m, t = pickle.load(open(f, 'rb')); [TILES.setdefault(k, v) for k, v in t.items()]
        else:
            m = build(n); m['b'] = NS(J=m['b'].J, h=m['b'].h, par=getattr(m['b'], 'par', None))
            if f: pickle.dump((m, {p[7]: TILES[p[7]] for p in m['parts']}), open(f, 'wb'))
        models.append(m)
    used = {p[7] for m in models for p in m['parts']}; [TILES.pop(k) for k in list(TILES) if k not in used]; rects, size = pack()
    for m in models: m['L'] = finish(m, rects, size)
    for m in models: print(m['name'], [(len(l[0]), len(l[1])) for l in m['L']])
    write(models, clips())

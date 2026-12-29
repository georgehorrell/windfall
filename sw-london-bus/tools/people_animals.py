"""Animals for people_model.py: each is a smooth union of tapered capsules (own design), meshed with surface nets and painted by a side-on projection. Metres, x forward, y up, z right."""
import numpy as np
from people_geo import *; import people_tex as T
from scipy.ndimage import gaussian_filter as gf
Q_PAR = [-1, 0, 1, 2, 2, 0, 5, 1, 7, 8, 1, 10, 11, 0, 13, 14, 0, 16, 17]    # body chest neck head . tail tail2 | front L up low foot | front R | hind L thigh shank foot | hind R
B_PAR = [-1, 0, 1, 2, 3, 0, 0, 6, 0, 8, 0, 0]                               # body neck neck2 neck3 head tail wingL wingL2 wingR wingR2 legL legR
def cone(P, a, b, ra, rb, sq):
    """rounded cone; sq squashes z"""
    a, b = np.array(a, float), np.array(b, float); s = np.array([1, 1, 1 / sq]); p, a, b = P * s, a * s, b * s; d = b - a; t = np.clip(((p - a) @ d) / max(d @ d, 1e-9), 0, 1); return np.linalg.norm(p - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)
def nets(f, lo, h):
    """naive surface nets on a grid of distances"""
    s = f < 0; n = np.array(f.shape) - 1; c = np.zeros(n, int); P = np.zeros((*n, 3)); W = np.zeros(n); co = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]; g = lambda o: tuple(slice(o[q], o[q] + n[q]) for q in range(3))
    for a in co:
        for q in range(3):
            if a[q]: continue
            b = list(a); b[q] = 1; fa, fb = f[g(a)], f[g(b)]; x = (fa < 0) != (fb < 0); t = np.where(x, fa / np.where(x, fa - fb, 1), 0); e = np.zeros((*n, 3)) + a; e[..., q] += t; P += e * x[..., None]; W += x
    on = W > 0; ids = -np.ones(n, int); ids[on] = np.arange(on.sum()); G = np.stack(np.meshgrid(*[np.arange(k) for k in n], indexing='ij'), -1); V = lo + (G[on] + P[on] / W[on][:, None]) * h; F = []
    for q in range(3):
        u, v = (q + 1) % 3, (q + 2) % 3; a = [slice(1, -1)] * 3; a[q] = slice(0, -1); b = list(a); b[q] = slice(1, None); A_, B_ = s[tuple(a)], s[tuple(b)]
        for sg, m in ((0, A_ & ~B_), (1, ~A_ & B_)):
            I = np.argwhere(m); I[:, u] += 1; I[:, v] += 1; o = lambda du, dv: ids[tuple((I - np.eye(3, dtype=int)[u] * du - np.eye(3, dtype=int)[v] * dv).T)]; r = np.stack([o(1, 1), o(0, 1), o(0, 0), o(1, 0)], 1); F.append(r if sg == 0 else r[:, ::-1])
    return V, np.concatenate(F)
def flesh(E, name, paint, tris, slot, h=.008, k=.02, size=(192, 144)):
    """E: list of (bone, a, b, ra, rb, squash[, blend])"""
    pts = np.array([p for e in E for p in (e[1], e[2])]); r = max(max(e[3], e[4]) for e in E); lo, hi = pts.min(0) - r - .03, pts.max(0) + r + .03; ax = [np.arange(lo[i], hi[i], h) for i in range(3)]; P = np.stack(np.meshgrid(*ax, indexing='ij'), -1)
    f = None
    for e in E: d = cone(P, *e[1:6]); kk = e[6] if len(e) > 6 else k; f = d if f is None else (lambda q: np.minimum(f, d) - q * q * kk * .25)(np.maximum(kk - np.abs(f - d), 0) / kk)
    V, Q = nets(f, lo, h); D = np.stack([cone(V, *e[1:6]) for e in E], 1); w = np.exp(-np.maximum(D, -.02) / (k * .45 + .004)); W = np.zeros((len(V), NB))
    for i, e in enumerate(E): W[:, e[0]] += w[:, i]
    W /= W.sum(1, keepdims=True); V = laplace(V, Q, 2, .4); b0, b1 = V.min(0), V.max(0); uv = np.stack([(V[Q][..., 0] - b0[0]) / (b1[0] - b0[0]), 1 - (V[Q][..., 1] - b0[1]) / (b1[1] - b0[1])], -1) * .98 + .01
    def mk():
        y, x = np.mgrid[0:size[1], 0:size[0]]; X = b0[0] + ((x + .5) / size[0] - .01) / .98 * (b1[0] - b0[0]); Y = b0[1] + (1 - ((y + .5) / size[1] - .01) / .98) * (b1[1] - b0[1]); r = np.random.RandomState(7); n = gf(r.randn(*X.shape), (.7, 2.2)); n /= n.std(); n2 = gf(r.randn(*X.shape), 6); n2 /= n2.std(); c = paint(X, Y, n, n2) * (1 + .11 * n + .06 * n2)[..., None]; return T.Tile(T.srgb(np.clip(c, 0, 1)), None, T.fromheight(.0012 * n, (b1[0] - b0[0]) / size[0]))
    return Part(V, Q, uv, W, name, slot, tris, name=name), mk
mix = lambda a, b, t: np.asarray(a) * (1 - t[..., None]) + np.asarray(b) * t[..., None]
ss = lambda a, b, x: smooth(a, b, x)
ONE = lambda n, b: (lambda W: (W.__setitem__((slice(None), b), 1), W)[1])(np.zeros((n, NB)))
def bead(c, r, bone, cellv, tris=40): p = ball(c, r, 'props', SK, tris, 10, 7, {'pelvis': 1}, uv=cellv); p.W[:] = 0; p.W[:, bone] = 1; return p
class Beast:
    def __init__(s, J, par): s.J = np.zeros((NB, 3)); s.J[:len(J)] = J; s.par = par + [0] * (NB - len(par)); s.h = 1.
def quad(p, kind, paint, tile, black, slot=SK, tris=3200):
    """p: overrides on a dog of .55 m at the shoulder"""
    q = dict(sx=.24, sy=.46, hx=-.24, hy=.47, cr=.115, br=.085, nx=.40, ny=.64, nr=.075, nr2=.055, hr=.058, mz=(.115, -.03), mr=.038, mr2=.026, lr=.040, lr2=.021, lz=.075, th=.072, hk=.10, ears='flap', er=.10, tail=[(-.30, .50), (-.44, .44), (-.55, .50)], tr=(.024, .010), h=.0075, k=.03) | p; g = NS(**q); sy, hy = g.sy, g.hy; E = []; N = np.array([g.nx, g.ny, 0]); z = g.lz
    E += [(1, (g.sx, sy - g.cr * .35, 0), (g.sx * .1, sy - g.cr * .15, 0), g.cr, g.cr * .92, .82), (0, (g.sx * .1, sy - g.cr * .05, 0), (g.hx, hy - g.br * .1, 0), g.br * 1.05, g.br, .85), (1, (g.sx + .01, sy - g.cr * .1, 0), (g.sx - .02, sy + g.cr * .1, 0), g.cr * .8, g.cr * .8, .7)]
    E += [(2, (g.sx + g.cr * .35, sy + g.cr * .15, 0), N - [g.hr * .6, g.hr * .4, 0], g.nr, g.nr2, .85), (3, N, N + [g.hr * .35, .004, 0], g.hr, g.hr * .9, .86), (3, N + [g.hr * .6, -g.hr * .2, 0], N + [g.hr * .6 + g.mz[0], g.mz[1], 0], g.mr * 1.15, g.mr2, .85)]
    for s, i in ((-1, 7), (1, 10)):
        kn, an = sy * .46, sy * .10; E += [(i, (g.sx - .01, sy - g.cr * .75, s * z), (g.sx - .025, kn, s * z * .92), g.lr * 1.45, g.lr * .78, 1), (i + 1, (g.sx - .025, kn, s * z * .92), (g.sx - .005, an, s * z * .9), g.lr * .78, g.lr2, 1), (i + 2, (g.sx - .005, an, s * z * .9), (g.sx + .012, g.lr2 * 1.0, s * z * .9), g.lr2 * 1.05, g.lr2 * 1.1, 1), (i + 2, (g.sx + .005, g.lr2 * .95, s * z * .9), (g.sx + .012 + g.lr2 * 1.4, g.lr2 * .85, s * z * .9), g.lr2 * 1.1, g.lr2 * .95, 1.1)]
        i += 6; kn, hk = hy * .56, hy * .29; kx, bx = g.hx + g.th * .55, g.hx - g.hk; E += [(i, (g.hx + .0, hy - g.br * .35, s * z * .8), (kx, kn, s * z), g.th, g.lr * 1.1, .8), (i + 1, (kx, kn, s * z), (bx, hk, s * z), g.lr * 1.05, g.lr2 * 1.05, .9), (i + 2, (bx, hk, s * z), (bx + .02, g.lr2, s * z), g.lr2 * 1.05, g.lr2 * 1.1, 1), (i + 2, (bx + .015, g.lr2 * .95, s * z), (bx + .025 + g.lr2 * 1.4, g.lr2 * .85, s * z), g.lr2 * 1.1, g.lr2 * .95, 1.1)]
    t = [np.array([a, b, 0.]) for a, b in g.tail]; E += [(5, t[0], t[1], g.tr[0], g.tr[0] * (1.0 if g.tr[1] < g.tr[0] else 1.4), 1), (6, t[1], t[2], g.tr[0] * (1.0 if g.tr[1] < g.tr[0] else 1.4), g.tr[1], 1)]
    parts = [];
    for s in (-1, 1):
        a = N + [-g.hr * .35, g.hr * .55, s * g.hr * .62]
        if g.ears == 'flap': E.append((3, a, a + [-.005, -g.er * .75, s * g.hr * .55], g.hr * .24, g.hr * .32, .45, .01))
        else: E.append((3, a, a + [-g.er * .25, g.er * (.9 if g.ears == 'up' else .35), s * g.er * (.25 if g.ears == 'up' else .9)], g.hr * .36, g.hr * .10, .6, .01))
        parts.append(bead(N + [g.hr * .78, g.hr * .22, s * g.hr * .60], g.hr * .17, 3, black))
    parts.append(bead(N + [g.hr * .6 + g.mz[0] + g.mr2 * .75, g.mz[1] + g.mr2 * .35, 0], g.mr2 * .62, 3, black)); f, mk = flesh(E, tile, paint, tris, slot, g.h, g.k)
    J = [(0, hy, 0), (g.sx * .4, sy, 0), (g.sx + g.cr * .3, sy + g.cr * .1, 0), N - [g.hr * .5, g.hr * .3, 0], N, t[0], t[1]] + [j for s in (-1, 1) for j in ((g.sx - .01, sy - g.cr * .6, s * z), (g.sx - .025, sy * .46, s * z), (g.sx - .005, sy * .10, s * z))] + [j for s in (-1, 1) for j in ((g.hx, hy - g.br * .2, s * z), (g.hx + g.th * .55, hy * .56, s * z), (g.hx - g.hk, hy * .29, s * z))]
    return Beast(np.array([np.asarray(j, float) for j in J]), Q_PAR), [f] + parts, mk, N
def bird(p, paint, tile, slot, black, tris):
    """body along x; neck through 3 joints; spread wings as thin plates"""
    g = NS(**p); E = []; nk = [np.array([a, b, 0.]) for a, b in g.neck]; E += [(0, g.b0, g.b1, g.r0, g.r1, g.sq)] + [(0, *e) for e in getattr(g, 'more', [])]
    for i in range(len(nk) - 1): E.append((min(i + 1, 3), nk[i], nk[i + 1], g.nr[i], g.nr[i + 1], .95))
    H = nk[-1]; E.append((4, H, H + [g.hr * .4, 0, 0], g.hr, g.hr * .85, .85)); f, mk = flesh(E, tile, paint, tris, slot, g.h, g.k, (160, 120)); P = [f]
    for s in (-1, 1): P.append(bead(H + [g.hr * .62, g.hr * .25, s * g.hr * .66], g.hr * .17, 4, black, 24))
    bl = g.bill; n = 7; X = np.linspace(0, 1, 6); pts = [H + [g.hr * .8 + bl[0] * t, -bl[1] * t ** bl[3], 0] for t in X]; b = tube(pts, bl[2] * (1 - .82 * X ** 1.6), tile + '_bill', SK, 60, ONE(6, 4), n, name='bill'); P.append(b)
    def plate(pts, bone, tl, uv, th=.003, tr=60):
        pts = np.array(pts, float); G = np.stack([pts, pts]); G[1, ...] = pts; return pts
    for s, i in ((-1, 6), (1, 8)):
        c0, c1, c2 = g.chord; sp1, sp2 = g.span; r = np.array(g.wing) * [1, 1, s]; rows = []; Wt = []
        for t in np.linspace(0, 1, 9):
            zz = t * (sp1 + sp2); ch = np.interp(zz, [0, sp1, sp1 + sp2 * .7, sp1 + sp2], [c0, c1, c2, c2 * .18]); swp = np.interp(zz, [0, sp1, sp1 + sp2], [0, g.sweep[0], g.sweep[1]]); row = [[r[0] + swp - ch * u, r[1] + .10 * ch * np.sin(np.pi * min(1, u * 1.3)) * .6, r[2] + s * zz] for u in (0, .12, .35, .65, 1)]; rows.append(row); w = np.zeros((5, NB)); k = float(smooth(sp1 - .02, sp1 + .02, zz)); w[:, i] = 1 - k; w[:, i + 1] = k; Wt.append(w)
        P.append(grid_part(np.array(rows), np.array(Wt), tile + '_wing', slot, 64, closed=False, name='wing'))
    tl = g.tail; rows = np.array([[[tl[0][0] + (tl[1][0] - tl[0][0]) * t, tl[0][1] + (tl[1][1] - tl[0][1]) * t, w * (tl[2] + (tl[3] - tl[2]) * t)] for w in (-1, -.4, .4, 1)] for t in np.linspace(0, 1, 5)]); P.append(grid_part(rows, ONE(20, 5).reshape(5, 4, NB), tile + '_wing', slot, 24, closed=False, uv=(.05, .1, .95, .9), name='tailf'))
    for s, i in ((-1, 10), (1, 11)): a = np.array(g.leg) * [1, 1, s]; P.append(tube([a, [a[0] - .01, a[1] * .45, a[2]], [a[0], .006, a[2]], [a[0] + g.foot, .004, a[2]]], [g.lr * 1.5, g.lr, g.lr, g.lr * 1.4], tile + '_leg', SK, 40, ONE(4, i), 5, name='leg'))
    J = [np.array(g.c0), nk[0], nk[min(1, len(nk) - 2)], nk[min(2, len(nk) - 2)], H, [tl[0][0], tl[0][1], 0], np.array(g.wing) * [1, 1, -1], np.array(g.wing) * [1, 1, -1] + [g.sweep[0], 0, -g.span[0]], g.wing, np.array(g.wing) + [g.sweep[0], 0, g.span[0]], np.array(g.leg) * [1, 1, -1], g.leg]; return Beast(np.array([np.asarray(j, float) for j in J]), B_PAR), P, mk
from types import SimpleNamespace as NS
def flat(c, k=.08): return lambda: T.Tile(T.srgb(np.clip(np.array(c) * (1 + k * np.random.RandomState(3).randn(24, 24, 1)), 0, 1)))
def feathers(c, tip, n=9, base=None):
    """span along v, chord along u"""
    def f():
        h, w = 128, 64; y, x = np.mgrid[0:h, 0:w]; u, v = x / w, y / h; q = (v * n * 2 + u * .8) % 1; b = np.array(c)[None, None] * (.75 + .35 * q[..., None] ** .5); t = smooth(.45, .8, u)[..., None]; b = b * (1 - t) + np.array(tip) * (.7 + .4 * q[..., None]) * t; co = ((u < .4) & ((v * n * 3 + (u * 8 // 1) * .5) % 1 < .2))[..., None]; return T.Tile(T.srgb(np.clip(b * np.where(co, .8, 1), 0, 1)))
    return f
def register(variant, tile, cell):
    black = cell(11); tile('props', T.props); A = dict(animal=1, sex='x', bot='dark')
    def fin(b, parts, mk): tile(parts[0].tile, mk); return b, parts
    @variant('dog', pal='dog', **A)
    def _(): paint = lambda X, Y, n, m: mix([.40] * 3, [.52, .50, .47], ss(.36, .26, Y)) * 1.0; b, p, mk, N = quad({}, 'dog', paint, 'fur_dog', black, TOP, 2600); c = [np.array([.345 + .052 * np.cos(a) * .85, .575 + .050 * np.cos(a) * -.75, .062 * np.sin(a)]) for a in np.linspace(0, 6.283, 13)]; p.append(tube(c, .008, 'collar_red', SK, 60, ONE(13, 2), 5, name='collar')); tile('collar_red', flat([.35, .02, .02])); return fin(b, p, mk)
    @variant('fox', pal='dog', **A)
    def _():
        def paint(X, Y, n, m): c = mix([.50, .17, .035], [.34, .11, .03], ss(.36, .44, Y)); c = mix(c, [.74, .70, .62], ss(.235, .19, Y) * ss(-.02, .10, X) * ss(.12, .17, Y)); c = mix(c, [.80, .76, .70], ss(.335, .315, Y + .0) * ss(.27, .31, X) * ss(.27, .29, Y)); c = mix(c, [.022, .018, .016], ss(.16, .10, Y) * (X > -.36)); return mix(c, [.82, .79, .74], ss(-.60, -.65, X))
        b, p, mk, N = quad(dict(sx=.17, sy=.335, hx=-.17, hy=.345, cr=.072, br=.058, nx=.285, ny=.405, nr=.056, nr2=.040, hr=.042, mz=(.085, -.026), mr=.026, mr2=.013, lr=.024, lr2=.0125, lz=.045, th=.045, hk=.07, ears='up', er=.062, tail=[(-.215, .345), (-.40, .245), (-.64, .20)], tr=(.026, .026), h=.0055, k=.022), 'fox', paint, 'fur_fox', black, SK, 2600); return fin(b, p, mk)
    def red(X, Y, n, m): c = mix([.185, .082, .034], [.115, .052, .024], ss(1.02, 1.22, Y)); c = mix(c, [.26, .17, .10], ss(.84, .74, Y) * ss(.60, .72, Y)); c = mix(c, [.075, .042, .024], ss(.42, .92, X) * ss(.80, 1.0, Y) * ss(1.62, 1.35, Y) * .75); c = mix(c, [.095, .052, .030], ss(.62, .35, Y)); c = mix(c * 1.35, [.03, .025, .022], ss(.07, .05, Y)); return mix(c, [.50, .37, .22], ss(-.50, -.60, X) * ss(.85, .98, Y))
    def stag(antlers):
        b, p, mk, N = quad(dict(sx=.44, sy=1.10, hx=-.50, hy=1.08, cr=.255 if antlers else .22, br=.20 if antlers else .19, nx=.86, ny=1.60, nr=.20 if antlers else .13, nr2=.105 if antlers else .078, hr=.088, mz=(.225, -.095), mr=.062, mr2=.042, lr=.058, lr2=.024, lz=.13, th=.165, hk=.20, ears='side', er=.17, tail=[(-.69, 1.12), (-.75, 1.04), (-.76, .97)], tr=(.040, .022), h=.017, k=.07), 'stag', red, 'fur_deer' if antlers else 'fur_hind', black, SK, 4200 if antlers else 3400)
        if antlers:
            tile('antler', flat([.26, .185, .11], .12)); o = N + [-.045, .075, 0]
            for s in (-1, 1):
                f = lambda x, y, z: o + [x, y, s * z]; B0 = [f(0, 0, .035), f(-.05, .10, .10), f(-.14, .25, .20), f(-.20, .43, .28), f(-.17, .62, .30), f(-.10, .78, .27)]; r = [.022, .020, .018, .016, .013, .005]; tines = [(B0[0] + [.01, .03, 0], [f(.09, .06, .07), f(.17, .15, .10), f(.20, .24, .11)]), (B0[1], [f(.04, .16, .16), f(.10, .26, .20)]), (B0[2], [f(-.04, .33, .28), f(.03, .44, .32)]), (B0[4], [f(-.21, .72, .36), f(-.20, .84, .38)]), (B0[4], [f(-.25, .70, .27), f(-.32, .79, .25)])]; p.append(tube(B0, r, 'antler', SK, 90, ONE(6, 3), 7, name='beam'))
                for a, l in tines: L_ = np.array([a, *l]); p.append(tube(L_, np.linspace(.014, .003, len(L_)), 'antler', SK, 34, ONE(len(L_), 3), 5, name='tine'))
        return fin(b, p, mk)
    variant('stag', pal='dog', **A)(lambda: stag(True)); variant('deer', pal='dog', **A)(lambda: stag(False))
    @variant('swan', pal='dog', **A)
    def _():
        tile('swan_bill', flat([.80, .22, .03])); tile('swan_wing', feathers([.80, .80, .78], [.72, .72, .70], 9)); tile('swan_leg', flat([.03, .03, .035])); nk = [(.30, .42), (.44, .52), (.42, .74), (.45, .95), (.56, .985)]
        b, p, mk = bird(dict(b0=(.22, .38, 0), b1=(-.30, .40, 0), r0=.17, r1=.13, sq=1.0, more=[((.05, .46, -.11), (-.44, .50, -.07), .115, .035, .75), ((.05, .46, .11), (-.44, .50, .07), .115, .035, .75), ((-.30, .42, 0), (-.56, .47, 0), .09, .03, 1.2)], neck=nk, nr=(.085, .052, .038, .036, .038), hr=.040, h=.011, k=.05, bill=(.085, .045, .020, 1.2), chord=(.02, .02, .02), span=(.02, .02), sweep=(0, 0), wing=(.0, .45, .10), tail=((-.45, .45), (-.62, .47), .06, .04), leg=(-.05, .26, .09), lr=.013, foot=.11, c0=(0, .42, 0)), lambda X, Y, n, m: mix([.83, .83, .80], [.72, .72, .68], ss(.5, .3, Y)) * (1 - .05 * np.abs(m))[..., None], 'swan', SK, black, 3000); p.append(bead(np.array([.605, 1.005, 0]), .013, 4, black)); return fin(b, p, mk)
    @variant('parakeet', pal='dog', **A)
    def _():
        tile('parakeet_bill', flat([.55, .03, .02])); tile('parakeet_wing', feathers([.13, .42, .035], [.10, .27, .05], 8)); tile('parakeet_leg', flat([.25, .22, .20]))
        def paint(X, Y, n, m): c = mix([.20, .52, .045], [.36, .62, .10], ss(.10, .06, Y)); c = mix(c, [.60, .10, .16], ss(.052, .058, X) * ss(.072, .066, X) * ss(.10, .115, Y) * .9); return c
        b, p, mk = bird(dict(b0=(.03, .085, 0), b1=(-.055, .060, 0), r0=.030, r1=.018, sq=.95, neck=[(.035, .105), (.050, .122), (.062, .136)], nr=(.026, .021, .019), hr=.019, h=.0032, k=.012, bill=(.016, .014, .0095, 2.0), chord=(.065, .062, .05), span=(.09, .15), sweep=(.012, -.07), wing=(.035, .095, .018), tail=((-.05, .058), (-.27, .035), .016, .004), leg=(-.005, .05, .012), lr=.0028, foot=.02, c0=(0, .08, 0)), paint, 'parakeet', SK, black, 900); return fin(b, p, mk)
    @variant('pigeon', pal='dog', **A)
    def _():
        tile('pigeon_bill', flat([.10, .09, .09])); tile('pigeon_wing', feathers([.27, .29, .32], [.07, .075, .085], 9)); tile('pigeon_leg', flat([.45, .10, .09]))
        def paint(X, Y, n, m): c = mix([.24, .26, .30], [.30, .32, .35], ss(.10, .06, Y)); c = mix(c, [.045, .11, .085], ss(.035, .06, X) * ss(.12, .15, Y) * ss(.215, .19, Y)); c = mix(c, [.13, .055, .12], ss(.04, .06, X) * ss(.105, .12, Y) * ss(.15, .13, Y)); return mix(c, [.12, .14, .17], ss(.19, .205, Y))
        b, p, mk = bird(dict(b0=(.045, .125, 0), b1=(-.075, .105, 0), r0=.052, r1=.032, sq=.95, more=[((.02, .135, -.035), (-.13, .105, -.018), .032, .008, .6), ((.02, .135, .035), (-.13, .105, .018), .032, .008, .6)], neck=[(.065, .15), (.080, .185), (.088, .212)], nr=(.036, .025, .020), hr=.0195, h=.0048, k=.018, bill=(.024, .006, .005, 1.3), chord=(.10, .10, .07), span=(.11, .20), sweep=(.02, -.08), wing=(.04, .15, .03), tail=((-.09, .105), (-.20, .095), .025, .036), leg=(-.002, .08, .022), lr=.004, foot=.032, c0=(0, .12, 0)), paint, 'pigeon', SK, black, 1000); return fin(b, p, mk)

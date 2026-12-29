"""Exterior of the bus: a curved body surface S(s, v) (s = metres round the outline from the front centre, + offside; v = height, then over the roof cove) and everything cut from or laid on it."""
from bus_lib import *
from bus_spec import *
from scipy.interpolate import PchipInterpolator as PC
XS, XR, V1, VT = 4.55, -4.98, 3.88, 3.88 + .34 * 1.40
_F = PC([.1, .3, .45, .75, 1.05, 1.6, 2.4, 2.9, 3.4, V1], [5.33, 5.40, 5.44, 5.45, 5.445, 5.415, 5.345, 5.30, 5.20, 5.07])
_R = PC([.1, .3, .5, 1, 2.4, 3.2, V1], [-5.24, -5.29, -5.34, -5.35, -5.345, -5.31, -5.22]); _W = PC([.1, .5, 2.9, V1], [1.25, HALF_W, HALF_W, 1.235])
def _curve(D, W, n, m):
    p = np.linspace(0, math.pi / 2, 6001); z, x = np.sin(p) ** (2 / m), np.cos(p) ** (2 / n); s = np.r_[0, np.cumsum(np.hypot(np.diff(z * W), np.diff(x * D)))]; return s, x, z
CF = _curve(5.45 - XS, HALF_W, 2.1, 5.2); CR = _curve(5.35 + XR, HALF_W, 2.3, 7); SF, SR = CF[0][-1], CR[0][-1]; L = SF + (XS - XR) + SR
def X(x, side=1): return side * (SF + XS - np.asarray(x, float))            # flank x -> s
def ZF(z): return np.sign(z) * np.interp(abs(z) / HALF_W, CF[2], CF[0])      # front z (at the widest section) -> s
def RS(q): return L + np.asarray(q, float)                                   # rear: q metres from the rear centre, + towards the nearside
def _S(s, v):
    s = (np.asarray(s, float) + L) % (2 * L) - L; v = np.asarray(v, float); a, sg = np.abs(s), np.where(s < 0, -1., 1.); vb = np.minimum(v, V1); th = np.maximum(v - V1, 0) / .34
    y = vb + .34 * np.sin(th); k = 1 - np.cos(th); F, R, W = _F(vb) - .34 * k, _R(vb) + .30 * k, _W(vb) - .34 * k
    x = np.where(a < SF, XS + (F - XS) * np.interp(a, CF[0], CF[1]), np.where(a > L - SR, XR + (R - XR) * np.interp(L - a, CR[0], CR[1]), XS + SF - a))
    z = np.where(a < SF, np.interp(a, CF[0], CF[2]), np.where(a > L - SR, np.interp(L - a, CR[0], CR[2]), 1.)) * W * sg; return np.stack([x, y, z], -1)
def S(s, v, off=0.):
    e = .004; s, v = np.broadcast_arrays(np.asarray(s, float), np.asarray(v, float)); ds = _S(s + e, v) - _S(s - e, v); dv = _S(s, v + e) - _S(s, v - e); n = unit(np.cross(dv, ds)); return _S(s, v) + n * np.reshape(off, (*np.shape(off), 1)), n
_fs = sorted(set(np.round(np.r_[np.arange(0, .9, .15), np.arange(.9, SF - .02, .05)], 3))); GF = np.array(sorted([-s for s in _fs if s > 0] + _fs)); GS = np.arange(SF + .02, L - SR, .8); _rs = np.r_[np.arange(0, .85, .2), np.arange(.9, SR - .02, .045)]; GR = L - np.array(sorted(_rs, reverse=True))
GV = np.r_[np.arange(.3, 3.8, .22), V1, V1 + .34 * np.linspace(.2, 1.40, 7)]; GVS = np.r_[np.arange(.5, 3.6, .7), V1, V1 + .34 * np.linspace(.2, 1.40, 7)]
GVF, GVSF = GV, GVS
def zones():
    e = 9; yield sbox(-SF, -1, 0, e), GF, GV; yield sbox(0, -1, SF, e), GF, GV
    yield sbox(SF, -1, L - SR, e), GS, GVS; yield sbox(-L + SR, -1, -SF, e), -GS[::-1], GVS
    yield sbox(L - SR, -1, L, e), GR, GV; yield sbox(-L, -1, -L + SR, e), -GR[::-1], GV; yield sbox(L, -1, L + SR, e), 2 * L - GR[::-1], GV
def skin(part, poly, off=0., col='#888', rough=.3, metal=0, uv=None, flip=False, raw=None, coarse=1):
    for z, gs, gv in zones():
        for p in polys(poly.intersection(z)):
            V, T = fill(p, gs, gv, clear=.02)
            if not len(T): continue
            P, N = S(V[:, 0], V[:, 1], off); part.add(P, T if flip else T[:, ::-1], col, rough, metal, N=-N if flip else N, uv=uv(V) if uv else None)
            if raw is not None: part.C[-1][..., 3] = raw
def rim(part, poly, prof, col='#0b0b0c', rough=.6, metal=0, deg=38, uv=None, vmin=None):
    """sweep a profile [(inset into the opening, offset along the body normal)] round the edge of a shape on the body"""
    for q in polys(poly):
        for i, r in enumerate(rings(q)):
            r = split_edges(r, np.r_[GF[::2], GR[::2], -GR[::2], 2 * L - GR[::2]], GV[::3])
            if (np.dot(r[:, 0], np.roll(r[:, 1], -1)) - np.dot(r[:, 1], np.roll(r[:, 0], -1))) * (1 if i == 0 else -1) < 0: r = r[::-1]
            e = np.roll(r, -1, 0) - r; nn = unit(np.c_[-e[:, 1], e[:, 0]]); m = nn + np.roll(nn, 1, 0); m = m / np.maximum((m * nn).sum(1, keepdims=True), .4)
            P = np.array([S(*(r + m * a).T, np.full(len(r), o))[0] for a, o in prof]); V, T = grid(P, wrap_v=True); T = T if vmin is None else T[~(np.tile(r[:, 1], len(prof))[T] < vmin).all(1)]; part.add(V, T, col, rough, metal, deg=deg, uv=uv)
def mir(p): return affinity.scale(p, -1, 1, origin=(0, 0))
def fl(x0, x1, v0, v1, side, r=.06): a, b = sorted((float(X(x0, side)), float(X(x1, side)))); return rrect(a, v0, b, v1, r)

GREEN, CREAM, TEAL, BLACK, RUB = '#0b4436', '#efe5c9', '#2f8f78', '#08090a', '#0d0d0e'
# ---- openings, all in (s, v)
_low = lambda w, v0, k: [(q, v0 + k * abs(q) ** 2.6) for q in np.linspace(-w, w, 25)]
WS = rpoly([*_low(1.44, 1.055, .072), (1.40, 2.44), (-1.40, 2.44)], .08)
DEST = rrect(-1.12, 2.50, 1.12, 2.88, .05); UWS = rpoly([(-1.44, 3.0), (1.44, 3.0), (1.40, 3.80), (-1.40, 3.80)], .1)
UPX = [4.42, 3.06, 1.71, .36, -.99, -2.34, -3.69, -4.78]; UP = [fl(b + .022, a - .022, 2.98, 3.78, sd, .05) for sd in (1, -1) for a, b in zip(UPX, UPX[1:])]
LOX = {1: [(3.28, 1.36, 1.30), (1.31, .02, 1.30), (-.03, -1.36, 1.30), (-1.41, -2.74, 1.42), (-2.79, -4.12, 1.42)], -1: [(3.40, 1.93, 1.30), (1.88, .45, 1.30), (-1.02, -2.10, 1.42), (-2.15, -3.23, 1.42), (-3.28, -4.36, 1.42)]}
LO = [fl(b, a, v, 2.25, sd, .05) for sd, l in LOX.items() for a, b, v in l]
_x = lambda pts: [(float(X(x, 1)), v) for x, v in pts]; _s = float(SF - .30); DW = rpoly([*_x([(3.40, 1.36), (4.12, 1.36), (4.22, 1.20)]), (_s, 1.20), (_s, 2.38), *_x([(3.40, 2.38)])], .06)
RW = affinity.translate(rrect(-.90, 3.02, .90, 3.70, .09), L); RNUM = affinity.translate(rrect(-.36, 2.44, .36, 2.78, .03), L)
SBL = {1: fl(-.62, .30, 2.40, 2.62, 1, .02), -1: fl(1.95, 3.10, 2.40, 2.62, -1, .02)}
DOORS = [sbox(*sorted((float(X(a, -1)), float(X(b, -1)))), 0, 0) if 0 else sbox(min(float(X(a, -1)), float(X(b, -1))), .30, max(float(X(a, -1)), float(X(b, -1))), 2.37) for a, b in (FD, CD)]
HL = rpoly([(.80, .70), (1.16, .66), (1.46, .74), (1.52, .97), (1.30, .99), (.92, .93)], .045); HLS = [HL, mir(HL)]
TL = [affinity.translate(rrect(a, .78, b, 1.62, .05), L) for a, b in ((.985, 1.165), (-1.165, -.985))]
GRL = affinity.translate(rrect(-.74, .52, .74, .84, .04), L); SGR = [fl(-4.72, -3.66, .62, 1.12, 1, .04), fl(-4.72, -4.1, .62, 1.0, -1, .04)]; FGR = rrect(-.72, .335, .72, .475, .03)
ARCH = [Point(float(X(x, sd)), .49).buffer(.59, quad_segs=20).union(sbox(float(X(x, sd)) - .59, 0, float(X(x, sd)) + .59, .49)) for x in (AXF, AXR) for sd in (1, -1)]
GLZ = [WS, DEST, UWS, *UP, *LO, DW, RW, RNUM, *SBL.values()]; HOLES = unary_union([*GLZ, *DOORS, *HLS, *TL, GRL, *SGR, FGR, *ARCH]); HOLES = unary_union([HOLES, affinity.translate(HOLES, -2 * L, 0)])

def outline():
    """bottom edge of the skirt, lifting slightly under the overhangs"""
    s = np.linspace(-L, L, 401); v = .27 + .05 * np.clip(1 - np.abs(s) / 1.2, 0, 1) ** 1 + .05 * np.clip((np.abs(s) - L + 1.5) / 1.5, 0, 1); return Polygon([*zip(s, v), (L, VT), (-L, VT)])
def wave(d=0.):
    """livery edge: high along the front three quarters, sweeping down to the tail like a river bank"""
    a = np.linspace(0, L, 300); t = np.clip((a - X(.6)) / (L - SR - .25 - X(.6)), 0, 1); w = t * t * t * (t * (6 * t - 15) + 10); v = 2.935 - (2.935 - 1.86) * w + .03 * np.sin(w * math.pi * 2); 
    q = Polygon([*zip(-a[::-1], v[::-1]), *zip(a[1:], v[1:]), (L, 9), (-L, 9)]); return q.buffer(d, quad_segs=6) if d else q
def body(paint, trim):
    shell = outline().difference(HOLES).buffer(0); pal = []
    band = unary_union([sbox(float(X(4.62)), 2.95, float(X(-4.84)), 3.81), sbox(-float(X(-4.84)), 2.95, -float(X(4.62)), 3.81), rrect(-1.62, 2.96, 1.62, 3.84, .1), sbox(1.3, 2.95, float(X(4.5)), 3.81), sbox(-float(X(4.5)), 2.95, -1.3, 3.81)])
    lobe = [sbox(*sorted((float(X(l[0][0] + .035, sd)), float(X(l[-1][1] - .035, sd)))), 0, 0) for sd, l in ()]
    lb = []
    for sd, x0, x1, v0 in ((1, 4.62, -1.385, 1.27), (1, -1.385, -4.16, 1.39), (-1, 3.44, .41, 1.27), (-1, -.98, -4.40, 1.39)):
        a, b = sorted((float(X(x0, sd)), float(X(x1, sd)))); lb.append(rrect(a, v0, b, 2.285, .06) if x0 < 4 else rpoly([(a, v0 - .1), (float(X(4.24)), v0 - .1), (float(X(4.12)), v0 + .06), (b, v0 + .03), (b, 2.285), (float(X(3.34)), 2.285), (float(X(3.34)), 2.41), (a, 2.41)], .04))
    mask = rpoly([*_low(1.60, 1.0, .060), (1.60, 2.80), (1.45, 2.925), (-1.45, 2.925), (-1.60, 2.80)], .09)
    blk = unary_union([band, *lb, mask, *[g.buffer(.03) for g in (RW, RNUM, *SBL.values())]]); blk = unary_union([blk, affinity.translate(blk, -2 * L, 0)])
    cr = wave().difference(blk); te = wave(.115).difference(wave(.05)).difference(blk); gr = shell.difference(unary_union([wave(), te, blk]))
    uv = lambda V: np.c_[np.minimum(np.abs(V[:, 0]) / L, 1), np.where(V[:, 0] >= 0, 0, .5) + np.clip((4.1 - V[:, 1]) / 3.9, .002, .998) * .5]
    uv2 = lambda V: uv(np.c_[V[:, 0] * 1, V[:, 1]])
    for z in (sbox(-L, 0, 0, 9), sbox(0, 0, L, 9)):
        f = (lambda V: np.c_[np.minimum(np.abs(V[:, 0]) / L, 1), (0 if z.centroid.x > 0 else .5) + np.clip((4.1 - V[:, 1]) / 3.9, .002, .998) * .5])
        for g, c, r in ((gr, GREEN, .22), (cr.intersection(shell), CREAM, .24), (te.intersection(shell), TEAL, .22), (blk.intersection(shell), BLACK, .12)): skin(paint, g.intersection(z), 0, c, r, uv=f)
    # roof cap, scaled in from the top of the cove
    s = np.array(sorted(set(np.round(np.r_[GF[np.abs(GF) < SF], GS, GR[:-1], -GS, -GR[:-1], -SF, SF, L - SR, SR - L], 4)))); s = s[s > -L + .001]; s = np.r_[s, L] if s[-1] < L - .01 else s
    r, n = S(s, np.full(len(s), VT)); k = np.array([1, .9, .7, .4, 0.]); P = np.stack([np.c_[.03 + (r[:, 0] - .03) * (1 - (1 - q) * .22), r[:, 1] + .062 * (1 - q * q), r[:, 2] * q] for q in k]); N = unit(np.stack([np.c_[n[:, 0] * q, np.ones(len(s)), n[:, 2] * q] if q < 1 else n for q in k]))
    V, T = grid(P, wrap_v=True); paint.add(V, T[:, ::-1] if np.cross(V[T[0, 1]] - V[T[0, 0]], V[T[0, 2]] - V[T[0, 0]])[1] < 0 else T, CREAM, .3, N=N.reshape(-1, 3), uv=(.5, .003))
    # window rubbers and reveals
    for g in GLZ: rim(trim, g, [(-.001, .0005), (.004, .0025), (.009, -.004), (.011, -.045)] if g not in (DEST, RNUM) else [(-.001, .0005), (.004, .001), (.006, -.003)], RUB, .5)
    for d in DOORS: rim(trim, d, [(-.012, .0), (-.008, .006), (.006, .004), (.010, -.10)], RUB, .55)
    for g in [*HLS, *TL]: rim(trim, g, [(-.001, .0), (.005, -.004), (.012, -.07)], '#101113', .4)
    for a in ARCH: rim(trim, a.intersection(sbox(-99, .262, 99, 9)), [(-.030, .001), (-.026, .016), (-.004, .017), (.004, -.0), (.006, -.12)], '#141415', .75, vmin=.27)
    rim(trim, outline().buffer(0).difference(unary_union([*ARCH, *[a.buffer(.03) for a in DOORS], *[affinity.translate(a, 0) for a in ()]])).intersection(sbox(-L, 0, L, 2)).buffer(0), [(0, 0), (.01, -.012), (.015, -.03)], '#151617', .7) if 0 else None

LAMP = dict(head=0, drl=1, indL=2, indR=3, tail=4, brake=5, rev=6, side=7, low=8, up=9, cab=10, stop=11, bell=12, btnF=13, btnC=14, warn=15)
def lens(part, lamp, at, r, col, dome=.012, seg=20, dirn=None, rough=.15):
    """round lamp: bezel plus domed lens"""
def lamps(trim, lamp, glass):
    li = lambda k: ((LAMP[k] + .5) / 16, 0)
    for sg in (1, -1):
        h = HL if sg > 0 else mir(HL); skin(trim, h.buffer(.01), -.075, '#1b1d20', .35)
        # twin LED projectors with chrome bezels
        for q, r in ((1.02, .062), (1.235, .062)):
            P, N = S(sg * q, .815, -.045); d = unit(N * .35 + A(1, 0, 0)); M = frame(P, np.cross(A(0, 1, 0), d), A(0, 1, 0)); trim.push(M); lamp.push(M)
            trim.add(*lathe([(r + .012, -.03), (r + .012, .012), (r + .004, .018), (r, .010), (r * .92, -.004)], 28), '#c8ccd0', .16, 1); lamp.add(*lathe([(r * .93, -.006)] + [(r * .93 * math.cos(a), -.004 + .026 * math.sin(a)) for a in np.linspace(0, math.pi / 2, 6)], 28), '#9fb0bb', .05, uv=li('head')); trim.pop(); lamp.pop()
        ds = LineString([(.93, .705), (1.16, .690), (1.42, .765), (1.478, .945)]).buffer(.011, quad_segs=4); ds = ds if sg > 0 else mir(ds); skin(lamp, ds, -.018, '#e8eef2', .2, uv=lambda V: li('drl')); rim(trim, ds, [(0, -.018), (0, -.05)], '#222', .5)
        ia = LineString([(.95, .905), (1.28, .955), (1.42, .958)]).buffer(.012, quad_segs=4); ia = ia if sg > 0 else mir(ia); skin(lamp, ia, -.018, '#c9722a', .25, uv=lambda V: li('indR' if sg > 0 else 'indL')); rim(trim, ia, [(0, -.018), (0, -.05)], '#222', .5)
        skin(glass, h.buffer(-.004), -.004, '#dfe8ee', .04, raw=.10)
        # rear stack
        t = TL[0] if sg > 0 else TL[1]; skin(trim, t.buffer(.01), -.02, '#0c0d0e', .35)
        for v, k, c in ((1.52, 'side', '#7d0b0b'), (1.355, 'brake', '#8c0c0c'), (1.19, 'tail', '#8c0c0c'), (1.025, 'indL' if sg > 0 else 'indR', '#b85a12'), (.865, 'rev', '#c9ced2')):
            P, N = S(L + sg * 1.075, v, -.012); M = frame(P, np.cross(A(0, 1, 0), N), A(0, 1, 0)); trim.push(M); lamp.push(M); r = .062 if k != 'side' else .05
            trim.add(*lathe([(r + .010, -.01), (r + .010, .008), (r + .003, .013), (r, .008)], 24), '#191a1c', .3)
            lamp.add(*lathe([(r, .006), (r * .97, .014), (r * .8, .021), (r * .5, .0245), (0, .026)], 24), c, .18, uv=li(k))
            if k in ('brake', 'tail', 'indL', 'indR'):
                for q in range(7): a = q * 2.4; rr = r * .8 * math.sqrt((q + .5) / 7); lamp.add(*lathe([(.0075, .018), (.006, .027), (0, .029)], 6) if 0 else (lathe([(.0075, .0), (0, .005)], 5)[0] + A(rr * math.cos(a), rr * math.sin(a), .0245 - .012 * (rr / r) ** 2), lathe([(.0075, .0), (0, .005)], 5)[1]), c, .1, uv=li(k))
            trim.pop(); lamp.pop()
        # side markers, side repeaters, roof markers, reflectors
        for x in (3.62 if sg > 0 else 2.0, 1.2, -.2 if sg > 0 else -1.15, -1.7, -3.7, -4.95):
            q = fl(x - .05, x + .05, .565, .60, sg, .015); skin(lamp, q, .008, '#a8561a', .2, uv=lambda V: li('side')); rim(trim, q, [(-.004, 0), (-.003, .006), (0, .009)], '#111', .5)
        q = fl(3.33, 3.45, .92, .985, sg, .03) if sg < 0 else fl(4.66, 4.78, 1.02, 1.085, sg, .03); skin(lamp, q, .010, '#b9651f', .15, uv=lambda V: li('indR' if sg > 0 else 'indL')); rim(trim, q, [(-.006, 0), (-.004, .008), (0, .011)], '#111', .5)
        q = affinity.translate(rrect(sg * 1.075 - .03, 3.74, sg * 1.075 + .03, 3.80, .02), L); skin(lamp, q, .008, '#8c0c0c', .2, uv=lambda V: li('side')); rim(trim, q, [(-.004, 0), (0, .009)], '#111', .5)
        q = affinity.translate(rrect(sg * .87 - .05, .60, sg * .87 + .05, .66, .008), L); skin(trim, q, .004, '#7a0e0e', .25)
    q = affinity.translate(rrect(-.18, 3.83, .18, 3.865, .012), L); skin(lamp, q, .008, '#8c0c0c', .2, uv=lambda V: li('brake')); rim(trim, q, [(-.004, 0), (0, .009)], '#111', .5)
def glazing(glass):
    """alpha is opacity; the game adds reflections on top"""
    T1, T2 = '#0c1614', '#0a1210'
    for g in [*UP, *LO, RW]: skin(glass, g.buffer(-.008), -.006, T1, .03, raw=.62)
    for g in (UWS,): skin(glass, g.buffer(-.008), -.006, T1, .03, raw=.30)
    for g in (DEST, RNUM, *SBL.values()): skin(glass, g.buffer(-.005), -.004, T2, .03, raw=.22)
    skin(glass, DW.buffer(-.008), -.006, T1, .03, raw=.20)
def windscreen(p): 
    b = WS.bounds; skin(p, WS.buffer(-.008), -.006, '#0c1614', .03, raw=.12, uv=lambda V: np.c_[(V[:, 0] - b[0]) / (b[2] - b[0]), (V[:, 1] - b[1]) / (b[3] - b[1])])
def fittings(trim, detail):
    # grilles
    def louvre(g, n, s0, s1, v0, v1, off=-.03):
        skin(trim, g.buffer(.01), -.06, '#050505', .8)
        for v in np.linspace(v0, v1, n):
            ss = np.linspace(s0, s1, 9); p, _ = S(ss, np.full(9, v), -.004); q, _ = S(ss, np.full(9, v + .022), -.034); r, _ = S(ss, np.full(9, v - .007), -.004); V, T = grid(np.stack([q, p, r])); trim.add(V, T, '#17181a', .55); trim.add(V, T[:, ::-1], '#0b0c0d', .7)
    louvre(GRL, 9, L - .73, L + .73, .55, .80); louvre(FGR, 4, -.71, .71, .355, .45)
    for g in SGR: b = g.bounds; louvre(g, 11, b[0] + .01, b[2] - .01, b[1] + .03, b[3] - .04)
    for g in [GRL, *SGR, FGR]: rim(trim, g, [(-.012, .0), (-.010, .005), (.004, .005), (.006, -.068)], '#121314', .5)
    # bumper insert line, tow eye covers, roof pods, underside, wheel boxes
    skin(trim, rrect(-1.55, .50, 1.55, .535, .012), .003, '#101112', .6); skin(trim, affinity.translate(rrect(-1.2, .44, 1.2, .475, .012), L), .003, '#101112', .6)
    m = outline(); s = np.linspace(-L, L, 90)[:-1]; a = S(s, np.full(89, .30), -.02)[0]; b = S(s, np.full(89, .285), -.03)[0]; aw = (np.abs(np.abs(b[:, 0]) - 2.8) < .62) & (np.abs(b[:, 2]) > 1); b[aw, 2] = np.sign(b[aw, 2]) * .66; c = np.c_[a[:, 0] * .5, np.full(89, .30), np.zeros(89)]
    V, T = grid(np.stack([b, np.c_[c[:, 0], np.full(89, .28), c[:, 2]]]), wrap_v=True); trim.add(V, T[:, ::-1] if unit(np.cross(V[T[0, 1]] - V[T[0, 0]], V[T[0, 2]] - V[T[0, 0]]))[1] > 0 else T, '#0a0a0a', .95)
    for x in (AXF, AXR):
        for sg in (1, -1):
            a = np.radians(np.linspace(-8, 188, 22)); o = np.stack([np.c_[x + .60 * np.cos(a), .49 + .60 * np.sin(a), np.full(22, z)] for z in (sg * 1.262, sg * .66)]); V, T = grid(o); trim.add(V, T if sg < 0 else T[:, ::-1], '#0b0b0b', .95)
            p = Polygon([(x + .60 * math.cos(t), .49 + .60 * math.sin(t)) for t in a]); V, T = fill(p); trim.add(np.c_[V, np.full(len(V), sg * .66)], T if sg > 0 else T[:, ::-1], '#080808', .95)
        trim.add(*tube([(x, .20 if x > 0 else .40, -.8), (x, .20 if x > 0 else .40, .8)], .07, 8), '#0f0f0f', .9)
    for x, w in ((-3.6, 1.5), (1.4, 1.1)): trim.add(*rbox((w, .10, 1.2), .04, 2, (x, 4.30, 0)), '#e4dcc4', .5)
    # number plates
    for z in (1,): 
        P, N = S(0, .615, .006); trim.push(frame(P, np.cross(A(0, 1, 0), N), A(0, 1, 0))); trim.add(*plate(rrect(-.265, -.058, .265, .058, .01), .004, .001), '#eceae2', .3); trim.pop()
        P, N = S(L, .98, .006); trim.push(frame(P, np.cross(A(0, 1, 0), N), A(0, 1, 0))); trim.add(*plate(rrect(-.265, -.058, .265, .058, .01), .004, .001), '#e2b40c', .3); trim.pop()
    # rain gutters over the doors, exterior door buttons and camera pods, engine cover hinges
    for d in DOORS: b = d.bounds; skin(trim, sbox(b[0] - .03, 2.385, b[2] + .03, 2.405), .012, '#0f1011', .5); rim(trim, sbox(b[0] - .03, 2.385, b[2] + .03, 2.405), [(0, 0), (0, .012)], '#0f1011', .5)
    for q in (-.7, 0, .7): P, N = S(L + q, 1.80, .012); trim.add(*rbox((.03, .035, .12), .008, 1, P), '#101112', .5)
    for x, sd in ((4.9, 1), (-4.6, 1), (4.9, -1), (-4.6, -1)): P, N = S(X(x, sd), 2.86, .02); trim.add(*rbox((.09, .055, .06), .02, 2, P), '#1a1b1d', .4)
MIRR = {}
def mirrors(arms, lamp, trim):
    eye = A(*EYE)
    for key, c, arm in (('L', A(5.78, 2.02, -1.37), [(5.14, 2.70, -1.02), (5.38, 2.78, -1.12), (5.68, 2.72, -1.29), (5.815, 2.56, -1.37), (5.815, 2.20, -1.37)]), ('R', A(5.20, 1.93, 1.52), [(4.84, 2.62, 1.24), (4.96, 2.68, 1.36), (5.14, 2.62, 1.49), (5.23, 2.46, 1.52), (5.23, 2.10, 1.52)])):
        n = unit(unit(eye - c) + unit(A(-1, -.02, 0))); M = frame(c, np.cross(A(0, 1, 0), n), A(0, 1, 0)); w, h = .115, .215
        arms.add(*tube(bez(arm, 6), .019, 10), '#101112', .45); trim.push(M)
        # housing: superellipse shell, deeper at the back
        a = np.linspace(0, 2 * math.pi, 41)[:-1]; se = np.c_[np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .45, np.sign(np.sin(a)) * np.abs(np.sin(a)) ** .45]
        P = np.stack([np.c_[se * [(w + .017) * k, (h + .017) * k], np.full(40, z)] for k, z in ((.93, -.004), (.985, .010), (1, .0), (1, -.02), (.96, -.055), (.80, -.085), (.45, -.10), (0, -.102))]); V, T = grid(P, wrap_v=True); trim.add(V, T, '#0e0f10', .38); V, T = fill(Polygon(np.c_[se * [(w + .017) * .94, (h + .017) * .94]])); trim.add(np.c_[V, np.full(len(V), -.003)], T, '#050505', .6); trim.pop()
        lamp.push(M); lamp.add(*plate(rrect(-.05, -.222, .05, -.205, .006), .012, .003), '#b9651f', .2, uv=((LAMP['indL' if key == 'L' else 'indR'] + .5) / 16, 0)); lamp.pop()
        MIRR[key] = dict(m=M.T.reshape(-1).round(6).tolist(), w=2 * w + .010, h=2 * h + .010)
def wheel(part, dual):
    """outer face towards local +Z, hub at the origin"""
    R, w = WHEEL_R, .14; tw = [(.300, .118), (.330, .135), (.385, .143), (.440, .140), (.462, .130), (.474, .112), (R, .095)]
    tr = [(R, .095), (R, .072), (R - .012, .070), (R - .012, .060), (R, .058), (R, .024), (R - .012, .022), (R - .012, .012), (R, .010)]
    prof = tw + tr[1:] + [(r, -z) for r, z in reversed(tr)] + [(r, -z) for r, z in reversed(tw[:-1])]; V, T = lathe(prof, 48); part.add(V, T[:, ::-1], '#131313', .92, deg=30)
    part.add(*(lambda V, T: (V, T[:, ::-1]))(*lathe([(.392, .1445), (.398, .1475), (.404, .1445)], 48)), '#1a1a1a', .85)
    if dual: V, T = lathe([(.30, .118), (.40, .143), (.455, .13), (R, .095), (R, -.095), (.455, -.13), (.40, -.143), (.30, -.118)], 24); part.add(V + A(0, 0, -.32), T[:, ::-1], '#101010', .95, deg=30)
    st = '#8f9394'; dz = -.075 if dual else .085                       # rear hubs sit deep in the rim, front hubs stand proud
    part.add(*(lambda V, T: (V, T[:, ::-1]))(*lathe([(.262, dz * .3), (.262, .085), (.275, .108), (.292, .122), (.303, .124), (.306, .112)], 48)), st, .42, 1)
    # disc with ten hand holes
    holes = unary_union([affinity.rotate(affinity.scale(Point(.212, 0).buffer(.021, quad_segs=5), 1, 1.25), i * 36, origin=(0, 0)) for i in range(10)]); d = Point(0, 0).buffer(.264, quad_segs=12).difference(holes); V, T = fill(d, np.linspace(-.26, .26, 13), np.linspace(-.26, .26, 13)); r = np.hypot(*V.T); part.add(np.c_[V, dz * np.clip((.262 - r) / .09, 0, 1) ** .7 + dz * .0 + .3 * dz * np.clip(1 - (.262 - r) / .09, 0, 1)], T, st, .45, 1)
    for q in polys(holes):
        r0 = rings(q)[0]; V = np.stack([np.c_[r0, np.full(len(r0), z)] for z in (dz * .95, dz * .95 - .03)]); V, T = grid(V, wrap_v=True); part.add(V, T, '#2a2b2c', .6, 1)
    V, T = lathe([(.0, dz - .12), (.262, dz - .12)][::-1], 24); part.add(V, T, '#050505', .9); V, T = lathe([(.262, -.10 + min(dz, 0)), (.262, .02)], 36); part.add(V, T[:, ::-1][:, ::-1], '#3a3b3c', .6, 1)
    for i in range(10): a = i * math.pi / 5 + .15; V, T = lathe([(.0165, 0), (.0165, .022), (.012, .030), (0, .031)], 6); part.add(V + A(.1675 * math.cos(a), .1675 * math.sin(a), dz), T, '#b8772a' if i % 1 else '#a9acad', .35, 1, deg=25)
    hb = [(.125, dz), (.122, dz + .035), (.112, dz + .05), (.085, dz + .055), (.080, dz + .085), (.070, dz + .095), (0, dz + .097)] if not dual else [(.132, dz), (.130, dz + .11), (.118, dz + .125), (.075, dz + .128), (.070, dz + .14), (0, dz + .142)]
    part.add(*lathe(hb, 28), '#1d2422', .5); 
    for i in range(8): a = i * math.pi / 4; V, T = lathe([(.008, 0), (.008, .008), (0, .010)], 6); part.add(V + A(.099 * math.cos(a), .099 * math.sin(a), dz + (.052 if not dual else .126)), T, '#8a8d8f', .4, 1, deg=25)
def leaf(frm, gl, w, inner):
    """one door leaf, centred on the origin, outside towards +Z"""
    h0, h1 = .325, 2.355; o = rrect(-w / 2, h0, w / 2, h1, .05); g = rrect(-w / 2 + .042, h0 + .10, w / 2 - .042, h1 - .05, .055); frm.add(*(lambda V, T: (V - A(0, 0, .016), T))(*plate(o.difference(g), .032, .006, back=True)), '#0b0c0d', .35)
    V, T = fill(g.buffer(.004)); n = np.tile([0, 0, 1.], (len(V), 1)); gl.add(np.c_[V, np.full(len(V), .006)], T, '#0c1614', .03, N=n); gl.C[-1][..., 3] = .24
    frm.add(*rbox((.022, h1 - h0 - .04, .05), .009, 2, (inner * (w / 2 + .003), (h0 + h1) / 2, 0)), '#121212', .8)                 # meeting rubber
    frm.add(*tube(fillet([(inner * (-w / 2 + .10), .95, -.018), (inner * (-w / 2 + .10), .95, -.075), (inner * (-w / 2 + .10), 1.75, -.075), (inner * (-w / 2 + .10), 1.75, -.018)], .05), .0155, 10), '#e8b50e', .38)
    frm.add(*tube(fillet([(inner * (-w / 2 + .10), 1.05, -.075), (inner * (w / 2 - .08), 1.28, -.075), (inner * (w / 2 - .08), 1.28, -.018)], .05), .014, 10), '#e8b50e', .38)
    for y in (.52, .56): frm.add(*rbox((w - .1, .006, .004), .001, 1, (0, y, .0085)), '#c9c9c4', .5)
def wiper(part, l, blade):
    """parked pointing up from the pivot (local +Y), blade towards +Z out of the glass"""
    part.add(*lathe([(.030, -.02), (.030, .018), (.020, .030), (0, .032)], 16), '#0e0e0f', .45); part.add(*tube([(0, 0, .022), (0, l * .25, .040), (0, l * .98, .040)], [.012, .010, .0065], 8), '#111112', .4)
    y0, y1 = l - blade * .55, l + blade * .45; part.add(*tube([(.012, y0, .018), (.012, (y0 + y1) / 2, .028), (.012, y1, .018)], .0055, 6), '#131313', .5); part.add(*rbox((.006, blade, .016), .002, 1, (.012, (y0 + y1) / 2, .010)), '#050505', .9); part.add(*rbox((.022, .07, .02), .005, 1, (.008, l, .034)), '#111', .5)
def caster(p):
    """plain shell with the openings cut out: drawn only into the shadow map, so sun falls through the windows in every view"""
    global GF, GS, GR, GV, GVS; k = GF, GS, GR, GV, GVS; GF, GR = GF[::3], GR[::3]; GV = GVS = np.array([V1, V1 + .2, V1 + .38])
    g = outline().difference(unary_union([h.simplify(.02) for h in polys(HOLES)])); skin(p, g, -.02, '#000')
    GF, GS, GR, GV, GVS = k; s = np.linspace(-L, L, 41)[:-1]; r, _ = S(s, np.full(40, VT), -.02); V, T = grid(np.stack([r, np.c_[r[:, 0] * .8, r[:, 1] + .05, r[:, 2] * 0]]), wrap_v=True); p.add(V, T, '#000')
    V, T = grid(np.stack([np.c_[r[:, 0], np.full(40, 2.33), r[:, 2]], np.c_[r[:, 0] * .8, np.full(40, 2.33), r[:, 2] * 0]]), wrap_v=True); p.add(V, T, '#000')
def lod(p):
    """under 5k triangles, one material, linear vertex colours, no texture: livery, glazing, doors, lamps, adverts, wheels, mirrors"""
    global GF, GS, GR, GV, GVS; k = GF, GS, GR, GV, GVS; a = np.array([0, .7, 1.05, 1.3, 1.5, 1.68]); GF = np.r_[-a[:0:-1], a]; GR = L - np.array([1.2, 1.05, .9, 0])[:]; GV = GVS = np.r_[1.7, 3.0, 3.5, V1, V1 + .34 * np.array([.35, .7, 1.05, 1.40])]
    q = lambda g, t=.012: unary_union([h.simplify(t) for h in polys(g)]); two = lambda g: unary_union([g, affinity.translate(g, -2 * L, 0), affinity.translate(g, 2 * L, 0)])
    sh = outline().simplify(.004).difference(unary_union([q(h, .03) for h in ARCH])); win = q(unary_union([UWS, WS, *UP, *LO, DW, *[d.buffer(-.05) for d in DOORS]]), .02); win = win.difference(unary_union([sbox((d.bounds[0] + d.bounds[2]) / 2 - .03, 0, (d.bounds[0] + d.bounds[2]) / 2 + .03, 3) for d in DOORS])); win = two(unary_union([win, q(RW, .02)]))
    trimk = two(unary_union([rrect(-1.6, 1.02, 1.6, 2.93, 0), sbox(float(X(4.62)), 2.95, float(X(-4.84)), 3.81), sbox(-float(X(-4.84)), 2.95, -float(X(4.62)), 3.81), sbox(-1.62, 2.96, 1.62, 3.84), *[q(d.buffer(.03), .02) for d in DOORS], *[sbox(*g.buffer(.03).bounds) for g in (*LO, DW, *TL, RNUM, GRL, FGR)]]))
    x1, x2 = float(X(2.42)), float(X(-.30, -1)); ads = [(sbox(x1 - 1.976, 2.425, x1 + 1.976, 2.805), '#a02a20'), (sbox(x2 - 1.67, 2.36, x2 + 1.67, 2.86), '#e6dcc4'), (sbox(L - .6, 1.17, L + .6, 1.71), '#f0c23a')]; adu = two(unary_union([g for g, _ in ads])); lam = [(q(HL, .02), '#cfd6da'), (q(mir(HL), .02), '#cfd6da'), *[(g.buffer(-.02).simplify(.03), '#8c0c0c') for g in TL], (sbox(-.265, .557, .265, .673), '#e6e4dc'), (sbox(L - .265, .922, L + .265, 1.038), '#e2b40c'), (sbox(-1.02, 2.53, 1.02, 2.85), '#2a1604'), (sbox(L - .31, 2.465, L + .31, 2.755), '#2a1604')]; lu = two(unary_union([g for g, _ in lam])); cw = wave().simplify(.02)
    rest = sh.difference(unary_union([win, trimk, adu, lu])); skin(p, rest.intersection(cw), 0, CREAM, .3); skin(p, rest.difference(cw), 0, GREEN, .28); skin(p, trimk.intersection(sh).difference(unary_union([win, lu, adu])), 0, '#08090a', .2); skin(p, win.intersection(sh).difference(adu), 0, '#12181b', .05)
    for g, c in ads + lam: skin(p, g, 0, c, .35)
    s = np.unique(np.round(np.r_[GF, X(4.5), X(0), X(-4.9), -X(4.5), -X(0), -X(-4.9), GR, -GR], 3)); s = s[s > -L + .01]; r, _ = S(s, np.full(len(s), VT)); V, T = grid(np.stack([r, np.c_[r[:, 0] * .8, r[:, 1] + .06, r[:, 2] * 0]]), wrap_v=True); p.add(V, T if np.cross(V[T[0, 1]] - V[T[0, 0]], V[T[0, 2]] - V[T[0, 0]])[1] > 0 else T[:, ::-1], CREAM, .3)
    GF, GS, GR, GV, GVS = k
    for x0, x1 in ((-5.2, -3.4), (-2.2, 2.2), (3.4, 4.85)): p.add(*rbox((x1 - x0, .02, 2.2), 0, 1, ((x0 + x1) / 2, .30, 0)), '#050505', .9)
    for x in (AXF, AXR):
        V = np.array([(x + .6 * math.cos(t), .49 + .6 * math.sin(t), z) for t in np.linspace(-.2, math.pi + .2, 9) for z in (-1.262, 1.262)]).reshape(9, 2, 3); V, T = grid(V); [p.add(V, t, '#060606', .95) for t in (T, T[:, ::-1])]
        for sg in (1, -1):
            p.push(T_(x, WHEEL_R, sg * 1.06) @ (np.eye(4) if sg > 0 else R_('y', 180))); V, T = lathe([(WHEEL_R, -.14), (WHEEL_R, .10), (.45, .135), (.31, .14)], 18); p.add(V, T, '#131313', .9); d = .085 if x > 0 else -.075; V, T = lathe([(.31, .14), (.27, .09), (.25, d), (.13, d)], 18); p.add(V, T, '#74787a', .45); V, T = lathe([(.13, d), (.12, d + .09), (0, d + .1)][::1], 10); p.add(V, T, '#1a201e', .5); p.pop()
    for key, sg in (('L', -1), ('R', 1)): m = MIRR[key]['m']; p.add(*rbox((.09, .46, .24), .02, 1, m[12:15]), '#0c0c0d', .4); p.add(*tube([(5.0, 2.66, sg * 1.1), (m[12] - .1, 2.72, m[14]), (m[12], 2.55, m[14]), (m[12], 2.2, m[14])], .02, 4), '#0c0c0d', .4)

def wipers():
    """pivot frames (local y up the glass, z out of it), tilted to suit the part of the glass each blade covers"""
    r = []
    for z, zn in ((-.28, -1.0), (.94, .35)):
        P, _ = S(ZF(z), 1.012 if z < 0 else 1.045, .022); _, n = S(ZF(zn), 1.6); m = frame(P, np.cross(A(0, 1, 0), n), A(0, 1, 0)); r.append(m.T.reshape(-1).round(5).tolist())
    return r

import bus_decal
LED = dict(front=(0, 0, 200, 32), side=(0, 34, 84, 16), rear=(90, 34, 60, 28), saloon=(0, 64, 160, 16)); LEDW, LEDH = 256, 96
def ledrect(k): x, y, w, h = LED[k]; return lambda a, b: np.c_[(x + a * w) / LEDW, (y + (1 - b) * h) / LEDH]       # a left to right, b upwards
def displays(led, trim):
    for k, sc, v0, v1, hw, g in (('front', 0, 2.527, 2.853, 1.02, DEST), ('rear', L, 2.465, 2.755, .31, RNUM), ('side', None, 2.43, 2.59, .42, SBL[1]), ('side', None, 2.43, 2.59, .42, SBL[-1])):
        if sc is None: b = g.bounds; sc = (b[0] + b[2]) / 2
        f = ledrect(k); skin(led, sbox(sc - hw, v0, sc + hw, v1), -.035, '#fff', .5, uv=lambda V: f(np.clip(.5 - (V[:, 0] - sc) / (2 * hw), 0, 1), np.clip((V[:, 1] - v0) / (v1 - v0), 0, 1)))
        skin(trim, g.buffer(.02).difference(sbox(sc - hw, v0, sc + hw, v1)), -.034, '#050505', .7)
def decals(p):
    LY = bus_decal.layout()
    def put(k, s, v, sc=1., off=.0012, rough=.35):
        x, y, a, b, w, h = LY[k]; w, h = w * sc, h * sc; skin(p, sbox(s - w / 2, v - h / 2, s + w / 2, v + h / 2), off, '#fff', rough, uv=lambda V: np.c_[(x + np.clip(.5 - (V[:, 0] - s) / w, 0, 1) * a) / bus_decal.W, (y + np.clip(.5 - (V[:, 1] - v) / h, 0, 1) * b) / bus_decal.H])
    X1, X2 = lambda x: float(X(x, 1)), lambda x: float(X(x, -1))
    put('tea', X1(-3.35 + 5.0), 2.62, .98) if 0 else put('tea', X1(-3.45), 2.61, .46) if 0 else None
    put('estate', X2(-.30), 2.615, 1); put('tea', X1(2.42), 2.615, .76); put('radio', L, 1.44)
    put('logo', X1(-.55), .92); put('logo', X2(1.85), .985, .8); put('logoG', L, 2.17); put('logo', ZF(0), .87, .62)
    put('fleet', ZF(-.62), .60, .8); put('fleet', X1(3.9), 1.03, .8); put('fleet', X2(-1.35), 1.0, .8); put('fleetG', L - .80, 2.62, .8)
    put('plateF', 0, .615, 1, .0125); put('plateF', L, .98, 1, .0125); put('legal', X2(1.42), .50); put('give', L + .72, 2.62)
    put('clean', X1(-3.6), 2.62, 1.); put('clean', X2(-3.75), 2.62, 1.); put('web', X1(-.55), .74, .8)
    put('push', X2(4.83), 1.34, .8, .004); put('cctv', X2(4.86), 1.10, .7, .002); put('chair', X2(.52), 1.02, .8); put('clear', X2(3.43 - .32), 1.14, .7) if 0 else None; put('noentry', X2(-1.14), 1.22, .8)
    put('exit', L, 3.09, .8, .002) if 0 else None; put('finger', L + .55, .66 + .32, .0001) if 0 else put('finger', X1(-4.2), 1.27, .7, .0008); put('tyre', X1(2.8), 1.112); put('tyre', X2(2.8), 1.112); put('tyre', X1(-2.8), 1.112); put('tyre', X2(-2.8), 1.112); put('fuel', X1(-3.17), .89)

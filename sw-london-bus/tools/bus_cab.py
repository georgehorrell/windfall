"""The driver's cab. Grained mouldings (cabtex, uv in 0.25 m tiles), smooth parts (cab), legends and marks (cabdecal), lit buttons (cablamps), clear screen (cabglass), live canvases (cluster, etm), moving parts (steer, pedal, bird)."""
from bus_lib import *
from bus_spec import *
import bus_ext as E, bus_cabdecal as D
from bus_ext import S, X, ZF, SF, skin, rim, L
from bus_int import plan, slab, wall, li, cab_ceiling
BLK, GRY, MID, SOFT = '#2a2c2d', '#454a4d', '#2b2f32', '#24272a'
EYEV = A(*EYE)
class Cab:
    def __init__(s): 
        for n in 'cabtex cab cabdecal cablamps cabglass cluster etm steer pedal bird cabroof'.split(): setattr(s, n, Part(n, n))
        s.parts = [getattr(s, n) for n in 'cabtex cab cabdecal cablamps cabglass cluster etm steer pedal bird cabroof'.split()]; s.LY = D.layout()
    def g(s, V, T, col=BLK, rough=.62, deg=38):
        """grained moulding with box-projected uv"""
        p = s.cabtex; p.add(V, T, col, rough, deg=deg); P, N = p.P[-1], p.N[-1].mean(1); a = np.abs(N).argmax(1); I = np.array([[2, 1], [0, 2], [0, 1]])[a]; p.U[-1] = np.take_along_axis(P, np.repeat(I[:, None], 3, 1), 2) / .12
    def push(s, m): [q.push(m) for q in s.parts]
    def pop(s): [q.pop() for q in s.parts]
    def dec(s, k, w=None, h=None, x=0, y=0, z=.0006, rot=0, col='#fff', rough=.55, sub=1):
        """decal in the local xy plane"""
        a, b, c, d = s.LY[k]; w = w or h * c / d; h = h or w * d / c; r = math.radians(rot); q = np.array([(-1, -1), (1, -1), (1, 1), (-1, 1)]) / 2 * (w, h); q = q @ np.array([[math.cos(r), math.sin(r)], [-math.sin(r), math.cos(r)]]); V = np.c_[q + (x, y), np.full(4, z)]
        s.cabdecal.add(V, [(0, 1, 2), (0, 2, 3)], col, rough, N=np.tile([0, 0, 1.], (4, 1)), uv=np.array([(a, b + d), (a + c, b + d), (a + c, b), (a, b)]) / (D.W, D.H))
    def button(s, x, y, icon=None, w=.026, h=.021, lamp=None, lc='#2fae5a', col='#17191b', dome=False):
        if dome:
            s.cab.add(*lathe([(w * .62, 0), (w * .62, .005), (w * .52, .007)], 24), '#5c6062', .3, 1) if 0 else None
            V, T = lathe([(w * .66, 0), (w * .66, .004), (w * .56, .0075), (w * .5, .0075), (w * .5, .004)], 24); s.cab.add(V + A(x, y, 0), T, '#8c9193', .28, 1); V, T = lathe([(w * .5, .004), (w * .47, .010), (w * .3, .0125), (0, .0132)], 20); (s.cablamps if lamp else s.cab).add(V + A(x, y, 0), T, lc, .35, uv=li(lamp) if lamp else None)
            if icon: s.dec(icon, h=w * .5, x=x, y=y, z=.0137)
            return
        s.cab.add(*rbox((w + .004, h + .004, .004), .001, 1, (x, y, .001)), '#0a0b0c', .5); V, T = rbox((w, h, .010), .0022, 2, (x, y, .005)); V = V.copy(); V[:, 2] += np.where(V[:, 2] > .004, (V[:, 1] - y) * .10, 0); s.cab.add(V, T, col, .42)
        if icon: s.dec(icon, h=h * .74, x=x, y=y + .0005, z=.0112)
        if lamp: s.cablamps.add(*rbox((w * .3, .002, .001), 0, 1, (x, y - h * .40, .0102)), lc, .4, uv=li(lamp))
    def screw(s, x, y, z=0, r=.0045): V, T = lathe([(r, 0), (r * .8, .002), (0, .0024)], 8); s.cab.add(V + A(x, y, z), T, '#4c5052', .4, 1)

def dash(c):
    B = bez([(4.24, .085), (4.42, .095), (4.59, .165), (4.70, .32), (4.745, .62), (4.70, .92), (4.58, 1.045), (4.38, 1.10), (4.08, 1.128), (3.72, 1.135)], 5); n = len(B); t = np.linspace(0, 1, n)
    d = np.gradient(B, axis=0); nn = unit(np.c_[-d[:, 1], d[:, 0]]) ; nn = nn * np.sign((nn * (B - [EYEV[0], EYEV[2]])).sum(1))[:, None]
    Y = np.interp(t, np.linspace(0, 1, 10), [1.555, 1.58, 1.605, 1.615, 1.612, 1.615, 1.595, 1.48, 1.315, 1.31]); Y = np.convolve(np.pad(Y, 3, mode='edge'), np.ones(7) / 7, 'valid')
    inner = [(.022, .004), (.006, .003), (-.006, -.006), (-.016, -.022), (-.060, -.105), (-.104, -.172), (-.118, -.182), (-.128, -.196), (-.126, -.215), (-.104, -.235), (.02, -.36), (.06, -.62), (.06, -.94)]
    P = np.stack([np.c_[B[:, 0] + nn[:, 0] * o, np.maximum(Y + h, CABFLOOR), B[:, 1] + nn[:, 1] * o] for o, h in inner], 1); V, T = grid(P); nrm = np.cross(V[T[0, 1]] - V[T[0, 0]], V[T[0, 2]] - V[T[0, 0]]); T = T if np.dot(nrm, A(0, 1, 0)) > 0 else T[:, ::-1]; k = np.tile(np.arange(len(inner)), n); c.g(V, T, np.where((k > 3)[:, None] & (k < 6)[:, None], srgb('#323536'), np.where((k > 9)[:, None], srgb('#2c3033'), srgb(BLK))), .60, deg=50)
    # top deck, falling to the foot of the windscreen
    o_s = np.interp(t, [0, .11, .22, .33, .44, .56, .67, .78, .89, 1], [ZF(.045), ZF(.10), ZF(.22), ZF(.42), ZF(.64), ZF(.90), 1.36, float(SF + .10), float(X(4.08)), float(X(3.72))]); o_v = np.interp(t, [0, .5, .67, .72, .82, .9, 1], [1.10, 1.13, 1.20, 1.185, 1.19, 1.335, 1.335]); O, _ = S(o_s, o_v, -.05); a = np.c_[B[:, 0] + nn[:, 0] * .022, Y + .004, B[:, 1] + nn[:, 1] * .022]
    w = np.linspace(0, 1, 9); w = np.r_[0, .05, w[1:]]; P = np.stack([a + (O - a) * A(q, 0, q) + A(0, 1, 0) * ((O - a)[:, 1:2] * (q ** 1.7)) for q in w], 1); V, T = grid(P); nrm = np.cross(V[T[len(T) // 4, 1]] - V[T[len(T) // 4, 0]], V[T[len(T) // 4, 2]] - V[T[len(T) // 4, 0]]); c.g(V, T if nrm[1] > 0 else T[:, ::-1], BLK, .74, deg=60)
    # end panel on the gangway side, with a yellow grab edge
    e = np.r_[[[4.24, CABFLOOR - .39, .085]], P[0]]; e = P[0]; G = np.stack([e, e * A(1, 0, 1) + A(0, .33, 0)], 1); V, T = grid(G); c.g(V, T, GRY, .6); c.g(V, T[:, ::-1], GRY, .6)
    c.cab.add(*tube(np.r_[[P[0][0] + A(-.01, -.02, -.012)], P[0][1::2] + A(0, .004, -.012)], .011, 8), '#e6b20c', .38)
    # vents along the top deck
    for z0 in (.36, .62, .88):
        for i in range(9):
            q = np.array([4.97 + .02 * (1 - abs(z0 - .62)), 0, z0 - .08 + i * .02]); 
            j = np.argmin(np.abs(B[:, 1] - q[2]) + (t > .62) * 9); f = np.clip((q[0] - a[j, 0]) / (O[j, 0] - a[j, 0]), 0, 1); y = a[j, 1] + (O[j, 1] - a[j, 1]) * f ** 1.7; c.cab.add(*rbox((.055, .006, .008), .002, 1, (q[0], y + .002, q[2])), '#070808', .7)
    return B, nn, Y, a, O
def topy(ctx, x, z):
    B, nn, Y, a, O = ctx; t = np.linspace(0, 1, len(B)); j = np.argmin(np.abs(a[:, 2] + (O[:, 2] - a[:, 2]) * .4 - z) + (t > .62) * 9); f = np.clip((x - a[j, 0]) / (O[j, 0] - a[j, 0]), 0, 1); return a[j, 1] + (O[j, 1] - a[j, 1]) * f ** 1.7
def facing(o, tilt, yaw=0):
    """panel frame at o: local z towards the driver tilted up by `tilt` degrees, x to the driver's right. yaw > 0 turns it towards the driver's left"""
    y, a = math.radians(yaw), math.radians(tilt); n = A(-math.cos(a) * math.cos(y), math.sin(a), -math.cos(a) * math.sin(y)); return frame(o, np.cross(A(0, 1, 0), n), A(0, 1, 0))
EXTRA = {}
def binnacle(c):
    """hooded instrument pod: a deep surround, the live dial plate, chromed rings and a clear cover"""
    M = facing((4.728, 1.668, .62), 24); c.push(M); w, h = .205, .083
    a = np.linspace(0, 2 * math.pi, 57)[:-1]; p = .34; se = np.c_[np.sign(np.cos(a)) * np.abs(np.cos(a)) ** p, np.sign(np.sin(a)) * np.abs(np.sin(a)) ** p]
    up = np.clip(se[:, 1], 0, 1); ring = lambda k, z, ex=0, hood=0: np.c_[se[:, 0] * (w + k), se[:, 1] * (h + k) + hood * up * .008, np.full(56, z) + hood * up * .046]
    P = np.stack([ring(-.012, -.012), ring(-.007, .004), ring(-.002, .020, hood=.7), ring(.006, .028, hood=1), ring(.016, .026, hood=1), ring(.024, .010, hood=.9), ring(.032, -.030, hood=.4), ring(.036, -.11)]); V, T = grid(P, wrap_v=True); n = np.cross(V[T[56 * 3, 1]] - V[T[56 * 3, 0]], V[T[56 * 3, 2]] - V[T[56 * 3, 0]]); c.g(V, T if n[2] > 0 else T[:, ::-1], BLK, .58, deg=60)
    q = A((-w + .010, -h + .010), (w - .010, -h + .010), (w - .010, h - .010), (-w + .010, h - .010)); c.cluster.add(np.c_[q, np.full(4, -.010)], [(0, 1, 2), (0, 2, 3)], '#fff', .5, N=np.tile([0, 0, 1.], (4, 1)), uv=[(0, 1), (1, 1), (1, 0), (0, 0)])
    for x, r in ((-.128, .062), (.128, .062)): V, T = lathe([(r + .004, -.009), (r + .0035, -.004), (r + .001, -.0035), (r - .001, -.009)], 48); c.cab.add(V + A(x, .000, 0), T, '#a8adb0', .22, 1)
    c.pop(); return M
def switches(c):
    for yaw, o, rows in ((-24, (4.650, 1.553, .292), [['i_lights', 'i_fog', 'i_lamp', 'i_fan'], ['i_haz', 'i_wiper', 'i_mirror', 'i_horn']]), (24, (4.650, 1.553, .948), [['i_kneel', 'i_ramp', 'i_radio', 'i_fan'], ['i_lamp', 'i_mirror', 'i_lights', None]])):
        c.push(facing(o, 32, yaw)); c.g(*plate(rrect(-.078, -.040, .078, .040, .012), .010, .004, seg=2), '#151718', .5); c.push(T_(0, 0, .010))
        for j, r in enumerate(rows):
            for i, k in enumerate(r): c.button(-.051 + i * .034, .016 - j * .032, k, lamp='bell' if k in ('i_lights', 'i_lamp') else None)
        for x in (-.072, .072): c.screw(x, .034); c.screw(x, -.034)
        c.pop(); c.pop()
    # door controls: big lit domes, front, centre and all, with the bell lamp
    c.push(facing((4.572, 1.550, .206), 32, -42)); c.g(*plate(rrect(-.066, -.036, .066, .040, .014), .010, .004, seg=2), '#202326', .5); c.push(T_(0, 0, .010)); c.button(-.038, .006, 'i_door', w=.036, lamp='btnF', lc='#2fae5a', dome=True); c.button(.004, .006, 'i_door', w=.036, lamp='btnC', lc='#c98a1c', dome=True); c.button(.046, .010, None, w=.026, lamp='stop', lc='#c22418', dome=True); c.dec('F1', h=.008, x=-.038, y=-.024); c.dec('C1', h=.008, x=.004, y=-.024); c.dec('scrB', w=.12, h=.07, z=.0004); c.pop(); c.pop()
    # park brake on the offside console, gear buttons, warning lamp
    c.push(facing((4.548, 1.532, 1.014), 32, 50)); c.g(*plate(rrect(-.060, -.040, .060, .040, .014), .010, .004, seg=2), '#202326', .5); c.push(T_(0, 0, .010))
    for i, k in enumerate('DNR'): c.button(-.038 + i * .030, .014, None, lamp='btnF' if 0 else ('low' if k == 'D' else None), lc='#3fd07a')
    c.button(.045, .012, None, w=.022, lamp='warn', lc='#c22418', dome=True); c.dec('hb', h=.013, x=-.008, y=-.022); c.pop(); c.pop()
    c.push(T_(4.16, 1.322, 1.075)); c.g(*plate(rrect(-.09, -.045, .09, .045, .02), .0, 0) if 0 else rbox((.17, .022, .085), .008, 2), '#202326', .5); c.cab.add(*tube([(0, .01, 0), (.012, .07, -.004)], .0075, 10), '#9a9fa2', .25, 1); V, T = lathe([(.0, -.024), (.013, -.020), (.0175, -.004), (.0165, .010), (.010, .020), (0, .023)], 18, axis='y'); c.cab.add(V + A(.014, .088, -.005), T, '#b2221a', .32); c.pop()
def ticket(c):
    """ticket machine on its pedestal at the driver's left, card reader and tray on the passenger's side"""
    M = facing((4.50, 1.690, .045), 26, -34); c.push(M); c.g(*rbox((.215, .150, .085), .016, 3, (0, 0, -.045)), '#2a2e31', .5); c.cab.add(*plate(rrect(-.098, -.052, .098, .066, .006), .003, .001), '#060708', .25); q = A((-.090, -.045), (.090, -.045), (.090, .060), (-.090, .060)); c.etm.add(np.c_[q, np.full(4, .0036)], [(0, 1, 2), (0, 2, 3)], '#fff', .3, N=np.tile([0, 0, 1.], (4, 1)), uv=[(0, 1), (1, 1), (1, 0), (0, 0)])
    c.dec('logo', h=.0075, y=-.0625, z=.0008); c.pop()
    c.g(*tube([(4.52, 1.62, .035), (4.52, 1.50, .035), (4.50, 1.35, .05)], .032, 12), GRY, .55); c.g(*rbox((.11, .05, .09), .012, 2, (4.40, 1.60, .010)), '#2a2e31', .5)
    c.push(frame((4.345, 1.605, .010), (0, 0, 1), (0, 1, 0)) ); V = np.array([(x, .0 - .16 * t + .02 * math.sin(t * 3), .010 + .05 * math.sin(t * 2.4)) for t in np.linspace(0, 1, 7) for x in (-.028, .028)]).reshape(7, 2, 3)
    a, b, w, h = c.LY['ticket']; uv = np.array([((a + s * w) / D.W, (b + h * t) / D.H) for t in np.linspace(0, 1, 7) for s in (0, 1)]); V, T = grid(V); [c.cabdecal.add(V, t, '#fff', .8, uv=uv) for t in (T, T[:, ::-1])]; c.pop()
    # reader for the passengers
    c.push(facing((4.02, 1.395, -.085), 32, 0) if 0 else frame((4.02, 1.37, -.095), (-1, 0, 0), (0, .85, .5))); c.g(*rbox((.16, .19, .06), .02, 3, (0, 0, -.03)), '#2a2e31', .45); c.dec('reader', w=.13, z=.0012); c.pop(); c.g(*tube([(4.02, 1.30, -.07), (4.02, 1.12, -.02), (4.02, .34, -.01)], .035, 12), GRY, .55)
def cabdoor(c):
    """assault screen and cab door along the gangway: solid below, clear above"""
    z = .035; lo = rpoly([(3.37, CABFLOOR - .38), (4.24, CABFLOOR - .38), (4.24, 1.50), (3.37, 1.40)], .03); V, T = plate(lo, .035, .006, back=True, seg=2); c.g(np.c_[V[:, 0], V[:, 1], z + .017 - V[:, 2]], T[:, ::-1], GRY, .55)
    g = rpoly([(3.40, 1.38), (4.235, 1.47), (4.235, 1.62), (4.12, 2.02), (3.98, 2.21), (3.40, 2.21)], .05); V, T = fill(g); c.cabglass.add(np.c_[V, np.full(len(V), z)], T, '#dfe9ea', .05, N=np.tile([0, 0, 1.], (len(V), 1))); c.cabglass.C[-1][..., 3] = .035; c.cabglass.add(np.c_[V, np.full(len(V), z - .006)], T[:, ::-1], '#dfe9ea', .05, N=np.tile([0, 0, -1.], (len(V), 1))); c.cabglass.C[-1][..., 3] = .02
    r = split_edges(rings(g)[0]); c.cab.add(*tube([(x, y, z) for x, y in r], .0065, 6, closed=True), '#121415', .4)
    for x, y in ((3.60, 1.46), (4.12, 1.515)): c.cab.add(*rbox((.05, .05, .02), .006, 1, (x, y, z)), '#8d9294', .3, 1)
    c.cab.add(*tube(fillet([(3.55, 1.28, z + .02), (3.55, 1.28, z + .06), (3.75, 1.28, z + .06), (3.75, 1.28, z + .02)], .03), .009, 8), '#8d9294', .3, 1)
def furniture(c, ctx):
    # platform, seat, pedal box
    c.g(*rbox((1.02, .39, 1.15), .01, 1, (3.87, CABFLOOR - .195, .62)), '#26292b', .85)
    x, y, z = 3.70, 1.17, .62; c.push(T_(x, y, z)); se = '#23262b'
    us, vs = np.linspace(-.24, .27, 9), np.linspace(-.25, .25, 9); P = np.array([[(u, -.02 + .05 * abs(v / .25) ** 3 - .05 * max(0, (u - .17) / .1) ** 2 + (.03 if u < -.2 else 0), v) for v in vs] for u in us]); V, T = grid(P); c.g(V, T[:, ::-1], se, .9, deg=80); c.g(*rbox((.50, .10, .48), .04, 2, (.01, -.065, 0)), se, .9)
    ts = np.linspace(0, 1, 12); P = np.array([[(-.23 - .12 * q - .03 * math.sin(q * 3.1) + .055 * abs(v / .25) ** 2.5, .0 + .66 * q, v * (1 - .22 * max(0, (q - .7) / .3) ** 2)) for v in vs] for q in ts]); V, T = grid(P); c.g(V, T, se, .9, deg=80); c.g(V + A(-.09, 0, 0), T[:, ::-1], '#1b1d1f', .6, deg=80); c.g(*rbox((.10, .20, .28), .045, 3, (-.40, .78, 0)), se, .9)
    c.cab.add(*tube([(0, -.10, 0), (0, -.45, 0)], .10, 12), '#17191a', .6); [c.g(*rbox((.30, .05, .06), .022, 2, (-.03, .20, q)), se, .85) for q in (-.29,)]; c.cab.add(*tube(bez([(-.26, .55, .27), (-.10, .35, .27), (.06, .02, .29)], 6), .012, 5), '#0f1011', .8); c.pop()
    t = Part('t', 't'); cab_ceiling(t); keep, c.cabtex = c.cabtex, c.cabroof       # own mesh: the saloon mirror needs it without the rest of the cab
    for P, C in zip(t.P, t.C): c.g(P.reshape(-1, 3), np.arange(len(P) * 3).reshape(-1, 3), C[0, 0, :3], .65)
    c.cabtex = keep
    # overhead: header lining, blind roller with the sheet a hand's width down, dome light, fan
    P0 = np.array([S(s, v, -.055 - k)[0] for v, k in ((2.425, 0), (2.425, .03), (2.425, .07), (2.425, .20)) for s in np.linspace(-1.35, 1.35, 25)]).reshape(4, 25, 3); P0[3, :, 1] = 2.392; P0[2, :, 1] = 2.40; P0[1, :, 1] = 2.403; V, T = grid(P0); c.g(V, T, '#33383b', .6, deg=60); c.g(V, T[:, ::-1], '#33383b', .6, deg=60)
    zz = np.linspace(.08, 1.12, 9); s = ZF(zz); a, _ = S(s, np.full(9, 2.395), -.085); b, _ = S(s, np.full(9, 2.345), -.075); c.cab.add(*tube(a, .016, 10), '#1a1c1d', .5); V, T = grid(np.stack([a, b])); c.g(V, T, '#4a4f52', .8, deg=80); c.g(V, T[:, ::-1], '#4a4f52', .8, deg=80); c.cab.add(*tube(b, .006, 6), '#8d9294', .35, 1); m = b[4]; c.cab.add(*tube([m, m + A(-.004, -.05, 0)], .0015, 4), '#c9c4b4', .8); V, T = lathe([(0, -.012), (.007, -.008), (.007, .006), (0, .010)], 10, axis='y'); c.cab.add(V + m + A(-.004, -.055, 0), T, '#c9c4b4', .5)
    F = facing((4.98, 2.262, 1.055), -6, 26); c.push(F); [c.cab.add(*tube([(r * math.cos(q), r * math.sin(q), zq) for q in np.linspace(0, 2 * math.pi, 25)[:-1]], .0016, 4, closed=True), '#0d0e0f', .45) for r, zq in ((.062, 0), (.045, .014), (.028, .020), (.062, -.03))]; [c.cab.add(*tube([(.012 * math.cos(q), .012 * math.sin(q), .022), (.046 * math.cos(q), .046 * math.sin(q), .014), (.062 * math.cos(q), .062 * math.sin(q), 0), (.062 * math.cos(q), .062 * math.sin(q), -.03)], .0013, 4), '#0d0e0f', .45) for q in np.arange(12) * math.pi / 6]
    for i in range(4): V, T = rbox((.046, .032, .002), .0009, 1); V = (R_('z', 90 * i) @ T_(.030, 0, -.012) @ R_('x', 28))[:3] @ np.c_[V, np.ones(len(V))].T; c.cab.add(V.T, T, '#2c5f9a', .3)
    c.cab.add(*lathe([(0, -.075), (.030, -.07), (.034, -.045), (.030, -.030), (.012, -.028), (.012, .020), (0, .023)][::1], 16), '#141516', .4); c.cab.add(*tube([(0, 0, -.05), (0, .06, -.07), (0, .10, -.05)], .009, 8), '#141516', .5); c.pop()
    # mug, clipboard, note, tape, coffee ring, phone holder lanyard, radio handset
    mx, mz = 4.865, 1.045; my = topy(ctx, mx, mz); c.push(T_(mx, my - .004, mz)); V, T = lathe([(.0, .004), (.030, .004), (.036, .0), (.0395, .008), (.040, .092), (.0385, .095), (.037, .092), (.036, .070)], 28, axis='y'); c.cab.add(V, T, '#d9d2bd', .22); V, T = lathe([(.0365, .070), (0, .070)], 24, axis='y'); c.cab.add(V, T, '#2a150a', .12); c.cab.add(*tube(bez([(-.024, .076, -.030), (-.044, .074, -.056), (-.044, .036, -.056), (-.026, .024, -.032)], 5), .0055, 8), '#d9d2bd', .22)
    for y0, col in ((.030, '#8c0e16'), (.040, '#2a2c30')): V, T = lathe([(.0403, y0), (.0403, y0 + .006)], 28, axis='y'); c.cab.add(V, T, col, .25)
    c.pop()
    cx, cz = 4.86, .245; cy = topy(ctx, cx, cz); M = facing((cx, cy + .050, cz), 42, -30); c.push(M); c.cab.add(*rbox((.165, .225, .004), .0015, 1, (0, .0, -.003)), '#6d4526', .6); c.dec('card', w=.152, z=.0008, y=-.006, rough=.8); c.cab.add(*rbox((.06, .018, .010), .003, 1, (0, .104, .003)), '#a4a9ab', .25, 1); c.cab.add(*tube([(-.02, .112, .006), (0, .122, .006), (.02, .112, .006)], .0022, 5), '#a4a9ab', .25, 1); c.pop()
    bx, bz = 4.90, .60; c.push(T_(bx, topy(ctx, bx, bz) + .003, bz) @ R_('x', -90) @ R_('z', 20)); c.pop()
    c.push(facing((5.02, 2.418, .36), 0) if 0 else facing((4.668, 1.560, .455), 50, -14)); c.dec('note', w=.052, z=.0012, x=.0, y=.0, rot=6, rough=.85) if 0 else None; c.pop()
    # bird on a spring: base here, bird is a moving part
    px, pz = 4.80, .925; py = topy(ctx, px, pz); EXTRA['bird'] = [px, py + .030, pz]; c.push(T_(px, py, pz)); V, T = lathe([(.020, 0), (.020, .004), (.012, .008), (0, .009)], 18, axis='y'); c.cab.add(V, T, '#17191a', .4); c.cab.add(*tube([(.006 * math.cos(q), .008 + q * .00115, .006 * math.sin(q)) for q in np.linspace(0, 6 * math.pi, 40)], .0009, 4), '#a4a9ab', .25, 1); c.pop()
    # handset on its hook, left of the pod
    c.push(facing((4.60, 1.60, .205), 40, -36)); c.pop()
    # stickers on the header and pillar
    for k, s_, v, w in (('width', .30, 2.425, .17), ('height', .92, 2.425, .10), ('smile', -.45, 2.43, .12)):
        P, N = S(s_, v, -.10); n = A(-1, -.9, 0); c.push(frame((P[0] - .17, 2.374, P[2]), np.cross(A(0, 1, 0), n), A(0, 1, 0))); h = w * c.LY[k][3] / c.LY[k][2]; c.cab.add(*rbox((w + .008, h + .008, .003), .001, 1, (0, 0, 0)), '#17191a', .6); c.dec(k, w=w, z=.003); c.pop()      # on angled holders: flat on the ceiling they cannot be read
    P, N = S(1.50, 1.62, -.062); c.push(frame(P, np.cross(A(0, 1, 0), -N), A(0, 1, 0))); c.dec('pic', w=.052, y=0, z=.001, rot=-4, rough=.35); c.dec('note', w=.060, y=-.085, z=.001, rot=5, rough=.9); c.pop()
    P, N = S(1.50, 1.98, -.062); c.push(frame(P, np.cross(A(0, 1, 0), -N), A(0, 1, 0))); c.cab.add(*tube(fillet([(0, .14, 0), (0, .14, .045), (0, -.14, .045), (0, -.14, 0)], .03), .012, 10), '#121415', .5); c.pop()
def gangway(c):
    """front platform: moulded ledge under the nearside of the windscreen, step lights, door gear box"""
    zz = np.linspace(-1.12, .06, 12); s = ZF(np.where(np.abs(zz) < .001, .001, zz)); g, _ = S(s, np.full(12, 1.10) + .10 * np.clip((-zz - .8) / .3, 0, 1), -.05); fx = 5.02 - .28 * np.clip((-zz - .55) / .6, 0, 1) ** 2
    P = np.stack([g, np.c_[(g[:, 0] + fx) / 2, g[:, 1] + .012, zz], np.c_[fx + .02, g[:, 1] + .004, zz], np.c_[fx, g[:, 1] - .012, zz], np.c_[fx - .005, g[:, 1] - .04, zz], np.c_[fx + .01, np.full(12, .75), zz], np.c_[fx + .02, np.full(12, FLOOR), zz]], 1); V, T = grid(P); n = np.cross(V[T[0, 1]] - V[T[0, 0]], V[T[0, 2]] - V[T[0, 0]]); c.g(V, T if n[1] > 0 else T[:, ::-1], np.where((np.tile(np.arange(7), 12) < 5)[:, None], srgb(BLK), srgb(GRY)), .62, deg=50)
    c.push(frame((4.985, .86, -.45), (0, 0, 1), (0, 1, 0))); c.dec('dust', w=.6, h=.3, z=.002, rough=.9); c.dec('scrA', w=.5, h=.26, y=-.2, z=.003, rough=.8); c.pop()
def steering(c):
    """in the plane of the rim: local z towards the driver, y up the wheel"""
    p, R = c.steer, WRAD; a = np.linspace(0, 2 * math.pi, 73)[:-1]
    P = np.array([[((R + .0145 * math.cos(q)) * math.cos(t), (R + .0145 * math.cos(q)) * math.sin(t), .0165 * math.sin(q) + (.0012 * math.cos(q * 3) if 0 else 0)) for q in np.linspace(0, 2 * math.pi, 13)[:-1]] for t in a]); V, T = grid(P, wrap_u=True, wrap_v=True); n = np.cross(V[T[0, 1]] - V[T[0, 0]], V[T[0, 2]] - V[T[0, 0]]); T = T if np.dot(n, V[T[0, 0]] - A(R, 0, 0)) > 0 else T[:, ::-1]
    # polished where hands sit at ten to two
    th = np.repeat(a, 12); w = np.maximum(np.exp(-((th - math.radians(28)) / .35) ** 2), np.exp(-((th - math.radians(152)) / .35) ** 2)); p.add(V, T, srgb('#141516')[None] * (1 + .5 * w[:, None]), .62 - .30 * w, deg=80)
    for t in (90, 210, 330) if 0 else (0, 180, 270):
        r = math.radians(t); u = A(math.cos(r), math.sin(r), 0); v = A(-math.sin(r), math.cos(r), 0); q = np.linspace(.045, R - .004, 9); wd = np.interp(q, [.045, .1, R], [.030, .017, .022]); C = np.array([[u * r_ + v * s_ * w_ + A(0, 0, zt - .030 * (1 - (r_ / R) ** 2)) for s_, zt in ((-1, .000), (-.8, .008), (0, .010), (.8, .008), (1, 0), (0, -.010))] for r_, w_ in zip(q, wd)]); V, T = grid(C, wrap_v=True); p.add(V, T, '#1b1d1f', .5, deg=60)
    p.add(*(lambda V, T: (V - A(0, 0, .045), T))(*lathe([(.030, -.03), (.066, .004), (.070, .018), (.066, .029), (.050, .035), (0, .037)], 36)), '#191b1d', .5); p.add(*rbox((.066, .014, .003), .001, 1, (0, 0, -.0075)), '#8d9294', .3, 1)
    for x in (-.115, .115): p.add(*rbox((.030, .020, .008), .003, 2, (x, 0, -.010)), '#0c0d0e', .4); p.add(*rbox((.010, .008, .003), .001, 1, (x, 0, -.0055)), '#7d8284', .4)
    a = math.radians(WTILT); n = A(-math.sin(a), math.cos(a), 0); M = frame(WHEEL, np.cross(A(0, 1, 0), n) if 0 else A(0, 0, 1), np.cross(n, A(0, 0, 1))); EXTRA['steer'] = M.T.reshape(-1).round(6).tolist()
    # column, stalks, shroud (fixed)
    c.push(M); c.g(*tube([(0, 0, -.05), (0, .0, -.13), (0, .02, -.40)], [.045, .055, .07], 14), BLK, .6); c.g(*rbox((.13, .10, .09), .03, 3, (0, 0, -.12)), BLK, .6)
    for sx in (-1, 1): c.cab.add(*tube([(sx * .05, .0, -.095), (sx * .12, .012, -.085), (sx * .185, .035, -.070)], [.007, .006, .0085], 8), '#0f1011', .45); c.cab.add(*rbox((.034, .017, .014), .006, 2, (sx * .195, .038, -.068)), '#0f1011', .45); 
    c.pop()
def pedal(c): c.pedal.add(*rbox((.012, .15, .085), .004, 1, (0, .075, 0)), '#141516', .7); [c.pedal.add(*rbox((.004, .008, .075), .001, 1, (-.007, .02 + i * .022, 0)), '#25282a', .8) for i in range(6)]; c.pedal.add(*tube([(0, .01, 0), (.06, -.03, 0)], .010, 6), '#3a3d3f', .5, 1)
def bird(c):
    """a ring-necked parakeet about 7 cm tall, facing the driver: local -x is forward"""
    p = c.bird; G1, G2 = '#5fb62c', '#3f8f22'
    def ball(ctr, r, col, rough=.38, seg=14, rot=None): V, T = lathe([(math.sin(a) * 1., -math.cos(a)) for a in np.linspace(0, math.pi, 9)], seg, axis='y'); V = V * A(*r); V = V if rot is None else V @ R_('z', rot)[:3, :3].T; p.add(V + A(*ctr), T, col, rough, deg=80)
    ball((0, .022, 0), (.0165, .025, .0155), G1, rot=12); ball((-.006, .049, 0), (.0135, .0135, .0130), G1); V, T = lathe([(.0125, -.0025), (.0138, 0), (.0125, .0025)], 16, axis='y'); p.add(V @ R_('z', 16)[:3, :3].T + A(-.004, .0405, 0), T, '#d9667e', .4); V, T = lathe([(.0132, -.001), (.0141, .0004), (.0132, .002)], 16, axis='y'); p.add(V @ R_('z', 16)[:3, :3].T + A(-.004, .0430, 0), T, '#17181a', .4)
    P = bez([(-.016, .052, 0), (-.024, .050, 0), (-.0262, .0435, 0)], 4); p.add(*tube(P, np.linspace(.0062, .0012, len(P)), 8), '#c4251c', .25)
    for z in (-1, 1): ball((-.0145, .0535, z * .0085), (.0026, .0026, .0022), '#f0b429', .3, 8); ball((-.0158, .0537, z * .0092), (.0016, .0016, .0014), '#050505', .1, 8); ball((.004, .022, z * .0145), (.0115, .020, .005), G2, .42, 10, rot=16)
    p.add(*tube([(.010, .008, 0), (.026, -.014, 0), (.036, -.026, 0)], [.006, .004, .0012], 6), '#3a86a8', .4)
def build(pack):
    c = Cab(); ctx = dash(c); binnacle(c); switches(c); ticket(c); cabdoor(c); furniture(c, ctx); gangway(c); steering(c); pedal(c); bird(c)
    # saloon mirror: convex glass on a stalk from the header
    ctr = A(5.03, 2.27, .02); n = unit(unit(EYEV - ctr) + unit(A(-1, -.12, -.05))); M = frame(ctr, np.cross(A(0, 1, 0), n), A(0, 1, 0)); c.push(M); V, T = plate(rrect(-.190, -.092, .190, .092, .045, 6), .030, .008, seg=3); c.cab.add(V - A(0, 0, .028), T, '#121415', .42); c.cab.add(*tube([(0, .05, -.02), (.0, .11, -.05), (0, .15, -.03)], .010, 8), '#121415', .45); c.pop()
    c.cab.extras = dict(steer=EXTRA['steer'], bird=EXTRA['bird'], mirrors=dict(saloon=dict(m=M.T.reshape(-1).round(6).tolist(), w=.362, h=.166)))
    ex, tr, lo, cl, la = [Part(k, 'x') for k in 'vwxyz']; E.body(ex, tr)
    for p in (c.cabtex, c.cab, c.cabroof): p.aod = (.45, 40)
    pack('cab', c.parts, [c.cabtex, c.cab, ex], flat=('cabdecal', 'cablamps', 'cabglass', 'cluster', 'etm', 'steer', 'pedal', 'bird'), floor=.10)

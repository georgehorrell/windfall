"""Saloon: linings, floor, ceiling, seats, poles, bells, lights and notices."""
from bus_lib import *
from bus_spec import *
import bus_ext as E, bus_decal
from bus_ext import S, X, skin, rim, L, SF, SR, fl
YEL, WALL, LINE, DARK, FLOORC, NOSE, CEILC = '#e6b20c', '#c9cbc4', '#6f7c82', '#17181a', '#39454f', '#d8a800', '#dcdcd4'
RY, AISLE = 2.08, .72                                                # height of the ceiling rails (people_bus.js hangs hands from their loops), half width of the flat middle of the ceiling
li = lambda k: ((E.LAMP[k] + .5) / 16, 0)
def plan(y, off, x0=-9, x1=9):
    """outline of the inside at height y as a polygon in (x, z)"""
    s = np.r_[E.GF, E.GS, E.GR, -E.GR[::-1], -E.GS[::-1]]; s = np.unique(np.round(np.r_[np.linspace(-L, L, 60)[:-1], s], 3)); P, _ = S(s, np.full(len(s), y), -off); return Polygon(P[:, [0, 2]]).buffer(0).intersection(sbox(x0, -2, x1, 2))
def slab(part, poly, y, up, col, rough=.7, g=.45, uv=None):
    for p in polys(poly):
        b = p.bounds; V, T = fill(p, np.arange(b[0] + .1, b[2], g), np.arange(b[1] + .1, b[3], g)); P = np.c_[V[:, 0], np.full(len(V), y) if np.isscalar(y) else y(V[:, 0]), V[:, 1]]; part.add(P, T if not up else T[:, ::-1], col, rough, N=np.tile([0, 1. if up else -1., 0], (len(P), 1)) if np.isscalar(y) else None, uv=None if uv is None else uv(V))
def wall(part, pts, y0, y1, col, rough=.6, ny=3, two=False):
    """vertical sheet along points in (x, z); visible from the left of the walking direction seen from above"""
    p = np.asarray(pts, float); ys = np.linspace(y0, y1, ny); G = np.array([[(x, y, z) for y in ys] for x, z in p]); V, T = grid(G); part.add(V, T, col, rough, deg=25)
    if two: part.add(V, T[:, ::-1], col, rough, deg=25)
def pole(part, x, z, y0, y1, r=.0165, seg=10): part.add(*tube([(x, y0, z), (x, y1, z)], r, seg, caps=False), YEL, .36); [part.add(*lathe([(r + .016, 0), (r + .014, .012), (r, .016)], 12, axis='y')if 0 else (lathe([(r + .016, 0), (r + .012, .012), (r, .016)], 12, axis='y')[0] * A(1, q, 1) + A(x, y, z), lathe([(r + .016, 0), (r + .012, .012), (r, .016)], 12, axis='y')[1][:, ::-1 if q < 0 else 1]), '#b98e08', .5) for y, q in ((y0, 1), (y1, -1))]
def rail(part, pts, r=.0165, seg=8, f=.06): part.add(*tube(fillet(pts, f), r, seg, caps=False), YEL, .36)
def bell(part, lamp, x, y, z, yaw=0):
    part.push(T_(x, y, z) @ R_('y', yaw)); part.add(*rbox((.028, .085, .046), .012, 2, (.030, 0, 0)), YEL, .4); part.add(*tube([(0, -.02, 0), (0, .02, 0)], .024, 10), '#caa00c', .45); part.pop()
    lamp.push(T_(x, y, z) @ R_('y', yaw)); lamp.add(*lathe([(.0155, 0), (.0145, .004), (0, .006)], 14, axis='x'), '#b51414', .35, uv=li('bell')); lamp.V = 0; lamp.P[-1] += (lamp.M[-1][:3, :3] @ A(.044, .008, 0)); lamp.pop()
_cu = {}
def seat(shell, cloth, x, y, z, h, lo=False, pair=1, grab=True, k=0):
    """x, z of the sitter's hips, y the cushion top, facing local +X"""
    m = T_(x, y, z) @ R_('y', math.degrees(h)); shell.push(m); cloth.push(m); w = .43
    n, q = (5, 7) if not lo else (3, 5)
    # squab: a domed pad with a waterfall front
    us, vs = np.linspace(-.22, .24, n + 2), np.linspace(-w / 2, w / 2, n + 1); P = np.array([[(u, -.004 - .022 * (abs(v) / (w / 2)) ** 3 - (.05 * max(0, (u - .13) / .11) ** 2) + .012 * (u < -.15), v) for v in vs] for u in us]); V, T = grid(P); UV = np.array([[(v / .40 + k * .37, u / .40) for v in vs] for u in us]).reshape(-1, 2); cloth.add(V, T[:, ::-1], '#fff', .92, uv=UV, deg=80)
    e = np.r_[P[:, 0], P[-1, 1:], P[::-1, -1][1:]]; G = np.stack([e, e * A(1, 0, 1) + A(0, -.075, 0)], 1); V, T = grid(G); cloth.add(V, T[:, ::-1] if 0 else T, '#fff', .92, uv=np.c_[np.repeat(np.linspace(0, 3, len(e)), 2), np.tile([0, .18], len(e))], deg=60)
    # back: raked, dished across, rolled at the top
    ts = np.linspace(0, 1, q); bx = lambda t: -.215 - .13 * t - .03 * math.sin(t * math.pi); by = lambda t: .02 + .62 * t; hw = lambda t: w / 2 * (1 if t < .8 else 1 - .10 * ((t - .8) / .2) ** 2)
    P = np.array([[(bx(t) + .035 * (abs(v) / (w / 2)) ** 2.5 - (.03 * max(0, (t - .9) / .1) ** 2), by(t), v / (w / 2) * hw(t)) for v in vs] for t in ts]); V, T = grid(P); cloth.add(V, T, '#fff', .92, uv=np.array([[(v / .40 + k * .37, -t * .62 / .40) for v in vs] for t in ts]).reshape(-1, 2), deg=80)
    # plastic shell behind and beneath
    e = np.r_[P[:, 0], P[-1, 1:], P[::-1, -1][1:]]; bk = lambda p: p * A(1, 1, 1) + A(-.055, .012, 0); G = np.stack([e, e + A(-.02, .014, 0), bk(e)], 1); V, T = grid(G); shell.add(V, T, '#33393c', .5, deg=50)
    B = np.array([[(bx(t) - .055, by(t) + .012, v / (w / 2) * hw(t)) for v in (vs[0], 0, vs[-1])] for t in ts[::1 if not lo else 2]]); V, T = grid(B); shell.add(V, T[:, ::-1], '#33393c', .5, deg=60)
    shell.add(*rbox((.40, .03, .40), .01, 1, (0, -.095, 0)), '#26292b', .6)
    if grab and not lo: shell.add(*tube(fillet([(bx(.72), by(.80), z_ * .5 * w) if 0 else (bx(.80) - .03, by(.74), -.15), (bx(1) - .05, by(1.0) + .085, -.15), (bx(1) - .05, by(1.0) + .085, .15), (bx(.80) - .03, by(.74), .15)], .05, 3), .0135, 7, caps=False), YEL, .36)
    elif grab: shell.add(*tube([(bx(1) - .04, by(1) + .05, -.16), (bx(1) - .04, by(1) + .05, .16)], .013, 5), YEL, .36)
    shell.pop(); cloth.pop()
def pedestal(p, x, y, f, zs, side, lo=False):
    """cantilever leg shared by a pair"""
    zc = sum(zs) / len(zs); p.add(*rbox((.06, y - f - .1, .05 if lo else .06), .012, 1, (x - .02, (y - .1 + f) / 2, zc - side * .12)), '#4a5154', .5); p.add(*rbox((.34, .025, .07), .008, 1, (x - .02, f + .013, zc - side * .12)), '#4a5154', .5); p.add(*rbox((.05, .05, .86), .01, 1, (x - .02, y - .125, zc)), '#4a5154', .5)

def lower(sh, cl, lamp):
    s_all = sbox(-L, .30, L + SR, 9); HO = unary_union([E.HOLES, affinity.translate(E.HOLES, 2 * L, 0)]); op = unary_union([g.buffer(.012) for g in (E.WS, E.DW, *E.LO, *E.SBL.values())]); drs = unary_union([d.buffer(.015) for d in E.DOORS])
    side = [sbox(-(L - SR) - .2, .30, -SF + .30, 2.68), sbox(SF - .30, .30, L - SR + .2, 2.68)]
    for q in side:
        g = q.difference(op).difference(drs); lo = g.intersection(sbox(-99, 0, 99, 1.19)); up = g.intersection(sbox(-99, 1.19, 99, 9)); skin(sh, lo, -.075, LINE, .55, flip=True); cabz = sbox(float(X(3.36)) * -1 if q.centroid.x < 0 else -99, 0, -SF + .4 if q.centroid.x < 0 else float(X(3.36)), 9); skin(sh, up.difference(cabz), -.075, WALL, .5, flip=True); skin(sh, up.intersection(cabz), -.075, '#4b5154', .6, flip=True)
        skin(sh, q.intersection(sbox(-99, 1.185, 99, 1.21)).difference(op).difference(drs), -.068, '#3a4245', .5, flip=True)
    front = sbox(-SF + .30, .30, SF - .30, 2.52).difference(op); skin(sh, front, -.055, DARK, .7, flip=True)
    for g in (E.WS, E.DW, E.RW, *E.LO): rim(sh, g, [(-.004, -.045), (-.006, -.062), (-.014, -.078)], '#202325', .5)
    for d in E.DOORS: rim(sh, d.intersection(sbox(-99, .33, 99, 9)), [(-.012, -.10), (-.016, -.075)], '#202325', .5)
    # ceiling: flat over the aisle, sloping cove panels down to the window heads, a line of light where they meet
    CAB0 = 3.40; c = plan(HEAD, .075, -5.3, CAB0); strips = [sbox(x, zc - .05, x + 1.02, zc + .05) for zc in (-AISLE + .075, AISLE - .075) for x in np.arange(-4.75, 2.4, 1.12)]
    hs = sbox(3.75, -.62, 4.65, -.54); slab(lamp, hs, 2.391, False, '#f6f1e4', .5, 2, uv=lambda V: li('low')); wall(sh, [(CAB0, -1.2), (CAB0, 1.2)], CEIL, 2.392, CEILC, .5, 2, two=True)
    slab(sh, c.intersection(sbox(-9, -AISLE, 9, AISLE)).difference(unary_union(strips)), CEIL, False, CEILC, .5, .5); x_ = np.r_[np.linspace(-5.20, -4.95, 4), np.arange(-4.5, 3.4, .56), CAB0]
    for sg in (1, -1):
        b = [float(sg * abs(plan(HEAD, .075).intersection(LineString([(x, 0), (x, sg * 2)])).bounds[3 if sg > 0 else 1])) for x in x_]; G = np.array([[(x, CEIL, sg * AISLE), (x, CEIL - .012, sg * (AISLE + .02)), (x, HEAD + .012, z - sg * .02), (x, HEAD, z)] for x, z in zip(x_, b)]); V, T = grid(G); sh.add(V, T if sg > 0 else T[:, ::-1], '#cfd0c9', .5, deg=30)
        for x in (-3.94, -2.82, -1.70, -.58, .54, 1.66, 2.78): sh.add(*tube([(x, CEIL - .006, sg * (AISLE + .02)), (x, HEAD + .006, sg * 1.18)], .004, 4, caps=False), '#8f918b', .6)
    for q in strips: b = q.bounds; slab(lamp, q, CEIL - .001, False, '#f6f1e4', .5, 2, uv=lambda V: li('low')); [sh.add(*rbox((b[2] - b[0] + .03, .012, .012), .003, 1, ((b[0] + b[2]) / 2, CEIL, z)), '#aeb0aa', .5) for z in (b[1] - .006, b[3] + .006)]
    # floor: low deck, short ramp, raised rear, yellow edges
    fp = plan(.40, .075).difference(unary_union([sbox(a, *sorted((s * z, s * 2))[:1], b, max(s * z, s * 2)) for a, b, z in ((2.18, 3.31, .62), (-3.44, -2.16, .33)) for s in (1, -1)])).difference(sbox(3.30, -2, 3.40, -.62)); ramp0, ramp1 = -1.04, -1.34      # open under the wheel boxes, or the floor shows through the wheels
    slab(sh, fp.intersection(sbox(ramp0, -2, 9, 2)), FLOOR, True, FLOORC, .75); slab(sh, fp.intersection(sbox(ramp1, -.31, ramp0, .31)), lambda x: FLOOR + (FLOOR_R - FLOOR) * np.clip((ramp0 - x) / (ramp0 - ramp1), 0, 1), True, '#46525b', .75, .2); slab(sh, fp.intersection(sbox(-9, -2, ramp1, 2)), FLOOR_R, True, FLOORC, .75)
    for s in (-1, 1): slab(sh, fp.intersection(sbox(ramp1, *sorted((s * .31, s * 2)[::1]), ramp0, 0) if 0 else sbox(ramp1, min(s * .31, s * 2), ramp0, max(s * .31, s * 2))), FLOOR_R, True, FLOORC, .75); wall(sh, [(ramp0, s * .31), (ramp0, s * 1.2)] if s < 0 else [(ramp0, 1.2), (ramp0, .31)], FLOOR, FLOOR_R, '#2b343c', .7, 2, two=True); sh.add(*rbox((.035, .006, .87), .002, 1, (ramp0 - .015, FLOOR_R + .002, s * .755)), NOSE, .6)
    for a, b in (FD, CD): sh.add(*rbox((b - a - .04, .006, .045), .002, 1, ((a + b) / 2, FLOOR + .003, -1.17)), NOSE, .55); sh.add(*rbox((b - a - .04, .004, .10), .001, 1, ((a + b) / 2, FLOOR + .002, -1.09)), '#8f9698', .45, 1)
    # wheel boxes
    for x0, x1, y, zs, zi in ((2.16, 3.42, 1.105, -1, .60), (2.16, 3.33, 1.105, 1, .60), (-3.46, -2.14, .88, -1, .31), (-3.46, -2.14, .88, 1, .31)):
        f = FLOOR if x0 > 0 else FLOOR_R; o = rrect(x0, zi, x1, 1.196, .03); V, T = plate(o, y - f, .02, seg=2); T = T[~(V[T][:, :, 1] > 1.19).all(1)]; V = np.c_[V[:, 0], f + V[:, 2], V[:, 1] * zs]; sh.add(V, T if zs < 0 else T[:, ::-1], LINE, .55)
        if x0 < 0:                                                      # raised floors before and behind it, with yellow edges
            for a, b in ((-2.15, -1.72), (-4.31, -3.455)): V, T = plate(rrect(a, .31, b, 1.196, .01), .14, .008); V = np.c_[V[:, 0], FLOOR_R + V[:, 2], V[:, 1] * zs]; sh.add(V, T if zs < 0 else T[:, ::-1], FLOORC, .75)
            for a, b, y in ((-2.14, -1.74, .70), (-3.44, -2.16, .88), (-4.30, -3.47, .70)): sh.add(*rbox((b - a, .006, .035), .002, 1, ((a + b) / 2, y + .002, zs * .33)), NOSE, .6)
    sh.add(*rbox((.64, .14, 2.34), .008, 1, (-4.62, FLOOR_R + .07, 0)), FLOORC, .75); sh.add(*rbox((.035, .006, .58), .002, 1, (-4.315, .702, 0)), NOSE, .6)
    # cupboard on the offside front wheel box: electrics below, a shelf for the lost umbrellas on top
    sh.add(*rbox((.62, .44, .50), .02, 2, (3.00, 1.32, .90)), '#5b666b', .5); [sh.add(*rbox((.20, .008, .004), .001, 1, (2.88, 1.24 + i * .03, .648)), '#23282a', .6) for i in range(6)]; sh.add(*rbox((.05, .02, .012), .004, 1, (3.18, 1.34, .645)), '#aab0b2', .3, 1); rail(sh, [(2.22, 1.10, .64), (2.22, 1.42, .64), (2.68, 1.42, .64)], .011, 6, .03)
    # luggage rack on the nearside front wheel box
    rail(sh, [(2.24, 1.10, -.63), (2.24, 1.42, -.63), (3.32, 1.42, -.63), (3.32, 1.10, -.63)], .011, 6, .03); sh.add(*tube([(2.24, 1.26, -.63), (3.32, 1.26, -.63)], .008, 6), YEL, .36)
    for x in (2.78,): sh.add(*tube([(x, 1.10, -.63), (x, 1.42, -.63)], .011, 6), YEL, .36)
    # cab bulkhead with window
    bx = 3.36; g = sbox(.02, FLOOR, 1.20, HEAD).difference(rrect(.12, 1.42, 1.08, 2.06, .05)); V, T = plate(g, .03, .004, back=True); sh.add(np.c_[bx - .03 + V[:, 2], V[:, 1], V[:, 0]], T[:, ::-1], '#5b666b', .5); V, T = plate(Polygon([(.02, HEAD - .01), (1.20, HEAD - .01), (AISLE, CEIL), (.02, CEIL)]), .03, .002, back=True); sh.add(np.c_[bx - .03 + V[:, 2], V[:, 1], V[:, 0]], T[:, ::-1], '#5b666b', .5)
    # wheelchair and buggy bay: padded backboard, blue floor panel
    sh.add(*rbox((.07, .86, .36), .03, 2, (1.25, .98, .92)), '#1d3f7a', .7); sh.add(*rbox((.04, .60, .05), .01, 1, (1.29, .62, .92)), '#4a5154', .5); slab(sh, sbox(-.30, .42, 1.22, 1.17), FLOOR + .003, True, '#234a86', .7, 9)
    # engine bulkhead behind the back row, shelf and grille
    bh = plan(1.2, .08, -9, -4.90); sh.add(*rbox((.05, 1.0, 2.36), .02, 1, (-4.93, 1.20, 0)), LINE, .55); slab(sh, plan(1.5, .08, -9, -4.90), 1.70, True, '#3a4245', .6); skin(sh, sbox(L - 1.45, 1.6, L + 1.45, 2.70).difference(E.RW.buffer(.012)), -.075, WALL, .5, flip=True)
    # seats
    seen = {}
    for i, a in enumerate(seats()):
        seat(sh, cl, a['x'], a['y'], a['z'], a['h'], k=i, grab=a['x'] > -4.5 and not a.get('tip'))
        seen.setdefault((a['x'], a['z'] > 0), []).append(a)
    for (x, s), g in seen.items():
        f = g[0]['y'] - SEAT_L
        if g[0].get('tip'): sh.add(*rbox((.44, .46, .10), .02, 1, (x, f + .33, 1.14)), '#33393c', .5)
        elif x > -4.5: pedestal(sh, x, g[0]['y'], f, [q['z'] for q in g], -1 if s else 1)
    sh.add(*rbox((.46, .34, 2.34), .02, 1, (-4.66, BACK + .16, 0)), '#33393c', .55)
    # poles, ceiling rails, hanging loops, bells
    PO = [(3.32, -.30, FLOOR), (3.36, -1.10, 1.10), (2.22, -.26, FLOOR), (1.32, -.26, FLOOR), (.50, -.30, FLOOR), (.44, -1.06, FLOOR), (-1.0, -.30, FLOOR), (-1.02, -1.06, FLOOR), (.62, .46, FLOOR), (-.42, .46, FLOOR), (-1.9, .29, FLOOR_R), (-2.72, -.29, FLOOR_R), (-3.5, .29, FLOOR_R), (-4.28, -.29, FLOOR_R)]
    for x, z, f in PO: pole(sh, x, z, f, CEIL)
    for z in (-.29, .30):
        x0_, x1_ = -4.4, 3.3; rail(sh, [(x0_, RY, z), (x1_, RY, z)], .015); [sh.add(*tube([(x, RY, z), (x, CEIL, z)], .012, 6, caps=False), YEL, .36) for x in ((-4.4, -3.1, -1.4, -.2, 1.0, 2.75, 3.3) if z > 0 else (-4.4, -3.5, -1.9, -.2, 3.3))]
        for x in np.arange(-3.9, x1_ - .2, .78): sh.add(*tube(fillet([(x - .03, RY + .01, z), (x - .05, RY - .14, z), (x + .05, RY - .14, z), (x + .03, RY + .01, z)], .02, 2), .008, 6, caps=False), '#22282b', .5)
    for x, z, f in PO: bell(sh, lamp, x, f + 1.22, z, 0 if x < 3 else 180); 
    rail(sh, [(1.2, FLOOR + .95, 1.17), (1.2, FLOOR + .95, 1.12), (-.7, FLOOR + .95, 1.12), (-.7, FLOOR + .95, 1.17)])
    for d, xs in ((FD, 1), (CD, 1)): sh.add(*rbox((d[1] - d[0] + .10, .17 if d[0] < 2 else .13, .12), .03, 2, (sum(d) / 2, 2.45 if d[0] < 2 else 2.335, -1.12)), '#b9bbb4', .5)
    sh.add(*rbox((.09, .17, 1.02), .015, 1, (3.10, CEIL - .10, -.20)), '#121314', .5); sh.add(*rbox((.09, .17, 1.02), .015, 1, (-1.42, CEIL - .10, 0)), '#121314', .5); [sh.add(*rbox((.10, .07, .10), .03, 2, (x, CEIL - .02, 0)), '#17181a', .3) for x in (1.0, -3.0)]; [sh.add(*rbox((1.02, .24, .09), .02, 1, (sum(q) / 2, 2.425, sg * 1.155)), '#1d2021', .55) for sg, q in ((1, (-.95, -.03)), (-1, (1.97, 2.89)))]; sh.add(*rbox((.16, .42, .14), .02, 1, (3.29, 1.15, .02 - .10)), '#b3251b', .4) if 0 else None
def cab_ceiling(sh):
    hc = plan(2.395, .07, 3.40, 5.35); hs = sbox(3.75, -.62, 4.65, -.54); slab(sh, hc.difference(hs).intersection(sbox(0, -2, 4.32, 2)), 2.392, False, '#a3a59e', .6, .4); slab(sh, hc.difference(hs).intersection(sbox(4.335, -2, 9, 2)), 2.392, False, '#565b5d', .65, .4); [sh.add(*rbox((.05, .010, .035), .004, 1, (4.42, 2.390, z)), '#202325', .5) for z in (-.95, -.2, .45, 1.0)]; sh.add(*rbox((.02, .008, 2.36), .002, 1, (4.33, 2.390, 0)), '#202325', .5); [sh.add(*rbox((.006, .004, .15), .001, 1, (4.62 + i * .014, 2.390, .62)), '#1c1f20', .7) for i in range(9)]
def signs(led):
    f = E.ledrect('saloon')
    for x, y, z in ((3.10 - .0465, CEIL - .10, -.20), (-1.42 - .0465, CEIL - .10, 0)):
        a = A(x, y, z); P = np.array([a + A(0, sy * .046, sz * .46) for sz, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]); led.add(P, [(0, 1, 2), (0, 2, 3)], '#fff', .5, N=np.tile([-1, 0, 0], (4, 1)), uv=np.r_[f(0, 0), f(1, 0), f(1, 1), f(0, 1)] if 0 else np.r_[f(np.r_[0], np.r_[0]), f(np.r_[1], np.r_[0]), f(np.r_[1], np.r_[1]), f(np.r_[0], np.r_[1])])
def notices(p):
    """printed signs: panels on the sloping cove over the windows, stickers on the walls. Same atlas as the outside graphics"""
    LY = bus_decal.layout()
    def put(k, m, w, x=0, y=0):
        a, b, c, d, wm, hm = LY[k]; h = w * hm / wm; q = np.array([(-1, -1), (1, -1), (1, 1), (-1, 1)]) / 2 * (w, h) + (x, y); p.push(m); p.add(np.c_[q, np.full(4, .004)], [(0, 1, 2), (0, 2, 3)], '#fff', .45, N=np.tile([0, 0, 1.], (4, 1)), uv=np.array([(a, b + d), (a + c, b + d), (a + c, b), (a, b)]) / (bus_decal.W, bus_decal.H)); p.pop()
    for sg in (1, -1):
        up = A(0, CEIL - HEAD, -sg * (1.19 - AISLE)); cv = lambda x: frame((x, (CEIL + HEAD) / 2 - .004, sg * (1.19 + AISLE) / 2), (-sg, 0, 0), up)
        for x, k, w in (((-3.38, 'tea', 1.9), (-1.14, 'route', 2.0), (1.10, 'estate', 1.75)) if sg > 0 else ((-3.38, 'route', 2.0), (-1.14, 'estate', 1.75), (1.10, 'tea', 1.9))): put(k, cv(x), w)
    fw = lambda x, y, z: frame((x, y, z), (0, 0, 1.), (0, 1, 0))           # on a wall that faces the back of the bus
    put('keep', fw(3.326, 1.24, .30), .34); put('chair', fw(1.212, 1.20, .92), .16)
    for x, sg in ((2.05, 1), (2.05, -1), (1.27, -1)): put('priority', frame((x, 1.06, sg * 1.188), (-sg, 0, 0), (0, 1, 0)), .22)
def build(pack):
    lo, cl, l1, led, nt = Part('lower', 'i'), Part('seatsL', 'c'), Part('lampsIn', 'l'), Part('ledIn', 'led'), Part('notices', 'd')
    lower(lo, cl, l1); signs(led); notices(nt); ex, tr = Part('x', 'x'), Part('y', 'x'); E.body(ex, tr)
    for p in (lo, cl): p.aod = (1.6, 28)
    pack('int', [lo, cl, l1, led, nt], [lo, cl, ex], flat=('lampsIn', 'ledIn', 'notices'), floor=.12)

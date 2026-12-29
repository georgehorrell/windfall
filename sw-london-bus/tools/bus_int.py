"""Saloons: linings, floor, ceiling, stairs, seats, poles, bells and lights for both decks."""
from bus_lib import *
from bus_spec import *
import bus_ext as E
from bus_ext import S, X, skin, rim, L, SF, SR, fl
YEL, WALL, LINE, DARK, FLOORC, NOSE, CEILC = '#e6b20c', '#c9cbc4', '#6f7c82', '#17181a', '#39454f', '#d8a800', '#dcdcd4'
STAIR = (1.38, 3.30, .56, 1.185)                                     # x0, x1, z0, z1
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
    s_all = sbox(-L, .30, L + SR, 9); HO = unary_union([E.HOLES, affinity.translate(E.HOLES, 2 * L, 0)]); op = unary_union([g.buffer(.012) for g in (E.WS, E.DW, *E.LO)]); drs = unary_union([d.buffer(.015) for d in E.DOORS])
    side = [sbox(-(L - SR) - .2, .30, -SF + .30, 2.40), sbox(SF - .30, .30, L - SR + .2, 2.40)]
    for q in side:
        g = q.difference(op).difference(drs); lo = g.intersection(sbox(-99, 0, 99, 1.19)); up = g.intersection(sbox(-99, 1.19, 99, 9)); skin(sh, lo, -.075, LINE, .55, flip=True); cabz = sbox(float(X(3.36)) * -1 if q.centroid.x < 0 else -99, 0, -SF + .4 if q.centroid.x < 0 else float(X(3.36)), 9); skin(sh, up.difference(cabz), -.075, WALL, .5, flip=True); skin(sh, up.intersection(cabz), -.075, '#4b5154', .6, flip=True)
        skin(sh, q.intersection(sbox(-99, 1.185, 99, 1.21)).difference(op).difference(drs), -.068, '#3a4245', .5, flip=True)
    front = sbox(-SF + .30, .30, SF - .30, 2.52).difference(op); skin(sh, front, -.055, DARK, .7, flip=True)
    for g in (E.WS, E.DW, *E.LO): rim(sh, g, [(-.004, -.045), (-.006, -.062), (-.014, -.078)], '#202325', .5)
    for d in E.DOORS: rim(sh, d.intersection(sbox(-99, .33, 99, 9)), [(-.012, -.10), (-.016, -.075)], '#202325', .5)
    # ceiling with cove panels and a long light either side of the aisle
    hole = sbox(STAIR[0], STAIR[2], STAIR[1], 1.3); CAB0 = 3.40; c = plan(2.24, .075, -5.3, CAB0).difference(hole); strips = [sbox(x, zc - .045, x + 1.02, zc + .045) for zc in (-.36, .36) for x in np.arange(-4.4, 3.0, 1.12) if not (zc > 0 and x > .2)]; strips = [q for q in strips if q.bounds[2] < CAB0]; hc = plan(2.395, .07, CAB0, 5.35); hs = sbox(3.75, -.62, 4.65, -.54); slab(lamp, hs, 2.391, False, '#f6f1e4', .5, 2, uv=lambda V: li('low')); wall(sh, [(CAB0, -1.2), (CAB0, 1.2)], CEIL, 2.392, CEILC, .5, 2, two=True)
    slab(sh, c.difference(unary_union(strips)), CEIL, False, CEILC, .5, .5)
    for q in strips: b = q.bounds; slab(lamp, q, CEIL - .001, False, '#f6f1e4', .5, 2, uv=lambda V: li('low')); sh.add(*rbox((b[2] - b[0] + .03, .012, .012), .003, 1, ((b[0] + b[2]) / 2, CEIL, b[1] - .006)), '#aeb0aa', .5); sh.add(*rbox((b[2] - b[0] + .03, .012, .012), .003, 1, ((b[0] + b[2]) / 2, CEIL, b[3] + .006)), '#aeb0aa', .5)
    # floor: low deck, short ramp, raised rear, yellow edges
    fp = plan(.40, .075); ramp0, ramp1 = -1.04, -1.34
    slab(sh, fp.intersection(sbox(ramp0, -2, 9, 2)), FLOOR, True, FLOORC, .75); slab(sh, fp.intersection(sbox(ramp1, -.31, ramp0, .31)), lambda x: FLOOR + (FLOOR_R - FLOOR) * np.clip((ramp0 - x) / (ramp0 - ramp1), 0, 1), True, '#46525b', .75, .2); slab(sh, fp.intersection(sbox(-9, -2, ramp1, 2)), FLOOR_R, True, FLOORC, .75)
    for s in (-1, 1): slab(sh, fp.intersection(sbox(ramp1, *sorted((s * .31, s * 2)[::1]), ramp0, 0) if 0 else sbox(ramp1, min(s * .31, s * 2), ramp0, max(s * .31, s * 2))), FLOOR_R, True, FLOORC, .75); wall(sh, [(ramp0, s * .31), (ramp0, s * 1.2)] if s < 0 else [(ramp0, 1.2), (ramp0, .31)], FLOOR, FLOOR_R, '#2b343c', .7, 2, two=True); sh.add(*rbox((.035, .006, .87), .002, 1, (ramp0 - .015, FLOOR_R + .002, s * .755)), NOSE, .6)
    for a, b in (FD, CD): sh.add(*rbox((b - a - .04, .006, .045), .002, 1, ((a + b) / 2, FLOOR + .003, -1.17)), NOSE, .55); sh.add(*rbox((b - a - .04, .004, .10), .001, 1, ((a + b) / 2, FLOOR + .002, -1.09)), '#8f9698', .45, 1)
    # wheel boxes
    for x0, x1, y, zs, zi in ((2.16, 3.42, 1.105, -1, .60), (2.16, 3.33, 1.105, 1, .60), (-3.46, -2.14, .90, -1, .31), (-3.46, -2.14, .90, 1, .31)):
        f = FLOOR if x0 > 0 else FLOOR_R; o = rrect(x0, zi, x1, 1.196, .03); V, T = plate(o, y - f, .02, seg=2); T = T[~(V[T][:, :, 1] > 1.19).all(1)]; V = np.c_[V[:, 0], f + V[:, 2], V[:, 1] * zs]; sh.add(V, T if zs < 0 else T[:, ::-1], LINE, .55)
        if x0 < 0: sh.add(*rbox((.80, .20, .56), .06, 2, (-2.80, .985, zs * .91)), LINE, .55)
    # luggage rack on the nearside front wheel box
    rail(sh, [(2.24, 1.10, -.63), (2.24, 1.42, -.63), (3.32, 1.42, -.63), (3.32, 1.10, -.63)], .011, 6, .03); sh.add(*tube([(2.24, 1.26, -.63), (3.32, 1.26, -.63)], .008, 6), YEL, .36)
    for x in (2.78,): sh.add(*tube([(x, 1.10, -.63), (x, 1.42, -.63)], .011, 6), YEL, .36)
    # cab bulkhead with window, stairs partition
    bx = 3.36; g = sbox(.02, FLOOR, 1.20, CEIL).difference(rrect(.12, 1.42, 1.08, 2.06, .05)); V, T = plate(g, .03, .004, back=True); sh.add(np.c_[bx - .03 + V[:, 2], V[:, 1], V[:, 0]], T[:, ::-1], '#5b666b', .5)
    x0, x1, z0, z1 = STAIR; n = 9; rise = (UFLOOR - FLOOR) / n; go = (x1 - .02 - x0) / (n - 1)
    for i in range(n - 1):
        xa = x1 - .02 - i * go; y = FLOOR + (i + 1) * rise; zz = (z0 + .015, z1 + .02); slab(sh, sbox(xa - go - .02, zz[0], xa, zz[1]), y, True, FLOORC, .75, 9); wall(sh, [(xa, zz[1]), (xa, zz[0])], y - rise, y, '#2b343c', .7, 2, two=True); sh.add(*rbox((.04, .008, zz[1] - zz[0]), .003, 1, (xa - .016, y + .002, sum(zz) / 2)), NOSE, .55)
    wall(sh, [(x0, z1), (x0, z0)], UFLOOR - rise, UFLOOR, '#2b343c', .7, 2, two=True)
    pn = Polygon([(x0 - .02, FLOOR), (x1 - .62, FLOOR), (x1 - .62, 1.05), (x1 - 1.05, 1.55), (x1 - 1.05, CEIL), (x0 - .02, CEIL)]); V, T = plate(pn, .028, .004, back=True); sh.add(np.c_[V[:, 0], V[:, 1], z0 + V[:, 2] - .028], T, WALL, .5)
    wall(sh, [(x0 - .02, z0 - .03), (x0 - .02, z1 + .02)], FLOOR, CEIL, WALL, .5, 3, two=True)
    sl = [(x1 - .05, FLOOR + .95), (x1 - .5, FLOOR + 1.0), (x0 + .35, UFLOOR + .55)]; rail(sh, [(q, y, z1 - .02) for q, y in sl]); rail(sh, [(x1 - .52, FLOOR, z0 + .0), (x1 - .52, FLOOR + 1.0, z0 + .0), (x1 - 1.15, 1.85, z0), (x1 - 1.15, CEIL, z0)], f=.12)
    # engine bulkhead behind the back row, shelf and grille
    bh = plan(1.2, .08, -9, -4.90); sh.add(*rbox((.05, 1.0, 2.36), .02, 1, (-4.93, 1.06 - .02 + .0, 0)), LINE, .55); slab(sh, plan(1.5, .08, -9, -4.90), 1.56, True, '#3a4245', .6); skin(sh, sbox(L - 1.45, 1.5, L + 1.45, 2.28).difference(sbox(0, 0, 0, 0)), -.075, WALL, .5, flip=True)
    # seats
    seen = {}
    for i, a in enumerate(seats()):
        if a['deck']: continue
        seat(sh, cl, a['x'], a['y'], a['z'], a['h'], k=i, grab=a['x'] > -4.5 and not a.get('tip'))
        seen.setdefault((a['x'], a['z'] > 0), []).append(a)
    for (x, s), g in seen.items():
        f = g[0]['y'] - SEAT_L
        if g[0].get('tip'): sh.add(*rbox((.44, .46, .10), .02, 1, (x, f + .33, 1.14)), '#33393c', .5)
        elif x > -4.5: pedestal(sh, x, g[0]['y'], f, [q['z'] for q in g], -1 if s else 1)
    sh.add(*rbox((.46, .34, 2.34), .02, 1, (-4.62, FLOOR_R + .17, 0)), '#33393c', .55)
    # poles, ceiling rails, hanging loops, bells
    PO = [(3.32, -.30, FLOOR), (3.36, -1.10, FLOOR), (2.22, -.26, FLOOR), (1.32, -.26, FLOOR), (.50, -.30, FLOOR), (.44, -1.06, FLOOR), (-1.0, -.30, FLOOR), (-1.02, -1.06, FLOOR), (.62, .46, FLOOR), (-.42, .46, FLOOR), (-1.9, .29, FLOOR_R), (-2.72, -.29, FLOOR_R), (-3.5, .29, FLOOR_R), (-4.28, -.29, FLOOR_R)]
    for x, z, f in PO: pole(sh, x, z, f, CEIL)
    for z in (-.29, .30):
        x0_ = -4.4; x1_ = 3.3 if z < 0 else 1.1; rail(sh, [(x0_, CEIL, z), (x0_, CEIL - .16, z), (x1_, CEIL - .16, z), (x1_, CEIL, z)], .015)
        for x in np.arange(-3.9, x1_ - .2, .78): sh.add(*tube(fillet([(x - .03, CEIL - .15, z), (x - .05, CEIL - .30, z), (x + .05, CEIL - .30, z), (x + .03, CEIL - .15, z)], .02, 2), .008, 6, caps=False), '#22282b', .5)
    for x, z, f in PO: bell(sh, lamp, x, f + 1.22, z, 0 if x < 3 else 180); 
    rail(sh, [(1.2, FLOOR + .95, 1.17), (1.2, FLOOR + .95, 1.12), (-.7, FLOOR + .95, 1.12), (-.7, FLOOR + .95, 1.17)])
    for d, xs in ((FD, 1), (CD, 1)): sh.add(*rbox((d[1] - d[0] + .10, .17 if d[0] < 2 else .13, .12), .03, 2, (sum(d) / 2, CEIL - .02 if d[0] < 2 else 2.335, -1.12)), '#b9bbb4', .5)
    sh.add(*rbox((.09, .17, 1.02), .015, 1, (3.10, CEIL - .10, -.20)), '#121314', .5); sh.add(*rbox((.10, .10, .10), .04, 2, (1.0, CEIL - .03, 0)), '#17181a', .3); sh.add(*rbox((.16, .42, .14), .02, 1, (3.29, 1.15, .02 - .10)), '#b3251b', .4) if 0 else None
def cab_ceiling(sh):
    hc = plan(2.395, .07, 3.40, 5.35); hs = sbox(3.75, -.62, 4.65, -.54); slab(sh, hc.difference(hs).intersection(sbox(0, -2, 4.32, 2)), 2.392, False, '#a3a59e', .6, .4); slab(sh, hc.difference(hs).intersection(sbox(4.335, -2, 9, 2)), 2.392, False, '#565b5d', .65, .4); [sh.add(*rbox((.05, .010, .035), .004, 1, (4.42, 2.390, z)), '#202325', .5) for z in (-.95, -.2, .45, 1.0)]; sh.add(*rbox((.02, .008, 2.36), .002, 1, (4.33, 2.390, 0)), '#202325', .5); [sh.add(*rbox((.006, .004, .15), .001, 1, (4.62 + i * .014, 2.390, .62)), '#1c1f20', .7) for i in range(9)]
def upper(sh, cl, lamp):
    op = unary_union([g.buffer(.012) for g in (E.UWS, E.RW, *E.UP)]); op = unary_union([op, affinity.translate(E.RW.buffer(.012), -2 * L, 0)]); g = sbox(-L, UFLOOR - .02, L, V1_ + .34 * 1.0).difference(op)
    skin(sh, g.intersection(sbox(-L, 0, L, 2.93)), -.065, LINE, .55, flip=True); skin(sh, g.intersection(sbox(-L, 2.93, L, 9)), -.065, WALL, .5, flip=True)
    for q in (E.UWS, E.RW, *E.UP): rim(sh, q, [(-.004, -.045), (-.006, -.055), (-.014, -.068)], '#202325', .5)
    y1 = float(S(3., V1_ + .34, -.065)[0][1]); c = plan(V1_ + .34, .064); st = [sbox(x, zc - .04, x + 1.0, zc + .04) for zc in (-.40, .40) for x in np.arange(-4.3, 3.8, 1.35)]
    slab(sh, c.difference(unary_union(st)), y1, False, CEILC, .5, .6); [slab(lamp, q, y1 - .001, False, '#f6f1e4', .5, 2, uv=lambda V: li('up')) for q in st]
    hole = sbox(STAIR[0], STAIR[2], STAIR[1] - .35, 1.3); slab(sh, plan(UFLOOR + .05, .064).difference(hole), UFLOOR, True, FLOORC, .75, .6)
    x0, x1, z0, z1 = STAIR; x1 -= .35; V, T = plate(sbox(x0, UFLOOR, x1, UFLOOR + .78), .025, .004, back=True); sh.add(np.c_[V[:, 0], V[:, 1], z0 - V[:, 2]], T[:, ::-1], WALL, .5); V, T = plate(sbox(z0, UFLOOR, 1.19, UFLOOR + .78), .025, .004, back=True); sh.add(np.c_[x1 + V[:, 2], V[:, 1], V[:, 0]], T[:, ::-1], WALL, .5)
    rail(sh, [(x0 - .02, UFLOOR, z0 - .02), (x0 - .02, UFLOOR + .92, z0 - .02), (x1 + .02, UFLOOR + .92, z0 - .02), (x1 + .02, UFLOOR + .92, 1.16)]); wall(sh, [(x1, z0), (x1, 1.2)], CEIL, UFLOOR, '#8a9396', .6, 2, two=True); wall(sh, [(x0, z0), (x1, z0)], CEIL, UFLOOR, '#8a9396', .6, 2, two=True)
    for i, a in enumerate(seats()):
        if a['deck']: seat(sh, cl, a['x'], a['y'], a['z'], a['h'], lo=True, k=i)
    for x in sorted({a['x'] for a in seats() if a['deck']}):
        for s in (-1, 1):
            if any(a['x'] == x and a['z'] * s > 0 for a in seats() if a['deck']): sh.add(*rbox((.05, .33, .05), 0, 1, (x, UFLOOR + .165, s * .66)), '#4a5154', .5)
    for x, z in ((3.45, -.27), (1.99, -.27), (.53, -.27), (-.93, .27), (-2.39, -.27), (-3.85, .27), (1.2, .27)): pole(sh, x, z, UFLOOR + .4, y1, seg=8); bell(sh, lamp, x, UFLOOR + 1.12, z)
    # front ledge, rail across the big window, sign box
    slab(sh, plan(2.93, .066, 4.55, 9), 2.925, True, '#2a2f32', .7); wall(sh, [(4.55, 1.2), (4.55, -1.2)][::-1], UFLOOR, 2.925, LINE, .55, 2, two=True); rail(sh, [(4.95, 2.93, -1.08), (4.95, 3.10, -1.08), (5.02, 3.10, 0), (4.95, 3.10, 1.08), (4.95, 2.93, 1.08)], .017)
    sh.add(*rbox((.08, .15, 1.0), .015, 1, (4.70, 3.99, 0)), '#121314', .5)
V1_ = E.V1
def signs(led):
    f = E.ledrect('saloon')
    for x, y, z in ((3.10 - .0465, CEIL - .10, -.20), (4.70 - .0415, 3.99, 0)):
        a = A(x, y, z); P = np.array([a + A(0, sy * .046, sz * .46) for sz, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]); led.add(P, [(0, 1, 2), (0, 2, 3)], '#fff', .5, N=np.tile([-1, 0, 0], (4, 1)), uv=np.r_[f(0, 0), f(1, 0), f(1, 1), f(0, 1)] if 0 else np.r_[f(np.r_[0], np.r_[0]), f(np.r_[1], np.r_[0]), f(np.r_[1], np.r_[1]), f(np.r_[0], np.r_[1])])
def build(pack):
    lo, up, cl, cu, l1, l2, led = Part('lower', 'i'), Part('upper', 'i'), Part('seatsL', 'c'), Part('seatsU', 'c'), Part('lampsIn', 'l'), Part('lampsUp', 'l'), Part('ledIn', 'led')
    lower(lo, cl, l1); upper(up, cu, l2); signs(led); ex, tr = Part('x', 'x'), Part('y', 'x'); E.body(ex, tr)
    for p in (lo, cl): p.aod = (1.6, 28)
    for p in (up, cu): p.aod = (1.6, 20)
    pack('int', [lo, up, cl, cu, l1, l2, led], [lo, up, cl, cu, ex], flat=('lampsIn', 'lampsUp', 'ledIn'), floor=.12)

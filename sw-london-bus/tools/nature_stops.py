"""No bus stop inside a garden: python3 tools/nature_stops.py [--fix] [route ...]   run by tools/nature_bake.sh after the placement. Fails when something overlaps.
Every stop pole of the network (or of the routes named): its shelter (with the bench inside it), pole and waiting area, and the benches and bins within 14 m, against hedges, walls, fences and houses.
--push: walls and hedges in the space of a stop go round behind it (after the kerbs have moved; run before --fix).
--fix: the waiting area is narrowed to the footway there is; a shelter keeps its place if 1.3 m and .45 m of kerb fit in front of the boundary, moves towards the kerb if that is enough, else the stop is a pole only;
a bench or bin moves towards the kerb or goes; a boundary that reaches the pole itself is cut back."""
import sys, os, json, gzip, math, collections, numpy as np, shapely
from shapely.geometry import Point, LineString, Polygon
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from net_common import load, save, ROOT
from nature_place import Place
FIX = '--fix' in sys.argv; ONLY = [a for a in sys.argv[1:] if a[0] != '-']; HALF = {1: .2, 2: .5, 5: .65, 7: .15}      # half thickness: hedges are 0.7 to 1.25 m deep
P = Place(); IX = load('game/data/net/index.json.gz'); USE = {k for r, v in IX['routes'].items() if not ONLY or r.rsplit('-', 1)[0] in ONLY for _, k in v['stops']}
G = []; REF = []; cells = {}
for k in json.load(open(ROOT + '/game/data/nature/index.json')):
    X, Y = [int(v) * 250 for v in k.split('_')]; cells[k] = load(f'game/data/nature/{k}.json.gz')
    for i, a in enumerate(cells[k]['f']):
        q = [(X + a[j] / 10, Y + a[j + 1] / 10) for j in range(3, len(a) - 1, 2)]
        if len(q) > 1: G.append(LineString(q).buffer(HALF.get(a[0], .12), cap_style=2)); REF.append((k, i))
T = shapely.STRtree(G); cnt = collections.Counter(); out = []; cut = collections.defaultdict(list); dirty = False
def box(x, y, h, l, w): c, s = math.cos(h), math.sin(h); return Polygon([(x + c * a - s * b, y + s * a + c * b) for a, b in ((l / 2, w / 2), (-l / 2, w / 2), (-l / 2, -w / 2), (l / 2, -w / 2))])
def bad(g): return len(T.query(g, 'intersects')) > 0 or any(P.B[i].intersects(g) for i in P.bt.query(g))
def shelter(x, y, h, wd): b = h - math.pi / 2; k = max(0, wd / 2 - .72); return box(x - math.cos(b) * (k + .05), y - math.sin(b) * (k + .05), b, 1.32, 4.0)      # as furniture.js puts it
if '--push' in sys.argv:      # after the kerb has moved: the garden wall goes round the back of the waiting area and the shelter, not the shelter out of the way
    import shapely.ops; n = 0
    for p in IX['poles']:
        if p[0] not in USE: continue
        x, y, h, wx, wy, wl, wd, sh = *p[3:6], *p[8:13]; m = np.array([-math.sin(h), math.cos(h)]); K = np.array([x, y]) - np.array([math.cos(h), math.sin(h)]) * 3.6
        Z = box(*(K + m * (.35 + wd / 2)), h, wl - .2, wd)
        if not bad(Z.buffer(-.05)) and not (sh and bad(shelter(wx, wy, h, wd))): continue
        Z = (shapely.union_all([Z, shelter(wx, wy, h, wd)]).convex_hull if sh else Z).buffer(.16, join_style=2)
        for i in T.query(Z, 'intersects'):
            k, j = REF[i]; X, Y = [int(v) * 250 for v in k.split('_')]; a = cells[k]['f'][j]
            if a is None: continue
            g = LineString([(X + a[q] / 10, Y + a[q + 1] / 10) for q in range(3, len(a) - 1, 2)]); r = [q for q in getattr(g.difference(Z), 'geoms', [g.difference(Z)]) if q.length > .05]; cells[k]['f'][j] = None; n += 1; new = []
            E = Z.exterior; front = Point(*(K + m * .2)); L = E.length
            for u, v in zip(r, r[1:]):      # in at the end of one piece, out at the start of the next: along the back
                s0, s1 = E.project(Point(u.coords[-1])), E.project(Point(v.coords[0])); w = []
                for d in (1, -1):
                    l = ((s1 - s0) * d) % L; w.append(LineString([E.interpolate((s0 + d * l * q / 24) % L) for q in range(25)]).simplify(.02))
                new.append(max(w, key=lambda q: q.distance(front)))
            whole = shapely.ops.linemerge([*r, *new]) if new else None
            for q in ([whole] if whole is not None and whole.geom_type == 'LineString' else [*r, *new]):
                if q.length > .4: cells[k].setdefault('add', []).append(a[:3] + [int(round(v)) for c in q.simplify(.05).coords for v in ((c[0] - X) * 10, (c[1] - Y) * 10)])
    for k, o in cells.items():
        if 'add' in o: o['f'] = [a for a in o['f'] if a] + o.pop('add'); save(f'game/data/nature/{k}.json.gz', o)
    print('walls put behind stops', n); sys.exit()
for p in IX['poles']:
    if p[0] not in USE: continue
    key, nm, let, x, y, h, fx, fy, wx, wy, wl, wd, sh, _ = p; who = f'{nm} {let} ({x:.0f}, {y:.0f})'; n = np.array([-math.sin(h), math.cos(h)]); t = np.array([math.cos(h), math.sin(h)]); K = np.array([x, y]) - t * 3.6
    if len(j := T.query(Point(fx, fy).buffer(.3), 'intersects')): cnt['pole'] += 1; out.append('pole ' + who); [cut[REF[i][0]].append((REF[i][1], Point(fx, fy).buffer(1.2))) for i in j]
    area = lambda d: box(*(K + n * (.35 + d / 2)), h, wl - .2, d)
    if bad(area(wd).buffer(-.05)):
        cnt['waiting area'] += 1; d = next((d for d in np.arange(wd, .85, -.05) if not bad(area(d))), .9); d = round(float(d), 2); c = K + n * (.35 + d / 2); s = sh
        if sh:      # the back of the shelter stands on the back of the area
            w = next((e for e in np.arange(wd, 1.42, -.02) if not bad(shelter(*(K + n * (.35 + e / 2)), h, e))), None); s = int(w is not None)
            if s: d = max(d, round(float(w), 2)); c = K + n * (.35 + d / 2)
            if not s: cnt['shelter'] += 1; out.append(f'shelter {who}: no room, pole only')
            elif w < wd - .01 and bad(shelter(wx, wy, h, wd)): cnt['shelter'] += 1; out.append(f'shelter {who}: {wd - w:.2f} m nearer the kerb')
        if (d, s) == (wd, sh): cnt['waiting area'] -= 1      # as narrow as it can be already
        elif FIX: p[8], p[9], p[11], p[12] = round(float(c[0]), 2), round(float(c[1]), 2), d, s; dirty = True
Q = shapely.STRtree([Point(p[3], p[4]) for p in IX['poles'] if p[0] in USE]); import glob
for f in sorted(glob.glob(ROOT + '/game/data/net/t_*.json.gz')):
    d = json.load(gzip.open(f)); m = 0
    for c in d['furn']:
        keep = []
        for r in c[2]:
            if r[0] in ('bench', 'bin') and len(Q.query(Point(r[1], r[2]), 'dwithin', 14)) and bad(g := box(r[1], r[2], r[3], *((.6, 1.65) if r[0] == 'bench' else (.5, .58))).buffer(-.02)):
                m += 1; cnt[r[0]] += 1; q = P.road(r[1], r[2]); to = None
                if q:
                    l = math.hypot(q[1], q[2]) or 1
                    for e in np.arange(.1, max(.1, q[0] - .55), .1):
                        z = (r[1] + q[1] / l * e, r[2] + q[2] / l * e)
                        if not bad(box(*z, r[3], *((.6, 1.65) if r[0] == 'bench' else (.5, .58)))): to = z; break
                out.append(f'{r[0]} ({r[1]}, {r[2]}): ' + ('nearer the kerb' if to else 'no room'))
                if FIX and not to: continue
                if FIX: r[1], r[2] = round(to[0], 2), round(to[1], 2)
            keep.append(r)
        c[2] = keep
    if FIX and m: save(f, d)
if FIX and dirty: save('game/data/net/index.json.gz', IX)
if FIX:
    for k, L in cut.items():
        X, Y = [int(v) * 250 for v in k.split('_')]; d = cells[k]; f2 = []; who = collections.defaultdict(list); [who[i].append(z) for i, z in L]
        for i, a in enumerate(d['f']):
            if i not in who: f2.append(a); continue
            g = LineString([(X + a[j] / 10, Y + a[j + 1] / 10) for j in range(3, len(a) - 1, 2)]).difference(shapely.union_all(who[i]))
            f2 += [a[:3] + [v for c in l.coords for v in (int(round((c[0] - X) * 10)), int(round((c[1] - Y) * 10)))] for l in getattr(g, 'geoms', [g]) if l.length > 1.2]
        d['f'] = f2; save(f'game/data/nature/{k}.json.gz', d)
cnt = +cnt; print('\n'.join(out)); print('put right' if FIX else 'overlapping at stops', dict(cnt), 'of', len(USE), 'stops')
if cnt and not FIX: sys.exit(1)

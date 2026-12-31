"""An opening wherever a car stands in a front garden: python3 tools/nature_drives.py [--fix] [--kerbs out.json]      after nature_footway.py and tools/cars_drives.py; exits with 1 while something is in the way
Slots: kind 2 of the net tiles, moved as game/assets/cars/drives.json says. Boundaries across the way out get 3 m, those along it only what the car needs. Shrubs and garden trees in the way go, trees within 1.2 m of the kerb stay.
--kerbs writes where each way out crosses the kerb: [x, y, heading out to the road, width]."""
import sys, os, json, glob, math, collections, shapely
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shapely.geometry import Point, LineString, Polygon
from net_common import load, save, ROOT
import nature_paving_ras as R
FIX = '--fix' in sys.argv; C = collections.Counter(); K = []; Z = []; LEN, WID, GAP, FAR = 4.7, 1.9, 3., 14
MV = {(x, y): m for x, y, m in json.load(open(ROOT + '/game/assets/cars/drives.json'))}; on = lambda x, y: R.kind(x, y) in (0, 1)
def box(x, y, h, a, b, wd): c, s = math.cos(h), math.sin(h); return Polygon([(x + c * u - s * v, y + s * u + c * v) for u, v in ((a, wd / 2), (b, wd / 2), (b, -wd / 2), (a, -wd / 2))])
for f in sorted(glob.glob(ROOT + '/game/data/net/t_*.json.gz')):
    for _, _, L in load(os.path.relpath(f, ROOT))['park']:
        for p in L:
            if p[3] != 2 or (m := MV.get((round(p[0]), round(p[1])), 0)) == 99: continue
            h = p[2]; x, y = p[0] / 10 + math.cos(h) * m / 10, p[1] / 10 + math.sin(h) * m / 10; far = lambda q: next((d / 4 for d in range(0, FAR * 4) if on(x + math.cos(h) * d / 4 * q, y + math.sin(h) * d / 4 * q)), 99)
            a, b = far(1), far(-1); C['cars'] += 1
            if min(a, b) == 99: C['no road within 14 m, left as it is'] += 1; continue
            h = h if a <= b else h + math.pi; d = min(a, b); K.append([round(x + math.cos(h) * d, 2), round(y + math.sin(h) * d, 2), round(h % (2 * math.pi), 3), GAP])
            e = -LEN / 2 - .1; Z.append((h, *[shapely.union_all([box(x, y, h, e, LEN / 2 + .1, wc), box(x, y, h, LEN / 2, d + .2, wo)]) for wc, wo in ((WID + .5, GAP), (WID + .24, WID + .24), (WID + .6, WID + .5))], box(x, y, h, e, LEN / 2 + .1, WID + .1)))
T = shapely.STRtree([z[1] for z in Z]); touched = set()
for f in sorted(glob.glob(ROOT + '/game/data/nature/*_*.json.gz')):
    k = os.path.basename(f)[:-8].split('_')
    try: X, Y = int(k[0]) * 250, int(k[1]) * 250
    except ValueError: continue
    f = os.path.relpath(f, ROOT); o = load(f); F = []; n = 0
    if not len(T.query(shapely.box(X - 10, Y - 10, X + 260, Y + 260))): continue
    for a in o['f']:
        P = [(X + a[i] / 10, Y + a[i + 1] / 10) for i in range(3, len(a) - 1, 2)]; g = LineString(P) if len(P) > 1 else None
        I = T.query(g, 'intersects') if g is not None and a[0] not in (13, 14) else []
        if not len(I): F.append(a); continue
        cut = []
        for i in I:
            h, wide, slim, _, car = Z[i]
            if a[0] in (18, 19):
                if g.intersects(car): cut.append(g.buffer(1)); touched.add(int(i))
                continue
            for u, v in zip(P, P[1:]):
                s = LineString([u, v]); across = abs(math.sin(math.atan2(v[1] - u[1], v[0] - u[0]) - h)) > .5; z = wide if across else slim
                if s.length > .01 and s.intersection(z).length > .25: cut.append(s.intersection(z).buffer(.02)); touched.add(int(i))
        if not cut: F.append(a); continue
        n += 1; C['boundaries opened'] += 1; g = g.difference(shapely.union_all(cut))
        for z in getattr(g, 'geoms', [g]):
            if z.length > .5: F.append([*a[:3], *[round(v) for p in z.coords for v in ((p[0] - X) * 10, (p[1] - Y) * 10)]])
    o['f'] = F
    for t, w in (('t', 'garden trees out'), ('s', 'shrubs out')):
        keep = []
        for a in o[t]:
            p = Point(X + a[0] / 10, Y + a[1] / 10); I = [i for i in T.query(p, 'intersects') if Z[i][3].contains(p)]
            if not I or t == 't' and any(on(p.x + 1.2 * math.cos(q * math.pi / 8), p.y + 1.2 * math.sin(q * math.pi / 8)) for q in range(16)): keep.append(a)
            else: C[w] += 1; n += 1; touched.update(map(int, I))
        o[t] = keep
    if n and FIX: save(f, o)
C['cars given a way out'] = len(touched); print('front garden cars', dict(C), 'opened' if FIX else '')
if '--kerbs' in sys.argv: json.dump(K, open(sys.argv[sys.argv.index('--kerbs') + 1], 'w'), separators=(',', ':'))
sys.exit(1 if touched and not FIX else 0)

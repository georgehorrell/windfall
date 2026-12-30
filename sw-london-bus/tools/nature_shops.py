"""What stands between a shopfront and the kerb: python3 tools/nature_shops.py [-v] [--fix]      exits with 1 while anything is left
Front walls, hedges, fences, garden plants, house bins, and trees with the trunk in a doorway, over the width of the shopfront and half a metre each side (tools/survey/shop_list.json, shop_corners.json, keep_clear.json).
--fix takes plants and boundaries out of the cells; bins: nature_bins.py."""
import sys, os, json, glob, math, collections, shapely
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from net_common import load, save, ROOT
from shapely.geometry import Point, LineString
from shapely.strtree import STRtree
from nature_place import shop_yards
A, _ = shop_yards(); T = STRtree([a.buffer(-.1) for a in A]); C = collections.Counter(); out = []; street = 0
D = STRtree([Point(x + math.cos(h) * .6 - math.sin(h) * o, y + math.sin(h) * .6 + math.cos(h) * o) for x, y, h, w, o, *_ in json.load(open(ROOT + '/data/shops.json'))['s']])
for f in glob.glob(ROOT + '/game/data/nature/*_*.json.gz'):
    X, Y = [int(v) * 250 for v in os.path.basename(f)[:-8].split('_')]; o = load(f)
    gone = []
    for w in 'st':
        for a in o[w]:
            p = Point(X + a[0] / 10, Y + a[1] / 10)
            if not len(T.query(p, 'intersects')): continue
            if w == 't' and not len(D.query(p, 'dwithin', 1.4)): street += 1; continue
            C['plant' if w == 's' else 'tree in a doorway'] += 1; out.append((w, round(p.x, 1), round(p.y, 1))); gone.append((w, a))
    for a in o['f']:
        P = [(X + a[i] / 10, Y + a[i + 1] / 10) for i in range(3, len(a) - 1, 2)]
        if len(P) > 1 and any(A[i].buffer(-.1).intersection(LineString(P)).length > .25 for i in T.query(LineString(P), 'intersects')): C['wall, hedge or fence'] += 1; out.append(('f', a[0], *P[0], *P[-1], round(LineString(P).length, 1))); gone.append(('f', a))
    if gone and '--fix' in sys.argv:
        for w, a in gone:
            i = o[w].index(a); o[w].pop(i)
            if w != 'f': continue
            g = LineString([(X + a[j] / 10, Y + a[j + 1] / 10) for j in range(3, len(a) - 1, 2)]); g = g.difference(shapely.union_all([A[k] for k in T.query(g, 'intersects')]))      # what is left beside the shop stays
            for q in getattr(g, 'geoms', [g]):
                if q.length > 1: o[w].insert(i, a[:3] + [v for c in q.coords for v in (round((c[0] - X) * 10), round((c[1] - Y) * 10))]); i += 1
        save(f, o)
for f in glob.glob(ROOT + '/game/data/net/t_*.json.gz'):
    for g in load(f).get('furn', []):
        for q in g[2]:
            if q[0] == 'wheelie' and len(T.query(Point(q[1], q[2]), 'intersects')): C['house bin'] += 1; out.append(tuple(q[:3]))
if '-v' in sys.argv: print(*out, sep='\n')
print('left before', len(A), 'shopfronts:', sum(C.values()), dict(C), '| street trees that stay', street)
sys.exit(1 if C else 0)

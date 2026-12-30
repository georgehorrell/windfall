"""Nothing grows on the tarmac of a petrol station: python3 tools/nature_forecourts.py [--fix]      exits with 1 while something does
Trees, shrubs, walls and hedges on tarmac or concrete within 7 m of a station (outlines: tools/survey/ground_forecourts.json.gz, from the ground module). Run after nature_place.py, before nature_paving.py."""
import sys, os, json, gzip, math, collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shapely.geometry import Polygon, Point, LineString
from shapely.strtree import STRtree
from net_common import load, save, ROOT
import nature_paving_ras as R
A = [Polygon(o).buffer(0).buffer(7) for o, _ in load('tools/survey/ground_forecourts.json.gz')]; C = collections.Counter(); FIX = '--fix' in sys.argv
for k in {(math.floor(x / 250), math.floor(y / 250)) for a in A for x in (a.bounds[0], a.bounds[2]) for y in (a.bounds[1], a.bounds[3])}:
    f = f'game/data/nature/{k[0]}_{k[1]}.json.gz'
    if not os.path.exists(ROOT + '/' + f): continue
    o = load(f); X, Y = k[0] * 250, k[1] * 250; near = [a for a in A if a.intersects(Polygon([(X, Y), (X + 250, Y), (X + 250, Y + 250), (X, Y + 250)]))]; n = 0
    bad = lambda x, y: R.kind(x, y) in (5, 12) and any(a.contains(Point(x, y)) for a in near)
    for w in 'ts':
        keep = [a for a in o[w] if not bad(X + a[0] / 10, Y + a[1] / 10)]; C[w] += len(o[w]) - len(keep); n += len(o[w]) - len(keep); o[w] = keep
    keep = []
    for a in o['f']:
        g = LineString([(X + a[i] / 10, Y + a[i + 1] / 10) for i in range(3, len(a) - 1, 2)]) if len(a) > 6 else None
        if g is not None and g.length > .5:
            q = [g.interpolate((i + .5) / 9, normalized=True) for i in range(9)]
            if sum(bad(p.x, p.y) for p in q) > 4: C['f'] += 1; n += 1; continue
        keep.append(a)
    o['f'] = keep
    if n and FIX: save(f, o)
print('growing on forecourts', dict(C), 'removed' if FIX else ''); sys.exit(1 if sum(C.values()) and not FIX else 0)

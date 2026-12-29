"""Which map-made buildings, trees and garden boundaries the Ferry Road module replaces. Run again whenever game/data/buildings or game/data/nature is rebuilt: the numbers move.
usage: python3 tools/riverside_ferry_hide.py [--nature]
Writes tools/survey/riverside_hide.json, [x, y] points inside the buildings that tools/buildings_data.py must leave out. Points found before are kept, since once a bake has left a building out it can no longer be seen here.
--nature takes the trees, shrubs and garden boundaries that stand in the new walls and forecourts out of game/data/nature (run it after every tools/nature_place.py; a second run finds nothing)."""
import sys, os, json, gzip
from shapely.geometry import Polygon, Point, LineString; from shapely.ops import unary_union
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); F = json.load(open(R + '/game/assets/riverside_ferry/footprints.json'))
P = [Polygon([(q[i], q[i + 1]) for i in range(0, len(q), 2)]).buffer(0) for c in F.values() for e in c for q in [e['q']] if e['h'] > 1.5]
# outlines of the replaced buildings on the map (OSM), metres; the corner of a new wall may stand a little inside the old one
OLD = [[(431.5,-108),(446.5,-94.9),(435.1,-81.7),(420.1,-93.6)],[(447.9,-94.4),(457.5,-86.1),(448.7,-75.8),(439.5,-83.9)],[(459.4,-84.3),(468.7,-75.8),(459.7,-66),(450.5,-74)],[(470.4,-73.8),(479.8,-65.6),(467.5,-50.4),(458.6,-61)],[(480.7,-65.4),(492.8,-54.2),(479.1,-39.5),(467.3,-50.2)],
 [(500.3,-78.4),(497.3,-81.3),(510.7,-94.9),(513.7,-92),(513.1,-84.1),(504.7,-74.7)],[(512.3,-67),(505.3,-74),(523.5,-93.1),(528.2,-88.2),(529,-80.6),(518,-72.6)],[(512.3,-67),(518,-72.6),(530.2,-63),(523.8,-56.1)]]
U = unary_union(P + [Polygon(o).buffer(.4) for o in OLD]); HF = R + '/tools/survey/riverside_hide.json'; pts = [p for p in (json.load(open(HF)) if os.path.exists(HF) else []) if not isinstance(p, str)]; had = len(pts); nat = {}
GHOST = [Point(p).buffer(2.5) for p in [(542.7, -28.1), (534.3, -51.2), (562.6, -37.3)]]      # trees the map has here and no laser flight since 2012 does; the first stood in front of the bridge
for c in ['1_-1', '2_-1', '1_0', '2_0']:
    X, Y = [int(v) * 250 for v in c.split('_')]; f = f'{R}/game/data/buildings/{c}.json.gz'
    if os.path.exists(f):
        for i, b in enumerate(json.load(gzip.open(f))['b']):
            o = b[10]; q = [(X + o[k] / 10, Y + o[k + 1] / 10) for k in range(0, len(o), 2)] if o and not isinstance(o[0], list) else [(X + w[0] / 10, Y + w[1] / 10) for w in o]
            if len(q) < 3: continue
            g = Polygon(q).buffer(0)
            if g.area and g.intersection(U).area > .5 * g.area:
                if any(g.buffer(.3).contains(Point(p)) for p in pts): continue
                r = g.representative_point(); pts.append([round(r.x, 1), round(r.y, 1)])
    f = f'{R}/game/data/nature/{c}.json.gz'
    if os.path.exists(f):
        d = json.load(gzip.open(f)); N = nat.setdefault(c, {}); clear = unary_union([p.buffer(.8) for p in P] + [Polygon([(500, -80.5), (497, -78), (504, -66), (526, -48), (533, -60), (524, -94), (513, -101), (497, -84)])])
        clear_t = unary_union([clear] + GHOST)
        N['t'] = [i for i, t in enumerate(d['t']) if clear_t.contains(Point(X + t[0] / 10, Y + t[1] / 10))]
        front = clear.union(Polygon([(500, -70), (504, -64), (510, -58), (526, -48), (512, -70)])); N['f'] = [i for i, t in enumerate(d['f']) if front.intersects(LineString([(X + t[k] / 10, Y + t[k + 1] / 10) for k in range(3, len(t) - 1, 2)]).interpolate(.5, normalized=True))]
        N['s'] = [i for i, t in enumerate(d['s']) if front.contains(Point(X + t[0] / 10, Y + t[1] / 10))]
        if '--nature' in sys.argv and any(N.values()):
            for q in N: s_ = set(N[q]); d[q] = [v for i, v in enumerate(d[q]) if i not in s_]
            with gzip.GzipFile(f, 'wb', 9, mtime=0) as h: h.write(json.dumps(d, separators=(',', ':')).encode())
json.dump(pts, open(HF, 'w')); print(len(pts), 'buildings to leave out,', len(pts) - had, 'new;', 'removed' if '--nature' in sys.argv else 'would remove', {c: {q: len(v) for q, v in n.items()} for c, n in nat.items()})

"""Front gardens stand back where cars park at an angle behind the kerb: python3 tools/nature_bays.py [--fix]      exits with 1 while something is in the way
Strips: tools/survey/parked_rows.json. Walls, hedges and fences move straight back to the line `walk` metres from the kerb, side walls get shorter, shrubs in between go, and the houses' own paths and drives end there. Trees stay, they are surveyed. Run after nature_place.py, before nature_paving.py."""
import sys, os, json, gzip, math, collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shapely
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import substring
from net_common import load, save, ROOT
import net_drives as ND, ground_bake as G
FIX = '--fix' in sys.argv; C = collections.Counter(); D = load('game/data/drives.json.gz'); T = collections.defaultdict(list); xy = lambda a: [(a[i] / 10, a[i + 1] / 10) for i in range(0, len(a), 2)]
B = G.Bake()
for e in json.load(open(ROOT + '/tools/survey/parked_rows.json'))['strips']:
    l = substring(LineString(xy(D[e['line']]['line'])), e['from'], e['to']); zone = l.buffer(e['side'] * 16, single_sided=True); x0, y0, x1, y1 = zone.bounds
    for k in {(math.floor(x / 250), math.floor(y / 250)) for x, y in shapely.get_coordinates(shapely.segmentize(zone.boundary, 20))}: T[k].append((l, e, zone))
for (cx, cy), L in sorted(T.items()):
    f = f'game/data/nature/{cx}_{cy}.json.gz'
    if not os.path.exists(ROOT + '/' + f): continue
    X, Y = cx * 250, cy * 250; o = load(f); n = 0; road = B.road((X - 32, Y - 32, X + 282, Y + 282))[0]
    for l, e, zone in L:
        shapely.prepare(zone); at = lambda x, y: (Point(x, y), road.distance(Point(x, y)))
        def back(x, y):
            """the same place, straight away from the road, at least `walk` from the kerb"""
            for _ in range(4):
                p, d = at(x, y)
                if d >= e['walk'] - .02 or not zone.contains(p): break
                s = min(max(l.project(p), 1), l.length - 1); a, b = l.interpolate(s - 1), l.interpolate(s + 1); q = math.hypot(b.x - a.x, b.y - a.y); m = (e['walk'] - d) * e['side'] / q; x, y = x - (b.y - a.y) * m, y + (b.x - a.x) * m
            return x, y
        keep = []
        for s in o['s']:
            p, d = at(X + s[0] / 10, Y + s[1] / 10)
            if d < e['walk'] + .3 and zone.contains(p): C['shrubs away'] += 1; n += 1
            else: keep.append(s)
        o['s'] = keep; keep = []
        for a in o['f']:
            P = [(X + a[i] / 10, Y + a[i + 1] / 10) for i in range(3, len(a) - 1, 2)]; Q = [back(*p) for p in P]
            if max((math.dist(p, q) for p, q in zip(P, Q)), default=0) < .06: keep.append(a); continue
            n += 1; W = [[round((x - X) * 10), round((y - Y) * 10)] for x, y in Q]; W = [w for i, w in enumerate(W) if not i or w != W[i - 1]]
            if len(W) < 2 or LineString(W).length < 6: C['too short, away'] += 1; continue
            C['moved back'] += 1; keep.append(a[:3] + [v for w in W for v in w])
        o['f'] = keep
    if n and FIX: save(f, o)
for (cx, cy), L in sorted(T.items()):                                  # the houses' own front paths and drives end at the same line: plot depth in game/data/buildings
    f = f'game/data/buildings/{cx}_{cy}.json.gz'
    if not os.path.exists(ROOT + '/' + f): continue
    X, Y = cx * 250, cy * 250; o = load(f); n = 0; road = B.road((X - 32, Y - 32, X + 282, Y + 282))[0]
    for b in o['b']:
        q = b[17] if len(b) > 17 else 0; w = [w for w in (b[10] if isinstance(b[10], list) else []) if isinstance(w, list) and w[4] >= 3]; w = max(w, key=lambda w: math.hypot(w[2] - w[0], w[3] - w[1]) / 10 - w[6] * .02 + 2 * (w[4] == 4), default=None)      # the front, as buildings.worker.js picks it
        if not q or not w: continue
        x0, y0, x1, y1 = X + w[0] / 10, Y + w[1] / 10, X + w[2] / 10, Y + w[3] / 10; g = math.hypot(x1 - x0, y1 - y0); u, v = (y1 - y0) / g, -(x1 - x0) / g; mx, my = (x0 + x1) / 2, (y0 + y1) / 2
        for l, e, zone in L:
            d = road.distance(Point(mx, my)); s = l.project(Point(mx, my)); D_ = round((d - e['walk']) * 10)
            if not (1 < s < l.length - 1 and d < 18 and l.buffer(e['side'] * 24, single_sided=True).contains(Point(mx, my)) and abs(road.distance(Point(mx + u, my + v)) - d + 1) < .3): continue
            D_ = max(D_, 5); E = (b[16].get('front') or {}).get('end') if isinstance(b[16], dict) else None      # end: how far out the path may go, read along the front
            if q[0] > D_ + 1 or E and max(E) > D_ + 1:
                q[0] = min(q[0], D_); C['front plots shortened'] += 1; n += 1
                if E: b[16]['front']['end'] = [min(v, D_) for v in E]
    if n and FIX: save(f, o)
print('in the way of cars at an angle', dict(C), 'put right' if FIX else ''); sys.exit(1 if C and not FIX else 0)

"""Front walls, hedges and fences that stand at the kerb though the photographs show a footway before them: python3 tools/nature_footway.py [--fix]      run by nature_bake.sh after nature_front.py; exits with 1 while something stands there
nature_place.py measures the garden line from the middle of the road by the usual width; where the road was measured wider since, that line fell on the kerb. tools/survey/footways.json: [route, from, to, side, metres of footway behind the kerb, how it is known].
Boundaries go back to that line, walls between two gardens end there, shrubs and garden trees move along; what would touch a house is left out. Trees within 1.1 m of the kerb are street trees and stay."""
import sys, os, json, math, collections, shapely
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shapely.geometry import Point, LineString, Polygon
from net_common import load, save, xy, ROOT
from nature_place import World
FIX = '--fix' in sys.argv; w = World(); road = shapely.union_all([p.buffer(0) for p in w.spoly]); shapely.prepare(road); w.buildings(); C = collections.Counter(); D = load('game/data/drives.json.gz'); cells = {}
def cell(k):
    f = f'game/data/nature/{k[0]}_{k[1]}.json.gz'
    if k not in cells: cells[k] = load(f) if os.path.exists(ROOT + '/' + f) else None
    return cells[k]
edge = road.boundary; shapely.prepare(edge)
def back(x, y, m, n0):
    """(x, y) carried away from the road until it is m from the kerb"""
    for _ in range(4):
        p = Point(x, y); q = shapely.shortest_line(p, edge).coords[1]; d = math.dist((x, y), q); inside = road.contains(p)
        if not inside and d > m - .02: break
        n = n0 if d < .05 else ((x - q[0]) / d, (y - q[1]) / d) if not inside else ((q[0] - x) / d, (q[1] - y) / d); g = m - d if not inside else m + d; x += n[0] * g; y += n[1] * g
    return x, y
near = lambda g, r: [w.btree.geometries[i] for i in w.btree.query(g, 'dwithin', r)]
for rt, s0, s1, side, m, _ in json.load(open(ROOT + '/tools/survey/footways.json')):
    L = LineString(xy(D[rt]['line'])); sg = 1 if side == 'L' else -1; S = [s0 + (s1 - s0) * i / 40 for i in range(41)]; N = []
    for s in S: a, b = L.interpolate(s - 1.5), L.interpolate(s + 1.5); l = a.distance(b); p = L.interpolate(s); N.append((p.x, p.y, -(b.y - a.y) / l * sg, (b.x - a.x) / l * sg))
    Z = Polygon([(x + a, y + b) for x, y, a, b in N] + [(x + a * 15, y + b * 15) for x, y, a, b in N[::-1]]).buffer(0); shapely.prepare(Z); n0 = N[20][2:]
    for k in {(math.floor(x / 250) + i, math.floor(y / 250) + j) for x, y, *_ in N[::5] for i in (-1, 0, 1) for j in (-1, 0, 1)}:
        o = cell(k)
        if not o or not Z.intersects(shapely.box(k[0] * 250, k[1] * 250, k[0] * 250 + 250, k[1] * 250 + 250)): continue
        X, Y = k[0] * 250, k[1] * 250; F = []
        for a in o['f']:
            P = [(X + a[i] / 10, Y + a[i + 1] / 10) for i in range(3, len(a) - 1, 2)]; hit = [Z.contains(Point(p)) and (road.distance(Point(p)) < m - .1) for p in P]
            if a[0] in (13, 14, 18) or not any(hit): F.append(a); continue
            q = [back(*p, m, n0) if h else p for p, h in zip(P, hit)]; g = LineString(q) if len(q) > 1 else None; C['runs'] += 1
            if g is None or g.length < .5: C['too short now, left out'] += 1; continue
            B = near(g, .35)
            if B and a[0] not in (0, 2, 4) or B and LineString(P).distance(shapely.union_all(B)) > .35: g = g.difference(shapely.union_all(B).buffer(.35))
            for z in getattr(g, 'geoms', [g]):
                if z.length > .5: F.append([*a[:3], *[round(v) for p in z.coords for v in ((p[0] - X) * 10, (p[1] - Y) * 10)]])
        o['f'] = F
        for t in 'ts':
            K = []
            for a in o[t]:
                p = Point(X + a[0] / 10, Y + a[1] / 10); d = road.distance(p)
                if not Z.contains(p) or not (1.1 if t == 't' else .01) < d < m + (.45 if t == 't' else .25): K.append(a); continue
                x, y = back(p.x, p.y, m + (.6 if t == 't' else .35), n0); C[{'t': 'garden trees', 's': 'shrubs'}[t]] += 1
                if near(Point(x, y), .4): C['no room, left out'] += 1; continue
                a = [round((x - X) * 10), round((y - Y) * 10), *a[2:]]
                if t == 't' and len(a) > 6 and a[5] >= 0: a[6] = round((m + .6) * 10)
                K.append(a)
            o[t] = K
        if FIX: save(f'game/data/nature/{k[0]}_{k[1]}.json.gz', o)
print('at the kerb', dict(C), 'moved' if FIX else ''); sys.exit(1 if C and not FIX else 0)

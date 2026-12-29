"""Occasional works along the bus routes: scaffolds on house fronts that stand in front gardens, and small utility digs in verges.
Everything stays off the carriageway and the footway. Run after nature_place.py.
Writes game/assets/furniture/works.json.gz: {"cx_cy": [["scaffold", x, y, h, bays, eaves] | ["dig", x, y, h, seed]]}, x,y in metres, h = towards the road."""
import sys, os, json, gzip, math, collections, numpy as np, shapely
from shapely.geometry import Polygon, Point, box
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from net_common import load, xy, ROOT
from ground_bake import hsh
from nature_place import Place
from nature_survey import Survey
S = Place(); SV = Survey(S); R = S.routes; shapely.prepare(R); out = collections.defaultdict(list); near = []
put = lambda x, y, *a: out[f'{math.floor(x / 250)}_{math.floor(y / 250)}'].append([a[0], round(x, 2), round(y, 2), *a[1:]])
gap = lambda x, y, r: all((x - a) ** 2 + (y - b) ** 2 > r * r for a, b in near)
# ---- houses: two storeys, a straight front, garden deep enough for the outer standards
FR = load('game/data/buildings/fronts.json.gz')['fronts']; ok = lambda g: [FR[i] for i in S.ft.query(g.buffer(1)) if g.distance(S.fr[i][0]) < .7]
C = []
for g in S.B:
    if not 42 < g.area < 130 or g.distance(R) > 28: continue
    c = g.centroid; own = ok(g); H = max([o[7] / 10 for o in own], default=0)
    if any(o[6] for o in own) or not 4.8 < H < 6.6: continue
    mr = np.array(g.minimum_rotated_rectangle.exterior.coords)[:4]
    if g.area < .85 * g.minimum_rotated_rectangle.area: continue
    q = shapely.shortest_line(c, R); e = np.array(q.coords[1]) - [c.x, c.y]; m = [(mr[k] + mr[(k + 1) % 4]) / 2 - [c.x, c.y] for k in range(4)]; k = max(range(4), key=lambda k: m[k] @ e / np.hypot(*m[k])); f = m[k] / np.hypot(*m[k]); w = np.hypot(*(mr[(k + 1) % 4] - mr[k])); bays = int((w + .3) // 2.1)
    if not 2 <= bays <= 4: continue
    M = np.array([c.x, c.y]) + m[k]; t = np.array([-f[1], f[0]]); hw = bays * 1.05; P = [M + f * d + t * s for d in (.1, 1.75) for s in (-hw, 0, hw)]
    if any(S.foot(*p) < .3 or (S.road(*p, 6) or [9])[0] < 1 for p in P): continue
    if any(S.B[i].distance(Point(*p)) < .05 for p in P[3:] for i in S.bt.query(Point(*p).buffer(.1))): continue
    C.append((hsh(c.x * 10, c.y * 10, 77), M, f, bays, H))
n = 0
for u, M, f, bays, H in sorted(C, key=lambda c: c[0]):
    if not gap(*M, 520): continue
    near.append(tuple(M)); n += 1; put(*M, 'scaffold', round(math.atan2(f[1], f[0]), 3), bays, round(min(6., H), 1))
print('scaffolds', n, 'of', len(C))
# ---- digs: 3.4 x 2 m of verge behind the footway
T = collections.defaultdict(list)
for k in json.load(open(ROOT + '/game/data/nature/index.json')):
    a, b = map(int, k.split('_')); d = json.load(gzip.open(f'{ROOT}/game/data/nature/{k}.json.gz')); q = lambda x, y: (a * 250 + x / 10, b * 250 + y / 10)
    for t in d['t']: x, y = q(*t[:2]); T[int(x // 10), int(y // 10)].append((x, y, 1.4))
    for l in d['f']:
        P = [np.array(q(*l[i:i + 2])) for i in range(3, len(l), 2)]
        for p0, p1 in zip(P, P[1:]):
            for s in np.linspace(0, 1, 2 + int(np.hypot(*(p1 - p0)))): x, y = p0 + (p1 - p0) * s; T[int(x // 10), int(y // 10)].append((x, y, 2.4))
free = lambda x, y: all((x - a) ** 2 + (y - b) ** 2 > (r + .9) ** 2 for i in (-1, 0, 1) for j in (-1, 0, 1) for a, b, r in T[int(x // 10) + i, int(y // 10) + j])
n = 0; C = []
for L in shapely.get_parts(shapely.line_merge(R) if R.geom_type != 'LineString' else R):
    for s in np.arange(5, L.length - 5, 9):
        p, q = L.interpolate(s), L.interpolate(s + 1); t = np.array([q.x - p.x, q.y - p.y]); t /= np.hypot(*t) + 1e-9
        for sg in (1, -1):
            nn = np.array([-t[1], t[0]]) * sg; u = hsh(p.x, p.y, 5 + sg)
            for d in np.arange(4, 11, .4):
                c = np.array([p.x, p.y]) + nn * d
                if S.foot(*c) > 1.5: break
            else: continue
            K = [c + nn * a + t * b for a in (-1, 0, 1) for b in (-1.8, 0, 1.8)]
            if any(S.foot(*k) < .3 or (S.road(*k, 6) or [9])[0] < 2 for k in K) or S.bdist(*c, 6) < 4.5 or not all(free(*k) for k in K) or S.river.distance(Point(*c)) < 12: continue
            C.append((u, c, -nn))
for u, c, f in sorted(C, key=lambda c: c[0]):
    if not gap(*c, 480): continue
    near.append(tuple(c)); n += 1; put(*c, 'dig', round(math.atan2(f[1], f[0]), 3), int(u * 999))
print('digs', n, 'of', len(C)); os.makedirs(ROOT + '/game/assets/furniture', exist_ok=True)
# ---- the real street: lamps, stands, benches, boxes read from photos and the map (furniture.js lays them over the net module's guesses)
items = collections.defaultdict(list)
for o in SV.furn: items[f"{math.floor(o['x'] / 250)}_{math.floor(o['y'] / 250)}"].append(o)
pts = lambda g, st: [int(round(v)) for l in getattr(g, 'geoms', [g]) for d in np.arange(0, l.length + st, st) for v in l.interpolate(min(d, l.length)).coords[0]]
out['street'] = dict(zone=pts(SV.zonel, 10), zoneDrop=['lamp', 'bollard', 'cyclestand', 'postbox', 'phone', 'guardrail', 'bench'], route=pts(SV.L, 40), routeDrop=['postbox', 'phone', 'cyclestand'], items=items)
b = gzip.compress(json.dumps(out, separators=(',', ':')).encode(), 9, mtime=0); open(ROOT + '/game/assets/furniture/works.json.gz', 'wb').write(b); print(len(b), 'bytes')

"""Footway centre lines for pedestrians: the kerb line pushed outwards, kept clear of buildings. python3 tools/people_paths.py -> game/assets/people/paths.json.gz
[[busy 0..100, closed 0/1, [x0,y0,dx,dy,...] dm], ...] ordered with the carriageway on the right-hand side."""
import gzip, json, multiprocessing as mp, os, sys, numpy as np, shapely
from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import linemerge
from shapely.strtree import STRtree
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); load = lambda p: json.load(gzip.open(f'{R}/{p}')); xy = lambda a: [(a[i] / 10, a[i + 1] / 10) for i in range(0, len(a), 2)]
BUSY = {k: 100 for k in ('Broad Street', 'King Street', 'York Street', 'George Street', 'The Quadrant', 'Church Street', 'Clarence Street', 'Eden Street', 'Fife Road', 'Castle Street', 'Hill Street')} | {k: 65 for k in ('High Street', 'Heath Road', 'London Road', 'Wood Street', 'The Causeway', 'Hill Rise', 'Red Lion Street', 'Paradise Road', 'Upper Richmond Road West', 'Barnes High Street', 'Kew Road', 'Sheen Road', 'Church Road', 'Hampton Court Road')}
W = {'primary': 38, 'trunk': 25, 'secondary': 36, 'tertiary': 26, 'residential': 12, 'living_street': 14, 'unclassified': 12, 'service': 4, 'pedestrian': 80}
routes = shapely.union_all([LineString(xy(r['line'])).simplify(2) for r in load('data/routes.json.gz')]); zone = routes.buffer(130, quad_segs=4)
sys.path.insert(0, R + '/tools'); import ground_bake as GB; bake = GB.Bake(); CX = lambda v: int(np.floor(v / 250))
cells = [tuple(map(int, c.split('_'))) for c in json.load(open(f'{R}/game/data/ground/index.json'))]; cells = [c for c in cells if zone.intersects(box(c[0] * 250, c[1] * 250, c[0] * 250 + 250, c[1] * 250 + 250))]
def kerb(c): return bake.road((c[0] * 250 - 32, c[1] * 250 - 32, c[0] * 250 + 282, c[1] * 250 + 282))[0].intersection(box(c[0] * 250, c[1] * 250, c[0] * 250 + 250, c[1] * 250 + 250)).buffer(.02)
with mp.get_context('fork').Pool(4) as pool: S = shapely.union_all(pool.map(kerb, cells, chunksize=4))      # the very kerb line the ground is baked with: bays, bus stops, patches and refuges
B = [Polygon(xy(p[9])).buffer(0) for c in load('data/buildings.json.gz')['cells'].values() for b in c for p in b if p[0] < 25 and len(p[9]) > 5]
for x, y in cells:                                                     # and the buildings as they stand in the game (Barnes is only there), and front walls, hedges and fences
    try: B += [Polygon([(x * 250 + r[i] / 10, y * 250 + r[i + 1] / 10) for i in range(0, len(r) - 2, 3)]).buffer(0) for b in load(f'game/data/buildings/{x}_{y}.json.gz')['b'] for r in b[11] if len(r) > 8]
    except FileNotFoundError: pass
B = [b for b in B if not b.is_empty]; F = []
for x, y in cells:
    try: F += [LineString(q) for a in load(f'game/data/nature/{x}_{y}.json.gz')['f'] if len(q := [(x * 250 + a[i] / 10, y * 250 + a[i + 1] / 10) for i in range(3, len(a) - 1, 2)]) > 1]
    except FileNotFoundError: pass
BU = shapely.union_all([b.buffer(.45, quad_segs=1, join_style='mitre') for b in B] + [g.buffer(.4, quad_segs=2) for g in F])
print(len(cells), 'cells', len(B), 'buildings', len(F), 'walls', flush=True)
a = S.buffer(1.5, quad_segs=5).boundary; b = S.buffer(.85, quad_segs=5).boundary; L = shapely.union_all([a.difference(BU), b.difference(BU).difference(a.difference(BU).buffer(1.1))]).intersection(zone); L = linemerge([g for g in L.geoms]) if L.geom_type != 'LineString' else L
RAS = {}
def wet(x, y):                                                         # last word to the baked ground: no line on the carriageway or over open water
    c = (CX(x), CX(y))
    if c not in RAS:
        try: z = gzip.open(f'{R}/game/data/ground/{c[0]}_{c[1]}.bin.gz').read(); e = len(z) - int(np.frombuffer(z[:44], '<u4')[9]); RAS[c] = np.frombuffer(z[e - 250000:e], 'u1').reshape(500, 500)
        except FileNotFoundError: RAS[c] = None
    r = RAS[c]; return r is not None and r[int((y - c[1] * 250) * 2), int((x - c[0] * 250) * 2)] in (0, 1, 20)
def dry(g):
    n = max(2, int(g.length / .5)); q = shapely.get_coordinates(shapely.line_interpolate_point(g, np.linspace(0, g.length, n + 1))); w = [wet(*p) for p in q]
    if not any(w): return [g]
    o = []; i = 0
    while i <= n:
        if w[i]: i += 1; continue
        j = i
        while j < n and not w[j + 1]: j += 1
        if j > i: o.append(shapely.ops.substring(g, i / n, j / n, normalized=True))
        i = j + 1
    return o
L = shapely.MultiLineString([p for g in getattr(L, 'geoms', [L]) for p in dry(g) if p.length > 1])
rd = load('data/roads.json.gz'); T = rd['tags']; ln = [(LineString(xy(k[4])), T[k[3]]) for k in rd['links'] if len(k[4]) > 3]; tr = STRtree([l[0] for l in ln]); out = []; tot = 0
for g in L.geoms:
    if g.length < 14: continue
    if g.length > 220:                                                 # split so that business is local
        n = int(g.length // 160) + 1; parts = [shapely.ops.substring(g, i / n, (i + 1) / n, normalized=True) for i in range(n)]
    else: parts = [g]
    for p in parts:
        p = p.simplify(.12); q = p.interpolate(.5, normalized=True); d = p.interpolate(.5 + .01, normalized=True); t = ln[int(tr.nearest(q))][1]; b = BUSY.get(t.get('name'), W.get(t.get('highway'), 8)); nb = len([1 for i in tr.query(q.buffer(1))]); c = list(p.coords); nx, ny = d.y - q.y, -(d.x - q.x); l = np.hypot(nx, ny) or 1
        if not S.contains(Point(q.x + nx / l * 2.4, q.y + ny / l * 2.4)): c = c[::-1]
        c = [(round(x * 10), round(y * 10)) for x, y in c]; f = [*c[0]]
        for u, v in zip(c, c[1:]): f += [v[0] - u[0], v[1] - u[1]]
        out.append([b, int(c[0] == c[-1]), f]); tot += p.length
z = gzip.compress(json.dumps(out, separators=(',', ':')).encode(), 9, mtime=0); open(R + '/game/assets/people/paths.json.gz', 'wb').write(z); print(len(out), 'paths', round(tot / 1000), 'km', len(z) // 1024, 'kB')

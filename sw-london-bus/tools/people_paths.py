"""Footway centre lines for pedestrians: the kerb line pushed outwards, kept clear of buildings. python3 tools/people_paths.py -> game/assets/people/paths.json.gz
[[busy 0..100, closed 0/1, [x0,y0,dx,dy,...] dm], ...] ordered with the carriageway on the right-hand side."""
import gzip, hashlib, json, multiprocessing as mp, os, sys, numpy as np, shapely
from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import linemerge
from shapely.strtree import STRtree
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); load = lambda p: json.load(gzip.open(f'{R}/{p}')); xy = lambda a: [(a[i] / 10, a[i + 1] / 10) for i in range(0, len(a), 2)]
from people_busy import busy, shops
routes = shapely.union_all([LineString(xy(r['line'])).simplify(2) for r in load('data/routes.json.gz')]); zone = routes.buffer(130, quad_segs=4)
sys.path.insert(0, R + '/tools'); import ground_bake as GB; bake = GB.Bake(); CX = lambda v: int(np.floor(v / 250))
cells = [tuple(map(int, c.split('_'))) for c in json.load(open(f'{R}/game/data/ground/index.json'))]; cells = [c for c in cells if zone.intersects(box(c[0] * 250, c[1] * 250, c[0] * 250 + 250, c[1] * 250 + 250))]
def kerb0(c): return bake.road((c[0] * 250 - 32, c[1] * 250 - 32, c[0] * 250 + 282, c[1] * 250 + 282))[0].intersection(box(c[0] * 250, c[1] * 250, c[0] * 250 + 250, c[1] * 250 + 250)).buffer(.02)
def kerb(c):                                                           # PEOPLE_KERBS=folder keeps each square's kerb for as long as the baked ground there and around it stays the same
    d = os.environ.get('PEOPLE_KERBS')
    if not d: return kerb0(c)
    h = hashlib.sha1(SRC)
    for i in range(-1, 2):
        for k in range(-1, 2):
            q = f'{R}/game/data/ground/{c[0] + i}_{c[1] + k}.bin.gz'; h.update(gzip.open(q).read() if os.path.exists(q) else b'-')
    q = f'{d}/{c[0]}_{c[1]}_{h.hexdigest()}.wkb'
    if os.path.exists(q): return shapely.from_wkb(open(q, 'rb').read())
    g = kerb0(c); open(q + f'.{os.getpid()}', 'wb').write(shapely.to_wkb(g)); os.replace(q + f'.{os.getpid()}', q); return g
SRC = b''.join(open(f'{R}/tools/{n}', 'rb').read() for n in sorted(os.listdir(R + '/tools')) if n.startswith('ground_') and n.endswith('.py'))
with mp.get_context('fork').Pool(4) as pool: S = shapely.union_all(pool.map(kerb, cells, chunksize=4))      # the very kerb line the ground is baked with: bays, bus stops, patches and refuges
B = [Polygon(xy(p[9])).buffer(0) for c in load('data/buildings.json.gz')['cells'].values() for b in c for p in b if p[0] < 25 and len(p[9]) > 5]
for x, y in cells:                                                     # and the buildings as they stand in the game (Barnes is only there), and front walls, hedges and fences
    try: B += [Polygon([(x * 250 + r[i] / 10, y * 250 + r[i + 1] / 10) for i in range(0, len(r) - 2, 3)]).buffer(0) for b in load(f'game/data/buildings/{x}_{y}.json.gz')['b'] for r in b[11] if len(r) > 8]
    except FileNotFoundError: pass
B = [b for b in B if not b.is_empty]; F = []
for x, y in cells:
    try: F += [LineString(q) for a in load(f'game/data/nature/{x}_{y}.json.gz')['f'] if len(q := [(x * 250 + a[i] / 10, y * 250 + a[i + 1] / 10) for i in range(3, len(a) - 1, 2)]) > 1]
    except FileNotFoundError: pass
solids = lambda u, v: shapely.union_all([b.buffer(u, quad_segs=1, join_style='mitre') for b in B] + [g.buffer(v, quad_segs=2) for g in F])
BU = solids(.45, .4); B3 = solids(.36, .31)
print(len(cells), 'cells', len(B), 'buildings', len(F), 'walls', flush=True)
a, b, c = (S.buffer(d, quad_segs=5).boundary for d in (1.5, .85, .6)); a = a.difference(BU); b = b.difference(BU).difference(a.buffer(1.1)); c = c.difference(B3).difference(shapely.union_all([a, b]).buffer(1.1))      # the full footway; where it is narrow, nearer the kerb
c = shapely.MultiLineString([g for g in getattr(linemerge(list(c.geoms)), 'geoms', [c]) if g.length > 3]); L = shapely.union_all([a, b, c]).intersection(zone)
INNER = []; STRIPS = []                                                            # tools/survey/parked_rows.json: cars at an angle behind the kerb, the footway runs behind them; at both ends across to the kerb
GRASS = [dict(line='R68-in', side=1, **{'from': 11611, 'to': 11634}, paved=6.4, slabs=8.)]      # grass between kerb and footway (Lower Mortlake Road, aerial 2008): people walk on the slabs behind it
for e in json.load(open(f'{R}/tools/survey/parked_rows.json'))['strips'] + GRASS:
    line = LineString(xy(load('game/data/drives.json.gz')[e['line']]['line'])); mid = (e['paved'] + e['slabs']) / 2; off = lambda s, d: (lambda p, q: (p.x - (q.y - p.y) * d * e['side'], p.y + (q.x - p.x) * d * e['side']))(line.interpolate(s), line.interpolate(s + 1))
    free = lambda s, k: next((s + k * d for d in (0, 1, 2, 3, 4) if not LineString([off(s + k * d, 3), off(s + k * d, mid)]).intersects(BU)), s); s0, s1 = free(e['from'], 1), free(e['to'], -1)      # across to the kerb where no wall stands
    l = shapely.ops.substring(line, s0, s1); far = l.offset_curve(e['side'] * mid); near = l.offset_curve(e['side'] * 2); p = list(far.coords); q = list(near.coords)
    inner = shapely.ops.substring(l, .1, l.length - .1).buffer(e['side'] * e['slabs'], single_sided=True); stops = [LineString([l.interpolate(l.project(k)).coords[0], shapely.ops.nearest_points(k, far)[1]]) for k in (Point(s[3], s[4]) for s in load('game/data/net/index.json.gz')['poles']) if l.distance(k) < 5 and 1 < l.project(k) < l.length - 1]      # and one way across at every stop, where no car stands
    u = shapely.union_all([LineString([q[0], *p, q[-1]]), *stops]).difference(S.buffer(1.5, quad_segs=5)).difference(BU); STRIPS.append(u); INNER.append(inner); L = shapely.union_all([L.difference(inner), u])
# by hand: where nobody walks although the kerb is there (a planted bed at the roundabout in Teddington, the cycle track at Manor Circus), and where people walk instead
WAYS = [LineString([(3007.2, 4189.7), (3009, 4189.5), (3020, 4188.6), (3034, 4187.1), (3042, 4186.1), (3043.6, 4185.9)])]
OFF = [Polygon([[-245.26, -342.27], [-242.96, -346.43], [-242.48, -347.58], [-242.1, -348.12], [-240.47, -346.81], [-226.15, -336.64], [-223.8, -339.94], [-238.13, -350.12], [-240.6, -352.15], [-241.61, -352.67], [-242.17, -352.78], [-242.74, -352.79], [-243.83, -352.47], [-244.31, -352.16], [-244.85, -351.63], [-245.17, -351.15], [-245.55, -350.23], [-246.11, -349.43], [-246.54, -348.32], [-247.64, -346.21], [-248.71, -344.39]]).buffer(.3), Polygon([(3009.4, 4190.1), (3020, 4189.2), (3034, 4187.7), (3041, 4186.9), (3041.8, 4191), (3034, 4194), (3020, 4195), (3012, 4195), (3010.4, 4192.6)])]
L = shapely.union_all([L.difference(shapely.union_all(OFF)), *WAYS])
L = linemerge([g for g in L.geoms]) if L.geom_type != 'LineString' else L
RAS = {}
def wet(x, y):                                                         # last word to the baked ground: no line on the carriageway, along a bank or over open water
    c = (CX(x), CX(y))
    if c not in RAS:
        try: z = gzip.open(f'{R}/game/data/ground/{c[0]}_{c[1]}.bin.gz').read(); e = len(z) - int(np.frombuffer(z[:44], '<u4')[9]); RAS[c] = np.frombuffer(z[e - 250000:e], 'u1').reshape(500, 500)
        except FileNotFoundError: RAS[c] = None
    r = RAS[c]; return r is not None and r[int((y - c[1] * 250) * 2), int((x - c[0] * 250) * 2)] in (0, 1, 11, 20)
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
SN = shapely.union_all(STRIPS).buffer(.1)
for g in L.geoms:
    if g.length < (3 if SN.contains(g) else 14): continue                    # the ways across at the stops are short
    if g.length > 220:                                                 # split so that business is local
        n = int(g.length // 160) + 1; parts = [shapely.ops.substring(g, i / n, (i + 1) / n, normalized=True) for i in range(n)]
    else: parts = [g]
    for p in parts:
        p = p.simplify(.12); q = p.interpolate(.5, normalized=True); d = p.interpolate(.5 + .01, normalized=True); t = ln[int(tr.nearest(q))][1]; b = busy(q, t.get('highway')); nb = len([1 for i in tr.query(q.buffer(1))]); c = list(p.coords); nx, ny = d.y - q.y, -(d.x - q.x); l = np.hypot(nx, ny) or 1
        if S.distance(q) > 4: turn = S.distance(Point(q.x + nx / l, q.y + ny / l)) > S.distance(q)      # behind parked cars
        else: turn = not S.contains(Point(q.x + nx / l * 2.4, q.y + ny / l * 2.4))
        if turn: c = c[::-1]
        c = [(round(x * 10), round(y * 10)) for x, y in c]; f = [*c[0]]
        for u, v in zip(c, c[1:]): f += [v[0] - u[0], v[1] - u[1]]
        out.append([b, int(c[0] == c[-1]), f]); tot += p.length
from people_paths_clear import clear                                    # out of the bus's way, round trunks and furniture, short lines at stops and crossings
out = clear(out)
for r in out:
    w = shops(np.cumsum(np.array(r[2], float).reshape(-1, 2), 0) / 10)
    if w: r.append(w)                                                 # metres along the line with a shop window on the left
z = gzip.compress(json.dumps(out, separators=(',', ':')).encode(), 9, mtime=0); open(R + '/game/assets/people/paths.json.gz', 'wb').write(z); print(len(out), 'paths', round(tot / 1000), 'km', len(z) // 1024, 'kB')

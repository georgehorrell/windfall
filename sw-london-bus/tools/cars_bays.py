"""Cars in the marked bays the net bake leaves empty: python3 tools/cars_bays.py   writes game/assets/cars/bays.json, [x, y, h, length] in metres and radians.
The bays are the surveyed ones in net_kerbs.py. A place is used only when it is clear of the swept path of every bus route both ways, of stops, crossings, side-road mouths, buildings and of the cars the net already has."""
import sys, os, json, gzip, glob, math, collections, numpy as np, shapely
from shapely.geometry import Point, LineString
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from net_common import load, World, ROOT, xy
import net_kerbs as K, net_drives as DR
W = World(); sv = W.sv; D = load('game/data/drives.json.gz'); MARGIN = .3
SW = [g for r in D.values() for g in DR.swept(r['line'], MARGIN)[0]]; T = shapely.STRtree(SW)
box = lambda x, y, h, l, w: shapely.Polygon([(x + math.cos(h) * a - math.sin(h) * b, y + math.sin(h) * a + math.cos(h) * b) for a, b in ((l/2, w/2), (-l/2, w/2), (-l/2, -w/2), (l/2, -w/2))])
idx = load('game/data/net/index.json.gz'); have = []
if '--keys' in sys.argv: print({k: (type(v).__name__, len(v) if hasattr(v, '__len__') else v) for k, v in idx.items()}); t = json.loads(gzip.open(sorted(glob.glob(os.path.join(ROOT, 'game/data/net/t_0_0.json.gz')))[0]).read()); print(str(t['park'])[:300]); print({k: str(v)[:200] for k, v in idx.items()}); sys.exit()
W.buildings(); have = []
for f in glob.glob(os.path.join(ROOT, 'game/data/net/t_*.json.gz')):

    for _, _, L in json.loads(gzip.open(f).read())['park']: have += [box(p[0] / 10, p[1] / 10, p[2], p[4] / 10 + .5, 1.9) for p in L]
HT = shapely.STRtree(have); links = [(LineString(xy(l[4])), W.tag(l[0]).get('highway')) for l in W.links.values()]; LT = shapely.STRtree([a for a, _ in links])
P = [(p[3], p[4], p[5]) for p in idx['poles']]; X = [(c[0], c[1]) for c in idx['crossings']]
def why(x, y, h, L):
    g = box(x, y, h, L, 1.85); c, s = math.cos(h), math.sin(h)
    if len(HT.query(g, 'intersects')): return 'there already'
    if len(T.query(g, 'intersects')): return "bus's swept path"
    if len(W.btree.query(g, 'intersects')): return 'building'
    if any(math.hypot(a - x, b - y) < 10 + L / 2 for a, b in X): return 'crossing'
    for a, b, k in P:
        f, l = (x - a) * math.cos(k) + (y - b) * math.sin(k), -(x - a) * math.sin(k) + (y - b) * math.cos(k)
        if -26 < f < 10 and abs(l) < 3.5: return 'bus stop'
    for i in LT.query(g.buffer(2.6), 'intersects'):
        a, hw = links[i]
        if hw in ('footway', 'path', 'steps', 'cycleway', 'pedestrian', 'track'): continue
        q = a.project(Point(x, y)); u, v = a.interpolate(max(0, q - 3)), a.interpolate(min(a.length, q + 3)); 
        if abs(math.sin(math.atan2(v.y - u.y, v.x - u.x) - h)) > .5: return 'side road'
out = []; N = collections.Counter(); H = lambda *a: (hash(tuple(a)) % 9973) / 9973
for sd, a, b in sv.bays:
    m = int((b - a) // 5.7); R = collections.Counter()
    for i in range(m):
        u = a + (b - a) * (i + .5) / m; L = [4.2, 4.5, 4.4, 4.8, 4.3, 5.2][int(H(a, sd, i) * 6)]; r = None
        for push in (1.08, .98, .9):                                  # as near the kerb as it takes
            x, y, h = sv.at(u, sd * (sv.kerb(sd, u) - push)); r = why(x, y, h, L)
            if r != "bus's swept path": break
        R[r or 'added'] += 1
        if not r: out.append([round(x, 2), round(y, 2), round(h if (sd > 0) != (H(a, i, 5) < .12) else h + math.pi, 3), L])
    N += R; print(sd, a, b, dict(R))
# after s 6015: the bays in tools/survey/street_*.json, pushed up to the kerb of the road the game really has there
import net_drives as ND; ND.junctions(W)
def after():
    for n in (6100, 6800, 7500, 8150):
        for o in json.load(open(os.path.join(ROOT, f'tools/survey/street_{n}.json')))['features']:
            if o['kind'] == 'parkingBay': yield o
drive = LineString(xy(D['R68-in']['line'])); at = lambda s: (lambda p, q: (p.x, p.y, math.atan2(q.y - p.y, q.x - p.x)))(drive.interpolate(s), drive.interpolate(s + 1))
for o in after():
    sd = 1 if o.get('side', 'left' if o['off'] > 0 else 'right') == 'left' else -1; a, b = o.get('drive_s', o['s']); m = int((b - a) // 5.7); R = collections.Counter(); room = []
    if 'line' in o:                                                   # the drawn line is surer than its s: find it on the drive line
        a, b = sorted(drive.project(Point(p)) for p in (o['line'][0], o['line'][-1])); m = int((b - a) // 5.7)
    x0, y0, _ = at((a + b) / 2); road = ND.road(W, (x0 - 90, y0 - 90, x0 + 90, y0 + 90)); shapely.prepare(road)
    for i in range(m):
        u = a + (b - a) * (i + .5) / m; x, y, h = at(u); nx, ny = -math.sin(h) * sd, math.cos(h) * sd; k = 0
        while k < 14 and road.contains(Point(x + nx * k, y + ny * k)): k += .05
        room.append(k); L = [4.2, 4.5, 4.4, 4.8, 4.3, 5.2][int(H(round(a), sd, i) * 6)]; r = None
        for push in (1.08, .98, .9):
            r = why(x + nx * (k - push), y + ny * (k - push), h, L)
            if r != "bus's swept path": break
        if k > 8.5: r = r or 'no kerb found'                           # an opening or forecourt, not the kerb
        R[r or 'added'] += 1
        if not r: out.append([round(x + nx * (k - push), 2), round(y + ny * (k - push), 2), round(h if (sd > 0) != (H(round(a), i, 5) < .12) else h + math.pi, 3), L])
    N += R; print(sd, round(a), round(b), dict(R), 'line to kerb', round(min(room), 1), '-', round(max(room), 1), 'surveyed offset', o['off'])
print(dict(N)); json.dump(out, open(os.environ.get('OUT', os.path.join(ROOT, 'game/assets/cars/bays.json')), 'w'), separators=(',', ':'))

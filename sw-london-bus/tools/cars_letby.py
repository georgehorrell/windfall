"""Where a cyclist with a bus long behind can wait at the kerb and be passed: python3 tools/cars_letby.py   writes game/assets/cars/letby.json, [x, y, h] in metres and radians, last step after net and parked cars (cars_bays.py).
A place leaves the bus 1 m on its ordinary line on every route, and is clear of parked cars, stops, crossings, side roads, buildings (trees are not looked at: none stands on the carriageway), with the road straight enough to see it. One place every 12 m at most."""
import sys, os, json, gzip, glob, math, shapely
from shapely.geometry import Point, LineString
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from net_common import load, World, ROOT, xy
import net_drives as DR
W = World(); W.buildings(); D = load('game/data/drives.json.gz'); DR.junctions(W); CLEAR, LEN, WID = 1.0, 1.8, .7
T = shapely.STRtree([g for r in D.values() for g in DR.swept(r['line'], CLEAR)[0]])
box = lambda x, y, h, l, w: shapely.Polygon([(x + math.cos(h) * a - math.sin(h) * b, y + math.sin(h) * a + math.cos(h) * b) for a, b in ((l/2, w/2), (-l/2, w/2), (-l/2, -w/2), (l/2, -w/2))])
have = [box(p[0] / 10, p[1] / 10, p[2], p[4] / 10 + .5, 2.0) for f in glob.glob(os.path.join(ROOT, 'game/data/net/t_*.json.gz')) for _, _, L in json.loads(gzip.open(f).read())['park'] for p in L]
have += [box(q[0], q[1], q[2], q[3] + .3, 2.0) for q in json.load(open(os.path.join(ROOT, 'game/assets/cars/bays.json')))]; HT = shapely.STRtree(have)
links = [(LineString(xy(l[4])), W.tag(l[0]).get('highway')) for l in W.links.values()]; LT = shapely.STRtree([a for a, _ in links]); idx = load('game/data/net/index.json.gz'); P = [(p[3], p[4], p[5]) for p in idx['poles']]; X = [(c[0], c[1]) for c in idx['crossings']]; out = []; N = {}
def why(x, y, h):
    g = box(x, y, h, LEN, WID); c, s = math.cos(h), math.sin(h); way = LineString([(x - c * 9, y - s * 9), (x + c * 3, y + s * 3)]).buffer(WID / 2)      # way: room to roll in and out along the kerb
    if len(T.query(g, 'intersects')): return 'too near the bus'
    if len(HT.query(way, 'intersects')): return 'parked car'
    if len(W.btree.query(g, 'intersects')): return 'building'
    if any(math.hypot(a - x, b - y) < 18 for a, b in X): return 'crossing'
    for a, b, k in P:
        f, l = (x - a) * math.cos(k) + (y - b) * math.sin(k), -(x - a) * math.sin(k) + (y - b) * math.cos(k)
        if -30 < f < 14 and abs(l) < 6: return 'bus stop'
    for i in LT.query(Point(x, y).buffer(16), 'intersects'):
        a, hw = links[i]
        if hw in ('footway', 'path', 'steps', 'cycleway', 'pedestrian', 'track', 'service'): continue
        q = a.project(Point(x, y)); u, v = a.interpolate(max(0, q - 3)), a.interpolate(min(a.length, q + 3))
        if abs(math.sin(math.atan2(v.y - u.y, v.x - u.x) - h)) > .4: return 'side road'
for r in ('R68-in', 'R68-out', '33-in', '33-out'):
    l = LineString(xy(D[r]['line'])); last = -99; n = 0; way = lambda s: (lambda p, q: math.atan2(q.y - p.y, q.x - p.x))(l.interpolate(s - 1.5), l.interpolate(s + 1.5))
    for a in range(20, int(l.length) - 20, 200):
        c = l.interpolate(a + 100); road = DR.road(W, (c.x - 170, c.y - 170, c.x + 170, c.y + 170)); shapely.prepare(road)
        for s in range(a, min(a + 200, int(l.length) - 20), 4):
            if s - last < 12: continue
            h = way(s); p = l.interpolate(s); nx, ny = -math.sin(h), math.cos(h); k = 1.
            if max(abs(math.sin(way(s + d) - h)) for d in (-18, -9, 9, 18)) > .12: continue
            while k < 6 and road.contains(Point(p.x + nx * k, p.y + ny * k)): k += .05
            e = 'no room' if not 2.6 < k < 6 else None; x, y = p.x + nx * (k - .42), p.y + ny * (k - .42); e = e or why(x, y, h); N[e] = N.get(e, 0) + 1
            if not e and not any(math.hypot(x - q[0], y - q[1]) < 5 for q in out): out.append([round(x, 2), round(y, 2), round(h, 3)]); last = s; n += 1
    print(r, n, 'places')
print(N, len(out)); json.dump(out, open(os.path.join(ROOT, 'game/assets/cars/letby.json'), 'w'), separators=(',', ':'))

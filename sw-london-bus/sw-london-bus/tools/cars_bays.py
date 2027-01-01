"""Cars in the marked bays the net bake leaves empty: python3 tools/cars_bays.py   writes game/assets/cars/bays.json, [x, y, h, length] in metres and radians; a fifth 1: stands at an angle, nose away from the road; a sixth: always, and this model; a seventh: its colour there, and of this kind (a cab on its rank).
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
import ground_places as GP                                     # cycle lanes: painted ones by route and s, those of the measured streets as a strip 1.6 m from the kerb
CL = [p for e, p in GP.along([e for e in (*GP.ADVISORY, *GP.EDGE) if e[4] > 1], 7.)]
for r in W.wd.R if getattr(W, 'wd', None) else []:
    for j, sg in ((0, 1), (1, -1)):
        k = 0
        while k < r.n:
            e = k
            while e < r.n and r.use[j, e] in ('c', 'k'): e += 1
            if e - k > 1: q = [r.P[i] + sg * r.N[i] * r.n_[j, i] for i in range(k, e)]; o = [r.P[i] + sg * r.N[i] * (r.n_[j, i] - 1.6) for i in range(k, e)]; CL.append(shapely.Polygon([*q, *o[::-1]]).buffer(0))
            k = max(e, k + 1)
CY = shapely.STRtree(CL); print('cycle lanes', len(CL), round(sum(c.area for c in CL)), 'm2')
def why(x, y, h, L, along=None, crossing=10):
    """what stands against a car here; along: the way of the road, when the car does not stand along it"""
    g = box(x, y, h, L, 1.85); h = h if along is None else along; c, s = math.cos(h), math.sin(h)
    if len(HT.query(g, 'intersects')): return 'there already'
    if len(T.query(g, 'intersects')): return "bus's swept path"
    if len(W.btree.query(g, 'intersects')): return 'building'
    if len(CY.query(g, 'intersects')): return 'cycle lane'
    if any(math.hypot(a - x, b - y) < crossing + L / 2 for a, b in X): return 'crossing'
    for a, b, k in P:
        f, l = (x - a) * math.cos(k) + (y - b) * math.sin(k), -(x - a) * math.sin(k) + (y - b) * math.cos(k)
        if -26 < f < 10 and abs(l) < (3.5 if along is None else 7): return 'bus stop'
    for i in LT.query(g.buffer(2.6), 'intersects'):
        a, hw = links[i]
        if hw in ('footway', 'path', 'steps', 'cycleway', 'pedestrian', 'track'): continue
        q = a.project(Point(x, y)); u, v = a.interpolate(max(0, q - 3)), a.interpolate(min(a.length, q + 3)); 
        if abs(math.sin(math.atan2(v.y - u.y, v.x - u.x) - h)) > .5: return 'side road'
SLOT = [4.45, 4.7, 4.65, 5.05, 4.5, 5.25]                    # game/actors/traffic.js puts a car .35 m shorter than its slot there: under 4.4 m even the smallest, 4.04 m, stays away
def shown(x, y):
    """the game leaves out one bay in five at random, by the place: the same sum as in traffic.js (hash2 and rng in core/geo.js)"""
    U = 0xffffffff; r = lambda v: math.floor(v + .5); a = (((r(x * 10) * 73856093 & U) ^ (r(y * 10) * 19349663 & U)) + 11 + 0x6D2B79F5) & U; t = (a ^ a >> 15) * (1 | a) & U; t = (t + ((t ^ t >> 7) * (61 | t) & U) & U) ^ t; return ((t ^ t >> 14) & U) / 2 ** 32 <= .8
out = []; N = collections.Counter(); H = lambda *a: (hash(tuple(a)) % 9973) / 9973
for sd, a, b in sv.bays:
    m = int((b - a) // 5.7); R = collections.Counter()
    for i in range(m):
        u = a + (b - a) * (i + .5) / m; L = SLOT[int(H(a, sd, i) * 6)]; r = None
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
        room.append(k); L = SLOT[int(H(round(a), sd, i) * 6)]; r = None
        for push in (1.08, .98, .9):
            r = why(x + nx * (k - push), y + ny * (k - push), h, L)
            if r != "bus's swept path": break
        if k > 8.5: r = r or 'no kerb found'                           # an opening or forecourt, not the kerb
        R[r or 'added'] += 1
        if not r: out.append([round(x + nx * (k - push), 2), round(y + ny * (k - push), 2), round(h if (sd > 0) != (H(round(a), i, 5) < .12) else h + math.pi, 3), L])
    N += R; print(sd, round(a), round(b), dict(R), 'line to kerb', round(min(room), 1), '-', round(max(room), 1), 'surveyed offset', o['off'])
# rows read off street photographs and the aerial: tools/survey/parked_rows.json. from and to are metres along the drive line `line`, side 1 is its left.
# angle: degrees between the road and the car, 0 along the kerb, 90 square to it (nose away from the road). off: metres from the line to the middle of the car, or left out: against the kerb of the game's road.
# pitch: metres of kerb a car takes. n: cars wanted; the places that stay empty are spread over the row. Rows of one road are never put where a tree, a post or anything why() knows is in the way.
trunks = []
for f in glob.glob(os.path.join(ROOT, 'game/data/nature/*_*.json.gz')):
    try: cx, cy = map(int, os.path.basename(f)[:-8].split('_'))
    except ValueError: continue
    trunks += [Point(cx * 250 + t[0] / 10, cy * 250 + t[1] / 10) for t in json.loads(gzip.open(f).read()).get('t', [])]
drives = [(p[0] / 10, p[1] / 10) for f in glob.glob(os.path.join(ROOT, 'game/data/net/t_*.json.gz')) for _, _, l in json.loads(gzip.open(f).read())['park'] for p in l if p[3] == 2]      # cars standing on drives: keep the way out free
TT = shapely.STRtree(trunks); LINES = {}; mine = [box(x, y, h, L + .3, 2.0) for x, y, h, L, *_ in out]
def row(o):
    l = LINES.setdefault(o['line'], LineString(xy(D[o['line']]['line']))); sd, a, b = o['side'], o['from'], o['to']; ang = math.radians(o.get('angle', 0)); pitch = o.get('pitch', 5.7); m = int((b - a) // pitch); R = collections.Counter(); ok = []
    def way(s): p, q = l.interpolate(s - 1), l.interpolate(s + 1); return l.interpolate(s), math.atan2(q.y - p.y, q.x - p.x)
    p, _ = way((a + b) / 2); r = (b - a) / 2 + 30; road = ND.road(W, (p.x - r, p.y - r, p.x + r, p.y + r)); shapely.prepare(road)
    for i in range(m):
        s = a + (b - a) * (i + .5) / m; p, h = way(s); nx, ny = -math.sin(h) * sd, math.cos(h) * sd; g = None
        L = (SLOT if not ang else [4.7, 5.1, 4.7, 5.3, 5.1, 4.7])[int(H(round(s), sd, 8) * 6)]; car = h + sd * ang + (H(round(s), sd, 3) - .5) * .06 * (ang > 0)
        if o.get('off') is not None: tries = [o['off']]
        else:
            k = 0
            while k < 14 and road.contains(Point(p.x + nx * k, p.y + ny * k)): k += .05
            tries = [k - q for q in (1.08, .98, .9)] if 1.5 < k < o.get('kerb_max', 10) else []; g = None if tries else 'no kerb found'
        for f in tries:
            x, y = p.x + nx * f, p.y + ny * f; g = why(x, y, car, L, h if ang else None, 17); q = box(x, y, car, L + .3, 2.0)
            if not g and len(TT.query(q.buffer(.45), 'intersects')): g = 'tree'
            if not g and any(abs((u - x) * math.cos(h) + (v - y) * math.sin(h)) < 1.7 + (.9 if ang else L / 2) and 2.5 < (u - x) * nx + (v - y) * ny < 14 for u, v in drives): g = 'drive'
            if not g and any(q.intersects(z) for z in mine): g = 'there already'
            if g != "bus's swept path": break
        if not g and any(math.hypot(x - z['at'][0], y - z['at'][1]) < 1.5 for z in J.get('lane', [])): g = 'moving lane'
        if g: R[g] += 1; continue
        for d in (0, .1, -.1, .2, -.2, .3, -.3, .4, -.4):                       # a hand's breadth along the road, so that the game does not leave this one out
            if shown(round(x + math.cos(h) * d, 2), round(y + math.sin(h) * d, 2)): x += math.cos(h) * d; y += math.sin(h) * d; break
        ok.append([round(x, 2), round(y, 2), round(car if sd > 0 or ang else car + math.pi, 3), L] + ([1] if ang else [])); mine.append(q)
    while len(ok) > o['n']: ok.pop(min(range(len(ok)), key=lambda i: H(o['from'], ok[i][0], ok[i][1]))); R['left empty'] += 1      # H spreads the gaps
    R['added'] += len(ok); out.extend(ok); print(o['line'], sd, a, b, 'wanted', o['n'], dict(R)); return R
p = os.path.join(ROOT, 'tools/survey/parked_rows.json')
J = json.load(open(p)) if os.path.exists(p) else {}
for o in J.get('rows', []): N += row(o)
for o in J.get('single', []):                                          # only what is solid counts here: a forecourt has no kerb and no stop
    x, y = o['at']; h = math.radians(90 - o['compass']); L = o['len']; g = box(x, y, h, L - .4 if o.get('kind') else L, 1.85)
    for d in (0,) if o.get('kind') else (0, .1, -.1, .2, -.2, .3, -.3, .4, -.4):
        if shown(round(x + math.cos(h) * d, 2), round(y + math.sin(h) * d, 2)): x += math.cos(h) * d; y += math.sin(h) * d; break
    r = 'there already' if len(HT.query(g, 'intersects')) or any(g.intersects(z) for z in mine) else "bus's swept path" if len(T.query(g, 'intersects')) else 'building' if len(W.btree.query(g, 'intersects')) else 'tree' if len(TT.query(g.buffer(.4), 'intersects')) else 'added'
    N[r] += 1; print('single', o['at'], r)
    if r == 'added': out.append([round(x, 2), round(y, 2), round(h, 3), L] + ([0, o['kind'], *([int(o['paint'], 16)] if o.get('paint') else [])] if o.get('kind') else [])); mine.append(g)
n = len(out); out = [q for q in out if not any(math.hypot(q[0] - s['at'][0], q[1] - s['at'][1]) < 1.5 for s in J.get('skip', []))]; N['skipped, too near the driven bus'] = n - len(out)
print(dict(N)); json.dump(out, open(os.environ.get('OUT', os.path.join(ROOT, 'game/assets/cars/bays.json')), 'w'), separators=(',', ':'))

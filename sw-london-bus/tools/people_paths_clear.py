"""Last steps for the walkers' lines; tools/people_paths.py calls them. Alone, on the file as it stands: python3 tools/people_paths_clear.py
1. out of every bus's way: nearer than .3 m to what body, mirrors and nose sweep on any route, the line goes round it on the footway side; no room there: that piece is dropped
2. round tree trunks (never crowns), street furniture and what shops put out; no room on either side: the line stays, and is counted
3. a short line at every stop with footway but no line within 7 m, and at both ends of every crossing without one within 3 m (people_bus.js and people_crowd.js look that far)
4. an end that runs across a wall stops short of it"""
import gzip, json, math, os, sys, numpy as np, shapely
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import substring
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from net_common import load, xy, ROOT
from net_drives import swept, LEN, WID
import glob
FILE = ROOT + '/game/assets/people/paths.json.gz'
RAD = dict(bench=.85, phone=.65, postbox=.42, cabinet=.6, bin=.4, wheelie=.5, cyclestand=.8, dirsign=.4, table=.9, rack=.7, planter=.35, aboard=.4)      # as in people_crowd.js; .22 otherwise
FLAT = ('nameplate', 'hanger', 'lampplate', 'scaffold', 'dig', 'parasol')      # on walls, overhead, or walked under and round by other rules
RAS = {}; SOL = {}
def wet(x, y):
    c = (math.floor(x / 250), math.floor(y / 250))
    if c not in RAS:
        try: z = gzip.open(f'{ROOT}/game/data/ground/{c[0]}_{c[1]}.bin.gz').read(); e = len(z) - int(np.frombuffer(z[:44], '<u4')[9]); RAS[c] = np.frombuffer(z[e - 250000:e], 'u1').reshape(500, 500)
        except FileNotFoundError: RAS[c] = None
    r = RAS[c]; return r is not None and r[int((y - c[1] * 250) * 2), int((x - c[0] * 250) * 2)] in (0, 1, 20)
def cell(k):
    """house and boundary outlines of a cell, with the room a walker needs"""
    if k in SOL: return SOL[k]
    X, Y = k[0] * 250, k[1] * 250; s = []; P = lambda a, i, n, st: [(X + a[m] / 10, Y + a[m + 1] / 10) for m in range(i, n, st)]
    try: s += [Polygon(P(r, 0, len(r) - 2, 3)).buffer(.35) for b in load(f'game/data/buildings/{k[0]}_{k[1]}.json.gz')['b'] for r in b[11] if len(r) > 8]
    except FileNotFoundError: pass
    try: s += [LineString(q).buffer(.3) for a in load(f'game/data/nature/{k[0]}_{k[1]}.json.gz')['f'] if len(q := P(a, 3, len(a) - 1, 2)) > 1]
    except FileNotFoundError: pass
    SOL[k] = shapely.STRtree(s); return SOL[k]
WALL = {}
def walls(k):
    """the walls, hedges and fences of a cell themselves"""
    if k not in WALL:
        try: WALL[k] = shapely.STRtree([LineString(q) for a in load(f'game/data/nature/{k[0]}_{k[1]}.json.gz')['f'] if len(q := [(k[0] * 250 + a[i] / 10, k[1] * 250 + a[i + 1] / 10) for i in range(3, len(a) - 1, 2)]) > 1])
        except FileNotFoundError: WALL[k] = None
    return WALL[k]
def short_of(l, far=3.):
    """a line whose last few metres run across the end of a wall stops short of it. -> line, metres cut"""
    cut = 0.
    for _ in (0, 1):                                                   # one end, then the other
        l = LineString(l.coords[::-1]); n = min(far, l.length - 8)
        if n <= 0: continue
        e = substring(l, l.length - n, l.length); b = e.bounds; h = [t.geometries[i] for i in range(math.floor((b[0] - 20) / 250), math.floor((b[2] + 20) / 250) + 1) for j in range(math.floor((b[1] - 20) / 250), math.floor((b[3] + 20) / 250) + 1) if (t := walls((i, j))) for i in t.query(e, 'intersects')]
        if not h: continue
        z = e.intersection(shapely.union_all(h).buffer(.45)); d = min(e.project(Point(p)) for p in shapely.get_coordinates(z)); m = l.length - n + d
        if m >= 8: cut += l.length - m; l = substring(l, 0, m)
    return l, cut
def solid(g):
    b = g.bounds; return any(len(cell((i, j)).query(g, 'intersects')) for i in range(math.floor((b[0] - 40) / 250), math.floor((b[2] + 40) / 250) + 1) for j in range(math.floor((b[1] - 40) / 250), math.floor((b[3] + 40) / 250) + 1))
def free(g): return not any(wet(*q) for q in shapely.get_coordinates(g.interpolate(np.arange(0, g.length + .25, .25)))) and not solid(g)
def way(E, a, b, n):
    """along the outline E from a to b, both ways round, the shorter first"""
    A, B = Point(a), Point(b); o = []
    for g in getattr(E, 'geoms', [E]):
        if g.distance(A) > .03 or g.distance(B) > .03: continue
        u, v = g.project(A), g.project(B); w = [substring(g, min(u, v), max(u, v))]
        if g.is_ring: r = substring(g, max(u, v), g.length), substring(g, 0, min(u, v)); w.append(LineString([*r[0].coords, *r[1].coords[1:]]) if min(map(len, [r[0].coords, r[1].coords])) > 1 and r[0].length + r[1].length > .01 else w[0])
        o += [c if math.dist(c.coords[0], a) <= math.dist(c.coords[-1], a) else LineString(c.coords[::-1]) for c in w if .02 < c.length < n * 1.35 + 3]
    return sorted(o, key=lambda c: c.length)
def round_(l, Z, ok, keep):
    """l led round the areas Z. keep: where there is no way round, stay on the old line; else leave the piece out. -> lines, metres moved, metres left"""
    g = l.difference(Z); good = [q for q in getattr(g, 'geoms', [g]) if q.length > .02]; good.sort(key=lambda q: l.project(q.interpolate(.5, normalized=True))); run = []; out = []; mv = left = 0.
    if not good: return ([l] if keep else []), 0., l.length
    for q in good:
        c = list(q.coords)
        if run:
            u, v = l.project(Point(run[-1])), l.project(Point(c[0])); n = v - u; w = next((w for w in way(Z.boundary, run[-1], c[0], n) if ok(w)), None) if n > .02 else LineString([run[-1], c[0]])
            if w is not None: mv += max(n, 0); run += list(w.coords)[1:-1] + c; continue
            left += n
            if keep: run += list(substring(l, u, v).coords)[1:-1] + c; continue
            out.append(run); run = []
        run = c
    return [LineString(r) for r in [*out, run] if len(r) > 1], mv, left
def bus(line, m):
    """body, then the mirrors ahead of the front, at every pose; m more all round"""
    _, Q, H = swept(line); c, z = np.cos(H), np.sin(H); P = [(-LEN / 2, WID / 2), (LEN / 2 - .4, WID / 2), (LEN / 2 - .4, WID / 2 + .33), (LEN / 2 + .5, WID / 2 + .33)]; P = P + [(x, -y) for x, y in P[::-1]]
    return shapely.union_all(shapely.polygons(np.stack([np.stack([Q[:, 0] + c * x - z * y, Q[:, 1] + z * x + c * y], 1) for x, y in P], 1))).buffer(m, quad_segs=4)
def clear(rows, touch=lambda g: True):
    """rows: [[busy, closed, dm steps], ...]; touch(line): may this one be changed"""
    line = lambda f: LineString(np.cumsum(np.array(f, float).reshape(-1, 2), axis=0) / 10); L = [[b, c, line(f)] for b, c, f in rows]; Z = shapely.union_all([bus(r['line'], .34) for r in load('game/data/drives.json.gz').values()]); shapely.prepare(Z); N = load('game/data/net/index.json.gz'); D = []
    for f in glob.glob(ROOT + '/game/data/nature/*_*.json.gz'):
        x, y = map(int, os.path.basename(f)[:-8].split('_')); D += [(x * 250 + t[0] / 10, y * 250 + t[1] / 10, .25) for t in load(f'game/data/nature/{x}_{y}.json.gz')['t']]
    trees = len(D); items = [r for f in glob.glob(ROOT + '/game/data/net/t_*.json.gz') for c in json.loads(gzip.open(f).read())['furn'] for r in c[2]] + [r for v in load('game/assets/furniture/works.json.gz').values() for r in v]
    for r in items:
        if r[0] in FLAT: continue
        n = (r[4].get('len') or 2) if r[0] == 'guardrail' and len(r) > 4 else 2 if r[0] == 'guardrail' else 0
        D += [(r[1] - math.sin(r[3]) * t, r[2] + math.cos(r[3]) * t, .15) for t in np.arange(-n / 2, n / 2 + .01, .4)] if n else [(r[1], r[2], RAD.get(r[0], .22))]
    s = open(ROOT + '/tools/nature_swept.py').read(); BOXES = dict(math=math, np=np, shapely=shapely, Point=Point, LineString=LineString, Polygon=Polygon); exec(s[s.index('BOX = dict('):s.index("D = load('game/data/drives")], BOXES)
    long = [g for r in items if r[0] in ('wheelie', 'cyclestand', 'dirsign') if not (g := BOXES['outline'](r[0], r[1], r[2], r[3], r[4] if len(r) > 4 and isinstance(r[4], dict) else {})).is_empty]      # these are far from round
    D = [Point(x, y).buffer(r + .3, quad_segs=3) for x, y, r in D] + [g.buffer(.3, quad_segs=3) for g in long]; TD = shapely.STRtree(D); rep = {}
    def step(name, near, ok, keep, least):
        nonlocal L; o = []; mv = left = n = 0
        for b, c, l in L:
            A = near(l) if touch(l) else None
            if A is None: o.append([b, c, l]); continue
            q, m, d = round_(l, A, ok, keep); n += 1; mv += m; left += d
            for p in q:
                if p.length >= least: o.append([b, int(c and len(q) == 1 and p.coords[0] == p.coords[-1]), p])
                else: left += p.length
        L = o; rep[name] = f'{n} lines, {mv:.0f} m led round, {left:.0f} m ' + ('without room, as before' if keep else 'dropped')
    step('bus', lambda l: Z if l.intersection(Z).length > .05 else None, free, False, 8)
    def things(l):
        h = TD.query(l, 'intersects')
        while len(h):                                                  # what stands so close that nobody fits between counts as one
            k = TD.query(shapely.union_all([D[i] for i in h]), 'intersects')
            if len(k) == len(h) or len(k) > 400: break
            h = k
        return shapely.union_all([D[i] for i in h]) if len(h) else None
    step('trunks and furniture', things, lambda w: free(w) and not Z.intersects(w), True, 0)
    # ---- stops and crossings
    T = shapely.STRtree([l for _, _, l in L]); E = shapely.STRtree([Point(l.coords[e]) for _, _, l in L for e in (0, -1)]); add = 0; none = []
    want = [(p[3], p[4], p[5], 7, f'{p[1]} {p[2]}') for p in N['poles']]
    for x, y, h, w, n, *_ in N['crossings']:
        for s in (1, -1): want.append((x - math.sin(h) * s * n / 2, y + math.cos(h) * s * n / 2, h if s > 0 else h + math.pi, 3, f'crossing {x:.0f} {y:.0f}'))
    for x, y, h, far, name in want:
        if len(T.query(Point(x, y), 'dwithin', far)) or not touch(Point(x, y)): continue
        at = lambda d, k: (x + math.cos(h) * d - math.sin(h) * k, y + math.sin(h) * d + math.cos(h) * k); memo = {}
        def ok(d, k):
            if (d, k) not in memo: q = Point(at(d, k)); memo[d, k] = not wet(q.x, q.y) and not Z.contains(q) and not solid(q) and not len(TD.query(q, 'intersects'))
            return memo[d, k]
        KS = [round(k, 1) for k in np.arange(.4, 3.01 if far > 5 else 2.61, .1)]; st = [(abs(k - 1.2) + abs(d) * .2, d, k) for k in KS for d in (0, 1, -1, 2, -2) if ok(d, k)]
        if not st: none.append(name); continue
        _, d0, k0 = min(st); ways = []
        for sg in (1, -1):
            cost = {k0: (0., [(d0, k0)])}; best = cost[k0][1]
            for n in range(1, 41):
                nx = {}
                for k, (c, w) in cost.items():
                    for j in (-.4, -.3, -.2, -.1, 0, .1, .2, .3, .4):
                        q = round(k + j, 1)
                        if q < .4 or q > 3 or not ok(d0 + sg * n, q): continue
                        v = c + abs(q - 1.3) * .3 + abs(j)
                        if q not in nx or v < nx[q][0]: nx[q] = (v, w + [(d0 + sg * n, q)])
                if not nx: break
                cost = nx; best = min(nx.values())[1]; e = Point(at(*best[-1]))
                if len(T.query(e, 'dwithin', .8)) or len(E.query(e, 'dwithin', 1.5)): break
            ways.append([at(*z) for z in best])
        c = [*ways[1][::-1], *ways[0][1:]]; l = LineString(c).simplify(.08) if len(c) > 1 else None
        if l is None or l.length < 6: none.append(name); continue
        L.append([L[int(T.nearest(Point(x, y)))][0], 0, l]); add += 1; T = shapely.STRtree([l for _, _, l in L])
    q = [(b, c, *(short_of(l) if not c and touch(l) else (l, 0.))) for b, c, l in L]; L = [[b, c, l] for b, c, l, _ in q]; rep['ends across a wall'] = f'{sum(m > 0 for *_, m in q)} lines, {sum(m for *_, m in q):.1f} m cut'
    rep['stops and crossings'] = f'{add} short lines added; no footway at {none}'; out = []
    for b, c, l in L:
        q = [(round(x * 10), round(y * 10)) for x, y in l.coords]; f = [*q[0]]
        for u, v in zip(q, q[1:]):
            if u != v: f += [v[0] - u[0], v[1] - u[1]]
        if len(f) > 2: out.append([b, c, f])
    for k, v in rep.items(): print(k + ':', v)
    return out
if __name__ == '__main__':
    r = clear(json.loads(gzip.open(sys.argv[1] if len(sys.argv) > 1 else FILE).read())); open(sys.argv[2] if len(sys.argv) > 2 else FILE, 'wb').write(gzip.compress(json.dumps(r, separators=(',', ':')).encode(), 9, mtime=0)); print(len(r), 'lines')

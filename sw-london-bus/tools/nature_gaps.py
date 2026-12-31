"""Openings where a garden path or drive of the house builder (data/survey/paths.json.gz, tools/nature_paths.mjs) runs into a wall, fence or hedge: python3 tools/nature_gaps.py [--fix]
A path gets 1.1 m, a drive 2.8 m; a stump shorter than .6 m goes with it. Lists what is still crossed. A second run changes nothing."""
import json, gzip, glob, os, sys, math
from shapely.geometry import LineString, Point
from shapely.ops import substring
from shapely.strtree import STRtree
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); FIX = '--fix' in sys.argv; CELLS = {}
for f in glob.glob(ROOT + '/game/data/nature/*_*.json.gz'): CELLS[os.path.basename(f)[:-8]] = json.load(gzip.open(f))
SKIP = (13, 18, 19, 20)                                 # a bank, a gate, piers and the walls that stand with their house
P = [(q[0], LineString([q[-4:-2], q[-2:]])) for q in json.load(gzip.open(ROOT + '/data/survey/paths.json.gz'))['paths'] if math.dist(q[-4:-2], q[-2:]) >= 1.2]; T = STRtree([g for _, g in P]); done = 0; seen = set()
for k, d in CELLS.items():
    X, Y = [int(v) * 250 for v in k.split('_')]; out = []
    for a in d['f']:
        pts = [(X + a[i] / 10, Y + a[i + 1] / 10) for i in range(3, len(a) - 1, 2)]
        if a[0] in SKIP or len(pts) < 2: out.append(a); continue
        L = LineString(pts); cut = []
        for i in T.query(L, 'intersects'):
            kind, g = P[i]; g = substring(g, .3, g.length - .3)
            if g.is_empty or not g.intersects(L): continue
            q = g.intersection(L).centroid; s = L.project(q); w = 1.4 if kind == 101 else .55; cut.append((s - w, s + w)); done += 1; print(k, 'type', a[0], 'path' if kind != 101 else 'drive', round(q.x, 1), round(q.y, 1))
        if not cut or not FIX: out.append(a); continue
        seen.add(k); at = 0
        for u, v in sorted(cut) + [(L.length, L.length)]:
            if u - at >= .6: r = substring(L, at, min(u, L.length)); out.append(a[:3] + [round((c - o) * 10) for x, y in r.coords for c, o in ((x, X), (y, Y))])
            at = max(at, v)
    d['f'] = out
"""A hedge behind its own wall stands on the right of the run (nature_garden_build.js): a run that would put it on the road side is turned round."""
sys.path.insert(0, os.path.join(ROOT, 'tools')); from nature_place import Place; R = Place(); turned = 0
for k, d in CELLS.items():
    X, Y = [int(v) * 250 for v in k.split('_')]
    for i, a in enumerate(d['f']):
        if a[0] != 1 or len(a) < 7: continue
        q = [(X + a[j] / 10, Y + a[j + 1] / 10) for j in range(3, len(a) - 1, 2)]; m = max(range(len(q) - 1), key=lambda j: math.dist(q[j], q[j + 1])); (ax, ay), (bx, by) = q[m], q[m + 1]; L = math.dist(q[m], q[m + 1])
        if L < .3: continue
        x, y, u, v = (ax + bx) / 2, (ay + by) / 2, (by - ay) / L * .9, (ax - bx) / L * .9; right, left = R.road(x + u, y + v), R.road(x - u, y - v)
        if right and left and right[0] < left[0] - .3:
            turned += 1
            if FIX: d['f'][i] = a[:3] + [c for p in reversed([a[j:j + 2] for j in range(3, len(a) - 1, 2)]) for c in p]; seen.add(k)
if FIX:
    for k in seen: p = f'{ROOT}/game/data/nature/{k}.json.gz'; b = gzip.compress(json.dumps(CELLS[k], separators=(',', ':')).encode(), 9, mtime=0); os.unlink(p); open(p, 'wb').write(b)
print('crossings', done, 'opened' if FIX else 'left', '| hedges on the road side of their wall', turned, 'turned' if FIX else 'left')

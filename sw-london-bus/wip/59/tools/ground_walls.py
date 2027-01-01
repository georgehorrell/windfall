"""ground_walls.py TREE [metres]: walls, hedges, fences and railings (game/data/nature 'f') and houses (game/data/buildings outlines) that stand on the carriageway of the baked ground for more than .5 m, within 25 m of any route; closing list, after every moved kerb. Exit 1 if any"""
import json, gzip, glob, math, os, struct, sys, numpy as np, shapely
from shapely.geometry import LineString, Point
T = sys.argv[1]; C = {}; D = json.load(gzip.open(T + '/game/data/drives.json.gz')); L = {k: LineString(np.array(v['line'], float).reshape(-1, 2) / 10) for k, v in D.items()}; N = shapely.union_all([g.simplify(1) for g in L.values()]); shapely.prepare(N)
def road(x, y):
    k = (math.floor(x / 250), math.floor(y / 250))
    if k not in C:
        try: b = gzip.open(f'{T}/game/data/ground/{k[0]}_{k[1]}.bin.gz').read(); n = struct.unpack_from('<11I', b)[9]; C[k] = np.frombuffer(b[len(b) - n - 250000:len(b) - n], 'u1').reshape(500, 500)
        except FileNotFoundError: C[k] = None
    r = C[k]; return r is not None and r[int((y % 250) * 2), int((x % 250) * 2)] <= 1
bad = []
def look(what, l):
    if l.length < .3 or not shapely.dwithin(N, l, 25): return
    w = [p for p in (l.interpolate(s) for s in np.arange(0, l.length + .01, .25)) if road(p.x, p.y)]
    if len(w) * .25 > .5: p = w[len(w) // 2]; d, k = min((g.distance(p), k) for k, g in L.items()); bad.append((what, len(w) * .25, f'{k} {L[k].project(p):.0f}', round(d, 1), round(p.x, 1), round(p.y, 1)))
for kind in ('nature', 'buildings'):
    for f in glob.glob(f'{T}/game/data/{kind}/*_*.json.gz'):
        c = os.path.basename(f)[:-8]; X, Y = [int(v) * 250 for v in c.split('_')]; J = json.load(gzip.open(f))
        if kind == 'nature':
            for i, a in enumerate(J['f']):
                q = [(X + a[j] / 10, Y + a[j + 1] / 10) for j in range(3, len(a) - 1, 2)]
                if len(q) > 1: look(f'fence {c}:{i} kind {a[0]}', LineString(q))
        else:
            for i, b in enumerate(J['b']):
                for r in b[11]:
                    if len(r) > 8: look(f'house {c}:{i}', LineString([(X + r[j] / 10, Y + r[j + 1] / 10) for j in range(0, len(r) - 2, 3)]))
for b in sorted(bad, key=lambda b: b[3]): print(*b)
print(len(bad), 'on the road'); sys.exit(bool(bad))

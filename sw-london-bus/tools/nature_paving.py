"""Shrubs that stand on paving. python3 tools/nature_paving.py [--fix]          about 20 s; exits with 1 while something is wrong
Looks at the kind of ground under every shrub (raster in game/data/ground). On flags, tarmac, brick, concrete, kerb or road a shrub may stay only behind a wall, hedge, fence or railing:
one that crosses the straight way to the nearest road or footway. Run it after nature_place.py and after every change of the ground."""
import sys, os, json, gzip, struct, glob, collections, numpy as np
from scipy import ndimage as ndi
from shapely.geometry import LineString, Point
from shapely.strtree import STRtree
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); FIX = '--fix' in sys.argv; N = 500
HARD = np.zeros(256, bool); HARD[[0, 1, 2, 3, 4, 5, 6, 12]] = True          # ground_bake.py: ROAD SERVICE KERB FLAGS TOWN TARMAC BRICK . . . . . CONC
ras = {}
BED = {(round(a[0], 1), round(a[1], 1)) for h in json.load(open(ROOT + '/tools/survey/nature_hand.json')) if 'bed' in h['note'] for L, a in h['new'] if L == 's'}      # planted by hand in beds that photographs show, whatever the ground map says
def raster(cx, cy):
    if (cx, cy) not in ras:
        f = f'{ROOT}/game/data/ground/{cx}_{cy}.bin.gz'; r = np.full((N, N), 255, 'u1')
        if os.path.exists(f): b = gzip.open(f).read(); web = struct.unpack('<11I', b[:44])[9]; r = np.frombuffer(b[len(b) - web - N * N:len(b) - web], 'u1').reshape(N, N)
        ras[cx, cy] = r
    return ras[cx, cy]
def patch(x, y, m=24):
    """kinds in a square of 2 m by 2 m half cells round (x, y), from up to four cells"""
    i0, j0 = int(np.floor(x * 2)) - m, int(np.floor(y * 2)) - m; out = np.full((2 * m + 1, 2 * m + 1), 255, 'u1')
    for cx in range(i0 // N, (i0 + 2 * m) // N + 1):
        for cy in range(j0 // N, (j0 + 2 * m) // N + 1):
            a, b, c, d = max(i0, cx * N), min(i0 + 2 * m + 1, cx * N + N), max(j0, cy * N), min(j0 + 2 * m + 1, cy * N + N); out[c - j0:d - j0, a - i0:b - i0] = raster(cx, cy)[c - cy * N:d - cy * N, a - cx * N:b - cx * N]
    return out, i0, j0
cells = {os.path.basename(f)[:-8]: json.load(gzip.open(f)) for f in glob.glob(ROOT + '/game/data/nature/*_*.json.gz')}; G = []
for k, d in cells.items():
    X, Y = [int(v) * 250 for v in k.split('_')]
    for a in d['f']:
        P = [(X + a[i] / 10, Y + a[i + 1] / 10) for i in range(3, len(a) - 1, 2)]
        if len(P) > 1: G.append(LineString(P))
T = STRtree(G); n = near = 0; total = 0; out = []; count = collections.Counter()
for k, d in cells.items():
    X, Y = [int(v) * 250 for v in k.split('_')]; keep = []
    for a in d['s']:
        x, y = X + a[0] / 10, Y + a[1] / 10; total += 1; K, i0, j0 = patch(x, y, 1); mine = HARD[K]
        if (round(x, 1), round(y, 1)) in BED or not mine[1, 1] or mine.sum() < 6: keep.append(a); continue          # soil, grass, gravel, or the edge of a bed
        near += 1; K, i0, j0 = patch(x, y); road = np.argwhere(K <= 1)
        if len(road):
            c = np.hypot(road[:, 1] + i0 + .5 - x * 2, road[:, 0] + j0 + .5 - y * 2).argmin(); q = ((road[c][1] + i0 + .5) / 2, (road[c][0] + j0 + .5) / 2)
            if len(T.query(LineString([(x, y), q]), 'intersects')): keep.append(a); continue
        elif len(T.query(Point(x, y), 'dwithin', 1.2)): keep.append(a); continue
        n += 1; count[int(raster(int(x // 250), int(y // 250))[int(y * 2) % N, int(x * 2) % N])] += 1; out.append(f'{x:.1f},{y:.1f} kind {a[2]} size {a[3] / 10}')
    if FIX and len(keep) != len(d['s']):
        d['s'] = keep; raw = json.dumps(d, separators=(',', ':')).encode()
        with open(f'{ROOT}/game/data/nature/{k}.json.gz', 'wb') as f: f.write(gzip.compress(raw, 9, mtime=0))
if '-v' in sys.argv: print('\n'.join(out))
print('shrubs', total, '| on paving behind a boundary', near - n, '| on open paving', n, 'removed' if FIX else '', dict(count))
if n and not FIX: sys.exit(1)

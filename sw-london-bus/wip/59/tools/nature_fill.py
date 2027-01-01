"""Tall shrubs, garden hedges and small trees that the laser saw beside the road and the game does not have yet. python3 tools/nature_fill.py [R68-in:1500-2000 ...] [--dry]
Reads data/survey/canopy_*.json.gz (highest return within 1 m, Environment Agency 2012-2022, Open Government Licence v3.0) and puts a shrub, or a small tree, wherever something uneven 1.8-5 m high
and at least 2 m across stands free of buildings, roads and what is planted already. Flat tops (vans, sheds) and the rims of crowns are left out. A second run adds next to nothing.
Run it after nature_hand.py and before nature_paving.py --fix, which takes away what stands on open paving."""
import sys, os, json, gzip, glob, base64, math, numpy as np, shapely, shapely.affinity, scipy.ndimage as ndi
from shapely.geometry import LineString, MultiPoint, Point
from shapely.ops import polygonize, substring
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from net_common import ROOT, xy, load
import nature_place as NP
D = ROOT + '/game/data/nature/'; SPN = NP.SPN; SH = NP.SH; SW = NP.SW; DRY = '--dry' in sys.argv; LOW = '--low' in sys.argv      # --low: shrubs only, where no photograph shows trees
HARD = {0, 1, 2}      # road, service road, kerb
def boxes():
    B = []
    for f in glob.glob(ROOT + '/game/data/buildings/*_*.json.gz'):
        cx, cy = [250 * int(v) for v in os.path.basename(f)[:-8].split('_')]
        for b in json.load(gzip.open(f))['b']:
            w = [((cx + a[0] / 10, cy + a[1] / 10), (cx + a[2] / 10, cy + a[3] / 10)) for a in next((v for v in b if isinstance(v, list) and v and isinstance(v[0], list) and len(v[0]) > 4), [])]; P = list(polygonize([LineString(q) for q in w if q[0] != q[1]]))
            if w: B.append(shapely.union_all(P) if P else MultiPoint([q for s in w for q in s]).convex_hull)
    return [b for b in B if b.area > 4]
def planted(C, x0, y0, w, h):
    """height of what the game already has, metre by metre"""
    G = np.zeros((h, w), 'f4')
    def put(x, y, z, r, dome=False):
        i0, i1, j0, j1 = max(0, int(x - r - x0)), min(w, int(x + r - x0) + 1), max(0, int(y - r - y0)), min(h, int(y + r - y0) + 1)
        if i0 >= i1 or j0 >= j1: return
        if dome: yy, xx = np.mgrid[j0:j1, i0:i1]; z = np.where(np.hypot(xx + .5 + x0 - x, yy + .5 + y0 - y) <= r, z, 0)
        G[j0:j1, i0:i1] = np.maximum(G[j0:j1, i0:i1], z)
    for (cx, cy), d in C.items():
        X, Y = cx * 250, cy * 250
        if X > x0 + w + 12 or Y > y0 + h + 12 or X + 262 < x0 or Y + 262 < y0: continue
        for t in d['t']: n = SPN[t[2]]; put(X + t[0] / 10, Y + t[1] / 10, SH[n] * t[3] / 100, SW[n] * t[3] / 100 * (t[7] / 100 if len(t) > 7 and t[7] else 1) + .5, True)
        for s in d.get('s', []): put(X + s[0] / 10, Y + s[1] / 10, s[3] / 10, s[3] / 20 + .3)
        for f in d.get('f', []):
            p = f[3:]
            for a in range(0, len(p) - 3, 2):
                x, y, u, v = [q / 10 for q in p[a:a + 4]]; n = int(math.hypot(u - x, v - y)) + 1
                for i in range(n + 1): put(X + x + (u - x) * i / n, Y + y + (v - y) * i / n, f[1] / 10, .3)
    return G
def kinds():
    import struct; R = {}
    def at(x, y):
        k = int(x // 250), int(y // 250)
        if k not in R:
            f = f'{ROOT}/game/data/ground/{k[0]}_{k[1]}.bin.gz'; R[k] = None
            if os.path.exists(f): b = gzip.open(f).read(); web = struct.unpack('<11I', b[:44])[9]; R[k] = np.frombuffer(b[len(b) - web - 250000:len(b) - web], 'u1').reshape(500, 500)
        r = R[k]; return 255 if r is None else int(r[min(499, int((y - k[1] * 250) * 2)), min(499, int((x - k[0] * 250) * 2))])
    return at
def h01(x, y, n): v = math.sin(round(x * 10) * 12.9898 + round(y * 10) * 78.233 + n * 37.719) * 43758.5453; return v - math.floor(v)
if __name__ == '__main__':
    drives = json.load(gzip.open(ROOT + '/game/data/drives.json.gz')); parts = []
    for a in sys.argv[1:]:
        if ':' in a: r, z = a.split(':'); s0, s1 = map(float, z.split('-')); parts.append(substring(LineString(xy(drives[r]['line'])), s0, s1).buffer(46, cap_style='flat'))
    zone = shapely.union_all(parts) if parts else None; C = {}
    for f in glob.glob(D + '*_*.json.gz'): C[tuple(map(int, os.path.basename(f)[:-8].split('_')))] = json.load(gzip.open(f))
    B = boxes(); SV = []
    for f in ('trees', 'trees_33'):
        d = json.load(gzip.open(f'{ROOT}/data/survey/{f}.json.gz')); SV += d['trees']
        for q in d.get('solid', []): a = q['rect']; B.append(shapely.affinity.translate(shapely.affinity.rotate(shapely.box(-a[2] / 2, -a[3] / 2, a[2] / 2, a[3] / 2), a[4], use_radians=True), a[0], a[1]))      # sheds, garages, vans that stood there in both years
    GONE = [q for e in json.load(open(ROOT + '/tools/survey/nature_hand.json')) for q in e['gone'] if q[3] < 8 and q[0] in 'ts']; GX = np.array([q[1:3] for q in GONE]); GR = np.array([q[3] for q in GONE]); T = shapely.STRtree(B)
    cleared = lambda x, y: bool((np.hypot(GX[:, 0] - x, GX[:, 1] - y) < GR + 1.2).any()); kind = kinds(); seen = set(); dirty = set(); n = dict(shrubs=0, trees=0)
    for name in ('canopy_r68', 'canopy_r68b', 'canopy_33'):
        c = json.load(gzip.open(f'{ROOT}/data/survey/{name}.json.gz')); x0, y0, w, h = c['x0'], c['y0'], c['w'], c['h']; L = np.frombuffer(base64.b64decode(c['top']), 'u1').reshape(h, w); no = L == 255; L = np.where(no, 0, L / 5.)
        if zone is not None:
            a, b, q, e = zone.bounds
            if a > x0 + w or b > y0 + h or q < x0 or e < y0: continue
            gx, gy = np.meshgrid(np.arange(w) + x0 + .5, np.arange(h) + y0 + .5); shapely.prepare(zone); no |= ~shapely.contains_xy(zone, gx, gy)
        house = np.zeros((h, w), bool)
        for i in T.query(shapely.box(x0, y0, x0 + w, y0 + h)):
            b = B[i].buffer(1.7); a = b.bounds; i0, j0, i1, j1 = max(0, int(a[0] - x0)), max(0, int(a[1] - y0)), min(w, int(a[2] - x0) + 2), min(h, int(a[3] - y0) + 2)
            if i0 < i1 and j0 < j1: yy, xx = np.mgrid[j0:j1, i0:i1]; house[j0:j1, i0:i1] |= shapely.contains_xy(b, xx + .5 + x0, yy + .5 + y0)
        G = planted(C, x0, y0, w, h); rough = np.sqrt(np.maximum(0, ndi.uniform_filter(L * L, 3) - ndi.uniform_filter(L, 3) ** 2)); free = ~no & ~house & (G < 1.3)
        low = free & (L > 1.8) & (L <= 5.4) & (ndi.maximum_filter(L, 3) < 6.2); low = ndi.binary_opening(low, np.ones((3, 3)))
        DN = np.array(c['dense']) if c['dense'] else np.zeros((0, 3))
        for q in [] if LOW else sorted(SV, key=lambda q: -q['h']):      # crowns the survey found one by one and the game does not have
            x, y, H, r = q['x'], q['y'], q['h'], max(1.2, q['r']); i, j = int(x - x0), int(y - y0); cell = (int(x // 250), int(y // 250))
            if not (0 <= i < w and 0 <= j < h) or H < 5 or q.get('conf', 1) < .7 or cell not in C or not free[j, i] or cleared(x, y): continue
            m = int(max(1, r * .6)); sq = free[max(0, j - m):j + m + 1, max(0, i - m):i + m + 1]
            if sq.mean() < .6 or any(kind(x + a, y + b) in HARD for a, b in ((0, 0), (.8, 0), (-.8, 0), (0, .8), (0, -.8))): continue
            dn = DN[np.hypot(DN[:, 0] - x, DN[:, 1] - y) < 1.2][:, 2] if len(DN) else []; u, u2 = h01(x, y, 1), h01(x, y, 2); thick = len(dn) and dn[0] > .45
            sp = ('evergreen' if H < 10 or u < .5 else 'conifer') if thick else ('maple', 'ash', 'lime', 'oak')[int(u * 4)] if H > 11 else ('small', 'maple', 'birch', 'cherry')[int(u * 4)]; z = max(.4, min(1.6, H / SH[sp]))
            px, py = round((x - cell[0] * 250) * 10), round((y - cell[1] * 250) * 10); C[cell]['t'].append([px, py, SPN.index(sp), round(z * 100), int(h01(x, y, 3) * 199), int(u2 * 255), 0, int(max(75, min(150, r / (SW[sp] * z) * 100)))]); n['trees'] += 1; dirty.add(cell)
            j0, j1, i0, i1 = max(0, int(j - r - 1)), int(j + r + 2), max(0, int(i - r - 1)), int(i + r + 2); free[j0:j1, i0:i1] = False
        for mask in (low & free,):
            lab, m = ndi.label(mask, np.ones((3, 3)))
            for k, sl in enumerate(ndi.find_objects(lab), 1):
                M = lab[sl] == k
                if M.sum() < 8 or np.median(rough[sl][M]) < .16: continue
                dt = ndi.distance_transform_edt(np.pad(M, 1))[1:-1, 1:-1]; left = M.copy(); j0, i0 = sl[0].start, sl[1].start
                while True:
                    v = np.where(left, dt + .02 * L[sl], 0); j, i = np.unravel_index(v.argmax(), v.shape)
                    if v[j, i] < 1.2: break
                    x, y = x0 + i0 + i + .5, y0 + j0 + j + .5; H = float(np.median(L[sl][max(0, j - 1):j + 2, max(0, i - 1):i + 2][M[max(0, j - 1):j + 2, max(0, i - 1):i + 2]])); yy, xx = np.mgrid[0:M.shape[0], 0:M.shape[1]]
                    u, u2 = h01(x, y, 1), h01(x, y, 2); x += (u - .5) * .5; y += (u2 - .5) * .5; cell = (int(x // 250), int(y // 250)); r = max(1.1, min(float(dt[j, i]), 1.9)); left &= np.hypot(xx - i, yy - j) > r * 1.15
                    if cell not in C or cleared(x, y) or any(kind(x + a, y + b) in HARD for a, b in ((0, 0), (.9, 0), (-.9, 0), (0, .9), (0, -.9))): continue
                    px, py = round((x - cell[0] * 250) * 10), round((y - cell[1] * 250) * 10); seed = int(h01(x, y, 3) * 199)
                    kd = (6, 5, 6, 7, 5, 6, 8, 6, 5, 1)[int(u * 10)]; C[cell].setdefault('s', []).append([px, py, kd, round(max(15, min(46, H * (.92 + .1 * u2) * 10))), seed]); n['shrubs'] += 1
                    dirty.add(cell)
    if not DRY:
        for c in dirty: f = f'{D}{c[0]}_{c[1]}.json.gz'; b = gzip.compress(json.dumps(C[c], separators=(',', ':')).encode(), 9, mtime=0); os.unlink(f); open(f, 'wb').write(b)
    print('filled in', n, 'cells', len(dirty))

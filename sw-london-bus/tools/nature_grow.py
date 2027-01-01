"""Crowns as they stand now, in leaf: the laser flew in winter, in 2012 and 2022, and reads a bare crown too low and too narrow. python3 tools/nature_grow.py [R68-in:900-1500 ...]
Each stretch says by how much, read off photographs of 2025 and 2026 (share of sky in the upper half against the same view in the game). Run it once after nature_fill.py; a cell that is done carries "grown" and is left alone.
Crowns stop at the walls of houses. What somebody set by hand from a photograph (tools/survey/nature_hand.json) stays as it is."""
import sys, os, json, gzip, glob, math, numpy as np, shapely
from shapely.geometry import LineString, Point
from shapely.ops import substring
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from net_common import ROOT, xy
from nature_fill import boxes, SPN, SH, SW
D = ROOT + '/game/data/nature/'
# route, from, to, reach (negative: only to the right of the line), height times, height plus, crown radius times, plus, only trees lower than; the first stretch that fits counts. Left out: where the game shows no more sky than the photographs
A, M = (1.12, 1.3, 1.15, .6, 99), (1., 1.1, 1., .5, 99)      # strong: more than 10 points too much sky; moderate: 4 to 10, or no photograph and only the age and season of the laser
PLAN = [('R68-in', 1040, 1225, -26, 1.2, .5, 1.25, .5, 11.5), ('R68-in', 1225, 1560, -26, 1.5, .5, 1.5, .6, 11.5), ('R68-in', 0, 250, 30, *M), ('R68-in', 250, 470, 30, *A), ('R68-in', 560, 940, 30, *M), ('R68-in', 1040, 1340, 30, *M), ('R68-in', 1370, 1690, 30, *M), ('R68-in', 1730, 2000, 30, *A),
        ('R68-in', 2000, 3900, 26, *M), ('R68-in', 3900, 4250, 26, *A), ('R68-in', 4420, 5250, 26, *M), ('R68-in', 5250, 5380, 26, *A), ('R68-in', 5480, 5950, 26, *M), ('R68-in', 6030, 6250, 26, *A),
        ('33-in', 0, 1250, 32, 1.3, .8, 1.3, .4, 99), ('33-in', 1250, 1560, 32, *A), ('33-in', 1560, 1640, 32, *M), ('33-in', 1640, 2900, 32, 1.3, .8, 1.3, .4, 99)]
if __name__ == '__main__':
    dr = json.load(gzip.open(ROOT + '/game/data/drives.json.gz')); Z = []; only = [(a.split(':')[0], *map(float, a.split(':')[1].split('-'))) for a in sys.argv[1:] if ':' in a]
    for r, a, b, reach, *k in PLAN:
        L = LineString(xy(dr[r]['line']))
        for s0, s1 in ([(max(a, p), min(b, q)) for o, p, q in only if o == r] if only else [(a, b)]):
            if s1 > s0: g = substring(L, s0, min(s1, L.length)); g = g.buffer(reach, cap_style='flat', single_sided=reach < 0); shapely.prepare(g); Z.append((g, k))
    B = boxes(); T = shapely.STRtree(B); hand = np.array([a[:2] for h in json.load(open(ROOT + '/tools/survey/nature_hand.json')) for l, a in h['new'] if l == 't']); n = [0, 0]
    for f in sorted(glob.glob(D + '*_*.json.gz')):
        d = json.load(gzip.open(f)); cx, cy = [250 * int(v) for v in os.path.basename(f)[:-8].split('_')]; hit = False; box = shapely.box(cx, cy, cx + 250, cy + 250)
        if d.get('grown') or not any(g.intersects(box) for g, _ in Z): continue
        for t in d['t']:
            p = Point(cx + t[0] / 10, cy + t[1] / 10); k = next((k for g, k in Z if g.contains(p)), None)
            if k is None or np.hypot(hand[:, 0] - p.x, hand[:, 1] - p.y).min() < .2: continue
            s = SPN[t[2]]
            if SH[s] * t[3] / 100 > k[4]: k = next((q for g, q in Z if g.contains(p) and SH[s] * t[3] / 100 <= q[4]), None)
            if k is None: continue
            z = t[3] / 100; w = (t[7] if len(t) > 7 and t[7] else 100) / 100; H, R = SH[s] * z, SW[s] * z * w; H2 = min(H * k[0] + min(k[1], .3 * H), max(H, 24)); far = B[T.nearest(p)].distance(p); R2 = max(R, min(R * k[2] + min(k[3], .35 * R), far + 1.))
            t[3] = round(H2 / SH[s] * 100); wide = round(R2 / (SW[s] * H2 / SH[s]) * 100); wide = max(60, min(165, wide)); hit = True; n[0] += 1
            if len(t) > 7: t[7] = wide
            elif wide != 100: t += [0] * (7 - len(t)) + [wide]
        if hit: d['grown'] = 1; n[1] += 1; b = gzip.compress(json.dumps(d, separators=(',', ':')).encode(), 9, mtime=0); os.unlink(f); open(f, 'wb').write(b)
    print('crowns', n[0], 'in cells', n[1])

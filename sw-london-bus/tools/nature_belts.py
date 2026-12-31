"""Evergreen screens beside the road that were planted as rows of pointed conifers, made what the photographs and the laser show: a dense dark screen of yew, holly and laurel within reach of the wall, a conifer or a broadleaf standing out of it here and there, and broadleaved wood behind.
python3 tools/nature_belts.py          after nature_place.py and nature_hand.py. A second run changes nothing."""
import json, gzip, glob, math, os, sys, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from net_common import *
D = ROOT + '/game/data/nature/'; H = [19.72, 10.27, 15.37, 11.06, 13.18, 7.36, 13.71, 17.9, 16.91, 12.46, 9.55, 7.88, 7.64, 14.11, 17.52]
BELTS = [('R68-in', 12858, 13705, 1, 9., 32.)]      # route, from, to, side (+1 left), depth of the evergreen screen, reach of the belt: Mapillary 702956932645063 at 12,930; the screen is closed in the winter laser, the wood behind it is not
def h(x, y, n): v = math.sin(round(x * 10) * 12.9898 + round(y * 10) * 78.233 + n * 37.719) * 43758.5453; return v - math.floor(v)
drives = json.load(gzip.open(ROOT + '/game/data/drives.json.gz')); tot = [0, 0]
for rt, s0, s1, side, deep, reach in BELTS:
    L = LineString(xy(drives[rt]['line'])); T = []; F = {}
    for f in glob.glob(D + '*_*.json.gz'):
        cx, cy = map(int, os.path.basename(f)[:-8].split('_')); d = json.load(gzip.open(f)); F[f] = d
        for t in d['t']:
            if t[2] != 10: continue
            x, y = cx * 250 + t[0] / 10, cy * 250 + t[1] / 10; p = Point(x, y); s = L.project(p)
            if not s0 < s < s1 or L.distance(p) > reach: continue
            q, q2 = L.interpolate(s - 1), L.interpolate(s + 1)
            if ((q2.x - q.x) * (y - q.y) - (q2.y - q.y) * (x - q.x) > 0) != (side > 0): continue
            T.append((s, L.distance(p), x, y, t, f))
    keep = []; out = []
    for s, o, x, y, t, f in sorted(T, key=lambda a: -a[4][3]):      # the tallest stay, what stands in their shade goes
        gap = 2.6 if o < deep else 3.8; stay = h(x, y, 1) < (.16 if o < deep else .1)
        if not stay and any(math.dist((x, y), (a, b)) < gap for a, b in keep): out.append((t, f)); continue
        keep.append((x, y))
        if stay: continue
        hh = H[10] * t[3] / 100; r = h(x, y, 2)
        if o < deep: sp = 11 if r < .88 else (3, 13)[r > .94]; hh *= 1.15 if sp != 11 else 1.; w = 135 if sp == 11 else 110
        else: sp = (3, 3, 7, 6, 13, 4)[int(r * 6)]; w = 125
        t[2] = sp; t[3] = max(35, min(150, round(hh / H[sp] * 100))); t[7:] = [w]; tot[0] += 1
    for t, f in out: F[f]['t'].remove(t); tot[1] += 1
    for f in {a[5] for a in T}: b = gzip.compress(json.dumps(F[f], separators=(',', ':')).encode(), 9, mtime=0); os.unlink(f); open(f, 'wb').write(b)
print('belts: conifers turned', tot[0], 'taken out', tot[1])

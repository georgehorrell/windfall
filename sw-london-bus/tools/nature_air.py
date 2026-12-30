"""What the laser saw of the street trees on the R68, drive line s 5095-8800, for tools/nature_place.py. python3 tools/nature_air.py <work folder of tools/photo_aerial.py>
Writes data/survey/canopy_r68.json.gz: top = highest return of 2022 within 1 m, in steps of .2 m, one byte per metre (row 0 is the south edge, 255 = no data);
dense = share of a crown where the last return is still in the crown. The winter laser goes through bare twigs, so dense crowns are evergreens and conifers.
Source: Environment Agency LIDAR composite 2022, Open Government Licence v3.0."""
import sys, os, json, gzip, base64, numpy as np, shapely
from shapely.geometry import LineString, Point
from shapely.ops import substring
import scipy.ndimage as ndi
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from net_common import load, xy, ROOT
import photo_aerial as P
S0, S1, REACH = 5095, 8800, 26
C = [v for v in vars(P).values() if isinstance(v, type) and hasattr(v, 'crop')][0](sys.argv[1])
Z = substring(LineString(xy(load('game/data/drives.json.gz')['R68-in']['line'])), S0, S1).buffer(REACH); shapely.prepare(Z)
x0, y0, x1, y1 = (int(v // 10) * 10 for v in Z.bounds); x1 += 10; y1 += 10; W, H = x1 - x0, y1 - y0
top = np.full((H, W), 255, 'u1'); k = round(1 / P.HR); hr = P.HR
for bx in range(x0, x1, 100):
    for by in range(y0, y1, 100):
        if not Z.intersects(shapely.box(bx, by, bx + 100, by + 100)): continue
        F, X, Y = C.crop(bx - 4, by - 4, bx + 104, by + 104, 'first'); no = np.isnan(F); F = np.where(no, 0, F); disc = np.hypot(*np.mgrid[-k:k + 1, -k:k + 1]) <= k + .1; F = ndi.maximum_filter(F, footprint=disc)
        xs, ys = np.arange(bx, min(bx + 100, x1)), np.arange(by, min(by + 100, y1)); c = ((xs + .5 - X) / hr).astype(int); r = ((Y - ys - .5) / hr).astype(int)
        top[by - y0:by - y0 + len(ys), bx - x0:bx - x0 + len(xs)] = np.where(no[np.ix_(r, c)], 255, np.clip(np.round(F[np.ix_(r, c)] * 5), 0, 250))
gx, gy = np.meshgrid(np.arange(W) + x0 + .5, np.arange(H) + y0 + .5); top[~shapely.contains_xy(Z, gx, gy)] = 255
dense = []
for t in load('data/survey/trees.json.gz')['trees']:
    if not Z.contains(Point(t['x'], t['y'])): continue
    x, y, r = t['x'], t['y'], max(1.5, t['r'] * .75); F, X, Y = C.crop(x - r, y - r, x + r, y + r, 'first'); L = C.crop(x - r, y - r, x + r, y + r, 'last')[0]; yy, xx = np.mgrid[0:F.shape[0], 0:F.shape[1]]
    m = (np.hypot(X + (xx + .5) * hr - x, Y - (yy + .5) * hr - y) <= r) & np.isfinite(F) & np.isfinite(L) & (F > 2)
    if m.sum() > 3: dense.append([x, y, round(float((L[m] > .5 * F[m]).mean()), 2)])
f = ROOT + '/data/survey/canopy_r68.json.gz'
with open(f, 'wb') as o: o.write(gzip.compress(json.dumps(dict(s=[S0, S1], reach=REACH, x0=x0, y0=y0, w=W, h=H, top=base64.b64encode(top.tobytes()).decode(), dense=dense)).encode(), 9, mtime=0))
print('canopy', W, 'x', H, 'known', int((top != 255).sum()), 'crowns', len(dense), os.path.getsize(f) // 1024, 'KB')

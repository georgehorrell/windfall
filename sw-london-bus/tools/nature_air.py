"""What the laser saw of the street trees on the R68, drive line s 0-8800, for tools/nature_place.py. python3 tools/nature_air.py <work folder of tools/photo_aerial.py>
Add 33 for route 33 through Barnes (s 0-2450): trees_33.json.gz and canopy_33.json.gz.
Add 285a or 285b for the two ends of route 285 (s 880-3130, 6300-8531), r68b for the canopy of the R68 from Richmond to Kew (its trees are in trees.json.gz already).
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
S0, S1, REACH = 0, 8800, 26; WHAT = sys.argv[2] if len(sys.argv) > 2 else 'r68'; B33 = WHAT == '33'; B285 = {'285a': (880, 3130), '285b': (6300, 8531), 'r68b': (8740, 14539)}.get(WHAT)
class Two(P.Cells):
    """Barnes has no first return of 2022 here: the higher of the April 2012 survey and the 2022 last return stands in for it. Neither tells a crown by what the laser saw under it,
    so a crown is what is uneven on top and stands clear of a building; below it the ground is taken as seen"""
    roofs = None
    def get(s, cx, cy, layer):
        if layer not in ('first', 'last'): return super().get(cx, cy, layer)
        if (cx, cy, layer, 1) not in s.c:
            a, b = super().get(cx, cy, 'last'), super().get(cx, cy, 'h12'); f = a if b is None else b if a is None else np.maximum(a, b)
            if layer == 'last' and f is not None:
                X, Y, n = cx * P.CELL, (cy + 1) * P.CELL, round(P.CELL / P.HR); H = np.where(f == 0, 0, (f.astype('f4') - 1000) / 100); near = s.roofs.query(shapely.box(X, Y - P.CELL, X + P.CELL, Y)); B = P.draw([s.roofs.geometries[i].buffer(1.3) for i in near], X, Y, P.HR, (n, n))
                flat = ndi.binary_opening(abs(ndi.gaussian_laplace(H, 1.2)) < .3, np.ones((5, 5))); f = np.where(B | flat | (f < 1200), f, 1000).astype(f.dtype)
            if f is None: return None
            s.c[cx, cy, layer, 1] = f
        return s.c[cx, cy, layer, 1]
LINE = LineString(xy(load('game/data/drives.json.gz')['33-in' if B33 else '285-in' if B285 and WHAT != 'r68b' else 'R68-in']['line'])); C = (Two if B33 else P.Cells)(sys.argv[1]); TREES = 'data/survey/trees.json.gz'
if B285:                                                                 # route 285: trees and canopy, with the first return of 2022
    S0, S1, REACH = *B285, 45; TREES = f'data/survey/trees_{WHAT}.json.gz'; import net_common; P.REACH = REACH; w = net_common.World(); part = substring(LINE, S0, S1)
    got, solid = P.survey_trees(C, part, [b for b in w.buildings() if b.distance(part) < REACH + 60 and b.area], [p for p in w.spoly if p.distance(part) < REACH + 60], load('data/trees.json.gz'))
    for q in got: q['s'] = round(LINE.project(Point(q['x'], q['y'])))
    got.sort(key=lambda q: q['s']); P.save(f'trees_{WHAT}.json.gz', dict(source=P.SRC, notes=P.TREE_NOTES, trees=got, solid=solid)); print(len(got), 'trees', len(solid), 'solid')
if B33:                                                                  # route 33 through Barnes: the trees themselves too
    S0, S1, REACH = 0, 2450, 45; TREES = 'data/survey/trees_33.json.gz'; import net_common; from shapely.geometry import Polygon; P.REACH = REACH; w = net_common.World()
    blds = list(w.buildings()) + [Polygon(xy(p[9])).buffer(0) for m in load('tools/survey/lidar_barnes.json.gz')['missing'] for p in m['parts'] if len(p) > 9 and len(p[9]) >= 6]
    C.roofs = shapely.STRtree([b for b in blds if b.area]); part = substring(LINE, S0, S1); got, solid = P.survey_trees(C, part, [b for b in blds if b.distance(part) < REACH + 60 and b.area], [p for p in w.spoly if p.distance(part) < REACH + 60], load('data/trees.json.gz'))
    for q in got: q['s'] = round(LINE.project(Point(q['x'], q['y']))); q['dry'] = 1      # evergreen or not is not known here
    got.sort(key=lambda q: q['s']); src = {**P.SRC, 'credit': '\u00a9 Environment Agency copyright and/or database right 2012, 2022'}; P.save('trees_33.json.gz', dict(source=src, notes=P.TREE_NOTES, trees=got, solid=solid)); print(len(got), 'trees', len(solid), 'solid')
Z = substring(LINE, S0, S1).buffer(REACH); shapely.prepare(Z)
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
for t in load(TREES)['trees']:
    if not Z.contains(Point(t['x'], t['y'])): continue
    x, y, r = t['x'], t['y'], max(1.5, t['r'] * .75); F, X, Y = C.crop(x - r, y - r, x + r, y + r, 'first'); L = C.crop(x - r, y - r, x + r, y + r, 'last')[0]; yy, xx = np.mgrid[0:F.shape[0], 0:F.shape[1]]
    m = (np.hypot(X + (xx + .5) * hr - x, Y - (yy + .5) * hr - y) <= r) & np.isfinite(F) & np.isfinite(L) & (F > 2)
    if m.sum() > 3: dense.append([x, y, round(float((L[m] > .5 * F[m]).mean()), 2)])
f = ROOT + f'/data/survey/canopy_{WHAT}.json.gz'
with open(f, 'wb') as o: o.write(gzip.compress(json.dumps(dict(s=[S0, S1], reach=REACH, x0=x0, y0=y0, w=W, h=H, top=base64.b64encode(top.tobytes()).decode(), dense=dense)).encode(), 9, mtime=0))
print('canopy', W, 'x', H, 'known', int((top != 255).sum()), 'crowns', len(dense), os.path.getsize(f) // 1024, 'KB')

#!/usr/bin/env python3
"""Walls and hedges that the laser sees behind the footway where the game has none. usage: tools/nature_low.py WORK [WORK ...]   (needs a finished nature bake; WORK/cells from photo_aerial.py cells)
Bare stretches along R68 and 33, both directions: planted ground behind the footway, no boundary within 3.5 m, no house within 5 m, 18 m or longer. There the winter laser of 2012 (0.5 m) or the last return of 2022 (1 m)
gives the place and height of whatever is low and continuous; up to 1.5 m wide is taken for a wall, wider for a hedge. What it is made of is a guess. Writes data/survey/low.json.gz: [type, height, seed, [x, y, ...]]
Heights: Environment Agency LIDAR, (c) Environment Agency copyright and/or database right, Open Government Licence v3.0"""
import sys
from net_common import *
import numpy as np
from PIL import Image
from shapely.strtree import STRtree
import shapely.ops
GREEN = (7, 8, 9, 10, 11)
SEEN = [(12880, 13925, 1), (13170, 13700, -1), (1100, 1730, 1), (1100, 1730, -1)]          # R68 inbound, read from photos in nature_survey.py or woods: s0, s1, side
OWN = [(-1960, -1519), (-1970, -1372), (1186, 2593), (2097, 3901), (2106, 3901), (3483, 5005)]      # the house there draws its own wall
def main(work):
    from nature_place import Place
    P, F, C, out, n = Place(), [], {}, [], collections.Counter()
    old = load('data/survey/low.json.gz') if os.path.exists(ROOT + '/data/survey/low.json.gz') else []
    own = [LineString(np.array(o[3]).reshape(-1, 2)) for o in old]; ot = STRtree(own) if own else None                # what an earlier run of this tool added does not count as there
    for f in sorted(os.listdir(ROOT + '/game/data/nature')):
        if '_' not in f: continue
        k = [int(v) * 250 for v in f.split('.')[0].split('_')]
        for e in json.load(gzip.open(ROOT + '/game/data/nature/' + f))['f']:
            q = [(k[i % 2] + v / 10) for i, v in enumerate(e[3:])]; q = list(zip(q[::2], q[1::2]))
            if len(q) > 1:
                g = LineString(q)
                if not (ot and any(own[i].buffer(.4).contains(g) for i in ot.query(g))): F.append(g)
    T = STRtree(F)
    def h(x, y, ly):
        k = (int(x // 250), int(y // 250), ly)
        if k not in C: C[k] = next((np.asarray(Image.open(f)).astype('f4') for f in (f'{w}/cells/{k[0]}_{k[1]}_{ly}.png' for w in work) if os.path.exists(f)), None)
        g = C[k]
        if g is None: return np.nan
        v = g[min(499, max(0, int((k[1] * 250 + 250 - y) * 2))), min(499, int((x - k[0] * 250) * 2))]; return (v - 1000) / 100 if v else np.nan
    D = load('game/data/drives.json.gz'); taken = []; R = LineString(xy(D['R68-in']['line'])); Z = []
    for a, b, sg in SEEN: g = shapely.ops.substring(R, a, b).simplify(.5); Z.append(shapely.union_all([g.buffer(1), g.buffer(sg * 22, single_sided=True)]))
    Z = shapely.union_all(Z); shapely.prepare(Z)
    for r in ('R68-in', '33-in', 'R68-out', '33-out'):
        L = LineString(xy(D[r]['line']))
        for sg in (1, -1):
            run = []
            def flush():
                if len(run) >= 9:                                         # 1 m apart
                    o = np.array([q[1] for q in run]); H = np.array([q[2] for q in run]); W = np.array([q[3] for q in run]); hit = ~np.isnan(H)
                    if hit.mean() > .6 and hit.sum() >= 9:
                        hh = float(np.nanpercentile(H, 60)); hedge = float(np.nanmedian(W)) > 1.5; pts = []
                        for i in list(range(0, len(run), 3)) + [len(run) - 1]:
                            w = o[max(0, i - 4):i + 5]; w = w[~np.isnan(w)]
                            if len(w): b, nn = run[i][0], run[i][4]; m = float(np.median(w)); pts.append((b[0] + nn[0] * m, b[1] + nn[1] * m))
                        g = LineString(pts).simplify(.25) if len(pts) > 1 else None
                        if g is not None and g.length > 8 and not any(t.distance(g) < 3 for t in taken) and not any(g.distance(Point(c)) < 6 for c in OWN):
                            taken.append(g); u = int(abs(pts[0][0] * 7 + pts[0][1] * 3)); ty = 2 if hedge else 0; n[ty] += round(g.length); q = list(g.coords)[::sg]
                            out.append([ty, round(min(2.8, max(.6, hh * (1 if hedge else 1.1))), 1), 40 if hedge else (163, 160, 199, 160, 163)[u % 5], [round(v, 1) for c in q for v in c]])
                run.clear()
            bare = 0
            for s in np.arange(1, L.length - 1, 1.):
                p, q = L.interpolate(s - 1), L.interpolate(s + 1); d = p.distance(q) or 1; nn = (-(q.y - p.y) / d * sg, (q.x - p.x) / d * sg); c = ((p.x + q.x) / 2, (p.y + q.y) / 2); b = None
                for o in np.arange(2, 18, .4):
                    x, y = c[0] + nn[0] * o, c[1] + nn[1] * o; g = P.behind(x, y)
                    if g in GREEN: b = (x, y); break
                    if g in (0, 1) and o > 9: break
                if b is None or Z.contains(Point(b)) or P.bdist(*b, 8) < 5 or any(F[i].distance(Point(b)) < 3.5 for i in T.query(Point(b).buffer(3.5))) or P.behind(b[0] + nn[0] * 3, b[1] + nn[1] * 3) not in GREEN: flush(); continue
                O = np.arange(-1, 4.1, .5); v = np.array([h(b[0] + nn[0] * o, b[1] + nn[1] * o, 'h12') for o in O])
                if np.isnan(v).mean() > .5: v = np.array([h(b[0] + nn[0] * o, b[1] + nn[1] * o, 'last') for o in O])
                hit = (v > .5) & (v < 3.2); i = next((i for i in range(len(O)) if hit[i]), None)
                if i is None: run.append((b, np.nan, np.nan, np.nan, nn))
                else:
                    j = i
                    while j + 1 < len(O) and hit[j + 1]: j += 1
                    if j + 1 < len(O) and v[j + 1] >= 3.2: run.append((b, np.nan, np.nan, np.nan, nn)); continue           # the foot of a tree
                    k = i + int(np.argmax(v[i:j + 1])); o = max(.15, float(O[k]))
                    if run and not np.isnan(run[-1][1]) and abs(run[-1][1] - o) > 1.6: flush()
                    run.append((b, o, float(v[k]), (j - i + 1) * .5, nn))
            flush()
    open(ROOT + '/data/survey/low.json.gz', 'wb').write(gzip.compress(json.dumps(out, separators=(',', ':')).encode(), 9, mtime=0))
    print('from the laser: walls', n[0], 'm, hedges', n[2], 'm, pieces', len(out), 'median height', np.median([o[1] for o in out]) if out else '-')
if __name__ == '__main__': main(sys.argv[1:])

"""ground_paths.py: near all twelve routes, no walking path of game/assets/people/paths.json.gz may run on the carriageway of the baked ground for more than 1 m (the crossings are not in that file),
nor come nearer than .25 m (people_paths_clear.py keeps .3) to what body, mirrors and nose of a bus sweep on any route. Closing list, and after every moved kerb. Exit 1 if there is any"""
import gzip, json, os, sys, numpy as np, shapely
from shapely.geometry import LineString
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from people_paths_clear import wet, load, xy, FILE, swept, LEN, WID
ROOM = .25; D = load('game/data/drives.json.gz'); L = {k: LineString(xy(v['line'])) for k, v in D.items()}; bad = []; parts = []
for v in D.values():                                                   # every pose of the bus: body, mirrors, nose
    _, Q, H = swept(v['line']); c, z = np.cos(H), np.sin(H); P = [(-LEN / 2, WID / 2), (LEN / 2 - .4, WID / 2), (LEN / 2 - .4, WID / 2 + .33), (LEN / 2 + .5, WID / 2 + .33)]; P = P + [(x, -y) for x, y in P[::-1]]
    parts += list(shapely.polygons(np.stack([np.stack([Q[:, 0] + c * x - z * y, Q[:, 1] + z * x + c * y], 1) for x, y in P], 1)))
T = shapely.STRtree(parts); NEAR = shapely.union_all([g.simplify(1) for g in L.values()]); shapely.prepare(NEAR)
def spot(p): d, k = min((L[k].distance(p), k) for k in L); return f'{k} {L[k].project(p):.0f}, {d:.1f} m from the line'
for i, r in enumerate(json.load(gzip.open(FILE))):
    a = next(v for v in r if isinstance(v, list)); l = LineString(np.array(a, float).reshape(-1, 2).cumsum(0) / 10)
    if not shapely.dwithin(NEAR, l, 25): continue
    s = np.arange(0, l.length, .25); w = [wet(*q) for q in shapely.get_coordinates(l.interpolate(s))] + [False]; run = 0
    for j, v in enumerate(w):
        if v: run += 1; continue
        if run > 4: bad.append(('road', i, run * .25, spot(l.interpolate(s[j - 1 - run // 2]))))
        run = 0
    h = T.query(l, 'dwithin', ROOM)
    if len(h):
        z = l.intersection(shapely.union_all([parts[k].buffer(ROOM, quad_segs=2) for k in h]))
        if z.length > .5: bad.append(('bus', i, round(z.length, 1), spot(z.centroid)))
for b in bad: print('on the road' if b[0] == 'road' else 'in the way of a bus', *b[1:3], 'm,', b[3])
print('walking paths:', len(bad), 'faults,', round(sum(b[2] for b in bad if b[0] == 'road')), 'm on the road,', round(sum(b[2] for b in bad if b[0] == 'bus')), 'm in the way of a bus'); sys.exit(bool(bad))

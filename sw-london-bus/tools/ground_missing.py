#!/usr/bin/env python3
"""Buildings for a stretch that data/buildings.json.gz does not cover at all: Barnes, at the east end of the 33.
The building source (canopy-geometry-demo, london/) publishes tiles only up to about x 6290 in that corner, and build_data.py steps over a tile that is not there.
usage: python3 tools/ground_missing.py OSM.pkl WORK     OSM.pkl = (rows, shapes in world metres) from the Layercake buildings file; WORK/x = unpacked laser tiles for TQ27nw
 (dtm, first and last return 2022, 0.5 m 2012; where the first return is not published the last return stands in). Same measuring as tools/buildings_lidar.py.
Writes tools/survey/lidar_barnes.json.gz: {"missing": [{cell, id, type, src, parts, name?, shop?}]}, the layout of lidar.json.gz.
(c) OpenStreetMap contributors, ODbL 1.0; heights (c) Environment Agency copyright and/or database right 2012, 2022, OGL v3."""
import sys, os, json, gzip, pickle, collections, re
import numpy as np, shapely, shapely.ops
from shapely.geometry import LineString
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import photo_aerial as A
rows, geo = pickle.load(open(sys.argv[1], 'rb')); work = sys.argv[2]
D = json.load(gzip.open(os.path.join(HERE, '../game/data/drives.json.gz'))); L = [LineString(np.array(D[k]['line'], float).reshape(-1, 2) / 10) for k in ('33-in', '33-out')]
line = shapely.union_all([shapely.ops.substring(L[0], 0, 2500), shapely.ops.substring(L[1], L[1].length - 2500, L[1].length)]); zone = line.buffer(130)
os.makedirs(work + '/cells', exist_ok=True)
if not os.path.exists(work + '/cells/done'):
    bng = A.to_bng(); g = A.Tifs(work, 'lidar_composite_dtm-2022-1'); src = {n: A.Tifs(work, p) for n, p in (('first', 'lidar_composite_first_return_dsm-2022-1'), ('last', 'lidar_composite_last_return_dsm-2022-1'), ('h12', 'lidar_tiles_dsm-2012-0.5'))}
    K = A.cell_keys(line, 180)
    for cx, cy in K:
        e, n = A.cell_grid(bng, cx, cy, A.HR); d = g.sample(e, n); s = []
        for k, t in src.items():
            h = t.sample(e, n) - d; v = np.where(np.isnan(h), 0, np.clip(np.round(h * 100) + 1000, 1, 65535)).astype('u2'); Image.fromarray(v).save(f'{work}/cells/{cx}_{cy}_{k}.png'); s.append(round(float((v > 0).mean()), 2))
        print(cx, cy, *s, flush=True)
    open(work + '/cells/done', 'w').close()
I = [i for i in range(len(rows)) if zone.intersects(geo[i])]; B = []
for i in I:
    r = rows[i]
    for q in getattr(geo[i], 'geoms', [geo[i]]): B.append({**{k: str(v) for k, v in r.items() if k not in ('type', 'id', 'timestamp', 'version')}, 'id': r['type'][0] + str(r['id']), 'type': r.get('building', 'yes'), 'ring': [[[int(round(v * 10)) for p in list(q.exterior.coords)[:-1] for v in p]]]})
jz = A.jz; A.jz = lambda n: {'survey/osm_r68.json.gz': {'buildings': B}, 'survey/roofs.json.gz': {'buildings': []}}.get(n) or jz(n); A.route = lambda: line
code = open(os.path.join(HERE, 'buildings_lidar.py')).read(); assert "'survey/lidar.json.gz'" in code
sys.argv = ['buildings_lidar.py', work]; G = {'__file__': os.path.join(HERE, 'buildings_lidar.py'), '__name__': 'missing'}
exec(compile(code.replace("'survey/lidar.json.gz'", "'survey/lidar_barnes.json.gz'"), 'buildings_lidar.py', 'exec'), G)
# no surveyed neighbour stands within reach here, so walls and roofs follow what the houses are: shops red brick or stock by the row, large villas stock or stucco, the council estate red brick with tiles
f = os.path.join(HERE, 'survey/lidar_barnes.json.gz'); d = json.load(gzip.open(f)); F, CV = jz('buildings.json.gz')['finish'], jz('buildings.json.gz')['cover']; by = {b['id']: b for b in B}
P = [shapely.Polygon(np.array(b['parts'][0][9], float).reshape(-1, 2) / 10) for b in d['missing']]; T = shapely.STRtree(P); row = list(range(len(P)))
def find(i):
    while row[i] != i: i = row[i]
    return i
for i, q in enumerate(P):
    for j in T.query(q, 'dwithin', .4):
        if j != i: row[find(i)] = find(j)
for i, b in enumerate(d['missing']):
    o = by[b['id']]; p = b['parts'][0]; h = int(abs(P[find(i)].centroid.x) * 7 + abs(P[find(i)].centroid.y) * 3); a = P[i].area; c = P[i].centroid
    if o.get('name'): b['name'] = o['name']
    if b['type'] == 'retail': b['shop'] = 1
    if a < 30 or b['type'] in ('garage', 'garages'): continue
    if b['type'] == 'retail': m, k = ('facade:red_brick:0', 'facade:london_stock:1')[h % 2], 'roof:slate:0'
    elif a > 110 and b['type'] == 'house': m, k = ('facade:london_stock:1', 'facade:stucco:1', 'facade:london_stock:0')[h % 3], 'roof:slate:0'
    elif b['type'] == 'apartments': m, k = 'facade:red_brick:0', 'roof:clay:0'
    elif c.y > 5560: m, k = ('facade:red_brick:1', 'facade:red_brick:0')[h % 2], 'roof:clay:0'
    else: m, k = ('facade:london_stock:1', 'facade:red_brick:1', 'facade:red_brick:0')[h % 3], 'roof:slate:0'
    p[5] = F.index(m)
    if A.jz('buildings.json.gz')['roof'][p[2]] != 'flat': p[6] = CV.index(k)
with open(f, 'wb') as fo, gzip.GzipFile('', 'wb', 9, fo, mtime=0) as g: g.write(json.dumps({'missing': d['missing']}, separators=(',', ':')).encode())
print(len(d['missing']), collections.Counter(b['src'] for b in d['missing']), collections.Counter(b['type'] for b in d['missing']).most_common(8))

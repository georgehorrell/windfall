#!/usr/bin/env python3
"""Buildings that OpenStreetMap has and data/buildings.json.gz lacks, measured from the laser heights, and a slope test for every surveyed roof.
usage: python3 tools/buildings_lidar.py WORK      WORK is the folder tools/photo_aerial.py filled (cells/, shift.json); same packages as that script
Reads data/survey/osm_r68.json.gz and roofs.json.gz. Writes tools/survey/lidar.json.gz, which tools/buildings_data.py reads:
 missing  [{"cell", "id", "type", "src": how the height was found, "parts": [...]}], parts laid out as in data/buildings.json.gz
 slopes   {"cell:index": share of the roof that slopes by more than 12 degrees}; a roof the survey calls flat is only believed when this is small"""
import sys, os, json, gzip, math, collections, re
import numpy as np
from scipy import ndimage as ndi
from shapely.geometry import Polygon, Point
from shapely.ops import unary_union
from shapely.strtree import STRtree
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import photo_aerial as A
work = sys.argv[1]; line = A.route(); C = A.Cells(work); lean = A.leans(work); D = A.jz('buildings.json.gz'); names = D
F, CV, RO = D['finish'], D['cover'], D['roof']
print('footprints'); polys = []; info = []
for k, bs in D['cells'].items():
    for i, parts in enumerate(bs):
        for p in parts:
            if len(p[9]) < 6: continue
            q = Polygon(A.rings_of(p[9:])[0]).buffer(0)
            if q.is_empty: continue
            polys.append(q); info.append((k, i, p))
T = STRtree(polys); roads = [Polygon(r[0], r[1:]).buffer(0) for g, r in ((p[0], A.rings_of(p[2:])) for p in A.jz('surface.json.gz')['polys']) if g == 0]; RT = STRtree(roads)
def slopes(q):
    b = q.bounds; h, X, Y = C.crop(b[0] - 2, b[1] - 2, b[2] + 2, b[3] + 2, 'first'); m = A.draw([q], X, Y, A.HR, h.shape); e = ndi.binary_erosion(m, iterations=2)
    e = e if e.sum() > 24 else ndi.binary_erosion(m)
    if e.sum() < 12 or np.isfinite(h[e]).mean() < .8: return None
    s = ndi.median_filter(np.nan_to_num(h), 3); gx, gy = np.gradient(ndi.uniform_filter(s, 3), A.HR); g = np.hypot(gx, gy)[e]
    return round(float(((g > .21) & (g < 2)).mean()), 2)
S = {}; R = A.jz('survey/roofs.json.gz')['buildings']; by = collections.defaultdict(list)
for q, (k, i, p) in zip(polys, info): by[k, i].append(q)
for r in R:
    if (r['cell'], r['i']) in by: S['%s:%d' % (r['cell'], r['i'])] = slopes(unary_union(by[r['cell'], r['i']]))
print('slopes', len(S))
# ---- missing footprints
SKIP = {'houseboat', 'static_caravan', 'roof', 'carport', 'tent', 'greenhouse', 'ruins', 'construction'}
new = []; cnt = collections.Counter()
for b in A.jz('survey/osm_r68.json.gz')['buildings']:
    r = b['ring'][0]; r = r[0] if isinstance(r[0], list) else r
    if len(r) < 6: continue
    q = Polygon(np.array(r, float).reshape(-1, 2) / 10).buffer(0); q = max(q.geoms, key=lambda g: g.area) if hasattr(q, 'geoms') else q
    if q.area < 9: cnt['tiny'] += 1; continue
    near = [polys[j] for j in T.query(q)]; f = unary_union([q.intersection(p) for p in near]).area / q.area if near else 0
    if f > .4: continue
    if b['type'] in SKIP: cnt[b['type']] += 1; continue
    c = q.centroid
    if c.x > 440 and c.x < 900 and -300 < c.y < 120: cnt['riverside team'] += 1; continue
    if f > .01:
        q = q.difference(unary_union(near).buffer(.05)); q = max(q.geoms, key=lambda g: g.area) if hasattr(q, 'geoms') else q
        if q.is_empty or q.area < 12: cnt['covered'] += 1; continue
    road = unary_union([roads[j].intersection(q) for j in RT.query(q)]).area / q.area
    if road > .5: cnt['on a road'] += 1; continue
    if road > .02:
        q = q.difference(unary_union([roads[j] for j in RT.query(q)]).buffer(.4)); q = max(q.geoms, key=lambda g: g.area) if hasattr(q, 'geoms') else q
        if q.is_empty or q.area < 12: continue
    q = q.simplify(.1); new.append((b, Polygon(q.exterior)))
print('missing', len(new), dict(cnt))
nt = STRtree([q for b, q in new]); par = list(range(len(new)))          # rows of joined houses
def find(i):
    while par[i] != i: i = par[i]
    return i
for i, (b, q) in enumerate(new):
    for j in nt.query(q.buffer(.3)):
        if j != i and q.buffer(.25).intersection(new[j][1].buffer(.25)).area > 1: par[find(i)] = find(j)
rows = collections.defaultdict(list); us = polys; local = A.Local(C, STRtree(us + [q for b, q in new]), us + [q for b, q in new])
for i in range(len(new)): rows[find(i)].append(i)
def longaxis(q): e = np.diff(np.array(q.minimum_rotated_rectangle.exterior.coords)[:3], axis=0); e = e[np.hypot(*e.T).argmax()]; return math.atan2(e[1], e[0]) % math.pi
def tag(b, k):
    m = re.match(r'[\d.]+', str(b.get(k) or '')); return float(m.group(0)) if m else None
GAR = {'garage', 'garages', 'shed'}; HOUSE = {'house', 'semidetached_house', 'detached', 'terrace', 'residential', 'maisonette', 'yes'}
out = []; stat = collections.Counter()
for row in rows.values():
    rec = []
    for i in row:
        b, q = new[i]; c = q.centroid; a = longaxis(q); mv = local.at(c.x, c.y); ring = [int(round(v * 10)) for p in list(q.exterior.coords)[:-1] for v in p]
        fake = [0, 60, 0, 0, a, 0, 0, 30, 1, ring]
        try: s = A.survey_roof(('%d_%d' % (c.x // 250, c.y // 250), 0, [fake], q), C, lean(int(c.x // 250), int(c.y // 250)), names, mv)
        except Exception as e: s = dict(conf=0, note=repr(e))
        rec.append([b, q, a, s, slopes(q)])
    al = []                                                              # shared walls run across the row
    for b, q, a, s, sl in rec:
        for b2, q2, *_ in rec:
            if q2 is q: continue
            w = q.buffer(.25).intersection(q2.buffer(.25))
            if w.area > 1: al.append((longaxis(w) + math.pi / 2) % math.pi)
    mean = lambda v: (math.atan2(sum(math.sin(2 * x) for x in v), sum(math.cos(2 * x) for x in v)) / 2) % math.pi
    good = [s for *_, s, sl in rec if s.get('conf', 0) >= .45 and 'eaves' in s]
    ev = np.median([s['eaves'] for s in good]) if good else None
    near = sorted((q.distance(rec[0][1]), j) for j in T.query(rec[0][1].buffer(70)) for q in [polys[j]] if q.area > 35 and info[j][2][0] == 0)[:7]
    nf = collections.Counter(); nc = collections.Counter(); st = []
    for d, j in near:
        p = info[j][2]; nf[p[5]] += 1 / (8 + d); nc[p[6]] += (CV[p[6]].split(':')[1] != 'flat') / (8 + d); st.append(p[7])
    fin = nf.most_common(1)[0][0] if nf else F.index('facade:london_stock:1'); cov = nc.most_common(1)[0][0] if nc and nc.most_common(1)[0][1] > 0 else CV.index('roof:slate:0')
    for b, q, a, s, sl in rec:
        t = b['type']; gar = t in GAR or q.area < 24; lv = tag(b, 'building:levels'); shape = b.get('roof:shape'); ok = s.get('conf', 0) >= .45 and 'ridge' in s; med = s.get('height')
        if s.get('note', '').startswith('nothing standing') and not b.get('building:levels'): stat['nothing there'] += 1; continue
        form = s.get('form') if ok else None
        if form == 'flat' and (sl or 0) > .42: form = None
        if form in (None, 'unclear', 'half_hip_or_cross', 'multi_gable', 'valley', 'part_flat'): form = {'gabled': 'gabled', 'hipped': 'hipped', 'flat': 'flat', 'pyramidal': 'hipped', 'half-hipped': 'hipped', 'quadruple_saltbox': 'hipped', 'side_hipped': 'hipped', 'skillion': 'skillion'}.get(shape) or ('flat' if gar or q.area > 330 or (sl is not None and sl < .2) else 'hipped' if t in ('semidetached_house', 'detached') else 'gabled')
        if form == 'skillion': form = 'flat'
        if ok:
            top, e = s['ridge'], s['eaves']; stat['laser'] += 1; how = 'laser'
            if ev is not None and abs(e - ev) < .8: e = float(ev)
        elif good and lv is None and not gar: e = float(ev); top = float(np.median([x['ridge'] for x in good])); stat['row'] += 1; how = 'row'
        else:
            n = lv or (1 if gar or q.area < 40 else 2); e = n * 2.75 + (0 if gar else .1); top = e + 3; how = 'tags' if lv else 'guess'; stat[how] += 1
            if gar: e = 2.4
        run = q.minimum_rotated_rectangle; E = np.diff(np.array(run.exterior.coords)[:3], axis=0); wd = min(np.hypot(*E.T))
        ang = s['ridge_dir'] if ok and s.get('form') == 'gabled' and 'ridge_dir' in s else mean(al) if al else a + (math.pi / 2 if b.get('roof:orientation') == 'across' else 0)
        if al and abs(math.sin(2 * (ang - mean(al)))) < .5 and abs(math.cos(ang - mean(al))) > .9: ang = mean(al)          # square to the shared walls
        e = max(e, 2.1); rise = 0
        if form == 'flat': top = max(top if ok else e, 2.2); e = top
        else:
            c_ = (-math.sin(ang), math.cos(ang)); v = [x * c_[0] + y * c_[1] for x, y in q.exterior.coords]; half = (max(v) - min(v) if form == 'gabled' else wd) / 2
            rise = top - e if ok else half * math.tan(math.radians(33)); rise = min(max(rise, half * math.tan(math.radians(18)), .8), half * math.tan(math.radians(52)), 6.5); top = e + rise
            if top > 32: continue
        f = fin
        if gar: f = F.index('plain:red_brick')
        elif t == 'commercial' or t == 'warehouse' or t == 'sports_hall': f = F.index('plain:modern_clad') if q.area > 200 else fin
        elif t in ('apartments', 'dormitory', 'office', 'school', 'university', 'college') and F[fin].split(':')[1] == 'stucco' and q.area > 150: f = F.index('facade:red_brick:0')
        storey = (e / max(1, round(e / 2.9))) if e > 4 else e
        ring = [int(round(v * 10)) for p in list(q.exterior.coords)[:-1] for v in p]; ce = q.centroid
        out.append(dict(cell='%d_%d' % (ce.x // 250, ce.y // 250), id=b['id'], type=t, src=how, parts=[[0, int(round(top * 10)), RO.index(form), int(round(rise * 10)), round(ang % (2 * math.pi), 2), f, CV.index('roof:flat:1') if form == 'flat' else cov, int(round(storey * 10)), 1.0, ring]])); stat[form] += 1
with open(os.path.join(HERE, 'survey/lidar.json.gz'), 'wb') as fo, gzip.GzipFile('', 'wb', 9, fo, mtime=0) as g: g.write(json.dumps(dict(missing=out, slopes=S), separators=(',', ':')).encode())
print(len(out), dict(stat)); h = np.array([o['parts'][0][1] for o in out]) / 10; print('height percentiles', np.percentile(h, [2, 10, 25, 50, 75, 90, 98, 100]))

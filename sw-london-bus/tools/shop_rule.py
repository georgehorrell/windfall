"""Which buildings have a shopfront, and on which wall. Used by tools/buildings_data.py.
Order: a photo (an override with "shopfront") > a point on the map (tools/survey/shop_points.json.gz) > the gap in a row between two shops > the old rule by street and kerb, which only fills in beside known shops.
Point to building: by the address (street and number), then the building it lies in, then the nearest front within 5 m on the same street."""
import json, gzip, re, collections
from shapely.geometry import Point, LineString
from shapely.strtree import STRtree
GAPS = ((1, 1),); OLD = (2, 1)                                 # doors to the next shop on either side: where nothing but the row speaks for a shop; where the old rule does too (both sides, one side)
SIDE = 40                                                    # m from the bus line: how far up a side street a new shopfront is made
FAR = 18                                                      # m from the kerb: a shop with a forecourt or a car park
norm = lambda s: re.sub(r'\W', '', s.lower()).replace('saint', 'st')
same = lambda a, b: norm(a) == norm(b) or min(len(norm(a)), len(norm(b))) > 7 and (norm(a).startswith(norm(b)) or norm(b).startswith(norm(a)))     # 'High Street' is 'High Street Hampton Hill'
def walls(o, street='', far=FAR):                              # walls that can carry a shopfront, those on the street of the address first
    f = [e for e in o.E if e.code >= 3 and e.l > 2.2 and e.kerb < far]; g = [e for e in f if street and same(e.street, street)]
    return g or f
def on(o, street): return any(e.code >= 3 and e.l > 2.2 and e.kerb < FAR and same(e.street, street) for e in o.E)
best = lambda f: max(f, key=lambda e: min(e.l, 14) - e.kerb * .3 + (2 if e.code == 4 else 0) - (3 if e.yard else 0))
def spot(o): return getattr(o, 'q0', None) or o.q      # where the map has the house: a front set back or forward keeps its shops
def fits(o): return not o.upper and not getattr(o, 'rear', False) and o.top > 2.6 and o.q.area > 18
def decide(bodies, file, line, photo, old):
    """photo: {body: True or False}; old(o): the wall the old rule makes a shopfront, or None; line: the bus routes.  -> {body: (wall, how, [trades])}, {body: why not}, [points without a building]"""
    B = [o for o in bodies if fits(o)]; T = STRtree([spot(o) for o in B]); P = json.load(gzip.open(file))['points']; hit = collections.defaultdict(list); lost = []; by = collections.Counter()
    def inside(x, y, r):                                       # the building at a place; where parts are stacked or stepped, the one with a front
        c = [(spot(B[i]).distance(Point(x, y)), not walls(B[i]), B[i].q.area, i) for i in T.query(Point(x, y).buffer(r))]; c = [k for k in c if k[0] < r]; return B[min(c)[3]] if c else None
    for x, y, trade, sure, street, ax, ay, i in P:
        x, y = x / 10, y / 10; p = Point(x, y)
        if line.distance(p) > 75: continue
        o = how = None
        if ax or ay:
            o = inside(ax / 10, ay / 10, 1.5); how = 'address'
            if o is not None and spot(o).distance(p) > 25: o = None
        if o is None: o = inside(x, y, .05); how = 'inside'
        if o is not None and not (on(o, street) if street else walls(o)):      # a rear part, or its back is on another street: the front part of the same house, or the house touching it that stands on the street of the address
            n = [B[j] for j in T.query(spot(o).buffer(.4)) if B[j] is not o and (B[j].bid == o.bid or spot(B[j]).distance(p) < 6) and spot(B[j]).distance(spot(o)) < .4 and (on(B[j], street) if street else B[j].bid == o.bid and walls(B[j]))]
            if n: o = min(n, key=lambda k: (spot(k).distance(p), -best(walls(k, street)).l))
        if o is None:
            c = []
            for j in T.query(p.buffer(5)):
                for e in walls(B[j], street):
                    if street and not same(e.street, street): continue
                    d = round(spot(B[j]).distance(p) if getattr(B[j], 'q0', None) else seg(x, y, e.a, e.b), 3)
                    if d < 5: c.append((d, j))
            if c: o = B[min(c)[1]]; how = 'nearest'
        if o is None: lost.append((x, y, trade, sure, i, 'no building')); continue
        if walls(o, street):                                   # a low shop built in front of the house: the shopfront is on that one
            e = best(walls(o, street)); r = LineString([(e.m[0] + e.n[0] * v, e.m[1] + e.n[1] * v) for v in (.3, max(e.kerb - 2, .4))])
            n = [B[j] for j in T.query(r) if B[j] is not o and spot(B[j]).intersection(r).length > 1.5 and walls(B[j], street)]
            if n: o = min(n, key=lambda k: best(walls(k, street)).kerb); how = 'inside'
        if not walls(o, street): lost.append((x, y, trade, sure, i, 'no street wall within %d m' % FAR)); continue
        by[how] += 1; hit[id(o)].append((sure, trade, street, how, o))
    shop = {}; no = {}
    for k, v in hit.items():
        o = v[0][4]
        if photo.get(id(o)) is False: no[id(o)] = 'photo: house'; continue
        s = [w for w in v if w[0] == 2]
        if s: st = next((w[2] for w in s if w[2]), ''); shop[id(o)] = (best(walls(o, st)), 'map ' + s[0][3], [w[1] for w in s])
    for o in B:
        if photo.get(id(o)) and id(o) not in shop:
            f = walls(o)
            if f: shop[id(o)] = (best(f), 'photo', [])
    # rows: the next building on either side of a front, touching it and on the same street
    def side(o, e):
        u = ((e.b[0] - e.a[0]) / e.l, (e.b[1] - e.a[1]) / e.l); r = {}
        for j in T.query(o.q.buffer(.6)):
            w = B[j]
            if w is o or w.q.distance(o.q) > .5: continue
            f = [k for k in walls(w) if norm(k.street) == norm(e.street) and k.n[0] * e.n[0] + k.n[1] * e.n[1] > .8 and abs((k.m[0] - e.m[0]) * e.n[0] + (k.m[1] - e.m[1]) * e.n[1]) < 3.5]
            if not f: continue
            f = best(f); t = (f.m[0] - e.m[0]) * u[0] + (f.m[1] - e.m[1]) * u[1]
            if abs(t) < 1.5: continue
            s = t > 0
            if s not in r or abs(t) < r[s][0]: r[s] = (abs(t), w, f)
        return r
    def reach(o, e, s, n):                                     # is there a shop within n doors on that side?
        d = e
        for _ in range(n):
            r = side(o, d).get(s)
            if r is None: return False
            o, d = r[1], r[2]
            if id(o) in sure: return True
        return False
    sure = set(shop)
    for v in hit.values():                                     # offices and surgeries: a front room in a house, or a shop unit in a row
        o = v[0][4]
        if id(o) in shop or photo.get(id(o)) is False: continue
        e = best(walls(o, v[0][2]))
        if reach(o, e, True, 1) or reach(o, e, False, 1) or old(o) is not None: shop[id(o)] = (e, 'map office in a row', [w[1] for w in v])
        else: no[id(o)] = 'office on its own'
    mapped = {k for k, v in shop.items() if v[1] in ('map address', 'map inside', 'map nearest')}; known = set(shop); like = lambda o, e, w, f: abs(o.eaves - w.eaves) < 1.2 and .5 < e.l / f.l < 2 and abs((f.m[0] - e.m[0]) * e.n[0] + (f.m[1] - e.m[1]) * e.n[1]) < 1.5
    def parade(o, e, s, n):                                    # a shop on the map within n doors on that side, every door on the way in the same parade: eaves, width and front line alike
        for _ in range(n):
            r = side(o, e).get(s)
            if r is None or not like(o, e, r[1], r[2]): return False
            o, e = r[1], r[2]
            if id(o) in mapped: return True
        return False
    for o in B:
        if id(o) in shop or photo.get(id(o)) is False: continue
        f = [e for e in walls(o, far=13) if not e.yard and 3 <= e.l < 12]; e = best(f) if f else None
        if e is not None and any(parade(o, e, True, i) and parade(o, e, False, j) for i, j in GAPS): shop[id(o)] = (e, 'inferred: between shops', []); continue
        e = old(o)
        if e is None: continue
        if reach(o, e, False, OLD[0]) and reach(o, e, True, OLD[0]) or OLD[1] and (reach(o, e, False, OLD[1]) or reach(o, e, True, OLD[1])): shop[id(o)] = (e, 'old rule beside a shop', [])
        else: no[id(o)] = 'old rule, but no shop near it on the map'
    for k in [k for k, v in shop.items() if v[0].code == 3 and line.distance(Point(v[0].m)) > SIDE and not photo.get(k)]:      # round the corner and out of sight of the bus: the old rule's shops stay, new ones are not worth their triangles
        o = next(o for o in B if id(o) == k)
        if old(o) is None: del shop[k]; no[k] = 'side street, not seen from the bus'
    return shop, no, lost, by
def seg(x, y, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]; t = min(max(((x - a[0]) * dx + (y - a[1]) * dy) / max(dx * dx + dy * dy, 1e-9), 0), 1); return ((a[0] + dx * t - x) ** 2 + (a[1] + dy * t - y) ** 2) ** .5

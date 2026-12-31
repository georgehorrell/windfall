"""Driveway cars, and slots at the kerb, that stand on the footway: python3 tools/cars_drives.py   writes game/assets/cars/drives.json, after net and ground. The net puts them in front of the house without knowing how wide the footway is.
[x, y, m]: slot at x, y (tenths of a metre, as in the net tiles) goes m tenths along its own heading, or, m = 99, stays empty. Slots that are right are not listed."""
import sys, os, json, gzip, glob, math, collections, struct, shapely
from shapely.geometry import Point
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from net_common import World, ROOT
W = World(); W.buildings(); RAS = {}; LEN, WID = 4.6, 1.85
def cell(cx, cy):
    if (cx, cy) not in RAS:
        f = os.path.join(ROOT, f'game/data/ground/{cx}_{cy}.bin.gz'); RAS[cx, cy] = None
        if os.path.exists(f): b = gzip.open(f).read(); wb = struct.unpack_from('<11I', b)[9]; RAS[cx, cy] = b[len(b) - wb - 250000:len(b) - wb]
    return RAS[cx, cy]
def raw(x, y):
    cx, cy = math.floor(x / 250), math.floor(y / 250); r = cell(cx, cy); return -1 if r is None else r[int((y - cy * 250) * 2) * 500 + int((x - cx * 250) * 2)]
box = lambda x, y, h, l, w: shapely.Polygon([(x + math.cos(h) * a - math.sin(h) * b, y + math.sin(h) * a + math.cos(h) * b) for a, b in ((l/2, w/2), (-l/2, w/2), (-l/2, -w/2), (l/2, -w/2))])
slots, kerb = [], []
for f in sorted(glob.glob(os.path.join(ROOT, 'game/data/net/t_*.json.gz'))):
    for _, _, L in json.loads(gzip.open(f).read())['park']: slots += [p for p in L if p[3] == 2]; kerb += [p for p in L if p[3] != 2]
trunks = []
for f in glob.glob(os.path.join(ROOT, 'game/data/nature/*_*.json.gz')):
    try: cx, cy = map(int, os.path.basename(f)[:-8].split('_'))
    except ValueError: continue
    trunks += [Point(cx * 250 + t[0] / 10, cy * 250 + t[1] / 10) for t in json.loads(gzip.open(f).read()).get('t', [])]
TT = shapely.STRtree(trunks); ST = shapely.STRtree([box(p[0] / 10, p[1] / 10, p[2], LEN, 1.8) for p in slots])
FOOT, ROAD = (2, 3, 4), (0, 1)
# at least this far in (tenths): the front walls here stand back from the kerb by more than the ground data shows (tools/furniture walls, 12-31)
NEED = {(35480, 37994): 27, (35634, 38038): 28, (33497, 37223): 34, (-7704, -2260): 24, (-8403, -1439): 13, (-9276, -504): 16}
def on(x, y, h, m, kinds):
    """metres of the car's length that lie on these kinds of ground, on its worst side"""
    c, s = math.cos(h), math.sin(h); n = 0
    for b in (-.7, 0, .7): n = max(n, sum(raw(x + c * (a + m) - s * b, y + s * (a + m) + c * b) in kinds for a in [i * .25 - LEN / 2 for i in range(int(LEN / .25) + 1)]) * .25)
    return n
SHOP = []                                                              # in front of shops, pubs, garages and works nobody has a drive
B = W.btree.geometries; Z = json.load(gzip.open(os.path.join(ROOT, 'tools/survey/ground_shops.json.gz'))); no = {int(i) for q in Z['houses'] for i in W.btree.query(Point(q), 'intersects')}
for x, y, _ in json.load(gzip.open(os.path.join(ROOT, 'data/ground_fronts.json.gz'))): SHOP += [B[i].buffer(7) for i in W.btree.query(Point(x / 10, y / 10), 'intersects') if int(i) not in no]
for x0, y0, x1, y1, nx, ny, k in Z['shops']: SHOP.append(shapely.Polygon([(x0, y0), (x1, y1), (x1 + nx * (k + 2), y1 + ny * (k + 2)), (x0 + nx * (k + 2), y0 + ny * (k + 2))]).buffer(1))
SH = shapely.STRtree(SHOP)
def fits(x, y, h, m, back):
    """2: off the footway and off the road. 1: on paving that reaches the house, which is no shop, with 3 m of it left between the car and the road"""
    if on(x, y, h, m, ROAD) > 0: return 0
    if on(x, y, h, m, FOOT) <= .5: return 2
    c, s = math.cos(h), math.sin(h); e = m - back * LEN / 2
    if len(SH.query(box(x + c * m, y + s * m, h, LEN, WID), 'intersects')): return 0
    return int(all(raw(x + c * (e - back * d / 4) - s * b, y + s * (e - back * d / 4) + c * b) not in ROAD for d in range(13) for b in (-.8, 0, .8)))
out = []; N = collections.Counter(); placed = {}; WHY = collections.Counter()
for i, p in enumerate(slots):
    x, y, h = p[0] / 10, p[1] / 10, p[2]; c, s = math.cos(h), math.sin(h)
    if cell(math.floor(x / 250), math.floor(y / 250)) is None: N['no ground data'] += 1; continue
    far = lambda q: next((d / 4 for d in range(0, 80) if raw(x + c * d / 4 * q, y + s * d / 4 * q) in ROAD), 99); back = -1 if far(1) < far(-1) else 1      # away from the road
    if fits(x, y, h, 0, back) == 2: N['right'] += 1; continue
    got = None; why = ''
    for t in range(NEED.get((p[0], p[1]), 0), 51):                                    # into the garden; where the paving reaches the house, as near to it as it goes
        m = back * t / 10; g = box(x + c * m, y + s * m, h, LEN + .2, WID)
        why = 'house' if len(W.btree.query(g, 'intersects')) else 'tree' if len(TT.query(g, 'intersects')) else 'car' if any(j != i for j in ST.query(g, 'intersects')) or any(g.intersects(q) for q in placed.values()) else ''
        if why == 'house': break
        q = 0 if why else fits(x, y, h, m, back)
        if q: got = m; placed[i] = g
        if q == 2: break
    if got is None: WHY[why] += 1
    N[('in the garden' if q == 2 and why == '' else 'on paving by the house') if got is not None else 'left out'] += 1; out.append([p[0], p[1], round(got * 10) if got is not None else 99])
for p in kerb:                                                         # two wheels or more on the pavement, half a metre in: nobody parks there
    x, y, h = p[0] / 10, p[1] / 10, p[2]; c, s = math.cos(h), math.sin(h)
    if sum(raw(x + c * a - s * b, y + s * a + c * b) > 1 for a in (1.3, -1.3) for b in (.4, -.4)) >= 1: N['kerb or bay slot left out'] += 1; out.append([p[0], p[1], 99])
print(len(slots), dict(N), 'left out for', dict(WHY)); json.dump(out, open(os.path.join(ROOT, 'game/assets/cars/drives.json'), 'w'), separators=(',', ':'))

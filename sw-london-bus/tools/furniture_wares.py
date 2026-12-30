"""What shops put on the pavement: A-boards, cafe tables, crate racks and planters. python3 tools/furniture_wares.py   (after furniture_works.py)
Reads data/shops.json (node tools/furniture_shops.mjs > data/shops.json) and adds to game/assets/furniture/works.json.gz: [kind, x, y, h, look, 0], h = away from the shop.
Always leaves 1.7 m of pavement free to the kerb and to other furniture, and nothing stands within 9 m of a bus stop."""
import sys, os, json, gzip, math, glob, collections, numpy as np, shapely
from shapely.geometry import Point
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from net_common import load, ROOT
from ground_bake import hsh
from nature_place import Place
S = Place(); F = ROOT + '/game/assets/furniture/works.json.gz'; W = json.load(gzip.open(F)); NEW = ('lampplate', 'aboard', 'table', 'rack', 'planter', 'parasol', 'hanger'); cnt = collections.Counter(); R = S.routes; shapely.prepare(R)
W = {k: [r for r in L if r[0] not in NEW] for k, L in W.items()}
near = collections.defaultdict(list)
def mark(x, y, r): near[int(x // 10), int(y // 10)].append((x, y, r))
for f in glob.glob(ROOT + '/game/data/net/t_*.json.gz'):
    for *_, L in json.load(gzip.open(f))['furn']:
        for r in L: mark(r[1], r[2], 1.3 if r[0] in ('lamp', 'sign', 'speed', 'parksign', 'nameplate', 'bollard') else 2.2)
for p in load('game/data/net/index.json.gz')['poles']: mark(p[3], p[4], 9)
free = lambda x, y, own: all((x - a) ** 2 + (y - b) ** 2 > max(r, own) ** 2 for i in (-1, 0, 1) for j in (-1, 0, 1) for a, b, r in near[int(x // 10) + i, int(y // 10) + j])
BAKE, HAIR, ESTATE, GIFT, PUB, CHARITY, TAKE, CAFE, GROCER, FLORIST, BIKE, HEALTH, PHONE, BOOKS, HARD, OFFICE = range(16)
BOARD = {CAFE: .7, PUB: .65, BAKE: .6, TAKE: .45, FLORIST: .5, GIFT: .35, HAIR: .4, BOOKS: .4, GROCER: .3, HARD: .3, CHARITY: .25, BIKE: .4, PHONE: .25, ESTATE: .15, HEALTH: .1}
TABLE = {CAFE: .75, PUB: .7, BAKE: .35, TAKE: .15}; RACK = {GROCER: .85, FLORIST: .9, HARD: .5}; PLANT = {PUB: .6, CAFE: .3, HAIR: .25, GIFT: .2, FLORIST: .4, ESTATE: .15}
LOOK = {CAFE: 0, BAKE: 1, TAKE: 2, PUB: 3, FLORIST: 4}
for x, y, h, w, door, kind, idx, closed, code in json.load(open(ROOT + '/data/shops.json'))['s']:
    c = np.array([x, y]); f = np.array([math.cos(h), math.sin(h)]); l = np.array([-f[1], f[0]])                    # l: along the front, to the left looking out
    if closed or R.distance(Point(*c)) > 45: continue
    cnt['shops'] += 1; g = lambda n: hsh(x * 10, y * 10, 300 + n)
    def put(name, out, along, half, own, look=0, turn=0.):
        """out from the wall, along the front; half its length along the front"""
        if abs(along) + half > w / 2 + (.2 if name == 'aboard' else -.1): return False
        for a in (along - half, along + half):
            p = c + f * out + l * a; q = S.road(*p, 8)
            if (q[0] if q else 9) < 1.9 or S.foot(*p) > 4 or S.bdist(*p, 2) < .12: return False
        p = c + f * out + l * along
        if not free(*p, own): return False
        k = f'{math.floor(p[0] / 250)}_{math.floor(p[1] / 250)}'; W.setdefault(k, []).append([name, round(p[0], 2), round(p[1], 2), round(math.remainder(h + turn, 2 * math.pi), 2), look, 0]); mark(*p, .3); cnt[name] += 1; return True
    side = 1 if door <= 0 else -1                                                                                      # the longer stretch of glass
    if g(1) < TABLE.get(kind, 0):
        for k in range(3): put('table', .55, door + side * (1.45 + 1.62 * k), .75, .5, 0 if kind != PUB else 1, (g(5 + k) - .5) * .16)
    elif g(2) < RACK.get(kind, 0):
        for k in range(1 + (g(3) < .5)): put('rack', .38, door + side * (1.45 + 1.5 * k), .7, .4, 1 if kind == FLORIST else 2 if kind == HARD else 0)
    if g(4) < PLANT.get(kind, 0): [put('planter', .26, door + s * .82, .18, .3) for s in (1, -1)]
    if g(6) < BOARD.get(kind, 0): put('aboard', 1.15 + g(7) * .35, door - side * (.35 + g(8) * .9), .3, .7, LOOK.get(kind, 5), math.pi / 2 + (g(9) - .5) * .5)
# ---- tables under parasols before the public house in Cross Deep (Commons 110244223)
for x, y, h, sun in ((-160.6, 1266.4, .3, 1), (-157.2, 1265.6, -.2, 1), (-161.7, 1262.4, .1, 1), (-158.3, 1261.6, .4, 0), (-166.2, 1270.9, 1.2, 1), (-170.2, 1274., 1.3, 1), (-174., 1276.2, 1.1, 1)):
    if S.bdist(x, y) < 1.: continue
    for k, dx in [('table', .75 if sun else 0)] + [('parasol', 0)] * sun: W.setdefault(f'{math.floor(x / 250)}_{math.floor(y / 250)}', []).append([k, round(x + dx, 2), y, h, 0, 0]); cnt[k] += 1
# ---- a parking plate on about one lamp in four beside shops, facing the road
T = shapely.STRtree([Point(r[0], r[1]) for r in json.load(open(ROOT + '/data/shops.json'))['s']])
for f in sorted(glob.glob(ROOT + '/game/data/net/t_*.json.gz')):
    for *_, L in json.load(gzip.open(f))['furn']:
        for r in L:
            p = Point(r[1], r[2])
            if r[0] != 'lamp' or len(r) > 4 and r[4].get('style') == 'wall' or R.distance(p) > 45 or hsh(r[1] * 10, r[2] * 10, 330) > .26 or not len(T.query(p, 'dwithin', 9)): continue
            W.setdefault(f'{math.floor(r[1] / 250)}_{math.floor(r[2] / 250)}', []).append(['lampplate', r[1], r[2], r[3], 0, 0]); cnt['lampplate'] += 1
# ---- flower baskets on the walls of public houses, listed by whoever makes the walls: data/baskets.json = [[x, y, height of the rim above the ground, heading away from the wall in radians], ...]
if os.path.exists(ROOT + '/game/data/baskets.json'):
    for x, y, z, h in json.load(open(ROOT + '/game/data/baskets.json')): W.setdefault(f'{math.floor(x / 250)}_{math.floor(y / 250)}', []).append(['hanger', round(x, 2), round(y, 2), round(h, 3), round(z, 2), 0]); cnt['hanger'] += 1
b = gzip.compress(json.dumps({k: L for k, L in W.items() if L}, separators=(',', ':')).encode(), 9, mtime=0); open(F, 'wb').write(b); print(dict(cnt), len(b), 'bytes')

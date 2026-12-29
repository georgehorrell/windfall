"""Last step of the net bake: python3 tools/net_survey.py      (after net_bake.py; a second run changes nothing)
Writes what photos and the map show over the guessed street furniture in game/data/net: real lamps, stands, benches and boxes in the
surveyed streets, no guessed ones of those kinds beside them, no wheelie bins in front of shops, and no shelter where the survey saw none.
Laid items carry sv: 1. Lanes, signals, stops and parking are not touched."""
import sys, os, json, gzip, math, glob, collections, shapely, shapely.ops
from shapely.geometry import Point
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from net_common import load, save, ROOT
from net_drives import swept
from nature_place import Place
from nature_survey import Survey
P = Place(); S = Survey(P); T = 1000; CELL = 250; cnt = collections.Counter()
zone, shops, route = S.zonel.buffer(18), shapely.ops.substring(S.L, 4940, 5760).buffer(18), S.L.buffer(60); [shapely.prepare(g) for g in (zone, shops, route)]
IN = [(zone, {'lamp', 'bollard', 'cyclestand', 'postbox', 'phone', 'guardrail', 'bench'}), (shops, {'wheelie'}), (route, {'postbox', 'phone', 'cyclestand'})]
new = collections.defaultdict(list)
for o in S.furn:
    o = dict(o); r = [o.pop('kind'), round(float(o.pop('x')), 2), round(float(o.pop('y')), 2), round(math.remainder(float(o.pop('h')), 2 * math.pi), 2)]; new[math.floor(r[1] / CELL), math.floor(r[2] / CELL)].append(r + [{**{k: v for k, v in o.items() if v is not False}, 'sv': 1}])
for f in sorted(glob.glob(ROOT + '/game/data/net/t_*.json.gz')):
    n = os.path.basename(f)[2:-8]; tx, ty = map(int, n.split('_')); d = json.load(gzip.open(f)); F = {(c[0], c[1]): c[2] for c in d['furn']}
    for k in new:
        if (k[0] // 4, k[1] // 4) == (tx, ty): F.setdefault(k, [])
    for k, L in F.items():
        add = new.get(k, []); keep = []
        for r in L:
            if len(r) > 4 and r[4].get('sv'): continue
            if any(r[0] in K and g.contains(Point(r[1], r[2])) for g, K in IN) or any((a[1] - r[1]) ** 2 + (a[2] - r[2]) ** 2 < 1 for a in add): cnt['guess removed'] += 1; continue
            keep.append(r)
        F[k] = keep + add; cnt['laid'] += len(add)
    d['furn'] = [[*k, L] for k, L in F.items() if L]; save(f'game/data/net/t_{n}.json.gz', d)
# ---- nothing solid where a bus on its line would touch it (body and a hand's breadth): back from the kerb until it is clear
SW = [g for r in load('game/data/drives.json.gz').values() for g in swept(r['line'], .18)[0]]; ST = shapely.STRtree(SW)
for f in sorted(glob.glob(ROOT + '/game/data/net/t_*.json.gz')):
    d = json.load(gzip.open(f)); n = 0
    for cx, cy, L in d['furn']:
        for r in L:
            if r[0] == 'nameplate' and not (len(r) > 4 and r[4].get('post')): continue
            x, y = r[1], r[2]
            for k in range(12):
                p = Point(x, y).buffer(.1)
                if not len(ST.query(p, 'intersects')): break
                q = P.road(x, y, 6)
                if not q: break
                x -= q[1] * .1; y -= q[2] * .1
            if k: print('  moved back:', r[0], r[1], r[2], '%.1f m' % (k * .1)); r[1], r[2] = round(x, 2), round(y, 2); n += 1
    if n: save(f'game/data/net/' + os.path.basename(f), d); cnt['moved back'] += n
want = sum(map(len, new.values())); assert cnt['laid'] == want, (cnt['laid'], want)
# ---- shelters
no = []
def walk(o):
    if isinstance(o, dict):
        if o.get('shelter') is False and 'at' in o: no.append(o)
        for v in o.values(): walk(v)
    elif isinstance(o, list): [walk(v) for v in o]
for f in sorted(glob.glob(ROOT + '/tools/survey/street_*.json')): walk(json.load(open(f)))
ix = load('game/data/net/index.json.gz')
for o in no:
    nm = lambda t: t.split(' (')[0].strip(); far = lambda p: math.hypot(p[3] - o['at'][0], p[4] - o['at'][1]); C = [p for p in ix['poles'] if p[1] == nm(o.get('name') or '')]; let = [p for p in C if p[2] == o.get('letter') and far(p) < 140]      # by letter, else the nearest of that name
    p = min(let or C or ix['poles'], key=far); d = far(p); same = bool(let) or p in C and d < 25
    if same: cnt['no shelter'] += 1; print('  no shelter:', p[1], p[2], '%.0f m' % d, 'was', p[12]); p[12] = 0
    else: print('  no pole for', o.get('name'), 'nearest', p[1], '%.0f m' % d)
save('game/data/net/index.json.gz', ix); print(dict(cnt))

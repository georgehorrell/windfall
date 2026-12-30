"""Last step of the net bake: python3 tools/net_survey.py      (after net_bake.py, before net_kerbs.py; a second run gives the same
result: the guesses it takes out are kept in data/net_guess.json.gz and put back first, unless net_bake.py has run since)
Writes what photos and the map show over the guessed street furniture in game/data/net: real lamps, stands, benches and boxes in the
surveyed streets, no guessed ones of those kinds beside them, no wheelie bins in front of shops, a guessed lamp only gives way to a surveyed one within 25 m, and no shelter where the survey saw none.
Laid items carry sv: 1. Lanes, signals, stops and parking are not touched."""
import sys, os, json, gzip, math, glob, collections, numpy as np, shapely, shapely.ops
from shapely.geometry import Point
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from net_common import load, save, xy, ROOT
from net_drives import swept
from nature_place import Place
from nature_survey import Survey
P = Place(); S = Survey(P); T = 1000; CELL = 250; cnt = collections.Counter()
zone, shops, route = S.zonel.buffer(18), shapely.union_all([shapely.ops.substring(S.L, 4940, 5760).buffer(18), *P.yards]), S.L.buffer(60); [shapely.prepare(g) for g in (zone, shops, route)]
IN = [(zone, {'bollard', 'cyclestand', 'postbox', 'phone', 'guardrail', 'bench'}), (shops, {'wheelie'}), (route, {'postbox', 'phone', 'cyclestand'}), (S.hill, {'bollard'}), (S.george, {'lamp'}), (S.bridge, {'lamp', 'bollard'})]
NET = os.environ.get('NET_DIR', ROOT + '/game/data/net'); GF = os.environ.get('NET_GUESS', ROOT + '/data/net_guess.json.gz')      # other places for a trial
new = collections.defaultdict(list); RL = shapely.STRtree([Point(o['x'], o['y']) for o in S.furn if o['kind'] == 'lamp']); old = json.load(gzip.open(GF)) if os.path.exists(GF) else {}; kept = {}
for o in S.furn:
    o = dict(o); r = [o.pop('kind'), round(float(o.pop('x')), 2), round(float(o.pop('y')), 2), round(math.remainder(float(o.pop('h')), 2 * math.pi), 2)]; new[math.floor(r[1] / CELL), math.floor(r[2] / CELL)].append(r + [{**{k: v for k, v in o.items() if v is not False}, 'sv': 1}])
for f in sorted(glob.glob(NET + '/t_*.json.gz')):
    n = os.path.basename(f)[2:-8]; tx, ty = map(int, n.split('_')); d = json.load(gzip.open(f)); F = {(c[0], c[1]): c[2] for c in d['furn']}
    for k in new:
        if (k[0] // 4, k[1] // 4) == (tx, ty): F.setdefault(k, [])
    laid = any(len(r) > 4 and r[4].get('sv') for L in F.values() for r in L)                      # no: fresh from net_bake.py
    if laid:
        for key in old:
            k = tuple(map(int, key.split('_')))
            if (k[0] // 4, k[1] // 4) == (tx, ty): F.setdefault(k, [])
    for k, L in F.items():
        add = new.get(k, []); keep = []; key = f'{k[0]}_{k[1]}'; out = []
        if laid: L = L + old.get(key, [])
        for r in L:
            if len(r) > 4 and r[4].get('sv'): continue
            if any(r[0] in K and g.contains(Point(r[1], r[2])) for g, K in IN) or any((a[1] - r[1]) ** 2 + (a[2] - r[2]) ** 2 < 1 for a in add): cnt['guess removed'] += 1; out.append(r); continue
            if r[0] == 'lamp' and len(RL.query(Point(r[1], r[2]), 'dwithin', 25)): cnt['guessed lamp removed'] += 1; out.append(r); continue
            keep.append(r)
        if out: kept[key] = out
        F[k] = keep + add; cnt['laid'] += len(add)
    d['furn'] = [[*k, L] for k, L in F.items() if L]; save(f'{NET}/t_{n}.json.gz', d)
# ---- nothing solid where a bus on its line would touch it (body and a hand's breadth): back from the kerb until it is clear
SW = [g for r in load('game/data/drives.json.gz').values() for g in swept(r['line'], .18)[0]]; ST = shapely.STRtree(SW)
for f in sorted(glob.glob(NET + '/t_*.json.gz')):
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
    if n: save(f'{NET}/{os.path.basename(f)}', d); cnt['moved back'] += n
want = sum(map(len, new.values())); assert cnt['laid'] == want, (cnt['laid'], want)
# ---- lamps: no dark stretch along the R68. A gap over 55 m gets back the guess nearest its middle, or a new column at the kerb there; anything still over 60 m stops the bake
D = shapely.LineString(xy(load('game/data/drives.json.gz')['R68-in']['line'])); shapely.prepare(D)
def dark():
    P_ = [Point(r[1], r[2]) for f in glob.glob(NET + '/t_*.json.gz') for *_, L in json.load(gzip.open(f))['furn'] for r in L if r[0] == 'lamp']; q = sorted(D.project(p) for p in P_ if D.dwithin(p, 18)); return len(P_), len(q), [(a, b) for a, b in zip([0.] + q, q + [D.length]) if b - a > 55]
back = [(D.project(Point(r[1], r[2])), key, r) for key, L in kept.items() for r in L if r[0] == 'lamp' and D.dwithin(Point(r[1], r[2]), 18)]; add = []
for a, b in dark()[2]:
    m = (a + b) / 2; c = [q for q in back if a + 12 < q[0] < b - 12]
    if c: q = min(c, key=lambda q: abs(q[0] - m)); add.append(q[2]); kept[q[1]].remove(q[2]); cnt['guessed lamp kept'] += 1; continue
    n = int((b - a) // 38) or 1
    for i in range(n):
        for o in (0, 4, -4, 8, -8, 12, -12):
            t = a + (b - a) * (i + 1) / (n + 1) + o; p, _, nn = S.frame(t, D); S.furn.clear()
            if any(S.put('lamp', *(p + nn * sg * 5.5), style='slim', height=8) and P.foot(S.furn[-1]['x'], S.furn[-1]['y']) < .2 for sg in ((1, -1) if i % 2 else (-1, 1))): u = S.furn[-1]; add.append(['lamp', u['x'], u['y'], u['h'], dict(style='slim', height=8, sv=2)]); cnt['lamp added'] += 1; break
for r in add:
    k = (math.floor(r[1] / CELL), math.floor(r[2] / CELL)); f = f'{NET}/t_{k[0] // 4}_{k[1] // 4}.json.gz'; d = json.load(gzip.open(f)); c = next((c for c in d['furn'] if (c[0], c[1]) == k), None)
    if c: c[2].append(r)
    else: d['furn'].append([*k, [r]])
    save(f, d)
with gzip.GzipFile(GF, 'wb', 9, mtime=0) as f: f.write(json.dumps(kept, separators=(',', ':')).encode())
n, m, gaps = dark(); gaps = [(round(a), round(b)) for a, b in gaps if b - a > 60]; print('lamps', n, 'within 18 m of the R68', m, 'gaps over 60 m', gaps); DARK = gaps
# ---- shelters
no = []
def walk(o):
    if isinstance(o, dict):
        if o.get('shelter') is False and 'at' in o: no.append(o)
        for v in o.values(): walk(v)
    elif isinstance(o, list): [walk(v) for v in o]
for f in sorted(glob.glob(ROOT + '/tools/survey/street_*.json')): walk(json.load(open(f)))
ix = load(NET + '/index.json.gz')
for o in no:
    nm = lambda t: t.split(' (')[0].strip(); far = lambda p: math.hypot(p[3] - o['at'][0], p[4] - o['at'][1]); C = [p for p in ix['poles'] if p[1] == nm(o.get('name') or '')]; let = [p for p in C if p[2] == o.get('letter') and far(p) < 140]      # by letter, else the nearest of that name
    p = min(let or C or ix['poles'], key=far); d = far(p); same = bool(let) or p in C and d < 25
    if same: cnt['no shelter'] += 1; print('  no shelter:', p[1], p[2], '%.0f m' % d, 'was', p[12]); p[12] = 0
    else: print('  no pole for', o.get('name'), 'nearest', p[1], '%.0f m' % d)
save(NET + '/index.json.gz', ix); print(dict(cnt))
if DARK: sys.exit('dark stretch along the R68: ' + str(DARK))

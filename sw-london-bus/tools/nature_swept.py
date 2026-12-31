"""Nothing solid in the way of a bus: python3 tools/nature_swept.py [--fix]   the very last step (tools/nature_bake.sh runs it). Fails when something is.
Sweeps the bus body plus a margin along every route in game/data/drives.json.gz, both ways, against the full outline of all furniture, trunks, walls, fences and hedges (nature_check.mjs only knows the carriageway).
--fix pushes furniture and trees sideways until they are clear and cuts boundaries. The margin is what a careful driver strays from the line, and more in bends, where the real body swings differently from the ideal one.
The mirror arms stand out ahead of the front; hedges and walls, which run on, get HEDGE more."""
import sys, os, json, gzip, glob, math, collections, numpy as np, shapely
from shapely.geometry import Point, LineString, Polygon
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from net_common import load, save, xy, ROOT, World
from net_drives import swept, road, junctions, LEN, WID
MARGIN = .5; HEDGE = .25; FIX = '--fix' in sys.argv
# outline along the item's own front axis and across it, metres (furniture.js BODY)
BOX = dict(lamp=(.2, .2), signal=(.3, .3), signalped=(.2, .2), belisha=(.14, .14), postbox=(.5, .5), phone=(.92, .92), kiosk=(.32, .95), hut=(2.2, 2.7), bin=(.5, .58), cabinet=(.4, 1.22), bench=(.6, 1.65), bollard=(.16, .16), guardrail=(.07, 2), cyclestand=(.75, .07), wheelie=(.7, .56), aboard=(.5, .62), table=(.62, 1.75), rack=(.62, 1.4), planter=(.38, .38), dirsign=(.1, 1.4), nameplate=(.07, 1.1), fingerpost=(.12, .12), ticket=(.3, .36), flagpole=(.16, .16), memorial=(2.6, 2.6), sign=(.1, .1), speed=(.1, .1), parksign=(.1, .1), dig=(2.8, 4.9), scaffold=(1.7, 2.1), lampplate=(.1, .1))
def outline(k, x, y, h, o):
    l, w = BOX.get(k, (.3, .3)); n = o.get('n', 3 if k == 'cyclestand' else 1); w = (n - 1) * (.9 if k == 'cyclestand' else .66) + w if k in ('cyclestand', 'wheelie') else o.get('len') or w if k == 'guardrail' else w * o.get('bays', 1) if k == 'scaffold' else w
    c, s = math.cos(h), math.sin(h); return Polygon([(x + c * a - s * b, y + s * a + c * b) for a, b in ((l / 2, w / 2), (-l / 2, w / 2), (-l / 2, -w / 2), (l / 2, -w / 2))])
D = load('game/data/drives.json.gz'); SW = []; WHO = []; AT = []
for id, r in D.items():
    _, Q, H = swept(r['line']); k = np.abs(np.gradient(np.unwrap(H))); k = np.max([np.roll(k, i) for i in range(-6, 7)], 0); e = WID / 2 + MARGIN + np.minimum(.7, 9 * k); c, z = np.cos(H), np.sin(H)
    P = [(-LEN / 2, WID / 2 + MARGIN), (0, WID / 2 + MARGIN), (LEN / 2 - .4, e), (LEN / 2 + .5, np.maximum(e, WID / 2 + .33 + .25))]; P = P + [(a, -b) for a, b in P[::-1]]
    g = shapely.polygons(np.stack([np.stack([Q[:, 0] + c * a - z * b, Q[:, 1] + z * a + c * b], 1) for a, b in P], 1)); SW += list(g); AT += [tuple(q) for q in Q]; WHO += [id] * len(g)
T = shapely.STRtree(SW); W = World(); junctions(W); W.buildings(); found = []; cnt = collections.Counter()
T0 = shapely.STRtree([q for r in D.values() for q in swept(r['line'], .05)[0]]); ISLE = W.sv.U.buffer(.8)
def hits(g): h = T.query(g, 'intersects'); return h if not len(h) or not ISLE.intersects(g) or len(T0.query(g, 'intersects')) else h[:0]      # posts on a refuge stand close by nature
def where(i): return f'{WHO[i]} ({AT[i][0]:.0f}, {AT[i][1]:.0f})'
def aside(x, y, make, far=4.):
    """nearest place, straight out from the bus's line, where the outline is clear of every bus and every house; None if there is none"""
    i = min(hits(make(x, y)), key=lambda i: (AT[i][0] - x) ** 2 + (AT[i][1] - y) ** 2); a = math.atan2(y - AT[i][1], x - AT[i][0])
    R = road(W, (x - 9, y - 9, x + 9, y + 9))
    for d in np.arange(.1, far, .1):
        for t in (0, .5, -.5, 1, -1):
            q = make(x + math.cos(a + t) * d, y + math.sin(a + t) * d)
            if not len(hits(q.buffer(.1))) and not len(W.btree.query(q, 'intersects')) and not R.intersects(q): return x + math.cos(a + t) * d, y + math.sin(a + t) * d
def furn(k, r, o):
    """true: keep"""
    m = lambda x, y: outline(k, x, y, r[3], o); h = hits(m(r[1], r[2]))
    if not len(h): return True
    cnt[k] += 1; q = aside(r[1], r[2], m) if FIX else None; found.append(f'{k} ({r[1]}, {r[2]}) on {where(h[0])}' + (' -> dropped' if FIX and not q else f' -> {math.hypot(q[0] - r[1], q[1] - r[2]):.1f} m' if q else ''))
    if q and '--last' in sys.argv: q = None; found[-1] += ' -> dropped'      # moved again and again: nature_check wants it elsewhere
    if q: r[1], r[2] = round(q[0], 2), round(q[1], 2)
    return bool(q) or not FIX
for f in sorted(glob.glob(ROOT + '/game/data/net/t_*.json.gz')):
    d = json.load(gzip.open(f)); n = len(found)
    for c in d['furn']: c[2] = [r for r in c[2] if furn(r[0], r, r[4] if len(r) > 4 else {})]
    if FIX and len(found) > n: save(f, d)
F = 'game/assets/furniture/works.json.gz'; w = load(F); n = len(found); w = {k: [r for r in L if furn(r[0], r, {'bays': r[4]} if r[0] == 'scaffold' else {})] for k, L in w.items()}
if FIX and len(found) > n: save(F, w)
for p in load('game/data/net/index.json.gz')['poles']:                      # bus stops belong to the net: only told
    h = hits(Point(p[6], p[7]).buffer(.06))
    if len(h): found.append(f'BUS STOP {p[1]} {p[2]} on {where(h[0])}'); cnt['stop'] += 1
HALF = {2: .4, 5: .55, 7: .15, 11: .3, 12: .23, 13: .62, 14: .7}
for k in json.load(open(ROOT + '/game/data/nature/index.json')):
    f = f'game/data/nature/{k}.json.gz'; d = load(f); X, Y = [int(v) * 250 for v in k.split('_')]; n = len(found); t2 = []; f2 = []; rel = lambda x, y: (int(round((x - X) * 10)), int(round((y - Y) * 10)))
    for t in d['t']:
        x, y = X + t[0] / 10, Y + t[1] / 10; m = lambda a, b: Point(a, b).buffer(.25, 4); h = hits(m(x, y))
        if len(h):
            cnt['tree'] += 1; q = aside(x, y, m, 2.5) if FIX else None; found.append(f'tree ({x:.1f}, {y:.1f}) on {where(h[0])}')
            if FIX and not q: continue
            if q: t[0], t[1] = rel(*q)
        t2.append(t)
    for a in d['f']:
        P = [(X + a[i] / 10, Y + a[i + 1] / 10) for i in range(3, len(a) - 1, 2)]; e = HALF.get(a[0], .12) + HEDGE
        g = LineString(P) if len(P) > 1 else None; edge = (a[0], a[2]) == (12, 8); h = [] if not g else T0.query(g, 'intersects') if edge else T.query(g, 'dwithin', e)      # a kerb-high edging: only the margin and the mirrors may pass over it, not the body itself
        if not len(h): f2.append(a); continue
        cnt['boundary'] += 1; found.append(f'boundary type {a[0]} ({P[0][0]:.0f}, {P[0][1]:.0f}) on ' + ('the body of a bus' if edge else where(h[0])))
        if not FIX: f2.append(a); continue
        for l in getattr(z := g.difference(shapely.union_all([SW[i] for i in h]).buffer(e + .2)), 'geoms', [z]):
            if l.length > 1.2: f2.append(a[:3] + [v for c in l.coords for v in rel(*c)])
    if FIX and len(found) > n: d['t'], d['f'] = t2, f2; save(f, d)
print('\n'.join(f for f in found if not FIX or 'dropped' in f or 'STOP' in f)[:6000]); print('put right' if FIX else 'in the way of a bus', dict(cnt), 'dropped', sum('dropped' in f for f in found), '(margin %.1f m)' % MARGIN)
if found and not FIX and set(cnt) - {'stop'}: sys.exit(1)

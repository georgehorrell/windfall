"""What is really there. Reads tools/survey/street_*.json (photo surveys) and data/survey/osm_r68.json.gz (map) and gives nature_place.py and
furniture_works.py: trees [(x, y, species, height)], lines [(type, height, seed, points)] and street furniture [{kind, x, y, h, ...}], all snapped
out of the carriageway, plus the stretches where the photo survey is thorough, so guesses there can be dropped."""
import re, json, gzip, glob, math, os, numpy as np, shapely
from shapely.geometry import Point, LineString
from net_common import load, xy, ROOT
from ground_bake import hsh
SPEC = [('weeping birch', 'birch'), ('birch', 'birch'), ('betula', 'birch'), ('plane', 'plane'), ('pollard', 'pollard'), ('chestnut', 'chestnut'), ('aesculus', 'chestnut'), ('willow', 'willow'), ('cedar', 'conifer'), ('conifer', 'conifer'), ('fir', 'conifer'), ('yew', 'conifer'),
        ('magnolia', 'evergreen'), ('evergreen', 'evergreen'), ('holm', 'evergreen'), ('holly', 'evergreen'), ('cherry', 'cherry'), ('plum', 'cherry'), ('hornbeam', 'hornbeam'), ('lime', 'lime'), ('ash', 'ash'), ('robinia', 'ash'), ('pinnate', 'ash'), ('sycamore', 'maple'), ('maple', 'maple'), ('oak', 'oak'), ('beech', 'maple'), ('alder', 'hornbeam'), ('ivy', 'lime')]
def species(t): t = (t or '').lower(); return next((s for k, s in SPEC if k in t), 'maple')
WALL, WALLHEDGE, HEDGE, WALLRAIL, FENCE, LAUREL, PLATE, PANELLED = range(8)
# ---- corrections from photos paired with the game at their true positions (tools/survey/offsets.json); s along the R68 inbound DRIVE line (as ?s= in the game), + = left
FIX_CLEAR = [(5160, 5193, 1), (5265, 5292, 1), (5809, 5831, 1), (6332, 6386, 1)]                      # boundaries here are replaced by FIX_LINES: s0, s1, side
FIX_LINES = [(5165, 5191, 5.3, PANELLED, 2.2, 0), (5265, 5285, 5.3, PLATE, 1.8, 0), (5285.5, 5288.5, 5.3, WALL, 1.9, 199), (5809, 5813, 5.6, WALL, .9, 199), (5818, 5830, 5.6, WALL, .9, 199),
    # Victorian terrace: low brick wall, the steps, evergreens standing apart so that the doors show (Commons 110244565)
    *[(a, b, 5.3, WALL, .5, 165) for a, b in ((6334, 6343), (6344.5, 6354), (6355.5, 6364.5), (6366, 6374), (6375.5, 6383))], *[(a, a + w, 6.3, LAUREL, h, 77) for a, w, h in ((6335, 3.2, 2.1), (6351, 2.6, 1.7), (6361, 3.6, 2.), (6368.5, 4, 2.2), (6378, 4, 1.9))]]      # s0, s1, off, type, height, seed
FIX_TREES = [(5285, 5302, 3, 28), (5803, 5822, 3, 13)]                                # no trees between s0 and s1, off0 to off1: not in the photos
RENDER = 8
def btype(k, note):
    t = (k + ' ' + note).lower(); w = 'wall' in k.lower() or 'brick' in k.lower()
    if 'close-boarded' in t or 'picket' in k or 'fence' in k: return FENCE
    if w and ('rail' in k.lower() or 'railing' in t): return WALLRAIL
    if w and 'hedge' in k.lower(): return WALLHEDGE
    if w or 'bed' in k or 'planter' in k: return WALL
    if 'rail' in k: return WALLRAIL
    return LAUREL if 'laurel' in t or 'holly' in t else HEDGE
def seed(red=True, paint=None, pier=1, u=0.):
    """the garden builder reads brick, coping and paint out of the seed: find one that says what we want (0 white 1 black 2 green 3 brown 4 blue 5 tan)"""
    c = [s for s in range(256) if (s % 5 < 3) == red and (paint is None or (s >> 2) % 6 == paint) and s % 9 and (not pier or s & 1)]; return c[int(u * .999 * len(c))]
class Survey:
    def __init__(s, P):
        s.P = P; r = next(q for q in P.w.routes.values() if q['route'] == 'R68' and q['dir'] == 'in'); s.L = LineString(xy(r['line'])); s.trees = []; s.lines = []; s.furn = []; s.zone = []; s.done = {1: [], -1: []}
        for f in sorted(glob.glob(ROOT + '/tools/survey/street_*.json')):
            try: s.photo(json.load(open(f)))
            except Exception as e: print('survey', os.path.basename(f), type(e).__name__, e)
        s.zonel = shapely.union_all([shapely.ops.substring(s.L, a, b) for a, b in s.zone]) if s.zone else LineString(); shapely.prepare(s.zonel); n = len(s.trees); s.osm(); s.fix(); print('survey: photo trees', n, 'map trees', len(s.trees) - n, 'boundaries', len(s.lines), 'furniture', len(s.furn), 'stretches', s.zone)
    # ---- geometry
    def frame(s, d, L=None): L = L or s.L; p, q = L.interpolate(max(0, d - .5)), L.interpolate(d + .5); t = np.array([q.x - p.x, q.y - p.y]); t /= np.hypot(*t) + 1e-9; p = L.interpolate(d); return np.array([p.x, p.y]), t, np.array([-t[1], t[0]])
    def back(s, d, sg, ex=.2):
        """back edge of the footway at d on side sg (+1 left); None at a side road or where a building stands there"""
        p, t, n = s.frame(d); on = False
        for o in np.arange(2, 17, .15):
            q = p + n * sg * o; r = s.P.road(*q, 3); f = s.P.foot(*q)
            if f > ex and (not r or r[0] > 1.2): return q if s.P.bdist(*q, 1) > .16 else None
        return None
    def run(s, a, b, sg, ty, h, sd):
        """a boundary along the back of the footway from a to b, left to right as seen from the road"""
        a, b = sorted((a, b)); part = []; s.done[sg].append((a - 1, b + 1))
        def flush():
            if len(part) > 1:
                g = LineString(part if sg > 0 else part[::-1]).simplify(.12)
                if g.length > .6: s.lines.append((ty, h, sd, [tuple(c) for c in g.coords]))
            part.clear()
        for d in np.linspace(a, b, max(2, int((b - a) / 1.5) + 1)):
            q = s.back(d, sg)
            if q is None or (part and np.hypot(*(q - part[-1])) > 4.5): flush()
            if q is not None: part.append(q)
        flush()
    def put(s, kind, x, y, face=True, back=.45, **k):
        """furniture: just behind the kerb if the photo position is in the road, never in a building"""
        q = s.P.road(x, y)
        for _ in range(3):
            if not q or q[0] >= back or abs(q[1]) + abs(q[2]) < 1e-6: break
            l = math.hypot(q[1], q[2]); g = -1 if q[0] > 0 else 1; m = back - q[0] + .02; x += g * q[1] / l * m; y += g * q[2] / l * m; q = s.P.road(x, y)
        if (q and q[0] < back - .12) or s.P.bdist(x, y) < .28: return False
        if any(o['kind'] == kind and math.hypot(o['x'] - x, o['y'] - y) < 1.5 for o in s.furn): return False
        s.furn.append(dict(kind=kind, x=round(x, 2), y=round(y, 2), h=round(math.atan2(q[2], q[1]), 3) if q else 0., **k)); return True
    def strip(s, a, b, o0, o1, step=2.):
        P = [[tuple(p + n * o) for p, _, n in (s.frame(d, s.D) for d in np.arange(a, b + step / 2, step))] for o in (o0, o1)]; return shapely.Polygon(P[0] + P[1][::-1]).buffer(0)
    def fix(s):
        s.D = LineString(xy(load('game/data/drives.json.gz')['R68-in']['line'])); road = lambda d: s.L.project(s.D.interpolate(d))
        s.bare = shapely.union_all([s.strip(*q) for q in FIX_TREES]); shapely.prepare(s.bare); s.trees = [t for t in s.trees if not s.bare.contains(Point(t[0], t[1]))]
        Z = shapely.union_all([s.strip(a, b, *sorted((sg * 2, sg * 11))) for a, b, sg in FIX_CLEAR]); L = []
        for ty, h, sd, P in s.lines:
            g = LineString(P).difference(Z); L += [(ty, h, sd, list(q.coords)) for q in getattr(g, 'geoms', [g]) if q.length > .6]
        s.lines = L
        for a, b, sg in FIX_CLEAR: s.done[sg].append((road(a), road(b)))
        for a, b, off, ty, h, sd in FIX_LINES:
            g = LineString([tuple(p + n * off) for p, _, n in (s.frame(d, s.D) for d in np.linspace(a, b, max(2, int((b - a) / 2))))]).simplify(.08); s.lines.append((ty, h, sd, list(g.coords)))
    # ---- photo surveys: three hands, three layouts
    def photo(s, d):
        S = d.get('section', {}); z = S if isinstance(S, list) else S.get('s') if isinstance(S, dict) else None
        if not z and isinstance(S, str): z = [float(v) for v in re.findall(r'\d{4}', S)[:2]]
        if not z: z = [min(c['s0'] for c in d['carriageway']), max(c['s1'] for c in d['carriageway'])]
        s.zone.append((z[0], z[1])); items = []
        for k, v in d.items():
            for o in v if isinstance(v, list) else (v.get('items') or v.get('columns') or []) if isinstance(v, dict) else []:
                if isinstance(o, dict): items.append(({'trees': 'tree', 'lamps': 'lamp', 'lamp_columns': 'lamp', 'boundaries': '#' + o.get('kind', ''), 'railings': 'postrail'}.get(k) or o.get('kind', ''), o))
        for k, o in items:
            nt = str(o.get('note', '')) + ' ' + str(o.get('desc', '')) + ' ' + str(o.get('material', '')); low = (nt + ' ' + k).lower(); at = o.get('at'); at = at if isinstance(at, list) and len(at) == 2 and not isinstance(at[0], list) else None
            ss = o.get('s'); rng = (o['s0'], o['s1']) if 's0' in o else tuple(ss) if isinstance(ss, list) else None; off = o.get('off'); side = o.get('side')
            sg = -1 if side in ('right', 'south') or (side is None and isinstance(off, (int, float)) and off < 0) else 1
            line = [o['from'], o['to']] if isinstance(o.get('from'), list) and isinstance(o.get('to'), list) else [at, o['to']] if at and isinstance(o.get('to'), list) else o.get('line') if isinstance(o.get('line'), list) else None
            pr = lambda q: s.L.project(Point(*q))
            if k in ('tree', 'trees_big', 'treeBelt', 'tree belt', 'tree group'):
                sp = o.get('species') or nt; H = o.get('height') or 13
                if ('belt' in k.lower()) or (rng and not at):
                    a, b = rng or (pr(line[0]), pr(line[-1])); kinds = ['evergreen', 'maple', 'lime', 'ash'] if 'holly' in low or 'mixed' in low else ['maple', 'conifer', 'lime', 'oak', 'plane']; i = 0
                    for t in np.arange(a + 2, b, o.get('spacing', 6)):
                        p, _, n = s.frame(t); q = p + n * sg * (abs(off or 9) + (i % 3) * 2.2); s.trees.append((*q, kinds[i % len(kinds)], H * (.8 + .3 * hsh(t, 3)))); i += 1
                elif at:
                    for i in range(min(5, o.get('count', 1))): s.trees.append((at[0] + i % 3 * 1.8 - (1.8 if o.get('count') else 0), at[1] + i // 3 * 1.6, species(sp), H))
            elif k == 'lamp' and at: s.put('lamp', *at, style='black' if 'black' in low else 'dark' if 5000 <= z[0] < 5700 or 'green' in (str(o.get('colour', '')) + low) and 'grey' not in str(o.get('colour', '')) else 'slim', height=10 if z[0] >= 4600 else 8.5, basket='flower' in low or 'hangingBasket' in o)
            elif k in ('cycle_stands', 'bikeStands') and at: s.put('cyclestand', *at, back=.9, n=min(6, o.get('count', 3)))
            elif k in ('bollards', 'bollard') and at:
                n = o.get('count', 1); d0 = pr(at); wood = 'timber' in str(o.get('type', ''))
                for i in range(n):
                    p, t, nn = s.frame(d0); q = np.array(at) + t * (i - (n - 1) / 2) * 1.7; s.put('bollard', *q, back=.4, **(dict(style='wood') if wood else {}))
            elif k in ('bin', 'litter_bin', 'gritBin') and at: s.put('bin', *at, back=.6)
            elif k == 'bench' and at: s.put('bench', *at, back=.9)
            elif k in ('post_box', 'pillarBox', 'pillar box', 'postBox') and at: s.put('postbox', *at, back=.6, **(dict(style='gold') if 'gold' in low else {}))
            elif k == 'phone_kiosk' and at: s.put('kiosk', *at, back=.7)
            elif k == 'ticket_machine' and at: s.put('ticket', *at, back=.5)
            elif k in ('cabinet', 'telecom_cabinets') and at: s.put('cabinet', *at, back=.6, size=1)
            elif k == 'fingerpost' and at: s.put('fingerpost', *at, back=.6)
            elif k == 'flagpole' and at: s.put('flagpole', *at, back=.6)
            elif k == 'war memorial' and at: s.put('memorial', *at, back=1.6)
            elif k == 'postrail':
                for a, b in zip(line, line[1:]):
                    a, b = np.array(a, float), np.array(b, float); L = np.hypot(*(b - a)); n = max(1, round(L / 2))
                    for i in range(n): q = a + (b - a) * (i + .5) / n; s.put('guardrail', *q, back=.35, len=2, style='green')
            elif k == 'railway_bridge':
                for g in (1, -1): s.run(ss - 11, ss + 11, g, PLATE, 1.8, 0)
            elif k[0:1] == '#' or k in ('hedge', 'wall', 'fence', 'street_wall', 'low_wall', 'planters', 'raised_bed', 'railing', 'boundary'):
                k = k.lstrip('#')
                if 'open' in k or 'guard rail' in low: continue                                    # guard rails are furniture
                ty = btype(k, nt); h = o.get('height') or {WALL: .8, FENCE: 1.2, HEDGE: 1.5, LAUREL: 2}.get(ty, 1.1); red = not any(w in low + str(o.get('colour', '')) for w in ('stock', 'buff', 'yellow', '#5b46', '#a07c', '#7d66', 'render')); u = hsh(h * 7, (rng or (0,))[0], 5)
                sd = seed(red, 1 if 'black' in low else 3 if 'dark' in low or 'weathered' in low else 5 if 'brown' in low or 'timber' in low else 2 if 'green' in low and ty == FENCE else None, ty in (WALL, WALLRAIL, WALLHEDGE), u)
                if ty == WALL and 'render' in low and 'brick wall' not in low: ty = RENDER; sd = 2 if 'white' in low else 1 if 'tan' in low else 0
                if rng: s.run(*rng, sg, ty, h, sd)
                elif line and len(line) > 1:
                    a, b = pr(line[0]), pr(line[-1]); m = np.mean(np.array(line, float), 0); p, _, n = s.frame(pr(m)); o_ = float((m - p) @ n)
                    if abs(b - a) > .6 * LineString(line).length and abs(o_) < 15: s.run(a, b, 1 if o_ > 0 else -1, ty, h, sd)
                    else: s.lines.append((ty, h, sd, [tuple(q) for q in line]))
        return
    # ---- the map, along the whole route
    def osm(s):
        d = json.load(gzip.open(ROOT + '/data/survey/osm_r68.json.gz')); T = [(a, b) for a, b, *_ in s.trees]; near = lambda x, y, r: any((a - x) ** 2 + (b - y) ** 2 < r * r for a, b in T)
        for t in d['trees']:
            x, y = t['x'] / 10, t['y'] / 10; conif = t.get('leaf_type') == 'needleleaved'
            if near(x, y, 4) or s.P.bdist(x, y) < 1: continue
            u = hsh(x // 90, y // 90, 4); s.trees.append((x, y, 'conifer' if conif else ['plane', 'lime', 'maple', 'lime', 'chestnut', 'cherry', 'birch', 'ash'][int(u * 8) if hsh(x, y) < .6 else int(hsh(x, y, 8) * 8)], float(t.get('height') or 0) or 9 + 6 * hsh(x, y, 2)))
        ZB = s.zonel.buffer(11)
        for b in d['barriers']:
            if b['kind'] not in ('wall', 'fence', 'hedge', 'retaining_wall') or abs(b.get('off') or 0) > 700: continue
            for l in b['line']:
                P = [(l[i] / 10, l[i + 1] / 10) for i in range(0, len(l) - 1, 2)]; g = LineString(P)
                if s.zone: g = g.difference(ZB)                                                                     # the photos know better
                if g.is_empty: continue
                try: h = min(2.4, float(b.get('height', '').split()[0]))
                except Exception: h = {'wall': 1.7, 'retaining_wall': 1.0, 'fence': 1.4, 'hedge': 1.7}[b['kind']]
                rail = b['kind'] == 'fence' and any(w in str(b) for w in ('railing', 'metal', 'bars')); u = hsh(*P[0]); [s.lines.append(({'wall': WALL, 'retaining_wall': WALL, 'hedge': HEDGE}.get(b['kind'], WALLRAIL if rail else FENCE), h, seed(u < .5, None, 0, u), list(q.coords))) for q in getattr(g, 'geoms', [g]) if q.length > 1]
        K = {'bicycle_parking': 'cyclestand', 'bench': 'bench', 'waste_basket': 'bin', 'post_box': 'postbox', 'telephone': 'kiosk', 'telephone_box': 'phone'}
        for f in d['furniture']:
            k = K.get(f['kind'])
            if not k or abs(f.get('off') or 0) > 900: continue
            if any(o['kind'] == k and math.hypot(o['x'] - f['x'] / 10, o['y'] - f['y'] / 10) < 9 for o in s.furn): continue
            try: n = max(2, min(5, int(f.get('capacity', 6)) // 2))
            except Exception: n = 3
            s.put(k, f['x'] / 10, f['y'] / 10, back={'cyclestand': .9, 'bench': .9}.get(k, .6), **(dict(n=n) if k == 'cyclestand' else {}))

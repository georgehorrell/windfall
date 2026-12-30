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
RENDER, DARK, POSTRAIL = 8, 9, 10
# the same, but measured from the back edge of the footway, so they follow the kerbs: (s0, s1, side, behind it, type, height, seed). Seen in Commons 189358040 (6150-6178), 8281801 (7852-7942), Mapillary 587866452505476, 337931095161432, 1241178766689243, 3219854241617772 (7532-7703)
FIX_BACK = [(7232, 7262, 1, 0, WALL, 1.6, 199),      # buff brick wall behind the shelter of Michelham Gardens (street_6800.json)
    (6150, 6161, -1, 0, DARK, 2.2, 3), (6165, 6178, -1, 0, HEDGE, 2.4, 40), (7532, 7562, 1, 0, POSTRAIL, .8, 0), (7583, 7703, -1, 0, WALLRAIL, 1.4, 223),
    (7852, 7861, -1, 0, FENCE, 1.8, 13), (7862, 7873, -1, 0, WALL, 1.7, 45), (7877, 7892, -1, .2, HEDGE, 2.3, 116), (7893, 7905, -1, 0, FENCE, 1.9, 15), (7906, 7918, -1, 0, WALL, 1.9, 63), (7920, 7935, -1, .2, LAUREL, 2.4, 71),
    (7875, 7884, 1, 0, WALL, .9, 165), (7888, 7898, 1, 0, WALL, .9, 167), (7902, 7914, 1, 0, WALL, .8, 161)]
FIX_CLEAR += [(6144, 6182, -1), (7530, 7564, 1), (7583, 7704, -1), (7850, 7936, -1), (7874, 7918, 1)]
# read by the buildings survey from photographs of 2019: dark brick wall with a white band and coping on the left, hedge and trees on the right
FIX_CLEAR += [(4395, 4440, 1), (4477, 4534, -1)]
FIX_BACK += [(4395.5, 4439.5, 1, .1, DARK, 1.6, 100), (4478, 4533, -1, .3, HEDGE, 2.2, 40)]
# before the flats at s 2500 the laser of 2022 has something low and narrow behind the footway (1 to 1.5 m): taken for a hedge, no photo
FIX_CLEAR += [(2484, 2516, 1)]
FIX_BACK += [(2486, 2514, 1, 1.2, HEDGE, 1.4, 40)]
# small trees in the paved court at s 3100, in square brick beds (Mapillary 288571409427312, dragma, 2014, CC BY-SA 4.0)
COURT = [(3094, 9.8), (3101, 9.8)]
# Kew Road, Old Deer Park side and the gardens opposite (Panoramax, winter pictures along s 13153-13892; Mapillary southglos, 2025, for s 12890-13130; laser of 2012 for the place)
FIX_CLEAR += [(12888, 13126, 1), (13166, 13800, 1), (13816, 13882, 1), (13886, 13916, 1), (13178, 13392, -1), (13428, 13592, -1), (13600, 13692, -1)]
FIX_BACK += [(12890, 13112, 1, .1, WALL, .7, 160), (13168, 13428, 1, .1, WALL, 1.1, 199), (13168, 13346, 1, .8, HEDGE, 2.4, 40), (13602, 13798, 1, .1, WALL, .5, 199), (13602, 13798, 1, .5, 11, 1.6, 0), (13818, 13880, 1, .1, FENCE, 2.2, 20), (13888, 13914, 1, .1, FENCE, 1.8, 20),
    (13180, 13390, -1, .1, WALL, .9, 160), (13180, 13390, -1, .8, HEDGE, 2., 40), (13430, 13590, -1, .1, WALL, .9, 160), (13430, 13590, -1, .8, HEDGE, 2.1, 40), (13602, 13690, -1, .2, HEDGE, 1.9, 40)]
DEER = [(12892, 13116, 1, 1.4, 3.4, ('conifer',), 8, 11), (13170, 13428, 1, 3., 4.6, ('evergreen', 'conifer', 'evergreen'), 6, 9), (13432, 13796, 1, 1.7, 3., ('conifer',), 9.5, 13), (13434, 13790, 1, 5., 4.2, ('conifer',), 9, 12)]      # close rows of dark conifers
# green hoarding round the empty site beside Hampton Court Bridge: where the laser sees it, green as in Mapillary 1574343364151646 and 1043882968398314 (RyanBush, 2026, CC BY-SA 4.0)
WHITE = [(6723.9, 6179.), (6733., 6193.)]      # white wall with black railings at the first stop of the 33 (place read from a photo by the ground survey)
HOARDING = [(-862.1, -3042.7), (-862.1, -3029.9), (-859.9, -3021.3), (-854.7, -3011.), (-848.7, -3006.7)]
# planting: s0, s1, side, from and to behind the footway, spacing, kinds (nature_garden_build.js), size from and to
FIX_BEDS = [(6282, 6330, -1, .8, 4.5, 1.2, (9, 7, 5, 1, 6, 9), .7, 1.5), (6272, 6316, 1, .8, 2.4, 1.5, (6, 6, 5), 1.7, 2.5), (7506, 7537, -1, .8, 2.4, 1., (6, 5, 6, 3), 1.7, 2.6), (7583, 7703, -1, .8, 3.4, 1.1, (6, 5, 3, 2, 7, 6), 1.1, 2.3),
    (7852, 7936, -1, .8, 2.2, 1.4, (6, 5, 8), 1.5, 2.5), *[(a, b, 1, .7, 2.2, 1.2, (5, 7, 8, 3, 0), .6, 1.3) for a, b in ((7875, 7884), (7888, 7898), (7902, 7914))]]
FIX_BEDS += [(616, 660, 1, .8, 3., 1.3, (6, 5, 9, 7, 6), 1.8, 3.), (666, 702, 1, .8, 3., 1.3, (6, 5, 9, 7), 1.7, 2.8), (712, 760, 1, .7, 2.4, 1.2, (6, 9, 5), 1.7, 2.5)]      # shrubs over the garden walls of Hampton Court Road (Mapillary, RyanBush, 2026)
FIX_RINGS = [(-191, 1041, 3.4, 1.7, 1.2)]                                      # raised bed of dry stone with yellow shrubs in the point of Waldegrave Road (Mapillary 2817765628531255): x, y, half length, half width, direction
FIX_ROWS = [(6272, 6316, 1, 2.6, 4.2, ('conifer', 'evergreen', 'conifer'), 8, 12.5)]          # trees in a row: s0, s1, side, behind the footway, spacing, species, height from and to (Commons 130353326)
FIX_ROWS += [(620, 629, 1, 2.2, 3., ('evergreen',), 5.5, 7.)]      # the dark clump beside the white house
# Sheen Road, metres along the drive line of the 33 inbound (Mapillary 273803621110441, 1163156070777332, 1442353169433997, 1068103236932929, 1357906461259842, 498373198023699, 2553373184956533, 4393044427395988): s0, s1, side, type, height, seed
SHEEN = [(5996, 6012, -1, WALL, 1.9, 199), (6016, 6046, -1, HEDGE, 2., 40), (6050, 6085, -1, WALL, 1.4, 163), (6062, 6086, 1, WALLHEDGE, 1.1, 163), (6092, 6114, -1, WALLRAIL, 1.4, 161), (6203, 6217, -1, WALLRAIL, 1.7, 161), (6218, 6236, -1, WALLHEDGE, 1.2, 163)]
# the corner of the public house in Cross Deep, s 7690 (Commons 110244223, 2011): the low forecourt wall runs on round the corner to a pier, then the entrance, then the wall of the terrace: x, y
TRUNK = (-999.2, -2557.9)      # tall dead trunk on the green (Mapillary 1329071542663631 and 4458894957685088, RyanBush, 2026); the laser of 2012 has the living tree here
PUBWALL = [(14, 7., 0, [(TRUNK[0] - .5, TRUNK[1]), (TRUNK[0] + .5, TRUNK[1])]), (WALL, .7, 163, [(-153.7, 1263.4), (-151.7, 1266.6), (-151.5, 1269.8), (-152.8, 1271.9), (-156.8, 1273.5), (-161.2, 1275.2)]), (WALL, 1.2, 163, [(-161.2, 1275.2), (-161.7, 1275.4)]), (WALL, 1.2, 163, [(-166.2, 1277.), (-166.7, 1277.2)]), (WALLRAIL, 1., 161, [(-166.7, 1277.2), (-179.5, 1281.6)])]
SHEEN_BEND = [(2921.6, 3512.6), (2918.8, 3505.4), (2913.4, 3498.), (2906.2, 3491.), (2898.6, 3483.8), (2894., 3478.6)]      # high wall and a row of conifers on the bend that leaves Sheen Road to the south-west (the same Mapillary author, 2020)
# s 0-5095, Hampton Court to Broad Street, from the Mapillary drive of 2 July 2026 (CC BY-SA 4.0) and the Commons photos in data/survey/street_photos.json.
# (s0, s1, side, behind the footway, type, height, seed); type None = open ground, nothing invented there. IRON seed: height of the brick below in decimetres, +40 for red brick
IRON, RUBBLE, BANK, POSTS = 11, 12, 13, 10
WEST = [(425, 818, -1, .35, POSTS, 1., 1), (830, 856, -1, .35, POSTS, 1., 1), (858, 894, -1, .1, IRON, 2.1, 44), (440, 468, 1, 0, RENDER, 1., 2), (478, 512, 1, 0, WALLHEDGE, 1.2, 163), (522, 560, 1, 0, WALL, 1.5, 163), (566, 612, 1, 0, FENCE, 1., 12), (615, 625, 1, 0, WALL, 1.4, 199),
    (626, 662, 1, 0, WALL, 1.9, 199), (664, 704, 1, 0, WALL, 1.6, 199), (710, 736, 1, 0, WALLHEDGE, 1.5, 199), (738, 764, 1, 0, WALL, 2., 199), (776, 842, 1, 0, None, 0, 0),
    (846, 886, 1, 0, HEDGE, 1.7, 40), (890, 926, 1, 0, WALL, 1.8, 199), (1002, 1032, 1, 0, WALL, 1.2, 163), (1036, 1062, 1, 0, DARK, 1., 0), (1066, 1110, 1, 0, RUBBLE, 1.7, 0), (1112, 1468, 1, 0, None, 0, 0), (1470, 1522, 1, .2, POSTS, .8, 1), (1524, 1722, 1, 0, None, 0, 0),
    (1502, 1610, -1, 0, IRON, 2.3, 10), (1612, 1762, -1, 0, WALL, 2.7, 199), (1774, 1796, -1, 0, WALL, 1.4, 199), (1799, 1894, -1, 0, WALL, 2.8, 199), (1726, 1744, 1, 0, WALL, 2.2, 199), (1746, 1800, 1, 0, WALL, 2., 198), (1832, 1896, 1, .3, IRON, 1.3, 0),
    (2016, 2046, -1, 0, RENDER, 1.9, 2), (2632, 2928, -1, 0, WALL, 2.1, 199), (2640, 2920, 1, 0, HEDGE, 1.7, 40), (2976, 3172, -1, 0, WALL, 1.9, 199), (2972, 3052, 1, .4, POSTS, .6, 1), (3236, 3284, -1, 0, FENCE, 2.1, 12)]
WEST_BANK = [(898, 1118, -1), (1184, 1498, -1)]      # cobbled bank at the kerb with a grey timber fence on top, the footway behind it: s0, s1, side
WEST_POSTS = [(128, 262, 3.1)]                       # Hampton Court Bridge: black posts along both kerbs, spacing
# the same for the 33 through Barnes (metres on the 33 inbound; photos of 2026 by athuler, CC BY-SA 4.0): where no house front carries the boundary
COMMON = [(100, 117, 1, .1, FENCE, 1.2, 12), (1214, 1232, 1, .6, RENDER, .8, 2), (1240, 1278, 1, .1, FENCE, 2., 12), (1284, 1500, 1, 4.6, IRON, 1.3, 0), (1502, 1552, 1, 4., HEDGE, 1.6, 40), (1554, 1628, 1, 4.6, IRON, 1.3, 0), (2124, 2272, 1, .5, HEDGE, 2.2, 40), (2160, 2226, -1, 1.2, LAUREL, 1.8, 41),
    (2352, 2470, 1, .3, POSTS, .9, 1), (2352, 2470, -1, .3, POSTS, .9, 1)]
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
        s.P = P; r = next(q for q in P.w.routes.values() if q['route'] == 'R68' and q['dir'] == 'in'); s.L = LineString(xy(r['line'])); s.trees = []; s.lines = []; s.furn = []; s.zone = []; s.rails = []; s.done = {1: [], -1: []}
        for f in sorted(glob.glob(ROOT + '/tools/survey/street_*.json')):
            try: s.photo(json.load(open(f)))
            except Exception as e: print('survey', os.path.basename(f), type(e).__name__, e)
        s.zonel = shapely.union_all([shapely.ops.substring(s.L, a, b) for a, b in s.zone]) if s.zone else LineString(); shapely.prepare(s.zonel); n = len(s.trees); s.osm(); s.fix(); print('guard rails', s.guard()); s.richmond(); print('survey: photo trees', n, 'map trees', len(s.trees) - n, 'boundaries', len(s.lines), 'furniture', len(s.furn), 'stretches', s.zone)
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
        for a, b, sg, back, ty, h, sd in FIX_BACK:
            k = len(s.lines); s.run(road(a), road(b), sg, ty, h, sd)
            if back: s.lines[k:] = [(t, h_, d_, [tuple(np.array(q) + n * sg * back) for q in P for _, _, n in [s.frame(s.L.project(Point(*q)))]]) for t, h_, d_, P in s.lines[k:]]
        s.west(road); s.common()
        s.beds = []
        for a, b, sg, d0, d1, step, kinds, z0, z1 in FIX_BEDS:
            for i, d in enumerate(np.arange(a, b, step * .55)):
                q = s.back(road(d), sg)
                if q is None: continue
                n = s.frame(road(d))[2]; u = [hsh(d * 10, j, 71) for j in range(4)]; q = q + n * sg * (d0 + (d1 - d0) * u[0])
                if s.P.bdist(*q) > .7 and s.P.foot(*q) > .35 and not any((q[0] - x) ** 2 + (q[1] - y) ** 2 < (step * .62) ** 2 for x, y, *_ in s.beds): s.beds.append((q[0], q[1], kinds[int(u[1] * len(kinds))], z0 + (z1 - z0) * u[2], int(u[3] * 255)))
        for x, y, a, b, h in FIX_RINGS:
            R = lambda u, v: (x + u * math.cos(h) - v * math.sin(h), y + u * math.sin(h) + v * math.cos(h)); s.lines.append((WALL, .6, 163, [R(-a, -b * .5), R(a, -b), R(a, b), R(-a, b * .5), R(-a, -b * .5)]))
            s.beds += [(*R(u, v), 7 if hsh(u, v, 74) < .75 else 9, 1. + .4 * hsh(u, v, 75), int(255 * hsh(u, v, 76))) for u in np.arange(-a + .6, a - .3, .75) for v in (-b * .35, b * .35)]
        for a, b, sg, back, step, sp, h0, h1 in FIX_ROWS + DEER:
            for i, d in enumerate(np.arange(a, b, step)):
                q = s.back(road(d), sg)
                if q is not None: s.trees.append((*(q + s.frame(road(d))[2] * sg * (back + hsh(d, 72))), sp[i % len(sp)], h0 + (h1 - h0) * hsh(d, 73)))
        for a, b, off, ty, h, sd in FIX_LINES:
            g = LineString([tuple(p + n * off) for p, _, n in (s.frame(d, s.D) for d in np.linspace(a, b, max(2, int((b - a) / 2))))]).simplify(.08); s.lines.append((ty, h, sd, list(g.coords)))
    def kerb(s, d, sg, back):
        """the point back metres behind the kerb at d on side sg; None at a side road"""
        p, t, n = s.frame(d)
        for o in np.arange(2, 14, .08):
            q = p + n * sg * o; r = s.P.road(*q, 5)
            if not r or r[0] >= back: return q
        return None
    def common(s):
        L, s.L = s.L, LineString(xy(load('game/data/drives.json.gz')['33-in']['line'])); done, s.done = s.done, {1: [], -1: []}; n = len(s.lines)
        for a, b, sg, back, ty, h, sd in COMMON:
            k = len(s.lines); s.run(a, b, sg, ty, h, sd); s.lines[k:] = [(t, h_, d_, [tuple(np.array(q) + m * sg * back) for q in P for _, _, m in [s.frame(s.L.project(Point(*q)))]]) for t, h_, d_, P in s.lines[k:]]
        s.L, s.done = L, done; print('barnes: lines', len(s.lines) - n)
    def west(s, road):
        full = [w for w in WEST if w[4] is not None] + [(*b, 0, 0, 0, 0) for b in WEST_BANK]; Z = shapely.union_all([s.strip(a, b, *sorted((sg * 2.5, sg * 13))) for a, b, sg, *_ in WEST if not (sg < 0 and a in (425, 830))]); L = []
        for ty, h, sd, P in s.lines:
            g = LineString(P).difference(Z); L += [(ty, h, sd, list(q.coords)) for q in getattr(g, 'geoms', [g]) if q.length > .6]
        s.lines = L; n0 = len(L)
        for a, b, sg, back, ty, h, sd in WEST:
            a, b = road(a), road(b); s.done[sg].append((a, b))
            if ty is None: continue
            k = len(s.lines)
            for u, v in (s.P.gates(s, a, b, sg) if sg > 0 and ty not in (IRON, POSTS) else [(a, b)]): s.run(u, v, sg, ty, h, sd)
            if back: s.lines[k:] = [(t, h_, d_, [tuple(np.array(q) + n * sg * back) for q in P for _, _, n in [s.frame(s.L.project(Point(*q)))]]) for t, h_, d_, P in s.lines[k:]]
        for a, b, sg in WEST_BANK:
            part = []
            def flush():
                if len(part) > 2: s.lines.append((BANK, 1.8, 0, [tuple(c) for c in LineString(part if sg > 0 else part[::-1]).simplify(.08).coords]))
                part.clear()
            for d in np.arange(road(a), road(b), 1.5):
                q = s.kerb(d, sg, 1.05)
                if q is None or s.P.bdist(*q, 2) < .4 or (part and np.hypot(*(q - part[-1])) > 2.6): flush()
                if q is not None: part.append(q)
            flush()
        n = 0
        for a, b, step in WEST_POSTS:
            for d in np.arange(road(a), road(b), step):
                for sg in (1, -1):
                    q = s.kerb(d, sg, .5)
                    if q is not None: n += s.put('bollard', *q)
        s.bridge = shapely.ops.substring(s.D, 118, 266).buffer(16)            # ornate lamps along the parapet, no tall columns (Mapillary 1336610691930058, 1331590719045793)
        for d in np.arange(road(130), road(264), 24):
            for sg in (1, -1):
                q = s.kerb(d, sg, 2.5)
                if q is not None: nn = s.frame(d)[2]; s.furn.append(dict(kind='lamp', x=round(q[0], 2), y=round(q[1], 2), h=round(math.atan2(-nn[1] * sg, -nn[0] * sg), 3), style='heritage', height=4.6))
        print('west: lines', len(s.lines) - n0, 'bridge posts', n)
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
                if 'guard rail' in low + str(o.get('type', '')):                                   # guard rails are furniture, .35 m behind the kerb; open at crossings, stops and side roads
                    if rng and 'may be gone' not in low: s.rails.append((*rng, sg))
                    continue
                if 'open' in k: continue
                ty = btype(k, nt); h = o.get('height') or {WALL: .8, FENCE: 1.2, HEDGE: 1.5, LAUREL: 2}.get(ty, 1.1); red = not any(w in low + str(o.get('colour', '')) for w in ('stock', 'buff', 'yellow', '#5b46', '#a07c', '#7d66', 'render')); u = hsh(h * 7, (rng or (0,))[0], 5)
                sd = seed(red, 1 if 'black' in low else 3 if 'dark' in low or 'weathered' in low else 5 if 'brown' in low or 'timber' in low else 2 if 'green' in low and ty == FENCE else None, ty in (WALL, WALLRAIL, WALLHEDGE), u)
                if ty == WALL and 'render' in low and 'brick wall' not in low: ty = RENDER; sd = (2 if 'white' in low else 1 if 'tan' in low else 0) + 3 * ('lattice' in low); h = 1.7 if sd > 2 else h
                if rng: s.run(*rng, sg, ty, h, sd)
                elif line and len(line) > 1:
                    a, b = pr(line[0]), pr(line[-1]); m = np.mean(np.array(line, float), 0); p, _, n = s.frame(pr(m)); o_ = float((m - p) @ n)
                    if abs(b - a) > .6 * LineString(line).length and abs(o_) < 15: s.run(a, b, 1 if o_ > 0 else -1, ty, h, sd)
                    else: s.lines.append((ty, h, sd, [tuple(q) for q in line]))
        return
    def guard(s):
        ix = json.load(gzip.open(ROOT + '/game/data/net/index.json.gz')); st = [(p[3], p[4], 8.) for p in ix['poles']] + [(c[0], c[1], c[4] / 2 + 1.5) for c in ix['crossings']]; s.stops = st; n = 0
        for a, b, sg in s.rails:
            for d in np.arange(a + 1, b, 1.99):
                p, t, nn = s.frame(d); w = next((o for o in np.arange(2, 12, .1) if (s.P.road(*(p + nn * sg * o), 6) or (0,))[0] >= .35), None)
                if w is None: continue
                q = p + nn * sg * w; r = s.P.road(*q, 6)
                if abs(r[1] * t[0] + r[2] * t[1]) > .35 * math.hypot(r[1], r[2]) or any(math.hypot(x - q[0], y - q[1]) < z for x, y, z in st): continue
                n += s.put('guardrail', *q, back=.35, len=2, style='dark')
        return n
    def richmond(s):
        """Hill Street: slim black bollards along both kerbs (Commons 172996280, 2025). George Street: no lamp columns, lanterns on the fronts (Commons 109263669, 141608310, 109263643)"""
        s.hill, s.george = (shapely.ops.substring(s.D, a, b).buffer(12) for a, b in ((10524, 10640), (10676, 10880))); st = s.stops; n = [0, 0]
        for d in np.arange(10528, 10620, 8.):
            for sg in (1, -1):
                p, t, nn = s.frame(d + sg * 1.5, s.D); w = next((o for o in np.arange(1.5, 12, .1) if (s.P.road(*(p + nn * sg * o), 6) or (0,))[0] >= .42), None)
                if w is None: continue
                q = p + nn * sg * w; r = s.P.road(*q, 6)
                if abs(r[1] * t[0] + r[2] * t[1]) > .35 * math.hypot(r[1], r[2]) or any(math.hypot(x - q[0], y - q[1]) < z for x, y, z in st): continue
                n[0] += s.put('bollard', *q, back=.42, style='heritage')
        for i, d in enumerate(np.arange(10680, 10880, 17.)):
            for o in (0, 2, -2, 4, -4, 6, -6):
                sg = 1 if i % 2 else -1; p, t, nn = s.frame(d + o, s.D); e = p + nn * sg * 16; ray = LineString([tuple(p), tuple(e)]); H = [(s.P.B[k].exterior.intersection(ray), k) for k in s.P.bt.query(ray)]; H = [(Point(p).distance(g), k) for g, k in H if not g.is_empty]
                if not H or min(H)[0] < 3: continue
                w, k = min(H); q = p + nn * sg * w; a = p + t * .4 + nn * sg * 16; b_ = p + t * .4; g = s.P.B[k].exterior.intersection(LineString([tuple(b_), tuple(a)]))
                if g.is_empty or abs(Point(b_).distance(g) - w) > .15: continue                    # a flat front, not a corner
                h = math.atan2(-nn[1] * sg, -nn[0] * sg); s.furn.append(dict(kind='lamp', x=round(q[0], 2), y=round(q[1], 2), h=round(h, 3), style='wall', height=5.2, arm=.62, warm=.8, lux=30)); n[1] += 1; break
        s.lines += PUBWALL; s.lines += [(ty, h, sd, [tuple(c) for c in np.array(q).reshape(-1, 2)]) for ty, h, sd, q in (load('data/survey/low.json.gz') if os.path.exists(ROOT + '/data/survey/low.json.gz') else [])]; s.lines += [(FENCE, 2.1, 9, HOARDING), (8, .8, 1, WHITE), (11, 1.5, 0, [(x - .3, y + .2) for x, y in WHITE])]
        for d, o in COURT:
            p, t, nn = s.frame(d, s.D); c = p + nn * o; s.trees.append((c[0], c[1], 'cherry', 5.2)); q = [tuple(c + t * u * .8 + nn * v * .8) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))]; s.lines += [(WALL, .35, 160, [q[i], q[i + 1]]) for i in range(4)]
        L, done = s.L, s.done; s.L = LineString(xy(load('game/data/drives.json.gz')['33-in']['line'])); s.done = {1: [], -1: []}; m = len(s.lines)
        for a, b, sg, ty, h, sd in SHEEN: s.run(a, b, sg, ty, h, sd)
        s.lines.append((WALL, 2.4, 199, SHEEN_BEND)); g = LineString(SHEEN_BEND)
        for i, d in enumerate(np.arange(3, g.length, 4.5)):
            p, q = g.interpolate(d - .5), g.interpolate(d + .5); u, w = (q.x - p.x), (q.y - p.y); z = 2.4 + hsh(d, 72); s.trees.append((q.x - w * z, q.y + u * z, ('conifer', 'conifer', 'evergreen')[i % 3], 9 + 4 * hsh(d, 73)))
        s.L, s.done = L, done; print('Sheen Road: boundaries', len(s.lines) - m)
        print('Richmond: bollards', n[0], 'wall lamps', n[1])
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

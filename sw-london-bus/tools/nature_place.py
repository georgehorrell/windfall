"""Where everything that grows goes, and what fences the front gardens. python3 tools/nature_place.py [-j n]
Reads data/{trees,buildings,surface,roads,routes}.json.gz, tools/ground_river.json, tools/ground_places.py (park outlines) and the rules of tools/ground_bake.py for footways and front plots, so walls sit on the back edge of the baked footway.
Writes game/data/nature/<cx>_<cy>.json.gz and index.json. Cell file (dm, relative to the cell's south-west corner unless noted):
  t: [x, y, species, height % , seed, road bearing 0..255 or -1, distance to the kerb dm, (width %)] ... trees
  f: [type, height dm, seed, x0, y0, x1, y1, ...] boundary runs (types in FT), polyline left to right seen from the road
  s: [x, y, kind, size dm, seed] shrubs"""
import sys, os, struct, json, gzip, math, collections, base64, numpy as np, shapely
from shapely.geometry import Polygon, LineString, Point, box
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from net_common import World, load, xy, width, ROOT
import shapely.ops, scipy.ndimage as ndi
import ground_places as GP
from nature_survey import Survey, TRUNK
from ground_bake import polys, hsh, MAINHW
SP = {n: i for i, n in enumerate('plane pollard lime maple birch cherry oak ash chestnut willow conifer evergreen small hornbeam cedar'.split())}
FT = ['wall', 'wallhedge', 'hedge', 'wallrail', 'fence', 'laurel', 'plate']
SPN = list(SP)
SH = dict(plane=19.59, pollard=10.3, lime=15.39, maple=11.01, birch=13.2, cherry=7.31, oak=14.15, ash=17.4, chestnut=17.36, willow=12.46, conifer=9.55, evergreen=7.92, small=7.73, hornbeam=14.15, cedar=17.4)      # model heights, printed by nature_trees.py
MAP = {'Maple': [('maple', 7), ('hornbeam', 2)], 'Plane': [('plane', 6), ('pollard', 5)], 'Cypress': [('conifer', 1)], 'Chestnut/ Sweet Chestnut': [('chestnut', 1)], 'Other': [('small', 4), ('cherry', 3), ('maple', 2), ('ash', 1)], 'Apple': [('cherry', 1), ('small', 1)], 'Cherry': [('cherry', 4), ('small', 1)], 'Birch': [('birch', 1)],
  'Lime': [('lime', 6), ('pollard', 3)], 'Willow': [('willow', 1)], 'Hornbeam': [('hornbeam', 1)], 'Pine': [('conifer', 1)], 'Whitebeam': [('small', 1)], 'Hawthorn': [('small', 1)], 'Ash': [('ash', 1)], 'Oak': [('oak', 1)], 'Beech': [('oak', 1), ('lime', 1)], 'Black Locust': [('ash', 2), ('lime', 1)], 'Poplar': [('hornbeam', 1)], 'Hazel': [('small', 1)], 'Elm': [('lime', 1)], 'Alder': [('hornbeam', 2), ('birch', 1)], 'Pear': [('small', 2), ('cherry', 1)]}
SW = dict(plane=7.7, pollard=4.5, lime=5.2, maple=5.2, birch=3.7, cherry=4.6, oak=7.4, ash=6.1, chestnut=8.7, willow=6.2, conifer=2.8, evergreen=3.1, small=2.9, hornbeam=4.2, cedar=10.)      # model half widths
RAD = dict(plane=.42, pollard=.32, lime=.3, maple=.25, birch=.17, cherry=.17, oak=.4, ash=.3, chestnut=.42, willow=.4, conifer=.6, evergreen=.6, small=.15, hornbeam=.24, cedar=.7)
def pick(w, u):
    t = sum(q for _, q in w) * u
    for n, q in w:
        t -= q
        if t <= 0: return n
    return w[-1][0]
GONE = [(421, -130, 4), (505.4, -43, 3)]                                                  # x, y, radius: in the lists, but no laser flight sees a tree
LOWHEDGE = [(-766, -372, 10), (-746, -378, 10)]                                # x, y, radius: basement windows behind (houses at s 4760-4800): hedges at most .9 m
EXTRA = [[(-514.4, -440), (-515.7, -423.8), (-513, -423.6), (-511.7, -439.8)]]    # built forward of its footprint: cafe side front, s 5035
KIND = [(326, -228, 5, 'conifer'), (-383, -423, 5, 'chestnut'), (1959.9, 3463, 3, 'evergreen')]                                      # x, y, radius, species seen in a photo: holm oak beside the corner house in The Square, Richmond, green in summer and winter (Commons 138022995, 140829690)
NOFENCE = [(515, -38, 9)]                                                 # the boathouse in Ferry Road: white wall straight on the pavement (Geograph 113222629)
XR = (427, -129)                                                        # the crossroads in Teddington, s 6085
def missing(): return [m for f in ('lidar', 'lidar_barnes', 'lidar_gaps') if os.path.exists(f'{ROOT}/tools/survey/{f}.json.gz') for m in load(f'tools/survey/{f}.json.gz')['missing']]
# Castelnau and Rocks Lane, Barnes: front boundaries house by house from the Mapillary ride of 2026 by athuler (CC BY-SA 4.0). Metres on the 33 inbound, side (+1 left): (s0, s1, side, type, height, seed);
# the gaps for gates and drives stay where the ground has them. Type numbers as in nature_survey.py; 'open' = no boundary
# R68 s 0-3900: fronts the photos show open (centre of the house; the last is a row from one centre to another)
OPEN = [(-962, -2633), (-1085, -2544), (-1736, -2080), (-1878, -2006), (-2079, -1928), (-2077, -1845), (-2027, -1669), (-2030, -1674), (-2006, -1641), (-1969, -1285), (-1965, -1297), (-1962, -1309), (-1960, -739), (-1922, -613), (-1928, -625), (-1801, -389), (-1744, -352), (-1728, -321)]; OPEN_ROW = ((-2039, -1708), (-2042, -1720))
# the same for route 285 (metres on the 285 inbound). Right side: street photos of 2019 (KartaView, CC BY-SA 4.0). Left side: hidden in every photo, so a plain guess, SOFT below
R285 = [(1418, 1436, -1, 4, 1.8, 12), (1438, 1456, -1, 0, 1.6, 160), (1530, 1580, -1, 8, .9, 2), (1600, 1626, -1, 1, 1.3, 160), (1650, 1812, -1, 4, 1.9, 12), (1814, 1866, -1, 8, 1.9, 2), (1868, 2128, -1, 2, 1.7, 40), (2130, 2198, -1, 0, .8, 160), (2200, 2222, -1, 4, 1.8, 12), (2224, 2296, -1, 0, .8, 163), (2298, 2356, -1, 0, 1.9, 160),
    (2368, 2406, -1, 4, 2., 12), (2408, 2436, -1, 1, 1., 160), (2438, 2466, -1, 4, 1.8, 12), (2478, 2522, -1, 3, 1.1, 163), (2524, 2586, -1, 'open', 0, 0), (2590, 2634, -1, 8, .9, 2), (2636, 2696, -1, 1, .9, 163), (2700, 2794, -1, 11, 1.9, 0), (2796, 2926, -1, 0, .9, 163), (2928, 2944, -1, 4, 1.8, 12), (2946, 3112, -1, 11, 2., 0),
    (7478, 7526, -1, 0, 1.4, 199), (7528, 7576, -1, 0, .9, 160), (7588, 7636, -1, 4, 1.6, 12), (7638, 7690, -1, 1, .9, 199), (7692, 7750, -1, 0, 1.2, 199), (7752, 7792, -1, 8, 1.3, 1), (7794, 7838, -1, 0, 1.2, 160), (7850, 8424, -1, 4, 2.1, 9), (8428, 8452, -1, 0, 1.3, 160), (8454, 8476, -1, 8, 1.2, 2)]
SOFT = [(0, .9, 163), (1, .9, 199), (2, 1.5, 40), (0, .8, 160), (3, .9, 161), (1, .8, 160), (2, 1.3, 163), (0, 1.1, 199)]
for a0, b0 in ((1640, 3110), (6460, 8450)):
    while a0 < b0: k = a0 // 7; R285.append((a0, min(b0, a0 + 34 + k * 13 % 29), 1, *SOFT[k * 5 % 8])); a0 = R285[-1][1] + 1
WITH285 = True
if not WITH285: R285 = []
BARNES = [(0, 118, 1, 'open', 0, 0), (118, 151, 1, 0, 1.9, 199), (151, 184, 1, 1, 2.3, 199), (184, 223, 1, 11, 1.7, 7), (223, 252, 1, 2, 2., 40), (252, 284, 1, 1, 1.9, 199), (284, 348, 1, 1, 1.4, 199), (348, 412, 1, 1, 1.6, 162), (412, 430, 1, 3, 1.3, 199), (430, 500, 1, 1, 1.5, 162), (500, 550, 1, 11, 1.7, 6), (550, 602, 1, 2, 2.4, 40),
    (602, 636, 1, 0, 1.5, 199), (636, 702, 1, 0, 1.5, 199), (702, 734, 1, 8, 1.4, 0), (734, 852, 1, 3, 1.4, 199), (852, 900, 1, 0, 1.1, 199), (900, 968, 1, 11, 1.6, 9), (968, 1014, 1, 1, 1.9, 199), (1014, 1048, 1, 1, 1.5, 199), (1048, 1098, 1, 0, 1.5, 199), (1098, 1152, 1, 2, 1.7, 40), (1152, 1240, 1, 'open', 0, 0),
    (0, 74, -1, 'open', 0, 0), (74, 100, -1, 2, .9, 40), (100, 152, -1, 'open', 0, 0), (152, 196, -1, 1, 1.1, 199), (196, 208, -1, 8, 1.3, 2), (208, 254, -1, 0, .9, 199), (254, 300, -1, 2, 1.2, 40), (300, 356, -1, 0, 1.1, 199), (356, 424, -1, 8, .8, 2), (424, 562, -1, 2, 1.3, 40), (562, 604, -1, 0, 1.2, 199), (680, 762, -1, 4, 1.7, 12), (762, 792, -1, 8, 1.2, 2),
    (792, 904, -1, 0, 1.1, 199), (904, 948, -1, 1, 1.2, 199), (948, 1050, -1, 1, 1.5, 199), (1050, 1152, -1, 0, 1.1, 199), (1156, 1296, -1, 'open', 0, 0), (1296, 1512, -1, 1, .8, 199), (1512, 1562, -1, 1, 1., 199), (1562, 1602, -1, 0, 1., 163), (1602, 1642, -1, 1, .9, 162)]
# the same line further west. s 2560-2862: Mapillary, athuler, 2026, CC BY-SA 4.0 (1059141406968637 to 2058273378126126). s 4656-5043, left: the aerial photograph of 2008 shows front gardens with hedges and trees; the kind of boundary is a guess
BARNES += [(2560, 2742, 1, 'ivy', 2.3, 12), (2743, 2776, 1, 11, 2.2, 0), (2778, 2838, 1, 3, 1.3, 199), (2842, 2862, 1, 1, 1.9, 160), (4656, 4678, 1, 1, .9, 199), (4803, 4849, 1, 2, 1.6, 40), (4899, 4917, 1, 8, .9, 1), (4927, 4937, 1, 2, 1.5, 40), (4996, 5042, 1, 1, .8, 163)]
MORE33 = [(2558, 2864), (4655, 4679), (4802, 4850), (4898, 4938), (4995, 5043)]
WOOD33 = [(2566, 2862, -1)]                          # woods right behind the footway in the same photos; no laser here, so the height is by eye
AIR33 = [(4659, 8.5, 6), (4665, 8.5, 6.5), (4671, 9, 6), (4814, 8.2, 7), (4821, 8.4, 7.5), (4829, 8, 7), (4836, 8.4, 7.5), (4843, 8.2, 6.5)]      # crowns before the houses in the photograph of 2008: s, metres to the left, height by eye
# --- s 90-2,860 and Stanley Road read again off photographs of July 2026 and October 2019 (survey of the 33, December 2026): low walls and railings with green behind them, where we had clipped hedges. These beat the rows above.
NEWER = [(118, 184, 1, 0, .8, 199), (223, 252, 1, 3, 1.2, 199), (252, 348, 1, 0, .8, 199), (348, 412, 1, 8, .6, 2), (412, 430, 1, 3, 1.3, 199), (430, 500, 1, 8, .6, 2), (602, 636, 1, 3, 1.4, 199), (852, 900, 1, 8, .7, 2), (968, 1048, 1, 8, .6, 2), (1048, 1098, 1, 8, 1.5, 0), (1098, 1152, 1, 0, 1.6, 199),
    (152, 196, -1, 0, .8, 199), (254, 300, -1, 0, .8, 199), (300, 356, -1, 8, .5, 2), (424, 562, -1, 8, .6, 2), (680, 762, -1, 0, .9, 199), (904, 948, -1, 0, .9, 199), (948, 1050, -1, 3, 1.2, 199), (1296, 1512, -1, 8, .6, 2), (1512, 1562, -1, 0, .8, 162), (1562, 1602, -1, 8, .5, 2),
    (2320, 2345, 1, 0, 1., 163), (2556, 2572, 1, 15, 2.5, 3), (2572, 2741, 1, 17, 2.4, 0), (2741, 2776, 1, 17, 2.4, 1),
    (12625, 12665, -1, 15, 1.8, 3), (12672, 12700, -1, 15, 1.8, 3), (12730, 12760, -1, 0, .7, 162), (12770, 12802, -1, 3, 1.2, 199), (12835, 12865, -1, 0, .7, 199), (12905, 12930, -1, 0, .8, 199), (12975, 13015, -1, 0, 2.1, 199), (13024, 13040, -1, 15, 1.8, 3), (13160, 13200, -1, 8, .8, 2), (13337, 13370, -1, 0, .7, 162), (13380, 13425, -1, 0, .7, 162), (13580, 13620, -1, 0, 2., 165)]
for q in NEWER:
    BARNES = [r for o in BARNES for r in ([o] if o[2] != q[2] or o[1] <= q[0] or o[0] >= q[1] else [(o[0], q[0] - 1, *o[2:])] * (q[0] - o[0] > 4) + [(q[1] + 1, *o[1:])] * (o[1] - q[1] > 4))] + [q]
# what stands along the edge of the road. (route, from, to, side, what): 'clear' = drop the boundaries guessed there, 'bare' = no trees between footway and houses, 'wild' = wood and undergrowth right up to the footway,
# 'lush' = shrubs, hedge and small trees behind a low wall, 'tall' = big trees behind a wall, their crowns over it, 'belt' = a row of tall conifers, 'pier' = white gate piers, (ty, h, seed) = the boundary there is this
EDGES = [('33-in', 2124, 2290, 1, 'clear'), ('33-in', 2124, 2290, -1, 'clear'), ('33-in', 2124, 2290, 1, 'wild'), ('33-in', 2124, 2290, -1, 'wild'), ('33-in', 2320, 2462, 1, 'wild'), ('33-in', 2345, 2462, -1, 'wild'), ('33-in', 2600, 2840, -1, 'wild'), ('33-in', 13622, 13660, -1, 'wild'),
    ('33-in', 1290, 1562, -1, 'bare'), ('33-in', 1538, 1562, 1, 'tall'), ('33-in', 2556, 2776, 1, 'clear'), ('33-in', 2572, 2741, 1, 'ivy'),
    ('33-in', 120, 500, 1, 'lush'), ('33-in', 852, 1152, 1, 'lush'), ('33-in', 152, 570, -1, 'lush'), ('33-in', 680, 762, -1, 'lush'), ('33-in', 904, 1152, -1, 'lush'), ('33-in', 1296, 1602, -1, 'beds'), ('33-in', 348, 500, 1, 'pier'), ('33-in', 300, 562, -1, 'pier'),
    ('33-in', 12625, 13660, -1, 'clear'), ('33-in', 12625, 12700, -1, 'tall'), ('33-in', 12730, 12802, -1, 'lush'), ('33-in', 12905, 12930, -1, 'tall'), ('33-in', 12975, 13040, -1, 'tall'), ('33-in', 13160, 13200, -1, 'lush'), ('33-in', 13337, 13425, -1, 'lush'), ('33-in', 13520, 13570, -1, 'belt'), ('33-in', 13580, 13620, -1, 'tall'),
    ('R68-in', 5970, 6000, 1, (15, .8, 3)), ('R68-in', 5970, 6000, 1, 'lush'), ('R68-in', 6318, 6330, -1, (5, 3., 41)), ('R68-in', 6331, 6352, -1, 'belt'), ('R68-in', 7168, 7182, 1, (8, 1., 2)), ('R68-in', 7176, 7196, -1, 'clear'), ('R68-in', 7176, 7196, -1, 'bare'), ('R68-in', 7368, 7390, 1, (15, 1.4, 3)), ('R68-in', 7368, 7390, 1, 'ivy'), ('R68-in', 7560, 7592, -1, (0, 2.4, 199)),
    ('R68-in', 10794, 10820, 1, 'clear'), ('R68-in', 10794, 10820, 1, 'bare'), ('R68-in', 11570, 11680, -1, (15, 1.8, 3)), ('R68-in', 12150, 12320, -1, (15, 1.8, 3)), ('R68-in', 11980, 12012, -1, (15, 1.8, 3)), ('R68-in', 11980, 12012, -1, 'ivy'), ('R68-in', 12402, 12440, -1, (11, 1.4, 3)), ('R68-in', 12402, 12440, -1, 'lush'),
    ('R68-in', 7455, 7506, -1, (8, 2., 1)), ('R68-in', 7455, 7506, -1, 'tall'), ('R68-out', 12960, 13010, 1, (0, 2., 199)), ('R68-out', 12950, 13010, 1, 'tall')]
# --- from the photographs of 2024 to 2026 along the R68 (survey lists of 30 December): Hampton Court Road, Kew cemetery and Mortlake Road
EDGES += [('R68-in', 420, 450, 1, (1, 1.7, 40)), ('R68-in', 500, 545, 1, (0, 1.2, 41)), ('R68-in', 500, 545, 1, 'tall'), ('R68-in', 560, 600, 1, (15, 1.6, 3)), ('R68-in', 1180, 1480, 1, 'wild'),
    ('R68-in', 1600, 1710, -1, (9, 2.3, 3)), ('R68-in', 1711, 1717, -1, (15, 2.4, 1)), ('R68-in', 1790, 1822, -1, (9, 2.5, 3)), ('R68-in', 1828, 1860, -1, (9, 2.5, 3)), ('R68-in', 1895, 1925, 1, (8, 1.6, 2)),
    ('R68-in', 1972, 2022, -1, (11, 2.4, 53)), ('R68-in', 7950, 7955, -1, (11, 2.4, 0)), ('R68-in', 8618, 8650, -1, (11, 2.5, 2)),
    ('R68-in', 2385, 2404, -1, (0, 2.2, 163)), ('R68-in', 2409, 2450, -1, (0, 2.2, 163)), ('R68-in', 2385, 2450, -1, 'birches'), ('R68-in', 2425, 2450, -1, 'ivy'),
    ('R68-in', 13200, 13420, 1, (9, 1.2, 3)), ('R68-in', 13200, 13620, -1, (1, 2., 50)), ('R68-in', 13200, 13620, -1, 'brick piers'), ('R68-in', 12900, 13130, 1, 'firs'), ('R68-in', 13420, 13800, 1, 'firs')]
# --- Lower Mortlake Road, R68-in 11,400-12,300: trunks seen in street photographs of 2025, spaced by the crowns in the aerial picture (Environment Agency, OGL). (s, metres to the left, species, height by eye)
AVENUE = [(10674, 8, 'small', 6), (11408, 10.4, 'plane', 15), (11422, 9.5, 'plane', 18), (11442, 11, 'plane', 18), (11527, 7.2, 'plane', 15), (11547, 5, 'plane', 13), (11556, 4.5, 'lime', 11), (11613, 9, 'plane', 13), (11692, 9, 'plane', 11), (11787, 6.8, 'plane', 18), (11819, 6.5, 'maple', 9), (11833, 6.5, 'small', 6), (11844, 6.3, 'plane', 17),
    (11901, 6.4, 'plane', 13), (11917, 5.7, 'plane', 15), (11936, 6, 'birch', 9.5), (11951, 6.1, 'plane', 16), (12097, 8.6, 'plane', 16), (12127, 12.7, 'plane', 18), (12174, 5, 'plane', 16), (12209, 7.2, 'plane', 13), (12221, 6.8, 'plane', 14), (12234, 7.5, 'plane', 13), (12246, 8.5, 'plane', 12), (12261, 5.5, 'plane', 15), (12278, 5, 'plane', 12),
    (11524, -20, 'lime', 11), (11570, -18.4, 'evergreen', 9), (11614, -17, 'plane', 15), (11629, -16.5, 'plane', 12), (11641, -15.6, 'plane', 14), (11658, -17.6, 'plane', 13), (11671, -16.6, 'plane', 15), (11706, -16.7, 'plane', 15), (11723, -14.8, 'plane', 14), (11796, -15.8, 'plane', 13), (11804, -15.8, 'plane', 12), (11811, -15.8, 'plane', 13), (11819, -15.8, 'plane', 12), (11831, -16.4, 'plane', 14),
    (11857, -17, 'plane', 15), (11881, -16, 'plane', 13), (11903, -14.8, 'plane', 15), (11969, -17, 'plane', 16), (11997, -17.4, 'cherry', 5.5), (12020, -14.5, 'plane', 15), (12171, -17, 'plane', 15), (12187, -17, 'plane', 14), (12210, -16.5, 'plane', 13), (12221, -16.5, 'maple', 12), (12272, -15, 'plane', 15), (12284, -16, 'plane', 14), (12279, -24, 'conifer', 11)]
ISLAND = [(2092.0, 3858.3, 'lime', 14), (2092.1, 3877.7, 'lime', 13), (2068.6, 3864.7, 'ash', 13), (2071.0, 3861.1, 'ash', 14), (2096.8, 3870.4, 'ash', 14), (2119.1, 3869.4, 'ash', 14), (2106.9, 3866.7, 'ash', 13), (2108.9, 3873.6, 'ash', 14), (2119.3, 3883.5, 'plane', 17), (2075.0, 3874.8, 'cherry', 7), (2080.4, 3875.6, 'cherry', 7), (2081.5, 3856.1, 'cherry', 7), (2085.2, 3874.0, 'cherry', 7.5),
    (2134.9, 3876.0, 'cherry', 7), (2136.8, 3883.8, 'cherry', 7), (2147.5, 3884.8, 'cherry', 6.5), (2151.1, 3883.3, 'cherry', 6.5), (2065.1, 3867.6, 'small', 7)]      # the small wood on Richmond Circus: trees of the map, seen standing in 2021 and 2025
# --- Kew: limes on the south side of the A205 planted since the aerial picture, placed by the directions they are seen in from two or three photographs of 2025; the big plane is at the bus stop.  (x, y, species, height)
SEEN = [(3253, 4193.8, 'plane', 14), (3283, 4200, 'lime', 11), (3321.5, 4215.7, 'maple', 9), (3329.5, 4220.5, 'lime', 10), (3354.5, 4230.3, 'lime', 9), (3402.7, 4237, 'lime', 9.5), (3424, 4247, 'lime', 9), (3446, 4261.7, 'lime', 9), (3463, 4264, 'lime', 11), (3458, 4259.5, 'lime', 10), (3523, 4287.5, 'lime', 11), (3560, 4293.3, 'lime', 8),
    (3579.6, 4304.5, 'maple', 10), (3586, 4305.7, 'maple', 10), (3599.4, 4314.2, 'plane', 10), (3637.6, 4323, 'lime', 9.5), (3655, 4322.4, 'lime', 10), (3667.5, 4325.9, 'lime', 12)]
# --- Mortlake Road, R68-in: old planes cut back to knuckles, crowns grown together again; crowns from the aerial picture, trunks from photographs of 2024.  (s, metres to the left, height)
OLDPLANES = [(14166, 6.2, 12), (14199, 6.3, 13), (14218, 6.4, 13), (14254, 6, 13.5), (14268, 4.5, 13), (14280, 4.5, 13), (14293, 5.3, 13.5), (14307, 4.8, 13), (14325, 5.1, 13.5), (14347, 3.6, 13), (14358, 3.4, 12), (14195, -8.2, 10.5), (14248, -6.8, 13)]
BEDS = [(11630, 11700), (11714, 11840), (11846, 11925), (11975, 12030), (12262, 12300)]      # low evergreens and a dark timber rail between the path at the kerb and the footway, south side
# R68 s 11,330-14,400 measured tree by tree (street photographs, aerial, laser; the source stands in each row): these replace the avenue from 11,400 on, the pollards and the Kew list above
T68 = json.load(open(ROOT + '/tools/survey/trees_r68.json')); AVENUE = [q for q in AVENUE if q[0] < 11400]; OLDPLANES = []; SEEN = []
if os.environ.get('NO_AVENUE'): AVENUE, ISLAND, BEDS = AVENUE[:1], [], []; EDGES = [q for q in EDGES if not (q[0] == 'R68-in' and 11400 < q[1] < 12500)]
# nothing of ours inside or right before the landmark buildings (outlines from the buildings survey, 2026): strips either side of a line, and single plants (x, y, radius)
KEEP_STRIP = [((3129.8, 4210.6), (3135, 4172.4)), ((3130, 4211.6), (3152.3, 4214.1)), ((3151.6, 4216.7), (3124.6, 4213.9)), ((3135.2, 4171.6), (3119.6, 4169.7)), ((3118.0, 4172.7), (3133, 4174.8))]      # footbridge at Manor Circus: its deck and stairs came back as crowns
KEEP_AREA = [((-1122.7, -2520.1), (-1135.2, -2510.2), (-1140.8, -2517.7), (-1128.5, -2527.3)), ((6623, 6071.5), (6640.5, 6057), (6648, 6066), (6645, 6080), (6638, 6087))]      # canopies of the two petrol stations, Hampton Court Road and Castelnau: open tarmac 6 m round them
KEEP_SPOT = [(-624.7, -379.8, 3), (357.1, -231.4, 1.5), (193, -278, 5), (3131.7, 4181.0, 1.5), (3131.6, 4176.4, 1.5), (3160.6, 4172.2, 1.2), (1868.6, 3473.1, 1.2), (1673.5, 3110.1, 1), (1663.4, 3106.6, 1), (1659.3, 3124.6, 1), (1673.2, 3131.9, 1), (1722.5, 3152.4, 3.5)]      # fire station doors, the store at the Quadrant, Tower House, the cinema at Richmond Bridge
CLEAR_VIEW = [((-2088, -1815), (-2094, -1846), (-2089, -1888), (-2112, -1905), (-2150, -1884), (-2180, -1884), (-2176, -1912), (-2140, -1915))]      # Hampton church stands free above its wall (photograph): only trees of the tree survey
KEEP_LINE = [((362, -1), (362, -1.2), 4.),((339, 20.7), (362, -2), 1.6),((-765.8, -2834.1), (-769.7, -2840.1), .6), ((1723.2, 3146.4), (1723.2, 3151.8), 1.)]      # walls stop at the Trophy Gates; plain pavement before the cinema
NEWKERBS = False                                     # tools/survey/manor.json fits the new kerbs at the crossroads: until those are in, only its trees that stand right under both
def shop_yards(f=None):
    """([the ground between each shopfront and the kerb, half a metre wider at each side], [middle of the shops that are houses again])"""
    f = f or ROOT + '/tools/survey/shop_list.json'; A = []
    if not os.path.exists(f): return [], []
    d = json.load(open(f))
    more = os.path.join(os.path.dirname(f), 'keep_clear.json')      # pubs and the like that are not shops but have no front garden
    for q in d['shops'] + (json.load(open(more))['shops'] if os.path.exists(more) else []):
        a, b, n = np.array(q['front'][:2]), np.array(q['front'][2:]), np.array(q['out']); u = (b - a) / (np.hypot(*(b - a)) + 1e-9) * .5; k = max(1.5, q['kerb'])
        A.append(Polygon([a - u - n * .3, b + u - n * .3, b + u + n * k, a - u + n * k]).buffer(0))
    g = os.path.join(os.path.dirname(f), 'shop_corners.json')      # the second street wall and the corner itself of the shops at corners
    if os.path.exists(g): A += [Polygon(z['poly']).buffer(0) for z in json.load(open(g))['zones']]
    return A, [(q['x'], q['y']) for q in d['houses_again']]
class Place:
    def __init__(s):
        w = s.w = World(); s.B = list(w.buildings())
        for m in missing():                                     # the ones OpenStreetMap has and the source lacks
            for p in m['parts']:
                if len(p) > 9 and len(p[9]) >= 6: q = Polygon(xy(p[9])); s.B.append(q if q.is_valid else q.buffer(0))
        for c in json.load(open(ROOT + '/game/assets/riverside_ferry/footprints.json')).values(): s.B += [q for q in (Polygon(xy(np.array(e['q']) * 10)).buffer(0) for e in c if e['h'] > 1.5) if q.area]
        s.B += [Polygon(q) for q in EXTRA]; s.bt = STRtree(s.B); s.links = [(w.tags[l[3]], LineString(xy(l[4]))) for l in w.links.values()]; s.lt = STRtree([g for _, g in s.links])
        try: s.patch = [Polygon(xy(p)).buffer(0) for p in load('game/data/net/patch.json.gz')]
        except Exception: s.patch = []
        s.rd = STRtree(w.spoly + s.patch); s.rpoly = w.spoly + s.patch
        s.routes = shapely.union_all([LineString(xy(r['line'])).simplify(1) for r in w.routes.values()])
        r = json.load(open(os.path.join(ROOT, 'tools/ground_river.json'))); s.river = shapely.union_all([Polygon(xy(p[0]), [xy(h) for h in p[1:]]).buffer(0) for p in r['polys']]); shapely.prepare(s.river)
        s.parks = {n: (k, Polygon(o).buffer(0)) for n, (k, o) in GP.PARKS.items()}; t = load('data/trees.json.gz'); s.raw = [(a / 10, b / 10, t['kinds'][k]) for a, b, k in t['trees']]
        s.fr = []
        for x0, y0, x1, y1, tk, _, shop, _, bd in load('game/data/buildings/fronts.json.gz')['fronts']:
            a, b = np.array([x0, y0]) / 10, np.array([x1, y1]) / 10; t = (b - a) / (np.hypot(*(b - a)) + 1e-9); n = np.array([t[1], -t[0]]) * (tk / 10 + .5); s.fr.append((Point(*(a + b) / 2), Polygon([a - t * .4, b + t * .4, b + t * .4 + n, a - t * .4 + n]).buffer(0), shop, bd))
        z = shapely.union_all([*[Point(q).buffer(1.2) for q in OPEN], LineString(OPEN_ROW).buffer(1.5)]); op = [g for g in s.B if z.contains(g.centroid)]; print('open fronts', len(op), 'of', len(OPEN), '+ row')
        s.yards, homes = shop_yards(); yt = s.yt = STRtree(s.yards)      # which buildings are shops: the list from the map and the photographs (tools/survey/shop_list.json)
        home = STRtree([Point(q) for q in homes]) if homes else None; again = lambda c: home is not None and any(g.distance(c) < 1 and len(home.query(g, 'intersects')) for g in (s.B[i] for i in s.bt.query(c.buffer(1))))
        s.fr = [(c, a, bool(len(yt.query(c.buffer(.6), 'intersects'))) or bool(sh) and not again(c), 'open' if any(g.distance(c) < .7 for g in op) else bd) for c, a, sh, bd in s.fr]
        s.ft = STRtree([q[0] for q in s.fr]); s.out = collections.defaultdict(lambda: dict(t=[], f=[], s=[])); s.pts = collections.defaultdict(list)
        s.sst = STRtree(s.w.sv.strips); s.ras, s.shut = {}, None; s.D68 = LineString(xy(load('game/data/drives.json.gz')['R68-in']['line']))
    # ---- queries
    def road(s, x, y, r=12):
        """(distance to the carriageway, direction to it); negative inside"""
        p = Point(x, y); b = None
        for i in s.rd.query(p.buffer(r)):
            g = s.rpoly[i]
            if g.contains(p): q = shapely.shortest_line(p, g.boundary); d = -q.length
            else: q = shapely.shortest_line(p, g); d = q.length
            if b is None or d < b[0]: b = (d, q.coords[1][0] - x, q.coords[1][1] - y)
        return b
    def foot(s, x, y):
        """metres outside the back edge of the footway (negative on it)"""
        p = Point(x, y); m = 99
        for i in s.lt.query(p.buffer(14)):
            t, g = s.links[i]; hw = t.get('highway')
            if hw in ('service', 'track'): continue
            m = min(m, g.distance(p) - width(t) / 2 - (1.6 if hw == 'living_street' else 2.7 if hw in MAINHW else 2.1))
        for i in s.sst.query(p.buffer(6)): m = min(m, s.w.sv.strips[i].distance(p) - 2.7)      # beside a bay
        return m
    def bdist(s, x, y, r=8):
        p = Point(x, y); m = r
        for i in s.bt.query(p.buffer(r)): m = min(m, s.B[i].distance(p))
        return m
    def near(s, x, y, r):
        cx, cy = int(x // 10), int(y // 10); return any((a - x) ** 2 + (b - y) ** 2 < r * r for i in range(-1, 2) for j in range(-1, 2) for a, b in s.pts[cx + i, cy + j])
    # ---- s 0-8800: what the laser saw in 2022 (tools/nature_air.py) has the last word on whether a tree stands there, how high it is and how wide
    def canopy(s):
        s.can = dict(cut=0, dense={}, maps=[])
        for f, strict in (('canopy_r68', True), ('canopy_r68b', True), *((('canopy_285a', True), ('canopy_285b', True)) if WITH285 else ()), ('canopy_33', False)):      # the 33 through Barnes has no first return of 2022: a council tree the laser does not show may still stand
            if not os.path.exists(f'{ROOT}/data/survey/{f}.json.gz'): continue
            c = load(f'data/survey/{f}.json.gz'); c['top'] = np.frombuffer(base64.b64decode(c['top']), 'u1').reshape(c['h'], c['w']); c['strict'] = strict; s.can['maps'].append(c); s.can['dense'].update({(x, y): d for x, y, d in c['dense']})
    def seen(s, x, y, r=1.8, soft=False):
        """height of what stands here (middle value of the highest returns within 1 m of nine points), None where the survey does not reach"""
        for c in s.can['maps']:
            i, j = int(math.floor(x - c['x0'])), int(math.floor(y - c['y0']))
            if not (3 <= i < c['w'] - 3 and 3 <= j < c['h'] - 3) or c['top'][j, i] == 255: continue
            k = int(r); q = c['top'][j - k:j + k + 1, i - k:i + k + 1]; q = q[q != 255]; h = float(np.median(q)) / 5; return None if soft and not c['strict'] and h < 2.4 else h
        return None
    def side(s, x, y):
        """+1 left of the 33 inbound (or the 285 inbound), -1 right"""
        L = s.D33 if s.D33.distance(Point(x, y)) < 60 else s.D285; d = L.project(Point(x, y)); a, b = L.interpolate(max(0, d - 2)), L.interpolate(d + 2); return 1 if (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) > 0 else -1
    def barnes(s, x, y):
        """the boundary seen in the photos before the house here"""
        if WITH285 and s.b285.contains(Point(x, y)): L, T = s.D285, R285
        elif s.b33.contains(Point(x, y)): L, T = s.D33, BARNES
        else: return None
        d, k = L.project(Point(x, y)), s.side(x, y); return next((q[3:] for q in T if q[2] == k and q[0] <= d < q[1]), None)
    def kin(s, sp, H, r, d, u):
        """species group from the winter laser: a dense crown is evergreen, one it goes through is not"""
        if d is None or H < 6: return sp
        if d > .7 and sp not in ('conifer', 'evergreen'): return 'conifer' if r / H < .24 or H > 13 else 'evergreen'
        if d < .12 and sp in ('conifer', 'evergreen'): return pick([('birch', 2), ('small', 2), ('hornbeam', 1)], u) if r / H < .24 else pick([('maple', 3), ('cherry', 1 if H < 9 else 0), ('ash', 1)], u)
        return sp
    def tree(s, x, y, sp, size, gap=0., wide=None, sure=False):
        if math.hypot(x + 143.1, y - 984.9) < .5: x, y = x + 0.73, y + 0.32          # a street tree close to the path of the R68 outbound: a little further from the kerb
        if not sure and any((x - a) ** 2 + (y - b) ** 2 < 20 for a, b in getattr(s, 'ave', ())): return False      # that tree stands already, where the photograph has it
        top = s.seen(x, y, soft=True)
        if top is not None and wide is None and not sure:      # sure = seen in a photograph
            if top < 2.4: s.can['cut'] += 1; return False
            size = min(size, max(.35, top * 1.08 / SH[sp]))
        if gap and s.near(x, y, gap) or s.sv.bare.contains(Point(x, y)) or any((x - a) ** 2 + (y - b) ** 2 < r * r for a, b, r in GONE) or not sure and any((x - a) ** 2 + (y - b) ** 2 < (r + .1) ** 2 for a, b, r, _ in T68['drop']): return False
        q = s.road(x, y, 9); brg, kd = -1, 0
        if q and q[0] > 0: brg = int(round((math.atan2(q[2], q[1]) % (2 * math.pi)) / (2 * math.pi) * 256)) % 256; kd = int(round(q[0] * 10))
        s.crowns.append((x, y, min(wide * 1.1, SW[sp] * size * 1.45) if wide else SW[sp] * size * .92)); s.pts[int(x // 10), int(y // 10)].append((x, y)); cx, cy = math.floor(x / 250), math.floor(y / 250); s.out[f'{cx}_{cy}']['t'].append([round((x - cx * 250) * 10), round((y - cy * 250) * 10), SP[sp], int(size * 100), int(hsh(x * 10, y * 10) * 256), brg, kd] + ([int(100 * min(1.45, max(.5 if sure else .8, wide * 1.15 / (SW[sp] * size))))] if wide else [])); return True
    def at68(s, d, o):
        a, b = s.DR.interpolate(d - .5), s.DR.interpolate(d + .5); return a.x + (b.x - a.x) / 2 + (a.y - b.y) * o, a.y + (b.y - a.y) / 2 + (b.x - a.x) * o
    def avenue(s):
        s.DR = LineString(xy(load('game/data/drives.json.gz')['R68-in']['line'])); s.ave = []; bad = []
        for d, o, sp, h in AVENUE:
            for k in range(26):                                            # off the carriageway, off the houses: outwards, then back
                p = s.at68(d, o + math.copysign((k + 1) // 2 * .5 * (1 if k % 2 else -1), o)); q = s.road(*p, 8)
                if (not q or q[0] >= 2.2) and s.bdist(*p) > 1.2: break
            else: bad.append(d); continue
            if s.tree(*p, sp, h / SH[sp], sure=True): s.ave.append(p); s.kn[int(p[0] // 10), int(p[1] // 10)].append(p)
            else: bad.append(d)
        m = 0      # the same for streets with the trees close to the kerb
        for x, y, sp, h in [(*q, sp, h) for q0, o, h in OLDPLANES for q, sp in [(s.at68(q0, o), 'pollard')]] + SEEN:
            for k in range(14):
                q = s.road(x, y, 8)
                if (not q or q[0] >= 1.) and s.bdist(x, y) > 1.: break
                if q and q[0] < 1.: l = math.hypot(q[1], q[2]) + 1e-9; d = (1.05 - q[0]) * (-1 if q[0] > 0 else 1); x += q[1] / l * d; y += q[2] / l * d
                else: l = math.hypot(q[1], q[2]) + 1e-9 if q else 1; x += (q[1] / l if q else 0) * .3; y += (q[2] / l if q else 0) * .3
            else: bad.append((round(x), round(y))); continue
            if s.tree(x, y, sp, h / SH[sp], wide=SW[sp] * h / SH[sp] * 1.12 if sp == 'pollard' else None, sure=True): s.ave.append((x, y)); s.kn[int(x // 10), int(y // 10)].append((x, y)); m += 1
            else: bad.append((round(x), round(y)))
        print('Kew and Mortlake Road', m, 'of', len(SEEN) + len(OLDPLANES))
        for x, y, sp, h, w, *_ in T68['add']:
            plum = sp in ('plum', 'beech'); sp = {'plum': 'cherry', 'beech': 'maple'}.get(sp, sp)      # purple leaves: a ninth number in the row
            if s.tree(x, y, sp, h / SH[sp], wide=w / 2.3, sure=True): plum and s.out[f'{math.floor(x / 250)}_{math.floor(y / 250)}']['t'][-1].append(1); s.ave.append((x, y)); s.kn[int(x // 10), int(y // 10)].append((x, y))
        n = 0; r = np.random.default_rng(9)
        for x, y, sp, h in ISLAND:
            q = s.road(x, y, 6)
            if q and q[0] < 1.8:                                           # a step in from the kerb
                l = math.hypot(q[1], q[2]) + 1e-9; k = (1.8 - q[0]) * (-1 if q[0] > 0 else 1); x += q[1] / l * k; y += q[2] / l * k
            if s.tree(x, y, sp, h / SH[sp], sure=True): s.ave.append((x, y)); s.kn[int(x // 10), int(y // 10)].append((x, y)); n += 1
            for _ in range(4):                                             # the shrubs under them
                a, b = x + r.uniform(-3.5, 3.5), y + r.uniform(-3.5, 3.5)
                if (s.road(a, b, 4) or [9])[0] > 1.8: cx, cy = math.floor(a / 250), math.floor(b / 250); s.out[f'{cx}_{cy}']['s'].append([round((a - cx * 250) * 10), round((b - cy * 250) * 10), [5, 6, 1, 7][int(r.integers(0, 4))], int(r.uniform(9, 19)), int(r.integers(0, 256))])
        print('avenue', len(s.ave) - n - m, 'of', len(AVENUE), 'no place at', bad, '| island', n)
    def rails(s):
        n = m = 0; r = np.random.default_rng(5)
        def lay(P):
            g = LineString(P).simplify(.12)
            for a in np.arange(0, g.length, 38):
                P = np.array(shapely.ops.substring(g, a, min(a + 38, g.length)).coords)
                if len(P) > 1 and g.length > 3: c = P.mean(0); cx, cy = math.floor(c[0] / 250), math.floor(c[1] / 250); s.out[f'{cx}_{cy}']['f'].append([10, 5, 2] + [int(round((v - (cx if i % 2 == 0 else cy) * 250) * 10)) for i, v in enumerate(P.ravel())])
        for a, b in BEDS:
            P = []; last = None
            for d in np.arange(a, b, 1.):
                o = next((o for o in np.arange(-8, -22, -.2) if (q := s.road(*s.at68(d, o), 6)) and q[0] >= 1.7), None)
                if o is None or last is not None and abs(o - last) > .7: lay(P) if len(P) > 1 else 0; P = []; last = o; continue
                last = o; P.append(s.at68(d, o)); n += 1
                for j in range(3):
                    p = s.at68(d + r.uniform(-.5, .5), o - r.uniform(.5, 2.3)); h = r.uniform(.4, .9)
                    if s.bdist(*p, 3) < 1.6 or (s.road(*p, 3) or [9])[0] < 1.6: continue
                    cx, cy = math.floor(p[0] / 250), math.floor(p[1] / 250); s.out[f'{cx}_{cy}']['s'].append([round((p[0] - cx * 250) * 10), round((p[1] - cy * 250) * 10), [1, 5, 7, 1, 8][int(r.integers(0, 5))], int(h * 10), int(r.integers(0, 256))]); m += 1
            if len(P) > 1: lay(P)
        print('timber rail', n, 'm, low evergreens', m)
    # ---- what the photos and the map show comes first; guesses keep away from it
    def known(s):
        s.crowns = []; s.sv = Survey(s); s.kn = collections.defaultdict(list); n = moved = 0; s.canopy(); own = {}; s.avenue()
        if s.can:                                                       # each tree in a photo gets the measured tree that fits it best; a place read from a photo can be some metres out
            at = [(t, t['trunk'] if isinstance(t.get('trunk'), list) else (t['x'], t['y'])) for t in load('data/survey/trees.json.gz')['trees'] if s.seen(t['x'], t['y']) is not None]; q = []
            for i, (x, y, sp, H) in enumerate(s.sv.trees):
                if s.seen(x, y) is not None: q += [(d + .3 * abs(t['h'] - H), i, j, d) for j, (t, p) in enumerate(at) for d in [min(math.hypot(p[0] - x, p[1] - y), math.hypot(t['x'] - x, t['y'] - y))] if d < 9]
            took = set()
            for _, i, j, d in sorted(q):
                if i not in own and j not in took: own[i] = at[j] + (d,); took.add(j)
        for i, (x, y, sp, H) in enumerate(s.sv.trees):
            wide = None
            if i in own:
                t, p, d = own[i]; H, wide = t['h'], t['r']; sp = s.kin(sp, H, wide, s.can['dense'].get((t['x'], t['y'])), hsh(x * 10, y * 10, 5))
                if d > 2.5: x, y = p; moved += 1
            q = s.road(x, y); clear = RAD[sp] + .3
            for _ in range(3):
                if not q or q[0] >= clear or (abs(q[1]) + abs(q[2])) < 1e-6: break
                l = math.hypot(q[1], q[2]); sg = -1 if q[0] > 0 else 1; m = clear - q[0] + .02; x += sg * q[1] / l * m; y += sg * q[2] / l * m; q = s.road(x, y)
            if q and q[0] < clear - .1 or s.bdist(x, y) < .35: continue
            n += s.tree(x, y, sp, min(1.7, max(.4, H / SH[sp])), 0, wide); s.kn[int(x // 10), int(y // 10)].append((x, y))
        # crowns measured from the air (laser, 2022): real place and height for every tree within 120 m of the R68, gardens included
        s.air = collections.defaultdict(list); a = [t for f in ('trees', 'trees_33', *(('trees_285a', 'trees_285b') if WITH285 else ())) if os.path.exists(f'{ROOT}/data/survey/{f}.json.gz') for t in load(f'data/survey/{f}.json.gz')['trees']]; m = 0; s.airn = bool(a); s.D33 = LineString(xy(load('game/data/drives.json.gz')['33-in']['line'])); s.D285 = LineString(xy(load('game/data/drives.json.gz')['285-in']['line'])); e285 = [shapely.ops.substring(s.D285, 890, 3120), shapely.ops.substring(s.D285, 6310, 8531)]; s.b285 = shapely.union_all([shapely.ops.substring(s.D285, 1380, 3112), shapely.ops.substring(s.D285, 6460, 8480)]).buffer(30, cap_style='flat'); shapely.prepare(s.b285); s.airz = shapely.union_all([s.sv.L.buffer(118), shapely.ops.substring(s.D33, 0, 2450).buffer(43), *[e.buffer(43) for e in e285 if WITH285]]); s.b33 = shapely.union_all([shapely.ops.substring(s.D33, 0, 1660).buffer(40), *[shapely.ops.substring(s.D33, a, b).buffer(24, cap_style='flat') for a, b in MORE33]]); shapely.prepare(s.b33); shapely.prepare(s.airz)
        for t in sorted(a, key=lambda t: -t['h']):
            tr = t.get('trunk'); x, y = tr[:2] if isinstance(tr, list) else (t['x'], t['y']); H, w = t['h'], t['r']; s.air[int(x // 10), int(y // 10)].append((x, y))
            if H < 3.6 or t['conf'] < .6 or (w / H < .1 and 'street_tree' not in t) or s.isknown(x, y, min(6, max(2.6, w * .8))): continue
            u = hsh(x * 10, y * 10, 5); k = t.get('street_tree'); fat = w / H
            sp = pick(MAP[k], hsh(x // 160, y // 160, 3) if k in ('Plane', 'Lime') else u) if k in MAP else pick([('conifer', 3), ('birch', 1.5), ('small', 1), ('evergreen', 1)], u) if fat < .17 else pick([('small', 3), ('cherry', 3), ('evergreen', 3), ('birch', 1)], u) if H < 7 else pick([('maple', 3), ('ash', 2), ('lime', 2), ('birch', 2), ('hornbeam', 1.5), ('evergreen', 1), ('conifer', .8)], u) if H < 13 else pick([('ash', 3), ('lime', 3), ('plane', 2), ('oak', 2), ('chestnut', 1.5), ('maple', 1)], u)
            if H >= 12 and k not in MAP and math.hypot(x - XR[0], y - XR[1]) < 72: sp = pick([('plane', 5), ('lime', 3), ('conifer', 1.2)], u)      # the crossroads: churchyard planes, limes and cedars (Commons 110246645, 141413837, 141438165)
            z = s.can and s.seen(t['x'], t['y']) is not None
            if z and 'dry' not in t: sp = s.kin(sp, H, w, s.can['dense'].get((t['x'], t['y'])), u)
            if s.b33.contains(Point(x, y)) and s.D33.distance(Point(x, y)) < 16 and 1285 < s.D33.project(Point(x, y)) < 1575 and s.side(x, y) > 0: sp = 'plane'      # the old planes along Barnes Common (Mapillary 2066533500648912, 2702561636805336)
            sp = next((k for a_, b_, r, k in KIND if (x - a_) ** 2 + (y - b_) ** 2 < r * r), sp)
            q = s.road(x, y); clear = RAD[sp] + .4
            if q and q[0] < clear:
                if abs(q[1]) + abs(q[2]) < 1e-6 or q[0] < -4: continue      # only a crown over the road; its trunk is somebody else's
                l = math.hypot(q[1], q[2]); sg = -1 if q[0] > 0 else 1; g_ = clear - q[0] + .05; x += sg * q[1] / l * g_; y += sg * q[2] / l * g_; q = s.road(x, y)
                if q and q[0] < clear - .1: continue
            if s.bdist(x, y) < .4 + RAD[sp]: continue
            m += s.tree(x, y, sp, min(1.8, max(.35, H / SH[sp])), 0, w if z else None); s.kn[int(x // 10), int(y // 10)].append((x, y))
        print('trees measured from the air', m, 'of', len(a), '| photo trees matched', len(own), 'moved', moved); n = 0
        for i in range(-26, 27):                                          # and what the laser saw as one canopy: yew and holly under them, behind the hedges of the churchyard and the arts centre
            for j in range(-26, 27):
                x, y = XR[0] + i * 2.6 + hsh(i, j, 61) * 1.8, XR[1] + j * 2.6 + hsh(i, j, 62) * 1.8; q = s.road(x, y, 16)
                if not (x < 414 and y > -152 or 412 < x < 456 and y < -144) or math.hypot(x - XR[0], y - XR[1]) > 58 or not q or not 4 < q[0] < 15 or s.foot(x, y) < 1.1 or s.bdist(x, y) < 3 or hsh(i, j, 63) > .5: continue
                n += s.tree(x, y, pick([('evergreen', 6), ('small', 2), ('conifer', 1)], hsh(i, j, 64)), .5 + .4 * hsh(i, j, 65), 2.3); s.kn[int(x // 10), int(y // 10)].append((x, y))
        print('undergrowth at the crossroads', n); n = 0
        for LN, d in [(s.D33, d) for d in np.arange(1640, 2450, 4.2)] + [(s.D68, d) for a, b in ((1116, 1722), (8930, 9060), (9305, 9800), (10400, 10445), (12890, 13800)) for d in np.arange(a, b, 4.2)] + [(s.D285, d) for a, b in ((1690, 2130), (2700, 3112), (7850, 8430)) if WITH285 for d in np.arange(a, b, 4.2)]:      # Barnes Common and Station Road, and Hampton Court Road between the two parks (Mapillary, RyanBush, 2026: woods on both sides): thickets wherever the laser saw something over head height
            a_, b_ = LN.interpolate(d - 1), LN.interpolate(d + 1); nx, ny = (a_.y - b_.y) / 2, (b_.x - a_.x) / 2
            for o in np.arange(-25, 26, 4.2):
                x, y = a_.x + nx * o + hsh(d, o, 81) * 2.6 - 1.3, a_.y + ny * o + hsh(d, o, 82) * 2.6 - 1.3; h = s.seen(x, y); q = s.road(x, y, 16)
                if not h or h < 2.4 or s.foot(x, y) < 1.3 or s.bdist(x, y) < 3 or q and q[0] < 2.6 or s.isknown(x, y, 2.7) or LN is s.D68 and 8900 < d < 9900 and hsh(d, o, 85) > .35: continue
                sp = pick([('small', 4), ('evergreen', 2), ('maple', 1.5), ('birch', 1)] if h < 7 else [('ash', 2), ('maple', 2), ('birch', 2), ('small', 1)], hsh(d, o, 83)); n += s.tree(x, y, sp, max(.35, min(1.5, h / SH[sp])), 2.6); s.kn[int(x // 10), int(y // 10)].append((x, y))
        m = n
        for a, b, sg in WOOD33:
            for d in np.arange(a, b, 3.6):
                a_, b_ = s.D33.interpolate(d - 1), s.D33.interpolate(d + 1); nx, ny = (a_.y - b_.y) / 2 * sg, (b_.x - a_.x) / 2 * sg
                for o in np.arange(8.5, 25, 3.8):
                    x, y = a_.x + nx * o + hsh(d, o, 81) * 2.2 - 1.1, a_.y + ny * o + hsh(d, o, 82) * 2.2 - 1.1; q = s.road(x, y, 16); f = s.foot(x, y)
                    if f < 1.3 or s.bdist(x, y) < 3 or q and q[0] < 2.6 or s.isknown(x, y, 2.5) or s.behind(x, y) not in (7, 8, 9, 10, 11): continue
                    h = 4.5 + 4.5 * hsh(d, o, 84) if f < 6 else 7 + 4 * hsh(d, o, 84); sp = pick([('small', 4), ('evergreen', 2), ('maple', 1.5), ('birch', 1)] if h < 7 else [('ash', 2), ('maple', 2), ('birch', 1), ('small', 1)], hsh(d, o, 83)); n += s.tree(x, y, sp, max(.35, min(1.5, h / SH[sp])), 2.5); s.kn[int(x // 10), int(y // 10)].append((x, y))
        for d, o, h in AIR33:
            a_, b_ = s.D33.interpolate(d - .5), s.D33.interpolate(d + .5); x, y = a_.x + (a_.y - b_.y) * o, a_.y + (b_.x - a_.x) * o; sp = ('small', 'maple', 'evergreen')[int(d) % 3]; n += s.tree(x, y, sp, h / SH[sp], 2.) if s.bdist(x, y) > 1.6 and s.foot(x, y) > .8 else 0
        print('thickets beside the road', m, '| 33 west of Barnes', n - m)
        s.fill()
        for ty, h, sd, P in s.sv.lines:
            g = LineString(P).difference(shapely.union_all([s.rpoly[i].buffer(.4) for i in s.rd.query(LineString(P).buffer(1))] + [q.buffer(.3) for i in s.bt.query(LineString(P).buffer(1.6)) for q in getattr(LineString(P).intersection(s.B[i].buffer(1.5)), 'geoms', [LineString(P).intersection(s.B[i].buffer(1.5))]) if q.length > 3] or [Polygon()]))      # not where a building stands right behind: that is its own wall
            for l in getattr(g, 'geoms', [g]):
                if l.geom_type != 'LineString' or l.length < .5: continue
                for a in np.arange(0, l.length, 40):                       # short runs, so each lands in its own cell
                    c = shapely.ops.substring(l, a, min(l.length, a + 40)); m = c.interpolate(.5, normalized=True); cx, cy = math.floor(m.x / 250), math.floor(m.y / 250)
                    if c.length > .4: s.out[f'{cx}_{cy}']['f'].append([ty, int(round(h * 10)), sd] + [int(round((v - (cx if i % 2 == 0 else cy) * 250) * 10)) for i, v in enumerate(np.array(c.coords).ravel())])
        for x, y, k, z, u in s.sv.beds: cx, cy = math.floor(x / 250), math.floor(y / 250); s.out[f'{cx}_{cy}']['s'].append([round((x - cx * 250) * 10), round((y - cy * 250) * 10), k, int(z * 10), u])
        print('planted from photos', len(s.sv.beds))
        s.kl = shapely.union_all([LineString(P) for *_, P in s.sv.lines]) if s.sv.lines else Polygon(); shapely.prepare(s.kl); print('known trees', n, 'of', len(s.sv.trees))
    def fill(s):
        """wherever the laser saw a crown and nothing stands yet, a tree of that height: the tallest first, each taking the ground its crown covers"""
        n = lost = flat = 0; dirs = [(math.cos(a), math.sin(a)) for a in np.arange(0, 6.28, .7854)]
        for c in s.can['maps']:
            X0, Y0, W, H = c['x0'], c['y0'], c['w'], c['h']; h = np.where(c['top'] == 255, 0, c['top'] / 5.); free = np.ones((H, W), bool)
            def win(x, y, r): return max(0, int(x - r - X0)), min(W, int(x + r - X0) + 2), max(0, int(y - r - Y0)), min(H, int(y + r - Y0) + 2)
            def disc(x, y, r):
                a, b, e, f = win(x, y, r)
                return None if a >= b or e >= f else ((slice(e, f), slice(a, b)), (np.arange(a, b)[None] + X0 + .5 - x) ** 2 + (np.arange(e, f)[:, None] + Y0 + .5 - y) ** 2 < r * r)
            for i in s.bt.query(box(X0, Y0, X0 + W, Y0 + H)):
                g = s.B[i].buffer(1.6); a, e, b, f = g.bounds; a, b, e, f = max(0, int(a - X0)), min(W, int(b - X0) + 1), max(0, int(e - Y0)), min(H, int(f - Y0) + 1)
                if a < b and e < f: gx, gy = np.meshgrid(np.arange(a, b) + X0 + .5, np.arange(e, f) + Y0 + .5); free[e:f, a:b] &= ~shapely.contains_xy(g, gx, gy)
            for x, y, r in s.crowns:
                q = disc(x, y, r) if X0 - 9 < x < X0 + W + 9 and Y0 - 9 < y < Y0 + H + 9 else None
                if q: free[q[0]] &= ~q[1]
            rough = np.abs(ndi.laplace(h)); h = np.where((h > 32) | (h < 3.6), 0, h); left = ndi.binary_opening((h > 0) & free, np.ones((3, 3))); J, I = np.nonzero(left)      # masts, wires and lamp posts are too thin to stay
            for k in np.argsort(-h[J, I]):
                j, i = J[k], I[k]
                if not left[j, i]: continue
                x, y = X0 + i + .5, Y0 + j + .5; t = h[j, i]; r = min(6., max(1.7, t * .3)); w, m = disc(x, y, r); m = m & left[w]; left[j, i] = False
                if m.sum() < max(5, 1.1 * r * r): continue
                if np.median(rough[w][m]) < .5: left[w] &= ~m; flat += 1; continue      # even on top: a roof the map does not have (roofs .4, crowns 1.1 in the middle)
                e, f = np.nonzero(m); x, y = X0 + w[1].start + f.mean() + .5, Y0 + w[0].start + e.mean() + .5; t = float(np.percentile(h[w][m], 80)); u = hsh(x * 10, y * 10, 91); at = None
                sp = pick([('conifer', 2), ('evergreen', 2), ('small', 3), ('birch', 1), ('cherry', 1)], u) if t < 6.5 else pick([('maple', 3), ('lime', 2), ('birch', 2), ('hornbeam', 1.5), ('ash', 1.5), ('evergreen', 1), ('conifer', .6)], u) if t < 12 else pick([('lime', 3), ('plane', 3), ('oak', 2.5), ('ash', 2), ('chestnut', 1.5), ('maple', 1)], u)
                for d in (0, .35, .7, 1.05):                                # the trunk may stand to one side of what is left of the crown
                    for a, b in dirs if d else [(0, 0)]:
                        px, py = x + a * d * r, y + b * d * r; q = s.road(px, py, 9)
                        if (not q or q[0] > RAD[sp] + .6) and s.foot(px, py) > .7 and s.bdist(px, py) > 1.2 + RAD[sp] and not s.near(px, py, 1.7) and not s.river.contains(Point(px, py)): at = px, py; break
                    if at: break
                left[w] &= ~m
                if not at: lost += 1; continue
                if s.tree(*at, sp, min(1.7, max(.35, t / SH[sp])), 0, r): n += 1; s.kn[int(at[0] // 10), int(at[1] // 10)].append(at)
                else: lost += 1
        print('crowns the laser saw and nothing stood for: planted', n, 'no place for a trunk', lost, 'roofs passed over', flat)
    def isknown(s, x, y, r): cx, cy = int(x // 10), int(y // 10); return any((a - x) ** 2 + (b - y) ** 2 < r * r for i in range(-1, 2) for j in range(-1, 2) for a, b in s.kn[cx + i, cy + j])
    # ---- the borough survey, nudged clear of traffic, doors and walls
    def street(s):
        n = lost = 0
        for x, y, k in s.raw:
            if s.routes.distance(Point(x, y)) > 420: continue
            if s.isknown(x, y, 6.5 if s.sv.zonel.distance(Point(x, y)) < 16 else 4.5): continue
            blk = hsh(x // 160, y // 160, 3); sp = pick(MAP[k], blk if k in ('Plane', 'Lime') else hsh(x * 10, y * 10, 5)); r = RAD[sp]
            q = s.road(x, y); clear = r + .42
            for _ in range(3):
                if not q or q[0] >= clear or (abs(q[1]) + abs(q[2])) < 1e-6: break
                l = math.hypot(q[1], q[2]); sg = -1 if q[0] > 0 else 1; m = clear - q[0] + .02; x += sg * q[1] / l * m; y += sg * q[2] / l * m; q = s.road(x, y)
            if q and q[0] < clear - .1: lost += 1; continue
            bd = s.bdist(x, y)
            if bd < .5 + r: lost += 1; continue
            if sp in ('conifer', 'evergreen') and s.foot(x, y) < 1.2: sp = 'small'
            f = hsh(x * 7, y * 3); size = .74 + .36 * f
            if bd < 3.5 and sp in ('plane', 'oak', 'chestnut'): sp = 'pollard' if sp == 'plane' else 'maple'
            if sp in ('plane', 'oak', 'chestnut', 'lime', 'ash') and bd < 6: size *= .8
            n += s.tree(x, y, sp, size, 1.6)
        print('street trees', n, 'dropped', lost, '| nothing seen by the laser', s.can and s.can['cut'])
    def scatter(s, g, per, kinds, gap, seed, size=(.8, 1.15), fmin=1.5, bmin=4.):
        """per = m2 a tree"""
        if g.is_empty: return 0
        r = np.random.default_rng(seed); x0, y0, x1, y1 = g.bounds; n = int((x1 - x0) * (y1 - y0) / per); X = r.uniform(x0, x1, n); Y = r.uniform(y0, y1, n); ok = shapely.contains_xy(g, X, Y); k = 0
        for x, y in zip(X[ok], Y[ok]):
            if s.routes.distance(Point(x, y)) > 420 or s.river.contains(Point(x, y)) or s.foot(x, y) < fmin or s.bdist(x, y) < bmin: continue
            h = s.seen(x, y)
            if h is not None and h < 2.4: continue
            q = s.road(x, y)
            if q and q[0] < 2: continue
            k += s.tree(x, y, pick(kinds, float(r.random())), float(r.uniform(*size)), gap)
        return k
    def row(s, line, off, step, sp, size, seed):
        r = np.random.default_rng(seed); k = 0; g = line.parallel_offset(abs(off), 'left' if off > 0 else 'right') if off else line
        for g in getattr(g, 'geoms', [g]):
            for d in np.arange(step / 2, g.length, step):
                p = g.interpolate(d); x, y = p.x + r.normal(0, .25), p.y + r.normal(0, .25)
                if s.routes.distance(Point(x, y)) > 420 or s.foot(x, y) < .7 or s.bdist(x, y) < 3 or s.river.contains(Point(x, y)): continue
                q = s.road(x, y)
                if q and q[0] < 1.2: continue
                k += s.tree(x, y, sp, float(r.uniform(*size)), 4)
        return k
    def parks_(s):
        LL = lambda *p: LineString([((a + .3303651730674809) * 69288.23952559766, (b - 51.43007020084984) * 111319.49079327358) for a, b in p]); n = 0
        # Chestnut Avenue, Bushy Park: the drive from Teddington Gate down to the Diana fountain and Hampton Court Gate, four rows either side in Wren's plan, here three
        av = LL((-.3352, 51.4215), (-.3357, 51.4100), (-.3360, 51.4062))
        for o in (11, 24, 37): n += s.row(av, o, 12.5, 'chestnut' if o < 30 else 'lime', (.95, 1.15), o) + s.row(av, -o, 12.5, 'chestnut' if o < 30 else 'lime', (.95, 1.15), -o + 99)
        big = [('oak', 4), ('lime', 2), ('chestnut', 2), ('plane', 1), ('ash', 1), ('birch', .6)]; green = [('plane', 3), ('lime', 3), ('chestnut', 2), ('maple', 2), ('oak', 1)]
        for i, (nme, (k, g)) in enumerate(s.parks.items()):
            edge = g.difference(g.buffer(-14)); c = s.scatter(edge, 95 if k == 'park' else 120, big if k == 'park' else green, 7, 100 + i, (.85, 1.2)) + s.scatter(g.buffer(-14), 620 if k == 'park' else 1900, big if k == 'park' else green, 11, 200 + i, (.9, 1.25)); print('  ', nme, c); n += c
        f = ROOT + '/tools/ground_barnes.json'                             # the woods of Barnes Common and Barn Elms as the map has them, as far as one sees from the 33; beside the road the laser decides
        if os.path.exists(f):
            z = s.D33.buffer(170); k = 0
            for i, (kind, q) in enumerate(json.load(open(f))['areas']):
                if kind != 'ROUGH': continue
                g = Polygon([(a / 10, b / 10) for a, b in zip(q[::2], q[1::2])]).buffer(0).intersection(z)
                k += s.scatter(g, 38, [('ash', 2), ('oak', 1.5), ('birch', 2), ('maple', 2), ('small', 2), ('hornbeam', 1)], 4.6, 900 + i, (.55, 1.05))
            print('woods of Barnes', k); n += k
        # the riverside: willows and planes on both banks
        bank = s.river.buffer(11).difference(s.river.buffer(2.5)).difference(box(500, -60, 600, 0));      # not at the Ferry Road slipway: they hid the bridge
        n += s.scatter(bank, 130, [('willow', 4), ('plane', 2), ('ash', 2), ('maple', 1), ('small', 1)], 8, 7, (.75, 1.1), 1.5, 5); print('parks and river', n)
    def keys(s): return set(load('data/buildings.json.gz')['cells']) | {m['cell'] for m in missing()}
    def gardens(s):
        """back gardens: whatever ground lies behind houses, seen over and between the roofs"""
        r = np.random.default_rng(11); n = 0; inpark = shapely.union_all([g for _, g in s.parks.values()]); shapely.prepare(inpark); cells = s.keys()
        for key in sorted(cells):
            cx, cy = map(int, key.split('_')); 
            for x, y in np.column_stack([cx * 250 + r.uniform(0, 250, 330), cy * 250 + r.uniform(0, 250, 330)]):
                if inpark.contains(Point(x, y)) or s.river.contains(Point(x, y)) or s.foot(x, y) < 2.5 or s.airz.contains(Point(x, y)) and s.airn or s.isknown(x, y, 7) or s.sv.zonel.distance(Point(x, y)) < 11.5: continue
                b = s.bdist(x, y, 24)
                if b < 2.6 or b > 22: continue
                q = s.road(x, y)
                if q and q[0] < 2.5: continue
                big = b > 6; k = pick([('birch', 2), ('small', 3), ('cherry', 2), ('evergreen', 2.5), ('conifer', 2), ('maple', 1.5), ('ash', 1.5 * big), ('oak', .7 * big), ('lime', .8 * big), ('willow', .15 * big)], float(r.random())); n += s.tree(x, y, k, float(r.uniform(.6, 1.05)), 5.5)
        print('garden trees', n)
    # ---- front boundaries, same plots as ground_bake.Bake.cell
    def fronts(s, cx, cy):
        b = (cx * 250 - 32, cy * 250 - 32, cx * 250 + 282, cy * 250 + 282); BB = box(*b); S = s.w.surface(b); P = [p for p in s.patch if p.intersects(BB)]; S = shapely.union_all([S, *P], grid_size=.01) if P else S
        near = [s.links[i] for i in s.lt.query(BB) if s.links[i][0].get('highway') not in ('service', 'track')]; SK = S.buffer(.15)
        if not near: return
        F = shapely.union_all([g.buffer(width(t) / 2 + (1.6 if t.get('highway') == 'living_street' else 2.7 if t.get('highway') in MAINHW else 2.1), quad_segs=6) for t, g in near]); bi = [s.B[i] for i in s.bt.query(BB)]
        if not bi: return
        SV = shapely.union_all([g.buffer(width(t) / 2 + .3) for t, g in (s.links[i] for i in s.lt.query(BB)) if t.get('highway') in ('service', 'track')] or [Polygon()]); block = shapely.union_all([SK, SV]); shapely.prepare(block); BU = shapely.union_all(bi); shapely.prepare(BU)
        main = [(t, g) for t, g in near if t.get('highway') in MAINHW]; Z = shapely.union_all([g.buffer(width(t) / 2 + 4.6) for t, g in main]) if main else Polygon()
        if main: T = shapely.union_all([F, BU]).buffer(3, quad_segs=2).buffer(-3.05, quad_segs=2).intersection(Z); F = shapely.union_all([F, *[p for p in polys(T.buffer(-.2).buffer(.2)) if p.area > 3]])
        FE = F.boundary; used = F.union(SK); shapely.prepare(F); o = s.out[f'{cx}_{cy}']; rel = lambda p: [round((p[0] - cx * 250) * 10), round((p[1] - cy * 250) * 10)]
        fr = [s.fr[i] for i in s.ft.query(BB)]; FC = shapely.union_all([a for *_, a, sh, _ in fr if sh] + [s.yards[i] for i in s.yt.query(BB)] or [Polygon()]); shapely.prepare(FC)      # shop forecourts stay open
        for g in sorted(bi, key=lambda g: (round(g.centroid.x, 1), round(g.centroid.y, 1))):
            if g.area < 38 or g.area > 900: continue
            c = g.centroid; d = g.distance(F); own = [s.fr[i] for i in s.ft.query(g.buffer(1)) if g.distance(s.fr[i][0]) < .7]
            if any(o_[2] for o_ in own): continue
            say = next((o_[3] for o_ in own if o_[3]), ''); bn = None if say == 'open' else s.barnes(c.x, c.y); say, bn = ('open', None) if bn and bn[0] == 'open' else (say, bn)      # a surveyed boundary beats the guess
            if not .4 < d < 15: continue
            mr = np.array(g.minimum_rotated_rectangle.exterior.coords)[:4]; q = shapely.shortest_line(c, FE); e = np.array(q.coords[1]) - np.array([c.x, c.y]); e /= np.hypot(*e) + 1e-9
            m = [(mr[k] + mr[(k + 1) % 4]) / 2 - [c.x, c.y] for k in range(4)]; k = max(range(4), key=lambda k: m[k] @ e / np.hypot(*m[k])); a, bb = mr[k], mr[(k + 1) % 4]; f = m[k] / np.hypot(*m[k])
            st = [p for p in polys(Polygon([a - f, bb - f, bb + f * (d + 4), a + f * (d + 4)]).difference(used)) if p.area > 4 and p.distance(g) < .3]
            if not st: continue
            p = st[0].simplify(.05); used = used.union(p); h = hsh(c.x * 10, c.y * 10); ctr = p.centroid
            if not (cx * 250 <= ctr.x < cx * 250 + 250 and cy * 250 <= ctr.y < cy * 250 + 250) or d < 1.5: continue
            drive = (h < .46) if g.area <= 300 else h < .5; edge = p.exterior.intersection(F.buffer(.12)); edge = shapely.line_merge(edge) if edge.geom_type == 'MultiLineString' else edge
            runs = [l for l in getattr(edge, 'geoms', [edge]) if l.geom_type == 'LineString' and l.length > 1.6]
            if not runs: continue
            l = max(runs, key=lambda l: l.length); t = np.array([-f[1], f[0]]); v = np.array(l.coords)[-1] - np.array(l.coords)[0]
            if v @ t > 0: l = l.reverse()                                  # left to right seen from the road, which is along -t
            # neighbours share a style more often than not
            ns = hsh(c.x // 45, c.y // 45, 9); u = ns if hsh(c.x, 5) < .55 else hsh(c.x * 3, c.y); ty = 0 if u < .38 else 1 if u < .56 else 2 if u < .68 else 3 if u < .83 else 4 if u < .91 else 5; ty = FT.index(say) if say in FT else ty; seed = int(hsh(c.x, c.y, 2) * 256); ht = [6 + seed % 4, 6 + seed % 3, 12 + seed % 7, 5 + seed % 2, 9 + seed % 3, 14 + seed % 6][ty]; tb = ty
            if bn: tb, ht, seed = bn[0], int(round(bn[1] * 10)), bn[2]; ty = {8: 0, 11: 3, 'ivy': 4}.get(tb, tb)
            L = l.length; gap = min(3.1, L * .55) if drive else 1.05; at = (L - gap - .25 if h * 37 % 1 < .5 else .25) if drive else (.35 if h * 91 % 1 < .5 else L - gap - .35)
            inset = lambda q: np.array(q) - f * .17
            for s0, s1 in ((0, at), (at + gap, L)):
                if s1 - s0 < .45: continue
                z = shapely.ops.substring(l, s0 + .02, s1 - .02).simplify(.06); pts = [inset(q) for q in z.coords]
                if bn or say == 'open' or s.kl.distance(LineString(pts) if len(pts) > 1 else Point(*pts[0])) < 2.2 or any(block.contains(Point(*q)) or FC.contains(Point(*q)) for q in pts): continue
                o['f'].append([tb, ht, seed] + [v for q in pts for v in rel(q)])
            seed = int(hsh(c.x, c.y, 2) * 256)
            # side boundary towards the neighbour, one per house
            e0 = np.array(l.coords)[-1] - f * .17; b1 = e0 - f * max(0, d - .5)
            if d > 2.2 and L > 3 and say != 'open' and not FC.contains(Point(*e0)) and not FC.contains(Point(*b1)) and not block.contains(Point(*b1)) and BU.distance(Point(*b1)) < 2 and not F.contains(Point(*(e0 - f * .3))): o['f'].append([[0, 2, 2, 4, 4, 5][ty], [6, 11, 11, 10, 10, 14][ty], seed ^ 85] + rel(b1) + rel(e0))
            # planting: against the wall, under the bay, a small tree now and then
            rr = np.random.default_rng(seed + int(c.x * 10) % 9999)
            for _ in range(int(rr.integers(1, 4 if drive else 6))):
                w = rr.uniform(.08, .92); dd = rr.uniform(.5, min(d, 6) - .5) if rr.random() < .4 and not drive else (.55 if rr.random() < .6 else d - .35); q = np.array(l.interpolate(w * L).coords[0]) - f * max(.45, dd)
                if drive and dd > .6 and dd < d - .5: continue
                if drive and at - .4 < w * L < at + gap + .4: continue
                if BU.distance(Point(*q)) < .25 or not p.contains(Point(*q)): continue
                o['s'].append(rel(q) + [int(rr.integers(0, 5)), int(rr.uniform(5, 13)), int(rr.integers(0, 256))])
            if s.routes.distance(ctr) < 45 and say != 'open':          # along the bus routes gardens are full: a bed behind the boundary, taller things in the corners and between the houses
                rx = np.random.default_rng(seed * 7 + int(c.y * 10) % 9973); mix = [5, 6, 7, 8, 9, 5, 6, 0, 1, 3]; fav = mix[int(rx.integers(0, 10))]; mine = []
                for _ in range(int(min(12, L * min(d, 5) / (5.5 if drive else 3.4)) * rx.uniform(.5, 1.25))):
                    w = rx.random() * L; z = rx.random(); dd = rx.uniform(.55, .95) if z < .5 else d - rx.uniform(.5, .8) if z < .75 else rx.uniform(.6, max(.7, d - .6)); side = min(w, L - w)
                    if at - .5 < w < at + gap + .5 or drive and dd > 1 and side > 1.2: continue
                    q = np.array(l.interpolate(w).coords[0]) - f * dd; size = rx.uniform(.6, 1.15) if z < .75 else rx.uniform(.9, 2.) if side < 1.4 else rx.uniform(.5, 1.2)
                    if BU.distance(Point(*q)) < .3 + size * .12 or not p.contains(Point(*q)) or FC.contains(Point(*q)) or block.distance(Point(*q)) < .35 + size * .2 or any((q[0] - a) ** 2 + (q[1] - b) ** 2 < .4 for a, b in mine): continue
                    mine.append(q); o['s'].append(rel(q) + [fav if rx.random() < .4 else mix[int(rx.integers(0, 10))], int(size * 10), int(rx.integers(0, 256))])
            if d > 4 and rr.random() < .3:
                q = np.array(l.interpolate(rr.uniform(.2, .8) * L).coords[0]) - f * min(d - 1.8, rr.uniform(1, 3))
                if BU.distance(Point(*q)) > 1.7: s.tree(*q, pick([('small', 3), ('cherry', 3), ('evergreen', 2), ('birch', 1), ('conifer', .7)], float(rr.random())), float(rr.uniform(.5, .82)), 3.)
    def behind(s, x, y):
        """kind of ground here, from the bake of the ground"""
        cx, cy = math.floor(x / 250), math.floor(y / 250)
        if (cx, cy) not in s.ras:
            f = f'{ROOT}/game/data/ground/{cx}_{cy}.bin.gz'; r = None
            if os.path.exists(f): b = gzip.open(f).read(); w = struct.unpack('<11I', b[:44])[9]; r = np.frombuffer(b[len(b) - w - 250000:len(b) - w], 'u1').reshape(500, 500)
            s.ras[cx, cy] = r
        r = s.ras[cx, cy]; return 255 if r is None else int(r[int((y - cy * 250) * 2), int((x - cx * 250) * 2)])
    def gates(s, V, a, b, sg):
        """a wall from a to b along the line of V, side sg: the pieces that stay when drives and paths of the ground are left open; a front paved from side to side gets one gap of 3 m"""
        if s.shut is None: s.shut = shapely.union_all([a_.buffer(.3) for _, a_, sh, bd in s.fr if sh or bd == 'open'] or [Polygon()]); shapely.prepare(s.shut)
        D = np.arange(a, b, .5); K = []; out = []
        for d in D:
            q = V.back(d, sg); nn = V.frame(d)[2]
            K.append(2 if q is None or s.shut.contains(Point(*q)) else int(s.behind(*(q + nn * sg * 1.2)) in (0, 1, 2, 3, 4, 5, 6, 12)))
        i = 0
        while i < len(K):                                                     # runs of paving
            j = i
            while j < len(K) and K[j] == K[i]: j += 1
            if K[i] == 1 and j - i > 12: K[i:j] = [0] * 2 + [1] * 6 + [0] * (j - i - 8)
            if K[i] == 1 and j - i < 2: K[i:j] = [0] * (j - i)
            i = j
        i = 0
        while i < len(K):
            j = i
            while j < len(K) and (K[j] == 0) == (K[i] == 0): j += 1
            if K[i] == 0 and j - i > 2: out.append((D[i], D[j - 1]))
            i = j
        return out
    def fill33(s):
        """Barnes: the walls of BARNES along the back of the footway, open where the ground has a drive or a path; a front paved from side to side gets one gap of 3 m"""
        V, n = s.sv, 0; keep, done = V.L, V.done; V.lines, V.done = [], {1: [], -1: []}
        for V.L, T in ((s.D33, BARNES), (s.D285, R285)):
            for a, b, sg, ty, h, sd in T:
                if ty != 'open':
                    for u, v in s.gates(V, a, b, sg):
                        k = len(V.lines); V.run(u, v, sg, 4 if ty == 'ivy' else ty, h, sd)
                        if ty == 'ivy': V.lines += [(2, h + .35, 40, list(g.coords)) for g in (LineString(P).parallel_offset(.55, 'left' if sg > 0 else 'right') for *_, P in V.lines[k:]) if g.geom_type == 'LineString' and g.length > 1]
        for ty, h, sd, P in V.lines:
            for a in np.arange(0, LineString(P).length, 40):
                c = shapely.ops.substring(LineString(P), a, a + 40); m = c.interpolate(.5, normalized=True); cx, cy = math.floor(m.x / 250), math.floor(m.y / 250)
                if c.length > .6: s.out[f'{cx}_{cy}']['f'].append([ty, int(round(h * 10)), sd] + [int(round((v - (cx if i % 2 == 0 else cy) * 250) * 10)) for i, v in enumerate(np.array(c.coords).ravel())]); n += c.length
        V.L, V.done = keep, done; print('Barnes and the 285: metres of wall', round(n))
    def shops(s):
        """nothing between a shopfront and the street: boundaries within 6 m of the glass go, and so do the stubs that leaves (data/shops.json from tools/furniture_shops.mjs)"""
        f = ROOT + '/data/shops.json'; A = []
        if not os.path.exists(f): return print('no data/shops.json: boundaries before shops stay')
        for x, y, h, w, *_ in json.load(open(f))['s']:
            c, q = math.cos(h), math.sin(h); A.append(Polygon([(x + c * o - q * t, y + q * o + c * t) for o, t in ((-.3, -w / 2 - .2), (6, -w / 2 - .2), (6, w / 2 + .2), (-.3, w / 2 + .2))]))
        doors = [(x + math.cos(h) * .6 - math.sin(h) * o, y + math.sin(h) * .6 + math.cos(h) * o) for x, y, h, w, o, *_ in json.load(open(f))['s']]; DT = STRtree([Point(q) for q in doors])
        A += s.yards; T = STRtree(A); n = 0; gone = collections.Counter()
        for k, o in s.out.items():
            cx, cy = map(int, k.split('_')); F = []
            for w in 'ts':
                keep = []
                for a in o[w]:
                    p = Point(cx * 250 + a[0] / 10, cy * 250 + a[1] / 10)
                    if len(s.yt.query(p, 'intersects')) and (w == 's' or not s.isknown(p.x, p.y, .3) or len(DT.query(p, 'dwithin', 1.5))): gone[w] += 1      # a street tree stays, unless it stands in the door
                    else: keep.append(a)
                o[w] = keep
            for a in o['f']:
                if a[0] == 2 and any((cx * 250 + a[3] / 10 - q[0]) ** 2 + (cy * 250 + a[4] / 10 - q[1]) ** 2 < q[2] ** 2 for q in LOWHEDGE): a[1] = min(a[1], 9)
                if any((cx * 250 + a[i] / 10 - q[0]) ** 2 + (cy * 250 + a[i + 1] / 10 - q[1]) ** 2 < q[2] ** 2 for q in NOFENCE for i in range(3, len(a) - 1, 2)): continue
                P = [(cx * 250 + a[i] / 10, cy * 250 + a[i + 1] / 10) for i in range(3, len(a) - 1, 2)]; g = LineString(P) if len(P) > 1 else None; hit = [A[i] for i in T.query(g, 'intersects')] if g else []
                if g: hit += [q for q in (s.B[i].buffer(-.25) for i in s.bt.query(g, 'intersects')) if q.intersection(g).length > .8]      # nor through a building
                if not hit: F.append(a); continue
                n += 1
                for l in getattr(d := g.difference(shapely.union_all(hit)), 'geoms', [d]):
                    if l.length > 1.5: F.append(a[:3] + [int(round((v - (cx if i % 2 == 0 else cy) * 250) * 10)) for i, v in enumerate(np.array(l.coords).ravel())])
            o['f'] = F
        print('boundaries cut back from shopfronts and buildings', n, '| plants before shopfronts', dict(gone))
    def pavement(s):
        """no shrub on the road side of a wall, fence or hedge that stands within 4 m behind it: that is footway"""
        G = []; n = 0
        for k, o in s.out.items():
            cx, cy = map(int, k.split('_')); G += [LineString(P) for a in o['f'] if len(P := [(cx * 250 + a[i] / 10, cy * 250 + a[i + 1] / 10) for i in range(3, len(a) - 1, 2)]) > 1]
        T = STRtree(G)
        near, cut = s.D68, 0; PJ = load('data/survey/paths.json.gz'); PD = PJ['paths']; ring = lambda q: Polygon(list(zip(q[::2], q[1::2]))).buffer(0); HO = [g.buffer(.04) for q in PJ['houses'] if (g := ring(q)).area > 4]; HT = STRtree(HO); SH = STRtree([ring(q) for q in PJ['shops']]); Q = [LineString([(a, b), (c, d)]).buffer(w / 200 + .12 if w else .7, cap_style='flat') for w, a, b, c, d in PD]; QT = STRtree(Q); near = shapely.union_all([near, s.D33, s.D285]); PL = STRtree([LineString([q[1:3], q[3:]]) for q in PD]); DL = STRtree([LineString([q[1:3], q[3:]]) for q in PD if not q[0]])
        for k, o in s.out.items():                                             # no wall inside a house along the routes, none across a door path
            cx, cy = map(int, k.split('_')); F = []
            if near.distance(box(cx * 250, cy * 250, cx * 250 + 250, cy * 250 + 250)) > 70: continue
            for a in o['f']:
                g = LineString(P) if len(P := [(cx * 250 + a[i] / 10, cy * 250 + a[i + 1] / 10) for i in range(3, len(a) - 1, 2)]) > 1 else None
                if g is None or near.distance(g) > 70: F.append(a); continue
                z = [Q[i] for i in QT.query(g, 'intersects')] + [HO[i] for i in HT.query(g, 'intersects') if HO[i].intersection(g).length > .25] + [b for i in s.bt.query(g) if (b := s.B[i].buffer(-.05)).intersection(g).length > .5]
                if not z: F.append(a); continue
                cut += 1; d = g.difference(shapely.union_all(z))
                F += [a[:3] + [round((v - (cx if i % 2 == 0 else cy) * 250) * 10) for i, v in enumerate(np.array(l.coords).ravel())] for l in getattr(d, 'geoms', [d]) if l.length > .7]
            o['f'] = F
        print('walls cut from houses and door paths', cut)
        soft = lambda x, y: s.behind(x, y) not in (0, 1, 2, 3, 4, 5, 6, 12); door = moved = stuck = 0
        X, Y = TRUNK; k = f'{math.floor(X / 250)}_{math.floor(Y / 250)}'; o = s.out[k]; o['t'] = [a for a in o['t'] if math.hypot(math.floor(X / 250) * 250 + a[0] / 10 - X, math.floor(Y / 250) * 250 + a[1] / 10 - Y) > 2.5]
        for k, o in s.out.items():                                             # a tree in a front garden stands beside the path, not on it
            cx, cy = map(int, k.split('_'))
            for a in o['t']:
                x, y = cx * 250 + a[0] / 10, cy * 250 + a[1] / 10
                q = Point(x, y); shop = len(SH.query(q, 'dwithin', .15)) > 0; on = shop or len(PL.query(q, 'dwithin', .6)) > 0 or len(DL.query(q, 'dwithin', .9)) > 0
                if (soft(x, y) and not on) or s.routes.distance(Point(x, y)) > 60 or not on and (s.foot(x, y) < .8 or s.bdist(x, y) > 7): continue
                w = [(e, u, v) for e in (.7, 1.1, 1.5, 1.9, 2.4) for h in range(12) for u, v in [(x + e * math.cos(h * .524), y + e * math.sin(h * .524))] if not len(PL.query(Point(u, v), 'dwithin', .8)) and soft(u, v) and soft(u + .4, v) and soft(u - .4, v) and s.bdist(u, v) > .9 and s.foot(u, v) > .6 and 0 <= u - cx * 250 < 250 and 0 <= v - cy * 250 < 250]
                if not w and on: w = [(e, u, v) for e in (.8, 1.2, 1.7, 2.2, 2.8, 3.4, 4.) for h in range(20) for u, v in [(x + e * math.cos(h * .3142), y + e * math.sin(h * .3142))] if not len(PL.query(Point(u, v), 'dwithin', .8)) and not len(DL.query(Point(u, v), 'dwithin', 1.)) and not len(SH.query(Point(u, v), 'dwithin', .2)) and s.behind(u, v) > 1 and s.bdist(u, v) > .9 and (shop or s.foot(u, v) > .6) and ((q := s.road(u, v)) is None or q[0] > .5) and 0 <= u - cx * 250 < 250 and 0 <= v - cy * 250 < 250]      # else any ground clear of doors, shop windows and the road
                if on and not w: stuck += 1
                if w: a[0], a[1] = round((w[0][1] - cx * 250) * 10), round((w[0][2] - cy * 250) * 10); moved += 1
        for k, o in s.out.items():
            cx, cy = map(int, k.split('_')); keep = []
            for a in o['s']:
                x, y = cx * 250 + a[0] / 10, cy * 250 + a[1] / 10
                if len(DL.query(Point(x, y), 'dwithin', .6)): door += 1; continue
                if s.routes.distance(Point(x, y)) < 60 and s.bdist(x, y) < 1. and not all(soft(x + u, y + v) for u, v in ((.45, 0), (-.45, 0), (0, .45), (0, -.45))) and soft(x, y): door += 1; continue      # hard ground right before a house: a door
                q = s.road(x, y, 8) if len(T.query(Point(x, y), 'dwithin', 4)) else None
                if q and q[0] > 0:
                    l = math.hypot(q[1], q[2]) or 1; u, v = q[1] / l, q[2] / l
                    if len(T.query(LineString([(x, y), (x - u * 4, y - v * 4)]), 'intersects')) and not len(T.query(LineString([(x, y), (x + u * q[0], y + v * q[0])]), 'intersects')): n += 1; continue
                keep.append(a)
            o['s'] = keep
        print('shrubs off the footway', n, 'from doors', door, '| trees off paths', moved, 'no room', stuck)
    def manor(s):
        """the crossroads in Teddington as measured for tools/survey/manor.json: inside its outlines that list replaces everything here but the undergrowth"""
        f = ROOT + '/tools/survey/manor.json'
        if not os.path.exists(f): return
        d = json.load(open(f)); Z = shapely.union_all([Polygon(q).buffer(0) for q in d['clear']]); L = shapely.union_all([LineString(l[3]) for l in d['lines']]); shapely.prepare(Z); O = shapely.union_all([Polygon(q).buffer(0) for q in d.get('open', [])] or [Polygon()])
        if not NEWKERBS:
            fits = lambda x, y, sp: ((q := s.road(x, y)) is None or q[0] > RAD[sp] + .5) and s.foot(x, y) > RAD[sp] + .2 and s.bdist(x, y) > RAD[sp] + .4 and s.kl.distance(Point(x, y)) > .5
            d['lines'] = []; n = len(d['trees']); d['trees'] = [t for t in d['trees'] if fits(*t[:3])]; print('trees that stand right under old and new kerbs', len(d['trees']), 'of', n); kept = 0; big = [(t[0], t[1]) for t in d['trees']]
        for k, o in s.out.items():
            cx, cy = map(int, k.split('_')); X, Y = cx * 250, cy * 250
            if not Z.intersects(box(X, Y, X + 250, Y + 250)): continue
            T, F = [], []
            if NEWKERBS: o['s'] = [a for a in o['s'] if not Z.contains(Point(X + a[0] / 10, Y + a[1] / 10))]
            for a in o['t']:
                p = Point(X + a[0] / 10, Y + a[1] / 10); low = a[3] / 100 * SH[list(SP)[a[2]]] < 6.5
                if not Z.contains(p) and all(math.hypot(p.x - t[0], p.y - t[1]) > 2.2 for t in d['trees']) or low and not O.contains(p) and (L.is_empty or L.distance(p) > 1.3) and all(math.hypot(p.x - u, p.y - v) > 1.8 for u, v in big): T.append(a); kept += Z.contains(p)
            for a in o['f'] if NEWKERBS else []:
                g = LineString([(X + a[i] / 10, Y + a[i + 1] / 10) for i in range(3, len(a) - 1, 2)]); g = g.difference(Z) if g.intersects(Z) else None
                F += [a] if g is None else [a[:3] + [round((v - (Y if i % 2 else X)) * 10) for i, v in enumerate(np.array(l.coords).ravel())] for l in getattr(g, 'geoms', [g]) if l.length > .7]
            o['t'], o['f'] = T, F if NEWKERBS else o['f']
        for x, y, sp, H, r, *_ in d['trees']: s.tree(x, y, sp, H / SH[sp], 0, r)
        for ty, h, sd, P in d['lines']:
            l = LineString(P); X, Y = (math.floor(v / 250) * 250 for v in l.interpolate(.5, normalized=True).coords[0]); s.out[f'{X // 250}_{Y // 250}']['f'].append([ty, int(round(h * 10)), sd] + [round((v - (Y if i % 2 else X)) * 10) for i, v in enumerate(np.array(l.coords).ravel())])
        print('Teddington crossroads: trees', len(d['trees']), 'lines', len(d['lines']), 'undergrowth kept', kept)
    def band(s, route, a, b, sg, o0, o1):
        L = s.lines_.setdefault(route, None) or s.lines_.__setitem__(route, LineString(xy(load('game/data/drives.json.gz')[route]['line']))) or s.lines_[route]
        F = [s.sv.frame(d, L) for d in np.linspace(a, b, max(2, int((b - a) / 3)))]; return Polygon([p + n * sg * o0 for p, _, n in F] + [p + n * sg * o1 for p, _, n in F[::-1]]).buffer(0), L
    def cut(s, w, ok):
        """keep only the records of kind w for which ok(record, geometry) holds; ok may give a changed record"""
        for k, o in s.out.items():
            X, Y = (int(v) * 250 for v in k.split('_')); N = []
            for a in o[w]:
                g = LineString([(X + a[i] / 10, Y + a[i + 1] / 10) for i in range(3, len(a) - 1, 2)]) if w == 'f' and len(a) > 6 else Point(X + a[0] / 10, Y + a[1] / 10); r = ok(a, g); N += [a] if r is True else [r] if r else []
            o[w] = N
    def edges(s, when):
        """the edge of the road as EDGES has it: once before the surveyed walls are laid ('clear', 'bare', changed walls), once after them (planting)"""
        s.lines_ = getattr(s, 'lines_', {}); r = np.random.default_rng(77); C = collections.Counter(); V = s.sv; keep = V.L
        for route, a, b, sg, what in EDGES:
            Z, L = s.band(route, a, b, sg, 3, 19); V.L = L; shapely.prepare(Z)
            if when == 'before':
                if what == 'clear': s.cut('f', lambda q, g: g.intersection(Z).length < .55 * g.length)
                elif what == 'bare': s.cut('t', lambda q, g: not Z.contains(g) or hsh(g.x, g.y, 5) < .1)
                elif isinstance(what, tuple):
                    had = [0]
                    def change(q, g):
                        same = g.intersection(Z).length < .5 * g.length or g.distance(L) > 15 or q[0] not in (0, 1, 2, 3, 4, 5); had[0] += not same; return True if same else [what[0], int(what[1] * 10), what[2], *q[3:]]
                    s.cut('f', change); s.none = getattr(s, 'none', []) + [(route, a, b, sg, what)] * (had[0] == 0)
                elif 0: s.cut('f', lambda q, g: True if g.intersection(Z).length < .5 * g.length or g.distance(L) > 15 or q[0] not in (0, 1, 2, 3) else [what[0], int(what[1] * 10), what[2], *q[3:]])
                C[str(what)] += 1; continue
            if what in ('clear', 'bare') or isinstance(what, tuple): continue
            def put(d, o, kind, size, sd=0):      # a shrub o metres behind the back of the footway
                q = V.back(d, sg)
                if q is None: return
                n = V.frame(d)[2]; x, y = q + n * sg * o
                if s.bdist(x, y, 3) < .5 or s.foot(x, y) < .25 or s.behind(x, y) in (0, 1, 2, 3, 4, 5, 6, 12) or (s.road(x, y, 4) or [9])[0] < .5: return
                cx, cy = math.floor(x / 250), math.floor(y / 250); s.out[f'{cx}_{cy}']['s'].append([round((x - cx * 250) * 10), round((y - cy * 250) * 10), kind, int(size * 10), int(r.integers(0, 256))]); C['shrubs'] += 1
            def stem(d, o, kinds, size, gap, far=2.4):
                q = V.back(d, sg)
                if q is None: return
                n = V.frame(d)[2]; x, y = q + n * sg * o
                if s.bdist(x, y, 6) < far or s.foot(x, y) < .5 or s.behind(x, y) in (0, 1, 2, 3, 4, 5, 6, 12) or (s.road(x, y, 3) or [9])[0] < .8: return
                C['trees'] += s.tree(x, y, pick(kinds, float(r.random())), float(r.uniform(*size)), gap, sure=True)
            if what == 'wild':
                for d in np.arange(a, b, 1.05): put(d + r.uniform(-.4, .4), r.uniform(.3, 1.3), [5, 6, 0, 1, 7][int(r.integers(0, 5))], r.uniform(1., 2.3))
                for d in np.arange(a, b, 2.1): put(d + r.uniform(-1, 1), r.uniform(1.6, 4.5), [6, 5, 6, 1][int(r.integers(0, 4))], r.uniform(1.6, 2.6))
                under = [('small', 4), ('birch', 1.5), ('maple', 2), ('hornbeam', 1), ('evergreen', 1)]; wood = [('ash', 2), ('oak', 1.5), ('birch', 1.5), ('maple', 2.5), ('lime', 1), ('hornbeam', 1)]
                for d in np.arange(a, b, 3.4): stem(d + r.uniform(-1, 1), r.uniform(1.4, 3.4), under, (.5, .85), 1.8)
                for o in (5.5, 10, 15, 20):
                    for d in np.arange(a, b, 5.5): stem(d + r.uniform(-2, 2), o + r.uniform(-1.6, 1.6), wood, (.7, 1.05), 3.2)
            elif what in ('lush', 'beds', 'ivy'):
                low = what == 'beds'
                for d in np.arange(a, b, 1. if what == 'ivy' else 1.25): put(d + r.uniform(-.4, .4), r.uniform(.6, 1.3), [5, 6, 5, 7, 8, 1][int(r.integers(0, 6))], r.uniform(.6, 1.2) if low else r.uniform(1.4, 2.5) if what == 'ivy' else r.uniform(.9, 2.))
                if what == 'lush':
                    for d in np.arange(a + 4, b, 9.): stem(d + r.uniform(-3, 3), r.uniform(1.8, 4), [('small', 3), ('birch', 1), ('evergreen', 1.6), ('maple', 1.5), ('cherry', 1.5), ('lime', 1)], (.6, .95), 4.)
            elif what == 'tall':
                for d in np.arange(a, b, 1.3): put(d + r.uniform(-.4, .4), r.uniform(.6, 1.4), [6, 5, 1][int(r.integers(0, 3))], r.uniform(1.4, 2.5))
                for d in np.arange(a + 2, b, 6.): stem(d + r.uniform(-1.5, 1.5), r.uniform(1.8, 3.4), [('oak', 1), ('evergreen', 2), ('maple', 2), ('lime', 1.5), ('ash', 1.5)], (.7, .95), 3.4, 2.)
            elif what == 'belt':
                for d in np.arange(a, b, 2.3): stem(d + r.uniform(-.4, .4), 1.5 + r.uniform(-.3, .3), [('conifer', 1)], (.8, 1.1), 1.4, 1.6)
            elif what == 'birches':
                for d in np.arange(a + 2, b, 4.6): stem(d + r.uniform(-1, 1), r.uniform(1.6, 2.6), [('birch', 1)], (.5, .72), 1.5, 1.6)
            elif what == 'firs':      # a closed dark row: what the rules put there with leaves becomes a conifer, and the front is filled up
                def dark(q, g):
                    if not Z.contains(g) or SPN[q[2]] in ('conifer', 'evergreen', 'cedar'): return True
                    C['firs'] += 1; return [q[0], q[1], SP['conifer'], int(100 * (.95 + .35 * hsh(g.x, g.y, 7))), *q[4:7]]
                s.cut('t', dark)
                for d in np.arange(a, b, 2.4): stem(d + r.uniform(-.4, .4), 1.6 + r.uniform(-.4, .4), [('conifer', 1)], (.95, 1.25), 1.7, 1.6)
            elif what == 'brick piers':
                for d in np.arange(a + 1, b, 6.4):
                    n0 = len(V.lines); V.run(d, d + .5, sg, 0, 2.05, 50)
                    for ty, h, sd, P in V.lines[n0:]: m = LineString(P).centroid; cx, cy = math.floor(m.x / 250), math.floor(m.y / 250); s.out[f'{cx}_{cy}']['f'].append([ty, int(h * 10), sd] + [int(round((v_ - (cx if i % 2 == 0 else cy) * 250) * 10)) for i, v_ in enumerate(np.array(P).ravel())]); C['piers'] += 1
                    del V.lines[n0:]
            elif what == 'pier':
                for u, v in s.gates(V, a, b, sg):
                    for d in (u, v - .5):
                        n0 = len(V.lines); V.run(d, d + .5, sg, 8, 1.6, 2)
                        for ty, h, sd, P in V.lines[n0:]: m = LineString(P).centroid; cx, cy = math.floor(m.x / 250), math.floor(m.y / 250); s.out[f'{cx}_{cy}']['f'].append([ty, int(h * 10), sd] + [int(round((v_ - (cx if i % 2 == 0 else cy) * 250) * 10)) for i, v_ in enumerate(np.array(P).ravel())]); C['piers'] += 1
                        del V.lines[n0:]
        if when == 'after':
            for route, a, b, sg, (ty, h, sd) in s.none:      # nothing stood there to change: laid afresh
                V.L = s.lines_[route]; n0 = len(V.lines); V.run(a, b, sg, ty, h, sd); new = V.lines[n0:]; del V.lines[n0:]; C['laid'] += len(new)
                for ty, h, sd, P in new: m = LineString(P).centroid; cx, cy = math.floor(m.x / 250), math.floor(m.y / 250); s.out[f'{cx}_{cy}']['f'].append([ty, int(h * 10), sd] + [int(round((v_ - (cx if i % 2 == 0 else cy) * 250) * 10)) for i, v_ in enumerate(np.array(P).ravel())])
        if when == 'after': s.rails()
        V.L = keep; print('road edges', when, dict(C), [q[1] for q in s.none])
    def clearout(s):
        strip = shapely.union_all([LineString(l).buffer(1.3, cap_style='flat') for l in KEEP_STRIP]); lines = shapely.union_all([LineString(l[:2]).buffer(l[2]) for l in KEEP_LINE]); n = collections.Counter()
        area = shapely.union_all([Polygon(q).buffer(6) for q in KEEP_AREA]); strip = shapely.union_all([strip, area]); lines = shapely.union_all([lines, area])
        CV = shapely.union_all([Polygon(q).convex_hull for q in CLEAR_VIEW]); RT = STRtree([Point(q[:2]) for q in s.raw]); lost = [0]
        def free(q, g): bad = CV.contains(g) and not len(RT.query(g, 'dwithin', 2)); lost[0] += bad; return not bad
        s.cut('t', free); print('clear view', lost[0])
        for k, o in s.out.items():
            X, Y = (int(v) * 250 for v in k.split('_')); C = box(X, Y, X + 250, Y + 250); spots = [q for q in KEEP_SPOT if C.distance(Point(q[:2])) < 4]
            if not spots and not C.intersects(strip) and not C.intersects(lines): continue
            for w in 'ts':
                keep = []
                for a in o[w]:
                    x, y = X + a[0] / 10, Y + a[1] / 10; bad = strip.contains(Point(x, y)) or any((x - u) ** 2 + (y - v) ** 2 < r * r for u, v, r in spots); n[w] += bad
                    if not bad: keep.append(a)
                o[w] = keep
            F = []
            for a in o['f']:
                g = LineString([(X + a[i] / 10, Y + a[i + 1] / 10) for i in range(3, len(a) - 1, 2)])
                if not g.intersects(lines): F.append(a); continue
                g = g.difference(lines); n['f'] += 1; F += [a[:3] + [round((v - (Y if i % 2 else X)) * 10) for i, v in enumerate(np.array(l.coords).ravel())] for l in getattr(g, 'geoms', [g]) if l.length > .7]
            o['f'] = F
        print('cleared for the landmark buildings', dict(n))
def main():
    import shapely.ops
    s = Place(); s.known(); s.street(); s.parks_(); keys = sorted(s.keys())
    for i, k in enumerate(keys): s.fronts(*map(int, k.split('_')))
    s.gardens(); out = os.path.join(ROOT, 'game/data/nature'); os.makedirs(out, exist_ok=True); n = 0
    for f in os.listdir(out): os.remove(os.path.join(out, f))
    s.edges('before'); s.fill33(); s.edges('after'); s.shops(); s.pavement(); s.manor(); s.clearout()
    for k, o in s.out.items():
        b = gzip.compress(json.dumps(o, separators=(',', ':')).encode(), 9, mtime=0); n += len(b); open(f'{out}/{k}.json.gz', 'wb').write(b)
    json.dump(sorted(s.out), open(out + '/index.json', 'w')); C = collections.Counter(t[2] for o in s.out.values() for t in o['t']); print({n: C[i] for n, i in SP.items()}, sum(C.values()), 'fronts', sum(len(o['f']) for o in s.out.values()), 'shrubs', sum(len(o['s']) for o in s.out.values()), len(s.out), 'cells', n, 'bytes')
if __name__ == '__main__': main()
